// Análise › Paggins (provisória) — aba PROVISÓRIA com os pedidos da Paggins como o painel
// de dados do Douglas mostra (página Paggins do dataquality), LIDOS do que ele
// publica: dados_oficiais.dq_paggins_vendas (cópia de
// report_data_quality.paggins_vendas, mesma publicação). Nada é recalculado
// com outra regra aqui; o mesmo período dá o mesmo número nos dois painéis.
//
// Diferente do conector Paggins do dashboard (lib/connectors/paggins, que
// grava em Order): aqui entram as 11 lojas, todos os pedidos (inclusive teste,
// recusados e pendentes) e cada valor na moeda do pedido — BRL e USD
// separados, SEM câmbio. O reembolso entra no dia da venda (a API da Paggins
// não manda a data do estorno). Afiliado, comissão, taxas, chargeback e país
// só vêm no webhook da Paggins: ficam em aberto ("aguardando Paggins").
//
// 1 linha por ITEM do pedido (o order bump é linha própria). Dia = dia de
// Brasília (BRT) do pedido.

import { Prisma } from '@prisma/client';
import { db } from '../db';
import { brtDia } from './oficial';

export interface PagginsLinha {
  dia: string;
  criadoEm: string | null;
  linhaId: string;
  pedidoId: string;
  numeroPedido: string | null;
  loja: string | null;
  lojaNome: string | null;
  /** MAIN (frente), BUMP, UPSELL ou DOWNSELL. */
  etapa: string | null;
  produto: string | null;
  status: string | null;
  /** PAID, REFUNDED ou REFUND_APPROVED: entra nas somas de venda. */
  contaComoVenda: boolean;
  reembolsado: boolean;
  moeda: string;
  valor: number;
  valorReembolsado: number;
  desconto: number;
  frete: number;
  metodoPagamento: string | null;
  atualizadoEm: string | null;
}

export interface PagginsResultado {
  /** false = a tabela ainda não chegou ao dados_oficiais (antes da 1ª publicação com ela). */
  disponivel: boolean;
  publicacao: { id: number; publicadoEm: string } | null;
  diaInicio: string;
  diaFim: string;
  /** Linhas do período (dia BRT entre diaInicio e diaFim). */
  linhas: PagginsLinha[];
  /** Base inteira da publicação, sem o filtro de período. */
  base: { pedidos: number; lojas: number; primeiroDia: string | null; ultimoPedidoEm: string | null };
}

export interface PagginsRow {
  dia: string;
  criado_em_utc: Date | string | null;
  linha_id: string;
  pedido_id: string;
  numero_pedido: string | null;
  loja: string | null;
  loja_nome: string | null;
  etapa: string | null;
  produto: string | null;
  status: string | null;
  conta_como_venda: boolean | null;
  reembolsado: boolean | null;
  moeda: string | null;
  valor: number | null;
  valor_reembolsado: number | null;
  desconto: number | null;
  frete: number | null;
  metodo_pagamento: string | null;
  atualizado_em_utc: Date | string | null;
}

const TABELA = 'dados_oficiais.dq_paggins_vendas';
const iso = (v: Date | string | null) => (v == null ? null : new Date(v).toISOString());
const n0 = (v: number | null | undefined) => (v == null ? 0 : Number(v));

export function mapPagginsRow(r: PagginsRow): PagginsLinha {
  return {
    dia: String(r.dia),
    criadoEm: iso(r.criado_em_utc),
    linhaId: r.linha_id,
    pedidoId: r.pedido_id,
    numeroPedido: r.numero_pedido,
    loja: r.loja,
    lojaNome: r.loja_nome,
    etapa: r.etapa,
    produto: r.produto,
    status: r.status,
    contaComoVenda: r.conta_como_venda === true,
    reembolsado: r.reembolsado === true,
    moeda: r.moeda || '?',
    valor: n0(r.valor),
    valorReembolsado: n0(r.valor_reembolsado),
    desconto: n0(r.desconto),
    frete: n0(r.frete),
    metodoPagamento: r.metodo_pagamento,
    atualizadoEm: iso(r.atualizado_em_utc),
  };
}

/** Linhas da publicação mais recente, no período (dia BRT). */
export function pagginsSql(diaInicio: string, diaFim: string): Prisma.Sql {
  return Prisma.sql`
    SELECT dia::text AS dia, criado_em_utc, linha_id, pedido_id, numero_pedido, loja, loja_nome, etapa, produto,
           status, conta_como_venda, reembolsado, moeda, valor::float8 AS valor,
           valor_reembolsado::float8 AS valor_reembolsado, desconto::float8 AS desconto, frete::float8 AS frete,
           metodo_pagamento, atualizado_em_utc
    FROM dados_oficiais.dq_paggins_vendas
    WHERE publicacao_id = (SELECT max(publicacao_id) FROM dados_oficiais.dq_paggins_vendas)
      AND dia BETWEEN ${diaInicio}::date AND ${diaFim}::date
    ORDER BY criado_em_utc, linha_id`;
}

export async function getPaggins(startDate: Date, endDate: Date): Promise<PagginsResultado> {
  const diaInicio = brtDia(startDate);
  const diaFim = brtDia(endDate);
  const vazio: PagginsResultado = {
    disponivel: false, publicacao: null, diaInicio, diaFim, linhas: [],
    base: { pedidos: 0, lojas: 0, primeiroDia: null, ultimoPedidoEm: null },
  };
  const [{ existe }] = await db.$queryRaw<Array<{ existe: boolean }>>(
    Prisma.sql`SELECT to_regclass(${TABELA}) IS NOT NULL AS existe`);
  if (!existe) return vazio;

  const [rows, base, pub] = await Promise.all([
    db.$queryRaw<PagginsRow[]>(pagginsSql(diaInicio, diaFim)),
    db.$queryRaw<Array<{ publicacao_id: number | null; pedidos: number; lojas: number; primeiro_dia: string | null; ultimo: Date | null }>>(Prisma.sql`
      SELECT max(publicacao_id)::float8 AS publicacao_id, count(DISTINCT pedido_id)::int AS pedidos,
             count(DISTINCT loja)::int AS lojas, min(dia)::text AS primeiro_dia, max(criado_em_utc) AS ultimo
      FROM dados_oficiais.dq_paggins_vendas
      WHERE publicacao_id = (SELECT max(publicacao_id) FROM dados_oficiais.dq_paggins_vendas)`),
    db.$queryRaw<Array<{ id: number; publicado_em: Date }>>(Prisma.sql`
      SELECT publicacao_id AS id, publicado_em FROM dados_oficiais._publicacao
      WHERE publicacao_id = (SELECT max(publicacao_id) FROM dados_oficiais.dq_paggins_vendas)
      LIMIT 1`),
  ]);
  const b = base[0];
  const p = pub[0];
  return {
    disponivel: true,
    publicacao: p ? { id: Number(p.id), publicadoEm: new Date(p.publicado_em).toISOString() } : null,
    diaInicio, diaFim,
    linhas: rows.map(mapPagginsRow),
    base: {
      pedidos: b ? Number(b.pedidos) : 0,
      lojas: b ? Number(b.lojas) : 0,
      primeiroDia: b?.primeiro_dia ?? null,
      ultimoPedidoEm: iso(b?.ultimo ?? null),
    },
  };
}
