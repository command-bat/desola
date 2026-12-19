import { randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import type { NextResponse } from 'next/server';
import { getDb } from './db';

export const SESSION_COOKIE_NAME = 'desola_session';
const SESSION_TTL_DAYS = Number(process.env.SESSION_TTL_DAYS) || 7;
const SESSION_TTL_MS = SESSION_TTL_DAYS * 24 * 60 * 60 * 1000;

export interface AuthUser {
  id: number;
  username: string;
  role: 'USER' | 'ADMIN';
  isBanned: boolean;
}

export async function createSession(userId: number, ipAddress: string): Promise<string> {
  const sql = await getDb();
  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

  await sql`
    INSERT INTO sessions (id, user_id, ip_address, expires_at)
    VALUES (${token}, ${userId}, ${ipAddress}, ${expiresAt})
  `;

  return token;
}

export async function deleteSession(token: string): Promise<void> {
  const sql = await getDb();
  await sql`DELETE FROM sessions WHERE id = ${token}`;
}

export async function deleteUserSessions(userId: number): Promise<void> {
  const sql = await getDb();
  await sql`DELETE FROM sessions WHERE user_id = ${userId}`;
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const sql = await getDb();
  const rows = (await sql`
    SELECT u.id, u.username, u.role, u.is_banned, s.expires_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.id = ${token}
    LIMIT 1
  `) as Array<{
    id: number;
    username: string;
    role: 'USER' | 'ADMIN';
    is_banned: boolean;
    expires_at: string | Date;
  }>;

  const row = rows[0];
  if (!row) return null;

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await sql`DELETE FROM sessions WHERE id = ${token}`;
    return null;
  }

  if (row.is_banned) {
    return null;
  }

  return {
    id: row.id,
    username: row.username,
    role: row.role,
    isBanned: Boolean(row.is_banned),
  };
}

export function setSessionCookie(res: NextResponse, token: string): void {
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_MS / 1000,
    secure: process.env.NODE_ENV === 'production',
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}
