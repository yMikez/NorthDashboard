// Câmbio moeda → USD por dia, pra plataforma que vende em moeda local e não
// manda a taxa no payload (Paggins: pedidos em BRL com liquidação em USD).
//
// Fonte: referência do Banco Central Europeu via Frankfurter
// (api.frankfurter.app, sem chave; fim de semana/feriado → último dia útil).
// Cache: tabela FxRate (date, base, quote) + memória. Só dia JÁ FECHADO
// (antes de hoje em UTC) é gravado no banco — o de hoje pode mudar e fica 1 h
// em memória. Sem rede: usa a taxa gravada mais recente até 7 dias antes; sem
// nada, lança FxUnavailableError (o pedido não entra com valor errado — o
// webhook devolve 500 e a Paggins reenvia; a sincronização tenta de novo).
//
// A taxa usada vai pro rawMetadata do pedido (usdRate, fxDate, fxSource).

import { Prisma } from '@prisma/client';
import { db } from '../db';
import { logger } from '../logger';

export class FxUnavailableError extends Error {
  constructor(public currency: string, public day: string) {
    super(`câmbio ${currency}→USD indisponível para ${day}`);
    this.name = 'FxUnavailableError';
  }
}

export interface UsdRate {
  rate: number;
  /** Dia da cotação usada (pode ser anterior ao pedido: fim de semana). */
  date: string;
  source: 'usd' | 'cache' | 'frankfurter' | 'fallback';
}

const FALLBACK_DAYS = 7;
const TODAY_TTL_MS = 60 * 60_000;
const memo = new Map<string, { at: number; value: UsdRate }>();

const dayStart = (day: string) => new Date(`${day}T00:00:00.000Z`);

async function fetchFrankfurter(ccy: string, day: string): Promise<{ rate: number; date: string } | null> {
  const base = process.env.FX_API_BASE?.trim().replace(/\/+$/, '') || 'https://api.frankfurter.app';
  try {
    const res = await fetch(`${base}/${day}?from=${encodeURIComponent(ccy)}&to=USD`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { date?: string; rates?: { USD?: number } };
    const rate = Number(body.rates?.USD);
    return rate > 0 ? { rate, date: typeof body.date === 'string' ? body.date : day } : null;
  } catch (err) {
    logger.warn({ err, ccy, day }, '[fx] frankfurter falhou');
    return null;
  }
}

/** Multiplicador moeda → USD do dia `day` (YYYY-MM-DD, UTC). */
export async function usdRateFor(currency: string, day: string, now: Date = new Date()): Promise<UsdRate> {
  const ccy = currency.trim().toUpperCase();
  if (ccy === 'USD') return { rate: 1, date: day, source: 'usd' };
  const key = `${ccy}|${day}`;
  const today = now.toISOString().slice(0, 10);
  const closed = day < today;

  const hit = memo.get(key);
  if (hit && (closed || now.getTime() - hit.at < TODAY_TTL_MS)) return hit.value;

  if (closed) {
    const row = await db.fxRate.findUnique({
      where: { date_base_quote: { date: dayStart(day), base: ccy, quote: 'USD' } },
      select: { rate: true },
    });
    if (row) {
      const value: UsdRate = { rate: Number(row.rate), date: day, source: 'cache' };
      memo.set(key, { at: now.getTime(), value });
      return value;
    }
  }

  const fetched = await fetchFrankfurter(ccy, day);
  if (fetched) {
    const value: UsdRate = { rate: fetched.rate, date: fetched.date, source: 'frankfurter' };
    memo.set(key, { at: now.getTime(), value });
    if (closed) {
      await db.fxRate.upsert({
        where: { date_base_quote: { date: dayStart(day), base: ccy, quote: 'USD' } },
        create: { date: dayStart(day), base: ccy, quote: 'USD', rate: new Prisma.Decimal(fetched.rate) },
        update: { rate: new Prisma.Decimal(fetched.rate) },
      }).catch((err) => logger.warn({ err, ccy, day }, '[fx] gravar cotação falhou'));
    }
    return value;
  }

  const fallback = await db.fxRate.findFirst({
    where: {
      base: ccy,
      quote: 'USD',
      date: { lte: dayStart(day), gte: new Date(dayStart(day).getTime() - FALLBACK_DAYS * 86_400_000) },
    },
    orderBy: { date: 'desc' },
    select: { rate: true, date: true },
  });
  if (fallback) {
    return { rate: Number(fallback.rate), date: fallback.date.toISOString().slice(0, 10), source: 'fallback' };
  }
  throw new FxUnavailableError(ccy, day);
}
