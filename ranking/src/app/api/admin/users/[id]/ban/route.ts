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

  try {
    const { id } = await context.params;
    const targetUserId = Number(id);
    if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
      return NextResponse.json({ error: 'ID de usuário inválido.' }, { status: 400 });
    }

    if (targetUserId === auth.user.id) {
      return NextResponse.json({ error: 'Você não pode banir a si mesmo.' }, { status: 400 });
    }

    const sql = await getDb();
    const targetRows = (await sql`
      SELECT id, role FROM users WHERE id = ${targetUserId} LIMIT 1
    `) as Array<{ id: number; role: string }>;

    const target = targetRows[0];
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

    await sql`
      UPDATE users
      SET is_banned = TRUE, ban_reason = ${reason}, banned_at = ${new Date().toISOString()}
      WHERE id = ${targetUserId}
    `;

    await deleteUserSessions(targetUserId);

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('POST /api/admin/users/[id]/ban error:', err);
    return NextResponse.json({ error: 'Erro ao banir usuário.' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const targetUserId = Number(id);
    if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
      return NextResponse.json({ error: 'ID de usuário inválido.' }, { status: 400 });
    }

    const sql = await getDb();
    await sql`
      UPDATE users
      SET is_banned = FALSE, ban_reason = NULL, banned_at = NULL
      WHERE id = ${targetUserId}
    `;

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/admin/users/[id]/ban error:', err);
    return NextResponse.json({ error: 'Erro ao desbanir usuário.' }, { status: 500 });
  }
}
