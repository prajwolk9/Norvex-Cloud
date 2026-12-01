"use client";

import { displayContent, skillLabel } from "@/lib/presentation";
import type { Assessment, Attempt } from "@/lib/types";

export type AssessmentView = "library" | "reviews" | "metrics";
export type AssessmentKind = "all" | "basic" | "professional";
export type AssessmentStatus = "all" | "published" | "draft" | "withdrawn";
export type Translate = (en: string, zh: string) => string;

export function assessmentStatus(assessment: Assessment) {
  return assessment.published ? "published" : assessment.draftRevision !== undefined ? "draft" : "withdrawn";
}

export function assessmentStats(assessments: Assessment[], attempts: Attempt[]) {
  const result = new Map(assessments.map(a => [a.id, {submitted: 0, pending: 0, graded: 0, passed: 0}]));
  for (const attempt of attempts) {
    const totals = result.get(attempt.assessmentId);
    if (!totals || attempt.status === "draft") continue;
    totals.submitted++;
    if (attempt.status === "submitted") totals.pending++;
    if (attempt.status === "graded" && typeof attempt.passed === "boolean") {
      totals.graded++;
      if (attempt.passed) totals.passed++;
    }
  }
  return result;
}

type Action = "preview" | "copy" | "edit" | "reviews" | "toggle";
type Props = {
  assessments: Assessment[];
  allCount: number;
  attempts: Attempt[];
  view: "library" | "metrics";
  search: string;
  setSearch: (value: string) => void;
  kind: AssessmentKind;
  setKind: (value: AssessmentKind) => void;
  status: AssessmentStatus;
  setStatus: (value: AssessmentStatus) => void;
  language: "zh" | "en";
  t: Translate;
  busy: boolean;
  onAction: (action: Action, item: Assessment) => void;
};

export default function OpusAssessmentLibrary({
  assessments, allCount, attempts, view, search, setSearch, kind, setKind, status,
  setStatus, language, t, busy, onAction,
}: Props) {
  const totals = assessmentStats(assessments, attempts);
  const statusLabels = {
    published: t("Live", "已上架"),
    draft: t("Draft", "草稿"),
    withdrawn: t("Withdrawn", "已下架"),
  };
  const kindLabels = { all: t("All", "全部"), basic: t("Basic", "基础"), professional: t("Professional", "专业") };
  const labels = {
    title: t("Assessment", "测评"), kind: t("Type", "类型"),
    questions: t("Questions", "题目"), threshold: t("Pass mark", "通过线"),
    submissions: t("Submitted", "已交卷"), pass: t("Pass rate", "通过率"),
    state: t("Status", "状态"), actions: t("Actions", "操作"),
    pending: t("Awaiting review", "待评审"), graded: t("Graded", "已评分"),
  };
  const sum = [...totals.values()].reduce((out, row) => ({
    submitted: out.submitted + row.submitted, pending: out.pending + row.pending,
    graded: out.graded + row.graded, passed: out.passed + row.passed,
  }), {submitted: 0, pending: 0, graded: 0, passed: 0});
  const rate = (passed: number, graded: number) => graded ? `${Math.round(passed / graded * 100)}%` : "—";
  return <section className="opus-library" aria-label={view === "metrics" ? t("Assessment data", "测评数据") : t("Assessment library", "测评题库")}>
    <div className="opus-toolbar" role="group" aria-label={t("Filter assessments", "筛选测评")}>
      <input type="search" aria-label={t("Search assessments", "搜索测评")} placeholder={t("Search by assessment title or skill", "搜索测评名称或技能")} value={search} onChange={e => setSearch(e.target.value)} />
      <div className="opus-segments" role="group" aria-label={labels.kind}>
        {(["all", "basic", "professional"] as const).map(key => <button type="button" key={key} className="rbp-btn" aria-pressed={kind === key} onClick={() => setKind(key)}>{kindLabels[key]}</button>)}
      </div>
      <select aria-label={labels.state} value={status} onChange={e => setStatus(e.target.value as AssessmentStatus)}>
        <option value="all">{t("Status: All", "状态：全部")}</option>
        {Object.entries(statusLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
      <span className="opus-filter-count" aria-live="polite">{t(`${assessments.length} of ${allCount} assessments`, `显示 ${assessments.length} / ${allCount} 项测评`)}</span>
    </div>
    {view === "metrics" && <dl className="opus-metrics">
      <div><dt>{labels.submissions}</dt><dd>{sum.submitted}</dd></div>
      <div><dt>{labels.pending}</dt><dd>{sum.pending}</dd></div>
      <div><dt>{labels.graded}</dt><dd>{sum.graded}</dd></div>
      <div><dt>{labels.pass}</dt><dd>{rate(sum.passed, sum.graded)}</dd></div>
    </dl>}
    {assessments.length === 0 ? <div className="opus-empty">{t("No assessments match these filters.", "没有符合筛选条件的测评。")}</div> :
      <div className="opus-table-wrap" tabIndex={0} role="region" aria-label={t("Assessment table", "测评列表")}>
        <table className="opus-assessment-table" role="table">
          <thead><tr><th scope="col">{labels.title}</th>
            {view === "library" ? <><th scope="col">{labels.kind}</th><th scope="col">{labels.questions}</th><th scope="col">{labels.threshold}</th></> : null}
            <th scope="col">{labels.submissions}</th>
            {view === "metrics" ? <><th scope="col">{labels.pending}</th><th scope="col">{labels.graded}</th></> : null}
            <th scope="col">{labels.pass}</th><th scope="col">{labels.state}</th><th scope="col">{labels.actions}</th>
          </tr></thead>
          <tbody role="rowgroup">{assessments.map(a => {
            const stats = totals.get(a.id)!;
            const state = assessmentStatus(a);
            const scoring = a.questions.some(q => q.type === "choice")
              ? (a.questions.every(q => q.type === "choice") ? t("Auto scored", "自动评分") : t("Mixed", "混合评分"))
              : t("Manual review", "人工评审");
            return <tr key={a.id} role="row">
              <th scope="row"><strong>{displayContent(a.title, language) || t("Untitled draft", "未命名草稿")}{a.isSample && ` · ${t("Sample", "示例")}`}</strong>
                <small>{state === "draft" ? t("Draft", "草稿") : `v${a.version}`}{a.skill && ` · ${skillLabel(a.skill, language)}`}</small></th>
              {view === "library" && <>
                <td data-label={labels.kind}><span className="opus-tag" data-tone={a.kind === "basic" ? "neutral" : "blue"}>{a.kind === "basic" ? kindLabels.basic : kindLabels.professional}</span></td>
                <td data-label={labels.questions}>{a.questions.length}<small>{a.questions.length > 0 ? scoring : "—"}</small></td>
                <td data-label={labels.threshold}>{a.passScore}</td>
              </>}
              <td data-label={labels.submissions}>{stats.submitted}</td>
              {view === "metrics" && <><td data-label={labels.pending}>{stats.pending}</td><td data-label={labels.graded}>{stats.graded}</td></>}
              <td data-label={labels.pass}>{rate(stats.passed, stats.graded)}</td>
              <td data-label={labels.state}><span className="opus-tag" data-tone={state === "withdrawn" ? "red" : state === "draft" ? "neutral" : "green"}>{statusLabels[state]}</span></td>
              <td className="opus-row-actions">
                {view === "metrics" ? <button type="button" className="rbp-btn" disabled={busy || !stats.submitted} onClick={() => onAction("reviews", a)}>{t("View submissions", "查看答卷")}</button> : <>
                  <button type="button" className="rbp-btn" disabled={busy} onClick={() => onAction("preview", a)}>{t("Preview", "预览")}</button>
                  <button type="button" className="rbp-btn" disabled={busy} onClick={() => onAction(state === "draft" ? "edit" : "copy", a)}>{state === "draft" ? t("Continue editing", "继续编辑") : t("Copy as new version", "复制为新版本")}</button>
                  {state !== "draft" && <details>
                    <summary aria-label={t("More assessment actions", "更多测评操作")}>⋯</summary>
                    <div className="opus-action-menu">
                      <button type="button" className="rbp-btn" disabled={busy} onClick={() => onAction("reviews", a)}>{t("View submissions", "查看答卷")}</button>
                      <button type="button" className="rbp-btn" disabled={busy} onClick={e => {
                        e.currentTarget.closest("details")?.removeAttribute("open");
                        onAction("toggle", a);
                      }}>{a.published ? t("Withdraw", "下架") : t("Make available", "重新上架")}</button>
                    </div>
                  </details>}
                </>}
              </td>
            </tr>;
          })}</tbody>
        </table>
      </div>}
    <p className="opus-note">{view === "metrics"
      ? t("Pass rate = passed submissions ÷ graded submissions. Pending submissions and unfinished drafts are excluded from the rate.", "通过率 = 通过的答卷数 ÷ 已评分的答卷数。待评审和未提交的答卷不计入通过率。")
      : t("Published versions keep their original questions and submissions. To revise an assessment, copy it to a new draft before publishing.", "已上架的测评保留原题与答卷。需要修改时，先复制到新草稿，再检查评分和发布范围。")}</p>
  </section>;
}
