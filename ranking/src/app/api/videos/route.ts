import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getDb, UPLOADS_DIR } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { getClientIp, getVoterTokenFromRequest, isIpBanned } from '@/lib/request';
import { hydrateVideos } from '@/lib/videos';
import {
  ALLOWED_THUMB_EXTENSIONS,
  ALLOWED_VIDEO_EXTENSIONS,
  DESOLA_MEMBERS,
  MAX_THUMB_SIZE_BYTES,
  MAX_VIDEO_SIZE_BYTES,
} from '@/lib/constants';
import { validateDescription, validateMembers, validateTitle } from '@/lib/validation';

export async function GET(req: NextRequest) {
  try {
    const db = getDb();
    const user = await getCurrentUser();
    const ip = getClientIp(req);
    const { token: voterToken } = getVoterTokenFromRequest(req);

    const { searchParams } = new URL(req.url);
    const sortParam = searchParams.get('sort') || 'newest';
    const memberParam = searchParams.get('member') || 'all';
    const qParam = (searchParams.get('q') || '').trim();

    const whereClauses: string[] = [];
    const params: Array<string | number> = [];

    if (memberParam && memberParam !== 'all') {
      if ((DESOLA_MEMBERS as readonly string[]).includes(memberParam)) {
        whereClauses.push(
          `EXISTS (SELECT 1 FROM video_members vm WHERE vm.video_id = v.id AND vm.member_name = ?)`
        );
        params.push(memberParam);
      }
    }

    if (qParam) {
      whereClauses.push(
        `(v.title LIKE ? OR COALESCE(v.description, '') LIKE ? OR u.username LIKE ?)`
      );
      const pattern = `%${qParam}%`;
      params.push(pattern, pattern, pattern);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    let orderSql = 'ORDER BY v.created_at DESC, v.id DESC';
    if (sortParam === 'oldest') {
      orderSql = 'ORDER BY v.created_at ASC, v.id ASC';
    } else if (sortParam === 'most_points') {
      orderSql = 'ORDER BY v.score DESC, v.bom_count DESC, v.created_at DESC';
    } else if (sortParam === 'least_points') {
      orderSql = 'ORDER BY v.score ASC, v.ruim_count DESC, v.created_at DESC';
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
        ${orderSql}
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
    );

    const statsRow = db
      .prepare(
        `
        SELECT
          COUNT(*) AS total_videos,
          COALESCE(SUM(bom_count + medio_count + ruim_count), 0) AS total_votes
        FROM videos
      `
      )
      .get() as { total_videos: number; total_votes: number };

    const topRow = db
      .prepare(`SELECT title FROM videos ORDER BY score DESC, bom_count DESC LIMIT 1`)
      .get() as { title: string } | undefined;

    return NextResponse.json({
      videos,
      stats: {
        totalVideos: statsRow?.total_videos ?? 0,
        totalVotes: statsRow?.total_votes ?? 0,
        topVideoTitle: topRow?.title ?? null,
      },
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
      const ipCheck = isIpBanned(ip);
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

    const formData = await req.formData();
    const titleCheck = validateTitle(formData.get('title'));
    if (!titleCheck.ok) {
      return NextResponse.json({ error: titleCheck.error }, { status: 400 });
    }

    const descCheck = validateDescription(formData.get('description'));
    if (!descCheck.ok) {
      return NextResponse.json({ error: descCheck.error }, { status: 400 });
    }

    const membersFieldAll = formData.getAll('members');
    const rawMembers =
      membersFieldAll.length > 1 ? membersFieldAll : formData.get('members');
    const membersCheck = validateMembers(rawMembers);
    if (!membersCheck.ok) {
      return NextResponse.json({ error: membersCheck.error }, { status: 400 });
    }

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

    await fs.mkdir(UPLOADS_DIR, { recursive: true });
    const storedVideoName = `${randomUUID()}${originalExt}`;
    const videoBuffer = Buffer.from(await videoFile.arrayBuffer());
    await fs.writeFile(path.join(UPLOADS_DIR, storedVideoName), videoBuffer);

    let storedThumbName: string | null = null;
    const thumbFile = formData.get('thumbnail');
    if (thumbFile instanceof File && thumbFile.size > 0) {
      if (thumbFile.size <= MAX_THUMB_SIZE_BYTES) {
        const thumbExt = path.extname(thumbFile.name).toLowerCase() || '.jpg';
        if ((ALLOWED_THUMB_EXTENSIONS as readonly string[]).includes(thumbExt)) {
          storedThumbName = `${randomUUID()}${thumbExt}`;
          const thumbBuffer = Buffer.from(await thumbFile.arrayBuffer());
          await fs.writeFile(path.join(UPLOADS_DIR, storedThumbName), thumbBuffer);
        }
      }
    }

    const db = getDb();
    const nowIso = new Date().toISOString();
    let newVideoId = 0;

    db.exec('BEGIN');
    try {
      const insertRes = db
        .prepare(
          `
          INSERT INTO videos (
            title, description, filename, thumbnail_filename,
            mime_type, file_size, uploader_id, uploader_ip, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `
        )
        .run(
          titleCheck.value,
          descCheck.value,
          storedVideoName,
          storedThumbName,
          videoFile.type || 'video/mp4',
          videoFile.size,
          user.id,
          ip,
          nowIso
        );

      newVideoId = Number(insertRes.lastInsertRowid);
      const insertMember = db.prepare(
        `INSERT INTO video_members (video_id, member_name) VALUES (?, ?)`
      );
      for (const m of membersCheck.value) {
        insertMember.run(newVideoId, m);
      }

      db.exec('COMMIT');
    } catch (txErr) {
      db.exec('ROLLBACK');
      throw txErr;
    }

    return NextResponse.json(
      {
        video: {
          id: newVideoId,
          title: titleCheck.value,
          description: descCheck.value,
          videoUrl: `/api/uploads/${encodeURIComponent(storedVideoName)}`,
          thumbnailUrl: storedThumbName
            ? `/api/uploads/${encodeURIComponent(storedThumbName)}`
            : null,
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
