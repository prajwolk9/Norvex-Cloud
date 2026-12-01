import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { getDb, closeDb, id } from '../lib/server/store';
import { handleUpload, downloadFile } from '../lib/server/files';
import { MAX_ATTEMPT_FILES, MAX_ATTEMPT_BYTES, MAX_USER_FILE_BYTES, ATTEMPT_LIMIT_MESSAGE, USER_LIMIT_MESSAGE } from '../lib/upload-limits';
import type { User } from '../lib/types';

const MIB = 1024 * 1024;
const saved = { dir: process.env.NC_DATA_DIR, site: process.env.NC_SITE_ID };

function setup() {
  process.env.NC_DATA_DIR = mkdtempSync(join(tmpdir(), 'nc-uploads-'));
  process.env.NC_SITE_ID = 'uploads-test';
  const db = getDb();
  return db;
}
function cleanup(db: ReturnType<typeof getDb>) {
  const dir = resolve(process.env.NC_DATA_DIR!);
  closeDb();
  assert.ok(dir.startsWith(join(tmpdir(),'nc-uploads-')));
  rmSync(dir,{recursive:true,force:true});
  if (saved.dir === undefined) Reflect.deleteProperty(process.env, 'NC_DATA_DIR'); else process.env.NC_DATA_DIR = saved.dir;
  if (saved.site === undefined) Reflect.deleteProperty(process.env, 'NC_SITE_ID'); else process.env.NC_SITE_ID = saved.site;
}
function seedUser(db: ReturnType<typeof getDb>, user: User) {
  db.prepare('INSERT INTO users VALUES(?,?,?,?,?,1,?)').run(user.id, user.name, user.email, 'scrypt:x:y', user.role, new Date().toISOString());
}
function seedAttempt(db: ReturnType<typeof getDb>, userId: string) {
  const attemptId = id(), assessmentId=id();
  db.prepare('INSERT INTO assessments VALUES(?,?)').run(assessmentId, '{}');
  db.prepare('INSERT INTO attempts VALUES(?,?,?,?,?)').run(attemptId, userId, assessmentId, null, JSON.stringify({ status: 'draft', files: [], revision: 0 }));
  return attemptId;
}
const upload = (user: User, attemptId: string, bytes = 'x', name = 'note.txt') => {
  const form = new FormData(); form.set('file', new File([bytes], name, { type: 'text/plain' }));
  return handleUpload(new Request('http://localhost:3002/upload', { method: 'POST', body: form }), user, attemptId);
};
const snapshot = (db: ReturnType<typeof getDb>, userId: string, attemptId: string) => ({
  rows: Number(db.prepare('SELECT COUNT(*) c FROM files WHERE attempt_id=?').get(attemptId)?.c),
  audit: Number(db.prepare("SELECT COUNT(*) c FROM audit WHERE action='file.upload'").get()?.c),
  revision: JSON.parse(String(db.prepare('SELECT data FROM attempts WHERE id=?').get(attemptId)?.data)).revision,
  disk: existsSync(join(process.env.NC_DATA_DIR!, 'files')) ? readdirSync(join(process.env.NC_DATA_DIR!, 'files')).length : 0,
});

test('attempt file-count cap: MAX_ATTEMPT_FILES accepted, next rejected with no side effects', async () => {
  const db = setup();
  try {
    const user: User = { id: id(), name: 'Count Candidate', email: 'count@example.test', role: 'candidate', emailVerified: true };
    seedUser(db, user);
    const attemptId = seedAttempt(db, user.id);
    for (let n = 0; n < MAX_ATTEMPT_FILES; n++) assert.equal((await upload(user, attemptId, `file ${n}`)).status, 200);
    const before = snapshot(db, user.id, attemptId);
    assert.equal(before.rows, MAX_ATTEMPT_FILES);
    const rejected = await upload(user, attemptId, 'one too many');
    assert.equal(rejected.status, 413);
    assert.equal((await rejected.json()).error, ATTEMPT_LIMIT_MESSAGE);
    assert.deepEqual(snapshot(db, user.id, attemptId), before);
    const first = String(db.prepare('SELECT id FROM files WHERE attempt_id=? LIMIT 1').get(attemptId)?.id);
    assert.equal(downloadFile(new Request('http://localhost:3002'), user, first).status, 200);
  } finally { cleanup(db); }
});

test('attempt aggregate byte cap: seeded metadata at MAX_ATTEMPT_BYTES-2 rejects a 3-byte upload', async () => {
  const db = setup();
  try {
    const user: User = { id: id(), name: 'Byte Candidate', email: 'bytes@example.test', role: 'candidate', emailVerified: true };
    seedUser(db, user);
    const attemptId = seedAttempt(db, user.id);
    // Fixture: only the files.size column drives quota checks, so we seed realistic
    // historical row metadata without writing 20+ MiB of real bytes to disk.
    const parts = [5 * MIB, 5 * MIB, 5 * MIB, 5 * MIB, MAX_ATTEMPT_BYTES - 2 - 20 * MIB];
    for (const size of parts) db.prepare('INSERT INTO files VALUES(?,?,?,?,?,?,?,?)').run(id(), user.id, attemptId, 'past.bin', '/nonexistent', 'application/octet-stream', size, new Date().toISOString());
    const before = snapshot(db, user.id, attemptId);
    const rejected = await upload(user, attemptId, 'abc');
    assert.equal(rejected.status, 413);
    assert.equal((await rejected.json()).error, ATTEMPT_LIMIT_MESSAGE);
    assert.deepEqual(snapshot(db, user.id, attemptId), before);
  } finally { cleanup(db); }
});

test('user aggregate cap: 100 MiB blocks owner, fresh user unaffected', async () => {
  const db = setup();
  try {
    const full: User = { id: id(), name: 'Full User', email: 'full@example.test', role: 'candidate', emailVerified: true };
    const fresh: User = { id: id(), name: 'Fresh User', email: 'fresh@example.test', role: 'candidate', emailVerified: true };
    seedUser(db, full); seedUser(db, fresh);
    for (let a = 0; a < 4; a++) {
      const attemptId = seedAttempt(db, full.id);
      for (let f = 0; f < 5; f++) db.prepare('INSERT INTO files VALUES(?,?,?,?,?,?,?,?)').run(id(), full.id, attemptId, 'history.bin', '/nonexistent', 'application/octet-stream', 5 * MIB, new Date().toISOString());
    }
    const fullAttempt = seedAttempt(db, full.id);
    const blocked = await upload(full, fullAttempt, 'x');
    assert.equal(blocked.status, 413);
    assert.equal((await blocked.json()).error, USER_LIMIT_MESSAGE);
    assert.deepEqual(snapshot(db, full.id, fullAttempt), { rows: 0, audit: 0, revision: 0, disk: 0 });
    const freshAttempt = seedAttempt(db, fresh.id);
    assert.equal((await upload(fresh, freshAttempt, 'y'.repeat(200))).status, 200);
  } finally { cleanup(db); }
});

test('concurrent final slot: two uploads race for slot 10, exactly one wins', async () => {
  const db = setup();
  try {
    const user: User = { id: id(), name: 'Race Candidate', email: 'race@example.test', role: 'candidate', emailVerified: true };
    seedUser(db, user);
    const attemptId = seedAttempt(db, user.id);
    for (let n = 0; n < MAX_ATTEMPT_FILES - 1; n++) db.prepare('INSERT INTO files VALUES(?,?,?,?,?,?,?,?)').run(id(), user.id, attemptId, `seed${n}.txt`, '/nonexistent', 'text/plain', 1, new Date().toISOString());
    const statuses = await Promise.all([upload(user, attemptId, 'a'), upload(user, attemptId, 'b')]);
    statuses.sort((x, y) => x.status - y.status);
    assert.equal(statuses[0].status, 200);
    assert.equal(statuses[1].status, 413);
    assert.equal((await statuses[1].json()).error, ATTEMPT_LIMIT_MESSAGE);
    const after = snapshot(db, user.id, attemptId);
    assert.equal(after.rows, MAX_ATTEMPT_FILES);
    assert.equal(after.audit, 1);
    assert.equal(after.revision, 1);
    assert.equal(after.disk, 1);
  } finally { cleanup(db); }
});

test('transaction rollback: audit trigger failure yields generic 500, full cleanup, dummy file intact', async () => {
  const db = setup();
  try {
    const user: User = { id: id(), name: 'Rollback Candidate', email: 'rollback@example.test', role: 'candidate', emailVerified: true };
    seedUser(db, user);
    const attemptId = seedAttempt(db, user.id);
    const filesDir = join(process.env.NC_DATA_DIR!, 'files');
    const { mkdirSync, writeFileSync } = await import('node:fs');
    mkdirSync(filesDir, { recursive: true, mode: 0o700 });
    const dummyId = id(), dummyPath = join(filesDir, dummyId);
    writeFileSync(dummyPath, 'preexisting', { mode: 0o600 });
    db.prepare('INSERT INTO files VALUES(?,?,?,?,?,?,?,?)').run(dummyId, user.id, attemptId, 'dummy.txt', dummyPath, 'text/plain', 10, new Date().toISOString());
    // Abort only file.upload audit inserts, after the file write and row inserts inside the transaction.
    db.exec("CREATE TRIGGER block_upload_audit BEFORE INSERT ON audit WHEN NEW.action='file.upload' BEGIN SELECT RAISE(ABORT, 'blocked'); END;");
    const before = snapshot(db, user.id, attemptId);
    const failed = await upload(user, attemptId, 'doomed');
    assert.equal(failed.status, 500);
    assert.equal((await failed.json()).error, 'The server could not complete this request. Please try again.');
    assert.deepEqual(snapshot(db, user.id, attemptId), before);
    assert.equal(readdirSync(filesDir).length, 1);
    assert.equal(readFileSync(dummyPath, 'utf8'), 'preexisting');
  } finally { cleanup(db); }
});
