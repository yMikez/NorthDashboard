import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { PagginsApiOrder, PagginsWebhookOrder } from './types';
import {
  allocateItemValues, mapPagginsStatus, pagginsCurrency, pagginsFunnelStep, pagginsSaleDay, parsePagginsOrder,
} from './ingest';
import { pagginsSecrets, signPaggins, verifyPagginsSignature } from './signature';
import { pagginsIso, pagginsWindows } from './client';
import { classifyProduct } from '../../services/productClassification';

// Formato conferido na API real em 30/11/2026 (só a forma — ids, nomes e
// e-mails aqui são inventados). Valores em DECIMAL, datas UTC com microssegundos.
const apiPaid: PagginsApiOrder = {
  id: '11111111-1111-4111-8111-111111111111',
  orderNumber: 1001,
  globalOrderId: 9001,
  orderType: 'MAIN',
  parentOrderId: null,
  isSubscriptionRenewal: false,
  subscriptionId: null,
  status: 'PAID',
  processingStatus: 'UNPROCESSED',
  paymentMethod: 'creditCard',
  currency: 'USD',
  totalAmount: 207,
  paidAmount: 4.14,
  discountAmount: 202.86,
  couponCode: 'TESTE98',
  deliveryFee: 0,
  settlementCurrency: 'USD',
  sdkSessionId: null,
  createdAt: '2026-11-27T14:47:27.830000Z',
  updatedAt: '2026-11-27T14:47:38.774095Z',
  customer: { firstName: 'Ana', emailMasked: 'a***@exemplo.com' },
  items: [{ id: 'item-1', productId: 'prod-3b', productName: 'FE - VigorRock (3 Bottles)', itemType: 'MAIN_PRODUCT', quantity: 1, price: 207, total: 207 }],
};

const apiRefundedBrl: PagginsApiOrder = {
  ...apiPaid,
  id: '22222222-2222-4222-8222-222222222222',
  status: 'REFUNDED',
  currency: 'BRL',
  totalAmount: 1797.63,
  paidAmount: 0, // zera no estorno — não pode virar a receita
  discountAmount: 0,
  couponCode: null,
  createdAt: '2026-11-25T12:56:07.143000Z',
  updatedAt: '2026-11-27T13:47:06.655543Z',
  items: [{ id: 'item-2', productId: 'prod-6b', productName: 'FE - VigorRock (6 Bottles)', itemType: 'MAIN_PRODUCT', quantity: 1, price: 1797.63, total: 1797.63 }],
};

// Exemplo do webhook (doc /pt/webhooks/payload): pedido principal com bump,
// afiliado, taxas e tracking.
const hookMain: PagginsWebhookOrder = {
  orderId: '33333333-3333-4333-8333-333333333333',
  orderNumber: 1002,
  globalOrderId: 9002,
  status: 'PAID',
  processingStatus: 'UNPROCESSED',
  orderType: 'MAIN',
  parentOrderId: null,
  currency: 'BRL',
  language: 'pt-BR',
  totalAmount: 1500, // pode já somar upsells pagos — o parser ignora
  deliveryFee: 10,
  taxAmount: 0,
  discountAmount: 20,
  couponCode: 'CUPOM20',
  platformFee: 30,
  retentionFee: 5,
  extraFee: 2,
  totalPlatformFees: 37,
  netAmount: 250,
  paymentMethod: 'CREDIT_CARD',
  checkoutSessionId: 'sess-1',
  affiliateId: 'aff-uuid-1',
  affiliateCode: 'PARCEIRO01',
  affiliateCommission: 100,
  conversionData: { clickid: 'clk-1', src: 'fb-ads', utm_source: 'facebook', utm_campaign: 'camp-1', utm_medium: 'cpc' },
  customer: { id: 'cust-1', email: 'Comprador@Exemplo.com', fullName: 'Maria da Silva', phoneNumber: '+55 11 98765-4321' },
  createdAt: '2026-11-28T15:30:00.000Z',
  updatedAt: '2026-11-28T15:30:05.000Z',
  items: [
    { id: 'it-main', productId: 'prod-6b', productName: 'FE - VigorRock (6 Bottles)', itemType: 'MAIN_PRODUCT', quantity: 1, price: 300, total: 300 },
    { id: 'it-bump', productId: 'prod-bump', productName: 'Bump - VigorRock Express', itemType: 'ORDER_BUMP', quantity: 1, price: 100, total: 100 },
  ],
};

describe('mapPagginsStatus', () => {
  it('pago e etapas de entrega = aprovado; recusado/aguardando = não é venda', () => {
    for (const s of ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'REFUND_REQUESTED', 'PARTIALLY_REFUNDED']) {
      expect(mapPagginsStatus(s)).toBe('APPROVED');
    }
    expect(mapPagginsStatus('PAYMENT_ERROR')).toBeNull();
    expect(mapPagginsStatus('AWAITING_PAYMENT')).toBeNull();
    expect(mapPagginsStatus('ALGO_NOVO')).toBeNull();
  });
  it('estorno, cancelamento e chargeback', () => {
    expect(mapPagginsStatus('REFUNDED')).toBe('REFUNDED');
    expect(mapPagginsStatus('REFUND_APPROVED')).toBe('REFUNDED');
    expect(mapPagginsStatus('CANCELLED')).toBe('CANCELED');
    expect(mapPagginsStatus('PAID', { isChargeback: true })).toBe('CHARGEBACK');
    expect(mapPagginsStatus('PAID', { event: 'order.chargeback' })).toBe('CHARGEBACK');
    expect(mapPagginsStatus('PAID', { event: 'order.refunded' })).toBe('REFUNDED');
    // parcial: a Paggins não diz quanto voltou → segue aprovado
    expect(mapPagginsStatus('PARTIALLY_REFUNDED', { event: 'order.refunded' })).toBe('APPROVED');
  });
});

describe('allocateItemValues', () => {
  it('rateia o desconto, põe o frete na principal e fecha a soma', () => {
    const v = allocateItemValues(hookMain.items!, 20, 10, 0);
    expect(v).toEqual([295, 95]);
    expect(v[0] + v[1]).toBe(390);
  });
  it('cupom de 98% (pedido real de teste): 207 − 202,86 = 4,14', () => {
    expect(allocateItemValues(apiPaid.items!, 202.86, 0, 0)).toEqual([4.14]);
  });
  it('sobra de arredondamento fica na principal', () => {
    const items = [{ total: 10 }, { total: 10 }, { total: 10 }];
    const v = allocateItemValues(items, 10, 0, 0);
    expect(Math.round((v[0] + v[1] + v[2]) * 100) / 100).toBe(20);
  });
});

describe('pagginsFunnelStep', () => {
  it('frente 0, upsell/downsell N = N+1, bump sem etapa', () => {
    expect(pagginsFunnelStep('FRONTEND', 'FE - X')).toBe(0);
    expect(pagginsFunnelStep('UPSELL', 'UP1 - VigorRock (3 Bottles)')).toBe(2);
    expect(pagginsFunnelStep('UPSELL', 'Upsell 2 - VigorRock')).toBe(3);
    expect(pagginsFunnelStep('DOWNSELL', 'DS1 - VigorRock')).toBe(2);
    expect(pagginsFunnelStep('UPSELL', 'VigorRock extra')).toBeNull();
    expect(pagginsFunnelStep('BUMP', 'Bump')).toBeNull();
  });
});

describe('parsePagginsOrder — API', () => {
  it('pedido pago em USD: valor dos itens menos cupom, sem afiliado nem e-mail mascarado', () => {
    const p = parsePagginsOrder(apiPaid, { source: 'api', usdRate: 1 });
    expect(p.status).toBe('APPROVED');
    expect(p.lines).toHaveLength(1);
    const l = p.lines[0];
    expect(l.externalId).toBe(apiPaid.id);
    expect(l.parentExternalId).toBe(apiPaid.id);
    expect(l.funnelSessionId).toBe(apiPaid.id);
    expect(l.productType).toBe('FRONTEND');
    expect(l.funnelStep).toBe(0);
    expect(l.grossAmountUsd).toBe(4.14);
    expect(l.currencyOriginal).toBe('USD');
    expect(l.affiliateExternalId).toBeNull();
    expect(l.customerEmail).toBeNull();
    expect(l.customerExternalId).toBeNull();
    expect(l.customerFirstName).toBe('Ana');
    expect(l.orderedAt.toISOString()).toBe('2026-11-27T14:47:27.830Z');
    expect(l.eventAt).toBeNull();
    expect(l.rawMetadata.source).toBe('api');
  });

  it('estornado em BRL: receita dos itens (não do paidAmount zerado), câmbio aplicado, data do estorno = updatedAt', () => {
    const p = parsePagginsOrder(apiRefundedBrl, { source: 'api', usdRate: 0.18, fxDate: '2026-11-25', fxSource: 'frankfurter' });
    expect(p.status).toBe('REFUNDED');
    const l = p.lines[0];
    expect(l.grossAmountOrig).toBe(1797.63);
    expect(l.grossAmountUsd).toBe(323.57);
    expect(l.currencyOriginal).toBe('BRL');
    expect(l.status).toBe('REFUNDED');
    expect(l.eventAt?.toISOString()).toBe('2026-11-27T13:47:06.655Z');
    expect(l.rawMetadata.usdRate).toBe(0.18);
    expect(l.rawMetadata.fxDate).toBe('2026-11-25');
  });

  it('recusado devolve status null (o chamador descarta)', () => {
    const p = parsePagginsOrder({ ...apiPaid, status: 'PAYMENT_ERROR' }, { source: 'api', usdRate: 1 });
    expect(p.status).toBeNull();
  });

  it('upsell: sessão = pedido principal, etapa pelo nome', () => {
    const up: PagginsApiOrder = {
      ...apiPaid,
      id: '44444444-4444-4444-8444-444444444444',
      orderType: 'UPSELL',
      parentOrderId: apiPaid.id,
      discountAmount: 0,
      items: [{ id: 'it-up', productId: 'prod-up1', productName: 'UP1 - VigorRock (6 Bottles)', itemType: 'UPSELL', quantity: 1, price: 294, total: 294 }],
    };
    const l = parsePagginsOrder(up, { source: 'api', usdRate: 1 }).lines[0];
    expect(l.productType).toBe('UPSELL');
    expect(l.funnelStep).toBe(2);
    expect(l.externalId).toBe(up.id);
    expect(l.parentExternalId).toBe(apiPaid.id);
    expect(l.funnelSessionId).toBe(apiPaid.id);
    expect(l.grossAmountUsd).toBe(294);
  });

  it('câmbio inválido não grava valor errado', () => {
    expect(() => parsePagginsOrder(apiRefundedBrl, { source: 'api', usdRate: 0 })).toThrow(/câmbio/);
  });
});

describe('parsePagginsOrder — webhook', () => {
  const p = parsePagginsOrder(hookMain, { source: 'webhook', usdRate: 0.2, event: 'order.paid', deliveryId: 'dlv-1' });

  it('uma linha por item: principal com o id do pedido, bump com id:item', () => {
    expect(p.lines.map((l) => l.externalId)).toEqual([hookMain.orderId, `${hookMain.orderId}:it-bump`]);
    expect(p.lines.map((l) => l.productType)).toEqual(['FRONTEND', 'BUMP']);
    expect(p.lines.every((l) => l.parentExternalId === hookMain.orderId)).toBe(true);
  });

  it('valores pelos itens (ignora o totalAmount do pedido), em USD', () => {
    expect(p.lines.map((l) => l.grossAmountOrig)).toEqual([295, 95]);
    expect(p.lines.map((l) => l.grossAmountUsd)).toEqual([59, 19]);
  });

  it('taxas e comissão do pedido na linha principal', () => {
    const [main, bump] = p.lines;
    expect(main.fees).toBe(7.4);
    expect(main.cpaPaidUsd).toBe(20);
    expect(main.netAmountUsd).toBe(31.6);
    expect(bump.fees).toBe(0);
    expect(bump.cpaPaidUsd).toBe(0);
    expect(bump.netAmountUsd).toBe(19);
  });

  it('afiliado pelo código do link, cliente pelo e-mail, tracking', () => {
    const l = p.lines[0];
    expect(l.affiliateExternalId).toBe('PARCEIRO01');
    expect(l.affiliateNickname).toBe('PARCEIRO01');
    expect(l.rawMetadata.affiliateId).toBe('aff-uuid-1');
    expect(l.customerEmail).toBe('comprador@exemplo.com');
    expect(l.customerExternalId).toBe('comprador@exemplo.com');
    expect(l.customerFirstName).toBe('Maria');
    expect(l.customerLastName).toBe('da Silva');
    expect(l.customerPhone).toBe('5511987654321');
    expect(l.clickId).toBe('clk-1');
    expect(l.trackingId).toBe('fb-ads');
    expect(l.trafficSource).toBe('facebook');
    expect(l.campaignKey).toBe('camp-1');
    expect(l.eventType).toBe('order.paid');
    expect(l.rawMetadata.deliveryId).toBe('dlv-1');
  });

  it('chargeback pela flag; data do evento vem do envelope', () => {
    const at = new Date('2026-12-05T10:00:00.000Z');
    const cb = parsePagginsOrder({ ...hookMain, isChargeback: true }, { source: 'webhook', usdRate: 0.2, event: 'order.chargeback', eventAt: at });
    expect(cb.status).toBe('CHARGEBACK');
    expect(cb.lines.every((l) => l.status === 'CHARGEBACK' && l.eventAt?.getTime() === at.getTime())).toBe(true);
  });

  it('API e webhook dão o MESMO valor pra mesma linha (sync antes do webhook não muda a receita)', () => {
    const asApi: PagginsApiOrder = { ...(hookMain as unknown as PagginsApiOrder), id: hookMain.orderId!, paidAmount: 0 };
    const fromApi = parsePagginsOrder(asApi, { source: 'api', usdRate: 0.2 });
    expect(fromApi.lines.map((l) => [l.externalId, l.grossAmountUsd])).toEqual(p.lines.map((l) => [l.externalId, l.grossAmountUsd]));
  });
});

describe('helpers', () => {
  it('moeda e dia da venda', () => {
    expect(pagginsCurrency({ currency: 'brl' })).toBe('BRL');
    expect(pagginsCurrency({})).toBe('USD');
    expect(pagginsSaleDay(apiPaid)).toBe('2026-11-27');
  });
  it('janelas de até 30 dias e ISO com fuso explícito', () => {
    const w = pagginsWindows(new Date('2026-08-01T00:00:00Z'), new Date('2026-11-01T00:00:00Z'));
    expect(w).toHaveLength(4);
    expect(w[0][1].toISOString()).toBe('2026-08-31T00:00:00.000Z');
    expect(w.at(-1)![1].toISOString()).toBe('2026-11-01T00:00:00.000Z');
    expect(pagginsIso(new Date('2026-11-25T03:00:00.000Z'))).toBe('2026-11-25T03:00:00+00:00');
  });
  it('o classificador tira o prefixo de papel e os parênteses do nome da Paggins', () => {
    const c = classifyProduct('prod-6b', 'FE - VigorRock (6 Bottles)', 'paggins');
    expect(c.family).toBe('VigorRock');
    expect(c.bottles).toBe(6);
    expect(classifyProduct('prod-up', 'UP1 - VigorRock (3 Bottles)', 'paggins').bottles).toBe(3);
  });
});

describe('assinatura do webhook', () => {
  const body = JSON.stringify({ id: 'dlv-1', event: 'order.paid', created_at: '2026-11-28T15:30:00.000Z', data: { orderId: 'x' } });
  const now = 1_764_343_800_000; // relógio fixo do teste
  const t = Math.floor(now / 1000);

  it('válida com o segredo inteiro ou sem o prefixo whsec_', () => {
    const secrets = pagginsSecrets('whsec_abc123');
    expect(verifyPagginsSignature(body, signPaggins(body, 'whsec_abc123', t), secrets, now)).toBe('VALID');
    expect(verifyPagginsSignature(body, signPaggins(body, 'abc123', t), secrets, now)).toBe('VALID');
  });
  it('corpo alterado, segredo errado ou cabeçalho torto = inválida', () => {
    const secrets = pagginsSecrets('whsec_abc123');
    expect(verifyPagginsSignature(body + ' ', signPaggins(body, 'whsec_abc123', t), secrets, now)).toBe('INVALID');
    expect(verifyPagginsSignature(body, signPaggins(body, 'outro', t), secrets, now)).toBe('INVALID');
    expect(verifyPagginsSignature(body, 'lixo', secrets, now)).toBe('INVALID');
    expect(verifyPagginsSignature(body, null, secrets, now)).toBe('INVALID');
  });
  it('mais de 5 min de diferença = vencida; sem segredo = não configurado', () => {
    const secrets = pagginsSecrets('whsec_abc123');
    expect(verifyPagginsSignature(body, signPaggins(body, 'whsec_abc123', t - 301), secrets, now)).toBe('EXPIRED');
    expect(verifyPagginsSignature(body, signPaggins(body, 'whsec_abc123', t), [], now)).toBe('NOT_CONFIGURED');
  });
  it('vários segredos (troca) separados por vírgula', () => {
    const secrets = pagginsSecrets('whsec_velho, whsec_novo');
    expect(verifyPagginsSignature(body, signPaggins(body, 'whsec_novo', t), secrets, now)).toBe('VALID');
  });
  it('doc contraditória: HMAC só do corpo também vale (com t=, sem t= e só o hex)', () => {
    const secrets = pagginsSecrets('whsec_abc123');
    const bodyOnly = createHmac('sha256', 'whsec_abc123').update(body).digest('hex');
    expect(verifyPagginsSignature(body, `t=${t},v1=${bodyOnly}`, secrets, now)).toBe('VALID');
    expect(verifyPagginsSignature(body, `t=${t - 301},v1=${bodyOnly}`, secrets, now)).toBe('EXPIRED');
    expect(verifyPagginsSignature(body, `v1=${bodyOnly}`, secrets, now)).toBe('VALID');
    expect(verifyPagginsSignature(body, bodyOnly, secrets, now)).toBe('VALID');
    expect(verifyPagginsSignature(body, `sha256=${bodyOnly}`, secrets, now)).toBe('VALID');
    expect(verifyPagginsSignature(body + ' ', bodyOnly, secrets, now)).toBe('INVALID');
    const wrong = createHmac('sha256', 'outro').update(body).digest('hex');
    expect(verifyPagginsSignature(body, wrong, secrets, now)).toBe('INVALID');
    expect(verifyPagginsSignature(body, `t=${t},v1=${wrong}`, secrets, now)).toBe('INVALID');
  });
});

describe('aba VSLs: visita que levou à compra', () => {
  it('nsv do conversionData vira vslVisitId (e vai pro rawMetadata)', () => {
    const p = parsePagginsOrder({ ...hookMain, conversionData: { ...hookMain.conversionData, nsv: 'k3j9x2abc' } }, { source: 'webhook', usdRate: 0.2 });
    expect(p.vslVisitId).toBe('k3j9x2abc');
    expect(p.lines[0].rawMetadata.vslVisitId).toBe('k3j9x2abc');
  });
  it('sem nsv, ou fora do formato, fica null', () => {
    expect(parsePagginsOrder(hookMain, { source: 'webhook', usdRate: 0.2 }).vslVisitId).toBeNull();
    const bad = parsePagginsOrder({ ...hookMain, conversionData: { nsv: "x'; DROP TABLE" } }, { source: 'webhook', usdRate: 0.2 });
    expect(bad.vslVisitId).toBeNull();
    expect(parsePagginsOrder(apiPaid, { source: 'api', usdRate: 1 }).vslVisitId).toBeNull();
  });
});

describe('lojas da Paggins', () => {
  it('cadastro: sem loja = principal; MindRenew é infoproduto interno', async () => {
    const { pagginsStore, PAGGINS_STORE_FAMILIES, PRINCIPAL_STORE } = await import('./stores');
    expect(pagginsStore(null)).toBe(PRINCIPAL_STORE);
    expect(pagginsStore('mindrenew')).toMatchObject({ family: 'MindRenew', digital: true, internal: true, vendorAccount: 'mindrenew' });
    expect(pagginsStore('nao-existe')).toBeNull();
    expect(PAGGINS_STORE_FAMILIES).toContain('MindRenew');
  });

  it('pedido da MindRenew: família imposta, digital, sem afiliado mesmo se vier um', async () => {
    const { pagginsStore } = await import('./stores');
    const p = parsePagginsOrder(hookMain, { source: 'webhook', usdRate: 0.2, store: pagginsStore('mindrenew') });
    for (const l of p.lines) {
      expect(l.vendorAccount).toBe('mindrenew');
      expect(l.familyOverride).toBe('MindRenew');
      expect(l.digital).toBe(true);
      expect(l.affiliateExternalId).toBeNull();
      expect(l.affiliateNickname).toBeNull();
      expect(l.rawMetadata).toMatchObject({ store: 'mindrenew', internal: true, affiliateCode: null });
    }
    // o valor não muda por ser infoproduto
    expect(p.lines.map((l) => l.grossAmountUsd)).toEqual([59, 19]);
  });

  it('pedido da loja principal segue como antes (sem família imposta, com afiliado)', () => {
    const p = parsePagginsOrder(hookMain, { source: 'webhook', usdRate: 0.2 });
    expect(p.lines[0]).toMatchObject({ vendorAccount: null, affiliateExternalId: 'PARCEIRO01' });
    expect(p.lines[0].familyOverride).toBeUndefined();
    expect(p.lines[0].digital).toBeUndefined();
    expect(p.lines[0].rawMetadata.store).toBe('principal');
  });
});
