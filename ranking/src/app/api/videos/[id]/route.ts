import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { getClientIp, getVoterTokenFromRequest } from '@/lib/request';
import { hydrateVideos } from '@/lib/videos';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const videoId = Number(id);
  if (!Number.isInteger(videoId) || videoId <= 0) {
    return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });
  }

  const db = getDb();
  const row = db
    .prepare(
      `
      SELECT
        v.id, v.title, v.description, v.filename, v.thumbnail_filename,
        v.uploader_id, u.username AS uploader_username,
        v.score, v.bom_count, v.medio_count, v.ruim_count, v.created_at
      FROM videos v
      JOIN users u ON u.id = v.uploader_id
      WHERE v.id = ?
    `
    )
    .get(videoId) as
    | {
        id: number;
        title: string;
        description: string | null;
        filename: string;
        thumbnail_filename: string | null;
        uploader_id: number;
        uploader_username: string;
        score: number;
        bom_count: number;
        medio_count: number;
        ruim_count: number;
        created_at: string;
      }
    | undefined;

  if (!row) {
    return NextResponse.json({ error: 'Vídeo não encontrado.' }, { status: 404 });
  }

  const user = await getCurrentUser();
  const ip = getClientIp(req);
  const { token } = getVoterTokenFromRequest(req);
  const [video] = hydrateVideos(
    db,
    [row],
    user?.id ?? null,
    req.cookies.get('desola_voter_id')?.value ?? token,
    ip
  );

  return NextResponse.json({ video });
}
