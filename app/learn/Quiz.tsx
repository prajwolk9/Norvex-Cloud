"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { questions } from "./learn-content";

export default function Quiz({ zh }: { zh: boolean }) {
  const i = zh ? 1 : 0;
  const t = (en: string, cn: string) => (zh ? cn : en);
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  const headRef = useRef<HTMLHeadingElement>(null);
  const total = questions.length;
  const q = questions[step];

  function check() {
    if (picked === null || checked) return;
    setChecked(true);
    if (picked === q.answer) setScore(s => s + 1);
  }
  function next() {
    if (step + 1 >= total) { setDone(true); return; }
    setStep(step + 1); setPicked(null); setChecked(false);
    requestAnimationFrame(() => headRef.current?.focus());
  }
  function restart() {
    setStep(0); setPicked(null); setChecked(false); setScore(0); setDone(false);
  }

  if (done) {
    const band = score >= 8 ? 0 : score >= 5 ? 1 : 2;
    const msg = [
      [t("Great start!", "开了个好头！"), t("You already think like an annotator. Browse our projects and apply to the ones that suit you.", "你已经具备标注员的思维。浏览我们的项目，申请适合你的项目吧。")],
      [t("Good effort.", "不错的尝试。"), t("You have the basics. Re-read the lesson above, try the quiz again, and then apply to a project.", "你已掌握基础。请重读上面的课程，再试一次，然后申请项目。")],
      [t("Keep practising.", "继续练习。"), t("Read the lesson above carefully, especially the four habits, then take the quiz again. Everyone starts somewhere.", "请认真阅读上面的课程，尤其是四个习惯，然后再做一次练习。每个人都是从零开始的。")],
    ][band];
    return (
      <div className="ln-result" role="status">
        <p className="ln-score"><strong>{score}</strong> / {total}</p>
        <h3>{msg[0]}</h3>
        <p>{msg[1]}</p>
        <div className="ln-actions">
          <Link className="ln-btn" href="/opportunities">{t("See our projects", "查看项目")}</Link>
          <button type="button" className="ln-btn ln-btn-ghost" onClick={restart}>{t("Try again", "再试一次")}</button>
        </div>
        <p className="ln-fine">{t("This practice quiz is just for you. It is not recorded and does not affect any application.", "这个练习仅供你自己使用，不会被记录，也不影响任何申请。")}</p>
      </div>
    );
  }

  return (
    <div className="ln-quiz">
      <div className="ln-progress" aria-hidden="true"><span style={{ width: `${(step / total) * 100}%` }} /></div>
      <p className="ln-count">{t("Question", "第")} {step + 1} {t("of", "题，共")} {total}{zh ? " 题" : ""}</p>
      <h3 tabIndex={-1} ref={headRef}>{q.q[i]}</h3>
      {q.rule && <p className="ln-rule"><strong>{t("Guideline:", "说明：")}</strong> {q.rule[i]}</p>}
      <fieldset className="ln-options" disabled={checked}>
        <legend className="ln-sr">{t("Choose one answer", "请选择一个答案")}</legend>
        {q.options.map((opt, k) => {
          const state = checked ? (k === q.answer ? "is-right" : k === picked ? "is-wrong" : "") : picked === k ? "is-picked" : "";
          return (
            <label key={k} className={`ln-option ${state}`}>
              <input type="radio" name={`q${step}`} checked={picked === k} onChange={() => setPicked(k)} />
              <span>{opt[i]}</span>
            </label>
          );
        })}
      </fieldset>
      <div aria-live="polite">
        {checked && (
          <div className={`ln-feedback ${picked === q.answer ? "ok" : "no"}`}>
            <strong>{picked === q.answer ? t("Correct!", "答对了！") : t("Not quite.", "不太对。")}</strong> {q.why[i]}
          </div>
        )}
      </div>
      <div className="ln-actions">
        {!checked
          ? <button type="button" className="ln-btn" disabled={picked === null} onClick={check}>{t("Check answer", "检查答案")}</button>
          : <button type="button" className="ln-btn" onClick={next}>{step + 1 >= total ? t("See my result", "查看结果") : t("Next question", "下一题")}</button>}
      </div>
    </div>
  );
}