import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireAdmin } from '@/lib/admin-auth';
import { validateIpAddress } from '@/lib/validation';
import { normalizeIp } from '@/lib/request';

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const db = getDb();
  const rows = db
    .prepare(
      `
      SELECT b.id, b.ip_address, b.reason, b.created_at, u.username AS banned_by_username
      FROM banned_ips b
      LEFT JOIN users u ON u.id = b.banned_by
      ORDER BY b.created_at DESC, b.id DESC
    `
    )
    .all() as Array<{
    id: number;
    ip_address: string;
    reason: string | null;
    created_at: string;
    banned_by_username: string | null;
  }>;

  const bannedIps = rows.map((r) => ({
    id: r.id,
    ipAddress: r.ip_address,
    reason: r.reason,
    createdAt: r.created_at,
    bannedBy: r.banned_by_username,
  }));

  return NextResponse.json({ bannedIps });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const ipCheck = validateIpAddress(body?.ipAddress);
    if (!ipCheck.ok) {
      return NextResponse.json({ error: ipCheck.error }, { status: 400 });
    }

    const normalized = normalizeIp(ipCheck.value);
    const reason =
      typeof body?.reason === 'string' && body.reason.trim()
        ? body.reason.trim().slice(0, 300)
        : null;

    const db = getDb();
    const existing = db
      .prepare('SELECT id FROM banned_ips WHERE ip_address = ?')
      .get(normalized) as { id: number } | undefined;

    if (existing) {
      return NextResponse.json({ error: 'Este IP já está banido.' }, { status: 409 });
    }

    const res = db
      .prepare(
        `INSERT INTO banned_ips (ip_address, reason, banned_by) VALUES (?, ?, ?)`
      )
      .run(normalized, reason, auth.user.id);

    return NextResponse.json(
      {
        bannedIp: {
          id: Number(res.lastInsertRowid),
          ipAddress: normalized,
          reason,
          bannedBy: auth.user.username,
          createdAt: new Date().toISOString(),
        },
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json({ error: 'Erro ao banir IP.' }, { status: 500 });
  }
}
