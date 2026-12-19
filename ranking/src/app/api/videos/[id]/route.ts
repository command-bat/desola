import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { getClientIp, getVoterTokenFromRequest } from '@/lib/request';
import { hydrateVideos, RawVideoRow } from '@/lib/videos';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const videoId = Number(id);
    if (!Number.isInteger(videoId) || videoId <= 0) {
      return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });
    }

    const sql = await getDb();
    const rows = (await sql`
      SELECT
        v.id, v.title, v.description, v.video_url, v.thumbnail_url,
        v.uploader_id, u.username AS uploader_username,
        v.score, v.bom_count, v.medio_count, v.ruim_count, v.created_at
      FROM videos v
      JOIN users u ON u.id = v.uploader_id
      WHERE v.id = ${videoId}
      LIMIT 1
    `) as RawVideoRow[];

    if (!rows[0]) {
      return NextResponse.json({ error: 'Vídeo não encontrado.' }, { status: 404 });
    }

    const user = await getCurrentUser();
    const ip = getClientIp(req);
    const { token } = getVoterTokenFromRequest(req);
    const [video] = await hydrateVideos(
      sql,
      rows,
      user?.id ?? null,
      req.cookies.get('desola_voter_id')?.value ?? token,
      ip
    );

    return NextResponse.json({ video });
  } catch (err) {
    console.error('GET /api/videos/[id] error:', err);
    return NextResponse.json({ error: 'Erro ao carregar vídeo.' }, { status: 500 });
  }
}
