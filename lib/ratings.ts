// Shared (client + server) types and helpers for contributor project ratings.

export const RATING_CRITERIA = ['quality', 'accuracy', 'reliability', 'communication'] as const;
export type RatingCriterion = (typeof RATING_CRITERIA)[number];

export interface ProjectRating {
  id: string;
  userId: string;
  opportunityId: string;
  quality: number;
  accuracy: number;
  reliability: number;
  communication: number;
  note: string;
  ratedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface PerformanceSummary {
  userId: string;
  projects: number;
  overall: number;
  quality: number;
  accuracy: number;
  reliability: number;
  communication: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function isValidScore(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5;
}

/** Overall score of one rating: the mean of the four criteria, 2 decimals. */
export function overallScore(r: Pick<ProjectRating, RatingCriterion>): number {
  return round2(RATING_CRITERIA.reduce((sum, key) => sum + r[key], 0) / RATING_CRITERIA.length);
}

/** Per-contributor averages across every project they were rated on. */
export function summarizeRatings(ratings: readonly ProjectRating[] | null | undefined): Record<string, PerformanceSummary> {
  const groups = new Map<string, ProjectRating[]>();
  for (const r of ratings ?? []) {
    const list = groups.get(r.userId);
    if (list) list.push(r); else groups.set(r.userId, [r]);
  }
  const out: Record<string, PerformanceSummary> = {};
  for (const [userId, list] of groups) {
    const avg = (key: RatingCriterion) => round2(list.reduce((s, r) => s + r[key], 0) / list.length);
    out[userId] = {
      userId,
      projects: list.length,
      overall: round2(list.reduce((s, r) => s + overallScore(r), 0) / list.length),
      quality: avg('quality'),
      accuracy: avg('accuracy'),
      reliability: avg('reliability'),
      communication: avg('communication'),
    };
  }
  return out;
}

/** Average overall score of all ratings given on one project (null when none). */
export function projectAverage(ratings: readonly ProjectRating[], opportunityId: string): { count: number; overall: number } | null {
  const list = ratings.filter(r => r.opportunityId === opportunityId);
  if (list.length === 0) return null;
  return { count: list.length, overall: round2(list.reduce((s, r) => s + overallScore(r), 0) / list.length) };
}

export type MinRatingFilter = 'any' | '3' | '4' | '4.5' | 'unrated';

/** Keep people whose cross-project overall average meets the chosen threshold. */
export function matchesMinRating(summary: PerformanceSummary | undefined, filter: MinRatingFilter): boolean {
  if (filter === 'any') return true;
  if (filter === 'unrated') return !summary;
  return !!summary && summary.overall >= Number(filter);
}