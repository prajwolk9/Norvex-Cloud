"use client";

import Link from "next/link";
import InfoShell from "../components/InfoShell";
import { useSiteLanguage } from "../useSiteLanguage";

export default function HowItWorks() {
  const { language } = useSiteLanguage("en");
  const t = (en: string, zh: string) => (language === "zh" ? zh : en);

  const start = [
    [t("Training", "培训"), t("You attend a training session for the specific project you want to join. It explains the project, the tasks and the requirements. Training is usually held at our office; simpler projects may be taught online through Google Meet.", "你需要参加所选项目的培训，了解项目、任务和要求。培训通常在我们办公室进行；较简单的项目可能通过 Google Meet 在线培训。")],
    [t("Trial task", "试做任务"), t("After training, you complete one or more trial tasks. They show us that you understood the instructions and can meet the project's standards.", "培训后，你需要完成一个或多个试做任务，以证明你理解了说明并能达到项目标准。")],
    [t("Enrollment", "正式加入"), t("Our team reviews your trial tasks. If you meet the requirements, you are approved and enrolled. Training alone does not guarantee enrollment.", "我们的团队会审核你的试做任务。达到要求即可获批并加入项目。仅完成培训不保证加入。")],
  ];
  const cycle = [
    [t("MONTH 1", "第 1 个月"), t("Work", "工作"), t("You complete project tasks during the month you are assigned to work.", "你在被分配的月份内完成项目任务。")],
    [t("MONTH 2", "第 2 个月"), t("Quality check", "质量检查"), t("Our team reviews the data you submitted the previous month for quality and compliance with project requirements.", "我们的团队会审核你上个月提交的数据，检查质量和是否符合项目要求。")],
    [t("MONTH 3", "第 3 个月"), t("Payment", "付款"), t("Payment is processed for data that passes the quality check. Only approved data is eligible for payment.", "通过质量检查的数据将被付款。只有获批的数据才有资格获得付款。")],
  ];

  return (
    <InfoShell>
      <header className="ip-head">
        <span className="ip-eyebrow">{t("How it works", "工作流程")}</span>
        <h1>{t("From training to payment, step by step.", "从培训到付款，一步一步来。")}</h1>
        <p>{t("Here is exactly what to expect when you work on a Norvex Cloud project, including how and when payment happens, so there are no surprises.", "这里清楚说明了参与 Norvex Cloud 项目的流程，包括付款的方式和时间，让你心中有数。")}</p>
        <p><Link href="/learn">{t("New to annotation? Start with our beginner lesson", "刚接触标注？从入门课程开始")} →</Link></p>
      </header>

      <section className="ip-section">
        <h2>{t("1. Training, trial tasks and enrollment", "1. 培训、试做任务与加入项目")}</h2>
        <p className="ip-sub">{t("Every project starts with training, so you are ready before you are officially enrolled.", "每个项目都从培训开始，让你在正式加入之前就已准备就绪。")}</p>
        <div className="ip-steps3">
          {start.map(([title, body], i) => (
            <article className="ip-card" key={title}><span className="ip-num">{i + 1}</span><h3>{title}</h3><p>{body}</p></article>
          ))}
        </div>
      </section>

      <section className="ip-section">
        <h2>{t("2. The work, quality check and payment cycle", "2. 工作、质检与付款周期")}</h2>
        <p className="ip-sub">{t("Projects generally follow a three-month cycle for each batch of work. Working, checking and being paid are separate stages.", "每批工作通常遵循三个月的周期。工作、检查和付款是各自独立的阶段。")}</p>
        <div className="ip-timeline">
          {cycle.map(([tag, title, body]) => (
            <article className="ip-card" key={tag}><span className="ip-tag">{tag}</span><h3>{title}</h3><p>{body}</p></article>
          ))}
        </div>
        <div className="ip-callout info" style={{ marginTop: 16 }}>
          <strong>{t("You don't stop working during the quality check.", "质检期间你不需要停止工作。")}</strong>{" "}
          {t("You can keep completing new tasks while last month's data is being reviewed. Each month's work follows the same cycle. Example: work done in December is checked in January, and approved data is paid in February. Exact timing may depend on the project's schedule.", "在上个月的数据接受审核时，你可以继续完成新的任务。每个月的工作都遵循同样的周期。例如：12 月完成的工作在 1 月质检，通过的数据在 2 月付款。具体时间可能因项目安排而异。")}
        </div>
      </section>

      <section className="ip-section">
        <h2>{t("3. Rework", "3. 返工")}</h2>
        <ul className="ip-list">
          <li>{t("If a check finds errors, the data may be returned to you for correction. Please correct it and resubmit following the instructions.", "如果检查发现错误，数据可能会退回给你修改。请按说明修改并重新提交。")}</li>
          <li>{t("Rework can be requested while the project is running, or during or after the quality check, so stay available for valid requests.", "返工可能在项目进行期间，或质检期间及之后提出，因此请对合理的请求保持响应。")}</li>
          <li>{t("If the same data is rejected a second time, payment for that data is not processed.", "如果同一数据第二次被拒绝，该数据将不予付款。")}</li>
        </ul>
      </section>

      <section className="ip-section">
        <h2>{t("4. Before you commit", "4. 加入前请了解")}</h2>
        <div className="ip-callout">
          <strong>{t("Commitment period.", "承诺期。")}</strong>{" "}
          {t("Before a project begins, every enrolled freelancer states how long they intend to work on it. This helps us plan staffing. If you leave before completing the period you specified, your pending payment will not be processed.", "项目开始前，每位加入的自由职业者需说明打算参与多长时间，以便我们安排人手。如果你在所承诺的期限结束前离开，待付款项将不予处理。")}
        </div>
        <ul className="ip-list" style={{ marginTop: 16 }}>
          <li>{t("The work is independent, freelance and project-based. It is not full-time employment.", "这是独立的、自由职业性质的项目制工作，不是全职雇佣。")}</li>
          <li>{t("During an active project, we generally expect 4–6 hours per day unless the project says otherwise.", "在项目进行期间，我们通常期望每天投入 4–6 小时，除非项目另有说明。")}</li>
          <li>{t("Rates and payment units vary by project and are explained in the project briefing. There is no fixed salary or guaranteed earning, and completing a project does not guarantee another one.", "费率和付款单位因项目而异，并在项目说明中告知。没有固定薪水或保证收入，完成一个项目也不保证获得下一个项目。")}</li>
        </ul>
      </section>

      <section className="ip-cta">
        <h2 style={{ color: "#ffffff" }}>{t("Ready to get started?", "准备好开始了吗？")}</h2>
        <p>{t("Create your profile and we will let you know when a project matches your skills.", "创建你的档案，有匹配你技能的项目时我们会通知你。")}</p>
        <a className="ip-btn" href="/login?mode=register">{t("Create your talent profile", "创建人才档案")}</a>
        <small className="ip-quiet" style={{ color: "#9fb6d6" }}>{t("Please also read our ", "请同时阅读我们的")}<a href="/code-of-conduct" style={{ textDecoration: "underline" }}>{t("Code of Conduct", "行为准则")}</a>{t(" and ", "和")}<a href="/policies" style={{ textDecoration: "underline" }}>{t("Policies", "政策")}</a>.</small>
      </section>
    </InfoShell>
  );
}