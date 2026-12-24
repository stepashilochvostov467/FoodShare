'use client';

import { useState, type FormEvent } from 'react';

export default function ChangePasswordForm() {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setPending(true);
    setMessage('');
    setError('');
    try {
      const response = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...values, action: 'changePassword' }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'Не удалось изменить пароль');
      form.reset();
      setMessage('Пароль изменён. На других устройствах потребуется войти заново.');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Не удалось изменить пароль');
    } finally {
      setPending(false);
    }
  }

  return <form className="customer-profile-form" onSubmit={submit}>
    {error && <p className="notice error" role="alert">{error}</p>}
    {message && <p className="notice" role="status">{message}</p>}
    <label>Текущий пароль<input name="currentPassword" type="password" autoComplete="current-password" required maxLength={128}/></label>
    <label>Новый пароль<input name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={128}/></label>
    <label>Повторите новый пароль<input name="confirmation" type="password" autoComplete="new-password" required minLength={10} maxLength={128}/></label>
    <button className="primary" disabled={pending}>{pending ? 'Сохраняем…' : 'Изменить пароль'}</button>
  </form>;
}
