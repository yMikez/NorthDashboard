// GET /api/metrics/paggins — aba provisória Análise › (Paggins): pedidos da
// Paggins como o painel de dados do Douglas publica (lib/services/paggins.ts,
// dados_oficiais.dq_paggins_vendas). Período = dia de Brasília do pedido.

import { NextResponse } from 'next/server';
import { getPaggins } from '@/lib/services/paggins';
import { requireTab, denyPortfolio } from '@/lib/auth/guard';
import { logger } from '@/lib/logger';
import { respondCached } from '@/lib/shared/metricsResponse';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireTab('paggins');
  if (!auth.ok) return auth.response;
  // Sem recorte por afiliado (a Paggins ainda não manda afiliado): fora do
  // alcance de quem tem carteira.
  const denied = denyPortfolio(auth.user);
  if (denied) return denied;
  const { searchParams } = new URL(req.url);

  const startDate = new Date(searchParams.get('start_date') ?? '');
  const endDate = new Date(searchParams.get('end_date') ?? '');
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return NextResponse.json({ error: 'start_date and end_date are required (ISO 8601)' }, { status: 400 });
  }
  if (startDate > endDate) {
    return NextResponse.json({ error: 'start_date must be <= end_date' }, { status: 400 });
  }

  try {
    return await respondCached('paggins', searchParams, () => getPaggins(startDate, endDate));
  } catch (err) {
    logger.error({ err }, 'metrics/paggins failed');
    return NextResponse.json({ error: 'query failed' }, { status: 500 });
  }
}
