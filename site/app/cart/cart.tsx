'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowLeft, Minus, Plus, Trash2 } from 'lucide-react';
import { MobileNav, SiteHeader } from '../site-nav';
import { cartCount, readCart, saveCart, type Cart } from '../../lib/cart';

type Offer = { id: number; title: string; venue: string; venueId?: number | null; price: number; oldPrice: number; quantity: number; pickup: string; address: string; place?: { name: string; address: string } | null };
type Account = { name: string; phone: string | null; role: 'CUSTOMER' | 'PARTNER' | 'ADMIN' };
type ReceiptItem = { id: number; title: string; venue: string; address: string; pickup: string; contactPhone?: string | null; quantity: number; price: number };

class CartStockError extends Error {
  constructor(message: string, public offerId: number, public available: number) {
    super(message);
  }
}

const money = (value: number) => new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2 }).format(value / 100);

async function request(path: string, data?: object) {
  const response = await fetch(path, data ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  } : { cache: 'no-store' });
  const result = await response.json();
  if (response.status === 409 && typeof result.offerId === 'number' && typeof result.available === 'number') {
    throw new CartStockError(result.error, result.offerId, result.available);
  }
  if (!response.ok) throw new Error(result.error ?? 'Не удалось выполнить запрос');
  return result;
}

export default function CartPage() {
  const [cart, setCart] = useState<Cart>({});
  const [offers, setOffers] = useState<Offer[]>([]);
  const [account, setAccount] = useState<Account | null>(null);
  const [accountReady, setAccountReady] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptItem[] | null>(null);
  const [paymentStep, setPaymentStep] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [checkoutPhone, setCheckoutPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState<Record<number, number>>({});
  const [knownOffers, setKnownOffers] = useState<Record<number, Offer>>({});

  useEffect(() => {
    const syncCart = () => setCart(readCart());
    syncCart();
    try { localStorage.removeItem('foodshare_last_receipt'); } catch { /* Storage may be disabled. */ }
    window.addEventListener('foodshare-cart-change', syncCart);
    window.addEventListener('storage', syncCart);
    void Promise.all([
      refreshOffers(),
      request('/api/session').then(setAccount).finally(() => setAccountReady(true)),
    ]).catch(e => setError(e instanceof Error ? e.message : 'Не удалось загрузить корзину'))
      .finally(() => setLoading(false));
    return () => {
      window.removeEventListener('foodshare-cart-change', syncCart);
      window.removeEventListener('storage', syncCart);
    };
  }, []);

  async function refreshOffers() {
    const updated = await request('/api/offers') as Offer[];
    setOffers(updated);
    setKnownOffers(previous => ({ ...previous, ...Object.fromEntries(updated.map(offer => [offer.id, offer])) }));
    setUnavailable({});
  }

  const items = useMemo(() => Object.entries(cart).map(([id, quantity]) => {
    const offerId = Number(id);
    const offer = offers.find(item => item.id === offerId);
    return { id: offerId, quantity, offer, details: offer ?? knownOffers[offerId], available: unavailable[offerId] ?? offer?.quantity ?? 0 };
  }), [cart, offers, knownOffers, unavailable]);
  const groups = new Map<string, { venue: string; address: string; items: typeof items }>();
  for (const item of items) {
    const details = item.details;
    const venue = details?.place?.name ?? details?.venue ?? 'Недоступные позиции';
    const address = details?.place?.address ?? details?.address ?? '';
    const groupKey = JSON.stringify([details?.venueId ?? null, venue, address]);
    const group = groups.get(groupKey);
    if (group) group.items.push(item);
    else groups.set(groupKey, { venue, address, items: [item] });
  }
  const total = items.reduce((sum, item) => sum + (item.offer?.price ?? 0) * item.quantity, 0);
  const hasShortages = items.some(item => item.quantity > item.available);
  const accountLink = account?.role === 'ADMIN' ? '/admin' : account?.role === 'PARTNER' ? '/partner' : account ? '/customer' : '/login';

  function setQuantity(id: number, quantity: number) {
    const next = { ...cart };
    if (quantity <= 0) delete next[String(id)];
    else next[String(id)] = quantity;
    saveCart(next);
    setCart(next);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || busy || hasShortages) return;
    const values = new FormData(event.currentTarget);
    setConsentAccepted(values.get('consent') === 'on');
    setCheckoutPhone(String(values.get('phone') ?? ''));
    setPaymentStep(true);
    setError('');
  }

  async function completePayment() {
    if (loading || busy || hasShortages) return;
    setBusy(true);
    setError('');
    try {
      const result = await request('/api/bookings', {
        items: items.map(item => ({ offerId: item.id, quantity: item.quantity })),
        consent: consentAccepted,
        phone: checkoutPhone,
      });
      setReceipt(result.orders as ReceiptItem[]);
      setPaymentStep(false);
      saveCart({});
      setCart({});
    } catch (e) {
      if (e instanceof CartStockError) {
        setUnavailable(previous => ({ ...previous, [e.offerId]: e.available }));
        setError(`${e.message} Проверьте выделенные позиции в корзине.`);
        await refreshOffers().catch(() => undefined);
      } else {
        setError(e instanceof Error ? e.message : 'Не удалось создать заказ');
      }
    } finally {
      setBusy(false);
    }
  }

  async function switchToCustomer() {
    setBusy(true);
    setError('');
    try {
      await request('/api/session', { action: 'logout' });
      window.location.replace('/login?register=1&next=%2Fcart');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось выйти из аккаунта');
      setBusy(false);
    }
  }

  return <><SiteHeader active="catalog" signedIn={!!account} accountLink={accountLink} role={account?.role}/>
    <main className="wrap cart-page">
      <a className="cart-back" href="/catalog"><ArrowLeft size={17}/> Вернуться в каталог</a>
      <h1>Корзина</h1>
      {loading && <p>Загружаем корзину…</p>}
      {error && <div className="notice error" role="alert">{error}</div>}
      {receipt && <section className="portal-panel pickup-receipt" role="status">
        <h2>{receipt.length === 1 ? 'Заказ оплачен' : 'Заказы оплачены'}</h2>
        <p>Код получения появится в разделе «Мои заказы» после подтверждения заведением. Дождитесь статуса «Готов к выдаче» перед визитом.</p>
        {receipt.map(item => <div className="pickup-receipt-item" key={item.id}>
          <div><strong>№{item.id} · {item.title}</strong><p>{item.venue} · {item.quantity} шт. · {item.pickup}</p><p>{item.address}</p>{item.contactPhone && <p>Телефон заведения: <a href={'tel:' + item.contactPhone.replace(/[^\d+]/g, '')}>{item.contactPhone}</a></p>}</div>
          <strong>{money(item.price)}</strong>
        </div>)}
        <div className="controls pickup-receipt-actions">
          {account?.role === 'CUSTOMER' && <a className="secondary" href="/orders">Мои заказы</a>}
          <a className="secondary" href="/catalog">Вернуться в каталог</a>
        </div>
      </section>}
      {!loading && !receipt && !items.length && <section className="portal-panel"><p>Корзина пуста.</p><a className="primary" href="/catalog">Выбрать боксы</a></section>}
      {!!items.length && <>
        <section className="portal-panel cart-items">
          {groups.size > 1 && <p>У каждого заведения свой адрес и время самовывоза.</p>}
          {[...groups.entries()].map(([key, group]) => <section className="cart-venue-group" key={key}>
            <h2>{group.venue}</h2>
            {group.address && <p className="cart-venue-address">{group.address}</p>}
            {group.items.map(item => <article className={`cart-item${!loading && item.quantity > item.available ? ' cart-item-shortage' : ''}`} key={item.id}>
            <div className="cart-item-main">
              <strong>{item.details?.title ?? `Бокс №${item.id}`}</strong>
              {item.details?.pickup && <p>Выдача {item.details.pickup}</p>}
              <strong>{item.offer ? money(item.offer.price * item.quantity) : '—'}</strong>
              {!loading && item.quantity > item.available && <p className="cart-stock-note">Доступно {item.available} шт. {item.available ? 'Уменьшите количество.' : 'Удалите позицию из корзины.'}</p>}
            </div>
            <div className="cart-item-controls">
              <button type="button" className="secondary icon-button" aria-label="Уменьшить количество" disabled={busy} onClick={() => setQuantity(item.id, item.quantity - 1)}><Minus size={16}/></button>
              <span>{item.quantity}</span>
              <button type="button" className="secondary icon-button" aria-label="Увеличить количество" disabled={busy || item.quantity >= item.available} onClick={() => setQuantity(item.id, item.quantity + 1)}><Plus size={16}/></button>
              <button type="button" className="secondary icon-button" aria-label="Удалить из корзины" disabled={busy} onClick={() => setQuantity(item.id, 0)}><Trash2 size={16}/></button>
            </div>
            </article>)}
          </section>)}
          <div className="cart-total"><strong>Итого</strong><strong>{money(total)}</strong></div>
        </section>
        {accountReady && !account && <section className="portal-panel checkout-gate">
          <h2>Войдите или создайте аккаунт</h2>
          <p>Оформление заказа доступно покупателям с аккаунтом. Корзина сохранится, пока вы регистрируетесь или входите.</p>
          <div className="controls"><a className="primary" href="/login?register=1&next=%2Fcart">Зарегистрироваться</a><a className="secondary" href="/login?next=%2Fcart">У меня уже есть аккаунт</a></div>
        </section>}
        {accountReady && account && account.role !== 'CUSTOMER' && <section className="portal-panel checkout-gate">
          <h2>Войдите как покупатель</h2>
          <p>Заказать боксы можно из аккаунта покупателя. Текущий аккаунт заведения или администратора для покупки не подходит.</p>
          <div className="controls"><button type="button" className="primary" disabled={busy} onClick={() => void switchToCustomer()}>Выйти и создать аккаунт покупателя</button></div>
        </section>}
        {accountReady && account?.role === 'CUSTOMER' && !paymentStep && <section className="portal-panel"><form onSubmit={submit}>
          <h2>Подтверждение заказа</h2>
          {account.phone ? <p>Телефон для связи: {account.phone}</p> : <label>Телефон для связи<input name="phone" type="tel" required minLength={7} maxLength={30} autoComplete="tel"/></label>}
          <label className="checkbox consent-check"><input name="consent" type="checkbox" required/> Согласен на обработку персональных данных согласно <a href="/personal-data-policy.docx" target="_blank" rel="noopener noreferrer">Политике</a>.</label>
          <button className="primary checkout-submit" disabled={busy || loading || hasShortages}>Перейти к оплате · {money(total)}</button>
        </form></section>}
        {accountReady && account?.role === 'CUSTOMER' && paymentStep && <section className="portal-panel mock-payment">
          <h2>Оплата заказа</h2>
          <p className="payment-notice">Подтвердите оплату на сайте. Деньги не списываются.</p>
          <div className="payment-summary"><span>К оплате</span><strong>{money(total)}</strong></div>
          <div className="controls"><button type="button" className="primary checkout-submit" disabled={busy || loading || hasShortages} onClick={() => void completePayment()}>{busy ? 'Обрабатываем оплату…' : 'Оплатить заказ'}</button><button type="button" className="secondary" disabled={busy} onClick={() => setPaymentStep(false)}>Назад к заказу</button></div>
        </section>}
      </>}
    </main>
    <MobileNav active="catalog" role={account?.role}/>
  </>;
}
