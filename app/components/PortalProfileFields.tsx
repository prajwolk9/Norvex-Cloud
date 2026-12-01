"use client";

import { useState, type ReactNode } from "react";
import type { EditableProfile, ProfileEducation } from "@/app/portal/portal-contract";
import type { ProfileLanguage, ProfileWorkExperience, WorkPreferences } from "@/lib/types";
import {
  LANGUAGE_OPTIONS, LANGUAGE_DIMENSIONS, LANGUAGE_LEVELS, LANGUAGE_GUIDE,
  SKILL_GROUPS, ENGAGEMENT_OPTIONS, DAY_OPTIONS, TIME_OPTIONS, START_OPTIONS,
  DURATION_OPTIONS, LOCATION_OPTIONS, inferProfileLanguages, languageSummary,
  profileLanguageLabel, availabilitySummary, optionLabel, type ProfileOption,
} from "@/lib/profile-catalog";

type Translate = (en: string, zh: string) => string;
const STATUS_OPTIONS: ProfileOption[] = [
  { value: "student", en: "Student", zh: "在校学生" },
  { value: "graduate", en: "Recent graduate", zh: "应届毕业生" },
  { value: "employed", en: "Employed", zh: "在职" },
  { value: "other", en: "Other", zh: "其他" },
];
const EDUCATION_OPTIONS: ProfileOption[] = [
  { value: "secondary", en: "Secondary", zh: "中学" }, { value: "diploma", en: "Diploma", zh: "专科" },
  { value: "bachelor", en: "Bachelor", zh: "本科" }, { value: "master", en: "Master", zh: "硕士" },
  { value: "doctorate", en: "Doctorate", zh: "博士" }, { value: "other", en: "Other", zh: "其他" },
];
const TIMEZONES = ["Asia/Shanghai", "Asia/Kathmandu", "Asia/Kolkata", "Asia/Dhaka",
  "Asia/Karachi", "Asia/Tokyo", "Asia/Singapore", "Africa/Nairobi",
  "Europe/London", "Europe/Berlin", "America/New_York", "America/Los_Angeles", "UTC"];

function ProfileSection({ id, number, title, hint, children }: {
  id: string; number: string; title: string; hint: string; children: ReactNode;
}) {
  return <section id={id} className="rbp-profile-section" aria-labelledby={`${id}-title`}>
    <header className="rbp-profile-section-head">
      <span className="rbp-profile-number" aria-hidden="true">{number}</span>
      <div><h3 id={`${id}-title`}>{title}</h3><p>{hint}</p></div>
    </header>
    <div className="rbp-profile-section-body">{children}</div>
  </section>;
}

function TextField({ label, value, onChange, required, placeholder, type = "text", maxLength = 160, list }: {
  label: string; value?: string; onChange: (value: string) => void; required?: boolean;
  placeholder?: string; type?: string; maxLength?: number; list?: string;
}) {
  return <label className="rbp-field"><span>{label}</span>
    <input value={value ?? ""} onChange={event => onChange(event.target.value)}
      required={required} type={type} maxLength={maxLength} placeholder={placeholder} list={list} />
  </label>;
}

function SelectField({ label, value, onChange, options, language, placeholder, required, ariaLabel }: {
  label: string; value?: string; onChange: (value: string) => void; options: readonly ProfileOption[];
  language: "en" | "zh"; placeholder: string; required?: boolean; ariaLabel?: string;
}) {
  return <label className="rbp-field"><span>{label}</span>
    <select value={value ?? ""} onChange={event => onChange(event.target.value)} required={required} aria-label={ariaLabel}>
      <option value="">{placeholder}</option>
      {options.map(option => <option key={option.value} value={option.value}>{option[language]}</option>)}
    </select>
  </label>;
}

function TextAreaField({ label, value, onChange, placeholder, maxLength = 1500 }: {
  label: string; value?: string; onChange: (value: string) => void; placeholder?: string; maxLength?: number;
}) {
  return <label className="rbp-field"><span>{label}</span>
    <textarea rows={3} value={value ?? ""} onChange={event => onChange(event.target.value)} maxLength={maxLength} placeholder={placeholder} />
  </label>;
}

function ChoiceGroup({ title, options, values, onChange, language, radio = false, required = false, name }: {
  title: string; options: readonly ProfileOption[]; values: string[]; onChange: (values: string[]) => void;
  language: "en" | "zh"; radio?: boolean; required?: boolean; name: string;
}) {
  return <fieldset className="rbp-choice-group"><legend>{title}</legend>
    <div className="rbp-choice-options">{options.map(option => {
      const selected = values.includes(option.value);
      return <label key={option.value} className="rbp-choice" data-selected={selected}>
        <input type={radio ? "radio" : "checkbox"} name={name} value={option.value}
          checked={selected} required={radio && required}
          onChange={() => onChange(radio ? [option.value] : selected
            ? values.filter(value => value !== option.value) : [...values, option.value])} />
        <span>{option[language]}</span>
      </label>;
    })}</div>
  </fieldset>;
}

export default function PortalProfileFields({ profile, setProfile, t, language, disabled, emailVerified }: {
  profile: EditableProfile; setProfile: (next: EditableProfile) => void; t: Translate;
  language: "en" | "zh"; disabled: boolean; emailVerified: boolean;
}) {
  const [customSkill, setCustomSkill] = useState("");
  const education = profile.education ?? {};
  const languages = profile.languageSkills ?? inferProfileLanguages(profile.languages);
  const languageRows = languages.length ? languages : [{ code: "" } satisfies ProfileLanguage];
  const skills = profile.selfDeclaredSkills ?? [];
  const knownSkills = new Set(SKILL_GROUPS.flatMap(group => group.skills.map(skill => skill.value)));
  const customSkills = skills.filter(skill => !knownSkills.has(skill));
  const experiences = profile.workExperience ?? [];
  const preferences = profile.workPreferences ?? {};
  const choose = t("Choose…", "请选择");
  const optional = t("Not specified", "暂不填写");

  function updateEducation(patch: Partial<ProfileEducation>) {
    setProfile({ ...profile, education: { ...education, ...patch } });
  }
  function updateLanguages(next: ProfileLanguage[]) {
    setProfile({ ...profile, languageSkills: next, languages: languageSummary(next) });
  }
  function updateLanguage(index: number, patch: Partial<ProfileLanguage>) {
    updateLanguages(languageRows.map((item, row) => row === index ? { ...item, ...patch } : item));
  }
  function updatePreferences(patch: Partial<WorkPreferences>, weeklyHours = profile.weeklyHours) {
    const next = { ...preferences, ...patch };
    setProfile({ ...profile, weeklyHours, workPreferences: next,
      availability: next.engagement ? availabilitySummary(next, weeklyHours) : profile.availability });
  }
  function updateExperience(index: number, patch: Partial<ProfileWorkExperience>) {
    setProfile({ ...profile, workExperience: experiences.map((item, row) => row === index ? { ...item, ...patch } : item) });
  }
  function addCustomSkill() {
    const value = customSkill.trim();
    if (!value || skills.includes(value) || skills.length >= 50) return;
    setProfile({ ...profile, selfDeclaredSkills: [...skills, value] });
    setCustomSkill("");
  }

  return <fieldset id="profile-form-area" className="rbp-profile-form" disabled={disabled || !emailVerified}>
    <legend className="rbp-visually-hidden">{t("Personal profile", "个人档案")}</legend>
    {!emailVerified && <p className="rbp-muted">{t("Verify your email before editing your profile.", "请先验证邮箱，再填写个人档案。")}</p>}
    <ProfileSection id="profile-basics" number="01" title={t("About you", "基础信息")}
      hint={t("Where you are and how you can participate.", "了解你所在的地区，以及参与项目的基础条件。")}>
      <div className="rbp-grid-2">
        <TextField label={t("Country / region", "国家 / 地区")} value={profile.country} required maxLength={100}
          onChange={value => setProfile({ ...profile, country: value })} />
        <TextField label={t("City", "城市")} value={profile.city} required maxLength={100}
          onChange={value => setProfile({ ...profile, city: value })} />
        <TextField label={t("Time zone", "所在地时区")} value={profile.timezone} list="profile-timezones"
          placeholder="Asia/Shanghai" maxLength={100} required
          onChange={value => setProfile({ ...profile, timezone: value })} />
        <datalist id="profile-timezones">{TIMEZONES.map(zone => <option key={zone} value={zone} />)}</datalist>
        <SelectField label={t("Current status", "当前状态")} value={profile.currentStatus}
          options={STATUS_OPTIONS} language={language} placeholder={optional}
          onChange={value => setProfile({ ...profile, currentStatus: value as EditableProfile["currentStatus"] || undefined })} />
      </div>
      <label className="rbp-field"><span>{t("Devices & internet access", "设备与网络条件")}</span>
        <textarea rows={2} required maxLength={200} value={profile.device}
          placeholder={t("For example: laptop, smartphone, headphones; stable home internet.", "例如：电脑、手机、耳机；家中网络稳定。")}
          onChange={event => setProfile({ ...profile, device: event.target.value })} />
      </label>
    </ProfileSection>
    <ProfileSection id="profile-languages" number="02" title={t("Language abilities", "语言能力")}
      hint={t("Add each language and rate reading, listening, speaking and writing separately.", "每种语言单独添加，并分别填写读、听、说、写的熟练度。")}>
      <details className="rbp-language-guide">
        <summary>{t("How should I choose a level?", "熟练度怎么选？查看与标注、采集相关的说明")}</summary>
        <p>{t("Choose what you can do independently today. Native-language status does not automatically mean advanced writing. Project eligibility is assessed separately.",
          "按你目前能独立完成的任务来选。母语不代表四项能力都达到专业水平；项目准入仍以测评为准。")}</p>
        <div className="rbp-guide-scroll"><table>
          <thead><tr><th>{t("Level", "等级")}</th>{LANGUAGE_DIMENSIONS.map(item => <th key={item.value}>{item[language]}</th>)}</tr></thead>
          <tbody>{LANGUAGE_GUIDE.map(row => <tr key={row.level}>
            <th>{optionLabel(LANGUAGE_LEVELS, row.level, language)}</th>
            {row[language].map((description, index) => <td key={index}>{description}</td>)}
          </tr>)}</tbody>
        </table></div>
      </details>
      <div className="rbp-repeat-list">{languageRows.map((item, index) => <article className="rbp-repeat-card" key={index}>
        <div className="rbp-repeat-head">
          <h4>{t("Language", "语言")} {index + 1}</h4>
          <button type="button" className="rbp-remove-button" disabled={languageRows.length === 1}
            aria-label={t(`Remove language ${index + 1}`, `删除语言 ${index + 1}`)}
            onClick={() => updateLanguages(languageRows.filter((_, row) => row !== index))}>
            <span aria-hidden="true">−</span> {t("Remove", "删除")}
          </button>
        </div>
        <div className="rbp-grid-2">
          <SelectField label={t("Language", "选择语言")} value={item.code} options={LANGUAGE_OPTIONS}
            language={language} placeholder={choose} required ariaLabel={t(`Language ${index + 1}`, `语言 ${index + 1}`)}
            onChange={value => updateLanguage(index, { code: value, name: value === "other" ? item.name : undefined })} />
          {item.code === "other"
            ? <TextField label={t("Language / dialect name", "语言 / 方言名称")} value={item.name} required maxLength={80}
                onChange={value => updateLanguage(index, { name: value })} />
            : <TextField label={t("Accent / variety (optional)", "口音 / 地区变体（选填）")} value={item.variant} maxLength={120}
                placeholder={t("For example: British English", "例如：四川口音、英式英语")}
                onChange={value => updateLanguage(index, { variant: value })} />}
        </div>
        <label className="rbp-inline-check"><input type="checkbox" checked={!!item.native}
          onChange={event => updateLanguage(index, { native: event.target.checked })} />
          <span>{t("This is my native / primary language", "这是我的母语 / 主要语言")}</span>
        </label>
        <div className="rbp-language-ratings">{LANGUAGE_DIMENSIONS.map(dimension => <div className="rbp-language-dimension" key={dimension.value}>
          <SelectField label={dimension[language]} value={item[dimension.value]} required
            options={LANGUAGE_LEVELS} language={language} placeholder={choose}
            ariaLabel={`${profileLanguageLabel(item, language) || t(`Language ${index + 1}`, `语言 ${index + 1}`)} · ${dimension[language]}`}
            onChange={value => updateLanguage(index, { [dimension.value]: value || undefined })} />
          <small>{language === "zh" ? dimension.taskZh : dimension.taskEn}</small>
        </div>)}</div>
      </article>)}</div>
      <button className="rbp-btn rbp-add-button" type="button" disabled={languageRows.length >= 10}
        onClick={() => updateLanguages([...languageRows, { code: "" }])}>
        <span aria-hidden="true">＋</span> {t("Add another language", "添加一种语言")}
      </button>
      {profile.languageProficiency && <details className="rbp-legacy-note">
        <summary>{t("Previously saved language note", "原有语言说明（已保留）")}</summary><p>{profile.languageProficiency}</p>
      </details>}
    </ProfileSection>
    <ProfileSection id="profile-education" number="03" title={t("Education & highlights", "教育与个人亮点")}
      hint={t("Optional. Share your background and achievements that help us understand your strengths.", "选填。介绍你的学习背景，以及值得被看见的优势与成果。")}>
      <div className="rbp-grid-2">
        <TextField label={t("School", "学校")} value={education.school} maxLength={200} onChange={value => updateEducation({ school: value })} />
        <SelectField label={t("Education level", "学历")} value={education.level} options={EDUCATION_OPTIONS} language={language} placeholder={optional}
          onChange={value => updateEducation({ level: value as ProfileEducation["level"] || undefined })} />
        <TextField label={t("Major / field", "专业 / 学习方向")} value={education.major} maxLength={200} onChange={value => updateEducation({ major: value })} />
        <TextField label={t("Year / cohort", "年级 / 届别")} value={education.year} maxLength={50} onChange={value => updateEducation({ year: value })} />
        <TextField label={t("Graduation year", "毕业年份")} value={education.graduation} maxLength={50}
          placeholder={t("For example: 2027", "例如：2027")} onChange={value => updateEducation({ graduation: value })} />
      </div>
      <TextAreaField label={t("Personal highlights & achievements", "个人亮点与代表成果")} value={profile.highlights}
        placeholder={t("Awards, scholarships, music qualifications, portfolio work, research, or other strengths you would like us to know.",
          "例如：奖学金、竞赛获奖、音乐考级、代表作品、研究经历，或你认为特别突出的能力。")}
        onChange={value => setProfile({ ...profile, highlights: value })} />
    </ProfileSection>
    <ProfileSection id="profile-skills" number="04" title={t("Skills & business interests", "技能与业务方向")}
      hint={t("Choose your skills for data collection, evaluation and annotation. Project qualifications require assessment.",
        "围绕数据采集、评测和标注，选择你已有的能力与经验。自我申报用于匹配，项目资格以测评为准。")}>
      <div className="rbp-skill-groups">{SKILL_GROUPS.map(group => <ChoiceGroup key={group.id}
        title={group[language]} options={group.skills} values={skills} name={`profile-skill-${group.id}`} language={language}
        onChange={next => setProfile({ ...profile, selfDeclaredSkills: next })} />)}</div>
      {customSkills.length > 0 && <ChoiceGroup title={t("Other / previously saved skills", "其他 / 原有技能")}
        options={customSkills.map(value => ({ value, en: value, zh: value }))} values={skills}
        name="profile-custom-skills" language={language} onChange={next => setProfile({ ...profile, selfDeclaredSkills: next })} />}
      <div className="rbp-custom-skill">
        <label className="rbp-field"><span>{t("Add a skill (optional)", "补充其他技能（选填）")}</span>
          <input value={customSkill} maxLength={100} placeholder={t("For example: 3D modeling", "例如：三维建模、地方戏曲")}
            onChange={event => setCustomSkill(event.target.value)}
            onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); addCustomSkill(); } }} />
        </label>
        <button type="button" className="rbp-btn" disabled={!customSkill.trim() || skills.length >= 50} onClick={addCustomSkill}>{t("Add", "添加")}</button>
      </div>
    </ProfileSection>
    <ProfileSection id="profile-experience" number="05" title={t("Work & project experience", "相关工作与项目经历")}
      hint={t("Employment, freelance work, school projects and volunteering all count. Newcomers are welcome.", "工作、兼职、自由职业、在校项目或志愿经历都可以填写；没有经验也可以参与。")}>
      <SelectField label={t("Do you have relevant experience?", "是否有相关经历？")} value={profile.experienceStatus}
        language={language} placeholder={optional}
        options={[{ value: "none", en: "No relevant experience yet", zh: "暂时没有相关经历" }, { value: "experienced", en: "Yes, add it", zh: "有，添加相关经历" }]}
        onChange={value => setProfile({ ...profile, experienceStatus: value as EditableProfile["experienceStatus"] || undefined,
          workExperience: value === "experienced" ? experiences.length ? experiences : [{ role: "" }] : [] })} />
      {profile.experienceStatus === "experienced" && <>
        <div className="rbp-repeat-list">{experiences.map((item, index) => <article className="rbp-repeat-card" key={index}>
          <div className="rbp-repeat-head">
            <h4>{t("Experience", "经历")} {index + 1}</h4>
            <button className="rbp-remove-button" type="button" disabled={experiences.length === 1}
              aria-label={t(`Remove experience ${index + 1}`, `删除经历 ${index + 1}`)}
              onClick={() => setProfile({ ...profile, workExperience: experiences.filter((_, row) => row !== index) })}>
              <span aria-hidden="true">−</span> {t("Remove", "删除")}
            </button>
          </div>
          <div className="rbp-grid-2">
            <TextField label={t("Role / project name", "岗位 / 项目名称")} value={item.role} required maxLength={120} onChange={value => updateExperience(index, { role: value })} />
            <TextField label={t("Company / organization (optional)", "公司 / 组织（选填）")} value={item.organization} onChange={value => updateExperience(index, { organization: value })} />
            <TextField label={t("Start month (optional)", "开始时间（选填）")} type="month" value={item.startMonth} onChange={value => updateExperience(index, { startMonth: value })} />
            {!item.current && <TextField label={t("End month (optional)", "结束时间（选填）")} type="month" value={item.endMonth} onChange={value => updateExperience(index, { endMonth: value })} />}
          </div>
          <label className="rbp-inline-check"><input type="checkbox" checked={!!item.current}
            onChange={event => updateExperience(index, { current: event.target.checked, ...(event.target.checked ? { endMonth: "" } : {}) })} />
            <span>{t("I currently work on this", "目前仍在参与")}</span>
          </label>
          <TextAreaField label={t("What did you do?", "主要工作与成果")} value={item.description}
            placeholder={t("Responsibilities, tools, data types and results.", "可以写工作内容、使用的工具、处理的数据类型，以及完成的成果。")}
            onChange={value => updateExperience(index, { description: value })} />
        </article>)}</div>
        <button type="button" className="rbp-btn rbp-add-button" disabled={experiences.length >= 6}
          onClick={() => setProfile({ ...profile, workExperience: [...experiences, { role: "" }] })}>
          <span aria-hidden="true">＋</span> {t("Add experience", "添加一段经历")}
        </button>
      </>}
      {profile.experience && !experiences.length && <details className="rbp-legacy-note">
        <summary>{t("Previously saved experience", "原有经历说明")}</summary><p>{profile.experience}</p>
      </details>}
    </ProfileSection>
    <ProfileSection id="profile-schedule" number="06" title={t("Work preferences & availability", "工作意向与可投入时间")}
      hint={t("Tell us your preferred commitment and schedule, in your local time zone.", "按所在地时区填写，帮助我们匹配合适的工作形式与排班。")}>
      <ChoiceGroup title={t("Preferred commitment", "你希望如何参与？")} options={ENGAGEMENT_OPTIONS}
        values={preferences.engagement ? [preferences.engagement] : []} name="profile-engagement" radio required language={language}
        onChange={values => updatePreferences({ engagement: values[0] as WorkPreferences["engagement"] })} />
      <div className="rbp-grid-2">
        <label className="rbp-field"><span>{t("Hours per week (optional)", "每周可投入小时（选填）")}</span>
          <input type="number" min="0.5" max="168" step="0.5" value={profile.weeklyHours ?? ""} placeholder="20"
            onChange={event => updatePreferences({}, event.target.value)} />
        </label>
        <label className="rbp-field"><span>{t("Continuous hours per day (optional)", "每天可连续工作小时（选填）")}</span>
          <input type="number" min="0.5" max="24" step="0.5" value={preferences.dailyHours ?? ""} placeholder="3"
            onChange={event => updatePreferences({ dailyHours: event.target.value })} />
        </label>
      </div>
      <ChoiceGroup title={t("Available days (multiple choices)", "每周可参与日期（可多选）")} options={DAY_OPTIONS}
        values={preferences.days ?? []} name="profile-days" language={language} onChange={days => updatePreferences({ days })} />
      <ChoiceGroup title={t("Available time slots (local time)", "可参与时段（所在地时间，可多选）")} options={TIME_OPTIONS}
        values={preferences.timeSlots ?? []} name="profile-time-slots" language={language} onChange={timeSlots => updatePreferences({ timeSlots })} />
      <div className="rbp-grid-2">
        <SelectField label={t("When can you start?", "何时可以开始？")} value={preferences.start}
          options={START_OPTIONS} language={language} placeholder={optional}
          onChange={value => updatePreferences({ start: value as WorkPreferences["start"] || undefined, startDate: undefined })} />
        {preferences.start === "date" && <TextField label={t("Start date", "开始日期")} type="date" required
          value={preferences.startDate} onChange={value => updatePreferences({ startDate: value })} />}
        <SelectField label={t("Expected participation length", "预计可持续参与多久？")} value={preferences.duration}
          options={DURATION_OPTIONS} language={language} placeholder={optional}
          onChange={value => updatePreferences({ duration: value as WorkPreferences["duration"] || undefined })} />
        <SelectField label={t("Work setting", "参与地点")} value={preferences.location}
          options={LOCATION_OPTIONS} language={language} placeholder={optional}
          onChange={value => updatePreferences({ location: value as WorkPreferences["location"] || undefined })} />
      </div>
      <TextAreaField label={t("Anything else about your schedule?", "其他时间安排说明（选填）")} value={preferences.notes} maxLength={500}
        placeholder={t("For example: unavailable during exams; weekends preferred.", "例如：考试周不方便参与；优先周末；可根据项目灵活安排。")}
        onChange={value => updatePreferences({ notes: value })} />
      {!preferences.engagement && profile.availability && <p className="rbp-legacy-note">
        {t("Previously saved availability:", "此前填写的可参与时间：")} {profile.availability}
      </p>}
    </ProfileSection>
    <label className="rbp-profile-consent rbp-inline-check">
      <input type="checkbox" required checked={profile.consent} onChange={event => setProfile({ ...profile, consent: event.target.checked })} />
      <span>{t("I consent to processing this profile, assessment answers and uploaded files for talent evaluation and project matching.",
        "我同意为人才评估与项目匹配而处理本档案、测评答案及上传文件。")}</span>
    </label>
  </fieldset>;
}
