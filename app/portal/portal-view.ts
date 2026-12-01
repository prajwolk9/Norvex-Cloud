import { trialActionState } from "@/lib/candidate-workspace";
import type { Attempt, DashboardResponse, Invitation } from "@/lib/types";

export function trainingState(invitation: Invitation, data: DashboardResponse) {
  const attempts = data.attempts.filter(
    (attempt) =>
      attempt.invitationId === invitation.id &&
      attempt.assessmentId === invitation.trialAssessmentId,
  );
  const action = trialActionState(invitation, attempts);
  const available = action === "start" || action === "retry" || action === "continue_draft";
  return {
    attempts,
    action,
    available,
    canEnter: available && data.user.emailVerified &&
      (invitation.directAssigned || (data.profileComplete && data.basicPassed)),
    draft: attempts.find((attempt) => attempt.status === "draft"),
  };
}

export function attemptDate(attempt: Attempt) {
  return attempt.submittedAt ?? attempt.createdAt;
}

export function dateLabel(date: string, language: "en" | "zh") {
  return new Date(date).toLocaleString(language === "zh" ? "zh-CN" : "en", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
