// POST /api/admin/users/[id]/access-link
// Convite pendente → reenvia o convite. Conta com senha → manda o link de
// redefinição de senha. Sem SMTP, devolve o link pro admin copiar.

import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAdmin } from '@/lib/auth/guard';
import { auditAuth } from '@/lib/auth/audit';
import { invitePending, sendInvite, sendPasswordReset } from '@/lib/auth/accessLinks';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const user = await db.user.findUnique({
    where: { id },
    select: { id: true, email: true, name: true, active: true, passwordHash: true, invitedAt: true },
  });
  if (!user) return NextResponse.json({ error: 'not found' }, { status: 404 });
  if (!user.active) return NextResponse.json({ error: 'conta desativada — reative antes' }, { status: 400 });
  const pending = invitePending(user);
  const r = pending ? await sendInvite(user, auth.user) : await sendPasswordReset(user, auth.user.id);
  await auditAuth(pending ? 'user.invite.resent' : 'auth.password.forgot', {
    actor: auth.user, target: user, req, details: { byAdmin: true, sent: r.mail.sent },
  });
  return NextResponse.json(r);
}
