"use client";

import Link from "next/link";
import { displayContent, feedbackText, skillLabel } from "@/lib/presentation";
import type { Invitation } from "@/lib/types";
import { usePortalWorkspace } from "../PortalWorkspaceContext";
import { PORTAL_SECTION_PATH as path, resultPath, trainingPath } from "../portal-contract";
import { attemptDate, dateLabel, trainingState } from "../portal-view";

type ActionControl = {
  label: string;
} & ({ href: string } | { run: () => void });

type GuideStep = {
  title: string;
  hint: string;
  done: boolean;
  current?: boolean;
};

type StatusTone = "action" | "waiting" | "complete" | "neutral";

type Task = {
  id: string;
  title: string;
  summary: string;
  statusLabel: string;
  statusTone: StatusTone;
  tag?: string;
  meta?: string;
  primary: ActionControl;
  secondary?: ActionControl;
  steps?: GuideStep[];
};

type FocusView = {
  eyebrow: string;
  title: string;
  summary: string;
  statusLabel: string;
  tone: StatusTone;
  tag?: string;
  meta?: string;
  primary: ActionControl;
  secondary?: ActionControl;
  steps?: GuideStep[];
};

export default function PortalDashboard() {
  const { data, development, busy, language, t, retrySync, openAssessment, viewAttempt } = usePortalWorkspace();
  if (!data) return null;

  const training = data.invitations.map((invitation) => {
    const state = trainingState(invitation, data);
    const materialsRead = data.learningProgress.some(
      (entry) => entry.assessmentId === invitation.trialAssessmentId,
    );
    const latestAttempt = state.attempts
      .filter((item) => item.status === "graded")
      .sort((left, right) => attemptDate(right).localeCompare(attemptDate(left)))[0];
    return {
      invitation,
      ...state,
      materialsRead,
      latestAttempt,
    };
  });

  const actionable = training
    .filter((item) => item.canEnter)
    .sort((left, right) => {
      const directDelta =
        Number(Boolean(right.invitation.directAssigned)) -
        Number(Boolean(left.invitation.directAssigned));
      if (directDelta !== 0) return directDelta;
      return Number(Boolean(right.draft)) - Number(Boolean(left.draft));
    });

  const pendingSubmissions = data.attempts
    .filter((item) => item.status === "submitted")
    .sort((left, right) => attemptDate(right).localeCompare(attemptDate(left)));
  const latestPending = pendingSubmissions[0];

  const gradedAttempts = data.attempts
    .filter((item) => item.status === "graded")
    .sort((left, right) => attemptDate(right).localeCompare(attemptDate(left)));
  const latestGraded = gradedAttempts[0];

  const tasks: Task[] = [];

  if (!data.user.emailVerified) {
    tasks.push({
      id: "verify-email",
      title: t("Verify your email", "验证邮箱"),
      summary: t(
        "Verify your email address first to unlock assigned training and skills assessments.",
        "完成邮箱验证后即可开始已派发的项目模拟培训和能力测评。",
      ),
      statusLabel: t("Action required", "待验证"),
      statusTone: "waiting",
      primary: {
        href: path.profile,
        label: t("Open profile", "前往个人档案"),
      },
    });
  }

  for (const item of actionable) {
    const title = displayContent(item.invitation.projectTitle, language);
    const skill = skillLabel(item.invitation.skill, language);
    const attemptsNote =
      item.invitation.trialMaxAttempts !== undefined
        ? t(
            `${item.attempts.length}/${item.invitation.trialMaxAttempts} attempts used`,
            `已作答 ${item.attempts.length}/${item.invitation.trialMaxAttempts} 次`,
          )
        : undefined;
    const meta = [skill, attemptsNote].filter(Boolean).join(" · ");
    const draft = item.draft;
    const isRetry = item.action === "retry";
    const answeringCurrent = Boolean(draft || item.materialsRead);

    const steps: GuideStep[] = [
      {
        title: t("1. Training materials", "1. 培训材料"),
        hint: item.materialsRead
          ? t("Reading recorded · Materials available anytime", "已记录阅读 · 材料可随时复看")
          : t("Review the guidance · Acknowledgment optional", "查看培训说明 · 阅读确认可选"),
        done: item.materialsRead,
        current: !answeringCurrent,
      },
      {
        title: t("2. Simulation answering", "2. 模拟作答"),
        hint: draft
          ? t("Draft saved · Manual save", "已有草稿 · 请手动保存")
          : t("Save draft manually before leaving", "离开前请手动保存草稿"),
        done: false,
        current: answeringCurrent,
      },
      {
        title: t("3. Review & feedback", "3. 评审反馈"),
        hint: t("Score & feedback after QA review", "评审后查看成绩与反馈"),
        done: false,
      },
    ];

    if (draft) {
      tasks.push({
        id: `training-${item.invitation.id}`,
        title,
        summary: item.invitation.directAssigned
          ? t(
              "Directly assigned training with a saved draft. Resume in the editor and save manually whenever you pause.",
              "管理员直接派发的模拟培训已有保存草稿。可继续作答，暂停或离开前请手动保存草稿。",
            )
          : t(
              "You have a saved draft for this training. Resume in the editor and save manually before leaving.",
              "该模拟培训已有保存草稿。可回到作答页继续填写，离开前请手动保存。",
            ),
        statusLabel: t("Draft saved", "草稿已保存"),
        statusTone: "action",
        tag: item.invitation.directAssigned
          ? t("Direct assignment", "管理员派发")
          : undefined,
        meta,
        primary: {
          label: t("Resume answering", "继续作答"),
          run: () => void viewAttempt(draft),
        },
        secondary: {
          href: trainingPath(item.invitation.id),
          label: t("Review training materials", "查看培训材料"),
        },
        steps,
      });
    } else if (item.materialsRead) {
      tasks.push({
        id: `training-${item.invitation.id}`,
        title,
        summary: isRetry
          ? t(
              "Previous attempt needs improvement. Review feedback or training materials, then start a new attempt when ready.",
              "上次作答待提升。可先复看培训材料或反馈，准备好后开始重新作答。",
            )
          : item.invitation.directAssigned
            ? t(
                "Directly assigned by an administrator and ready to start now. Training materials remain accessible anytime.",
                "管理员已直接派发，可开始作答，也可复看最新培训材料。",
              )
            : t(
                "When ready, start answering and save drafts manually as you work.",
                "准备好后即可开始作答，作答过程中请手动保存草稿。",
              ),
        statusLabel: isRetry
          ? t("Retry available", "可重新作答")
          : t("Ready to start", "可开始作答"),
        statusTone: isRetry ? "waiting" : "action",
        tag: item.invitation.directAssigned
          ? t("Direct assignment", "管理员派发")
          : undefined,
        meta,
        primary: {
          label: isRetry
            ? t("Retry answering", "重新作答")
            : t("Start answering", "开始作答"),
          run: () =>
            void openAssessment(
              item.invitation.trialAssessmentId,
              item.invitation.id,
            ),
        },
        secondary: {
          href: trainingPath(item.invitation.id),
          label: t("Review training materials", "查看培训材料"),
        },
        steps,
      });
    } else {
      tasks.push({
        id: `training-${item.invitation.id}`,
        title,
        summary: isRetry
          ? t(
              "Previous attempt needs improvement. Open the training materials and review guidance before starting your retry.",
              "上次作答待提升。准备好后可重新作答，也可先复看培训材料与说明。",
            )
          : item.invitation.directAssigned
            ? t(
                "Directly assigned by an administrator. Open the materials page to review the guidance or start answering.",
                "管理员已直接派发，无需等待其他测评或完善档案。打开培训材料页即可进入模拟作答。",
              )
            : t(
                "Project invitation accepted. Open the materials page to review the guidance or start your simulation.",
                "已接受项目邀请。打开培训材料页可查看说明或开始模拟作答。",
              ),
        statusLabel: isRetry
          ? t("Retry available", "可重新作答")
          : t("Ready to start", "待开始"),
        statusTone: isRetry ? "waiting" : "action",
        tag: item.invitation.directAssigned
          ? t("Direct assignment", "管理员派发")
          : undefined,
        meta,
        primary: {
          href: trainingPath(item.invitation.id),
          label: t("Open training materials", "查看培训材料"),
        },
        secondary: item.latestAttempt
          ? {
              href: resultPath(item.latestAttempt.id),
              label: t("Previous feedback", "查看上次反馈"),
            }
          : undefined,
        steps,
      });
    }
  }

  if (!data.profileComplete) {
    tasks.push({
      id: "complete-profile",
      title: t("Complete your profile", "完善个人档案"),
      summary: t(
        "Add your languages, device, and availability to unlock skills assessments and project matching.",
        "补齐语言、设备与可用时间等档案信息，以解锁能力测评和项目匹配。",
      ),
      statusLabel: t("Action required", "待完善"),
      statusTone: "action",
      primary: {
        href: path.profile,
        label: t("Update profile", "去完善"),
      },
    });
  }

  for (const kind of ["basic", "professional"] as const) {
    if (!data.user.emailVerified || !data.profileComplete) break;
    if (kind === "professional" && !data.basicPassed) break;
    if (kind === "basic" && data.basicPassed) continue;
    const eligible = data.assessments.filter((assessment) => {
      if (assessment.kind !== kind) return false;
      const attempts = data.attempts.filter(
        (item) => item.assessmentId === assessment.id && !item.invitationId,
      );
      return (
        !attempts.some((item) => item.passed || item.status === "submitted") &&
        (attempts.some((item) => item.status === "draft") ||
          attempts.length < assessment.maxAttempts)
      );
    });
    const draft = data.attempts.find(
      (item) =>
        item.status === "draft" &&
        eligible.some((assessment) => assessment.id === item.assessmentId),
    );
    if (draft) {
      tasks.push({
        id: `assessment-draft-${draft.id}`,
        title: displayContent(draft.assessmentTitle, language),
        summary: t(
          "Resume your saved assessment draft. Save manually before closing or switching pages.",
          "继续完成已保存的测评草稿。切换页面或离开前请手动保存。",
        ),
        statusLabel: t("Draft saved", "草稿已保存"),
        statusTone: "action",
        meta: skillLabel(draft.skill, language),
        primary: {
          label: t("Resume assessment", "继续测评"),
          run: () => void viewAttempt(draft),
        },
        secondary: {
          href: path.assessments,
          label: t("All assessments", "全部测评"),
        },
      });
    } else if (eligible.length) {
      tasks.push({
        id: `assessment-${kind}`,
        title:
          kind === "basic"
            ? t("Basic skills assessment", "基础能力测评")
            : t("Professional skills assessments", "专业能力测评"),
        summary:
          kind === "basic"
            ? t(
                "Pass the basic assessment to unlock professional assessments and invited project trials.",
                "通过基础能力测评，即可解锁专业测评与项目试标资格。",
              )
            : t(
                "Take a professional assessment to record domain skills on your profile.",
                "参加专业能力测评，完善你的专业技能资质记录。",
              ),
        statusLabel: t("Ready to start", "待开始"),
        statusTone: "action",
        meta: t(
          `${eligible.length} available`,
          `共 ${eligible.length} 项可参加`,
        ),
        primary: {
          href: path.assessments,
          label: t("View assessments", "查看测评"),
        },
      });
    }
  }

  for (const { invitation } of training.filter(
    ({ invitation }) =>
      invitation.status === "invited" && invitation.projectStatus !== "closed",
  )) {
    tasks.push({
      id: `invitation-${invitation.id}`,
      title: displayContent(invitation.projectTitle, language),
      summary: t(
        "You received a project invitation. Review details and accept to unlock training materials.",
        "收到新的项目邀请。查看项目详情并接受邀请后即可进入模拟培训。",
      ),
      statusLabel: t("Invitation pending", "待回应邀请"),
      statusTone: "waiting",
      meta: skillLabel(invitation.skill, language),
      primary: {
        href: trainingPath(invitation.id),
        label: t("Review invitation", "查看邀请"),
      },
    });
  }

  const waitingOnReview = pendingSubmissions.length > 0;
  const simulationPassed = data.attempts.some(
    (item) => item.kind === "trial" && item.passed === true,
  );
  const qualifiedInvitation: Invitation | undefined =
    data.invitations.find(
      (item) => item.status === "qualified" && item.simulationResult !== true,
    );
  const projectQualified = Boolean(qualifiedInvitation);
  const passedTrial = gradedAttempts.find(
    (item) => item.kind === "trial" && item.passed === true,
  );
  const qualifiedAttempt = qualifiedInvitation && gradedAttempts.find(
    (item) => item.invitationId === qualifiedInvitation.id && item.passed === true,
  );
  const completedAttempt = projectQualified
    ? qualifiedAttempt
    : passedTrial ?? gradedAttempts.find((item) => item.passed === true);
  const completedTraining = qualifiedInvitation ?? data.invitations.find(
    (item) => item.id === passedTrial?.invitationId,
  );
  const hasCompletedState = Boolean(
    projectQualified || simulationPassed || data.qualifications.some((item) => item.status === "qualified"),
  );
  const hasExhaustedTraining = training.some(
    (item) => item.action === "exhausted",
  );
  const pendingTrialSubmission = pendingSubmissions.find(
    (item) => item.kind === "trial",
  );
  const invitedTraining = training.find(
    ({ invitation }) =>
      invitation.status === "invited" && invitation.projectStatus !== "closed",
  );

  // A directly assigned simulation can be finished before a profile is filled.
  // Keep its submitted/completed state above the unrelated profile reminder.
  const showTrainingProgress = (pendingTrialSubmission || passedTrial || projectQualified)
    && tasks.every((task) => task.id === "complete-profile");
  const nextTask = showTrainingProgress ? undefined : tasks[0];
  const otherTasks = showTrainingProgress ? tasks : tasks.slice(1);
  const pendingFocus = showTrainingProgress ? pendingTrialSubmission ?? latestPending : latestPending;

  function buildFocus(): FocusView {
    if (nextTask) {
      return {
        eyebrow: t("NEXT ACTION", "现在要做"),
        title: nextTask.title,
        summary: nextTask.summary,
        statusLabel: nextTask.statusLabel,
        tone: nextTask.statusTone,
        tag: nextTask.tag,
        meta: nextTask.meta,
        primary: nextTask.primary,
        secondary: nextTask.secondary,
        steps: nextTask.steps,
      };
    }

    if (pendingFocus) {
      const submittedText = dateLabel(attemptDate(pendingFocus), language);
      const isTrial = pendingFocus.kind === "trial";
      return {
        eyebrow: t("IN REVIEW", "评审进度"),
        title: displayContent(pendingFocus.assessmentTitle, language),
        summary: t(
          `Submitted ${submittedText}. Your submission is in the review queue; score and feedback will appear once review finishes.`,
          `已于 ${submittedText} 提交，正在等待评审。评审完成后，成绩与反馈将显示在成绩反馈中。`,
        ),
        statusLabel: t("Awaiting review", "等待评审"),
        tone: "waiting",
        meta: skillLabel(pendingFocus.skill, language),
        primary: {
          href: resultPath(pendingFocus.id),
          label: t("View submission", "查看提交记录"),
        },
        secondary: {
          label: t("Refresh status", "刷新状态"),
          run: () => void retrySync(),
        },
        steps: isTrial
          ? [
              {
                title: t("1. Training materials", "1. 培训材料"),
                hint: t("Available to revisit", "可随时复看"),
                done: true,
              },
              {
                title: t("2. Simulation answering", "2. 模拟作答"),
                hint: t("Submitted", "已提交"),
                done: true,
              },
              {
                title: t("3. Review & feedback", "3. 评审反馈"),
                hint: t("Awaiting review", "等待评审中"),
                done: false,
                current: true,
              },
            ]
          : undefined,
      };
    }

    if (hasCompletedState) {
      const completedTitle = completedTraining
        ? displayContent(completedTraining.projectTitle, language)
        : completedAttempt
          ? displayContent(completedAttempt.assessmentTitle, language)
          : t("Skills qualifications recorded", "能力资质已记录");
      const score = completedAttempt?.score;
      const scoreMeta = score != null
        ? t(`Score: ${score}/100`, `成绩：${score}/100`)
        : undefined;
      return {
        eyebrow: t("COMPLETED", "已完成"),
        title: completedTitle,
        summary: projectQualified
          ? t(
              "You have qualified for this project. Review your feedback or browse additional openings on the Project Board.",
              "你已通过项目试标并获得项目资格。可查看完整反馈，或前往项目广场浏览更多开放项目。",
            )
          : simulationPassed
            ? t(
                "Your simulation passed. Review the feedback or explore open projects.",
                "模拟培训已通过。你可以查看成绩反馈或浏览开放项目。",
              )
            : t(
                "Your skills qualification is recorded. Review your results or explore open projects.",
                "你的能力资质已记录。你可以查看成绩或浏览开放项目。",
              ),
        statusLabel: projectQualified
          ? t("Project qualified", "已获项目资格")
          : simulationPassed
            ? t("Simulation passed", "模拟培训已通过")
            : t("Qualified", "已通过"),
        tone: "complete",
        meta: scoreMeta,
        primary: {
          href: completedAttempt ? resultPath(completedAttempt.id) : path.results,
          label: t("View results & feedback", "查看成绩反馈"),
        },
        secondary: {
          href: "/opportunities",
          label: t("Open Project Board", "前往项目广场"),
        },
        steps: simulationPassed
          ? [
              {
                title: t("1. Training materials", "1. 培训材料"),
                hint: t("Available to revisit", "可随时复看"),
                done: true,
              },
              {
                title: t("2. Simulation answering", "2. 模拟作答"),
                hint: t("Submitted", "已提交"),
                done: true,
              },
              {
                title: t("3. Review & feedback", "3. 评审反馈"),
                hint: t("Passed", "已通过"),
                done: true,
              },
            ]
          : undefined,
      };
    }

    return {
      eyebrow: t("ALL CAUGHT UP", "暂无待办"),
      title: t("Explore project opportunities", "浏览项目机会"),
      summary: hasExhaustedTraining
        ? t(
            "No attempts remain on your assigned training. Contact your coordinator for guidance or explore other open projects.",
            "当前培训的作答次数已用完。请联系协调人员了解安排，或前往项目广场查看其他项目机会。",
          )
        : t(
            "You have no assigned training or pending assessments right now. Browse open projects or review learning materials.",
            "当前没有待处理的培训或测评。你可以浏览开放项目，或在学习中心查阅资料。",
          ),
      statusLabel: t("No active tasks", "暂无待处理任务"),
      tone: "neutral",
      primary: {
        href: "/opportunities",
        label: t("Open Project Board", "前往项目广场"),
      },
      secondary: {
        href: path.learning,
        label: t("Learning Center", "学习中心"),
      },
    };
  }

  const focus = buildFocus();

  const activeTraining = actionable[0];
  const trainingDetail = simulationPassed
    ? t("Simulation passed", "模拟培训已通过")
    : activeTraining?.draft
      ? t("Draft saved · Ready to resume", "草稿已保存 · 可继续作答")
      : activeTraining
        ? activeTraining.invitation.directAssigned
          ? t("Directly assigned · Ready now", "管理员已派发 · 可立即开始")
          : t("Training available", "有培训可参加")
        : pendingTrialSubmission
          ? t("Submitted · Awaiting review", "已提交 · 等待评审")
          : invitedTraining
            ? t("Invitation awaiting response", "有项目邀请待回应")
            : t("Follows an assignment or invitation", "由管理员派发或通过项目邀请安排");

  const progress = [
    [
      t("Verify email", "验证邮箱"),
      data.user.emailVerified,
      data.user.emailVerified
        ? t("Verified", "已验证")
        : t("Check your inbox", "请查收验证邮件"),
    ],
    [
      t("Complete profile", "完善档案"),
      data.profileComplete,
      data.profileComplete
        ? t("Profile complete", "档案已完善")
        : t("Profile details needed", "请补充档案信息"),
    ],
    [
      t("Project simulation training", "项目模拟培训"),
      simulationPassed,
      trainingDetail,
    ],
    [
      t("Project qualification", "正式项目资格"),
      projectQualified,
      projectQualified
        ? t("Project trial qualified", "已获得项目资格")
        : t("Recorded separately after trial approval", "正式项目资格另行记录"),
    ],
  ] as const;

  const currentProgressIndex = !data.user.emailVerified ? 0
    : activeTraining || pendingTrialSubmission ? 2
    : progress.findIndex(([, done]) => !done);

  const followUpPending = nextTask
    ? pendingSubmissions
    : pendingSubmissions.filter(({ id }) => id !== pendingFocus?.id);
  const showSecondaryCard =
    otherTasks.length > 0 ||
    followUpPending.length > 0 ||
    (data.applications?.length ?? 0) > 0;

  const headerSummary = nextTask
    ? t(
        `${tasks.length} ${tasks.length === 1 ? "task" : "tasks"} ready${waitingOnReview ? ` · ${pendingSubmissions.length} awaiting review` : ""}`,
        `当前有 ${tasks.length} 项待办${waitingOnReview ? ` · ${pendingSubmissions.length} 份待评审` : ""}`,
      )
    : waitingOnReview
      ? t(
          `${pendingSubmissions.length} ${pendingSubmissions.length === 1 ? "submission" : "submissions"} awaiting review`,
          `${pendingSubmissions.length} 份答卷正在等待评审`,
        )
      : hasCompletedState
        ? t("Results available", "可查看成绩与反馈")
        : t("No assigned tasks right now", "当前暂无已派发任务");

  function renderControl(
    control: ActionControl,
    variant: "primary" | "secondary" | "compact",
  ) {
    const className =
      variant === "primary"
        ? "rbp-btn rbp-btn-primary"
        : variant === "compact"
          ? "rbp-btn rbp-btn-sm"
          : "rbp-btn";
    return "href" in control ? (
      <Link className={className} href={control.href}>
        {control.label}
      </Link>
    ) : (
      <button
        type="button"
        className={className}
        disabled={busy}
        onClick={control.run}
      >
        {control.label}
      </button>
    );
  }

  return (
    <>
      <header className="rbp-page-head rbp-dashboard-head">
        <div className="rbp-dashboard-head-copy">
          <h2>{t(`Welcome, ${data.user.name}`, `${data.user.name}，你好`)}</h2>
          <p className="rbp-dashboard-summary">{headerSummary}</p>
          {development && (
            <p className="rbp-muted">
              {t(
                "Development preview. Sample assessments do not grant formal qualifications.",
                "开发预览。示例测评不产生正式资格。",
              )}
            </p>
          )}
        </div>
      </header>

      <div className="rbp-dashboard-grid">
        <div className="rbp-section-stack">
          <section
            className="rbp-card rbp-task-focus"
            data-tone={focus.tone}
            aria-labelledby="portal-next-task"
          >
            <div className="rbp-focus-meta">
              <span className="rbp-eyebrow">{focus.eyebrow}</span>
              <div className="rbp-focus-badges">
                <span className="rbp-status-pill" data-tone={focus.tone}>
                  {focus.statusLabel}
                </span>
                {focus.tag && (
                  <span className="rbp-status-pill" data-tone="neutral">
                    {focus.tag}
                  </span>
                )}
              </div>
            </div>

            <h3 id="portal-next-task">{focus.title}</h3>
            {focus.meta && <p className="rbp-focus-submeta">{focus.meta}</p>}
            <p className="rbp-focus-desc">{focus.summary}</p>

            {focus.steps && (
              <ol className="rbp-focus-guide">
                {focus.steps.map((step) => (
                  <li
                    key={step.title}
                    data-done={step.done}
                    aria-current={step.current ? "step" : undefined}
                  >
                    <strong>{step.title}</strong>
                    <span>{step.hint}</span>
                  </li>
                ))}
              </ol>
            )}

            <div className="rbp-row rbp-focus-actions">
              {renderControl(focus.primary, "primary")}
              {focus.secondary && renderControl(focus.secondary, "secondary")}
            </div>
          </section>

          {showSecondaryCard && (
            <section className="rbp-card rbp-dashboard-support">
              <div className="rbp-heading-row">
                <h3>
                  {followUpPending.length > 0 && otherTasks.length > 0
                    ? t("Up next & in review", "其他事项与评审中")
                    : followUpPending.length > 0 && otherTasks.length === 0
                      ? t("In review", "待评审答卷")
                      : t("Other tasks", "其他事项")}
                </h3>
              </div>
              <ul className="rbp-work-list">
                {otherTasks.map((task) => (
                  <li key={task.id}>
                    <div className="rbp-work-item-body">
                      <div className="rbp-work-item-head">
                        <strong>{task.title}</strong>
                        <span
                          className="rbp-status-pill rbp-status-pill--sm"
                          data-tone={task.statusTone}
                        >
                          {task.statusLabel}
                        </span>
                      </div>
                      <p className="rbp-muted">{task.summary}</p>
                    </div>
                    {renderControl(task.primary, "compact")}
                  </li>
                ))}
                {followUpPending.map((submission) => (
                  <li key={`pending-${submission.id}`}>
                    <div className="rbp-work-item-body">
                      <div className="rbp-work-item-head">
                        <strong>
                          {displayContent(submission.assessmentTitle, language)}
                        </strong>
                        <span
                          className="rbp-status-pill rbp-status-pill--sm"
                          data-tone="waiting"
                        >
                          {t("Awaiting review", "等待评审")}
                        </span>
                      </div>
                      <p className="rbp-muted">
                        {t("Submitted", "提交于")}{" "}
                        {dateLabel(attemptDate(submission), language)}
                      </p>
                    </div>
                    <Link
                      className="rbp-btn rbp-btn-sm"
                      href={resultPath(submission.id)}
                    >
                      {t("View submission", "查看提交")}
                    </Link>
                  </li>
                ))}
                {data.applications?.length > 0 && (
                  <li>
                    <div className="rbp-work-item-body">
                      <strong>{t("Project applications", "项目报名")}</strong>
                      <p className="rbp-muted">
                        {t(
                          `${data.applications.length} submitted`,
                          `已提交 ${data.applications.length} 条报名`,
                        )}
                      </p>
                    </div>
                    <Link className="rbp-btn rbp-btn-sm" href={path.applications}>
                      {t("View applications", "查看报名")}
                    </Link>
                  </li>
                )}
              </ul>
            </section>
          )}
        </div>

        <div className="rbp-section-stack">
          <section className="rbp-card rbp-dashboard-support">
            <div className="rbp-heading-row">
              <h3>{t("My progress", "我的进度")}</h3>
              <button
                className="rbp-btn rbp-btn-sm"
                type="button"
                disabled={busy}
                onClick={() => void retrySync()}
              >
                {t("Refresh status", "刷新状态")}
              </button>
            </div>
            <ol className="rbp-progress-list">
              {progress.map(([label, done, detail], index) => (
                <li
                  key={label}
                  data-done={done}
                  aria-current={
                    !done && index === currentProgressIndex ? "step" : undefined
                  }
                >
                  <strong>{label}</strong>
                  <small>{detail}</small>
                </li>
              ))}
            </ol>
          </section>

          <section className="rbp-card rbp-dashboard-support">
            <div className="rbp-heading-row">
              <h3>{t("Recent feedback", "近期反馈")}</h3>
              <Link href={path.results}>{t("All results", "全部成绩")} →</Link>
            </div>
            {latestGraded ? (
              <>
                <div className="rbp-heading-row rbp-feedback-head">
                  <div className="rbp-feedback-meta">
                    <Link href={resultPath(latestGraded.id)}>
                      <strong>
                        {displayContent(latestGraded.assessmentTitle, language)}
                      </strong>
                    </Link>
                    <div className="rbp-feedback-subrow">
                      <span
                        className="rbp-status-pill rbp-status-pill--sm"
                        data-tone={
                          latestGraded.passed === true
                            ? "complete"
                            : latestGraded.passed === false
                              ? "waiting"
                              : "neutral"
                        }
                      >
                        {latestGraded.passed === true
                          ? t("Passed", "已通过")
                          : latestGraded.passed === false
                            ? t("Needs improvement", "待提升")
                            : t("Graded", "已评分")}
                      </span>
                      <span className="rbp-muted">
                        {latestGraded.submittedAt
                          ? t("Submitted", "提交于")
                          : t("Created", "创建于")}{" "}
                        {dateLabel(attemptDate(latestGraded), language)}
                      </span>
                    </div>
                  </div>
                  {latestGraded.score !== null && (
                    <strong className="rbp-result-score">
                      {latestGraded.score}
                      <small>/100</small>
                    </strong>
                  )}
                </div>
                {latestGraded.feedback ? (
                  <p className="rbp-feedback rbp-feedback--preview">
                    {feedbackText(latestGraded.feedback, language)}
                  </p>
                ) : (
                  <p className="rbp-muted">
                    {t(
                      "Open results to view your grading summary.",
                      "前往成绩反馈查看完整评分详情。",
                    )}
                  </p>
                )}
              </>
            ) : latestPending ? (
              <div className="rbp-feedback-empty">
                <div className="rbp-work-item-head">
                  <Link href={resultPath(latestPending.id)}>
                    <strong>
                      {displayContent(latestPending.assessmentTitle, language)}
                    </strong>
                  </Link>
                  <span
                    className="rbp-status-pill rbp-status-pill--sm"
                    data-tone="waiting"
                  >
                    {t("Awaiting review", "等待评审")}
                  </span>
                </div>
                <p className="rbp-muted">
                  {t(
                    "Your submission has been received. Feedback will appear here after review.",
                    "答卷已提交。评审完成后，反馈将在此显示。",
                  )}
                </p>
              </div>
            ) : (
              <p className="rbp-muted">
                {t(
                  "Feedback will appear after review.",
                  "完成评审后，反馈将在此显示。",
                )}
              </p>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
