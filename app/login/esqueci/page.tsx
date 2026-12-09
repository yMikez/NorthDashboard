'use client';

import { useEffect, useId, useState, type FormEvent } from 'react';
import { AuthCard, AuthMessage, authInput, authLabel, authSub, authSubmit, authTitle } from '../AuthCard';

// /login/esqueci — pede o link de redefinição de senha por e-mail. A
// resposta é sempre a mesma (não revela se o e-mail tem conta).

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const errId = useId();

  useEffect(() => {
    const e = new URL(window.location.href).searchParams.get('email');
    if (e) setEmail(e);
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/forgot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(d.error || `Não foi possível enviar (erro ${res.status}).`);
      } else {
        setDone(d.message || 'Se o e-mail tiver uma conta ativa, enviamos um link para criar uma nova senha.');
      }
    } catch {
      setError('Falha de rede. Verifique a conexão e tente de novo.');
    }
    setBusy(false);
  }

  return (
    <AuthCard>
      <h1 style={authTitle}>Esqueci minha senha</h1>
      <p style={authSub}>Informe o e-mail da sua conta. Mandamos um link para criar uma nova senha (vale 1 hora).</p>
      {done ? (
        <AuthMessage tone="info">{done} Confira também a caixa de spam.</AuthMessage>
      ) : (
        <form onSubmit={onSubmit} style={{ display: 'grid', gap: 16 }}>
          <div style={{ display: 'grid', gap: 8 }}>
            <label htmlFor={id} style={authLabel}>E-mail</label>
            <input id={id} type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)}
              required autoFocus aria-describedby={error ? errId : undefined} style={authInput} />
          </div>
          {error && <AuthMessage tone="error" id={errId}>{error}</AuthMessage>}
          <button type="submit" aria-disabled={busy || undefined} className="btn btn-primary" style={authSubmit}>
            {busy ? 'Enviando…' : 'Enviar link'}
          </button>
        </form>
      )}
      <p style={{ margin: '16px 0 0', fontSize: 14 }}>
        <a href="/login" style={{ color: 'var(--accent)' }}>Voltar ao login</a>
      </p>
      <p style={{ margin: '8px 0 0', fontSize: 13, lineHeight: '20px', color: 'var(--fg4)' }}>
        Perdeu o celular do app autenticador e os códigos de recuperação? Peça ao administrador para zerar o 2FA da sua conta.
      </p>
    </AuthCard>
  );
}
