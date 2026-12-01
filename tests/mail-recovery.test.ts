import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getDb, closeDb, id, now } from '../lib/server/store';
import { handleAuth, getSession, hashPassword } from '../lib/server/auth';

type Gate = { resolve: (response: Response) => void; text: string };

const BASE = 'https://platform.example.test';
const digest = (value: string) => createHash('sha256').update(value).digest('hex');

async function withSetup(fn: (mail: { deliveries: string[]; gates: Gate[]; failNext: () => void; deferNext: () => void; track:(request:Promise<Response>)=>Promise<Response> }) => Promise<void>) {
  const directory = mkdtempSync(join(tmpdir(), 'nc-mail-recovery-'));
  const savedEnv = { ...process.env };
  const savedFetch = globalThis.fetch;
  const deliveries: string[] = [];
  const gates: Gate[] = [];
  const pending: Promise<Response>[] = [];
  let fail = false;
  let deferred = false;
  globalThis.fetch = (async (_input: unknown, init?: RequestInit) => {
    assert.equal(String(_input),'https://mail.example.test/send');
    const text = JSON.parse(String(init!.body)).text as string;
    deliveries.push(text);
    if (fail) { fail=false; return new Response('boom', { status: 500 }); }
    if (deferred) return new Promise<Response>(resolve => { gates.push({ resolve, text }); });
    return new Response('{}', { status: 200 });
  }) as typeof fetch;
  Object.assign(process.env, {
    NODE_ENV: 'production',
    NC_APP_URL: BASE,
    NC_SITE_ID: 'mail-recovery-test',
    NC_DATA_DIR: directory,
    NC_MAIL_TRANSPORT_URL: 'https://mail.example.test/send',
    NC_MAIL_TRANSPORT_TOKEN: 'test-transport-token',
    NC_MAIL_FROM: 'no-reply@platform.example.test'
  });
  Reflect.deleteProperty(process.env, 'NC_DEV_MAIL');
  const mail = { deliveries, gates, failNext() { fail = true; }, deferNext() { deferred = true; }, track(request:Promise<Response>){pending.push(request);return request;} };
  try {
    await fn(mail);
  } finally {
    deferred=false;fail=true;
    for (const gate of gates) { try { gate.resolve(new Response('boom', { status: 500 })); } catch { /* already settled */ } }
    await Promise.allSettled(pending);
    globalThis.fetch = savedFetch;
    closeDb();
    for (const key of Object.keys(process.env)) if (!(key in savedEnv)) Reflect.deleteProperty(process.env, key);
    Object.assign(process.env, savedEnv);
    rmSync(directory, { recursive: true, force: true });
  }
}

const request = (action: string, body: unknown, cookie?: string) => new Request(`${BASE}/api/platform/auth/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE, ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });

const linkToken = (delivery: string, purpose: 'verify' | 'reset') => {
  const links = delivery.match(/https:\/\/[^\s]+/g) || [];
  assert.equal(links.length, 1);
  const url = new URL(links[0]);
  assert.equal(url.origin, BASE);
  const value = url.searchParams.get(purpose)!;
  assert.match(value, /^[A-Za-z0-9_-]{43}$/);
  return value;
};

const seedVerifiedUser = (email: string, password: string) => {
  const userId = id();
  getDb().prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?)').run(userId, 'Seeded User', email, hashPassword(password), 'candidate', 1, now());
  return userId;
};

const loginCookie = async (email: string, password: string) => {
  const response = await handleAuth(request('login', { email, password }), 'login');
  assert.equal(response.status, 200);
  return response.headers.get('set-cookie')!;
};

test('register mail survives failed resend; verification link stays usable', async () => {
  await withSetup(async ({ deliveries, failNext }) => {
    const password = 'realfictionalpassword';
    const register = await handleAuth(request('register', { name: 'Mail Candidate', email: 'mail-a@example.test', password, consent: true }), 'register');
    assert.equal(register.status, 200);
    const tokenA = linkToken(deliveries[0], 'verify');
    const cookie = await loginCookie('mail-a@example.test', password);
    assert.equal(getSession(new Request(BASE, { headers: { cookie } }))!.emailVerified, false);
    failNext();
    assert.equal((await handleAuth(request('resend', {}, cookie), 'resend')).status, 503);
    assert.equal((await handleAuth(request('verify', { token: tokenA,password }), 'verify')).status, 200);
    assert.equal((await handleAuth(request('verify', { token: tokenA,password }), 'verify')).status, 400);
    const db = getDb();
    assert.equal((db.prepare('SELECT email_verified FROM users WHERE email=?').get('mail-a@example.test') as { email_verified: number }).email_verified, 1);
    assert.equal((db.prepare("SELECT count(*) AS c FROM tokens WHERE purpose='verify'").get() as { c: number }).c, 0);
  });
});

test('successful resend supersedes the earlier verification link only after delivery', async () => {
  await withSetup(async ({ deliveries }) => {
    const password = 'realfictionalpassword';
    assert.equal((await handleAuth(request('register', { name: 'Mail Candidate', email: 'mail-b@example.test', password, consent: true }), 'register')).status, 200);
    const tokenA = linkToken(deliveries[0], 'verify');
    const cookie = await loginCookie('mail-b@example.test', password);
    const resend = await handleAuth(request('resend', {}, cookie), 'resend');
    assert.equal(resend.status, 200);
    const tokenB = linkToken(deliveries[1], 'verify');
    assert.notEqual(tokenA, tokenB);
    assert.equal((await handleAuth(request('verify', { token: tokenA,password }), 'verify')).status, 400);
    assert.equal((await handleAuth(request('verify', { token: tokenB,password }), 'verify')).status, 200);
  });
});

test('reset flow: delivered link works, failed delivery link never works, sessions revoked', async () => {
  await withSetup(async ({ deliveries, failNext }) => {
    const password = 'realfictionalpassword';
    seedVerifiedUser('mail-c@example.test', password);
    const cookie = await loginCookie('mail-c@example.test', password);
    assert.notEqual(getSession(new Request(BASE, { headers: { cookie } })), null);
    assert.equal((await handleAuth(request('forgot', { email: 'mail-c@example.test' }), 'forgot')).status, 200);
    const resetA = linkToken(deliveries[0], 'reset');
    failNext();
    assert.equal((await handleAuth(request('forgot', { email: 'mail-c@example.test' }), 'forgot')).status, 503);
    const resetB = linkToken(deliveries[1], 'reset');
    const newPassword = 'realfictionalpassword-2';
    assert.equal((await handleAuth(request('reset', { token: resetA, password: newPassword }), 'reset')).status, 200);
    assert.equal(getSession(new Request(BASE, { headers: { cookie } })), null);
    assert.equal((await handleAuth(request('reset', { token: resetA, password: newPassword }), 'reset')).status, 400);
    assert.equal((await handleAuth(request('reset', { token: resetB, password: newPassword }), 'reset')).status, 400);
    assert.equal((await handleAuth(request('login', { email: 'mail-c@example.test', password: newPassword }), 'login')).status, 200);
  });
});

test('concurrent forgot requests: newer delivered token wins, older stays invalid', async () => {
  await withSetup(async ({ deliveries, gates, deferNext, track }) => {
    const password = 'realfictionalpassword';
    seedVerifiedUser('mail-d@example.test', password);
    deferNext();
    const requestA = track(handleAuth(request('forgot', { email: 'mail-d@example.test' }), 'forgot'));
    const requestB = track(handleAuth(request('forgot', { email: 'mail-d@example.test' }), 'forgot'));
    for (let turn = 0; turn < 50 && gates.length < 2; turn++) await new Promise(resolve => setImmediate(resolve));
    assert.equal(gates.length, 2);
    const [tokenA, tokenB] = deliveries.map(delivery => linkToken(delivery, 'reset'));
    assert.notEqual(tokenA, tokenB);
    gates[1].resolve(new Response('{}', { status: 200 }));
    assert.equal((await requestB).status, 200);
    gates[0].resolve(new Response('{}', { status: 200 }));
    assert.equal((await requestA).status, 200);
    const newPassword = 'realfictionalpassword-3';
    assert.equal((await handleAuth(request('reset', { token: tokenB, password: newPassword }), 'reset')).status, 200);
    assert.equal((await handleAuth(request('reset', { token: tokenA, password: newPassword }), 'reset')).status, 400);
  });
});

test('failed login prunes only expired sessions and tokens', async () => {
  await withSetup(async () => {
    const password = 'realfictionalpassword';
    const userId = seedVerifiedUser('mail-e@example.test', password);
    const db = getDb();
    db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest('live-session-token-0000000000000000001'), userId, Date.now() + 3600000);
    db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest('dead-session-token-0000000000000000002'), userId, Date.now() - 1000);
    db.prepare('INSERT INTO tokens VALUES(?,?,?,?)').run(digest('live-reset-token-000000000000000000000003'), userId, 'reset', Date.now() + 3600000);
    db.prepare('INSERT INTO tokens VALUES(?,?,?,?)').run(digest('dead-verify-token-000000000000000000000004'), userId, 'verify', Date.now() - 1000);
    assert.equal((await handleAuth(request('login', { email: 'unknown@example.test', password: 'not-the-right-password' }), 'login')).status, 401);
    assert.equal((db.prepare('SELECT count(*) AS c FROM sessions').get() as { c: number }).c, 1);
    assert.equal((db.prepare('SELECT count(*) AS c FROM tokens WHERE token_hash=?').get(digest('live-reset-token-000000000000000000000003')) as { c: number }).c, 1);
    assert.equal((db.prepare('SELECT count(*) AS c FROM tokens WHERE token_hash=?').get(digest('dead-verify-token-000000000000000000000004')) as { c: number }).c, 0);
  });
});
