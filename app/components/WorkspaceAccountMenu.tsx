'use client';

import { useEffect, useId, useRef } from 'react';
import {
  accountDisplayName,
  accountInitials,
  workspaceHref,
  workspaceLabel,
  type AccountUserLike,
} from '../../lib/account-presentation';
import type { Language } from '../../lib/presentation';

export interface WorkspaceAccountMenuProps {
  user: AccountUserLike;
  language: Language;
  open: boolean;
  disabled?: boolean;
  className?: string;
  onToggle: () => void;
  onClose: () => void;
  onSignOut: () => void;
}

function joinClass(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

/** Avatar button that opens the name, workspace link, and sign-out menu. */
export default function WorkspaceAccountMenu({
  user,
  language,
  open,
  disabled = false,
  className,
  onToggle,
  onClose,
  onSignOut,
}: WorkspaceAccountMenuProps) {
  const zh = language === 'zh';
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const label = accountDisplayName(user.name, user.email);
  const initials = accountInitials(user.name, user.email);
  const destination = workspaceHref(user.role);
  const rawWorkspace = workspaceLabel(user.role, language);
  const workspace = user.role === 'qa' && (rawWorkspace === 'Administration' || rawWorkspace === '管理后台')
    ? (zh ? 'QA 审核工作台' : 'QA Review Workspace')
    : rawWorkspace;
  const visibleName = label || user.email;
  const showEmail = Boolean(label) && label !== user.email;
  const menuLabel = zh ? '账户菜单' : 'Account menu';
  const triggerLabel = zh
    ? `${visibleName}，${menuLabel}`
    : `${visibleName}, ${menuLabel}`;

  useEffect(() => {
    if (!open) return;
    const firstItem = rootRef.current?.querySelector<HTMLElement>('[role="menuitem"]');
    firstItem?.focus();
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) onClose();
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onClose();
      triggerRef.current?.focus();
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  return (
    <div className={joinClass('nc-workspace-account', className)} ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="nc-workspace-account__trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={triggerLabel}
        title={visibleName}
        onClick={onToggle}
      >
        <span className="nc-workspace-account__avatar" aria-hidden="true">{initials}</span>
      </button>
      {open ? (
        <div className="nc-workspace-account__menu" id={menuId} role="menu" aria-label={menuLabel}>
          <div className="nc-workspace-account__menu-head">
            <span className="nc-workspace-account__name">{visibleName}</span>
            {showEmail ? <span className="nc-workspace-account__email">{user.email}</span> : null}
          </div>
          <a
            className="nc-workspace-account__menu-link"
            role="menuitem"
            href={destination}
            onClick={onClose}
          >
            {zh ? `进入${workspace}` : `Open ${workspace}`}
          </a>
          <button
            type="button"
            role="menuitem"
            className="nc-workspace-account__sign-out"
            disabled={disabled}
            onClick={onSignOut}
          >
            {zh ? '退出登录' : 'Sign out'}
          </button>
        </div>
      ) : null}
    </div>
  );
}
