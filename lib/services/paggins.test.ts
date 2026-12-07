import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { COLUNAS_OPCIONAIS, mapPagginsRow, pagginsColunasSql, pagginsSql, type PagginsRow } from './paggins';

const run = async (pg: PGlite, a: string | null, b: string | null) => {
  const cols = new Set((await pg.query<{ nome: string }>(pagginsColunasSql.text, pagginsColunasSql.values as unknown[])).rows.map((r) => r.nome));
  const sql = pagginsSql(a, b, cols);
  return (await pg.query<PagginsRow>(sql.text, sql.values as unknown[])).rows.map(mapPagginsRow);
};

describe('Paggins do painel de dados (PGlite)', () => {
  let pg: PGlite;
  beforeAll(async () => {
    pg = new PGlite();
    await pg.exec(`
      CREATE SCHEMA dados_oficiais;
      CREATE TABLE dados_oficiais.dq_paggins_vendas (
        publicacao_id bigint, dia date, criado_em_utc timestamptz, atualizado_em_utc timestamptz, linha_id text,
        pedido_id text, numero_pedido text, sessao_id text, loja text, loja_nome text, etapa text, produto text,
        quantidade bigint, status text, conta_como_venda boolean, reembolsado boolean, moeda text, valor numeric,
        desconto numeric, frete numeric, valor_reembolsado numeric, metodo_pagamento text, cupom text, afiliado_id text,
        comissao_afiliado numeric, taxas_paggins numeric, chargeback boolean, pais text, ultima_versao_em timestamptz);
      INSERT INTO dados_oficiais.dq_paggins_vendas
        (publicacao_id, dia, criado_em_utc, linha_id, pedido_id, sessao_id, loja, etapa, status, conta_como_venda, reembolsado, moeda, valor, valor_reembolsado, desconto, frete, quantidade, afiliado_id, comissao_afiliado, taxas_paggins, cupom)
      VALUES
        (1, '2026-12-01', '2026-12-01T12:00:00Z', 'velho', 'velho', 'velho', 'a', 'MAIN', 'PAID', true, false, 'USD', 999, 0, 0, 0, 1, null, null, null, null),
        (2, '2026-12-01', '2026-12-01T12:00:00Z', 'p1', 'p1', 'p1', 'a', 'MAIN', 'PAID', true, false, 'USD', 49, 0, 0, 0, 1, 'NRTVNT', 240, 5.1, 'BF10'),
        (2, '2026-12-01', '2026-12-01T12:00:00Z', 'p1:b', 'p1', 'p1', 'a', 'BUMP', 'PAID', true, false, 'USD', 19.5, 0, 0, 0, 2, 'NRTVNT', null, null, null),
        (2, '2026-12-02', '2026-12-02T15:00:00Z', 'p2', 'p2', 'p2', 'b', 'MAIN', 'REFUNDED', true, true, 'BRL', 97.9, 97.9, 2.1, 0, 1, null, null, null, null),
        (2, '2026-12-02', '2026-12-02T16:00:00Z', 'p3', 'p3', 'p3', 'b', 'MAIN', 'PAYMENT_ERROR', false, false, 'BRL', 97.9, 0, 0, 0, 1, null, 0, null, null),
        (2, '2026-12-05', '2026-12-05T16:00:00Z', 'p4', 'p4', 'p4', 'b', 'MAIN', 'PAID', true, false, 'BRL', 10, 0, 0, 0, 1, null, null, null, null);
    `);
  });
  afterAll(async () => { await pg?.close(); });

  it('lê só a última publicação e o período (dia BRT), sem câmbio', async () => {
    const xs = await run(pg, '2026-12-01', '2026-12-03');
    expect(xs.map((x) => x.linhaId)).toEqual(['p1', 'p1:b', 'p2', 'p3']);
    expect(xs.find((x) => x.linhaId === 'p2')).toMatchObject({
      dia: '2026-12-02', moeda: 'BRL', valor: 97.9, valorReembolsado: 97.9, reembolsado: true, contaComoVenda: true, desconto: 2.1,
    });
    expect(xs.find((x) => x.linhaId === 'p3')).toMatchObject({ contaComoVenda: false, status: 'PAYMENT_ERROR' });
    expect(typeof xs[0].valor).toBe('number');
    expect(xs[0].criadoEm).toBe('2026-12-01T12:00:00.000Z');
  });

  it('traz as colunas da tela nova: sessão, quantidade, cupom, afiliado, CPA e taxas (números, não texto)', async () => {
    const xs = await run(pg, '2026-12-01', '2026-12-01');
    expect(xs[0]).toMatchObject({ sessaoId: 'p1', quantidade: 1, cupom: 'BF10', afiliadoId: 'NRTVNT', comissaoAfiliado: 240, taxasPaggins: 5.1, chargeback: null, pais: null });
    expect(xs[1]).toMatchObject({ sessaoId: 'p1', quantidade: 2, comissaoAfiliado: null, taxasPaggins: null });
  });

  it('sem datas = a base inteira da última publicação', async () => {
    const xs = await run(pg, null, null);
    expect(xs.map((x) => x.linhaId)).toEqual(['p1', 'p1:b', 'p2', 'p3', 'p4']);
  });
});

describe('Paggins: cópia do Postgres sem as colunas novas (publicação antiga)', () => {
  let pg: PGlite;
  beforeAll(async () => {
    pg = new PGlite();
    await pg.exec(`
      CREATE SCHEMA dados_oficiais;
      CREATE TABLE dados_oficiais.dq_paggins_vendas (
        publicacao_id bigint, dia date, criado_em_utc timestamptz, atualizado_em_utc timestamptz, linha_id text,
        pedido_id text, numero_pedido text, loja text, loja_nome text, etapa text, produto text, status text,
        conta_como_venda boolean, reembolsado boolean, moeda text, valor numeric, desconto numeric, frete numeric,
        valor_reembolsado numeric, metodo_pagamento text);
      INSERT INTO dados_oficiais.dq_paggins_vendas (publicacao_id, dia, criado_em_utc, linha_id, pedido_id, loja, etapa, status, conta_como_venda, reembolsado, moeda, valor, valor_reembolsado, desconto, frete)
      VALUES (7, '2026-12-04', '2026-12-04T12:00:00Z', 'x1', 'x1', 'a', 'MAIN', 'PAID', true, false, 'USD', 59, 0, 0, 0);
    `);
  });
  afterAll(async () => { await pg?.close(); });

  it('não quebra: as colunas que faltam vêm nulas', async () => {
    const cols = new Set((await pg.query<{ nome: string }>(pagginsColunasSql.text, pagginsColunasSql.values as unknown[])).rows.map((r) => r.nome));
    expect(Object.keys(COLUNAS_OPCIONAIS).filter((c) => !cols.has(c))).toEqual(Object.keys(COLUNAS_OPCIONAIS));
    const xs = await run(pg, null, null);
    expect(xs).toHaveLength(1);
    expect(xs[0]).toMatchObject({ linhaId: 'x1', valor: 59, sessaoId: null, afiliadoId: null, comissaoAfiliado: null, taxasPaggins: null, quantidade: null, cupom: null });
  });
});
