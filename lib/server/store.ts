import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';

const SCHEMA_VERSION = 6;

let connection: DatabaseSync | undefined;
let connectionPath = '';
export const id = () => randomUUID();
export const now = () => new Date().toISOString();

export function closeDb(): void {
  connection?.close();
  connection = undefined;
  connectionPath = '';
}

export function getDb(): DatabaseSync {
  const directory = resolve(process.env.NC_DATA_DIR || '.data');
  const siteId = process.env.NC_SITE_ID || (process.env.NODE_ENV === 'production' ? '' : 'np');
  if (process.env.NODE_ENV === 'production') {
    if (!siteId || !/^[a-z][a-z0-9_-]{1,63}$/.test(siteId)) throw new Error('NC_SITE_ID must be set to a safe site identifier in production.');
  }
  const key = directory + ':' + siteId;
  if (connection && key === connectionPath) return connection;
  closeDb();
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const marker = join(directory, 'site-id');
  if (existsSync(marker) && readFileSync(marker, 'utf8').trim() !== siteId) throw new Error('NC_DATA_DIR belongs to another site. Use a separate private data directory.');
  if (!existsSync(marker)) writeFileSync(marker, siteId, { mode: 0o600, flag: 'wx' });
  const db = new DatabaseSync(join(directory, 'platform.sqlite'));
  try {
    db.exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; PRAGMA recursive_triggers=ON; PRAGMA journal_mode=WAL;');
    const readVersion = () => Number(db.prepare('PRAGMA user_version').get()?.user_version);
    const version = readVersion();
    if (version > SCHEMA_VERSION) throw new Error('Database schema is newer than this application.');
    if (version < SCHEMA_VERSION) {
      // Rebuilding a referenced table requires suspending FK enforcement on
      // this connection. Validate all references before committing the rebuild.
      db.exec('PRAGMA foreign_keys=OFF; BEGIN IMMEDIATE;');
      migrate(db, readVersion());
      if (db.prepare('PRAGMA foreign_key_check').get()) {
        throw new Error('Foreign key check failed during schema migration.');
      }
      db.exec('COMMIT; PRAGMA foreign_keys=ON;');
    }
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch { /* no transaction open */ }
    db.close();
    throw error;
  }
  connection = db; connectionPath = key;
  return db;
}

function migrate(db: DatabaseSync, version: number): void {
  if (version > SCHEMA_VERSION) throw new Error('Database schema is newer than this application.');
  if (version < 1) db.exec(`
    CREATE TABLE users(id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('candidate','qa','manager','admin')),email_verified INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL);
    CREATE TABLE profiles(user_id TEXT PRIMARY KEY REFERENCES users(id),data TEXT NOT NULL);
    CREATE TABLE assessments(id TEXT PRIMARY KEY,data TEXT NOT NULL);
    CREATE TABLE projects(id TEXT PRIMARY KEY,data TEXT NOT NULL);
    CREATE TABLE invitations(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),project_id TEXT NOT NULL REFERENCES projects(id),data TEXT NOT NULL,UNIQUE(user_id,project_id));
    CREATE TABLE attempts(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),assessment_id TEXT NOT NULL REFERENCES assessments(id),invitation_id TEXT REFERENCES invitations(id),data TEXT NOT NULL);
    CREATE TABLE qualifications(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),skill TEXT NOT NULL,data TEXT NOT NULL,UNIQUE(user_id,skill));
    CREATE TABLE files(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),attempt_id TEXT NOT NULL REFERENCES attempts(id),name TEXT NOT NULL,path TEXT NOT NULL,type TEXT NOT NULL,size INTEGER NOT NULL,created_at TEXT NOT NULL);
    CREATE TABLE audit(id TEXT PRIMARY KEY,actor_id TEXT,action TEXT NOT NULL,target_id TEXT,details TEXT,created_at TEXT NOT NULL);
    CREATE TABLE notifications(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),message TEXT NOT NULL,created_at TEXT NOT NULL);
    CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),expires_at INTEGER NOT NULL);
    CREATE TABLE tokens(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),purpose TEXT NOT NULL CHECK(purpose IN ('verify','reset')),expires_at INTEGER NOT NULL);
    CREATE TABLE rate_limits(key TEXT PRIMARY KEY,count INTEGER NOT NULL,reset_at INTEGER NOT NULL);
    CREATE INDEX attempts_user ON attempts(user_id); CREATE INDEX files_attempt ON files(attempt_id);`);
  if (version < 2) db.exec(`
    CREATE TABLE learning_progress(user_id TEXT NOT NULL REFERENCES users(id),assessment_id TEXT NOT NULL REFERENCES assessments(id),version INTEGER NOT NULL,completed_at TEXT NOT NULL,PRIMARY KEY(user_id,assessment_id,version));`);
  if (version < 3) db.exec(`
    CREATE TABLE opportunities(id TEXT PRIMARY KEY,data TEXT NOT NULL);
    CREATE TABLE opportunity_applications(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),opportunity_id TEXT NOT NULL REFERENCES opportunities(id),created_at TEXT NOT NULL,UNIQUE(user_id,opportunity_id));
    CREATE INDEX opportunity_applications_opportunity ON opportunity_applications(opportunity_id);`);
  if (version < 4) db.exec(`
    CREATE TABLE email_codes(email TEXT PRIMARY KEY,code_hash TEXT NOT NULL,expires_at INTEGER NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL);`);
  if (version > 0 && version < SCHEMA_VERSION) db.exec(`
    CREATE TABLE users_role_migration(id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('candidate','qa','manager','admin')),email_verified INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL);
    INSERT INTO users_role_migration(id,name,email,password_hash,role,email_verified,created_at)
      SELECT id,name,email,password_hash,CASE role WHEN 'reviewer' THEN 'manager' WHEN 'operator' THEN 'manager' ELSE role END,email_verified,created_at FROM users;
    DROP TABLE users;
    ALTER TABLE users_role_migration RENAME TO users;`);
  if (version < SCHEMA_VERSION) db.exec(`
    CREATE TRIGGER users_keep_last_admin_on_update
      BEFORE UPDATE OF role, email_verified ON users
      WHEN OLD.role='admin' AND (NEW.role<>'admin' OR (OLD.email_verified<>0 AND NEW.email_verified=0))
        AND NOT EXISTS (
          SELECT 1 FROM users WHERE role='admin' AND id<>OLD.id
            AND (OLD.email_verified=0 OR email_verified<>0)
        )
      BEGIN SELECT RAISE(ABORT, 'The last administrator cannot be removed.'); END;
    CREATE TRIGGER users_keep_last_admin_on_delete
      BEFORE DELETE ON users
      WHEN OLD.role='admin' AND NOT EXISTS (
        SELECT 1 FROM users WHERE role='admin' AND id<>OLD.id
          AND (OLD.email_verified=0 OR email_verified<>0)
      )
      BEGIN SELECT RAISE(ABORT, 'The last administrator cannot be removed.'); END;
    PRAGMA user_version=${SCHEMA_VERSION};`);
}

export function transaction<T>(fn: () => T): T {
  const db = getDb(); db.exec('BEGIN IMMEDIATE');
  try { const result = fn(); db.exec('COMMIT'); return result; }
  catch (error) {
    // Best-effort rollback: a RAISE(ROLLBACK,...) trigger or similar fault may
    // have already aborted the transaction; never mask the original error.
    try { db.exec('ROLLBACK'); } catch { /* transaction already aborted */ }
    throw error;
  }
}
export function audit(actorId: string | null, action: string, targetId: string | null, details?: unknown) {
  getDb().prepare('INSERT INTO audit VALUES(?,?,?,?,?,?)').run(id(), actorId, action, targetId, details === undefined ? null : JSON.stringify(details), now());
}
export function notify(userId: string, message: string) {
  getDb().prepare('INSERT INTO notifications VALUES(?,?,?,?)').run(id(), userId, message, now());
}
