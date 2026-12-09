'use client';

import { useEffect, useId, useState, type FormEvent } from 'react';
import { AuthCard, AuthMessage, authInput, authLabel, authSub, authSubmit, authTitle } from '../AuthCard';

// /login/definir-senha?token=… — link do convite (1ª senha) ou da
// redefinição. O token vale uma vez; depois a pessoa entra pelo login normal
// e (no primeiro acesso) cadastra o app autenticador.

type Info =
  | { state: 'loading' }
  | { state: 'invalid'; reason: string }
  | { state: 'ready'; purpose: 'INVITE' | 'PASSWORD_RESET'; email: string; name: string | null };

export default function SetPasswordPage() {
  const [token, setToken] = useState('');
  const [info, setInfo] = useState<Info>({ state: 'loading' });
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pwId = useId();
  const cfId = useId();
  const errId = useId();

  useEffect(() => {
    // Tira o token da barra de endereço (histórico/compartilhamento de tela);
    // guarda na aba pra um recarregar não perder o link.
    let t = new URL(window.location.href).searchParams.get('token') ?? '';
    try {
      if (t) sessionStorage.setItem('ns-set-password-token', t);
      else t = sessionStorage.getItem('ns-set-password-token') ?? '';
    } catch { /* sem sessionStorage: segue só com a URL */ }
    setToken(t);
    window.history.replaceState(null, '', '/login/definir-senha');
    if (!t) {
      setInfo({ state: 'invalid', reason: 'not_found' });
      return;
    }
    fetch(`/api/auth/password-token?token=${encodeURIComponent(t)}`)
      .then((r) => r.json())
      .then((d) => setInfo(d.ok ? { state: 'ready', purpose: d.purpose, email: d.email, name: d.name } : { state: 'invalid', reason: d.reason || 'not_found' }))
      .catch(() => setInfo({ state: 'invalid', reason: 'network' }));
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy || info.state !== 'ready') return;
    if (password.length < 10) { setError('A senha precisa de pelo menos 10 caracteres.'); return; }
    if (password !== confirm) { setError('As duas senhas não são iguais.'); return; }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/password-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.ok) {
        setError(d.error || `Não foi possível salvar (erro ${res.status}).`);
        setBusy(false);
        return;
      }
      try { sessionStorage.removeItem('ns-set-password-token'); } catch { /* ignora */ }
      window.location.href = `/login?senha=ok&email=${encodeURIComponent(info.email)}`;
    } catch {
      setError('Falha de rede. Verifique a conexão e tente de novo.');
      setBusy(false);
    }
  }

  if (info.state === 'loading') {
    return <AuthCard><p style={authSub}>Conferindo o link…</p></AuthCard>;
  }
  if (info.state === 'invalid') {
    const msg = info.reason === 'used'
      ? 'Este link já foi usado.'
      : info.reason === 'expired'
        ? 'Este link venceu.'
        : 'Este link não é válido.';
    return (
      <AuthCard>
        <h1 style={authTitle}>Link indisponível</h1>
        <p style={authSub}>{msg} Peça um novo convite ao administrador, ou use &quot;Esqueci minha senha&quot; se você já tem conta.</p>
        <p style={{ margin: 0, fontSize: 14 }}>
          <a href="/login/esqueci" style={{ color: 'var(--accent)' }}>Esqueci minha senha</a>
          {' · '}
          <a href="/login" style={{ color: 'var(--accent)' }}>Ir para o login</a>
        </p>
      </AuthCard>
    );
  }

  const invite = info.purpose === 'INVITE';
  return (
    <AuthCard>
      <h1 style={authTitle}>{invite ? 'Crie sua senha' : 'Nova senha'}</h1>
      <p style={authSub}>
        {invite ? `${info.name ? `${info.name}, você` : 'Você'} foi convidado(a) para o dashboard. ` : ''}
        Conta <strong style={{ color: 'var(--fg2)' }}>{info.email}</strong>. Use pelo menos 10 caracteres.
      </p>
      <form onSubmit={onSubmit} style={{ display: 'grid', gap: 16 }}>
        <input type="email" name="username" autoComplete="username" value={info.email} readOnly hidden />
        <div style={{ display: 'grid', gap: 8 }}>
          <label htmlFor={pwId} style={authLabel}>Senha</label>
          <input id={pwId} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)}
            required minLength={10} autoFocus aria-describedby={error ? errId : undefined} aria-invalid={!!error || undefined} style={authInput} />
        </div>
        <div style={{ display: 'grid', gap: 8 }}>
          <label htmlFor={cfId} style={authLabel}>Repita a senha</label>
          <input id={cfId} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)}
            required minLength={10} aria-describedby={error ? errId : undefined} aria-invalid={!!error || undefined} style={authInput} />
        </div>
        {error && <AuthMessage tone="error" id={errId}>{error}</AuthMessage>}
        <button type="submit" aria-disabled={busy || undefined} className="btn btn-primary" style={authSubmit}>
          {busy ? 'Salvando…' : 'Salvar senha'}
        </button>
      </form>
      <p style={{ margin: '16px 0 0', fontSize: 13, lineHeight: '20px', color: 'var(--fg4)' }}>
        Depois de salvar, entre com e-mail e senha. No primeiro acesso você cadastra um app autenticador no celular.
      </p>
    </AuthCard>
  );
}
