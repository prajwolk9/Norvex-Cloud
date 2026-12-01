import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterOpportunities,
  getSkillQualificationStatus,
  filterApplicants,
  escapeCsvCell,
  generateApplicantsCsv,
  type RecruitmentPerson,
} from '../lib/recruitment-filter';
import type { Opportunity, OpportunityApplication, Qualification } from '../lib/types';

test('filterOpportunities: handles empty inputs, keyword search, status filtering, and combinations', () => {
  assert.deepEqual(filterOpportunities(null), []);
  assert.deepEqual(filterOpportunities(undefined), []);
  assert.deepEqual(filterOpportunities([]), []);

  const jobs: Opportunity[] = [
    {
      id: 'job-1',
      title: 'Senior Python Annotator',
      summary: 'Data cleaning and annotation for NLP',
      description: 'Review machine learning datasets with high precision.',
      requirements: '3+ years Python experience and linguistic background.',
      skill: 'python',
      location: 'Remote, Global',
      languages: 'English, Nepali',
      commitment: '20 hrs/week',
      compensation: '$30/hr',
      status: 'open',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'job-2',
      title: 'Bilingual Translator',
      summary: 'Translate legal and technical texts',
      description: 'English to Chinese localization and translation.',
      requirements: 'Native fluency in Mandarin and English.',
      skill: 'translation',
      location: 'Beijing, China',
      languages: 'English, Chinese',
      commitment: 'Full-time',
      compensation: 'Monthly stipend',
      status: 'draft',
      createdAt: '2026-01-02T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    },
    {
      id: 'job-3',
      title: 'Data Quality Reviewer',
      summary: 'Audit completed text classifications',
      description: 'Perform spot checks on crowd-annotated data.',
      requirements: 'Attention to detail and text-classification qualification.',
      skill: 'text-classification',
      location: 'Remote',
      languages: 'English',
      commitment: 'Flexible',
      compensation: 'Per task',
      status: 'closed',
      createdAt: '2026-01-03T00:00:00.000Z',
      updatedAt: '2026-01-03T00:00:00.000Z',
    },
  ];

  // No filter or status='all' returns all
  assert.equal(filterOpportunities(jobs).length, 3);
  assert.equal(filterOpportunities(jobs, { status: 'all' }).length, 3);

  // Status filters
  const openJobs = filterOpportunities(jobs, { status: 'open' });
  assert.equal(openJobs.length, 1);
  assert.equal(openJobs[0].id, 'job-1');

  const draftJobs = filterOpportunities(jobs, { status: 'draft' });
  assert.equal(draftJobs.length, 1);
  assert.equal(draftJobs[0].id, 'job-2');

  const closedJobs = filterOpportunities(jobs, { status: 'closed' });
  assert.equal(closedJobs.length, 1);
  assert.equal(closedJobs[0].id, 'job-3');

  // Search by title (case-insensitive)
  const pythonSearch = filterOpportunities(jobs, { search: 'python' });
  assert.equal(pythonSearch.length, 1);
  assert.equal(pythonSearch[0].id, 'job-1');

  // Search by languages
  const chineseSearch = filterOpportunities(jobs, { search: 'chinese' });
  assert.equal(chineseSearch.length, 1);
  assert.equal(chineseSearch[0].id, 'job-2');

  // Search by requirements
  const fluencySearch = filterOpportunities(jobs, { search: 'fluency' });
  assert.equal(fluencySearch.length, 1);
  assert.equal(fluencySearch[0].id, 'job-2');

  // Combined search and status
  const openPython = filterOpportunities(jobs, { search: 'annotator', status: 'open' });
  assert.equal(openPython.length, 1);
  assert.equal(openPython[0].id, 'job-1');

  const draftPython = filterOpportunities(jobs, { search: 'annotator', status: 'draft' });
  assert.equal(draftPython.length, 0);

  // No match
  const noMatch = filterOpportunities(jobs, { search: 'quantum-computing' });
  assert.equal(noMatch.length, 0);
});

test('getSkillQualificationStatus: evaluates candidate qualification for specified skill', () => {
  assert.equal(getSkillQualificationStatus(null, 'python'), 'unassessed');
  assert.equal(getSkillQualificationStatus(undefined, 'python'), 'unassessed');
  assert.equal(getSkillQualificationStatus({ id: 'u1', name: 'A', email: 'a@test.com' }, ''), 'unassessed');

  const candidate: RecruitmentPerson = {
    id: 'cand-1',
    name: 'Li Na',
    email: 'lina@example.test',
    role: 'candidate',
    qualifications: [
      { skill: 'python', status: 'qualified', score: 95, assessmentId: 'a1', attemptId: 'att1', updatedAt: '2026-01-01' },
      { skill: 'text-classification', status: 'needs_improvement', score: 60, assessmentId: 'a2', attemptId: 'att2', updatedAt: '2026-01-01' },
    ],
  };

  assert.equal(getSkillQualificationStatus(candidate, 'python'), 'qualified');
  assert.equal(getSkillQualificationStatus(candidate, 'text-classification'), 'needs_improvement');
  assert.equal(getSkillQualificationStatus(candidate, 'translation'), 'unassessed');
});

test('filterApplicants: filters applicants by search, skill qualification, and handles nulls', () => {
  const people: RecruitmentPerson[] = [
    {
      id: 'user-1',
      name: 'Alice Wang',
      email: 'alice@example.test',
      role: 'candidate',
      qualifications: [
        { skill: 'python', status: 'qualified', score: 92, assessmentId: 'a1', attemptId: 'att1', updatedAt: '2026-01-01' },
      ],
    },
    {
      id: 'user-2',
      name: 'Bob Chen',
      email: 'bob@corp.test',
      role: 'candidate',
      qualifications: [
        { skill: 'python', status: 'needs_improvement', score: 55, assessmentId: 'a1', attemptId: 'att2', updatedAt: '2026-01-01' },
      ],
    },
    {
      id: 'user-3',
      name: 'Charlie Zhang',
      email: 'charlie@example.test',
      role: 'candidate',
      qualifications: [
        { skill: 'translation', status: 'qualified', score: 88, assessmentId: 'a3', attemptId: 'att3', updatedAt: '2026-01-01' },
      ],
    },
  ];

  const apps: OpportunityApplication[] = [
    { id: 'app-1', userId: 'user-1', opportunityId: 'opp-1', createdAt: '2026-02-01T10:00:00.000Z' },
    { id: 'app-2', userId: 'user-2', opportunityId: 'opp-1', createdAt: '2026-02-02T11:00:00.000Z' },
    { id: 'app-3', userId: 'user-3', opportunityId: 'opp-1', createdAt: '2026-02-03T12:00:00.000Z' },
    { id: 'app-4', userId: 'missing-user', opportunityId: 'opp-1', createdAt: '2026-02-04T13:00:00.000Z' },
  ];

  // Base list without filters
  const all = filterApplicants(apps, people, 'python');
  assert.equal(all.length, 4);

  // Check resolved qualifications for python
  const qualStatuses = all.map(x => ({ id: x.application.id, status: x.qualificationStatus }));
  assert.deepEqual(qualStatuses, [
    { id: 'app-1', status: 'qualified' },
    { id: 'app-2', status: 'needs_improvement' },
    { id: 'app-3', status: 'unassessed' },
    { id: 'app-4', status: 'unassessed' },
  ]);

  // Filter by qualification = 'qualified'
  const qualifiedOnly = filterApplicants(apps, people, 'python', { qualification: 'qualified' });
  assert.equal(qualifiedOnly.length, 1);
  assert.equal(qualifiedOnly[0].application.id, 'app-1');
  assert.equal(qualifiedOnly[0].person?.name, 'Alice Wang');

  // Filter by qualification = 'needs_improvement'
  const needsImpOnly = filterApplicants(apps, people, 'python', { qualification: 'needs_improvement' });
  assert.equal(needsImpOnly.length, 1);
  assert.equal(needsImpOnly[0].application.id, 'app-2');

  // Filter by qualification = 'unassessed'
  const unassessedOnly = filterApplicants(apps, people, 'python', { qualification: 'unassessed' });
  assert.equal(unassessedOnly.length, 2);
  assert.equal(unassessedOnly[0].application.id, 'app-3');
  assert.equal(unassessedOnly[1].application.id, 'app-4');

  // Filter by search name
  const searchAlice = filterApplicants(apps, people, 'python', { search: 'alice' });
  assert.equal(searchAlice.length, 1);
  assert.equal(searchAlice[0].person?.name, 'Alice Wang');

  // Filter by search email
  const searchCorp = filterApplicants(apps, people, 'python', { search: 'corp.test' });
  assert.equal(searchCorp.length, 1);
  assert.equal(searchCorp[0].person?.name, 'Bob Chen');

  // Combined search and qualification filter
  const combined = filterApplicants(apps, people, 'python', { search: 'example.test', qualification: 'qualified' });
  assert.equal(combined.length, 1);
  assert.equal(combined[0].application.id, 'app-1');

  // Search that does not match missing user
  const searchNone = filterApplicants(apps, people, 'python', { search: 'nobody' });
  assert.equal(searchNone.length, 0);

  // Empty arrays
  assert.deepEqual(filterApplicants(null, people, 'python'), []);
  assert.deepEqual(filterApplicants([], people, 'python'), []);
});

test('escapeCsvCell: standard CSV escaping and defense against formula injection', () => {
  // Safe basic cells
  assert.equal(escapeCsvCell('Alice'), '"Alice"');
  assert.equal(escapeCsvCell(''), '""');
  assert.equal(escapeCsvCell(null), '""');
  assert.equal(escapeCsvCell(undefined), '""');

  // Quotes and commas
  assert.equal(escapeCsvCell('Doe, Jane'), '"Doe, Jane"');
  assert.equal(escapeCsvCell('Jane "Ace" Doe'), '"Jane ""Ace"" Doe"');
  assert.equal(escapeCsvCell('Line1\r\nLine2'), '"Line1\r\nLine2"');

  // Formula injection attempts with =, +, -, @
  assert.equal(escapeCsvCell('=1+1'), '"\'=1+1"');
  assert.equal(escapeCsvCell('=SUM(A1:B10)'), '"\'=SUM(A1:B10)"');
  assert.equal(escapeCsvCell('+4471234567'), '"\'+4471234567"');
  assert.equal(escapeCsvCell('-150.00'), '"\'-150.00"');
  assert.equal(escapeCsvCell('@admin'), '"\'@admin"');

  // Leading whitespace / BOM evasion
  assert.equal(escapeCsvCell('   =cmd|\' /C calc\'!A0'), '"\'   =cmd|\' /C calc\'!A0"');
  assert.equal(escapeCsvCell('\t=calc'), '"\'\t=calc"');
  assert.equal(escapeCsvCell('\r=calc'), '"\'\r=calc"');
  assert.equal(escapeCsvCell('\n=calc'), '"\'\n=calc"');
  assert.equal(escapeCsvCell('\uFEFF=cmd'), '"\'\uFEFF=cmd"');

  // Pipe command execution
  assert.equal(escapeCsvCell('|calc'), '"\'|calc"');
  assert.equal(escapeCsvCell('%COMSPEC%'), '"\'%COMSPEC%"');
});

test('generateApplicantsCsv: outputs RFC-4180 CSV with exact 5 columns and no sensitive fields', () => {
  const people: RecruitmentPerson[] = [
    {
      id: 'u-safe',
      name: 'Grace Hopper',
      email: 'grace@navy.mil',
      role: 'candidate',
      emailVerified: true,
      profile: {
        country: 'US',
        city: 'New York',
        languages: 'English',
        timezone: 'EST',
        device: 'Laptop',
        experience: 'Compiler design',
        availability: 'Full',
        consent: true,
      },
      qualifications: [{ skill: 'compiler', status: 'qualified', score: 100, assessmentId: 'a1', attemptId: 'att1', updatedAt: '2026-01-01' }],
    },
    {
      id: 'u-malicious',
      name: '=cmd|\' /C calc\'!A0',
      email: '+123456@evil.test',
      role: 'candidate',
      qualifications: [{ skill: 'compiler', status: 'needs_improvement', score: 40, assessmentId: 'a1', attemptId: 'att2', updatedAt: '2026-01-01' }],
    },
    {
      id: 'u-unassessed',
      name: 'Alan Turing',
      email: 'alan@bletchley.uk',
      role: 'candidate',
      qualifications: [],
    },
  ];

  const apps: OpportunityApplication[] = [
    { id: 'app-1', userId: 'u-safe', opportunityId: 'opp-c', createdAt: '2026-03-01T08:30:00.000Z' },
    { id: 'app-2', userId: 'u-malicious', opportunityId: 'opp-c', createdAt: '2026-03-02T09:00:00.000Z' },
    { id: 'app-3', userId: 'u-unassessed', opportunityId: 'opp-c', createdAt: '2026-03-03T10:00:00.000Z' },
  ];

  // 1. English CSV
  const itemsEn = filterApplicants(apps, people, 'compiler');
  const csvEn = generateApplicantsCsv(itemsEn, 'Lead Compiler Architect', { locale: 'en' });

  // Has BOM
  assert.equal(csvEn.charCodeAt(0), 0xfeff);

  const cleanEn = csvEn.slice(1);
  const linesEn = cleanEn.split('\r\n');
  assert.equal(linesEn.length, 4); // header + 3 rows

  // Verify headers
  assert.equal(linesEn[0], '"Name","Email","Position","Qualification","Application Date"');

  // Verify safe row
  assert.equal(linesEn[1], '"Grace Hopper","grace@navy.mil","Lead Compiler Architect","Qualified","2026-03-01"');

  // Verify malicious row is properly neutralized with leading single quote inside quotes
  assert.equal(linesEn[2], '"\'=cmd|\' /C calc\'!A0","\'+123456@evil.test","Lead Compiler Architect","Needs improvement","2026-03-02"');

  // Verify unassessed row
  assert.equal(linesEn[3], '"Alan Turing","alan@bletchley.uk","Lead Compiler Architect","No qualification record","2026-03-03"');

  // 2. Chinese CSV
  const csvZh = generateApplicantsCsv(itemsEn, '首席编译架构师', { locale: 'zh' });
  const linesZh = csvZh.slice(1).split('\r\n');
  assert.equal(linesZh[0], '"姓名","邮箱","职位","技能资格","报名日期"');
  assert.equal(linesZh[1], '"Grace Hopper","grace@navy.mil","首席编译架构师","已具备","2026-03-01"');
  assert.equal(linesZh[2], '"\'=cmd|\' /C calc\'!A0","\'+123456@evil.test","首席编译架构师","需提升","2026-03-02"');
  assert.equal(linesZh[3], '"Alan Turing","alan@bletchley.uk","首席编译架构师","无资质记录","2026-03-03"');

  // 3. Ensure no unauthorized fields are leaked
  for (const forbidden of ['Laptop', 'New York', 'Compiler design', 'password', 'role', 'u-safe', 'opp-c']) {
    assert.ok(!csvEn.includes(forbidden), `Forbidden field or ID leaked: ${forbidden}`);
    assert.ok(!csvZh.includes(forbidden), `Forbidden field or ID leaked: ${forbidden}`);
  }

  // 4. Verify only matching applicants are exported
  const filteredOnlyGrace = filterApplicants(apps, people, 'compiler', { search: 'Grace' });
  const csvFiltered = generateApplicantsCsv(filteredOnlyGrace, 'Compiler Architect', { locale: 'en' });
  const linesFiltered = csvFiltered.slice(1).split('\r\n');
  assert.equal(linesFiltered.length, 2); // header + 1 row
  assert.ok(linesFiltered[1].includes('Grace Hopper'));
  assert.ok(!csvFiltered.includes('Alan Turing'));
});
