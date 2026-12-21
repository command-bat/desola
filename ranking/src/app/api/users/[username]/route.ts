import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { computeDeviceFingerprint } from '@/lib/request';
import { hydrateVideos, RawVideoRow } from '@/lib/videos';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ username: string }> }
) {
  try {
    const { username: rawParam } = await context.params;
    const usernameParam = decodeURIComponent(rawParam || '').trim();
    if (!usernameParam) {
      return NextResponse.json({ error: 'Usuário inválido.' }, { status: 400 });
    }

    const sql = await getDb();
    const currentUser = await getCurrentUser();
    const deviceFingerprint = req.headers.get('x-desola-device')
      ? computeDeviceFingerprint(req)
      : null;

    let userRows = (await sql`
      SELECT id, username, role, is_banned, created_at
      FROM users
      WHERE LOWER(username) = LOWER(${usernameParam})
      LIMIT 1
    `) as Array<{
      id: number;
      username: string;
      role: string;
      is_banned: boolean;
      created_at: string | Date;
    }>;

    if (!userRows[0] && /^\d+$/.test(usernameParam)) {
      userRows = (await sql`
        SELECT id, username, role, is_banned, created_at
        FROM users
        WHERE id = ${Number(usernameParam)}
        LIMIT 1
      `) as Array<{
        id: number;
        username: string;
        role: string;
        is_banned: boolean;
        created_at: string | Date;
      }>;
    }

    const profileUser = userRows[0];
    if (!profileUser) {
      return NextResponse.json({ error: 'Usuário não encontrado.' }, { status: 404 });
    }

    const { searchParams } = new URL(req.url);
    const sortParam = searchParams.get('sort') || 'newest';
    const rawPage = Number.parseInt(searchParams.get('page') || '1', 10);
    const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
    const rawLimit = Number.parseInt(searchParams.get('limit') || '9', 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 24) : 9;
    const offset = (page - 1) * limit;
    const includeStats = page === 1 && searchParams.get('includeStats') !== '0';

    const profileId = Number(profileUser.id);

    let orderClause = 'ORDER BY v.created_at DESC, v.id DESC';
    if (sortParam === 'oldest') {
      orderClause = 'ORDER BY v.created_at ASC, v.id ASC';
    } else if (sortParam === 'most_points') {
      orderClause = 'ORDER BY v.score DESC, v.bom_count DESC, v.created_at DESC, v.id DESC';
    } else if (sortParam === 'least_points') {
      orderClause = 'ORDER BY v.score ASC, v.ruim_count DESC, v.created_at DESC, v.id DESC';
    }

    const queryText = `
      SELECT
        v.id, v.title, v.description, v.video_url, v.thumbnail_url,
        v.uploader_id, u.username AS uploader_username,
        v.score, v.bom_count, v.medio_count, v.ruim_count, v.created_at
      FROM videos v
      JOIN users u ON u.id = v.uploader_id
      WHERE v.uploader_id = $1 AND v.deleted_at IS NULL
      ${orderClause}
      LIMIT $2 OFFSET $3
    `;

    const allRows = (await sql.query(queryText, [profileId, limit + 1, offset])) as RawVideoRow[];
    const hasMore = allRows.length > limit;
    const pageRows = hasMore ? allRows.slice(0, limit) : allRows;

    const [videos, statsRowsRaw] = await Promise.all([
      hydrateVideos(
        sql,
        pageRows,
        currentUser?.id ?? null,
        req.cookies.get('desola_voter_id')?.value ?? null,
        deviceFingerprint
      ),
      includeStats
        ? sql`
            SELECT
              COUNT(*)::int AS total_videos,
              COALESCE(SUM(score), 0)::int AS total_score,
              COALESCE(SUM(bom_count + medio_count + ruim_count), 0)::int AS total_votes,
              COALESCE(SUM(bom_count), 0)::int AS total_bom,
              COALESCE(SUM(medio_count), 0)::int AS total_medio,
              COALESCE(SUM(ruim_count), 0)::int AS total_ruim
            FROM videos
            WHERE uploader_id = ${profileId} AND deleted_at IS NULL
          `
        : Promise.resolve(null),
    ]);

    const statsRows = statsRowsRaw as Array<{
      total_videos: number;
      total_score: number;
      total_votes: number;
      total_bom: number;
      total_medio: number;
      total_ruim: number;
    }> | null;

    const agg = statsRows?.[0];

    return NextResponse.json({
      profile: {
        id: profileId,
        username: profileUser.username,
        role: profileUser.role,
        isBanned: Boolean(profileUser.is_banned),
        createdAt: new Date(profileUser.created_at).toISOString(),
        ...(agg
          ? {
              stats: {
                totalVideos: Number(agg.total_videos ?? 0),
                totalScore: Number(agg.total_score ?? 0),
                totalVotes: Number(agg.total_votes ?? 0),
                totalBom: Number(agg.total_bom ?? 0),
                totalMedio: Number(agg.total_medio ?? 0),
                totalRuim: Number(agg.total_ruim ?? 0),
              },
            }
          : {}),
      },
      videos,
      pagination: {
        page,
        limit,
        hasMore,
      },
    });
  } catch (err) {
    console.error('GET /api/users/[username] error:', err);
    return NextResponse.json({ error: 'Erro ao carregar perfil do usuário.' }, { status: 500 });
  }
}
