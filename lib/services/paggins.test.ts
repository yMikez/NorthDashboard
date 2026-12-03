import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { mapPagginsRow, pagginsSql, type PagginsRow } from './paggins';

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
        (publicacao_id, dia, criado_em_utc, linha_id, pedido_id, loja, etapa, status, conta_como_venda, reembolsado, moeda, valor, valor_reembolsado, desconto, frete)
      VALUES
        (1, '2026-12-01', '2026-12-01T12:00:00Z', 'velho', 'velho', 'a', 'MAIN', 'PAID', true, false, 'USD', 999, 0, 0, 0),
        (2, '2026-12-01', '2026-12-01T12:00:00Z', 'p1', 'p1', 'a', 'MAIN', 'PAID', true, false, 'USD', 49, 0, 0, 0),
        (2, '2026-12-01', '2026-12-01T12:00:00Z', 'p1:b', 'p1', 'a', 'BUMP', 'PAID', true, false, 'USD', 19.5, 0, 0, 0),
        (2, '2026-12-02', '2026-12-02T15:00:00Z', 'p2', 'p2', 'b', 'MAIN', 'REFUNDED', true, true, 'BRL', 97.9, 97.9, 2.1, 0),
        (2, '2026-12-02', '2026-12-02T16:00:00Z', 'p3', 'p3', 'b', 'MAIN', 'PAYMENT_ERROR', false, false, 'BRL', 97.9, 0, 0, 0),
        (2, '2026-12-05', '2026-12-05T16:00:00Z', 'p4', 'p4', 'b', 'MAIN', 'PAID', true, false, 'BRL', 10, 0, 0, 0);
    `);
  });
  afterAll(async () => { await pg?.close(); });

  const run = async (a: string, b: string) => {
    const sql = pagginsSql(a, b);
    return (await pg.query<PagginsRow>(sql.text, sql.values as unknown[])).rows.map(mapPagginsRow);
  };

  it('lê só a última publicação e o período (dia BRT), sem câmbio', async () => {
    const xs = await run('2026-12-01', '2026-12-03');
    expect(xs.map((x) => x.linhaId)).toEqual(['p1', 'p1:b', 'p2', 'p3']);
    expect(xs.find((x) => x.linhaId === 'p2')).toMatchObject({
      dia: '2026-12-02', moeda: 'BRL', valor: 97.9, valorReembolsado: 97.9, reembolsado: true, contaComoVenda: true, desconto: 2.1,
    });
    expect(xs.find((x) => x.linhaId === 'p3')).toMatchObject({ contaComoVenda: false, status: 'PAYMENT_ERROR' });
    expect(typeof xs[0].valor).toBe('number');
    expect(xs[0].criadoEm).toBe('2026-12-01T12:00:00.000Z');
  });
});
