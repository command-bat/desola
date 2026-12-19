import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import {
  getClientIp,
  getVoterTokenFromRequest,
  isIpBanned,
  setVoterCookie,
} from '@/lib/request';
import { VOTE_POINTS } from '@/lib/constants';
import { validateVoteType } from '@/lib/validation';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const videoId = Number(id);
    if (!Number.isInteger(videoId) || videoId <= 0) {
      return NextResponse.json({ error: 'Vídeo inválido.' }, { status: 400 });
    }

    const user = await getCurrentUser();
    const ip = getClientIp(req);

    if (user?.isBanned) {
      return NextResponse.json({ error: 'Sua conta está banida.' }, { status: 403 });
    }

    if (user?.role !== 'ADMIN') {
      const ipCheck = isIpBanned(ip);
      if (ipCheck.banned) {
        return NextResponse.json(
          {
            error: ipCheck.reason
              ? `Seu IP foi banido: ${ipCheck.reason}`
              : 'Seu IP está banido e não pode votar.',
          },
          { status: 403 }
        );
      }
    }

    const body = await req.json();
    const voteCheck = validateVoteType(body?.voteType);
    if (!voteCheck.ok) {
      return NextResponse.json({ error: voteCheck.error }, { status: 400 });
    }

    const db = getDb();
    const videoExists = db
      .prepare('SELECT id FROM videos WHERE id = ?')
      .get(videoId) as { id: number } | undefined;

    if (!videoExists) {
      return NextResponse.json({ error: 'Vídeo não encontrado.' }, { status: 404 });
    }

    const { token: voterToken, isNew } = getVoterTokenFromRequest(req);

    let existingVote: { id: number; vote_type: string } | undefined;
    if (user) {
      existingVote = db
        .prepare(
          `SELECT id, vote_type FROM votes
           WHERE video_id = ? AND (user_id = ? OR voter_token = ?)
           LIMIT 1`
        )
        .get(videoId, user.id, voterToken) as
        | { id: number; vote_type: string }
        | undefined;
    } else {
      existingVote = db
        .prepare(
          `SELECT id, vote_type FROM votes
           WHERE video_id = ? AND (voter_token = ? OR (user_id IS NULL AND ip_address = ?))
           LIMIT 1`
        )
        .get(videoId, voterToken, ip) as
        | { id: number; vote_type: string }
        | undefined;
    }

    if (existingVote) {
      const res = NextResponse.json(
        {
          error: 'Você já votou neste vídeo!',
          userVote: existingVote.vote_type,
        },
        { status: 409 }
      );
      if (isNew) setVoterCookie(res, voterToken);
      return res;
    }

    const voteType = voteCheck.value;
    const points = VOTE_POINTS[voteType];

    const bomInc = voteType === 'BOM' ? 1 : 0;
    const medioInc = voteType === 'MEDIO' ? 1 : 0;
    const ruimInc = voteType === 'RUIM' ? 1 : 0;

    db.exec('BEGIN');
    try {
      db.prepare(
        `INSERT INTO votes (video_id, user_id, voter_token, ip_address, vote_type, points)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(videoId, user?.id ?? null, voterToken, ip, voteType, points);

      db.prepare(
        `UPDATE videos
         SET score = score + ?,
             bom_count = bom_count + ?,
             medio_count = medio_count + ?,
             ruim_count = ruim_count + ?
         WHERE id = ?`
      ).run(points, bomInc, medioInc, ruimInc, videoId);

      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    const updated = db
      .prepare('SELECT score, bom_count, medio_count, ruim_count FROM videos WHERE id = ?')
      .get(videoId) as {
      score: number;
      bom_count: number;
      medio_count: number;
      ruim_count: number;
    };

    const response = NextResponse.json({
      score: updated.score,
      bomCount: updated.bom_count,
      medioCount: updated.medio_count,
      ruimCount: updated.ruim_count,
      totalVotes: updated.bom_count + updated.medio_count + updated.ruim_count,
      userVote: voteType,
    });

    if (isNew) {
      setVoterCookie(response, voterToken);
    }
    return response;
  } catch (err) {
    console.error('POST /api/videos/[id]/vote error:', err);
    return NextResponse.json({ error: 'Erro ao registrar voto.' }, { status: 500 });
  }
}
