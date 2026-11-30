// Formatos da Paggins (docs: https://developer.paggins.com/pt/api-reference,
// lidas em 2026-11-30; resumo em docs/integracoes/paggins.md).
//
// Duas fontes com o MESMO pedido e formatos diferentes:
//   - API de pedidos (GET /v1/sdk/orders): pobre — sem afiliado, taxas,
//     tracking; e-mail mascarado. Serve de rede de segurança e pra estorno.
//   - Webhook (order.*): rico — afiliado, comissão, taxas, e-mail, UTMs.
// Valores em DECIMAL na moeda do pedido (não centavos) nas duas.

export interface PagginsItem {
  id?: string | null;
  productId?: string | null;
  productName?: string | null;
  // MAIN_PRODUCT | ORDER_BUMP | UPSELL | DOWNSELL (a doc também grafa em minúsculas)
  itemType?: string | null;
  quantity?: number | null;
  price?: number | null;
  total?: number | null;
  processingStatus?: string | null;
}

/** Campos comuns ao pedido da API e ao `data` do webhook. */
export interface PagginsOrderBase {
  orderNumber?: number | null;
  globalOrderId?: number | null;
  // MAIN | BUMP | UPSELL | DOWNSELL
  orderType?: string | null;
  parentOrderId?: string | null;
  isSubscriptionRenewal?: boolean | null;
  subscriptionId?: string | null;
  // AWAITING_PAYMENT | PAYMENT_ERROR | PAID | PROCESSING | SHIPPED | DELIVERED |
  // CANCELLED | REFUND_REQUESTED | REFUND_APPROVED | PARTIALLY_REFUNDED | REFUNDED
  status?: string | null;
  processingStatus?: string | null;
  paymentMethod?: string | null;
  currency?: string | null;
  totalAmount?: number | null;
  discountAmount?: number | null;
  couponCode?: string | null;
  deliveryFee?: number | null;
  sdkSessionId?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  items?: PagginsItem[] | null;
}

/** Item de `data` em GET /v1/sdk/orders. */
export interface PagginsApiOrder extends PagginsOrderBase {
  id: string;
  // Zera no estorno e vem CHEIO em pagamento recusado — não usar como receita.
  paidAmount?: number | null;
  settlementCurrency?: string | null;
  customer?: { firstName?: string | null; emailMasked?: string | null } | null;
}

export interface PagginsApiPage {
  data?: PagginsApiOrder[] | null;
  nextCursor?: string | null;
}

export interface PagginsConversionData {
  cid?: string | null;
  clickid?: string | null;
  cmpid?: string | null;
  sub1?: string | null;
  sub2?: string | null;
  sub3?: string | null;
  src?: string | null;
  sck?: string | null;
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  utm_term?: string | null;
  utm_content?: string | null;
  [k: string]: unknown;
}

/** `data` dos eventos order.* do webhook. */
export interface PagginsWebhookOrder extends PagginsOrderBase {
  orderId?: string | null;
  language?: string | null;
  taxAmount?: number | null;
  effectiveAmount?: number | null;
  effectiveCurrency?: string | null;
  originalPrice?: number | null;
  originalCurrency?: string | null;
  platformFee?: number | null;
  retentionFee?: number | null;
  extraFee?: number | null;
  totalPlatformFees?: number | null;
  netAmount?: number | null;
  paymentAcquirer?: string | null;
  isInternational?: boolean | null;
  checkoutSessionId?: string | null;
  productId?: string | null;
  productName?: string | null;
  affiliateId?: string | null;
  affiliateCode?: string | null;
  affiliateCommission?: number | null;
  conversionData?: PagginsConversionData | null;
  customer?: {
    id?: string | null;
    email?: string | null;
    fullName?: string | null;
    phoneNumber?: string | null;
    document?: string | null;
  } | null;
  isChargeback?: boolean | null;
  isChargebackAlert?: boolean | null;
  chargebackReasonCode?: string | null;
}

export interface PagginsWebhookEnvelope {
  id?: string | null;          // id da ENTREGA (idempotência)
  event?: string | null;       // = header X-Paggins-Event
  created_at?: string | null;
  data?: PagginsWebhookOrder | Record<string, unknown> | null;
}
