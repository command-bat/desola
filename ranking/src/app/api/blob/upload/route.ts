import path from 'node:path';
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { ALLOWED_VIDEO_EXTENSIONS } from '@/lib/constants';
import { getClientIp, isIpBanned } from '@/lib/request';

export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Faça login para enviar um clipe.' },
        { status: 401 }
      );
    }
    if (user.isBanned) {
      return NextResponse.json({ error: 'Sua conta está banida.' }, { status: 403 });
    }

    const ip = getClientIp(req);
    if (user.role !== 'ADMIN') {
      const ipCheck = await isIpBanned(ip);
      if (ipCheck.banned) {
        return NextResponse.json(
          {
            error: ipCheck.reason
              ? `Seu IP está banido: ${ipCheck.reason}`
              : 'Seu IP está banido e não pode enviar clipes.',
          },
          { status: 403 }
        );
      }
    }

    const maxVideoMb = Number(process.env.MAX_VIDEO_SIZE_MB) || 150;
    return NextResponse.json({
      configured: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
      isVercel: Boolean(process.env.VERCEL),
      maxVideoMb,
    });
  } catch (err) {
    console.error('GET /api/blob/upload error:', err);
    return NextResponse.json(
      { error: 'Erro ao verificar permissão de upload.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const blobToken = process.env.BLOB_READ_WRITE_TOKEN;
  if (!blobToken) {
    return NextResponse.json({ error: 'BLOB_NOT_CONFIGURED' }, { status: 501 });
  }

  try {
    const body = (await req.json()) as HandleUploadBody;
    const maxVideoMb = Number(process.env.MAX_VIDEO_SIZE_MB) || 150;

    const jsonResponse = await handleUpload({
      token: blobToken,
      body,
      request: req,
      onBeforeGenerateToken: async (pathname) => {
        const user = await getCurrentUser();
        if (!user) {
          throw new Error('Faça login para enviar um clipe.');
        }
        if (user.isBanned) {
          throw new Error('Sua conta está banida.');
        }

        const ip = getClientIp(req);
        if (user.role !== 'ADMIN') {
          const ipCheck = await isIpBanned(ip);
          if (ipCheck.banned) {
            throw new Error(
              ipCheck.reason
                ? `Seu IP está banido: ${ipCheck.reason}`
                : 'Seu IP está banido e não pode enviar clipes.'
            );
          }
        }

        const ext = path.extname(pathname).toLowerCase() || '.mp4';
        if (!(ALLOWED_VIDEO_EXTENSIONS as readonly string[]).includes(ext)) {
          throw new Error('Formato inválido. Use MP4, WebM, MOV, M4V ou OGG.');
        }

        return {
          allowedContentTypes: [
            'video/mp4',
            'video/webm',
            'video/quicktime',
            'video/ogg',
            'video/x-m4v',
            'application/octet-stream',
          ],
          maximumSizeInBytes: maxVideoMb * 1024 * 1024,
          addRandomSuffix: true,
        };
      },
      onUploadCompleted: async () => {
        // O registro do vídeo no banco é concluído na sequência via POST /api/videos
      },
    });

    return NextResponse.json(jsonResponse);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao autorizar upload.';
    console.error('POST /api/blob/upload error:', err);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
