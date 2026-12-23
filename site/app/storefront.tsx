"use client";

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowRight, Clock, Gift, Heart, MapPin, Search, SlidersHorizontal, X } from 'lucide-react';
import { MobileNav, SiteHeader } from './site-nav';
import OfferMap, { kirov } from './offer-map';

type Offer = {
  id: number; title: string; venue: string; category: string; description: string;
  price: number; oldPrice: number; quantity: number; pickup: string; address: string;
  photo?: string; ingredients: string; allergens: string; storage: string;
  expiresAt?: string; pickupStart?: string; pickupEnd?: string;
  place?: { name: string; address: string; lat: number | null; lon: number | null };
};
type Account = { name: string; role: 'CUSTOMER' | 'PARTNER' | 'ADMIN' };
const money = (value: number) => new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2 }).format(value / 100);
const date = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Moscow' });

async function request(path: string, data?: object) {
  const response = await fetch(path, data ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  } : { cache: 'no-store' });
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  return result;
}

function distance(offer: Offer) {
  if (offer.place?.lat == null || offer.place.lon == null) return null;
  const rad = Math.PI / 180;
  const a = Math.sin((offer.place.lat - kirov[0]) * rad / 2) ** 2
    + Math.cos(kirov[0] * rad) * Math.cos(offer.place.lat * rad) * Math.sin((offer.place.lon - kirov[1]) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, a)));
}

const demoPhotos = new Map([
  ['Вечерний бокс с выпечкой', 0],
  ['Домашний обед с индейкой', 1],
  ['Овощной набор для рагу', 2],
  ['Гречка с грибами и овощами', 3],
  ['Хлеб и фокачча', 4],
  ['Сырники с яблочным пюре', 5],
  ['Фруктовый набор для перекуса', 6],
  ['Два сэндвича с курицей', 7],
]);

function demoPhotoIndex(offer: Offer) {
  return offer.venue.endsWith('· демо') ? demoPhotos.get(offer.title) : undefined;
}

function BoxPhoto({ offer }: { offer: Offer }) {
  if (offer.photo) return <img src={offer.photo} alt={offer.title}/>;
  const index = demoPhotoIndex(offer);
  if (index === undefined) return <Gift className="gift-placeholder" size={54} strokeWidth={1.35} aria-hidden="true"/>;
  const backgroundPosition = (index % 2) * 100 + '% ' + Math.floor(index / 2) * 100 / 3 + '%';
  return <div className="demo-image-window" role="img" aria-label={'Иллюстрация: ' + offer.title}>
    <div className="demo-image-frame" style={{ backgroundPosition }}/>
  </div>;
}

export default function Storefront({ catalogPage = false, yandexKey }: { catalogPage?: boolean; yandexKey?: string }) {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [account, setAccount] = useState<Account | null>(null);
  const [favorites, setFavorites] = useState<number[]>([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('Все');
  const [maxPrice, setMaxPrice] = useState('');
  const [radius, setRadius] = useState('');
  const [day, setDay] = useState('');
  const [time, setTime] = useState('');
  const [map, setMap] = useState(false);
  const [filters, setFilters] = useState(false);
  const [selected, setSelected] = useState<Offer | null>(null);
  const [checkout, setCheckout] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<{ id: number } | null>(null);
  const load = async () => setOffers(await request('/api/offers'));

  useEffect(() => {
    if (catalogPage && new URLSearchParams(window.location.search).get('map') === '1') setMap(true);
    void load().catch(e => setError(e.message)).finally(() => setLoading(false));
    void request('/api/session').then(async user => {
      setAccount(user);
      if (user?.role === 'CUSTOMER') {
        const data = await request('/api/cabinet');
        setFavorites(data.favorites.map((offer: Offer) => offer.id));
      }
    }).catch(e => setError(e.message));
  }, []);

  const filtered = useMemo(() => offers.filter(offer => {
    if (category !== 'Все' && offer.category !== category) return false;
    if (!`${offer.title} ${offer.venue} ${offer.address}`.toLowerCase().includes(query.trim().toLowerCase())) return false;
    if (maxPrice && offer.price > Number(maxPrice) * 100) return false;
    const km = distance(offer);
    if (radius && (km == null || km > Number(radius))) return false;
    if (day) {
      const start = new Date(day + 'T' + (time || '00:00') + ':00+03:00').getTime();
      const end = time ? start : start + 86400000;
      if (!offer.pickupStart || !offer.pickupEnd || +new Date(offer.pickupStart) > end || +new Date(offer.pickupEnd) <= start) return false;
    }
    return true;
  }), [offers, category, query, maxPrice, radius, day, time]);

  const points = useMemo(() => filtered.flatMap(offer =>
    offer.quantity > 0 && offer.place?.lat != null && offer.place.lon != null
      ? [{ id: offer.id, title: offer.title, venue: offer.place.name, price: offer.price, quantity: offer.quantity, lat: offer.place.lat, lon: offer.place.lon }] : []
  ), [filtered]);
  const accountLink = account?.role === 'ADMIN' ? '/admin' : account?.role === 'PARTNER' ? '/partner' : account ? '/customer' : '/login';

  function open(offer: Offer) {
    setError(''); setSelected(offer); setCheckout(false);
  }

  async function book(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true); setError('');
    try {
      setReceipt(await request('/api/bookings', { ...data, offerId: selected.id }));
      setSelected(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось создать бронь');
    } finally { setBusy(false); }
  }

  async function favorite(offer: Offer) {
    const enabled = !favorites.includes(offer.id);
    setBusy(true);
    setError('');
    try {
      await request('/api/cabinet', { action: 'favorite', id: offer.id, enabled });
      setFavorites(previous => enabled ? [...previous, offer.id] : previous.filter(id => id !== offer.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка сохранения');
    } finally { setBusy(false); }
  }

  const prominent = filtered.slice(0, 3);
  const items = catalogPage ? filtered : prominent;
  const active = catalogPage ? 'catalog' : 'home';
  return <><SiteHeader active={active} accountLink={accountLink} signedIn={!!account}/>
    <main id="top" className={catalogPage ? 'catalog-screen' : 'home-screen'}>
      {!catalogPage && <div className="wrap home-intro">
        <h1>Еда со смыслом. Выгода рядом.</h1>
        <p>Находите предложения от кафе, пекарен и магазинов Кирова.</p>
        <section className="hero"><div className="hero-copy"><h2>Хорошая еда не должна оказываться в мусорном ведре.</h2><p>Забирайте свежие продукты и готовые блюда рядом со скидкой.</p><div className="actions"><a className="primary" href="/catalog">Найти предложения</a></div></div>
          <div className="hero-photo" aria-hidden="true"/></section>
      </div>}
      <section id="catalog" className="catalog wrap">
        <div className="heading"><div>{catalogPage ? <><h1>Каталог</h1><p>Найдите еду рядом</p></> : <h2>Свежие предложения рядом</h2>}</div>
          {!catalogPage && <a className="catalog-link" href="/catalog">Смотреть все <ArrowRight size={16}/></a>}</div>
        {catalogPage && <><div className="toolbar">
          <label className="search"><Search size={18}/><input aria-label="Поиск боксов" placeholder="Поиск по блюду или заведению" value={query} onChange={event => setQuery(event.target.value)}/></label>
          <button className="secondary filters-toggle" aria-expanded={filters} onClick={() => setFilters(!filters)}><SlidersHorizontal size={17}/>Фильтры</button>
          <button className="secondary" onClick={() => setMap(!map)}><MapPin size={17}/>{map ? 'Скрыть карту' : 'Карта'}</button>
        </div></>}
        <div className={'catalog-layout' + (map ? ' with-map' : '')}>
        {catalogPage && <aside className={'catalog-filters' + (filters ? ' expanded' : '')}>
          <div className="filter-title">Фильтры</div>
          <label>Категория<select value={category} onChange={event => setCategory(event.target.value)}>{['Все','Выпечка','Готовая еда','Продукты'].map(item => <option key={item}>{item}</option>)}</select></label>
          <label>Цена до, ₽<input type="number" min="0" value={maxPrice} onChange={event => setMaxPrice(event.target.value)}/></label>
          <label>От центра Кирова<select value={radius} onChange={event => setRadius(event.target.value)}><option value="">Любое расстояние</option><option value="1">До 1 км</option><option value="3">До 3 км</option><option value="10">До 10 км</option></select></label>
          <label>Дата выдачи<input type="date" value={day} onChange={event => setDay(event.target.value)}/></label>
          <label>Время выдачи<input type="time" value={time} disabled={!day} onChange={event => setTime(event.target.value)}/></label>
          <button className="secondary" onClick={() => {setCategory('Все');setMaxPrice('');setRadius('');setDay('');setTime('')}}>Сбросить фильтры</button>
        </aside>}
        <div className="catalog-results">
        {catalogPage && <h2>Предложения рядом</h2>}
        {error && !selected && <div className="notice error" role="alert">{error}</div>}
        {receipt && <div className="notice" role="status"><strong>Бронь №{receipt.id} создана</strong><p>Оплата при получении.</p>{account?.role === 'CUSTOMER' && <a href="/customer#orders">Мои заказы</a>}</div>}
        <div className="cards">{items.map((offer) => <article id={'box-' + offer.id} className="card" key={offer.id}>
          <div className="card-image"><BoxPhoto offer={offer}/>
            {offer.oldPrice > offer.price && <span className="badge">−{Math.round((1 - offer.price / offer.oldPrice) * 100)}%</span>}<span className="category">{offer.category}</span>
            {account?.role === 'CUSTOMER' && <button className="favorite" aria-label={favorites.includes(offer.id) ? 'Убрать из избранного' : 'В избранное'} aria-pressed={favorites.includes(offer.id)} disabled={busy} onClick={() => favorite(offer)}><Heart size={20} fill={favorites.includes(offer.id) ? 'currentColor' : 'none'}/></button>}
          </div><div className="card-body">{offer.venue.endsWith("· демо") && <span className="demo-label">Учебное предложение</span>}<h3><button className="card-title" onClick={() => open(offer)}>{offer.title}</button></h3><div className="venue">{offer.place?.name ?? offer.venue}</div>
            <p className="description">{offer.description}</p><div className="info"><Clock size={15}/>{offer.pickup}</div>
            <div className="info"><MapPin size={15}/>{offer.place?.address ?? offer.address}{distance(offer) !== null && ' · ' + distance(offer)?.toFixed(1) + ' км от центра'}</div>
            <div className="card-bottom"><div><b>{money(offer.price)}</b> {offer.oldPrice > offer.price && <s>{money(offer.oldPrice)}</s>}<small>Осталось: {offer.quantity}</small></div>
              <button onClick={() => open(offer)}>Подробнее <ArrowRight size={15}/></button></div></div></article>)}</div>
        {loading && <p>Загружаем каталог…</p>}{!loading && !filtered.length && !error && <div className="empty">Подходящих боксов пока нет.</div>}
        </div>
        {map && <div className="map-panel"><OfferMap points={points} apiKey={yandexKey} onOpenOffer={id => { const offer = filtered.find(item => item.id === id); if (offer) open(offer); }}/></div>}
        </div>
      </section>
    </main>
    <footer><div className="wrap footer"><p>FoodShare · Спасаем еду вместе</p><div className="account-links"><a href="/partner">Для заведений</a><a href="/login">Вход</a></div></div></footer>
    <MobileNav active={active} accountLink={accountLink}/>
    {selected && <div className="overlay" onClick={() => { if (!busy) { setSelected(null); setError(''); } }}>
      <section className={checkout ? "modal offer-dialog checkout-dialog" : "modal offer-dialog"} role="dialog" aria-modal="true" aria-labelledby="box-title" onClick={event => event.stopPropagation()}>
        <button className="close" disabled={busy} onClick={() => { setSelected(null); setError(''); }} aria-label="Закрыть"><X/></button>
        <h2 id="box-title">{checkout ? 'Оформление заказа' : selected.title}</h2>
        <div className="dialog-layout"><div className="dialog-media"><div className="card-image"><BoxPhoto offer={selected}/></div>{!selected.photo && demoPhotoIndex(selected) !== undefined && <p className="demo-photo-caption">Иллюстрация учебного предложения</p>}
          <div className="dialog-summary">{checkout && <h3>{selected.title}</h3>}<p>{selected.venue} · {selected.address}</p></div></div>
        <div className="dialog-content">
        <div className="modal-note"><b>{money(selected.price)}</b><span>{selected.pickup} · Оплата при получении</span></div>
        {!checkout ? <><p>{selected.description}</p><dl className="box-facts"><dt>Состав</dt><dd>{selected.ingredients || 'Не указан'}</dd><dt>Аллергены</dt><dd>{selected.allergens || 'Не указаны'}</dd><dt>Хранение</dt><dd>{selected.storage || 'Не указано'}</dd><dt>Годен до</dt><dd>{selected.expiresAt ? date.format(new Date(selected.expiresAt)) : 'Не указано'}</dd></dl>
          {account && account.role !== 'CUSTOMER' ? <p>Для бронирования используйте аккаунт покупателя или выйдите из кабинета.</p>
            : <button className="primary wide" disabled={!selected.quantity} onClick={() => setCheckout(true)}>{selected.quantity ? 'Забронировать' : 'Боксы закончились'}</button>}</>
        : <form onSubmit={book}>{!account && <label>Имя<input name="customer" required minLength={2} maxLength={100}/></label>}<label>Телефон для связи<input type="tel" name="phone" required maxLength={30}/></label>
          <button className="primary wide" disabled={busy}>Подтвердить бронь</button></form>}
        {error && <div className="notice error" role="alert">{error}</div>}
        </div></div>
      </section></div>}
  </>;
}





