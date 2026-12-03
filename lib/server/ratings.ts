import type { Role, User } from '../types';
import { RATING_CRITERIA, isValidScore, type ProjectRating } from '../ratings';
import { getDb, transaction, id, now, audit } from './store';
import { hasCurrentSessionAccess } from './auth';

class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }
function fail(status: number, message: string): never { throw new ApiError(status, message); }
function allow(user: User, roles: Role[]) { if (!roles.includes(user.role)) fail(403, 'You do not have permission.'); }

// The ratings table is created on first use (IF NOT EXISTS), so the platform's
// numbered schema version and its migration tests stay untouched.
function ensureTable(): void {
  getDb().exec(`CREATE TABLE IF NOT EXISTS project_ratings(
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id),
    opportunity_id TEXT NOT NULL REFERENCES opportunities(id),
    quality INTEGER NOT NULL CHECK(quality BETWEEN 1 AND 5),
    accuracy INTEGER NOT NULL CHECK(accuracy BETWEEN 1 AND 5),
    reliability INTEGER NOT NULL CHECK(reliability BETWEEN 1 AND 5),
    communication INTEGER NOT NULL CHECK(communication BETWEEN 1 AND 5),
    note TEXT NOT NULL DEFAULT '',
    rated_by TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(user_id, opportunity_id)
  ); CREATE INDEX IF NOT EXISTS project_ratings_opportunity ON project_ratings(opportunity_id);`);
}

type Row = { id: string; user_id: string; opportunity_id: string; quality: number; accuracy: number; reliability: number; communication: number; note: string; rated_by: string; created_at: string; updated_at: string };
const toRating = (r: Row): ProjectRating => ({ id: r.id, userId: r.user_id, opportunityId: r.opportunity_id, quality: r.quality, accuracy: r.accuracy, reliability: r.reliability, communication: r.communication, note: r.note, ratedBy: r.rated_by, createdAt: r.created_at, updatedAt: r.updated_at });

async function body(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get('content-type')?.includes('application/json')) fail(415, 'JSON required.');
  if (Number(request.headers.get('content-length') || 0) > 16384) fail(413, 'Request too large.');
  let parsed: unknown;
  try { parsed = JSON.parse(await request.text()); } catch { fail(400, 'Invalid JSON.'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) fail(400, 'Invalid request.');
  return parsed as Record<string, unknown>;
}

/**
 * Staff-only contributor ratings, one per contributor per project:
 *   GET    /admin/ratings
 *   PUT    /admin/ratings/{opportunityId}/{userId}
 *   DELETE /admin/ratings/{opportunityId}/{userId}
 * Only admins and managers may read or write; QA and candidates are refused.
 */
export async function handleRatings(request: Request, path: string[], user: User | null): Promise<Response | null> {
  if (path[0] !== 'admin' || path[1] !== 'ratings') return null;
  try {
    if (!user) fail(401, 'Sign in to continue.');
    allow(user, ['admin', 'manager']);
    if (!user.emailVerified) fail(403, 'Verify your email before continuing.');
    ensureTable();
    const method = request.method;
    const write = <T>(operation: () => T): T => transaction(() => {
      if (!hasCurrentSessionAccess(request, user)) fail(403, 'You do not have permission.');
      return operation();
    });

    if (path.length === 2 && method === 'GET') {
      const rows = getDb().prepare('SELECT * FROM project_ratings ORDER BY updated_at DESC').all() as unknown as Row[];
      return Response.json({ ratings: rows.map(toRating) });
    }

    if (path.length === 4 && (method === 'PUT' || method === 'DELETE')) {
      const [opportunityId, userId] = [path[2], path[3]];
      if (method === 'DELETE') {
        const removed = write(() => {
          const res = getDb().prepare('DELETE FROM project_ratings WHERE user_id=? AND opportunity_id=?').run(userId, opportunityId);
          if (Number(res.changes) > 0) audit(user.id, 'rating.removed', userId, { opportunityId });
          return Number(res.changes) > 0;
        });
        return Response.json({ removed });
      }
      const data = await body(request);
      const scores = {} as Record<(typeof RATING_CRITERIA)[number], number>;
      for (const key of RATING_CRITERIA) {
        const v = data[key];
        if (!isValidScore(v)) fail(400, 'Each score must be a whole number from 1 to 5.');
        scores[key] = v;
      }
      const note = data.note === undefined ? '' : typeof data.note === 'string' ? data.note.trim() : fail(400, 'Please check the note.');
      if (note.length > 1000) fail(400, 'Please check the note.');
      const saved = write(() => {
        const db = getDb();
        const person = db.prepare('SELECT role FROM users WHERE id=?').get(userId) as { role: string } | undefined;
        if (!person || person.role !== 'candidate') fail(404, 'Contributor not found.');
        const applied = db.prepare('SELECT 1 AS ok FROM opportunity_applications WHERE user_id=? AND opportunity_id=?').get(userId, opportunityId);
        if (!applied) fail(409, 'This person has not applied to this project.');
        const existing = db.prepare('SELECT id,created_at FROM project_ratings WHERE user_id=? AND opportunity_id=?').get(userId, opportunityId) as { id: string; created_at: string } | undefined;
        const stamp = now();
        if (existing) {
          db.prepare('UPDATE project_ratings SET quality=?,accuracy=?,reliability=?,communication=?,note=?,rated_by=?,updated_at=? WHERE id=?')
            .run(scores.quality, scores.accuracy, scores.reliability, scores.communication, note, user.id, stamp, existing.id);
        } else {
          db.prepare('INSERT INTO project_ratings(id,user_id,opportunity_id,quality,accuracy,reliability,communication,note,rated_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
            .run(id(), userId, opportunityId, scores.quality, scores.accuracy, scores.reliability, scores.communication, note, user.id, stamp, stamp);
        }
        audit(user.id, existing ? 'rating.updated' : 'rating.created', userId, { opportunityId, ...scores });
        return toRating(db.prepare('SELECT * FROM project_ratings WHERE user_id=? AND opportunity_id=?').get(userId, opportunityId) as unknown as Row);
      });
      return Response.json({ rating: saved });
    }
    fail(405, 'Method not allowed.');
  } catch (error) {
    if (error instanceof ApiError) return Response.json({ error: error.message }, { status: error.status });
    console.error('NC ratings error', error instanceof Error ? error.message : 'unknown');
    return Response.json({ error: 'The request could not be completed. Please try again.' }, { status: 500 });
  }
}