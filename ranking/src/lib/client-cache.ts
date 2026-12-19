import type { VoteType } from '@/lib/constants';
import type { VideoItem, VoteUpdate } from '@/types/video';

const CACHE_PREFIX = 'desola:v1:';
const FEED_TTL_MS = 2 * 60 * 1000; // 2 minutos
const RANKING_TTL_MS = 2 * 60 * 1000; // 2 minutos
const AUTH_TTL_MS = 5 * 60 * 1000; // 5 minutos

export interface CachedFeedData {
  videos: VideoItem[];
  page: number;
  hasMore: boolean;
  stats: {
    totalVideos: number;
    totalVotes: number;
    topVideoTitle: string | null;
  };
  cachedAt: number;
}

export interface CachedRankingData {
  videos: VideoItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
  cachedAt: number;
}

export interface CachedMemberStat {
  member: string;
  videoCount: number;
  totalScore: number;
}

export interface CachedAuthUser {
  id: number;
  username: string;
  role: 'USER' | 'ADMIN';
  isBanned: boolean;
}

const memoryCache = new Map<string, unknown>();

function readEntry<T extends { cachedAt: number }>(key: string, ttlMs: number): T | null {
  const fullKey = CACHE_PREFIX + key;
  const now = Date.now();

  const mem = memoryCache.get(fullKey) as T | undefined;
  if (mem && now - mem.cachedAt < ttlMs) {
    return mem;
  }

  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(fullKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as T;
    if (!parsed || typeof parsed.cachedAt !== 'number' || now - parsed.cachedAt >= ttlMs) {
      window.localStorage.removeItem(fullKey);
      memoryCache.delete(fullKey);
      return null;
    }
    memoryCache.set(fullKey, parsed);
    return parsed;
  } catch {
    return null;
  }
}

function writeEntry<T extends { cachedAt: number }>(key: string, value: T): void {
  const fullKey = CACHE_PREFIX + key;
  memoryCache.set(fullKey, value);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(fullKey, JSON.stringify(value));
  } catch {
    // Ignora caso localStorage esteja cheio ou bloqueado
  }
}

function removeEntry(key: string): void {
  const fullKey = CACHE_PREFIX + key;
  memoryCache.delete(fullKey);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(fullKey);
  } catch {
    // Ignora
  }
}

export function buildFeedCacheKey(sort: string, member: string, q: string): string {
  return `feed:${sort}:${member}:${q.trim().toLowerCase()}`;
}

export function getCachedFeed(key: string): CachedFeedData | null {
  return readEntry<CachedFeedData>(key, FEED_TTL_MS);
}

export function setCachedFeed(key: string, data: Omit<CachedFeedData, 'cachedAt'>): void {
  writeEntry<CachedFeedData>(key, { ...data, cachedAt: Date.now() });
}

export function buildRankingCacheKey(member: string, page: number): string {
  return `ranking:${member}:p${page}`;
}

export function getCachedRanking(key: string): CachedRankingData | null {
  return readEntry<CachedRankingData>(key, RANKING_TTL_MS);
}

export function setCachedRanking(key: string, data: Omit<CachedRankingData, 'cachedAt'>): void {
  writeEntry<CachedRankingData>(key, { ...data, cachedAt: Date.now() });
}

export function getCachedMemberStats(): CachedMemberStat[] | null {
  const entry = readEntry<{ memberStats: CachedMemberStat[]; cachedAt: number }>(
    'ranking:memberStats',
    RANKING_TTL_MS
  );
  return entry ? entry.memberStats : null;
}

export function setCachedMemberStats(memberStats: CachedMemberStat[]): void {
  writeEntry('ranking:memberStats', { memberStats, cachedAt: Date.now() });
}

export function getCachedAuth(): { user: CachedAuthUser | null } | null {
  const entry = readEntry<{ user: CachedAuthUser | null; cachedAt: number }>(
    'auth:me',
    AUTH_TTL_MS
  );
  return entry ? { user: entry.user } : null;
}

export function setCachedAuth(user: CachedAuthUser | null): void {
  writeEntry('auth:me', { user, cachedAt: Date.now() });
}

export function clearCachedAuth(): void {
  removeEntry('auth:me');
}

export function invalidateVideosCache(): void {
  for (const key of Array.from(memoryCache.keys())) {
    if (
      key.startsWith(`${CACHE_PREFIX}feed:`) ||
      key.startsWith(`${CACHE_PREFIX}ranking:`)
    ) {
      memoryCache.delete(key);
    }
  }

  if (typeof window === 'undefined') return;
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (
        k &&
        (k.startsWith(`${CACHE_PREFIX}feed:`) || k.startsWith(`${CACHE_PREFIX}ranking:`))
      ) {
        toRemove.push(k);
      }
    }
    for (const k of toRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // Ignora
  }
}

export function patchVideoVoteInCache(videoId: number, update: VoteUpdate): void {
  const applyVideoPatch = (v: VideoItem): VideoItem =>
    v.id === videoId
      ? {
          ...v,
          score: update.score,
          bomCount: update.bomCount,
          medioCount: update.medioCount,
          ruimCount: update.ruimCount,
          totalVotes: update.totalVotes,
          userVote: update.userVote,
        }
      : v;

  const deltaVotes = update.deltaTotalVotes ?? 0;

  if (typeof window !== 'undefined') {
    try {
      for (let i = 0; i < window.localStorage.length; i++) {
        const fullKey = window.localStorage.key(i);
        if (!fullKey) continue;

        if (fullKey.startsWith(`${CACHE_PREFIX}feed:`)) {
          const raw = window.localStorage.getItem(fullKey);
          if (!raw) continue;
          const parsed = JSON.parse(raw) as CachedFeedData;
          if (!Array.isArray(parsed.videos)) continue;
          const next: CachedFeedData = {
            ...parsed,
            videos: parsed.videos.map(applyVideoPatch),
            stats: parsed.stats
              ? {
                  ...parsed.stats,
                  totalVotes: Math.max(0, parsed.stats.totalVotes + deltaVotes),
                }
              : parsed.stats,
          };
          window.localStorage.setItem(fullKey, JSON.stringify(next));
          memoryCache.set(fullKey, next);
        } else if (fullKey.startsWith(`${CACHE_PREFIX}ranking:`) && !fullKey.endsWith('memberStats')) {
          const raw = window.localStorage.getItem(fullKey);
          if (!raw) continue;
          const parsed = JSON.parse(raw) as CachedRankingData;
          if (!Array.isArray(parsed.videos)) continue;
          const next: CachedRankingData = {
            ...parsed,
            videos: parsed.videos.map(applyVideoPatch),
          };
          window.localStorage.setItem(fullKey, JSON.stringify(next));
          memoryCache.set(fullKey, next);
        }
      }
    } catch {
      // Ignora
    }
  }

  removeEntry('ranking:memberStats');
}

export interface ScoreSnapshot {
  score: number;
  bomCount: number;
  medioCount: number;
  ruimCount: number;
  totalVotes: number;
  userVote: VoteType | null;
}

const pendingVotes = new Set<number>();

export function markVotePending(videoId: number): void {
  pendingVotes.add(videoId);
}

export function clearVotePending(videoId: number): void {
  pendingVotes.delete(videoId);
}

export function isVotePending(videoId: number): boolean {
  return pendingVotes.has(videoId);
}

export function patchScoresBatchInCache(
  scoresMap: Record<number, ScoreSnapshot>,
  deletedIds: number[] = [],
  stats?: { totalVideos: number; totalVotes: number; topVideoTitle: string | null }
): void {
  const deletedSet = new Set(deletedIds);

  const applyList = (list: VideoItem[]): VideoItem[] =>
    list
      .filter((v) => !deletedSet.has(v.id))
      .map((v) => {
        const snap = scoresMap[v.id];
        return snap ? { ...v, ...snap } : v;
      });

  if (typeof window !== 'undefined') {
    try {
      for (let i = 0; i < window.localStorage.length; i++) {
        const fullKey = window.localStorage.key(i);
        if (!fullKey) continue;

        if (fullKey.startsWith(`${CACHE_PREFIX}feed:`)) {
          const raw = window.localStorage.getItem(fullKey);
          if (!raw) continue;
          const parsed = JSON.parse(raw) as CachedFeedData;
          if (!Array.isArray(parsed.videos)) continue;
          const next: CachedFeedData = {
            ...parsed,
            videos: applyList(parsed.videos),
            stats: stats ?? parsed.stats,
          };
          window.localStorage.setItem(fullKey, JSON.stringify(next));
          memoryCache.set(fullKey, next);
        } else if (fullKey.startsWith(`${CACHE_PREFIX}ranking:`) && !fullKey.endsWith('memberStats')) {
          const raw = window.localStorage.getItem(fullKey);
          if (!raw) continue;
          const parsed = JSON.parse(raw) as CachedRankingData;
          if (!Array.isArray(parsed.videos)) continue;
          const next: CachedRankingData = {
            ...parsed,
            videos: applyList(parsed.videos),
          };
          window.localStorage.setItem(fullKey, JSON.stringify(next));
          memoryCache.set(fullKey, next);
        }
      }
    } catch {
      // Ignora
    }
  }
}

export function broadcastVoteUpdate(videoId: number, update: VoteUpdate): void {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel('desola-votes');
    channel.postMessage({ type: 'vote-updated', videoId, update });
    channel.close();
  } catch {
    // Ignora
  }
}
