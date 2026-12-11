// Configuração de integrações (chave Logicall, comissões dos parceiros).
//
//   GET /api/admin/integration-settings         → lista (segredos mascarados)
//   PUT /api/admin/integration-settings         → { key, value } (value vazio = apaga)
//
// Auth: sessão ADMIN (form da aba) OU bearer INGEST_SECRET. Chaves aceitas
// estão em SETTING_KEYS — nada além disso entra.

import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/guard';
import { checkIngestSecret } from '@/lib/ingest/auth';
import {
  SETTING_KEYS, isAllowedSettingKey, setSetting, deleteSetting, listSettingsMasked,
} from '@/lib/services/integrationSettings';
import { logger } from '@/lib/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function authorized(req: Request): Promise<NextResponse | null> {
  const bearer = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? null;
  if (bearer && checkIngestSecret(bearer)) return null;
  const auth = await requireAdmin();
  return auth.ok ? null : auth.response;
}

export async function GET(req: Request) {
  const denied = await authorized(req);
  if (denied) return denied;
  return NextResponse.json({
    settings: await listSettingsMasked(),
    keys: Object.values(SETTING_KEYS),
    envOverrides: {
      [SETTING_KEYS.logicallApiKey]: Boolean(process.env.LOGICALL_API_KEY),
      [SETTING_KEYS.logicallCommissionPct]: Boolean(process.env.LOGICALL_COMMISSION_PCT),
      [SETTING_KEYS.taukCommissionPct]: Boolean(process.env.TAUK_COMMISSION_PCT),
      [SETTING_KEYS.affiliatesApiUrl]: Boolean(process.env.AFFILIATES_API_URL),
      [SETTING_KEYS.affiliatesIntegrationApiKey]: Boolean(process.env.INTEGRATION_API_KEY),
      [SETTING_KEYS.affiliatesDashboardApiKey]: Boolean(process.env.DASHBOARD_API_KEY),
      [SETTING_KEYS.salesboundPostbackToken]: Boolean(process.env.SALESBOUND_POSTBACK_TOKEN),
      [SETTING_KEYS.northAffiliatesNetworkApiKey]: Boolean(process.env.NORTHAFFILIATES_NETWORK_API_KEY),
      [SETTING_KEYS.northAffiliatesNetworkApiUrl]: Boolean(process.env.NORTHAFFILIATES_NETWORK_API_URL),
      [SETTING_KEYS.pagginsApiKey]: Boolean(process.env.PAGGINS_API_KEY),
      [SETTING_KEYS.pagginsWebhookSecret]: Boolean(process.env.PAGGINS_WEBHOOK_SECRET),
      [SETTING_KEYS.pagginsMindrenewApiKey]: Boolean(process.env.PAGGINS_MINDRENEW_API_KEY),
      [SETTING_KEYS.pagginsMindrenewWebhookSecret]: Boolean(process.env.PAGGINS_MINDRENEW_WEBHOOK_SECRET),
      [SETTING_KEYS.mailSmtpHost]: Boolean(process.env.MAIL_HOST),
      [SETTING_KEYS.mailSmtpPort]: Boolean(process.env.MAIL_PORT),
      [SETTING_KEYS.mailSmtpSecure]: Boolean(process.env.MAIL_SECURE),
      [SETTING_KEYS.mailSmtpUser]: Boolean(process.env.MAIL_USER),
      [SETTING_KEYS.mailSmtpPassword]: Boolean(process.env.MAIL_PASSWORD),
      [SETTING_KEYS.mailFromName]: Boolean(process.env.MAIL_FROM_NAME),
    },
  });
}

export async function PUT(req: Request) {
  const denied = await authorized(req);
  if (denied) return denied;
  let body: { key?: unknown; value?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'invalid body' }, { status: 400 });
  }
  const key = typeof body.key === 'string' ? body.key.trim() : '';
  if (!isAllowedSettingKey(key)) {
    return NextResponse.json({ error: 'chave não permitida', allowed: Object.values(SETTING_KEYS) }, { status: 400 });
  }
  // SMTP manda os links de convite e de redefinição de senha: só sessão de
  // ADMIN (com 2FA) troca — a chave de ingestão não, pra um segredo vazado
  // não conseguir desviar esses links pra outro servidor de e-mail.
  if (key.startsWith('mail.')) {
    const admin = await requireAdmin();
    if (!admin.ok) return NextResponse.json({ error: 'configuração de e-mail exige sessão de admin' }, { status: 403 });
  }
  const value = typeof body.value === 'string' ? body.value.trim() : '';
  if (key.endsWith('.commissionPct') && value) {
    // Setting é SEMPRE percentual (campo da UI rotulado em %): "35" = 35%.
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0 || n > 100) {
      return NextResponse.json({ error: 'comissão em PERCENTUAL, número entre 0 e 100 (ex.: 35)' }, { status: 400 });
    }
  }
  if (!value) {
    await deleteSetting(key);
    logger.info({ key }, 'integration setting cleared');
    return NextResponse.json({ ok: true, key, cleared: true });
  }
  await setSetting(key, value);
  logger.info({ key }, 'integration setting saved');
  return NextResponse.json({ ok: true, key });
}
