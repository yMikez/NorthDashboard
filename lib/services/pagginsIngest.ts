// Aplica um pedido da Paggins no razão (Order) — regra única pro webhook e
// pra sincronização pela API.
//
// As duas fontes escrevem a MESMA linha, e a da API é pobre (sem afiliado,
// e-mail, taxas, tracking). Por isso:
//   - webhook: sempre upsertOrder completo (é a versão rica da linha);
//   - API, linha que ainda não existe: upsertOrder com o que tem (o webhook,
//     quando chegar, completa);
//   - API, linha que já existe: só STATUS (+ data do estorno) — nunca o
//     upsert completo, que apagaria afiliado/e-mail/taxas gravados pelo webhook.
//
// Estados finais grudam: estorno/chargeback/cancelamento não voltam a
// "aprovado" por evento atrasado ou por releitura da API (a entrega da Paggins
// não tem ordem garantida). Chargeback vence estorno.
// Estorno de venda que ainda não existe: grava a venda primeiro (approvedAt e
// valor original certos — a coorte de reembolso exige) e aplica o estorno.

import type { OrderStatus } from '@prisma/client';
import { db } from '../db';
import type { NormalizedOrderStatus } from '../shared/types';
import {
  mapPagginsStatus, pagginsCurrency, pagginsSaleDay, parsePagginsOrder,
  type PagginsParseOptions, type PagginsParsed, type PagginsSource,
} from '../connectors/paggins/ingest';
import type { PagginsApiOrder, PagginsWebhookOrder } from '../connectors/paggins/types';
import { upsertOrder } from './upsertOrder';
import { usdRateFor } from './fxRates';
import { scheduleDailyMetricsRefresh } from './dailyMetrics';
import { clearResponseCache } from '../cache/responseCache';

export interface ExistingPagginsRow {
  id: string;
  status: OrderStatus | NormalizedOrderStatus;
  refundedAt: Date | null;
  chargebackAt: Date | null;
}

export type PagginsLineAction =
  | { kind: 'skip'; reason: string }
  | { kind: 'upsert'; saleFirst: boolean; status: NormalizedOrderStatus; eventAt: Date | null }
  | { kind: 'status'; status: NormalizedOrderStatus; eventAt: Date | null };

const isReversal = (s: string) => s === 'REFUNDED' || s === 'CHARGEBACK';

/** Decisão por linha (pura — testada em pagginsIngest.test.ts). */
export function decidePagginsLine(
  incoming: NormalizedOrderStatus | null,
  existing: ExistingPagginsRow | null,
  source: PagginsSource,
  eventAt: Date | null,
): PagginsLineAction {
  if (incoming == null) return { kind: 'skip', reason: 'nao_e_venda' };

  if (!existing) {
    if (incoming === 'CANCELED') return { kind: 'skip', reason: 'cancelado_sem_venda' };
    return { kind: 'upsert', saleFirst: isReversal(incoming), status: incoming, eventAt: isReversal(incoming) ? eventAt : null };
  }

  const ex = existing.status as NormalizedOrderStatus;
  // Status final da linha depois da regra de "estado final gruda".
  let next: NormalizedOrderStatus = incoming;
  let nextAt: Date | null = isReversal(incoming) ? eventAt : null;
  if (ex === 'CHARGEBACK') {
    next = 'CHARGEBACK';
    nextAt = existing.chargebackAt;
  } else if (ex === 'REFUNDED' && incoming !== 'CHARGEBACK') {
    next = 'REFUNDED';
    nextAt = existing.refundedAt;
  } else if (ex === 'CANCELED' && !isReversal(incoming)) {
    next = 'CANCELED';
    nextAt = null;
  }

  if (source === 'webhook') return { kind: 'upsert', saleFirst: false, status: next, eventAt: nextAt ?? (isReversal(next) ? eventAt : null) };
  if (next === ex) return { kind: 'skip', reason: 'sem_mudanca' };
  return { kind: 'status', status: next, eventAt: nextAt ?? eventAt };
}

/**
 * Status do pedido sem precisar do câmbio — pra descartar recusado/aguardando
 * antes de buscar cotação.
 */
export function pagginsIncomingStatus(
  raw: PagginsApiOrder | PagginsWebhookOrder,
  event?: string | null,
): NormalizedOrderStatus | null {
  return mapPagginsStatus(raw.status, { event, isChargeback: (raw as PagginsWebhookOrder).isChargeback });
}

/** Parse com o câmbio do dia da venda. */
export async function parsePagginsWithFx(
  raw: PagginsApiOrder | PagginsWebhookOrder,
  opts: Omit<PagginsParseOptions, 'usdRate' | 'fxDate' | 'fxSource'>,
): Promise<PagginsParsed> {
  const fx = await usdRateFor(pagginsCurrency(raw), pagginsSaleDay(raw));
  return parsePagginsOrder(raw, { ...opts, usdRate: fx.rate, fxDate: fx.date, fxSource: fx.source });
}

export interface PagginsApplyStats {
  created: number;
  updated: number;
  statusChanged: number;
  skipped: number;
  skipReasons: Record<string, number>;
}

export function emptyApplyStats(): PagginsApplyStats {
  return { created: 0, updated: 0, statusChanged: 0, skipped: 0, skipReasons: {} };
}

const EXISTING_SELECT = { id: true, externalId: true, status: true, refundedAt: true, chargebackAt: true } as const;

/** Linhas já gravadas, por externalId (uma consulta por bloco de 1000). */
export async function loadExistingPaggins(externalIds: string[]): Promise<Map<string, ExistingPagginsRow>> {
  const map = new Map<string, ExistingPagginsRow>();
  for (let i = 0; i < externalIds.length; i += 1000) {
    const rows = await db.order.findMany({
      where: { platform: { slug: 'paggins' }, externalId: { in: externalIds.slice(i, i + 1000) } },
      select: EXISTING_SELECT,
    });
    for (const r of rows) map.set(r.externalId, r);
  }
  return map;
}

/**
 * Grava as linhas de um pedido já parseado. `existing` pré-carregado (sync em
 * lote) ou lido aqui (webhook). Acumula em `stats`.
 */
export async function applyPagginsParsed(
  parsed: PagginsParsed,
  source: PagginsSource,
  stats: PagginsApplyStats,
  existing?: Map<string, ExistingPagginsRow>,
): Promise<void> {
  const known = existing ?? await loadExistingPaggins(parsed.lines.map((l) => l.externalId));
  let touchedByStatus = false;
  for (const line of parsed.lines) {
    const action = decidePagginsLine(parsed.status, known.get(line.externalId) ?? null, source, line.eventAt ?? null);
    if (action.kind === 'skip') {
      stats.skipped++;
      stats.skipReasons[action.reason] = (stats.skipReasons[action.reason] ?? 0) + 1;
      continue;
    }
    if (action.kind === 'status') {
      const row = known.get(line.externalId)!;
      const at = action.eventAt ?? new Date();
      await db.order.update({
        where: { id: row.id },
        data: {
          status: action.status as OrderStatus,
          eventType: line.eventType,
          ...(action.status === 'REFUNDED' ? { refundedAt: at } : {}),
          ...(action.status === 'CHARGEBACK' ? { chargebackAt: at } : {}),
        },
      });
      stats.statusChanged++;
      touchedByStatus = true;
      continue;
    }
    if (action.saleFirst) {
      await upsertOrder({ ...line, status: 'APPROVED', eventAt: null });
    }
    const result = await upsertOrder({ ...line, status: action.status, eventAt: action.eventAt });
    if (action.saleFirst || result.created) stats.created++;
    else stats.updated++;
  }
  if (touchedByStatus) {
    scheduleDailyMetricsRefresh();
    clearResponseCache();
  }
}
