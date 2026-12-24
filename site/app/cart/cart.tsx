'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowLeft, Minus, Plus, Trash2 } from 'lucide-react';
import { MobileNav, SiteHeader } from '../site-nav';
import { cartCount, readCart, saveCart, type Cart } from '../../lib/cart';

type Offer = { id: number; title: string; venue: string; price: number; oldPrice: number; quantity: number; pickup: string; address: string };
type Account = { name: string; phone: string | null; role: 'CUSTOMER' | 'PARTNER' | 'ADMIN' };
type ReceiptItem = { id: number; title: string; venue: string; pickup: string; contactPhone?: string | null; quantity: number; price: number; code: string };

const money = (value: number) => new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2 }).format(value / 100);
const receiptKey = 'foodshare_last_receipt';

async function request(path: string, data?: object) {
  const response = await fetch(path, data ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  } : { cache: 'no-store' });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Не удалось выполнить запрос');
  return result;
}

export default function CartPage() {
  const [cart, setCart] = useState<Cart>({});
  const [offers, setOffers] = useState<Offer[]>([]);
  const [account, setAccount] = useState<Account | null>(null);
  const [accountReady, setAccountReady] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const syncCart = () => setCart(readCart());
    syncCart();
    try {
      const savedReceipt = JSON.parse(localStorage.getItem(receiptKey) ?? 'null');
      if (Array.isArray(savedReceipt)) setReceipt(savedReceipt as ReceiptItem[]);
    } catch { /* Ignore damaged browser storage. */ }
    window.addEventListener('foodshare-cart-change', syncCart);
    window.addEventListener('storage', syncCart);
    void Promise.all([
      request('/api/offers').then(setOffers),
      request('/api/session').then(setAccount).finally(() => setAccountReady(true)),
    ]).catch(e => setError(e instanceof Error ? e.message : 'Не удалось загрузить корзину'))
      .finally(() => setLoading(false));
    return () => {
      window.removeEventListener('foodshare-cart-change', syncCart);
      window.removeEventListener('storage', syncCart);
    };
  }, []);

  const items = useMemo(() => Object.entries(cart).map(([id, quantity]) => ({
    id: Number(id), quantity, offer: offers.find(item => item.id === Number(id)),
  })), [cart, offers]);
  const total = items.reduce((sum, item) => sum + (item.offer?.price ?? 0) * item.quantity, 0);
  const accountLink = account?.role === 'ADMIN' ? '/admin' : account?.role === 'PARTNER' ? '/partner' : account ? '/customer' : '/login';

  function setQuantity(id: number, quantity: number) {
    const next = { ...cart };
    if (quantity <= 0) delete next[String(id)];
    else next[String(id)] = quantity;
    saveCart(next);
    setCart(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      const result = await request('/api/bookings', {
        items: items.map(item => ({ offerId: item.id, quantity: item.quantity })),
        customer: values.customer,
        phone: values.phone,
        consent: values.consent === 'on',
      });
      setReceipt(result.orders as ReceiptItem[]);
      localStorage.setItem(receiptKey, JSON.stringify(result.orders));
      saveCart({});
      setCart({});
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось создать заказ');
      await request('/api/offers').then(setOffers).catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }

  return <><SiteHeader active="catalog" signedIn={!!account} accountLink={accountLink}/>
    <main className="wrap cart-page">
      <a className="cart-back" href="/catalog"><ArrowLeft size={17}/> Вернуться в каталог</a>
      <h1>Корзина</h1>
      {loading && <p>Загружаем корзину…</p>}
      {error && <div className="notice error" role="alert">{error}</div>}
      {receipt && <section className="portal-panel pickup-receipt" role="status">
        <h2>Заказ оформлен</h2>
        <p>Покажите партнёру код получения каждой позиции.</p>
        {receipt.map(item => <div className="pickup-receipt-item" key={item.id}>
          <div><strong>№{item.id} · {item.title}</strong><p>{item.venue} · {item.quantity} шт. · {item.pickup}</p>{item.contactPhone && <p>Телефон заведения: <a href={'tel:' + item.contactPhone.replace(/[^\d+]/g, '')}>{item.contactPhone}</a></p>}</div>
          <code className="pickup-code">{item.code}</code>
        </div>)}
        {account?.role === 'CUSTOMER' && <a className="catalog-link" href="/customer#orders">Мои заказы</a>}
        <button type="button" className="secondary" onClick={() => { localStorage.removeItem(receiptKey); setReceipt(null); }}>Я записал код</button>
      </section>}
      {!loading && !receipt && !items.length && <section className="portal-panel"><p>Корзина пуста.</p><a className="primary" href="/catalog">Выбрать боксы</a></section>}
      {!!items.length && <>
        <section className="portal-panel cart-items">
          {items.map(item => <article className="cart-item" key={item.id}>
            <div className="cart-item-main">
              <strong>{item.offer?.title ?? 'Предложение недоступно'}</strong>
              <p>{item.offer ? `${item.offer.venue} · ${item.offer.pickup}` : 'Бокс больше не доступен в каталоге'}</p>
              <strong>{item.offer ? money(item.offer.price * item.quantity) : '—'}</strong>
            </div>
            <div className="cart-item-controls">
              <button type="button" className="secondary icon-button" aria-label="Уменьшить количество" onClick={() => setQuantity(item.id, item.quantity - 1)}><Minus size={16}/></button>
              <span>{item.quantity}</span>
              <button type="button" className="secondary icon-button" aria-label="Увеличить количество" disabled={!item.offer || item.quantity >= item.offer.quantity} onClick={() => setQuantity(item.id, item.quantity + 1)}><Plus size={16}/></button>
              <button type="button" className="secondary icon-button" aria-label="Удалить из корзины" onClick={() => setQuantity(item.id, 0)}><Trash2 size={16}/></button>
            </div>
          </article>)}
          <div className="cart-total"><strong>Итого</strong><strong>{money(total)}</strong></div>
        </section>
        {accountReady && account?.role !== 'CUSTOMER' && <section className="portal-panel">
          {account ? <p>Оформить заказ можно из аккаунта покупателя. Выйдите из текущего аккаунта или войдите как покупатель.</p> : <form onSubmit={submit}>
            <h2>Контакты для заказа</h2>
            <label>Имя<input name="customer" required minLength={2} maxLength={100}/></label>
            <label>Телефон<input name="phone" type="tel" required minLength={7} maxLength={30} autoComplete="tel"/></label>
            <label className="checkbox consent-check"><input name="consent" type="checkbox" required/> Согласен на обработку персональных данных согласно <a href="/personal-data-policy.docx" target="_blank" rel="noopener noreferrer">Политике</a>.</label>
            <button className="primary" disabled={busy || items.some(item => !item.offer)}>{busy ? 'Оформляем…' : `Заказать всё · ${money(total)}`}</button>
          </form>}</section>}
        {accountReady && account?.role === 'CUSTOMER' && <section className="portal-panel"><form onSubmit={submit}>
          <h2>Подтверждение заказа</h2>
          {account.phone ? <p>Телефон из аккаунта: {account.phone}</p> : <label>Телефон для связи<input name="phone" type="tel" required minLength={7} maxLength={30} autoComplete="tel"/></label>}
          <label className="checkbox consent-check"><input name="consent" type="checkbox" required/> Согласен на обработку персональных данных согласно <a href="/personal-data-policy.docx" target="_blank" rel="noopener noreferrer">Политике</a>.</label>
          <button className="primary" disabled={busy || items.some(item => !item.offer)}>{busy ? 'Оформляем…' : `Заказать всё · ${money(total)}`}</button>
        </form></section>}
      </>}
    </main>
    <MobileNav active="catalog" accountLink={accountLink}/>
  </>;
}
