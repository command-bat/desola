import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { VoteType } from '@/lib/constants';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Faça login para visualizar quem votou.' },
        { status: 401 }
      );
    }
    if (user.isBanned) {
      return NextResponse.json({ error: 'Sua conta está banida.' }, { status: 403 });
    }

    const { id } = await context.params;
    const videoId = Number(id);
    if (!Number.isInteger(videoId) || videoId <= 0) {
      return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });
    }

    const sql = await getDb();
    const videoRows = (await sql`
      SELECT id, title, uploader_id, score, bom_count, medio_count, ruim_count, deleted_at
      FROM videos
      WHERE id = ${videoId}
      LIMIT 1
    `) as Array<{
      id: number;
      title: string;
      uploader_id: number;
      score: number;
      bom_count: number;
      medio_count: number;
      ruim_count: number;
      deleted_at: string | Date | null;
    }>;

    const video = videoRows[0];
    if (!video) {
      return NextResponse.json({ error: 'Vídeo não encontrado.' }, { status: 404 });
    }

    const isAdmin = user.role === 'ADMIN';
    const isOwner = Number(video.uploader_id) === user.id;

    if (!isAdmin && !isOwner) {
      return NextResponse.json(
        { error: 'Apenas quem enviou o clipe ou administradores podem ver quem votou.' },
        { status: 403 }
      );
    }

    if (video.deleted_at && !isAdmin) {
      return NextResponse.json({ error: 'Vídeo não encontrado.' }, { status: 404 });
    }

    const voteRows = (await sql`
      SELECT vt.id, vt.user_id, u.username, vt.vote_type, vt.points, vt.ip_address, vt.created_at
      FROM votes vt
      LEFT JOIN users u ON u.id = vt.user_id
      WHERE vt.video_id = ${videoId}
      ORDER BY vt.created_at DESC, vt.id DESC
    `) as Array<{
      id: number;
      user_id: number | null;
      username: string | null;
      vote_type: VoteType;
      points: number;
      ip_address: string;
      created_at: string | Date;
    }>;

    let authenticatedCount = 0;
    let guestCount = 0;

    const votes = voteRows.map((vt) => {
      const isGuest = vt.user_id === null;
      if (isGuest) guestCount++;
      else authenticatedCount++;

      return {
        id: Number(vt.id),
        isGuest,
        username: vt.username ?? null,
        voteType: vt.vote_type,
        points: Number(vt.points),
        createdAt: new Date(vt.created_at).toISOString(),
        ...(isAdmin ? { ipAddress: vt.ip_address } : {}),
      };
    });

    return NextResponse.json({
      video: {
        id: Number(video.id),
        title: video.title,
      },
      summary: {
        total: votes.length,
        score: Number(video.score),
        bomCount: Number(video.bom_count),
        medioCount: Number(video.medio_count),
        ruimCount: Number(video.ruim_count),
        authenticatedCount,
        guestCount,
      },
      votes,
    });
  } catch (err) {
    console.error('GET /api/videos/[id]/votes error:', err);
    return NextResponse.json({ error: 'Erro ao carregar votos.' }, { status: 500 });
  }
}
