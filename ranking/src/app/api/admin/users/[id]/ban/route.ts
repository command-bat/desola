import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireAdmin } from '@/lib/admin-auth';
import { deleteUserSessions } from '@/lib/auth';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const targetUserId = Number(id);
  if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
    return NextResponse.json({ error: 'ID de usuário inválido.' }, { status: 400 });
  }

  if (targetUserId === auth.user.id) {
    return NextResponse.json({ error: 'Você não pode banir a si mesmo.' }, { status: 400 });
  }

  const db = getDb();
  const target = db
    .prepare('SELECT id, role FROM users WHERE id = ?')
    .get(targetUserId) as { id: number; role: string } | undefined;

  if (!target) {
    return NextResponse.json({ error: 'Usuário não encontrado.' }, { status: 404 });
  }
  if (target.role === 'ADMIN') {
    return NextResponse.json({ error: 'Não é possível banir outro administrador.' }, { status: 400 });
  }

  let reason: string | null = null;
  try {
    const body = await req.json();
    if (typeof body?.reason === 'string' && body.reason.trim()) {
      reason = body.reason.trim().slice(0, 300);
    }
  } catch {
    // corpo opcional
  }

  db.prepare(
    `UPDATE users SET is_banned = 1, ban_reason = ?, banned_at = ? WHERE id = ?`
  ).run(reason, new Date().toISOString(), targetUserId);

  deleteUserSessions(targetUserId);

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const targetUserId = Number(id);
  if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
    return NextResponse.json({ error: 'ID de usuário inválido.' }, { status: 400 });
  }

  const db = getDb();
  db.prepare(
    `UPDATE users SET is_banned = 0, ban_reason = NULL, banned_at = NULL WHERE id = ?`
  ).run(targetUserId);

  return NextResponse.json({ ok: true });
}
