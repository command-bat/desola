import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import {
  computeDeviceFingerprint,
  getClientIp,
  getVoterTokenFromRequest,
  isIpBanned,
  setVoterCookie,
} from '@/lib/request';
import { getVotePoints, VoteType } from '@/lib/constants';
import { validateVoteType } from '@/lib/validation';

function voteDelta(type: VoteType, sign: 1 | -1) {
  return {
    bom: type === 'BOM' ? sign : 0,
    medio: type === 'MEDIO' ? sign : 0,
    ruim: type === 'RUIM' ? sign : 0,
  };
}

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

    const deviceFingerprint = computeDeviceFingerprint(
      req,
      typeof body?.deviceHash === 'string' ? body.deviceHash : null
    );

    const sql = await getDb();
    const videoRows = (await sql`
      SELECT id FROM videos WHERE id = ${videoId} AND deleted_at IS NULL LIMIT 1
    `) as Array<{ id: number }>;

    if (!videoRows[0]) {
      return NextResponse.json({ error: 'Vídeo não encontrado.' }, { status: 404 });
    }

    const { token: voterToken, isNew } = getVoterTokenFromRequest(req);
    const nextVoteType = voteCheck.value;
    const nextPoints = getVotePoints(nextVoteType, Boolean(user));

    let existingVote: {
      id: number;
      vote_type: VoteType;
      points: number;
      fromAnonUpgrade: boolean;
    } | null = null;

    if (user) {
      const userRows = (await sql`
        SELECT id, vote_type, points FROM votes
        WHERE video_id = ${videoId} AND user_id = ${user.id}
        LIMIT 1
      `) as Array<{ id: number; vote_type: VoteType; points: number }>;

      if (userRows[0]) {
        existingVote = { ...userRows[0], fromAnonUpgrade: false };
      } else {
        const anonRows = (await sql`
          SELECT id, vote_type, points FROM votes
          WHERE video_id = ${videoId}
            AND user_id IS NULL
            AND (
              device_fingerprint = ${deviceFingerprint}
              ${!isNew ? sql`OR voter_token = ${voterToken}` : sql``}
            )
          LIMIT 1
        `) as Array<{ id: number; vote_type: VoteType; points: number }>;

        if (anonRows[0]) {
          existingVote = { ...anonRows[0], fromAnonUpgrade: true };
        }
      }
    } else {
      const anonRows = (await sql`
        SELECT id, vote_type, points FROM votes
        WHERE video_id = ${videoId}
          AND user_id IS NULL
          AND (
            device_fingerprint = ${deviceFingerprint}
            ${!isNew ? sql`OR voter_token = ${voterToken}` : sql``}
          )
        LIMIT 1
      `) as Array<{ id: number; vote_type: VoteType; points: number }>;

      if (anonRows[0]) {
        existingVote = { ...anonRows[0], fromAnonUpgrade: false };
      }
    }

    let updated: { score: number; bom_count: number; medio_count: number; ruim_count: number };
    let resultUserVote: VoteType | null = nextVoteType;
    let deltaTotalVotes = 0;

    if (!existingVote) {
      // Novo voto
      const inc = voteDelta(nextVoteType, 1);
      const [, updatedRows] = (await sql.transaction([
        sql`
          INSERT INTO votes (video_id, user_id, voter_token, ip_address, device_fingerprint, vote_type, points)
          VALUES (${videoId}, ${user?.id ?? null}, ${voterToken}, ${ip}, ${deviceFingerprint}, ${nextVoteType}, ${nextPoints})
        `,
        sql`
          UPDATE videos
          SET score = score + ${nextPoints},
              bom_count = bom_count + ${inc.bom},
              medio_count = medio_count + ${inc.medio},
              ruim_count = ruim_count + ${inc.ruim}
          WHERE id = ${videoId}
          RETURNING score, bom_count, medio_count, ruim_count
        `,
      ])) as [unknown, Array<typeof updated>];

      updated = updatedRows[0];
      resultUserVote = nextVoteType;
      deltaTotalVotes = 1;
    } else if (existingVote.vote_type === nextVoteType && !existingVote.fromAnonUpgrade) {
      // Clicou na mesma opção -> remover voto
      const dec = voteDelta(existingVote.vote_type, -1);
      const scoreDelta = -Number(existingVote.points);

      const [, updatedRows] = (await sql.transaction([
        sql`DELETE FROM votes WHERE id = ${existingVote.id}`,
        sql`
          UPDATE videos
          SET score = score + ${scoreDelta},
              bom_count = GREATEST(bom_count + ${dec.bom}, 0),
              medio_count = GREATEST(medio_count + ${dec.medio}, 0),
              ruim_count = GREATEST(ruim_count + ${dec.ruim}, 0)
          WHERE id = ${videoId}
          RETURNING score, bom_count, medio_count, ruim_count
        `,
      ])) as [unknown, Array<typeof updated>];

      updated = updatedRows[0];
      resultUserVote = null;
      deltaTotalVotes = -1;
    } else {
      // Troca de opção ou upgrade de voto de visitante para usuário logado
      const prevDec = voteDelta(existingVote.vote_type, -1);
      const nextInc = voteDelta(nextVoteType, 1);
      const scoreDelta = nextPoints - Number(existingVote.points);

      const bomDelta = prevDec.bom + nextInc.bom;
      const medioDelta = prevDec.medio + nextInc.medio;
      const ruimDelta = prevDec.ruim + nextInc.ruim;

      const [, updatedRows] = (await sql.transaction([
        sql`
          UPDATE votes
          SET user_id = ${user?.id ?? null},
              voter_token = ${voterToken},
              ip_address = ${ip},
              device_fingerprint = ${deviceFingerprint},
              vote_type = ${nextVoteType},
              points = ${nextPoints},
              created_at = NOW()
          WHERE id = ${existingVote.id}
        `,
        sql`
          UPDATE videos
          SET score = score + ${scoreDelta},
              bom_count = GREATEST(bom_count + ${bomDelta}, 0),
              medio_count = GREATEST(medio_count + ${medioDelta}, 0),
              ruim_count = GREATEST(ruim_count + ${ruimDelta}, 0)
          WHERE id = ${videoId}
          RETURNING score, bom_count, medio_count, ruim_count
        `,
      ])) as [unknown, Array<typeof updated>];

      updated = updatedRows[0];
      resultUserVote = nextVoteType;
      deltaTotalVotes = 0;
    }

    const response = NextResponse.json({
      score: Number(updated.score),
      bomCount: Number(updated.bom_count),
      medioCount: Number(updated.medio_count),
      ruimCount: Number(updated.ruim_count),
      totalVotes:
        Number(updated.bom_count) + Number(updated.medio_count) + Number(updated.ruim_count),
      userVote: resultUserVote,
      deltaTotalVotes,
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
