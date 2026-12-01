"use client";

import { createContext, createElement, useContext, useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { SITE_BRAND } from "@/site/config";

export type SiteLanguage = "en" | "zh";

const languageStorageKey = "site-language";
const languageEvent = "site-language-change";
let volatileLanguage: SiteLanguage | undefined;
const LanguageContext = createContext<SiteLanguage | undefined>(undefined);
export function SiteLanguageProvider({language, children}: {language: SiteLanguage; children: ReactNode}) {
  const [announcement, setAnnouncement] = useState({text:"",locale:language});
  useEffect(()=>{
    const announce=()=>{const next=currentSiteLanguage(language);setAnnouncement({text:next==='zh'?'语言已切换为中文':'Language switched to English',locale:next});};
    window.addEventListener(languageEvent,announce);
    return()=>window.removeEventListener(languageEvent,announce);
  },[language]);

  return createElement(
    LanguageContext.Provider,
    {value: language},
    children,
    createElement("p", {
      role: "status",
      "aria-live": "polite",
      "aria-atomic": true,
      lang: announcement.locale==='zh'?'zh-CN':'en',
      style: {
        position: "absolute",
        width: "1px",
        height: "1px",
        padding: 0,
        margin: "-1px",
        overflow: "hidden",
        clip: "rect(0,0,0,0)",
        whiteSpace: "nowrap",
        border: 0,
      },
    }, announcement.text),
  );
}
function subscribe(callback: () => void) {
  const storageChanged = () => { volatileLanguage = undefined; callback(); };
  window.addEventListener("storage", storageChanged);
  window.addEventListener(languageEvent, callback);
  return () => {
    window.removeEventListener("storage", storageChanged);
    window.removeEventListener(languageEvent, callback);
  };
}

export function currentSiteLanguage(fallback: SiteLanguage = "en"): SiteLanguage {
  if (typeof window === "undefined") return fallback;
  if (volatileLanguage) return volatileLanguage;
  try {
    const legacyKey = SITE_BRAND.legacyLanguageStorageKey;
    const saved = window.localStorage.getItem(languageStorageKey) || (legacyKey ? window.localStorage.getItem(legacyKey) : null);
    if (saved === "en" || saved === "zh") return saved;
  } catch { /* A blocked browser store must not break navigation. */ }
  return volatileLanguage ?? fallback;
}

export function useSiteLanguage(defaultLanguage: SiteLanguage) {
  const initialLanguage = useContext(LanguageContext) ?? defaultLanguage;
  const getSnapshot = useCallback(() => currentSiteLanguage(initialLanguage), [initialLanguage]);
  const getServerSnapshot = useCallback(() => initialLanguage, [initialLanguage]);
  const language = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    document.documentElement.lang = language === "zh" ? "zh-CN" : "en";
    document.cookie = `site-language=${language}; Path=/; Max-Age=31536000; SameSite=Lax`;
    if (document.querySelector('.nc-candidate, .nc-admin')) {
      const titles: Record<string, [string,string]> = {'/':['Talent recruitment','人才招募'],'/talent':['Talent recruitment','人才招募'],'/login':['Sign in and register','登录与注册'],'/portal':['My workspace','人员中心'],'/admin':['Administration','管理后台'],'/opportunities':['Open opportunities','招募机会']};
      const title=titles[window.location.pathname];
      if(title)document.title=title[language==='zh'?1:0];
    }
  }, [language]);

  function setLanguage(nextLanguage: SiteLanguage) {
    volatileLanguage = nextLanguage;
    try { window.localStorage.setItem(languageStorageKey, nextLanguage); } catch { /* Session preference still works. */ }
    document.cookie = `site-language=${nextLanguage}; Path=/; Max-Age=31536000; SameSite=Lax`;
    window.dispatchEvent(new Event(languageEvent));
  }

  return { language, setLanguage };
}
