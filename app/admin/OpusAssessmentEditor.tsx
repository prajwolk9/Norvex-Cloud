"use client";

import { useEffect, useRef, useState } from "react";
import { displayContent, skillLabel } from "@/lib/presentation";
import type { Assessment, Material, Question } from "@/lib/types";
import type { Translate } from "./OpusAssessmentLibrary";

export type EditorForm = Pick<Assessment, "title" | "description" | "skill" | "passScore" | "maxAttempts" | "questions" | "materials"> & {
  kind: "basic" | "professional";
};
export type AssessmentEditorMode = {kind: "new"} | {kind: "copy" | "edit" | "preview"; id: string};
type Props = {
  mode: AssessmentEditorMode;
  source?: Assessment;
  t: Translate;
  language: "zh" | "en";
  busy: boolean;
  onExit: () => void;
  onDirty: (dirty: boolean) => void;
  onSave: (form: EditorForm, publish: boolean) => void;
};

function initialForm(source?: Assessment): EditorForm {
  return source ? {
    title: source.title, description: source.description, kind: source.kind === "basic" ? "basic" : "professional",
    skill: source.kind === "basic" ? "basic" : source.skill, passScore: source.passScore,
    maxAttempts: source.maxAttempts, questions: source.questions, materials: source.materials,
  } : {title: "", description: "", kind: "professional", skill: "", passScore: 70, maxAttempts: 1, questions: [], materials: []};
}

function secureLink(url?: string) {
  try { const parsed = new URL(url || ""); return parsed.protocol === "https:" ? parsed.href : undefined; }
  catch { return undefined; }
}

function AssessmentPreview({form, t, language}: {form: EditorForm; t: Translate; language: "zh" | "en"}) {
  return <div className="opus-editor-grid">
    <div className="opus-editor-stack">
      {form.materials.length > 0 && <section className="nc-card">
        <h2>{t("Materials", "阅读材料")}</h2>
        {form.materials.map((material, i) => {
          const href = secureLink(material.url);
          return <article key={i} className="opus-preview-material"><h3>{displayContent(material.title, language)}</h3>
            <p>{displayContent(material.body, language)}</p>
            {href && <a href={href} target="_blank" rel="noopener noreferrer">{t("Open material", "打开材料")} ↗</a>}
          </article>;
        })}
      </section>}
      <section className="nc-card">
        <h2>{t("Questions", "作答题目")}</h2>
        {form.questions.length === 0 && <p>{t("No questions yet.", "尚未添加题目。")}</p>}
        {form.questions.map((q, i) => <fieldset key={q.id} className="opus-preview-question">
          <legend>{t(`Question ${i+1} · ${q.maxPoints} pts`, `第 ${i+1} 题 · ${q.maxPoints} 分`)}</legend>
          <p>{displayContent(q.prompt, language) || t("Question prompt not entered", "尚未填写题干")}</p>
          {q.type === "choice" ? q.options?.map((option, n) =>
            <label key={n} className="opus-preview-option"><input type="radio" name={`preview-${q.id}`} />{displayContent(option, language)}</label>
          ) : <textarea rows={3} aria-label={t(`Answer to question ${i+1}`, `第 ${i+1} 题作答`)} placeholder={t("Enter your answer", "输入作答内容")} />}
        </fieldset>)}
      </section>
    </div>
    <aside className="nc-card opus-editor-checks">
      <h2>{t("Assessment details", "测评信息")}</h2>
      <p>{displayContent(form.description, language)}</p>
      <dl><div><dt>{t("Skill", "适用技能")}</dt><dd>{form.skill ? skillLabel(form.skill, language) : "—"}</dd></div>
        <div><dt>{t("Pass mark", "通过线")}</dt><dd>{form.passScore} / 100</dd></div>
        <div><dt>{t("Maximum attempts", "最多作答次数")}</dt><dd>{form.maxAttempts}</dd></div></dl>
      <p className="opus-note">{t("Preview only. It creates no attempt and saves no answers.", "仅用于预览，不会创建答卷或保存作答内容。")}</p>
    </aside>
  </div>;
}

export default function OpusAssessmentEditor({ mode, source, t, language, busy, onExit, onDirty, onSave }: Props) {
  const [form, setForm] = useState(() => initialForm(source));
  const [preview, setPreview] = useState(mode.kind === "preview");
  const [expanded, setExpanded] = useState<string[]>(() => source?.questions[0] ? [source.questions[0].id] : []);
  const heading = useRef<HTMLHeadingElement>(null);
  const isPreviewOnly = mode.kind === "preview";
  const lockedFamily = mode.kind === "copy" || Boolean(source?.copiedFrom);
  const sum = form.questions.reduce((total, q) => total + q.maxPoints, 0);
  const ready = form.title.trim() && form.description.trim() && (form.kind === "basic" || form.skill.trim()) &&
    form.passScore >= 1 && form.passScore <= 100 && form.maxAttempts >= 1 && form.maxAttempts <= 10 &&
    form.questions.length > 0 && sum === 100 && form.questions.every(q => q.prompt.trim() && q.maxPoints >= 1 && q.maxPoints <= 100 &&
      (q.type !== "choice" || (q.options && q.options.length >= 2 && q.options.length <= 8 &&
        q.options.every(x => x.trim()) && new Set(q.options.map(x => x.trim())).size === q.options.length && q.options.some(x => x.trim() === q.answerKey?.trim())))) &&
    form.materials.every(m => m.title.trim() && (!m.url || secureLink(m.url)));

  useEffect(() => { heading.current?.focus(); }, [preview]);
  function patch(change: Partial<EditorForm>) {
    setForm(current => ({...current, ...change}));
    onDirty(true);
  }
  function editQuestion(index: number, change: Partial<Question>) {
    patch({questions: form.questions.map((q, i) => i === index ? {...q, ...change} : q)});
  }
  function editMaterial(index: number, change: Partial<Material>) {
    patch({materials: form.materials.map((m, i) => i === index ? {...m, ...change} : m)});
  }

  return <section className="opus-editor">
    <header className="opus-page-head">
      <div><p className="opus-eyebrow">{t("Skills Assessments", "能力测评")} / {preview ? t("Preview", "预览") : t("Editor", "编辑测评")}</p>
        <h1 ref={heading} tabIndex={-1}>{preview
          ? displayContent(form.title, language) || t("Assessment preview", "测评预览")
          : mode.kind === "new" ? t("New assessment", "新建测评") : t("Edit skills assessment", "编辑能力测评")}</h1>
        <p>{preview
          ? t("What annotators see when answering. Scoring references are omitted.", "这是标注员作答时看到的内容，不展示答案或评审参考。")
          : mode.kind === "copy" && source
            ? t(`Copying ${displayContent(source.title, language)} · v${source.version}. Earlier versions and answers are preserved.`, `复制「${displayContent(source.title, language)}」v${source.version}。旧版题目和答卷保留。`)
            : t("Set up the questions, scoring and materials before publishing.", "设置基本信息、题目、评分和材料，核对后发布。")}</p>
      </div>
      <button type="button" className="rbp-btn" disabled={busy} onClick={preview && !isPreviewOnly ? () => setPreview(false) : onExit}>
        {preview && !isPreviewOnly ? t("Back to editor", "返回编辑") : t("Back to assessment library", "返回题库")}
      </button>
    </header>
    {preview ? <AssessmentPreview form={form} t={t} language={language} /> : <form onSubmit={e => {
      e.preventDefault();
      if (ready && !busy && window.confirm(t("Publish this version and make it available to eligible annotators?", "确认发布此版本，并向符合条件的标注员开放？"))) onSave(form, true);
    }}>
      <div className="opus-editor-grid">
        <div className="opus-editor-stack">
          <section className="nc-card">
            <h2>{t("Basic settings", "基本设置")}</h2>
            <div className="opus-field-grid">
              <label>{t("Assessment title", "测评名称")}<input maxLength={180} required value={form.title} onChange={e => patch({title:e.target.value})} disabled={busy} /></label>
              <label>{t("Type", "测评类型")}<select disabled={busy || lockedFamily} value={form.kind} onChange={e => patch({kind:e.target.value as EditorForm["kind"]})}>
                <option value="basic">{t("Basic", "基础")}</option><option value="professional">{t("Professional", "专业")}</option>
              </select></label>
              {form.kind === "professional" && <label>{t("Skill", "适用技能")}<input maxLength={100} required value={form.skill} onChange={e => patch({skill:e.target.value})} disabled={busy || lockedFamily} /></label>}
              <label>{t("Pass mark (out of 100)", "通过线（满分 100）")}<input type="number" min={1} max={100} required value={form.passScore || ""} onChange={e => patch({passScore:e.target.valueAsNumber || 0})} disabled={busy} /></label>
              <label>{t("Maximum attempts", "最多作答次数")}<input type="number" min={1} max={10} required value={form.maxAttempts || ""} onChange={e => patch({maxAttempts:e.target.valueAsNumber || 0})} disabled={busy} /></label>
            </div>
            <label>{t("Description", "测评说明")}<textarea maxLength={3000} rows={3} required value={form.description} onChange={e => patch({description:e.target.value})} disabled={busy} /></label>
          </section>
          <section className="nc-card">
            <div className="opus-section-head"><h2>{t("Questions and scoring", "题目与评分")}</h2>
              <button type="button" className="rbp-btn" disabled={busy || form.questions.length >= 30} onClick={() => {
                const id = crypto.randomUUID();
                setExpanded(keys => [...keys, id]);
                patch({questions:[...form.questions,{id,prompt:"",type:"text",maxPoints:Math.max(1, 100 - sum)}]});
              }}>{t("+ Add question", "＋ 添加题目")}</button>
            </div>
            {form.questions.length === 0 && <p className="rbp-muted">{t("Add a question to begin.", "添加第一道题目。")}</p>}
            {form.questions.map((q, i) => <details key={q.id} className="opus-editor-question" open={expanded.includes(q.id)} onToggle={e => {
              const open = e.currentTarget.open;
              setExpanded(keys => open === keys.includes(q.id) ? keys : open ? [...keys,q.id] : keys.filter(key => key !== q.id));
            }}>
              <summary>{t(`Question ${i+1} · ${q.maxPoints || 0} pts`, `第 ${i+1} 题 · ${q.maxPoints || 0} 分`)}{q.prompt && <small>{q.prompt}</small>}</summary>
              <div className="opus-question-fields">
                <label>{t("Question prompt", "题干")}<textarea rows={3} maxLength={2000} value={q.prompt} onChange={e => editQuestion(i,{prompt:e.target.value})} disabled={busy} /></label>
                <div className="opus-field-grid">
                  <label>{t("Answer type", "作答方式")}<select value={q.type} onChange={e => editQuestion(i,{type:e.target.value as Question["type"],options:[],answerKey:"",scoringGuide:""})} disabled={busy}><option value="text">{t("Written answer", "文字回答")}</option><option value="choice">{t("Single choice", "单选题")}</option></select></label>
                  <label>{t("Points", "分值")}<input type="number" min={1} max={100} required value={q.maxPoints || ""} onChange={e => editQuestion(i,{maxPoints:e.target.valueAsNumber || 0})} disabled={busy} /></label>
                </div>
                {q.type === "choice" ? <>
                  <label>{t("Choices (one per line)", "选项（每行一个）")}<textarea rows={4} maxLength={4007} value={(q.options || []).join("\n")} onChange={e => editQuestion(i,{options:e.target.value.split("\n")})} disabled={busy} /></label>
                  <label>{t("Correct answer", "正确答案")}<select value={q.answerKey || ""} onChange={e => editQuestion(i,{answerKey:e.target.value})} disabled={busy}>
                    <option value="">{t("Select the correct answer", "选择正确答案")}</option>
                    {[...new Set((q.options || []).map(x => x.trim()).filter(Boolean))].map(option => <option key={option}>{option}</option>)}
                  </select></label>
                </> : <label>{t("Scoring reference (reviewers only)", "评分参考（仅评审可见）")}<textarea rows={3} maxLength={2000} value={q.scoringGuide || ""} onChange={e => editQuestion(i,{scoringGuide:e.target.value})} disabled={busy} /></label>}
                <button type="button" className="rbp-btn rbp-btn-sm" disabled={busy} onClick={() => patch({questions:form.questions.filter((_, n) => n !== i)})}>{t("Remove question", "删除题目")}</button>
              </div>
            </details>)}
          </section>
          <section className="nc-card">
            <div className="opus-section-head"><h2>{t("Materials", "阅读材料")}</h2>
              <button type="button" className="rbp-btn" disabled={busy || form.materials.length >= 20} onClick={() => patch({materials:[...form.materials,{title:"",body:"",url:""}]})}>{t("+ Add material", "＋ 添加材料")}</button>
            </div>
            {form.materials.map((m, i) => <div className="opus-question-fields" key={i}>
              <label>{t("Material title", "材料标题")}<input maxLength={200} value={m.title} onChange={e => editMaterial(i,{title:e.target.value})} disabled={busy} /></label>
              <label>{t("Material text", "材料内容")}<textarea rows={3} maxLength={20000} value={m.body} onChange={e => editMaterial(i,{body:e.target.value})} disabled={busy} /></label>
              <label>{t("HTTPS material link (optional)", "HTTPS 材料链接（选填）")}<input type="url" maxLength={2000} value={m.url || ""} onChange={e => editMaterial(i,{url:e.target.value})} disabled={busy} /></label>
              <button type="button" className="rbp-btn rbp-btn-sm" disabled={busy} onClick={() => patch({materials:form.materials.filter((_, n) => n !== i)})}>{t("Remove material", "删除材料")}</button>
            </div>)}
          </section>
        </div>
        <aside className="nc-card opus-editor-checks"><h2>{t("Before publishing", "发布前核对")}</h2>
          <dl><div><dt>{t("Questions", "题目")}</dt><dd>{form.questions.length}</dd></div>
            <div><dt>{t("Total points", "分值合计")}</dt><dd>{sum} / 100</dd></div><div><dt>{t("Pass mark", "通过线")}</dt><dd>{form.passScore || "—"}</dd></div></dl>
          <p>{t("Score keys and references never appear in the annotator view.", "答案和评分参考不会显示在作答页。")}</p>
          <p>{ready ? t("Required content is complete.", "必填内容已齐全。") : t("Add the required information and make the question points total 100.", "填写必需信息，并将题目分值合计设为 100。")}</p>
          <button type="button" className="rbp-btn" disabled={busy} onClick={() => setPreview(true)}>{t("Preview answer layout", "预览作答版式")}</button>
        </aside>
      </div>
      <div className="opus-editor-dock">
        <span>{mode.kind === "edit" ? t("Saved draft", "草稿已建立") : t("Not yet saved", "尚未保存")}</span>
        <button type="button" className="rbp-btn" disabled={busy} onClick={() => onSave(form, false)}>{t("Save draft", "保存草稿")}</button>
        <button type="submit" className="rbp-btn rbp-btn-primary" disabled={busy || !ready}>{t("Check and publish", "检查并发布")}</button>
      </div>
    </form>}
  </section>;
}
