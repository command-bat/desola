import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireAdmin } from '@/lib/admin-auth';

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  try {
    const sql = await getDb();
    const rows = (await sql`
      SELECT
        u.id, u.username, u.role, u.is_banned, u.ban_reason,
        u.banned_at, u.last_ip, u.created_at,
        COUNT(v.id)::int AS video_count
      FROM users u
      LEFT JOIN videos v ON v.uploader_id = u.id
      GROUP BY u.id
      ORDER BY u.created_at DESC, u.id DESC
    `) as Array<{
      id: number;
      username: string;
      role: 'USER' | 'ADMIN';
      is_banned: boolean;
      ban_reason: string | null;
      banned_at: string | Date | null;
      last_ip: string | null;
      created_at: string | Date;
      video_count: number;
    }>;

    const users = rows.map((u) => ({
      id: Number(u.id),
      username: u.username,
      role: u.role,
      isBanned: Boolean(u.is_banned),
      banReason: u.ban_reason,
      bannedAt: u.banned_at ? new Date(u.banned_at).toISOString() : null,
      lastIp: u.last_ip,
      createdAt: new Date(u.created_at).toISOString(),
      videoCount: Number(u.video_count),
    }));

    return NextResponse.json({ users });
  } catch (err) {
    console.error('GET /api/admin/users error:', err);
    return NextResponse.json({ error: 'Erro ao listar usuários.' }, { status: 500 });
  }
}
