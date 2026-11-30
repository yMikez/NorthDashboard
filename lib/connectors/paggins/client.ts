// Cliente da API de pedidos da Paggins (GET /v1/sdk/orders).
//
//   - Auth: Authorization: Bearer sk_live_… (sk_test_… → api-test).
//   - Filtro SÓ por data de criação: createdFrom (inclusivo) / createdTo
//     (exclusivo), ISO com fuso, no máximo 31 dias por consulta — janelas
//     maiores são fatiadas aqui.
//   - Paginação por cursor (nextCursor; null = acabou), limit ≤ 100.
//   - Limite: 60 req/min e 3 simultâneas por loja → uma chamada por vez com
//     intervalo de ~1,1 s; 429/503 esperam e tentam de novo.
//   - 403 scope_required = o suporte da Paggins ainda não liberou a API de
//     pedidos pra loja.

import type { PagginsApiOrder, PagginsApiPage } from './types';

const PAGE_LIMIT = 100;
const MAX_WINDOW_DAYS = 30;
const GAP_MS = 1_100;
const RETRY_WAIT_MS = 5_000;
const MAX_RETRIES = 4;
const TIMEOUT_MS = 30_000;
const MAX_PAGES_PER_WINDOW = 500;

export class PagginsApiError extends Error {
  constructor(public status: number, public code: string | null, message: string) {
    super(message);
    this.name = 'PagginsApiError';
  }
}

export function pagginsApiBase(apiKey: string): string {
  const override = process.env.PAGGINS_API_BASE?.trim();
  if (override) return override.replace(/\/+$/, '');
  return apiKey.startsWith('sk_test_') ? 'https://api-test.paggins.com' : 'https://api.paggins.com';
}

/** ISO com fuso explícito (a API recusa data sem offset). */
export function pagginsIso(d: Date): string {
  return `${d.toISOString().slice(0, 19)}+00:00`;
}

/** Fatia [from, to) em janelas de até 30 dias. */
export function pagginsWindows(from: Date, to: Date, maxDays = MAX_WINDOW_DAYS): Array<[Date, Date]> {
  const out: Array<[Date, Date]> = [];
  const step = maxDays * 86_400_000;
  for (let a = from.getTime(); a < to.getTime(); a += step) {
    out.push([new Date(a), new Date(Math.min(a + step, to.getTime()))]);
  }
  return out;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let lastCallAt = 0;

async function getPage(apiKey: string, params: URLSearchParams): Promise<PagginsApiPage> {
  const url = `${pagginsApiBase(apiKey)}/v1/sdk/orders?${params.toString()}`;
  for (let attempt = 0; ; attempt++) {
    const wait = lastCallAt + GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastCallAt = Date.now();
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.ok) return (await res.json()) as PagginsApiPage;
    const text = await res.text().catch(() => '');
    let code: string | null = null;
    try {
      const body = JSON.parse(text) as { code?: unknown; error?: { code?: unknown } };
      code = typeof body.code === 'string' ? body.code
        : typeof body.error?.code === 'string' ? body.error.code : null;
    } catch { /* corpo não-JSON */ }
    if ((res.status === 429 || res.status === 503) && attempt < MAX_RETRIES) {
      await sleep(RETRY_WAIT_MS * (attempt + 1));
      continue;
    }
    const hint = res.status === 401 ? ' (chave inválida ou inativa)'
      : res.status === 403 ? ' (API de pedidos não liberada pra loja — pedir ao suporte da Paggins)'
        : '';
    throw new PagginsApiError(res.status, code, `Paggins API ${res.status}${code ? ` ${code}` : ''}${hint}`);
  }
}

/** Todos os pedidos criados em [from, to), janelas de 30 dias, todas as páginas. */
export async function fetchPagginsOrders(apiKey: string, from: Date, to: Date): Promise<PagginsApiOrder[]> {
  const out: PagginsApiOrder[] = [];
  for (const [a, b] of pagginsWindows(from, to)) {
    let cursor: string | null = null;
    let pages = 0;
    do {
      const params = new URLSearchParams({
        createdFrom: pagginsIso(a),
        createdTo: pagginsIso(b),
        limit: String(PAGE_LIMIT),
      });
      if (cursor) params.set('cursor', cursor);
      const page = await getPage(apiKey, params);
      out.push(...(page.data ?? []));
      cursor = page.nextCursor ?? null;
      pages++;
    } while (cursor && pages < MAX_PAGES_PER_WINDOW);
  }
  return out;
}
