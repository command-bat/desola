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

    const sql = await getDb();
    const rows = (await sql`
      SELECT id, username, password_hash, role, is_banned, ban_reason
      FROM users
      WHERE LOWER(username) = LOWER(${username})
      LIMIT 1
    `) as Array<{
      id: number;
      username: string;
      password_hash: string;
      role: 'USER' | 'ADMIN';
      is_banned: boolean;
      ban_reason: string | null;
    }>;

    const user = rows[0];
    if (!user || !verifyPassword(password, user.password_hash)) {
      return NextResponse.json({ error: 'Usuário ou senha incorretos.' }, { status: 401 });
    }

    if (user.role !== 'ADMIN') {
      const ipCheck = await isIpBanned(ip);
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

    if (user.is_banned) {
      return NextResponse.json(
        {
          error: user.ban_reason
            ? `Sua conta foi banida: ${user.ban_reason}`
            : 'Sua conta foi banida pela administração.',
        },
        { status: 403 }
      );
    }

    await sql`UPDATE users SET last_ip = ${ip} WHERE id = ${user.id}`;

    const token = await createSession(user.id, ip);
    const response = NextResponse.json({
      user: {
        id: Number(user.id),
        username: user.username,
        role: user.role,
        isBanned: false,
      },
    });
    setSessionCookie(response, token);
    return response;
  } catch (err) {
    console.error('POST /api/auth/login error:', err);
    return NextResponse.json({ error: 'Erro ao realizar login.' }, { status: 500 });
  }
}
