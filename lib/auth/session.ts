// Cookie-based session, custom (sem NextAuth). Sessão é uma row na tabela
// Session cujo id é o valor do cookie. Cookie é HttpOnly + SameSite=Lax +
// Secure em prod. SameSite=Lax mitiga CSRF nas POSTs cross-site (suficiente
// pro escopo atual; rotas mutáveis exigem auth, então não tem ação anônima
// pra um atacante orquestrar).
//
// 20 dias de validade, refresh-on-use: cada acesso autenticado estende o
// expiresAt pra rolling window de 20 dias.

import { randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import type { PortfolioRole, UserRole } from '@prisma/client';
import { db } from '../db';
import type { TabId } from './tabs';

export const SESSION_COOKIE = 'ns_session';
export const SESSION_TTL_DAYS = 20;
const TTL_MS = SESSION_TTL_DAYS * 24 * 60 * 60 * 1000;

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
  role: UserRole;
  allowedTabs: TabId[];
  // Apenas pra role=NETWORK_PARTNER. Identifica qual Network esse user
  // representa — usado no auth guard pra escopar /api/network/me.
  networkId: string | null;
  // Carteira de afiliados: com função (e sem ser ADMIN) o usuário só vê os
  // afiliados da própria carteira e da equipe abaixo (lib/portfolio/scope.ts).
  portfolioRole: PortfolioRole | null;
}

export function newSessionId(): string {
  return randomBytes(32).toString('hex');
}

// Cache in-process do lookup de sessão. Sem isso, TODA chamada autenticada
// (a SPA dispara várias por navegação) paga 1 roundtrip ao Postgres só pra
// validar o cookie. TTL curto: revogação/desativação de user e mudança de
// allowedTabs demoram no máx 30s pra propagar — aceitável pro perfil de uso
// (signout na própria instância invalida na hora via destroySession).
const SESSION_CACHE_TTL_MS = 30_000;
const SESSION_CACHE_MAX = 500; // guarda de memória
const sessionCache = new Map<string, { user: SessionUser; cachedAt: number }>();

export function invalidateSessionCache(sessionId?: string): void {
  if (sessionId) sessionCache.delete(sessionId);
  else sessionCache.clear();
}

/**
 * Cria a sessão. Só o login que passou pelo 2FA chama isto (mfaAt = agora):
 * sessão sem mfaAt — as criadas antes do 2FA obrigatório — não vale mais.
 */
export async function createSession(
  userId: string,
  meta: { ipAddress?: string | null; userAgent?: string | null } = {},
): Promise<{ id: string; expiresAt: Date }> {
  const id = newSessionId();
  const expiresAt = new Date(Date.now() + TTL_MS);
  await db.session.create({
    data: {
      id,
      userId,
      expiresAt,
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      mfaAt: new Date(),
    },
  });
  return { id, expiresAt };
}

export async function destroySession(sessionId: string): Promise<void> {
  sessionCache.delete(sessionId);
  // Best-effort delete; if row doesn't exist (already expired/cleaned), no-op.
  await db.session.deleteMany({ where: { id: sessionId } });
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const cookie = jar.get(SESSION_COOKIE);
  if (!cookie?.value) return null;
  return getSessionUserById(cookie.value);
}

export async function getSessionUserById(sessionId: string): Promise<SessionUser | null> {
  const hit = sessionCache.get(sessionId);
  if (hit && Date.now() - hit.cachedAt < SESSION_CACHE_TTL_MS) return hit.user;

  const session = await db.session.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      expiresAt: true,
      mfaAt: true,
      user: {
        select: { id: true, email: true, name: true, role: true, allowedTabs: true, active: true, networkId: true, portfolioRole: true },
      },
    },
  });
  if (!session) return null;
  // Sessão de antes do 2FA obrigatório: apaga e força novo login.
  if (!session.mfaAt) {
    await db.session.deleteMany({ where: { id: sessionId } }).catch(() => {});
    return null;
  }
  if (session.expiresAt.getTime() < Date.now()) {
    await db.session.deleteMany({ where: { id: sessionId } }).catch(() => {});
    return null;
  }
  if (!session.user.active) return null;

  // Rolling refresh: only when more than 1 day has elapsed since the session
  // was last extended, to avoid hammering the DB on every request.
  const remaining = session.expiresAt.getTime() - Date.now();
  if (TTL_MS - remaining > 24 * 60 * 60 * 1000) {
    db.session
      .update({ where: { id: sessionId }, data: { expiresAt: new Date(Date.now() + TTL_MS) } })
      .catch(() => {});
  }

  const user: SessionUser = {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    role: session.user.role,
    allowedTabs: session.user.allowedTabs as TabId[],
    networkId: session.user.networkId,
    portfolioRole: session.user.portfolioRole,
  };
  if (sessionCache.size >= SESSION_CACHE_MAX) sessionCache.clear();
  sessionCache.set(sessionId, { user, cachedAt: Date.now() });
  return user;
}

export function buildCookieHeader(sessionId: string, expiresAt: Date): string {
  const isProd = process.env.NODE_ENV === 'production';
  const parts = [
    `${SESSION_COOKIE}=${sessionId}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Expires=${expiresAt.toUTCString()}`,
  ];
  if (isProd) parts.push('Secure');
  return parts.join('; ');
}

export function buildClearCookieHeader(): string {
  const isProd = process.env.NODE_ENV === 'production';
  const parts = [
    `${SESSION_COOKIE}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    'Max-Age=0',
  ];
  if (isProd) parts.push('Secure');
  return parts.join('; ');
}
