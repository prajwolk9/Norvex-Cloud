"use client";

import Link from "next/link";
import InfoShell from "../components/InfoShell";
import { useSiteLanguage } from "../useSiteLanguage";
import pages from "../../site/pages.json";
import { posts, pick, formatDate } from "./posts";
import "./blog.css";

export default function BlogIndex() {
  const { language } = useSiteLanguage("en");
  const t = (en: string, zh: string) => (language === "zh" ? zh : en);
  const tl = (v: { en: string; zh: string }) => (language === "zh" ? v.zh : v.en);

  return (
    <InfoShell>
      <header className="ip-head">
        <span className="ip-eyebrow">{t("Blog", "博客")}</span>
        <h1>{tl(pages.blog.title)}</h1>
        <p>{tl(pages.blog.intro)}</p>
      </header>

      {posts.length === 0 ? (
        <section className="ip-card"><p>{tl(pages.blog.empty)}</p></section>
      ) : (
        <section className="bl-grid" aria-label={t("Blog posts", "博客文章")}>
          {posts.map((p) => (
            <article className="bl-card" key={p.slug}>
              <span className="ip-tag">{pick(p.tag, language)}</span>
              <h2><Link href={`/blog/${p.slug}`}>{pick(p.title, language)}</Link></h2>
              <p>{pick(p.summary, language)}</p>
              <div className="bl-meta">
                <span>{formatDate(p.date, language)}</span>
                <span aria-hidden="true">·</span>
                <span>{p.readMinutes} {t("min read", "分钟阅读")}</span>
              </div>
              <Link className="bl-more" href={`/blog/${p.slug}`}>
                {t("Read article", "阅读全文")} <span aria-hidden="true">→</span>
              </Link>
            </article>
          ))}
        </section>
      )}
    </InfoShell>
  );
}