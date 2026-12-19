import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireAdmin } from '@/lib/admin-auth';
import { validateIpAddress } from '@/lib/validation';
import { normalizeIp } from '@/lib/request';

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  try {
    const sql = await getDb();
    const rows = (await sql`
      SELECT b.id, b.ip_address, b.reason, b.created_at, u.username AS banned_by_username
      FROM banned_ips b
      LEFT JOIN users u ON u.id = b.banned_by
      ORDER BY b.created_at DESC, b.id DESC
    `) as Array<{
      id: number;
      ip_address: string;
      reason: string | null;
      created_at: string | Date;
      banned_by_username: string | null;
    }>;

    const bannedIps = rows.map((r) => ({
      id: Number(r.id),
      ipAddress: r.ip_address,
      reason: r.reason,
      createdAt: new Date(r.created_at).toISOString(),
      bannedBy: r.banned_by_username,
    }));

    return NextResponse.json({ bannedIps });
  } catch (err) {
    console.error('GET /api/admin/banned-ips error:', err);
    return NextResponse.json({ error: 'Erro ao listar IPs banidos.' }, { status: 500 });
  }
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

    const sql = await getDb();
    const existing = (await sql`
      SELECT id FROM banned_ips WHERE ip_address = ${normalized} LIMIT 1
    `) as Array<{ id: number }>;

    if (existing[0]) {
      return NextResponse.json({ error: 'Este IP já está banido.' }, { status: 409 });
    }

    const nowIso = new Date().toISOString();
    const inserted = (await sql`
      INSERT INTO banned_ips (ip_address, reason, banned_by, created_at)
      VALUES (${normalized}, ${reason}, ${auth.user.id}, ${nowIso})
      RETURNING id
    `) as Array<{ id: number }>;

    return NextResponse.json(
      {
        bannedIp: {
          id: Number(inserted[0].id),
          ipAddress: normalized,
          reason,
          bannedBy: auth.user.username,
          createdAt: nowIso,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('POST /api/admin/banned-ips error:', err);
    return NextResponse.json({ error: 'Erro ao banir IP.' }, { status: 500 });
  }
}
