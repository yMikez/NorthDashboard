import { describe, expect, it } from 'vitest';
import { decidePagginsLine, type ExistingPagginsRow } from './pagginsIngest';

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
