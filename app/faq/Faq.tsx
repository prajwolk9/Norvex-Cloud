"use client";

import Link from "next/link";
import InfoShell from "../components/InfoShell";
import { useSiteLanguage } from "../useSiteLanguage";
import "../components/legal.css";

type QA = { q: [string, string]; a: [string, string][]; link?: [string, [string, string]] };
type Group = { title: [string, string]; items: QA[] };

const groups: Group[] = [
  { title: ["Getting started", "开始之前"], items: [
    { q: ["Who can join Norvex Cloud?", "谁可以加入 Norvex Cloud？"],
      a: [["Anyone who is willing to learn and is serious about the work. You do not need a computing or AI background. Many projects need attention to detail, patience and the ability to follow instructions. Some projects ask for particular languages or skills, which are listed on the project page.", "任何愿意学习、认真对待工作的人都可以加入。无需计算机或 AI 背景。许多项目更看重细心、耐心和遵循说明的能力。部分项目会要求特定的语言或技能，项目页面中会注明。"]] },
    { q: ["How do I get started?", "我该如何开始？"],
      a: [["Create your talent profile, then browse the projects and apply to the ones that suit you. For a project you want to join, you attend training, complete a trial task and, if your work meets the requirements, you are enrolled.", "先创建你的人才档案，然后浏览项目并申请适合你的项目。对于想参加的项目，你需要参加培训、完成试做任务，如果你的工作达到要求，就会被正式加入。"]],
      link: ["/how-it-works", ["See the full process", "查看完整流程"]] },
    { q: ["Is there a fee to join?", "加入需要付费吗？"],
      a: [["No. Creating a profile and applying to projects is free.", "不需要。创建档案和申请项目都是免费的。"]] },
  ] },
  { title: ["Projects and work", "项目与工作"], items: [
    { q: ["Is this a job?", "这是一份工作吗？"],
      a: [["It is independent, freelance, task-based and project-based work, not full-time employment. There is no fixed salary, and taking part in one project does not guarantee future work.", "这是独立的、自由职业式的任务和项目制工作，不是全职雇佣。没有固定薪资，参与一个项目也不保证以后一定有工作。"]],
      link: ["/policies", ["Read the contributor policy", "阅读贡献者政策"]] },
    { q: ["How much time will I need?", "我需要投入多少时间？"],
      a: [["During an active project the expectation is generally 4–6 hours per day, confirmed in the project briefing. You choose the hours that suit your day, so please accept only what you can complete accurately and on time.", "在项目进行期间，通常需要每天 4–6 小时，具体以项目说明为准。你可以选择适合自己的时间段，请只接受自己能够准确、按时完成的工作量。"]] },
    { q: ["Can I work on more than one project?", "我可以同时参加多个项目吗？"],
      a: [["Yes, if you can keep up the quality and meet every deadline. Not passing one trial task does not stop you from applying to other projects.", "可以，只要你能保证质量并按时完成。某个试做任务没通过，并不影响你申请其他项目。"]] },
    { q: ["Why can’t I apply to some projects?", "为什么有些项目不能申请？"],
      a: [["Each project has a stage: Ongoing, Upcoming, On hold or Completed. You can apply to projects that are Ongoing or Upcoming. On hold and Completed projects are shown for information.", "每个项目都有一个阶段：进行中、即将开始、暂停或已完成。你可以申请进行中或即将开始的项目；暂停和已完成的项目仅供了解。"]],
      link: ["/opportunities", ["Browse projects", "浏览项目"]] },
  ] },
  { title: ["Payment", "付款"], items: [
    { q: ["How and when am I paid?", "付款方式和时间是怎样的？"],
      a: [["Projects generally follow a three-month cycle for each batch of work: you work in month 1, our team checks the quality in month 2, and payment is processed in month 3 for data that passes. Only approved data is eligible for payment. Rates and units vary by project and are given in the project documents.", "每批工作通常遵循三个月的周期：第 1 个月工作，第 2 个月由团队检查质量，第 3 个月为通过检查的数据付款。只有获批的数据才有资格获得付款。费率和计量单位因项目而异，以项目文件为准。"]],
      link: ["/how-it-works", ["How payment works", "付款说明"]] },
    { q: ["What is the commitment period?", "什么是承诺期？"],
      a: [["It is the period you agree to stay with a project so the work, quality check and payment cycle can finish. Please read it before you commit: leaving early can affect pending payments. The details are on the How it works page and in the Contributor Policy.", "承诺期是你同意参与项目的时间，以便工作、质检和付款周期能够完成。请在加入前阅读：提前离开可能影响待付款项。详情见“工作流程”页面和贡献者政策。"]] },
    { q: ["What if my work needs to be redone?", "如果我的工作需要返工怎么办？"],
      a: [["Rework can be requested while a project is running, or during or after the quality check. Stay available for valid requests and complete them on time.", "返工可能在项目进行期间，或质检期间及之后提出。请对合理的请求保持响应，并按时完成。"]] },
  ] },
  { title: ["Your account and data", "账户与数据"], items: [
    { q: ["Who can see my profile?", "谁能看到我的档案？"],
      a: [["Our administrators and managers can see applications and profiles, and reviewers can see only the work they review. We do not sell your information. The Privacy Policy explains this in full.", "我们的管理员和项目经理可以查看申请和档案，审核人员只能查看他们负责审核的工作。我们不会出售你的信息。隐私政策中有完整说明。"]],
      link: ["/privacy", ["Read the Privacy Policy", "阅读隐私政策"]] },
    { q: ["Can I see my ratings?", "我能看到自己的评分吗？"],
      a: [["Staff may rate contributors after a project to help choose people for future projects. Ratings are internal and are not shown to contributors. If you think something is wrong, contact us and we will review it.", "项目结束后，员工可能会对贡献者评分，用于挑选以后项目的人选。评分仅供内部使用，不向贡献者显示。如果你认为有误，请联系我们，我们会复核。"]] },
    { q: ["How do I delete my account or my data?", "如何删除账户或数据？"],
      a: [["Send us a message through the Contact page and we will help. We may need to keep certain records, for example work that is waiting for payment.", "请通过“联系我们”页面给我们留言，我们会协助处理。部分记录（例如等待付款的工作）我们可能需要保留。"]],
      link: ["/contact", ["Contact us", "联系我们"]] },
    { q: ["I forgot my password or did not get my code.", "我忘记了密码，或没有收到验证码。"],
      a: [["Use “Forgot password” on the sign-in page, and check your spam folder for the verification email. If it still does not arrive, send us a message through the Contact page.", "请在登录页使用“忘记密码”，并检查垃圾邮件文件夹中的验证邮件。如果仍未收到，请通过“联系我们”页面给我们留言。"]] },
  ] },
];

export default function Faq() {
  const { language } = useSiteLanguage("en");
  const i = language === "zh" ? 1 : 0;
  const t = (en: string, zh: string) => (i ? zh : en);
  return (
    <InfoShell>
      <header className="ip-head">
        <span className="ip-eyebrow">{t("FAQ", "常见问题")}</span>
        <h1>{t("Questions people ask us.", "大家常问的问题。")}</h1>
        <p>{t("Quick answers about joining, projects, payment and your data. Can’t find yours? Send us a message.", "关于加入、项目、付款和数据的简短解答。没找到你的问题？给我们留言吧。")}</p>
      </header>
      {groups.map(g => (
        <div className="fq-group" key={g.title[0]}>
          <h2>{g.title[i]}</h2>
          {g.items.map(item => (
            <details className="fq-item" key={item.q[0]}>
              <summary>{item.q[i]}</summary>
              <div className="fq-a">
                {item.a.map((p, k) => <p key={k}>{p[i]}</p>)}
                {item.link && <p><Link href={item.link[0]}>{item.link[1][i]} →</Link></p>}
              </div>
            </details>
          ))}
        </div>
      ))}
      <section className="ip-cta" style={{ justifyItems: "start", textAlign: "left" }}>
        <h2 style={{ color: "#ffffff" }}>{t("Still have a question?", "还有疑问？")}</h2>
        <p>{t("Write to us on the platform and our team will reply by email.", "在平台上给我们留言，我们的团队会通过邮件回复你。")}</p>
        <Link className="ip-btn" href="/contact">{t("Contact us", "联系我们")}</Link>
      </section>
    </InfoShell>
  );
}