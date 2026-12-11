// Paggins: estado da integração e sincronização manual/backfill.
//
//   GET  /api/admin/paggins[?store=<loja>] → estado (chave, webhook, última rodada, pedidos)
//   POST /api/admin/paggins[?store=<loja>&start=YYYY-MM-DD&end=YYYY-MM-DD]
//     sem datas → últimos 3 dias; com datas → intervalo (dias UTC, fim incluso)
//     sem store → todas as lojas com chave
//
// Auth: sessão ADMIN (botão em Plataformas) OU bearer INGEST_SECRET.

import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/guard';
import { checkIngestSecret } from '@/lib/ingest/auth';
import {
  syncPaggins, getPagginsStatus, pagginsWindowOfDates, pagginsWindowOfDays,
  PagginsNotConfiguredError, PagginsSyncBusyError,
} from '@/lib/services/pagginsSync';
import { PagginsApiError } from '@/lib/connectors/paggins/client';
import { pagginsStore } from '@/lib/connectors/paggins/stores';
import { logger } from '@/lib/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

async function authorized(req: Request): Promise<NextResponse | null> {
  const bearer = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? null;
  if (bearer && checkIngestSecret(bearer)) return null;
  const auth = await requireAdmin();
  return auth.ok ? null : auth.response;
}

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const MAX_BACKFILL_DAYS = 400;

export async function GET(req: Request) {
  const denied = await authorized(req);
  if (denied) return denied;
  const store = new URL(req.url).searchParams.get('store');
  if (store && !pagginsStore(store)) return NextResponse.json({ error: 'loja desconhecida' }, { status: 404 });
  return NextResponse.json(await getPagginsStatus(store));
}

export async function POST(req: Request) {
  const denied = await authorized(req);
  if (denied) return denied;
  const { searchParams } = new URL(req.url);
  const start = searchParams.get('start');
  const end = searchParams.get('end');
  const store = searchParams.get('store');
  if (store && !pagginsStore(store)) return NextResponse.json({ error: 'loja desconhecida' }, { status: 404 });
  if ((start && !YMD.test(start)) || (end && !YMD.test(end))) {
    return NextResponse.json({ error: 'start/end no formato YYYY-MM-DD' }, { status: 400 });
  }
  if ((start && !end) || (!start && end)) {
    return NextResponse.json({ error: 'informe start E end (ou nenhum)' }, { status: 400 });
  }
  const window = start && end ? pagginsWindowOfDates(start, end) : pagginsWindowOfDays(3);
  const days = (window.to.getTime() - window.from.getTime()) / 86_400_000;
  if (!(days > 0) || days > MAX_BACKFILL_DAYS) {
    return NextResponse.json({ error: `intervalo entre 1 e ${MAX_BACKFILL_DAYS} dias` }, { status: 400 });
  }
  try {
    const stats = await syncPaggins(window, { source: 'manual-paggins', store });
    return NextResponse.json({ ok: true, ...stats });
  } catch (err) {
    if (err instanceof PagginsNotConfiguredError) {
      return NextResponse.json({ error: 'not_configured', message: err.message }, { status: 409 });
    }
    if (err instanceof PagginsSyncBusyError) {
      return NextResponse.json({ error: 'busy', message: err.message }, { status: 409 });
    }
    logger.error({ err }, 'admin/paggins sync failed');
    const message = err instanceof PagginsApiError || err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: 'sync failed', message }, { status: 502 });
  }
}
