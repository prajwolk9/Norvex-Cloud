import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { getDb, id, now, audit, transaction } from '../lib/server/store';

// Syncs projects from site/projects.json into the database. A project is identified by its title.
//
//   npm run projects:sync                       Adds projects that are missing, as drafts. Nothing existing changes.
//   npm run projects:sync -- --update           Also rewrites the text of projects that already exist.
//   npm run projects:sync -- --publish          Uses each project's "status" from the file (open / closed / draft)
//                                               for new projects, and also for existing ones when combined with --update.
const update = process.argv.includes('--update');
const publish = process.argv.includes('--publish');
const fields = { title: 180, summary: 500, description: 6000, requirements: 6000, skill: 100, location: 200, languages: 200, commitment: 500, compensation: 1000 } as const;
const statuses = ['draft', 'open', 'closed'];
const phases = ['upcoming', 'ongoing', 'on_hold', 'completed'];

const list = JSON.parse(readFileSync(resolve('site/projects.json'), 'utf8')) as Record<string, unknown>[];
if (!Array.isArray(list)) throw new Error('site/projects.json must contain a list of projects.');

let added = 0, updated = 0, unchanged = 0;
transaction(() => {
  const db = getDb();
  const existing = new Map<string, Record<string, unknown>>();
  for (const r of db.prepare('SELECT data FROM opportunities').all() as { data: string }[]) {
    const o = JSON.parse(r.data) as Record<string, unknown>;
    existing.set(String(o.title), o);
  }
  for (const item of list) {
    const text: Record<string, string> = {};
    for (const [key, max] of Object.entries(fields)) {
      const value = item[key];
      if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Error(`Project "${String(item.title)}": please check "${key}" (required, up to ${max} characters).`);
      text[key] = value.trim();
    }
    const phase = typeof item.phase === 'string' && phases.includes(item.phase) ? item.phase : undefined;
    const wanted = typeof item.status === 'string' && statuses.includes(item.status) ? item.status : 'draft';
    const current = existing.get(text.title);
    if (!current) {
      const record = { ...text, ...(phase ? { phase } : {}), status: publish ? wanted : 'draft', id: id(), createdAt: now(), updatedAt: now() };
      db.prepare('INSERT INTO opportunities(id,data) VALUES(?,?)').run(record.id, JSON.stringify(record));
      audit(null, 'opportunity.created', record.id, { status: record.status, source: 'projects:sync' });
      added++;
      continue;
    }
    if (!update) { unchanged++; continue; }
    const next: Record<string, unknown> = { ...current, ...text, ...(phase ? { phase } : {}), status: publish ? wanted : current.status, updatedAt: now() };
    const changed = [...Object.keys(fields), 'status', 'phase'].some((k) => next[k] !== current[k]);
    if (!changed) { unchanged++; continue; }
    db.prepare('UPDATE opportunities SET data=? WHERE id=?').run(JSON.stringify(next), String(current.id));
    audit(null, 'opportunity.updated', String(current.id), { status: next.status, source: 'projects:sync' });
    updated++;
  }
});
console.log(`Added ${added}, updated ${updated}, unchanged ${unchanged}.${publish ? '' : ' (No statuses were applied. Add --publish to apply the status from the file.)'}`);