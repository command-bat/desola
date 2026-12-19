import { get } from '@vercel/blob';
import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getDb } from '@/lib/db';

const INLINE_MEDIA_REGEX = /^((image|audio|video)\/[a-z0-9.+-]+)$/i;

export async function GET(request: NextRequest) {
  const pathname = request.nextUrl.searchParams.get('pathname');

  if (
    !pathname ||
    /%|^https?:/.test(pathname) ||
    decodeURIComponent(new URL('https://blob.invalid/' + pathname).pathname) !==
      '/' + pathname
  ) {
    return NextResponse.json({ error: 'Invalid pathname' }, { status: 400 });
  }

  try {
    const sql = await getDb();
    const suffixPattern = `%/${pathname}`;
    const matched = (await sql`
      SELECT id, deleted_at FROM videos
      WHERE video_url LIKE ${suffixPattern}
         OR video_url = ${pathname}
         OR thumbnail_url LIKE ${suffixPattern}
         OR thumbnail_url = ${pathname}
      LIMIT 1
    `) as Array<{ id: number; deleted_at: string | Date | null }>;

    if (!matched[0]) {
      return new NextResponse('Not found', { status: 404 });
    }

    if (matched[0].deleted_at) {
      const user = await getCurrentUser();
      if (user?.role !== 'ADMIN') {
        return new NextResponse('Not found', { status: 404 });
      }
    }

    const rangeHeader = request.headers.get('range');
    const result = await get(pathname, {
      access: 'private',
      token: process.env.BLOB_READ_WRITE_TOKEN,
      headers: rangeHeader ? { Range: rangeHeader } : undefined,
    });

    if (!result || result.statusCode !== 200 || !result.stream) {
      return new NextResponse('Not found', { status: 404 });
    }

    let contentDisposition = result.blob.contentDisposition || 'inline';
    if (!INLINE_MEDIA_REGEX.test(result.blob.contentType)) {
      contentDisposition = contentDisposition.replace(/^inline/i, 'attachment');
    }

    const headers = new Headers();
    headers.set('Cache-Control', 'private, max-age=3600');
    headers.set('Content-Type', result.blob.contentType);
    headers.set('Content-Disposition', contentDisposition);
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Accept-Ranges', 'bytes');

    const contentLength = result.headers.get('content-length');
    if (contentLength) {
      headers.set('Content-Length', contentLength);
    }

    const contentRange = result.headers.get('content-range');
    if (contentRange) {
      headers.set('Content-Range', contentRange);
    }

    const status = contentRange ? 206 : 200;
    return new NextResponse(result.stream, { status, headers });
  } catch (err) {
    console.error('GET /api/blob/file error:', err);
    return new NextResponse('Error reading blob', { status: 500 });
  }
}
