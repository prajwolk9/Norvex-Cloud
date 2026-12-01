'use client';

import { useEffect, useSyncExternalStore } from 'react';
import {
  sessionStore,
  type SessionSnapshot,
  type SessionStatus,
} from '../lib/session-state';
import type { User } from '../lib/types';

export type { SessionSnapshot, SessionStatus };

export interface SessionResult {
  status: SessionStatus;
  user: User | null;
  refresh: () => Promise<void>;
}

/**
 * Shared session state for public and account surfaces.
 *
 * `status === 'ready' && user === null` is the only confirmed anonymous state.
 * `loading` and `error` mean "unknown"; they must not be rendered as signed out.
 */
export function useSession(): SessionResult {
  const snapshot = useSyncExternalStore(
    sessionStore.subscribe,
    sessionStore.getSnapshot,
    sessionStore.getServerSnapshot,
  );

  useEffect(() => {
    void sessionStore.start();
  }, []);

  return {
    status: snapshot.status,
    user: snapshot.user,
    refresh: sessionStore.refresh,
  };
}
