"use client";

import Link from "next/link";
import InfoShell from "../components/InfoShell";
import { useSiteLanguage } from "../useSiteLanguage";
import { type Post, pick, formatDate } from "./posts";
import "./blog.css";

export default function PostView({ post, others }: { post: Post; others: Post[] }) {
  const { language } = useSiteLanguage("en");
  const t = (en: string, zh: string) => (language === "zh" ? zh : en);

  return (
    <InfoShell>
      <article className="bl-article">
        <Link className="bl-back" href="/blog">← {t("All articles", "全部文章")}</Link>
        <header className="bl-head">
          <span className="ip-tag">{pick(post.tag, language)}</span>
          <h1>{pick(post.title, language)}</h1>
          <div className="bl-meta">
            <span>{post.author}</span>
            <span aria-hidden="true">·</span>
            <span>{formatDate(post.date, language)}</span>
            <span aria-hidden="true">·</span>
            <span>{post.readMinutes} {t("min read", "分钟阅读")}</span>
          </div>
        </header>
        <div className="bl-body">
          {post.body.map((b, i) => {
            if (b.type === "h2") return <h2 key={i}>{pick(b, language)}</h2>;
            if (b.type === "ul") return (
              <ul key={i}>{b.items.map((it, j) => <li key={j}>{pick(it, language)}</li>)}</ul>
            );
            return <p key={i}>{pick(b, language)}</p>;
          })}
        </div>
        <div className="bl-actions">
          <Link className="ip-btn" href="/opportunities">{t("See projects", "查看项目")}</Link>
          <Link className="ip-btn ghost" href="/how-it-works">{t("How it works", "工作流程")}</Link>
        </div>
      </article>

      {others.length > 0 && (
        <section className="ip-section">
          <h2>{t("Keep reading", "继续阅读")}</h2>
          <div className="bl-grid">
            {others.map((p) => (
              <article className="bl-card" key={p.slug}>
                <span className="ip-tag">{pick(p.tag, language)}</span>
                <h3><Link href={`/blog/${p.slug}`}>{pick(p.title, language)}</Link></h3>
                <p>{pick(p.summary, language)}</p>
              </article>
            ))}
          </div>
        </section>
      )}
    </InfoShell>
  );
}