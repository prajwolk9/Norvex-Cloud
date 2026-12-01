"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { displayContent, feedbackText, skillLabel, statusLabel } from "@/lib/presentation";
import type { Attempt } from "@/lib/types";
import { usePortalWorkspace } from "../PortalWorkspaceContext";
import { PORTAL_SECTION_PATH as path, resultPath, trainingPath } from "../portal-contract";
import { attemptDate, dateLabel } from "../portal-view";

function ResultStatus({ attempt }: { attempt: Attempt }) {
  const { t } = usePortalWorkspace();
  return (
    <span className="rbp-tag" data-result={attempt.status === "submitted" ? "pending" : attempt.passed ? "passed" : "graded"}>
      {attempt.status === "submitted" ? t("Awaiting review", "待评审")
        : attempt.passed === true ? t("Passed", "已通过")
          : attempt.passed === false ? t("Needs improvement", "待提升")
            : t("Graded", "已评分")}
    </span>
  );
}

function ResultDetail({ attempt, attempts }: { attempt: Attempt; attempts: Attempt[] }) {
  const { data, t, language, busy, viewAttempt } = usePortalWorkspace();
  const invitation = data?.invitations.find((item) => item.id === attempt.invitationId);
  const attemptNumber = attempts.filter((item) => item.assessmentId === attempt.assessmentId &&
    item.invitationId === attempt.invitationId && item.createdAt < attempt.createdAt).length + 1;

  return (
    <>
      <header className="rbp-page-head">
        <Link href={path.results}>{t("Back to results", "返回成绩反馈")}</Link>
        <h2>{displayContent(attempt.assessmentTitle, language)}</h2>
      </header>
      <div className="rbp-dashboard-grid">
        <section className="rbp-card">
          <div className="rbp-row">
            <ResultStatus attempt={attempt} />
            {attempt.status === "graded" && attempt.score !== null && (
              <strong className="rbp-result-score">{attempt.score}<small>/100</small></strong>
            )}
          </div>
          {attempt.status === "graded" ? (
            <>
              <h3>{t("Review feedback", "评审反馈")}</h3>
              <p className="rbp-feedback">{attempt.feedback
                ? feedbackText(attempt.feedback, language)
                : t("No written feedback was provided.", "暂无文字反馈。")}</p>
            </>
          ) : (
            <p className="rbp-muted">{t("Your submission has been received. Feedback will appear here after review.", "答卷已收到。评审后可在此查看反馈。")}</p>
          )}
          <button type="button" className="rbp-btn" disabled={busy} onClick={() => void viewAttempt(attempt)}>
            {t("View answers, files and question feedback", "查看答案、文件及题目反馈")}
          </button>
        </section>
        <aside className="rbp-card">
          <h3>{t("Attempt details", "作答记录")}</h3>
          <dl className="rbp-facts">
            <dt>{t("Type", "类别")}</dt>
            <dd>{attempt.kind === "trial" ? t("Project simulation training", "项目模拟培训") : t("Skills assessment", "能力测评")}</dd>
            <dt>{t("Attempt", "作答次数")}</dt>
            <dd>{attemptNumber}</dd>
            <dt>{attempt.submittedAt ? t("Submitted", "提交时间") : t("Created", "创建时间")}</dt>
            <dd><time dateTime={attemptDate(attempt)}>{dateLabel(attemptDate(attempt), language)}</time></dd>
          </dl>
          {invitation && (
            <Link className="rbp-btn rbp-btn-sm" href={trainingPath(invitation.id)}>
              {t("View training assignment", "查看培训安排")}
            </Link>
          )}
        </aside>
      </div>
    </>
  );
}

export default function PortalResultsSection() {
  const requested = useSearchParams().get("attempt");
  const { data, language, t } = usePortalWorkspace();
  const [filter, setFilter] = useState<"all" | "assessments" | "training">("all");
  if (!data) return null;

  const results = data.attempts.filter((item) => item.status !== "draft")
    .sort((left, right) => attemptDate(right).localeCompare(attemptDate(left)));
  const selected = requested && results.find((item) => item.id === requested);
  if (selected) return <ResultDetail attempt={selected} attempts={data.attempts} />;

  const visible = results.filter((item) => filter === "all" || (filter === "training") === (item.kind === "trial"));
  const filters = [
    ["all", t("All", "全部")],
    ["assessments", t("Skills assessments", "能力测评")],
    ["training", t("Project simulation training", "项目模拟培训")],
  ] as const;

  return (
    <>
      <header className="rbp-page-head">
        <h2>{t("Results & Feedback", "成绩反馈")}</h2>
        <p className="rbp-muted">{t("View submitted attempts, scores, and review feedback.", "查看已提交的答卷、成绩和评审反馈。")}</p>
      </header>
      {requested && <p role="status" className="rbp-status-line">{t("This result is unavailable in your workspace.", "当前账户无法查看这条成绩。")}</p>}
      <div className="rbp-tabs" role="group" aria-label={t("Filter results", "筛选成绩")}>
        {filters.map(([id, label]) => (
          <button type="button" className="rbp-tab" key={id} aria-pressed={id === filter} onClick={() => setFilter(id)}>
            {label}
          </button>
        ))}
      </div>
      <section className="rbp-card">
        {visible.length ? (
          <ul className="rbp-work-list">
            {visible.map((item) => (
              <li key={item.id}>
                <ResultStatus attempt={item} />
                <div className="rbp-work-list-main">
                  <strong>{displayContent(item.assessmentTitle, language)}</strong>
                  <p className="rbp-muted">
                    {item.kind === "trial" ? t("Simulation", "项目模拟培训") : t("Skills assessment", "能力测评")} · {dateLabel(attemptDate(item), language)}
                  </p>
                </div>
                {item.status === "graded" && item.score !== null && <strong className="rbp-result-score">{item.score}<small>/100</small></strong>}
                <Link className="rbp-btn rbp-btn-sm" href={resultPath(item.id)}>
                  {item.status === "submitted" ? t("View submission", "查看提交记录") : t("View feedback", "查看反馈")}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rbp-muted">{t("No submitted attempts in this view.", "当前筛选下暂无已提交答卷。")}</p>
        )}
      </section>
      {data.qualifications.length > 0 && filter !== "training" && (
        <section className="rbp-card">
          <h3>{t("Professional skill qualifications", "专业技能资格")}</h3>
          <ul className="rbp-work-list">
            {data.qualifications.map((item) => (
              <li key={item.skill}>
                <strong>{skillLabel(item.skill, language)}</strong>
                <span className="rbp-tag">{statusLabel(item.status, language)}</span>
                <span>{item.score}/100</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
