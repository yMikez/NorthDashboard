// Paggins na aba VSLs, no Postgres embutido: o webhook liga a visita que
// clicou no checkout (nsv) à sessão da compra; o upsell herda pela visita do
// front (nsv:) ou pelo id do pedido na URL (order:).
import type { PGlite } from '@electric-sql/pglite';
import type { Prisma } from '@prisma/client';
import { Prisma as P } from '@prisma/client';
import { beforeAll, describe, expect, it } from 'vitest';
import { migratedPglite } from '../test/pgliteDb';
import { linkedRowsSql } from './vslPerformance';
import { linkPagginsVisitSql } from './pagginsIngest';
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
async function order(db: PGlite, o: { plat: string; prod: string; type: string; ext?: string; parent?: string | null; session?: string | null; step?: number | null; gross: number; at: string; status?: string }) {
  n += 1;
  await insert(db, 'Order', {
    id: `o${n}`, platformId: o.plat, productId: o.prod, externalId: o.ext ?? `e${n}`, parentExternalId: o.parent ?? null,
    funnelSessionId: o.session ?? null, productType: o.type, funnelStep: o.step ?? null, grossAmountUsd: o.gross,
    status: o.status ?? 'APPROVED', orderedAt: new Date(o.at),
  });
}

describe('SQL da aba VSLs — Paggins', () => {
  let db: PGlite;
  const START = new Date('2026-10-05T03:00:00Z');
  const END = new Date('2026-10-06T02:59:59Z');

  beforeAll(async () => {
    db = await migratedPglite();
    await insert(db, 'Platform', { id: 'pg', slug: 'paggins' });
    await insert(db, 'Platform', { id: 'bg', slug: 'buygoods' });
    await insert(db, 'Product', { id: 'pg_fe', platformId: 'pg', externalId: 'vr6', family: 'VigorRock', bottles: 6 });
    await insert(db, 'Product', { id: 'pg_up', platformId: 'pg', externalId: 'vr-up1', family: 'VigorRock' });
    await insert(db, 'VslPage', { id: 'p_pg_fe', key: 'vigorrock-fe-paggins', family: 'VigorRock', stage: 'FE', platform: 'paggins', updatedAt: new Date() });
    await insert(db, 'VslPage', { id: 'p_pg_up', key: 'vigorrock-up01-paggins', family: 'VigorRock', stage: 'UP01', platform: 'paggins', updatedAt: new Date() });
    await insert(db, 'VslPage', { id: 'p_bg_fe', key: 'x-fe-buygoods', family: 'VigorRock', stage: 'FE', platform: 'buygoods', updatedAt: new Date() });

    // Paggins: sessão = id do pedido principal (parentExternalId das linhas).
    await order(db, { plat: 'pg', prod: 'pg_fe', type: 'FRONTEND', ext: 'm1', parent: 'm1', gross: 294, at: '2026-10-05T12:05:00Z' });
    await order(db, { plat: 'pg', prod: 'pg_up', type: 'UPSELL', ext: 'u1', parent: 'm1', step: 2, gross: 147, at: '2026-10-05T12:09:00Z' });
    await order(db, { plat: 'pg', prod: 'pg_fe', type: 'FRONTEND', ext: 'm2', parent: 'm2', gross: 294, at: '2026-10-05T13:05:00Z' });
    await order(db, { plat: 'pg', prod: 'pg_up', type: 'UPSELL', ext: 'u2', parent: 'm2', step: 2, gross: 147, at: '2026-10-05T13:09:00Z' });

    const ev = (visitId: string, pageId: string, platform: string, type: string, extra: Partial<Parameters<typeof visitUpsertSql>[0]> = {}) =>
      run(db, visitUpsertSql({ visitId, pageId, vslId: 'vsl_a', testId: null, armId: null, platform, sessionKey: null, pageUrl: 'vigorrock.com/', type, second: 0, ...extra }));
    // Front: fv1 clicou e comprou (o webhook liga); fv2 só olhou.
    await ev('fv1', 'p_pg_fe', 'paggins', 'view', { affiliateKey: 'PARTNER01' });
    await ev('fv1', 'p_pg_fe', 'paggins', 'accept');
    await ev('fv2', 'p_pg_fe', 'paggins', 'view');
    // Upsell: uv1 veio do front fv1 (mesmo domínio); uv2 trouxe o pedido na URL.
    await ev('uv1', 'p_pg_up', 'paggins', 'view', { sessionKey: 'nsv:fv1' });
    await ev('uv1', 'p_pg_up', 'paggins', 'accept');
    await ev('uv2', 'p_pg_up', 'paggins', 'view', { sessionKey: 'order:m2' });
    // Visita de outra plataforma com o mesmo id não é tocada.
    await ev('bgv', 'p_bg_fe', 'buygoods', 'view');
    await db.query(`UPDATE "VslVisit" SET "firstAt" = '2026-10-05T12:00:00Z'`);

    // Webhook do pedido m1 trouxe nsv=fv1 no conversionData.
    await run(db, linkPagginsVisitSql('fv1', 'm1'));
    await run(db, linkPagginsVisitSql('bgv', 'm1'));
    // Webhook do upsell u2 com nsv=uv2: não troca o id de pedido que a página já tinha.
    await run(db, linkPagginsVisitSql('uv2', 'zzz'));
  }, 120_000);

  it('o webhook grava a sessão só na visita da Paggins e não pisa no pedido da URL', async () => {
    const r = await db.query<{ id: string; sessionKey: string | null }>(`SELECT id, "sessionKey" FROM "VslVisit" ORDER BY id`);
    const byId = Object.fromEntries(r.rows.map((x) => [x.id, x.sessionKey]));
    expect(byId).toMatchObject({ fv1: 'paggins:m1', fv2: null, uv1: 'nsv:fv1', uv2: 'order:m2', bgv: null });
  });

  it('compra confirmada: front pelo webhook; upsell pela visita do front e pelo pedido na URL', async () => {
    const r = await run<{ pageId: string; linked: number; sold: number; revenue: number }>(db,
      linkedRowsSql(P.sql`v."firstAt" >= ${START} AND v."firstAt" <= ${END}`));
    const byPage = Object.fromEntries(r.rows.map((x) => [x.pageId, x]));
    expect(byPage.p_pg_fe).toMatchObject({ linked: 1, sold: 1, revenue: 294 });
    expect(byPage.p_pg_up).toMatchObject({ linked: 2, sold: 2, revenue: 294 });
  });
});
