"use client";

import { useState } from "react";
import { api } from "@/lib/client";
import { M034_COMMENT_LIMIT, M034_COMMENT_MAX_LENGTH, m034CommentOptions, type M034CommentTarget, type M034ReviewComment } from "@/lib/m034/review-comments";
import type { M034QuestionSpec } from "@/lib/m034/protocol";

type Language = "en" | "zh";

export default function M034ReviewComments({ spec, attemptId, comments, language, editable = false, disabled = false, onSaved }: {
  spec: M034QuestionSpec;
  attemptId: string;
  comments: M034ReviewComment[];
  language: Language;
  editable?: boolean;
  disabled?: boolean;
  onSaved?: (comments: M034ReviewComment[]) => void;
}) {
  const [target, setTarget] = useState<M034CommentTarget>({ section: "sp" });
  const [body, setBody] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const { segments, fields } = m034CommentOptions(spec);
  const t = (en: string, zh: string) => language === "en" ? en : zh;
  const sections = { sp: t("SP global review", "SP 全曲校对"), structure: t("SPP segmentation", "SPP 结构切分"), spp: t("SPP segment annotation", "SPP 分段标注") };
  const fieldName = (id: string) => {
    const field = fields.find(f => f.fieldId === id);
    return (language === "zh" ? field?.label?.["zh-CN"] : field?.label?.en) ?? id.split(".").at(-1);
  };
  const segmentName = (segmentId: string) => {
    const index = segments.findIndex(s => s.segmentId === segmentId);
    if (index < 0) return segmentId;
    const segment = segments[index];
    return t(`Segment ${index + 1} (${segment.type})`, `第 ${index + 1} 段（${segment.type}）`);
  };
  async function add() {
    if (disabled || pending || !body.trim()) return;
    setPending(true);
    setSaved(false);
    setError("");
    try {
      const result = await api<{ comments: M034ReviewComment[] }>(
        "/admin/attempts/" + encodeURIComponent(attemptId) + "/m034-comments", { target, text: body },
      );
      onSaved?.(result.comments);
      setBody("");
      setSaved(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("Could not save the annotation.", "批注保存失败。"));
    } finally {
      setPending(false);
    }
  }

  if (!editable && !comments.length) return null;
  return (
    <section className="rbp-status-line" aria-label={t("Reviewer annotations", "评审批注")}>
      <h3>{t("Reviewer annotations", "评审批注")}</h3>
      {comments.length > 0 && <ul>
        {comments.map(comment => (
          <li key={comment.id}>
            <strong>{sections[comment.section]}{comment.segmentId && " · " + segmentName(comment.segmentId)}
              {comment.fieldId && " · " + fieldName(comment.fieldId)}
            </strong>{" · "}{comment.reviewerName}
            <p className="rbp-prewrap">{comment.text}</p>
          </li>
        ))}
      </ul>}
      {editable && comments.length < M034_COMMENT_LIMIT && (
        <>
          <div className="rbp-row">
            <label>{t("Annotation section", "批注位置")}
              <select value={target.section} disabled={disabled || pending} onChange={event => {
                const section = event.target.value as M034CommentTarget["section"];
                setTarget(section === "sp" ? { section } : { section, segmentId: segments[0]?.segmentId });
                setSaved(false);
              }}>
                <option value="sp">{sections.sp}</option>
                {segments.length > 0 && <><option value="structure">{sections.structure}</option><option value="spp">{sections.spp}</option></>}
              </select>
            </label>
            {target.section !== "sp" && (
              <label>{t("Segment", "段落")}
                <select value={target.segmentId ?? ""} disabled={disabled || pending} onChange={event => setTarget({ ...target, segmentId: event.target.value })}>
                  {segments.map(segment => <option key={segment.segmentId} value={segment.segmentId}>{segmentName(segment.segmentId)}</option>)}
                </select>
              </label>
            )}
            {target.section !== "structure" && (
              <label>{t("Field", "字段")}
                <select value={target.fieldId ?? ""} disabled={disabled || pending} onChange={event => setTarget({ ...target, fieldId: event.target.value || undefined })}>
                  <option value="">{t("Entire section or segment", "整节或整段")}</option>
                  {fields.filter(field => field.scope === target.section).map(field => <option key={field.fieldId} value={field.fieldId}>{fieldName(field.fieldId)}</option>)}
                </select>
              </label>
            )}
          </div>
          <label>{t("Annotation", "批注内容")}
            <textarea value={body} maxLength={M034_COMMENT_MAX_LENGTH} disabled={disabled || pending} onChange={event => { setBody(event.target.value); setSaved(false); }} />
          </label>
          <button type="button" className="rbp-btn" onClick={() => void add()} disabled={disabled || pending || !body.trim()}>
            {t("Save annotation", "保存批注")}
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {saved && <p role="status">{t("Annotation saved. The annotator can view it on their submitted answer.", "批注已保存，标注员可在已交卷的答卷中查看。")}</p>}
    </section>
  );
}
