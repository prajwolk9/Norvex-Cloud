import { DatabaseSync, backup } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { chmodSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, statSync, unlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// DB-only backup: uploads and other data-directory contents are not copied.
// A restored backup is not by itself a full site restoration.
export async function backupDatabase(directory: string, siteId: string): Promise<string> {
  directory = resolve(directory);
  const sourcePath = resolve(directory, 'platform.sqlite');
  if (!existsSync(sourcePath)) throw new Error('Source database not found.');
  const markerPath = join(directory, 'site-id');
  if (!existsSync(markerPath) || readFileSync(markerPath, 'utf8').trim() !== siteId) {
    throw new Error('Site ID marker missing or mismatched; refusing to back up.');
  }
  const backupsDir = join(directory, 'backups');
  mkdirSync(backupsDir, { recursive: true, mode: 0o700 });
  chmodSync(backupsDir, 0o700); // tighten even a preexisting directory; retention/pruning is intentional and untouched
  const utc = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const fileName = `platform-${utc}-${randomUUID()}.sqlite`;
  const destPath = join(backupsDir, fileName);
  const source = new DatabaseSync(sourcePath, { readOnly: true });
  let handle: number | undefined;
  let reserved = false;
  try {
    handle = openSync(destPath, 'wx', 0o600); // exclusive reserve: never overwrite
    reserved = true;
    closeSync(handle); handle = undefined;
    await backup(source, destPath);
    // The online backup copies the source's WAL-mode header, and opening the
    // destination (even read-only) can materialize -wal/-shm sidecars. Open
    // only the file this run reserved, writable, and finalize it in DELETE
    // journal mode so the backup is self-contained: checkpointed, no active
    // sidecars. The source connection is never touched and stays live WAL.
    const finalize = new DatabaseSync(destPath);
    try {
      const mode = finalize.prepare('PRAGMA journal_mode=DELETE').get() as { journal_mode?: string } | undefined;
      if (mode?.journal_mode !== 'delete') throw new Error('Failed to finalize backup journal mode.');
      const integrity = finalize.prepare('PRAGMA quick_check').get() as { quick_check?: string } | undefined;
      if (integrity?.quick_check !== 'ok') throw new Error('Integrity check failed.');
      const version = Number((finalize.prepare('PRAGMA user_version').get() as { user_version: number }).user_version);
      if (!Number.isFinite(version)) throw new Error('Invalid schema version.');
    } finally { finalize.close(); }
    return destPath;
  } catch (error) {
    if (handle !== undefined) closeSync(handle);
    // Only touch the exact file this run reserved; never other files.
    if (reserved) {
      try { renameSync(destPath, destPath + '.incomplete'); }
      catch { try { unlinkSync(destPath); } catch { /* already gone */ } }
    }
    throw error;
  } finally { source.close(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const directory = resolve(process.env.NC_DATA_DIR || '.data');
  const siteId = process.env.NC_SITE_ID || (process.env.NODE_ENV==='production'?'':'np');
  try {
    if(process.env.NODE_ENV==='production'&&!/^[a-z][a-z0-9_-]{1,63}$/.test(siteId))throw new Error('NC_SITE_ID must be set to a safe site identifier in production.');
    const destPath = await backupDatabase(directory, siteId);
    const versionDb = new DatabaseSync(destPath, { readOnly: true });
    let schemaVersion = 0;
    try { schemaVersion = Number((versionDb.prepare('PRAGMA user_version').get() as { user_version: number }).user_version); }
    finally { versionDb.close(); }
    console.log(resolve(destPath));
    console.log(`schemaVersion=${schemaVersion}`);
    console.log(`sizeBytes=${statSync(destPath).size}`);
  } catch (error) {
    console.error(`Backup failed: ${error instanceof Error ? error.message : 'unknown error'}`);
    process.exitCode = 1;
  }
}
