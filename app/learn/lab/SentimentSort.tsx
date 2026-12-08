"use client";

import { useState } from "react";
import { sentiments, sentimentLabels } from "./lab-content";

export default function SentimentSort({ zh }: { zh: boolean }) {
  const i = zh ? 1 : 0;
  const t = (en: string, cn: string) => (zh ? cn : en);
  const [k, setK] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  const s = sentiments[k];

  function pick(n: number) {
    if (picked !== null) return;
    setPicked(n);
    if (n === s.answer) setScore(x => x + 1);
  }
  function next() {
    if (k + 1 >= sentiments.length) { setDone(true); return; }
    setK(k + 1); setPicked(null);
  }
  function restart() { setK(0); setPicked(null); setScore(0); setDone(false); }

  if (done) {
    return (
      <div className="lb-act">
        <div className="ln-result" role="status">
          <p className="ln-score"><strong>{score}</strong> / {sentiments.length}</p>
          <p>{t("Reading for the overall feeling, and watching for tricky words like “not”, is what makes text labels reliable.", "关注整体情绪，并留意“不”之类的转折词，才能让文本标注可靠。")}</p>
          <div className="ln-actions"><button className="ln-btn" type="button" onClick={restart}>{t("Play again", "再玩一次")}</button></div>
        </div>
      </div>
    );
  }
  return (
    <div className="lb-act">
      <p className="lb-lead">{t("Choose the label for the overall feeling of each message.", "为每条信息的整体情绪选择标签。")}</p>
      <p className="ln-count">{t("Message", "第")} {k + 1} {t("of", "条，共")} {sentiments.length}{zh ? " 条" : ""}</p>
      <blockquote className="lb-quote">{s.text[i]}</blockquote>
      <div className="lb-choices" role="group" aria-label={t("Label", "标签")}>
        {sentimentLabels.map((l, n) => {
          const state = picked === null ? "" : n === s.answer ? "is-right" : n === picked ? "is-wrong" : "";
          return <button key={n} type="button" className={`lb-choice ${state}`} disabled={picked !== null} onClick={() => pick(n)}>{l[i]}</button>;
        })}
      </div>
      <div aria-live="polite">
        {picked !== null && (
          <div className={`ln-feedback ${picked === s.answer ? "ok" : "no"}`}>
            <strong>{picked === s.answer ? t("Correct!", "答对了！") : t("Not quite.", "不太对。")}</strong> {s.why[i]}
          </div>
        )}
      </div>
      <div className="ln-actions">
        {picked !== null && <button className="ln-btn" type="button" onClick={next}>{k + 1 >= sentiments.length ? t("See result", "查看结果") : t("Next", "下一条")}</button>}
      </div>
    </div>
  );
}