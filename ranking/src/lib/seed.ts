import type { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './password';
import { VOTE_POINTS } from './constants';

export function seedIfEmpty(db: DatabaseSync): void {
  const countRow = db.prepare('SELECT COUNT(*) as total FROM users').get() as { total: number };
  if (countRow && countRow.total > 0) {
    return;
  }

  const adminUsername = process.env.ADMIN_USERNAME || 'admin';
  const adminPassword = process.env.ADMIN_PASSWORD || 'desola123';

  const now = Date.now();
  const hour = 3600 * 1000;

  db.exec('BEGIN');
  try {
    const insertUser = db.prepare(`
      INSERT INTO users (username, password_hash, role, last_ip, created_at)
      VALUES (?, ?, ?, ?, ?)
    `);

    const adminRes = insertUser.run(
      adminUsername,
      hashPassword(adminPassword),
      'ADMIN',
      '127.0.0.1',
      new Date(now - 72 * hour).toISOString()
    );
    const adminId = Number(adminRes.lastInsertRowid);

    const desolerRes = insertUser.run(
      'desoler_raiz',
      hashPassword('123456'),
      'USER',
      '192.168.1.42',
      new Date(now - 48 * hour).toISOString()
    );
    const desolerId = Number(desolerRes.lastInsertRowid);

    const arquibancadaRes = insertUser.run(
      'arquibancada_fc',
      hashPassword('123456'),
      'USER',
      '10.0.0.15',
      new Date(now - 24 * hour).toISOString()
    );
    const arquibancadaId = Number(arquibancadaRes.lastInsertRowid);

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
