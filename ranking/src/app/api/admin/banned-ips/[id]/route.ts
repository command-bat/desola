import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireAdmin } from '@/lib/admin-auth';

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const banId = Number(id);
  if (!Number.isInteger(banId) || banId <= 0) {
    return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });
  }

  const db = getDb();
  db.prepare('DELETE FROM banned_ips WHERE id = ?').run(banId);

  return NextResponse.json({ ok: true });
}
