'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { MobileNav, SiteHeader } from '../site-nav';

export default function ResetPasswordForm({ localOutbox }: { localOutbox: boolean }) {
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setResetToken(window.location.hash.slice(1) || null);
    setReady(true);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setPending(true);
    setError('');
    try {
      const response = await fetch('/api/password-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(resetToken ? { ...values, action: 'reset', token: resetToken } : { ...values, action: 'request' }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'Не удалось выполнить запрос');
      form.reset();
      if (resetToken) window.history.replaceState(null, '', '/reset-password');
      setDone(true);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Не удалось выполнить запрос');
    } finally {
      setPending(false);
    }
  }

  return <>
    <SiteHeader/>
    <main className="wrap portal">
      <div className="portal-heading"><h1>{resetToken ? 'Новый пароль' : 'Восстановление пароля'}</h1></div>
      <div className="portal-columns portal-login"><section className="portal-panel">
        {error && <p className="notice error" role="alert">{error}</p>}
        {done ? <p role="status">{resetToken
          ? 'Пароль изменён. Войдите с новым паролем.'
          : localOutbox
            ? 'Если с этой почтой связан аккаунт покупателя или партнёра, ссылка сохранится в файле password-reset-mail.local.txt на компьютере с сайтом.'
            : 'Если с этой почтой связан аккаунт покупателя или партнёра, на неё придёт ссылка для восстановления. Проверьте также папку «Спам».'
        }</p> : ready && <form onSubmit={submit}>
          {resetToken ? <>
            <label>Новый пароль<input name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={128}/></label>
            <label>Повторите пароль<input name="confirmation" type="password" autoComplete="new-password" required minLength={10} maxLength={128}/></label>
          </> : <label>Почта аккаунта<input name="email" type="email" autoComplete="email" required maxLength={150}/></label>}
          <button className="primary" disabled={pending}>{pending ? 'Подождите…' : resetToken ? 'Сохранить пароль' : 'Отправить ссылку'}</button>
        </form>}
        <div className="controls pickup-receipt-actions">
          <a className="secondary" href="/login">Ко входу</a>
          {resetToken && !done && <a className="catalog-link" href="/reset-password">Запросить новую ссылку</a>}
        </div>
      </section></div>
    </main>
    <MobileNav/>
  </>;
}
