"use client";

import { useState } from "react";
import { reviewItems, reviewRule } from "./lab-content";

export default function SpotErrors({ zh }: { zh: boolean }) {
  const i = zh ? 1 : 0;
  const t = (en: string, cn: string) => (zh ? cn : en);
  const [flagged, setFlagged] = useState<Set<number>>(new Set());
  const [checked, setChecked] = useState(false);
  const wrongTotal = reviewItems.filter(x => !x.ok).length;
  const hits = [...flagged].filter(k => !reviewItems[k].ok).length;
  const falseAlarms = flagged.size - hits;

  function toggle(k: number) {
    if (checked) return;
    const n = new Set(flagged); n.has(k) ? n.delete(k) : n.add(k); setFlagged(n);
  }
  function reset() { setFlagged(new Set()); setChecked(false); }

  return (
    <div className="lb-act">
      <p className="lb-lead">{t("Quality reviewers check other people’s labels. Tap every item whose label is wrong.", "质量审核员会检查他人的标注。请点选所有标注错误的条目。")}</p>
      <p className="ln-rule">{reviewRule[i]}</p>
      <div className="lb-tiles" role="group" aria-label={t("Labelled items", "已标注的条目")}>
        {reviewItems.map((it, k) => {
          const on = flagged.has(k);
          const state = checked ? (!it.ok && on ? "is-right" : !it.ok ? "is-missed" : on ? "is-wrong" : "") : on ? "is-on" : "";
          return (
            <button key={k} type="button" className={`lb-tile ${state}`} aria-pressed={on} onClick={() => toggle(k)}>
              <span className="lb-emoji" aria-hidden="true">{it.e}</span>
              <span className="lb-chip">{it.label[i]}</span>
              {checked && !it.ok && <small>{it.fix[i]}</small>}
            </button>
          );
        })}
      </div>
      <div aria-live="polite">
        {checked && (
          <div className={`ln-feedback ${hits === wrongTotal && falseAlarms === 0 ? "ok" : "no"}`}>
            <strong>{hits === wrongTotal && falseAlarms === 0 ? t("Sharp eyes!", "眼力真好！") : t("Review done.", "审核完成。")}</strong>{" "}
            {t(`You found ${hits} of ${wrongTotal} mistakes and flagged ${falseAlarms} correct item(s) by mistake.`, `你找出了 ${wrongTotal} 处错误中的 ${hits} 处，另外误标了 ${falseAlarms} 个正确的条目。`)}
          </div>
        )}
      </div>
      <div className="ln-actions">
        {!checked
          ? <button className="ln-btn" type="button" onClick={() => setChecked(true)}>{t("Submit review", "提交审核")}</button>
          : <button className="ln-btn" type="button" onClick={reset}>{t("Try again", "再试一次")}</button>}
      </div>
    </div>
  );
}