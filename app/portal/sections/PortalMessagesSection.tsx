"use client";

import Link from "next/link";
import { displayContent, systemText } from "@/lib/presentation";
import { PORTAL_SECTION_PATH as path } from "../portal-contract";
import { dateLabel } from "../portal-view";
import { usePortalWorkspace } from "../PortalWorkspaceContext";

export default function PortalMessagesSection() {
  const { data, language, t } = usePortalWorkspace();
  if (!data) return null;

  return (
    <>
      <header className="rbp-page-head">
        <h2>{t("Notifications", "消息通知")}</h2>
        <p className="rbp-muted">{t("Updates about training, invitations, and reviews.", "查看培训派发、项目邀请和评审动态。")}</p>
      </header>
      <section className="rbp-card">
        {data.notifications.length ? (
          <ul className="rbp-work-list">
            {data.notifications.map(({ id, message, createdAt }) => {
              // Older review notifications include the reviewer’s text. The result owns that text.
              const isTraining = message.startsWith("Project invitation / 项目邀请: ") ||
                message.startsWith("Direct trial assigned / 已直接分配项目测试: ");
              const graded = !isTraining && message.match(/^([\s\S]*?): (?:Passed \/ 已通过|Feedback available \/ 查看反馈)\. /);
              const submitted = message.startsWith("Submission received. Your work is awaiting review.");
              return (
                <li key={id}>
                  <div className="rbp-work-list-main">
                    <strong>{graded
                      ? t("Review feedback is ready", "评审反馈已发布")
                      : submitted ? t("Submission received. Awaiting review.", "答卷已收到，等待评审。") : systemText(message, language)}</strong>
                    {graded && <p className="rbp-muted">{displayContent(graded[1], language)}</p>}
                    <time className="rbp-muted" dateTime={createdAt}>{dateLabel(createdAt, language)}</time>
                  </div>
                  {(graded || submitted) && (
                    <Link className="rbp-btn rbp-btn-sm" href={path.results}>{t("View results", "查看成绩反馈")}</Link>
                  )}
                  {isTraining && (
                    <Link className="rbp-btn rbp-btn-sm" href={path.projects}>{t("View training", "查看培训")}</Link>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rbp-muted">{t("No notifications yet.", "暂无消息通知。")}</p>
        )}
      </section>
    </>
  );
}
