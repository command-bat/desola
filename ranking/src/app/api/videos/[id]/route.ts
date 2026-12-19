import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { computeDeviceFingerprint } from '@/lib/request';
import { validateDescription, validateMembers, validateTitle } from '@/lib/validation';
import { hydrateVideos, RawVideoRow } from '@/lib/videos';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const videoId = Number(id);
    if (!Number.isInteger(videoId) || videoId <= 0) {
      return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });
    }

    const user = await getCurrentUser();
    const sql = await getDb();
    const rows = (await sql`
      SELECT
        v.id, v.title, v.description, v.video_url, v.thumbnail_url,
        v.uploader_id, u.username AS uploader_username,
        v.score, v.bom_count, v.medio_count, v.ruim_count, v.created_at, v.deleted_at
      FROM videos v
      JOIN users u ON u.id = v.uploader_id
      WHERE v.id = ${videoId}
      LIMIT 1
    `) as Array<RawVideoRow & { deleted_at: string | Date | null }>;

    if (!rows[0] || (rows[0].deleted_at && user?.role !== 'ADMIN')) {
      return NextResponse.json({ error: 'Vídeo não encontrado.' }, { status: 404 });
    }

    const deviceFingerprint = req.headers.get('x-desola-device')
      ? computeDeviceFingerprint(req)
      : null;
    const [video] = await hydrateVideos(
      sql,
      rows,
      user?.id ?? null,
      req.cookies.get('desola_voter_id')?.value ?? null,
      deviceFingerprint
    );

    return NextResponse.json({ video });
  } catch (err) {
    console.error('GET /api/videos/[id] error:', err);
    return NextResponse.json({ error: 'Erro ao carregar vídeo.' }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Faça login para editar.' }, { status: 401 });
    }
    if (user.isBanned) {
      return NextResponse.json({ error: 'Sua conta está banida.' }, { status: 403 });
    }

    const { id } = await context.params;
    const videoId = Number(id);
    if (!Number.isInteger(videoId) || videoId <= 0) {
      return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });
    }

    const sql = await getDb();
    const existing = (await sql`
      SELECT id, uploader_id, deleted_at
      FROM videos
      WHERE id = ${videoId}
      LIMIT 1
    `) as Array<{ id: number; uploader_id: number; deleted_at: string | Date | null }>;

    if (!existing[0]) {
      return NextResponse.json({ error: 'Vídeo não encontrado.' }, { status: 404 });
    }

    const isOwner = Number(existing[0].uploader_id) === user.id;
    const isAdmin = user.role === 'ADMIN';
    if (!isOwner && !isAdmin) {
      return NextResponse.json(
        { error: 'Você só pode editar vídeos que você enviou.' },
        { status: 403 }
      );
    }

    if (existing[0].deleted_at && !isAdmin) {
      return NextResponse.json({ error: 'Vídeo não encontrado.' }, { status: 404 });
    }

    const body = await req.json();
    const titleCheck = validateTitle(body?.title);
    if (!titleCheck.ok) {
      return NextResponse.json({ error: titleCheck.error }, { status: 400 });
    }
    const descCheck = validateDescription(body?.description);
    if (!descCheck.ok) {
      return NextResponse.json({ error: descCheck.error }, { status: 400 });
    }
    const membersCheck = validateMembers(body?.members);
    if (!membersCheck.ok) {
      return NextResponse.json({ error: membersCheck.error }, { status: 400 });
    }

    const nowIso = new Date().toISOString();
    await sql.transaction([
      sql`
        UPDATE videos
        SET title = ${titleCheck.value}, description = ${descCheck.value}, updated_at = ${nowIso}
        WHERE id = ${videoId}
      `,
      sql`DELETE FROM video_members WHERE video_id = ${videoId}`,
      ...membersCheck.value.map(
        (m) =>
          sql`INSERT INTO video_members (video_id, member_name) VALUES (${videoId}, ${m}) ON CONFLICT DO NOTHING`
      ),
    ]);

    return NextResponse.json({
      ok: true,
      video: {
        id: videoId,
        title: titleCheck.value,
        description: descCheck.value,
        members: membersCheck.value,
      },
    });
  } catch (err) {
    console.error('PATCH /api/videos/[id] error:', err);
    return NextResponse.json({ error: 'Erro ao atualizar vídeo.' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Faça login para excluir.' }, { status: 401 });
    }
    if (user.isBanned) {
      return NextResponse.json({ error: 'Sua conta está banida.' }, { status: 403 });
    }

    const { id } = await context.params;
    const videoId = Number(id);
    if (!Number.isInteger(videoId) || videoId <= 0) {
      return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });
    }

    const sql = await getDb();
    const existing = (await sql`
      SELECT id, uploader_id, deleted_at
      FROM videos
      WHERE id = ${videoId}
      LIMIT 1
    `) as Array<{ id: number; uploader_id: number; deleted_at: string | Date | null }>;

    if (!existing[0] || existing[0].deleted_at) {
      return NextResponse.json({ error: 'Vídeo não encontrado.' }, { status: 404 });
    }

    const isOwner = Number(existing[0].uploader_id) === user.id;
    const isAdmin = user.role === 'ADMIN';
    if (!isOwner && !isAdmin) {
      return NextResponse.json(
        { error: 'Você só pode excluir vídeos que você enviou.' },
        { status: 403 }
      );
    }

    await sql`
      UPDATE videos
      SET deleted_at = ${new Date().toISOString()}, deleted_by = ${user.id}
      WHERE id = ${videoId}
    `;

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/videos/[id] error:', err);
    return NextResponse.json({ error: 'Erro ao excluir vídeo.' }, { status: 500 });
  }
}
