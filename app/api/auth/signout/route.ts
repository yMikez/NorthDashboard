// POST /api/auth/signout
// Destroys the session row + clears the cookie. Safe to call sem sessão.

import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { destroySession, getSessionUserById, SESSION_COOKIE, buildClearCookieHeader } from '@/lib/auth/session';
import { auditAuth } from '@/lib/auth/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const jar = await cookies();
  const c = jar.get(SESSION_COOKIE);
  if (c?.value) {
    const user = await getSessionUserById(c.value).catch(() => null);
    await destroySession(c.value);
    if (user) await auditAuth('auth.logout', { actor: user, target: user, req });
  }
  const res = NextResponse.json({ ok: true });
  res.headers.set('Set-Cookie', buildClearCookieHeader());
  return res;
}
