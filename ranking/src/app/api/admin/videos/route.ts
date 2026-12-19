import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { toPlayableMediaUrl } from '@/lib/blob';
import { requireAdmin } from '@/lib/admin-auth';
import { getMembersMap } from '@/lib/videos';

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  try {
    const sql = await getDb();
    const rows = (await sql`
      SELECT
        v.id, v.title, v.description, v.video_url, v.thumbnail_url,
        v.uploader_id, u.username AS uploader_username, u.is_banned AS uploader_is_banned,
        v.uploader_ip, v.score, v.bom_count, v.medio_count, v.ruim_count, v.created_at,
        v.deleted_at, du.username AS deleted_by_username
      FROM videos v
      JOIN users u ON u.id = v.uploader_id
      LEFT JOIN users du ON du.id = v.deleted_by
      ORDER BY (v.deleted_at IS NOT NULL) ASC, v.created_at DESC, v.id DESC
    `) as Array<{
      id: number;
      title: string;
      description: string | null;
      video_url: string;
      thumbnail_url: string | null;
      uploader_id: number;
      uploader_username: string;
      uploader_is_banned: boolean;
      uploader_ip: string | null;
      score: number;
      bom_count: number;
      medio_count: number;
      ruim_count: number;
      created_at: string | Date;
      deleted_at: string | Date | null;
      deleted_by_username: string | null;
    }>;

    const membersMap = await getMembersMap(
      sql,
      rows.map((r) => r.id)
    );

    const videos = rows.map((r) => ({
      id: Number(r.id),
      title: r.title,
      description: r.description,
      videoUrl: toPlayableMediaUrl(r.video_url) || r.video_url,
      thumbnailUrl: toPlayableMediaUrl(r.thumbnail_url ?? null),
      members: membersMap.get(r.id) || [],
      uploader: {
        id: Number(r.uploader_id),
        username: r.uploader_username,
        isBanned: Boolean(r.uploader_is_banned),
      },
      uploaderIp: r.uploader_ip,
      score: Number(r.score),
      bomCount: Number(r.bom_count),
      medioCount: Number(r.medio_count),
      ruimCount: Number(r.ruim_count),
      createdAt: new Date(r.created_at).toISOString(),
      deletedAt: r.deleted_at ? new Date(r.deleted_at).toISOString() : null,
      deletedByUsername: r.deleted_by_username ?? null,
    }));

    return NextResponse.json({ videos });
  } catch (err) {
    console.error('GET /api/admin/videos error:', err);
    return NextResponse.json({ error: 'Erro ao listar vídeos.' }, { status: 500 });
  }
}
