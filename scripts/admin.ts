import { getDb, id, now, audit, transaction } from '../lib/server/store';
import { hashPassword } from '../lib/server/auth';

const email = process.env.NC_ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.NC_ADMIN_PASSWORD;
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password || password.length < 12 || password.length > 1024) {
  console.error('Explicit setup required: set NC_ADMIN_EMAIL and NC_ADMIN_PASSWORD (12+ characters), then run the admin setup command.');
  process.exitCode = 1;
} else {
  transaction(() => {
    const db = getDb();
    const existing = db.prepare('SELECT id FROM users WHERE email=?').get(email) as { id: string } | undefined;
    if (existing) throw new Error('That email already exists. Use the authenticated admin role management workflow.');
    const userId = id();
    db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?)').run(userId, 'Site Super Administrator', email, hashPassword(password), 'admin', 1, now());
    audit(userId, 'admin.bootstrap', userId);
  });
  console.log('Administrator created. Sign in using the explicitly configured credentials.');
}
