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
      const ipCheck = await isIpBanned(ip);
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

    const sql = await getDb();
    const videoRows = (await sql`
      SELECT id FROM videos WHERE id = ${videoId} LIMIT 1
    `) as Array<{ id: number }>;

    if (!videoRows[0]) {
      return NextResponse.json({ error: 'Vídeo não encontrado.' }, { status: 404 });
    }

    const { token: voterToken, isNew } = getVoterTokenFromRequest(req);

    let existingRows: Array<{ id: number; vote_type: string }> = [];
    if (user) {
      existingRows = (await sql`
        SELECT id, vote_type FROM votes
        WHERE video_id = ${videoId} AND (user_id = ${user.id} OR voter_token = ${voterToken})
        LIMIT 1
      `) as Array<{ id: number; vote_type: string }>;
    } else {
      existingRows = (await sql`
        SELECT id, vote_type FROM votes
        WHERE video_id = ${videoId}
          AND (voter_token = ${voterToken} OR (user_id IS NULL AND ip_address = ${ip}))
        LIMIT 1
      `) as Array<{ id: number; vote_type: string }>;
    }

    const existingVote = existingRows[0];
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

    const [, updatedRows] = (await sql.transaction([
      sql`
        INSERT INTO votes (video_id, user_id, voter_token, ip_address, vote_type, points)
        VALUES (${videoId}, ${user?.id ?? null}, ${voterToken}, ${ip}, ${voteType}, ${points})
      `,
      sql`
        UPDATE videos
        SET score = score + ${points},
            bom_count = bom_count + ${bomInc},
            medio_count = medio_count + ${medioInc},
            ruim_count = ruim_count + ${ruimInc}
        WHERE id = ${videoId}
        RETURNING score, bom_count, medio_count, ruim_count
      `,
    ])) as [unknown, Array<{ score: number; bom_count: number; medio_count: number; ruim_count: number }>];

    const updated = updatedRows[0];

    const response = NextResponse.json({
      score: Number(updated.score),
      bomCount: Number(updated.bom_count),
      medioCount: Number(updated.medio_count),
      ruimCount: Number(updated.ruim_count),
      totalVotes:
        Number(updated.bom_count) + Number(updated.medio_count) + Number(updated.ruim_count),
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
