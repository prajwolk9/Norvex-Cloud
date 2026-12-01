import type { Role } from './types';
import type { SessionStatus } from './session-state';
import type { Language } from './presentation';

export type AccountUserLike = {
  id: string;
  name: string;
  email: string;
  role: Role | string;
};

export type SessionWorkspaceBlock = 'none' | 'ended' | 'switched';

let graphemeSegmenter: Intl.Segmenter | null | undefined;

function segmenter(): Intl.Segmenter | null {
  if (graphemeSegmenter !== undefined) return graphemeSegmenter;
  try {
    if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
      graphemeSegmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
      return graphemeSegmenter;
    }
  } catch {
    // Fall through to Array.from.
  }
  graphemeSegmenter = null;
  return null;
}

/** Split text into user-perceived characters (emoji, CJK, combining marks). */
export function accountGraphemes(value: string): string[] {
  const active = segmenter();
  if (active) {
    return Array.from(active.segment(value), part => part.segment);
  }
  return Array.from(value);
}

function firstGrapheme(value: string): string {
  return accountGraphemes(value)[0] ?? '';
}

function hasCjk(value: string): boolean {
  return /[\u3400-\u9fff\uf900-\ufaff]/.test(value);
}

/**
 * Initials for a 44px avatar.
 * Uses grapheme segmentation so Chinese and emoji are not split mid-code-unit.
 * Empty names fall back to the email local-part; long names stay at most two units.
 */
export function accountInitials(name?: string | null, email?: string | null): string {
  const trimmedName = (name ?? '').trim();
  const trimmedEmail = (email ?? '').trim();
  const source = trimmedName || trimmedEmail;
  if (!source) return '?';

  if (!trimmedName && trimmedEmail) {
    const local = trimmedEmail.split('@')[0] || trimmedEmail;
    const parts = accountGraphemes(local).filter(part => part.trim());
    if (parts.length === 0) return '?';
    if (parts.length === 1) return parts[0]!.toLocaleUpperCase();
    return `${parts[0]}${parts[1]}`.toLocaleUpperCase();
  }

  const words = trimmedName.split(/\s+/).filter(word => /[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(word));
  if (words.length >= 2) {
    return words
      .slice(0, 2)
      .map(word => {
        const unit = firstGrapheme(word);
        return hasCjk(unit) || /\p{Extended_Pictographic}/u.test(unit)
          ? unit
          : unit.toLocaleUpperCase();
      })
      .join('');
  }

  const units = accountGraphemes(trimmedName).filter(part => /[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(part));
  if (units.length === 0) return trimmedEmail ? accountInitials("", trimmedEmail) : '?';
  if (hasCjk(trimmedName) || /\p{Extended_Pictographic}/u.test(trimmedName)) {
    return units.slice(0, 2).join('');
  }
  return units[0]!.toLocaleUpperCase() || '?';
}

/** Prefer a trimmed name; fall back to email for title and visible label. */
export function accountDisplayName(name?: string | null, email?: string | null): string {
  const trimmedName = (name ?? '').trim();
  if (trimmedName) return trimmedName;
  const trimmedEmail = (email ?? '').trim();
  return trimmedEmail || '';
}

/** Candidate accounts open the portal; every other role opens admin. */
export function workspaceHref(role: Role | string | null | undefined): string {
  return role === 'candidate' ? '/portal' : '/admin';
}

export function workspaceLabel(
  role: Role | string | null | undefined,
  language: Language = 'en',
): string {
  const zh = language === 'zh';
  if (role === 'candidate') return zh ? '人员中心' : 'My workspace';
  return zh ? '管理后台' : 'Administration';
}

/**
 * Detect when loaded workspace data no longer matches the live session.
 * Only `ready` may confirm anonymous or a different account — never loading/error.
 */
export function sessionWorkspaceBlock(
  loadedUserId: string | null | undefined,
  status: SessionStatus,
  sessionUser: Pick<AccountUserLike, 'id'> | null,
): SessionWorkspaceBlock {
  if (!loadedUserId || status !== 'ready') return 'none';
  if (sessionUser === null) return 'ended';
  if (sessionUser.id !== loadedUserId) return 'switched';
  return 'none';
}
