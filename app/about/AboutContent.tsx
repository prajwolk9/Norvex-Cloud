"use client";

import Link from "next/link";
import PublicNav from "../components/PublicNav";
import SiteFooter from "../components/SiteFooter";
import { useSiteLanguage } from "../useSiteLanguage";
import { useSiteBrand } from "../SiteBrandProvider";
import Testimonials from "../components/Testimonials";
import "../candidate.css";
import "../public-pages.css";
import "./about.css";

const stroke = { fill: "none", stroke: "#1179be", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const icons = {
  home: <svg viewBox="0 0 24 24" aria-hidden="true"><path {...stroke} d="M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6" /></svg>,
  clock: <svg viewBox="0 0 24 24" aria-hidden="true"><circle {...stroke} cx="12" cy="12" r="9" /><path {...stroke} d="M12 7v5l3 2" /></svg>,
  cap: <svg viewBox="0 0 24 24" aria-hidden="true"><path {...stroke} d="M2 9l10-5 10 5-10 5-10-5zM6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5" /></svg>,
  people: <svg viewBox="0 0 24 24" aria-hidden="true"><circle {...stroke} cx="9" cy="8" r="3.5" /><path {...stroke} d="M2.5 20c0-3.5 3-6 6.5-6s6.5 2.5 6.5 6M16 5a3.5 3.5 0 010 7M18 14.5c2 .6 3.5 2.5 3.5 5.5" /></svg>,
  mic: <svg viewBox="0 0 24 24" aria-hidden="true"><rect {...stroke} x="9" y="3" width="6" height="11" rx="3" /><path {...stroke} d="M5 11a7 7 0 0014 0M12 18v3" /></svg>,
  tag: <svg viewBox="0 0 24 24" aria-hidden="true"><path {...stroke} d="M3 12V4h8l10 10-8 8L3 12z" /><circle {...stroke} cx="7.5" cy="8.5" r="1.5" /></svg>,
};

const F = "Arial, sans-serif";

function AnnotationArt() {
  return (
    <svg viewBox="0 0 440 360" role="img" aria-label="Illustration of an image being labelled for AI training">
      <defs>
        <linearGradient id="ab-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#bfe3ff" /><stop offset="1" stopColor="#eef8ff" /></linearGradient>
        <filter id="ab-sh" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="12" stdDeviation="14" floodColor="#000" floodOpacity=".28" /></filter>
      </defs>
      <rect x="46" y="30" width="360" height="270" rx="22" fill="#fff" opacity=".14" transform="rotate(5 226 165)" />
      <g filter="url(#ab-sh)"><rect x="30" y="44" width="380" height="270" rx="20" fill="#fff" /></g>
      <circle cx="54" cy="68" r="5" fill="#ff6b6b" /><circle cx="72" cy="68" r="5" fill="#ffd166" /><circle cx="90" cy="68" r="5" fill="#2ed3a0" />
      <rect x="250" y="60" width="140" height="16" rx="8" fill="#eaf3fc" />
      <text x="320" y="72" fontFamily={F} fontSize="10" fontWeight="700" fill="#1179be" textAnchor="middle">Image labelling</text>
      <rect x="46" y="90" width="348" height="170" rx="12" fill="url(#ab-sky)" />
      <circle cx="350" cy="122" r="18" fill="#ffd166" />
      <path d="M46 240L130 160L200 222L270 150L394 250L394 260L46 260Z" fill="#8fc4ee" />
      <path d="M46 250L110 205L180 250L240 218L320 258L394 232L394 260L46 260Z" fill="#1179be" />
      <rect x="258" y="196" width="52" height="40" fill="#fff" /><path d="M252 198L284 170L316 198Z" fill="#0b1b46" /><rect x="276" y="212" width="16" height="24" fill="#00a9e8" />
      <rect x="246" y="164" width="76" height="76" rx="5" fill="none" stroke="#ff9f1c" strokeWidth="3" strokeDasharray="7 5" />
      <rect x="246" y="144" width="58" height="19" rx="5" fill="#ff9f1c" /><text x="275" y="158" fontFamily={F} fontSize="11" fontWeight="700" fill="#0b1b46" textAnchor="middle">house</text>
      <rect x="107" y="212" width="8" height="26" fill="#0b1b46" /><circle cx="111" cy="196" r="22" fill="#14b88a" /><circle cx="100" cy="206" r="13" fill="#14b88a" /><circle cx="123" cy="206" r="13" fill="#14b88a" />
      <rect x="80" y="166" width="62" height="76" rx="5" fill="none" stroke="#00c389" strokeWidth="3" strokeDasharray="7 5" />
      <rect x="80" y="146" width="48" height="19" rx="5" fill="#00c389" /><text x="104" y="160" fontFamily={F} fontSize="11" fontWeight="700" fill="#0b1b46" textAnchor="middle">tree</text>
      <text x="46" y="285" fontFamily={F} fontSize="11" fontWeight="700" fill="#5a6a8c">Task 12 of 20</text>
      <rect x="46" y="293" width="190" height="8" rx="4" fill="#e3ecf7" /><rect x="46" y="293" width="114" height="8" rx="4" fill="#1179be" />
      <rect x="290" y="274" width="104" height="30" rx="15" fill="#1179be" /><text x="342" y="294" fontFamily={F} fontSize="13" fontWeight="700" fill="#fff" textAnchor="middle">Submit</text>
      <g filter="url(#ab-sh)"><circle cx="402" cy="52" r="24" fill="#14b88a" /></g>
      <path d="M391 52l8 8 14-16" fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      <g filter="url(#ab-sh)"><rect x="6" y="318" width="150" height="34" rx="17" fill="#fff" /></g>
      <circle cx="26" cy="335" r="8" fill="#00a9e8" /><path d="M22 335l3 3 6-6" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <text x="42" y="339" fontFamily={F} fontSize="12" fontWeight="700" fill="#0b1b46">Quality checked</text>
    </svg>
  );
}

function RemoteArt({ logo, alt }: { logo: string; alt: string }) {
  return (
    <svg viewBox="0 0 420 300" role="img" aria-label="People from different places connected through Norvex Cloud">
      <defs>
        <clipPath id="ab-logo-clip"><circle cx="210" cy="150" r="58" /></clipPath>
        <filter id="ab-logo-sh" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="6" stdDeviation="8" floodColor="#0b1b46" floodOpacity=".22" /></filter>
      </defs>
      <rect width="420" height="300" rx="20" fill="#eaf3fc" />
      <g stroke="#1179be" strokeWidth="2" strokeDasharray="6 6" opacity=".6"><path d="M70 70L210 150M350 70L210 150M70 230L210 150M350 230L210 150" /></g>
      {[[70, 70], [350, 70], [70, 230], [350, 230]].map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r="34" fill="#fff" stroke="#c4d9ee" strokeWidth="2" />
          <circle cx={x} cy={y - 7} r="9" fill="#1179be" />
          <path d={`M${x - 16} ${y + 18}a16 14 0 0132 0z`} fill="#1179be" />
        </g>
      ))}
      <g filter="url(#ab-logo-sh)"><circle cx="210" cy="150" r="62" fill="#fff" /></g>
      <g clipPath="url(#ab-logo-clip)"><image href={logo} x="121.8" y="63.5" width="176.4" height="165.8" preserveAspectRatio="none"><title>{alt}</title></image></g>
      <circle cx="210" cy="150" r="58" fill="none" stroke="#c4d9ee" strokeWidth="2" />
    </svg>
  );
}

export default function AboutContent() {
  const { language } = useSiteLanguage("en");
  const brand = useSiteBrand();
  const t = (en: string, zh: string) => (language === "zh" ? zh : en);
  const register = "/login?mode=register";

  const what = [
    { icon: icons.mic, title: t("Data collection", "数据采集"), body: t("Gathering the real-world voice, text, image and video data that AI models learn from.", "采集 AI 模型学习所需的真实语音、文本、图像和视频数据。") },
    { icon: icons.tag, title: t("Data annotation", "数据标注"), body: t("Labelling and checking data so machines can understand it. This is the work that quietly powers AI.", "对数据进行标注和审核，让机器能够理解。这是默默驱动 AI 的工作。") },
  ];
  const why = [
    { icon: icons.home, title: t("Work remotely", "远程工作"), body: t("Projects are done remotely, so you can work from home. All you need is a device and an internet connection.", "项目以远程方式完成，你可以在家工作，只需一台设备和网络连接。") },
    { icon: icons.clock, title: t("Flexible, project-based work", "灵活的项目制工作"), body: t("Work independently on projects, fitting your hours around your life while meeting project deadlines. We generally expect 4–6 hours a day during an active project.", "以独立方式参与项目，在满足项目截止时间的前提下自行安排时间。项目进行期间，我们通常期望每天投入 4–6 小时。") },
    { icon: icons.cap, title: t("Trained for every project", "每个项目都有培训"), body: t("You get proper training for each project, so you are ready to work before you are officially enrolled.", "每个项目都提供完善培训，在正式加入项目之前，你就已经准备就绪。") },
    { icon: icons.people, title: t("Open to everyone", "向所有人开放"), body: t("A computing or AI/ML background is welcome, but never required.", "欢迎有计算机或 AI/ML 背景的人，但这不是必需条件。") },
  ];
  const steps = [
    [t("Register", "注册"), t("Create an account and verify your email.", "创建账户并验证邮箱。")],
    [t("Build your profile", "完善档案"), t("Tell us your background, skills and availability.", "告诉我们你的背景、技能和可用时间。")],
    [t("Join a training", "参加培训"), t("Learn the project's tasks and rules before you start.", "开始前学习项目的任务和规则。")],
    [t("Complete a trial task", "完成试做任务"), t("Show us you can meet the project's standards.", "向我们展示你能达到项目标准。")],
    [t("Get enrolled", "正式加入"), t("Once approved, start working on real AI training data.", "获批后即可开始处理真实的 AI 训练数据。")],
  ];

  return (
    <div className="rb-public-page about-page">
      <PublicNav variant="talent" />
      <main className="about-wrap">
        <section className="about-hero">
          <div>
            <p className="nc-eyebrow">{t("About Norvex Cloud", "关于 Norvex Cloud")}</p>
            <h1>{t("Everyone has a place in AI.", "AI 的世界，人人都有位置。")}</h1>
            <p>{t(
              "Norvex Cloud is a remote platform for AI data collection and data annotation. We bring motivated people from every background into the field of AI, give them proper training, and help them do work that matters.",
              "Norvex Cloud 是一个专注于 AI 数据采集与数据标注的远程工作平台。我们让来自各行各业、充满热情的人进入 AI 领域，提供完善的培训，让他们参与有意义的工作。",
            )}</p>
            <div className="about-actions">
              <Link className="about-btn about-btn-solid" href={register}>{t("Create your talent profile", "创建人才档案")}</Link>
              <Link className="about-btn about-btn-outline" href="/opportunities">{t("See opportunities", "查看招募机会")}</Link>
            </div>
          </div>
          <AnnotationArt />
        </section>

        <section className="about-section">
          <h2>{t("What we do", "我们做什么")}</h2>
          <p className="about-lead">{t(
            "Every AI system learns from data that people have collected and labelled. We focus on exactly that, and we build the team of people who do it.",
            "每个 AI 系统都依赖由人采集和标注的数据来学习。我们专注于此，并组建完成这项工作的团队。",
          )}</p>
          <div className="about-grid">
            {what.map((c) => (
              <article className="about-card" key={c.title}><div className="about-icon">{c.icon}</div><h3>{c.title}</h3><p>{c.body}</p></article>
            ))}
          </div>
        </section>

        <section className="about-split">
          <RemoteArt logo={brand.logoSrc || "/site/logo.jpg"} alt={brand.logoAlt || brand.company || "Norvex Cloud"} />
          <div>
            <p className="about-quote">{t(
              "You don't need a computing degree. You need motivation and dedication.",
              "你不需要计算机学位，只需要热情和投入。",
            )}</p>
            <p className="about-lead" style={{ marginBottom: 0 }}>{t(
              "We believe AI should be built by many kinds of people. Whether you studied computing or have never written a line of code, if you are willing to learn and eager to do something meaningful, there is a place for you here. Our platform gives you a path into AI through data annotation and data collection.",
              "我们相信 AI 应该由各种各样的人共同打造。无论你学过计算机，还是从未写过一行代码，只要你愿意学习、渴望做有意义的事，这里就有你的位置。我们的平台为你提供通过数据标注和数据采集进入 AI 领域的途径。",
            )}</p>
          </div>
        </section>

        <section className="about-section">
          <h2>{t("Why work with us", "为什么选择我们")}</h2>
          <div className="about-grid">
            {why.map((c) => (
              <article className="about-card" key={c.title}><div className="about-icon">{c.icon}</div><h3>{c.title}</h3><p>{c.body}</p></article>
            ))}
          </div>
        </section>

        <section className="about-section">
          <h2>{t("How you get started", "如何开始")}</h2>
          <p className="about-lead">{t("A clear path from sign-up to your first project. ", "从注册到第一个项目，路径清晰明了。")}<Link href="/how-it-works" style={{ color: "#1179be", fontWeight: 700 }}>{t("See the full process, including how payment works", "查看完整流程，包括付款方式")}</Link></p>
          <ol className="about-steps">
            {steps.map(([title, body]) => (<li key={title}><strong>{title}</strong><span>{body}</span></li>))}
          </ol>
        </section>

        <Testimonials />

        <section className="about-cta">
          <h2>{t("Ready to get into AI?", "准备好进入 AI 领域了吗？")}</h2>
          <p>{t("Create your profile today and take the first step. We will train you for the rest.", "今天就创建你的档案，迈出第一步，其余的由我们来培训。")}</p>
          <div className="about-actions">
            <Link className="about-btn about-btn-solid" href={register}>{t("Join the talent pool", "加入人才库")}</Link>
            <Link className="about-btn about-btn-outline" href="/how-it-works">{t("How it works", "工作流程")}</Link>
          </div>
          <small>{t("Joining the talent pool does not guarantee work, a project, or income.", "加入人才库不保证工作、项目或收入。")}</small>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}