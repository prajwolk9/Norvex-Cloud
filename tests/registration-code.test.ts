import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { closeDb, getDb } from '../lib/server/store';
import { getSession, handleAuth } from '../lib/server/auth';
import { codeMailContent } from '../lib/server/mail';

const BASE = 'https://registration-code.example.test';
const EMAIL = 'code-person@example.test';
const PASSWORD = 'Fictional-password-423!';
const CHOSEN_PASSWORD = 'Owner-chosen-password-852!';
const digest = (value: string) => createHash('sha256').update(value).digest('hex');

type Gate = { resolve: (response: Response) => void; text: string };
type MailHarness = {
  bodies: string[];
  gates: Gate[];
  failNext: () => void;
  deferNext: () => void;
  track: <T>(request: Promise<T>) => Promise<T>;
};
type AuthBody = {
  message?: string;
  error?: string;
  previewCode?: string;
  user?: { id: string; name: string; email: string; emailVerified: boolean };
};

async function withSetup(mode: 'development' | 'production', run: (mail: MailHarness) => Promise<void>) {
  const directory = mkdtempSync(join(tmpdir(), 'nc-registration-code-'));
  const savedEnv = { ...process.env };
  const savedFetch = globalThis.fetch;
  const bodies: string[] = [];
  const gates: Gate[] = [];
  const pending: Promise<unknown>[] = [];
  let fail = false;
  let deferred = false;

  globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
    assert.equal(String(input), 'https://mail.example.test/send');
    const text = JSON.parse(String(init!.body)).text as string;
    bodies.push(text);
    if (fail) {
      fail = false;
      return new Response('boom', { status: 500 });
    }
    if (deferred) return new Promise<Response>(resolve => { gates.push({ resolve, text }); });
    return new Response('{}', { status: 200 });
  }) as typeof fetch;
  if (mode === 'development') {
    globalThis.fetch = (async () => {
      throw new Error('Local development mail must not use the network.');
    }) as typeof fetch;
  }

  Object.assign(process.env, {
    NODE_ENV: mode === 'development' ? 'test' : 'production',
    NC_APP_URL: BASE,
    NC_SITE_ID: `registration-code-${mode}`,
    NC_DATA_DIR: directory,
    NC_MAIL_TRANSPORT_URL: 'https://mail.example.test/send',
    NC_MAIL_TRANSPORT_TOKEN: 'fictional-transport-token',
    NC_MAIL_FROM: 'no-reply@registration-code.example.test',
    NC_SEED_SAMPLES: '0',
  });
  if (mode === 'development') process.env.NC_DEV_MAIL = '1';
  else Reflect.deleteProperty(process.env, 'NC_DEV_MAIL');

  const mail: MailHarness = {
    bodies,
    gates,
    failNext() { fail = true; },
    deferNext() { deferred = true; },
    track<T>(request: Promise<T>) { pending.push(request); return request; },
  };
  try {
    await run(mail);
  } finally {
    deferred = false;
    fail = true;
    for (const gate of gates) {
      try { gate.resolve(new Response('boom', { status: 500 })); } catch { /* already settled */ }
    }
    await Promise.allSettled(pending);
    globalThis.fetch = savedFetch;
    closeDb();
    for (const key of Object.keys(process.env)) if (!(key in savedEnv)) Reflect.deleteProperty(process.env, key);
    Object.assign(process.env, savedEnv);
    rmSync(directory, { recursive: true, force: true });
  }
}

function authRequest(action: string, body: unknown, cookie?: string) {
  return new Request(`${BASE}/api/platform/auth/${action}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: BASE,
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  });
}

async function call(action: string, body: unknown, cookie?: string) {
  const response = await handleAuth(authRequest(action, body, cookie), action);
  const data = await response.json() as AuthBody;
  return { response, data };
}

function codeFromMail(text: string) {
  const match = text.match(/\b(\d{6})\b/);
  assert.ok(match, 'verification mail contains a six-digit code');
  return match[1];
}

async function waitFor(predicate: () => boolean, message: string) {
  for (let turn = 0; turn < 200; turn++) {
    if (predicate()) return;
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.fail(message);
}

async function sendPreview(email = EMAIL) {
  const { response, data } = await call('send-code', { email });
  assert.equal(response.status, 200);
  assert.match(data.previewCode || '', /^\d{6}$/);
  return data.previewCode!;
}

async function login(email: string, password: string) {
  return call('login', { email, password });
}

test('verification email is branded, localized, escaped and contains the 6-digit code', () => {
  const saved = {
    locale: process.env.NC_DEFAULT_LOCALE,
    brand: process.env.NC_BRAND_NAME,
    company: process.env.NC_COMPANY_NAME,
    support: process.env.NC_SUPPORT_EMAIL,
  };
  try {
    process.env.NC_DEFAULT_LOCALE = 'zh';
    process.env.NC_BRAND_NAME = 'Example Talent';
    process.env.NC_COMPANY_NAME = 'Example Ops';
    process.env.NC_SUPPORT_EMAIL = 'help@example.test';
    const zh = codeMailContent({ to: 'person@example.test', code: '123456' });
    assert.match(zh.subject, /Example Talent/);
    assert.match(zh.text, /123456/);
    assert.match(zh.html, /123456/);
    assert.match(zh.html, /Example Talent/);
    assert.match(zh.html, /Example Ops/);
    assert.match(zh.html, /help@example\.test/);
    assert.match(zh.html, /10 分钟/);
    process.env.NC_DEFAULT_LOCALE = 'en';
    const en = codeMailContent({ to: 'person@example.test', code: '654321' });
    assert.match(en.text, /654321/);
    assert.match(en.html, /expires in 10 minutes/i);
    assert.ok(!/[\u4e00-\u9fff]/.test(en.html.replace(/[“”]/g, '')));
    process.env.NC_BRAND_NAME = 'Evil <script>alert(1)</script>';
    process.env.NC_SUPPORT_EMAIL = 'bad@email<script>';
    const escaped = codeMailContent({ to: 'person@example.test', code: '112233' });
    assert.equal(escaped.html.includes('<script>'), false);
    assert.equal(escaped.html.includes('mailto:bad@email'), false);
  } finally {
    saved.locale === undefined ? delete process.env.NC_DEFAULT_LOCALE : (process.env.NC_DEFAULT_LOCALE = saved.locale);
    saved.brand === undefined ? delete process.env.NC_BRAND_NAME : (process.env.NC_BRAND_NAME = saved.brand);
    saved.company === undefined ? delete process.env.NC_COMPANY_NAME : (process.env.NC_COMPANY_NAME = saved.company);
    saved.support === undefined ? delete process.env.NC_SUPPORT_EMAIL : (process.env.NC_SUPPORT_EMAIL = saved.support);
  }
});

test('development preview code verifies once and is stored only as a hash', async () => {
  await withSetup('development', async () => {
    const code = await sendPreview();
    const db = getDb();
    const row = db.prepare('SELECT code_hash,expires_at,attempts FROM email_codes WHERE email=?').get(EMAIL) as { code_hash: string; expires_at: number; attempts: number };
    assert.equal(row.code_hash, digest(`code:${EMAIL}:${code}`));
    assert.notEqual(row.code_hash, code);
    assert.equal(row.attempts, 0);
    assert.ok(row.expires_at > Date.now() + 8 * 60000, 'the code lives for about ten minutes');

    const verified = await call('verify-code', { name: 'Code Person', email: EMAIL, password: PASSWORD, code, consent: true });
    assert.equal(verified.response.status, 200);
    const cookie = verified.response.headers.get('set-cookie');
    assert.ok(cookie);
    const session = getSession(new Request(BASE, { headers: { cookie: cookie! } }));
    assert.equal(session?.email, EMAIL);
    assert.equal(session?.emailVerified, true);
    assert.equal((db.prepare('SELECT count(*) AS n FROM email_codes WHERE email=?').get(EMAIL) as { n: number }).n, 0);

    const replay = await call('verify-code', { name: 'Code Person', email: EMAIL, password: PASSWORD, code, consent: true });
    assert.equal(replay.response.status, 400);
    assert.match(replay.data.error || '', /invalid or has expired/);
  });
});

test('expired codes fail and five wrong attempts disable the current code', async () => {
  await withSetup('development', async () => {
    const expired = await sendPreview();
    getDb().prepare('UPDATE email_codes SET expires_at=? WHERE email=?').run(Date.now() - 1, EMAIL);
    const expiredResult = await call('verify-code', { name: 'Code Person', email: EMAIL, password: PASSWORD, code: expired, consent: true });
    assert.equal(expiredResult.response.status, 400);
    assert.match(expiredResult.data.error || '', /invalid or has expired/);

    const current = await sendPreview();
    const wrong = current === '000000' ? '000001' : '000000';
    for (let attempt = 1; attempt <= 5; attempt++) {
      const result = await call('verify-code', { name: 'Code Person', email: EMAIL, password: PASSWORD, code: wrong, consent: true });
      assert.equal(result.response.status, 400);
      assert.match(result.data.error || '', /incorrect/);
      const record = getDb().prepare('SELECT attempts FROM email_codes WHERE email=?').get(EMAIL) as { attempts: number };
      assert.equal(record.attempts, attempt);
    }
    const locked = await call('verify-code', { name: 'Code Person', email: EMAIL, password: PASSWORD, code: current, consent: true });
    assert.equal(locked.response.status, 400);
    assert.match(locked.data.error || '', /invalid or has expired/);
  });
});

test('resending a code invalidates the previous code after delivery', async () => {
  await withSetup('development', async () => {
    const first = await sendPreview();
    let second = await sendPreview();
    for (let attempt = 0; attempt < 3 && second === first; attempt++) second = await sendPreview();
    assert.notEqual(second, first);

    const oldCode = await call('verify-code', { name: 'Code Person', email: EMAIL, password: PASSWORD, code: first, consent: true });
    assert.equal(oldCode.response.status, 400);
    assert.match(oldCode.data.error || '', /incorrect|invalid or has expired/);

    const newCode = await call('verify-code', { name: 'Code Person', email: EMAIL, password: PASSWORD, code: second, consent: true });
    assert.equal(newCode.response.status, 200);
  });
});

test('an unverified account changes password and loses pre-verification sessions', async () => {
  await withSetup('development', async () => {
    const registered = await call('register', { name: 'Legacy Name', email: EMAIL, password: PASSWORD, consent: true });
    assert.equal(registered.response.status, 200);
    const oldLogin = await login(EMAIL, PASSWORD);
    assert.equal(oldLogin.response.status, 200);
    const oldCookie = oldLogin.response.headers.get('set-cookie');
    assert.ok(oldCookie);
    assert.equal(getSession(new Request(BASE, { headers: { cookie: oldCookie! } }))?.emailVerified, false);

    const code = await sendPreview();
    const verified = await call('verify-code', { name: 'Chosen Name', email: EMAIL, password: CHOSEN_PASSWORD, code, consent: true });
    assert.equal(verified.response.status, 200);
    assert.ok(verified.response.headers.get('set-cookie'));
    assert.equal(getSession(new Request(BASE, { headers: { cookie: oldCookie! } })), null);

    assert.equal((await login(EMAIL, PASSWORD)).response.status, 401);
    const newLogin = await login(EMAIL, CHOSEN_PASSWORD);
    assert.equal(newLogin.response.status, 200);
    assert.equal(newLogin.data.user?.emailVerified, true);
    assert.equal(newLogin.data.user?.name, 'Chosen Name');
  });
});

test('production never returns a preview code, even with NC_DEV_MAIL set, and failed mail keeps the previous code', async () => {
  await withSetup('production', async ({ bodies, failNext }) => {
    process.env.NC_DEV_MAIL = '1';
    const first = await call('send-code', { email: EMAIL });
    assert.equal(first.response.status, 200);
    assert.equal(first.data.previewCode, undefined);
    assert.equal(bodies.length, 1);
    const deliveredCode = codeFromMail(bodies[0]);

    failNext();
    const failed = await call('send-code', { email: EMAIL });
    assert.equal(failed.response.status, 503);
    assert.equal(failed.data.previewCode, undefined);
    assert.match(failed.data.error || '', /Email delivery failed/);

    const usable = await call('verify-code', { name: 'Code Person', email: EMAIL, password: PASSWORD, code: deliveredCode, consent: true });
    assert.equal(usable.response.status, 200);
  });
});

test('a failed concurrent send cannot delete a newer delivered code', async () => {
  await withSetup('production', async ({ bodies, gates, deferNext, track }) => {
    deferNext();
    const first = track(call('send-code', { email: EMAIL }));
    await waitFor(() => gates.length === 1, 'first mail delivery did not start');
    const second = track(call('send-code', { email: EMAIL }));
    await waitFor(() => gates.length === 2, 'second mail delivery did not start');
    const firstCode = codeFromMail(bodies[0]);
    const secondCode = codeFromMail(bodies[1]);

    gates[0].resolve(new Response('boom', { status: 500 }));
    assert.equal((await first).response.status, 503);
    gates[1].resolve(new Response('{}', { status: 200 }));
    assert.equal((await second).response.status, 200);
    assert.equal((getDb().prepare('SELECT count(*) AS n FROM email_codes WHERE email=?').get(EMAIL) as { n: number }).n, 1);

    if (secondCode !== firstCode) {
      const stale = await call('verify-code', { name: 'Code Person', email: EMAIL, password: PASSWORD, code: firstCode, consent: true });
      assert.equal(stale.response.status, 400);
    }
    const current = await call('verify-code', { name: 'Code Person', email: EMAIL, password: PASSWORD, code: secondCode, consent: true });
    assert.equal(current.response.status, 200);
  });
});

test('send-code is rate limited per email', async () => {
  await withSetup('development', async () => {
    for (let request = 0; request < 5; request++) await sendPreview();
    const limited = await call('send-code', { email: EMAIL });
    assert.equal(limited.response.status, 429);
    assert.equal(limited.data.previewCode, undefined);
    assert.match(limited.data.error || '', /Too many requests/);
  });
});
