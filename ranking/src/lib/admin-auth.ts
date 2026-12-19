import { NextResponse } from 'next/server';
import { AuthUser, getCurrentUser } from './auth';

export async function requireAdmin(): Promise<
  { ok: true; user: AuthUser } | { ok: false; response: NextResponse }
> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Não autenticado.' }, { status: 401 }),
    };
  }
  if (user.role !== 'ADMIN') {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Acesso restrito a administradores.' }, { status: 403 }),
    };
  }
  return { ok: true, user };
}
