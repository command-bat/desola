import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { getClientIp, getVoterTokenFromRequest } from '@/lib/request';
import { DESOLA_MEMBERS } from '@/lib/constants';
import { hydrateVideos, RawVideoRow } from '@/lib/videos';

export async function GET(req: NextRequest) {
  try {
    const sql = await getDb();
    const user = await getCurrentUser();
    const ip = getClientIp(req);
    const { token: voterToken } = getVoterTokenFromRequest(req);

    const { searchParams } = new URL(req.url);
    const memberParam = searchParams.get('member') || 'all';

    let rows: RawVideoRow[] = [];
    if (memberParam !== 'all' && (DESOLA_MEMBERS as readonly string[]).includes(memberParam)) {
      rows = (await sql`
        SELECT
          v.id, v.title, v.description, v.video_url, v.thumbnail_url,
          v.uploader_id, u.username AS uploader_username,
          v.score, v.bom_count, v.medio_count, v.ruim_count, v.created_at
        FROM videos v
        JOIN users u ON u.id = v.uploader_id
        WHERE EXISTS (
          SELECT 1 FROM video_members vm WHERE vm.video_id = v.id AND vm.member_name = ${memberParam}
        )
        ORDER BY v.score DESC, v.bom_count DESC, v.created_at DESC
      `) as RawVideoRow[];
    } else {
      rows = (await sql`
        SELECT
          v.id, v.title, v.description, v.video_url, v.thumbnail_url,
          v.uploader_id, u.username AS uploader_username,
          v.score, v.bom_count, v.medio_count, v.ruim_count, v.created_at
        FROM videos v
        JOIN users u ON u.id = v.uploader_id
        ORDER BY v.score DESC, v.bom_count DESC, v.created_at DESC
      `) as RawVideoRow[];
    }

    const videos = (
      await hydrateVideos(
        sql,
        rows,
        user?.id ?? null,
        req.cookies.get('desola_voter_id')?.value ?? voterToken,
        ip
      )
    ).map((v, idx) => ({
      ...v,
      rank: idx + 1,
    }));

    const memberRows = (await sql`
      SELECT
        vm.member_name AS member,
        COUNT(v.id)::int AS video_count,
        COALESCE(SUM(v.score), 0)::int AS total_score
      FROM video_members vm
      JOIN videos v ON v.id = vm.video_id
      GROUP BY vm.member_name
    `) as Array<{ member: string; video_count: number; total_score: number }>;

    const memberMap = new Map(memberRows.map((r) => [r.member, r]));
    const memberStats = DESOLA_MEMBERS.map((member) => {
      const found = memberMap.get(member);
      return {
        member,
        videoCount: Number(found?.video_count ?? 0),
        totalScore: Number(found?.total_score ?? 0),
      };
    }).sort((a, b) => b.totalScore - a.totalScore || b.videoCount - a.videoCount);

    return NextResponse.json({ videos, memberStats });
  } catch (err) {
    console.error('GET /api/ranking error:', err);
    return NextResponse.json({ error: 'Erro ao carregar ranking.' }, { status: 500 });
  }
}
