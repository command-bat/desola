import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { clearSessionCookie, deleteSession, SESSION_COOKIE_NAME } from '@/lib/auth';

export async function POST() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (token) {
      await deleteSession(token);
    }
  } catch (err) {
    console.error('POST /api/auth/logout error:', err);
  }
  const response = NextResponse.json({ ok: true });
  clearSessionCookie(response);
  return response;
}
