import fs from 'node:fs/promises';
import path from 'node:path';
import { del } from '@vercel/blob';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireAdmin } from '@/lib/admin-auth';
import { validateDescription, validateMembers, validateTitle } from '@/lib/validation';

async function deleteStoredFileIfNeeded(url: string | null): Promise<void> {
  if (!url) return;
  if (url.startsWith('https://') && process.env.BLOB_READ_WRITE_TOKEN) {
    await del(url).catch(() => {});
    return;
  }
  if (url.startsWith('/api/uploads/')) {
    const filename = decodeURIComponent(url.replace('/api/uploads/', ''));
    if (/^[a-zA-Z0-9._-]+$/.test(filename) && !filename.startsWith('seed-')) {
      const uploadsDir = path.resolve(process.cwd(), process.env.UPLOADS_DIR || './data/uploads');
      await fs.unlink(path.join(uploadsDir, filename)).catch(() => {});
    }
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const videoId = Number(id);
    if (!Number.isInteger(videoId) || videoId <= 0) {
      return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });
    }

    const body = await req.json();
    const sql = await getDb();

    if (body?.restore === true) {
      const restored = (await sql`
        UPDATE videos
        SET deleted_at = NULL, deleted_by = NULL, updated_at = ${new Date().toISOString()}
        WHERE id = ${videoId}
        RETURNING id
      `) as Array<{ id: number }>;

      if (!restored[0]) {
        return NextResponse.json({ error: 'Vídeo não encontrado.' }, { status: 404 });
      }
      return NextResponse.json({ ok: true, restored: true });
    }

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

    const existing = (await sql`
      SELECT id FROM videos WHERE id = ${videoId} LIMIT 1
    `) as Array<{ id: number }>;

    if (!existing[0]) {
      return NextResponse.json({ error: 'Vídeo não encontrado.' }, { status: 404 });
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
    console.error('PATCH /api/admin/videos/[id] error:', err);
    return NextResponse.json({ error: 'Erro ao atualizar vídeo.' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const videoId = Number(id);
    if (!Number.isInteger(videoId) || videoId <= 0) {
      return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });
    }

    const permanent = new URL(req.url).searchParams.get('permanent') === 'true';
    const sql = await getDb();

    if (permanent) {
      const deleted = (await sql`
        DELETE FROM videos
        WHERE id = ${videoId}
        RETURNING video_url, thumbnail_url
      `) as Array<{ video_url: string; thumbnail_url: string | null }>;

      if (!deleted[0]) {
        return NextResponse.json({ error: 'Vídeo não encontrado.' }, { status: 404 });
      }

      await deleteStoredFileIfNeeded(deleted[0].video_url);
      await deleteStoredFileIfNeeded(deleted[0].thumbnail_url);

      return NextResponse.json({ ok: true, permanent: true });
    }

    const softDeleted = (await sql`
      UPDATE videos
      SET deleted_at = ${new Date().toISOString()}, deleted_by = ${auth.user.id}
      WHERE id = ${videoId}
      RETURNING id
    `) as Array<{ id: number }>;

    if (!softDeleted[0]) {
      return NextResponse.json({ error: 'Vídeo não encontrado.' }, { status: 404 });
    }

    return NextResponse.json({ ok: true, permanent: false });
  } catch (err) {
    console.error('DELETE /api/admin/videos/[id] error:', err);
    return NextResponse.json({ error: 'Erro ao remover vídeo.' }, { status: 500 });
  }
}
