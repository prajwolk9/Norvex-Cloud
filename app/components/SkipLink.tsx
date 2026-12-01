"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useSiteLanguage } from "../useSiteLanguage";

function contentTarget(): HTMLElement | null {
  const main = document.querySelector("main");
  if (!main) return null;
  return main.querySelector<HTMLElement>("h1") || main;
}

export default function SkipLink() {
  const { language } = useSiteLanguage("en");
  const pathname = usePathname();
  const link = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    const target = contentTarget();
    if (!link.current) return;
    link.current.hidden = !target;
    link.current.href = target?.id ? `#${target.id}` : "#";
  }, [pathname]);

  return <a
    ref={link}
    className="nc-skip-link"
    href="#"
    onClick={event => {
      const target = contentTarget();
      if (!target) return;
      event.preventDefault();
      if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "start" });
    }}
  >{language === "zh" ? "跳到主要内容" : "Skip to main content"}</a>;
}
