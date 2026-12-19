import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { getClientIp, getVoterTokenFromRequest } from '@/lib/request';
import { DESOLA_MEMBERS } from '@/lib/constants';
import { hydrateVideos } from '@/lib/videos';

export async function GET(req: NextRequest) {
  try {
    const db = getDb();
    const user = await getCurrentUser();
    const ip = getClientIp(req);
    const { token: voterToken } = getVoterTokenFromRequest(req);

    const { searchParams } = new URL(req.url);
    const memberParam = searchParams.get('member') || 'all';

    let whereSql = '';
    const params: string[] = [];

    if (memberParam !== 'all' && (DESOLA_MEMBERS as readonly string[]).includes(memberParam)) {
      whereSql = `WHERE EXISTS (SELECT 1 FROM video_members vm WHERE vm.video_id = v.id AND vm.member_name = ?)`;
      params.push(memberParam);
    }

    const rows = db
      .prepare(
        `
        SELECT
          v.id, v.title, v.description, v.filename, v.thumbnail_filename,
          v.uploader_id, u.username AS uploader_username,
          v.score, v.bom_count, v.medio_count, v.ruim_count, v.created_at
        FROM videos v
        JOIN users u ON u.id = v.uploader_id
        ${whereSql}
        ORDER BY v.score DESC, v.bom_count DESC, v.created_at DESC
      `
      )
      .all(...params) as Array<{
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
    }>;

    const videos = hydrateVideos(
      db,
      rows,
      user?.id ?? null,
      req.cookies.get('desola_voter_id')?.value ?? voterToken,
      ip
    ).map((v, idx) => ({
      ...v,
      rank: idx + 1,
    }));

    const memberRows = db
      .prepare(
        `
        SELECT
          vm.member_name AS member,
          COUNT(v.id) AS video_count,
          COALESCE(SUM(v.score), 0) AS total_score
        FROM video_members vm
        JOIN videos v ON v.id = vm.video_id
        GROUP BY vm.member_name
      `
      )
      .all() as Array<{ member: string; video_count: number; total_score: number }>;

    const memberMap = new Map(memberRows.map((r) => [r.member, r]));
    const memberStats = DESOLA_MEMBERS.map((member) => {
      const found = memberMap.get(member);
      return {
        member,
        videoCount: found?.video_count ?? 0,
        totalScore: found?.total_score ?? 0,
      };
    }).sort((a, b) => b.totalScore - a.totalScore || b.videoCount - a.videoCount);

    return NextResponse.json({ videos, memberStats });
  } catch (err) {
    console.error('GET /api/ranking error:', err);
    return NextResponse.json({ error: 'Erro ao carregar ranking.' }, { status: 500 });
  }
}
