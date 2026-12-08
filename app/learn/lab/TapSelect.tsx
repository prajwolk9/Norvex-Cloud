"use client";

import { useState } from "react";
import { tapRounds } from "./lab-content";

export default function TapSelect({ zh }: { zh: boolean }) {
  const i = zh ? 1 : 0;
  const t = (en: string, cn: string) => (zh ? cn : en);
  const [round, setRound] = useState(0);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [checked, setChecked] = useState(false);
  const r = tapRounds[round];
  const wrong = [...picked].filter(k => !r.items[k].yes).length;
  const missed = r.items.filter((it, k) => it.yes && !picked.has(k)).length;
  const perfect = checked && wrong === 0 && missed === 0;

  function toggle(k: number) {
    if (checked) return;
    const n = new Set(picked); n.has(k) ? n.delete(k) : n.add(k); setPicked(n);
  }
  function next() { setRound((round + 1) % tapRounds.length); setPicked(new Set()); setChecked(false); }

  return (
    <div className="lb-act">
      <p className="lb-lead">{t("Selecting every correct item, and nothing extra, is the heart of labelling. Missing items and extra items both count as mistakes.", "标注的核心是：选出所有正确的项，不多也不少。漏选和多选都算错误。")}</p>
      <h3 className="lb-task">{r.prompt[i]}</h3>
      <div className="lb-tiles" role="group" aria-label={r.prompt[i]}>
        {r.items.map((it, k) => {
          const on = picked.has(k);
          const state = checked ? (it.yes && on ? "is-right" : it.yes ? "is-missed" : on ? "is-wrong" : "") : on ? "is-on" : "";
          return (
            <button key={k} type="button" className={`lb-tile ${state}`} aria-pressed={on} onClick={() => toggle(k)}>
              <span className="lb-emoji" aria-hidden="true">{it.e}</span>
              <span>{it.name[i]}</span>
            </button>
          );
        })}
      </div>
      <div aria-live="polite">
        {checked && (
          <div className={`ln-feedback ${perfect ? "ok" : "no"}`}>
            {perfect
              ? <><strong>{t("Perfect!", "完全正确！")}</strong> {t("You found every item and nothing extra.", "你找全了所有项，也没有多选。")}</>
              : <><strong>{t("Almost.", "差一点。")}</strong> {t(`${wrong} wrong pick(s) (red) and ${missed} missed (outlined in green).`, `多选 ${wrong} 个（红色），漏选 ${missed} 个（绿色轮廓）。`)}</>}
          </div>
        )}
      </div>
      <div className="ln-actions">
        {!checked
          ? <button className="ln-btn" type="button" disabled={picked.size === 0} onClick={() => setChecked(true)}>{t("Check", "检查")}</button>
          : <button className="ln-btn" type="button" onClick={next}>{t("Next round", "下一轮")}</button>}
      </div>
    </div>
  );
}