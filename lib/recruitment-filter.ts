import type { Opportunity, OpportunityApplication, Profile, Qualification } from './types';

export type PositionStatusFilter = 'all' | 'draft' | 'open' | 'closed';

export interface OpportunityFilters {
  search?: string;
  status?: PositionStatusFilter;
}

export type QualificationFilter = 'all' | 'qualified' | 'needs_improvement' | 'unassessed';

export interface ApplicantFilters {
  search?: string;
  qualification?: QualificationFilter;
}

export type RecruitmentPerson = {
  id: string;
  name: string;
  email: string;
  role?: string;
  emailVerified?: boolean;
  profile?: Profile | null;
  qualifications?: Qualification[];
};

export interface EnrichedApplicant<
  A extends { id: string; userId: string; opportunityId: string; createdAt: string } = OpportunityApplication,
  P extends RecruitmentPerson = RecruitmentPerson
> {
  application: A;
  person?: P | null;
  qualification?: Qualification | null;
  qualificationStatus: 'qualified' | 'needs_improvement' | 'unassessed';
}

/**
 * Filter opportunities by search query and publication status.
 */
export function filterOpportunities(
  jobs: Opportunity[] | null | undefined,
  filters?: OpportunityFilters
): Opportunity[] {
  if (!Array.isArray(jobs)) return [];
  const search = filters?.search?.trim().toLowerCase();
  const status = filters?.status && filters.status !== 'all' ? filters.status : undefined;

  return jobs.filter(job => {
    if (!job) return false;
    if (status && job.status !== status) return false;
    if (search) {
      const match = [
        job.title,
        job.summary,
        job.description,
        job.requirements,
        job.skill,
        job.location,
        job.languages,
      ].some(field => typeof field === 'string' && field.toLowerCase().includes(search));
      if (!match) return false;
    }
    return true;
  });
}

/**
 * Determine a candidate's qualification status for a given skill.
 */
export function getSkillQualificationStatus(
  person: RecruitmentPerson | null | undefined,
  skill: string
): 'qualified' | 'needs_improvement' | 'unassessed' {
  if (!person || !Array.isArray(person.qualifications) || !skill) return 'unassessed';
  const qual = person.qualifications.find(q => q && q.skill === skill);
  if (!qual) return 'unassessed';
  if (qual.status === 'qualified') return 'qualified';
  if (qual.status === 'needs_improvement') return 'needs_improvement';
  return 'unassessed';
}

/**
 * Filter and enrich applicants for a specific position based on name/email search
 * and qualification status for the position's skill.
 */
export function filterApplicants<
  A extends { id: string; userId: string; opportunityId: string; createdAt: string },
  P extends RecruitmentPerson
>(
  applications: A[] | null | undefined,
  people: P[] | null | undefined,
  skill: string,
  filters?: ApplicantFilters
): EnrichedApplicant<A, P>[] {
  if (!Array.isArray(applications)) return [];
  const peopleMap = new Map<string, P>();
  if (Array.isArray(people)) {
    for (const p of people) {
      if (p && p.id) peopleMap.set(p.id, p);
    }
  }

  const search = filters?.search?.trim().toLowerCase();
  const qualFilter = filters?.qualification && filters.qualification !== 'all' ? filters.qualification : undefined;

  const result: EnrichedApplicant<A, P>[] = [];

  for (const app of applications) {
    if (!app) continue;
    const person = peopleMap.get(app.userId) || null;
    const qualification = person?.qualifications?.find(q => q && q.skill === skill) || null;
    const qualificationStatus: 'qualified' | 'needs_improvement' | 'unassessed' =
      qualification?.status === 'qualified'
        ? 'qualified'
        : qualification?.status === 'needs_improvement'
        ? 'needs_improvement'
        : 'unassessed';

    if (qualFilter && qualificationStatus !== qualFilter) {
      continue;
    }

    if (search) {
      const name = person?.name?.toLowerCase() || '';
      const email = person?.email?.toLowerCase() || '';
      if (!name.includes(search) && !email.includes(search)) {
        continue;
      }
    }

    result.push({
      application: app,
      person,
      qualification,
      qualificationStatus,
    });
  }

  return result;
}

/**
 * Properly escape a CSV cell and prevent CSV / spreadsheet formula injection (CWE-1236).
 * Handles quotes, commas, newlines, and prepends single quote to cells beginning with
 * '=', '+', '-', '@', control chars (tab, CR, LF), pipe, or '%' (after stripping leading BOM and whitespace).
 */
export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const prefix = raw.replace(/^[\uFEFF\s]+/, '');
  const dangerous = /^[\t\r\n]/.test(raw) || /^[=+\-@\t\r\n|%]/.test(prefix);
  const safeText = dangerous ? `'${raw}` : raw;
  return `"${safeText.replace(/"/g, '""')}"`;
}

export interface GenerateApplicantsCsvOptions {
  locale?: 'en' | 'zh';
}

/**
 * Generate RFC-4180 compliant CSV string for matching applicants.
 * Includes only: Name, Email, Position, Skill qualification, Application date.
 * No unauthorized sensitive data (passwords, addresses, device info, audit IDs, etc.) included.
 */
export function generateApplicantsCsv(
  items: EnrichedApplicant[],
  positionTitle: string,
  options?: GenerateApplicantsCsvOptions
): string {
  const zh = options?.locale === 'zh';
  const headers = zh
    ? ['姓名', '邮箱', '职位', '技能资格', '报名日期']
    : ['Name', 'Email', 'Position', 'Qualification', 'Application Date'];

  const rows = items.map(item => {
    const name = item.person?.name || (zh ? '账户暂不可用' : 'Account unavailable');
    const email = item.person?.email || '';
    const position = positionTitle || '';

    let qualText = '';
    if (item.qualificationStatus === 'qualified') {
      qualText = zh ? '已具备' : 'Qualified';
    } else if (item.qualificationStatus === 'needs_improvement') {
      qualText = zh ? '需提升' : 'Needs improvement';
    } else {
      qualText = zh ? '无资质记录' : 'No qualification record';
    }

    let dateText = '';
    if (item.application?.createdAt) {
      const d = new Date(item.application.createdAt);
      dateText = isNaN(d.getTime()) ? item.application.createdAt : d.toISOString().slice(0, 10);
    }

    return [name, email, position, qualText, dateText];
  });

  const lines = [headers, ...rows];
  const csvBody = lines.map(line => line.map(escapeCsvCell).join(',')).join('\r\n');
  return '\uFEFF' + csvBody;
}
