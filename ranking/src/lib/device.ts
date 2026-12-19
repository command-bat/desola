'use client';

let cachedDeviceHash: string | null = null;

function fallbackHash(input: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${part1}${part2}${part1}${part2}`;
}

export async function getDeviceHash(): Promise<string> {
  if (cachedDeviceHash) return cachedDeviceHash;
  if (typeof window === 'undefined') return '';

  const parts: string[] = [
    navigator.userAgent || '',
    navigator.platform || '',
    navigator.language || '',
    String(navigator.hardwareConcurrency || ''),
    String(navigator.maxTouchPoints || 0),
    `${window.screen?.width || 0}x${window.screen?.height || 0}x${window.screen?.colorDepth || 0}`,
    String(window.devicePixelRatio || 1),
    Intl.DateTimeFormat().resolvedOptions().timeZone || '',
  ];

  try {
    const canvas = document.createElement('canvas');
    canvas.width = 180;
    canvas.height = 36;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.textBaseline = 'top';
      ctx.font = '14px Arial';
      ctx.fillStyle = '#FFD600';
      ctx.fillRect(0, 0, 180, 36);
      ctx.fillStyle = '#0D0D0D';
      ctx.fillText('DESOLA-DEVICE-FP', 6, 8);
      parts.push(canvas.toDataURL().slice(-80));
    }
  } catch {
    // Canvas bloqueado pelo navegador
  }

  const raw = parts.join('|');
  try {
    if (window.crypto?.subtle) {
      const encoded = new TextEncoder().encode(raw);
      const digest = await window.crypto.subtle.digest('SHA-256', encoded);
      const hex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      cachedDeviceHash = hex;
      return hex;
    }
  } catch {
    // Fallback abaixo
  }

  cachedDeviceHash = fallbackHash(raw);
  return cachedDeviceHash;
}
