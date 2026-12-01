import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, api } from '../lib/client';
import {
  SESSION_CHANGE_EVENT,
  SESSION_STORAGE_KEY,
  createSessionStore,
  type SessionSnapshot,
} from '../lib/session-state';
import { ROLES, type User } from '../lib/types';

const user: User = {
  id: 'user-invented-001',
  name: 'Invented Person',
  email: 'invented.person@example.test',
  role: 'candidate',
  emailVerified: true,
};

function jsonResponse(payload: unknown, status = 200): Response {
  return Response.json(payload, { status });
}

function deferredFetcher(): {
  fetch: typeof fetch;
  requests: Array<(response: Response) => void>;
} {
  const requests: Array<(response: Response) => void> = [];
  const fetchImpl = (() => new Promise<Response>(resolve => {
    requests.push(resolve);
  })) as typeof fetch;
  return { fetch: fetchImpl, requests };
}

type FakeVisibility = EventTarget & { visibilityState: DocumentVisibilityState };

function eventWith<T extends Event>(event: T, values: Record<string, unknown>): T {
  for (const [key, value] of Object.entries(values)) {
    Object.defineProperty(event, key, { configurable: true, value });
  }
  return event;
}

function visibilityTarget(state: DocumentVisibilityState = 'visible'): FakeVisibility {
  const target = new EventTarget() as FakeVisibility;
  target.visibilityState = state;
  return target;
}

function sessionEvent(reason: 'auth' | 'unauthorized' = 'auth'): Event {
  return new CustomEvent(SESSION_CHANGE_EVENT, { detail: { reason } });
}

test('starts in loading, then exposes a confirmed user and role', async () => {
  for (const role of ROLES) {
    const store = createSessionStore({
      fetch: async () => jsonResponse({ user: { ...user, role } }),
    });

    assert.deepEqual(store.getSnapshot(), { status: 'loading', user: null });
    assert.deepEqual(store.getServerSnapshot(), { status: 'loading', user: null });

    const started = store.start();
    assert.equal(store.getSnapshot().status, 'loading');
    await started;

    const snapshot = store.getSnapshot();
    assert.equal(snapshot.status, 'ready');
    assert.equal(snapshot.user?.role, role);
    assert.equal(snapshot.user?.id, user.id);
    // The server snapshot stays loading after hydration, so SSR output is stable.
    assert.equal(store.getServerSnapshot().status, 'loading');
  }
});

test('ready with a null user is the only confirmed anonymous state', async () => {
  const store = createSessionStore({
    fetch: async () => jsonResponse({ user: null }),
  });

  await store.start();

  assert.deepEqual(store.getSnapshot(), { status: 'ready', user: null });
});

test('a failed initial /me is an error, not anonymous, and can retry', async () => {
  let calls = 0;
  const store = createSessionStore({
    fetch: async () => {
      calls += 1;
      if (calls === 1) throw new Error('invented offline failure');
      return jsonResponse({ user });
    },
  });

  await store.start();
  assert.deepEqual(store.getSnapshot(), { status: 'error', user: null });
  assert.equal(calls, 1, '/me failure must not trigger another session refresh');

  await store.refresh();
  assert.deepEqual(store.getSnapshot(), { status: 'ready', user });
  assert.equal(calls, 2);
});

test('a failed revalidation keeps the known user out of the anonymous state', async () => {
  let calls = 0;
  const store = createSessionStore({
    fetch: async () => {
      calls += 1;
      if (calls === 1) return jsonResponse({ user });
      throw new Error('invented network failure');
    },
  });

  await store.start();
  assert.equal(store.getSnapshot().status, 'ready');

  await store.refresh();
  assert.deepEqual(store.getSnapshot(), { status: 'error', user });
  assert.notDeepEqual(store.getSnapshot(), { status: 'ready', user: null });
});

test('concurrent refresh callers share one /me request', async () => {
  const { fetch, requests } = deferredFetcher();
  const store = createSessionStore({ fetch });

  const first = store.start();
  const second = store.refresh();
  const third = store.refresh();

  assert.equal(requests.length, 1);
  assert.equal(first, second);
  assert.equal(second, third);

  requests[0](jsonResponse({ user }));
  await Promise.all([first, second, third]);

  assert.deepEqual(store.getSnapshot(), { status: 'ready', user });
  assert.equal(requests.length, 1);
});

test('a stale /me response cannot overwrite logout state', async () => {
  const { fetch, requests } = deferredFetcher();
  const eventTarget = new EventTarget();
  const store = createSessionStore({ fetch, eventTarget });

  const first = store.start();
  assert.equal(requests.length, 1);

  eventTarget.dispatchEvent(sessionEvent('auth'));
  // The old avatar is cleared immediately while the new request is pending.
  assert.deepEqual(store.getSnapshot(), { status: 'loading', user: null });
  assert.equal(requests.length, 2);

  const second = store.refresh();
  requests[1](jsonResponse({ user: null }));
  await second;
  assert.deepEqual(store.getSnapshot(), { status: 'ready', user: null });

  requests[0](jsonResponse({ user }));
  await first;
  assert.deepEqual(store.getSnapshot(), { status: 'ready', user: null });
});

test('auth events, bfcache, visibility, and cross-tab storage revalidate once per event', async () => {
  const { fetch, requests } = deferredFetcher();
  const eventTarget = new EventTarget();
  const visibility = visibilityTarget('hidden');
  const writes: Array<[string, string]> = [];
  const storage = {
    setItem(key: string, value: string) {
      writes.push([key, value]);
    },
  };
  const store = createSessionStore({
    fetch,
    eventTarget,
    document: visibility as unknown as Document,
    storage,
    random: () => 'nonce-without-user-data',
  });

  const start = store.start();
  requests[0](jsonResponse({ user }));
  await start;

  eventTarget.dispatchEvent(sessionEvent('auth'));
  assert.deepEqual(store.getSnapshot(), { status: 'loading', user: null });
  assert.equal(requests.length, 2);
  assert.deepEqual(writes, [[SESSION_STORAGE_KEY, 'nonce-without-user-data']]);
  assert.ok(!writes[0][1].includes(user.email));
  assert.ok(!writes[0][1].includes(user.id));
  requests[1](jsonResponse({ user: null }));
  await store.refresh();
  assert.deepEqual(store.getSnapshot(), { status: 'ready', user: null });

  eventTarget.dispatchEvent(eventWith(new Event('pageshow'), { persisted: true }));
  assert.equal(requests.length, 3);
  requests[2](jsonResponse({ user: { ...user, role: 'admin' } }));
  await store.refresh();
  assert.equal(store.getSnapshot().user?.role, 'admin');

  visibility.visibilityState = 'visible';
  visibility.dispatchEvent(new Event('visibilitychange'));
  assert.equal(requests.length, 4);
  requests[3](jsonResponse({ user: null }));
  await store.refresh();
  assert.deepEqual(store.getSnapshot(), { status: 'ready', user: null });

  eventTarget.dispatchEvent(eventWith(new Event('storage'), {
    key: SESSION_STORAGE_KEY,
    newValue: 'remote-nonce',
  }));
  assert.equal(requests.length, 5);
  requests[4](jsonResponse({ user: { ...user, role: 'manager' } }));
  await store.refresh();
  assert.equal(store.getSnapshot().user?.role, 'manager');

  // Remote storage notifications must not write another nonce (no ping-pong).
  assert.equal(writes.length, 1);

  // There is no timer-based polling: no extra requests appear on their own.
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(requests.length, 5);

  store.stop();
});

test('a persisted pageshow and visible tab each revalidate; hidden tab does not', async () => {
  const { fetch, requests } = deferredFetcher();
  const eventTarget = new EventTarget();
  const visibility = visibilityTarget('hidden');
  const store = createSessionStore({
    fetch,
    eventTarget,
    document: visibility as unknown as Document,
  });

  const start = store.start();
  requests[0](jsonResponse({ user: null }));
  await start;

  visibility.dispatchEvent(new Event('visibilitychange'));
  assert.equal(requests.length, 1);

  eventTarget.dispatchEvent(eventWith(new Event('pageshow'), { persisted: false }));
  assert.equal(requests.length, 1);

  eventTarget.dispatchEvent(eventWith(new Event('pageshow'), { persisted: true }));
  assert.equal(requests.length, 2);
  requests[1](jsonResponse({ user }));
  await store.refresh();

  visibility.visibilityState = 'visible';
  visibility.dispatchEvent(new Event('visibilitychange'));
  assert.equal(requests.length, 3);
  requests[2](jsonResponse({ user: null }));
  await store.refresh();
  assert.deepEqual(store.getSnapshot(), { status: 'ready', user: null });

  store.stop();
});

test('api keeps server error text and exposes ApiError.status', async () => {
  const originalFetch = globalThis.fetch;
  const fakeWindow = new EventTarget();
  const globals = globalThis as unknown as { window?: EventTarget };
  const originalWindow = globals.window;
  globals.window = fakeWindow;
  const reasons: string[] = [];
  fakeWindow.addEventListener(SESSION_CHANGE_EVENT, event => {
    reasons.push((event as CustomEvent<{ reason: string }>).detail.reason);
  });

  try {
    globalThis.fetch = async () => jsonResponse({ error: 'Sign in again. / 请重新登录。' }, 401);
    await assert.rejects(api('/dashboard'), (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.ok(error instanceof Error);
      assert.equal(error.status, 401);
      assert.equal(error.message, 'Sign in again. / 请重新登录。');
      return true;
    });
    assert.deepEqual(reasons, ['unauthorized']);

    globalThis.fetch = async () => new Response('not json', { status: 500 });
    await assert.rejects(api('/dashboard'), (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 500);
      assert.equal(error.message, 'The server could not complete this request. Please try again.');
      return true;
    });
    assert.deepEqual(reasons, ['unauthorized']);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalWindow === undefined) delete globals.window;
    else globals.window = originalWindow;
  }
});

test('api notifies on successful auth and ignores expected credential 401s', async () => {
  const originalFetch = globalThis.fetch;
  const fakeWindow = new EventTarget();
  const globals = globalThis as unknown as { window?: EventTarget };
  const originalWindow = globals.window;
  globals.window = fakeWindow;
  const reasons: string[] = [];
  fakeWindow.addEventListener(SESSION_CHANGE_EVENT, event => {
    reasons.push((event as CustomEvent<{ reason: string }>).detail.reason);
  });

  try {
    globalThis.fetch = async () => jsonResponse({ user });
    const result = await api<{ user: User }>('/auth/login', {
      email: user.email,
      password: 'invented-password',
    });
    assert.deepEqual(result.user, user);
    assert.deepEqual(reasons, ['auth']);

    reasons.length = 0;
    globalThis.fetch = async () => jsonResponse({ error: 'Invalid email or password.' }, 401);
    await assert.rejects(api('/auth/login', { email: user.email, password: 'wrong' }), {
      status: 401,
      message: 'Invalid email or password.',
    });
    assert.deepEqual(reasons, []);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalWindow === undefined) delete globals.window;
    else globals.window = originalWindow;
  }
});

test('snapshots are stable references for useSyncExternalStore', async () => {
  let calls = 0;
  const store = createSessionStore({
    fetch: async () => jsonResponse({ user: calls++ === 0 ? user : null }),
  });
  const before = store.getSnapshot();
  const server = store.getServerSnapshot();
  assert.equal(store.getSnapshot(), before);
  assert.equal(store.getServerSnapshot(), server);

  const seen: SessionSnapshot[] = [];
  const unsubscribe = store.subscribe(() => seen.push(store.getSnapshot()));
  await store.start();
  await store.refresh();
  unsubscribe();

  assert.equal(seen.length, 2);
  assert.deepEqual(seen[0], { status: 'ready', user });
  assert.deepEqual(seen[1], { status: 'ready', user: null });
  assert.equal(new Set(seen).size, seen.length, 'each notification uses a new snapshot');
  assert.equal(store.getSnapshot(), seen[1]);
  assert.equal(store.getServerSnapshot(), server);
});
