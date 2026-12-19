import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { computeDeviceFingerprint } from '@/lib/request';
import { DESOLA_MEMBERS } from '@/lib/constants';
import { hydrateVideos, RawVideoRow } from '@/lib/videos';

export async function GET(req: NextRequest) {
  try {
    const sql = await getDb();
    const user = await getCurrentUser();
    const deviceFingerprint = req.headers.get('x-desola-device')
      ? computeDeviceFingerprint(req)
      : null;

    const { searchParams } = new URL(req.url);
    const memberParam = searchParams.get('member') || 'all';
    const rawPage = Number.parseInt(searchParams.get('page') || '1', 10);
    const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
    const rawLimit = Number.parseInt(searchParams.get('limit') || '12', 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 50) : 12;
    const offset = (page - 1) * limit;
    const includeMemberStats =
      page === 1 && searchParams.get('includeMemberStats') !== '0';

    const hasMemberFilter =
      memberParam !== 'all' && (DESOLA_MEMBERS as readonly string[]).includes(memberParam);

    const [countRowsRaw, rowsRaw, memberRowsRaw] = await Promise.all([
      hasMemberFilter
        ? sql`
            SELECT COUNT(*)::int AS total
            FROM videos v
            WHERE v.deleted_at IS NULL
              AND EXISTS (
                SELECT 1 FROM video_members vm WHERE vm.video_id = v.id AND vm.member_name = ${memberParam}
              )
          `
        : sql`SELECT COUNT(*)::int AS total FROM videos WHERE deleted_at IS NULL`,
      hasMemberFilter
        ? sql`
            SELECT
              v.id, v.title, v.description, v.video_url, v.thumbnail_url,
              v.uploader_id, u.username AS uploader_username,
              v.score, v.bom_count, v.medio_count, v.ruim_count, v.created_at
            FROM videos v
            JOIN users u ON u.id = v.uploader_id
            WHERE v.deleted_at IS NULL
              AND EXISTS (
                SELECT 1 FROM video_members vm WHERE vm.video_id = v.id AND vm.member_name = ${memberParam}
              )
            ORDER BY v.score DESC, v.bom_count DESC, v.created_at DESC, v.id DESC
            LIMIT ${limit} OFFSET ${offset}
          `
        : sql`
            SELECT
              v.id, v.title, v.description, v.video_url, v.thumbnail_url,
              v.uploader_id, u.username AS uploader_username,
              v.score, v.bom_count, v.medio_count, v.ruim_count, v.created_at
            FROM videos v
            JOIN users u ON u.id = v.uploader_id
            WHERE v.deleted_at IS NULL
            ORDER BY v.score DESC, v.bom_count DESC, v.created_at DESC, v.id DESC
            LIMIT ${limit} OFFSET ${offset}
          `,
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

    const countRows = countRowsRaw as Array<{ total: number }>;
    const rows = rowsRaw as RawVideoRow[];
    const memberRows = memberRowsRaw as Array<{
      member: string;
      video_count: number;
      total_score: number;
    }> | null;

    const total = Number(countRows[0]?.total ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / limit));

    const videos = (
      await hydrateVideos(
        sql,
        rows,
        user?.id ?? null,
        req.cookies.get('desola_voter_id')?.value ?? null,
        deviceFingerprint
      )
    ).map((v, idx) => ({
      ...v,
      rank: offset + idx + 1,
    }));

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

    return NextResponse.json({
      videos,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
      ...(memberStats ? { memberStats } : {}),
    });
  } catch (err) {
    console.error('GET /api/ranking error:', err);
    return NextResponse.json({ error: 'Erro ao carregar ranking.' }, { status: 500 });
  }
}
