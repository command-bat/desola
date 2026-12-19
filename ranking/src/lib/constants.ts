export const DESOLA_MEMBERS = [
  'Gil',
  'Certezas',
  'Piero',
  'Walace',
  'Capita',
  'VSR',
  'Octavio',
] as const;

export type DesolaMember = (typeof DESOLA_MEMBERS)[number];

export const MEMBER_STYLES: Record<
  DesolaMember,
  { bg: string; text: string; initials: string; roleLabel: string }
> = {
  Gil: {
    bg: '#FFD600',
    text: '#0D0D0D',
    initials: 'GL',
    roleLabel: 'Gilzão',
  },
  Certezas: {
    bg: '#0D0D0D',
    text: '#FFD600',
    initials: 'PC',
    roleLabel: 'Pedro Certezas',
  },
  Piero: {
    bg: '#2563EB',
    text: '#FFFFFF',
    initials: 'PR',
    roleLabel: 'Piero',
  },
  Walace: {
    bg: '#16A34A',
    text: '#FFFFFF',
    initials: 'WB',
    roleLabel: 'Walace Borges',
  },
  Capita: {
    bg: '#DC2626',
    text: '#FFFFFF',
    initials: 'CP',
    roleLabel: 'Caio Capita',
  },
  VSR: {
    bg: '#7C3AED',
    text: '#FFFFFF',
    initials: 'VR',
    roleLabel: 'Vitor Sérgio',
  },
  Octavio: {
    bg: '#EA580C',
    text: '#FFFFFF',
    initials: 'ON',
    roleLabel: 'Octavio Neto',
  },
};

export const VOTE_POINTS = {
  BOM: 2,
  MEDIO: 1,
  RUIM: -2,
} as const;

export type VoteType = keyof typeof VOTE_POINTS;

export const MAX_VIDEO_SIZE_BYTES = 150 * 1024 * 1024; // 150 MB
export const MAX_THUMB_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_VIDEO_EXTENSIONS = ['.mp4', '.webm', '.mov', '.m4v', '.ogg'] as const;
export const ALLOWED_THUMB_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'] as const;

export const OFFICIAL_LINKS = [
  { label: 'YouTube Oficial', href: 'https://www.youtube.com/@DeSolaOficial' },
  { label: 'Vídeos no YouTube', href: 'https://www.youtube.com/@DeSolaOficial/videos' },
  { label: 'Instagram', href: 'https://www.instagram.com/desolaoficial/' },
  { label: 'X (Twitter)', href: 'https://x.com/desolaoficial' },
  { label: 'Portal De Sola', href: 'https://portaldesola.com/' },
  { label: 'De Sola Blog', href: 'https://desola.blog/' },
  { label: 'Wikipedia', href: 'https://pt.wikipedia.org/wiki/De_Sola' },
] as const;
