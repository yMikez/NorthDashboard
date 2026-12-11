// POST /api/ingest/paggins[?store=<loja>]
//
// Uma URL por loja da Paggins (lib/connectors/paggins/stores.ts): sem store =
// loja principal (nutra); ?store=mindrenew = infoproduto. Sem o parâmetro, a
// loja é a do segredo que confere a assinatura.
//
// Webhook da Paggins direto pra cá (docs/integracoes/paggins.md). Cadastro no
// painel deles: Configurações → Webhooks, URL desta rota, eventos order.*;
// o segredo whsec_… vai em Plataformas → Paggins (ou PAGGINS_WEBHOOK_SECRET).
//
// Auth: assinatura X-Paggins-Signature válida (HMAC-SHA256 de "t.corpo",
// t a no máximo 5 min) OU X-Ingest-Secret (reprocesso manual). Assinatura
// presente e inválida/vencida = 401 mesmo com a chave de operação.
//
// Entrega "pelo menos uma vez" e sem ordem: a mesma entrega (envelope.id) já
// processada responde 200 sem refazer; a regra de estado final está em
// lib/services/pagginsIngest.ts. Falha de processamento = 500 → a Paggins
// tenta de novo (1 min, 5 min, 15 min, 1 h, 6 h).

import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { checkIngestSecret } from '@/lib/ingest/auth';
import { verifyPagginsSignature, pagginsSecrets } from '@/lib/connectors/paggins/signature';
import { pagginsOrderId } from '@/lib/connectors/paggins/ingest';
import type { PagginsWebhookEnvelope, PagginsWebhookOrder } from '@/lib/connectors/paggins/types';
import {
  applyPagginsParsed, emptyApplyStats, pagginsIncomingStatus, parsePagginsWithFx,
} from '@/lib/services/pagginsIngest';
import { getPagginsWebhookSecret } from '@/lib/services/integrationSettings';
import { PAGGINS_STORES, pagginsStore, type PagginsStore } from '@/lib/connectors/paggins/stores';
import { logger } from '@/lib/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Loja da entrega: a do ?store= (só o segredo dela vale) ou, sem o
 * parâmetro, a primeira cujo segredo confere a assinatura (principal antes).
 */
async function resolveStore(req: Request, rawBody: string, header: string | null): Promise<
  { store: PagginsStore; signature: ReturnType<typeof verifyPagginsSignature> } | null
> {
  const param = new URL(req.url).searchParams.get('store');
  if (param) {
    const store = pagginsStore(param);
    if (!store) return null;
    return { store, signature: verifyPagginsSignature(rawBody, header, pagginsSecrets(await getPagginsWebhookSecret(store))) };
  }
  let first: { store: PagginsStore; signature: ReturnType<typeof verifyPagginsSignature> } | null = null;
  for (const store of PAGGINS_STORES) {
    const signature = verifyPagginsSignature(rawBody, header, pagginsSecrets(await getPagginsWebhookSecret(store)));
    if (signature === 'VALID' || signature === 'EXPIRED') return { store, signature };
    first ??= { store, signature };
  }
  return first;
}

/**
 * Entrega recusada pela assinatura: 4xx a Paggins não reenvia, então sem
 * registro a venda some calada. Grava só a forma (sem o corpo, que não foi
 * autenticado), no máximo 1 por minuto por loja; aparece como "último
 * webhook com erro" na seção da loja em Plataformas.
 */
const lastRejectedAt = new Map<string, number>();
async function logRejected(req: Request, store: PagginsStore, header: string, rawBody: string, error: string) {
  const now = Date.now();
  if (now - (lastRejectedAt.get(store.slug) ?? 0) < 60_000) return;
  lastRejectedAt.set(store.slug, now);
  const clip = (v: string | null, n = 80) => (v ? v.slice(0, n) : null);
  try {
    await db.ingestLog.create({
      data: {
        source: `paggins-webhook:${store.slug}`,
        platformSlug: 'paggins',
        eventType: clip(req.headers.get('x-paggins-event'), 60) ?? 'rejeitado',
        externalId: clip(req.headers.get('x-paggins-delivery-id')),
        payload: {
          rejected: true,
          store: store.slug,
          // forma do cabeçalho, nunca o hex inteiro
          signatureShape: header.replace(/[0-9a-f]{16,}/gi, (h) => `<hex ${h.length}>`).slice(0, 120),
          bodyBytes: Buffer.byteLength(rawBody, 'utf8'),
          userAgent: clip(req.headers.get('user-agent')),
        },
        signatureOk: false,
        processedOk: false,
        processedAt: new Date(),
        error,
      },
    });
  } catch (err) {
    logger.warn({ err, store: store.slug }, 'paggins: falha ao registrar entrega recusada');
  }
  logger.warn({ store: store.slug, error }, 'paggins webhook recusado');
}

export async function POST(req: Request) {
  const rawBody = await req.text();
  const header = req.headers.get('x-paggins-signature');
  const resolved = await resolveStore(req, rawBody, header);
  if (!resolved) return NextResponse.json({ error: 'unknown store' }, { status: 404 });
  const { store } = resolved;
  const signature = resolved.signature;
  const ingestOk = checkIngestSecret(req.headers.get('x-ingest-secret'));
  const badSignature = signature === 'INVALID' || signature === 'EXPIRED';
  // Segredo ainda não colado no dash (ele só aparece depois de criar o
  // webhook na Paggins): 503 pra Paggins reenviar mais tarde em vez de
  // descartar (4xx não tem nova tentativa).
  if (header && signature === 'NOT_CONFIGURED' && !ingestOk) {
    return NextResponse.json({ error: 'webhook secret not configured' }, { status: 503 });
  }
  if ((header && badSignature) || (!ingestOk && signature !== 'VALID')) {
    const error = signature === 'EXPIRED' ? 'signature expired' : badSignature ? 'invalid signature' : 'unauthorized';
    if (header) await logRejected(req, store, header, rawBody, error);
    return NextResponse.json({ error }, { status: 401 });
  }

  let env: PagginsWebhookEnvelope;
  try {
    env = JSON.parse(rawBody) as PagginsWebhookEnvelope;
  } catch {
    return NextResponse.json({ error: 'invalid json body' }, { status: 400 });
  }
  const event = String(env?.event ?? req.headers.get('x-paggins-event') ?? '').trim().toLowerCase();
  if (!event) return NextResponse.json({ error: 'missing event' }, { status: 400 });
  const deliveryId = typeof env.id === 'string' && env.id
    ? env.id
    : req.headers.get('x-paggins-delivery-id');

  if (deliveryId) {
    const dup = await db.ingestLog.findFirst({
      where: { platformSlug: 'paggins', processedOk: true, payload: { path: ['id'], equals: deliveryId } },
      select: { id: true },
    });
    if (dup) return NextResponse.json({ ok: true, event, duplicate: true });
  }

  const data = (env.data ?? {}) as PagginsWebhookOrder;
  const log = await db.ingestLog.create({
    data: {
      source: `paggins-webhook:${store.slug}`,
      platformSlug: 'paggins',
      eventType: event,
      externalId: pagginsOrderId(data as { id?: unknown; orderId?: unknown }) ?? deliveryId,
      payload: { ...(env.id ? env : { ...env, id: deliveryId }), store: store.slug } as unknown as object,
      signatureOk: signature === 'VALID' ? true : null,
    },
    select: { id: true },
  });
  const done = (error?: string) =>
    db.ingestLog.update({ where: { id: log.id }, data: { processedOk: !error, processedAt: new Date(), error: error ?? null } });

  // checkout.*, payment.* (não disparados hoje) e afins: só registro.
  if (!event.startsWith('order.')) {
    await done();
    return NextResponse.json({ ok: true, event, action: 'logged' });
  }
  // Aguardando pagamento / recusado: não é venda.
  if (pagginsIncomingStatus(data, event) == null) {
    await done();
    return NextResponse.json({ ok: true, event, action: 'ignored', status: data.status ?? null });
  }

  try {
    const parsed = await parsePagginsWithFx(data, {
      source: 'webhook',
      store,
      event,
      deliveryId,
      eventAt: (env.created_at && !Number.isNaN(new Date(env.created_at).getTime())) ? new Date(env.created_at) : null,
    });
    const stats = emptyApplyStats();
    await applyPagginsParsed(parsed, 'webhook', stats);
    await done();
    logger.info({ platform: 'paggins', event, orderId: parsed.orderId, status: parsed.status, lines: parsed.lines.length, ...stats }, 'paggins ingest ok');
    return NextResponse.json({ ok: true, event, store: store.slug, orderId: parsed.orderId, status: parsed.status, created: stats.created, updated: stats.updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await done(message.slice(0, 500));
    logger.error({ err, logId: log.id, event }, 'paggins ingest failed');
    return NextResponse.json({ error: 'processing failed' }, { status: 500 });
  }
}
