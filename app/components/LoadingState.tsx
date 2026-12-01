"use client";

import { useSiteLanguage } from "../useSiteLanguage";
import "../loading-state.css";

export default function LoadingState({ embedded = false }: { embedded?: boolean }) {
  const { language } = useSiteLanguage("en");
  const Container = embedded ? "div" : "main";
  return <Container className={`nc-loading${embedded ? " nc-loading--embedded" : ""}`} role="status" aria-busy="true">
    <p>{language === "zh" ? "正在加载，请稍候…" : "Loading, please wait…"}</p>
    <div className="nc-loading__skeleton" aria-hidden="true">
      <span className="nc-loading__title"/>
      <span className="nc-loading__copy"/>
      <span className="nc-loading__field"/>
      <span className="nc-loading__field"/>
      <span className="nc-loading__button"/>
    </div>
  </Container>;
}
