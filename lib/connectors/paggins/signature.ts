// Assinatura do webhook da Paggins (doc /pt/webhooks/security):
//   X-Paggins-Signature: t=<unix>,v1=<hex>
//   v1 = HMAC-SHA256(segredo, "<t>.<corpo cru>"), hex; recusa t a mais de
//   5 min do relógio. Só vale sobre os bytes exatos que chegaram.
//
// O segredo (whsec_…) aparece UMA vez no painel da Paggins, na criação do
// webhook. A doc não diz se a chave do HMAC é o texto inteiro ou sem o
// prefixo — aceitamos os dois (os dois derivam do mesmo segredo).
// Vários segredos separados por vírgula: troca sem janela de recusa.

import crypto from 'node:crypto';

export type PagginsSignatureResult = 'VALID' | 'INVALID' | 'EXPIRED' | 'NOT_CONFIGURED';

export const PAGGINS_SIGNATURE_TOLERANCE_S = 300;

export function pagginsSecrets(raw: string | undefined | null): string[] {
  const out: string[] = [];
  for (const s of (raw ?? '').split(',').map((x) => x.trim()).filter(Boolean)) {
    out.push(s);
    if (s.startsWith('whsec_') && s.length > 6) out.push(s.slice(6));
  }
  return out;
}

const hmacHex = (secret: string, payload: string) =>
  crypto.createHmac('sha256', secret).update(payload, 'utf8').digest('hex');

/** Cabeçalho como a Paggins monta (usado nos testes e no reenvio manual). */
export function signPaggins(rawBody: string, secret: string, t: number): string {
  return `t=${t},v1=${hmacHex(secret, `${t}.${rawBody}`)}`;
}

function sameHex(a: string, b: string): boolean {
  const x = Buffer.from(a.trim().toLowerCase());
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function verifyPagginsSignature(
  rawBody: string,
  header: string | null,
  secrets: string[],
  nowMs: number = Date.now(),
): PagginsSignatureResult {
  if (!secrets.length) return 'NOT_CONFIGURED';
  let t: string | null = null;
  const v1: string[] = [];
  for (const part of (header ?? '').split(',')) {
    const i = part.indexOf('=');
    if (i <= 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k === 't') t = v;
    else if (k === 'v1') v1.push(v);
  }
  if (!t || !/^\d+$/.test(t) || !v1.length) return 'INVALID';
  const ok = secrets.some((s) => {
    const expected = hmacHex(s, `${t}.${rawBody}`);
    return v1.some((sig) => sameHex(sig, expected));
  });
  if (!ok) return 'INVALID';
  return Math.abs(nowMs / 1000 - Number(t)) > PAGGINS_SIGNATURE_TOLERANCE_S ? 'EXPIRED' : 'VALID';
}
