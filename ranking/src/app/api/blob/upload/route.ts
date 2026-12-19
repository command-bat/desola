import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getClientIp, isIpBanned } from '@/lib/request';

export async function POST(req: NextRequest): Promise<NextResponse> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json(
      { error: 'BLOB_NOT_CONFIGURED' },
      { status: 501 }
    );
  }

  try {
    const body = (await req.json()) as HandleUploadBody;
    const maxVideoMb = Number(process.env.MAX_VIDEO_SIZE_MB) || 150;

    const jsonResponse = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async () => {
        const user = await getCurrentUser();
        if (!user) {
          throw new Error('Faça login para enviar um vídeo.');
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
                : 'Seu IP está banido e não pode enviar vídeos.'
            );
          }
        }

        return {
          allowedContentTypes: [
            'video/mp4',
            'video/webm',
            'video/quicktime',
            'video/ogg',
            'video/x-m4v',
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
