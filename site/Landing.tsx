"use client";

import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import PublicNav from "@/app/components/PublicNav";
import SiteFooter from "@/app/components/SiteFooter";
import Testimonials from "@/app/components/Testimonials";
import LoadingState from "@/app/components/LoadingState";
import { useSession } from "@/app/useSession";
import { useSiteLanguage } from "@/app/useSiteLanguage";
import { useSiteBrand } from "@/app/SiteBrandProvider";
import { posts, pick as pickL, formatDate } from "@/app/blog/posts";
import projects from "./projects.json";
import "@/app/candidate.css";
import "@/app/public-pages.css";
import "./landing.css";

const s = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const I = {
  image: <svg viewBox="0 0 24 24" aria-hidden="true"><rect {...s} x="3" y="4" width="18" height="16" rx="3" /><circle {...s} cx="9" cy="10" r="2" /><path {...s} d="M4 18l5-5 4 4 3-3 4 4" /></svg>,
  audio: <svg viewBox="0 0 24 24" aria-hidden="true"><path {...s} d="M4 10v4M8 6v12M12 3v18M16 7v10M20 10v4" /></svg>,
  text: <svg viewBox="0 0 24 24" aria-hidden="true"><path {...s} d="M5 6h14M5 11h14M5 16h9" /></svg>,
  video: <svg viewBox="0 0 24 24" aria-hidden="true"><rect {...s} x="3" y="6" width="13" height="12" rx="3" /><path {...s} d="M16 10l5-3v10l-5-3" /></svg>,
  home: <svg viewBox="0 0 24 24" aria-hidden="true"><path {...s} d="M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6" /></svg>,
  clock: <svg viewBox="0 0 24 24" aria-hidden="true"><circle {...s} cx="12" cy="12" r="9" /><path {...s} d="M12 7v5l3 2" /></svg>,
  cap: <svg viewBox="0 0 24 24" aria-hidden="true"><path {...s} d="M2 9l10-5 10 5-10 5-10-5zM6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5" /></svg>,
  people: <svg viewBox="0 0 24 24" aria-hidden="true"><circle {...s} cx="9" cy="8" r="3.5" /><path {...s} d="M2.5 20c0-3.5 3-6 6.5-6s6.5 2.5 6.5 6M16 5a3.5 3.5 0 010 7M18 14.5c2 .6 3.5 2.5 3.5 5.5" /></svg>,
  check: <svg viewBox="0 0 24 24" aria-hidden="true"><path {...s} d="M5 12.5l4.5 4.5L19 7.5" /></svg>,
};

function HeroArt({ logo, alt }: { logo: string; alt: string }) {
  const chips: Array<[string, number, number, ReactNode, string]> = [
    ["Images", 60, 70, I.image, "lp-f1"],
    ["Audio", 340, 60, I.audio, "lp-f2"],
    ["Text", 40, 290, I.text, "lp-f3"],
    ["Video", 350, 290, I.video, "lp-f4"],
  ];
  return (
    <div className="lp-art" role="img" aria-label={alt}>
      <svg viewBox="0 0 440 380" aria-hidden="true">
        <defs>
          <radialGradient id="lp-glow" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#7fd6ff" stopOpacity=".55" /><stop offset="1" stopColor="#7fd6ff" stopOpacity="0" /></radialGradient>
        </defs>
        <circle cx="220" cy="190" r="190" fill="url(#lp-glow)" />
        <circle cx="220" cy="190" r="150" fill="none" stroke="#7fd6ff" strokeOpacity=".35" strokeDasharray="4 8" />
        <circle cx="220" cy="190" r="108" fill="none" stroke="#fff" strokeOpacity=".25" />
        {chips.map(([, x, y]) => (
          <line key={`${x}${y}`} x1="220" y1="190" x2={x + 40} y2={y + 20} stroke="#7fd6ff" strokeOpacity=".5" strokeWidth="1.5" strokeDasharray="3 6" />
        ))}
        <circle cx="220" cy="190" r="72" fill="#fff" />
        <clipPath id="lp-clip"><circle cx="220" cy="190" r="66" /></clipPath>
        <image href={logo} x="148" y="118" width="144" height="144" preserveAspectRatio="xMidYMid slice" clipPath="url(#lp-clip)" />
      </svg>
      {chips.map(([label, x, y, icon, cls]) => (
        <span key={label} className={`lp-chip ${cls}`} style={{ left: `${(x / 440) * 100}%`, top: `${(y / 380) * 100}%` }}>
          {icon}<b>{label}</b>
        </span>
      ))}
    </div>
  );
}

export default function Landing() {
  return (
    <Suspense fallback={<LoadingState />}>
      <LandingContent />
    </Suspense>
  );
}

function LandingContent() {
  const { language } = useSiteLanguage("en");
  const brand = useSiteBrand();
  const t = (en: string, zh: string) => (language === "zh" ? zh : en);
  const { status, user } = useSession();
  const current = useSearchParams();

  const dest = new URLSearchParams({ mode: "register" });
  for (const key of ["utm_source", "campaign", "utm_campaign"]) {
    const v = current.get(key);
    if (v && /^[a-zA-Z0-9._-]{1,40}$/.test(v)) dest.set(key, v);
  }
  const registerHref = "/login?" + dest.toString();
  const signedIn = status === "ready" && user;
  const workspace = user ? (user.role === "candidate" ? "/portal" : "/admin") : "/portal";

  const featured = [...(projects as Array<{ title: string; skill: string; phase?: string }>)]
    .filter((p) => p.phase === "ongoing" || p.phase === "upcoming")
    .sort((a, b) => (a.phase === b.phase ? 0 : a.phase === "ongoing" ? -1 : 1))
    .slice(0, 3);
  const stage = (p?: string) => (p === "ongoing" ? t("Ongoing", "进行中") : t("Upcoming", "即将开始"));

  const quick = [
    [I.home, t("100% remote", "完全远程"), t("Work from wherever you are.", "在任何地方工作。")],
    [I.clock, t("Flexible hours", "时间灵活"), t("Choose the hours that suit your day.", "选择适合你的时间。")],
    [I.cap, t("Training included", "提供培训"), t("Learn each project before you start.", "开始前先学会项目。")],
    [I.people, t("Open to everyone", "人人可参与"), t("No tech background required.", "无需技术背景。")],
  ] as const;

  const what = [
    [I.image, t("Data collection", "数据采集"), t("Create the images, audio, video and text that AI models learn from, following clear project instructions.", "按照清晰的项目说明，创作 AI 模型学习所需的图像、音频、视频和文本。")],
    [I.audio, t("Data annotation", "数据标注"), t("Label, rate and review data so AI systems learn the right lessons, from music and audio to video and images.", "对数据进行标注、评分和审核，让 AI 学到正确的内容，涵盖音乐、音频、视频和图像。")],
    [I.check, t("Quality review", "质量审核"), t("Careful checking keeps every dataset reliable, and good work is recognised.", "细致的审核保证数据可靠，优秀的工作会得到认可。")],
  ] as const;

  const steps = [
    [t("Create your profile", "创建档案"), t("Tell us your skills and languages.", "告诉我们你的技能和语言。")],
    [t("Train", "培训"), t("Learn the project's tasks and standards.", "学习项目的任务和标准。")],
    [t("Trial task", "试做任务"), t("Show you can meet the standard.", "展示你能达到标准。")],
    [t("Join the project", "加入项目"), t("Start work and build experience.", "开始工作，积累经验。")],
  ] as const;

  const latest = posts.slice(0, 3);

  return (
    <div className="rb-public-page lp-page">
      <PublicNav variant="talent" />

      <section className="lp-hero">
        <div className="lp-hero-inner">
          <div className="lp-hero-text">
            <span className="lp-eyebrow">{t("Norvex Cloud", "Norvex Cloud")}</span>
            <h1>{t("Help build the future of AI, from anywhere.", "随时随地，参与构建 AI 的未来。")}</h1>
            <p>{t("We bring motivated people into AI through data collection and data annotation. Get trained for the project, then work remotely, on your own time.", "我们通过数据采集和数据标注，让有热情的人进入 AI 领域。接受项目培训后，即可远程、按自己的时间工作。")}</p>
            <div className="lp-actions">
              {status === "loading" ? null : signedIn ? (
                <Link className="lp-btn lp-btn-solid" href={workspace}>{t("Go to my workspace", "进入我的工作台")} →</Link>
              ) : (
                <Link className="lp-btn lp-btn-solid" href={registerHref}>{t("Create your talent profile", "创建人才档案")} →</Link>
              )}
              <Link className="lp-btn lp-btn-outline" href="/opportunities">{t("See our projects", "查看项目")}</Link>
            </div>
            <p className="lp-signin"><Link href="/learn">{t("New to AI annotation? Learn the basics and try a practice quiz", "刚接触 AI 标注？学习基础知识并试做练习题")} →</Link></p>
            {!signedIn && status !== "loading" && (
              <p className="lp-signin">{t("Already have an account?", "已有账户？")} <Link href="/login">{t("Sign in", "登录")}</Link></p>
            )}
          </div>
          <HeroArt logo={brand.logoSrc || "/site/logo.jpg"} alt={t("Norvex Cloud connects people to AI data projects", "Norvex Cloud 连接人才与 AI 数据项目")} />
        </div>
      </section>

      <main className="lp-main">
        <ul className="lp-quick" aria-label={t("Why people join", "加入理由")}>
          {quick.map(([icon, title, body]) => (
            <li key={title}><span className="lp-ico">{icon}</span><div><strong>{title}</strong><span>{body}</span></div></li>
          ))}
        </ul>

        <section className="lp-section">
          <h2>{t("What we do", "我们做什么")}</h2>
          <p className="lp-lead">{t("AI is only as good as the data behind it. Our community of contributors creates and checks that data.", "AI 的好坏取决于背后的数据。我们的贡献者社区负责创作并检查这些数据。")}</p>
          <div className="lp-grid">
            {what.map(([icon, title, body]) => (
              <article className="lp-card" key={title}><span className="lp-ico lp-ico-lg">{icon}</span><h3>{title}</h3><p>{body}</p></article>
            ))}
          </div>
        </section>

        <section className="lp-section">
          <h2>{t("Your path to a project", "加入项目的路径")}</h2>
          <ol className="lp-steps">
            {steps.map(([title, body]) => (
              <li key={title}><h3>{title}</h3><p>{body}</p></li>
            ))}
          </ol>
          <p className="lp-more"><Link href="/learn">{t("New to AI annotation? Start learning", "刚接触 AI 标注？开始学习")} →</Link> &nbsp;·&nbsp; <Link href="/how-it-works">{t("See exactly how it works", "查看详细流程")} →</Link></p>
        </section>

        <section className="lp-section">
          <div className="lp-head-row">
            <h2>{t("Projects you can join", "可参与的项目")}</h2>
            <Link className="lp-link" href="/opportunities">{t("View all projects", "查看全部项目")} →</Link>
          </div>
          <div className="lp-grid">
            {featured.map((p) => (
              <article className="lp-card lp-project" key={p.title}>
                <span className={`lp-stage lp-stage-${p.phase}`}>{stage(p.phase)}</span>
                <h3>{p.title}</h3>
                <p>{p.skill}</p>
                <Link className="lp-link" href="/opportunities">{t("View details", "查看详情")} →</Link>
              </article>
            ))}
          </div>
        </section>

        <section className="lp-section lp-voices">
          <Testimonials />
        </section>

        {latest.length > 0 && (
          <section className="lp-section">
            <div className="lp-head-row">
              <h2>{t("From our blog", "来自我们的博客")}</h2>
              <Link className="lp-link" href="/blog">{t("All articles", "全部文章")} →</Link>
            </div>
            <div className="lp-grid">
              {latest.map((p) => (
                <article className="lp-card" key={p.slug}>
                  <span className="lp-tag">{pickL(p.tag, language)}</span>
                  <h3><Link href={`/blog/${p.slug}`}>{pickL(p.title, language)}</Link></h3>
                  <p>{pickL(p.summary, language)}</p>
                  <small>{formatDate(p.date, language)} · {p.readMinutes} {t("min read", "分钟阅读")}</small>
                </article>
              ))}
            </div>
          </section>
        )}

        <section className="lp-cta">
          <h2>{t("Ready to get started?", "准备好开始了吗？")}</h2>
          <p>{t("Create your profile today and see which projects are open right now.", "今天就创建你的档案，看看现在有哪些开放的项目。")}</p>
          <div className="lp-actions lp-actions-center">
            <Link className="lp-btn lp-btn-solid" href={signedIn ? workspace : registerHref}>{signedIn ? t("Go to my workspace", "进入我的工作台") : t("Create your talent profile", "创建人才档案")} →</Link>
            <Link className="lp-btn lp-btn-outline" href="/about">{t("About Norvex Cloud", "关于 Norvex Cloud")}</Link>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}