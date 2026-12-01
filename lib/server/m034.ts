import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import core from '../m034/runtime/m034-core.cjs';
import type { M034QuestionSpec } from '../m034/protocol';
import { m034AnswerId } from '../m034/protocol';

// Server-side M034 wrapper. Reuses the shipped, review-only runtime contract
// (lib/m034/runtime/m034-core.cjs) and never modifies it. The wrapper only adds
// the platform-level gates (fixture-only synthetic audio, known media allowlist),
// stable content hashing, answer identity binding, and the whitelist projection
// used on every assessment read.

export interface M034Issue {
  code: string;
  path: string;
  message?: string;
  messageZh?: string;
  details?: unknown;
}

export interface M034Prepared {
  ok: boolean;
  errors: M034Issue[];
  // Set when ok === true:
  definition?: Record<string, unknown>; // the full validated question stem, as stored
  projected?: Record<string, unknown>; // the candidate whitelist projection
  spec?: M034QuestionSpec; // the candidate-facing spec
  hash?: string; // sha256 of the canonical full definition content
  questionVersionId?: string;
  summary?: string;
  summaryEn?: string;
}

// 128 KiB, matching the import/file-size gate in the admin panel.
export const M034_ANSWER_MAX_BYTES = 131072;

// Only these synthetic fixtures are accepted. Real songs, remote media and
// arbitrary scripts are rejected outright; the server never fabricates a gold
// standard for them.
export const M034_ALLOWED_MEDIA: ReadonlyArray<{ url: string; durationMs: number }> = [
  { url: 'media/tone_30s.wav', durationMs: 30000 },
  { url: 'media/tone_48s.wav', durationMs: 48000 },
];

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

// Stable key-ordered serialization so the same content hashes identically even
// when two JSON payloads serialize object keys in a different order.
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  const obj = value as Record<string, unknown>;
  return '{' + Object.keys(obj).sort().map((key) => JSON.stringify(key) + ':' + canonicalJson(obj[key])).join(',') + '}';
}

export function sha256Content(value: unknown): string {
  return createHash('sha256').update(canonicalJson(value)).digest('hex');
}

function zhText(value: unknown): string {
  if (!isPlainObject(value)) return '';
  if (typeof value['zh-CN'] === 'string') return value['zh-CN'];
  if (typeof value.en === 'string') return value.en;
  const first = Object.values(value).find((entry) => typeof entry === 'string');
  return typeof first === 'string' ? first : '';
}

export function m034Title(definition: unknown): string {
  return isPlainObject(definition) && zhText(definition.title) ? zhText(definition.title) : 'M034 音乐标注操作实训';
}

// Register this owner-supplied recording by identity and digest. It is installed
// in the service's private data directory, outside all build and public assets.
const KPOP_MEDIA = {
  mediaId: 'vfull_000017_t1_v',
  url: 'media/vfull_000017_t1_v.mp3',
  durationMs: 140832,
  mimeType: 'audio/mpeg',
  sha256: '6dbd41b0ef84591991682efb4ecb6722f5c25f7646199c5e6be44c4299856973',
} as const;
export const M034_KPOP_VERSION = 'vfull-000017-t1-v@1';

function isRegisteredSong(def: Record<string, unknown>): boolean {
  return def.projectId === 'M034' && def.questionVersionId === M034_KPOP_VERSION
    && isPlainObject(def.metadata) && def.metadata.fixture === false;
}

export function readM034KpopAudio(mediaId: string): Uint8Array<ArrayBuffer> | null {
  if (mediaId !== KPOP_MEDIA.mediaId) return null;
  const bytes = readFileSync(resolve(process.env.NC_DATA_DIR || '.data', 'm034-media', 'vfull_000017_t1_v.mp3'));
  if (createHash('sha256').update(bytes).digest('hex') !== KPOP_MEDIA.sha256) throw new Error('M034 audio integrity mismatch');
  return new Uint8Array(bytes);
}

function fixtureGate(def: Record<string, unknown>): M034Issue[] {
  if (isRegisteredSong(def) || (isPlainObject(def.metadata) && def.metadata.fixture === true)) return [];
  return [{
    code: 'INVALID_FORMAT', path: '/metadata/fixture',
    message: 'Use a registered training recording or a synthetic demo item.',
    messageZh: '请使用已登记的实训录音或合成音演示题。',
  }];
}

function mediaGate(media: unknown, registeredSong: boolean): M034Issue[] {
  if (!Array.isArray(media) || media.length !== 1) {
    return [{ code: 'MISSING_MEDIA', path: '/media', message: 'One registered audio is required.', messageZh: '本次项目实训要求每题绑定一个已核验音频。' }];
  }
  const problems: M034Issue[] = [];
  for (const item of media) {
    if (!isPlainObject(item)) {
      problems.push({ code: 'TYPE_OBJECT_REQUIRED', path: '/media', message: 'Media entries must be objects.', messageZh: '媒体条目必须是对象。' });
      continue;
    }
    const url = item.url;
    const durationMs = item.durationMs;
    const kind = item.kind;
    const known = kind === 'audio' && (registeredSong
      ? item.mediaId === KPOP_MEDIA.mediaId && url === KPOP_MEDIA.url && durationMs === KPOP_MEDIA.durationMs && item.mimeType === KPOP_MEDIA.mimeType
      : M034_ALLOWED_MEDIA.some((m) => url === m.url && durationMs === m.durationMs));
    if (!known) {
      const allowed = M034_ALLOWED_MEDIA.map((m) => `${m.url}=${m.durationMs}ms`).join(' 或 ');
      problems.push({
        code: 'MISSING_MEDIA',
        path: '/media',
        message: `Media must match the registered recording or an approved synthetic tone (${allowed}).`,
        messageZh: `媒体必须匹配已登记的录音或合成音（${allowed}），请核对路径及曲长。`,
        details: { url, durationMs, kind },
      });
    }
  }
  return problems;
}

function buildSummary(def: Record<string, unknown>, projected: Record<string, unknown>, language: 'zh' | 'en'): string {
  const segments = isPlainObject(projected.spp) && Array.isArray(projected.spp.segments) ? projected.spp.segments : [];
  const fields = isPlainObject(projected.dictionaries) && Array.isArray(projected.dictionaries.fieldDictionary) ? projected.dictionaries.fieldDictionary : [];
  const registered = isRegisteredSong(def);
  return language === 'en'
    ? `${registered ? 'Registered recording' : 'Synthetic demo'} · ${segments.length} segments · ${fields.length} field definitions · Manual review`
    : `${registered ? '已登记实训录音' : '合成音演示题'} · ${segments.length} 段 · ${fields.length} 项字段定义 · 人工评审`;
}

export function prepareM034(definition: unknown): M034Prepared {
  if (!isPlainObject(definition)) {
    return { ok: false, errors: [{ code: 'TYPE_OBJECT_REQUIRED', path: '', message: 'Expected an object.', messageZh: '题目定义必须是对象。' }] };
  }
  const coreValidation = core.validateM034Question(definition) as { ok: boolean; errors: M034Issue[] };
  const gateErrors = [...coreValidation.errors, ...fixtureGate(definition), ...mediaGate(definition.media, isRegisteredSong(definition))];
  if (isRegisteredSong(definition)) {
    const sections = isPlainObject(definition.spp) && Array.isArray(definition.spp.segments) ? definition.spp.segments : [];
    const containsAnswer = [definition.sp, ...sections].some(section =>
      isPlainObject(section) && Object.prototype.hasOwnProperty.call(section, 'referenceAnswer'));
    if (containsAnswer) gateErrors.push({
      code: 'INVALID_FORMAT', path: '/referenceAnswer', message: 'This recording must contain starter annotations only.',
      messageZh: '此录音只允许导入预标注，请移除参考答案。',
    });
  }
  if (gateErrors.length) return { ok: false, errors: gateErrors };

  let projected: Record<string, unknown>;
  try {
    projected = core.projectExamQuestion(definition) as Record<string, unknown>;
  } catch {
    return { ok: false, errors: [{ code: 'INVALID_FORMAT', path: '', message: 'Question projection failed.', messageZh: '题目投影失败。' }] };
  }

  const questionVersionId = typeof definition.questionVersionId === 'string' ? definition.questionVersionId : '';
  const spec: M034QuestionSpec = { runtimeVersion: 'm034-v6', questionVersionId, definition: projected };
  return {
    ok: true,
    errors: [],
    definition,
    projected,
    spec,
    hash: sha256Content(definition),
    questionVersionId,
    summary: buildSummary(definition, projected, 'zh'),
    summaryEn: buildSummary(definition, projected, 'en'),
  };
}

// Read-time whitelist projection. Stored definitions keep the full validated
// stem; every client response (admin included, for runtime playback) gets this.
export function projectM034Definition(definition: unknown): Record<string, unknown> {
  // Invalid persisted data must fail closed; returning a raw definition could
  // expose a reference answer when projection validation fails.
  return core.projectExamQuestion(definition) as Record<string, unknown>;
}

export interface M034AnswerBinding {
  attemptId: string;
  questionVersionId: string;
  userName: string;
  role: string;
  createdAt: string;
}

// Rebind the client-provided answer to server-authoritative identity. The
// client's attemptId/questionVersionId/persona/startedAt are never trusted;
// createdAt and elapsed time are server-owned.
export function normalizeM034Answer(value: Record<string, unknown>, bind: M034AnswerBinding): Record<string, unknown> {
  const answer: Record<string, unknown> = { ...value };
  answer.attemptId = m034AnswerId(bind.attemptId);
  answer.questionVersionId = bind.questionVersionId;
  answer.persona = { displayName: bind.userName, role: bind.role };
  answer.startedAt = bind.createdAt;
  answer.startedMs = Date.parse(bind.createdAt);
  answer.durationMs = Math.max(0, Math.min(86400000, Date.now() - Date.parse(bind.createdAt)));
  delete answer.submittedAt;
  answer.sealed = false;
  return answer;
}

export function validateM034AnswerStructure(value: unknown, question: unknown): { ok: boolean; errors: M034Issue[] } {
  const result = core.validateAnswerStructure(value, question) as { ok: boolean; errors: M034Issue[] };
  return { ok: result.ok, errors: result.errors };
}

export function validateM034CandidateAnswer(value: unknown, question: unknown): { ok: boolean; errors: M034Issue[] } {
  const result = core.validateCandidateAnswer(value, question) as { ok: boolean; errors: M034Issue[] };
  return { ok: result.ok, errors: result.errors };
}

export function sealM034Answer(value: Record<string, unknown>): Record<string, unknown> {
  return core.sealAttempt(value) as Record<string, unknown>;
}

// Merge all validation issues into a single Chinese feedback string, not just
// the first one, so a bad import surfaces the aggregate problem set.
export function formatM034Errors(errors: M034Issue[], limit = errors.length, language: 'en' | 'zh' = 'zh'): string {
  if (language === 'en') {
    return `M034 validation failed (${errors.length}): ${errors.slice(0, limit).map(e => `${e.path || '/'} ${e.code}${e.message ? ': ' + e.message : ''}`).join(' · ')}`;
  }
  const shown = errors.slice(0, limit);
  const lines = shown.map((e) => `${e.path || '/'} ${e.code}${e.messageZh ? '：' + e.messageZh : (e.message ? '：' + e.message : '')}`);
  const suffix = errors.length > limit ? ` 等 ${errors.length} 项` : '';
  return `M034 校验未通过（${errors.length} 项）：` + lines.join('；') + suffix;
}
