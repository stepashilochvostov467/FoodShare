'use client';

import { useId, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';

const signupUrl = '/login?register=1&role=PARTNER';

export default function PartnerSignup({ label, signedIn }: { label: string; signedIn: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function signOutAndRegister() {
    setPending(true);
    setError('');
    try {
      const response = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout' }),
      });
      if (!response.ok) throw new Error('Не удалось выйти из аккаунта');
      window.location.assign(signupUrl);
    } catch {
      setError('Не удалось выйти из аккаунта. Попробуйте ещё раз.');
      setPending(false);
    }
  }

  if (!signedIn) {
    return <a className="primary" href={signupUrl}>{label}<ArrowRight size={17} aria-hidden="true"/></a>;
  }

  return <>
    <button className="primary" type="button" aria-haspopup="dialog" onClick={() => {
      setError('');
      dialog.current?.showModal();
    }}>{label}<ArrowRight size={17} aria-hidden="true"/></button>
    <dialog
      ref={dialog}
      className="partner-signup-dialog"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={event => { if (pending) event.preventDefault(); }}
    >
      <h2 id={titleId}>Выйти из аккаунта?</h2>
      <p id={descriptionId}>Чтобы зарегистрироваться как партнёр, выйдите из текущего аккаунта. После выхода откроется форма регистрации.</p>
      {error && <p className="notice error" role="alert">{error}</p>}
      <div className="controls partner-signup-actions">
        <button type="button" className="secondary" disabled={pending} onClick={() => dialog.current?.close()}>Остаться в аккаунте</button>
        <button type="button" className="primary" disabled={pending} onClick={() => void signOutAndRegister()}>
          {pending ? 'Выходим из аккаунта…' : 'Выйти и зарегистрироваться'}
        </button>
      </div>
    </dialog>
  </>;
}
