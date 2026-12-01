"use client";

import Link from "next/link";
import { useEffect } from "react";
import {
  displayContent,
  feedbackText,
  statusLabel,
} from "@/lib/presentation";
import { usePortalWorkspace } from "../PortalWorkspaceContext";
import M034TrainingFrame from "../../components/M034TrainingFrame";
import M034ReviewComments from "../../components/M034ReviewComments";
import { resultPath, trainingPath } from "../portal-contract";
import { dateLabel } from "../portal-view";
import PortalMaterials from "./PortalMaterials";
import { TrainingRail } from "./PortalTrainingMaterials";

export default function AssessmentEditor() {
  const {
    data,
    assessment,
    attempt,
    answers,
    setAnswers,
    conflict,
    dirty,
    busy,
    language,
    t,
    editorHeadRef,
    editorFocusRequest,
    reloadConflictAttempt,
    save,
    submit,
    upload,
    acknowledge,
    attemptUploadFull,
    closeEditor,
  } = usePortalWorkspace();
  useEffect(() => {
    editorHeadRef.current?.focus();
  }, [editorHeadRef, editorFocusRequest]);

  if (!attempt || !assessment || !data) return null;

  const trialInvitation = attempt.invitationId
    ? data.invitations.find((i) => i.id === attempt.invitationId)
    : undefined;
  const projectClosed = trialInvitation?.projectStatus === "closed";
  const learningDone = data.learningProgress.find(
    (item) => item.assessmentId === assessment.id && item.version === assessment.version,
  );

  const editor = (
    <section id="assessment-editor" className="rbp-card rbp-editor">
      <div className="rbp-editor-head">
        <div>
          <p className="rbp-eyebrow">{attempt.kind === "trial"
            ? t("PROJECT SIMULATION TRAINING", "项目模拟培训")
            : t("SKILLS ASSESSMENT", "能力测评")}</p>
          <h2 ref={editorHeadRef} tabIndex={-1}>
            {displayContent(assessment.title, language)}
          </h2>
          <span className="rbp-tag">{statusLabel(attempt.status, language)}</span>
        </div>
        <button
          type="button"
          className="rbp-btn rbp-btn-sm"
          disabled={busy}
          onClick={() => {
            if (
              dirty &&
              !window.confirm(
                t(
                  "You have unsaved changes. Close anyway?",
                  "当前有未保存的答案修改，确定关闭？",
                ),
              )
            ) {
              return;
            }
            closeEditor();
          }}
        >
          {attempt.kind === "trial" ? t("Back to training", "返回培训列表") : t("Close", "关闭")}
        </button>
      </div>
      {attempt.status === "draft" ? (
        <>
          <p className="rbp-muted">
            {t(
              "Save your answers, then submit when ready. Saving does not submit. Submitted answers cannot be edited.",
              "请先保存答案，准备好后再提交。保存不等于提交，提交后不可修改。",
            )}
          </p>
          <p role="status" className="rbp-muted">
            {dirty
              ? t("Unsaved changes", "有尚未保存的修改")
              : t("Showing server-saved answers", "当前显示服务器已存答案")}
          </p>
          {conflict && (
            <div className="rbp-status-line rbp-status-line--danger" role="alert">
              <p>
                {t(
                  "This draft changed in another window. Your local answers are still here. Copy any text you need before loading the latest saved draft. Saving is blocked until you reload.",
                  "其他窗口修改了这份草稿。当前答案仍保留在这里；重新加载前，请复制需要保留的文字。重新加载前无法保存。",
                )}
              </p>
              <button
                type="button"
                className="rbp-btn"
                disabled={busy}
                onClick={() => void reloadConflictAttempt()}
              >
                {t(
                  "Discard local changes & load saved draft",
                  "放弃本地修改并加载已存草稿",
                )}
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="rbp-row">
          <p className="rbp-muted">{t("This attempt is read-only.", "此测评记录为只读。")}</p>
          <Link className="rbp-btn rbp-btn-sm" href={resultPath(attempt.id)}>
            {attempt.status === "submitted" ? t("View submission status", "查看提交状态") : t("Open result details", "查看成绩详情")}
          </Link>
        </div>
      )}

      {assessment.materials.length > 0 && (
        <div>
          <h3>{t("Learning materials", "学习材料")}</h3>
          <PortalMaterials materials={assessment.materials} />
          {data.user.emailVerified &&
            (learningDone ? (
              <p className="rbp-learning-status">
                {t("Materials read (acknowledged)", "已确认阅读材料")} ·{" "}
                {dateLabel(learningDone.completedAt, language)}
              </p>
            ) : (
              <div className="rbp-row">
                <button
                  type="button"
                  className="rbp-btn"
                  disabled={busy}
                  onClick={() => acknowledge(assessment.id, assessment.version)}
                >
                  {t("I have read the materials", "我已阅读学习材料")}
                </button>
              </div>
            ))}
        </div>
      )}

      <div className="rbp-form">
        {assessment.questions.map((q, i) =>
          q.type === "m034" && q.m034 ? (
            <div key={q.id} className="rbp-m034-question" style={{ display: "grid", gap: 8 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: "#4e5969" }}>
                {i + 1}. {displayContent(q.prompt, language)} ({q.maxPoints}{" "}
                {t("points", "分")})
              </div>
              <M034TrainingFrame
                spec={q.m034} assessmentId={assessment.id}
                attemptId={attempt.id}
                value={answers[q.id] || ""}
                readOnly={attempt.status !== "draft"}
                disabled={busy || conflict}
                onChange={(value) => setAnswers({ ...answers, [q.id]: value })}
              />
              {attempt.status !== "draft" && <M034ReviewComments spec={q.m034} attemptId={attempt.id}
                comments={attempt.m034Comments ?? []} language={language} />}

            </div>
          ) : (
            <fieldset
              className="rbp-answer"
              key={q.id}
              disabled={busy || attempt.status !== "draft" || conflict}
            >
              <legend>
                {i + 1}. {displayContent(q.prompt, language)} ({q.maxPoints}{" "}
                {t("points", "分")})
              </legend>
              {q.type === "choice" ? (
                q.options?.map((option) => (
                  <label className="rbp-check" key={option}>
                    <input
                      type="radio"
                      name={`question-${q.id}`}
                      value={option}
                      checked={answers[q.id] === option}
                      onChange={() => setAnswers({ ...answers, [q.id]: option })}
                    />
                    <span>{displayContent(option, language)}</span>
                  </label>
                ))
              ) : (
                <label className="rbp-field">
                  <span className="rbp-muted">{t("Your answer", "你的答案")}</span>
                  <textarea
                    value={answers[q.id] || ""}
                    onChange={(e) =>
                      setAnswers({ ...answers, [q.id]: e.target.value })
                    }
                  />
                </label>
              )}
            </fieldset>
          ),
        )}
      </div>

      <h3>{t("Supporting files", "补充文件")}</h3>
      <ul className="rbp-list">
        {attempt.files.map((file) => (
          <li key={file.id}>
            <a href={`/api/platform/files/${encodeURIComponent(file.id)}`}>
              {file.name}
            </a>{" "}
            <small>{Math.ceil(file.size / 1024)} KB</small>
          </li>
        ))}
      </ul>
      {attempt.files.length === 0 && (
        <p className="rbp-muted">{t("No files uploaded.", "暂无上传文件。")}</p>
      )}
      {attempt.status === "draft" && (
        <>
          <label className="rbp-field">
            {t("Upload a supporting file", "上传补充文件")}
            <input
              type="file"
              accept=".pdf,.txt,.png,.jpg,.jpeg,.wav,.mp3"
              disabled={busy || dirty || conflict || attemptUploadFull}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void upload(file);
                e.target.value = "";
              }}
            />
          </label>
          <div className="rbp-row rbp-answer-actions">
            <button
              type="button"
              className="rbp-btn"
              disabled={busy || conflict || !dirty}
              onClick={() => void save()}
            >
              {t("Save answers", "保存答案")}
            </button>
            <button
              type="button"
              className="rbp-btn rbp-btn-primary"
              disabled={busy || dirty || conflict || projectClosed}
              onClick={() => void submit()}
            >
              {t("Submit saved answers", "提交已保存答案")}
            </button>
          </div>
          {dirty && !conflict && (
            <p className="rbp-muted">
              {t(
                "Save your latest changes first to unlock submission.",
                "请先点击「保存答案」，保存后即可提交。",
              )}
            </p>
          )}
          {projectClosed && (
            <p className="rbp-muted">
              {t(
                "This project is currently closed. You can still view and save this draft, but submitting is disabled until the project reopens.",
                "该项目当前已关闭。你仍可查看并保存此草稿，但项目重新开放前无法提交。",
              )}
            </p>
          )}
        </>
      )}
      {attempt.status === "graded" && (
        <div className="rbp-status-line rbp-status-line--ok">
          <h3>
            {attempt.passed
              ? t("Passed", "已通过")
              : t("Needs improvement", "待提升")}{" "}
            · {attempt.score}/100
          </h3>
          <p className="rbp-prewrap">
            {attempt.feedback
              ? feedbackText(attempt.feedback, language)
              : t("No written feedback provided.", "暂无文字反馈。")}
          </p>
        </div>
      )}
    </section>
  );

  if (attempt.kind !== "trial") return editor;
  const attempts = data.attempts.filter((item) =>
    item.invitationId === attempt.invitationId && item.assessmentId === attempt.assessmentId,
  );
  return (
    <div className="rbp-training-grid rbp-training-grid--editor">
      <div className="rbp-section-stack">
        <TrainingRail invitation={trialInvitation} assessment={assessment} attempts={attempts}
          step={attempt.status === "draft" ? "answer" : "results"} />
        {trialInvitation && (
          <Link className="rbp-btn rbp-btn-sm" href={trainingPath(trialInvitation.id)}>
            {t("Open training materials", "打开培训材料")}
          </Link>
        )}
      </div>
      {editor}
    </div>
  );
}
