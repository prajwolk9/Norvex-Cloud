import { isRole, type User } from './types';

export type SessionStatus = 'loading' | 'ready' | 'error';

export interface SessionSnapshot {
  status: SessionStatus;
  user: User | null;
}

export type SessionChangeReason = 'auth' | 'unauthorized';

/** Same-tab notification consumed by the shared session store. */
export const SESSION_CHANGE_EVENT = 'nc-session-change';

/** Cross-tab notification key. Only a random nonce is ever stored here. */
export const SESSION_STORAGE_KEY = 'nc-session-event';

const SESSION_ENDPOINT = '/api/platform/me';
const SERVER_SNAPSHOT: SessionSnapshot = Object.freeze({
  status: 'loading',
  user: null,
});

interface SessionChangeDetail {
  reason: SessionChangeReason;
}

interface InFlightRequest {
  id: number;
  generation: number;
  promise: Promise<void>;
}

interface StorageTarget {
  setItem(key: string, value: string): void;
}

interface VisibilityTarget {
  readonly visibilityState: DocumentVisibilityState;
  addEventListener(
    type: 'visibilitychange',
    listener: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions,
  ): void;
  removeEventListener(
    type: 'visibilitychange',
    listener: EventListenerOrEventListenerObject,
    options?: boolean | EventListenerOptions,
  ): void;
}

export interface SessionStoreOptions {
  /** Injectable for tests and non-browser consumers. */
  fetch?: typeof fetch;
  /** Window-like event target. Defaults to `window` when available. */
  eventTarget?: EventTarget | null;
  /** Document-like visibility source. Defaults to `document` when available. */
  document?: VisibilityTarget | null;
  /** Storage-like target. Defaults to `window.localStorage` when available. */
  storage?: StorageTarget | null;
  /** Injectable nonce source. The value must never contain user data. */
  random?: () => string;
}

export interface SessionStore {
  getSnapshot(): SessionSnapshot;
  getServerSnapshot(): SessionSnapshot;
  subscribe(listener: () => void): () => void;
  /** Starts the shared initial request and browser listeners once per page. */
  start(): Promise<void>;
  /** Removes browser listeners (mainly useful for isolated tests/HMR). */
  stop(): void;
  /** Revalidates `/me`; concurrent callers share the same request. */
  refresh(): Promise<void>;
}

function isUser(value: unknown): value is User {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.name === 'string' &&
    typeof candidate.email === 'string' &&
    typeof candidate.emailVerified === 'boolean' &&
    isRole(candidate.role)
  );
}

function isSessionPayload(value: unknown): value is { user: User | null } {
  if (!value || typeof value !== 'object' || !('user' in value)) return false;
  const user = (value as { user: unknown }).user;
  return user === null || isUser(user);
}

function defaultRandom(): string {
  const cryptoObject = globalThis.crypto;
  if (typeof cryptoObject?.randomUUID === 'function') return cryptoObject.randomUUID();
  if (typeof cryptoObject?.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    cryptoObject.getRandomValues(bytes);
    return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Notifies every hook on this page (and other tabs through a non-sensitive
 * storage nonce) that the server session should be checked again.
 *
 * No user, token, or other PII is written to storage.
 */
export function notifySessionChange(reason: SessionChangeReason): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent<SessionChangeDetail>(SESSION_CHANGE_EVENT, {
      detail: { reason },
    }));
  } catch {
    window.dispatchEvent(new Event(SESSION_CHANGE_EVENT));
  }
}

export function createSessionStore(options: SessionStoreOptions = {}): SessionStore {
  const random = options.random ?? defaultRandom;

  let snapshot = SERVER_SNAPSHOT;
  let generation = 0;
  let requestId = 0;
  let inFlight: InFlightRequest | null = null;
  let started = false;
  const listeners = new Set<() => void>();

  let attachedTarget: EventTarget | null = null;
  let attachedVisibility: VisibilityTarget | null = null;
  let storageTarget: StorageTarget | null = null;

  function publish(next: SessionSnapshot): void {
    if (snapshot.status === next.status && snapshot.user === next.user) return;
    snapshot = next;
    for (const listener of [...listeners]) listener();
  }

  function getEventTarget(): EventTarget | null {
    if (options.eventTarget !== undefined) return options.eventTarget;
    return typeof window === 'undefined' ? null : window;
  }

  function getVisibilityTarget(): VisibilityTarget | null {
    if (options.document !== undefined) return options.document;
    return typeof document === 'undefined' ? null : document;
  }

  function getStorageTarget(): StorageTarget | null {
    if (options.storage !== undefined) return options.storage;
    if (typeof window === 'undefined') return null;
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  }

  function resolveFetch(): typeof fetch | undefined {
    // Resolve lazily so tests and clients can replace global fetch after this
    // module is imported, while an explicitly injected fetch stays isolated.
    return options.fetch ?? globalThis.fetch;
  }

  function isCurrent(id: number, requestGeneration: number): boolean {
    return id === requestId && requestGeneration === generation;
  }

  function clearInFlight(id: number): void {
    const current: InFlightRequest | null = inFlight;
    if (current?.id === id) inFlight = null;
  }

  function refresh(): Promise<void> {
    if (inFlight) return inFlight.promise;

    const id = ++requestId;
    const requestGeneration = generation;
    if (snapshot.status !== 'ready') {
      publish({ status: 'loading', user: snapshot.user });
    }

    const promise = (async () => {
      try {
        const fetchImpl = resolveFetch();
        if (!fetchImpl) throw new Error('Session request is unavailable.');
        const response = await fetchImpl(SESSION_ENDPOINT, {
          method: 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { Accept: 'application/json' },
        });
        if (!response.ok) throw new Error(`Session request failed (${response.status}).`);
        const data: unknown = await response.json();
        if (!isSessionPayload(data)) throw new Error('Session response is invalid.');
        if (!isCurrent(id, requestGeneration)) return;
        publish({ status: 'ready', user: data.user });
      } catch {
        // `/me` failures are intentionally handled here and never notify the
        // session store again, so a broken endpoint cannot recurse.
        if (!isCurrent(id, requestGeneration)) return;
        publish({ status: 'error', user: snapshot.user });
      } finally {
        clearInFlight(id);
      }
    })();

    inFlight = { id, generation: requestGeneration, promise };
    return promise;
  }

  function broadcastSessionChange(): void {
    if (!storageTarget) return;
    try {
      storageTarget.setItem(SESSION_STORAGE_KEY, random());
    } catch {
      // A blocked/private storage area must not break session revalidation.
    }
  }

  function invalidate(broadcast: boolean): void {
    generation += 1;
    // Abandon the response instead of aborting the request. Its completion is
    // ignored by the generation check, so it cannot overwrite newer state.
    inFlight = null;
    publish({ status: 'loading', user: null });
    if (broadcast) broadcastSessionChange();
    void refresh();
  }

  function handleSessionChange(): void {
    invalidate(true);
  }

  function handleStorage(event: Event): void {
    const storageEvent = event as StorageEvent;
    if (storageEvent.key !== SESSION_STORAGE_KEY || storageEvent.newValue === null) return;
    // Remote tabs only revalidate. They must not write another nonce, or two
    // tabs could bounce storage events forever.
    invalidate(false);
  }

  function handlePageShow(event: Event): void {
    // The initial mount already covers an ordinary load. A persisted (bfcache)
    // pageshow must revalidate; a synthetic event without `persisted` is treated
    // as a restore so simple integrations cannot silently skip the check.
    if ((event as PageTransitionEvent).persisted !== false) invalidate(false);
  }

  function handleVisibilityChange(): void {
    if (attachedVisibility?.visibilityState === 'visible') invalidate(false);
  }

  function start(): Promise<void> {
    if (started) return inFlight?.promise ?? Promise.resolve();
    started = true;
    attachedTarget = getEventTarget();
    attachedVisibility = getVisibilityTarget();
    storageTarget = getStorageTarget();

    attachedTarget?.addEventListener(SESSION_CHANGE_EVENT, handleSessionChange);
    attachedTarget?.addEventListener('storage', handleStorage);
    attachedTarget?.addEventListener('pageshow', handlePageShow);
    attachedVisibility?.addEventListener('visibilitychange', handleVisibilityChange);
    return refresh();
  }

  function stop(): void {
    attachedTarget?.removeEventListener(SESSION_CHANGE_EVENT, handleSessionChange);
    attachedTarget?.removeEventListener('storage', handleStorage);
    attachedTarget?.removeEventListener('pageshow', handlePageShow);
    attachedVisibility?.removeEventListener('visibilitychange', handleVisibilityChange);
    attachedTarget = null;
    attachedVisibility = null;
    storageTarget = null;
    started = false;
  }

  function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  function getSnapshot(): SessionSnapshot {
    return snapshot;
  }

  function getServerSnapshot(): SessionSnapshot {
    return SERVER_SNAPSHOT;
  }

  return {
    getSnapshot,
    getServerSnapshot,
    subscribe,
    start,
    stop,
    refresh,
  };
}

/** Page-wide store shared by every `useSession()` consumer. */
export const sessionStore = createSessionStore();
