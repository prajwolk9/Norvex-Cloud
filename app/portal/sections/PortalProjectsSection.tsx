"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { displayContent, skillLabel, statusLabel } from "@/lib/presentation";
import type { Invitation } from "@/lib/types";
import { PORTAL_SECTION_PATH as path, resultPath, trainingPath } from "../portal-contract";
import { trainingState } from "../portal-view";
import { usePortalWorkspace } from "../PortalWorkspaceContext";
import AssessmentEditor from "./AssessmentEditor";
import PortalTrainingMaterials from "./PortalTrainingMaterials";

function TrainingCard({ invitation, selected }: { invitation: Invitation; selected?: boolean }) {
  const { data, language, t, busy, respondInvitation, viewAttempt } = usePortalWorkspace();
  if (!data) return null;

  const { action, attempts, available, canEnter, draft } = trainingState(invitation, data);
  const awaitingResponse = invitation.status === "invited" && invitation.projectStatus !== "closed";
  const canReadMaterials = (
    invitation.status === "accepted" || invitation.status === "needs_improvement" ||
    invitation.status === "qualified" || attempts.length > 0
  );
  const status =
    invitation.projectStatus === "closed" ? t("Project closed", "项目已关闭") :
    invitation.simulationResult && invitation.status === "qualified" ? t("Simulation passed", "模拟培训已通过") :
    invitation.status === "qualified" ? t("Project qualified", "已获项目资格") :
    action === "continue_draft" ? t("Draft saved", "已有草稿") :
    action === "awaiting_review" ? t("Awaiting review", "待评审") :
    action === "start" ? t("Ready to start", "待开始") :
    statusLabel(invitation.status, language);

  return (
    <>
      <article className="rbp-card rbp-training-card">
        <div className="rbp-row">
          <span className="rbp-tag">{status}</span>
          {invitation.directAssigned && <span className="rbp-tag">{t("Direct assignment", "管理员派发")}</span>}
        </div>
        <h3>{displayContent(invitation.projectTitle, language)}</h3>
        {selected && <p>{displayContent(invitation.description, language)}</p>}
        <p className="rbp-muted">{skillLabel(invitation.skill, language)}</p>

        {awaitingResponse && (
          <div className="rbp-row">
            <button type="button" className="rbp-btn rbp-btn-primary" disabled={busy || !data.user.emailVerified}
              onClick={() => void respondInvitation(invitation.id, true)}>
              {t("Accept invitation", "接受邀请")}
            </button>
            <button type="button" className="rbp-btn" disabled={busy || !data.user.emailVerified}
              onClick={() => void respondInvitation(invitation.id, false)}>
              {t("Decline", "拒绝")}
            </button>
          </div>
        )}
        {(available || awaitingResponse) && !data.user.emailVerified && (
          <p className="rbp-muted"><Link href={path.profile}>{t("Verify your email first", "请先验证邮箱")}</Link></p>
        )}
        {available && data.user.emailVerified && !canEnter && (
          <p className="rbp-muted">
            {!data.profileComplete
              ? <Link href={path.profile}>{t("Complete your profile before taking this trial", "请完善档案后再参加项目试标")}</Link>
              : <Link href={path.assessments}>{t("Pass the basic assessment before taking this trial", "请通过基础测评后再参加项目试标")}</Link>}
          </p>
        )}
        {action === "exhausted" && <p className="rbp-muted">{t("No attempts remain. Contact your coordinator for guidance.", "试标次数已用完，请联系协调人员了解后续安排。")}</p>}
        {action === "unavailable" && <p className="rbp-muted">{t("A new attempt is currently unavailable.", "暂无法开始新的作答。")}</p>}
        <div className="rbp-row">
          {!selected && canEnter && draft && (
            <button type="button" className="rbp-btn rbp-btn-primary" disabled={busy} onClick={() => void viewAttempt(draft)}>
              {t("Continue answering", "继续作答")}
            </button>
          )}
          {!selected && (
            <Link className={`rbp-btn${canEnter && !draft ? " rbp-btn-primary" : ""}`} href={trainingPath(invitation.id)}>
              {canReadMaterials ? t("View training materials", "查看培训材料") : t("View invitation", "查看邀请")}
            </Link>
          )}
          {draft && !canEnter && (
            <button type="button" className="rbp-btn" disabled={busy} onClick={() => void viewAttempt(draft)}>
              {t("Open saved draft", "查看已存草稿")}
            </button>
          )}
          {attempts.filter((item) => item.status !== "draft").map((item) => (
            <Link className="rbp-btn rbp-btn-sm" key={item.id} href={resultPath(item.id)}>
              {item.status === "submitted" ? t("View submission", "查看提交记录") : t("View feedback", "查看成绩反馈")}
            </Link>
          ))}
        </div>
      </article>
      {selected && canReadMaterials && (
        <PortalTrainingMaterials
          key={`${data.user.id}:${invitation.id}:${invitation.trialAssessmentId}`}
          invitation={invitation}
          attempts={attempts}
          canEnter={canEnter}
          draft={draft}
          retry={action === "retry"}
        />
      )}
    </>
  );
}

export default function PortalProjectsSection() {
  const search = useSearchParams();
  const requested = search.get("training");
  const showEditor = search.get("editor") === "1";
  const { data, t, attempt, invitationFilter, setInvitationFilter, invitationCounts, filteredInvitations } = usePortalWorkspace();
  if (!data) return null;

  const selected = requested && data.invitations.find((item) => item.id === requested);
  if (showEditor && !requested && attempt?.kind === "trial") return <AssessmentEditor />;

  const active = filteredInvitations.filter((item) =>
    trainingState(item, data).available || (item.status === "invited" && item.projectStatus !== "closed"),
  ).sort((left, right) => Number(!!right.directAssigned) - Number(!!left.directAssigned));
  const history = filteredInvitations.filter((item) => !active.includes(item));

  return (
    <>
      <header className="rbp-page-head">
        <h2>{t("Project Simulation Training", "项目模拟培训")}</h2>
        {requested ? (
          <Link href={path.projects}>{t("Back to training", "返回培训列表")}</Link>
        ) : (
          <p className="rbp-muted">
            {t("Review your assigned training and project invitations here.", "在这里查看已派发的培训和项目邀请。")}
          </p>
        )}
      </header>

      {selected ? <TrainingCard invitation={selected} selected /> : requested ? (
        <p className="rbp-card" role="status">{t("This training is unavailable in your workspace.", "当前账户无法查看这项培训。")}</p>
      ) : (
        <div className="rbp-dashboard-grid">
          <div className="rbp-section-stack">
            {data.invitations.length > 0 && (
              <div className="rbp-tabs" role="group" aria-label={t("Filter invitations", "筛选邀请")}>
                {([
                  ["all", t("All", "全部")],
                  ["invited", t("Pending", "待回应")],
                  ["accepted", t("Accepted", "已接受")],
                  ["needs_improvement", t("Retry", "待重试")],
                  ["qualified", t("Passed", "已通过")],
                  ["declined", t("Declined", "已拒绝")],
                  ["project_closed", t("Project closed", "项目已关闭")],
                ] as const).map(([value, label]) => (
                  <button key={value} type="button" className="rbp-tab" aria-pressed={invitationFilter === value}
                    onClick={() => setInvitationFilter(value)}>
                    {label} ({invitationCounts[value]})
                  </button>
                ))}
              </div>
            )}
            {active.map((item) => <TrainingCard key={item.id} invitation={item} />)}
            {history.length > 0 && <h3 className="rbp-stack-heading">{t("Training history", "历史培训与邀请")}</h3>}
            {history.map((item) => <TrainingCard key={item.id} invitation={item} />)}
            {filteredInvitations.length === 0 && <p className="rbp-card">{data.invitations.length
              ? t("No training or invitations match this filter.", "当前筛选下暂无培训或邀请。")
              : t("No training or invitations have been assigned yet.", "暂无已派发的培训或项目邀请。")}</p>}
          </div>
          <aside className="rbp-card rbp-training-rail">
            <h3>{t("How training works", "培训流程")}</h3>
            <ol className="rbp-progress-list">
              <li>{t("Read the training materials", "阅读培训材料")}</li>
              <li>{t("Complete and submit your answers", "完成作答并提交")}</li>
              <li><Link href={path.results}>{t("Check results and feedback", "查看成绩反馈")}</Link></li>
            </ol>
            <p className="rbp-muted">{t("Direct assignments are available after you verify your email.", "邮箱验证后即可参加管理员直接派发的培训。")}</p>
          </aside>
        </div>
      )}
    </>
  );
}
