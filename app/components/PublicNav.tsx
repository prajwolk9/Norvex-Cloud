"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSiteBrand } from "../SiteBrandProvider";
import { useSiteLanguage } from "../useSiteLanguage";
import { companyHomeHref, siteHomeHref } from "../../lib/public-site";
import AccountLink from "./AccountLink";
import BrandLogo from "./BrandLogo";
import LanguageMenu from "./LanguageMenu";
import { useSession } from "../useSession";
import { workspaceHref, workspaceRoleLabel } from "../../lib/public-account";
import "../public-nav-menu.css";

export default function PublicNav({ variant = "talent", accountControl, workspaceTitle }: { variant?: "company" | "talent"; accountControl?: ReactNode; workspaceTitle?: string }) {
  const brand = useSiteBrand();
  const pathname = usePathname() || "";
  const { language } = useSiteLanguage(brand.locale === "zh" ? "zh" : "en");
  const zh = language === "zh";
  const session = useSession();
  const workspaceUser = session.status === "ready" ? session.user : null;
  const workspace = workspaceUser ? workspaceHref(workspaceUser.role) : "/portal";

  const [menuOpen, setMenuOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => { setMenuOpen(false); }, [pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false); };
    const onClick = (e: MouseEvent) => { if (headerRef.current && !headerRef.current.contains(e.target as Node)) setMenuOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onClick); };
  }, [menuOpen]);

  const company = companyHomeHref(brand);
  const talent = siteHomeHref(brand);
  const logoHref = company;

  const items = variant === "company"
    ? [
        { href: company, label: zh ? "公司主页" : "Company" },
        { href: company.endsWith("/") ? `${company}#contact` : `${company}/#contact`, label: zh ? "联系我们" : "Contact" },
        { href: talent, label: zh ? "人才计划" : "Talent" },
      ]
    : [
        { href: talent, label: zh ? "人才计划" : "Talent" },
        { href: "/opportunities", label: zh ? "招募机会" : "Opportunities" },
        { href: "/how-it-works", label: zh ? "工作流程" : "How it works" },
        { href: "/about", label: zh ? "关于我们" : "About" },
        { href: "/blog", label: zh ? "博客" : "Blog" },
        { href: "/contact", label: zh ? "联系我们" : "Contact" },
        { href: workspace, label: workspaceUser ? workspaceRoleLabel(workspaceUser.role, language) : zh ? "人员中心" : "My workspace" },
      ];

  const isItemActive = (href: string) => {
    if (!pathname) return false;
    if (["/opportunities", "/how-it-works", "/about", "/blog", "/contact"].includes(href) && pathname.startsWith(href)) return true;
    if ((href === "/portal" || href === "/admin") && pathname.startsWith(href)) return true;
    if ((href === "/talent" || href === talent) && pathname === "/talent") return true;
    if ((href === "/" || href === company) && pathname === "/" && variant === "company") return true;
    return false;
  };

  return (
    <header id="site-header" ref={headerRef} className={workspaceTitle ? "rb-public-nav opus-workspace-header" : "rb-public-nav"}>
      <div className="rb-public-nav-inner">
        <a className="rb-public-brand" href={logoHref} aria-label={brand.company || brand.name}>
          <BrandLogo name={brand.name} />
        </a>
        {workspaceTitle ? <span className="opus-workspace-name">{workspaceTitle}</span> : <nav id="site-nav-menu" className={`rb-public-nav-links ${menuOpen ? "is-open" : ""}`} aria-label={zh ? "主导航" : "Main navigation"}>
          {items.map((item) => {
            const active = isItemActive(item.href);
            return (
              <a
                key={item.href}
                href={item.href}
                className={`rb-nav-link ${active ? "is-active" : ""}`}
                aria-current={active ? "page" : undefined}
              >
                {item.label}
              </a>
            );
          })}
        </nav>}
        <div className="rb-public-actions">
          <LanguageMenu />
          {accountControl !== undefined ? accountControl : (variant === "talent" || !brand.hideAccountOnCompanyNav) ? <AccountLink className="rb-public-account" /> : null}
          {!workspaceTitle && (
            <button
              type="button"
              className="rb-menu-toggle"
              aria-expanded={menuOpen}
              aria-controls="site-nav-menu"
              aria-label={menuOpen ? (zh ? "关闭菜单" : "Close menu") : (zh ? "打开菜单" : "Open menu")}
              onClick={() => setMenuOpen(o => !o)}
            >
              <span className="rb-menu-bars" aria-hidden="true"><i /><i /><i /></span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}