import fs from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { getDb, UPLOADS_DIR } from '@/lib/db';
import { requireAdmin } from '@/lib/admin-auth';
import { validateDescription, validateMembers, validateTitle } from '@/lib/validation';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const videoId = Number(id);
  if (!Number.isInteger(videoId) || videoId <= 0) {
    return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });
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

  const db = getDb();
  const existing = db.prepare('SELECT id FROM videos WHERE id = ?').get(videoId) as
    | { id: number }
    | undefined;
  if (!existing) {
    return NextResponse.json({ error: 'Vídeo não encontrado.' }, { status: 404 });
  }

  const nowIso = new Date().toISOString();
  db.exec('BEGIN');
  try {
    db.prepare(
      `UPDATE videos SET title = ?, description = ?, updated_at = ? WHERE id = ?`
    ).run(titleCheck.value, descCheck.value, nowIso, videoId);

    db.prepare(`DELETE FROM video_members WHERE video_id = ?`).run(videoId);
    const insertMember = db.prepare(
      `INSERT INTO video_members (video_id, member_name) VALUES (?, ?)`
    );
    for (const m of membersCheck.value) {
      insertMember.run(videoId, m);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return NextResponse.json({
    ok: true,
    video: {
      id: videoId,
      title: titleCheck.value,
      description: descCheck.value,
      members: membersCheck.value,
    },
  });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const videoId = Number(id);
  if (!Number.isInteger(videoId) || videoId <= 0) {
    return NextResponse.json({ error: 'ID inválido.' }, { status: 400 });
  }

  const db = getDb();
  const existing = db
    .prepare('SELECT id, filename, thumbnail_filename FROM videos WHERE id = ?')
    .get(videoId) as
    | { id: number; filename: string; thumbnail_filename: string | null }
    | undefined;

  if (!existing) {
    return NextResponse.json({ error: 'Vídeo não encontrado.' }, { status: 404 });
  }

  db.prepare('DELETE FROM videos WHERE id = ?').run(videoId);

  if (!existing.filename.startsWith('seed-')) {
    await fs.unlink(path.join(UPLOADS_DIR, existing.filename)).catch(() => {});
  }
  if (existing.thumbnail_filename && !existing.thumbnail_filename.startsWith('seed-')) {
    await fs.unlink(path.join(UPLOADS_DIR, existing.thumbnail_filename)).catch(() => {});
  }

  return NextResponse.json({ ok: true });
}
