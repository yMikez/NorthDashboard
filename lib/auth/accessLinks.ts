// Links de acesso por e-mail: convite (conta nova define a 1ª senha) e
// redefinição de senha. Mesmo destino: /login/definir-senha?token=…
// Sem SMTP configurado, devolve o link pro admin copiar e mandar à mão.

import { db } from '../db';
import { hashPassword } from './password';
import { invalidateSessionCache } from './session';
import { auditAuth } from './audit';
import { consumeToken, findToken, issueToken } from './tokens';
import { inviteEmail, resetEmail, sendMail, setPasswordLink, type SendResult } from '../mail/mailer';

export interface AccessLinkResult {
  kind: 'invite' | 'reset';
  mail: SendResult;
  /** Só quando o e-mail NÃO saiu — o admin copia e envia por outro canal. */
  link?: string;
  expiresAt: string;
}

/** Convite pendente = conta criada por convite que ainda não definiu senha. */
export const invitePending = (u: { passwordHash: string; invitedAt: Date | null }) => !u.passwordHash && !!u.invitedAt;

export async function sendInvite(
  user: { id: string; email: string; name: string | null },
  actor: { id: string; email: string; name: string | null },
): Promise<AccessLinkResult> {
  const t = await issueToken(user.id, 'INVITE', { replace: true, createdById: actor.id });
  const link = setPasswordLink(t.token);
  const mail = await sendMail({ to: user.email, ...inviteEmail({ name: user.name, invitedBy: actor.name || actor.email, link }) });
  return { kind: 'invite', mail, expiresAt: t.expiresAt.toISOString(), ...(mail.sent ? {} : { link }) };
}

export async function sendPasswordReset(
  user: { id: string; email: string },
  createdById: string | null,
): Promise<AccessLinkResult> {
  const t = await issueToken(user.id, 'PASSWORD_RESET', { replace: true, createdById });
  const link = setPasswordLink(t.token);
  const mail = await sendMail({ to: user.email, ...resetEmail({ link }) });
  return { kind: 'reset', mail, expiresAt: t.expiresAt.toISOString(), ...(mail.sent ? {} : { link }) };
}

export type TokenInfo =
  | { ok: true; purpose: 'INVITE' | 'PASSWORD_RESET'; email: string; name: string | null; expiresAt: string }
  | { ok: false; reason: 'not_found' | 'used' | 'expired' | 'wrong_purpose' | 'inactive' };

export async function describeAccessToken(token: string): Promise<TokenInfo> {
  const found = await findToken(token, ['INVITE', 'PASSWORD_RESET']);
  if (!found.ok) return { ok: false, reason: found.reason };
  const user = await db.user.findUnique({ where: { id: found.row.userId }, select: { email: true, name: true, active: true } });
  if (!user?.active) return { ok: false, reason: 'inactive' };
  return {
    ok: true,
    purpose: found.row.purpose as 'INVITE' | 'PASSWORD_RESET',
    email: user.email,
    name: user.name,
    expiresAt: found.row.expiresAt.toISOString(),
  };
}

/** Define a senha pelo link. Derruba as sessões da conta (redefinição). */
export async function setPasswordWithToken(token: string, password: string, req: Request): Promise<TokenInfo> {
  const info = await describeAccessToken(token);
  if (!info.ok) return info;
  const found = await findToken(token, ['INVITE', 'PASSWORD_RESET']);
  if (!found.ok) return { ok: false, reason: found.reason };
  if (!(await consumeToken(found.row.id))) return { ok: false, reason: 'used' };
  const now = new Date();
  const user = await db.user.update({
    where: { id: found.row.userId },
    data: {
      passwordHash: await hashPassword(password),
      passwordChangedAt: now,
      failedLoginCount: 0,
      lockedUntil: null,
      ...(info.purpose === 'INVITE' ? { inviteAcceptedAt: now } : {}),
    },
    select: { id: true, email: true },
  });
  // Outros links pendentes da conta deixam de valer; sessões abertas caem.
  await db.authToken.updateMany({
    where: { userId: user.id, purpose: { in: ['INVITE', 'PASSWORD_RESET'] }, usedAt: null },
    data: { usedAt: now },
  });
  await db.session.deleteMany({ where: { userId: user.id } }).catch(() => {});
  invalidateSessionCache();
  await auditAuth('auth.password.set', { actor: user, target: user, req, details: { via: info.purpose === 'INVITE' ? 'invite' : 'reset' } });
  return info;
}
