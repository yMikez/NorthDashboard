// POST /api/auth/2fa — 2ª etapa do login: { challenge, code }.
// code = 6 dígitos do app autenticador ou um código de recuperação.
// Sucesso: cria a sessão (cookie) e devolve { ok, recoveryCodes? } — os
// códigos de recuperação vêm UMA vez, no cadastro do app.

import { NextResponse } from 'next/server';
import { finishTwoFactor } from '@/lib/auth/loginFlow';
import { buildCookieHeader } from '@/lib/auth/session';
import { logger } from '@/lib/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  let body: { challenge?: unknown; code?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'invalid body' }, { status: 400 });
  }
  try {
    const r = await finishTwoFactor(req, body);
    if (r.kind === 'fail') return NextResponse.json({ error: r.error, code: r.code }, { status: r.status });
    const res = NextResponse.json({ ok: true, user: r.user, ...(r.recoveryCodes ? { recoveryCodes: r.recoveryCodes } : {}) });
    res.headers.set('Set-Cookie', buildCookieHeader(r.sessionId, r.expiresAt));
    return res;
  } catch (err) {
    logger.error({ err }, 'auth.2fa failed');
    return NextResponse.json({ error: 'Não foi possível confirmar agora. Tente de novo.' }, { status: 500 });
  }
}
