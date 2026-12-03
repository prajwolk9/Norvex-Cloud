"use client";

import { useEffect, useState, type FormEvent } from "react";
import InfoShell from "../components/InfoShell";
import { useSiteBrand } from "../SiteBrandProvider";
import { useSiteLanguage } from "../useSiteLanguage";
import { useSession } from "../useSession";
import { api } from "@/lib/client";
import "./contact.css";

const TOPICS = ["projects", "payment", "account", "partnership", "other"] as const;
type Topic = (typeof TOPICS)[number];

export default function Contact() {
  const brand = useSiteBrand();
  const { language } = useSiteLanguage("en");
  const t = (en: string, zh: string) => (language === "zh" ? zh : en);
  const { status, user } = useSession();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState<Topic>("projects");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState(""); // honeypot, left empty by real people
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sentTo, setSentTo] = useState("");

  // Signed-in visitors get their details filled in (only into empty fields).
  useEffect(() => {
    if (status === "ready" && user) {
      setName(n => n || user.name || "");
      setEmail(e => e || user.email || "");
    }
  }, [status, user]);

  const topicLabel: Record<Topic, string> = {
    projects: t("Projects and training", "项目与培训"),
    payment: t("Payment", "付款"),
    account: t("My account", "我的账户"),
    partnership: t("Partnership or business", "合作或商务"),
    other: t("Something else", "其他"),
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      await api("/contact", { name, email, topic, subject, message, website });
      setSentTo(email);
      setSubject(""); setMessage("");
    } catch (e) {
      const raw = e instanceof Error ? e.message : "";
      setError(/too many/i.test(raw)
        ? t("You have sent several messages recently. Please wait a little and try again.", "你最近发送了多条消息，请稍后再试。")
        : /check/i.test(raw)
          ? t("Please check the form: every field is required, and the message needs at least 10 characters.", "请检查表单：所有字段必填，留言至少 10 个字符。")
          : t("Your message could not be sent. Please try again in a moment.", "留言发送失败，请稍后重试。"));
    } finally { setBusy(false); }
  }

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
        <p>{t("Questions about joining, a project, training or your account? Send us a message right here and our team will reply by email.", "对加入、项目、培训或账户有疑问？直接在这里给我们留言，我们的团队会通过邮件回复你。")}</p>
      </header>

      <section className="ct-layout">
        <div className="ct-card">
          {sentTo ? (
            <div className="ct-success" role="status">
              <span className="ct-check" aria-hidden="true">✓</span>
              <h2>{t("Message sent. Thank you!", "留言已发送，谢谢！")}</h2>
              <p>{t("We have received your message and will reply to", "我们已收到你的留言，并将回复到")} <strong>{sentTo}</strong>.</p>
              <button type="button" className="ct-btn ct-btn-ghost" onClick={() => setSentTo("")}>{t("Send another message", "再发一条")}</button>
            </div>
          ) : (
            <form onSubmit={submit} noValidate aria-describedby="ct-note">
              <h2>{t("Send us a message", "给我们留言")}</h2>
              <div className="ct-row">
                <label className="ct-field"><span>{t("Your name", "姓名")}</span>
                  <input value={name} onChange={e => setName(e.target.value)} required maxLength={100} autoComplete="name" /></label>
                <label className="ct-field"><span>{t("Your email", "邮箱")}</span>
                  <input type="email" value={email} onChange={e => setEmail(e.target.value)} required maxLength={200} autoComplete="email" /></label>
              </div>
              <label className="ct-field"><span>{t("Topic", "主题类别")}</span>
                <select value={topic} onChange={e => setTopic(e.target.value as Topic)}>
                  {TOPICS.map(k => <option key={k} value={k}>{topicLabel[k]}</option>)}
                </select></label>
              <label className="ct-field"><span>{t("Subject", "标题")}</span>
                <input value={subject} onChange={e => setSubject(e.target.value)} required minLength={3} maxLength={150} /></label>
              <label className="ct-field"><span>{t("Message", "留言内容")}</span>
                <textarea rows={6} value={message} onChange={e => setMessage(e.target.value)} required minLength={10} maxLength={3000}
                  placeholder={t("Tell us how we can help. If it is about a project, please include its name.", "请告诉我们需要什么帮助。如与某个项目有关，请注明项目名称。")} />
                <small className="ct-count">{message.length} / 3000</small></label>
              <div className="ct-hp" aria-hidden="true"><label>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={e => setWebsite(e.target.value)} /></label></div>
              {error && <p className="ct-error" role="alert">{error}</p>}
              <button type="submit" className="ct-btn" disabled={busy}>{busy ? t("Sending…", "发送中……") : t("Send message", "发送留言")}</button>
              <p id="ct-note" className="ct-note">{t("We use your name and email only to reply to you. Please do not include passwords or payment details.", "我们仅使用你的姓名和邮箱来回复你。请勿在留言中填写密码或付款信息。")}</p>
            </form>
          )}
        </div>

        <aside className="ct-side">
          <div className="ct-card">
            <h3>{t("What happens next", "接下来会怎样")}</h3>
            <ol>
              <li>{t("Your message goes straight to our team.", "你的留言会直接发送给我们的团队。")}</li>
              <li>{t("We reply to the email address you give us.", "我们会回复到你填写的邮箱。")}</li>
              <li>{t("Replies are not instant, so please allow a little time.", "回复可能不会立刻到达，请耐心等待。")}</li>
            </ol>
          </div>
          {brand.supportEmail && <p className="ct-alt">{t("Prefer your own email app? You can also write to", "更习惯用自己的邮箱？也可以写信到")} <strong>{brand.supportEmail}</strong></p>}
        </aside>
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