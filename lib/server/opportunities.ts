import type { Opportunity, OpportunityPhase, OpportunityApplication, MyApplication, Profile, Role, User } from '../types';
import { getDb, transaction, id, now, audit } from './store';
import { hasCurrentSessionAccess } from './auth';

class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }
function fail(status: number, message: string): never { throw new ApiError(status, message); }
function field(value: unknown, name: string, max: number): string {
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > max) fail(400, `Please check ${name}.`);
  return value.trim();
}
function json<T>(row: unknown): T | null { return row ? JSON.parse((row as { data: string }).data) as T : null; }
function allow(user: User, roles: Role[]) { if (!roles.includes(user.role)) fail(403, 'You do not have permission.'); }
function verified(user: User) { if (!user.emailVerified) fail(403, 'Verify your email before continuing.'); }
function profile(userId: string) { return json<Profile>(getDb().prepare('SELECT data FROM profiles WHERE user_id=?').get(userId)); }
function complete(p: Profile | null) { return !!p && !!(p.country && p.city && p.languages && p.device && p.availability && p.consent); }
function opportunity(opportunityId: string): Opportunity {
  const o = json<Opportunity>(getDb().prepare('SELECT data FROM opportunities WHERE id=?').get(opportunityId));
  if (!o) fail(404, 'Opportunity not found.');
  return o;
}
async function body(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get('content-type')?.includes('application/json')) fail(415, 'JSON required.');
  if (Number(request.headers.get('content-length') || 0) > 65536) fail(413, 'Request too large.');
  const reader = request.body?.getReader(); let total = 0; const chunks: Uint8Array[] = [];
  if (reader) { for (;;) { const { done, value } = await reader.read(); if (done) break; total += value.length; if (total > 65536) { await reader.cancel(); fail(413, 'Request too large.'); } chunks.push(value); } }
  let parsed: unknown; try { parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { fail(400, 'Invalid JSON.'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) fail(400, 'Invalid request.');
  return parsed as Record<string, unknown>;
}
function validate(data: Record<string, unknown>): Omit<Opportunity, 'id' | 'createdAt' | 'updatedAt' | 'status'> & { status?: Opportunity['status'] } {
  const status = data.status;
  const phase = data.phase;
  if (phase !== undefined && phase !== '' && phase !== 'upcoming' && phase !== 'ongoing' && phase !== 'on_hold' && phase !== 'completed') fail(400, 'Invalid stage.');
  if (status !== undefined && status !== 'draft' && status !== 'open' && status !== 'closed') fail(400, 'Invalid status.');
  // Only allowlisted fields are read, so prototype-pollution style keys are ignored.
  return {
    title: field(data.title, 'title', 180),
    summary: field(data.summary, 'summary', 500),
    description: field(data.description, 'description', 6000),
    requirements: field(data.requirements, 'requirements', 6000),
    skill: field(data.skill, 'skill', 100),
    location: field(data.location, 'location', 200),
    languages: field(data.languages, 'languages', 200),
    commitment: field(data.commitment, 'commitment', 500),
    compensation: field(data.compensation, 'compensation', 1000),
    // Omit status entirely when absent so PATCH merges preserve the current value.
    ...(status === undefined ? {} : { status }),
    // Optional display stage; omitted keeps the current value, an empty string clears it.
    ...(phase === undefined ? {} : { phase: phase === '' ? undefined : (phase as OpportunityPhase) }),
  };
}
function myApplication(row: { id: string; created_at: string; opportunity_id: string }, o: Opportunity): MyApplication {
  return { id: row.id, opportunityId: row.opportunity_id, title: o.title, skill: o.skill, opportunityStatus: o.status, createdAt: row.created_at };
}
export function myApplications(userId: string): MyApplication[] {
  return (getDb().prepare('SELECT a.id,a.opportunity_id,a.created_at,o.data FROM opportunity_applications a JOIN opportunities o ON o.id=a.opportunity_id WHERE a.user_id=? ORDER BY a.created_at DESC').all(userId) as unknown as { id: string; opportunity_id: string; created_at: string; data: string }[])
    .map(r => myApplication(r, JSON.parse(r.data) as Opportunity));
}

export async function handleOpportunities(request: Request, path: string[], user: User | null): Promise<Response | null> {
  try {
    const method = request.method;
    if (user?.role === 'qa') fail(403, 'You do not have permission.');
    const write = <T>(actor: User, operation: () => T): T => transaction(() => {
      if (!hasCurrentSessionAccess(request, actor)) fail(403, 'You do not have permission.');
      return operation();
    });
    if (path[0] === 'opportunities' && path.length === 1 && method === 'GET') {
      const list = getDb().prepare('SELECT data FROM opportunities').all().map(r => json<Opportunity>(r)!)
        .filter(o => o.status === 'open')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return Response.json({ opportunities: list });
    }
    if (path[0] === 'opportunities' && path.length === 2 && path[1] === 'all' && method === 'GET') {
      // Public project showcase: open projects plus closed (on hold or completed) ones, never drafts.
      const list = getDb().prepare('SELECT data FROM opportunities').all().map(r => json<Opportunity>(r)!)
        .filter(o => o.status === 'open' || o.status === 'closed')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return Response.json({ opportunities: list });
    }
    if (path[0] === 'opportunities' && path.length === 2 && method === 'GET') {
      const o = opportunity(path[1]);
      if (o.status !== 'open') fail(404, 'Opportunity not found.');
      return Response.json({ opportunity: o });
    }
    if (path[0] === 'opportunities' && path.length === 3 && path[2] === 'apply' && method === 'POST') {
      if (!user) fail(401, 'Sign in to continue.');
      allow(user, ['candidate']); verified(user);
      if (!complete(profile(user.id))) fail(400, 'Complete your profile first.');
      await body(request);
      const created = write(user, () => {
        const existing = getDb().prepare('SELECT id,opportunity_id,created_at FROM opportunity_applications WHERE user_id=? AND opportunity_id=?').get(user.id, path[1]) as { id: string; opportunity_id: string; created_at: string } | undefined;
        if (existing) return myApplication(existing, opportunity(path[1])); // idempotent retry, even if closed since
        const o = opportunity(path[1]);
        if (o.status === 'draft') fail(404, 'Opportunity not found.');
        if (o.status !== 'open') fail(409, 'This opportunity is not open.');
        const a: OpportunityApplication = { id: id(), userId: user.id, opportunityId: o.id, createdAt: now() };
        getDb().prepare('INSERT INTO opportunity_applications(id,user_id,opportunity_id,created_at) VALUES(?,?,?,?)').run(a.id, a.userId, a.opportunityId, a.createdAt);
        audit(user.id, 'opportunity.applied', a.id, { opportunityId: o.id, status: o.status });
        return { id: a.id, opportunityId: o.id, title: o.title, skill: o.skill, opportunityStatus: o.status, createdAt: a.createdAt };
      });
      return Response.json({ application: created });
    }
    if (path[0] === 'admin' && path[1] === 'opportunities') {
      if (!user) fail(401, 'Sign in to continue.');
      allow(user, ['admin', 'manager']); verified(user);
      if (path.length === 2 && method === 'GET') {
        const opportunities = getDb().prepare('SELECT data FROM opportunities').all().map(r => json<Opportunity>(r)!)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const applications = getDb().prepare('SELECT id AS id,user_id AS userId,opportunity_id AS opportunityId,created_at AS createdAt FROM opportunity_applications ORDER BY created_at DESC').all();
        return Response.json({ opportunities, applications });
      }
      if (path.length === 2 && method === 'POST') {
        const v = validate(await body(request));
        const o: Opportunity = { ...v, status: v.status ?? 'draft', id: id(), createdAt: now(), updatedAt: now() };
        write(user, () => {
          getDb().prepare('INSERT INTO opportunities(id,data) VALUES(?,?)').run(o.id, JSON.stringify(o));
          audit(user.id, 'opportunity.created', o.id, { status: o.status });
        });
        return Response.json({ opportunity: o }, { status: 201 });
      }
      if (path.length === 4 && path[3] === 'state' && method === 'POST') {
        const data=await body(request),status=data.status;
        if(status!=='draft'&&status!=='open'&&status!=='closed')fail(400,'Invalid status.');
        const updated=write(user,()=>{
          const current=opportunity(path[2]);if(current.status===status)return current;
          const next:Opportunity={...current,status,updatedAt:now()};
          getDb().prepare('UPDATE opportunities SET data=? WHERE id=?').run(JSON.stringify(next),next.id);
          audit(user.id,'opportunity.updated',next.id,{status});return next;
        });
        return Response.json({opportunity:updated});
      }
      if (path.length === 3 && method === 'PATCH') {
        const v = validate(await body(request));
        const updated = write(user, () => {
          const current = opportunity(path[2]);
          const next: Opportunity = { ...current, ...v };
          const changed = (['title', 'summary', 'description', 'requirements', 'skill', 'location', 'languages', 'commitment', 'compensation', 'status', 'phase'] as const).some(k => next[k] !== current[k]);
          if (!changed) return current;
          next.updatedAt = now();
          getDb().prepare('UPDATE opportunities SET data=? WHERE id=?').run(JSON.stringify(next), next.id);
          audit(user.id, 'opportunity.updated', next.id, { status: next.status });
          return next;
        });
        return Response.json({ opportunity: updated });
      }
    }
    return null;
  } catch (error) {
    if (error instanceof ApiError) return Response.json({ error: error.message }, { status: error.status });
    console.error('NC opportunities error', error instanceof Error ? error.message : 'unknown');
    return Response.json({ error: 'The request could not be completed. Please try again.' }, { status: 500 });
  }
}