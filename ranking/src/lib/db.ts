import { neon } from '@neondatabase/serverless';
import { ensureAdminFromEnv, seedIfEmpty } from './seed';

export type SqlClient = ReturnType<typeof neon>;

declare global {
  // eslint-disable-next-line no-var
  var __desolaSql: SqlClient | undefined;
  // eslint-disable-next-line no-var
  var __desolaInitPromise: Promise<void> | undefined;
}

async function initSchema(sql: SqlClient): Promise<void> {
  await sql`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'USER',
      is_banned BOOLEAN NOT NULL DEFAULT FALSE,
      ban_reason TEXT,
      banned_at TIMESTAMPTZ,
      last_ip TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower ON users (LOWER(username))
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      ip_address TEXT,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS banned_ips (
      id SERIAL PRIMARY KEY,
      ip_address TEXT NOT NULL UNIQUE,
      reason TEXT,
      banned_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS videos (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT,
      video_url TEXT NOT NULL,
      thumbnail_url TEXT,
      mime_type TEXT NOT NULL DEFAULT 'video/mp4',
      file_size BIGINT NOT NULL DEFAULT 0,
      uploader_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      uploader_ip TEXT,
      score INTEGER NOT NULL DEFAULT 0,
      bom_count INTEGER NOT NULL DEFAULT 0,
      medio_count INTEGER NOT NULL DEFAULT 0,
      ruim_count INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ,
      deleted_at TIMESTAMPTZ,
      deleted_by INTEGER REFERENCES users(id) ON DELETE SET NULL
    )
  `;

  await sql`ALTER TABLE videos ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ`;
  await sql`ALTER TABLE videos ADD COLUMN IF NOT EXISTS deleted_by INTEGER REFERENCES users(id) ON DELETE SET NULL`;

  await sql`
    CREATE TABLE IF NOT EXISTS video_members (
      video_id INTEGER NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
      member_name TEXT NOT NULL,
      PRIMARY KEY (video_id, member_name)
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS votes (
      id SERIAL PRIMARY KEY,
      video_id INTEGER NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      voter_token TEXT NOT NULL,
      ip_address TEXT NOT NULL,
      device_fingerprint TEXT,
      vote_type TEXT NOT NULL CHECK (vote_type IN ('BOM', 'MEDIO', 'RUIM')),
      points INTEGER NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`ALTER TABLE votes ADD COLUMN IF NOT EXISTS device_fingerprint TEXT`;

  await sql`CREATE INDEX IF NOT EXISTS idx_videos_score ON videos(score DESC, created_at DESC)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_videos_created_at ON videos(created_at DESC)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_videos_rank_order ON videos(score DESC, bom_count DESC, created_at DESC, id DESC)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_videos_created_id ON videos(created_at DESC, id DESC)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_videos_deleted_at ON videos(deleted_at)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_video_members_member ON video_members(member_name)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_votes_video_user ON votes(video_id, user_id)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_votes_video_token ON votes(video_id, voter_token)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_votes_video_ip ON votes(video_id, ip_address)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_votes_video_device ON votes(video_id, device_fingerprint)`;
}

export async function getDb(): Promise<SqlClient> {
  const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL não configurada. Conecte o Neon Postgres nas variáveis de ambiente.'
    );
  }

  if (!globalThis.__desolaSql) {
    globalThis.__desolaSql = neon(connectionString);
  }
  const sql = globalThis.__desolaSql;

  if (!globalThis.__desolaInitPromise) {
    globalThis.__desolaInitPromise = (async () => {
      await initSchema(sql);
      await ensureAdminFromEnv(sql);
      await seedIfEmpty(sql);
    })().catch((err) => {
      globalThis.__desolaInitPromise = undefined;
      throw err;
    });
  }

  await globalThis.__desolaInitPromise;
  return sql;
}
