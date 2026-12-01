"use client";

import PublicNav from "./PublicNav";
import SiteFooter from "./SiteFooter";
import { useSiteLanguage } from "../useSiteLanguage";
import pages from "../../site/pages.json";
import "../candidate.css";
import "../public-pages.css";
import "./public-content.css";

type L = { en: string; zh?: string };
type Post = { title: L; date: string; summary: L; href?: string };

export default function PublicContentPage({ kind }: { kind: "blog" }) {
  const { language } = useSiteLanguage("en");
  const t = (v?: L) => (v ? (language === "zh" && v.zh ? v.zh : v.en) : "");
  const tl = (v: { en: string; zh: string }) => (language === "zh" ? v.zh : v.en);
  const page = pages[kind];
  const items = pages.blog.posts as unknown as Post[];

  return (
    <div className="rb-public-page">
      <PublicNav variant="talent" />
      <main className="nc-candidate pc-main">
        <header className="pc-head">
          <h1>{tl(page.title)}</h1>
          <p>{tl(page.intro)}</p>
        </header>

        {kind === "blog" && (items.length === 0
          ? <section className="nc-card"><p>{tl(pages.blog.empty)}</p></section>
          : (items as Post[]).map((p) => (
              <article className="nc-card" key={p.title.en}>
                <small>{p.date}</small>
                <h2>{p.href ? <a href={p.href}>{t(p.title)}</a> : t(p.title)}</h2>
                <p>{t(p.summary)}</p>
              </article>
            )))}
      </main>
      <SiteFooter />
    </div>
  );
}