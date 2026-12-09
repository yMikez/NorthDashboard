// /api/admin/users/[id]/sessions
//   GET    → sessões abertas da conta (quando, IP, navegador)
//   DELETE → encerra todas (a pessoa precisa entrar de novo)

import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAdmin } from '@/lib/auth/guard';
import { auditAuth } from '@/lib/auth/audit';
import { invalidateSessionCache } from '@/lib/auth/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const sessions = await db.session.findMany({
    where: { userId: id, expiresAt: { gt: new Date() }, mfaAt: { not: null } },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: { createdAt: true, expiresAt: true, ipAddress: true, userAgent: true },
  });
  return NextResponse.json({
    sessions: sessions.map((s) => ({
      createdAt: s.createdAt.toISOString(),
      expiresAt: s.expiresAt.toISOString(),
      ip: s.ipAddress,
      userAgent: s.userAgent,
    })),
  });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const user = await db.user.findUnique({ where: { id }, select: { id: true, email: true } });
  if (!user) return NextResponse.json({ error: 'not found' }, { status: 404 });
  const r = await db.session.deleteMany({ where: { userId: id } });
  invalidateSessionCache();
  await auditAuth('user.sessions.revoked', { actor: auth.user, target: user, req, details: { count: r.count } });
  return NextResponse.json({ ok: true, revoked: r.count });
}
