'use client';

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { LogOut } from 'lucide-react';
import { MobileNav, SiteHeader } from '../site-nav';
import VenueAddressField from './venue-address-field';
import ChangePasswordForm from './change-password-form';

type Role = 'CUSTOMER' | 'PARTNER' | 'ADMIN';
type User = { id: number; role: Role; name: string; email: string; phone: string | null; enabled: boolean };
type Venue = { id: number; name: string; address: string; description: string; lat: number | null; lon: number | null; approved: boolean; moderationReason?: string | null; owner?: User };
type Offer = { id: number; title: string; venue: string; category: string; status: string; quantity: number; price: number; oldPrice: number; description: string; ingredients: string; allergens: string; storage: string; pickupStart?: string; pickupEnd?: string; expiresAt?: string; photo?: string; moderationReason?: string | null };
type Booking = { id: number; status: string; customer?: string; phone?: string; quantity: number; pickupCode?: string | null; price?: number; oldPrice?: number; pickupVenue?: string | null; pickupAddress?: string | null; pickupWindow?: string | null; offer: Pick<Offer, 'title' | 'venue' | 'price' | 'oldPrice'> & { pickup: string; address: string; place?: { owner?: { phone: string | null } } } };
type Data = { user: User; mapKeyConfigured?: boolean; venue?: Venue; venues?: Venue[]; users?: User[]; offers?: Offer[]; bookings: Booking[]; favorites?: Offer[] };

const roles = { CUSTOMER: 'Покупатель', PARTNER: 'Партнёр', ADMIN: 'Администратор' };
const links = { CUSTOMER: '/customer', PARTNER: '/partner', ADMIN: '/admin' };
const statuses: Record<string, string> = {
  PENDING: 'Ожидает подтверждения', PAID: 'Оплачен', CONFIRMED: 'Подтверждён', READY: 'Готов к выдаче',
  COLLECTED: 'Выдан', CANCELLED: 'Отменён', EXPIRED: 'Время выдачи истекло', DRAFT: 'Ожидает одобрения заведения',
  ACTIVE: 'Опубликован', PAUSED: 'На паузе', REJECTED: 'Снят администратором', PENDING_REVIEW: 'На проверке у администратора',
};
const transitions: Record<string, string[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'], PAID: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['READY', 'CANCELLED'], READY: ['COLLECTED', 'CANCELLED'],
};
const finishedOrders = new Set(['COLLECTED', 'CANCELLED', 'EXPIRED']);
const needsConfirmation = (order: Booking) => order.status === 'PENDING' || order.status === 'PAID';
const money = (value: number) => new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2 }).format(value / 100);
const priceInput = (kopecks?: number) => kopecks === undefined ? '' : (kopecks / 100).toFixed(2).replace('.', ',');
const localDate = (date?: string) => date ? new Date(new Date(date).getTime() + 3 * 3600000).toISOString().slice(0, 16) : '';
function repeatedOffer(offer: Offer): Offer {
  const now = Date.now();
  const day = 86400000;
  const endTime = offer.pickupEnd ? Date.parse(offer.pickupEnd) : now + day + 3 * 3600000;
  const expiresTime = offer.expiresAt ? Date.parse(offer.expiresAt) : endTime + 3600000;
  const shift = Math.max(0, Math.ceil((now + 3600000 - Math.min(endTime, expiresTime)) / day) * day);
  const end = new Date(endTime + shift);
  return {
    ...offer,
    pickupStart: offer.pickupStart ? new Date(Date.parse(offer.pickupStart) + shift).toISOString() : new Date(end.getTime() - 3 * 3600000).toISOString(),
    pickupEnd: end.toISOString(),
    expiresAt: new Date(expiresTime + shift).toISOString(),
  };
}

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

const moderationDemoPhotos = new Map([
  ['Вечерний бокс с выпечкой', 0], ['Домашний обед с индейкой', 1], ['Овощной набор для рагу', 2],
  ['Гречка с грибами и овощами', 3], ['Хлеб и фокачча', 4], ['Сырники с яблочным пюре', 5],
  ['Фруктовый набор для перекуса', 6], ['Два сэндвича с курицей', 7],
]);

function OfferPhoto({ offer }: { offer: Offer }) {
  const [failed, setFailed] = useState(false);
  const demoIndex = moderationDemoPhotos.get(offer.title);
  if (!offer.photo && demoIndex !== undefined) {
    const position = (demoIndex % 2) * 100 + '% ' + Math.floor(demoIndex / 2) * 100 / 3 + '%';
    return <div className="moderation-demo-image" role="img" aria-label={'Иллюстрация: ' + offer.title}><div className="demo-image-frame" style={{ backgroundPosition: position }}/></div>;
  }
  if (!offer.photo) return <p>Фото не добавлено.</p>;
  if (failed) return <p className="photo-error">Не удалось загрузить фото предложения.</p>;
  return <img className="moderation-photo" src={offer.photo} alt={offer.title} onError={() => setFailed(true)}/>;
}

export default function Portal({ role, customerPage = 'profile', yandexKey }: { role: Role; customerPage?: 'profile' | 'orders'; yandexKey?: string }) {
  const isCustomerOrders = role === 'CUSTOMER' && customerPage === 'orders';
  const [user, setUser] = useState<User | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [edit, setEdit] = useState<Offer | 'new' | null>(null);
  const [copySource, setCopySource] = useState<Offer | null>(null);
  const [orderTab, setOrderTab] = useState<"active" | "history">("active");
  const [partnerTab, setPartnerTab] = useState<'workspace' | 'orders'>('workspace');
  const [reviewFilter, setReviewFilter] = useState<'all' | 'pending'>('all');
  const [moderation, setModeration] = useState<{ kind: 'offer' | 'venue'; id: number } | null>(null);
  const [pickupCodes, setPickupCodes] = useState<Record<number, string>>({});
  const [draftEmail, setDraftEmail] = useState('');

  async function load() {
    const next = await api('/api/session') as User | null;
    setUser(next);
    setData(next?.role === role ? await api('/api/cabinet') : null);
  }

  useEffect(() => {
    load().catch(e => setError(e.message)).finally(() => setReady(true));
  }, [role]);

  useEffect(() => {
    if (role === 'CUSTOMER' && customerPage === 'profile' && window.location.hash === '#orders') {
      window.location.replace('/orders');
    }
  }, [role, customerPage]);

  useEffect(() => {
    if (role !== 'PARTNER') return;
    const syncTab = () => setPartnerTab(window.location.hash === '#orders' ? 'orders' : 'workspace');
    syncTab();
    window.addEventListener('hashchange', syncTab);
    return () => window.removeEventListener('hashchange', syncTab);
  }, [role]);

  const shouldRefreshOrders = (role === 'PARTNER' && !!data)
    || (isCustomerOrders && data?.bookings.some(order => !finishedOrders.has(order.status)));

  useEffect(() => {
    if (!shouldRefreshOrders || pending) return;
    let active = true;
    let refreshing = false;
    async function refreshOrders() {
      if (refreshing || document.hidden) return;
      refreshing = true;
      try {
        const { bookings } = await api('/api/cabinet') as Data;
        if (active) setData(current => current ? { ...current, bookings } : current);
      } catch {
        // The next refresh can recover from a temporary connection error.
      } finally {
        refreshing = false;
      }
    }
    const interval = window.setInterval(refreshOrders, 8000);
    document.addEventListener('visibilitychange', refreshOrders);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', refreshOrders);
    };
  }, [shouldRefreshOrders, pending]);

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

  function submitModeration(event: FormEvent<HTMLFormElement>) {
    if (!moderation) return;
    const values = formValues(event);
    const target = moderation;
    setModeration(null);
    void change({
      action: target.kind === 'offer' ? 'offerApproval' : 'venueApproval',
      id: target.id,
      enabled: false,
      reason: values.reason,
    }, target.kind === 'offer' ? 'Предложение снято с публикации, партнёру отправлена причина' : 'Одобрение снято, партнёру отправлена причина');
  }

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
      const editingOffer = edit !== null && edit !== 'new';
      const resubmit = editingOffer && selectedOffer?.status === 'REJECTED';
      await api('/api/cabinet', {
        ...values,
        action: 'offer',
        id: edit && edit !== 'new' ? edit.id : null,
        copyFromId: !editingOffer ? copySource?.id : null,
        resubmit,
        photo,
      });
      setEdit(null);
      setCopySource(null);
      await load();
    }, editingOffer && selectedOffer?.status === 'REJECTED' ? 'Изменения отправлены администратору на проверку' : copySource ? 'Похожий бокс создан' : selectedOffer ? 'Изменения бокса сохранены' : 'Бокс опубликован в каталоге');
  }

  const completed = data?.bookings.filter(order => order.status === 'COLLECTED') ?? [];
  const visibleOrders = (data?.bookings ?? [])
    .filter(order => role === 'ADMIN' || (orderTab === 'history') === finishedOrders.has(order.status));
  if (role === 'PARTNER' && orderTab === 'active') {
    visibleOrders.sort((a, b) => Number(needsConfirmation(b)) - Number(needsConfirmation(a)) || b.id - a.id);
  }
  const selectedOffer = edit === 'new' ? copySource : edit;
  const editingOffer = edit !== null && edit !== 'new';
  const pendingVenues = data?.venues?.filter(venue => !venue.approved && !venue.moderationReason) ?? [];
  const pendingOffers = data?.offers?.filter(offer => offer.status === 'PENDING_REVIEW') ?? [];
  const sortedVenues = [...(data?.venues ?? [])]
    .filter(venue => reviewFilter === 'all' || (!venue.approved && !venue.moderationReason))
    .sort((a, b) => Number(!b.approved && !b.moderationReason) - Number(!a.approved && !a.moderationReason));
  const sortedOffers = [...(data?.offers ?? [])]
    .filter(offer => reviewFilter === 'all' || offer.status === 'PENDING_REVIEW')
    .sort((a, b) => Number(b.status === 'PENDING_REVIEW') - Number(a.status === 'PENDING_REVIEW'));
  const showLogin = ready && !user;

  const activeSection = role === 'ADMIN' || isCustomerOrders || (role === 'PARTNER' && partnerTab === 'orders') ? 'orders' : 'profile';
  const heading = role === 'ADMIN' ? 'Панель администратора' : role === 'PARTNER' ? 'Кабинет партнёра' : isCustomerOrders ? 'Мои заказы' : 'Мой аккаунт';
  return <><SiteHeader active={activeSection} signedIn={!!user} accountLink={user ? links[user.role] : "/login"} role={role}/>
    <main className="wrap portal">
      <div className="portal-heading"><div><h1>{heading}</h1>
        {user && role !== 'CUSTOMER' && <p>{user.name} · {user.email}</p>}</div>
        {user && !isCustomerOrders && <button className="secondary" disabled={pending} onClick={() => run(async () => {
          await api('/api/session', { action: 'logout' });
          window.location.replace('/login');
        })}><LogOut size={17}/> Выйти</button>}
      </div>
      {!ready && <p>Загрузка…</p>}
      {error && <div className="notice error" role="alert">{error}</div>}
      {message && <div className="notice" role="status">{message}</div>}
      {ready && user && user.role !== role && <div className="notice">Вы вошли как {roles[user.role].toLowerCase()}. <a href={links[user.role]}>Открыть свой кабинет</a> или выйдите и войдите под другой ролью.</div>}
      {showLogin && <a className="catalog-link" href="/login">Войти в FoodShare</a>}

      {data && role === 'PARTNER' && <div className="portal-tabs tabs" aria-label="Разделы кабинета партнёра">
        <button type="button" className={partnerTab === 'workspace' ? 'active' : ''} aria-current={partnerTab === 'workspace' ? 'page' : undefined} onClick={() => { setPartnerTab('workspace'); history.replaceState(null, '', '/partner'); }}>Предложения и заведение</button>
        <button type="button" className={partnerTab === 'orders' ? 'active' : ''} aria-current={partnerTab === 'orders' ? 'page' : undefined} onClick={() => { setOrderTab('active'); setPartnerTab('orders'); history.replaceState(null, '', '/partner#orders'); }}>Заказы покупателей <span className="tab-count" title="Ждут подтверждения">{data.bookings.filter(needsConfirmation).length}</span></button>
      </div>}



      {data && role === 'CUSTOMER' && !isCustomerOrders && <>
        <div className="portal-columns portal-stats customer-stats">
          <Group title="Экономия по полученным заказам"><strong className="metric">{money(completed.reduce((sum, order) => sum + ((order.oldPrice ?? order.offer.oldPrice) - (order.price ?? order.offer.price)) * order.quantity, 0))}</strong></Group>
          <Group title="Спасённые боксы"><strong className="metric">{completed.reduce((sum, order) => sum + order.quantity, 0)}</strong></Group>
          <Group title="Полученные заказы"><strong className="metric">{completed.length}</strong></Group>
        </div>
        <Group title="Мои данные">
          <form className="customer-profile-form" key={data.user.email} onSubmit={event => change({ ...formValues(event), action: 'customerProfile' }, 'Данные сохранены')}>
            <label>Имя<input name="name" required maxLength={160} autoComplete="name" defaultValue={data.user.name}/></label>
            <label>Почта для входа<input name="email" type="email" required maxLength={150} autoComplete="email" defaultValue={data.user.email} onChange={event => setDraftEmail(event.currentTarget.value.trim().toLowerCase())}/></label>
            <label>Телефон для заказов<input name="phone" type="tel" required minLength={7} maxLength={30} autoComplete="tel" defaultValue={data.user.phone ?? ''}/></label>
            {draftEmail && draftEmail !== data.user.email && <label>Текущий пароль для смены почты<input name="currentPassword" type="password" required maxLength={128} autoComplete="current-password"/></label>}
            <div className="controls"><button className="primary" disabled={pending}>Сохранить данные</button></div>
          </form>
        </Group>
      </>}

      {data && role === 'PARTNER' && partnerTab === 'workspace' && <>
        <Group title="Контактный номер"><p>Покупатели увидят этот номер в карточках ваших боксов и смогут позвонить в заведение.</p><form onSubmit={event => change({ ...formValues(event), action: 'accountPhone' }, 'Телефон сохранён')}><label>Телефон<input name="phone" type="tel" required minLength={7} maxLength={30} defaultValue={data.user.phone ?? ''}/></label><button className="primary" disabled={pending}>Сохранить телефон</button></form></Group>
        <Group title="Заведение">
          <p>{data.venue?.approved ? 'Одобрено. Новые боксы сразу появятся в каталоге.' : data.venue ? 'На модерации. После одобрения можно публиковать боксы.' : 'Заполните профиль заведения.'}</p>
          {data.venue?.moderationReason && !data.venue.approved && <div className="notice error"><strong>Причина отказа:</strong> {data.venue.moderationReason}</div>}
          <form onSubmit={event => change({ ...formValues(event), action: 'venue' }, 'Профиль заведения сохранён')}>
            <label>Название<input name="name" required defaultValue={data.venue?.name}/></label>
            <VenueAddressField key={data.venue?.address + ':' + data.venue?.lat} venue={data.venue} yandexKey={yandexKey}/>
            <label>Описание<input name="description" maxLength={600} defaultValue={data.venue?.description}/></label>
            <button className="primary" disabled={pending}>{data.venue?.approved ? 'Сохранить профиль' : 'Отправить на модерацию'}</button>
          </form>
        </Group>
        <div className="portal-columns portal-stats"><Group title="Выдано боксов"><strong className="metric">{completed.reduce((sum, order) => sum + order.quantity, 0)}</strong></Group><Group title="Сумма выданных заказов"><strong className="metric">{money(completed.reduce((sum, order) => sum + (order.price ?? order.offer.price) * order.quantity, 0))}</strong></Group></div>
        <Group title="Предложения">
          {data.venue?.approved && <button className="primary" onClick={() => { setCopySource(null); setEdit('new'); }}>Добавить бокс</button>}
          {edit && data.venue?.approved && <form className="editor" key={edit === 'new' ? copySource ? `copy-${copySource.id}` : 'new' : edit.id} onSubmit={saveOffer}>
            <div className="form-grid">
              <label>Название<input name="title" required defaultValue={selectedOffer?.title}/></label>
              <label>Категория<select name="category" defaultValue={selectedOffer?.category}>{['Выпечка','Готовая еда','Продукты'].map(category => <option key={category}>{category}</option>)}</select></label>
              <label>Цена со скидкой, ₽<input type="text" inputMode="decimal" name="price" required maxLength={10} placeholder="249,90" defaultValue={priceInput(selectedOffer?.price)}/></label>
              <label>Обычная цена, ₽<input type="text" inputMode="decimal" name="oldPrice" required maxLength={10} placeholder="349,90" defaultValue={priceInput(selectedOffer?.oldPrice)}/></label>
              {!editingOffer && <label>Количество<input name="quantity" type="number" required min="1" max="1000" defaultValue="1"/></label>}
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
            <div className="controls"><button className="primary" disabled={pending}>{editingOffer && selectedOffer?.status === 'REJECTED' ? 'Сохранить и отправить на проверку' : editingOffer ? 'Сохранить изменения' : copySource ? 'Создать похожий бокс' : 'Опубликовать'}</button><button type="button" className="secondary" onClick={() => { setEdit(null); setCopySource(null); }}>Закрыть</button></div>
          </form>}
          {data.offers?.map(offer => <div className="record" key={offer.id}>
            <div><strong>{offer.title}</strong><p>{statuses[offer.status]} · Остаток {offer.quantity}</p>{offer.moderationReason && <p className="moderation-reason"><strong>Причина снятия:</strong> {offer.moderationReason}</p>}</div>
            <div className="controls">
              {data.venue?.approved && ['ACTIVE', 'PAUSED', 'REJECTED'].includes(offer.status) && <button className="secondary" onClick={() => { setCopySource(null); setEdit(offer); }}>{offer.status === 'REJECTED' ? 'Редактировать и отправить на проверку' : 'Редактировать'}</button>}
              {data.venue?.approved && <button className="secondary" onClick={() => { setCopySource(repeatedOffer(offer)); setEdit('new'); }}>Повторить</button>}
              {data.venue?.approved && offer.status === 'PAUSED' && <button className="secondary" disabled={pending} onClick={() => change({ action: 'resume', id: offer.id }, 'Бокс снова в каталоге')}>Вернуть в каталог</button>}
              {offer.status === 'ACTIVE' && <button className="secondary" disabled={pending} onClick={() => change({ action: 'pause', id: offer.id })}>Пауза</button>}
              {['ACTIVE', 'PAUSED'].includes(offer.status) && <form className="inline-form" onSubmit={event => change({ ...formValues(event), action: 'stock', id: offer.id })}>
                <label>Изменение остатка, шт.<input name="delta" type="number" required min="-1000" max="1000" aria-describedby={`stock-help-${offer.id}`}/><small className="field-help" id={`stock-help-${offer.id}`}>Положительное число добавляет боксы, отрицательное уменьшает.</small></label>
                <button className="secondary" disabled={pending}>Применить</button>
              </form>}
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
        <div className="portal-columns portal-stats"><Group title="Аккаунты"><strong className="metric">{data.users?.length}</strong></Group><Group title="Заказы"><strong className="metric">{data.bookings.length}</strong></Group><Group title="Выдано боксов"><strong className="metric">{completed.reduce((sum, order) => sum + order.quantity, 0)}</strong></Group></div>
        <section className="portal-panel review-queue" aria-label="Очередь проверки">
          <div><h2>Очередь проверки</h2><p>{pendingVenues.length} заведений и {pendingOffers.length} предложений ждут вашего решения.</p></div>
          <div className="controls review-filter" role="group" aria-label="Фильтр модерации">
            <button type="button" className={reviewFilter === 'pending' ? 'primary' : 'secondary'} aria-pressed={reviewFilter === 'pending'} onClick={() => setReviewFilter('pending')}>Требуют проверки · {pendingVenues.length + pendingOffers.length}</button>
            <button type="button" className={reviewFilter === 'all' ? 'primary' : 'secondary'} aria-pressed={reviewFilter === 'all'} onClick={() => setReviewFilter('all')}>Все записи</button>
          </div>
        </section>
        <Group title={`Заведения · ждут проверки: ${pendingVenues.length}`}>{!sortedVenues.length && <p>{reviewFilter === 'pending' ? 'Нет заведений на проверке.' : 'Заявок пока нет.'}</p>}{sortedVenues.map(venue => {
          const needsReview = !venue.approved && !venue.moderationReason;
          return <div className={'record moderation-record' + (needsReview ? ' needs-review' : '')} key={venue.id}>
          <div><div className="moderation-heading"><strong>{venue.name}</strong>{needsReview && <span className="review-badge">Требует проверки</span>}</div><p>{venue.address} · {venue.owner?.email} · {venue.approved ? 'Одобрено' : 'Не одобрено'}</p><p>{venue.description}</p>{venue.moderationReason && <p className="moderation-reason"><strong>Причина:</strong> {venue.moderationReason}</p>}</div>
          <div className="controls">{venue.approved ? <button className="secondary" disabled={pending} onClick={() => setModeration({ kind: 'venue', id: venue.id })}>Снять одобрение</button> : <><button className="secondary" disabled={pending} onClick={() => change({ action: 'venueApproval', id: venue.id, enabled: true }, 'Заведение одобрено')}>Одобрить</button><button className="secondary" disabled={pending} onClick={() => setModeration({ kind: 'venue', id: venue.id })}>Отказать с причиной</button></>}</div>
          {moderation?.kind === 'venue' && moderation.id === venue.id && <form className="moderation-form" onSubmit={submitModeration}>
            <label>Причина снятия одобрения<textarea name="reason" required minLength={5} maxLength={600} rows={3}/></label>
            <div className="controls"><button className="primary" disabled={pending}>Снять одобрение и отправить</button><button type="button" className="secondary" onClick={() => setModeration(null)}>Отмена</button></div>
          </form>}
        </div>})}</Group>
        <Group title={`Предложения · ждут проверки: ${pendingOffers.length}`}>{!sortedOffers.length && <p>{reviewFilter === 'pending' ? 'Нет предложений на проверке.' : 'Предложений пока нет.'}</p>}{sortedOffers.map(offer => <div className={'record moderation-record' + (offer.status === 'PENDING_REVIEW' ? ' needs-review' : '')} key={offer.id}>
          <div>
            <div className="moderation-heading"><strong>{offer.title}</strong>{offer.status === 'PENDING_REVIEW' && <span className="review-badge">Требует проверки</span>}</div>
            <p>{offer.venue} · {statuses[offer.status]} · {money(offer.price)}</p>
            <p>{offer.description}</p>
            {(offer.ingredients || offer.allergens || offer.storage) && <dl className="box-facts">
              {offer.ingredients && <><dt>Состав</dt><dd>{offer.ingredients}</dd></>}
              {offer.allergens && <><dt>Аллергены</dt><dd>{offer.allergens}</dd></>}
              {offer.storage && <><dt>Хранение</dt><dd>{offer.storage}</dd></>}
            </dl>}
            <OfferPhoto offer={offer}/>
            {offer.moderationReason && <p className="moderation-reason"><strong>Причина:</strong> {offer.moderationReason}</p>}
          </div>
          <div className="controls">{['REJECTED', 'PENDING_REVIEW'].includes(offer.status) && <button className="secondary" disabled={pending} onClick={() => change({ action: 'offerApproval', id: offer.id, enabled: true }, 'Предложение восстановлено')}>{offer.status === 'PENDING_REVIEW' ? 'Одобрить и опубликовать' : 'Разблокировать и опубликовать'}</button>}
            {offer.status !== 'REJECTED' && <button className="secondary" disabled={pending} onClick={() => setModeration({ kind: 'offer', id: offer.id })}>{offer.status === 'DRAFT' ? 'Отклонить с причиной' : 'Снять с публикации'}</button>}
            <button className="secondary" disabled={pending} onClick={() => {
              if (window.confirm(`Удалить предложение «${offer.title}»?`)) void change({ action: 'offerDelete', id: offer.id }, 'Предложение удалено');
            }}>Удалить</button>
          </div>
          {moderation?.kind === 'offer' && moderation.id === offer.id && <form className="moderation-form" onSubmit={submitModeration}>
            <label>Причина снятия с публикации<textarea name="reason" required minLength={5} maxLength={600} rows={3}/></label>
            <div className="controls"><button className="primary" disabled={pending}>Снять и отправить причину</button><button type="button" className="secondary" onClick={() => setModeration(null)}>Отмена</button></div>
          </form>}
        </div>)}</Group>
        <Group title="Пользователи">{data.users?.map(account => <div className="record" key={account.id}><div><strong>{account.name}</strong><p>{account.email} · {roles[account.role]} · {account.enabled ? 'Активен' : 'Заблокирован'}</p></div>{account.id !== data.user.id && <button className="secondary" disabled={pending} onClick={() => change({ action: 'userEnabled', id: account.id, enabled: !account.enabled })}>{account.enabled ? 'Заблокировать' : 'Разблокировать'}</button>}</div>)}</Group>
      </>}

      {data && ((role === 'CUSTOMER' && !isCustomerOrders) || (role === 'PARTNER' && partnerTab === 'workspace')) && <Group title="Изменить пароль"><ChangePasswordForm/></Group>}
      {data && (isCustomerOrders || role === 'ADMIN' || (role === 'PARTNER' && partnerTab === 'orders')) && <div id="orders"><Group title={role === 'PARTNER' ? 'Заказы покупателей' : 'Заказы'}><button className="secondary" disabled={pending} onClick={() => run(load)}>Обновить</button>
        {role !== 'ADMIN' && <div className="order-tabs tabs" aria-label="Список заказов"><button className={orderTab === "active" ? "active" : ""} onClick={() => setOrderTab("active")}>Активные</button><button className={orderTab === "history" ? "active" : ""} onClick={() => setOrderTab("history")}>История</button></div>}
        {!visibleOrders.length && <p>В этом списке пока нет заказов.</p>}
        {visibleOrders.map(order => <div className="record" key={order.id}>
          <div><strong>№{order.id} · {order.offer.title}</strong><p>{statuses[order.status]} · {order.quantity} шт. · {money((order.price ?? order.offer.price) * order.quantity)}</p>
          <p>{order.pickupVenue ?? order.offer.venue} · {order.pickupWindow ?? order.offer.pickup} · {order.pickupAddress ?? order.offer.address}</p>
          {role === 'CUSTOMER' && (order.status === 'PENDING' || order.status === 'PAID') && <p>Код появится, когда заведение подтвердит заказ.</p>}
          {role === 'CUSTOMER' && order.offer.place?.owner?.phone && <p>Телефон заведения: <a href={'tel:' + order.offer.place.owner.phone.replace(/[^\d+]/g, '')}>{order.offer.place.owner.phone}</a></p>}
          {role === 'PARTNER' && <p>Покупатель: {order.customer} · {order.phone && <a href={'tel:' + order.phone.replace(/[^\d+]/g, '')}>Позвонить: {order.phone}</a>}</p>}
          {role === 'ADMIN' && <p>{order.customer} · {order.phone}</p>}
          {role === 'CUSTOMER' && order.pickupCode && (order.status === 'CONFIRMED' || order.status === 'READY') && <p className="pickup-code-line">Код получения: <code>{order.pickupCode}</code></p>}</div>
          {role !== 'ADMIN' && <div className="controls">{(role === 'CUSTOMER' ? (order.status === 'PENDING' || order.status === 'PAID') ? ['CANCELLED'] : [] : (transitions[order.status] ?? []).filter(status => status !== 'COLLECTED')).map(status => <button key={status} className="secondary" disabled={pending} onClick={() => {
            if (status === 'CANCELLED' && !window.confirm(`Отменить заказ №${order.id}? Бронь будет снята, а боксы вернутся в наличие.`)) return;
            void change({ action: 'bookingStatus', id: order.id, status });
          }}>{status === 'CANCELLED' ? 'Отменить заказ' : ({ CONFIRMED: 'Подтвердить', READY: 'Готов к выдаче' } as Record<string, string>)[status]}</button>)}
            {role === 'PARTNER' && order.status === 'READY' && <form className="inline-form pickup-verify" onSubmit={event => {
              const values = formValues(event);
              void change({ action: 'bookingStatus', id: order.id, status: 'COLLECTED', pickupCode: values.pickupCode }, 'Код подтверждён, бокс выдан');
              setPickupCodes(previous => ({ ...previous, [order.id]: '' }));
            }}>
              <label>Код от покупателя<input name="pickupCode" inputMode="numeric" pattern="[0-9]{6}" minLength={6} maxLength={6} required value={pickupCodes[order.id] ?? ''} onChange={event => setPickupCodes(previous => ({ ...previous, [order.id]: event.target.value.replace(/\D/g, '').slice(0, 6) }))}/></label>
              <button className="secondary" disabled={pending}>Проверить и выдать</button>
            </form>}</div>}
        </div>)}</Group></div>}
      {data && isCustomerOrders && <Group title="Избранное">
        {!data.favorites?.length && <p>Сохраните понравившиеся боксы в <a className="catalog-link" href="/catalog">каталоге</a>.</p>}
        {data.favorites?.map(offer => <div className="record" key={offer.id}>
          <a href={'/catalog#box-' + offer.id}>{offer.title}</a>
          <button className="secondary" disabled={pending} onClick={() => change({ action: 'favorite', id: offer.id, enabled: false })}>Убрать из избранного</button>
        </div>)}
      </Group>}
    </main><MobileNav active={activeSection} role={role}/></>;
}





