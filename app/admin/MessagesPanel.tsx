"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { systemText } from "@/lib/presentation";
import { useSiteLanguage } from "../useSiteLanguage";
import "./messages.css";

type Status = "new" | "read" | "replied";
type Topic = "projects" | "payment" | "account" | "partnership" | "other";
type Msg = { id: string; name: string; email: string; topic: Topic; subject: string; message: string; status: Status; createdAt: string; handledBy: string | null; handledAt: string | null };

export default function MessagesPanel() {
  const { language } = useSiteLanguage("en");
  const zh = language === "zh";
  const t = (en: string, cn: string) => (zh ? cn : en);
  const [items, setItems] = useState<Msg[] | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"all" | Status>("new");
  const [busyId, setBusyId] = useState("");

  useEffect(() => {
    let active = true;
    api<{ messages: Msg[] }>("/admin/messages")
      .then(d => { if (active) setItems(d.messages); })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : String(e)); });
    return () => { active = false; };
  }, []);

  const topicLabel = (k: Topic) => ({
    projects: t("Projects and training", "项目与培训"),
    payment: t("Payment", "付款"),
    account: t("My account", "我的账户"),
    partnership: t("Partnership or business", "合作或商务"),
    other: t("Something else", "其他"),
  })[k];
  const statusLabel = (s: Status) => s === "new" ? t("New", "新消息") : s === "read" ? t("Read", "已读") : t("Replied", "已回复");

  async function setStatus(m: Msg, status: Status) {
    setBusyId(m.id); setError("");
    try {
      const res = await api<{ message: Msg }>(`/admin/messages/${m.id}`, { status }, "PATCH");
      setItems(list => (list ?? []).map(x => x.id === m.id ? res.message : x));
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusyId(""); }
  }
  async function remove(m: Msg) {
    if (!window.confirm(t("Delete this message permanently?", "永久删除这条留言？"))) return;
    setBusyId(m.id); setError("");
    try {
      await api(`/admin/messages/${m.id}`, undefined, "DELETE");
      setItems(list => (list ?? []).filter(x => x.id !== m.id));
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusyId(""); }
  }

  const newCount = (items ?? []).filter(m => m.status === "new").length;
  const shown = (items ?? []).filter(m => filter === "all" || m.status === filter);
  const fmt = (iso: string) => new Date(iso).toLocaleString(zh ? "zh-CN" : "en-GB", { dateStyle: "medium", timeStyle: "short" });

  return (
    <section className="rbp-card ms-panel" aria-label={t("Contact messages", "联系留言")}>
      <header className="nc-admin-section-head">
        <h2>{t("Contact messages", "联系留言")} {newCount > 0 && <span className="ms-badge">{newCount} {t("new", "条新")}</span>}</h2>
        <label className="ms-filter"><span>{t("Show", "显示")}</span>
          <select value={filter} onChange={e => setFilter(e.target.value as "all" | Status)}>
            <option value="new">{t("New", "新消息")}</option>
            <option value="read">{t("Read", "已读")}</option>
            <option value="replied">{t("Replied", "已回复")}</option>
            <option value="all">{t("All", "全部")}</option>
          </select></label>
      </header>
      <p className="rbp-muted">{t("Messages sent through the Contact page. Reply from your own email, then mark the message as replied.", "通过“联系我们”页面发送的留言。请用自己的邮箱回复，然后将留言标记为已回复。")}</p>
      {error && <p className="ms-error" role="alert">{systemText(error, language)}</p>}
      {!items && !error && <p role="status">{t("Loading…", "加载中……")}</p>}
      {items && shown.length === 0 && <p className="rbp-muted">{t("No messages here.", "这里没有留言。")}</p>}
      <ul className="ms-list">
        {shown.map(m => (
          <li key={m.id} className={`ms-item ms-${m.status}`}>
            <div className="ms-head">
              <strong>{m.subject}</strong>
              <span className={`ms-status ms-status-${m.status}`}>{statusLabel(m.status)}</span>
            </div>
            <p className="ms-meta">{m.name} · <a href={`mailto:${m.email}`}>{m.email}</a> · {topicLabel(m.topic)} · {fmt(m.createdAt)}</p>
            <p className="ms-body">{m.message}</p>
            <div className="ms-actions">
              <a className="rbp-btn rbp-btn-sm" href={`mailto:${m.email}?subject=${encodeURIComponent("Re: " + m.subject)}`}>{t("Reply by email", "邮件回复")}</a>
              {m.status !== "read" && <button type="button" className="rbp-btn rbp-btn-sm" disabled={busyId === m.id} onClick={() => setStatus(m, "read")}>{t("Mark read", "标为已读")}</button>}
              {m.status !== "replied" && <button type="button" className="rbp-btn rbp-btn-sm" disabled={busyId === m.id} onClick={() => setStatus(m, "replied")}>{t("Mark replied", "标为已回复")}</button>}
              {m.status !== "new" && <button type="button" className="rbp-btn rbp-btn-sm" disabled={busyId === m.id} onClick={() => setStatus(m, "new")}>{t("Mark new", "标为新消息")}</button>}
              <button type="button" className="rbp-btn rbp-btn-sm ms-delete" disabled={busyId === m.id} onClick={() => remove(m)}>{t("Delete", "删除")}</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}