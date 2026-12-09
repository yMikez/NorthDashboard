// /api/admin/users/[id]
//   PATCH  → atualiza name/role/allowedTabs/active
//   DELETE → EXCLUI a conta de verdade (desde 2026-12-09; antes só
//            desativava). Desativar continua no PATCH active=false. O que a
//            conta era (e-mail, nome, papel, quem criou) fica na auditoria.
//
// Footguns bloqueados: admin não pode se auto-rebaixar, se desativar
// nem se deletar — feitos pra impedir ficar trancado fora do dashboard.

import { NextResponse } from 'next/server';
import { Prisma, type UserRole } from '@prisma/client';
import { db } from '@/lib/db';
import { requireAdmin } from '@/lib/auth/guard';
import { invalidateSessionCache } from '@/lib/auth/session';
import { sanitizeTabs } from '@/lib/auth/tabs';
import { parsePortfolioFields } from '@/lib/portfolio/admin';
import { invalidatePortfolioCache } from '@/lib/portfolio/scope';
import { logger } from '@/lib/logger';
import { auditAuth } from '@/lib/auth/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface PatchBody {
  name?: unknown;
  role?: unknown;
  allowedTabs?: unknown;
  active?: unknown;
  portfolioRole?: unknown;
  portfolioParentId?: unknown;
  region?: unknown;
}

function parseRole(v: unknown): UserRole {
  if (v === 'ADMIN') return 'ADMIN';
  return 'MEMBER';
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const { id } = await params;

  let body: PatchBody;
  try {
    body = (await req.json()) as PatchBody;
  } catch {
    return NextResponse.json({ error: 'invalid body' }, { status: 400 });
  }

  const target = await db.user.findUnique({
    where: { id },
    select: {
      id: true, email: true, name: true, role: true, allowedTabs: true, active: true, networkId: true,
      portfolioRole: true, portfolioParentId: true, region: true,
    },
  });
  if (!target) return NextResponse.json({ error: 'not found' }, { status: 404 });

  const isSelf = target.id === auth.user.id;

  const data: {
    name?: string | null;
    role?: UserRole;
    allowedTabs?: string[];
    active?: boolean;
    networkId?: string | null;
    portfolioRole?: 'AFF_MANAGER' | 'SQUAD_LEADER' | 'HUNTER' | null;
    portfolioParentId?: string | null;
    region?: string | null;
  } = {};

  if ('name' in body) {
    data.name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : null;
  }
  if ('role' in body) {
    const newRole = parseRole(body.role);
    if (isSelf && target.role === 'ADMIN' && newRole !== 'ADMIN') {
      return NextResponse.json(
        { error: 'admin não pode se rebaixar (use outra conta admin pra fazer)' },
        { status: 400 },
      );
    }
    data.role = newRole;
    // Promover pra admin limpa allowedTabs (admin acessa tudo). Qualquer
    // troca de role sai do mundo networks (programa removido 2026-08-18):
    // networkId é sempre limpo.
    if (newRole === 'ADMIN') data.allowedTabs = [];
    data.networkId = null;
  }
  if ('allowedTabs' in body) {
    const incomingRole = data.role ?? target.role;
    data.allowedTabs = incomingRole === 'ADMIN' ? [] : sanitizeTabs(body.allowedTabs);
  }
  if ('active' in body) {
    const next = !!body.active;
    if (isSelf && target.active && !next) {
      return NextResponse.json(
        { error: 'você não pode desativar sua própria conta' },
        { status: 400 },
      );
    }
    data.active = next;
  }

  if ('portfolioRole' in body || 'portfolioParentId' in body || 'region' in body) {
    const portfolio = await parsePortfolioFields(body, target, data.role ?? target.role);
    if ('error' in portfolio) return NextResponse.json({ error: portfolio.error }, { status: 400 });
    Object.assign(data, portfolio.data);
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: 'nada pra atualizar' }, { status: 400 });
  }

  // Se o role final for NETWORK_PARTNER, garantir que ele tem networkId
  // (ou no body, ou já gravado no target).
  const finalRole = data.role ?? target.role;
  const finalNetworkId = 'networkId' in data ? data.networkId : target.networkId;
  if (finalRole === 'NETWORK_PARTNER' && !finalNetworkId) {
    return NextResponse.json(
      { error: 'networkId obrigatório pra role NETWORK_PARTNER' },
      { status: 400 },
    );
  }

  const updated = await db.user.update({
    where: { id },
    data,
    select: {
      id: true, email: true, name: true, role: true, allowedTabs: true,
      active: true, lastLoginAt: true, createdAt: true, createdById: true,
      networkId: true, portfolioRole: true, portfolioParentId: true, region: true,
    },
  });

  // Se desativamos, derruba todas as sessões ativas do user.
  if (data.active === false) {
    await db.session.deleteMany({ where: { userId: id } }).catch(() => {});
  }
  // Role/tabs/active mudaram → derruba o cache de sessão pra propagar já
  // (sem isso a mudança levaria até 30s pra valer em requests autenticados).
  invalidateSessionCache();
  invalidatePortfolioCache();

  logger.info({ actorId: auth.user.id, userId: id, changes: Object.keys(data) }, 'admin.users.patch');
  // Auditoria: o que mudou, de → para (abas: o que entrou e saiu).
  const changes: Record<string, unknown> = {};
  if (data.name !== undefined && data.name !== target.name) changes.name = { from: target.name, to: data.name };
  if (data.role !== undefined && data.role !== target.role) changes.role = { from: target.role, to: data.role };
  if (data.allowedTabs !== undefined) {
    const before = new Set(target.allowedTabs);
    const after = new Set(data.allowedTabs);
    const added = [...after].filter((t) => !before.has(t));
    const removed = [...before].filter((t) => !after.has(t));
    if (added.length || removed.length) changes.allowedTabs = { added, removed };
  }
  for (const k of ['portfolioRole', 'portfolioParentId', 'region'] as const) {
    if (data[k] !== undefined && data[k] !== target[k]) changes[k] = { from: target[k], to: data[k] };
  }
  const who = { id: target.id, email: target.email };
  if (Object.keys(changes).length) await auditAuth('user.updated', { actor: auth.user, target: who, req, details: changes });
  if (data.active !== undefined && data.active !== target.active) {
    await auditAuth(data.active ? 'user.reactivated' : 'user.deactivated', { actor: auth.user, target: who, req });
  }

  return NextResponse.json({
    user: {
      ...updated,
      lastLoginAt: updated.lastLoginAt?.toISOString() ?? null,
      createdAt: updated.createdAt.toISOString(),
    },
  });
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const { id } = await params;

  if (id === auth.user.id) {
    return NextResponse.json(
      { error: 'você não pode excluir sua própria conta' },
      { status: 400 },
    );
  }

  const target = await db.user.findUnique({
    where: { id },
    select: {
      id: true, email: true, name: true, role: true, active: true, createdById: true,
      createdAt: true, lastLoginAt: true, lastLoginIp: true, invitedAt: true,
    },
  });
  if (!target) return NextResponse.json({ error: 'not found' }, { status: 404 });
  if (target.role === 'ADMIN') {
    const otherAdmins = await db.user.count({ where: { role: 'ADMIN', active: true, id: { not: id } } });
    if (otherAdmins === 0) {
      return NextResponse.json({ error: 'é o último admin ativo — promova outra conta antes' }, { status: 400 });
    }
  }
  // O que a conta era fica na auditoria (a linha do usuário some).
  const snapshot = {
    name: target.name,
    role: target.role,
    active: target.active,
    createdById: target.createdById,
    createdAt: target.createdAt.toISOString(),
    lastLoginAt: target.lastLoginAt?.toISOString() ?? null,
    lastLoginIp: target.lastLoginIp,
    invited: !!target.invitedAt,
  };

  try {
    // Pagamento/contrato do antigo programa de redes guardam quem pagou/
    // assinou: a referência fica vazia (o PDF do contrato mantém o nome).
    await db.$transaction([
      db.networkPayout.updateMany({ where: { paidByUserId: id }, data: { paidByUserId: null } }),
      db.networkContract.updateMany({ where: { signedByUserId: id }, data: { signedByUserId: null } }),
      db.user.delete({ where: { id } }),
    ]);
  } catch (err) {
    // Conta autora de linhas da auditoria do programa de redes (histórico
    // guardado de propósito): não apaga — desativa, derruba as sessões e
    // diz por quê.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
      await db.user.update({ where: { id }, data: { active: false } });
      await db.session.deleteMany({ where: { userId: id } }).catch(() => {});
      invalidateSessionCache();
      await auditAuth('user.deactivated', {
        actor: auth.user, target: { id, email: target.email }, req,
        details: { reason: 'delete_blocked_by_network_history' },
      });
      return NextResponse.json({
        error: 'Esta conta tem registros no histórico do antigo programa de redes, que é guardado de propósito. Ela foi DESATIVADA (não entra mais), mas não pôde ser apagada.',
        deactivated: true,
      }, { status: 409 });
    }
    logger.error({ err, userId: id }, 'admin.users.delete failed');
    return NextResponse.json({ error: 'delete failed' }, { status: 500 });
  }
  invalidateSessionCache();
  invalidatePortfolioCache();

  logger.info({ actorId: auth.user.id, userId: id }, 'admin.users.delete');
  await auditAuth('user.deleted', { actor: auth.user, target: { id, email: target.email }, req, details: snapshot });
  return NextResponse.json({ ok: true, deleted: true });
}
