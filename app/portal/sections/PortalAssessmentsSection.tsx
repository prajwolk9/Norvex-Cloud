"use client";

import Link from "next/link";
import {
  displayContent,
  skillLabel,
  statusLabel,
} from "@/lib/presentation";
import {
  countAttemptsByStatus,
  filterAttemptsByStatus,
  trialActionState,
} from "@/lib/candidate-workspace";
import { PORTAL_SECTION_PATH, resultPath } from "../portal-contract";
import { usePortalWorkspace } from "../PortalWorkspaceContext";
import AssessmentEditor from "./AssessmentEditor";

export default function PortalAssessmentsSection() {
  const {
    data,
    busy,
    language,
    t,
    openAssessment,
    viewAttempt,
    acknowledge,
    attemptFilter,
    setAttemptFilter,
    attempt,
  } = usePortalWorkspace();
  if (!data) return null;

  const learningDone = (id: string, version: number) =>
    data.learningProgress.find(
      (p) => p.assessmentId === id && p.version === version,
    );

  const nonTrialAssessments = data.assessments.filter((a) => a.kind !== "trial");
  const assessmentAttempts = data.attempts.filter((item) => item.kind !== "trial");
  const assessmentAttemptCounts = countAttemptsByStatus(assessmentAttempts);
  const filteredAssessmentAttempts = filterAttemptsByStatus(
    assessmentAttempts,
    attemptFilter,
  );
  const hasActiveDirectTraining = data.invitations.some((inv) => {
    if (!inv.directAssigned || inv.projectStatus === "closed") return false;
    const trials = data.attempts.filter(
      (item) =>
        item.invitationId === inv.id &&
        item.assessmentId === inv.trialAssessmentId,
    );
    const state = trialActionState(inv, trials);
    return state === "start" || state === "continue_draft" || state === "retry";
  });

  return (
    <>
      <header className="rbp-page-head">
        <h2>{t("Skills Assessments", "能力测评")}</h2>
        <p className="rbp-muted">
          {t(
            "Complete the basic assessment before professional skills. General skill qualifications are tracked separately from project simulation training.",
            "请先通过基础测评，再参与专业测评。通用能力测评与项目模拟培训相互独立。",
          )}
        </p>
      </header>

      {hasActiveDirectTraining && (!data.profileComplete || !data.basicPassed) && (
        <div className="rbp-status-line rbp-status-line--ok" role="status">
          <span>
            {t(
              "You have directly assigned project simulation training ready now — no profile or basic assessment prerequisites are required for it.",
              "你有一项管理员直接派发的项目模拟培训可直接作答，无需先满足此处的档案或基础测评前置条件。",
            )}
          </span>
          <Link className="rbp-btn rbp-btn-sm" href={PORTAL_SECTION_PATH.projects}>
            {t("Open Project Simulation Training →", "前往项目模拟培训 →")}
          </Link>
        </div>
      )}

      {attempt && attempt.kind !== "trial" && <AssessmentEditor />}

      {nonTrialAssessments.length === 0 && (
        <section className="rbp-card">
          <p className="rbp-muted">
            {t(
              "No assessments are currently available. Check back later.",
              "目前暂无可用测评，请稍后查看。",
            )}
          </p>
        </section>
      )}

      <div className="rbp-assessment-grid">
        {nonTrialAssessments.map((a) => {
            const previous = data.attempts
              .filter((item) => item.assessmentId === a.id && !item.invitationId)
              .sort(
                (left, right) =>
                  Date.parse(right.createdAt) - Date.parse(left.createdAt),
              );
            const passed = previous.find(
              (item) => item.status === "graded" && item.passed === true,
            );
            const pending = previous.find((item) => item.status === "submitted");
            const saved = previous.find((item) => item.status === "draft");
            const exhausted = !saved && previous.length >= a.maxAttempts;
            const existing =
              passed || pending || previous.find((item) => item.status === "graded");
            const gated =
              !data.user.emailVerified ||
              !data.profileComplete ||
              (a.kind === "professional" && !data.basicPassed);
            return (
              <article key={a.id} className="rbp-card">
                <span className="rbp-tag">
                  {a.kind === "basic" ? t("Basic", "基础") : t("Professional", "专业")}{" "}
                  · {skillLabel(a.skill, language)}
                </span>
                <h3>{displayContent(a.title, language)}</h3>
                <p className="rbp-muted">{displayContent(a.description, language)}</p>
                {a.materials.length > 0 && data.user.emailVerified && (
                  <button
                    type="button"
                    className="rbp-btn rbp-btn-sm"
                    disabled={busy || !!learningDone(a.id, a.version)}
                    onClick={() => acknowledge(a.id, a.version)}
                  >
                    {learningDone(a.id, a.version)
                      ? t("Materials acknowledged", "已确认材料")
                      : t("Acknowledge materials", "确认已阅读材料")}
                  </button>
                )}
                <div className="rbp-row">
                  <button
                    type="button"
                    className="rbp-btn rbp-btn-primary"
                    disabled={busy || gated || !!passed || !!pending || exhausted}
                    onClick={() => void openAssessment(a.id)}
                  >
                    {passed
                      ? t("Passed", "已通过")
                      : pending
                        ? t("Awaiting review", "等待审核")
                        : saved
                          ? t("Continue saved draft", "继续已存草稿")
                          : exhausted
                            ? t("Attempt limit reached", "已达次数上限")
                            : t("Start assessment", "开始测评")}
                  </button>
                  {existing && (
                    <Link className="rbp-btn" href={resultPath(existing.id)}>
                      {existing.status === "submitted" ? t("View submission", "查看提交记录") : t("View feedback", "查看反馈")}
                    </Link>
                  )}
                </div>
                {gated && !passed && !pending && !exhausted && (
                  <p className="rbp-muted">
                    {!data.user.emailVerified ? (
                      <>
                        {t("Verify your email first.", "请先验证邮箱。")}{" "}
                        <Link href={PORTAL_SECTION_PATH.profile}>
                          {t("Go to profile", "前往个人档案")}
                        </Link>
                      </>
                    ) : !data.profileComplete ? (
                      <>
                        {t("Complete and save your profile to unlock assessments.", "请先完善并保存个人档案后再参加测评。")}{" "}
                        <Link href={PORTAL_SECTION_PATH.profile}>
                          {t("Go to profile", "前往个人档案")}
                        </Link>
                      </>
                    ) : (
                      t(
                        "Pass the basic assessment first to unlock professional assessments.",
                        "需先通过基础测评，才可参加专业测评。",
                      )
                    )}
                  </p>
                )}
                {exhausted && !passed && (
                  <p className="rbp-muted">
                    {t(
                      "No attempts remain. Contact your coordinator for guidance.",
                      "测评次数已用完，请联系协调人员了解后续安排。",
                    )}
                  </p>
                )}
              </article>
            );
          })}
      </div>

      <section className="rbp-card">
        <h3>{t("Your skill qualifications", "技能资格")}</h3>
        {data.qualifications.length === 0 ? (
          <p className="rbp-muted">
            {t(
              "No professional qualifications yet.",
              "暂无专业资格。",
            )}
          </p>
        ) : (
          <ul className="rbp-list">
            {data.qualifications.map((q) => (
              <li key={q.skill}>
                <strong>{skillLabel(q.skill, language)}</strong> ·{" "}
                {statusLabel(q.status, language)} · {q.score}/100
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rbp-card">
        <h3>{t("Assessment records", "测评记录")}</h3>
        <div className="rbp-tabs" role="group" aria-label={t("Filter attempts", "筛选测评记录")}>
          {(
            [
              ["all", t("All", "全部")],
              ["draft", t("Drafts", "草稿")],
              ["submitted", t("Awaiting review", "待审核")],
              ["graded", t("Graded", "已评分")],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              className="rbp-tab"
              aria-pressed={attemptFilter === value}
              onClick={() => setAttemptFilter(value)}
            >
              {label} ({assessmentAttemptCounts[value]})
            </button>
          ))}
        </div>
        <ul className="rbp-list">
          {filteredAssessmentAttempts.length === 0 ? (
            <li className="rbp-muted">
              {t("No assessment records in this filter.", "当前筛选下暂无测评记录。")}
            </li>
          ) : (
            filteredAssessmentAttempts.map((item) => (
              <li key={item.id}>
                <strong>{displayContent(item.assessmentTitle, language)}</strong> ·{" "}
                {statusLabel(item.status, language)}
                <div className="rbp-row">
                  {item.status === "draft" ? (
                    <button type="button" className="rbp-btn rbp-btn-sm" disabled={busy}
                      onClick={() => void viewAttempt(item)}>
                      {t("Edit saved draft", "编辑已存草稿")}
                    </button>
                  ) : (
                    <Link className="rbp-btn rbp-btn-sm" href={resultPath(item.id)}>
                      {item.status === "submitted" ? t("View submission", "查看提交记录") : t("View feedback", "查看反馈")}
                    </Link>
                  )}
                </div>
              </li>
            ))
          )}
        </ul>
      </section>
    </>
  );
}
