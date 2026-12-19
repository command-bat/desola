import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireAdmin } from '@/lib/admin-auth';

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const db = getDb();
  const rows = db
    .prepare(
      `
      SELECT
        u.id, u.username, u.role, u.is_banned, u.ban_reason,
        u.banned_at, u.last_ip, u.created_at,
        COUNT(v.id) AS video_count
      FROM users u
      LEFT JOIN videos v ON v.uploader_id = u.id
      GROUP BY u.id
      ORDER BY u.created_at DESC, u.id DESC
    `
    )
    .all() as Array<{
    id: number;
    username: string;
    role: 'USER' | 'ADMIN';
    is_banned: number;
    ban_reason: string | null;
    banned_at: string | null;
    last_ip: string | null;
    created_at: string;
    video_count: number;
  }>;

  const users = rows.map((u) => ({
    id: u.id,
    username: u.username,
    role: u.role,
    isBanned: u.is_banned === 1,
    banReason: u.ban_reason,
    bannedAt: u.banned_at,
    lastIp: u.last_ip,
    createdAt: u.created_at,
    videoCount: u.video_count,
  }));

  return NextResponse.json({ users });
}
