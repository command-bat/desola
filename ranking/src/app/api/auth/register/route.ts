import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { hashPassword } from '@/lib/password';
import { createSession, setSessionCookie } from '@/lib/auth';
import { getClientIp, isIpBanned } from '@/lib/request';
import { validatePassword, validateUsername } from '@/lib/validation';

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const ipCheck = isIpBanned(ip);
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

    const db = getDb();
    const existing = db
      .prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?)')
      .get(uCheck.value) as { id: number } | undefined;

    if (existing) {
      return NextResponse.json({ error: 'Este nome de usuário já está em uso.' }, { status: 409 });
    }

    const passwordHash = hashPassword(pCheck.value);
    const res = db
      .prepare(
        `INSERT INTO users (username, password_hash, role, last_ip) VALUES (?, ?, 'USER', ?)`
      )
      .run(uCheck.value, passwordHash, ip);

    const userId = Number(res.lastInsertRowid);
    const sessionToken = createSession(userId, ip);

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
  } catch {
    return NextResponse.json({ error: 'Erro ao processar cadastro.' }, { status: 500 });
  }
}
