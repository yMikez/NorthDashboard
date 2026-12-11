# Paggins (checkout)

Plataforma de venda (slug `paggins`, selo **PG**), desde 2026-11-30. Documentação deles:
<https://developer.paggins.com/pt/api-reference> (lida em 2026-11-30). Conector em
`lib/connectors/paggins`, regra de gravação em `lib/services/pagginsIngest.ts`.

## Duas fontes, uma linha

A Paggins entrega o mesmo pedido por dois caminhos, com dados diferentes:

| | API de pedidos (chave) | Webhook (segredo) |
| --- | --- | --- |
| Como chega | o dash puxa a cada 30 min | a Paggins empurra na hora |
| Afiliado e comissão | desde 06/12/2026 (`affiliateCode`, `affiliateId`, `affiliateCommission`) | `affiliateCode`, `affiliateId`, `affiliateCommission` |
| Taxas da Paggins | desde 06/12/2026 (`totalPlatformFees` e partes) | `totalPlatformFees` (plataforma + retenção + extra) |
| E-mail e telefone do comprador | e-mail mascarado, só o primeiro nome | completos |
| UTMs / click id | não tem | `conversionData` |
| Estorno | releitura do pedido (status `REFUNDED`) | `order.refunded` |
| Chargeback | não tem | `order.chargeback` / `isChargeback` |

Por isso as duas ficam ligadas: o **webhook** é a versão rica da linha; a **API** é a rede
de segurança (pedido cujo webhook falhou) e a fonte de estorno quando o webhook não existe.
Regras (`decidePagginsLine`):

- O webhook sempre regrava a linha inteira.
- A API **cria** a linha que ainda não existe. Numa linha que já existe ela muda o status (e
  a data do estorno) e **completa só o que está vazio**: afiliado, se a linha não tem, e
  comissão e taxas, se as duas estão zeradas (com o líquido recalculado). Nunca troca o que o
  webhook gravou, nem e-mail ou tracking. Isso pegou as linhas que a sincronização gravou antes
  de a API passar a mandar afiliado e taxas, em 06/12/2026 (`pagginsEnrichment`).
- Estado final gruda: estorno, chargeback e cancelamento não voltam a "aprovado" por evento
  atrasado ou por releitura. Chargeback vence estorno.
- Estorno de venda que ainda não existe grava a venda antes (a coorte de reembolso precisa
  da data da venda) e aplica o estorno por cima.
- `AWAITING_PAYMENT` e `PAYMENT_ERROR` não viram pedido. `CANCELLED` sem venda gravada,
  também.

## Configuração

Tudo em **Plataformas → Integração Paggins** (admin):

1. **Chave da API** (`sk_live_…`): liga a sincronização. A primeira rodada relê 90 dias.
   Variável de ambiente `PAGGINS_API_KEY` sobrescreve. Se a API responder 403
   `scope_required`, o suporte da Paggins precisa liberar a API de pedidos para a loja.
2. **Webhook**: no painel da Paggins, Configurações → Webhooks → nova URL
   `https://dash.thenorthscales.com/api/ingest/paggins`, eventos `order.*`. O segredo
   `whsec_…` aparece **uma vez**, na criação: cole em "Segredo do webhook" (ou
   `PAGGINS_WEBHOOK_SECRET`; vários separados por vírgula na troca). Enquanto o segredo
   não está no dash, o webhook recebe 503 e a Paggins reenvia mais tarde (1 min, 5 min,
   15 min, 1 h, 6 h).
   - **Assinatura** (`X-Paggins-Signature: t=<unix>,v1=<hex>`): a doc se contradiz sobre o
     que o HMAC cobre (`"<t>.<corpo>"` na página de segurança, só o corpo nas de entrega e
     payload). O dash aceita as duas (`lib/connectors/paggins/signature.ts`) até uma entrega
     real mostrar qual é.
   - **Entrega recusada** (assinatura errada ou vencida, 401) a Paggins **não** reenvia. Por
     isso o dash grava um registro dela sem o corpo, no máximo 1 por minuto por loja, e a
     seção da loja em Plataformas mostra o último webhook com erro.
3. **Backfill**: "Puxar intervalo" com datas (até 400 dias) relê esse período pela API.

Nunca grave a chave nem o segredo no repositório (é público).

## Como cada campo vira pedido

- **Uma linha por item.** O item principal leva o id do pedido da Paggins (`externalId` =
  `id`/`orderId`); order bump vira linha própria `BUMP` com `externalId` = `<pedido>:<item>`.
- **Funil.** `orderType` MAIN = frente (etapa 0); UPSELL/DOWNSELL são pedidos próprios,
  ligados por `parentOrderId`. Sessão (`parentExternalId`/`funnelSessionId`) = id do pedido
  principal, igual nas duas fontes. Etapa do upsell/downsell pelo número no nome do produto
  ("UP1 - …" = etapa 2, "DS1 - …" = etapa 2); sem número, o Funil põe no slot 1.
  Papel vem do conector, não do nome (`CONNECTOR_ROLE_PLATFORMS`).
- **Família.** O nome vem como "FE - VigorRock (6 Bottles)": o classificador tira o prefixo
  de papel e os parênteses (`classifyPaggins`).
- **Valor.** Decimal na moeda do pedido. Receita = total dos itens − desconto do cupom
  (rateado entre os itens) + frete (na linha principal). Nunca `paidAmount` (zera no estorno
  e vem cheio em pagamento recusado — visto na API em 30/11/2026) nem o `totalAmount` do
  webhook do pedido principal (a doc diz que ele já soma os upsells pagos). Estorno fica com
  valor positivo, como na Cartpanda.
- **Moeda.** A Paggins vende em moeda local (BRL) e liquida em USD, mas não manda o câmbio.
  O dash converte pela cotação de referência do BCE do dia da venda
  (`lib/services/fxRates.ts`, Frankfurter, cache na tabela `FxRate`). A taxa usada fica no
  `rawMetadata` (`usdRate`, `fxDate`, `fxSource`). Sem cotação, o pedido não entra (o
  webhook devolve 500 e a Paggins reenvia; a sincronização tenta de novo).
- **Afiliado** = `affiliateCode` (o código do link `?aff=`), com `affiliateId` no
  `rawMetadata`. **Comprador** = e-mail (só do webhook). **Taxas e comissão** ficam na linha
  principal.
- **Datas** em UTC. Data do estorno = `created_at` do envelope do webhook ou, pela API,
  `updatedAt` do pedido (a Paggins não tem campo de data do estorno).

## O que a Paggins não manda (lacunas conhecidas)

- País e endereço do comprador (o pedido fica sem país — não entra no filtro de país).
- Quanto voltou num estorno **parcial**: `PARTIALLY_REFUNDED` segue como aprovado, com o
  status cru no `rawMetadata`.
- Data exata do estorno e do chargeback (usamos a do evento).
- Chargeback pela API: só o webhook avisa.
- Alerta de chargeback (`order.chargeback_alert`) não muda o status; fica no `rawMetadata`
  (`isChargebackAlert`).

## Limites da API

60 chamadas/min e 3 simultâneas por loja; janela de no máximo 31 dias por consulta (o dash
fatia em 30); cursor vale 24 h. O cliente faz uma chamada por vez com ~1,1 s de intervalo e
espera em 429/503.

## Aba VSLs (desde 2026-12-11)

As páginas da Paggins (etapa FE ou upsell/downsell) recebem a VSL pelo snippet do dash como as
outras plataformas. O que é da Paggins:

- **Afiliado:** é o código do `aff`, lido da URL da página ou do link de checkout da página de
  vendas (`www.paggins.com/checkout/<id>?aff=CÓDIGO`). Vale para as regras por afiliado e o filtro
  de afiliado. O snippet guarda esse código para o upsell do mesmo domínio.
- **Compra confirmada:** o clique em comprar acrescenta `nsv=<visita>` no link do checkout. A
  Paggins devolve esse valor no `conversionData` do webhook (`rawMetadata.vslVisitId`), e o dash
  grava `paggins:<sessão>` naquela visita (`linkPagginsVisit`).
- **Upsell:** usa o id do pedido na URL (`order_id` ou `orderId`), se a Paggins mandar. Sem ele,
  aponta para a visita do front (`nsv:<visita>`, guardada no navegador por 6 h, mesmo domínio).
- **Limites:**
  - Só o webhook traz o `conversionData`; a sincronização pela API não liga visita nenhuma.
  - Botão de compra que abre o checkout por JavaScript (SDK) não carrega o `nsv`. Nesse caso
    sobram o clique e a venda real.
  - Ainda não confirmado com venda de verdade: que a Paggins repassa um parâmetro próprio (`nsv`)
    do link para o `conversionData`. A documentação dela diz que repassa "parâmetros custom do
    frontend". Se a compra confirmada ficar zerada com vendas acontecendo, é aqui.

## Lojas (desde 2026-12-11)

Cada loja da Paggins tem a própria chave da API e o próprio webhook; a chave só enxerga a loja
dela. A lista fica em `lib/connectors/paggins/stores.ts`:

| Loja | O que é | Webhook | Pedido no dash |
| --- | --- | --- | --- |
| `principal` | nutra (VigorRock e upsells) | `/api/ingest/paggins` | `vendorAccount` vazio, família pelo nome do produto |
| `mindrenew` | **infoproduto**, 100% interno | `/api/ingest/paggins?store=mindrenew` | `vendorAccount = mindrenew`, família **MindRenew** em todo produto, sem afiliado, custo de pote/frete = 0 |

- **Configuração:** em Plataformas, cada loja tem a sua seção (chave, segredo do webhook, URL e
  backfill). As variáveis de ambiente são `PAGGINS_API_KEY` / `PAGGINS_WEBHOOK_SECRET`
  (principal) e `PAGGINS_MINDRENEW_API_KEY` / `PAGGINS_MINDRENEW_WEBHOOK_SECRET`.
- **Abas:** o infoproduto entra junto com o nutra em todas as abas, como a família MindRenew
  (decisão do usuário); para separar, use o filtro de família. Na aba VSLs a família MindRenew já
  aparece antes da primeira venda.
- **Sincronização:** roda loja por loja; a falha de uma não para a outra. Cada rodada deixa um
  IngestLog com `externalId = "<loja>:<de>..<até>"`.
- **Nova loja:** acrescente a entrada em `stores.ts`, as duas chaves em `SETTING_KEYS` e a seção em
  `PAGGINS_STORES_UI` (`all-pages.jsx`).
