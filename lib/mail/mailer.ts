// E-mail do dash (convite e redefinição de senha) por SMTP. Configuração em
// Usuários → E-mail dos convites (IntegrationSetting mail.*) ou env MAIL_*.
// Sem SMTP o envio devolve { sent: false } e a tela mostra o link pra copiar.

import nodemailer from 'nodemailer';
import { getMailConfig } from '../services/integrationSettings';
import { logger } from '../logger';

/** Endereço público do dash nos links dos e-mails. */
export const DASH_PUBLIC_URL = (process.env.DASH_PUBLIC_URL ?? 'https://dash.thenorthscales.com').replace(/\/+$/, '');

export type SendResult = { sent: true } | { sent: false; reason: 'not_configured' | 'failed'; error?: string };

export async function sendMail(msg: { to: string; subject: string; text: string; html: string }): Promise<SendResult> {
  const cfg = await getMailConfig();
  if (!cfg) return { sent: false, reason: 'not_configured' };
  try {
    const transport = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: { user: cfg.user, pass: cfg.password },
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 20_000,
    });
    await transport.sendMail({
      from: { name: cfg.fromName, address: cfg.user },
      to: msg.to,
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
    });
    return { sent: true };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    logger.warn({ err, to: msg.to.replace(/^(.).*(@.*)$/, '$1***$2') }, '[mail] envio falhou');
    return { sent: false, reason: 'failed', error: error.slice(0, 300) };
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function layout(title: string, bodyHtml: string): string {
  return `<!doctype html><html lang="pt-BR"><body style="margin:0;padding:24px;background:#F4F6FA;font-family:Inter,Arial,sans-serif;color:#0F1729">
<div style="max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E6EF;border-radius:12px;padding:28px">
<div style="font-size:13px;font-weight:600;color:#1E4FA8;letter-spacing:.02em;margin-bottom:16px">NorthScale · Dashboard</div>
<h1 style="font-size:20px;line-height:28px;margin:0 0 12px">${esc(title)}</h1>
${bodyHtml}
<p style="font-size:12px;line-height:18px;color:#5B6478;margin:24px 0 0">Se você não esperava este e-mail, ignore — nada muda na sua conta sem o link.</p>
</div></body></html>`;
}

function button(href: string, label: string): string {
  return `<p style="margin:20px 0"><a href="${esc(href)}" style="display:inline-block;background:#1E4FA8;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;padding:12px 20px;border-radius:8px">${esc(label)}</a></p>
<p style="font-size:12px;line-height:18px;color:#5B6478;margin:0;word-break:break-all">Ou copie o link: ${esc(href)}</p>`;
}

export function inviteEmail(opts: { name: string | null; invitedBy: string; link: string }) {
  const hello = opts.name ? `Olá, ${opts.name}!` : 'Olá!';
  const subject = 'Seu acesso ao dashboard da NorthScale';
  const text = `${hello}\n\n${opts.invitedBy} te convidou para o dashboard da NorthScale.\n\nDefina sua senha (o link vale 7 dias):\n${opts.link}\n\nNo primeiro login você vai cadastrar um app autenticador (Google Authenticator, Microsoft Authenticator, 1Password…) — ele é obrigatório.`;
  const html = layout(subject, `<p style="font-size:14px;line-height:22px;margin:0">${esc(hello)}</p>
<p style="font-size:14px;line-height:22px">${esc(opts.invitedBy)} te convidou para o dashboard da NorthScale. Defina sua senha — o link vale 7 dias.</p>
${button(opts.link, 'Definir minha senha')}
<p style="font-size:13px;line-height:20px;color:#2B3446">No primeiro login você cadastra um app autenticador (Google Authenticator, Microsoft Authenticator, 1Password…). Ele é obrigatório.</p>`);
  return { subject, text, html };
}

export function resetEmail(opts: { link: string }) {
  const subject = 'Redefinir sua senha do dashboard';
  const text = `Recebemos um pedido para redefinir a sua senha do dashboard da NorthScale.\n\nCrie uma nova senha (o link vale 1 hora):\n${opts.link}\n\nSe não foi você, ignore este e-mail.`;
  const html = layout(subject, `<p style="font-size:14px;line-height:22px;margin:0">Recebemos um pedido para redefinir a sua senha do dashboard. O link vale 1 hora.</p>
${button(opts.link, 'Criar nova senha')}`);
  return { subject, text, html };
}

export function testEmail() {
  const subject = 'Teste do e-mail do dashboard';
  const text = 'Se você recebeu esta mensagem, o envio de convites do dashboard está funcionando.';
  return { subject, text, html: layout(subject, `<p style="font-size:14px;line-height:22px;margin:0">${esc(text)}</p>`) };
}

export const setPasswordLink = (token: string) => `${DASH_PUBLIC_URL}/login/definir-senha?token=${encodeURIComponent(token)}`;
