'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import {
  type SessionWorkspaceBlock,
} from '../../lib/account-presentation';
import type { Language } from '../../lib/presentation';
import type { User } from '../../lib/types';
import { useSession } from '../useSession';
import WorkspaceAccountMenu from './WorkspaceAccountMenu';
import '../workspace-account.css';

export interface WorkspaceAccountProps {
  language: Language;
  /** Parent owns dirty confirmation and the exclusive action lock. */
  onSignOut: () => void;
  disabled?: boolean;
  className?: string;
}

function joinClass(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

/**
 * Shared portal/admin account control.
 * Consumes the page-wide `useSession()` store so loading/error never look signed out.
 */
export default function WorkspaceAccount({
  language,
  onSignOut,
  disabled = false,
  className,
}: WorkspaceAccountProps) {
  const { status, user, refresh } = useSession();
  const zh = language === 'zh';

  if (status === 'loading') {
    return (
      <div
        className={joinClass('nc-workspace-account', 'nc-workspace-account--loading', className)}
        role="status"
        aria-live="polite"
        aria-busy="true"
        aria-label={zh ? '正在确认登录状态' : 'Checking signed-in status'}
      >
        <span className="nc-workspace-account__skeleton-avatar" aria-hidden="true" />
        <span className="nc-workspace-account__skeleton-copy" aria-hidden="true">
          <span className="nc-workspace-account__skeleton-line nc-workspace-account__skeleton-line--name" />
          <span className="nc-workspace-account__skeleton-line nc-workspace-account__skeleton-line--hint" />
        </span>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div
        className={joinClass('nc-workspace-account', 'nc-workspace-account--error', className)}
        role="alert"
      >
        <p className="nc-workspace-account__status">
          {zh ? '无法确认登录状态' : 'Could not confirm sign-in status'}
        </p>
        <button
          type="button"
          className="nc-workspace-account__retry"
          disabled={disabled}
          onClick={() => {
            void refresh();
          }}
        >
          {zh ? '重试' : 'Retry'}
        </button>
      </div>
    );
  }

  if (!user) {
    return (
      <div
        className={joinClass('nc-workspace-account', 'nc-workspace-account--anonymous', className)}
        role="status"
      >
        <p className="nc-workspace-account__status">
          {zh ? '会话已结束' : 'Session ended'}
        </p>
        <Link className="nc-workspace-account__login" href="/login">
          {zh ? '登录' : 'Sign in'}
        </Link>
      </div>
    );
  }

  return (
    <SignedInWorkspaceAccount
      key={`${status}:${user.id}`}
      className={className}
      user={user}
      language={language}
      disabled={disabled}
      onSignOut={onSignOut}
    />
  );
}

function SignedInWorkspaceAccount({
  user,
  language,
  onSignOut,
  disabled,
  className,
}: WorkspaceAccountProps & { user: User }) {
  const [open, setOpen] = useState(false);
  const closeMenu = useCallback(() => setOpen(false), []);

  return (
    <WorkspaceAccountMenu
      className={className}
      user={user}
      language={language}
      open={open}
      disabled={disabled}
      onToggle={() => setOpen(current => !current)}
      onClose={closeMenu}
      onSignOut={() => {
        closeMenu();
        onSignOut();
      }}
    />
  );
}

export interface WorkspaceSessionBarrierProps {
  reason: Exclude<SessionWorkspaceBlock, 'none'>;
  language: Language;
  busy?: boolean;
  onReload: () => void;
}

/** Accurate prompt when the live session no longer matches loaded workspace data. */
export function WorkspaceSessionBarrier({
  reason,
  language,
  busy = false,
  onReload,
}: WorkspaceSessionBarrierProps) {
  const zh = language === 'zh';
  const ended = reason === 'ended';
  return (
    <section
      className="nc-workspace-account__blocker"
      data-reason={reason}
      role="alert"
      aria-live="assertive"
    >
      <h2>
        {ended
          ? zh
            ? '登录会话已结束'
            : 'Your signed-in session has ended'
          : zh
            ? '账户已在其他标签页切换'
            : 'Account changed in another tab'}
      </h2>
      <p>
        {ended
          ? zh
            ? '未保存的答卷、档案或评审仍保留在本页，不会自动丢弃。重新登录后请再提交；已保存的数据仍由服务端按权限校验。'
            : 'Unsaved answers, profile edits, or reviews stay on this page and are not discarded automatically. Sign in again before submitting; saved data remains subject to server-side permission checks.'
          : zh
            ? '当前页面仍显示上一账户的数据。未保存内容不会自动丢弃。请刷新以加载新账户工作台，或重新登录。'
            : 'This page still shows the previous account’s data. Unsaved work is kept. Refresh to load the new account workspace, or sign in again.'}
      </p>
      <div className="nc-workspace-account__blocker-actions">
        {!ended && (
          <button type="button" disabled={busy} onClick={onReload}>
            {zh ? '刷新工作台' : 'Refresh workspace'}
          </button>
        )}
        <Link href="/login">{zh ? '重新登录' : 'Sign in again'}</Link>
      </div>
    </section>
  );
}
