// Etapa FE (página de vendas) no SQL da aba VSLs, no Postgres embutido:
// venda real = vendas FE da família na plataforma ÷ visitas da página; compra
// confirmada só na BuyGoods (sessid2); a página de upsell não muda.
import type { PGlite } from '@electric-sql/pglite';
import type { Prisma } from '@prisma/client';
import { Prisma as P } from '@prisma/client';
import { beforeAll, describe, expect, it } from 'vitest';
import { migratedPglite } from '../test/pgliteDb';
import { linkedRowsSql, realRowsSql, visitSessionSql } from './vslPerformance';
import { visitUpsertSql } from './vsl';

const run = <T,>(db: PGlite, sql: Prisma.Sql) => db.query<T>(sql.text, sql.values as unknown[]);

async function insert(db: PGlite, table: string, values: Record<string, unknown>) {
  const cols = await db.query<{ column_name: string; data_type: string; udt_name: string }>(
    `SELECT column_name, data_type, udt_name FROM information_schema.columns
      WHERE table_name = $1 AND is_nullable = 'NO' AND column_default IS NULL`, [table]);
  const row: Record<string, unknown> = { ...values };
  for (const c of cols.rows) {
    if (c.column_name in row) continue;
    if (c.data_type === 'USER-DEFINED') {
      const e = await db.query<{ enumlabel: string }>(`SELECT e.enumlabel FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = $1 ORDER BY e.enumsortorder LIMIT 1`, [c.udt_name]);
      row[c.column_name] = e.rows[0]?.enumlabel;
    } else if (/char|text/.test(c.data_type)) row[c.column_name] = `x-${c.column_name}`;
    else if (/numeric|integer|bigint|double|real|smallint/.test(c.data_type)) row[c.column_name] = 0;
    else if (c.data_type === 'boolean') row[c.column_name] = false;
    else if (/timestamp|date/.test(c.data_type)) row[c.column_name] = new Date('2026-10-01T12:00:00Z');
    else if (/json/.test(c.data_type)) row[c.column_name] = '{}';
  }
  const keys = Object.keys(row);
  await db.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(', ')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')})`, keys.map((k) => row[k]));
}

let n = 0;
async function order(db: PGlite, o: { plat: string; prod: string; type: string; ext?: string; session?: string | null; step?: number | null; gross: number; at: string; status?: string }) {
  n += 1;
  await insert(db, 'Order', {
    id: `o${n}`, platformId: o.plat, productId: o.prod, externalId: o.ext ?? `e${n}`, parentExternalId: null,
    funnelSessionId: o.session ?? null, productType: o.type, funnelStep: o.step ?? null, grossAmountUsd: o.gross,
    status: o.status ?? 'APPROVED', orderedAt: new Date(o.at),
  });
}

describe('SQL da aba VSLs — etapa FE (página de vendas)', () => {
  let db: PGlite;
  const START = new Date('2026-10-05T03:00:00Z'); // 05/10 BRT
  const END = new Date('2026-10-06T02:59:59Z');
  const INSTALLED = new Date('2026-10-03T12:00:00Z');

  beforeAll(async () => {
    db = await migratedPglite();
    await insert(db, 'Platform', { id: 'bg', slug: 'buygoods' });
    await insert(db, 'Platform', { id: 'jv', slug: 'jvzoo' });
    await insert(db, 'Product', { id: 'bg_fe6', platformId: 'bg', externalId: 'ge6', family: 'GlycoEden', bottles: 6 });
    await insert(db, 'Product', { id: 'bg_fe3', platformId: 'bg', externalId: 'ge3', family: 'GlycoEden', bottles: 3 });
    await insert(db, 'Product', { id: 'bg_nc', platformId: 'bg', externalId: 'nc6', family: 'NightCalm', bottles: 6 });
    await insert(db, 'Product', { id: 'jv_fe', platformId: 'jv', externalId: 'ge-fe', family: 'GlycoEden' });
    await insert(db, 'VslPage', { id: 'p_fe_bg', key: 'glycoeden-fe-buygoods', family: 'GlycoEden', stage: 'FE', platform: 'buygoods', installedAt: INSTALLED, updatedAt: new Date() });
    await insert(db, 'VslPage', { id: 'p_fe_jv', key: 'glycoeden-fe-jvzoo', family: 'GlycoEden', stage: 'FE', platform: 'jvzoo', installedAt: INSTALLED, updatedAt: new Date() });
    await insert(db, 'VslPage', { id: 'p_up_bg', key: 'glycoeden-up01-buygoods', family: 'GlycoEden', stage: 'UP01', platform: 'buygoods', installedAt: INSTALLED, updatedAt: new Date() });

    // 05/10 BRT — BuyGoods: 2 fronts GlycoEden (6 e 3 potes) + 1 de outra família.
    await order(db, { plat: 'bg', prod: 'bg_fe6', type: 'FRONTEND', ext: 'b1', session: 'sa', gross: 294, at: '2026-10-05T12:10:00Z' });
    await order(db, { plat: 'bg', prod: 'bg_fe3', type: 'FRONTEND', ext: 'b2', session: 'sb', gross: 177, at: '2026-10-05T13:00:00Z' });
    await order(db, { plat: 'bg', prod: 'bg_nc', type: 'FRONTEND', ext: 'b3', session: 'sc', gross: 294, at: '2026-10-05T14:00:00Z' });
    await order(db, { plat: 'bg', prod: 'bg_fe6', type: 'FRONTEND', ext: 'b4', session: 'sd', gross: 294, at: '2026-10-05T15:00:00Z', status: 'REFUNDED' });
    // JVZoo: 1 front.
    await order(db, { plat: 'jv', prod: 'jv_fe', type: 'FRONTEND', ext: 'j1', gross: 69, at: '2026-10-05T15:00:00Z' });

    const ev = (visitId: string, pageId: string, platform: string, type: string, extra: Partial<Parameters<typeof visitUpsertSql>[0]> = {}) =>
      run(db, visitUpsertSql({ visitId, pageId, vslId: 'vsl_a', testId: null, armId: null, platform, sessionKey: null, pageUrl: 'getglycoeden.com/', type, second: 0, ...extra }));
    // Página de vendas BuyGoods: 3 visitas; a 1ª clicou e o sessid2 veio no clique.
    await ev('fe-visit-01', 'p_fe_bg', 'buygoods', 'view', { affiliateKey: '62@13457' });
    await ev('fe-visit-01', 'p_fe_bg', 'buygoods', 'accept', { sessionKey: 'sessid2:sa' });
    await ev('fe-visit-02', 'p_fe_bg', 'buygoods', 'view', { sessionKey: 'sessid2:zz' });
    await ev('fe-visit-03', 'p_fe_bg', 'buygoods', 'view');
    // JVZoo: 1 visita com afiliado que clicou.
    await ev('fe-visit-04', 'p_fe_jv', 'jvzoo', 'view', { affiliateKey: '3552295' });
    await ev('fe-visit-04', 'p_fe_jv', 'jvzoo', 'accept');
    await db.query(`UPDATE "VslVisit" SET "firstAt" = '2026-10-05T12:00:00Z'`);
  }, 120_000);

  it('o sessid2 que chega só no clique fica gravado na visita', async () => {
    const r = await db.query<{ sessionKey: string | null; affiliateKey: string | null }>(
      `SELECT "sessionKey", "affiliateKey" FROM "VslVisit" WHERE id = 'fe-visit-01'`);
    expect(r.rows[0]).toEqual({ sessionKey: 'sessid2:sa', affiliateKey: '62@13457' });
  });

  it('etapa FE vira FRONTEND na sessão casada', async () => {
    const r = await run<{ visit_id: string; pt: string; step: number; session: string | null }>(db,
      visitSessionSql(P.sql`v."pageId" IN ('p_fe_bg', 'p_fe_jv')`));
    const byId = Object.fromEntries(r.rows.map((x) => [x.visit_id, x]));
    expect(byId['fe-visit-01']).toMatchObject({ pt: 'FRONTEND', step: 1, session: 'sa' });
    expect(byId['fe-visit-03'].session).toBeNull();
    // JVZoo no front: não casa por afiliado + horário.
    expect(byId['fe-visit-04'].session).toBeNull();
  });

  it('compra confirmada: BuyGoods pelo sessid2; JVZoo fica de fora', async () => {
    const r = await run<{ pageId: string; linked: number; sold: number; revenue: number }>(db,
      linkedRowsSql(P.sql`v."firstAt" >= ${START} AND v."firstAt" <= ${END}`));
    expect(r.rows).toEqual([expect.objectContaining({ pageId: 'p_fe_bg', linked: 2, sold: 1, revenue: 294 })]);
  });

  it('venda real do front: vendas FE da família ÷ visitas da página (todas as potes)', async () => {
    const r = await run<{ pageId: string; day: string; fe: number; sales: number; revenue: number; fe_live: number; sales_live: number }>(db,
      realRowsSql({ start: START, end: END }));
    const byPage = Object.fromEntries(r.rows.map((x) => [x.pageId, x]));
    expect(byPage.p_fe_bg).toMatchObject({ day: '2026-10-05', fe: 3, sales: 2, revenue: 471, fe_live: 3, sales_live: 2 });
    expect(byPage.p_fe_jv).toMatchObject({ day: '2026-10-05', fe: 1, sales: 1, revenue: 69 });
    // A página de upsell continua contando as sessões com front (não as visitas do front).
    expect(byPage.p_up_bg).toMatchObject({ fe: 2, sales: 0 });
  });

  it('filtro de etapa FE traz só as páginas de vendas', async () => {
    const r = await run<{ pageId: string }>(db, realRowsSql({ start: START, end: END, stage: 'FE' }));
    expect(r.rows.map((x) => x.pageId).sort()).toEqual(['p_fe_bg', 'p_fe_jv']);
  });
});
