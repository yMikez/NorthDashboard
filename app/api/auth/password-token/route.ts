// Link de definir senha (convite ou redefinição) — /login/definir-senha.
//   GET  ?token=…            → { ok, purpose, email, name } ou { ok:false, reason }
//   POST { token, password } → define a senha (o token vale uma vez)

import { NextResponse } from 'next/server';
import { describeAccessToken, setPasswordWithToken } from '@/lib/auth/accessLinks';
import { validatePasswordStrength } from '@/lib/auth/password';
import { clientIp, IpRateLimiter } from '@/lib/auth/loginCore';
import { logger } from '@/lib/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const limiter = new IpRateLimiter(30, 15 * 60_000);

export async function GET(req: Request) {
  if (!limiter.take(clientIp(req.headers) ?? 'sem-ip')) {
    return NextResponse.json({ ok: false, reason: 'rate_limited' }, { status: 429 });
  }
  const token = new URL(req.url).searchParams.get('token') ?? '';
  return NextResponse.json(await describeAccessToken(token));
}

export async function POST(req: Request) {
  if (!limiter.take(clientIp(req.headers) ?? 'sem-ip')) {
    return NextResponse.json({ ok: false, error: 'Muitas tentativas. Espere alguns minutos.' }, { status: 429 });
  }
  let body: { token?: unknown; password?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid body' }, { status: 400 });
  }
  const token = typeof body.token === 'string' ? body.token : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const weak = validatePasswordStrength(password);
  if (weak) return NextResponse.json({ ok: false, error: weak }, { status: 400 });
  try {
    const r = await setPasswordWithToken(token, password, req);
    if (!r.ok) return NextResponse.json({ ok: false, reason: r.reason, error: 'Este link não vale mais. Peça um novo.' }, { status: 410 });
    return NextResponse.json({ ok: true, email: r.email });
  } catch (err) {
    logger.error({ err }, 'auth.password-token failed');
    return NextResponse.json({ ok: false, error: 'Não foi possível salvar agora. Tente de novo.' }, { status: 500 });
  }
}
