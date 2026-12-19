import type { SqlClient } from './db';
import { toPlayableMediaUrl } from './blob';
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

export interface RawVideoRow {
  id: number;
  title: string;
  description: string | null;
  video_url: string;
  thumbnail_url: string | null;
  uploader_id: number;
  uploader_username: string;
  score: number;
  bom_count: number;
  medio_count: number;
  ruim_count: number;
  created_at: string | Date;
}

export async function getMembersMap(
  sql: SqlClient,
  videoIds: number[]
): Promise<Map<number, DesolaMember[]>> {
  const map = new Map<number, DesolaMember[]>();
  if (videoIds.length === 0) return map;

  const rows = (await sql`
    SELECT video_id, member_name
    FROM video_members
    WHERE video_id = ANY(${videoIds}::int[])
  `) as Array<{ video_id: number; member_name: string }>;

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

export async function getUserVotesMap(
  sql: SqlClient,
  videoIds: number[],
  userId: number | null,
  voterToken: string | null,
  deviceFingerprint?: string | null
): Promise<Map<number, VoteType>> {
  const map = new Map<number, VoteType>();
  if (videoIds.length === 0) return map;

  let rows: Array<{ video_id: number; vote_type: VoteType }> = [];

  if (userId !== null) {
    rows = (await sql`
      SELECT video_id, vote_type
      FROM votes
      WHERE video_id = ANY(${videoIds}::int[])
        AND user_id = ${userId}
    `) as Array<{ video_id: number; vote_type: VoteType }>;
  } else if (voterToken && deviceFingerprint) {
    rows = (await sql`
      SELECT video_id, vote_type
      FROM votes
      WHERE video_id = ANY(${videoIds}::int[])
        AND user_id IS NULL
        AND (voter_token = ${voterToken} OR device_fingerprint = ${deviceFingerprint})
    `) as Array<{ video_id: number; vote_type: VoteType }>;
  } else if (voterToken) {
    rows = (await sql`
      SELECT video_id, vote_type
      FROM votes
      WHERE video_id = ANY(${videoIds}::int[])
        AND user_id IS NULL
        AND voter_token = ${voterToken}
    `) as Array<{ video_id: number; vote_type: VoteType }>;
  } else if (deviceFingerprint) {
    rows = (await sql`
      SELECT video_id, vote_type
      FROM votes
      WHERE video_id = ANY(${videoIds}::int[])
        AND user_id IS NULL
        AND device_fingerprint = ${deviceFingerprint}
    `) as Array<{ video_id: number; vote_type: VoteType }>;
  }

  for (const r of rows) {
    if (!map.has(r.video_id)) {
      map.set(r.video_id, r.vote_type);
    }
  }

  return map;
}

export async function hydrateVideos(
  sql: SqlClient,
  rows: RawVideoRow[],
  userId: number | null,
  voterToken: string | null,
  deviceFingerprint?: string | null
): Promise<VideoDTO[]> {
  const ids = rows.map((r) => r.id);
  const [membersMap, votesMap] = await Promise.all([
    getMembersMap(sql, ids),
    getUserVotesMap(sql, ids, userId, voterToken, deviceFingerprint),
  ]);

  return rows.map((r) => ({
    id: Number(r.id),
    title: r.title,
    description: r.description,
    videoUrl: toPlayableMediaUrl(r.video_url) || r.video_url,
    thumbnailUrl: toPlayableMediaUrl(r.thumbnail_url ?? null),
    members: membersMap.get(r.id) || [],
    uploader: {
      id: Number(r.uploader_id),
      username: r.uploader_username,
    },
    score: Number(r.score),
    bomCount: Number(r.bom_count),
    medioCount: Number(r.medio_count),
    ruimCount: Number(r.ruim_count),
    totalVotes: Number(r.bom_count) + Number(r.medio_count) + Number(r.ruim_count),
    userVote: votesMap.get(r.id) ?? null,
    createdAt: new Date(r.created_at).toISOString(),
  }));
}
