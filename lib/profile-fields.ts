import type { Profile, ProfileLanguage, ProfileWorkExperience, WorkPreferences } from './types';
import {
  LANGUAGE_OPTIONS, LANGUAGE_DIMENSIONS, LANGUAGE_LEVELS, ENGAGEMENT_OPTIONS,
  DAY_OPTIONS, TIME_OPTIONS, START_OPTIONS, DURATION_OPTIONS, LOCATION_OPTIONS,
  languageSummary,
} from './profile-catalog';

/**
 * Pure, dependency-free validation and merge for the optional profile
 * extension fields (V2 adaptation). This module never touches the database,
 * never grants qualifications or roles, and never changes the original
 * `complete()` account-completeness gate.
 *
 * Merge semantics (see CONTRACT.md):
 * - A field entirely omitted from a PATCH body preserves the previously
 *   stored value ("old client" behavior).
 * - A field explicitly provided as an empty value ("" for scalars, {} for
 *   education, [] for skills, or null) clears the stored value.
 * - `education` is replaced as a whole: when provided, only the sub-fields
 *   present in that object are kept; omitted sub-fields are cleared.
 * - Numeric fields are stored exactly as the submitted strings and validated
 *   against a strict canonical-decimal grammar (no sign, no exponent, no
 *   partial forms, no trailing garbage), so parseFloat-style truncation is
 *   never used.
 */

export class ProfileFieldError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProfileFieldError';
  }
}

export interface ProfileExtensions {
  currentStatus?: Profile['currentStatus'];
  education?: Profile['education'];
  selfDeclaredSkills?: Profile['selfDeclaredSkills'];
  languageProficiency?: Profile['languageProficiency'];
  weeklyHours?: Profile['weeklyHours'];
  languageSkills?: Profile['languageSkills'];
  highlights?: Profile['highlights'];
  experienceStatus?: Profile['experienceStatus'];
  workExperience?: Profile['workExperience'];
  workPreferences?: Profile['workPreferences'];
}

type CurrentStatus = NonNullable<Profile['currentStatus']>;
type EducationLevel = 'secondary' | 'diploma' | 'bachelor' | 'master' | 'doctorate' | 'other';
type ScoreScale = '100' | '4' | '5' | 'other';

const CURRENT_STATUS: ReadonlySet<string> = new Set(['student', 'graduate', 'employed', 'other']);
const EDUCATION_LEVELS: ReadonlySet<string> = new Set(['secondary', 'diploma', 'bachelor', 'master', 'doctorate', 'other']);
const SCORE_SCALES: ReadonlySet<string> = new Set(['100', '4', '5', 'other']);
const EDUCATION_KEYS: ReadonlySet<string> = new Set(['school', 'level', 'major', 'year', 'graduation', 'scoreValue', 'scoreScale', 'scoreMax', 'rank', 'cohort', 'rankUnknown']);

const MAX_SCORE = 1_000_000;
const MAX_COHORT = 1_000_000;
const MAX_SKILLS = 50;
const MAX_SKILL_LENGTH = 100;
const MAX_SKILLS_TOTAL = 2000;
const NUMERIC = /^(0|[1-9]\d*)(\.\d+)?$/;
const INTEGER = /^(0|[1-9]\d*)$/;

const has = (object: object, key: string): boolean => Object.prototype.hasOwnProperty.call(object, key);
const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function invalid(label: string): never {
  throw new ProfileFieldError(`Invalid ${label}.`);
}

function optionalText(value: unknown, label: string, max: number): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string') invalid(label);
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > max) invalid(label);
  return trimmed;
}

function optionalEnum<T extends string>(value: unknown, allowed: ReadonlySet<string>, label: string): T | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string') invalid(label);
  const trimmed = value.trim();
  if (!allowed.has(trimmed)) invalid(label);
  return trimmed as T;
}

function optionalBoolean(value: unknown, label: string): boolean | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'boolean') invalid(label);
  return value;
}

// Strict numeric strings. Returns the trimmed input string (preserved verbatim
// apart from surrounding whitespace) or undefined for blank input. Rejects
// signs, exponents, partial forms ("1.", ".5"), and nonfinite values.
function decimalString(value: unknown, label: string): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string') invalid(label);
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 32 || !NUMERIC.test(trimmed)) invalid(label);
  if (!Number.isFinite(Number(trimmed))) invalid(label);
  return trimmed;
}

function integerString(value: unknown, label: string): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string') invalid(label);
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 32 || !INTEGER.test(trimmed)) invalid(label);
  if (!Number.isSafeInteger(Number(trimmed))) invalid(label);
  return trimmed;
}

function validateWeeklyHours(value: unknown): string | undefined {
  const hours = decimalString(value, 'weekly hours');
  if (hours === undefined) return undefined;
  const n = Number(hours);
  if (n <= 0 || n > 168) invalid('weekly hours');
  return hours;
}

function validateSkills(value: unknown): string[] | undefined {
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value)) invalid('skills');
  if (value.length === 0) return undefined;
  if (value.length > MAX_SKILLS) throw new ProfileFieldError('Too many skills.');
  const skills: string[] = [];
  let total = 0;
  for (const item of value) {
    if (typeof item !== 'string') invalid('skill');
    const skill = item.trim();
    if (!skill) throw new ProfileFieldError('Skills cannot be empty.');
    if (skill.length > MAX_SKILL_LENGTH) throw new ProfileFieldError('Skill is too long.');
    total += skill.length;
    skills.push(skill);
  }
  if (total > MAX_SKILLS_TOTAL) throw new ProfileFieldError('Skills are too long.');
  return skills;
}

function validateScoreFields(e: Record<string, unknown>): { scoreValue?: string; scoreScale?: ScoreScale; scoreMax?: string } {
  const scoreValue = decimalString(e.scoreValue, 'score value');
  const scoreScale = optionalEnum<ScoreScale>(e.scoreScale, SCORE_SCALES, 'score scale');
  const scoreMax = decimalString(e.scoreMax, 'score max');

  if (scoreValue !== undefined && Number(scoreValue) > MAX_SCORE) invalid('score value');
  if (scoreMax !== undefined && (Number(scoreMax) <= 0 || Number(scoreMax) > MAX_SCORE)) invalid('score max');

  if ((scoreValue === undefined) !== (scoreScale === undefined)) {
    throw new ProfileFieldError('Score value and scale must be provided together.');
  }
  if (scoreMax !== undefined && scoreScale !== 'other') {
    throw new ProfileFieldError('A score max is only used with the "other" scale.');
  }
  if (scoreScale === 'other' && scoreMax === undefined) {
    throw new ProfileFieldError('Provide a positive full score for the "other" scale.');
  }
  if (scoreValue !== undefined) {
    const max = scoreScale === 'other' ? Number(scoreMax) : Number(scoreScale);
    if (Number(scoreValue) > max) throw new ProfileFieldError('Score cannot exceed the scale maximum.');
  }
  return {
    ...(scoreValue !== undefined ? { scoreValue } : {}),
    ...(scoreScale !== undefined ? { scoreScale } : {}),
    ...(scoreMax !== undefined ? { scoreMax } : {}),
  };
}

function validateRankCohort(e: Record<string, unknown>): { rank?: string; cohort?: string; rankUnknown?: boolean } {
  const rank = integerString(e.rank, 'rank');
  const cohort = integerString(e.cohort, 'cohort');
  const rankUnknown = optionalBoolean(e.rankUnknown, 'rankUnknown');

  if (rank !== undefined && (Number(rank) < 1 || Number(rank) > MAX_COHORT)) invalid('rank');
  if (cohort !== undefined && (Number(cohort) < 1 || Number(cohort) > MAX_COHORT)) invalid('cohort');

  if (rank !== undefined) {
    if (cohort === undefined) throw new ProfileFieldError('Rank and cohort must be provided together.');
    if (Number(rank) > Number(cohort)) throw new ProfileFieldError('Rank cannot exceed cohort size.');
  }
  if (cohort !== undefined && rank === undefined && rankUnknown !== true) {
    throw new ProfileFieldError('Provide the rank or mark it as unknown.');
  }
  return {
    ...(rank !== undefined ? { rank } : {}),
    ...(cohort !== undefined ? { cohort } : {}),
    ...(rankUnknown !== undefined ? { rankUnknown } : {}),
  };
}

function parseEducation(value: unknown): Profile['education'] {
  if (value === undefined || value === null) return undefined;
  if (!isPlainObject(value)) invalid('education');
  for (const key of Object.keys(value)) {
    if (!EDUCATION_KEYS.has(key)) throw new ProfileFieldError('Invalid education field.');
  }

  const school = optionalText(value.school, 'school', 200);
  const level = optionalEnum<EducationLevel>(value.level, EDUCATION_LEVELS, 'education level');
  const major = optionalText(value.major, 'major', 200);
  const year = optionalText(value.year, 'year', 50);
  const graduation = optionalText(value.graduation, 'graduation', 50);
  const score = validateScoreFields(value);
  const rankCohort = validateRankCohort(value);

  const education: NonNullable<Profile['education']> = {};
  if (school !== undefined) education.school = school;
  if (level !== undefined) education.level = level;
  if (major !== undefined) education.major = major;
  if (year !== undefined) education.year = year;
  if (graduation !== undefined) education.graduation = graduation;
  if (score.scoreValue !== undefined) education.scoreValue = score.scoreValue;
  if (score.scoreScale !== undefined) education.scoreScale = score.scoreScale;
  if (score.scoreMax !== undefined) education.scoreMax = score.scoreMax;
  if (rankCohort.rank !== undefined) education.rank = rankCohort.rank;
  if (rankCohort.cohort !== undefined) education.cohort = rankCohort.cohort;
  if (rankCohort.rankUnknown !== undefined) education.rankUnknown = rankCohort.rankUnknown;

  return Object.keys(education).length ? education : undefined;
}

export function parseProfileExtensions(body: Record<string, unknown>, previous: Profile | null): ProfileExtensions {
  const out: ProfileExtensions = {};

  if (has(body, 'currentStatus')) out.currentStatus = optionalEnum<CurrentStatus>(body.currentStatus, CURRENT_STATUS, 'current status');
  else if (previous?.currentStatus !== undefined) out.currentStatus = previous.currentStatus;

  if (has(body, 'education')) out.education = parseEducation(body.education);
  else if (previous?.education !== undefined) out.education = previous.education;

  if (has(body, 'selfDeclaredSkills')) out.selfDeclaredSkills = validateSkills(body.selfDeclaredSkills);
  else if (previous?.selfDeclaredSkills !== undefined) out.selfDeclaredSkills = previous.selfDeclaredSkills;

  if (has(body, 'languageProficiency')) out.languageProficiency = optionalText(body.languageProficiency, 'language proficiency', 500);
  else if (previous?.languageProficiency !== undefined) out.languageProficiency = previous.languageProficiency;

  if (has(body, 'weeklyHours')) out.weeklyHours = validateWeeklyHours(body.weeklyHours);
  else if (previous?.weeklyHours !== undefined) out.weeklyHours = previous.weeklyHours;

  if (has(body, 'languageSkills')) out.languageSkills = parseLanguageSkills(body.languageSkills);
  else if (previous?.languageSkills !== undefined) out.languageSkills = previous.languageSkills;

  if (has(body, 'highlights')) out.highlights = optionalText(body.highlights, 'personal highlights', 1500);
  else if (previous?.highlights !== undefined) out.highlights = previous.highlights;

  if (has(body, 'experienceStatus')) out.experienceStatus = optionalEnum(body.experienceStatus, new Set(['none', 'experienced']), 'experience status');
  else if (previous?.experienceStatus !== undefined) out.experienceStatus = previous.experienceStatus;

  if (has(body, 'workExperience')) out.workExperience = parseWorkExperience(body.workExperience);
  else if (previous?.workExperience !== undefined) out.workExperience = previous.workExperience;
  if (out.experienceStatus === 'none') {
    if (has(body, 'workExperience') && out.workExperience?.length) {
      throw new ProfileFieldError('Choose experience or no experience. / 请确认是否有相关经历。');
    }
    out.workExperience = undefined;
  }

  if (has(body, 'workPreferences')) out.workPreferences = parseWorkPreferences(body.workPreferences);
  else if (previous?.workPreferences !== undefined) out.workPreferences = previous.workPreferences;

  return out;
}

function checkedObject(value: unknown, keys: string[], label: string): Record<string, unknown> {
  if (!isPlainObject(value) || Object.keys(value).some(key => !keys.includes(key))) invalid(label);
  return value;
}

function parseLanguageSkills(value: unknown): ProfileLanguage[] | undefined {
  if (value === null || value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > 10) invalid('language details');
  if (!value.length) return undefined;
  const seen = new Set<string>();
  const parsed = value.map(raw => {
    const item = checkedObject(raw, ['code', 'name', 'variant', 'native', ...LANGUAGE_DIMENSIONS.map(dimension => dimension.value)], 'language details');
    const code = optionalEnum<string>(item.code, new Set(LANGUAGE_OPTIONS.map(option => option.value)), 'language');
    if (!code) invalid('language');
    const name = optionalText(item.name, 'language name', 80);
    if (code === 'other' && !name || code !== 'other' && name) invalid('language name');
    const identity = code === 'other' ? `${code}:${name?.toLowerCase()}` : code;
    if (seen.has(identity)) throw new ProfileFieldError('Add each language once. / 同一种语言只需添加一次。');
    seen.add(identity);
    const result: ProfileLanguage = { code };
    if (name) result.name = name;
    const variant = optionalText(item.variant, 'language variant', 120);
    if (variant) result.variant = variant;
    const native = optionalBoolean(item.native, 'native language');
    if (native !== undefined) result.native = native;
    for (const dimension of LANGUAGE_DIMENSIONS) {
      const level = optionalEnum<NonNullable<ProfileLanguage['reading']>>(item[dimension.value], new Set(LANGUAGE_LEVELS.map(option => option.value)), 'language level');
      if (level === undefined) {
        throw new ProfileFieldError('Complete all four language ratings. / 请为每种语言填写读、听、说、写四项熟练度。');
      }
      result[dimension.value] = level;
    }
    return result;
  });
  if (languageSummary(parsed).length > 300) invalid('language summary length');
  return parsed;
}

function monthText(value: unknown): string | undefined {
  const month = optionalText(value, 'work month', 7);
  if (month && (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || Number(month.slice(0, 4)) < 1900 || Number(month.slice(0, 4)) > 2200)) invalid('work month');
  return month;
}

function parseWorkExperience(value: unknown): ProfileWorkExperience[] | undefined {
  if (value === null || value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > 6) invalid('work experience');
  if (!value.length) return undefined;
  return value.map(raw => {
    const item = checkedObject(raw, ['role', 'organization', 'startMonth', 'endMonth', 'current', 'description'], 'work experience');
    const role = optionalText(item.role, 'work role', 120);
    if (!role) throw new ProfileFieldError('Enter the role or project name. / 请填写岗位或项目名称。');
    const result: ProfileWorkExperience = { role };
    const organization = optionalText(item.organization, 'work organization', 160);
    const description = optionalText(item.description, 'work description', 1500);
    const startMonth = monthText(item.startMonth);
    const endMonth = monthText(item.endMonth);
    const current = optionalBoolean(item.current, 'current work');
    if (startMonth && endMonth && endMonth < startMonth || current && endMonth) {
      throw new ProfileFieldError('Check the experience dates. / 请检查经历的起止时间。');
    }
    if (organization) result.organization = organization;
    if (description) result.description = description;
    if (startMonth) result.startMonth = startMonth;
    if (endMonth) result.endMonth = endMonth;
    if (current !== undefined) result.current = current;
    return result;
  });
}

function optionValues(options: { value: string }[]): ReadonlySet<string> {
  return new Set(options.map(option => option.value));
}

function optionList(value: unknown, allowed: ReadonlySet<string>, max: number): string[] | undefined {
  if (value === null || value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > max || value.some(item => typeof item !== 'string' || !allowed.has(item))) invalid('work availability');
  if (new Set(value).size !== value.length) invalid('duplicate work availability');
  return value.length ? value : undefined;
}

function parseWorkPreferences(value: unknown): WorkPreferences | undefined {
  if (value === null || value === undefined) return undefined;
  const item = checkedObject(value, ['engagement', 'days', 'timeSlots', 'dailyHours', 'start', 'startDate', 'duration', 'location', 'notes'], 'work preferences');
  const result: WorkPreferences = {};
  const engagement = optionalEnum<WorkPreferences['engagement'] & string>(item.engagement, optionValues(ENGAGEMENT_OPTIONS), 'work engagement');
  const start = optionalEnum<WorkPreferences['start'] & string>(item.start, optionValues(START_OPTIONS), 'work start');
  const duration = optionalEnum<WorkPreferences['duration'] & string>(item.duration, optionValues(DURATION_OPTIONS), 'work duration');
  const location = optionalEnum<WorkPreferences['location'] & string>(item.location, optionValues(LOCATION_OPTIONS), 'work location');
  const days = optionList(item.days, optionValues(DAY_OPTIONS), 7);
  const timeSlots = optionList(item.timeSlots, optionValues(TIME_OPTIONS), 4);
  const dailyHours = decimalString(item.dailyHours, 'daily hours');
  const startDate = optionalText(item.startDate, 'start date', 10);
  const notes = optionalText(item.notes, 'availability notes', 500);
  if (dailyHours && (Number(dailyHours) <= 0 || Number(dailyHours) > 24)) invalid('daily hours');
  if (start === 'date' && (!startDate || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)
    || Number.isNaN(Date.parse(startDate)) || new Date(startDate).toISOString().slice(0, 10) !== startDate)) {
    throw new ProfileFieldError('Choose a valid start date. / 请选择有效的开始日期。');
  }
  if (startDate && start !== 'date') invalid('start date');
  if (engagement) result.engagement = engagement;
  if (start) result.start = start;
  if (duration) result.duration = duration;
  if (location) result.location = location;
  if (days) result.days = days;
  if (timeSlots) result.timeSlots = timeSlots;
  if (dailyHours) result.dailyHours = dailyHours;
  if (startDate) result.startDate = startDate;
  if (notes) result.notes = notes;
  return Object.keys(result).length ? result : undefined;
}
