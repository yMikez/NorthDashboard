// Análise › Paggins — os pedidos da Paggins como o painel de dados do Douglas publica
// (página Paggins do dataquality), LIDOS de dados_oficiais.dq_paggins_vendas (cópia de
// report_data_quality.paggins_vendas, mesma publicação). Nada é recalculado aqui: o
// servidor só entrega as linhas; a conta da tela (KPIs, gráficos, funil, pivot) é feita no
// navegador por lib/services/pagginsCalculo.ts (empacotado para o front).
//
// Diferente do conector Paggins do dashboard (lib/connectors/paggins, que grava em Order):
// aqui entram as 11 lojas, todos os pedidos (inclusive teste, recusados e pendentes) e cada
// valor na moeda do pedido — sem câmbio. O reembolso entra no dia da venda (a API da Paggins
// não manda a data do estorno). Afiliado, comissão (CPA) e taxas vêm da API desde 06/12/2026;
// chargeback e país só no webhook da Paggins (nulos por enquanto).
//
// 1 linha por ITEM do pedido (o order bump é linha própria). Dia = dia de Brasília (BRT).
//
// Contrato com o front: se a cópia do Postgres ainda não tiver uma coluna opcional (publicação
// antiga), ela vem nula e o nome sai em `colunasFaltando` — a tela mostra a coluna vazia com
// aviso em vez de quebrar.

import { Prisma } from '@prisma/client';
import { db } from '../db';
import { brtDia } from './oficial';

export interface PagginsLinha {
  dia: string;
  criadoEm: string | null;
  linhaId: string;
  pedidoId: string;
  numeroPedido: string | null;
  /** Sessão do funil = pedido principal (igual na frente, bump, upsell e downsell). */
  sessaoId: string | null;
  loja: string | null;
  lojaNome: string | null;
  /** MAIN (frente), BUMP, UPSELL ou DOWNSELL. */
  etapa: string | null;
  produto: string | null;
  quantidade: number | null;
  status: string | null;
  /** PAID, REFUND_REQUESTED, REFUNDED, REFUND_APPROVED ou PARTIALLY_REFUNDED: entra nas somas de venda. */
  contaComoVenda: boolean;
  reembolsado: boolean;
  moeda: string;
  valor: number;
  valorReembolsado: number;
  desconto: number;
  frete: number;
  metodoPagamento: string | null;
  cupom: string | null;
  /** Código do link ?aff= (ex.: NRTVNT); nulo = venda sem afiliado. */
  afiliadoId: string | null;
  /** CPA do pedido (só na 1ª linha; vem até em recusado/pendente: só vale com contaComoVenda). */
  comissaoAfiliado: number | null;
  /** Taxas da Paggins (plataforma + retenção + extra), só na 1ª linha. */
  taxasPaggins: number | null;
  chargeback: boolean | null;
  pais: string | null;
  atualizadoEm: string | null;
}

export interface PagginsResultado {
  /** false = a tabela ainda não chegou ao dados_oficiais (antes da 1ª publicação com ela). */
  disponivel: boolean;
  publicacao: { id: number; publicadoEm: string } | null;
  /** Período pedido (dia BRT); null = a base inteira da publicação. */
  diaInicio: string | null;
  diaFim: string | null;
  linhas: PagginsLinha[];
  /** Base inteira da publicação, sem o filtro de período. */
  base: { pedidos: number; lojas: number; primeiroDia: string | null; ultimoPedidoEm: string | null };
  /** Colunas opcionais que a cópia do Postgres ainda não tem (vêm nulas). */
  colunasFaltando: string[];
}

export interface PagginsRow {
  dia: string;
  criado_em_utc: Date | string | null;
  linha_id: string;
  pedido_id: string;
  numero_pedido: string | null;
  sessao_id: string | null;
  loja: string | null;
  loja_nome: string | null;
  etapa: string | null;
  produto: string | null;
  quantidade: number | string | null;
  status: string | null;
  conta_como_venda: boolean | null;
  reembolsado: boolean | null;
  moeda: string | null;
  valor: number | null;
  valor_reembolsado: number | null;
  desconto: number | null;
  frete: number | null;
  metodo_pagamento: string | null;
  cupom: string | null;
  afiliado_id: string | null;
  comissao_afiliado: number | null;
  taxas_paggins: number | null;
  chargeback: boolean | null;
  pais: string | null;
  atualizado_em_utc: Date | string | null;
}

const TABELA = 'dados_oficiais.dq_paggins_vendas';
const iso = (v: Date | string | null) => (v == null ? null : new Date(v).toISOString());
const n0 = (v: number | null | undefined) => (v == null ? 0 : Number(v));
const nOuNulo = (v: number | string | null | undefined) => (v == null ? null : Number(v));

/** Colunas que a tela usa além das do 1º contrato (03/12). Faltando no Postgres, saem nulas. */
export const COLUNAS_OPCIONAIS: Record<string, string> = {
  sessao_id: 'text',
  quantidade: 'float8',
  cupom: 'text',
  afiliado_id: 'text',
  comissao_afiliado: 'float8',
  taxas_paggins: 'float8',
  chargeback: 'boolean',
  pais: 'text',
};

export function mapPagginsRow(r: PagginsRow): PagginsLinha {
  return {
    dia: String(r.dia),
    criadoEm: iso(r.criado_em_utc),
    linhaId: r.linha_id,
    pedidoId: r.pedido_id,
    numeroPedido: r.numero_pedido,
    sessaoId: r.sessao_id ?? null,
    loja: r.loja,
    lojaNome: r.loja_nome,
    etapa: r.etapa,
    produto: r.produto,
    quantidade: nOuNulo(r.quantidade),
    status: r.status,
    contaComoVenda: r.conta_como_venda === true,
    reembolsado: r.reembolsado === true,
    moeda: r.moeda || '?',
    valor: n0(r.valor),
    valorReembolsado: n0(r.valor_reembolsado),
    desconto: n0(r.desconto),
    frete: n0(r.frete),
    metodoPagamento: r.metodo_pagamento,
    cupom: r.cupom ?? null,
    afiliadoId: r.afiliado_id ?? null,
    comissaoAfiliado: nOuNulo(r.comissao_afiliado),
    taxasPaggins: nOuNulo(r.taxas_paggins),
    chargeback: r.chargeback ?? null,
    pais: r.pais ?? null,
    atualizadoEm: iso(r.atualizado_em_utc),
  };
}

/** Linhas da publicação mais recente (dia BRT entre diaInicio e diaFim; sem datas = a base inteira).
 *  `existentes` = colunas que a tabela tem; opcional ausente vira NULL com o mesmo nome. */
export function pagginsSql(diaInicio: string | null, diaFim: string | null, existentes?: ReadonlySet<string>): Prisma.Sql {
  const opc = Object.entries(COLUNAS_OPCIONAIS).map(([c, tipo]) => {
    const tem = !existentes || existentes.has(c);
    if (!tem) return `NULL::${tipo} AS ${c}`;
    return tipo === 'float8' ? `${c}::float8 AS ${c}` : c;
  }).join(', ');
  const periodo = diaInicio && diaFim
    ? Prisma.sql`AND dia BETWEEN ${diaInicio}::date AND ${diaFim}::date`
    : Prisma.empty;
  return Prisma.sql`
    SELECT dia::text AS dia, criado_em_utc, linha_id, pedido_id, numero_pedido, loja, loja_nome, etapa, produto,
           status, conta_como_venda, reembolsado, moeda, valor::float8 AS valor,
           valor_reembolsado::float8 AS valor_reembolsado, desconto::float8 AS desconto, frete::float8 AS frete,
           metodo_pagamento, atualizado_em_utc, ${Prisma.raw(opc)}
    FROM dados_oficiais.dq_paggins_vendas
    WHERE publicacao_id = (SELECT max(publicacao_id) FROM dados_oficiais.dq_paggins_vendas)
      ${periodo}
    ORDER BY criado_em_utc, linha_id`;
}

/** Colunas da tabela no Postgres (para montar o SELECT sem quebrar com publicação antiga). */
export const pagginsColunasSql = Prisma.sql`
  SELECT column_name AS nome FROM information_schema.columns
  WHERE table_schema = 'dados_oficiais' AND table_name = 'dq_paggins_vendas'`;

export async function getPaggins(startDate: Date | null, endDate: Date | null): Promise<PagginsResultado> {
  const diaInicio = startDate ? brtDia(startDate) : null;
  const diaFim = endDate ? brtDia(endDate) : null;
  const vazio: PagginsResultado = {
    disponivel: false, publicacao: null, diaInicio, diaFim, linhas: [],
    base: { pedidos: 0, lojas: 0, primeiroDia: null, ultimoPedidoEm: null },
    colunasFaltando: [],
  };
  const [{ existe }] = await db.$queryRaw<Array<{ existe: boolean }>>(
    Prisma.sql`SELECT to_regclass(${TABELA}) IS NOT NULL AS existe`);
  if (!existe) return vazio;

  const cols = new Set((await db.$queryRaw<Array<{ nome: string }>>(pagginsColunasSql)).map((c) => c.nome));
  const colunasFaltando = Object.keys(COLUNAS_OPCIONAIS).filter((c) => !cols.has(c));

  const [rows, base, pub] = await Promise.all([
    db.$queryRaw<PagginsRow[]>(pagginsSql(diaInicio, diaFim, cols)),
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
    colunasFaltando,
  };
}
