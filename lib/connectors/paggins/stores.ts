// Lojas da Paggins ligadas ao dash. Cada loja tem a própria chave da API e o
// próprio webhook (a chave só enxerga a loja dela). Desde 2026-12-11:
//
//   - principal: a loja do nutra (VigorRock e os upsells). Pedidos sem
//     vendorAccount, como desde o início.
//   - mindrenew: o INFOPRODUTO. Tudo que vem dela é captação de infoproduto,
//     100% interno (sem afiliado): família MindRenew em todo produto, sem
//     custo de pote/frete (digital), vendorAccount = 'mindrenew'. Entra junto
//     com o nutra nas abas, como família própria (decisão do usuário).
//
// Webhook: /api/ingest/paggins?store=<slug> (sem store = principal; se a
// assinatura bater com o segredo de outra loja, vale a outra).

import type { SettingKey } from '../../services/integrationSettings';

export interface PagginsStore {
  slug: string;
  label: string;
  apiKeySetting: SettingKey;
  webhookSecretSetting: SettingKey;
  envApiKey: string;
  envWebhookSecret: string;
  /** Pedido gravado com este vendorAccount (null = loja principal, legado). */
  vendorAccount: string | null;
  /** Família de TODO produto da loja (o nome do produto não decide). */
  family?: string;
  /** Produto digital: custo de pote e frete = 0, sem potes. */
  digital?: boolean;
  /** Venda interna: nunca tem afiliado. */
  internal?: boolean;
}

export const PAGGINS_STORES: readonly PagginsStore[] = [
  {
    slug: 'principal',
    label: 'Paggins · loja principal (nutra)',
    apiKeySetting: 'paggins.apiKey',
    webhookSecretSetting: 'paggins.webhookSecret',
    envApiKey: 'PAGGINS_API_KEY',
    envWebhookSecret: 'PAGGINS_WEBHOOK_SECRET',
    vendorAccount: null,
  },
  {
    slug: 'mindrenew',
    label: 'Paggins · MindRenew (infoproduto)',
    apiKeySetting: 'paggins.mindrenew.apiKey',
    webhookSecretSetting: 'paggins.mindrenew.webhookSecret',
    envApiKey: 'PAGGINS_MINDRENEW_API_KEY',
    envWebhookSecret: 'PAGGINS_MINDRENEW_WEBHOOK_SECRET',
    vendorAccount: 'mindrenew',
    family: 'MindRenew',
    digital: true,
    internal: true,
  },
];

export const PRINCIPAL_STORE = PAGGINS_STORES[0];

export function pagginsStore(slug: string | null | undefined): PagginsStore | null {
  if (!slug) return PRINCIPAL_STORE;
  return PAGGINS_STORES.find((s) => s.slug === slug) ?? null;
}

/** Famílias que existem só por causa de uma loja (aparecem antes da 1ª venda). */
export const PAGGINS_STORE_FAMILIES = PAGGINS_STORES.map((s) => s.family).filter((f): f is string => !!f);
