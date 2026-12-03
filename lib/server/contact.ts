import { createHash } from 'node:crypto';
import type { Role, User } from '../types';
import { getDb, transaction, id, now, audit } from './store';
import { hasCurrentSessionAccess } from './auth';

class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }
function fail(status: number, message: string): never { throw new ApiError(status, message); }
function allow(user: User, roles: Role[]) { if (!roles.includes(user.role)) fail(403, 'You do not have permission.'); }

export const CONTACT_TOPICS = ['projects', 'payment', 'account', 'partnership', 'other'] as const;
export const CONTACT_STATUSES = ['new', 'read', 'replied'] as const;
export type ContactTopic = (typeof CONTACT_TOPICS)[number];
export type ContactStatus = (typeof CONTACT_STATUSES)[number];
export interface ContactMessage {
  id: string; name: string; email: string; topic: ContactTopic; subject: string; message: string;
  status: ContactStatus; createdAt: string; handledBy: string | null; handledAt: string | null;
}

// Created on first use (IF NOT EXISTS) so the platform's schema version and migration tests stay untouched.
function ensureTable(): void {
  getDb().exec(`CREATE TABLE IF NOT EXISTS contact_messages(
    id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, topic TEXT NOT NULL,
    subject TEXT NOT NULL, message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','read','replied')),
    created_at TEXT NOT NULL, handled_by TEXT, handled_at TEXT
  ); CREATE INDEX IF NOT EXISTS contact_messages_status ON contact_messages(status, created_at);`);
}
type Row = { id: string; name: string; email: string; topic: string; subject: string; message: string; status: string; created_at: string; handled_by: string | null; handled_at: string | null };
const toMessage = (r: Row): ContactMessage => ({ id: r.id, name: r.name, email: r.email, topic: r.topic as ContactTopic, subject: r.subject, message: r.message, status: r.status as ContactStatus, createdAt: r.created_at, handledBy: r.handled_by, handledAt: r.handled_at });

const digest = (v: string) => createHash('sha256').update(v).digest('hex');
function rateLimit(key: string, limit: number): boolean {
  return transaction(() => {
    const db = getDb();
    db.prepare('DELETE FROM rate_limits WHERE reset_at<?').run(Date.now());
    const row = db.prepare('SELECT count FROM rate_limits WHERE key=?').get(key) as { count: number } | undefined;
    if (row && row.count >= limit) return false;
    db.prepare('INSERT INTO rate_limits VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1').run(key, Date.now() + 15 * 60000);
    return true;
  });
}
async function body(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get('content-type')?.includes('application/json')) fail(415, 'JSON required.');
  if (Number(request.headers.get('content-length') || 0) > 16384) fail(413, 'Request too large.');
  let parsed: unknown;
  try { parsed = JSON.parse(await request.text()); } catch { fail(400, 'Invalid JSON.'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) fail(400, 'Invalid request.');
  return parsed as Record<string, unknown>;
}
function text(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== 'string') fail(400, `Please check ${label}.`);
  const v = value.replace(/\r\n/g, '\n').trim();
  if (v.length < min || v.length > max) fail(400, `Please check ${label}.`);
  return v;
}

/**
 * POST   /contact                      public: leave a message for the team
 * GET    /admin/messages               staff: list messages (admin, manager)
 * PATCH  /admin/messages/{id}          staff: { status: 'new' | 'read' | 'replied' }
 * DELETE /admin/messages/{id}          staff: remove a message
 */
export async function handleContact(request: Request, path: string[], user: User | null): Promise<Response | null> {
  const isPublic = path[0] === 'contact' && path.length === 1;
  const isAdmin = path[0] === 'admin' && path[1] === 'messages';
  if (!isPublic && !isAdmin) return null;
  try {
    ensureTable();
    const method = request.method;

    if (isPublic) {
      if (method !== 'POST') fail(405, 'Method not allowed.');
      const data = await body(request);
      // Hidden field that real visitors never fill in: bots that do get a silent "success".
      if (typeof data.website === 'string' && data.website.trim() !== '') return Response.json({ ok: true }, { status: 201 });
      const name = text(data.name, 'your name', 1, 100);
      const email = text(data.email, 'your email', 3, 200).toLowerCase();
      if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) fail(400, 'Please check your email.');
      const topic = data.topic === undefined ? 'other' : data.topic;
      if (!CONTACT_TOPICS.includes(topic as ContactTopic)) fail(400, 'Please check the topic.');
      const subject = text(data.subject, 'the subject', 3, 150);
      const message = text(data.message, 'your message', 10, 3000);
      if (!rateLimit('contact:global', 60) || !rateLimit(`contact:${digest(email)}`, 3)) fail(429, 'Too many messages. Please try again later.');
      const messageId = id();
      transaction(() => {
        getDb().prepare('INSERT INTO contact_messages(id,name,email,topic,subject,message,status,created_at) VALUES(?,?,?,?,?,?,?,?)')
          .run(messageId, name, email, topic as string, subject, message, 'new', now());
        audit(user?.id ?? null, 'contact.received', messageId, { topic });
      });
      return Response.json({ ok: true }, { status: 201 });
    }

    if (!user) fail(401, 'Sign in to continue.');
    allow(user, ['admin', 'manager']);
    if (!user.emailVerified) fail(403, 'Verify your email before continuing.');
    const write = <T>(operation: () => T): T => transaction(() => {
      if (!hasCurrentSessionAccess(request, user)) fail(403, 'You do not have permission.');
      return operation();
    });
    if (path.length === 2 && method === 'GET') {
      const rows = getDb().prepare('SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 500').all() as unknown as Row[];
      return Response.json({ messages: rows.map(toMessage) });
    }
    if (path.length === 3 && method === 'PATCH') {
      const status = (await body(request)).status;
      if (!CONTACT_STATUSES.includes(status as ContactStatus)) fail(400, 'Invalid status.');
      const updated = write(() => {
        const db = getDb();
        const current = db.prepare('SELECT * FROM contact_messages WHERE id=?').get(path[2]) as unknown as Row | undefined;
        if (!current) fail(404, 'Message not found.');
        if (current.status !== status) {
          db.prepare('UPDATE contact_messages SET status=?,handled_by=?,handled_at=? WHERE id=?')
            .run(status as string, status === 'new' ? null : user.id, status === 'new' ? null : now(), path[2]);
          audit(user.id, 'contact.status', path[2], { status });
        }
        return toMessage(db.prepare('SELECT * FROM contact_messages WHERE id=?').get(path[2]) as unknown as Row);
      });
      return Response.json({ message: updated });
    }
    if (path.length === 3 && method === 'DELETE') {
      const removed = write(() => {
        const res = getDb().prepare('DELETE FROM contact_messages WHERE id=?').run(path[2]);
        if (Number(res.changes) > 0) audit(user.id, 'contact.deleted', path[2]);
        return Number(res.changes) > 0;
      });
      return Response.json({ removed });
    }
    fail(405, 'Method not allowed.');
  } catch (error) {
    if (error instanceof ApiError) return Response.json({ error: error.message }, { status: error.status });
    console.error('NC contact error', error instanceof Error ? error.message : 'unknown');
    return Response.json({ error: 'The request could not be completed. Please try again.' }, { status: 500 });
  }
}