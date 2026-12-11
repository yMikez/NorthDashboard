export type PlatformSlug = 'clickbank' | 'digistore24' | 'buygoods' | 'cartpanda' | 'jvzoo' | 'vupim' | 'paggins';

export type NormalizedProductType = 'FRONTEND' | 'UPSELL' | 'DOWNSELL' | 'BUMP';

export type NormalizedOrderStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REFUNDED'
  | 'CHARGEBACK'
  | 'CANCELED';

export type NormalizedBillingType =
  | 'SINGLE_PAYMENT'
  | 'INSTALLMENT'
  | 'SUBSCRIPTION'
  | 'UNKNOWN';

export interface NormalizedOrder {
  platformSlug: PlatformSlug;
  externalId: string;
  parentExternalId: string | null;
  previousTransactionId: string | null;
  vendorAccount: string | null;

  productExternalId: string;
  productName: string;
  productType: NormalizedProductType;

  affiliateExternalId: string | null;
  affiliateNickname: string | null;
  // E-mail do AFILIADO (não do comprador) quando a plataforma manda — hoje
  // só JVZoo. Alimenta Affiliate.email (auto-vínculo entre plataformas).
  affiliateEmail?: string | null;

  customerExternalId: string | null;
  customerEmail: string | null;
  customerFirstName: string | null;
  customerLastName: string | null;
  customerLanguage: string | null;
  // Telefone do comprador, só dígitos (lib/shared/phone.ts). Opcional: quem
  // não informa não apaga o que o Customer já tem.
  customerPhone?: string | null;

  status: NormalizedOrderStatus;
  eventType: string;
  billingType: NormalizedBillingType;
  paySequenceNo: number | null;
  numberOfInstallments: number | null;

  currencyOriginal: string;
  grossAmountOrig: number;
  grossAmountUsd: number;
  taxAmount: number;
  fees: number;
  netAmountUsd: number;
  cpaPaidUsd: number;

  paymentMethod: string | null;
  country: string | null;
  state: string | null;
  city: string | null;

  funnelSessionId: string | null;
  funnelStep: number | null;
  clickId: string | null;
  trackingId: string | null;
  campaignKey: string | null;
  trafficSource: string | null;
  deviceType: string | null;
  browser: string | null;

  detailsUrl: string | null;

  orderedAt: Date;
  // Instante em que ESTE evento aconteceu, quando difere da venda.
  // Só faz sentido em plataformas de LINHA EXTRA (Digistore): o refund
  // chega com transaction_date/time = o estorno e order_date_time = a
  // venda original. `orderedAt` fica com a VENDA (coorte intacta pro
  // modelo CPA) e `eventAt` carrega o estorno → vira refundedAt/
  // chargebackAt. Nas plataformas in-place (CB/JVZoo/BG/Cartpanda) o
  // evento reescreve a própria linha, então orderedAt já É o instante do
  // evento e este campo fica null (upsertOrder cai no fallback).
  eventAt?: Date | null;
  /**
   * Família imposta pela ORIGEM (ex.: toda venda da loja MindRenew da Paggins
   * é da família MindRenew), no lugar da que o nome do produto sugere.
   */
  familyOverride?: string | null;
  /** Produto digital (infoproduto): custo de pote/frete = 0, sem potes. */
  digital?: boolean;
  rawMetadata: Record<string, unknown>;
}

export type IngestSource =
  | 'n8n-clickbank'
  | 'n8n-digistore24'
  | 'n8n-buygoods'
  | 'n8n-cartpanda'
  | 'n8n-vupim'
  | 'polling-clickbank'
  | 'polling-digistore24'
  | 'polling-buygoods'
  | 'polling-cartpanda';

export interface IngestResult {
  externalId: string;
  platformSlug: PlatformSlug;
  created: boolean;
}
