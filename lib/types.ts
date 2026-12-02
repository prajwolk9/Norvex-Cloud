import type { M034ReviewComment } from './m034/review-comments';
import type { M034QuestionSpec } from './m034/protocol';
export const ROLES = ['candidate', 'qa', 'manager', 'admin'] as const;
export type Role = (typeof ROLES)[number];
export function isRole(value: unknown): value is Role {
  return ROLES.some(role => role === value);
}
export interface User {id:string;name:string;email:string;role:Role;emailVerified:boolean}
export interface Brand {
  name: string;
  company: string;
  siteId: string;
  locale: string;
  shortMark?: string;
  logoSrc?: string;
  logoAlt?: string;
  logoStyle?: 'flat' | 'crop';
  logoWidth?: number;
  logoHeight?: number;
  supportEmail?: string;
  companyHomeUrl?: string;
  talentHomeUrl?: string;
  showWorkspaceBrandLinks?: boolean;
  hideAccountOnCompanyNav?: boolean;
}
export type LanguageLevel = "0" | "1" | "2" | "3" | "4";
export interface ProfileLanguage {
  code: string;
  name?: string;
  variant?: string;
  native?: boolean;
  reading?: LanguageLevel;
  listening?: LanguageLevel;
  speaking?: LanguageLevel;
  writing?: LanguageLevel;
}
export interface ProfileWorkExperience {
  role: string;
  organization?: string;
  startMonth?: string;
  endMonth?: string;
  current?: boolean;
  description?: string;
}
export interface WorkPreferences {
  engagement?: "part_time" | "full_time" | "flexible" | "project";
  days?: string[];
  timeSlots?: string[];
  dailyHours?: string;
  start?: "immediately" | "week" | "month" | "date";
  startDate?: string;
  duration?: "under_month" | "one_three" | "three_six" | "over_six";
  location?: "remote" | "onsite" | "either";
  notes?: string;
}
export interface Profile {
  country:string;city:string;languages:string;timezone:string;device:string;experience:string;availability:string;consent:boolean;
  currentStatus?: 'student' | 'graduate' | 'employed' | 'other';
  education?: {
    school?: string;
    level?: 'secondary' | 'diploma' | 'bachelor' | 'master' | 'doctorate' | 'other';
    major?: string;
    year?: string;
    graduation?: string;
    scoreValue?: string;
    scoreScale?: '100' | '4' | '5' | 'other';
    scoreMax?: string;
    rank?: string;
    cohort?: string;
    rankUnknown?: boolean;
  };
  selfDeclaredSkills?: string[];
  languageProficiency?: string;
  weeklyHours?: string;
  languageSkills?: ProfileLanguage[];
  highlights?: string;
  experienceStatus?: "none" | "experienced";
  workExperience?: ProfileWorkExperience[];
  workPreferences?: WorkPreferences;
}
export interface Material {title:string;body:string;url?:string}
export interface Question {id:string;prompt:string;type:'choice'|'text'|'m034';options?:string[];maxPoints:number;answerKey?:string;scoringGuide?:string;m034?:M034QuestionSpec}
export interface Assessment {id:string;title:string;description:string;kind:'basic'|'professional'|'trial';skill:string;version:number;passScore:number;maxAttempts:number;materials:Material[];questions:Question[];published:boolean;isSample:boolean;draftRevision?:number;versionFamily?:string;copiedFrom?:string}
export interface FileRecord {id:string;name:string;size:number;type:string}
export interface Attempt {id:string;userId?:string;userName?:string;assessmentId:string;assessmentTitle:string;kind:Assessment['kind'];skill:string;invitationId?:string;status:'draft'|'submitted'|'graded';answers:Record<string,string>;score:number|null;passed:boolean|null;feedback:string;createdAt:string;submittedAt?:string;reviewerId?:string;files:FileRecord[];revision:number;scores?:Record<string,number>;m034Comments?:M034ReviewComment[]}
export interface Qualification {skill:string;status:'qualified'|'needs_improvement';score:number;assessmentId:string;attemptId:string;updatedAt:string}
export interface LearningProgress {assessmentId:string;version:number;completedAt:string}
export interface Project {id:string;title:string;description:string;skill:string;language:string;slots:number;incentive:string;trialAssessmentId:string;status:'open'|'closed'}
export interface Invitation {id:string;userId?:string;projectId:string;projectTitle:string;description:string;incentive:string;skill:string;trialAssessmentId:string;status:'invited'|'accepted'|'declined'|'qualified'|'needs_improvement';directAssigned?:boolean;assignedBy?:string;simulationResult?:true;createdAt:string;projectStatus?:'open'|'closed';trialMaxAttempts?:number;trialPublished?:boolean}
export interface Notification {id:string;message:string;createdAt:string}
export type OpportunityStatus = 'draft' | 'open' | 'closed';
export type OpportunityPhase = 'upcoming' | 'ongoing' | 'on_hold' | 'completed';
export interface Opportunity {id:string;title:string;summary:string;description:string;requirements:string;skill:string;location:string;languages:string;commitment:string;compensation:string;status:OpportunityStatus;phase?:OpportunityPhase;createdAt:string;updatedAt:string}
export interface OpportunityApplication {id:string;userId:string;opportunityId:string;createdAt:string}
export interface MyApplication {id:string;opportunityId:string;title:string;skill:string;opportunityStatus:OpportunityStatus;createdAt:string}
export interface MeResponse {user:User|null;brand:Brand;development:boolean}
export interface DashboardResponse {user:User;profile:Profile|null;assessments:Assessment[];attempts:Attempt[];qualifications:Qualification[];invitations:Invitation[];learningProgress:LearningProgress[];notifications:Notification[];applications:MyApplication[];basicPassed:boolean;profileComplete:boolean}
export interface AdminResponse {user:User;users:(User&{profile:Profile|null;qualifications:Qualification[]})[];attempts:Attempt[];assessments:Assessment[];projects:Project[];invitations:(Invitation&{userId:string})[];audit:{id:string;action:string;actorId:string;createdAt:string}[];stats:{participants:number;pendingReviews:number;qualified:number;projects:number}}