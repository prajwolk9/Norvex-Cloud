import type { Attempt } from '../types';

// Server-side projection for candidate-facing responses. The persisted record
// and admin/reviewer views keep reviewerId for assignments and audit history;
// the assigned reviewer identifier stays in staff views.
export function participantAttempt(a: Attempt): Attempt {
  const { reviewerId: _reviewerId, ...participant } = a;
  return participant;
}
