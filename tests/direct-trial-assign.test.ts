import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { platform } from '../lib/server/service';
import { getDb, id, now, closeDb } from '../lib/server/store';
import { hashPassword } from '../lib/server/auth';
import { systemText } from '../lib/presentation';
import type { Assessment, Attempt, DashboardResponse, Invitation, Project, Role } from '../lib/types';
import demoPreset from '../lib/m034/presets/m034-demo-a.json';
import { m034AnswerId } from '../lib/m034/protocol';
import { projectM034Definition } from '../lib/server/m034';

const PASSWORD = 'Secure-test-only-423!';

type Call = (path: string, body?: unknown, cookie?: string, method?: string, expected?: number) => Promise<{ data: Record<string, any>; cookie: string }>;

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
  const folder = mkdtempSync(join(tmpdir(), 'nc-direct-assign-'));
  process.env.NC_DATA_DIR = folder;
  process.env.NC_SITE_ID = 'test';
  process.env.NC_APP_URL = 'http://localhost:3002';
  process.env.NC_DEV_MAIL = '1';
  process.env.NC_SEED_SAMPLES = '1';
  Object.assign(process.env, { NODE_ENV: 'test' });
  return { folder, call: makeCall() };
}

function seedUser(role: Role, name: string, email: string, verified: number): string {
  const uid = id();
  getDb().prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?)').run(uid, name, email, hashPassword(PASSWORD), role, verified, now());
  return uid;
}

async function login(call: Call, email: string): Promise<string> {
  return (await call('/auth/login', { email, password: PASSWORD })).cookie;
}

function buildCompleteM034Answer(projected: Record<string, unknown>, platformAttemptId: string): Record<string, unknown> {
  const dictionaries = projected.dictionaries as Record<string, unknown>;
  const fields = (dictionaries.fieldDictionary as Array<Record<string, unknown>>) || [];
  const sp: Record<string, unknown> = {};
  for (const field of fields) {
    if (field.scope === 'sp') sp[String(field.fieldId)] = { verdict: 'correct' };
  }
  const spp = projected.spp as Record<string, unknown>;
  const questionSegments = (spp.segments as Array<Record<string, unknown>>) || [];
  const segments = questionSegments.map((segment) => ({
    segmentId: segment.segmentId,
    fields: Object.fromEntries(((segment.fieldIds as string[]) || []).map((fieldId) => [fieldId, { verdict: 'correct' }])),
  }));
  return {
    schemaVersion: 'm034.answer.v1',
    attemptId: m034AnswerId(platformAttemptId),
    questionVersionId: projected.questionVersionId,
    persona: { displayName: 'Test Candidate', role: 'candidate' },
    startedAt: now(),
    durationMs: 2500,
    sp,
    spp: { segments },
    sealed: false,
    spOnly: false,
  };
}

test('manager publishes and dispatches vetted M034 to an unprofiled annotator for QA review', async () => {
  const { folder, call } = boot();
  try {
    seedUser('admin', 'Super Admin', 'admin@example.test', 1);
    const managerId = seedUser('manager', 'Ops Manager', 'manager@example.test', 1);
    const qaId = seedUser('qa', 'QA Team Lead', 'qa@example.test', 1);
    const candidateId = seedUser('candidate', 'Brand New Annotator', 'fresh@example.test', 1);
    const otherCandidateId = seedUser('candidate', 'Other Annotator', 'other@example.test', 1);
    const unverifiedId = seedUser('candidate', 'Unverified User', 'unv@example.test', 0);

    const admin = await login(call, 'admin@example.test');
    const manager = await login(call, 'manager@example.test');
    const qa = await login(call, 'qa@example.test');
    const fresh = await login(call, 'fresh@example.test');
    const other = await login(call, 'other@example.test');

    // Create base trial & publish M034 demo-a onto M034 project, plus an unrelated Project B
    const project = (await call('/admin/projects', {
      trialAssessmentId: 'sample-trial-v1',
      skill: 'text-classification',
      title: 'M034 音乐标注项目实训',
      description: 'Direct M034 trial test',
      slots: 5,
      incentive: 'test',
      language: 'zh',
    }, admin, undefined, 201)).data.project as Project;

    const preview = (await call('/admin/m034/preview', { definition: demoPreset }, manager)).data;
    const publish = {
      definition: demoPreset,
      previewHash: preview.previewHash,
      projectId: project.id,
      title: 'M034 音乐标注操作实训（演示题）',
      description: 'M034 v2 demo',
      reviewNote: 'approved test',
      maxAttempts: 1,
    };
    await call('/admin/m034/publish', publish, qa, undefined, 403);
    await call('/admin/m034/publish', { ...publish, previewHash: 'stale' }, manager, undefined, 409);
    const m034Trial = (await call('/admin/m034/publish', publish, manager, undefined, 201)).data.assessment as Assessment;

    const projectB = (await call('/admin/projects', {
      trialAssessmentId: 'sample-trial-v1',
      skill: 'text-classification',
      title: 'Project B Standard Gate',
      description: 'Standard project',
      slots: 5,
      incentive: 'test',
      language: 'en',
    }, admin, undefined, 201)).data.project as Project;

    // 1. Standard invite still rejects unqualified candidate; candidate cannot invite; unverified cannot be direct-assigned.
    await call(`/admin/projects/${project.id}/invite`, { userId: candidateId }, admin, undefined, 400);
    await call(`/admin/projects/${project.id}/invite`, { userId: candidateId, directAssign: true }, fresh, undefined, 403);
    await call(`/admin/projects/${project.id}/invite`, { userId: unverifiedId, directAssign: true }, admin, undefined, 400);
    await call(`/admin/projects/${project.id}/invite`, { userId: candidateId, directAssign: 'yes' }, admin, undefined, 400);

    // 2. Manager (and admin) can direct-assign without prior profile or exams
    const directRes = await call(`/admin/projects/${project.id}/invite`, { userId: candidateId, directAssign: true }, manager);
    const inv = directRes.data.invitation as Invitation;
    assert.equal(inv.status, 'accepted');
    assert.equal(inv.directAssigned, true);
    assert.equal(inv.assignedBy, managerId);
    assert.equal(inv.trialAssessmentId, m034Trial.id);

    // Idempotent repeat assign keeps exact invitation id and state
    const repeatRes = await call(`/admin/projects/${project.id}/invite`, { userId: candidateId, directAssign: true }, admin);
    assert.equal(repeatRes.data.invitation.id, inv.id);

    // Check audit and notification localization
    const auditRow = getDb().prepare("SELECT action, actor_id, details FROM audit WHERE action='project.direct_assigned' AND target_id=?").get(inv.id) as { action: string; actor_id: string; details: string } | undefined;
    assert.ok(auditRow);
    assert.equal(auditRow.actor_id, managerId);
    assert.equal(JSON.parse(auditRow.details).bypassPrerequisites, true);

    const dash = (await call('/dashboard', undefined, fresh)).data as DashboardResponse;
    assert.equal(dash.profileComplete, false);
    assert.equal(dash.basicPassed, false);
    assert.equal(dash.qualifications.length, 0);
    assert.equal(dash.invitations.length, 1);
    assert.equal(dash.invitations[0].directAssigned, true);
    assert.match(systemText(dash.notifications[0].message, 'zh'), /^已直接分配项目测试: /);
    assert.match(systemText(dash.notifications[0].message, 'en'), /^Direct trial assigned: /);
    assert.equal(systemText('Direct trial assigned.', 'zh'), '已直接派发测试题，对方可直接登录作答。');

    // 3. Direct-assigned fresh candidate still CANNOT bypass basic/professional or Project B gates
    await call('/attempts', { assessmentId: 'sample-basic-v1' }, fresh, undefined, 400);
    await call('/attempts', { assessmentId: 'sample-text-v1' }, fresh, undefined, 400);
    // Fake a normal invited-then-accepted invitation on Project B directly in DB? Even simpler: try direct inv on Project B -> 400 (no profile)
    const invB: Invitation = { id: id(), userId: candidateId, projectId: projectB.id, projectTitle: projectB.title, description: projectB.description, incentive: projectB.incentive, skill: projectB.skill, trialAssessmentId: 'sample-trial-v1', status: 'accepted', createdAt: now() };
    getDb().prepare('INSERT INTO invitations(id,user_id,project_id,data) VALUES(?,?,?,?)').run(invB.id, candidateId, projectB.id, JSON.stringify(invB));
    await call('/attempts', { assessmentId: 'sample-trial-v1', invitationId: invB.id }, fresh, undefined, 400);
    // Cannot use someone else's direct invitation either
    await call('/attempts', { assessmentId: m034Trial.id, invitationId: inv.id }, other, undefined, 400);

    // The direct invitation opens the matching question with no profile or basic pass.
    const fetched = (await call(`/assessments/${m034Trial.id}`, undefined, fresh)).data.assessment as Assessment;
    assert.equal(fetched.id, m034Trial.id);
    const draft = (await call('/attempts', { assessmentId: m034Trial.id, invitationId: inv.id }, fresh)).data.attempt as Attempt;
    assert.equal(draft.status, 'draft');
    assert.equal(draft.invitationId, inv.id);
    await call(`/admin/attempts/${draft.id}/m034-comments`, { target: { section: 'sp' }, text: 'Draft is not reviewable' }, manager, undefined, 409);


    const projected = projectM034Definition(demoPreset as Record<string, unknown>);
    const answerPayload = JSON.stringify(buildCompleteM034Answer(projected, draft.id));
    const saved = (await call(`/attempts/${draft.id}`, { answers: { m034_task: answerPayload }, revision: draft.revision }, fresh, 'PATCH')).data.attempt as Attempt;
    assert.equal(saved.status, 'draft');

    const submitted = (await call(`/attempts/${draft.id}/submit`, {}, fresh)).data.attempt as Attempt;
    assert.equal(submitted.status, 'submitted');

    // QA can open the submitted M034 before assignment and the frame keeps its answer binding.
    const qaView = (await call('/admin', undefined, qa)).data;
    const projectedAnswer = JSON.parse(qaView.attempts.find((a: Attempt) => a.id === draft.id).answers.m034_task);
    assert.equal(projectedAnswer.attemptId, m034AnswerId(draft.id));
    assert.equal(projectedAnswer.questionVersionId, projected.questionVersionId);
    assert.equal(projectedAnswer.sealed, true);
    assert.equal(projectedAnswer.persona, undefined);
    assert.equal(qaView.assessments.find((a: Assessment) => a.id === m034Trial.id).questions[0].m034.definition.referenceAnswer, undefined);

    // Assignment grants QA the ability to leave an annotation and grade.
    const commentPath = `/admin/attempts/${draft.id}/m034-comments`;
    const spComment = { target: { section: 'sp', fieldId: 'sp.tempo' }, text: 'Double-check the tempo.' };
    await call(commentPath, spComment, other, undefined, 403);
    await call(commentPath, spComment, qa, undefined, 404);
    await call(`/admin/attempts/${draft.id}/assign`, { reviewerId: qaId }, manager);
    await call(commentPath, { ...spComment, target: { section: 'spp', segmentId: 'unknown-segment' } }, qa, undefined, 400);
    const added = (await call(commentPath, spComment, qa, undefined, 201)).data.comments;
    assert.equal(added[0].fieldId, 'sp.tempo');
    assert.equal(added[0].text, spComment.text);

    // 4. The assigned QA grades the submitted trial
    const graded = (await call(`/admin/attempts/${draft.id}/review`, { scores: { m034_task: 88 }, feedback: '标注结构与字段校验完整，通过！' }, qa)).data.attempt as Attempt;
    assert.equal(graded.status, 'graded');
    assert.equal(graded.passed, true);
    assert.equal(graded.userId, undefined);
    assert.equal(JSON.parse(graded.answers.m034_task).persona, undefined);

    assert.equal(graded.m034Comments?.length, 1);
    const second = (await call(commentPath, { target: { section: 'sp' }, text: 'Final quality check.' }, admin, undefined, 201)).data.comments;
    assert.equal(second.length, 2);
    const afterDash = (await call('/dashboard', undefined, fresh)).data as DashboardResponse;
    const ownWork = afterDash.attempts.find(a => a.id === draft.id);
    assert.equal(ownWork?.m034Comments?.length, 2);
    assert.equal(ownWork?.feedback, '标注结构与字段校验完整，通过！');
    assert.deepEqual(ownWork?.answers, submitted.answers);
    assert.equal((await call('/dashboard', undefined, other)).data.attempts.some((a: Attempt) => a.id === draft.id), false);
    assert.equal(afterDash.invitations.find((x) => x.id === inv.id)?.status, 'qualified');
    assert.equal(afterDash.qualifications.length, 0, 'Trial completion must not mint general skill qualifications');

    // 5. Upgrading a prior declined invitation on Project B with directAssign (without existing attempts) flips it to accepted + directAssigned
    // And directAssign on an invitation that already has attempts preserves attempt history
    const repeatWithAttempt = await call(`/admin/projects/${project.id}/invite`, { userId: candidateId, directAssign: true }, admin);
    assert.equal(repeatWithAttempt.data.invitation.status, 'qualified');

    const declinedInv: Invitation = { id: id(), userId: otherCandidateId, projectId: project.id, projectTitle: project.title, description: project.description, incentive: project.incentive, skill: project.skill, trialAssessmentId: 'old-trial', status: 'declined', createdAt: now() };
    getDb().prepare('INSERT INTO invitations(id,user_id,project_id,data) VALUES(?,?,?,?)').run(declinedInv.id, otherCandidateId, project.id, JSON.stringify(declinedInv));
    const upgraded = (await call(`/admin/projects/${project.id}/invite`, { userId: otherCandidateId, directAssign: true }, admin)).data.invitation as Invitation;
    assert.equal(upgraded.id, declinedInv.id);
    assert.equal(upgraded.status, 'accepted');
    assert.equal(upgraded.directAssigned, true);
    assert.equal(upgraded.trialAssessmentId, m034Trial.id);
  } finally {
    closeDb();
    rmSync(folder, { recursive: true, force: true });
  }
});

for (const scoring of ['automatic', 'manual'] as const) {
  test(`direct trials and formal invitations use separate capacity with ${scoring} scoring`, async () => {
    const { folder, call } = boot();
    try {
      seedUser('admin', 'Admin', 'admin@example.test', 1);
      seedUser('manager', 'Manager', 'manager@example.test', 1);
      const admin = await login(call, 'admin@example.test');
      const manager = await login(call, 'manager@example.test');
      const skill = 'text-classification';
      const automatic = scoring === 'automatic';
      const trial = (await call('/admin/assessments', {
        title: 'Capacity trial',
        description: 'Synthetic trial for grading capacity',
        kind: 'trial',
        skill,
        passScore: 75,
        maxAttempts: 1,
        published: true,
        questions: [automatic
          ? { id: 'trial', prompt: 'Choose the correct label.', type: 'choice', options: ['Correct', 'Incorrect'], answerKey: 'Correct', maxPoints: 100 }
          : { id: 'trial', prompt: 'Explain the classification.', type: 'text', maxPoints: 100 }],
      }, admin, undefined, 201)).data.assessment as Assessment;
      const project = (await call('/admin/projects', {
        trialAssessmentId: trial.id,
        skill,
        title: 'One-place project',
        description: 'Synthetic capacity fixture',
        slots: 1,
        incentive: 'Practice only',
      }, admin, undefined, 201)).data.project as Project;
      const invitePath = `/admin/projects/${project.id}/invite`;

      async function participant(name: string) {
        const email = `${name}@example.test`;
        const userId = seedUser('candidate', name, email, 1);
        return { userId, cookie: await login(call, email) };
      }

      async function saveAnswers(cookie: string, assessmentId: string, answers: Record<string, string>, invitationId?: string) {
        const draft = (await call('/attempts', { assessmentId, invitationId }, cookie)).data.attempt as Attempt;
        await call(`/attempts/${draft.id}`, { answers, revision: draft.revision }, cookie, 'PATCH');
        return draft.id;
      }

      async function getDashboard(cookie: string) {
        return (await call('/dashboard', undefined, cookie)).data as DashboardResponse;
      }

      async function finalizeTrial(cookie: string, invitationId: string, expected = 200) {
        const attemptId = await saveAnswers(cookie, trial.id, { trial: 'Correct' }, invitationId);
        const submitted = await call(`/attempts/${attemptId}/submit`, {}, cookie, undefined, automatic ? expected : 200);
        if (automatic) return { attemptId, data: submitted.data };
        assert.equal(submitted.data.attempt.status, 'submitted');
        const reviewed = await call(`/admin/attempts/${attemptId}/review`, {
          scores: { trial: 100 }, feedback: 'Passing work.',
        }, manager, undefined, expected);
        return { attemptId, data: reviewed.data };
      }

      async function gradeTrainee(name: string, dispatcher: string) {
        const trainee = await participant(name);
        const { data: { invitation } } = await call(invitePath, { userId: trainee.userId, directAssign: true }, dispatcher);
        const before = await getDashboard(trainee.cookie);
        assert.equal(before.profileComplete, false);
        assert.equal(before.invitations[0].simulationResult, undefined);
        const { data } = await finalizeTrial(trainee.cookie, invitation.id);
        assert.equal(data.attempt.status, 'graded');
        assert.equal(data.attempt.passed, true);
        const after = await getDashboard(trainee.cookie);
        assert.equal(after.invitations[0].status, 'qualified');
        assert.equal(after.invitations[0].simulationResult, true);
        assert.equal(after.qualifications.length, 0);
      }

      async function acceptFormalInvitation(name: string) {
        const candidate = await participant(name);
        await call('/profile', {
          country: 'Nepal', city: 'Kathmandu', languages: 'English', timezone: 'Asia/Kathmandu',
          device: 'Computer', availability: 'Weekdays', consent: true,
        }, candidate.cookie, 'PATCH');
        const basic = (await call('/assessments/sample-basic-v1', undefined, candidate.cookie)).data.assessment as Assessment;
        const basicAttempt = await saveAnswers(candidate.cookie, basic.id, Object.fromEntries(basic.questions.map(q => [q.id, q.options![0]])));
        await call(`/attempts/${basicAttempt}/submit`, {}, candidate.cookie);
        const skillAttempt = await saveAnswers(candidate.cookie, 'sample-text-v1', { t1: 'Negative', t2: 'Neutral' });
        await call(`/attempts/${skillAttempt}/submit`, {}, candidate.cookie);
        await call(`/admin/attempts/${skillAttempt}/review`, { scores: { t1: 50, t2: 50 }, feedback: 'Qualified.' }, manager);
        const { data } = await call(invitePath, { userId: candidate.userId }, admin);
        const invitation = data.invitation as Invitation;
        await call(`/invitations/${invitation.id}/respond`, { accept: true }, candidate.cookie);
        return { ...candidate, invitation };
      }

      await gradeTrainee('trainee-one', manager);
      const admitted = await acceptFormalInvitation('formal-one');
      const { attemptId: admittedAttemptId, data } = await finalizeTrial(admitted.cookie, admitted.invitation.id);
      assert.equal(data.attempt.passed, true);
      const before = await getDashboard(admitted.cookie);
      const [admission] = before.invitations;
      const admittedAttempt = before.attempts.find(a => a.id === admittedAttemptId);
      assert.equal(admittedAttempt?.score, 100);
      assert.equal(admission.status, 'qualified');
      assert.equal(admission.simulationResult, undefined);

      const row = getDb().prepare('SELECT data FROM invitations WHERE id=?').get(admission.id) as { data: string };
      const savedAdmission = JSON.parse(row.data) as Invitation;
      const reassignAdmission = () => call(invitePath, { userId: admitted.userId, directAssign: true }, manager);
      assert.deepEqual((await reassignAdmission()).data.invitation, savedAdmission);

      // Model a pre-existing admission whose direct-assignment flag predates simulation results.
      const historical = { ...savedAdmission, directAssigned: true };
      getDb().prepare('UPDATE invitations SET data=? WHERE id=?').run(JSON.stringify(historical), admission.id);
      await gradeTrainee('trainee-two', admin);

      const waitlisted = await acceptFormalInvitation('formal-two');
      const blocked = await finalizeTrial(waitlisted.cookie, waitlisted.invitation.id, 409);
      assert.match(blocked.data.error, /Project places are full/);
      const blockedDashboard = await getDashboard(waitlisted.cookie);
      assert.equal(blockedDashboard.invitations[0].status, 'accepted');
      const blockedAttempt = blockedDashboard.attempts.find(a => a.id === blocked.attemptId);
      assert.equal(blockedAttempt?.status, automatic ? 'draft' : 'submitted');
      assert.equal(blockedAttempt?.score, null);

      assert.deepEqual((await reassignAdmission()).data.invitation, historical);
      if (!automatic) {
        await call(`/admin/attempts/${admittedAttemptId}/review`, { scores: { trial: 0 }, feedback: 'Duplicate grade.' }, manager, undefined, 409);
      }
      assert.deepEqual((await call(`/attempts/${admittedAttemptId}/submit`, {}, admitted.cookie)).data.attempt, admittedAttempt);
      const admittedDashboard = await getDashboard(admitted.cookie);
      assert.deepEqual(admittedDashboard.invitations[0], { ...admission, directAssigned: true });
      assert.deepEqual(admittedDashboard.attempts.find(a => a.id === admittedAttemptId), admittedAttempt);
    } finally {
      closeDb();
      rmSync(folder, { recursive: true, force: true });
    }
  });
}
