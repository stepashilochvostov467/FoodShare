'use client';

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { LogOut } from 'lucide-react';
import { MobileNav, SiteHeader } from '../site-nav';
import VenueAddressField from './venue-address-field';

type Role = 'CUSTOMER' | 'PARTNER' | 'ADMIN';
type User = { id: number; role: Role; name: string; email: string; enabled: boolean };
type Venue = { id: number; name: string; address: string; description: string; lat: number | null; lon: number | null; approved: boolean; owner?: User };
type Offer = { id: number; title: string; venue: string; category: string; status: string; quantity: number; price: number; oldPrice: number; description: string; ingredients: string; allergens: string; storage: string; pickupStart?: string; pickupEnd?: string; expiresAt?: string; photo?: string };
type Booking = { id: number; status: string; customer?: string; phone?: string; price?: number; oldPrice?: number; offer: Pick<Offer, 'title' | 'venue' | 'price' | 'oldPrice'> & { pickup: string; address: string } };
type Data = { user: User; mapKeyConfigured?: boolean; venue?: Venue; venues?: Venue[]; users?: User[]; offers?: Offer[]; bookings: Booking[]; favorites?: Offer[] };

const roles = { CUSTOMER: 'Покупатель', PARTNER: 'Партнёр', ADMIN: 'Администратор' };
const links = { CUSTOMER: '/customer', PARTNER: '/partner', ADMIN: '/admin' };
const statuses: Record<string, string> = {
  PENDING: 'Ожидает подтверждения', CONFIRMED: 'Подтверждён', READY: 'Готов к выдаче',
  COLLECTED: 'Выдан', CANCELLED: 'Отменён', DRAFT: 'Ожидает одобрения заведения',
  ACTIVE: 'Опубликован', PAUSED: 'На паузе', REJECTED: 'Снят администратором',
};
const transitions: Record<string, string[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'], CONFIRMED: ['READY', 'CANCELLED'], READY: ['COLLECTED', 'CANCELLED'],
};
const money = (value: number) => new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2 }).format(value / 100);
const localDate = (date?: string) => date ? new Date(new Date(date).getTime() + 3 * 3600000).toISOString().slice(0, 16) : '';

async function api(url: string, value?: object) {
  const response = await fetch(url, value ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value),
  } : { cache: 'no-store' });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Не удалось выполнить запрос');
  return result;
}

function formValues(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget));
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return <section className="portal-panel"><h2>{title}</h2>{children}</section>;
}

export default function Portal({ role }: { role: Role }) {
  const [user, setUser] = useState<User | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [edit, setEdit] = useState<Offer | 'new' | null>(null);
  const [orderTab, setOrderTab] = useState<"active" | "history">("active");

  async function load() {
    const next = await api('/api/session') as User | null;
    setUser(next);
    setData(next?.role === role ? await api('/api/cabinet') : null);
  }

  useEffect(() => {
    load().catch(e => setError(e.message)).finally(() => setReady(true));
  }, [role]);

  async function run(work: () => Promise<void>, success = '') {
    setPending(true);
    setError('');
    setMessage('');
    try {
      await work();
      setMessage(success);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка запроса');
    } finally {
      setPending(false);
    }
  }

  const change = (values: object, success = 'Изменения сохранены') => run(async () => {
    await api('/api/cabinet', values);
    await load();
  }, success);

  function saveOffer(event: FormEvent<HTMLFormElement>) {
    const values = formValues(event);
    void run(async () => {
      const file = values.photo;
      delete values.photo;
      const remove = values.remove === 'on';
      delete values.remove;
      let photo: string | undefined = remove ? '' : undefined;
      if (file instanceof File && file.size) {
        if (file.size > 1000000) throw Error('Размер изображения должен быть до 1 МБ');
        photo = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(Error('Не удалось прочитать изображение'));
          reader.readAsDataURL(file);
        });
      }
      await api('/api/cabinet', { ...values, action: 'offer', id: edit && edit !== 'new' ? edit.id : null, photo });
      setEdit(null);
      await load();
    }, selectedOffer ? 'Изменения бокса сохранены' : 'Бокс опубликован в каталоге');
  }

  const completed = data?.bookings.filter(order => order.status === 'COLLECTED') ?? [];
  const visibleOrders = (data?.bookings ?? []).filter(order => role !== "CUSTOMER" || (orderTab === "history") === ["COLLECTED", "CANCELLED"].includes(order.status));
  const selectedOffer = edit === 'new' ? null : edit;
  const showLogin = ready && !user;

  return <><SiteHeader active={role === 'PARTNER' ? 'partner' : undefined} signedIn={!!user} accountLink={user ? links[user.role] : "/login"}/>
    <main className="wrap portal">
      <div className="portal-heading"><div><h1>{role === 'ADMIN' ? 'Панель администратора' : 'Кабинет ' + (role === 'CUSTOMER' ? 'покупателя' : 'партнёра')}</h1>
        {user && <p>{user.name} · {user.email}</p>}</div>
        {user && <button className="secondary" disabled={pending} onClick={() => run(async () => {
          await api('/api/session', { action: 'logout' });
          window.location.replace('/login');
        })}><LogOut size={17}/> Выйти</button>}
      </div>
      {!ready && <p>Загрузка…</p>}
      {error && <div className="notice error" role="alert">{error}</div>}
      {message && <div className="notice" role="status">{message}</div>}
      {ready && user && user.role !== role && <div className="notice">Вы вошли как {roles[user.role].toLowerCase()}. <a href={links[user.role]}>Открыть свой кабинет</a> или выйдите и войдите под другой ролью.</div>}
      {showLogin && <a className="catalog-link" href="/login">Войти в FoodShare</a>}



      {data && role === 'CUSTOMER' && <><div className="portal-columns portal-stats"><Group title="Спасённые боксы"><strong className="metric">{completed.length}</strong></Group><Group title="Экономия"><strong className="metric">{money(completed.reduce((sum, order) => sum + ((order.oldPrice ?? order.offer.oldPrice) - (order.price ?? order.offer.price)), 0))}</strong></Group></div>
        <Group title="Избранное">{!data.favorites?.length && <p>Сохраняйте боксы в каталоге.</p>}{data.favorites?.map(offer => <div className="record" key={offer.id}><a href={'/catalog#box-' + offer.id}>{offer.title}</a><button className="secondary" disabled={pending} onClick={() => change({ action: 'favorite', id: offer.id, enabled: false })}>Убрать</button></div>)}</Group>
      </>}

      {data && role === 'PARTNER' && <>
        <Group title="Заведение">
          <p>{data.venue?.approved ? 'Одобрено. Новые боксы сразу появятся в каталоге.' : data.venue ? 'На модерации. После одобрения можно публиковать боксы.' : 'Заполните профиль заведения.'}</p>
          <form onSubmit={event => change({ ...formValues(event), action: 'venue' }, 'Профиль заведения сохранён')}>
            <label>Название<input name="name" required defaultValue={data.venue?.name}/></label>
            <VenueAddressField key={data.venue?.address + ':' + data.venue?.lat} venue={data.venue}/>
            <label>Описание<input name="description" maxLength={600} defaultValue={data.venue?.description}/></label>
            <button className="primary" disabled={pending}>{data.venue?.approved ? 'Сохранить профиль' : 'Отправить на модерацию'}</button>
          </form>
        </Group>
        <div className="portal-columns portal-stats"><Group title="Выдано боксов"><strong className="metric">{completed.length}</strong></Group><Group title="Сумма выданных заказов"><strong className="metric">{money(completed.reduce((sum, order) => sum + (order.price ?? order.offer.price), 0))}</strong></Group></div>
        <Group title="Предложения">
          {data.venue?.approved && <button className="primary" onClick={() => setEdit('new')}>Добавить бокс</button>}
          {edit && data.venue?.approved && <form className="editor" key={selectedOffer?.id ?? 'new'} onSubmit={saveOffer}>
            <div className="form-grid">
              <label>Название<input name="title" required defaultValue={selectedOffer?.title}/></label>
              <label>Категория<select name="category" defaultValue={selectedOffer?.category}>{['Выпечка','Готовая еда','Продукты'].map(category => <option key={category}>{category}</option>)}</select></label>
              <label>Цена со скидкой, ₽<input type="number" name="price" required min="1" defaultValue={selectedOffer ? selectedOffer.price / 100 : ''}/></label>
              <label>Обычная цена, ₽<input type="number" name="oldPrice" required min="1" defaultValue={selectedOffer ? selectedOffer.oldPrice / 100 : ''}/></label>
              {!selectedOffer && <label>Количество<input name="quantity" type="number" required min="1" max="1000" defaultValue="1"/></label>}
              <label>Выдача с (Киров)<input name="pickupStart" type="datetime-local" required defaultValue={localDate(selectedOffer?.pickupStart)}/></label>
              <label>Выдача до (Киров)<input name="pickupEnd" type="datetime-local" required defaultValue={localDate(selectedOffer?.pickupEnd)}/></label>
              <label>Годен до (Киров)<input name="expiresAt" type="datetime-local" required defaultValue={localDate(selectedOffer?.expiresAt)}/></label>
              <label>Фото до 1 МБ<input name="photo" type="file" accept="image/png,image/jpeg,image/webp"/></label>
            </div>
            {selectedOffer?.photo && <label className="checkbox"><input type="checkbox" name="remove"/> Удалить текущее фото</label>}
            <label>Описание<input name="description" defaultValue={selectedOffer?.description}/></label>
            <label>Состав<input name="ingredients" required defaultValue={selectedOffer?.ingredients}/></label>
            <label>Аллергены<input name="allergens" required defaultValue={selectedOffer?.allergens}/></label>
            <label>Условия хранения<input name="storage" required defaultValue={selectedOffer?.storage}/></label>
            <div className="controls"><button className="primary" disabled={pending}>{selectedOffer ? 'Сохранить изменения' : 'Опубликовать'}</button><button type="button" className="secondary" onClick={() => setEdit(null)}>Закрыть</button></div>
          </form>}
          {data.offers?.map(offer => <div className="record" key={offer.id}>
            <div><strong>{offer.title}</strong><p>{statuses[offer.status]} · Остаток {offer.quantity}</p></div>
            <div className="controls">
              {data.venue?.approved && (offer.status === 'ACTIVE' || offer.status === 'PAUSED') && <button className="secondary" onClick={() => setEdit(offer)}>Редактировать</button>}
              {data.venue?.approved && offer.status === 'PAUSED' && <button className="secondary" disabled={pending} onClick={() => change({ action: 'resume', id: offer.id }, 'Бокс снова в каталоге')}>Вернуть в каталог</button>}
              {offer.status === 'ACTIVE' && <button className="secondary" disabled={pending} onClick={() => change({ action: 'pause', id: offer.id })}>Пауза</button>}
              <form className="inline-form" onSubmit={event => change({ ...formValues(event), action: 'stock', id: offer.id })}>
                <label>Изменить остаток<input name="delta" type="number" required placeholder="+2 или −1" min="-1000" max="1000"/></label>
                <button className="secondary" disabled={pending}>Применить</button>
              </form>
            </div>
          </div>)}
        </Group>
      </>}

      {data && role === 'ADMIN' && <>
        <Group title="Яндекс Карты">
          <p>{data.mapKeyConfigured ? 'Ключ сохранён.' : 'Ключ пока не добавлен.'} Получите ключ в <a className="catalog-link" href="https://developer.tech.yandex.ru/" target="_blank" rel="noopener noreferrer">кабинете разработчика Яндекса</a>, выбрав продукт «JavaScript API».</p>
          <form onSubmit={event => {
            const form = event.currentTarget;
            const values = formValues(event);
            void run(async () => {
              await api('/api/cabinet', { action: 'yandexMapKey', key: values.key });
              form.reset();
              await load();
            }, 'Ключ сохранён. Откройте каталог и проверьте карту.');
          }}>
            <label>Ключ JavaScript API<input name="key" type="password" autoComplete="off" required minLength={16} maxLength={128}/></label>
            <button className="primary" disabled={pending}>Сохранить ключ</button>
          </form>
          <p><a className="catalog-link" href="/catalog?map=1">Открыть карту в каталоге</a></p>
        </Group>
        <div className="portal-columns portal-stats"><Group title="Аккаунты"><strong className="metric">{data.users?.length}</strong></Group><Group title="Заказы"><strong className="metric">{data.bookings.length}</strong></Group><Group title="Выдано боксов"><strong className="metric">{completed.length}</strong></Group></div>
        <Group title="Заведения">{!data.venues?.length && <p>Заявок пока нет.</p>}{data.venues?.map(venue => <div className="record" key={venue.id}><div><strong>{venue.name}</strong><p>{venue.address} · {venue.owner?.email} · {venue.approved ? 'Одобрено' : 'Не одобрено'}</p><p>{venue.description}</p></div><button className="secondary" disabled={pending} onClick={() => change({ action: 'venueApproval', id: venue.id, enabled: !venue.approved })}>{venue.approved ? 'Снять одобрение' : 'Одобрить'}</button></div>)}</Group>
        <Group title="Предложения">{data.offers?.map(offer => <div className="record" key={offer.id}>
          <div><strong>{offer.title}</strong><p>{offer.venue} · {statuses[offer.status]} · {money(offer.price)}</p><p>{offer.description}</p>{offer.ingredients && <p>Состав: {offer.ingredients}. Аллергены: {offer.allergens}. Хранение: {offer.storage}.</p>}{offer.photo && <img className="moderation-photo" src={offer.photo} alt={offer.title}/>}</div>
          <div className="controls">{offer.status === 'REJECTED' && <button className="secondary" disabled={pending} onClick={() => change({ action: 'offerApproval', id: offer.id, enabled: true }, 'Предложение восстановлено')}>Восстановить</button>}
            {offer.status !== 'REJECTED' && <button className="secondary" disabled={pending} onClick={() => change({ action: 'offerApproval', id: offer.id, enabled: false }, 'Предложение снято с публикации')}>Снять с публикации</button>}</div>
        </div>)}</Group>
        <Group title="Пользователи">{data.users?.map(account => <div className="record" key={account.id}><div><strong>{account.name}</strong><p>{account.email} · {roles[account.role]} · {account.enabled ? 'Активен' : 'Заблокирован'}</p></div>{account.id !== data.user.id && <button className="secondary" disabled={pending} onClick={() => change({ action: 'userEnabled', id: account.id, enabled: !account.enabled })}>{account.enabled ? 'Заблокировать' : 'Разблокировать'}</button>}</div>)}</Group>
      </>}

      {data && <div id="orders"><Group title="Заказы"><button className="secondary" disabled={pending} onClick={() => run(load)}>Обновить</button>
        {role === "CUSTOMER" && <div className="order-tabs tabs" aria-label="Список заказов"><button className={orderTab === "active" ? "active" : ""} onClick={() => setOrderTab("active")}>Активные</button><button className={orderTab === "history" ? "active" : ""} onClick={() => setOrderTab("history")}>История</button></div>}
        {!visibleOrders.length && <p>В этом списке пока нет заказов.</p>}
        {visibleOrders.map(order => <div className="record" key={order.id}>
          <div><strong>№{order.id} · {order.offer.title}</strong><p>{statuses[order.status]} · {money(order.price ?? order.offer.price)} · оплата при получении</p>
          <p>{order.offer.pickup} · {order.offer.address}</p>{role !== 'CUSTOMER' && <p>{order.customer} · {order.phone}</p>}</div>
          {role !== 'ADMIN' && <div className="controls">{(role === 'CUSTOMER' ? order.status === 'PENDING' ? ['CANCELLED'] : [] : transitions[order.status] ?? []).map(status => <button key={status} className="secondary" disabled={pending} onClick={() => change({ action: 'bookingStatus', id: order.id, status })}>{({ CONFIRMED: 'Подтвердить', READY: 'Готов к выдаче', COLLECTED: 'Выдан', CANCELLED: 'Отменить' } as Record<string, string>)[status]}</button>)}</div>}
        </div>)}</Group></div>}
    </main><MobileNav active="profile" accountLink={user ? links[user.role] : "/login"}/></>;
}





