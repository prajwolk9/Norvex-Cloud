"use client";

import { useSiteBrand } from "../SiteBrandProvider";
import { useSiteLanguage } from "../useSiteLanguage";
import { companyHomeHref } from "../../lib/public-site";
import BrandLogo from "./BrandLogo";
import "./info-pages.css";

export default function SiteFooter({ copyright }: { copyright?: string }) {
  const brand = useSiteBrand();
  const { language } = useSiteLanguage("en");
  const zh = language === "zh";
  const links = [
    { href: "/about", label: zh ? "关于我们" : "About" },
    { href: "/how-it-works", label: zh ? "工作流程" : "How it works" },
    { href: "/learn", label: zh ? "学习中心" : "Learn" },
    { href: "/team", label: zh ? "团队" : "Team" },
    { href: "/code-of-conduct", label: zh ? "行为准则" : "Code of Conduct" },
    { href: "/policies", label: zh ? "政策" : "Policies" },
    { href: "/faq", label: zh ? "常见问题" : "FAQ" },
    { href: "/privacy", label: zh ? "隐私政策" : "Privacy" },
    { href: "/terms", label: zh ? "使用条款" : "Terms" },
    { href: "/contact", label: zh ? "联系我们" : "Contact" },
  ];
  return (
    <footer id="site-footer" className="rb-site-footer">
      <div className="rb-site-footer-inner">
        <a href={companyHomeHref(brand)} aria-label={brand.company || brand.name}>
          <BrandLogo name={brand.name} />
        </a>
        <nav className="rb-footer-links" aria-label={zh ? "页脚导航" : "Footer"}>
          {links.map((l) => <a key={l.href} href={l.href}>{l.label}</a>)}
        </nav>
        <small>© {new Date().getFullYear()} {copyright || brand.company}</small>
      </div>
    </footer>
  );
}