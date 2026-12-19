import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { verifyPassword } from '@/lib/password';
import { createSession, setSessionCookie } from '@/lib/auth';
import { getClientIp, isIpBanned } from '@/lib/request';

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const body = await req.json();
    const username = typeof body?.username === 'string' ? body.username.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!username || !password) {
      return NextResponse.json({ error: 'Informe usuário e senha.' }, { status: 400 });
    }

    const db = getDb();
    const user = db
      .prepare(
        `SELECT id, username, password_hash, role, is_banned, ban_reason
         FROM users WHERE LOWER(username) = LOWER(?)`
      )
      .get(username) as
      | {
          id: number;
          username: string;
          password_hash: string;
          role: 'USER' | 'ADMIN';
          is_banned: number;
          ban_reason: string | null;
        }
      | undefined;

    if (!user || !verifyPassword(password, user.password_hash)) {
      return NextResponse.json({ error: 'Usuário ou senha incorretos.' }, { status: 401 });
    }

    if (user.role !== 'ADMIN') {
      const ipCheck = isIpBanned(ip);
      if (ipCheck.banned) {
        return NextResponse.json(
          {
            error: ipCheck.reason
              ? `Acesso bloqueado (IP banido): ${ipCheck.reason}`
              : 'Seu IP está banido de acessar este site.',
          },
          { status: 403 }
        );
      }
    }

    if (user.is_banned === 1) {
      return NextResponse.json(
        {
          error: user.ban_reason
            ? `Sua conta foi banida: ${user.ban_reason}`
            : 'Sua conta foi banida pela administração.',
        },
        { status: 403 }
      );
    }

    db.prepare('UPDATE users SET last_ip = ? WHERE id = ?').run(ip, user.id);

    const token = createSession(user.id, ip);
    const response = NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        isBanned: false,
      },
    });
    setSessionCookie(response, token);
    return response;
  } catch {
    return NextResponse.json({ error: 'Erro ao realizar login.' }, { status: 500 });
  }
}
