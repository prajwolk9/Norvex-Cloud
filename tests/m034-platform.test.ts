import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { platform } from '../lib/server/service';
import { getDb, id, now, closeDb } from '../lib/server/store';
import { hashPassword } from '../lib/server/auth';
import type { AdminResponse, Assessment, Attempt, DashboardResponse, Invitation, Project, Role } from '../lib/types';
import demoPreset from '../lib/m034/presets/m034-demo-a.json';
import activeDemoPreset from '../lib/m034/presets/m034-demo-active.json';
import { isRetiredM034Demo, m034AnswerId } from '../lib/m034/protocol';
import { projectM034Definition, formatM034Errors } from '../lib/server/m034';

const PASSWORD = 'Secure-test-only-423!';

type Call = (path: string, body?: unknown, cookie?: string, method?: string, expected?: number) => Promise<{ data: Record<string, any>; cookie: string }>;

function cloneJson<T = Record<string, unknown>>(value: unknown): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function makeCall(): Call {
  return async (path, body, cookie = '', method, expected = 200) => {
    const response = await platform(new Request(`http://localhost:3002/api/platform${path}`, {
      method: method ?? (body === undefined ? 'GET' : 'POST'),
      headers: { origin: 'http://localhost:3002', 'content-type': 'application/json', cookie },
      body: body === undefined ? undefined : JSON.stringify(body),
    }), path.slice(1).split('/'));
    const data = await response.json();
    assert.equal(response.status, expected, `${path}: ${JSON.stringify(data)}`);
    return { data, cookie: response.headers.get('set-cookie')?.split(';')[0] || '' };
  };
}

function boot(): { folder: string; call: Call } {
  const folder = mkdtempSync(join(tmpdir(), 'nc-m034-'));
  process.env.NC_DATA_DIR = folder;
  process.env.NC_SITE_ID = 'test';
  process.env.NC_APP_URL = 'http://localhost:3002';
  process.env.NC_DEV_MAIL = '1';
  process.env.NC_SEED_SAMPLES = '1';
  Object.assign(process.env, { NODE_ENV: 'test' });
  return { folder, call: makeCall() };
}

function seedUser(role: Role, email: string, verified: number): string {
  const uid = id();
  getDb().prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?)').run(uid, `${role} ${email}`, email, hashPassword(PASSWORD), role, verified, now());
  return uid;
}

async function login(call: Call, email: string): Promise<string> {
  return (await call('/auth/login', { email, password: PASSWORD })).cookie;
}

async function seedVerifiedAdmin(call: Call): Promise<{ id: string; cookie: string }> {
  const adminId = seedUser('admin', 'm034admin@example.test', 1);
  return { id: adminId, cookie: await login(call, 'm034admin@example.test') };
}

async function registerVerifiedCandidate(call: Call, name: string, email: string): Promise<{ id: string; cookie: string }> {
  const registered = await call('/auth/register', { name, email, password: PASSWORD, consent: true, source: 'test' });
  const userId = registered.data.user.id as string;
  await call('/auth/verify', { token: new URL(registered.data.verificationUrl as string).searchParams.get('verify'), password: PASSWORD });
  return { id: userId, cookie: await login(call, email) };
}

async function completeProfileAndBasic(call: Call, adminCookie: string, cookie: string): Promise<void> {
  await call('/profile', { country: 'China', city: 'Shanghai', languages: 'Chinese', timezone: 'UTC+8', device: 'Computer', experience: '', availability: 'Weekdays', consent: true }, cookie, 'PATCH');
  const basic = (await call('/attempts', { assessmentId: 'sample-basic-v1' }, cookie)).data.attempt as Attempt;
  const adminBasic = (await call('/assessments/sample-basic-v1', undefined, adminCookie)).data.assessment as Assessment;
  const answers = Object.fromEntries(adminBasic.questions.map((q) => [q.id, q.answerKey]));
  await call(`/attempts/${basic.id}`, { answers, revision: 0 }, cookie, 'PATCH');
  await call(`/attempts/${basic.id}/submit`, {}, cookie);
}

async function makeProject(call: Call, adminCookie: string, title: string): Promise<Project> {
  return (await call('/admin/projects', { trialAssessmentId: 'sample-trial-v1', skill: 'text-classification', title, description: 'M034 project trial', slots: 5, incentive: 'none', language: 'zh' }, adminCookie, undefined, 201)).data.project as Project;
}

function demoDefinition(): Record<string, unknown> {
  return cloneJson(demoPreset);
}

function buildM034Answer(projected: Record<string, unknown>, complete: boolean, platformAttemptId: string): Record<string, unknown> {
  const dictionaries = projected.dictionaries as Record<string, unknown>;
  const fields = (dictionaries.fieldDictionary as Array<Record<string, unknown>>) || [];
  const sp: Record<string, unknown> = {};
  if (complete) {
    for (const field of fields) {
      if (field.scope === 'sp') sp[String(field.fieldId)] = { verdict: 'correct' };
    }
  }
  const spp = projected.spp as Record<string, unknown>;
  const questionSegments = (spp.segments as Array<Record<string, unknown>>) || [];
  const segments = complete
    ? questionSegments.map((segment) => ({
        segmentId: segment.segmentId,
        fields: Object.fromEntries(((segment.fieldIds as string[]) || []).map((fieldId) => [fieldId, { verdict: 'correct' }])),
      }))
    : [];
  return {
    schemaVersion: 'm034.answer.v1',
    attemptId: m034AnswerId(platformAttemptId),
    questionVersionId: projected.questionVersionId,
    persona: { displayName: 'Forged Persona', role: 'admin' },
    startedAt: '2000-01-01T00:00:00.000Z',
    durationMs: 12345,
    sp,
    spp: { segments },
    sealed: false,
    spOnly: false,
  };
}

function assessmentCount(): number {
  return Number(getDb().prepare('SELECT COUNT(*) AS n FROM assessments').get()?.n);
}

function invitationData(invitationId: string): Invitation {
  return JSON.parse((getDb().prepare('SELECT data FROM invitations WHERE id=?').get(invitationId) as { data: string }).data) as Invitation;
}

function attemptData(attemptId: string): Attempt {
  return JSON.parse((getDb().prepare('SELECT data FROM attempts WHERE id=?').get(attemptId) as { data: string }).data) as Attempt;
}

function projectData(projectId: string): Project {
  return JSON.parse((getDb().prepare('SELECT data FROM projects WHERE id=?').get(projectId) as { data: string }).data) as Project;
}

test('M034 preview/publish authorization and import gates', async () => {
  const { folder, call } = boot();
  try {
    const admin = await seedVerifiedAdmin(call);
    seedUser('qa', 'm034reviewer@example.test', 1);
    seedUser('candidate', 'm034candidate@example.test', 1);
    seedUser('admin', 'm034unverified@example.test', 0);
    const reviewer = await login(call, 'm034reviewer@example.test');
    const candidate = await login(call, 'm034candidate@example.test');
    const unverified = await login(call, 'm034unverified@example.test');

    // Not signed in.
    await call('/admin/m034/preview', { definition: demoDefinition() }, '', undefined, 401);
    // Wrong role (annotator and QA).
    await call('/admin/m034/preview', { definition: demoDefinition() }, candidate, undefined, 403);
    await call('/admin/m034/preview', { definition: demoDefinition() }, reviewer, undefined, 403);
    // Not verified.
    await call('/admin/m034/preview', { definition: demoDefinition() }, unverified, undefined, 403);

    // Aggregated error feedback: a nearly-empty definition yields many issues.
    const badImport = await call('/admin/m034/preview', { definition: {} }, admin.cookie, undefined, 400);
    assert.match(badImport.data.error as string, /M034 校验未通过（\d+ 项）：/);
    assert.ok((badImport.data.error as string).split('；').length > 1, 'multiple errors must be aggregated');

    // Fixture gate: only metadata.fixture === true.
    const notFixture = demoDefinition();
    (notFixture.metadata as Record<string, unknown>).fixture = false;
    const fixtureReject = await call('/admin/m034/preview', { definition: notFixture }, admin.cookie, undefined, 400);
    assert.match(fixtureReject.data.error as string, /fixture/);

    // Media gate: only the two known synthetic tones.
    const remoteMedia = demoDefinition();
    (remoteMedia.media as Array<Record<string, unknown>>)[0].url = 'https://example.test/song.mp3';
    const mediaReject = await call('/admin/m034/preview', { definition: remoteMedia }, admin.cookie, undefined, 400);
    assert.match(mediaReject.data.error as string, /媒体/);

    const wrongDuration = demoDefinition();
    (wrongDuration.media as Array<Record<string, unknown>>)[0].durationMs = 30001;
    await call('/admin/m034/preview', { definition: wrongDuration }, admin.cookie, undefined, 400);

    // Native admin assessment creation must reject m034 (no review bypass).
    const native = await call('/admin/assessments', {
      kind: 'trial', skill: 'text-classification', title: 'Native m034', description: 'x', passScore: 70, maxAttempts: 1, published: true,
      questions: [{ id: 'm034_task', prompt: 'x', type: 'm034', maxPoints: 100 }],
    }, admin.cookie, undefined, 400);
    assert.match(native.data.error as string, /专用预览审核发布入口|M034 questions must be published/);
  } finally {
    closeDb();
    rmSync(folder, { recursive: true, force: true });
  }
});

test('M034 preview projection, publish, idempotency, conflict and project linkage', async () => {
  const { folder, call } = boot();
  try {
    const admin = await seedVerifiedAdmin(call);
    const candidateId = seedUser('candidate', 'm034legacy@example.test', 1);
    const project = await makeProject(call, admin.cookie, 'M034 linkage project');

    // An old invitation and old attempt pin the previous trial (sample-trial-v1).
    const oldInvitation: Invitation = { id: id(), userId: candidateId, projectId: project.id, projectTitle: project.title, description: project.description, incentive: project.incentive, skill: project.skill, trialAssessmentId: 'sample-trial-v1', status: 'accepted', createdAt: now() };
    getDb().prepare('INSERT INTO invitations(id,user_id,project_id,data) VALUES(?,?,?,?)').run(oldInvitation.id, candidateId, project.id, JSON.stringify(oldInvitation));
    const oldAttempt: Attempt = { id: id(), userId: candidateId, assessmentId: 'sample-trial-v1', assessmentTitle: 'Project trial / 项目试标示例', kind: 'trial', skill: 'text-classification', status: 'submitted', answers: { p1: 'legacy' }, score: null, passed: null, feedback: '', createdAt: now(), files: [], revision: 0 };
    getDb().prepare('INSERT INTO attempts(id,user_id,assessment_id,invitation_id,data) VALUES(?,?,?,?,?)').run(oldAttempt.id, candidateId, 'sample-trial-v1', oldInvitation.id, JSON.stringify(oldAttempt));

    const preview = await call('/admin/m034/preview', { definition: demoDefinition() }, admin.cookie);
    assert.match(preview.data.previewHash as string, /^[a-f0-9]{64}$/);
    assert.equal(preview.data.spec.runtimeVersion, 'm034-v6');
    assert.equal(preview.data.spec.definition.fixture, true);
    assert.ok(!JSON.stringify(preview.data.spec).includes('referenceAnswer'));
    assert.ok(!('metadata' in (preview.data.spec.definition as Record<string, unknown>)));

    const beforeCount = assessmentCount();
    const publishBody = { definition: demoDefinition(), previewHash: preview.data.previewHash, projectId: project.id, title: 'M034 实训（演示）', description: '演示题', reviewNote: '已核对合成音与虚构标签。', maxAttempts: 1 };
    const published = await call('/admin/m034/publish', publishBody, admin.cookie, undefined, 201);
    assert.equal(published.data.created, true);
    const assessment = published.data.assessment as Assessment;
    assert.equal(assessment.kind, 'trial');
    assert.equal(assessment.published, true);
    assert.equal(assessment.isSample, false);
    assert.equal(assessment.questions.length, 1);
    assert.equal(assessment.questions[0].type, 'm034');
    assert.equal(assessment.questions[0].maxPoints, 100);
    assert.equal(assessmentCount(), beforeCount + 1);

    // The selected project is linked; the old invitation/attempt keep their trial.
    assert.equal(projectData(project.id).trialAssessmentId, assessment.id);
    assert.equal(invitationData(oldInvitation.id).trialAssessmentId, 'sample-trial-v1');
    assert.equal(attemptData(oldAttempt.id).assessmentId, 'sample-trial-v1');

    // Idempotent republish of the same content to the same project.
    const again = await call('/admin/m034/publish', publishBody, admin.cookie, undefined, 200);
    assert.equal(again.data.created, false);
    assert.equal((again.data.assessment as Assessment).id, assessment.id);
    assert.equal(assessmentCount(), beforeCount + 1);

    // Same version id with different content is rejected, never overwriting.
    const conflicting = demoDefinition();
    (conflicting.title as Record<string, unknown>)['zh-CN'] = '改过的标题';
    const conflictingPreview = await call('/admin/m034/preview', { definition: conflicting }, admin.cookie);
    const conflict = await call('/admin/m034/publish', { definition: conflicting, previewHash: conflictingPreview.data.previewHash, projectId: project.id, title: 'M034 实训（演示）', description: '演示题', reviewNote: 'reviewed', maxAttempts: 1 }, admin.cookie, undefined, 409);
    assert.match(conflict.data.error as string, /不同内容|already exists/);

    // Stale preview hash (content changed after preview) is rejected.
    const stale = await call('/admin/m034/publish', { ...publishBody, definition: conflicting }, admin.cookie, undefined, 409);
    assert.match(stale.data.error as string, /预览校验与提交内容不一致|preview no longer matches/);

    // maxAttempts must be exactly 1.
    await call('/admin/m034/publish', { ...publishBody, maxAttempts: 2 }, admin.cookie, undefined, 400);

    // Non-open project is rejected.
    await call(`/admin/projects/${project.id}/state`, { status: 'closed' }, admin.cookie);
    await call('/admin/m034/publish', publishBody, admin.cookie, undefined, 404);
  } finally {
    closeDb();
    rmSync(folder, { recursive: true, force: true });
  }
});

test('M034 read projection and native choice answerKey rule', async () => {
  const { folder, call } = boot();
  try {
    const admin = await seedVerifiedAdmin(call);
    seedUser('manager', 'm034op@example.test', 1);
    const operator = await login(call, 'm034op@example.test');
    const project = await makeProject(call, admin.cookie, 'M034 projection project');

    const withGold = demoDefinition();
    (withGold.sp as Record<string, unknown>).referenceAnswer = cloneJson((withGold.sp as Record<string, unknown>).preannotation);
    const preview = await call('/admin/m034/preview', { definition: withGold }, admin.cookie);
    const published = await call('/admin/m034/publish', { definition: withGold, previewHash: preview.data.previewHash, projectId: project.id, title: 'M034 投影（演示）', description: 'x', reviewNote: 'reviewed', maxAttempts: 1 }, admin.cookie, undefined, 201);
    const assessmentId = (published.data.assessment as Assessment).id;

    // Admin read is projected too (no referenceAnswer leak, fixture at top level).
    const adminRead = (await call(`/assessments/${assessmentId}`, undefined, admin.cookie)).data.assessment as Assessment;
    const adminDef = adminRead.questions[0].m034!.definition as Record<string, unknown>;
    assert.ok(!JSON.stringify(adminRead).includes('referenceAnswer'));
    assert.equal(adminDef.fixture, true);
    assert.ok(!('metadata' in adminDef));

    // Manager gets the same M034 whitelist projection.
    const opRead = (await call(`/assessments/${assessmentId}`, undefined, operator)).data.assessment as Assessment;
    assert.ok(!JSON.stringify(opRead).includes('referenceAnswer'));

    // Preserve the released native policy: admin and manager keep choice keys.
    const choice = await call('/admin/assessments', {
      kind: 'professional', skill: 'choice-test', title: 'Choice', description: 'x', passScore: 70, maxAttempts: 1, published: true,
      questions: [{ id: 'c1', prompt: 'Pick', type: 'choice', options: ['a', 'b'], answerKey: 'a', maxPoints: 100 }],
    }, admin.cookie, undefined, 201);
    const choiceId = (choice.data.assessment as Assessment).id;
    const adminChoice = (await call(`/assessments/${choiceId}`, undefined, admin.cookie)).data.assessment as Assessment;
    assert.equal(adminChoice.questions[0].answerKey, 'a');
    const opChoice = (await call(`/assessments/${choiceId}`, undefined, operator)).data.assessment as Assessment;
    assert.equal(opChoice.questions[0].answerKey, 'a');
  } finally {
    closeDb();
    rmSync(folder, { recursive: true, force: true });
  }
});

test('M034 complete API flow: draft save, server readback and submit seal', async () => {
  const { folder, call } = boot();
  try {
    const admin = await seedVerifiedAdmin(call);
    const candidate = await registerVerifiedCandidate(call, 'M034 Candidate', 'm034flow@example.test');
    await completeProfileAndBasic(call, admin.cookie, candidate.cookie);
    const project = await makeProject(call, admin.cookie, 'M034 flow project');

    const preview = await call('/admin/m034/preview', { definition: demoDefinition() }, admin.cookie);
    const published = await call('/admin/m034/publish', { definition: demoDefinition(), previewHash: preview.data.previewHash, projectId: project.id, title: 'M034 实训（演示）', description: '演示题', reviewNote: 'reviewed', maxAttempts: 1 }, admin.cookie, undefined, 201);
    const assessment = published.data.assessment as Assessment;
    const spec = assessment.questions[0].m034!;

    // M034 publish never auto-invites; the coordinator's later invite is modeled as a fixture row.
    const invitation: Invitation = { id: id(), userId: candidate.id, projectId: project.id, projectTitle: project.title, description: project.description, incentive: project.incentive, skill: project.skill, trialAssessmentId: assessment.id, status: 'accepted', createdAt: now() };
    getDb().prepare('INSERT INTO invitations(id,user_id,project_id,data) VALUES(?,?,?,?)').run(invitation.id, candidate.id, project.id, JSON.stringify(invitation));

    const projected = (await call(`/assessments/${assessment.id}`, undefined, candidate.cookie)).data.assessment as Assessment;
    const candidateDef = projected.questions[0].m034!.definition as Record<string, unknown>;

    const attempt = (await call('/attempts', { assessmentId: assessment.id, invitationId: invitation.id }, candidate.cookie)).data.attempt as Attempt;
    assert.equal(attempt.status, 'draft');

    // Draft save of an unfinished answer succeeds via validateAnswerStructure.
    const empty = buildM034Answer(candidateDef, false, attempt.id);
    await call(`/attempts/${attempt.id}`, { answers: { m034_task: JSON.stringify(empty) }, revision: 0 }, candidate.cookie, 'PATCH');

    // Server readback: identity is rebound to the existing attempt/version, persona is authoritative.
    const dash = (await call('/dashboard', undefined, candidate.cookie)).data as DashboardResponse;
    const savedAttempt = dash.attempts.find((a) => a.id === attempt.id)!;
    const savedAnswer = JSON.parse(savedAttempt.answers['m034_task']) as Record<string, unknown>;
    assert.equal(savedAnswer.attemptId, `m034-attempt-${attempt.id}`);
    assert.equal(savedAnswer.questionVersionId, spec.questionVersionId);
    assert.notEqual(savedAnswer.questionVersionId, 'forged-version');
    assert.deepEqual(savedAnswer.persona, { displayName: 'M034 Candidate', role: 'candidate' });
    assert.equal(savedAnswer.startedAt, attempt.createdAt);
    assert.equal(savedAnswer.sealed, false);

    // An incomplete answer cannot pass submit (no string-only bypass).
    await call(`/attempts/${attempt.id}/submit`, {}, candidate.cookie, undefined, 400);

    // Save the complete answer, then submit and seal server-side.
    const complete = buildM034Answer(candidateDef, true, attempt.id);
    await call(`/attempts/${attempt.id}`, { answers: { m034_task: JSON.stringify(complete) }, revision: 1 }, candidate.cookie, 'PATCH');
    const submitted = (await call(`/attempts/${attempt.id}/submit`, {}, candidate.cookie)).data.attempt as Attempt;
    assert.equal(submitted.status, 'submitted');
    assert.equal(submitted.score, null); // M034 is never auto-scored.

    const sealedAnswer = JSON.parse(attemptData(attempt.id).answers['m034_task']) as Record<string, unknown>;
    assert.equal(sealedAnswer.sealed, true);
    assert.ok(sealedAnswer.submittedAt);
    assert.equal(sealedAnswer.attemptId, `m034-attempt-${attempt.id}`);
    assert.equal(sealedAnswer.questionVersionId, spec.questionVersionId);
    assert.deepEqual(sealedAnswer.persona, { displayName: 'M034 Candidate', role: 'candidate' });
    assert.ok(typeof sealedAnswer.durationMs === 'number' && (sealedAnswer.durationMs as number) >= 0 && (sealedAnswer.durationMs as number) <= 86400000);
  } finally {
    closeDb();
    rmSync(folder, { recursive: true, force: true });
  }
});

test('M034 abuse boundaries and manual review keep qualification unchanged', async () => {
  const { folder, call } = boot();
  try {
    const admin = await seedVerifiedAdmin(call);
    const reviewerId = seedUser('manager', 'm034assign@example.test', 1);
    const reviewer = await login(call, 'm034assign@example.test');
    const candidateId = seedUser('candidate', 'm034owner@example.test', 1);
    const intruderId = seedUser('candidate', 'm034intruder@example.test', 1);
    // Trigger sample seeding before inserting rows that reference sample assessments.
    await call('/me');
    // Both candidates already passed basic (fixture rows).
    for (const uid of [candidateId, intruderId]) {
      const passed: Attempt = { id: id(), userId: uid, assessmentId: 'sample-basic-v1', assessmentTitle: 'basic', kind: 'basic', skill: 'basic', status: 'graded', answers: {}, score: 100, passed: true, feedback: '', createdAt: now(), files: [], revision: 0 };
      getDb().prepare('INSERT INTO attempts(id,user_id,assessment_id,invitation_id,data) VALUES(?,?,?,?,?)').run(passed.id, uid, 'sample-basic-v1', null, JSON.stringify(passed));
    }
    const candidateCookie = await login(call, 'm034owner@example.test');
    const intruderCookie = await login(call, 'm034intruder@example.test');
    await call('/profile', { country: 'China', city: 'Shanghai', languages: 'Chinese', timezone: 'UTC+8', device: 'Computer', experience: '', availability: 'Weekdays', consent: true }, candidateCookie, 'PATCH');

    const project = await makeProject(call, admin.cookie, 'M034 review project');
    const preview = await call('/admin/m034/preview', { definition: demoDefinition() }, admin.cookie);
    const published = await call('/admin/m034/publish', { definition: demoDefinition(), previewHash: preview.data.previewHash, projectId: project.id, title: 'M034 实训（演示）', description: 'x', reviewNote: 'reviewed', maxAttempts: 1 }, admin.cookie, undefined, 201);
    const assessment = published.data.assessment as Assessment;

    const invitation: Invitation = { id: id(), userId: candidateId, projectId: project.id, projectTitle: project.title, description: project.description, incentive: project.incentive, skill: project.skill, trialAssessmentId: assessment.id, status: 'accepted', createdAt: now() };
    getDb().prepare('INSERT INTO invitations(id,user_id,project_id,data) VALUES(?,?,?,?)').run(invitation.id, candidateId, project.id, JSON.stringify(invitation));

    const attempt = (await call('/attempts', { assessmentId: assessment.id, invitationId: invitation.id }, candidateCookie)).data.attempt as Attempt;

    // Mismatched attempt/version must be rejected, rather than attached to a
    // different song or attempt by rewriting its IDs.
    const projected = (await call(`/assessments/${assessment.id}`, undefined, candidateCookie)).data.assessment as Assessment;
    const candidateDef = projected.questions[0].m034!.definition as Record<string, unknown>;
    const forged = buildM034Answer(candidateDef, false, attempt.id);
    forged.attemptId = 'm034-attempt-someone-else';
    forged.questionVersionId = 'fx-demo-a-vocal@99';
    await call(`/attempts/${attempt.id}`, { answers: { m034_task: JSON.stringify(forged) }, revision: 0 }, candidateCookie, 'PATCH', 409);
    assert.deepEqual(attemptData(attempt.id).answers, {});
    const wrongVersion = buildM034Answer(candidateDef, false, attempt.id);
    wrongVersion.questionVersionId = 'fx-demo-a-vocal@99';
    await call(`/attempts/${attempt.id}`, { answers: { m034_task: JSON.stringify(wrongVersion) }, revision: 0 }, candidateCookie, 'PATCH', 409);
    await call(`/attempts/${attempt.id}`, { answers: { m034_task: JSON.stringify(buildM034Answer(candidateDef, false, attempt.id)) }, revision: 0 }, candidateCookie, 'PATCH');
    const afterForged = JSON.parse(attemptData(attempt.id).answers['m034_task']) as Record<string, unknown>;
    assert.equal(afterForged.attemptId, `m034-attempt-${attempt.id}`);
    assert.equal(afterForged.questionVersionId, (assessment.questions[0].m034!).questionVersionId);

    // Cross-owner write is rejected.
    await call(`/attempts/${attempt.id}`, { answers: { m034_task: JSON.stringify(buildM034Answer(candidateDef, false, attempt.id)) }, revision: 1 }, intruderCookie, 'PATCH', 403);

    // Stale revision is rejected.
    await call(`/attempts/${attempt.id}`, { answers: { m034_task: JSON.stringify(buildM034Answer(candidateDef, false, attempt.id)) }, revision: 0 }, candidateCookie, 'PATCH', 409);

    // Complete and submit, then submitted work is immutable.
    await call(`/attempts/${attempt.id}`, { answers: { m034_task: JSON.stringify(buildM034Answer(candidateDef, true, attempt.id)) }, revision: 1 }, candidateCookie, 'PATCH');
    await call(`/attempts/${attempt.id}/submit`, {}, candidateCookie);
    await call(`/attempts/${attempt.id}`, { answers: { m034_task: '{}' }, revision: 2 }, candidateCookie, 'PATCH', 409);

    // Manual review (no automatic m034 scoring), then trial changes invitation only.
    await call(`/admin/attempts/${attempt.id}/review`, { scores: { m034_task: 85 }, feedback: '学员不能评审' }, candidateCookie, undefined, 403);
    await call(`/admin/attempts/${attempt.id}/assign`, { reviewerId }, admin.cookie);
    const graded = await call(`/admin/attempts/${attempt.id}/review`, { scores: { m034_task: 85 }, feedback: '人工评审通过' }, reviewer);
    assert.equal((graded.data.attempt as Attempt).passed, true);
    assert.equal((graded.data.attempt as Attempt).score, 85);
    assert.equal(invitationData(invitation.id).status, 'qualified');
    assert.equal(getDb().prepare('SELECT COUNT(*) AS n FROM qualifications WHERE user_id=?').get(candidateId)?.n, 0);
    // Reviewers remain able to review through the existing manual path.
    const adminView = (await call('/admin', undefined, reviewer)).data as AdminResponse;
    assert.equal(Array.isArray(adminView.assessments), true);
  } finally {
    closeDb();
    rmSync(folder, { recursive: true, force: true });
  }
});

test('invalid persisted M034 definition fails closed and all import errors are shown', () => {
  assert.throws(() => projectM034Definition({ referenceAnswer: { private: 'never return this raw object' } }));
  const errors = Array.from({length: 12}, (_, index) => ({code:'INVALID_FORMAT',path:'/field-'+index,messageZh:'示例错误'+index}));
  const message = formatM034Errors(errors);
  for (const error of errors) assert.ok(message.includes(error.path));
});

test('active M034 synthetic fixture v3 is non-retired and works end-to-end on a fresh database', async () => {
  assert.equal(isRetiredM034Demo(activeDemoPreset.questionVersionId), false);
  const { folder, call } = boot();
  try {
    const admin = await seedVerifiedAdmin(call);
    const reviewerId = seedUser('qa', 'm034v3qa@example.test', 1);
    const reviewer = await login(call, 'm034v3qa@example.test');
    const cand = await registerVerifiedCandidate(call, 'V3 Candidate', 'm034v3cand@example.test');
    await completeProfileAndBasic(call, admin.cookie, cand.cookie);
    const project = await makeProject(call, admin.cookie, 'M034 Active Demo Project');

    const definition = cloneJson(activeDemoPreset);
    const preview = await call('/admin/m034/preview', { definition }, admin.cookie);
    const published = await call('/admin/m034/publish', {
      definition,
      previewHash: preview.data.previewHash,
      projectId: project.id,
      title: 'M034 合成演示（活跃版）',
      description: 'Active synthetic fixture',
      reviewNote: 'verified active fixture',
      maxAttempts: 1,
    }, admin.cookie, undefined, 201);
    const assessment = published.data.assessment as Assessment;
    assert.equal(assessment.questions[0].m034?.questionVersionId, 'fx-demo-a-vocal@3');

    const invited = await call(`/admin/projects/${project.id}/invite`, { userId: cand.id, directAssign: true }, admin.cookie);
    const inv = invited.data.invitation as Invitation;
    assert.equal(inv.status, 'accepted');

    const attempt = (await call('/attempts', { assessmentId: assessment.id, invitationId: inv.id }, cand.cookie)).data.attempt as Attempt;
    const projected = (await call(`/assessments/${assessment.id}`, undefined, cand.cookie)).data.assessment as Assessment;
    const candidateDef = projected.questions[0].m034!.definition as Record<string, unknown>;
    await call(`/attempts/${attempt.id}`, { answers: { m034_task: JSON.stringify(buildM034Answer(candidateDef, true, attempt.id)) }, revision: 0 }, cand.cookie, 'PATCH');
    await call(`/attempts/${attempt.id}/submit`, {}, cand.cookie);
    await call(`/admin/attempts/${attempt.id}/assign`, { reviewerId }, admin.cookie);
    const graded = await call(`/admin/attempts/${attempt.id}/review`, { scores: { m034_task: 90 }, feedback: 'Synthetic fixture pass' }, reviewer);
    assert.equal((graded.data.attempt as Attempt).passed, true);
  } finally {
    closeDb();
    rmSync(folder, { recursive: true, force: true });
  }
});
