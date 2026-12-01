"use client";

import type { Profile } from "@/lib/types";
import {
  ENGAGEMENT_OPTIONS, DAY_OPTIONS, TIME_OPTIONS, START_OPTIONS, DURATION_OPTIONS,
  LOCATION_OPTIONS, LANGUAGE_DIMENSIONS, LANGUAGE_LEVELS, profileLanguageLabel,
  optionLabel, skillName,
} from "@/lib/profile-catalog";
import "./profile-details.css";

export function WorkPreferenceStats({ people, language }: {
  people: { profile: Profile | null }[]; language: "en" | "zh";
}) {
  return <section className="rbp-card rbp-preference-stats" aria-label={language === "zh" ? "工作意向统计" : "Work preference counts"}>
    <p>{language === "zh" ? "当前筛选结果的工作意向" : "Work preferences in the current results"}</p>
    <dl>{[...ENGAGEMENT_OPTIONS, { value: "", en: "Not specified", zh: "未填写" }].map(option => <div key={option.value}>
      <dt>{option[language]}</dt>
      <dd>{people.filter(person => (person.profile?.workPreferences?.engagement || "") === option.value).length}</dd>
    </div>)}</dl>
  </section>;
}

export default function ProfileDetails({ profile, language }: { profile: Profile | null; language: "en" | "zh" }) {
  if (!profile) return null;
  const translate = (en: string, zh: string) => language === "zh" ? zh : en;
  const preferences = profile.workPreferences;
  return <div className="rbp-person-profile">
    {profile.languageSkills?.length ? <section>
      <h4>{translate("Language self-assessment", "语言能力自评")}</h4>
      <div className="rbp-table-wrap"><table>
        <thead><tr><th>{translate("Language", "语言")}</th>{LANGUAGE_DIMENSIONS.map(item => <th key={item.value}>{item[language]}</th>)}</tr></thead>
        <tbody>{profile.languageSkills.map((item, index) => <tr key={index}>
          <th>{profileLanguageLabel(item, language)}{item.native ? translate(" · Native", " · 母语") : ""}{item.variant ? ` · ${item.variant}` : ""}</th>
          {LANGUAGE_DIMENSIONS.map(dimension => <td key={dimension.value}>{optionLabel(LANGUAGE_LEVELS, item[dimension.value], language)}</td>)}
        </tr>)}</tbody>
      </table></div>
    </section> : null}
    {profile.highlights && <section><h4>{translate("Highlights", "个人亮点")}</h4><p>{profile.highlights}</p></section>}
    {!!profile.selfDeclaredSkills?.length && <section>
      <h4>{translate("Self-declared business skills", "自报业务技能")}</h4>
      <p>{profile.selfDeclaredSkills.map(value => skillName(value, language)).join(" · ")}</p>
    </section>}
    {!!profile.workExperience?.length && <section>
      <h4>{translate("Work & project experience", "工作与项目经历")}</h4>
      {profile.workExperience.map((item, index) => <article key={index}>
        <strong>{item.role}{item.organization ? ` · ${item.organization}` : ""}</strong>
        <p>{item.startMonth || "—"} — {item.current ? translate("Present", "至今") : item.endMonth || "—"}</p>
        <p>{item.description}</p>
      </article>)}
    </section>}
    {preferences && <section>
      <h4>{translate("Work preferences", "工作意向与时间")}</h4>
      <dl>
        <div><dt>{translate("Commitment", "工作形式")}</dt><dd>{optionLabel(ENGAGEMENT_OPTIONS, preferences.engagement, language)}</dd></div>
        <div><dt>{translate("Weekly hours", "每周小时")}</dt><dd>{profile.weeklyHours || "—"}</dd></div>
        <div><dt>{translate("Continuous daily hours", "每天连续小时")}</dt><dd>{preferences.dailyHours || "—"}</dd></div>
        <div><dt>{translate("Days", "参与日期")}</dt><dd>{preferences.days?.map(value => optionLabel(DAY_OPTIONS, value, language)).join(" · ") || "—"}</dd></div>
        <div><dt>{translate("Time slots", "参与时段")}</dt><dd>{preferences.timeSlots?.map(value => optionLabel(TIME_OPTIONS, value, language)).join(" · ") || "—"}</dd></div>
        <div><dt>{translate("Start", "开始时间")}</dt><dd>{preferences.startDate || optionLabel(START_OPTIONS, preferences.start, language)}</dd></div>
        <div><dt>{translate("Duration", "持续时间")}</dt><dd>{optionLabel(DURATION_OPTIONS, preferences.duration, language)}</dd></div>
        <div><dt>{translate("Setting", "参与地点")}</dt><dd>{optionLabel(LOCATION_OPTIONS, preferences.location, language)}</dd></div>
      </dl>
      {preferences.notes && <p>{preferences.notes}</p>}
    </section>}
  </div>;
}
