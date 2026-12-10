"use client";

import Link from "next/link";
import InfoShell from "../components/InfoShell";
import { useSiteLanguage } from "../useSiteLanguage";
import team from "../../site/team.json";
import "./team.css";

type L = { en: string; zh: string };
type Member = { sample?: boolean; name: string; role: L; bio: L; photo?: string; linkedin?: string };

const members = team.members as Member[];

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "NC";
}

export default function TeamContent() {
  const { language } = useSiteLanguage("en");
  const zh = language === "zh";
  const pick = (x: L) => (zh ? x.zh : x.en);
  const t = (en: string, cn: string) => (zh ? cn : en);
  const hasSample = members.some(m => m.sample);

  return (
    <InfoShell>
      <header className="ip-head">
        <span className="ip-eyebrow">{pick(team.intro.eyebrow)}</span>
        <h1>{pick(team.intro.title)}</h1>
        <p>{pick(team.intro.body)}</p>
      </header>

      {hasSample && (
        <p className="tm-sample" role="note">
          {t("Sample content: replace these entries in site/team.json before launch.", "示例内容：上线前请在 site/team.json 中替换这些条目。")}
        </p>
      )}

      <section className="tm-grid" aria-label={t("Team members", "团队成员")}>
        {members.map((m, i) => (
          <article className="tm-card" key={i}>
            {m.photo
              ? <img className="tm-photo" src={m.photo} alt={m.name} width={112} height={112} loading="lazy" />
              : <span className="tm-photo tm-initials" aria-hidden="true">{initials(m.name)}</span>}
            <h2>{m.name}</h2>
            <p className="tm-role">{pick(m.role)}</p>
            <p className="tm-bio">{pick(m.bio)}</p>
            {m.linkedin && (
              <a className="tm-link" href={m.linkedin} target="_blank" rel="noopener noreferrer">
                LinkedIn<span className="tm-sr"> ({m.name})</span> ↗
              </a>
            )}
          </article>
        ))}
      </section>

      <section className="tm-cta">
        <h2 style={{ color: "#ffffff" }}>{t("Work with us", "与我们一起工作")}</h2>
        <p>{t("Want to join as a contributor, or have a question for the team?", "想成为贡献者加入我们，或有问题想问团队？")}</p>
        <div className="tm-actions">
          <Link className="tm-btn tm-btn-light" href="/login?mode=register">{t("Create your talent profile", "创建人才档案")}</Link>
          <Link style={{ color: "#ffffff" }} className="tm-btn tm-btn-outline" href="/contact">{t("Contact us", "联系我们")}</Link>
        </div>
      </section>
    </InfoShell>
  );
}