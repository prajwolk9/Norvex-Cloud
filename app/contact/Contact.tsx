"use client";

import InfoShell from "../components/InfoShell";
import { useSiteBrand } from "../SiteBrandProvider";
import { useSiteLanguage } from "../useSiteLanguage";

export default function Contact() {
  const brand = useSiteBrand();
  const { language } = useSiteLanguage("en");
  const t = (en: string, zh: string) => (language === "zh" ? zh : en);
  const email = brand.supportEmail;

  const topics = [
    [t("Projects and training", "项目与培训"), t("Questions about open projects, training sessions or trial tasks.", "关于招募项目、培训或试做任务的问题。"), "/opportunities", t("See opportunities", "查看招募机会")],
    [t("How payment works", "付款说明"), t("The work, quality check and payment cycle, rework and the commitment period.", "工作、质检和付款周期、返工以及承诺期。"), "/how-it-works", t("How it works", "工作流程")],
    [t("Policies and conduct", "政策与行为"), t("Our contributor policy and the standards we expect.", "我们的贡献者政策和行为标准。"), "/policies", t("Read the policies", "阅读政策")],
  ];

  return (
    <InfoShell>
      <header className="ip-head">
        <span className="ip-eyebrow">{t("Contact", "联系我们")}</span>
        <h1>{t("We'd love to hear from you.", "期待你的来信。")}</h1>
        <p>{t("Questions about joining, a project, training or your account? Send us an email and our team will get back to you.", "对加入、项目、培训或账户有疑问？给我们发邮件，我们的团队会回复你。")}</p>
      </header>

      <section className="ip-cta" style={{ justifyItems: "start", textAlign: "left" }}>
        <span className="ip-tag">{t("EMAIL", "邮箱")}</span>
        <h2><a href={`mailto:${email}`} style={{ color: "#fff", textDecoration: "none", wordBreak: "break-all" }}>{email}</a></h2>
        <p>{t("When you write, please include your name and the email you registered with, and the project name if it is about a project.", "来信时请附上你的姓名和注册邮箱；如与某个项目有关，请注明项目名称。")}</p>
        <a className="ip-btn" href={`mailto:${email}`}>{t("Send an email", "发送邮件")}</a>
      </section>

      <section className="ip-section">
        <h2>{t("Before you write", "来信之前")}</h2>
        <p className="ip-sub">{t("You may find your answer here.", "你也许能在这里找到答案。")}</p>
        <div className="ip-grid">
          {topics.map(([title, body, href, label]) => (
            <article className="ip-card" key={href}><h3>{title}</h3><p>{body}</p><a href={href} style={{ color: "#1179be", fontWeight: 700 }}>{label} →</a></article>
          ))}
        </div>
      </section>
    </InfoShell>
  );
}