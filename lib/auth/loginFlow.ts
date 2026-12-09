// Fluxo do login em duas etapas (docs/specs/login-2fa-convites.md):
//
//   1. POST /api/auth/signin  { email, password }
//      → senha confere: NÃO cria sessão; devolve um desafio de uso único
//        ("totp" = digite o código do app; "enroll" = cadastre o app agora,
//        com QR code — o 2FA é obrigatório pra todos desde 2026-12-09).
//   2. POST /api/auth/2fa     { challenge, code }
//      → código do app (ou um código de recuperação) confere: cria a sessão.
//
// Proteções: limite por IP, trava da conta após 5 senhas erradas (15 min,
// dobrando), desafio expira em 10–15 min e aceita 5 códigos errados, o mesmo
// código TOTP não entra duas vezes, mensagens que não revelam se o e-mail
// existe. Tudo vai pra trilha de auditoria (AuthAuditLog).

import { randomBytes } from 'node:crypto';
import QRCode from 'qrcode';
import { db } from '../db';
import { logger } from '../logger';
import { hashPassword, verifyPassword } from './password';
import { createSession } from './session';
import { auditAuth } from './audit';
import { issueToken, findToken, consumeToken, bumpTokenAttempts } from './tokens';
import { generateTotpSecret, otpauthUri, verifyTotp } from './totp';
import {
  afterFailedLogin, clientIp, clientUserAgent, hashRecoveryCode, IpRateLimiter, isLocked,
  looksLikeRecoveryCode, matchRecoveryCode, MAX_2FA_ATTEMPTS, newRecoveryCodes, normalizeEmail,
} from './loginCore';

const signinLimiter = new IpRateLimiter(30, 15 * 60_000);
const twoFactorLimiter = new IpRateLimiter(30, 15 * 60_000);

export type LoginFailure = { kind: 'fail'; status: number; error: string; code: string };
export type SigninResult =
  | LoginFailure
  | { kind: 'totp'; challenge: string }
  | { kind: 'enroll'; challenge: string; secret: string; otpauthUrl: string; qrSvg: string };
export type TwoFactorResult =
  | LoginFailure
  | { kind: 'ok'; sessionId: string; expiresAt: Date; recoveryCodes?: string[]; user: { id: string; email: string; name: string | null } };

const BAD_CREDENTIALS: LoginFailure = { kind: 'fail', status: 401, error: 'E-mail ou senha incorretos.', code: 'invalid_credentials' };
const TOO_MANY: LoginFailure = { kind: 'fail', status: 429, error: 'Muitas tentativas. Espere alguns minutos e tente de novo.', code: 'too_many_attempts' };

// Hash fixo pra gastar o mesmo tempo do bcrypt quando o e-mail não existe
// (sem isso o tempo de resposta revelaria quais e-mails têm conta).
let dummyHash: Promise<string> | null = null;
const burnTime = (password: string) => {
  dummyHash ??= hashPassword(randomBytes(16).toString('hex'));
  return dummyHash.then((h) => verifyPassword(password, h)).catch(() => false);
};

export async function startSignin(req: Request, body: { email?: unknown; password?: unknown }): Promise<SigninResult> {
  const email = normalizeEmail(body.email);
  const password = typeof body.password === 'string' ? body.password.slice(0, 500) : '';
  if (!email || !password) return BAD_CREDENTIALS;
  const ip = clientIp(req.headers) ?? 'sem-ip';

  if (!signinLimiter.take(ip)) {
    await auditAuth('auth.login.fail', { target: { email }, req, details: { reason: 'ip_rate_limited' } });
    return TOO_MANY;
  }

  const user = await db.user.findUnique({
    where: { email },
    select: {
      id: true, email: true, passwordHash: true, active: true,
      failedLoginCount: true, lockedUntil: true, totpSecret: true, totpEnabledAt: true,
    },
  });
  const now = new Date();
  if (!user) {
    await burnTime(password);
    await auditAuth('auth.login.fail', { target: { email }, req, details: { reason: 'unknown_email' } });
    return BAD_CREDENTIALS;
  }
  const target = { id: user.id, email: user.email };
  if (isLocked(user.lockedUntil, now)) {
    await burnTime(password);
    await auditAuth('auth.login.fail', { target, req, details: { reason: 'locked', lockedUntil: user.lockedUntil?.toISOString() } });
    return TOO_MANY;
  }
  if (!user.active || !user.passwordHash) {
    await burnTime(password);
    await auditAuth('auth.login.fail', { target, req, details: { reason: user.active ? 'no_password_yet' : 'inactive' } });
    return BAD_CREDENTIALS;
  }

  const ok = await verifyPassword(password, user.passwordHash).catch(() => false);
  if (!ok) {
    const next = afterFailedLogin(user.failedLoginCount, now);
    await db.user.update({ where: { id: user.id }, data: next });
    await auditAuth('auth.login.fail', { target, req, details: { reason: 'bad_password', failedLoginCount: next.failedLoginCount } });
    if (next.lockedUntil) {
      await auditAuth('auth.login.locked', { target, req, details: { until: next.lockedUntil.toISOString(), failedLoginCount: next.failedLoginCount } });
    }
    return BAD_CREDENTIALS;
  }

  if (user.failedLoginCount || user.lockedUntil) {
    await db.user.update({ where: { id: user.id }, data: { failedLoginCount: 0, lockedUntil: null } });
  }

  if (user.totpEnabledAt && user.totpSecret) {
    const { token } = await issueToken(user.id, 'LOGIN_2FA', { replace: true });
    return { kind: 'totp', challenge: token };
  }

  // Primeiro login desde o 2FA obrigatório (ou 2FA zerado pelo admin):
  // cadastra o app agora. O segredo só vira da conta quando um código confere.
  const secret = generateTotpSecret();
  const { token } = await issueToken(user.id, 'LOGIN_ENROLL', { replace: true, data: { secret } });
  const otpauthUrl = otpauthUri(secret, user.email);
  const qrSvg = await QRCode.toString(otpauthUrl, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
  return { kind: 'enroll', challenge: token, secret, otpauthUrl, qrSvg };
}

export async function finishTwoFactor(req: Request, body: { challenge?: unknown; code?: unknown }): Promise<TwoFactorResult> {
  const challenge = typeof body.challenge === 'string' ? body.challenge : '';
  const code = typeof body.code === 'string' ? body.code.trim().slice(0, 40) : '';
  const expired: LoginFailure = { kind: 'fail', status: 401, error: 'O login expirou. Entre com e-mail e senha de novo.', code: 'challenge_expired' };
  const wrong: LoginFailure = { kind: 'fail', status: 401, error: 'Código incorreto. Confira o app e tente de novo.', code: 'invalid_code' };
  const ip = clientIp(req.headers) ?? 'sem-ip';
  if (!twoFactorLimiter.take(ip)) return TOO_MANY;
  if (!challenge || !code) return wrong;

  const found = await findToken(challenge, ['LOGIN_2FA', 'LOGIN_ENROLL']);
  if (!found.ok) return expired;
  const row = found.row;
  if (row.attempts >= MAX_2FA_ATTEMPTS) {
    await consumeToken(row.id);
    return expired;
  }
  const user = await db.user.findUnique({
    where: { id: row.userId },
    select: { id: true, email: true, name: true, active: true, totpSecret: true, totpLastCounter: true, recoveryCodes: true },
  });
  if (!user || !user.active) return expired;
  const target = { id: user.id, email: user.email };
  const fail = async (reason: string): Promise<LoginFailure> => {
    const attempts = await bumpTokenAttempts(row.id);
    await auditAuth('auth.2fa.fail', { target, req, details: { reason, attempts, step: row.purpose === 'LOGIN_ENROLL' ? 'enroll' : 'verify' } });
    if (attempts >= MAX_2FA_ATTEMPTS) {
      await consumeToken(row.id);
      return expired;
    }
    return wrong;
  };

  const sessionMeta = { ipAddress: clientIp(req.headers), userAgent: clientUserAgent(req.headers) };
  const loginData = { lastLoginAt: new Date(), lastLoginIp: sessionMeta.ipAddress };

  if (row.purpose === 'LOGIN_ENROLL') {
    const secret = (row.data as { secret?: unknown } | null)?.secret;
    if (typeof secret !== 'string') return expired;
    const counter = verifyTotp(secret, code);
    if (counter == null) return fail('bad_code');
    if (!(await consumeToken(row.id))) return expired;
    const recoveryCodes = newRecoveryCodes();
    await db.user.update({
      where: { id: user.id },
      data: {
        ...loginData,
        totpSecret: secret,
        totpEnabledAt: new Date(),
        totpLastCounter: counter,
        recoveryCodes: recoveryCodes.map(hashRecoveryCode),
      },
    });
    const session = await createSession(user.id, sessionMeta);
    await auditAuth('auth.2fa.enrolled', { actor: target, target, req });
    await auditAuth('auth.login.ok', { actor: target, target, req, details: { method: 'enroll' } });
    return { kind: 'ok', sessionId: session.id, expiresAt: session.expiresAt, recoveryCodes, user: { id: user.id, email: user.email, name: user.name } };
  }

  if (!user.totpSecret) return expired;
  let method: 'totp' | 'recovery' = 'totp';
  let counter: number | null = null;
  let remainingCodes: string[] | null = null;
  if (looksLikeRecoveryCode(code)) {
    const idx = matchRecoveryCode(user.recoveryCodes, code);
    if (idx < 0) return fail('bad_recovery_code');
    method = 'recovery';
    remainingCodes = user.recoveryCodes.filter((_, i) => i !== idx);
  } else {
    counter = verifyTotp(user.totpSecret, code);
    if (counter == null) return fail('bad_code');
    if (user.totpLastCounter != null && counter <= user.totpLastCounter) return fail('reused_code');
  }
  if (!(await consumeToken(row.id))) return expired;
  await db.user.update({
    where: { id: user.id },
    data: {
      ...loginData,
      ...(counter != null ? { totpLastCounter: counter } : {}),
      ...(remainingCodes ? { recoveryCodes: remainingCodes } : {}),
    },
  });
  const session = await createSession(user.id, sessionMeta);
  if (method === 'recovery') {
    await auditAuth('auth.2fa.recovery_used', { actor: target, target, req, details: { remaining: remainingCodes?.length ?? 0 } });
  }
  await auditAuth('auth.login.ok', { actor: target, target, req, details: { method } });
  logger.info({ userId: user.id, method }, 'auth.signin');
  return { kind: 'ok', sessionId: session.id, expiresAt: session.expiresAt, user: { id: user.id, email: user.email, name: user.name } };
}
