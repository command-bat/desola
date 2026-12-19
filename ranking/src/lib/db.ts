import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ensureAdminFromEnv, seedIfEmpty } from './seed';

export const DATA_DIR = path.resolve(process.cwd(), process.env.DATA_DIR || './data');
export const UPLOADS_DIR = path.resolve(process.cwd(), process.env.UPLOADS_DIR || path.join(DATA_DIR, 'uploads'));
export const DB_PATH = path.resolve(process.cwd(), process.env.DATABASE_PATH || path.join(DATA_DIR, 'desola.db'));

declare global {
  // eslint-disable-next-line no-var
  var __desolaDb: DatabaseSync | undefined;
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'USER',
      is_banned INTEGER NOT NULL DEFAULT 0,
      ban_reason TEXT,
      banned_at TEXT,
      last_ip TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      ip_address TEXT,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS banned_ips (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ip_address TEXT NOT NULL UNIQUE,
      reason TEXT,
      banned_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS videos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      filename TEXT NOT NULL,
      thumbnail_filename TEXT,
      mime_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      uploader_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      uploader_ip TEXT,
      score INTEGER NOT NULL DEFAULT 0,
      bom_count INTEGER NOT NULL DEFAULT 0,
      medio_count INTEGER NOT NULL DEFAULT 0,
      ruim_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT
    );

    CREATE TABLE IF NOT EXISTS video_members (
      video_id INTEGER NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
      member_name TEXT NOT NULL,
      PRIMARY KEY (video_id, member_name)
    );

    CREATE TABLE IF NOT EXISTS votes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      video_id INTEGER NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      voter_token TEXT NOT NULL,
      ip_address TEXT NOT NULL,
      vote_type TEXT NOT NULL CHECK (vote_type IN ('BOM', 'MEDIO', 'RUIM')),
      points INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_videos_score ON videos(score DESC, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_videos_created_at ON videos(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_video_members_member ON video_members(member_name);
    CREATE INDEX IF NOT EXISTS idx_votes_video_user ON votes(video_id, user_id);
    CREATE INDEX IF NOT EXISTS idx_votes_video_token ON votes(video_id, voter_token);
    CREATE INDEX IF NOT EXISTS idx_votes_video_ip ON votes(video_id, ip_address);
  `);
}

export function getDb(): DatabaseSync {
  if (globalThis.__desolaDb) {
    return globalThis.__desolaDb;
  }

  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

  const db = new DatabaseSync(DB_PATH);
  initSchema(db);
  ensureAdminFromEnv(db);
  seedIfEmpty(db);

  globalThis.__desolaDb = db;
  return db;
}
