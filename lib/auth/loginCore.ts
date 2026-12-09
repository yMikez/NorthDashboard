// Regras puras do login (sem banco) — testadas em loginCore.test.ts.
// Fluxo completo em docs/specs/login-2fa-convites.md.

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

// ── Trava por tentativas ────────────────────────────────────────────────
/** Senhas erradas seguidas até travar a conta. */
export const MAX_FAILED_LOGINS = 5;
/** Primeira trava: 15 min; cada trava seguinte dobra, até 24 h. */
export const LOCK_BASE_MS = 15 * 60_000;
export const LOCK_MAX_MS = 24 * 60 * 60_000;

/**
 * Depois de uma senha errada: novo contador e, ao bater o limite, até quando
 * a conta fica travada. A partir da 5ª falha, cada falha nova (depois da
 * trava vencer) trava de novo com o dobro do tempo.
 */
export function afterFailedLogin(failedBefore: number, now: Date): { failedLoginCount: number; lockedUntil: Date | null } {
  const failed = failedBefore + 1;
  if (failed < MAX_FAILED_LOGINS) return { failedLoginCount: failed, lockedUntil: null };
  const rounds = failed - MAX_FAILED_LOGINS; // 0 na 5ª falha
  const ms = Math.min(LOCK_BASE_MS * 2 ** rounds, LOCK_MAX_MS);
  return { failedLoginCount: failed, lockedUntil: new Date(now.getTime() + ms) };
}

export function isLocked(lockedUntil: Date | null | undefined, now: Date): boolean {
  return !!lockedUntil && lockedUntil.getTime() > now.getTime();
}

// ── Limite por IP (memória do processo) ────────────────────────────────
/** Tentativas por IP numa janela — senha, 2FA, "esqueci a senha". */
export class IpRateLimiter {
  private hits = new Map<string, number[]>();
  constructor(private readonly max: number, private readonly windowMs: number) {}

  /** true = pode tentar; conta a tentativa. */
  take(key: string, nowMs: number = Date.now()): boolean {
    const from = nowMs - this.windowMs;
    const list = (this.hits.get(key) ?? []).filter((t) => t > from);
    if (list.length >= this.max) {
      this.hits.set(key, list);
      return false;
    }
    list.push(nowMs);
    this.hits.set(key, list);
    if (this.hits.size > 5_000) this.prune(nowMs);
    return true;
  }

  private prune(nowMs: number) {
    const from = nowMs - this.windowMs;
    for (const [k, list] of this.hits) {
      const kept = list.filter((t) => t > from);
      if (kept.length) this.hits.set(k, kept);
      else this.hits.delete(k);
    }
  }
}

// ── Tokens de uso único (convite, redefinição, desafio do 2FA) ─────────
export function newToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export const TOKEN_TTL_MS = {
  INVITE: 7 * 24 * 60 * 60_000,
  PASSWORD_RESET: 60 * 60_000,
  LOGIN_2FA: 10 * 60_000,
  LOGIN_ENROLL: 15 * 60_000,
} as const;
export type TokenPurpose = keyof typeof TOKEN_TTL_MS;

/** Códigos errados aceitos num mesmo desafio do 2FA antes de invalidá-lo. */
export const MAX_2FA_ATTEMPTS = 5;

// ── Códigos de recuperação ──────────────────────────────────────────────
const RC_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
export const RECOVERY_CODE_COUNT = 10;

/** "abcd-efgh" — sem 0/o/1/l/i pra não confundir na hora de digitar. */
export function newRecoveryCodes(count = RECOVERY_CODE_COUNT): string[] {
  const out: string[] = [];
  while (out.length < count) {
    const bytes = randomBytes(8);
    let code = '';
    for (const b of bytes) code += RC_ALPHABET[b % RC_ALPHABET.length];
    out.push(`${code.slice(0, 4)}-${code.slice(4)}`);
  }
  return out;
}

export function normalizeRecoveryCode(raw: string): string {
  const c = raw.toLowerCase().replace(/[^a-z0-9]/g, '');
  return c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : c;
}

export function hashRecoveryCode(code: string): string {
  return createHash('sha256').update(normalizeRecoveryCode(code), 'utf8').digest('hex');
}

/** Índice do hash que bate com o código digitado, ou -1. */
export function matchRecoveryCode(hashes: string[], code: string): number {
  const h = Buffer.from(hashRecoveryCode(code));
  return hashes.findIndex((x) => x.length === h.length && timingSafeEqual(Buffer.from(x), h));
}

/** Parece código de recuperação ("abcd-efgh") e não TOTP (6 dígitos)? */
export function looksLikeRecoveryCode(raw: string): boolean {
  return /^[a-z0-9]{4}-?[a-z0-9]{4}$/i.test(raw.trim()) && !/^\d+$/.test(raw.trim());
}

// ── Contexto da requisição ──────────────────────────────────────────────
export function clientIp(headers: Headers): string | null {
  return headers.get('x-forwarded-for')?.split(',')[0]?.trim() || headers.get('x-real-ip') || null;
}

export function clientUserAgent(headers: Headers): string | null {
  const ua = headers.get('user-agent');
  return ua ? ua.slice(0, 300) : null;
}

export function normalizeEmail(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase().slice(0, 200) : '';
}
