"use client";

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Clock, Gift, Heart, MapPin, Search, ShoppingCart, SlidersHorizontal, X } from 'lucide-react';
import { MobileNav, SiteHeader } from './site-nav';
import OfferMap, { type MapVenue } from './offer-map';
import { kirov } from './map-canvas';
import { cartCount, readCart, saveCart, type Cart } from '../lib/cart';

type Offer = {
  id: number; title: string; venue: string; category: string; description: string;
  price: number; oldPrice: number; quantity: number; pickup: string; address: string; venueId?: number | null;
  photo?: string; ingredients: string; allergens: string; storage: string;
  expiresAt?: string; pickupStart?: string; pickupEnd?: string;
  place?: { name: string; address: string; lat: number | null; lon: number | null; owner?: { phone: string | null } };
};
type Account = { name: string; phone: string | null; role: 'CUSTOMER' | 'PARTNER' | 'ADMIN' };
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
  return demoPhotos.get(offer.title);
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

export default function Storefront({ catalogPage = false, yandexKey, mapVenues = [], showMapInitially = false }: {
  catalogPage?: boolean; yandexKey?: string; mapVenues?: MapVenue[]; showMapInitially?: boolean;
}) {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [account, setAccount] = useState<Account | null>(null);
  const [favorites, setFavorites] = useState<number[]>([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('Все');
  const [maxPrice, setMaxPrice] = useState('');
  const [radius, setRadius] = useState('');
  const [day, setDay] = useState('');
  const [time, setTime] = useState('');
  const [map, setMap] = useState(showMapInitially);
  const [filters, setFilters] = useState(false);
  const [selected, setSelected] = useState<Offer | null>(null);
  const [cart, setCart] = useState<Cart>({});
  const [added, setAdded] = useState(false);
  const [liked, setLiked] = useState<number | null>(null);
  const results = useRef<HTMLDivElement>(null);
  const [cartNotice, setCartNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = async () => setOffers(await request('/api/offers'));

  useEffect(() => {
    const syncCart = () => setCart(readCart());
    syncCart();
    window.addEventListener('foodshare-cart-change', syncCart);
    window.addEventListener('storage', syncCart);
    void load().catch(e => setError(e.message)).finally(() => setLoading(false));
    void request('/api/session').then(async user => {
      setAccount(user);
      if (user?.role === 'CUSTOMER') {
        const data = await request('/api/cabinet');
        setFavorites(data.favorites.map((offer: Offer) => offer.id));
      }
    }).catch(e => setError(e.message));
    return () => {
      window.removeEventListener('foodshare-cart-change', syncCart);
      window.removeEventListener('storage', syncCart);
    };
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

  useEffect(() => {
    if (!catalogPage || loading || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const animation = results.current?.animate(
      [{ opacity: 0.62, transform: 'translateY(4px)' }, { opacity: 1, transform: 'translateY(0)' }],
      { duration: 180, easing: 'ease-out' }
    );
    return () => animation?.cancel();
  }, [catalogPage, filtered, loading]);

  function closeOffer() {
    setSelected(null);
    setError('');
    setAdded(false);
  }

  useEffect(() => {
    if (!added) return;
    const timer = window.setTimeout(closeOffer, 850);
    return () => window.clearTimeout(timer);
  }, [added]);

  useEffect(() => {
    if (!selected) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') closeOffer();
    }
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [selected]);

  const mapOffers = useMemo(() => filtered.flatMap(offer =>
    offer.quantity > 0 && offer.venueId != null
      ? [{ id: offer.id, title: offer.title, venueId: offer.venueId, price: offer.price, quantity: offer.quantity }] : []
  ), [filtered]);
  const accountLink = account?.role === 'ADMIN' ? '/admin' : account?.role === 'PARTNER' ? '/partner' : account ? '/customer' : '/login';

  function open(offer: Offer) {
    setCartNotice('');
    setError('');
    setSelected(offer);
  }

  function addToCart(offer: Offer) {
    const next = readCart();
    const current = next[String(offer.id)] ?? 0;
    if (current >= offer.quantity) {
      setError('В корзине уже всё доступное количество этого бокса');
      return;
    }
    next[String(offer.id)] = current + 1;
    saveCart(next);
    setCart(next);
    setAdded(true);
    setError('');
    setCartNotice('Бокс добавлен в корзину');
  }

  async function favorite(offer: Offer) {
    const enabled = !favorites.includes(offer.id);
    setBusy(true);
    setError('');
    try {
      await request('/api/cabinet', { action: 'favorite', id: offer.id, enabled });
      setLiked(enabled ? offer.id : null);
      setFavorites(previous => enabled ? [...previous, offer.id] : previous.filter(id => id !== offer.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка сохранения');
    } finally { setBusy(false); }
  }

  const prominent = filtered.slice(0, 3);
  const items = catalogPage ? filtered : prominent;
  const active = catalogPage ? 'catalog' : 'home';
  const basketCount = cartCount(cart);
  return <><SiteHeader active={active} accountLink={accountLink} signedIn={!!account} role={account?.role}/>
    <main id="top" className={catalogPage ? 'catalog-screen' : 'home-screen'}>
      {!catalogPage && <div className="wrap home-intro">
        <h1>Еда со смыслом. Выгода рядом.</h1>
        <p>Находите предложения от кафе, пекарен и магазинов Кирова.</p>
        <section className="hero"><div className="hero-copy"><h2>Хорошая еда не должна оказываться в мусорном ведре.</h2><p>Забирайте свежие продукты и готовые блюда рядом со скидкой.</p><div className="actions"><a className="primary" href="/catalog">Найти предложения</a></div></div>
          <div className="hero-photo" aria-hidden="true"/></section>
      </div>}
      <section id="catalog" className="catalog wrap">
        <div className="heading"><div>{catalogPage ? <><h1>Каталог</h1><p>Найдите еду рядом</p></> : <h2>Свежие предложения рядом</h2>}</div>
          <div className="catalog-heading-actions"><a className="secondary cart-link" href="/cart"><ShoppingCart size={17}/>Корзина{basketCount > 0 && <span key={basketCount} className={cartNotice ? 'cart-bump' : undefined}>({basketCount})</span>}</a>{!catalogPage && <a className="catalog-link" href="/catalog">Смотреть все <ArrowRight size={16}/></a>}</div></div>
        {catalogPage && <><div className="toolbar">
          <label className="search"><Search size={18}/><input aria-label="Поиск боксов" placeholder="Поиск по блюду или заведению" value={query} onChange={event => setQuery(event.target.value)}/></label>
          <button className="secondary filters-toggle" aria-expanded={filters} onClick={() => setFilters(!filters)}><SlidersHorizontal size={17}/>Фильтры</button>
          <button className="secondary" aria-expanded={map} aria-controls={map ? 'catalog-map' : undefined} onClick={() => setMap(!map)}><MapPin size={17}/>{map ? 'Скрыть карту' : 'Карта'}</button>
        </div></>}
        {map && <div className="map-panel" id="catalog-map"><OfferMap venues={mapVenues} offers={mapOffers} apiKey={yandexKey} onOpenOffer={id => {
          const offer = filtered.find(item => item.id === id);
          if (offer) open(offer);
        }}/></div>}
        <div className="catalog-layout">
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
        <div ref={results} className="cards">{items.map((offer) => <article id={'box-' + offer.id} className="card" key={offer.id}>
          <div className="card-image"><BoxPhoto offer={offer}/>
            {offer.oldPrice > offer.price && <span className="badge">−{Math.round((1 - offer.price / offer.oldPrice) * 100)}%</span>}<span className="category">{offer.category}</span>
            {account?.role === 'CUSTOMER' && <button className="favorite" aria-label={favorites.includes(offer.id) ? 'Убрать из избранного' : 'В избранное'} aria-pressed={favorites.includes(offer.id)} disabled={busy} onClick={() => favorite(offer)}><Heart className={liked === offer.id ? "heart-pop" : undefined} onAnimationEnd={() => setLiked(null)} size={20}/></button>}
          </div><div className="card-body"><h3><button className="card-title" onClick={() => open(offer)}>{offer.title}</button></h3><div className="venue">{offer.place?.name ?? offer.venue}</div>
            <p className="description">{offer.description}</p><div className="info"><Clock size={15}/>{offer.pickup}</div>
            <div className="info"><MapPin size={15}/>{offer.place?.address ?? offer.address}{distance(offer) !== null && ' · ' + distance(offer)?.toFixed(1) + ' км от центра'}</div>
            <div className="card-bottom"><div><b>{money(offer.price)}</b> {offer.oldPrice > offer.price && <s>{money(offer.oldPrice)}</s>}<small>Осталось: {offer.quantity}</small></div>
              <button onClick={() => open(offer)}>Подробнее <ArrowRight size={15}/></button></div></div></article>)}</div>
        {loading && <p>Загружаем каталог…</p>}{!loading && !filtered.length && !error && <div className="empty">Подходящих боксов пока нет.</div>}
        </div>
        </div>
      </section>
    </main>
    <footer><div className="wrap footer"><p>FoodShare · Спасаем еду вместе</p><div className="account-links"><a href="/for-venues">Для заведений</a><a href={accountLink}>{account ? 'Аккаунт' : 'Вход'}</a></div></div></footer>
    <MobileNav active={active} role={account?.role}/>
    <div key={basketCount} className={cartNotice && !selected ? 'cart-notification' : undefined}>
      <span role="status">{!selected && cartNotice}</span>
      {cartNotice && !selected && <><a className="secondary" href="/cart">В корзину ({basketCount})</a><button type="button" className="secondary icon-button" aria-label="Закрыть уведомление" onClick={() => setCartNotice('')}><X size={17}/></button></>}
    </div>
    {selected && <div className="overlay" onClick={closeOffer}>
      <section className="modal offer-dialog" role="dialog" aria-modal="true" aria-labelledby="box-title" onClick={event => event.stopPropagation()}>
        <button className="close" disabled={busy} onClick={closeOffer} aria-label="Закрыть"><X/></button>
        <h2 id="box-title">{selected.title}</h2>
        <div className="dialog-layout"><div className="dialog-media"><div className="card-image"><BoxPhoto offer={selected}/></div>
          <div className="dialog-summary"><p>{selected.venue} · {selected.address}</p></div></div>
        <div className="dialog-content">
        <div className="modal-note"><b>{money(selected.price)}</b><span>{selected.pickup} · Оплата на сайте</span></div>
        <p>{selected.description}</p><dl className="box-facts"><dt>Состав</dt><dd>{selected.ingredients || 'Не указан'}</dd><dt>Аллергены</dt><dd>{selected.allergens || 'Не указаны'}</dd><dt>Хранение</dt><dd>{selected.storage || 'Не указано'}</dd><dt>Годен до</dt><dd>{selected.expiresAt ? date.format(new Date(selected.expiresAt)) : 'Не указано'}</dd></dl>
          {selected.place?.owner?.phone && <p>Телефон заведения: <a href={'tel:' + selected.place.owner.phone.replace(/[^\d+]/g, '')}>{selected.place.owner.phone}</a></p>}
          {account && account.role !== 'CUSTOMER' ? <p>Для бронирования используйте аккаунт покупателя или выйдите из кабинета.</p>
            : <button className="primary wide add-box" disabled={added || !selected.quantity} onClick={() => addToCart(selected)}>
                {added ? <span className="box-added" role="status"><Check size={19}/>Добавлено</span> : selected.quantity ? 'Добавить в корзину' : 'Боксы закончились'}
              </button>}
        {error && <div className="notice error" role="alert">{error}</div>}
        </div></div>
      </section></div>}
  </>;
}





