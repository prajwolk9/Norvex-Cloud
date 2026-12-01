import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { platform } from '../lib/server/service';
import { getDb, closeDb } from '../lib/server/store';
import { parseProfileExtensions, ProfileFieldError } from '../lib/profile-fields';
import type { DashboardResponse, Profile } from '../lib/types';

const PASSWORD = 'Secure-test-only-423!';
const BASE = 'http://localhost:3002';

const baseProfile = (): Profile => ({
  country: 'Nepal', city: 'Kathmandu', languages: 'English', timezone: 'Asia/Kathmandu',
  device: 'Computer', experience: '', availability: 'Weekdays', consent: true,
});

test('parseProfileExtensions rejects malformed, nonfinite, and abusive values', () => {
  const prev = baseProfile();

  // education must be a plain object and only contain known sub-fields.
  assert.throws(() => parseProfileExtensions({ education: ['school'] }, prev), ProfileFieldError);
  assert.throws(() => parseProfileExtensions({ education: { role: 'admin' } }, prev), ProfileFieldError);
  assert.throws(() => parseProfileExtensions({ education: 7 }, prev), ProfileFieldError);

  // Strict canonical-decimal strings: no signs, exponents, partial or garbage forms.
  for (const bad of ['Infinity', '-Infinity', 'NaN', '1.', '.5', '1e3', '+5', '3.5abc', '0x10', '2/3']) {
    assert.throws(
      () => parseProfileExtensions({ education: { scoreValue: bad, scoreScale: '100' } }, prev),
      ProfileFieldError,
      `score value ${bad} must be rejected`
    );
  }

  // score value and scale are paired; a max is only meaningful for "other".
  assert.throws(() => parseProfileExtensions({ education: { scoreValue: '88' } }, prev), ProfileFieldError);
  assert.throws(() => parseProfileExtensions({ education: { scoreScale: '100' } }, prev), ProfileFieldError);
  assert.throws(() => parseProfileExtensions({ education: { scoreValue: '88', scoreScale: '100', scoreMax: '200' } }, prev), ProfileFieldError);
  assert.throws(() => parseProfileExtensions({ education: { scoreValue: '88', scoreScale: 'other' } }, prev), ProfileFieldError);
  assert.throws(() => parseProfileExtensions({ education: { scoreValue: '150', scoreScale: '100' } }, prev), ProfileFieldError);

  // rank/cohort must be paired positive integers with rank <= cohort.
  assert.throws(() => parseProfileExtensions({ education: { rank: '3.5', cohort: '10' } }, prev), ProfileFieldError);
  assert.throws(() => parseProfileExtensions({ education: { rank: '9', cohort: '5' } }, prev), ProfileFieldError);
  assert.throws(() => parseProfileExtensions({ education: { rank: '3' } }, prev), ProfileFieldError);
  assert.throws(() => parseProfileExtensions({ education: { cohort: '10' } }, prev), ProfileFieldError);
  assert.throws(() => parseProfileExtensions({ education: { rank: '0', cohort: '10' } }, prev), ProfileFieldError);

  // weekly hours: >0 and <=168, finite decimal.
  for (const bad of ['0', '-1', '169', '20h', 'Infinity']) {
    assert.throws(() => parseProfileExtensions({ weeklyHours: bad }, prev), ProfileFieldError, `weeklyHours ${bad}`);
  }

  // skills must be an array of non-empty, bounded strings.
  assert.throws(() => parseProfileExtensions({ selfDeclaredSkills: 'transcription' }, prev), ProfileFieldError);
  assert.throws(() => parseProfileExtensions({ selfDeclaredSkills: ['ok', ''] }, prev), ProfileFieldError);
  assert.throws(() => parseProfileExtensions({ selfDeclaredSkills: [42] }, prev), ProfileFieldError);
  assert.throws(() => parseProfileExtensions({ selfDeclaredSkills: new Array(51).fill('s') }, prev), ProfileFieldError);

  // enums must be exact.
  assert.throws(() => parseProfileExtensions({ currentStatus: 'astronaut' }, prev), ProfileFieldError);
  assert.throws(() => parseProfileExtensions({ education: { level: 'phd' } }, prev), ProfileFieldError);
  assert.throws(() => parseProfileExtensions({ education: { scoreValue: '88', scoreScale: '10' } }, prev), ProfileFieldError);
  assert.throws(() => parseProfileExtensions({ education: { rank: '3', cohort: '10', rankUnknown: 'yes' } }, prev), ProfileFieldError);
});

test('parseProfileExtensions preserves omitted fields and clears explicit empties', () => {
  const prev: Profile = {
    ...baseProfile(),
    currentStatus: 'employed',
    education: { school: 'Old School', level: 'master', rank: '2', cohort: '20' },
    selfDeclaredSkills: ['writing'],
    languageProficiency: 'Native',
    weeklyHours: '30',
  };

  // Old client: no extension keys -> all previous values preserved.
  const kept = parseProfileExtensions({}, prev);
  assert.equal(kept.currentStatus, 'employed');
  assert.deepEqual(kept.education, prev.education);
  assert.deepEqual(kept.selfDeclaredSkills, ['writing']);
  assert.equal(kept.languageProficiency, 'Native');
  assert.equal(kept.weeklyHours, '30');

  // Explicit empties clear each corresponding field.
  const cleared = parseProfileExtensions(
    { currentStatus: '', education: {}, selfDeclaredSkills: [], languageProficiency: '', weeklyHours: '' },
    prev
  );
  assert.equal(cleared.currentStatus, undefined);
  assert.equal(cleared.education, undefined);
  assert.equal(cleared.selfDeclaredSkills, undefined);
  assert.equal(cleared.languageProficiency, undefined);
  assert.equal(cleared.weeklyHours, undefined);

  // null also counts as an explicit empty.
  const nulled = parseProfileExtensions(
    { currentStatus: null, education: null, selfDeclaredSkills: null, languageProficiency: null, weeklyHours: null },
    prev
  );
  assert.equal(nulled.currentStatus, undefined);
  assert.equal(nulled.education, undefined);
  assert.equal(nulled.selfDeclaredSkills, undefined);
  assert.equal(nulled.languageProficiency, undefined);
  assert.equal(nulled.weeklyHours, undefined);

  // rankUnknown permits an omitted rank when a cohort is provided.
  const unknown = parseProfileExtensions({ education: { cohort: '30', rankUnknown: true } }, prev);
  assert.equal(unknown.education?.cohort, '30');
  assert.equal(unknown.education?.rank, undefined);
  assert.equal(unknown.education?.rankUnknown, true);

  // Valid numeric strings roundtrip as strings (no numeric coercion).
  const scored = parseProfileExtensions({ education: { scoreValue: '88.50', scoreScale: '100' } }, prev);
  assert.equal(scored.education?.scoreValue, '88.50');
  assert.equal(scored.education?.scoreScale, '100');
});

test('profile PATCH validates, roundtrips, preserves, clears, and cannot escalate', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'nc-profile-ext-'));
  const keys = ['NC_DATA_DIR', 'NC_SITE_ID', 'NC_APP_URL', 'NC_DEV_MAIL', 'NC_SEED_SAMPLES', 'NODE_ENV'] as const;
  const old = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  try {
    Object.assign(process.env, { NC_DATA_DIR: folder, NC_SITE_ID: 'ext', NC_APP_URL: BASE, NC_DEV_MAIL: '1', NODE_ENV: 'test' });
    Reflect.deleteProperty(process.env, 'NC_SEED_SAMPLES');
    const call = async (path: string, body?: unknown, cookie = '', method?: string, expected = 200) => {
      const response = await platform(new Request(`${BASE}/api/platform${path}`, {
        method: method ?? (body === undefined ? 'GET' : 'POST'),
        headers: { origin: BASE, 'content-type': 'application/json', cookie },
        body: body === undefined ? undefined : JSON.stringify(body),
      }), path.slice(1).split('/'));
      const data = await response.json();
      assert.equal(response.status, expected, `${path}: ${JSON.stringify(data)}`);
      return { data, cookie: response.headers.get('set-cookie')?.split(';')[0] || '' };
    };

    await call('/me');
    const registered = await call('/auth/register', { name: 'Extension Tester', email: 'ext@example.test', password: PASSWORD, consent: true, source: 'test:extensions' });
    const candidateId = registered.data.user.id as string;
    let cookie = (await call('/auth/login', { email: 'ext@example.test', password: PASSWORD })).cookie;

    // Email barrier: an unverified session cannot write a profile.
    await call('/profile', baseProfile(), cookie, 'PATCH', 403);

    // Verify email, then sign in again (verification revokes prior sessions).
    await call('/auth/verify', { token: new URL(registered.data.verificationUrl).searchParams.get('verify'), password: PASSWORD });
    cookie = (await call('/auth/login', { email: 'ext@example.test', password: PASSWORD })).cookie;

    // Consent barrier: consent must be true.
    await call('/profile', { ...baseProfile(), consent: false }, cookie, 'PATCH', 400);

    // New client: full extension roundtrip.
    const full = {
      ...baseProfile(),
      currentStatus: 'student',
      education: { school: 'City College', level: 'bachelor', major: 'Linguistics', year: '2021', graduation: '2025', scoreValue: '88', scoreScale: '100', rank: '3', cohort: '40' },
      selfDeclaredSkills: ['transcription', 'labeling'],
      languageProficiency: 'Fluent',
      weeklyHours: '20',
    };
    const saved = (await call('/profile', full, cookie, 'PATCH')).data.profile as Profile;
    assert.equal(saved.currentStatus, 'student');
    assert.equal(saved.education?.school, 'City College');
    assert.equal(saved.education?.scoreValue, '88');
    assert.equal(saved.education?.scoreScale, '100');
    assert.equal(saved.education?.rank, '3');
    assert.deepEqual(saved.selfDeclaredSkills, ['transcription', 'labeling']);
    assert.equal(saved.languageProficiency, 'Fluent');
    assert.equal(saved.weeklyHours, '20');
    assert.equal(saved.languages, 'English', 'languageProficiency must not replace the original languages field');

    const dash = (await call('/dashboard', undefined, cookie)).data as DashboardResponse;
    assert.deepEqual(dash.profile?.selfDeclaredSkills, ['transcription', 'labeling']);
    assert.equal(dash.profileComplete, true);
    assert.equal(dash.qualifications.length, 0, 'self-declared skills never create qualifications');
    const stored = JSON.parse(String(getDb().prepare('SELECT data FROM profiles WHERE user_id=?').get(candidateId)?.data)) as Profile;
    assert.deepEqual(stored, saved, 'stored JSON roundtrips exactly');

    // Old client: omit every extension key -> stored values are preserved.
    const afterOld = (await call('/profile', baseProfile(), cookie, 'PATCH')).data.profile as Profile;
    assert.equal(afterOld.currentStatus, 'student');
    assert.equal(afterOld.education?.rank, '3');
    assert.deepEqual(afterOld.selfDeclaredSkills, ['transcription', 'labeling']);
    assert.equal(afterOld.weeklyHours, '20');

    // Explicit blank optional fields clear them.
    const cleared = (await call('/profile', { ...baseProfile(), currentStatus: '', education: {}, selfDeclaredSkills: [], languageProficiency: '', weeklyHours: '' }, cookie, 'PATCH')).data.profile as Profile;
    assert.equal(cleared.currentStatus, undefined);
    assert.equal(cleared.education, undefined);
    assert.equal(cleared.selfDeclaredSkills, undefined);
    assert.equal(cleared.languageProficiency, undefined);
    assert.equal(cleared.weeklyHours, undefined);

    // Escalation attempt: role/qualification fields are ignored, never applied.
    await call('/profile', { ...baseProfile(), role: 'admin', qualifications: [{ skill: 'injection', status: 'qualified' }] }, cookie, 'PATCH');
    const afterEscalate = (await call('/dashboard', undefined, cookie)).data as DashboardResponse;
    assert.equal(afterEscalate.user.role, 'candidate');
    assert.equal(afterEscalate.qualifications.length, 0);
    assert.equal(getDb().prepare('SELECT role FROM users WHERE id=?').get(candidateId)?.role, 'candidate');

    // Invalid score / rank / hours are rejected without corrupting the profile.
    await call('/profile', { ...baseProfile(), education: { scoreValue: '88.5abc', scoreScale: '100' } }, cookie, 'PATCH', 400);
    await call('/profile', { ...baseProfile(), education: { scoreValue: 'Infinity', scoreScale: '100' } }, cookie, 'PATCH', 400);
    await call('/profile', { ...baseProfile(), education: { scoreValue: '150', scoreScale: '100' } }, cookie, 'PATCH', 400);
    await call('/profile', { ...baseProfile(), education: { scoreValue: '88' } }, cookie, 'PATCH', 400);
    await call('/profile', { ...baseProfile(), education: { rank: '9', cohort: '5' } }, cookie, 'PATCH', 400);
    await call('/profile', { ...baseProfile(), education: { rank: '3.5', cohort: '10' } }, cookie, 'PATCH', 400);
    await call('/profile', { ...baseProfile(), education: { cohort: '10' } }, cookie, 'PATCH', 400);
    await call('/profile', { ...baseProfile(), weeklyHours: '0' }, cookie, 'PATCH', 400);
    await call('/profile', { ...baseProfile(), weeklyHours: '169' }, cookie, 'PATCH', 400);
    await call('/profile', { ...baseProfile(), weeklyHours: '20h' }, cookie, 'PATCH', 400);
    await call('/profile', { ...baseProfile(), selfDeclaredSkills: 'transcription' }, cookie, 'PATCH', 400);
    await call('/profile', { ...baseProfile(), currentStatus: 'astronaut' }, cookie, 'PATCH', 400);

    // After every rejected write the stored profile is unchanged (base intact, extensions cleared).
    const final = (await call('/dashboard', undefined, cookie)).data as DashboardResponse;
    assert.equal(final.profile?.country, 'Nepal');
    assert.equal(final.profile?.currentStatus, undefined);
    assert.equal(final.profile?.education, undefined);
    assert.equal(final.profileComplete, true);
  } finally {
    closeDb();
    for (const [k, v] of Object.entries(old)) v === undefined ? Reflect.deleteProperty(process.env, k) : (process.env[k] = v);
    rmSync(folder, { recursive: true, force: true });
  }
});
