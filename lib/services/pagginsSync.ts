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
import {
  applyPagginsParsed, emptyApplyStats, loadExistingPaggins, pagginsIncomingStatus,
  parsePagginsWithFx, type PagginsApplyStats,
} from './pagginsIngest';
import { FxUnavailableError } from './fxRates';
import { clearResponseCache } from '../cache/responseCache';
import { logger } from '../logger';

export interface PagginsSyncStats extends PagginsApplyStats {
  from: string;
  to: string;
  fetched: number;
  errors: number;
  durationMs: number;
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
  opts: { source?: string } = {},
): Promise<PagginsSyncStats> {
  if (inFlight) throw new PagginsSyncBusyError();
  inFlight = runSync(window, opts);
  try {
    return await inFlight;
  } finally {
    inFlight = null;
  }
}

async function runSync(window: { from: Date; to: Date }, opts: { source?: string }): Promise<PagginsSyncStats> {
  const apiKey = await getPagginsApiKey();
  if (!apiKey) throw new PagginsNotConfiguredError();

  const t0 = Date.now();
  const stats: PagginsSyncStats = {
    from: window.from.toISOString(), to: window.to.toISOString(),
    fetched: 0, errors: 0, durationMs: 0, ...emptyApplyStats(),
  };
  const log = await db.ingestLog.create({
    data: {
      source: opts.source ?? 'poll-paggins',
      platformSlug: 'paggins',
      eventType: 'sync',
      externalId: `${stats.from.slice(0, 10)}..${stats.to.slice(0, 10)}`,
      payload: { from: stats.from, to: stats.to },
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
        await applyOne(order, stats, existing);
      } catch (err) {
        stats.errors++;
        const reason = err instanceof FxUnavailableError ? 'sem_cambio' : 'erro';
        stats.skipReasons[reason] = (stats.skipReasons[reason] ?? 0) + 1;
        logger.warn({ err, orderId: pagginsOrderId(order) }, 'paggins sync: pedido falhou');
      }
    }

    stats.durationMs = Date.now() - t0;
    await db.ingestLog.update({
      where: { id: log.id },
      data: { processedOk: stats.errors === 0, processedAt: new Date(), payload: stats as unknown as object,
        error: stats.errors ? `${stats.errors} pedido(s) com erro` : null },
    });
    logger.info({ ...stats, skipReasons: undefined }, 'paggins sync ok');
    return stats;
  } catch (err) {
    stats.durationMs = Date.now() - t0;
    const message = err instanceof Error ? err.message : String(err);
    await db.ingestLog.update({
      where: { id: log.id },
      data: { processedOk: false, processedAt: new Date(), error: message.slice(0, 500), payload: stats as unknown as object },
    });
    logger.error({ err }, 'paggins sync failed');
    throw err;
  } finally {
    clearResponseCache();
  }
}

async function applyOne(
  order: PagginsApiOrder,
  stats: PagginsSyncStats,
  existing: Awaited<ReturnType<typeof loadExistingPaggins>>,
): Promise<void> {
  // Recusado/aguardando: descarta antes de buscar câmbio.
  if (pagginsIncomingStatus(order) == null) {
    stats.skipped++;
    stats.skipReasons.nao_e_venda = (stats.skipReasons.nao_e_venda ?? 0) + 1;
    return;
  }
  const parsed = await parsePagginsWithFx(order, { source: 'api' });
  await applyPagginsParsed(parsed, 'api', stats, existing);
}

/** Estado pra tela: última rodada concluída, webhook e se há rodada em voo. */
export async function getPagginsStatus(): Promise<{
  configured: boolean;
  webhookConfigured: boolean;
  running: boolean;
  lastRunAt: string | null;
  lastOk: boolean | null;
  lastError: string | null;
  lastStats: Partial<PagginsSyncStats> | null;
  lastWebhookAt: string | null;
  lastWebhookOk: boolean | null;
  orders: number;
}> {
  const [key, secret, last, hook, orders] = await Promise.all([
    getPagginsApiKey(),
    getPagginsWebhookSecret(),
    db.ingestLog.findFirst({
      where: { platformSlug: 'paggins', eventType: 'sync', processedAt: { not: null } },
      orderBy: { receivedAt: 'desc' },
      select: { receivedAt: true, processedOk: true, error: true, payload: true },
    }),
    db.ingestLog.findFirst({
      where: { platformSlug: 'paggins', eventType: { not: 'sync' } },
      orderBy: { receivedAt: 'desc' },
      select: { receivedAt: true, processedOk: true },
    }),
    db.order.count({ where: { platform: { slug: 'paggins' } } }),
  ]);
  return {
    configured: Boolean(key),
    webhookConfigured: Boolean(secret),
    running: isPagginsSyncRunning(),
    lastRunAt: last?.receivedAt.toISOString() ?? null,
    lastOk: last ? last.processedOk === true : null,
    lastError: last?.error ?? null,
    lastStats: (last?.payload as Partial<PagginsSyncStats> | null) ?? null,
    lastWebhookAt: hook?.receivedAt.toISOString() ?? null,
    lastWebhookOk: hook ? hook.processedOk === true : null,
    orders,
  };
}
