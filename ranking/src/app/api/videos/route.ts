import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { put } from '@vercel/blob';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { getBlobAccess, toPlayableMediaUrl } from '@/lib/blob';
import { computeDeviceFingerprint, getClientIp, getVoterTokenFromRequest, isIpBanned } from '@/lib/request';
import { hydrateVideos, RawVideoRow } from '@/lib/videos';
import {
  ALLOWED_THUMB_EXTENSIONS,
  ALLOWED_VIDEO_EXTENSIONS,
  DESOLA_MEMBERS,
  MAX_THUMB_SIZE_BYTES,
} from '@/lib/constants';
import { validateDescription, validateMembers, validateTitle } from '@/lib/validation';

function isValidMediaUrl(url: string): boolean {
  if (url.startsWith('/api/uploads/') || url.startsWith('/videos/')) {
    return true;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export async function GET(req: NextRequest) {
  try {
    const sql = await getDb();
    const user = await getCurrentUser();
    const deviceFingerprint = req.headers.get('x-desola-device')
      ? computeDeviceFingerprint(req)
      : null;

    const { searchParams } = new URL(req.url);
    const sortParam = searchParams.get('sort') || 'newest';
    const memberParam = searchParams.get('member') || 'all';
    const qParam = (searchParams.get('q') || '').trim();

    const rawPage = Number.parseInt(searchParams.get('page') || '1', 10);
    const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
    const rawLimit = Number.parseInt(searchParams.get('limit') || '9', 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 24) : 9;
    const offset = (page - 1) * limit;
    const includeStats = page === 1 && searchParams.get('includeStats') !== '0';

    const whereClauses: string[] = ['v.deleted_at IS NULL'];
    const params: Array<string | number> = [];

    if (memberParam && memberParam !== 'all') {
      if ((DESOLA_MEMBERS as readonly string[]).includes(memberParam)) {
        params.push(memberParam);
        whereClauses.push(
          `EXISTS (SELECT 1 FROM video_members vm WHERE vm.video_id = v.id AND vm.member_name = $${params.length})`
        );
      }
    }

    if (qParam) {
      params.push(`%${qParam}%`);
      const pIdx = params.length;
      whereClauses.push(
        `(v.title ILIKE $${pIdx} OR COALESCE(v.description, '') ILIKE $${pIdx} OR u.username ILIKE $${pIdx})`
      );
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    let orderSql = 'ORDER BY v.created_at DESC, v.id DESC';
    if (sortParam === 'oldest') {
      orderSql = 'ORDER BY v.created_at ASC, v.id ASC';
    } else if (sortParam === 'most_points') {
      orderSql = 'ORDER BY v.score DESC, v.bom_count DESC, v.created_at DESC, v.id DESC';
    } else if (sortParam === 'least_points') {
      orderSql = 'ORDER BY v.score ASC, v.ruim_count DESC, v.created_at DESC, v.id DESC';
    }

    params.push(limit + 1);
    const limitIdx = params.length;
    params.push(offset);
    const offsetIdx = params.length;

    const queryText = `
      SELECT
        v.id, v.title, v.description, v.video_url, v.thumbnail_url,
        v.uploader_id, u.username AS uploader_username,
        v.score, v.bom_count, v.medio_count, v.ruim_count, v.created_at
      FROM videos v
      JOIN users u ON u.id = v.uploader_id
      ${whereSql}
      ${orderSql}
      LIMIT $${limitIdx} OFFSET $${offsetIdx}
    `;

    const allRows = (await sql.query(queryText, params)) as RawVideoRow[];
    const hasMore = allRows.length > limit;
    const pageRows = hasMore ? allRows.slice(0, limit) : allRows;

    const [videos, statsRowsRaw, topRowsRaw] = await Promise.all([
      hydrateVideos(
        sql,
        pageRows,
        user?.id ?? null,
        req.cookies.get('desola_voter_id')?.value ?? null,
        deviceFingerprint
      ),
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
    ]);

    const statsRows = statsRowsRaw as Array<{ total_videos: number; total_votes: number }> | null;
    const topRows = topRowsRaw as Array<{ title: string }> | null;

    return NextResponse.json({
      videos,
      pagination: {
        page,
        limit,
        hasMore,
      },
      ...(includeStats && statsRows && topRows
        ? {
            stats: {
              totalVideos: statsRows[0]?.total_videos ?? 0,
              totalVotes: statsRows[0]?.total_votes ?? 0,
              topVideoTitle: topRows[0]?.title ?? null,
            },
          }
        : {}),
    });
  } catch (err) {
    console.error('GET /api/videos error:', err);
    return NextResponse.json({ error: 'Erro ao carregar vídeos.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Faça login para enviar um vídeo.' }, { status: 401 });
    }
    if (user.isBanned) {
      return NextResponse.json({ error: 'Sua conta está banida.' }, { status: 403 });
    }

    const ip = getClientIp(req);
    if (user.role !== 'ADMIN') {
      const ipCheck = await isIpBanned(ip);
      if (ipCheck.banned) {
        return NextResponse.json(
          {
            error: ipCheck.reason
              ? `Seu IP está banido: ${ipCheck.reason}`
              : 'Seu IP está banido e não pode enviar vídeos.',
          },
          { status: 403 }
        );
      }
    }

    const contentType = req.headers.get('content-type') || '';

    let titleRaw: unknown;
    let descRaw: unknown;
    let membersRaw: unknown;
    let videoUrl = '';
    let thumbnailUrl: string | null = null;
    let mimeType = 'video/mp4';
    let fileSize = 0;

    if (contentType.includes('application/json')) {
      const body = await req.json();
      titleRaw = body?.title;
      descRaw = body?.description;
      membersRaw = body?.members;
      videoUrl = typeof body?.videoUrl === 'string' ? body.videoUrl.trim() : '';
      thumbnailUrl =
        typeof body?.thumbnailUrl === 'string' && isValidMediaUrl(body.thumbnailUrl.trim())
          ? body.thumbnailUrl.trim()
          : null;
      mimeType = typeof body?.mimeType === 'string' && body.mimeType ? body.mimeType : 'video/mp4';
      fileSize = Number(body?.fileSize) || 0;

      if (!videoUrl || !isValidMediaUrl(videoUrl)) {
        return NextResponse.json({ error: 'URL do vídeo inválida.' }, { status: 400 });
      }
    } else {
      const formData = await req.formData();
      titleRaw = formData.get('title');
      descRaw = formData.get('description');
      const membersFieldAll = formData.getAll('members');
      membersRaw = membersFieldAll.length > 1 ? membersFieldAll : formData.get('members');

      const videoFile = formData.get('video');
      if (!(videoFile instanceof File) || videoFile.size === 0) {
        return NextResponse.json({ error: 'Selecione um arquivo de vídeo.' }, { status: 400 });
      }

      const maxVideoMb = Number(process.env.MAX_VIDEO_SIZE_MB) || 150;
      const maxVideoBytes = maxVideoMb * 1024 * 1024;
      if (videoFile.size > maxVideoBytes) {
        return NextResponse.json(
          { error: `O vídeo excede o limite máximo de ${maxVideoMb} MB.` },
          { status: 400 }
        );
      }

      const originalExt = path.extname(videoFile.name).toLowerCase() || '.mp4';
      if (!(ALLOWED_VIDEO_EXTENSIONS as readonly string[]).includes(originalExt)) {
        return NextResponse.json(
          { error: 'Formato inválido. Use MP4, WebM, MOV, M4V ou OGG.' },
          { status: 400 }
        );
      }

      mimeType = videoFile.type || 'video/mp4';
      fileSize = videoFile.size;

      if (process.env.BLOB_READ_WRITE_TOKEN) {
        const blobAccess = getBlobAccess();
        const blob = await put(`videos/${randomUUID()}${originalExt}`, videoFile, {
          access: blobAccess,
          contentType: mimeType,
        });
        videoUrl = blob.url;

        const thumbFile = formData.get('thumbnail');
        if (thumbFile instanceof File && thumbFile.size > 0 && thumbFile.size <= MAX_THUMB_SIZE_BYTES) {
          const thumbExt = path.extname(thumbFile.name).toLowerCase() || '.jpg';
          if ((ALLOWED_THUMB_EXTENSIONS as readonly string[]).includes(thumbExt)) {
            const thumbBlob = await put(`thumbs/${randomUUID()}${thumbExt}`, thumbFile, {
              access: blobAccess,
              contentType: thumbFile.type || 'image/jpeg',
            });
            thumbnailUrl = thumbBlob.url;
          }
        }
      } else if (process.env.VERCEL) {
        return NextResponse.json(
          {
            error:
              'Armazenamento Vercel Blob não configurado. Adicione BLOB_READ_WRITE_TOKEN nas variáveis de ambiente da Vercel.',
          },
          { status: 500 }
        );
      } else {
        const uploadsDir = path.resolve(process.cwd(), process.env.UPLOADS_DIR || './data/uploads');
        await fs.mkdir(uploadsDir, { recursive: true });
        const storedVideoName = `${randomUUID()}${originalExt}`;
        const videoBuffer = Buffer.from(await videoFile.arrayBuffer());
        await fs.writeFile(path.join(uploadsDir, storedVideoName), videoBuffer);
        videoUrl = `/api/uploads/${encodeURIComponent(storedVideoName)}`;

        const thumbFile = formData.get('thumbnail');
        if (thumbFile instanceof File && thumbFile.size > 0 && thumbFile.size <= MAX_THUMB_SIZE_BYTES) {
          const thumbExt = path.extname(thumbFile.name).toLowerCase() || '.jpg';
          if ((ALLOWED_THUMB_EXTENSIONS as readonly string[]).includes(thumbExt)) {
            const storedThumbName = `${randomUUID()}${thumbExt}`;
            const thumbBuffer = Buffer.from(await thumbFile.arrayBuffer());
            await fs.writeFile(path.join(uploadsDir, storedThumbName), thumbBuffer);
            thumbnailUrl = `/api/uploads/${encodeURIComponent(storedThumbName)}`;
          }
        }
      }
    }

    const titleCheck = validateTitle(titleRaw);
    if (!titleCheck.ok) {
      return NextResponse.json({ error: titleCheck.error }, { status: 400 });
    }

    const descCheck = validateDescription(descRaw);
    if (!descCheck.ok) {
      return NextResponse.json({ error: descCheck.error }, { status: 400 });
    }

    const membersCheck = validateMembers(membersRaw);
    if (!membersCheck.ok) {
      return NextResponse.json({ error: membersCheck.error }, { status: 400 });
    }

    const sql = await getDb();
    const nowIso = new Date().toISOString();

    const insertedVideos = (await sql`
      INSERT INTO videos (
        title, description, video_url, thumbnail_url,
        mime_type, file_size, uploader_id, uploader_ip, created_at
      ) VALUES (
        ${titleCheck.value}, ${descCheck.value}, ${videoUrl}, ${thumbnailUrl},
        ${mimeType}, ${fileSize}, ${user.id}, ${ip}, ${nowIso}
      )
      RETURNING id
    `) as Array<{ id: number }>;

    const newVideoId = Number(insertedVideos[0].id);

    for (const m of membersCheck.value) {
      await sql`
        INSERT INTO video_members (video_id, member_name)
        VALUES (${newVideoId}, ${m})
        ON CONFLICT DO NOTHING
      `;
    }

    return NextResponse.json(
      {
        video: {
          id: newVideoId,
          title: titleCheck.value,
          description: descCheck.value,
          videoUrl: toPlayableMediaUrl(videoUrl) || videoUrl,
          thumbnailUrl: toPlayableMediaUrl(thumbnailUrl),
          members: membersCheck.value,
          uploader: { id: user.id, username: user.username },
          score: 0,
          bomCount: 0,
          medioCount: 0,
          ruimCount: 0,
          totalVotes: 0,
          userVote: null,
          createdAt: nowIso,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('POST /api/videos error:', err);
    return NextResponse.json({ error: 'Erro ao fazer upload do vídeo.' }, { status: 500 });
  }
}
