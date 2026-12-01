import { mkdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { join, resolve, basename, extname } from 'node:path';
import type { User, Attempt } from '../types';
import { getDb, id, now, transaction, audit } from './store';
import { participantAttempt } from './views';
import { submittedReviewScope } from './review';
import { MAX_FILE_BYTES, MAX_ATTEMPT_FILES, MAX_ATTEMPT_BYTES, MAX_USER_FILE_BYTES, ATTEMPT_LIMIT_MESSAGE, USER_LIMIT_MESSAGE } from '../upload-limits';

const failure = (error: string, status: number) => Response.json({ error }, { status });
const maxSize = MAX_FILE_BYTES;
type AttemptRow = { user_id: string; data: string };
type StoredFile = { id: string; user_id: string; attempt_id: string; name: string; path: string; type: string; size: number };
class UploadLimitError extends Error {}
class UploadAccessError extends Error {}
function contentType(bytes: Buffer, extension: string): string | null {
  if (extension === '.pdf' && bytes.subarray(0, 5).toString() === '%PDF-') return 'application/pdf';
  if (extension === '.png' && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'image/png';
  if (['.jpg', '.jpeg'].includes(extension) && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg';
  if (extension === '.wav' && bytes.subarray(0,4).toString() === 'RIFF' && bytes.subarray(8,12).toString() === 'WAVE') return 'audio/wav';
  if (extension === '.mp3' && (bytes.subarray(0,3).toString() === 'ID3' || (bytes[0] === 255 && (bytes[1] & 0xe0) === 0xe0))) return 'audio/mpeg';
  if (extension === '.txt') {
    try { const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); if (!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text)) return 'text/plain'; } catch { /* invalid UTF-8 */ }
  }
  return null;
}
export async function handleUpload(request: Request, user: User, attemptId: string): Promise<Response> {
  if (user.role === 'qa') return failure('You do not have permission.', 403);
  const db = getDb();
  const row = db.prepare('SELECT user_id,data FROM attempts WHERE id=?').get(attemptId) as AttemptRow | undefined;
  if (!row || row.user_id !== user.id) return failure('Attempt not found.', 404);
  if (!user.emailVerified) return failure('Verify your email before uploading.', 403);
  if (JSON.parse(row.data).status !== 'draft') return failure('Files can only be added to a draft.', 409);
  // Cheap precheck to fail fast before reading the body; the transaction below rechecks authoritatively.
  const preAttempt = db.prepare('SELECT COUNT(*) AS count, COALESCE(SUM(size),0) AS bytes FROM files WHERE attempt_id=? AND user_id=?').get(attemptId, user.id) as { count: number; bytes: number };
  if (preAttempt.count >= MAX_ATTEMPT_FILES || preAttempt.bytes >= MAX_ATTEMPT_BYTES) return failure(ATTEMPT_LIMIT_MESSAGE, 413);
  const preUser = db.prepare('SELECT COALESCE(SUM(size),0) AS bytes FROM files WHERE user_id=?').get(user.id) as { bytes: number };
  if (preUser.bytes >= MAX_USER_FILE_BYTES) return failure(USER_LIMIT_MESSAGE, 413);
  const length = Number(request.headers.get('content-length') || 0);
  if (length > maxSize + 65536) return failure('Maximum file size is 5 MiB.', 413);
  let form: FormData;
  try {
    // Bound streamed bodies too; Content-Length is optional and untrusted.
    if (!request.body) return failure('Invalid upload.', 400);
    const reader = request.body.getReader(); const chunks: Uint8Array[] = []; let received = 0;
    while (true) {
      const chunk = await reader.read(); if (chunk.done) break;
      received += chunk.value.byteLength;
      if (received > maxSize + 65536) { await reader.cancel(); return failure('Maximum file size is 5 MiB.', 413); }
      chunks.push(chunk.value);
    }
    form = await new Response(Buffer.concat(chunks), { headers: { 'Content-Type': request.headers.get('content-type') || '' } }).formData();
  } catch { return failure('Invalid upload.', 400); }
  const file = form.get('file');
  if (!(file instanceof File) || !file.size || file.size > maxSize) return failure('Choose a nonempty file up to 5 MiB.', 400);
  const name = basename(file.name.replaceAll('\\', '/')).replace(/[\r\n\x00-\x1f]/g, '').slice(0, 180);
  const bytes = Buffer.from(await file.arrayBuffer());
  const type = contentType(bytes, extname(name).toLowerCase());
  if (!type || (file.type && file.type !== type && !(type === 'audio/wav' && ['audio/x-wav', 'audio/wave'].includes(file.type)))) return failure('File type or contents are not supported. Use PDF, TXT, PNG, JPEG, WAV, or MP3.', 400);
  const fileId = id();
  const directory = resolve(process.env.NC_DATA_DIR || '.data', 'files'); mkdirSync(directory, { recursive: true, mode: 0o700 });
  const path = join(directory, fileId);
  let created = false;
  let saved: Attempt;
  try {
    saved = transaction((): Attempt => {
      const actor = db.prepare('SELECT role,email_verified FROM users WHERE id=?').get(user.id);
      if (actor?.role !== user.role || !actor.email_verified) throw new UploadAccessError();
      const current = db.prepare('SELECT user_id,data FROM attempts WHERE id=?').get(attemptId) as AttemptRow;
      const attempt = JSON.parse(current.data);
      if (attempt.status !== 'draft' || current.user_id !== user.id) throw new Error('Draft changed.');
      // Authoritative caps from the files table; the transaction makes check + insert atomic.
      const attemptTotals = db.prepare('SELECT COUNT(*) AS count, COALESCE(SUM(size),0) AS bytes FROM files WHERE attempt_id=? AND user_id=?').get(attemptId, user.id) as { count: number; bytes: number };
      if (attemptTotals.count >= MAX_ATTEMPT_FILES || attemptTotals.bytes + bytes.length > MAX_ATTEMPT_BYTES) throw new UploadLimitError(ATTEMPT_LIMIT_MESSAGE);
      const userBytes = (db.prepare('SELECT COALESCE(SUM(size),0) AS bytes FROM files WHERE user_id=?').get(user.id) as { bytes: number }).bytes;
      if (userBytes + bytes.length > MAX_USER_FILE_BYTES) throw new UploadLimitError(USER_LIMIT_MESSAGE);
      writeFileSync(path, bytes, { mode: 0o600, flag: 'wx' }); created = true;
      const entry = { id: fileId, name, size: bytes.length, type };
      db.prepare('INSERT INTO files VALUES(?,?,?,?,?,?,?,?)').run(fileId, user.id, attemptId, name, path, type, bytes.length, now());
      attempt.files = [...(attempt.files || []), entry]; attempt.revision = (attempt.revision || 0) + 1;
      db.prepare('UPDATE attempts SET data=? WHERE id=?').run(JSON.stringify(attempt), attemptId);
      audit(user.id, 'file.upload', fileId, { attemptId });
      return { ...attempt, id:attemptId, userId:user.id };
    });
  } catch (error) {
    // Unlink only the exact file this request created; never unrelated stored files.
    if (created) try { unlinkSync(path); } catch { /* already removed */ }
    if (error instanceof UploadAccessError) return failure('You do not have permission.', 403);
    if (error instanceof UploadLimitError) return failure(error.message, 413);
    if (error instanceof Error && error.message === 'Draft changed.') return failure('The draft changed. Reload and try again.', 409);
    return failure('The server could not complete this request. Please try again.', 500);
  }
  // Authoritative committed attempt lets the UI render the upload even if a follow-up GET fails.
  return Response.json({ file: { id: fileId, name, size: bytes.length, type }, attempt: participantAttempt(saved) });
}
export function downloadFile(_request: Request, user: User, fileId: string): Response {
  const db = getDb();
  const file = (user.role === 'qa'
    ? user.emailVerified && db.prepare(`
        SELECT f.* FROM files f JOIN attempts a ON a.id=f.attempt_id AND a.user_id=f.user_id
        WHERE f.id=? AND ${submittedReviewScope}
      `).get(fileId)
    : user.emailVerified && (user.role === 'admin' || user.role === 'manager')
      ? db.prepare('SELECT * FROM files WHERE id=?').get(fileId)
      : db.prepare('SELECT * FROM files WHERE id=? AND user_id=?').get(fileId, user.id)
  ) as StoredFile | undefined | false;
  if (!file) return failure('File not found.', 404);
  const directory = resolve(process.env.NC_DATA_DIR || '.data', 'files');
  if (resolve(file.path) !== join(directory, file.id)) return failure('File unavailable.', 404);
  try {
    const data = readFileSync(file.path); audit(user.id, 'file.download', fileId);
    return new Response(data, { headers: { 'Content-Type': file.type, 'Content-Length': String(data.length), 'Content-Disposition': `attachment; filename="download${extname(file.name).replace(/[^.a-zA-Z0-9]/g, '')}"; filename*=UTF-8''${encodeURIComponent(file.name).replace(/'/g, '%27')}`, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' } });
  } catch { return failure('File unavailable.', 404); }
}
