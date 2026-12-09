// POST /api/auth/forgot — { email }: manda o link de redefinição de senha.
// Responde SEMPRE igual (não revela se o e-mail tem conta). Limite por IP.

import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { auditAuth } from '@/lib/auth/audit';
import { sendPasswordReset } from '@/lib/auth/accessLinks';
import { clientIp, IpRateLimiter, normalizeEmail } from '@/lib/auth/loginCore';
import { logger } from '@/lib/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const limiter = new IpRateLimiter(5, 15 * 60_000);
const OK = { ok: true, message: 'Se o e-mail tiver uma conta ativa, enviamos um link para criar uma nova senha.' };

export async function POST(req: Request) {
  let body: { email?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'invalid body' }, { status: 400 });
  }
  const email = normalizeEmail(body.email);
  if (!email.includes('@')) return NextResponse.json(OK);
  if (!limiter.take(clientIp(req.headers) ?? 'sem-ip')) {
    return NextResponse.json({ error: 'Muitas tentativas. Espere alguns minutos.' }, { status: 429 });
  }
  try {
    const user = await db.user.findUnique({ where: { email }, select: { id: true, email: true, active: true } });
    if (!user || !user.active) {
      await auditAuth('auth.password.forgot', { target: { email }, req, details: { found: false } });
      return NextResponse.json(OK);
    }
    const r = await sendPasswordReset(user, null);
    await auditAuth('auth.password.forgot', { actor: user, target: user, req, details: { found: true, sent: r.mail.sent } });
  } catch (err) {
    logger.error({ err }, 'auth.forgot failed');
  }
  return NextResponse.json(OK);
}
