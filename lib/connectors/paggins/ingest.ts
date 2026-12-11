// Pedido da Paggins (API ou webhook) → NormalizedOrder[] — uma linha por ITEM.
//
// Funil (docs/integracoes/paggins.md):
//   - pedido MAIN = a frente; order bump é ITEM dentro dele (ORDER_BUMP);
//   - upsell/downsell são PEDIDOS próprios, ligados ao principal por
//     parentOrderId. Sessão (parentExternalId/funnelSessionId) = id do pedido
//     principal — igual nas duas fontes (o checkoutSessionId só vem no webhook).
//   - externalId: o item principal leva o id do pedido (o mesmo do painel);
//     os demais itens (bump) levam `${orderId}:${itemId}`.
//
// Valor: decimal na moeda do pedido. A receita sai dos ITENS (menos o desconto
// do cupom, rateado; frete na linha principal) e NUNCA do paidAmount (zera no
// estorno e vem cheio em pagamento recusado — conferido na API em 30/11/2026)
// nem do totalAmount do webhook do pedido principal (a doc diz que ele já soma
// os upsells pagos). Mesma conta nas duas fontes → a linha não muda de valor
// quando o webhook chega depois da sincronização.
//
// Moeda: a Paggins não manda câmbio. O chamador passa a taxa moeda→USD do dia
// da venda (lib/services/fxRates.ts); USD = 1.
//
// Estorno fica POSITIVO (convenção da Cartpanda): o painel lê ABS() e
// originalGrossUsd, e a linha nasce como venda.

import type { NormalizedOrder, NormalizedOrderStatus, NormalizedProductType } from '../../shared/types';
import { firstPhone } from '../../shared/phone';
import type {
  PagginsApiOrder, PagginsItem, PagginsOrderBase, PagginsWebhookOrder,
} from './types';
import type { PagginsStore } from './stores';

export type PagginsSource = 'api' | 'webhook';

const round2 = (n: number) => Math.round(n * 100) / 100;
const str = (v: unknown): string | null => {
  const t = typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '';
  return t || null;
};
const num = (v: unknown): number | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  return null;
};
const date = (v: unknown): Date | null => {
  const s = str(v);
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
};

/**
 * Status da Paggins → status do dash. null = não é venda (aguardando
 * pagamento, recusado, status desconhecido) e não vira pedido.
 *
 * Estorno parcial fica APROVADO (a Paggins não diz quanto voltou) — o status
 * cru vai pro rawMetadata. Pedido de estorno ainda não aprovado também.
 * Chargeback: só o webhook sabe (flag isChargeback / evento order.chargeback);
 * o alerta de chargeback NÃO muda o status.
 */
export function mapPagginsStatus(
  status: string | null | undefined,
  opts: { event?: string | null; isChargeback?: boolean | null } = {},
): NormalizedOrderStatus | null {
  const s = String(status ?? '').trim().toUpperCase();
  const event = String(opts.event ?? '').trim().toLowerCase();
  if (opts.isChargeback === true || event === 'order.chargeback') return 'CHARGEBACK';
  if (s === 'REFUNDED' || s === 'REFUND_APPROVED') return 'REFUNDED';
  if (event === 'order.refunded' && s !== 'PARTIALLY_REFUNDED') return 'REFUNDED';
  if (s === 'CANCELLED' || s === 'CANCELED' || event === 'order.cancelled') return 'CANCELED';
  if (['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'REFUND_REQUESTED', 'PARTIALLY_REFUNDED'].includes(s)) return 'APPROVED';
  return null;
}

/** Id do pedido nas duas fontes (API: id; webhook: orderId). */
export function pagginsOrderId(o: { id?: unknown; orderId?: unknown }): string | null {
  return str(o.orderId) ?? str(o.id);
}

/** Moeda do pedido (maiúscula; USD na falta). */
export function pagginsCurrency(o: PagginsOrderBase): string {
  return (str(o.currency) ?? 'USD').toUpperCase();
}

/** Dia (UTC) da venda — chave do câmbio. */
export function pagginsSaleDay(o: PagginsOrderBase): string {
  const d = date(o.createdAt) ?? new Date();
  return d.toISOString().slice(0, 10);
}

// "UP1", "Upsell 2", "OTO 3" / "DS1", "Downsell 2", "Last Chance 1".
const UP_N_RE = /\b(?:oto|upsell|upgrade|up)\s*-?\s*0*(\d+)\b/i;
const DOWN_N_RE = /\b(?:last\s*chance|down\s*sell|ds|dw)\s*-?\s*0*(\d+)\b/i;

/**
 * Etapa na convenção do painel (a da JVZoo, que o Funil espera): frente 0,
 * Upsell N = N+1, Downsell N = N+1. Sem número no nome → null (o Funil põe
 * no slot 1). Bump não tem etapa.
 */
export function pagginsFunnelStep(type: NormalizedProductType, name: string | null): number | null {
  if (type === 'FRONTEND') return 0;
  if (type === 'BUMP') return null;
  const m = name ? (type === 'UPSELL' ? UP_N_RE : DOWN_N_RE).exec(name) : null;
  return m ? parseInt(m[1], 10) + 1 : null;
}

function orderRole(orderType: string | null | undefined): NormalizedProductType {
  const t = String(orderType ?? '').toUpperCase();
  if (t === 'UPSELL') return 'UPSELL';
  if (t === 'DOWNSELL') return 'DOWNSELL';
  return 'FRONTEND';
}

function itemRole(item: PagginsItem, order: NormalizedProductType): NormalizedProductType {
  const t = String(item.itemType ?? '').toUpperCase();
  if (t === 'ORDER_BUMP') return 'BUMP';
  if (t === 'UPSELL') return 'UPSELL';
  if (t === 'DOWNSELL') return 'DOWNSELL';
  return order;
}

function itemTotal(i: PagginsItem): number {
  const total = num(i.total);
  if (total != null) return total;
  return (num(i.price) ?? 0) * (num(i.quantity) ?? 1);
}

function splitName(name: string | null): { first: string | null; last: string | null } {
  if (!name) return { first: null, last: null };
  const parts = name.trim().split(/\s+/);
  return { first: parts[0] ?? null, last: parts.length > 1 ? parts.slice(1).join(' ') : null };
}

/**
 * Valor de cada item na moeda do pedido: total do item − desconto rateado;
 * frete na linha principal; sobra de arredondamento na principal.
 */
export function allocateItemValues(
  items: PagginsItem[],
  discount: number,
  deliveryFee: number,
  primaryIdx: number,
): number[] {
  const totals = items.map(itemTotal);
  const sum = totals.reduce((a, b) => a + b, 0);
  const target = round2(Math.max(0, sum - discount) + deliveryFee);
  const values = totals.map((t) => (sum > 0 ? round2(t - (discount * t) / sum) : 0));
  values[primaryIdx] = round2(values[primaryIdx] + deliveryFee);
  const diff = round2(target - values.reduce((a, b) => a + b, 0));
  values[primaryIdx] = round2(values[primaryIdx] + diff);
  return values.map((v) => Math.max(0, v));
}

export interface PagginsParseOptions {
  source: PagginsSource;
  /** Multiplicador moeda do pedido → USD (1 em USD). */
  usdRate: number;
  /** De onde veio a taxa (guardado no rawMetadata pra recalcular). */
  fxDate?: string | null;
  fxSource?: string | null;
  event?: string | null;
  deliveryId?: string | null;
  eventAt?: Date | null;
  /** Loja de origem (stores.ts). Sem loja = principal. */
  store?: PagginsStore | null;
}

export interface PagginsParsed {
  orderId: string;
  status: NormalizedOrderStatus | null;
  rawStatus: string | null;
  lines: NormalizedOrder[];
  /** Visita da aba VSLs que levou à compra (nsv no link do checkout → conversionData). */
  vslVisitId: string | null;
}

/** Id de visita da aba VSLs (gerado pelo script da página: até 24 [a-z0-9]). */
export const VSL_VISIT_ID_RE = /^[a-z0-9]{1,24}$/;

/**
 * Pedido → linhas. `status` null = não é venda (o chamador descarta).
 * Sempre devolve as linhas (com o status mapeado ou APPROVED de base) pra o
 * chamador poder gravar a venda antes de aplicar o estorno.
 */
export function parsePagginsOrder(
  raw: PagginsApiOrder | PagginsWebhookOrder,
  opts: PagginsParseOptions,
): PagginsParsed {
  const o = raw as PagginsApiOrder & PagginsWebhookOrder;
  const orderId = pagginsOrderId(o);
  if (!orderId) throw new Error('Paggins: pedido sem id');
  const orderedAt = date(o.createdAt);
  if (!orderedAt) throw new Error(`Paggins: createdAt inválido no pedido ${orderId}`);

  const rawStatus = str(o.status);
  const status = mapPagginsStatus(rawStatus, { event: opts.event, isChargeback: o.isChargeback });
  const lineStatus: NormalizedOrderStatus = status ?? 'APPROVED';
  const eventAt = lineStatus === 'REFUNDED' || lineStatus === 'CHARGEBACK'
    ? opts.eventAt ?? date(o.updatedAt) ?? null
    : null;

  const currency = pagginsCurrency(o);
  const rate = opts.usdRate;
  if (!(rate > 0)) throw new Error(`Paggins: câmbio ${currency}→USD inválido`);
  const toUsd = (v: number) => round2(v * rate);

  const role = orderRole(o.orderType);
  const parentId = str(o.parentOrderId);
  const renewal = o.isSubscriptionRenewal === true;
  // Sessão = pedido principal (renovação = ela mesma).
  const sessionId = renewal ? orderId : (role === 'FRONTEND' ? orderId : parentId ?? orderId);

  const items: PagginsItem[] = Array.isArray(o.items) && o.items.length > 0
    ? o.items
    : [{ id: null, productId: str(o.productId), productName: str(o.productName), itemType: null, quantity: 1, total: num(o.totalAmount) ?? 0 }];
  let primaryIdx = items.findIndex((i) => String(i.itemType ?? '').toUpperCase() !== 'ORDER_BUMP');
  if (primaryIdx < 0) primaryIdx = 0;
  const values = allocateItemValues(items, num(o.discountAmount) ?? 0, num(o.deliveryFee) ?? 0, primaryIdx);

  // Taxas e comissão são do PEDIDO → linha principal (como na Cartpanda).
  const feeParts = [o.platformFee, o.retentionFee, o.extraFee].map(num);
  const feesOrig = num(o.totalPlatformFees)
    ?? (feeParts.some((v) => v != null) ? feeParts.reduce<number>((s, v) => s + (v ?? 0), 0) : 0);
  const cpaOrig = num(o.affiliateCommission) ?? 0;
  const taxOrig = num(o.taxAmount) ?? 0;

  const store = opts.store ?? null;
  // Loja interna (infoproduto): nunca tem afiliado, venha o que vier.
  const affCode = store?.internal ? null : str(o.affiliateCode);
  const affId = store?.internal ? null : str(o.affiliateId);
  const c = o.customer ?? {};
  const fullEmail = str((c as { email?: unknown }).email)?.toLowerCase() ?? null;
  const email = fullEmail && fullEmail.includes('@') && !fullEmail.includes('*') ? fullEmail : null;
  const name = splitName(str((c as { fullName?: unknown }).fullName));
  const firstName = name.first ?? str((c as { firstName?: unknown }).firstName);
  const conv = o.conversionData && typeof o.conversionData === 'object' ? o.conversionData : null;
  const cv = (k: string) => (conv ? str(conv[k]) : null);
  const nsv = cv('nsv');
  const vslVisitId = nsv && VSL_VISIT_ID_RE.test(nsv) ? nsv : null;

  const lines = items.map((item, idx): NormalizedOrder => {
    const isPrimary = idx === primaryIdx;
    const type = itemRole(item, role);
    const productName = str(item.productName) ?? str(o.productName) ?? '';
    const grossOrig = values[idx];
    const grossUsd = toUsd(grossOrig);
    const feesUsd = isPrimary ? toUsd(feesOrig) : 0;
    const cpaUsd = isPrimary ? toUsd(cpaOrig) : 0;
    const itemId = str(item.id);
    return {
      platformSlug: 'paggins',
      externalId: isPrimary ? orderId : `${orderId}:${itemId ?? idx}`,
      parentExternalId: sessionId,
      previousTransactionId: null,
      vendorAccount: store?.vendorAccount ?? null,

      productExternalId: str(item.productId) ?? str(o.productId) ?? (productName || 'unknown'),
      productName,
      productType: type,

      affiliateExternalId: affCode ?? affId,
      affiliateNickname: affCode,

      customerExternalId: email,
      customerEmail: email,
      customerFirstName: firstName,
      customerLastName: name.last,
      customerLanguage: str(o.language),
      customerPhone: firstPhone((c as { phoneNumber?: unknown }).phoneNumber),

      status: lineStatus,
      eventType: opts.event ?? `${opts.source}:${rawStatus ?? '?'}`,
      billingType: renewal || str(o.subscriptionId) ? 'SUBSCRIPTION' : 'SINGLE_PAYMENT',
      paySequenceNo: null,
      numberOfInstallments: null,

      currencyOriginal: currency,
      grossAmountOrig: grossOrig,
      grossAmountUsd: grossUsd,
      taxAmount: isPrimary ? toUsd(taxOrig) : 0,
      fees: feesUsd,
      netAmountUsd: round2(grossUsd - feesUsd - cpaUsd),
      cpaPaidUsd: cpaUsd,

      paymentMethod: str(o.paymentMethod),
      country: null,
      state: null,
      city: null,

      funnelSessionId: sessionId,
      funnelStep: pagginsFunnelStep(type, productName),
      clickId: cv('clickid') ?? cv('cid'),
      trackingId: cv('src') ?? cv('sck') ?? cv('sub1'),
      campaignKey: cv('utm_campaign'),
      trafficSource: cv('utm_source'),
      deviceType: null,
      browser: null,

      detailsUrl: null,

      orderedAt,
      eventAt,
      ...(store?.family ? { familyOverride: store.family } : {}),
      ...(store?.digital ? { digital: true } : {}),
      rawMetadata: {
        store: store?.slug ?? 'principal',
        ...(store?.internal ? { internal: true } : {}),
        source: opts.source,
        event: opts.event ?? null,
        deliveryId: opts.deliveryId ?? null,
        pagginsStatus: rawStatus,
        processingStatus: str(o.processingStatus),
        orderId,
        orderNumber: num(o.orderNumber),
        globalOrderId: num(o.globalOrderId),
        orderType: str(o.orderType),
        parentOrderId: parentId,
        itemId,
        itemType: str(item.itemType),
        quantity: num(item.quantity),
        currency,
        usdRate: rate,
        fxDate: opts.fxDate ?? null,
        fxSource: opts.fxSource ?? null,
        couponCode: str(o.couponCode),
        discountAmount: num(o.discountAmount),
        deliveryFee: num(o.deliveryFee),
        updatedAt: str(o.updatedAt),
        checkoutSessionId: str(o.checkoutSessionId),
        sdkSessionId: str(o.sdkSessionId),
        subscriptionId: str(o.subscriptionId),
        affiliateId: affId,
        affiliateCode: affCode,
        affiliateCommission: num(o.affiliateCommission),
        platformFee: num(o.platformFee),
        retentionFee: num(o.retentionFee),
        extraFee: num(o.extraFee),
        totalPlatformFees: num(o.totalPlatformFees),
        netAmount: num(o.netAmount),
        paymentAcquirer: str(o.paymentAcquirer),
        isInternational: typeof o.isInternational === 'boolean' ? o.isInternational : null,
        isChargebackAlert: typeof o.isChargebackAlert === 'boolean' ? o.isChargebackAlert : null,
        chargebackReasonCode: str(o.chargebackReasonCode),
        utmMedium: cv('utm_medium'),
        utmContent: cv('utm_content'),
        utmTerm: cv('utm_term'),
        sub1: cv('sub1'),
        sub2: cv('sub2'),
        sub3: cv('sub3'),
        sck: cv('sck'),
        cmpid: cv('cmpid'),
        vslVisitId,
      },
    };
  });

  return { orderId, status, rawStatus, lines, vslVisitId };
}
