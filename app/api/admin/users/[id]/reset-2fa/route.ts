// POST /api/admin/users/[id]/reset-2fa — zera o app autenticador da conta
// (perdeu o celular e os códigos de recuperação). No próximo login a pessoa
// cadastra o app de novo. Derruba as sessões.

import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAdmin } from '@/lib/auth/guard';
import { auditAuth } from '@/lib/auth/audit';
import { invalidateSessionCache } from '@/lib/auth/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const user = await db.user.findUnique({ where: { id }, select: { id: true, email: true } });
  if (!user) return NextResponse.json({ error: 'not found' }, { status: 404 });
  await db.user.update({
    where: { id },
    data: { totpSecret: null, totpEnabledAt: null, totpLastCounter: null, recoveryCodes: [] },
  });
  await db.session.deleteMany({ where: { userId: id } }).catch(() => {});
  invalidateSessionCache();
  await auditAuth('user.2fa.reset_by_admin', { actor: auth.user, target: user, req });
  return NextResponse.json({ ok: true });
}
