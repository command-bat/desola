import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { DESOLA_MEMBERS, VoteType } from '@/lib/constants';
import { computeDeviceFingerprint } from '@/lib/request';
import { getUserVotesMap } from '@/lib/videos';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const rawIds = searchParams.get('ids') || '';
    const includeStats = searchParams.get('includeStats') === '1';
    const includeMemberStats = searchParams.get('includeMemberStats') === '1';

    const ids = Array.from(
      new Set(
        rawIds
          .split(',')
          .map((s) => Number.parseInt(s.trim(), 10))
          .filter((n) => Number.isInteger(n) && n > 0)
      )
    ).slice(0, 60);

    const sql = await getDb();
    const user = await getCurrentUser();
    const voterToken = req.cookies.get('desola_voter_id')?.value ?? null;
    const deviceFingerprint = req.headers.get('x-desola-device')
      ? computeDeviceFingerprint(req)
      : null;

    const [scoreRowsRaw, votesMap, statsRowsRaw, topRowsRaw, memberRowsRaw] = await Promise.all([
      ids.length > 0
        ? sql`
            SELECT id, score, bom_count, medio_count, ruim_count
            FROM videos
            WHERE id = ANY(${ids}::int[]) AND deleted_at IS NULL
          `
        : Promise.resolve([]),
      ids.length > 0
        ? getUserVotesMap(sql, ids, user?.id ?? null, voterToken, deviceFingerprint)
        : Promise.resolve(new Map<number, VoteType>()),
      includeStats
        ? sql`
            SELECT
              COUNT(*)::int AS total_videos,
              COALESCE(SUM(bom_count + medio_count + ruim_count), 0)::int AS total_votes
            FROM videos
            WHERE deleted_at IS NULL
          `
        : Promise.resolve(null),
      includeStats
        ? sql`
            SELECT title FROM videos
            WHERE deleted_at IS NULL
            ORDER BY score DESC, bom_count DESC, created_at DESC, id DESC
            LIMIT 1
          `
        : Promise.resolve(null),
      includeMemberStats
        ? sql`
            SELECT
              vm.member_name AS member,
              COUNT(v.id)::int AS video_count,
              COALESCE(SUM(v.score), 0)::int AS total_score
            FROM video_members vm
            JOIN videos v ON v.id = vm.video_id
            WHERE v.deleted_at IS NULL
            GROUP BY vm.member_name
          `
        : Promise.resolve(null),
    ]);

    const scoreRows = scoreRowsRaw as Array<{
      id: number;
      score: number;
      bom_count: number;
      medio_count: number;
      ruim_count: number;
    }>;

    const scores: Record<
      number,
      {
        score: number;
        bomCount: number;
        medioCount: number;
        ruimCount: number;
        totalVotes: number;
        userVote: VoteType | null;
      }
    > = {};

    const foundSet = new Set<number>();
    for (const r of scoreRows) {
      const id = Number(r.id);
      foundSet.add(id);
      const bomCount = Number(r.bom_count);
      const medioCount = Number(r.medio_count);
      const ruimCount = Number(r.ruim_count);
      scores[id] = {
        score: Number(r.score),
        bomCount,
        medioCount,
        ruimCount,
        totalVotes: bomCount + medioCount + ruimCount,
        userVote: votesMap.get(id) ?? null,
      };
    }

    const deletedIds = ids.filter((id) => !foundSet.has(id));

    const statsRows = statsRowsRaw as Array<{ total_videos: number; total_votes: number }> | null;
    const topRows = topRowsRaw as Array<{ title: string }> | null;
    const memberRows = memberRowsRaw as Array<{
      member: string;
      video_count: number;
      total_score: number;
    }> | null;

    let memberStats: Array<{ member: string; videoCount: number; totalScore: number }> | undefined;
    if (memberRows) {
      const memberMap = new Map(memberRows.map((r) => [r.member, r]));
      memberStats = DESOLA_MEMBERS.map((member) => {
        const found = memberMap.get(member);
        return {
          member,
          videoCount: Number(found?.video_count ?? 0),
          totalScore: Number(found?.total_score ?? 0),
        };
      }).sort((a, b) => b.totalScore - a.totalScore || b.videoCount - a.videoCount);
    }

    return NextResponse.json(
      {
        scores,
        deletedIds,
        ...(statsRows && topRows
          ? {
              stats: {
                totalVideos: Number(statsRows[0]?.total_videos ?? 0),
                totalVotes: Number(statsRows[0]?.total_votes ?? 0),
                topVideoTitle: topRows[0]?.title ?? null,
              },
            }
          : {}),
        ...(memberStats ? { memberStats } : {}),
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch (err) {
    console.error('GET /api/videos/scores error:', err);
    return NextResponse.json({ error: 'Erro ao sincronizar placares.' }, { status: 500 });
  }
}
