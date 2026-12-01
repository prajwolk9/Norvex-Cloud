"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import type { Assessment, Attempt, Invitation } from "@/lib/types";
import { displayContent, systemText } from "@/lib/presentation";
import { usePortalWorkspace } from "../PortalWorkspaceContext";
import { dateLabel } from "../portal-view";
import PortalMaterials from "./PortalMaterials";

export function TrainingRail({
  invitation,
  assessment,
  attempts,
  step,
}: {
  invitation?: Invitation;
  assessment: Assessment;
  attempts: Attempt[];
  step: "materials" | "answer" | "results";
}) {
  const { language, t, data } = usePortalWorkspace();
  const acknowledged = data?.learningProgress.some(
    (item) => item.assessmentId === assessment.id && item.version === assessment.version,
  );
  return (
    <aside className="rbp-card rbp-training-rail" aria-label={t("Training progress", "培训进度")}>
      <h3>{t("Training progress", "培训进度")}</h3>
      <ol className="rbp-progress-list">
        <li aria-current={step === "materials" ? "step" : undefined} data-done={acknowledged || undefined}>
          <strong>{t("Training materials", "培训材料")}</strong>
          {acknowledged && <small>{t("Reading acknowledged", "已确认阅读")}</small>}
        </li>
        <li aria-current={step === "answer" ? "step" : undefined} data-done={step === "results"}>
          <strong>{t("Answer", "模拟作答")}</strong>
        </li>
        <li aria-current={step === "results" ? "step" : undefined}>
          <strong>{t("Submission & results", "提交与成绩")}</strong>
        </li>
      </ol>
      <dl className="rbp-facts">
        {invitation?.directAssigned && (
          <>
            <dt>{t("Assignment", "派发方式")}</dt>
            <dd>{t("Assigned by an administrator", "管理员派发")}</dd>
          </>
        )}
        {invitation && (
          <>
            <dt>{t("Invitation created", "邀请建于")}</dt>
            <dd><time dateTime={invitation.createdAt}>{dateLabel(invitation.createdAt, language)}</time></dd>
          </>
        )}
        <dt>{t("Attempts used", "已用作答次数")}</dt>
        <dd>{attempts.length} / {assessment.maxAttempts}</dd>
        <dt>{t("Pass score", "通过分数")}</dt>
        <dd>{assessment.passScore} / 100</dd>
      </dl>
    </aside>
  );
}

export default function PortalTrainingMaterials({
  invitation,
  attempts,
  canEnter,
  draft,
  retry,
}: {
  invitation: Invitation;
  attempts: Attempt[];
  canEnter: boolean;
  draft?: Attempt;
  retry: boolean;
}) {
  const { data, language, t, busy, workspaceFrozen, acknowledge, openAssessment, viewAttempt } = usePortalWorkspace();
  const [details, setDetails] = useState<Assessment | null>(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  useEffect(() => {
    if (workspaceFrozen) return;
    let active = true;
    api<{ assessment: Assessment }>(`/assessments/${encodeURIComponent(invitation.trialAssessmentId)}`)
      .then(({ assessment }) => { if (active) setDetails(assessment); })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Request failed.");
      });
    return () => { active = false; };
  }, [invitation.trialAssessmentId, workspaceFrozen, reload]);

  if (!data) return null;

  const acknowledged = details && data.learningProgress.find(
    (item) => item.assessmentId === details.id && item.version === details.version,
  );

  return (
    <div className="rbp-training-grid">
      <section className="rbp-card rbp-training-materials">
        <h3 ref={headingRef} tabIndex={-1}>{t("Training materials", "培训材料")}</h3>
        {error ? (
          <>
            <p role="alert">{systemText(error, language)}</p>
            <button className="rbp-btn" type="button" onClick={() => { setError(""); setReload((value) => value + 1); }}>
              {t("Try again", "重试")}
            </button>
          </>
        ) : !details ? (
          <p className="rbp-muted" role="status">{t("Loading training materials…", "正在加载培训材料…")}</p>
        ) : (
          <>
            {details.materials.length
              ? <PortalMaterials materials={details.materials} />
              : <p className="rbp-muted">{t("No materials are attached to this training.", "本次培训未附材料。")}</p>}
            {acknowledged && (
              <p className="rbp-learning-status">
                {t("Reading acknowledged", "已确认阅读")} · {dateLabel(acknowledged.completedAt, language)}
              </p>
            )}
            {data.user.emailVerified && details.materials.length > 0 && !acknowledged && (
              <button
                className="rbp-btn"
                type="button"
                disabled={busy}
                onClick={() => void acknowledge(details.id, details.version)}
              >
                {t("I have read the materials", "我已阅读培训材料")}
              </button>
            )}
            {canEnter && (
              <div className="rbp-row">
                <button
                  className="rbp-btn rbp-btn-primary"
                  type="button"
                  disabled={busy}
                  onClick={() => draft ? void viewAttempt(draft) : void openAssessment(details.id, invitation.id)}
                >
                  {draft ? t("Continue answering", "继续作答") : retry ? t("Retry training", "重新作答") : t("Start answering", "开始作答")}
                </button>
              </div>
            )}
            {displayContent(details.title, language) !== displayContent(invitation.projectTitle, language) && (
              <p className="rbp-muted">{t("Assessment", "对应测评")} · {displayContent(details.title, language)}</p>
            )}
          </>
        )}
      </section>
      {details && <TrainingRail invitation={invitation} assessment={details} attempts={attempts} step="materials" />}
    </div>
  );
}
