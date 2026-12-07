// GET /api/metrics/paggins — aba Análise › Paggins: pedidos da Paggins como o painel de
// dados do Douglas publica (lib/services/paggins.ts, dados_oficiais.dq_paggins_vendas).
// Sem start_date/end_date = a base inteira da publicação (a tela tem seletor de período
// próprio e compara com o período anterior no navegador). Com as duas datas = só o
// período (dia de Brasília do pedido).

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
  // Sem recorte por carteira de afiliados: fora do alcance de quem tem carteira.
  const denied = denyPortfolio(auth.user);
  if (denied) return denied;
  const { searchParams } = new URL(req.url);

  const s = searchParams.get('start_date');
  const e = searchParams.get('end_date');
  if (!s !== !e) {
    return NextResponse.json({ error: 'start_date and end_date go together (ISO 8601), or neither for the whole base' }, { status: 400 });
  }
  const startDate = s ? new Date(s) : null;
  const endDate = e ? new Date(e) : null;
  if ((startDate && Number.isNaN(startDate.getTime())) || (endDate && Number.isNaN(endDate.getTime()))) {
    return NextResponse.json({ error: 'start_date and end_date must be ISO 8601' }, { status: 400 });
  }
  if (startDate && endDate && startDate > endDate) {
    return NextResponse.json({ error: 'start_date must be <= end_date' }, { status: 400 });
  }

  try {
    return await respondCached('paggins', searchParams, () => getPaggins(startDate, endDate));
  } catch (err) {
    logger.error({ err }, 'metrics/paggins failed');
    return NextResponse.json({ error: 'query failed' }, { status: 500 });
  }
}
