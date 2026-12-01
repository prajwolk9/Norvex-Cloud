import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseProfileExtensions, ProfileFieldError } from "../lib/profile-fields";
import { inferProfileLanguages, languageSummary, SKILL_GROUPS } from "../lib/profile-catalog";
import { platform } from "../lib/server/service";
import { closeDb, getDb } from "../lib/server/store";
import { mergeServerProfile } from "../app/portal/portal-contract";
import { filterTalent, parseTalentFilters } from "../lib/talent-filter";
import PortalProfileFields from "../app/components/PortalProfileFields";
import type { Profile, ProfileLanguage } from "../lib/types";

const baseProfile = (): Profile => ({
  country: "China", city: "Beijing", timezone: "Asia/Shanghai", languages: "Chinese",
  device: "Computer and headphones", experience: "Prior note", availability: "Evenings", consent: true,
});
const language = (code = "zh"): ProfileLanguage => ({
  code, reading: "4", listening: "3", speaking: "3", writing: "2", native: true,
});
const details = () => ({
  languageSkills: [language(), language("en")],
  highlights: "Music scholarship and published recordings",
  experienceStatus: "experienced",
  workExperience: [{ role: "Audio evaluation", organization: "Independent project",
    startMonth: "2025-01", endMonth: "2025-12", description: "Reviewed music and sound effects." }],
  weeklyHours: "20",
  workPreferences: { engagement: "part_time", days: ["sat", "sun"], timeSlots: ["evening"],
    dailyHours: "3", start: "date", startDate: "2026-12-01", duration: "over_six", location: "remote", notes: "Weekends preferred" },
});

test("structured languages reject duplicates, invalid ratings and unbounded nested data", () => {
  for (const body of [
    { languageSkills: [language(), language()] },
    { languageSkills: [{ ...language(), reading: "5" }] },
    { languageSkills: [{ ...language(), reading: "" }] },
    { languageSkills: [{ ...language(), native: "yes" }] },
    { languageSkills: [{ ...language(), role: "admin" }] },
    { languageSkills: [{ ...language(), code: "missing-language" }] },
    { languageSkills: [{ ...language(), code: "other" }] },
    { languageSkills: Array.from({ length: 11 }, () => language()) },
    { highlights: "x".repeat(1501) },
    { workExperience: [{ role: "Project", startMonth: "2025-13" }] },
    { workExperience: [{ role: "Project", startMonth: "2025-12", endMonth: "2025-01" }] },
    { workExperience: [{ role: "Project", current: true, endMonth: "2025-01" }] },
    { workExperience: [{ role: "" }] },
    { workPreferences: { engagement: "administrator" } },
    { workPreferences: { days: ["mon", "mon"] } },
    { workPreferences: { dailyHours: "25" } },
    { workPreferences: { start: "date", startDate: "2026-02-30" } },
    { workPreferences: { start: "date" } },
  ]) assert.throws(() => parseProfileExtensions(body, null), ProfileFieldError);
  const saved = parseProfileExtensions({ languageSkills: [{ ...language(), reading: "0" }] }, null);
  assert.equal(saved.languageSkills?.[0].reading, "0");
});

test("rich fields preserve old-client omissions and permit explicit clearing without erasing old grades", () => {
  const parsed = parseProfileExtensions(details(), baseProfile());
  const previous: Profile = { ...baseProfile(), ...parsed, education: { school: "Prior school", scoreValue: "90", scoreScale: "100", rank: "2", cohort: "30" } };
  const preserved = parseProfileExtensions({}, previous);
  assert.deepEqual(preserved.languageSkills, previous.languageSkills);
  assert.deepEqual(preserved.workPreferences, previous.workPreferences);
  assert.equal(preserved.education?.rank, "2");
  const cleared = parseProfileExtensions({ languageSkills: [], workExperience: [], workPreferences: {}, highlights: "" }, previous);
  assert.equal(cleared.languageSkills, undefined);
  assert.equal(cleared.workExperience, undefined);
  assert.equal(cleared.workPreferences, undefined);
  assert.equal(cleared.highlights, undefined);
  assert.equal(cleared.education?.scoreValue, "90");
  const editable = mergeServerProfile(previous);
  editable.languageSkills![0].reading = "1";
  editable.workPreferences!.days!.push("mon");
  assert.equal(previous.languageSkills?.[0].reading, "4");
  assert.deepEqual(previous.workPreferences?.days, ["sat", "sun"]);
});

test("legacy language labels become editable rows without invented ratings", () => {
  const inferred = inferProfileLanguages("Chinese, English, Nepali");
  assert.deepEqual(inferred.map(item => item.code), ["zh", "en", "ne"]);
  assert.ok(inferred.every(item => item.reading === undefined));
  assert.equal(languageSummary(inferred), "Chinese / Mandarin, English, Nepali");
  assert.ok(SKILL_GROUPS.some(group => group.skills.some(skill => skill.value === "music_theory")));
  assert.ok(SKILL_GROUPS.some(group => group.skills.some(skill => skill.value === "onsite_collection")));
});

test("work preference filtering has the same validated contract for screens and exports", () => {
  const people = [
    { id: "part", name: "Part", email: "", role: "candidate" as const, emailVerified: true, qualifications: [], profile: { ...baseProfile(), workPreferences: { engagement: "part_time" as const } } },
    { id: "full", name: "Full", email: "", role: "candidate" as const, emailVerified: true, qualifications: [], profile: { ...baseProfile(), workPreferences: { engagement: "full_time" as const } } },
    { id: "unset", name: "Unset", email: "", role: "candidate" as const, emailVerified: true, qualifications: [], profile: baseProfile() },
  ];
  assert.deepEqual(filterTalent(people, parseTalentFilters(new URLSearchParams("engagement=part_time"))).map(person => person.id), ["part"]);
  assert.deepEqual(filterTalent(people, { engagement: "unspecified" }).map(person => person.id), ["unset"]);
  assert.throws(() => parseTalentFilters(new URLSearchParams("engagement=admin")));
});

test("profile renders independent sections, task-based languages and highlights without numeric grade controls", () => {
  const markup = renderToStaticMarkup(createElement(PortalProfileFields, {
    profile: mergeServerProfile(baseProfile()), setProfile: () => {}, language: "zh",
    t: (_en: string, zh: string) => zh, disabled: false, emailVerified: true,
  }));
  for (const id of ["basics", "languages", "education", "skills", "experience", "schedule"]) {
    assert.ok(markup.includes(`id="profile-${id}"`));
  }
  assert.match(markup, /添加一种语言/);
  assert.match(markup, /音乐与声音/);
  assert.match(markup, /个人亮点与代表成果/);
  assert.doesNotMatch(markup, /成绩量表|排名未知|总人数/);
});

test("profile API persists rich data, keeps qualification boundaries, and leaves prior state intact on invalid writes", async () => {
  const folder = mkdtempSync(join(tmpdir(), "rb-rich-profile-"));
  const keys = ["NC_DATA_DIR", "NC_SITE_ID", "NC_APP_URL", "NC_DEV_MAIL", "NC_SEED_SAMPLES", "NODE_ENV"] as const;
  const previousEnv = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  const origin = "http://localhost:3002";
  try {
    Object.assign(process.env, { NC_DATA_DIR: folder, NC_SITE_ID: "profile-review", NC_APP_URL: origin, NC_DEV_MAIL: "1", NODE_ENV: "test" });
    Reflect.deleteProperty(process.env, "NC_SEED_SAMPLES");
    const call = async (path: string, payload?: unknown, cookie = "", method?: string, expected = 200) => {
      const response = await platform(new Request(origin + "/api/platform" + path, {
        method: method || (payload === undefined ? "GET" : "POST"),
        headers: { origin, cookie, "content-type": "application/json" },
        body: payload === undefined ? undefined : JSON.stringify(payload),
      }), path.slice(1).split("/"));
      const data = await response.json();
      assert.equal(response.status, expected, JSON.stringify(data));
      return { data, cookie: response.headers.get("set-cookie")?.split(";")[0] || "" };
    };
    await call("/me");
    const credentials = { email: "profile-rich@example.test", password: "ProfileFixture-2026!" };
    const registered = await call("/auth/register", { ...credentials, name: "Profile Tester", consent: true });
    await call("/auth/verify", { token: new URL(registered.data.verificationUrl).searchParams.get("verify"), password: credentials.password });
    const cookie = (await call("/auth/login", credentials)).cookie;
    const rich = { ...baseProfile(), ...details(), role: "admin", qualifications: [{ skill: "music_theory", status: "qualified" }],
      education: { school: "Prior school", scoreValue: "90", scoreScale: "100" } };
    const saved = (await call("/profile", rich, cookie, "PATCH")).data.profile as Profile;
    assert.equal(saved.languageSkills?.length, 2);
    assert.equal(saved.languages, "Chinese / Mandarin, English");
    assert.match(saved.availability, /Part-time/);
    assert.equal(saved.workPreferences?.engagement, "part_time");
    assert.equal(saved.education?.scoreValue, "90");
    const dashboard = (await call("/dashboard", undefined, cookie)).data;
    assert.equal(dashboard.user.role, "candidate");
    assert.deepEqual(dashboard.qualifications, []);
    const oldClient = (await call("/profile", baseProfile(), cookie, "PATCH")).data.profile as Profile;
    assert.deepEqual(oldClient.languageSkills, saved.languageSkills);
    assert.deepEqual(oldClient.workExperience, saved.workExperience);
    await call("/profile", { ...baseProfile(), workPreferences: { engagement: "invalid" } }, cookie, "PATCH", 400);
    const afterInvalid = (await call("/dashboard", undefined, cookie)).data.profile;
    assert.deepEqual(afterInvalid, oldClient);
    const stored = JSON.parse(String(getDb().prepare("SELECT data FROM profiles WHERE user_id=?").get(dashboard.user.id)?.data));
    assert.deepEqual(stored, oldClient);
  } finally {
    closeDb();
    for (const [key, value] of Object.entries(previousEnv)) value === undefined ? Reflect.deleteProperty(process.env, key) : process.env[key] = value;
    rmSync(folder, { recursive: true, force: true });
  }
});
