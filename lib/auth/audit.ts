// Trilha de auditoria do acesso (tabela AuthAuditLog). Best-effort: nunca
// derruba a requisição — falha de gravação só vai pro log.
//
// Ações (texto, filtrável na tela de Usuários):
//   auth.login.ok · auth.login.fail · auth.login.locked · auth.logout
//   auth.2fa.ok · auth.2fa.fail · auth.2fa.enrolled · auth.2fa.recovery_used
//   auth.password.forgot · auth.password.set (convite aceito / redefinida)
//   user.created · user.invited · user.invite.resent · user.updated
//   user.deactivated · user.reactivated · user.deleted
//   user.password.reset_by_admin · user.2fa.reset_by_admin · user.sessions.revoked

import type { Prisma } from '@prisma/client';
import { db } from '../db';
import { logger } from '../logger';
import { clientIp, clientUserAgent } from './loginCore';

export type AuthAuditAction =
  | 'auth.login.ok' | 'auth.login.fail' | 'auth.login.locked' | 'auth.logout'
  | 'auth.2fa.ok' | 'auth.2fa.fail' | 'auth.2fa.enrolled' | 'auth.2fa.recovery_used'
  | 'auth.password.forgot' | 'auth.password.set'
  | 'user.created' | 'user.invited' | 'user.invite.resent' | 'user.updated'
  | 'user.deactivated' | 'user.reactivated' | 'user.deleted'
  | 'user.password.reset_by_admin' | 'user.2fa.reset_by_admin' | 'user.sessions.revoked';

export interface AuditPerson { id?: string | null; email?: string | null }

export async function auditAuth(
  action: AuthAuditAction,
  opts: {
    actor?: AuditPerson | null;
    target?: AuditPerson | null;
    req?: Request | null;
    details?: Record<string, unknown> | null;
  } = {},
): Promise<void> {
  try {
    await db.authAuditLog.create({
      data: {
        action,
        actorId: opts.actor?.id ?? null,
        actorEmail: opts.actor?.email ?? null,
        targetId: opts.target?.id ?? null,
        targetEmail: opts.target?.email ?? null,
        ip: opts.req ? clientIp(opts.req.headers) : null,
        userAgent: opts.req ? clientUserAgent(opts.req.headers) : null,
        details: (opts.details ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
  } catch (err) {
    logger.warn({ err, action }, '[auth-audit] gravação falhou');
  }
}
