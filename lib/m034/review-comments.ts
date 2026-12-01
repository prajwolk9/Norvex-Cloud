import type { M034QuestionSpec } from './protocol';

export type M034CommentTarget = {
  section: 'sp' | 'structure' | 'spp';
  segmentId?: string;
  fieldId?: string;
};

export type M034ReviewComment = M034CommentTarget & {
  id: string;
  text: string;
  reviewerName: string;
  createdAt: string;
};

export const M034_COMMENT_LIMIT = 50;
export const M034_COMMENT_MAX_LENGTH = 1000;

type Localized = { 'zh-CN'?: string; en?: string };
type Section = { segmentId: string; type: string; name: string };
type Field = { fieldId: string; scope: 'sp' | 'spp'; label?: Localized };

export function m034CommentOptions(spec: M034QuestionSpec) {
  const data = spec.definition as { spp?: { segments?: Section[] }; dictionaries?: { fieldDictionary?: Field[] } };
  return { segments: data.spp?.segments ?? [], fields: data.dictionaries?.fieldDictionary ?? [] };
}

export function validM034CommentTarget(value: unknown, spec: M034QuestionSpec): M034CommentTarget | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const {section,segmentId,fieldId} = value as Record<string,unknown>;
  if (section !== 'sp' && section !== 'structure' && section !== 'spp') return null;
  const {segments,fields} = m034CommentOptions(spec);
  if (section === 'sp' ? segmentId !== undefined : typeof segmentId !== 'string' || !segments.some(s => s.segmentId === segmentId)) return null;
  if (fieldId !== undefined && (section === 'structure' || typeof fieldId !== 'string' || !fields.some(f => f.fieldId === fieldId && f.scope === section))) return null;
  return { section, ...(typeof segmentId === 'string' ? {segmentId} : {}), ...(typeof fieldId === 'string' ? {fieldId} : {}) };
}
