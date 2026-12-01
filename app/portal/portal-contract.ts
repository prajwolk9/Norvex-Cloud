import type { Profile } from "@/lib/types";

export type ProfileEducation = NonNullable<Profile["education"]>;
export type EditableProfile = Profile;

export const PORTAL_SECTIONS = [
  "profile",
  "assessments",
  "projects",
  "learning",
  "messages",
  "results",
  "applications",
] as const;

export type PortalSection = (typeof PORTAL_SECTIONS)[number] | "dashboard";

export const PORTAL_SECTION_PATH: Record<PortalSection, string> = {
  dashboard: "/portal",
  profile: "/portal/profile",
  assessments: "/portal/assessments",
  projects: "/portal/projects",
  learning: "/portal/learning",
  messages: "/portal/messages",
  results: "/portal/results",
  applications: "/portal/applications",
};

export function sectionFromPath(pathname: string): PortalSection {
  const tail = pathname.replace(/^\/portal\/?/, "").split("/")[0];
  if (!tail) return "dashboard";
  if ((PORTAL_SECTIONS as readonly string[]).includes(tail))
    return tail as PortalSection;
  return "dashboard";
}

/** Links from the original workspace and the former Messages & Progress inbox. */
export function legacyPortalDestination(
  section: PortalSection,
  hash: string,
  tab: string | null,
): string | undefined {
  if (section === "messages") {
    switch (hash || tab) {
      case "todo":
        return PORTAL_SECTION_PATH.dashboard;
      case "applications":
        return PORTAL_SECTION_PATH.applications;
      case "invitations":
        return PORTAL_SECTION_PATH.projects;
      case "results":
        return PORTAL_SECTION_PATH.results;
      case "system":
      case "messages":
        return PORTAL_SECTION_PATH.messages;
    }
  }
  if (section !== "dashboard" && section !== "assessments") return;
  if ((hash || tab) === "results") return PORTAL_SECTION_PATH.results;
  if ((hash || tab) === "history") return PORTAL_SECTION_PATH.assessments;
  if (section !== "dashboard") return;
  switch (hash) {
    case "overview":
      return PORTAL_SECTION_PATH.dashboard;
    case "profile":
      return PORTAL_SECTION_PATH.profile;
    case "assessments":
      return PORTAL_SECTION_PATH.assessments;
    case "applications":
      return PORTAL_SECTION_PATH.applications;
    case "invitations":
      return PORTAL_SECTION_PATH.projects;
    case "messages":
      return PORTAL_SECTION_PATH.messages;
  }
}

export function trainingPath(invitationId: string) {
  return `${PORTAL_SECTION_PATH.projects}?training=${encodeURIComponent(invitationId)}`;
}

export const TRIAL_EDITOR_PATH = `${PORTAL_SECTION_PATH.projects}?editor=1`;

export function resultPath(attemptId: string) {
  return `${PORTAL_SECTION_PATH.results}?attempt=${encodeURIComponent(attemptId)}`;
}

export function blankEditableProfile(): EditableProfile {
  return {
    country: "",
    city: "",
    languages: "",
    timezone: "",
    device: "",
    experience: "",
    availability: "",
    consent: false,
    education: {},
    selfDeclaredSkills: [],
  };
}

export function mergeServerProfile(
  server: Profile | null | undefined,
): EditableProfile {
  const base = blankEditableProfile();
  if (!server) return base;
  return {
    ...base,
    ...server,
    education: {
      ...base.education,
      ...((server as EditableProfile).education ?? {}),
    },
    selfDeclaredSkills:
      (server as EditableProfile).selfDeclaredSkills?.slice() ??
      base.selfDeclaredSkills,
    ...(server.languageSkills && { languageSkills: server.languageSkills.map(item => ({ ...item })) }),
    ...(server.workExperience && { workExperience: server.workExperience.map(item => ({ ...item })) }),
    ...(server.workPreferences && {
      workPreferences: {
        ...server.workPreferences,
        ...(server.workPreferences.days && { days: [...server.workPreferences.days] }),
        ...(server.workPreferences.timeSlots && { timeSlots: [...server.workPreferences.timeSlots] }),
      },
    }),
  };
}

