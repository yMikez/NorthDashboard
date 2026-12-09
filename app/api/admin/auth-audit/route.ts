// GET /api/admin/auth-audit?userId=&action=&page=&pageSize=
// Trilha de auditoria do acesso (login, 2FA, criação, convite, edição,
// exclusão…). userId filtra eventos em que a conta é autora OU alvo.

import { NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { requireAdmin } from '@/lib/auth/guard';
import { parsePagination, paginatedResponse } from '@/lib/pagination';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const url = new URL(req.url);
  const pagination = parsePagination(url, { defaultPageSize: 50 });
  const userId = url.searchParams.get('userId')?.trim() || null;
  const action = url.searchParams.get('action')?.trim() || null;
  const where: Prisma.AuthAuditLogWhereInput = {
    ...(userId ? { OR: [{ targetId: userId }, { actorId: userId }] } : {}),
    ...(action ? { action: { startsWith: action } } : {}),
  };
  const [rows, total] = await Promise.all([
    db.authAuditLog.findMany({ where, orderBy: { at: 'desc' }, skip: pagination.skip, take: pagination.take }),
    db.authAuditLog.count({ where }),
  ]);
  const paged = paginatedResponse(
    rows.map((r) => ({ ...r, at: r.at.toISOString() })),
    total,
    pagination,
  );
  return NextResponse.json({
    events: paged.items,
    pagination: { page: paged.page, pageSize: paged.pageSize, total: paged.total, hasMore: paged.hasMore },
  });
}
