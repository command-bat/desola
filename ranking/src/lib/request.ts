import { createHash, randomUUID } from 'node:crypto';
import type { NextRequest, NextResponse } from 'next/server';
import { getDb } from './db';

export const VOTER_COOKIE_NAME = 'desola_voter_id';

export function normalizeIp(rawIp: string): string {
  const trimmed = rawIp.trim();
  if (!trimmed) return '127.0.0.1';
  if (trimmed === '::1' || trimmed === '::ffff:127.0.0.1') {
    return '127.0.0.1';
  }
  if (trimmed.startsWith('::ffff:')) {
    return trimmed.slice(7);
  }
  return trimmed;
}

export function getClientIp(req: NextRequest): string {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0];
    if (first && first.trim()) {
      return normalizeIp(first);
    }
  }
  const realIp = req.headers.get('x-real-ip');
  if (realIp && realIp.trim()) {
    return normalizeIp(realIp);
  }
  return '127.0.0.1';
}

export async function isIpBanned(
  ip: string
): Promise<{ banned: boolean; reason?: string | null }> {
  const sql = await getDb();
  const rows = (await sql`
    SELECT reason FROM banned_ips WHERE ip_address = ${ip} LIMIT 1
  `) as Array<{ reason: string | null }>;

  if (!rows[0]) return { banned: false };
  return { banned: true, reason: rows[0].reason };
}

export function computeDeviceFingerprint(
  req: NextRequest,
  clientDeviceHash?: string | null
): string {
  const ip = getClientIp(req);
  const headerHash = req.headers.get('x-desola-device');
  const candidate = (clientDeviceHash || headerHash || '').trim();
  const validClientHash = /^[a-zA-Z0-9_-]{16,128}$/.test(candidate) ? candidate : null;

  const ua = req.headers.get('user-agent') || 'unknown-ua';
  const lang = req.headers.get('accept-language') || 'unknown-lang';
  const source = validClientHash || `${ua}|${lang}`;

  return createHash('sha256').update(`${source}|${ip}`).digest('hex');
}

export function getVoterTokenFromRequest(req: NextRequest): { token: string; isNew: boolean } {
  const existing = req.cookies.get(VOTER_COOKIE_NAME)?.value;
  if (existing && /^[a-zA-Z0-9-]{8,64}$/.test(existing)) {
    return { token: existing, isNew: false };
  }
  return { token: randomUUID(), isNew: true };
}

export function setVoterCookie(res: NextResponse, token: string): void {
  res.cookies.set(VOTER_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 365 * 24 * 60 * 60,
    secure: process.env.NODE_ENV === 'production',
  });
}
