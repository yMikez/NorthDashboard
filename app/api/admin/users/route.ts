// /api/admin/users
//   GET  → lista todos os usuários (sem hash), com a ORIGEM de cada conta
//          (quem criou e quando, convite pendente, 2FA, último login + IP)
//   POST → cria usuário { email, name?, role, allowedTabs[], … } com
//          password (senha definida pelo admin) OU invite: true (a pessoa
//          recebe o link por e-mail e define a própria senha)
// Ambos exigem sessão de ADMIN. Tudo vai pra trilha de auditoria.

import { NextResponse } from 'next/server';
import { Prisma, type UserRole } from '@prisma/client';
import { db } from '@/lib/db';
import { requireAdmin } from '@/lib/auth/guard';
import { hashPassword, validatePasswordStrength } from '@/lib/auth/password';
import { sanitizeTabs, AVAILABLE_TABS, PORTFOLIO_TABS } from '@/lib/auth/tabs';
import { parsePortfolioFields } from '@/lib/portfolio/admin';
import { invalidatePortfolioCache, loadTeam } from '@/lib/portfolio/scope';
import { parsePagination, paginatedResponse } from '@/lib/pagination';
import { logger } from '@/lib/logger';
import { auditAuth } from '@/lib/auth/audit';
import { invitePending, sendInvite } from '@/lib/auth/accessLinks';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const url = new URL(req.url);
  const pagination = parsePagination(url, { defaultPageSize: 50 });
  const q = (url.searchParams.get('q') ?? '').trim();

  const where: Prisma.UserWhereInput = q
    ? {
        OR: [
          { email: { contains: q, mode: 'insensitive' } },
          { name: { contains: q, mode: 'insensitive' } },
        ],
      }
    : {};

  const [users, total] = await Promise.all([
    db.user.findMany({
      where,
      skip: pagination.skip,
      take: pagination.take,
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        allowedTabs: true,
        active: true,
        lastLoginAt: true,
        createdAt: true,
        createdById: true,
        portfolioRole: true,
        portfolioParentId: true,
        region: true,
        passwordHash: true,
        invitedAt: true,
        inviteAcceptedAt: true,
        totpEnabledAt: true,
        lastLoginIp: true,
        lockedUntil: true,
        recoveryCodes: true,
      },
      orderBy: [{ active: 'desc' }, { createdAt: 'asc' }],
    }),
    db.user.count({ where }),
  ]);

  // Quem criou cada conta (createdById não tem FK — o criador pode ter sido
  // excluído; aí sobra o e-mail gravado na auditoria).
  const creatorIds = [...new Set(users.map((u) => u.createdById).filter((x): x is string => !!x))];
  const creators = creatorIds.length
    ? await db.user.findMany({ where: { id: { in: creatorIds } }, select: { id: true, name: true, email: true } })
    : [];
  const creatorById = new Map(creators.map((c) => [c.id, c]));
  const missing = creatorIds.filter((id) => !creatorById.has(id));
  const deletedCreators = missing.length
    ? await db.authAuditLog.findMany({
      where: { action: 'user.deleted', targetId: { in: missing } },
      select: { targetId: true, targetEmail: true },
    })
    : [];
  const deletedEmail = new Map(deletedCreators.map((d) => [d.targetId!, d.targetEmail]));
  const now = Date.now();

  const mapped = users.map(({ passwordHash, recoveryCodes, ...u }) => {
    const creator = u.createdById ? creatorById.get(u.createdById) : null;
    return {
      ...u,
      lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
      createdAt: u.createdAt.toISOString(),
      invitedAt: u.invitedAt?.toISOString() ?? null,
      inviteAcceptedAt: u.inviteAcceptedAt?.toISOString() ?? null,
      totpEnabledAt: u.totpEnabledAt?.toISOString() ?? null,
      lockedUntil: u.lockedUntil && u.lockedUntil.getTime() > now ? u.lockedUntil.toISOString() : null,
      invitePending: invitePending({ passwordHash, invitedAt: u.invitedAt }),
      recoveryCodesLeft: u.totpEnabledAt ? recoveryCodes.length : null,
      // Origem: criado por um admin (nome/e-mail), por admin já excluído, ou
      // sem registro (seed do boot, script de servidor ou conta antiga).
      createdBy: creator
        ? { id: creator.id, name: creator.name, email: creator.email }
        : u.createdById
          ? { id: u.createdById, name: null, email: deletedEmail.get(u.createdById) ?? null, deleted: true }
          : null,
    };
  });

  // Backward-compat: caller antigo lê `users` direto. Mantemos o array no top
  // level + envelope `pagination` ao lado pra novos consumidores.
  const paged = paginatedResponse(mapped, total, pagination);
  // availableTabs vai junto pra tela de permissão não manter uma cópia do
  // catálogo (era o que fazia aba nova não aparecer no formulário).
  return NextResponse.json({
    users: paged.items,
    availableTabs: AVAILABLE_TABS,
    // Carteira: abas que quem tem função abre (o resto fica fechado pra ele)
    // e a equipe inteira (o "responde a" do formulário não pode depender da
    // página da lista).
    portfolioTabs: PORTFOLIO_TABS,
    portfolioTeam: (await loadTeam())
      .filter((u) => u.portfolioRole)
      .map((u) => ({ id: u.id, name: u.name, email: u.email, portfolioRole: u.portfolioRole, portfolioParentId: u.portfolioParentId, region: u.region, active: u.active })),
    pagination: { page: paged.page, pageSize: paged.pageSize, total: paged.total, hasMore: paged.hasMore },
  });
}

interface CreateBody {
  email?: unknown;
  name?: unknown;
  password?: unknown;
  invite?: unknown;
  role?: unknown;
  allowedTabs?: unknown;
  portfolioRole?: unknown;
  portfolioParentId?: unknown;
  region?: unknown;
}

function parseRole(v: unknown): UserRole {
  // NETWORK_PARTNER saiu com a remoção do programa de networks (2026-08-18)
  // — o enum segue no schema por causa de rows antigas, mas não se cria mais.
  if (v === 'ADMIN') return 'ADMIN';
  return 'MEMBER';
}

export async function POST(req: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  let body: CreateBody;
  try {
    body = (await req.json()) as CreateBody;
  } catch {
    return NextResponse.json({ error: 'invalid body' }, { status: 400 });
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : null;
  const invite = body.invite === true;
  const password = typeof body.password === 'string' ? body.password : '';
  const role = parseRole(body.role);
  const allowedTabs = role === 'ADMIN' ? [] : sanitizeTabs(body.allowedTabs);

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'email inválido' }, { status: 400 });
  }
  if (!invite) {
    const pwErr = validatePasswordStrength(password);
    if (pwErr) {
      return NextResponse.json({ error: pwErr }, { status: 400 });
    }
  }
  // Carteira de afiliados (função, a quem responde, região).
  const portfolio = await parsePortfolioFields(body, null, role);
  if ('error' in portfolio) return NextResponse.json({ error: portfolio.error }, { status: 400 });
  // Convite: conta nasce SEM senha (não entra) até a pessoa definir pelo link.
  const passwordHash = invite ? '' : await hashPassword(password);
  try {
    const created = await db.user.create({
      data: {
        email,
        name,
        passwordHash,
        role,
        allowedTabs,
        ...portfolio.data,
        createdById: auth.user.id,
        active: true,
        ...(invite ? { invitedAt: new Date() } : { passwordChangedAt: new Date() }),
      },
      select: {
        id: true, email: true, name: true, role: true, allowedTabs: true,
        active: true, lastLoginAt: true, createdAt: true, createdById: true,
        portfolioRole: true, portfolioParentId: true, region: true,
      },
    });
    invalidatePortfolioCache();
    logger.info({ actorId: auth.user.id, userId: created.id, email, role, invite }, 'admin.users.create');
    await auditAuth(invite ? 'user.invited' : 'user.created', {
      actor: auth.user,
      target: { id: created.id, email },
      req,
      details: { role, allowedTabs, method: invite ? 'invite' : 'password', portfolioRole: created.portfolioRole },
    });
    const access = invite ? await sendInvite({ id: created.id, email, name }, auth.user) : null;

    return NextResponse.json({
      user: {
        ...created,
        lastLoginAt: null,
        createdAt: created.createdAt.toISOString(),
        invitePending: invite,
      },
      ...(access ? { invite: access } : {}),
    }, { status: 201 });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return NextResponse.json({ error: 'email já cadastrado' }, { status: 409 });
    }
    logger.error({ err }, 'admin.users.create failed');
    return NextResponse.json({ error: 'create failed' }, { status: 500 });
  }
}
