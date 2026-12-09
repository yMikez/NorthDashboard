'use client';

import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent } from 'react';

// Tela de login no NorthScale Design System 1.0: interface clara (segue o
// tema do html[data-theme]), só tokens var(--…), sem efeito decorativo.
// Marca: logotipo oficial em arquivo — nunca recomposto com fonte.

// Estado que estilo inline não alcança (hover, pressionado, processando,
// alvo de toque). Classes com prefixo ns-login- pra não vazar pro resto da SPA.
const loginCss = `
/* Processando: aria-disabled (não disabled) pra não derrubar o foco de quem
   acionou pelo teclado. A regra global .btn[aria-disabled] apaga pra 45% —
   aqui o botão está trabalhando, não indisponível, então segue legível. */
.btn.ns-login-submit[aria-disabled="true"],
.btn.ns-login-submit[aria-disabled="true"]:hover {
  opacity: 1;
  cursor: progress;
  background: var(--cta);
  border-color: var(--cta);
}
/* Mostrar senha: alvo de 44 px (altura inteira do campo). A borda
   transparente de 4 px recua o fundo visível sem encolher o alvo. */
.ns-login-toggle {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  min-width: 44px;
  padding: 0 12px;
  font-family: var(--f-body);
  font-size: 14px;
  line-height: 22px;
  font-weight: 500;
  color: var(--accent);
  background: transparent;
  background-clip: padding-box;
  border: 4px solid transparent;
  border-radius: calc(var(--r-sm) + 4px);
  cursor: pointer;
}
.ns-login-toggle:hover { background-color: var(--bg-hover); }
.ns-login-link {
  padding: 0;
  font: inherit;
  color: var(--accent);
  background: none;
  border: 0;
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;
  min-height: 24px;
}
.ns-login-toggle[aria-pressed="true"] {
  background-color: var(--bg-hover);
  box-shadow: inset 0 0 0 1px var(--accent);
}
.ns-login-toggle:focus-visible { outline-offset: -3px; }
.ns-login-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  border: 0;
  overflow: hidden;
  clip: rect(0 0 0 0);
  clip-path: inset(50%);
  white-space: nowrap;
}
@media (pointer: coarse) {
  /* 16px evita o zoom automático do iOS ao focar o campo */
  .ns-login-input { font-size: 16px !important; }
}
`;

type LoginError = { message: string; credentials: boolean };

/** Etapas: senha → (código do app | cadastro do app) → códigos de recuperação. */
type Step =
  | { kind: 'credentials' }
  | { kind: 'totp'; challenge: string }
  | { kind: 'enroll'; challenge: string; secret: string; qrSvg: string; otpauthUrl: string }
  | { kind: 'recovery'; codes: string[] };

/** Destino pós-login: só caminho do mesmo site. Bloqueia ?next=https://…,
 *  //host e javascript: (redirecionamento aberto / XSS no login). */
function safeNext(raw: string | null): string {
  if (!raw) return '/';
  try {
    const target = new URL(raw, window.location.origin);
    if (target.origin !== window.location.origin) return '/';
    const path = `${target.pathname}${target.search}${target.hash}`;
    // Mesma origem não basta: "https://<este site>//evil.com" e "/.//evil.com"
    // viram o caminho "//evil.com", que o navegador lê como OUTRO domínio.
    if (!path.startsWith('/') || path.startsWith('//') || path.startsWith('/\\')) return '/';
    return path;
  } catch {
    return '/';
  }
}

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [step, setStep] = useState<Step>({ kind: 'credentials' });
  const [code, setCode] = useState('');
  const [useRecovery, setUseRecovery] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Vindo de "definir senha": e-mail já preenchido e aviso de sucesso.
  useEffect(() => {
    const q = new URL(window.location.href).searchParams;
    const e = q.get('email');
    if (e) setEmail(e);
    if (q.get('senha') === 'ok') setNotice('Senha salva. Entre com ela — em seguida você cadastra o app autenticador.');
  }, []);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState<LoginError | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const errorId = useId();

  // Voltar do dashboard pelo histórico (bfcache) restauraria o botão preso
  // em "Entrando…"; a página volta pronta pra novo envio.
  useEffect(() => {
    function onPageShow(e: PageTransitionEvent) {
      if (!e.persisted) return;
      busyRef.current = false;
      setBusy(false);
    }
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  function fail(message: string, credentials = false) {
    setError({ message, credentials });
    busyRef.current = false;
    setBusy(false);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    // Bloqueia reenvio (Enter no campo ou clique repetido) enquanto processa.
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/signin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) fail('E-mail ou senha incorretos.', true);
        else if (res.status === 429) fail(data.error || 'Muitas tentativas. Espere alguns minutos e tente de novo.');
        else fail(`Não foi possível entrar (erro ${res.status}). Tente de novo.`);
        return;
      }
      setPassword('');
      setCode('');
      setUseRecovery(false);
      setNotice(null);
      if (data.step === 'enroll') setStep({ kind: 'enroll', challenge: data.challenge, secret: data.secret, qrSvg: data.qrSvg, otpauthUrl: data.otpauthUrl });
      else setStep({ kind: 'totp', challenge: data.challenge });
      busyRef.current = false;
      setBusy(false);
    } catch {
      fail('Falha de rede. Verifique a conexão e tente de novo.');
    }
  }

  function goToApp() {
    // Sucesso: segue em "Entrando…" até a navegação trocar a página.
    window.location.href = safeNext(new URL(window.location.href).searchParams.get('next'));
  }

  async function onSubmitCode(e: FormEvent) {
    e.preventDefault();
    if (busyRef.current || (step.kind !== 'totp' && step.kind !== 'enroll')) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challenge: step.challenge, code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.code === 'challenge_expired') {
          setStep({ kind: 'credentials' });
          setCode('');
          fail(data.error || 'O login expirou. Entre com e-mail e senha de novo.');
        } else {
          fail(data.error || 'Código incorreto. Confira o app e tente de novo.', true);
        }
        return;
      }
      if (Array.isArray(data.recoveryCodes) && data.recoveryCodes.length) {
        setStep({ kind: 'recovery', codes: data.recoveryCodes });
        busyRef.current = false;
        setBusy(false);
        return;
      }
      goToApp();
    } catch {
      fail('Falha de rede. Verifique a conexão e tente de novo.');
    }
  }

  const describedBy = error ? errorId : undefined;
  const invalid = !!error?.credentials;

  return (
    <>
      <link rel="stylesheet" href="/styles/colors_and_type.css" />
      <link rel="stylesheet" href="/styles/dashboard.css" />
      <style>{loginCss}</style>
      <main
        style={{
          minHeight: '100vh',
          background: 'var(--bg)',
          color: 'var(--fg1)',
          display: 'grid',
          placeItems: 'center',
          padding: 16,
          fontFamily: 'var(--f-body)',
          fontSize: 14,
          lineHeight: '22px',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: 400,
            padding: 'clamp(24px, 6vw, 32px)',
            background: 'var(--bg-raised)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--r-lg)',
            boxShadow: 'var(--shadow-md)',
          }}
        >
          <div style={{ marginBottom: 24 }}>
            <img
              src="/assets/brand/logo-azul-preto.svg"
              alt="NorthScale"
              className="ns-only-light"
              style={{ height: 32, width: 'auto', maxWidth: '100%', display: 'block' }}
            />
            <img
              src="/assets/brand/logo-azulclaro-branco.svg"
              alt="NorthScale"
              className="ns-only-dark"
              style={{ height: 32, width: 'auto', maxWidth: '100%', display: 'block' }}
            />
          </div>

          {step.kind === 'credentials' && (
            <>
              <h1 style={titleStyle}>Acessar o dashboard</h1>
              <p style={subStyle}>Use o e-mail e a senha da sua conta.</p>

              {notice && <div role="status" style={noticeStyle}>{notice}</div>}

              <form onSubmit={onSubmit} style={{ display: 'grid', gap: 16 }}>
                <Field
                  label="E-mail"
                  name="email"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={setEmail}
                  required
                  autoFocus
                  invalid={invalid}
                  describedBy={describedBy}
                />
                <Field
                  label="Senha"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={setPassword}
                  required
                  invalid={invalid}
                  describedBy={describedBy}
                  reveal={{ shown: showPassword, onToggle: () => setShowPassword((v) => !v) }}
                />

                {error && <ErrorBox id={errorId} message={error.message} />}

                <button type="submit" aria-disabled={busy || undefined} className="btn btn-primary ns-login-submit" style={submitStyle}>
                  {busy ? 'Entrando…' : 'Entrar'}
                </button>
              </form>

              <p style={{ margin: '16px 0 0', fontSize: 14, lineHeight: '22px' }}>
                <a href={`/login/esqueci${email ? `?email=${encodeURIComponent(email)}` : ''}`} style={{ color: 'var(--accent)' }}>
                  Esqueci minha senha
                </a>
              </p>
              <p style={{ margin: '8px 0 0', fontSize: 14, lineHeight: '22px', color: 'var(--fg4)' }}>
                Sem acesso? Peça ao administrador do time.
              </p>
            </>
          )}

          {step.kind === 'totp' && (
            <>
              <h1 style={titleStyle}>Verificação em duas etapas</h1>
              <p style={subStyle}>
                {useRecovery
                  ? 'Digite um dos seus códigos de recuperação (ex.: abcd-efgh). Cada código vale uma vez.'
                  : 'Abra o app autenticador e digite o código de 6 dígitos do NorthScale Dashboard.'}
              </p>
              <form onSubmit={onSubmitCode} style={{ display: 'grid', gap: 16 }}>
                <Field
                  label={useRecovery ? 'Código de recuperação' : 'Código do app'}
                  name="code"
                  type="text"
                  autoComplete="one-time-code"
                  inputMode={useRecovery ? 'text' : 'numeric'}
                  value={code}
                  onChange={setCode}
                  required
                  autoFocus
                  invalid={invalid}
                  describedBy={describedBy}
                />
                {error && <ErrorBox id={errorId} message={error.message} />}
                <button type="submit" aria-disabled={busy || undefined} className="btn btn-primary ns-login-submit" style={submitStyle}>
                  {busy ? 'Confirmando…' : 'Confirmar'}
                </button>
              </form>
              <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', margin: '16px 0 0', fontSize: 14, lineHeight: '22px' }}>
                <button type="button" className="ns-login-link" onClick={() => { setUseRecovery((v) => !v); setCode(''); setError(null); }}>
                  {useRecovery ? 'Usar o código do app' : 'Perdi o celular — usar código de recuperação'}
                </button>
                <button type="button" className="ns-login-link" onClick={() => { setStep({ kind: 'credentials' }); setCode(''); setError(null); }}>
                  Voltar
                </button>
              </div>
            </>
          )}

          {step.kind === 'enroll' && (
            <>
              <h1 style={titleStyle}>Ative o app autenticador</h1>
              <p style={subStyle}>
                Obrigatório para entrar no dashboard. Leva um minuto e só é feito uma vez.
              </p>
              <ol style={{ margin: '0 0 16px', paddingLeft: 20, display: 'grid', gap: 8, fontSize: 14, lineHeight: '22px', color: 'var(--fg2)' }}>
                <li>Instale um app autenticador no celular: Google Authenticator, Microsoft Authenticator ou 1Password.</li>
                <li>No app, toque em adicionar e leia o QR code abaixo.</li>
                <li>Digite o código de 6 dígitos que aparecer.</li>
              </ol>
              <div
                aria-label="QR code para cadastrar o app autenticador"
                role="img"
                style={{ width: 196, height: 196, margin: '0 auto 12px', padding: 8, background: '#FFFFFF', borderRadius: 'var(--r-md)', border: '1px solid var(--border)' }}
                // SVG gerado pelo nosso servidor (biblioteca qrcode), não por terceiros.
                dangerouslySetInnerHTML={{ __html: step.qrSvg }}
              />
              <details style={{ margin: '0 0 16px', fontSize: 13, lineHeight: '20px', color: 'var(--fg3)' }}>
                <summary style={{ cursor: 'pointer', color: 'var(--accent)' }}>Não consegue ler o QR? Digite a chave</summary>
                <p style={{ margin: '8px 0 0' }}>
                  No app, escolha &quot;inserir chave&quot; e use:
                </p>
                <code style={{ display: 'block', marginTop: 6, padding: '8px 10px', borderRadius: 'var(--r-sm)', background: 'var(--bg)', border: '1px solid var(--border)', fontFamily: 'var(--f-mono)', fontSize: 13, letterSpacing: '0.04em', overflowWrap: 'anywhere', userSelect: 'all' }}>
                  {step.secret.replace(/(.{4})/g, '$1 ').trim()}
                </code>
              </details>
              <form onSubmit={onSubmitCode} style={{ display: 'grid', gap: 16 }}>
                <Field
                  label="Código do app"
                  name="code"
                  type="text"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  value={code}
                  onChange={setCode}
                  required
                  autoFocus
                  invalid={invalid}
                  describedBy={describedBy}
                />
                {error && <ErrorBox id={errorId} message={error.message} />}
                <button type="submit" aria-disabled={busy || undefined} className="btn btn-primary ns-login-submit" style={submitStyle}>
                  {busy ? 'Ativando…' : 'Ativar e entrar'}
                </button>
              </form>
            </>
          )}

          {step.kind === 'recovery' && (
            <RecoveryCodes codes={step.codes} onDone={goToApp} />
          )}
        </div>
      </main>
    </>
  );
}

const titleStyle: CSSProperties = {
  margin: 0,
  fontFamily: 'var(--f-display)',
  fontSize: 28,
  lineHeight: '36px',
  fontWeight: 700,
  letterSpacing: '-0.01em',
  fontVariationSettings: 'normal',
  color: 'var(--fg1)',
};
const subStyle: CSSProperties = { margin: '8px 0 24px', fontSize: 14, lineHeight: '22px', color: 'var(--fg4)' };
const submitStyle: CSSProperties = {
  width: '100%',
  height: 44,
  padding: '0 22px',
  fontFamily: 'var(--f-body)',
  fontSize: 14,
  fontWeight: 500,
  borderRadius: 'var(--r-md)',
  cursor: 'pointer',
};
const noticeStyle: CSSProperties = {
  margin: '0 0 16px',
  fontSize: 14,
  lineHeight: '22px',
  color: 'var(--fg2)',
  background: 'var(--bg-hover)',
  padding: '8px 12px',
  borderRadius: 'var(--r-md)',
};

function ErrorBox({ id, message }: { id: string; message: string }) {
  return (
    <div
      id={id}
      role="alert"
      style={{
        fontSize: 14,
        lineHeight: '22px',
        color: 'var(--danger)',
        background: 'var(--danger-bg)',
        padding: '8px 12px',
        borderRadius: 'var(--r-md)',
      }}
    >
      {message}
    </div>
  );
}

/** Códigos de recuperação: aparecem UMA vez, logo após ativar o app. */
function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  return (
    <>
      <h1 style={titleStyle}>Guarde seus códigos de recuperação</h1>
      <p style={subStyle}>
        Se perder o celular, cada código abaixo entra uma vez no lugar do app. Eles não aparecem de novo —
        guarde num lugar seguro (gerenciador de senhas, por exemplo).
      </p>
      <ul
        aria-label="Códigos de recuperação"
        style={{
          listStyle: 'none', margin: '0 0 12px', padding: 12, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8,
          background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 'var(--r-md)',
          fontFamily: 'var(--f-mono)', fontSize: 14, lineHeight: '22px', color: 'var(--fg1)',
        }}
      >
        {codes.map((c) => <li key={c}>{c}</li>)}
      </ul>
      <button
        type="button"
        className="btn btn-ghost"
        style={{ width: '100%', height: 40, marginBottom: 16 }}
        onClick={() => {
          navigator.clipboard?.writeText(codes.join('\n')).then(() => setCopied(true)).catch(() => {});
        }}
      >
        {copied ? 'Copiados ✓' : 'Copiar os códigos'}
      </button>
      <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 14, lineHeight: '22px', color: 'var(--fg2)', marginBottom: 16, cursor: 'pointer' }}>
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} style={{ marginTop: 4, width: 16, height: 16 }} />
        Guardei os códigos num lugar seguro
      </label>
      <button
        type="button"
        aria-disabled={!saved || undefined}
        className="btn btn-primary ns-login-submit"
        style={{ ...submitStyle, opacity: saved ? 1 : 0.6 }}
        onClick={() => { if (saved) onDone(); }}
      >
        Entrar no dashboard
      </button>
    </>
  );
}

function Field({
  label,
  name,
  type,
  autoComplete,
  value,
  onChange,
  required,
  autoFocus,
  invalid,
  describedBy,
  reveal,
  inputMode,
}: {
  label: string;
  name: string;
  inputMode?: 'text' | 'numeric' | 'email';
  type: 'email' | 'password' | 'text';
  autoComplete: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  autoFocus?: boolean;
  invalid?: boolean;
  describedBy?: string;
  /** Senha: botão Mostrar dentro do campo. Botão de alternância — o nome
   *  fica fixo ("Mostrar senha") e o estado vai em aria-pressed; trocar o
   *  rótulo junto com o estado faria o leitor ler "Ocultar senha, pressionado". */
  reveal?: { shown: boolean; onToggle: () => void };
}) {
  const id = useId();
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <label
        htmlFor={id}
        style={{ fontSize: 14, lineHeight: '22px', fontWeight: 500, color: 'var(--fg2)' }}
      >
        {label}
      </label>
      <div style={{ position: 'relative' }}>
        <input
          id={id}
          name={name}
          className="ns-login-input"
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required={required}
          autoFocus={autoFocus}
          autoComplete={autoComplete}
          inputMode={inputMode}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          style={{
            display: 'block',
            width: '100%',
            height: 44,
            padding: reveal ? '0 96px 0 12px' : '0 12px',
            fontFamily: 'var(--f-body)',
            fontSize: 14,
            color: 'var(--fg1)',
            background: 'var(--bg-raised)',
            border: `1px solid ${invalid ? 'var(--danger)' : 'var(--border-strong)'}`,
            borderRadius: 'var(--r-md)',
          }}
        />
        {reveal && (
          <button
            type="button"
            className="ns-login-toggle"
            aria-pressed={reveal.shown}
            aria-controls={id}
            onClick={reveal.onToggle}
          >
            Mostrar<span className="ns-login-sr"> senha</span>
          </button>
        )}
      </div>
    </div>
  );
}
