import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { hashPassword } from '@/lib/password';
import { createSession, setSessionCookie } from '@/lib/auth';
import { getClientIp, isIpBanned } from '@/lib/request';
import { validatePassword, validateUsername } from '@/lib/validation';

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const ipCheck = await isIpBanned(ip);
    if (ipCheck.banned) {
      return NextResponse.json(
        {
          error: ipCheck.reason
            ? `Seu IP foi banido: ${ipCheck.reason}`
            : 'Seu IP está banido e não pode criar novas contas.',
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const uCheck = validateUsername(body?.username);
    if (!uCheck.ok) {
      return NextResponse.json({ error: uCheck.error }, { status: 400 });
    }
    const pCheck = validatePassword(body?.password);
    if (!pCheck.ok) {
      return NextResponse.json({ error: pCheck.error }, { status: 400 });
    }

    const sql = await getDb();
    const existing = (await sql`
      SELECT id FROM users WHERE LOWER(username) = LOWER(${uCheck.value}) LIMIT 1
    `) as Array<{ id: number }>;

    if (existing[0]) {
      return NextResponse.json({ error: 'Este nome de usuário já está em uso.' }, { status: 409 });
    }

    const passwordHash = hashPassword(pCheck.value);
    const inserted = (await sql`
      INSERT INTO users (username, password_hash, role, last_ip)
      VALUES (${uCheck.value}, ${passwordHash}, 'USER', ${ip})
      RETURNING id
    `) as Array<{ id: number }>;

    const userId = Number(inserted[0].id);
    const sessionToken = await createSession(userId, ip);

    const response = NextResponse.json(
      {
        user: {
          id: userId,
          username: uCheck.value,
          role: 'USER',
          isBanned: false,
        },
      },
      { status: 201 }
    );
    setSessionCookie(response, sessionToken);
    return response;
  } catch (err) {
    console.error('POST /api/auth/register error:', err);
    return NextResponse.json({ error: 'Erro ao processar cadastro.' }, { status: 500 });
  }
}
