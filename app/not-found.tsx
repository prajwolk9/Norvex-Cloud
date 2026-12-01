"use client";

import Link from "next/link";
import SiteFooter from "./components/SiteFooter";
import PublicNav from "./components/PublicNav";
import { useSiteLanguage } from "./useSiteLanguage";
import { useSiteBrand } from "./SiteBrandProvider";
import { siteHomeHref } from "../lib/public-site";
import "./candidate.css";
import "./public-pages.css";

export default function NotFound() {
  const { language } = useSiteLanguage("en");
  const brand = useSiteBrand();
  const zh = language === "zh";
  const homeHref = siteHomeHref(brand);

  return (
    <div className="rb-public-page rb-not-found-page">
      <PublicNav variant="talent" />

      <main className="nc-candidate rb-not-found-container">
        <section className="nc-card rb-not-found-card">
          <p className="nc-eyebrow">404</p>
          <h1>{zh ? "找不到这个页面" : "Page not found"}</h1>
          <p>
            {zh
              ? "链接可能已经更新。你可以返回首页，或查看当前开放的招募机会。"
              : "This link may have changed. Return home or explore current opportunities."}
          </p>
          <div className="nc-actions">
            {homeHref.startsWith("/") ? (
              <Link className="nc-button" href={homeHref}>
                {zh ? "返回人才首页" : "Talent home"}
              </Link>
            ) : (
              <a className="nc-button" href={homeHref}>
                {zh ? "返回人才首页" : "Talent home"}
              </a>
            )}
            <Link className="nc-button nc-button-secondary" href="/opportunities">
              {zh ? "查看招募机会" : "View opportunities"}
            </Link>
          </div>
        </section>

      </main>
      <SiteFooter />
    </div>
  );
}
