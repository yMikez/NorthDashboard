// POST /api/auth/signin — 1ª etapa do login: { email, password }.
// Senha certa NÃO cria sessão: devolve o desafio do 2FA (obrigatório):
//   { step: 'totp', challenge }                     → código do app
//   { step: 'enroll', challenge, secret, otpauthUrl, qrSvg } → cadastrar o app
// A 2ª etapa é POST /api/auth/2fa. Fluxo em lib/auth/loginFlow.ts.
// Erros: 401 (e-mail ou senha — não diz qual), 429 (muitas tentativas).

import { NextResponse } from 'next/server';
import { startSignin } from '@/lib/auth/loginFlow';
import { logger } from '@/lib/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  let body: { email?: unknown; password?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'invalid body' }, { status: 400 });
  }
  try {
    const r = await startSignin(req, body);
    if (r.kind === 'fail') return NextResponse.json({ error: r.error, code: r.code }, { status: r.status });
    if (r.kind === 'totp') return NextResponse.json({ step: 'totp', challenge: r.challenge });
    return NextResponse.json({ step: 'enroll', challenge: r.challenge, secret: r.secret, otpauthUrl: r.otpauthUrl, qrSvg: r.qrSvg });
  } catch (err) {
    logger.error({ err }, 'auth.signin failed');
    return NextResponse.json({ error: 'Não foi possível entrar agora. Tente de novo.' }, { status: 500 });
  }
}
