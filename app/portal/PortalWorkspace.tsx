"use client";

import { Suspense, useEffect, useRef, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/client";
import PublicNav from "@/app/components/PublicNav";
import WorkspaceAccount, {
  WorkspaceSessionBarrier,
} from "@/app/components/WorkspaceAccount";
import { beginExclusiveAction, endExclusiveAction } from "@/lib/candidate-workspace";
import {
  legacyPortalDestination,
  PORTAL_SECTION_PATH,
  PORTAL_SECTIONS,
  mergeServerProfile,
  type PortalSection,
  sectionFromPath,
} from "./portal-contract";
import {
  PortalWorkspaceProvider,
  usePortalWorkspace,
} from "./PortalWorkspaceContext";
import PortalAlerts from "./sections/PortalAlerts";
import PortalDashboard from "./sections/PortalDashboard";
import PortalProfileSection from "./sections/PortalProfileSection";
import PortalAssessmentsSection from "./sections/PortalAssessmentsSection";
import PortalProjectsSection from "./sections/PortalProjectsSection";
import PortalLearningSection from "./sections/PortalLearningSection";
import PortalMessagesSection from "./sections/PortalMessagesSection";
import PortalResultsSection from "./sections/PortalResultsSection";
import PortalApplicationsSection from "./sections/PortalApplicationsSection";

const NAV: { id: PortalSection | "opportunities"; en: string; zh: string }[] = [
  { id: "dashboard", en: "Dashboard", zh: "工作台" },
  { id: "projects", en: "Simulation Training", zh: "项目模拟培训" },
  { id: "assessments", en: "Skills Assessments", zh: "能力测评" },
  { id: "learning", en: "Learning Center", zh: "学习中心" },
  { id: "results", en: "Results & Feedback", zh: "成绩反馈" },
  { id: "profile", en: "Profile", zh: "个人档案" },
  { id: "messages", en: "Notifications", zh: "消息通知" },
  { id: "opportunities", en: "Project Board", zh: "项目广场" },
];

function PortalWorkspaceShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname() || "/portal";
  const section = sectionFromPath(pathname);
  const legacyTab = useSearchParams().get("tab");

  const {
    language,
    t,
    data,
    loading,
    error,
    busy,
    hasUnsavedChanges,
    barrierReason,
    workspaceFrozen,
    reloadForLiveSession,
    action,
    refresh,
    setProfile,
  } = usePortalWorkspace();

  const busyLock = useRef(false);

  useEffect(() => {
    if (!data?.user.id) return;
    const followLegacyLink = () => {
      const hash = window.location.hash.slice(1);
      const target = legacyPortalDestination(section, hash, legacyTab);
      if (!target) return;
      if (target === pathname) {
        window.history.replaceState(null, "", target);
      } else {
        router.replace(target);
      }
    };
    followLegacyLink();
    window.addEventListener("hashchange", followLegacyLink);
    return () => window.removeEventListener("hashchange", followLegacyLink);
  }, [data?.user.id, pathname, section, legacyTab, router]);

  function renderSection() {
    switch (section) {
      case "profile":
        return <PortalProfileSection />;
      case "assessments":
        return <PortalAssessmentsSection />;
      case "projects":
        return <PortalProjectsSection />;
      case "learning":
        return <PortalLearningSection />;
      case "messages":
        return <PortalMessagesSection />;
      case "results":
        return <PortalResultsSection />;
      case "applications":
        return <PortalApplicationsSection />;
      default:
        return <PortalDashboard />;
    }
  }

  const requestedSection = pathname.replace(/^\/portal\/?/, "");
  if (requestedSection && !(PORTAL_SECTIONS as readonly string[]).includes(requestedSection)) {
    return <>{children}</>;
  }

  return (
    <main
      id="portal-workspace"
      className="rbp-portal nc-workspace-portal"
      onClickCapture={(e) => {
        if (!hasUnsavedChanges || e.defaultPrevented) return;
        if (
          e.metaKey ||
          e.ctrlKey ||
          e.shiftKey ||
          e.altKey ||
          e.button !== 0
        )
          return;
        const anchor = (e.target as HTMLElement | null)?.closest?.("a");
        if (!anchor) return;
        const href = anchor.getAttribute("href") || "";
        if (
          !href ||
          href.startsWith("#") ||
          anchor.target === "_blank" ||
          anchor.hasAttribute("download") ||
          href.startsWith("/api/platform/files/")
        )
          return;
        const destination = new URL(anchor.href, window.location.href);
        if (!["http:", "https:"].includes(destination.protocol)) return;
        if (
          destination.origin === window.location.origin &&
          destination.pathname === window.location.pathname &&
          destination.search === window.location.search
        )
          return;
        if (
          !window.confirm(
            t(
              "You have unsaved changes. Leave this page anyway?",
              "修改尚未保存，确定离开此页面？",
            ),
          )
        ) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      <h1 className="rbp-visually-hidden">{t("My workspace", "人员中心")}</h1>
      <PublicNav
        variant="talent"
        workspaceTitle={t("My workspace", "人员中心")}
        accountControl={
          <WorkspaceAccount
            language={language}
            disabled={busy}
            onSignOut={() => {
              if (
                hasUnsavedChanges &&
                !window.confirm(
                  t(
                    "You have unsaved changes. Sign out anyway?",
                    "修改尚未保存，确定退出登录？",
                  ),
                )
              ) {
                return;
              }
              void (async () => {
                if (!beginExclusiveAction(busyLock)) return;
                try {
                  await api("/auth/logout", {});
                  router.replace("/login");
                } finally {
                  endExclusiveAction(busyLock);
                }
              })();
            }}
          />
        }
      />

      {barrierReason && barrierReason !== "none" && (
        <WorkspaceSessionBarrier
          reason={barrierReason}
          language={language}
          busy={busy}
          onReload={() => {
            void reloadForLiveSession();
          }}
        />
      )}

      {loading && (
        <div className="rbp-boot">
          <p role="status">{t("Loading your talent profile…", "正在加载人才档案…")}</p>
        </div>
      )}

      {!loading && !data && error && (
        <div className="rbp-boot">
          <p className="rbp-status-line rbp-status-line--danger" role="alert">
            {error}
          </p>
        </div>
      )}

      {!loading && !data && (
        <section className="rbp-card rbp-boot">
          <h2>{t("Your dashboard could not be loaded", "暂时无法加载账户")}</h2>
          <div className="rbp-row">
            <button
              type="button"
              className="rbp-btn rbp-btn-primary"
              onClick={() =>
                action(async () => {
                  const d = await refresh();
                  setProfile(mergeServerProfile(d.profile));
                })
              }
            >
              {t("Try again", "重试")}
            </button>
            <Link className="rbp-btn" href="/login">
              {t("Sign in", "登录")}
            </Link>
          </div>
        </section>
      )}

      {data && (
        <div
          className={
            workspaceFrozen ? "rbp-body rbp-body--frozen" : "rbp-body"
          }
          aria-hidden={workspaceFrozen || undefined}
          inert={workspaceFrozen || undefined}
        >
          <nav className="rbp-nav-col" aria-label={t("Section navigation", "页面导航")}>
            <ul className="rbp-nav opus-nav">
              {NAV.map((item) => {
                const href = item.id === "opportunities" ? "/opportunities" : PORTAL_SECTION_PATH[item.id];
                const active = section === item.id;
                const label = language === "zh" ? item.zh : item.en;
                const group = item.id === "dashboard" ? t("Tasks", "任务") : item.id === "results" ? t("My workspace", "我的") : "";
                return (
                  <li key={item.id}>
                    {group && <p className="opus-nav-group">{group}</p>}
                    <Link
                      href={href}
                      className="rbp-nav-link"
                      aria-label={label}
                      aria-current={active ? "page" : undefined}
                    >
                      <span>{label}</span>
                      {language === "zh" && <small lang="en" aria-hidden="true">{item.en}</small>}
                    </Link>
                  </li>
                );
              })}
            </ul>
            <div className="rbp-nav-help"><strong>{data.user.name} · {t("Annotator", "标注员")}</strong>
              <p>{data.profileComplete ? t("Profile complete", "档案已完善") : t("Profile incomplete", "档案待完善")} · {data.user.emailVerified ? t("Email verified", "已验证邮箱") : t("Email not verified", "邮箱待验证")}</p>
            </div>
          </nav>
          <div className="rbp-main">
            <PortalAlerts />
            {renderSection()}
            {children}
          </div>
        </div>
      )}

    </main>
  );
}

export default function PortalWorkspace({ children }: { children: ReactNode }) {
  return (
    <PortalWorkspaceProvider>
      <Suspense fallback={null}>
        <PortalWorkspaceShell>{children}</PortalWorkspaceShell>
      </Suspense>
    </PortalWorkspaceProvider>
  );
}
