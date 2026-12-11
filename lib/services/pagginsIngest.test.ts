import { describe, expect, it } from 'vitest';
import { decidePagginsLine, pagginsEnrichment, type ExistingPagginsRow } from './pagginsIngest';
import type { NormalizedOrder } from '../shared/types';

const at = new Date('2026-11-27T13:47:06.000Z');
const row = (status: ExistingPagginsRow['status'], extra: Partial<ExistingPagginsRow> = {}): ExistingPagginsRow => ({
  id: 'o1', status, refundedAt: null, chargebackAt: null, ...extra,
});

describe('decidePagginsLine — linha nova', () => {
  it('recusado/aguardando nunca grava', () => {
    expect(decidePagginsLine(null, null, 'api', null)).toEqual({ kind: 'skip', reason: 'nao_e_venda' });
    expect(decidePagginsLine(null, row('APPROVED'), 'webhook', null).kind).toBe('skip');
  });
  it('venda nova grava completa', () => {
    expect(decidePagginsLine('APPROVED', null, 'api', null)).toEqual({ kind: 'upsert', saleFirst: false, status: 'APPROVED', eventAt: null });
  });
  it('estorno de venda que não existe grava a venda antes', () => {
    expect(decidePagginsLine('REFUNDED', null, 'api', at)).toEqual({ kind: 'upsert', saleFirst: true, status: 'REFUNDED', eventAt: at });
    expect(decidePagginsLine('CHARGEBACK', null, 'webhook', at)).toEqual({ kind: 'upsert', saleFirst: true, status: 'CHARGEBACK', eventAt: at });
  });
  it('cancelado sem venda gravada não vira pedido', () => {
    expect(decidePagginsLine('CANCELED', null, 'webhook', null)).toEqual({ kind: 'skip', reason: 'cancelado_sem_venda' });
  });
});

describe('decidePagginsLine — sincronização (API) sobre linha existente', () => {
  it('nunca refaz a linha inteira: sem mudança = pula', () => {
    expect(decidePagginsLine('APPROVED', row('APPROVED'), 'api', null)).toEqual({ kind: 'skip', reason: 'sem_mudanca' });
  });
  it('estorno descoberto na releitura muda só o status', () => {
    expect(decidePagginsLine('REFUNDED', row('APPROVED'), 'api', at)).toEqual({ kind: 'status', status: 'REFUNDED', eventAt: at });
    expect(decidePagginsLine('CANCELED', row('APPROVED'), 'api', null)).toEqual({ kind: 'status', status: 'CANCELED', eventAt: null });
  });
  it('estado final gruda: releitura "pago" não desfaz estorno/chargeback/cancelamento', () => {
    expect(decidePagginsLine('APPROVED', row('REFUNDED', { refundedAt: at }), 'api', null).kind).toBe('skip');
    expect(decidePagginsLine('APPROVED', row('CHARGEBACK', { chargebackAt: at }), 'api', null).kind).toBe('skip');
    expect(decidePagginsLine('REFUNDED', row('CHARGEBACK', { chargebackAt: at }), 'api', at).kind).toBe('skip');
    expect(decidePagginsLine('APPROVED', row('CANCELED'), 'api', null).kind).toBe('skip');
  });
});

describe('decidePagginsLine — webhook sobre linha existente', () => {
  it('sempre regrava completa (é a versão rica), mantendo o estado final', () => {
    expect(decidePagginsLine('APPROVED', row('APPROVED'), 'webhook', null))
      .toEqual({ kind: 'upsert', saleFirst: false, status: 'APPROVED', eventAt: null });
    const refundedAt = new Date('2026-11-20T00:00:00Z');
    // order.paid atrasado depois do estorno: regrava os dados, status segue estornado
    expect(decidePagginsLine('APPROVED', row('REFUNDED', { refundedAt }), 'webhook', null))
      .toEqual({ kind: 'upsert', saleFirst: false, status: 'REFUNDED', eventAt: refundedAt });
  });
  it('chargeback vence estorno', () => {
    expect(decidePagginsLine('CHARGEBACK', row('REFUNDED', { refundedAt: at }), 'webhook', at))
      .toEqual({ kind: 'upsert', saleFirst: false, status: 'CHARGEBACK', eventAt: at });
    expect(decidePagginsLine('REFUNDED', row('CHARGEBACK', { chargebackAt: at }), 'webhook', new Date()))
      .toEqual({ kind: 'upsert', saleFirst: false, status: 'CHARGEBACK', eventAt: at });
  });
});

describe('pagginsEnrichment — a API passou a mandar afiliado/comissão/taxas (06/12/2026)', () => {
  const line = (over: Partial<NormalizedOrder> = {}) => ({
    externalId: 'pedido-1', affiliateExternalId: 'NRTVNT', affiliateNickname: 'NRTVNT',
    fees: 12.5, cpaPaidUsd: 90, grossAmountUsd: 294, orderedAt: at, rawMetadata: {}, ...over,
  }) as NormalizedOrder;
  const old = (over: Partial<ExistingPagginsRow> = {}) =>
    row('APPROVED', { affiliateId: null, fees: 0, cpaPaidUsd: 0, grossAmountUsd: 294, ...over });

  it('linha antiga sem nada: ganha afiliado, comissão, taxas e o líquido recalculado', () => {
    expect(pagginsEnrichment(old(), line())).toEqual({
      affiliate: { externalId: 'NRTVNT', nickname: 'NRTVNT' },
      money: { fees: 12.5, cpa: 90, net: 191.5 },
    });
  });
  it('nunca troca o que já está gravado (afiliado ou dinheiro do webhook)', () => {
    expect(pagginsEnrichment(old({ affiliateId: 'aff-do-webhook' }), line())?.affiliate).toBeNull();
    expect(pagginsEnrichment(old({ fees: 3 }), line())?.money).toBeNull();
    expect(pagginsEnrichment(old({ affiliateId: 'x', fees: 3, cpaPaidUsd: 50 }), line())).toBeNull();
  });
  it('API sem afiliado e sem taxa: nada a fazer; bump (sem taxa) só ganha o afiliado', () => {
    expect(pagginsEnrichment(old(), line({ affiliateExternalId: null, affiliateNickname: null, fees: 0, cpaPaidUsd: 0 }))).toBeNull();
    expect(pagginsEnrichment(old(), line({ fees: 0, cpaPaidUsd: 0 }))).toEqual({ affiliate: { externalId: 'NRTVNT', nickname: 'NRTVNT' }, money: null });
  });
  it('líquido usa o bruto gravado na linha (não o da API)', () => {
    expect(pagginsEnrichment(old({ grossAmountUsd: 300 }), line({ affiliateExternalId: null }))?.money).toEqual({ fees: 12.5, cpa: 90, net: 197.5 });
  });
});
