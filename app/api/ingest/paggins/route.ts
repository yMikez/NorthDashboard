// POST /api/ingest/paggins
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
import { logger } from '@/lib/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const rawBody = await req.text();
  const header = req.headers.get('x-paggins-signature');
  const signature = verifyPagginsSignature(rawBody, header, pagginsSecrets(await getPagginsWebhookSecret()));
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
      source: 'paggins-webhook',
      platformSlug: 'paggins',
      eventType: event,
      externalId: pagginsOrderId(data as { id?: unknown; orderId?: unknown }) ?? deliveryId,
      payload: (env.id ? env : { ...env, id: deliveryId }) as unknown as object,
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
      event,
      deliveryId,
      eventAt: (env.created_at && !Number.isNaN(new Date(env.created_at).getTime())) ? new Date(env.created_at) : null,
    });
    const stats = emptyApplyStats();
    await applyPagginsParsed(parsed, 'webhook', stats);
    await done();
    logger.info({ platform: 'paggins', event, orderId: parsed.orderId, status: parsed.status, lines: parsed.lines.length, ...stats }, 'paggins ingest ok');
    return NextResponse.json({ ok: true, event, orderId: parsed.orderId, status: parsed.status, created: stats.created, updated: stats.updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await done(message.slice(0, 500));
    logger.error({ err, logId: log.id, event }, 'paggins ingest failed');
    return NextResponse.json({ error: 'processing failed' }, { status: 500 });
  }
}
