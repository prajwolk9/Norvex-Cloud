"use client";

import { useSession, type SessionSnapshot } from "../useSession";
import { useSiteLanguage, type SiteLanguage } from "../useSiteLanguage";
import {
  accountDisplayName,
  accountInitials,
  safeClassName,
  workspaceHref,
  workspaceRoleLabel,
} from "../../lib/public-account";

export interface AccountEntryProps {
  className?: string;
  snapshot: SessionSnapshot;
  onRetry?: () => void;
  language?: SiteLanguage;
}

/**
 * Pure presentation component for public account state.
 * Can be rendered directly in SSR tests or browser.
 */
export function AccountEntry({
  className,
  snapshot,
  onRetry,
  language = "en",
}: AccountEntryProps) {
  const zh = language === "zh";

  // 1. Loading state: 44px unclickable skeleton with aria-busy
  if (snapshot.status === "loading") {
    return (
      <div
        className={safeClassName(className, "rb-account-entry", "rb-account-skeleton")}
        aria-busy="true"
        aria-label={zh ? "正在加载账户状态" : "Loading account status"}
        role="status"
      >
        <span className="rb-account-skeleton-circle" aria-hidden="true" />
      </div>
    );
  }

  // 2. Error state: retry action instead of anonymous sign in
  if (snapshot.status === "error") {
    return (
      <button
        type="button"
        className={safeClassName(className, "rb-account-entry", "rb-account-retry")}
        onClick={onRetry}
        aria-label={zh ? "账户加载失败，点击重试" : "Account load failed, click to retry"}
        title={zh ? "重试" : "Retry"}
      >
        <span>{zh ? "重试" : "Retry"}</span>
      </button>
    );
  }

  // 3. Ready user: 44px avatar with initials only, no visible name text
  if (snapshot.user) {
    const user = snapshot.user;
    const initials = accountInitials(user.name, user.email);
    const displayName = accountDisplayName(user.name, user.email);
    const href = workspaceHref(user.role);
    const rawWsLabel = workspaceRoleLabel(user.role, language);
    const wsLabel = user.role === "qa" && (rawWsLabel === "Admin Dashboard" || rawWsLabel === "管理后台")
      ? (zh ? "QA 审核工作台" : "QA Review Workspace")
      : rawWsLabel;
    const ariaLabel = displayName
      ? zh
        ? `${displayName}，进入${wsLabel}`
        : `${displayName}, enter ${wsLabel}`
      : zh
      ? `进入${wsLabel}`
      : `Enter ${wsLabel}`;
    const title = displayName
      ? zh
        ? `${displayName}（${wsLabel}）`
        : `${displayName} (${wsLabel})`
      : wsLabel;

    return (
      <a
        className={safeClassName(className, "rb-account-entry", "rb-account-avatar")}
        href={href}
        aria-label={ariaLabel}
        title={title}
      >
        <span className="rb-avatar-initials">{initials}</span>
      </a>
    );
  }

  // 4. Confirmed anonymous (ready + null): only then show Sign in
  return (
    <a
      className={safeClassName(className, "rb-account-entry", "rb-account-login")}
      href="/login"
    >
      {zh ? "登录" : "Sign in"}
    </a>
  );
}

export default function AccountLink({ className }: { className?: string }) {
  const session = useSession();
  const { language } = useSiteLanguage("en");

  return (
    <AccountEntry
      className={className}
      snapshot={session}
      onRetry={() => {
        void session.refresh();
      }}
      language={language}
    />
  );
}
