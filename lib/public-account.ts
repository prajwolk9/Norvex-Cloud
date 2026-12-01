import type { Role } from './types';
export { accountGraphemes, accountInitials, accountDisplayName, workspaceHref } from './account-presentation';

export type PublicAccountLanguage = 'en' | 'zh';

/** Workspace label by role and language. */
export function workspaceRoleLabel(
  role?: Role | string | null,
  language: PublicAccountLanguage = 'en',
): string {
  const zh = language === 'zh';
  if (role === 'candidate') {
    return zh ? '人员中心' : 'Talent Portal';
  }
  return zh ? '管理后台' : 'Admin Dashboard';
}

/** Combines class names safely, filtering out undefined, null, and false. */
export function safeClassName(...classes: Array<string | undefined | null | false>): string {
  return classes.filter(Boolean).join(' ');
}
