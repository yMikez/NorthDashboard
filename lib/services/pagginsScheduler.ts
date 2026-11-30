// Scheduler in-process da sincronização da Paggins (mesmo molde da Logicall):
//   - a cada 30 min: últimos 3 dias (pedido novo que o webhook perdeu);
//   - 1x por dia (a cada 48 ticks): últimos 90 dias — a API só filtra por
//     data de criação, então estorno de venda antiga só aparece relendo-a.
// Primeira rodada 90 s após o boot, já longa (cobre o tempo fora do ar).
// Sem chave → pulado em silêncio. Timers unref'd; idempotente.

import {
  syncPaggins, pagginsWindowOfDays, PagginsNotConfiguredError, PagginsSyncBusyError,
} from './pagginsSync';
import { logger } from '../logger';

const FIRST_RUN_DELAY_MS = 90_000;
const INTERVAL_MS = 30 * 60_000;
const LONG_EVERY_TICKS = 48;
export const PAGGINS_SHORT_WINDOW_DAYS = 3;
export const PAGGINS_LONG_WINDOW_DAYS = 90;

let started = false;
let ticks = 0;

async function tick(long: boolean): Promise<void> {
  try {
    await syncPaggins(pagginsWindowOfDays(long ? PAGGINS_LONG_WINDOW_DAYS : PAGGINS_SHORT_WINDOW_DAYS), {
      source: long ? 'scheduler-paggins-long' : 'scheduler-paggins',
    });
  } catch (err) {
    if (err instanceof PagginsNotConfiguredError || err instanceof PagginsSyncBusyError) return;
    logger.warn({ err, long }, '[pagginsScheduler] rodada falhou (tenta de novo no próximo tick)');
  }
}

export function startPagginsScheduler(): void {
  if (started) return;
  started = true;
  const first = setTimeout(() => {
    void tick(true);
    const every = setInterval(() => {
      ticks++;
      void tick(ticks % LONG_EVERY_TICKS === 0);
    }, INTERVAL_MS);
    every.unref?.();
  }, FIRST_RUN_DELAY_MS);
  first.unref?.();
  logger.info({ intervalMin: INTERVAL_MS / 60_000, longWindowDays: PAGGINS_LONG_WINDOW_DAYS }, '[pagginsScheduler] armado');
}
