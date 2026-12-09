'use client';

import type { CSSProperties, ReactNode } from 'react';

// Casca das telas públicas de acesso (definir senha, esqueci a senha) — o
// mesmo cartão da tela de login, no NorthScale Design System 1.0.

export const authTitle: CSSProperties = {
  margin: 0,
  fontFamily: 'var(--f-display)',
  fontSize: 28,
  lineHeight: '36px',
  fontWeight: 700,
  letterSpacing: '-0.01em',
  color: 'var(--fg1)',
};
export const authSub: CSSProperties = { margin: '8px 0 24px', fontSize: 14, lineHeight: '22px', color: 'var(--fg4)' };
export const authInput: CSSProperties = {
  display: 'block',
  width: '100%',
  height: 44,
  padding: '0 12px',
  fontFamily: 'var(--f-body)',
  fontSize: 14,
  color: 'var(--fg1)',
  background: 'var(--bg-raised)',
  border: '1px solid var(--border-strong)',
  borderRadius: 'var(--r-md)',
};
export const authLabel: CSSProperties = { fontSize: 14, lineHeight: '22px', fontWeight: 500, color: 'var(--fg2)' };
export const authSubmit: CSSProperties = {
  width: '100%',
  height: 44,
  padding: '0 22px',
  fontFamily: 'var(--f-body)',
  fontSize: 14,
  fontWeight: 500,
  borderRadius: 'var(--r-md)',
  cursor: 'pointer',
};

export function AuthMessage({ tone, children, id }: { tone: 'error' | 'info'; children: ReactNode; id?: string }) {
  return (
    <div
      id={id}
      role={tone === 'error' ? 'alert' : 'status'}
      style={{
        fontSize: 14,
        lineHeight: '22px',
        color: tone === 'error' ? 'var(--danger)' : 'var(--fg2)',
        background: tone === 'error' ? 'var(--danger-bg)' : 'var(--bg-hover)',
        padding: '8px 12px',
        borderRadius: 'var(--r-md)',
      }}
    >
      {children}
    </div>
  );
}

export function AuthCard({ children }: { children: ReactNode }) {
  return (
    <>
      <link rel="stylesheet" href="/styles/colors_and_type.css" />
      <link rel="stylesheet" href="/styles/dashboard.css" />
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
            <img src="/assets/brand/logo-azul-preto.svg" alt="NorthScale" className="ns-only-light" style={{ height: 32, width: 'auto', maxWidth: '100%', display: 'block' }} />
            <img src="/assets/brand/logo-azulclaro-branco.svg" alt="NorthScale" className="ns-only-dark" style={{ height: 32, width: 'auto', maxWidth: '100%', display: 'block' }} />
          </div>
          {children}
        </div>
      </main>
    </>
  );
}
