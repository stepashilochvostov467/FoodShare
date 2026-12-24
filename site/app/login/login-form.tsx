'use client';

import { useState, type FormEvent } from 'react';
import { MobileNav, SiteHeader } from '../site-nav';
import { cabinetPath } from '../../lib/cabinet-path';

export default function LoginForm({ initialRegister = false, initialRole = 'CUSTOMER', nextPath }: { initialRegister?: boolean; initialRole?: 'CUSTOMER' | 'PARTNER'; nextPath?: '/cart' | '/orders' }) {
  const [register, setRegister] = useState(initialRegister);
  const [accountRole, setAccountRole] = useState<'CUSTOMER' | 'PARTNER'>(initialRole);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setPending(true);
    setError('');
    try {
      const response = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...fields, action: register ? 'register' : 'login', ...(register ? { consent: fields.consent === 'on' } : {}) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'Не удалось войти');
      const destination = nextPath && result.role === 'CUSTOMER' ? nextPath : cabinetPath[result.role as keyof typeof cabinetPath];
      window.location.replace(destination);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Не удалось подключиться к серверу');
      setPending(false);
    }
  }

  return <><SiteHeader active="profile"/>
    <main className="wrap portal">
      <div className="portal-heading"><h1>{register ? 'Создать аккаунт' : 'Вход в FoodShare'}</h1></div>
      <div className="portal-columns portal-login"><section className="portal-panel">
        {!register && <p>Войди с почтой и паролем. Сайт откроет твой кабинет.</p>}
        {error && <div className="notice error" role="alert">{error}</div>}
        <form key={String(register)} onSubmit={submit}>
          {register && <><label>Тип аккаунта<select name="role" value={accountRole} onChange={event => setAccountRole(event.target.value as 'CUSTOMER' | 'PARTNER')}><option value="CUSTOMER">Покупатель</option><option value="PARTNER">Партнёр</option></select></label>
            <label>Имя<input name="name" required maxLength={160} autoComplete="name"/></label>
            <label>Телефон{accountRole === 'CUSTOMER' ? ' для заказов' : ' заведения'}<input name="phone" type="tel" required minLength={7} maxLength={30} autoComplete="tel"/></label>
            <label className="checkbox consent-check"><input name="consent" type="checkbox" required/> Согласен на обработку персональных данных согласно <a href="/personal-data-policy.docx" target="_blank" rel="noopener noreferrer">Политике</a>.</label></>}
          <label>Почта<input name="email" type="email" required autoComplete="username"/></label>
          <label>Пароль<input name="password" type="password" required minLength={10} maxLength={128} autoComplete={register ? 'new-password' : 'current-password'}/></label>
          <button className="primary" disabled={pending}>{pending ? 'Подождите…' : register ? 'Зарегистрироваться' : 'Войти'}</button>
        </form>
        {!register && <p><a className="catalog-link" href="/reset-password">Забыли пароль?</a></p>}
        <button className="text-button" disabled={pending} onClick={() => {setRegister(!register); setError('');}}>
          {register ? 'У меня уже есть аккаунт' : 'Создать аккаунт'}
        </button>
      </section></div>
    </main>
    <MobileNav/>
  </>;
}

