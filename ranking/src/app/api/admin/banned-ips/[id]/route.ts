import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireAdmin } from '@/lib/admin-auth';

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const banId = Number(id);
    if (!Number.isInteger(banId) || banId <= 0) {
      return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });
    }

    const sql = await getDb();
    await sql`DELETE FROM banned_ips WHERE id = ${banId}`;

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/admin/banned-ips/[id] error:', err);
    return NextResponse.json({ error: 'Erro ao desbanir IP.' }, { status: 500 });
  }
}
