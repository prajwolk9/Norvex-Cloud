import { notifySessionChange } from './session-state';

/**
 * An HTTP error returned by the platform API.
 *
 * `status` is kept on the error so callers can make their own decisions (for
 * example, keeping unsaved work after a 401) without the API layer forcing a
 * redirect.
 */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

const authSuccessPaths = new Set([
  'auth/login',
  'auth/logout',
  'auth/verify',
  'auth/verify-code',
  'auth/reset',
]);

// A 401 from these endpoints usually means the submitted credentials or link
// were rejected. It must not invalidate a different, already signed-in user.
const expectedCredentialFailures = new Set([
  'auth/login',
  'auth/verify',
  'auth/verify-code',
  'auth/reset',
  'auth/send-code',
  'auth/register',
  'auth/forgot',
]);

export async function api<T>(path:string, body?:unknown, method?:string):Promise<T> {
  const normalizedPath = path.replace(/^\/+/, '');
  const response = await fetch(`/api/platform${path}`, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    credentials:'same-origin', cache:'no-store',
    headers: body instanceof FormData ? undefined : {'Content-Type':'application/json'},
    body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
  });
  const data = await response.json().catch(()=>({error:'The server could not complete this request. Please try again.'}));
  if(!response.ok) {
    const errorValue = data && typeof data === 'object'
      ? (data as {error?:unknown}).error
      : undefined;
    const message = String(errorValue ?? `Request failed (${response.status})`);
    if (response.status === 401 && !expectedCredentialFailures.has(normalizedPath)) {
      notifySessionChange('unauthorized');
    }
    throw new ApiError(response.status, message);
  }
  if (authSuccessPaths.has(normalizedPath)) notifySessionChange('auth');
  return data as T;
}
