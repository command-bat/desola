import { randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { hashPassword, verifyPassword } from './password';
import { VOTE_POINTS } from './constants';

export function ensureAdminFromEnv(db: DatabaseSync): void {
  const adminUsername = process.env.ADMIN_USERNAME?.trim();
  const adminPassword = process.env.ADMIN_PASSWORD;

  if (!adminUsername || !adminPassword) {
    console.warn('ADMIN_USERNAME ou ADMIN_PASSWORD não definidos no .env');
    return;
  }

  const existingAdmin = db
    .prepare(`SELECT id, username, password_hash FROM users WHERE role = 'ADMIN' ORDER BY id ASC LIMIT 1`)
    .get() as { id: number; username: string; password_hash: string } | undefined;

  if (!existingAdmin) {
    db.prepare(`
      INSERT INTO users (username, password_hash, role, last_ip, created_at)
      VALUES (?, ?, 'ADMIN', '127.0.0.1', ?)
    `).run(adminUsername, hashPassword(adminPassword), new Date().toISOString());
    return;
  }

  const usernameChanged = existingAdmin.username !== adminUsername;
  const passwordChanged = !verifyPassword(adminPassword, existingAdmin.password_hash);

  if (usernameChanged || passwordChanged) {
    db.prepare(`
      UPDATE users SET username = ?, password_hash = ? WHERE id = ?
    `).run(
      adminUsername,
      passwordChanged ? hashPassword(adminPassword) : existingAdmin.password_hash,
      existingAdmin.id
    );
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(existingAdmin.id);
  }

  if (process.env.SEED_DEMO_DATA === 'true' && process.env.DEMO_USER_PASSWORD) {
    const demoPass = process.env.DEMO_USER_PASSWORD;
    const demoUsers = db
      .prepare(`SELECT id, password_hash FROM users WHERE username IN ('desoler_raiz', 'arquibancada_fc')`)
      .all() as Array<{ id: number; password_hash: string }>;

    for (const u of demoUsers) {
      if (!verifyPassword(demoPass, u.password_hash)) {
        db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
          hashPassword(demoPass),
          u.id
        );
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);
      }
    }
  }
}

export function seedIfEmpty(db: DatabaseSync): void {
  if (process.env.SEED_DEMO_DATA !== 'true') {
    return;
  }

  const countRow = db.prepare('SELECT COUNT(*) as total FROM videos').get() as { total: number };
  if (countRow && countRow.total > 0) {
    return;
  }

  const demoPassword = process.env.DEMO_USER_PASSWORD || randomBytes(16).toString('hex');
  const now = Date.now();
  const hour = 3600 * 1000;

  db.exec('BEGIN');
  try {
    const getOrCreateDemoUser = (username: string, lastIp: string, createdAt: string): number => {
      const existing = db
        .prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?)')
        .get(username) as { id: number } | undefined;
      if (existing) return existing.id;

      const res = db
        .prepare(
          `INSERT INTO users (username, password_hash, role, last_ip, created_at)
           VALUES (?, ?, 'USER', ?, ?)`
        )
        .run(username, hashPassword(demoPassword), lastIp, createdAt);
      return Number(res.lastInsertRowid);
    };

    const desolerId = getOrCreateDemoUser(
      'desoler_raiz',
      '192.168.1.42',
      new Date(now - 48 * hour).toISOString()
    );
    const arquibancadaId = getOrCreateDemoUser(
      'arquibancada_fc',
      '10.0.0.15',
      new Date(now - 24 * hour).toISOString()
    );

    const adminRow = db
      .prepare(`SELECT id FROM users WHERE role = 'ADMIN' ORDER BY id ASC LIMIT 1`)
      .get() as { id: number } | undefined;
    const adminId = adminRow?.id ?? desolerId;

    const insertVideo = db.prepare(`
      INSERT INTO videos (
        title, description, filename, mime_type, file_size,
        uploader_id, uploader_ip, score, bom_count, medio_count, ruim_count, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertMember = db.prepare(`
      INSERT INTO video_members (video_id, member_name) VALUES (?, ?)
    `);

    const insertVote = db.prepare(`
      INSERT INTO votes (video_id, user_id, voter_token, ip_address, vote_type, points, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const seedVideos = [
      {
        title: 'Gil perdendo a linha no De Sola a Dez',
        description: 'Aquele momento clássico em que o Gilzão não aguenta a pressão da bancada e solta o verbo.',
        filename: 'seed-gil.mp4',
        uploaderId: desolerId,
        uploaderIp: '192.168.1.42',
        members: ['Gil', 'Certezas'],
        createdAt: new Date(now - 18 * hour).toISOString(),
        votes: [
          { token: 'seed-token-1', ip: '198.51.100.11', type: 'BOM' as const },
          { token: 'seed-token-2', ip: '198.51.100.12', type: 'BOM' as const },
          { token: 'seed-token-3', ip: '198.51.100.13', type: 'BOM' as const },
        ],
      },
      {
        title: 'Certezas cravando a maior zika da temporada',
        description: 'Pedro Certezas garantiu que o time não perdia mais no campeonato. Deu ruim cinco minutos depois.',
        filename: 'seed-certezas.mp4',
        uploaderId: arquibancadaId,
        uploaderIp: '10.0.0.15',
        members: ['Certezas', 'Piero'],
        createdAt: new Date(now - 12 * hour).toISOString(),
        votes: [
          { token: 'seed-token-4', ip: '198.51.100.21', type: 'BOM' as const },
          { token: 'seed-token-5', ip: '198.51.100.22', type: 'BOM' as const },
        ],
      },
      {
        title: 'Resenha lendária: Walace e Capita imitando técnicos',
        description: 'Imitação absurda na concentração antes da transmissão ao vivo.',
        filename: 'seed-resenha.mp4',
        uploaderId: desolerId,
        uploaderIp: '192.168.1.42',
        members: ['Walace', 'Capita'],
        createdAt: new Date(now - 6 * hour).toISOString(),
        votes: [
          { token: 'seed-token-6', ip: '198.51.100.31', type: 'BOM' as const },
          { token: 'seed-token-7', ip: '198.51.100.32', type: 'MEDIO' as const },
          { token: 'seed-token-8', ip: '198.51.100.33', type: 'RUIM' as const },
        ],
      },
      {
        title: 'VSR e Octavio no debate mais acalorado do ano',
        description: null,
        filename: 'seed-debate.mp4',
        uploaderId: adminId,
        uploaderIp: '127.0.0.1',
        members: ['VSR', 'Octavio', 'Gil'],
        createdAt: new Date(now - 2 * hour).toISOString(),
        votes: [
          { token: 'seed-token-9', ip: '198.51.100.41', type: 'MEDIO' as const },
          { token: 'seed-token-10', ip: '198.51.100.42', type: 'MEDIO' as const },
          { token: 'seed-token-11', ip: '198.51.100.43', type: 'RUIM' as const },
          { token: 'seed-token-12', ip: '198.51.100.44', type: 'RUIM' as const },
        ],
      },
    ];

    for (const v of seedVideos) {
      let score = 0;
      let bom = 0;
      let medio = 0;
      let ruim = 0;

      for (const vt of v.votes) {
        score += VOTE_POINTS[vt.type];
        if (vt.type === 'BOM') bom++;
        else if (vt.type === 'MEDIO') medio++;
        else ruim++;
      }

      const vRes = insertVideo.run(
        v.title,
        v.description,
        v.filename,
        'video/mp4',
        120000,
        v.uploaderId,
        v.uploaderIp,
        score,
        bom,
        medio,
        ruim,
        v.createdAt
      );
      const videoId = Number(vRes.lastInsertRowid);

      for (const m of v.members) {
        insertMember.run(videoId, m);
      }

      for (const vt of v.votes) {
        insertVote.run(
          videoId,
          null,
          vt.token,
          vt.ip,
          vt.type,
          VOTE_POINTS[vt.type],
          v.createdAt
        );
      }
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
