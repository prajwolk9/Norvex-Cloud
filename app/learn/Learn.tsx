"use client";

import Link from "next/link";
import InfoShell from "../components/InfoShell";
import { useSiteLanguage } from "../useSiteLanguage";
import { lesson } from "./learn-content";
import Quiz from "./Quiz";
import "./learn.css";

export default function Learn() {
  const { language } = useSiteLanguage("en");
  const zh = language === "zh";
  const i = zh ? 1 : 0;
  const t = (en: string, cn: string) => (zh ? cn : en);
  return (
    <InfoShell>
      <header className="ip-head">
        <span className="ip-eyebrow">{lesson.eyebrow[i]}</span>
        <h1>{lesson.title[i]}</h1>
        <p>{lesson.intro[i]}</p>
        <p><a className="ln-jump" href="#practice">{t("Jump to the practice quiz", "直接做练习题")} ↓</a> &nbsp;·&nbsp; <Link className="ln-jump" href="/learn/lab">{t("Visual practice lab", "可视化练习实验室")} →</Link></p>
      </header>

      <section className="ln-section">
        <h2>{lesson.what.title[i]}</h2>
        {lesson.what.body.map((p, k) => <p key={k}>{p[i]}</p>)}
        <p className="ln-example">{lesson.what.example[i]}</p>
      </section>

      <section className="ln-section">
        <h2>{lesson.kinds.title[i]}</h2>
        <div className="ln-grid">
          {lesson.kinds.items.map(([h, b], k) => (
            <article className="ln-card" key={k}><h3>{h[i]}</h3><p>{b[i]}</p></article>
          ))}
        </div>
      </section>

      <section className="ln-section">
        <h2>{lesson.day.title[i]}</h2>
        <ol className="ln-steps">{lesson.day.steps.map((s, k) => <li key={k}>{s[i]}</li>)}</ol>
      </section>

      <section className="ln-section">
        <h2>{lesson.habits.title[i]}</h2>
        <div className="ln-grid">
          {lesson.habits.items.map(([h, b], k) => (
            <article className="ln-card ln-habit" key={k}><span className="ln-num">{k + 1}</span><h3>{h[i]}</h3><p>{b[i]}</p></article>
          ))}
        </div>
      </section>

      <section className="ln-cta ln-lab-promo">
        <h2 style={{ color: "#ffffff" }}>{t("Learn by doing: the visual lab", "边做边学：可视化实验室")}</h2>
        <p>{t("Draw boxes around objects, tap to label, spot mistakes and read the feeling of text, just like real annotation work.", "给物体画框、点选标注、找出错误、判断文本情绪，和真实标注工作一样。")}</p>
        <div className="ln-actions ln-center"><Link className="ln-btn ln-btn-light" href="/learn/lab">{t("Open the visual lab", "打开实验室")} →</Link></div>
      </section>

      <section className="ln-section ln-practice" id="practice" aria-labelledby="practice-title">
        <h2 id="practice-title">{t("Try it yourself", "自己试一试")}</h2>
        <p>{t("Ten short practice tasks, like the real thing. Each shows the guideline, and you get feedback straight away.", "十道简短的练习题，和真实工作很像。每题会给出说明，答完立刻有反馈。")}</p>
        <Quiz zh={zh} />
      </section>

      <section className="ln-cta">
        <h2 style={{ color: "#ffffff" }}>{t("Ready for a real project?", "准备好参加真实项目了吗？")}</h2>
        <p>{t("Create your talent profile, then apply to a project. Each project starts with training, so you learn the specific task before you begin.", "创建你的人才档案，然后申请项目。每个项目都从培训开始，你会先学会具体任务再开始工作。")}</p>
        <div className="ln-actions ln-center">
          <Link className="ln-btn ln-btn-light" href="/login?mode=register">{t("Create your talent profile", "创建人才档案")}</Link>
          <Link style={{ color: "#ffffff" }} className="ln-btn ln-btn-outline" href="/opportunities">{t("See our projects", "查看项目")}</Link>
        </div>
      </section>
    </InfoShell>
  );
}