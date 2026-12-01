"use client";

import { FormEvent } from "react";
import Link from "next/link";
import { skillName } from "@/lib/profile-catalog";
import { skillLabel, statusLabel } from "@/lib/presentation";
import PortalProfileFields from "@/app/components/PortalProfileFields";
import { PORTAL_SECTION_PATH } from "../portal-contract";
import { usePortalWorkspace } from "../PortalWorkspaceContext";

export default function PortalProfileSection() {
  const {
    data,
    profile,
    setProfile,
    busy,
    language,
    t,
    saveProfile,
    resendVerification,
    verificationPreview,
    profileDirty,
  } = usePortalWorkspace();
  if (!data) return null;

  return (
    <>
      <header className="rbp-page-head">
        <h2>{t("Your profile", "个人档案")}</h2>
        <p className="rbp-muted">
          {t(
            "Your information helps us evaluate suitability and match opportunities. Save changes before starting an assessment.",
            "这些信息用于评估参与条件和匹配机会。开始测评前，请保存修改。",
          )}
        </p>
      </header>

      {!data.user.emailVerified && (
        <section className="rbp-card">
          <h3>{t("Verify your email first", "请先验证邮箱")}</h3>
          <p className="rbp-muted">
            {t(
              "Open the verification email sent during registration. Assessments require a verified email address.",
              "请打开注册时发送的验证邮件。参与测评需要验证邮箱。",
            )}
          </p>
          <button
            type="button"
            className="rbp-btn"
            disabled={busy}
            onClick={() => void resendVerification()}
          >
            {t("Resend verification email", "重新发送验证邮件")}
          </button>
          {verificationPreview && (
            <p className="rbp-muted">
              {t("Local development email preview only:", "仅本地开发邮件预览：")}{" "}
              <a href={verificationPreview}>
                {t("Open development verification link", "打开开发验证链接")}
              </a>
            </p>
          )}
        </section>
      )}

      <div className="rbp-profile-grid">
        <div className="rbp-profile-editor">
          {data.profileComplete && (
            <div className="rbp-profile-summary" aria-label={t("Profile overview", "档案概览")}>
              <p>
                <strong>{t("Profile", "个人档案")}:</strong> {t("Created", "已建立")}
              </p>
              <p>
                {[profile.city, profile.country].filter(Boolean).join(", ") || "—"} ·{" "}
                {profile.timezone || "—"}
              </p>
            </div>
          )}
          <form
            className="rbp-form"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              void saveProfile();
            }}
          >
            <PortalProfileFields
              profile={profile}
              setProfile={setProfile}
              t={t}
              language={language}
              disabled={busy}
              emailVerified={data.user.emailVerified}
            />
            <div className="rbp-profile-savebar">
              <p className="rbp-muted" role="status">
                {profileDirty ? t("You have unsaved changes.", "有未保存的修改。") : t("Your saved profile is up to date.", "已保存的档案没有新修改。")}
              </p>
              <button
                type="submit"
                className="rbp-btn rbp-btn-primary"
                disabled={busy || !data.user.emailVerified}
              >
                {t("Save profile", "保存档案")}
              </button>
            </div>
          </form>
        </div>
        <aside className="rbp-card rbp-profile-recap">
          <h3>{t("Skills recap", "技能概览")}</h3>
          <h4>{t("Self-reported skills", "自报技能")}</h4>
          {data.profile?.selfDeclaredSkills?.length ? (
            <ul className="rbp-skill-list">
              {data.profile.selfDeclaredSkills.map((skill) => <li className="rbp-tag" key={skill}>{skillName(skill, language)}</li>)}
            </ul>
          ) : <p className="rbp-muted">{t("No skills saved in your profile yet.", "档案中暂无已保存的自报技能。")}</p>}
          <h4>{t("Assessment qualifications", "测评资格")}</h4>
          {data.qualifications.length ? (
            <ul className="rbp-work-list">
              {data.qualifications.map((item) => (
                <li key={item.skill}>
                  <strong>{skillLabel(item.skill, language)}</strong>
                  <span className="rbp-tag">{statusLabel(item.status, language)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="rbp-muted">{t("No professional qualifications recorded.", "暂无专业测评资格记录。")}</p>}
          <Link className="rbp-btn rbp-btn-sm" href={PORTAL_SECTION_PATH.results}>{t("View results", "查看成绩反馈")}</Link>
        </aside>
      </div>
    </>
  );
}
