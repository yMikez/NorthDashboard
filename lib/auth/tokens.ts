// Tokens de uso único no banco (AuthToken): só o sha256 é gravado; o texto
// vai pro link do e-mail / pro navegador e não é recuperável depois.

import type { Prisma } from '@prisma/client';
import { db } from '../db';
import { hashToken, newToken, TOKEN_TTL_MS, type TokenPurpose } from './loginCore';

export interface IssuedToken { token: string; id: string; expiresAt: Date }

/**
 * Emite um token. `replace` invalida os anteriores do mesmo propósito do
 * mesmo usuário (convite reenviado / nova redefinição: só o último link vale).
 */
export async function issueToken(
  userId: string,
  purpose: TokenPurpose,
  opts: { data?: Record<string, unknown>; createdById?: string | null; replace?: boolean } = {},
): Promise<IssuedToken> {
  const token = newToken();
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS[purpose]);
  if (opts.replace) {
    await db.authToken.updateMany({
      where: { userId, purpose, usedAt: null },
      data: { usedAt: new Date() },
    });
  }
  const row = await db.authToken.create({
    data: {
      userId,
      purpose,
      tokenHash: hashToken(token),
      expiresAt,
      data: (opts.data ?? undefined) as Prisma.InputJsonValue | undefined,
      createdById: opts.createdById ?? null,
    },
    select: { id: true },
  });
  return { token, id: row.id, expiresAt };
}

export type TokenLookup =
  | { ok: true; row: { id: string; userId: string; purpose: string; attempts: number; data: Prisma.JsonValue | null; expiresAt: Date } }
  | { ok: false; reason: 'not_found' | 'used' | 'expired' | 'wrong_purpose' };

/** Lê um token válido (sem consumir). */
export async function findToken(token: string, purposes: TokenPurpose[]): Promise<TokenLookup> {
  if (!token || token.length > 200) return { ok: false, reason: 'not_found' };
  const row = await db.authToken.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { id: true, userId: true, purpose: true, attempts: true, data: true, expiresAt: true, usedAt: true },
  });
  if (!row) return { ok: false, reason: 'not_found' };
  if (!purposes.includes(row.purpose as TokenPurpose)) return { ok: false, reason: 'wrong_purpose' };
  if (row.usedAt) return { ok: false, reason: 'used' };
  if (row.expiresAt.getTime() < Date.now()) return { ok: false, reason: 'expired' };
  return { ok: true, row };
}

/** Marca como usado. Devolve false se outra requisição usou antes (corrida). */
export async function consumeToken(id: string): Promise<boolean> {
  const r = await db.authToken.updateMany({ where: { id, usedAt: null }, data: { usedAt: new Date() } });
  return r.count === 1;
}

export async function bumpTokenAttempts(id: string): Promise<number> {
  const r = await db.authToken.update({ where: { id }, data: { attempts: { increment: 1 } }, select: { attempts: true } });
  return r.attempts;
}
