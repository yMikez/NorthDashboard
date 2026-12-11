// Configuração de integrações editável pela UI, com env var como override.
//
// Por que no banco: a chave da API da Logicall e as comissões dos parceiros
// de call center mudam por acordo comercial, e mexer no .env da VPS +
// restart pra isso é atrito desnecessário. Ordem de precedência:
//   1. env var (LOGICALL_API_KEY, LOGICALL_COMMISSION_PCT, TAUK_COMMISSION_PCT)
//   2. IntegrationSetting no banco (PUT /api/admin/integration-settings)
//   3. default
// Cache in-process de 60s — settings mudam raramente e são lidas em toda
// request da aba/lucro. Escrever invalida também o responseCache das
// métricas (a comissão entra na aba e no lucro BACK do overview).
//
// UNIDADES — sem ambiguidade (achado da revisão: "1" virava 100%):
//   - setting no banco (vem da UI, campo rotulado em %): SEMPRE percentual
//     0..100 ("35" = 35%, "1" = 1%, "0.5" = 0,5%).
//   - env var: SEMPRE fração 0..1 ("0.35"), como o TAUK_COMMISSION_PCT
//     histórico. Valor > 1 na env é rejeitado (cai pro próximo nível).

import { db } from '../db';
import { clearResponseCache } from '../cache/responseCache';

export const SETTING_KEYS = {
  logicallApiKey: 'logicall.apiKey',
  logicallCommissionPct: 'logicall.commissionPct',
  taukCommissionPct: 'tauk.commissionPct',
  // Integração NorthScale Afiliados (docs/integracoes/northscale-afiliados.md §2/§3):
  //   apiUrl            base da API de afiliados (GET …/mapping)
  //   integrationApiKey chave que o DASHBOARD ENVIA no X-Api-Key do mapping
  //                     (= INTEGRATION_API_KEY do lado deles)
  //   dashboardApiKey   chave que o dashboard ACEITA no webhook e no metrics
  //                     (= DASHBOARD_API_KEY do lado deles)
  affiliatesApiUrl: 'affiliates.apiUrl',
  affiliatesIntegrationApiKey: 'affiliates.integrationApiKey',
  affiliatesDashboardApiKey: 'affiliates.dashboardApiKey',
  //   jvzooIpnForwardApiKey chave do POST …/networks/jvzoo-ipn (= JVZOO_IPN_FORWARD_KEY
  //                     do lado deles) — só pro reenvio de IPNs das redes
  affiliatesJvzooIpnForwardApiKey: 'affiliates.jvzooIpnForwardApiKey',
  // SalesBound (cross-sell): token do postback GET|POST /api/ingest/salesbound?token=
  salesboundPostbackToken: 'salesbound.postbackToken',
  // Parcela que a SalesBound leva sobre cada venda (a NorthScale fica com o
  // resto). Sem isso, o dash usa 65% — o acordo confirmado em 2026-09-18.
  salesboundCommissionPct: 'salesbound.commissionPct',
  // Chaves de PARCEIRO (leitura em /api/integrations/*). Uma por sistema —
  // rotação independente e sem acesso de escrita. Ver lib/auth/partnerKey.ts.
  partnerSendtraceApiKey: 'partner.sendtrace.apiKey',
  // Retenção (P10/R4): o dash PUXA o GET /api/retencao do SendTrace a cada
  // 30 min. url = base da API deles; apiKey = a chave que ELES geram pra nós
  // (vai no X-Api-Key da nossa chamada). allowInsecure libera http:// — hoje
  // a API deles está em HTTP puro na 4400, e mandar chave e e-mail de cliente
  // em claro precisa ser uma decisão explícita, não um default.
  retentionApiUrl: 'sendtrace.retention.apiUrl',
  retentionApiKey: 'sendtrace.retention.apiKey',
  retentionAllowInsecure: 'sendtrace.retention.allowInsecure',
  // API de leitura da rede no NorthAffiliates (catálogo, mockups dos kits,
  // VSLs): chave nsk_… só de leitura, gerada por rede. Usada pela aba
  // Pesquisas pra puxar imagem de produto. Base padrão em getNetworkCatalogUrl.
  northAffiliatesNetworkApiUrl: 'northaffiliates.network.apiUrl',
  northAffiliatesNetworkApiKey: 'northaffiliates.network.apiKey',
  // ClickUp (chat → decisões): token pessoal (pk_…) de quem participa dos
  // canais e o workspace (descoberto pelo token quando só há um).
  clickupApiToken: 'clickup.apiToken',
  clickupWorkspaceId: 'clickup.workspaceId',
  // Paggins (plataforma): chave secreta da API de pedidos (sk_live_…) e o
  // segredo do webhook (whsec_…, aparece uma vez no painel deles).
  pagginsApiKey: 'paggins.apiKey',
  pagginsWebhookSecret: 'paggins.webhookSecret',
  // Loja MindRenew (infoproduto) — outra loja, outra chave e outro webhook
  // (lib/connectors/paggins/stores.ts).
  pagginsMindrenewApiKey: 'paggins.mindrenew.apiKey',
  pagginsMindrenewWebhookSecret: 'paggins.mindrenew.webhookSecret',
  // E-mail do dash (convite e redefinição de senha): SMTP. Env MAIL_HOST,
  // MAIL_PORT, MAIL_SECURE, MAIL_USER, MAIL_PASSWORD, MAIL_FROM_NAME
  // sobrescrevem (mesmos nomes do NorthAffiliates). Só sessão de ADMIN grava
  // (a chave de ingestão não — ver /api/admin/integration-settings).
  mailSmtpHost: 'mail.smtpHost',
  mailSmtpPort: 'mail.smtpPort',
  mailSmtpSecure: 'mail.smtpSecure',
  mailSmtpUser: 'mail.smtpUser',
  mailSmtpPassword: 'mail.smtpPassword',
  mailFromName: 'mail.fromName',
} as const;

// Chaves INTERNAS (não editáveis pela UI): marcador incremental do mapping.
export const INTERNAL_SETTING_KEYS = {
  affiliatesSyncSince: 'affiliates.sync.since',
  retentionSyncSince: 'sendtrace.retention.since',
  // Conferência das redes (lib/services/networksSync.ts): resumo da última
  // rodada (JSON) e o dia BRT da última leitura de 45 dias.
  networksSyncStatus: 'networks.sync.status',
  networksSyncFullDay: 'networks.sync.fullDay',
  // ClickUp: resumo da última leitura (JSON) e nomes dos membros (id → nome).
  clickupSyncStatus: 'clickup.sync.status',
  clickupMembers: 'clickup.members',
} as const;
export type InternalSettingKey = (typeof INTERNAL_SETTING_KEYS)[keyof typeof INTERNAL_SETTING_KEYS];

export type SettingKey = (typeof SETTING_KEYS)[keyof typeof SETTING_KEYS];
const ALLOWED = new Set<string>(Object.values(SETTING_KEYS));

const TTL_MS = 60_000;
let cache: { at: number; map: Map<string, string> } | null = null;

async function load(): Promise<Map<string, string>> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.map;
  const rows = await db.integrationSetting.findMany();
  cache = { at: Date.now(), map: new Map(rows.map((r) => [r.key, r.value])) };
  return cache.map;
}

export function invalidateIntegrationSettings(): void {
  cache = null;
}

export function isAllowedSettingKey(key: string): key is SettingKey {
  return ALLOWED.has(key);
}

export async function getSetting(key: SettingKey | InternalSettingKey): Promise<string | null> {
  const map = await load();
  return map.get(key) ?? null;
}

export async function setSetting(key: SettingKey | InternalSettingKey, value: string): Promise<void> {
  await db.integrationSetting.upsert({
    where: { key },
    create: { key, value },
    update: { value },
  });
  invalidateIntegrationSettings();
  clearResponseCache();
}

export async function deleteSetting(key: SettingKey | InternalSettingKey): Promise<void> {
  await db.integrationSetting.deleteMany({ where: { key } });
  invalidateIntegrationSettings();
  clearResponseCache();
}

export function maskSecret(v: string): string {
  if (v.length <= 4) return '••••';
  return `${'•'.repeat(Math.max(4, v.length - 4))}${v.slice(-4)}`;
}

export async function listSettingsMasked(): Promise<
  Array<{ key: string; value: string; masked: boolean; updatedAt: string }>
> {
  const rows = await db.integrationSetting.findMany({ orderBy: { key: 'asc' } });
  return rows.map((r) => {
    const secret = /apikey|secret|token|password/i.test(r.key);
    return {
      key: r.key,
      value: secret ? maskSecret(r.value) : r.value,
      masked: secret,
      updatedAt: r.updatedAt.toISOString(),
    };
  });
}

// ── NorthScale Afiliados ─────────────────────────────────────────────
export const DEFAULT_AFFILIATES_API_URL = 'https://api.thenorthscales.com';

/** Base da API de afiliados (sem barra final): env AFFILIATES_API_URL > banco > default. */
export async function getAffiliatesApiUrl(): Promise<string> {
  const env = process.env.AFFILIATES_API_URL?.trim();
  const raw = env || (await getSetting(SETTING_KEYS.affiliatesApiUrl)) || DEFAULT_AFFILIATES_API_URL;
  return raw.replace(/\/+$/, '');
}

/** Chave que ENVIAMOS no mapping (X-Api-Key): env INTEGRATION_API_KEY > banco > null. */
export async function getAffiliatesOutboundKey(): Promise<string | null> {
  const env = process.env.INTEGRATION_API_KEY?.trim();
  if (env) return env;
  const v = await getSetting(SETTING_KEYS.affiliatesIntegrationApiKey);
  return v?.trim() || null;
}

/** Chave do reenvio de IPNs das redes (X-Api-Key do …/jvzoo-ipn): env JVZOO_IPN_FORWARD_KEY > banco > null. */
export async function getJvzooIpnForwardKey(): Promise<string | null> {
  const env = process.env.JVZOO_IPN_FORWARD_KEY?.trim();
  if (env) return env;
  const v = await getSetting(SETTING_KEYS.affiliatesJvzooIpnForwardApiKey);
  return v?.trim() || null;
}

/** Chave que ACEITAMOS no webhook/metrics: env DASHBOARD_API_KEY > banco > null (503). */
export async function getAffiliatesInboundKey(): Promise<string | null> {
  const env = process.env.DASHBOARD_API_KEY?.trim();
  if (env) return env;
  const v = await getSetting(SETTING_KEYS.affiliatesDashboardApiKey);
  return v?.trim() || null;
}

/** Token do postback da SalesBound: env SALESBOUND_POSTBACK_TOKEN > banco > null (503). */
export async function getSalesboundPostbackToken(): Promise<string | null> {
  const env = process.env.SALESBOUND_POSTBACK_TOKEN?.trim();
  if (env) return env;
  const v = await getSetting(SETTING_KEYS.salesboundPostbackToken);
  return v?.trim() || null;
}

/**
 * Chaves de parceiro válidas hoje: [nome, chave]. env PARTNER_<NOME>_API_KEY
 * vence o banco. Vazio = nenhum parceiro configurado (todo X-Api-Key dá 401).
 */
export async function getPartnerApiKeys(): Promise<Array<[string, string]>> {
  const out: Array<[string, string]> = [];
  const partners: Array<[string, SettingKey, string]> = [
    ['sendtrace', SETTING_KEYS.partnerSendtraceApiKey, 'PARTNER_SENDTRACE_API_KEY'],
  ];
  for (const [name, key, envVar] of partners) {
    const env = process.env[envVar]?.trim();
    const value = env || (await getSetting(key))?.trim();
    if (value) out.push([name, value]);
  }
  return out;
}

/** Chave da API Logicall: env > banco > null (integração desligada). */
export interface RetentionConfig {
  url: string | null;
  apiKey: string | null;
  allowInsecure: boolean;
}

/** Env vence o banco, como nas outras integrações. */
export async function getRetentionConfig(): Promise<RetentionConfig> {
  const envUrl = process.env.SENDTRACE_RETENTION_URL?.trim();
  const envKey = process.env.SENDTRACE_RETENTION_KEY?.trim();
  const [url, apiKey, insecure] = await Promise.all([
    getSetting(SETTING_KEYS.retentionApiUrl),
    getSetting(SETTING_KEYS.retentionApiKey),
    getSetting(SETTING_KEYS.retentionAllowInsecure),
  ]);
  return {
    url: envUrl || url || null,
    apiKey: envKey || apiKey || null,
    allowInsecure: (process.env.SENDTRACE_RETENTION_ALLOW_INSECURE ?? insecure ?? '').trim() === '1',
  };
}

export async function getLogicallApiKey(): Promise<string | null> {
  const env = process.env.LOGICALL_API_KEY?.trim();
  if (env) return env;
  return getSetting(SETTING_KEYS.logicallApiKey);
}

/** Chave da API de uma loja da Paggins (env vence o banco). Sem loja = principal. */
export async function getPagginsApiKey(store?: { envApiKey: string; apiKeySetting: SettingKey }): Promise<string | null> {
  const env = process.env[store?.envApiKey ?? 'PAGGINS_API_KEY']?.trim();
  if (env) return env;
  return getSetting(store?.apiKeySetting ?? SETTING_KEYS.pagginsApiKey);
}

export interface MailConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  fromName: string;
}

/** SMTP do dash: env (MAIL_*) vence o banco, campo a campo. null = não configurado. */
export async function getMailConfig(): Promise<MailConfig | null> {
  const pick = async (env: string, key: SettingKey) => process.env[env]?.trim() || (await getSetting(key)) || '';
  const host = await pick('MAIL_HOST', SETTING_KEYS.mailSmtpHost);
  const user = await pick('MAIL_USER', SETTING_KEYS.mailSmtpUser);
  const password = await pick('MAIL_PASSWORD', SETTING_KEYS.mailSmtpPassword);
  if (!host || !user || !password) return null;
  const port = Number(await pick('MAIL_PORT', SETTING_KEYS.mailSmtpPort)) || 465;
  const secureRaw = await pick('MAIL_SECURE', SETTING_KEYS.mailSmtpSecure);
  const secure = secureRaw ? secureRaw !== 'false' : port === 465;
  const fromName = (await pick('MAIL_FROM_NAME', SETTING_KEYS.mailFromName)) || 'NorthScale Dashboard';
  return { host, port, secure, user, password, fromName };
}

/** Segredo(s) do webhook da Paggins — vírgula separa o antigo do novo na troca. */
export async function getPagginsWebhookSecret(store?: { envWebhookSecret: string; webhookSecretSetting: SettingKey }): Promise<string | null> {
  const env = process.env[store?.envWebhookSecret ?? 'PAGGINS_WEBHOOK_SECRET']?.trim();
  if (env) return env;
  return getSetting(store?.webhookSecretSetting ?? SETTING_KEYS.pagginsWebhookSecret);
}

/** Env var: fração 0..1. Fora disso → null. */
export function parseEnvFraction(raw: string | null | undefined): number | null {
  if (raw == null || raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 && n <= 1 ? n : null;
}

/** Setting (UI): percentual 0..100 → fração. Fora disso → null. */
export function parseSettingPercent(raw: string | null | undefined): number | null {
  if (raw == null || raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n / 100 : null;
}

export type CallCenterProvider = 'tauk' | 'logicall' | 'salesbound';

export const DEFAULT_COMMISSION_PCT = 0.35;

/**
 * Comissão (fração 0..1) que o parceiro leva sobre CADA venda recuperada.
 * `assumed` = veio do default, não de acordo configurado — a UI avisa.
 */
export async function getProviderCommission(
  provider: CallCenterProvider,
): Promise<{ pct: number; assumed: boolean; source: 'env' | 'setting' | 'default' }> {
  const envKey = provider === 'tauk' ? 'TAUK_COMMISSION_PCT' : provider === 'salesbound' ? 'SALESBOUND_COMMISSION_PCT' : 'LOGICALL_COMMISSION_PCT';
  const fromEnv = parseEnvFraction(process.env[envKey]);
  if (fromEnv != null) return { pct: fromEnv, assumed: false, source: 'env' };
  const settingKey = provider === 'tauk' ? SETTING_KEYS.taukCommissionPct
    : provider === 'salesbound' ? SETTING_KEYS.salesboundCommissionPct
    : SETTING_KEYS.logicallCommissionPct;
  const fromDb = parseSettingPercent(await getSetting(settingKey));
  if (fromDb != null) return { pct: fromDb, assumed: false, source: 'setting' };
  // Tauk: 35% é o acordo real (memória do projeto). Logicall: ainda não
  // informado — assume o mesmo e marca como ASSUMIDO. SalesBound: 65% é o
  // acordo REAL (usuário confirmou em 2026-09-18; a NorthScale fica com 35%,
  // e não com os 50% que o exemplo do docs/specs/calculo-margem.md usava).
  if (provider === 'salesbound') return { pct: 0.65, assumed: false, source: 'default' };
  return { pct: DEFAULT_COMMISSION_PCT, assumed: provider !== 'tauk', source: 'default' };
}

const DEFAULT_NETWORK_CATALOG_URL = 'https://api.thenorthscales.com/v1/network';
export async function getNetworkCatalogUrl(): Promise<string> {
  const env = process.env.NORTHAFFILIATES_NETWORK_API_URL?.trim();
  const raw = env || (await getSetting(SETTING_KEYS.northAffiliatesNetworkApiUrl)) || DEFAULT_NETWORK_CATALOG_URL;
  return raw.replace(/\/+$/, '');
}
export async function getNetworkCatalogKey(): Promise<string | null> {
  const env = process.env.NORTHAFFILIATES_NETWORK_API_KEY?.trim();
  if (env) return env;
  const v = await getSetting(SETTING_KEYS.northAffiliatesNetworkApiKey);
  return v?.trim() || null;
}
