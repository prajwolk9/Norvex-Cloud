import { createHash, randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';
import type { User } from '../types';
import { getDb, transaction, id, now, audit } from './store';
import { isAllowedRequestOrigin } from '../http-origin';
import { mailConfiguration as mailConfig, sendAuthMail, sendCodeMail } from './mail';

type UserRow = { id: string; name: string; email: string; role: User['role']; email_verified: number; password_hash: string };
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const token = () => randomBytes(32).toString('base64url');
const json = (value: unknown, status = 200, headers?: HeadersInit) => Response.json(value, { status, headers });
const error = (message: string, status = 400) => json({ error: message }, status);
export function safeUser(row: UserRow): User { return { id: row.id, name: row.name, email: row.email, role: row.role, emailVerified: Boolean(row.email_verified) }; }
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  return `scrypt:${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}
function passwordMatches(password: string, encoded: string): boolean {
  const [algorithm, salt, hash] = encoded.split(':');
  if (algorithm !== 'scrypt' || !/^[a-f0-9]{32}$/.test(salt || '') || !/^[a-f0-9]{128}$/.test(hash || '') || encoded.split(':').length !== 3) return false;
  return timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(hash, 'hex'));
}
function cookie(value: string, maxAge: number) {
  return `nc_session=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`;
}
export function getSession(request: Request): User | null {
  const value = request.headers.get('cookie')?.split(';').map(s => s.trim()).find(s => s.startsWith('nc_session='))?.slice(11);
  if (!value || !/^[A-Za-z0-9_-]{43}$/.test(value)) return null;
  const row = getDb().prepare('SELECT users.* FROM sessions JOIN users ON users.id=sessions.user_id WHERE token_hash=? AND expires_at>?').get(digest(value), Date.now()) as UserRow | undefined;
  return row ? safeUser(row) : null;
}
// Recheck under the write transaction when a request has awaited its body.
export function hasCurrentSessionAccess(request: Request, actor: User): boolean {
  const current = getSession(request);
  return current?.id === actor.id && current.role === actor.role && current.emailVerified === actor.emailVerified;
}
function sessionResponse(row: UserRow) {
  const value = token();
  getDb().prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(value), row.id, Date.now() + 7 * 86400000);
  return json({ user: safeUser(row) }, 200, { 'Set-Cookie': cookie(value, 7 * 86400) });
}
function rateLimit(key: string, limit: number) {
  return transaction(() => {
    const db = getDb();
    db.prepare('DELETE FROM rate_limits WHERE reset_at<?').run(Date.now());
    // Opportunistic pruning keeps expired rows from accumulating; live rows are untouched.
    db.prepare('DELETE FROM sessions WHERE expires_at<?').run(Date.now());
    db.prepare('DELETE FROM tokens WHERE expires_at<?').run(Date.now());
    const row = db.prepare('SELECT count FROM rate_limits WHERE key=?').get(key) as { count: number } | undefined;
    if (row && row.count >= limit) return false;
    db.prepare('INSERT INTO rate_limits VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1').run(key, Date.now() + 15 * 60000);
    return true;
  });
}
async function deliver(email: string, purpose: 'verify' | 'reset', value: string) {
  const base = process.env.NC_APP_URL || 'http://localhost:3002';
  const url = new URL('/login', base); url.searchParams.set(purpose === 'verify' ? 'verify' : 'reset', value);
  return sendAuthMail({ to: email, purpose, url: url.toString() });
}
function issueToken(userId: string, purpose: 'verify' | 'reset'): { value: string; previousHashes: string[] } {
  return transaction(() => {
    const db = getDb();
    // Capture existing links without deleting them: the last working link must
    // stay usable until the replacement is actually delivered.
    const previousHashes = (db.prepare('SELECT token_hash FROM tokens WHERE user_id=? AND purpose=?').all(userId, purpose) as { token_hash: string }[]).map(row => row.token_hash);
    const value = token();
    db.prepare('INSERT INTO tokens VALUES(?,?,?,?)').run(digest(value), userId, purpose, Date.now() + (purpose === 'verify' ? 86400000 : 3600000));
    return { value, previousHashes };
  });
}
async function issueAndDeliver(email: string, purpose: 'verify' | 'reset', userId: string) {
  const { value, previousHashes } = issueToken(userId, purpose);
  try {
    const url = await deliver(email, purpose, value);
    if (previousHashes.length) transaction(() => {
      // Invalidate only the links this delivery supersedes; tokens issued by
      // concurrent requests after ours were captured must remain valid.
      getDb().prepare('DELETE FROM tokens WHERE user_id=? AND purpose=? AND token_hash IN (' + previousHashes.map(() => '?').join(',') + ')').run(userId, purpose, ...previousHashes);
    });
    return url;
  } catch (cause) {
    transaction(() => getDb().prepare('DELETE FROM tokens WHERE token_hash=?').run(digest(value)));
    throw cause;
  }
}
const generic = 'If the address is eligible, an email with the next steps has been sent.';
export async function handleAuth(request: Request, action: string): Promise<Response> {
  if (request.method !== 'POST') return error('Method not allowed.', 405);
  const origin = request.headers.get('origin');
  if (!isAllowedRequestOrigin(origin)) return error('Request origin is not allowed.', 403);
  let body: Record<string, unknown>;
  try {
    const maxBytes = 16 * 1024;
    if (Number(request.headers.get('content-length') || 0) > maxBytes) return error('Request body is too large.', 413);
    const chunks: Uint8Array[] = []; let received = 0;
    if (request.body) {
      const reader = request.body.getReader();
      while (true) {
        const chunk = await reader.read(); if (chunk.done) break;
        received += chunk.value.byteLength;
        if (received > maxBytes) { await reader.cancel(); return error('Request body is too large.', 413); }
        chunks.push(chunk.value);
      }
    }
    body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
    if (!body || typeof body !== 'object' || Array.isArray(body)) return error('Invalid request.');
  }
  catch { return error('Invalid JSON.'); }
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const db = getDb();
  try {
    if (['register', 'login', 'forgot'].includes(action)) {
      // Account buckets are independent of untrusted forwarded address headers.
      if (!rateLimit(`auth:${action}:global`, action === 'login' ? 300 : 100) || !rateLimit(`auth:${action}:${digest(email)}`, action === 'login' ? 10 : 5)) return error('Too many requests. Please try again later.', 429);
    }
    if (action === 'register') {
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (!name || name.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || password.length < 12 || password.length > 1024 || body.consent !== true) return error('Provide your name, a valid email, a password of at least 12 characters, and consent.');
      mailConfig();
      const existing = db.prepare('SELECT * FROM users WHERE email=?').get(email) as UserRow | undefined;
      if (existing) {
        // Retrying registration can recover from a transient mail delivery failure.
        if (!existing.email_verified) await issueAndDeliver(email, 'verify', existing.id);
        return json({ message: generic });
      }
      const userId = id();
      db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?)').run(userId, name, email, hashPassword(password), 'candidate', 0, now());
      const source = typeof body.source === 'string' ? body.source.trim().replace(/[^a-zA-Z0-9 _.:/-]/g, '').slice(0, 100) : '';
      audit(userId, 'auth.register', userId, { source: source || 'direct', consent: true });
      const verificationUrl = await issueAndDeliver(email, 'verify', userId);
      const row = db.prepare('SELECT * FROM users WHERE id=?').get(userId) as UserRow;
      // Registration does not authenticate until the candidate signs in.
      return json({ ...(process.env.NODE_ENV !== 'production' ? { user: safeUser(row) } : {}), message: generic, ...(verificationUrl ? { verificationUrl } : {}) });
    }
    if (action === 'send-code') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return error('Enter a valid email address.');
      if (!rateLimit('auth:send-code:global', 100) || !rateLimit(`auth:send-code:${digest(email)}`, 5)) return error('Too many requests. Please try again later.', 429);
      const mail = mailConfig();
      const existing = db.prepare('SELECT * FROM users WHERE email=?').get(email) as UserRow | undefined;
      if (existing?.email_verified) return error('This email is already registered. Please sign in.', 409);
      const code = String(randomInt(0, 1000000)).padStart(6, '0');
      const codeHash = digest(`code:${email}:${code}`);
      const previous = db.prepare('SELECT code_hash,expires_at,attempts,created_at FROM email_codes WHERE email=?').get(email) as { code_hash: string; expires_at: number; attempts: number; created_at: number } | undefined;
      db.prepare('INSERT INTO email_codes(email,code_hash,expires_at,attempts,created_at) VALUES(?,?,?,0,?) ON CONFLICT(email) DO UPDATE SET code_hash=excluded.code_hash,expires_at=excluded.expires_at,attempts=0,created_at=excluded.created_at').run(email, codeHash, Date.now() + 10 * 60000, Date.now());
      let previewCode: string | undefined;
      try {
        previewCode = await sendCodeMail({ to: email, code });
      } catch (cause) {
        // A concurrent request may already have replaced this row with a newer
        // code. Only undo our own write, and restore the code we replaced while
        // its delivery failure is reported. A failed resend must never delete a
        // newer delivered code.
        if (previous) db.prepare('UPDATE email_codes SET code_hash=?,expires_at=?,attempts=?,created_at=? WHERE email=? AND code_hash=?').run(previous.code_hash, previous.expires_at, previous.attempts, previous.created_at, email, codeHash);
        else db.prepare('DELETE FROM email_codes WHERE email=? AND code_hash=?').run(email, codeHash);
        throw cause;
      }
      audit(existing?.id ?? null, 'auth.send_code', existing?.id ?? email);
      // Local development mail returns the six-digit code instead of sending it.
      // Gate the response on the same mail configuration so production and real
      // delivery can never echo a verification code.
      return json({ message: 'A 6-digit verification code has been sent. It expires in 10 minutes.', ...(mail.mode === 'local' && previewCode === code ? { previewCode } : {}) });
    }
    if (action === 'verify-code') {
      const code = typeof body.code === 'string' ? body.code.trim() : '';
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return error('Enter a valid email address.');
      if (!/^\d{6}$/.test(code)) return error('Enter the 6-digit code from your email.');
      if (!name || name.length > 100) return error('Provide your name of at most 100 characters.');
      if (password.length < 12 || password.length > 1024) return error('Use a password of at least 12 characters.');
      if (body.consent !== true) return error('Please accept the data processing terms.');
      if (!rateLimit('auth:verify-code:global', 300) || !rateLimit(`auth:verify-code:${digest(email)}`, 20)) return error('Too many requests. Please try again later.', 429);
      const failure = transaction(() => {
        const record = db.prepare('SELECT * FROM email_codes WHERE email=?').get(email) as { code_hash: string; expires_at: number; attempts: number } | undefined;
        if (!record || record.expires_at < Date.now() || record.attempts >= 5) return 'This code is invalid or has expired. Request a new one.';
        if (record.code_hash !== digest(`code:${email}:${code}`)) {
          db.prepare('UPDATE email_codes SET attempts=attempts+1 WHERE email=?').run(email);
          return 'The verification code is incorrect.';
        }
        const existing = db.prepare('SELECT * FROM users WHERE email=?').get(email) as UserRow | undefined;
        if (existing?.email_verified) return 'This email is already registered. Please sign in.';
        let userId: string;
        if (existing) {
          userId = existing.id;
          db.prepare('UPDATE users SET email_verified=1,password_hash=?,name=? WHERE id=?').run(hashPassword(password), name, userId);
          db.prepare('DELETE FROM sessions WHERE user_id=?').run(userId);
          const profile = db.prepare('SELECT data FROM profiles WHERE user_id=?').get(userId) as { data: string } | undefined;
          if (profile) db.prepare('UPDATE profiles SET data=? WHERE user_id=?').run(JSON.stringify({...JSON.parse(profile.data),consent:false}),userId);
        } else {
          userId = id();
          db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?)').run(userId, name, email, hashPassword(password), 'candidate', 1, now());
        }
        const source = typeof body.source === 'string' ? body.source.trim().replace(/[^a-zA-Z0-9 _.:/-]/g, '').slice(0, 100) : '';
        audit(userId, 'auth.register', userId, { source: source || 'direct', consent: true, method: 'email_code', ...(body.policiesAccepted === true ? { policiesAccepted: '2026-09' } : {}) });
        db.prepare('DELETE FROM email_codes WHERE email=?').run(email);
        return userId;
      });
      if (/^(This code|The verification|This email)/.test(failure)) return error(failure, failure.startsWith('This email') ? 409 : 400);
      const row = db.prepare('SELECT * FROM users WHERE id=?').get(failure) as UserRow;
      return sessionResponse(row);
    }
    if (action === 'login') {
      if (password.length > 1024) return error('Invalid email or password.', 401);
      const row = db.prepare('SELECT * FROM users WHERE email=?').get(email) as UserRow | undefined;
      if (!row) return error('This email is not registered yet. Please complete registration.', 401);
      const valid = passwordMatches(password, row.password_hash);
      if (!valid) return error('Invalid email or password.', 401);
      audit(row.id, 'auth.login', row.id); return sessionResponse(row);
    }
    if (action === 'logout') {
      const value = request.headers.get('cookie')?.split(';').map(s => s.trim()).find(s => s.startsWith('nc_session='))?.slice(11);
      if (value) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(digest(value));
      return json({ ok: true }, 200, { 'Set-Cookie': cookie('', 0) });
    }
    if (action === 'resend') {
      const user = getSession(request);
      if (!user) return error('Sign in to resend your verification email.', 401);
      if (user.emailVerified) return json({ message: 'Your email is already verified.' });
      if (!rateLimit('auth:resend:global', 100) || !rateLimit(`auth:resend:${user.id}`, 5)) return error('Too many requests. Please try again later.', 429);
      mailConfig();
      const verificationUrl = await issueAndDeliver(user.email, 'verify', user.id);
      audit(user.id, 'auth.resend', user.id);
      return json({ message: generic, ...(verificationUrl ? { verificationUrl } : {}) });
    }
    if (action === 'forgot') {
      mailConfig();
      const row = db.prepare('SELECT * FROM users WHERE email=?').get(email) as UserRow | undefined;
      let resetUrl: string | undefined;
      if (row) resetUrl = await issueAndDeliver(email, 'reset', row.id);
      return json({ message: generic, ...(resetUrl ? { resetUrl } : {}) });
    }
    if (action === 'verify' || action === 'reset') {
      const value = typeof body.token === 'string' ? body.token : '';
      if (!/^[A-Za-z0-9_-]{43}$/.test(value)) return error('This link is invalid or expired.');
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (action === 'verify' && body.name !== undefined && (typeof body.name !== 'string' || !name || name.length > 100)) return error('Provide a name of at most 100 characters.');
      if (password.length < 12 || password.length > 1024) return error('Use a password of at least 12 characters.');
      const success = transaction(() => {
        const row = db.prepare('SELECT * FROM tokens WHERE token_hash=? AND purpose=? AND expires_at>?').get(digest(value), action, Date.now()) as { user_id: string } | undefined;
        if (!row) return false;
        if (action === 'verify') {
          const user = db.prepare('SELECT * FROM users WHERE id=?').get(row.user_id) as UserRow | undefined;
          if (!user || user.email_verified) return false;
          // The email owner finalizes their own credentials here: any password set
          // during an unverified pre-hijack registration is replaced, and every
          // pre-verification session is revoked so stale sign-ins cannot survive.
          db.prepare('UPDATE users SET email_verified=1, password_hash=?, name=COALESCE(?, name) WHERE id=?').run(hashPassword(password), name || null, row.user_id);
          db.prepare('DELETE FROM sessions WHERE user_id=?').run(row.user_id);
          const profile = db.prepare('SELECT data FROM profiles WHERE user_id=?').get(row.user_id) as { data: string } | undefined;
          if (profile) db.prepare('UPDATE profiles SET data=? WHERE user_id=?').run(JSON.stringify({...JSON.parse(profile.data),consent:false}),row.user_id);
        }
        else { db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(password), row.user_id); db.prepare('DELETE FROM sessions WHERE user_id=?').run(row.user_id); }
        // Consume every outstanding link for this user+purpose once one is used.
        db.prepare('DELETE FROM tokens WHERE user_id=? AND purpose=?').run(row.user_id, action); audit(row.user_id, `auth.${action}`, row.user_id); return true;
      });
      return success ? json({ ok: true }) : error('This link is invalid or expired.');
    }
    return error('Unknown authentication action.', 404);
  } catch (cause) {
    const message = cause instanceof Error && /^(Email delivery|Email delivery is)/.test(cause.message) ? cause.message : 'Authentication could not be completed. Please try again.';
    return error(message, 503);
  }
}