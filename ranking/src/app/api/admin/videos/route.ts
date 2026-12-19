import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireAdmin } from '@/lib/admin-auth';
import { getMembersMap } from '@/lib/videos';

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const db = getDb();
  const rows = db
    .prepare(
      `
      SELECT
        v.id, v.title, v.description, v.filename, v.thumbnail_filename,
        v.uploader_id, u.username AS uploader_username, u.is_banned AS uploader_is_banned,
        v.uploader_ip, v.score, v.bom_count, v.medio_count, v.ruim_count, v.created_at
      FROM videos v
      JOIN users u ON u.id = v.uploader_id
      ORDER BY v.created_at DESC, v.id DESC
    `
    )
    .all() as Array<{
    id: number;
    title: string;
    description: string | null;
    filename: string;
    thumbnail_filename: string | null;
    uploader_id: number;
    uploader_username: string;
    uploader_is_banned: number;
    uploader_ip: string | null;
    score: number;
    bom_count: number;
    medio_count: number;
    ruim_count: number;
    created_at: string;
  }>;

  const membersMap = getMembersMap(
    db,
    rows.map((r) => r.id)
  );

  const videos = rows.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    videoUrl: `/api/uploads/${encodeURIComponent(r.filename)}`,
    thumbnailUrl: r.thumbnail_filename ? `/api/uploads/${encodeURIComponent(r.thumbnail_filename)}` : null,
    members: membersMap.get(r.id) || [],
    uploader: {
      id: r.uploader_id,
      username: r.uploader_username,
      isBanned: r.uploader_is_banned === 1,
    },
    uploaderIp: r.uploader_ip,
    score: r.score,
    bomCount: r.bom_count,
    medioCount: r.medio_count,
    ruimCount: r.ruim_count,
    createdAt: r.created_at,
  }));

  return NextResponse.json({ videos });
}
