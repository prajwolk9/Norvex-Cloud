"use client";

import { useState } from "react";
import Link from "next/link";
import InfoShell from "../../components/InfoShell";
import { useSiteLanguage } from "../../useSiteLanguage";
import BoxDraw from "./BoxDraw";
import TapSelect from "./TapSelect";
import SpotErrors from "./SpotErrors";
import SentimentSort from "./SentimentSort";
import "../learn.css";
import "./lab.css";

export default function Lab() {
  const { language } = useSiteLanguage("en");
  const zh = language === "zh";
  const t = (en: string, cn: string) => (zh ? cn : en);
  const [tab, setTab] = useState(0);
  const tabs = [
    { icon: "▭", name: t("Draw boxes", "画框"), note: t("Images", "图像") },
    { icon: "👆", name: t("Tap to label", "点选标注"), note: t("Images", "图像") },
    { icon: "🔍", name: t("Spot mistakes", "找出错误"), note: t("Review", "审核") },
    { icon: "💬", name: t("Read the feeling", "判断情绪"), note: t("Text", "文本") },
  ];
  return (
    <InfoShell>
      <header className="ip-head">
        <span className="ip-eyebrow">{t("Learn", "学习中心")}</span>
        <h1>{t("Visual practice lab", "可视化练习实验室")}</h1>
        <p>{t("Learn by doing. Four short hands-on activities that feel like real annotation work. Nothing is recorded, so experiment freely.", "边做边学。四个简短的动手练习，和真实的标注工作很像。不会记录任何结果，放心尝试。")}</p>
        <p><Link className="ln-jump" href="/learn">← {t("Back to the beginner lesson", "返回入门课程")}</Link></p>
      </header>

      <section className="lb-flow" aria-label={t("How labels teach an AI", "标注如何教会 AI")}>
        <div className="lb-step"><span className="lb-step-ico" aria-hidden="true">🖼️</span><strong>{t("1. A photo", "1. 一张照片")}</strong><small>{t("Raw data with no meaning yet", "还没有含义的原始数据")}</small></div>
        <span className="lb-arrow" aria-hidden="true">→</span>
        <div className="lb-step"><span className="lb-step-ico" aria-hidden="true">🏷️</span><strong>{t("2. Your label", "2. 你的标注")}</strong><small>{t("You say what is in it", "由你说明里面有什么")}</small></div>
        <span className="lb-arrow" aria-hidden="true">→</span>
        <div className="lb-step"><span className="lb-step-ico" aria-hidden="true">🤖</span><strong>{t("3. The AI learns", "3. AI 学习")}</strong><small>{t("It spots the pattern next time", "下次它就能认出规律")}</small></div>
      </section>

      <div className="lb-tabs" role="tablist" aria-label={t("Activities", "练习")}>
        {tabs.map((x, n) => (
          <button key={n} type="button" role="tab" id={`lbt-${n}`} aria-selected={tab === n} aria-controls="lb-panel" className={`lb-tab ${tab === n ? "on" : ""}`} onClick={() => setTab(n)}>
            <span aria-hidden="true">{x.icon}</span><b>{x.name}</b><small>{x.note}</small>
          </button>
        ))}
      </div>
      <section id="lb-panel" role="tabpanel" aria-labelledby={`lbt-${tab}`} className="lb-panel">
        {tab === 0 && <BoxDraw zh={zh} />}
        {tab === 1 && <TapSelect zh={zh} />}
        {tab === 2 && <SpotErrors zh={zh} />}
        {tab === 3 && <SentimentSort zh={zh} />}
      </section>

      <section className="ln-cta">
        <h2>{t("Ready for a real project?", "准备好参加真实项目了吗？")}</h2>
        <p>{t("Create your talent profile, then apply to a project. Each project starts with training.", "创建你的人才档案，然后申请项目。每个项目都从培训开始。")}</p>
        <div className="ln-actions ln-center">
          <Link className="ln-btn ln-btn-light" href="/login?mode=register">{t("Create your talent profile", "创建人才档案")}</Link>
          <Link className="ln-btn ln-btn-outline" href="/learn#practice">{t("Take the knowledge quiz", "做知识测验")}</Link>
        </div>
      </section>
    </InfoShell>
  );
}