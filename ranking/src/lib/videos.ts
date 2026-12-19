import type { DatabaseSync } from 'node:sqlite';
import { DESOLA_MEMBERS, DesolaMember, VoteType } from './constants';

export interface VideoDTO {
  id: number;
  title: string;
  description: string | null;
  videoUrl: string;
  thumbnailUrl: string | null;
  members: DesolaMember[];
  uploader: {
    id: number;
    username: string;
  };
  score: number;
  bomCount: number;
  medioCount: number;
  ruimCount: number;
  totalVotes: number;
  userVote: VoteType | null;
  createdAt: string;
}

interface RawVideoRow {
  id: number;
  title: string;
  description: string | null;
  filename: string;
  thumbnail_filename: string | null;
  uploader_id: number;
  uploader_username: string;
  score: number;
  bom_count: number;
  medio_count: number;
  ruim_count: number;
  created_at: string;
}

export function getMembersMap(db: DatabaseSync, videoIds: number[]): Map<number, DesolaMember[]> {
  const map = new Map<number, DesolaMember[]>();
  if (videoIds.length === 0) return map;

  const placeholders = videoIds.map(() => '?').join(', ');
  const rows = db
    .prepare(`SELECT video_id, member_name FROM video_members WHERE video_id IN (${placeholders})`)
    .all(...videoIds) as Array<{ video_id: number; member_name: string }>;

  const orderMap = new Map<string, number>(DESOLA_MEMBERS.map((m, idx) => [m, idx]));

  for (const r of rows) {
    const list = map.get(r.video_id) || [];
    list.push(r.member_name as DesolaMember);
    map.set(r.video_id, list);
  }

  for (const [vid, list] of map.entries()) {
    list.sort((a, b) => (orderMap.get(a) ?? 99) - (orderMap.get(b) ?? 99));
    map.set(vid, list);
  }

  return map;
}

export function getUserVotesMap(
  db: DatabaseSync,
  videoIds: number[],
  userId: number | null,
  voterToken: string | null,
  ipAddress: string
): Map<number, VoteType> {
  const map = new Map<number, VoteType>();
  if (videoIds.length === 0) return map;

  const placeholders = videoIds.map(() => '?').join(', ');

  let rows: Array<{ video_id: number; vote_type: VoteType }> = [];
  if (userId !== null) {
    if (voterToken) {
      rows = db
        .prepare(
          `SELECT video_id, vote_type FROM votes WHERE video_id IN (${placeholders}) AND (user_id = ? OR voter_token = ?)`
        )
        .all(...videoIds, userId, voterToken) as Array<{ video_id: number; vote_type: VoteType }>;
    } else {
      rows = db
        .prepare(`SELECT video_id, vote_type FROM votes WHERE video_id IN (${placeholders}) AND user_id = ?`)
        .all(...videoIds, userId) as Array<{ video_id: number; vote_type: VoteType }>;
    }
  } else {
    if (voterToken) {
      rows = db
        .prepare(
          `SELECT video_id, vote_type FROM votes WHERE video_id IN (${placeholders}) AND (voter_token = ? OR (user_id IS NULL AND ip_address = ?))`
        )
        .all(...videoIds, voterToken, ipAddress) as Array<{ video_id: number; vote_type: VoteType }>;
    } else {
      rows = db
        .prepare(
          `SELECT video_id, vote_type FROM votes WHERE video_id IN (${placeholders}) AND user_id IS NULL AND ip_address = ?`
        )
        .all(...videoIds, ipAddress) as Array<{ video_id: number; vote_type: VoteType }>;
    }
  }

  for (const r of rows) {
    if (!map.has(r.video_id)) {
      map.set(r.video_id, r.vote_type);
    }
  }

  return map;
}

export function hydrateVideos(
  db: DatabaseSync,
  rows: RawVideoRow[],
  userId: number | null,
  voterToken: string | null,
  ipAddress: string
): VideoDTO[] {
  const ids = rows.map((r) => r.id);
  const membersMap = getMembersMap(db, ids);
  const votesMap = getUserVotesMap(db, ids, userId, voterToken, ipAddress);

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    videoUrl: `/api/uploads/${encodeURIComponent(r.filename)}`,
    thumbnailUrl: r.thumbnail_filename ? `/api/uploads/${encodeURIComponent(r.thumbnail_filename)}` : null,
    members: membersMap.get(r.id) || [],
    uploader: {
      id: r.uploader_id,
      username: r.uploader_username,
    },
    score: r.score,
    bomCount: r.bom_count,
    medioCount: r.medio_count,
    ruimCount: r.ruim_count,
    totalVotes: r.bom_count + r.medio_count + r.ruim_count,
    userVote: votesMap.get(r.id) ?? null,
    createdAt: r.created_at,
  }));
}
