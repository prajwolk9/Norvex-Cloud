import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readdirSync, statSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { backupDatabase } from '../scripts/backup';

const PW_HASH = 'scrypt$32768$8$1$abc123def456$fictionalsalt$7890abcdef';
const ROOT = mkdtempSync(join(tmpdir(), 'nc-backup-test-'));
const dirs: string[] = [];
const opened: DatabaseSync[] = [];

function makeSite(siteId = 'site-test') {
  const directory = join(ROOT, `site-${dirs.length}-${Math.random().toString(36).slice(2)}`);
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  writeFileSync(join(directory, 'site-id'), siteId, { mode: 0o600 });
  const db = new DatabaseSync(join(directory, 'platform.sqlite'));
  opened.push(db);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA user_version=3;');
  db.exec('CREATE TABLE users(id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL,role TEXT NOT NULL,created_at TEXT NOT NULL);');
  db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?)').run('u1', 'Test User', 'u1@example.test', PW_HASH, 'candidate', '2026-01-01T00:00:00Z');
  dirs.push(directory);
  return { directory, db };
}

function rows(path: string): unknown[] {
  const check = new DatabaseSync(path, { readOnly: true });
  try { return check.prepare('SELECT * FROM users ORDER BY id').all(); }
  finally { check.close(); }
}

test('backup: WAL uncheckpointed data, integrity, schema, permissions, isolation', async () => {
  const { directory, db } = makeSite();
  mkdirSync(join(directory, 'uploads'), { recursive: true });
  writeFileSync(join(directory, 'uploads', 'resume.pdf'), 'uploaded-bytes');
  // committed but uncheckpointed row stays in WAL: keep source connection open
  db.exec('BEGIN IMMEDIATE;');
  db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?)').run('u2', 'Wal User', 'u2@example.test', PW_HASH, 'reviewer', '2026-01-02T00:00:00Z');
  db.exec('COMMIT;');

  const backupPath = await backupDatabase(directory, 'site-test');
  assert.ok(existsSync(backupPath));
  assert.equal((db.prepare('PRAGMA journal_mode').get() as { journal_mode: string }).journal_mode, 'wal');
  assert.ok(!existsSync(backupPath + '-wal') && !existsSync(backupPath + '-shm'));
  const backupsDir = join(directory, 'backups');
  assert.equal(readdirSync(backupsDir).length, 1);
  assert.equal(statSync(backupPath).mode & 0o777, 0o600);
  assert.equal(statSync(backupsDir).mode & 0o777, 0o700);

  const check = new DatabaseSync(backupPath, { readOnly: true });
  const quick = check.prepare('PRAGMA quick_check').get() as { quick_check: string };
  const version = (check.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
  check.close();
  assert.equal(quick.quick_check, 'ok');
  assert.equal(version, 3);

  const backedUp = rows(backupPath) as { id: string; password_hash: string }[];
  assert.deepEqual(backedUp.map((r) => r.id), ['u1', 'u2']);
  assert.equal(backedUp[0].password_hash, PW_HASH);
  assert.ok(!readdirSync(backupsDir).some((f) => f.includes('resume')));
  assert.ok(existsSync(join(directory, 'uploads', 'resume.pdf')));
  assert.equal(statSync(join(directory, 'site-id')).mode & 0o777, 0o600);
  assert.equal((await import('node:fs')).readFileSync(join(directory, 'site-id'), 'utf8'), 'site-test');

  // source still writeable and unchanged by backup
  db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?)').run('u3', 'After User', 'u3@example.test', PW_HASH, 'operator', '2026-01-03T00:00:00Z');
  assert.equal(rows(join(directory, 'platform.sqlite')).length, 3);

  const secondPath = await backupDatabase(directory, 'site-test');
  assert.notEqual(secondPath, backupPath);
  assert.equal(readdirSync(backupsDir).length, 2);
  assert.deepEqual((rows(secondPath) as { id: string }[]).map((r) => r.id), ['u1', 'u2', 'u3']);
  assert.deepEqual((rows(backupPath) as { id: string }[]).map((r) => r.id), ['u1', 'u2']); // first backup not modified
  db.close();
});

test('backup: tightens preexisting 0755 backups dir, never prunes retention files', async () => {
  const { directory, db } = makeSite();
  const backupsDir = join(directory, 'backups');
  mkdirSync(backupsDir, { recursive: true, mode: 0o755 });
  writeFileSync(join(backupsDir, 'older.sqlite'), 'older backup bytes');
  writeFileSync(join(backupsDir, 'stale.incomplete'), 'stale incomplete bytes');
  const backupPath = await backupDatabase(directory, 'site-test');
  assert.equal(statSync(backupsDir).mode & 0o777, 0o700, 'preexisting 0755 dir ends 0700');
  assert.ok(existsSync(join(backupsDir, 'older.sqlite')), 'previous backup kept');
  assert.ok(existsSync(join(backupsDir, 'stale.incomplete')), '.incomplete file kept');
  assert.equal(readdirSync(backupsDir).length, 3);
  assert.equal(statSync(backupPath).mode & 0o777, 0o600);
  assert.equal(rows(backupPath).length, 1, 'source DB backed up normally');
  db.close();
});

test('backup: wrong site marker rejected without output', async () => {
  const { directory, db } = makeSite('other-site');
  await assert.rejects(() => backupDatabase(directory, 'site-test'), /Site ID/);
  assert.ok(!existsSync(join(directory, 'backups')));
  db.close();
});

test('backup: missing site marker rejected without output', async () => {
  const { directory, db } = makeSite();
  rmSync(join(directory, 'site-id'));
  await assert.rejects(() => backupDatabase(directory, 'site-test'), /Site ID/);
  assert.ok(!existsSync(join(directory, 'backups')));
  db.close();
});

test('backup: nonexistent database rejected, no database created', async () => {
  const directory = join(ROOT, 'no-db');
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  writeFileSync(join(directory, 'site-id'), 'site-test', { mode: 0o600 });
  await assert.rejects(() => backupDatabase(directory, 'site-test'), /not found/);
  assert.ok(!existsSync(join(directory, 'platform.sqlite')));
  assert.ok(!existsSync(join(directory, 'backups')));
  dirs.push(directory);
});

test('backup: error message does not leak record text', async () => {
  const { directory, db } = makeSite();
  db.close();
  // Reject a mismatched marker without echoing its contents.
  writeFileSync(join(directory, 'site-id'), 'secret-site-value-xyz', { mode: 0o600 });
  await assert.rejects(
    () => backupDatabase(directory, 'site-test'),
    (error: Error) => !error.message.includes('secret-site-value-xyz') && !error.message.includes('u1@example.test'),
  );
});

after(() => {
  for (const db of opened) { try { db.close(); } catch { /* already closed */ } }
  rmSync(ROOT, { recursive: true, force: true });
});
