import type { Attempt, Question, User } from '../types';
import type { M034ReviewComment } from '../m034/review-comments';

export function canReview(user: Pick<User, 'role'>): boolean {
  return user.role === 'qa' || user.role === 'admin' || user.role === 'manager';
}

// Queries using this predicate must alias the attempts table as "a".
export const submittedReviewScope = "json_extract(a.data, '$.status') IN ('submitted', 'graded')";

export function qaReviewComments(comments: M034ReviewComment[]): M034ReviewComment[] {
  return comments.map(({ id, text, createdAt, section, segmentId, fieldId }) => ({
    id, text, createdAt, section, segmentId, fieldId, reviewerName: 'Reviewer',
  }));
}

/** Keep the answer binding used by the M034 frame and omit the annotator's identity. */
export function qaAttempt(attempt: Attempt, questions: Question[], reviewerId: string): Attempt {
  const answers: Record<string, string> = {};
  for (const question of questions) {
    const raw = attempt.answers?.[question.id];
    if (typeof raw !== 'string') continue;
    if (question.type !== 'm034') {
      answers[question.id] = raw;
      continue;
    }
    try {
      const answer = JSON.parse(raw);
      if (!answer || typeof answer !== 'object' || Array.isArray(answer)) continue;
      delete answer.persona;
      answers[question.id] = JSON.stringify(answer);
    } catch {
      // A malformed legacy M034 answer has no reviewable projection.
    }
  }
  const isAssigned = attempt.reviewerId === reviewerId && attempt.userId !== reviewerId;
  return {
    id: attempt.id, assessmentId: attempt.assessmentId, assessmentTitle: attempt.assessmentTitle,
    kind: attempt.kind, skill: attempt.skill, status: attempt.status, answers,
    score: attempt.score, passed: attempt.passed, feedback: attempt.feedback, createdAt: attempt.createdAt,
    submittedAt: attempt.submittedAt, reviewerId: isAssigned ? reviewerId : undefined, files: attempt.files, revision: attempt.revision,
    scores: attempt.scores,
    m034Comments: attempt.m034Comments && qaReviewComments(attempt.m034Comments),
  };
}
