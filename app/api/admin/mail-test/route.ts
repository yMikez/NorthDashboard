// POST /api/admin/mail-test — manda um e-mail de teste pro próprio admin
// com o SMTP configurado (Usuários → E-mail dos convites).

import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/guard';
import { sendMail, testEmail } from '@/lib/mail/mailer';
import { getMailConfig } from '@/lib/services/integrationSettings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const cfg = await getMailConfig();
  return NextResponse.json({ configured: !!cfg, from: cfg ? `${cfg.fromName} <${cfg.user}>` : null, host: cfg?.host ?? null });
}

export async function POST() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const r = await sendMail({ to: auth.user.email, ...testEmail() });
  if (r.sent) return NextResponse.json({ ok: true, to: auth.user.email });
  return NextResponse.json({ ok: false, reason: r.reason, error: r.reason === 'not_configured' ? 'SMTP não configurado' : r.error }, { status: 502 });
}
