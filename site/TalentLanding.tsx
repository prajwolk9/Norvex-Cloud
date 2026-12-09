"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import SiteFooter from "@/app/components/SiteFooter";
import PublicNav from "@/app/components/PublicNav";
import LoadingState from "@/app/components/LoadingState";
import { useSession } from "@/app/useSession";
import { useSiteLanguage } from "@/app/useSiteLanguage";
import homeData from "./home.json";
import "@/app/candidate.css";
import "@/app/public-pages.css";
import "./talent.css";

interface LocalizedText {
  en: string;
  zh: string;
}

interface HomeContentConfig {
  eyebrow: LocalizedText;
  title: LocalizedText;
  subtitle: LocalizedText;
  primaryCta: LocalizedText;
  signInCta: LocalizedText;
  opportunitiesCta: LocalizedText;
  disclaimer: LocalizedText;
  steps: Array<{ number: string; title: LocalizedText; body: LocalizedText }>;
  expectationsTitle: LocalizedText;
  expectations: LocalizedText[];
}

const home = homeData as HomeContentConfig;

export default function TalentLanding() {
  return (
    <Suspense fallback={<LoadingState />}>
      <TalentContent />
    </Suspense>
  );
}

function TalentContent() {
  const { language } = useSiteLanguage("en");
  const pick = (text: LocalizedText) => (language === "zh" ? text.zh : text.en);
  const t = (en: string, zh: string) => (language === "zh" ? zh : en);
  const session = useSession();
  const { status: sessionStatus, user: sessionUser, refresh: refreshSession } = session;

  const current = useSearchParams();
  const destination = new URLSearchParams({ mode: "register" });
  for (const key of ["utm_source", "campaign", "utm_campaign"]) {
    const value = current.get(key);
    if (value && /^[a-zA-Z0-9._-]{1,40}$/.test(value)) {
      destination.set(key, value);
    }
  }
  const registrationLink = "/login?" + destination.toString();

  return (
    <div className="rb-public-page site-talent-page">
      <PublicNav variant="talent" />

      <main className="nc-candidate site-talent-container">
        <section className="nc-hero">
          <p className="nc-eyebrow">{pick(home.eyebrow)}</p>
          <h1>{pick(home.title)}</h1>
          <p>{pick(home.subtitle)}</p>
          <div className="nc-actions">
            {sessionStatus === "loading" ? (
              <span
                className="nc-button"
                aria-busy="true"
                style={{ width: 140, background: "#e2e5de", pointerEvents: "none", color: "#666" }}
              >
                {t("Loading…", "加载中…")}
              </span>
            ) : sessionStatus === "ready" && sessionUser ? (
              <Link
                className="nc-button"
                href={sessionUser.role === "candidate" ? "/portal" : "/admin"}
              >
                {sessionUser.role === "candidate"
                  ? t("Go to workspace", "进入人员中心")
                  : sessionUser.role === "qa"
                    ? t("Go to QA review workspace", "进入 QA 审核工作台")
                    : t("Go to administration", "进入管理后台")}{" "}
                ↗
              </Link>
            ) : sessionStatus === "error" ? (
              <button
                type="button"
                className="nc-button nc-button-secondary"
                onClick={() => {
                  void refreshSession();
                }}
              >
                {t("Retry", "重试")}
              </button>
            ) : (
              <>
                <Link className="nc-button" href={registrationLink}>
                  {pick(home.primaryCta)} ↗
                </Link>
                <Link className="nc-button nc-button-secondary" href="/login">
                  {pick(home.signInCta)}
                </Link>
              </>
            )}
            <Link className="nc-button nc-button-secondary" href="/opportunities">
              {pick(home.opportunitiesCta)}
            </Link>
          </div>
          <p className="nc-muted" style={{ fontSize: 13, marginTop: 12 }}>
            {pick(home.disclaimer)}
          </p>
        </section>

        <section
          className="nc-grid nc-workflow"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: 20,
            margin: "32px 0",
          }}
        >
          {home.steps.map((step) => (
            <article
              className="nc-card"
              key={step.number}
              style={{
                background: "var(--rb-white)",
                border: "1px solid var(--rb-border)",
                borderRadius: "var(--rb-radius-lg)",
                padding: "24px",
                boxShadow: "var(--rb-shadow-sm)",
              }}
            >
              <p className="nc-eyebrow">{step.number}</p>
              <h2 style={{ fontSize: 18, fontWeight: 600, margin: "8px 0 8px", color: "var(--rb-ink)" }}>
                {pick(step.title)}
              </h2>
              <p style={{ fontSize: 14, lineHeight: 1.7, color: "var(--rb-muted)", margin: 0 }}>
                {pick(step.body)}
              </p>
            </article>
          ))}
        </section>

        <section className="nc-card nc-note" style={{ margin: "24px 0" }}>
          <h2>{pick(home.expectationsTitle)}</h2>
          <ul className="nc-list" style={{ paddingLeft: 20, margin: "12px 0 0" }}>
            {home.expectations.map((item, idx) => (
              <li key={idx} style={{ margin: "8px 0", fontSize: 14, color: "var(--rb-ink-secondary)" }}>
                {pick(item)}
              </li>
            ))}
          </ul>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}