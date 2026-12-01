import test from "node:test";
import assert from "node:assert/strict";
import {
  beginExclusiveAction,
  countAttemptsByStatus,
  countInvitationsByStatus,
  endExclusiveAction,
  filterAttemptsByStatus,
  filterInvitationsByStatus,
  trialActionState,
} from "../lib/candidate-workspace";
import type { Attempt, Invitation } from "../lib/types";

const attempt = (
  o: Partial<Pick<Attempt, "id" | "status" | "passed">> & { id: string }
): Pick<Attempt, "id" | "status" | "passed"> => ({
  status: "draft",
  passed: null,
  ...o,
});

const invitation = (
  o: Partial<
    Pick<
      Invitation,
      "status" | "projectStatus" | "trialMaxAttempts" | "trialPublished"
    >
  > = {}
): Pick<
  Invitation,
  "status" | "projectStatus" | "trialMaxAttempts" | "trialPublished"
> => ({
  status: "accepted",
  projectStatus: "open",
  trialMaxAttempts: 2,
  trialPublished: true,
  ...o,
});

test("exclusive action lock rejects overlapping starts until released", () => {
  const lock = { current: false };
  assert.equal(beginExclusiveAction(lock), true);
  assert.equal(beginExclusiveAction(lock), false);
  endExclusiveAction(lock);
  assert.equal(beginExclusiveAction(lock), true);
  endExclusiveAction(lock);
});

test("filterAttemptsByStatus returns copies and matches status", () => {
  const rows = [
    attempt({ id: "1", status: "draft" }),
    attempt({ id: "2", status: "submitted" }),
    attempt({ id: "3", status: "graded", passed: false }),
  ];
  const all = filterAttemptsByStatus(rows, "all");
  assert.deepEqual(
    all.map((r) => r.id),
    ["1", "2", "3"]
  );
  assert.notEqual(all, rows);
  assert.deepEqual(
    filterAttemptsByStatus(rows, "draft").map((r) => r.id),
    ["1"]
  );
  assert.deepEqual(
    filterAttemptsByStatus(rows, "graded").map((r) => r.id),
    ["3"]
  );
  assert.deepEqual(countAttemptsByStatus(rows), {
    all: 3,
    draft: 1,
    submitted: 1,
    graded: 1,
  });
});

test("filterInvitationsByStatus supports project_closed without changing status rules", () => {
  const rows = [
    invitation({ status: "invited", projectStatus: "open" }),
    invitation({ status: "accepted", projectStatus: "closed" }),
    invitation({ status: "qualified", projectStatus: "open" }),
    invitation({ status: "needs_improvement", projectStatus: "open" }),
  ];
  assert.equal(filterInvitationsByStatus(rows, "all").length, 4);
  assert.equal(filterInvitationsByStatus(rows, "invited").length, 1);
  assert.equal(filterInvitationsByStatus(rows, "project_closed").length, 1);
  assert.equal(filterInvitationsByStatus(rows, "qualified")[0].status, "qualified");
  assert.deepEqual(countInvitationsByStatus(rows).project_closed, 1);
});

test("trialActionState prefers review/pass/exhausted over start labels", () => {
  assert.equal(trialActionState(invitation({ status: "invited" }), []), "none");
  assert.equal(
    trialActionState(invitation({ projectStatus: "closed" }), []),
    "closed"
  );
  assert.equal(
    trialActionState(invitation(), [attempt({ id: "s", status: "submitted" })]),
    "awaiting_review"
  );
  assert.equal(
    trialActionState(invitation(), [
      attempt({ id: "p", status: "graded", passed: true }),
    ]),
    "passed"
  );
  assert.equal(
    trialActionState(invitation({ trialMaxAttempts: 1 }), [
      attempt({ id: "f", status: "graded", passed: false }),
    ]),
    "exhausted"
  );
  assert.equal(
    trialActionState(invitation({ trialPublished: false }), []),
    "unavailable"
  );
  assert.equal(
    trialActionState(invitation(), [attempt({ id: "d", status: "draft" })]),
    "continue_draft"
  );
});

test("trialActionState shows retry after a graded failure when attempts remain", () => {
  assert.equal(
    trialActionState(invitation({ status: "needs_improvement" }), [
      attempt({ id: "f", status: "graded", passed: false }),
    ]),
    "retry"
  );
  // Defensive: graded fail with invitation still accepted should not say "start".
  assert.equal(
    trialActionState(invitation({ status: "accepted" }), [
      attempt({ id: "f", status: "graded", passed: false }),
    ]),
    "retry"
  );
  assert.equal(trialActionState(invitation({ status: "accepted" }), []), "start");
});
