// Sincronização (polling) dos pedidos da Paggins pela API — rede de segurança
// do webhook e fonte dos estornos quando o webhook não está configurado.
//
// A API só filtra por data de CRIAÇÃO, então estorno de venda antiga só
// aparece relendo a venda: janela curta (3 dias) a cada 30 min + janela longa
// (90 dias — garantia de nutra) uma vez por dia (pagginsScheduler).
// Regra de gravação em pagginsIngest.ts (a API nunca apaga o que o webhook
// gravou). Uma rodada por vez (mutex de módulo). Cada rodada grava UM
// IngestLog (platformSlug 'paggins', eventType 'sync') com o resumo.

import { db } from '../db';
import { fetchPagginsOrders } from '../connectors/paggins/client';
import { pagginsOrderId } from '../connectors/paggins/ingest';
import type { PagginsApiOrder } from '../connectors/paggins/types';
import { getPagginsApiKey, getPagginsWebhookSecret } from './integrationSettings';
import { PAGGINS_STORES, PRINCIPAL_STORE, pagginsStore, type PagginsStore } from '../connectors/paggins/stores';
import {
  applyPagginsParsed, emptyApplyStats, loadExistingPaggins, pagginsIncomingStatus,
  parsePagginsWithFx, type PagginsApplyStats,
} from './pagginsIngest';
import { FxUnavailableError } from './fxRates';
import { clearResponseCache } from '../cache/responseCache';
import { logger } from '../logger';

export interface PagginsStoreSyncStats extends PagginsApplyStats {
  store: string;
  fetched: number;
  errors: number;
  /** a rodada da loja falhou inteira (chave, API fora…) */
  error: string | null;
}

export interface PagginsSyncStats extends PagginsApplyStats {
  from: string;
  to: string;
  fetched: number;
  errors: number;
  durationMs: number;
  stores: PagginsStoreSyncStats[];
}

export class PagginsNotConfiguredError extends Error {
  constructor() {
    super('Paggins: chave da API não configurada (PAGGINS_API_KEY ou setting paggins.apiKey)');
    this.name = 'PagginsNotConfiguredError';
  }
}
export class PagginsSyncBusyError extends Error {
  constructor() {
    super('Paggins: já existe uma sincronização em andamento');
    this.name = 'PagginsSyncBusyError';
  }
}

/** Últimos `days` dias até agora (+5 min de folga). */
export function pagginsWindowOfDays(days: number, now = new Date()): { from: Date; to: Date } {
  return { from: new Date(now.getTime() - days * 86_400_000), to: new Date(now.getTime() + 5 * 60_000) };
}

/** Intervalo de datas (YYYY-MM-DD, dias UTC, fim inclusivo). */
export function pagginsWindowOfDates(start: string, end: string): { from: Date; to: Date } {
  return { from: new Date(`${start}T00:00:00.000Z`), to: new Date(new Date(`${end}T00:00:00.000Z`).getTime() + 86_400_000) };
}

let inFlight: Promise<PagginsSyncStats> | null = null;
export function isPagginsSyncRunning(): boolean {
  return inFlight !== null;
}

export async function syncPaggins(
  window: { from: Date; to: Date } = pagginsWindowOfDays(3),
  opts: { source?: string; store?: string | null } = {},
): Promise<PagginsSyncStats> {
  if (inFlight) throw new PagginsSyncBusyError();
  inFlight = runAll(window, opts);
  try {
    return await inFlight;
  } finally {
    inFlight = null;
  }
}

/** Todas as lojas com chave (ou só a pedida), uma de cada vez. */
async function runAll(window: { from: Date; to: Date }, opts: { source?: string; store?: string | null }): Promise<PagginsSyncStats> {
  const wanted = opts.store ? [pagginsStore(opts.store)].filter((x): x is PagginsStore => !!x) : [...PAGGINS_STORES];
  const configured: Array<{ store: PagginsStore; apiKey: string }> = [];
  for (const store of wanted) {
    const apiKey = await getPagginsApiKey(store);
    if (apiKey) configured.push({ store, apiKey });
  }
  if (!configured.length) throw new PagginsNotConfiguredError();

  const t0 = Date.now();
  const total: PagginsSyncStats = {
    from: window.from.toISOString(), to: window.to.toISOString(),
    fetched: 0, errors: 0, durationMs: 0, ...emptyApplyStats(), stores: [],
  };
  try {
    for (const { store, apiKey } of configured) {
      const st = await runStore(store, apiKey, window, opts.source);
      total.stores.push(st);
      total.fetched += st.fetched;
      total.errors += st.errors + (st.error ? 1 : 0);
      total.created += st.created;
      total.updated += st.updated;
      total.statusChanged += st.statusChanged;
      total.enriched += st.enriched;
      total.skipped += st.skipped;
      for (const [k, v] of Object.entries(st.skipReasons)) total.skipReasons[k] = (total.skipReasons[k] ?? 0) + v;
    }
  } finally {
    clearResponseCache();
  }
  total.durationMs = Date.now() - t0;
  const failed = total.stores.filter((x) => x.error);
  if (failed.length === total.stores.length) throw new Error(failed.map((x) => `${x.store}: ${x.error}`).join(' · '));
  return total;
}

/** Uma loja: lê a janela, grava, e deixa UM IngestLog (externalId "<loja>:<de>..<até>"). */
async function runStore(store: PagginsStore, apiKey: string, window: { from: Date; to: Date }, source?: string): Promise<PagginsStoreSyncStats> {
  const t0 = Date.now();
  const stats: PagginsStoreSyncStats = { store: store.slug, fetched: 0, errors: 0, error: null, ...emptyApplyStats() };
  const range = `${window.from.toISOString().slice(0, 10)}..${window.to.toISOString().slice(0, 10)}`;
  const log = await db.ingestLog.create({
    data: {
      source: `${source ?? 'poll-paggins'}:${store.slug}`,
      platformSlug: 'paggins',
      eventType: 'sync',
      externalId: `${store.slug}:${range}`,
      payload: { store: store.slug, from: window.from.toISOString(), to: window.to.toISOString() },
      signatureOk: null,
    },
    select: { id: true },
  });

  try {
    const orders = await fetchPagginsOrders(apiKey, window.from, window.to);
    stats.fetched = orders.length;

    // Linhas possíveis de cada pedido: o id (item principal) + id:item (bump).
    const candidateIds = orders.flatMap((o) => {
      const id = pagginsOrderId(o);
      return id ? [id, ...(o.items ?? []).map((i) => `${id}:${i.id ?? ''}`)] : [];
    });
    const existing = await loadExistingPaggins(candidateIds);

    for (const order of orders) {
      try {
        await applyOne(order, stats, existing, store);
      } catch (err) {
        stats.errors++;
        const reason = err instanceof FxUnavailableError ? 'sem_cambio' : 'erro';
        stats.skipReasons[reason] = (stats.skipReasons[reason] ?? 0) + 1;
        logger.warn({ err, store: store.slug, orderId: pagginsOrderId(order) }, 'paggins sync: pedido falhou');
      }
    }

    await db.ingestLog.update({
      where: { id: log.id },
      data: { processedOk: stats.errors === 0, processedAt: new Date(), payload: { ...stats, durationMs: Date.now() - t0 } as unknown as object,
        error: stats.errors ? `${stats.errors} pedido(s) com erro` : null },
    });
    logger.info({ ...stats, skipReasons: undefined }, 'paggins sync ok');
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    stats.error = message.slice(0, 300);
    await db.ingestLog.update({
      where: { id: log.id },
      data: { processedOk: false, processedAt: new Date(), error: message.slice(0, 500), payload: stats as unknown as object },
    });
    logger.error({ err, store: store.slug }, 'paggins sync failed');
  }
  return stats;
}

async function applyOne(
  order: PagginsApiOrder,
  stats: PagginsApplyStats,
  existing: Awaited<ReturnType<typeof loadExistingPaggins>>,
  store: PagginsStore,
): Promise<void> {
  // Recusado/aguardando: descarta antes de buscar câmbio.
  if (pagginsIncomingStatus(order) == null) {
    stats.skipped++;
    stats.skipReasons.nao_e_venda = (stats.skipReasons.nao_e_venda ?? 0) + 1;
    return;
  }
  const parsed = await parsePagginsWithFx(order, { source: 'api', store });
  await applyPagginsParsed(parsed, 'api', stats, existing);
}

/** Estado pra tela, por loja: chave, webhook, última rodada, pedidos. */
export async function getPagginsStatus(storeSlug?: string | null): Promise<{
  store: string;
  label: string;
  configured: boolean;
  webhookConfigured: boolean;
  running: boolean;
  lastRunAt: string | null;
  lastOk: boolean | null;
  lastError: string | null;
  lastStats: Partial<PagginsStoreSyncStats> | null;
  lastWebhookAt: string | null;
  lastWebhookOk: boolean | null;
  orders: number;
}> {
  const store = pagginsStore(storeSlug) ?? PRINCIPAL_STORE;
  const principal = store.slug === PRINCIPAL_STORE.slug;
  const [key, secret, last, hook, orders] = await Promise.all([
    getPagginsApiKey(store),
    getPagginsWebhookSecret(store),
    db.ingestLog.findFirst({
      where: {
        platformSlug: 'paggins', eventType: 'sync', processedAt: { not: null },
        // Rodadas antigas (antes das lojas) não têm "<loja>:" — são da principal.
        OR: principal
          ? [{ externalId: { startsWith: `${store.slug}:` } }, { NOT: { externalId: { contains: ':' } } }]
          : [{ externalId: { startsWith: `${store.slug}:` } }],
      },
      orderBy: { receivedAt: 'desc' },
      select: { receivedAt: true, processedOk: true, error: true, payload: true },
    }),
    db.ingestLog.findFirst({
      where: {
        platformSlug: 'paggins', eventType: { not: 'sync' },
        source: { in: principal ? ['paggins-webhook', `paggins-webhook:${store.slug}`] : [`paggins-webhook:${store.slug}`] },
      },
      orderBy: { receivedAt: 'desc' },
      select: { receivedAt: true, processedOk: true },
    }),
    db.order.count({ where: { platform: { slug: 'paggins' }, vendorAccount: store.vendorAccount } }),
  ]);
  return {
    store: store.slug,
    label: store.label,
    configured: Boolean(key),
    webhookConfigured: Boolean(secret),
    running: isPagginsSyncRunning(),
    lastRunAt: last?.receivedAt.toISOString() ?? null,
    lastOk: last ? last.processedOk === true : null,
    lastError: last?.error ?? null,
    lastStats: (last?.payload as Partial<PagginsStoreSyncStats> | null) ?? null,
    lastWebhookAt: hook?.receivedAt.toISOString() ?? null,
    lastWebhookOk: hook ? hook.processedOk === true : null,
    orders,
  };
}
