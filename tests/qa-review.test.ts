import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import * as route from '../app/api/platform/[...path]/route';
import { workspaceHref } from '../lib/account-presentation';
import { roleLabel, statusLabel } from '../lib/presentation';
import { closeDb, getDb, id, now } from '../lib/server/store';
import type { AdminResponse, Assessment, Attempt, DashboardResponse, FileRecord, Invitation, MeResponse, Opportunity, Project, Role } from '../lib/types';

const origin = 'http://localhost:3002';
const profile = {
  country: 'Nepal', city: 'Kathmandu', languages: 'English', timezone: 'UTC',
  device: 'Computer', availability: 'Weekdays', consent: true,
};
const questions = [
  { id: 'choice', prompt: 'Choose a label.', type: 'choice', options: ['Alpha', 'Beta'], answerKey: 'Beta', maxPoints: 30 },
  { id: 'written', prompt: 'Explain the label.', type: 'text', maxPoints: 70 },
];
const materials = [{ title: 'Simulation instructions', body: 'Use the supplied annotation vocabulary.' }];
const grade = { scores: { written: 60 }, feedback: 'The explanation supports the selected label.' };

function fixtureAccount(role: Role, email: string, verified = true) {
  const userId = id();
  const token = randomBytes(32).toString('base64url');
  const db = getDb();
  db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?)').run(userId, email, email, 'synthetic-hash', role, +verified, now());
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(createHash('sha256').update(token).digest('hex'), userId, Date.now() + 3600000);
  return { id: userId, cookie: 'nc_session=' + token, email };
}

function request(path: string, cookie: string, method: 'GET' | 'POST' | 'PATCH', body?: BodyInit) {
  return route[method](new Request(origin + '/api/platform' + path, {
    method,
    headers: { origin, cookie, ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }) },
    body,
    ...(body instanceof ReadableStream ? { duplex: 'half' } : {}),
  }), { params: Promise.resolve({ path: path.slice(1).split('/') }) });
}

async function api<T = unknown>(path: string, cookie: string, expected: number, body?: unknown, method: 'GET' | 'POST' | 'PATCH' = body === undefined ? 'GET' : 'POST'): Promise<T> {
  const response = await request(path, cookie, method, body === undefined ? undefined : JSON.stringify(body));
  const json = await response.json() as T;
  assert.equal(response.status, expected, `${method} ${path}: ${JSON.stringify(json)}`);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  return json;
}

async function attach(attempt: Attempt, cookie: string): Promise<{ attempt: Attempt; file: FileRecord }> {
  const form = new FormData();
  form.set('file', new File(['synthetic evidence'], 'evidence.txt', { type: 'text/plain' }));
  const response = await request(`/attempts/${attempt.id}/files`, cookie, 'POST', form);
  assert.equal(response.status, 200);
  return response.json();
}

test('two QA leads read submitted work across assignments and only the assigned QA can write', async t => {
  const folder = mkdtempSync(join(tmpdir(), 'nc-qa-review-'));
  const env = { NC_DATA_DIR: folder, NC_SITE_ID: 'qa-regression', NC_APP_URL: origin, NC_SEED_SAMPLES: '0', NODE_ENV: 'test' };
  const previous = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]));
  Object.assign(process.env, env);
  t.after(() => {
    closeDb();
    rmSync(folder, { recursive: true, force: true });
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
  const admin = fixtureAccount('admin', 'admin@example.test');
  const manager = fixtureAccount('manager', 'manager@example.test');
  const qa1 = fixtureAccount('qa', 'qa1@example.test');
  const qa2 = fixtureAccount('qa', 'qa2@example.test');
  const inactiveQa = fixtureAccount('qa', 'inactive-qa@example.test', false);
  const annotator = fixtureAccount('candidate', 'private-annotator@example.test');
  const applicant = fixtureAccount('candidate', 'private-applicant@example.test');
  const unverified = fixtureAccount('candidate', 'unverified@example.test', false);

  assert.equal((await api<MeResponse>('/me', qa1.cookie, 200)).user?.role, 'qa');
  assert.equal(workspaceHref('qa'), '/admin');
  await api('/admin', inactiveQa.cookie, 403);
  const seedTest = async (kind: Assessment['kind'], title: string, published = true) => (
    await api<{ assessment: Assessment }>('/admin/assessments', manager.cookie, 201,
      { kind, skill: 'qa-fixture', title, description: 'Synthetic assessment', passScore: 65, materials, questions, published })
  ).assessment;
  const simulation = await seedTest('trial', 'Annotation simulation', false);
  const draftOnlyTest = await seedTest('professional', 'Draft-only ability');
  const reviewedAbility = await seedTest('professional', 'Reviewed ability');
  await api(`/admin/assessments/${simulation.id}/state`, manager.cookie, 200, { published: true });
  const { project } = await api<{ project: Project }>('/admin/projects', manager.cookie, 201, {
    title: simulation.title, description: 'Synthetic project', skill: simulation.skill, slots: 10,
    incentive: 'Practice only', trialAssessmentId: simulation.id,
  });
  const dispatchPath = `/admin/projects/${project.id}/invite`;
  await api(dispatchPath, manager.cookie, 400, { userId: annotator.id });
  await api(dispatchPath, manager.cookie, 400, { userId: unverified.id, directAssign: true });
  await api(dispatchPath, manager.cookie, 400, { userId: qa1.id, directAssign: true });
  await api(dispatchPath, qa1.cookie, 403, { userId: annotator.id, directAssign: true });

  // Interest on the board never creates an invitation or grants access to the linked work.
  const { opportunity } = await api<{ opportunity: Opportunity }>('/admin/opportunities', manager.cookie, 201, {
    title: project.title, summary: 'Trial opening', description: 'Synthetic opportunity', requirements: 'Interest only',
    skill: project.skill, location: 'Remote', languages: 'English', commitment: 'Flexible', compensation: 'Practice only', status: 'open',
  });
  await api('/profile', applicant.cookie, 200, profile, 'PATCH');
  await api(`/opportunities/${opportunity.id}/apply`, applicant.cookie, 200, {});
  const boardDashboard = await api<DashboardResponse>('/dashboard', applicant.cookie, 200);
  assert.equal(boardDashboard.applications.length, 1);
  assert.deepEqual(boardDashboard.invitations, []);
  await api(`/assessments/${simulation.id}`, applicant.cookie, 403);
  await api(`/learning/${simulation.id}/complete`, applicant.cookie, 403, { version: simulation.version });

  const { invitation } = await api<{ invitation: Invitation }>(dispatchPath, manager.cookie, 200, { userId: annotator.id, directAssign: true });
  assert.equal(invitation.directAssigned, true);
  assert.equal(invitation.status, 'accepted');
  const directDashboard = await api<DashboardResponse>('/dashboard', annotator.cookie, 200);
  assert.equal(directDashboard.profileComplete, false);
  assert.equal(directDashboard.basicPassed, false);
  assert.deepEqual(directDashboard.qualifications, []);
  const input = await api<{ assessment: Assessment }>(`/assessments/${simulation.id}`, annotator.cookie, 200);
  assert.deepEqual(input.assessment.materials, materials);
  const learningPath = `/learning/${simulation.id}/complete`;
  const learning = await api(learningPath, annotator.cookie, 200, { version: simulation.version });
  assert.deepEqual(await api(learningPath, annotator.cookie, 200, { version: simulation.version }), learning);
  await api('/attempts', applicant.cookie, 403, { assessmentId: simulation.id, invitationId: invitation.id });
  const { attempt: draft } = await api<{ attempt: Attempt }>('/attempts', annotator.cookie, 200, { assessmentId: simulation.id, invitationId: invitation.id });
  const attachment = await attach(draft, annotator.cookie);
  await api('/attempts', applicant.cookie, 403, { assessmentId: draftOnlyTest.id });
  // A basic pass opens ordinary abilities, then one answer stays a draft.
  const { assessment: basic } = await api<{ assessment: Assessment }>('/admin/assessments', manager.cookie, 201, {
    kind: 'basic', title: 'Base test', description: 'Synthetic basic exam', passScore: 60, published: true,
    questions: [{ ...questions[0], maxPoints: 100 }],
  });
  const { attempt: basicAttempt } = await api<{ attempt: Attempt }>('/attempts', applicant.cookie, 200, { assessmentId: basic.id });
  await api(`/attempts/${basicAttempt.id}`, applicant.cookie, 200, { revision: 0, answers: { choice: 'Beta' } }, 'PATCH');
  await api(`/attempts/${basicAttempt.id}/submit`, applicant.cookie, 200, {});
  const { attempt: abilityDraft } = await api<{ attempt: Attempt }>('/attempts', applicant.cookie, 200, { assessmentId: draftOnlyTest.id });
  const draftAttachment = await attach(abilityDraft, applicant.cookie);
  const { attempt: ability } = await api<{ attempt: Attempt }>('/attempts', applicant.cookie, 200, { assessmentId: reviewedAbility.id });
  await api(`/attempts/${ability.id}`, applicant.cookie, 200, { revision: 0, answers: { choice: 'Beta', written: 'Reason for the label.' } }, 'PATCH');
  await api(`/attempts/${ability.id}/submit`, applicant.cookie, 200, {});

  for (const qa of [qa1, qa2]) {
    const view = await api<AdminResponse>('/admin', qa.cookie, 200);
    assert.ok(view.attempts.some(a => a.id === ability.id && a.status === 'submitted'));
    assert.ok(!view.attempts.some(a => [draft.id, abilityDraft.id].includes(a.id)));
    await api(`/assessments/${simulation.id}`, qa.cookie, 404);
    await api(`/assessments/${draftOnlyTest.id}`, qa.cookie, 404);
    await api(`/files/${attachment.file.id}`, qa.cookie, 404);
  }

  await api(`/attempts/${draft.id}`, annotator.cookie, 200, {
    revision: attachment.attempt.revision, answers: { choice: 'Beta', written: 'Label supported by the evidence.' },
  }, 'PATCH');
  await api(`/attempts/${draft.id}/submit`, annotator.cookie, 200, {});
  const assignPath = `/admin/attempts/${draft.id}/assign`;
  const reviewPath = `/admin/attempts/${draft.id}/review`;
  for (const qa of [qa1, qa2]) {
    const view = await api<AdminResponse>('/admin', qa.cookie, 200);
    const submitted = view.attempts.find(a => a.id === draft.id);
    assert.ok(submitted);
    assert.equal(submitted.status, 'submitted');
    assert.equal(submitted.reviewerId, undefined);
    assert.equal(submitted.userId, undefined);
    assert.equal(submitted.userName, undefined);
    assert.equal(submitted.invitationId, undefined);
    assert.equal(view.stats.pendingReviews, 2);
    assert.deepEqual([view.users, view.projects, view.invitations, view.audit], [[], [], [], []]);
    assert.deepEqual([view.stats.participants, view.stats.qualified, view.stats.projects], [0, 0, 0]);
    assert.ok(!JSON.stringify(view).includes(annotator.email));
    assert.ok(!JSON.stringify(view).includes(applicant.email));
    assert.ok(!JSON.stringify(view).includes('answerKey'));
    const assessment = await api<{ assessment: Assessment }>(`/assessments/${simulation.id}`, qa.cookie, 200);
    assert.deepEqual(assessment.assessment.materials, materials);
    assert.equal(assessment.assessment.questions[0].answerKey, undefined);
    const file = await request(`/files/${attachment.file.id}`, qa.cookie, 'GET');
    assert.equal(file.status, 200);
    assert.equal(await file.text(), 'synthetic evidence');
    await api(`/files/${draftAttachment.file.id}`, qa.cookie, 404);
    await api(reviewPath, qa.cookie, 404, grade);
  }
  await api(assignPath, manager.cookie, 400, { reviewerId: inactiveQa.id });
  await api(assignPath, manager.cookie, 200, { reviewerId: qa1.id });
  assert.equal((await api<AdminResponse>('/admin', qa1.cookie, 200)).attempts.find(a => a.id === draft.id)?.reviewerId, qa1.id);
  await api(reviewPath, qa2.cookie, 404, grade);

  // Reassign while QA1's score body is still streaming. The write checks assignment at commit.
  let pendingBody!: ReadableStreamDefaultController<Uint8Array>;
  const stale = request(reviewPath, qa1.cookie, 'POST', new ReadableStream({ start(controller) { pendingBody = controller; } }));
  await api(assignPath, admin.cookie, 200, { reviewerId: qa2.id });
  pendingBody.enqueue(new TextEncoder().encode(JSON.stringify(grade)));
  pendingBody.close();
  assert.equal((await stale).status, 404);
  const previousQaView = await api<AdminResponse>('/admin', qa1.cookie, 200);
  assert.equal(previousQaView.attempts.find(a => a.id === draft.id)?.status, 'submitted');
  assert.equal(previousQaView.attempts.find(a => a.id === draft.id)?.reviewerId, undefined);
  const { attempt: graded } = await api<{ attempt: Attempt }>(reviewPath, qa2.cookie, 200, grade);
  assert.equal(graded.score, 90);
  assert.equal(graded.passed, true);
  assert.equal(graded.reviewerId, qa2.id);
  assert.equal(graded.userId, undefined);
  await api(reviewPath, qa2.cookie, 409, grade);
  assert.equal((await api<AdminResponse>('/admin', qa1.cookie, 200)).attempts.find(a => a.id === draft.id)?.status, 'graded');
  assert.equal((await api<DashboardResponse>('/dashboard', annotator.cookie, 200)).invitations[0].status, 'qualified');

  const abilityReview = `/admin/attempts/${ability.id}/review`;
  const abilityAssign = `/admin/attempts/${ability.id}/assign`;
  await api(abilityAssign, manager.cookie, 200, { reviewerId: qa1.id });
  await api(`/admin/users/${qa1.id}/role`, admin.cookie, 200, { role: 'candidate' });
  await api('/admin', qa1.cookie, 403);
  assert.equal((await api<MeResponse>('/me', qa1.cookie, 200)).user?.role, 'candidate');
  assert.equal((await api<AdminResponse>('/admin', manager.cookie, 200)).attempts.find(a => a.id === ability.id)?.reviewerId, undefined);

  // Former annotators can lead QA, including when their historic submission is in the queue.
  await api(`/admin/users/${applicant.id}/role`, admin.cookie, 200, { role: 'qa' });
  await api(abilityAssign, manager.cookie, 400, { reviewerId: applicant.id });
  const raw = getDb().prepare('SELECT data FROM attempts WHERE id=?').get(ability.id);
  getDb().prepare('UPDATE attempts SET data=? WHERE id=?').run(JSON.stringify({ ...JSON.parse(String(raw?.data)), reviewerId: applicant.id }), ability.id);
  const own = (await api<AdminResponse>('/admin', applicant.cookie, 200)).attempts.find(a => a.id === ability.id);
  assert.ok(own);
  assert.equal(own.reviewerId, undefined);
  await api(abilityReview, applicant.cookie, 404, grade);
  await api(abilityReview, manager.cookie, 200, grade);

  for (const path of ['/dashboard', '/opportunities', `/opportunities/${opportunity.id}`, '/admin/opportunities', '/admin/export', '/admin/m034/audio/vfull_000017_t1_v']) {
    await api(path, qa2.cookie, 403);
  }
  for (const path of ['/admin/assessments', '/admin/m034/preview', '/admin/m034/publish', '/admin/projects',
    assignPath, `/admin/users/${qa2.id}/role`, `/learning/${simulation.id}/complete`, '/attempts']) {
    await api(path, qa2.cookie, 403, {});
  }
  await api('/profile', qa2.cookie, 403, profile, 'PATCH');
  await api(`/admin/users/${admin.id}/role`, admin.cookie, 409, { role: 'qa' });
  await api(`/admin/users/${qa2.id}/role`, admin.cookie, 400, { role: ['qa'] });
});

test('canonical role labels are shared with status presentation', () => {
  const expected = [
    ['candidate', '标注员', 'Annotator'], ['qa', 'QA 审核员', 'QA Reviewer'],
    ['manager', '普通管理员', 'Administrator'], ['admin', '最高权限管理员', 'Super Administrator'],
  ] as const;
  for (const [role, zh, en] of expected) {
    assert.equal(roleLabel(role, 'zh'), zh);
    assert.equal(statusLabel(role, 'en'), en);
  }
});
