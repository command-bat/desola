export type BlobAccessMode = 'private' | 'public';

export function getBlobAccess(): BlobAccessMode {
  return process.env.BLOB_ACCESS === 'public' ? 'public' : 'private';
}

export function isPrivateBlobUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname.endsWith('.private.blob.vercel-storage.com')
    );
  } catch {
    return false;
  }
}

export function extractBlobPathname(url: string): string | null {
  try {
    const parsed = new URL(url);
    const pathname = parsed.pathname.replace(/^\/+/, '');
    return pathname || null;
  } catch {
    return null;
  }
}

export function toPlayableMediaUrl(storedUrl: string | null): string | null {
  if (!storedUrl) return null;
  if (isPrivateBlobUrl(storedUrl)) {
    const pathname = extractBlobPathname(storedUrl);
    if (pathname) {
      return `/api/blob/file?pathname=${encodeURIComponent(pathname)}`;
    }
  }
  return storedUrl;
}

export function sanitizeUploadPathname(originalName: string): string {
  const lastDot = originalName.lastIndexOf('.');
  const rawBase = lastDot > 0 ? originalName.slice(0, lastDot) : originalName;
  const rawExt = lastDot > 0 ? originalName.slice(lastDot).toLowerCase() : '.mp4';

  const safeExt = /^\.[a-z0-9]{1,8}$/.test(rawExt) ? rawExt : '.mp4';
  const safeBase = rawBase
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

  return `videos/${safeBase || 'clipe'}${safeExt}`;
}
