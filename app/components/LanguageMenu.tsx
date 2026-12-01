"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useSiteLanguage, type SiteLanguage } from "../useSiteLanguage";

export const AVAILABLE_LANGUAGES: { code: SiteLanguage; label: string; lang: string }[] = [
  { code: "zh", label: "简体中文", lang: "zh-CN" },
  { code: "en", label: "English", lang: "en" },
];

export default function LanguageMenu() {
  const { language, setLanguage } = useSiteLanguage("en");
  const [open, setOpen] = useState(false);
  const identifier = useId();
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const options = useRef<(HTMLButtonElement | null)[]>([]);
  const focusIndex = useRef(0);
  const selectedIndex = AVAILABLE_LANGUAGES.findIndex((item) => item.code === language);

  useEffect(() => {
    if (!open) return;
    options.current[focusIndex.current]?.focus();
    const closeOutside = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  function closeAndFocus() {
    setOpen(false);
    trigger.current?.focus();
  }

  function menuKeys(event: KeyboardEvent<HTMLDivElement>) {
    const current = options.current.findIndex((option) => option === document.activeElement);
    let target = current;
    if (event.key === "ArrowDown") target = (current + 1) % AVAILABLE_LANGUAGES.length;
    else if (event.key === "ArrowUp") target = (current - 1 + AVAILABLE_LANGUAGES.length) % AVAILABLE_LANGUAGES.length;
    else if (event.key === "Home") target = 0;
    else if (event.key === "End") target = AVAILABLE_LANGUAGES.length - 1;
    else if (event.key === "Escape") {
      event.preventDefault();
      closeAndFocus();
      return;
    } else if (event.key === "Tab") {
      setOpen(false);
      return;
    } else return;
    event.preventDefault();
    options.current[target]?.focus();
  }

  return (
    <div className="rb-language-picker" ref={container}>
      <button
        id={`${identifier}-trigger`}
        ref={trigger}
        type="button"
        className="rb-language-trigger"
        aria-label={language === "zh" ? "选择语言" : "Choose language"}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${identifier}-menu` : undefined}
        onClick={() => {
          focusIndex.current = selectedIndex;
          setOpen(!open);
        }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          event.preventDefault();
          focusIndex.current = event.key === "ArrowUp" ? AVAILABLE_LANGUAGES.length - 1 : 0;
          setOpen(true);
        }}
      >
        <span className="rb-language-glyph" aria-hidden="true">文<span>A</span></span>
        <span className="rb-language-chevron" aria-hidden="true" />
      </button>
      {open && (
        <div
          id={`${identifier}-menu`}
          role="menu"
          aria-labelledby={`${identifier}-trigger`}
          className="rb-language-menu"
          onKeyDown={menuKeys}
        >
          <p className="rb-language-menu-heading">{language === "zh" ? "语言" : "Language"}</p>
          {AVAILABLE_LANGUAGES.map((item, index) => (
            <button
              key={item.code}
              ref={(element) => { options.current[index] = element; }}
              type="button"
              role="menuitemradio"
              aria-checked={item.code === language}
              lang={item.lang}
              onClick={() => {
                setLanguage(item.code);
                closeAndFocus();
              }}
            >
              <span>{item.label}</span>
              {item.code === language && <span aria-hidden="true">✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
