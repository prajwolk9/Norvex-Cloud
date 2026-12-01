import type { Attempt, Invitation } from "./types";

export type AttemptStatusFilter = "all" | Attempt["status"];
export type InvitationStatusFilter =
  | "all"
  | Invitation["status"]
  | "project_closed";

export type TrialAction =
  | "none"
  | "closed"
  | "awaiting_review"
  | "passed"
  | "exhausted"
  | "unavailable"
  | "continue_draft"
  | "retry"
  | "start";

type TrialAttempt = Pick<Attempt, "status" | "passed">;
type TrialInvitation = Pick<
  Invitation,
  "status" | "projectStatus" | "trialMaxAttempts" | "trialPublished"
>;

/** Prevent overlapping portal writes before React re-renders `busy`. */
export function beginExclusiveAction(lock: { current: boolean }): boolean {
  if (lock.current) return false;
  lock.current = true;
  return true;
}

export function endExclusiveAction(lock: { current: boolean }): void {
  lock.current = false;
}

export function filterAttemptsByStatus<T extends Pick<Attempt, "status">>(
  attempts: T[],
  filter: AttemptStatusFilter
): T[] {
  if (filter === "all") return attempts.slice();
  return attempts.filter((item) => item.status === filter);
}

export function filterInvitationsByStatus<
  T extends Pick<Invitation, "status" | "projectStatus">,
>(invitations: T[], filter: InvitationStatusFilter): T[] {
  if (filter === "all") return invitations.slice();
  if (filter === "project_closed")
    return invitations.filter((item) => item.projectStatus === "closed");
  return invitations.filter((item) => item.status === filter);
}

/**
 * Derive the candidate-facing trial CTA from invitation + attempt rows.
 * Does not change eligibility rules — only labels/branching for existing API state.
 */
export function trialActionState(
  invitation: TrialInvitation,
  trials: TrialAttempt[]
): TrialAction {
  if (
    invitation.status !== "accepted" &&
    invitation.status !== "needs_improvement"
  )
    return "none";
  if (invitation.projectStatus === "closed") return "closed";

  const trialDraft = trials.some((item) => item.status === "draft");
  const trialSubmitted = trials.some((item) => item.status === "submitted");
  const trialPassed = trials.some(
    (item) => item.status === "graded" && item.passed === true
  );
  const trialFailed = trials.some(
    (item) => item.status === "graded" && item.passed === false
  );
  const trialExhausted =
    !trialDraft &&
    !trialSubmitted &&
    !trialPassed &&
    invitation.trialMaxAttempts !== undefined &&
    trials.length >= invitation.trialMaxAttempts;
  const trialUnavailable =
    !trialDraft && invitation.trialPublished === false;

  if (trialSubmitted) return "awaiting_review";
  if (trialPassed) return "passed";
  if (trialExhausted) return "exhausted";
  if (trialUnavailable) return "unavailable";
  if (trialDraft) return "continue_draft";
  if (invitation.status === "needs_improvement" || trialFailed) return "retry";
  return "start";
}

export function countAttemptsByStatus(
  attempts: Pick<Attempt, "status">[]
): Record<AttemptStatusFilter, number> {
  return {
    all: attempts.length,
    draft: attempts.filter((item) => item.status === "draft").length,
    submitted: attempts.filter((item) => item.status === "submitted").length,
    graded: attempts.filter((item) => item.status === "graded").length,
  };
}

export function countInvitationsByStatus(
  invitations: Pick<Invitation, "status" | "projectStatus">[]
): Record<InvitationStatusFilter, number> {
  return {
    all: invitations.length,
    invited: invitations.filter((item) => item.status === "invited").length,
    accepted: invitations.filter((item) => item.status === "accepted").length,
    declined: invitations.filter((item) => item.status === "declined").length,
    qualified: invitations.filter((item) => item.status === "qualified")
      .length,
    needs_improvement: invitations.filter(
      (item) => item.status === "needs_improvement"
    ).length,
    project_closed: invitations.filter(
      (item) => item.projectStatus === "closed"
    ).length,
  };
}
