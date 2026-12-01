"use client";

import Link from "next/link";
import { displayContent, skillLabel, statusLabel } from "@/lib/presentation";
import { dateLabel } from "../portal-view";
import { usePortalWorkspace } from "../PortalWorkspaceContext";

export default function PortalApplicationsSection() {
  const { data, language, t } = usePortalWorkspace();
  if (!data) return null;

  return (
    <>
      <header className="rbp-page-head">
        <h2>{t("Project applications", "项目报名")}</h2>
        <Link href="/opportunities">{t("Browse Project Board", "浏览项目广场")} →</Link>
      </header>
      <section className="rbp-card">
        {data.applications?.length ? (
          <ul className="rbp-work-list">
            {data.applications.map((item) => (
              <li key={item.id}>
                <div className="rbp-work-list-main">
                  <strong>{displayContent(item.title, language)}</strong>
                  <p className="rbp-muted">
                    {skillLabel(item.skill, language)} · {statusLabel(item.opportunityStatus, language)} · {dateLabel(item.createdAt, language)}
                  </p>
                </div>
                <Link className="rbp-btn rbp-btn-sm" href={`/opportunities#opportunity-${encodeURIComponent(item.opportunityId)}`}>
                  {t("View opportunity", "查看招募详情")}
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="rbp-muted">{t("No applications yet.", "暂无项目报名。")}</p>}
      </section>
    </>
  );
}
