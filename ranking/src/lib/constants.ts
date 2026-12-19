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

export const AUTH_VOTE_POINTS = {
  BOM: 2,
  MEDIO: 1,
  RUIM: -2,
} as const;

export const GUEST_VOTE_POINTS = {
  BOM: 1,
  MEDIO: 0,
  RUIM: -1,
} as const;

export const VOTE_POINTS = AUTH_VOTE_POINTS;

export type VoteType = keyof typeof AUTH_VOTE_POINTS;

export function getVotePoints(voteType: VoteType, isAuthenticated: boolean): number {
  return isAuthenticated ? AUTH_VOTE_POINTS[voteType] : GUEST_VOTE_POINTS[voteType];
}

export const MAX_VIDEO_SIZE_BYTES = 150 * 1024 * 1024; // 150 MB
export const MAX_THUMB_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_VIDEO_EXTENSIONS = ['.mp4', '.webm', '.mov', '.m4v', '.ogg'] as const;
export const ALLOWED_THUMB_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'] as const;

export const OFFICIAL_LINKS = [
  { label: 'YouTube Oficial', href: 'https://www.youtube.com/@DeSolaOficial' },
  { label: 'Vídeos no YouTube', href: 'https://www.youtube.com/@DeSolaOficial/videos' },
  { label: 'Instagram', href: 'https://www.instagram.com/desolaoficial/' },
  { label: 'X (Twitter)', href: 'https://x.com/desolaoficial' },
] as const;
