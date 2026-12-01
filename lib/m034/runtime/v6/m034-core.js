/**
 * M034 core — corrected, dependency-free data contract + runtime logic.
 *
 * 状态：可审核草稿原型。仅用于离线审核演示，不接入正式平台。
 * 本文件把 data-design 草案中已确认的问题按协调者清单修正，并把
 * source-adapter-review 已核实的客户配置语义（mode/required/verdict/
 * aggregatable/vocal_present）实现为可配置规则。
 *
 * UMD：浏览器挂到 globalThis.M034；Node 下 module.exports。
 * 不执行任何客户代码，不使用 innerHTML 拼接导入内容（UI 层用 textContent）。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    var ns = root.M034 = root.M034 || {};
    var out = factory();
    Object.keys(out).forEach(function (k) { ns[k] = out[k]; });
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // ---------------------------------------------------------------------------
  // 常量与可配置规则
  // ---------------------------------------------------------------------------

  var SCHEMA_VERSION = 'm034.question.v1';
  var ANSWER_SCHEMA_VERSION = 'm034.answer.v1';
  var PROJECT_ID = 'M034';

  var VERDICTS = ['correct', 'supplement', 'wrong'];
  var MODES = ['replace', 'judge_only', 'passthrough'];
  var REQUIRED_MODES = ['always', 'vocal_present', null];

  // 客户已核实：judge_only 只判字段（tempo/era/mix_fx）；判错即删除该值。
  var SEGMENT_TYPES = [
    'intro', 'verse', 'preChorus', 'chorus', 'bridge', 'outro',
    'instrumentalSolo', 'interlude', 'hook', 'other'
  ];

  // 可配置默认规则。题目顶层可选 rules 覆盖。
  var DEFAULT_RULES = {
    vocalPresence: {
      sourceFieldKey: 'sound_info',
      excludeValues: ['instrumental', 'non vocal', 'non-vocal', 'no vocal', 'none'],
      missingMeansVocal: false
    },
    bpmRange: { min: 30, max: 200 },
    aggregatableKeys: ['bpm', 'meter', 'tonality'],
    linkageExcludedKeys: ['arrangement_density', 'energy', 'melodic_contour', 'groove'],
    supplementKeepsOriginal: true,
    judgeOnlyWrongDeletesValue: true,
    requireFirstNonMissingSegmentValue: true,
    maxSegments: 200,
    maxFields: 200,
    maxMedia: 20
  };

  function mergeRules(overrides) {
    var out = JSON.parse(JSON.stringify(DEFAULT_RULES));
    if (!overrides || typeof overrides !== 'object') return out;
    try {
      if (overrides.vocalPresence) Object.assign(out.vocalPresence, overrides.vocalPresence);
      if (overrides.bpmRange) Object.assign(out.bpmRange, overrides.bpmRange);
      if (Array.isArray(overrides.aggregatableKeys)) out.aggregatableKeys = overrides.aggregatableKeys.slice();
      if (Array.isArray(overrides.linkageExcludedKeys)) out.linkageExcludedKeys = overrides.linkageExcludedKeys.slice();
      if (typeof overrides.supplementKeepsOriginal === 'boolean') out.supplementKeepsOriginal = overrides.supplementKeepsOriginal;
      if (typeof overrides.judgeOnlyWrongDeletesValue === 'boolean') out.judgeOnlyWrongDeletesValue = overrides.judgeOnlyWrongDeletesValue;
      if (typeof overrides.requireFirstNonMissingSegmentValue === 'boolean') out.requireFirstNonMissingSegmentValue = overrides.requireFirstNonMissingSegmentValue;
    } catch (e) { /* keep defaults */ }
    return out;
  }

  function questionRules(question, overrides) {
    var own = question && question.rules || {};
    var additional = overrides || {};
    return mergeRules(Object.assign({}, own, additional, {
      vocalPresence: Object.assign({}, own.vocalPresence, additional.vocalPresence),
      bpmRange: Object.assign({}, own.bpmRange, additional.bpmRange)
    }));
  }

  // ---------------------------------------------------------------------------
  // 基础工具
  // ---------------------------------------------------------------------------

  function isPlainObject(value) {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
    var proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
  }
  function hasOwn(object, key) {
    return Object.prototype.hasOwnProperty.call(object, key);
  }
  function pointer(base, key) {
    var escaped = String(key).replace(/~/g, '~0').replace(/\//g, '~1');
    return base + '/' + escaped;
  }
  function deepEqual(left, right) {
    if (Object.is(left, right)) return true;
    if (Array.isArray(left) && Array.isArray(right)) {
      return left.length === right.length && left.every(function (v, i) { return deepEqual(v, right[i]); });
    }
    if (isPlainObject(left) && isPlainObject(right)) {
      var lk = Object.keys(left), rk = Object.keys(right);
      return lk.length === rk.length && lk.every(function (k) { return hasOwn(right, k) && deepEqual(left[k], right[k]); });
    }
    return false;
  }
  function clone(value) {
    return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  }

  // 正则（与 schema 保持同源）
  var QUESTION_ID_RE = /^[a-z0-9][a-z0-9._-]{2,63}$/;
  var VERSIONED_ID_RE = /^[a-z0-9][a-z0-9._-]{2,63}@[1-9][0-9]*$/;
  var FIELD_ID_RE = /^(?:sp|spp)\.[a-z][A-Za-z0-9_]{1,63}$/;
  var SIMPLE_ID_RE = /^[a-z0-9][a-z0-9._-]{1,63}$/;
  var DICTIONARY_ID_RE = /^[a-z][A-Za-z0-9._-]{1,63}$/;
  var OPTION_VALUE_RE = /^[A-Za-z0-9][A-Za-z0-9 ._/-]{0,63}$/;
  var SEMVER_RE = /^[0-9]+\.[0-9]+\.[0-9]+$/;
  var LOCALE_RE = /^(?:zh-CN|en|[a-z]{2}(?:-[A-Z]{2})?)$/;
  var ISO_DATE_TIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
  var SHA256_RE = /^[a-f0-9]{64}$/;
  var MIME_RE = /^(?:audio|video|image)\/[a-z0-9][a-z0-9.+-]*$/i;
  var ATTEMPT_ID_RE = /^m034-attempt-[a-z0-9][a-z0-9._-]{2,63}$/;

  // ---------------------------------------------------------------------------
  // 安全媒体相对路径（拒绝远程 URL、../、协议相对、javascript/data/html 等）
  // ---------------------------------------------------------------------------

  var FORBIDDEN_URL_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/i;      // any scheme
  var CONTROL_CHARS_RE = /[\x00-\x1f\x7f]/;

  function isSafeMediaPath(value) {
    if (typeof value !== 'string') return false;
    var v = value.trim();
    if (!v || v !== value) return false;
    if (FORBIDDEN_URL_RE.test(v)) return false;               // http:, https:, data:, javascript:, blob:, file: ...
    if (/^\/\//.test(v)) return false;                        // protocol-relative
    if (/^\//.test(v) || /^[a-zA-Z]:\\/.test(v)) return false; // absolute root / windows drive
    if (v.indexOf('..') !== -1) return false;                 // traversal (conservative)
    if (/\\/.test(v)) return false;                           // backslash separators
    if (CONTROL_CHARS_RE.test(v)) return false;
    if (/^([a-z0-9-]+\.)+[a-z]{2,}(\/.*)?$/i.test(v)) return false; // domain-like
    if (/^\d{1,3}(\.\d{1,3}){3}/.test(v)) return false;       // ip-like
    if (/\.(?:html?|js|mjs|svg|css)$/i.test(v)) return false; // non-media / executable-suspect suffixes
    return true;
  }

  // ---------------------------------------------------------------------------
  // 校验收集器
  // ---------------------------------------------------------------------------

  var MESSAGES = {
    TYPE_OBJECT_REQUIRED: ['Expected an object.', '此处必须是对象。'],
    TYPE_ARRAY_REQUIRED: ['Expected an array.', '此处必须是数组。'],
    TYPE_STRING_REQUIRED: ['Expected a string.', '此处必须是字符串。'],
    TYPE_BOOLEAN_REQUIRED: ['Expected a boolean.', '此处必须是布尔值。'],
    TYPE_INTEGER_REQUIRED: ['Expected an integer.', '此处必须是整数。'],
    UNKNOWN_FIELD: ['Unknown field is not allowed here.', '此处不允许该未知字段。'],
    MISSING_FIELD: ['Required field is missing.', '缺少必填字段。'],
    INVALID_FORMAT: ['Value has an invalid format.', '值格式无效。'],
    VALUE_OUT_OF_RANGE: ['Value is outside the allowed range.', '值超出允许范围。'],
    DUPLICATE_ID: ['Duplicate identifier.', '标识符重复。'],
    EMPTY_LIST: ['List must not be empty.', '列表不能为空。'],
    UNSUPPORTED_SCHEMA_VERSION: ['Unsupported schema version.', '不支持的 schema 版本。'],
    PROJECT_MISMATCH: ['Project identifier does not match this schema.', '项目标识与本 schema 不匹配。'],
    VERSION_MISMATCH: ['Version reference is incompatible or inconsistent.', '版本引用不兼容或不一致。'],
    INVALID_DURATION: ['Invalid time or duration.', '时间或时长无效。'],
    MISSING_MEDIA: ['Referenced media is missing or unsafe.', '引用的媒体不存在或不安全。'],
    UNKNOWN_REFERENCE: ['Reference does not exist.', '引用目标不存在。'],
    INVALID_OPTION: ['Value is not an allowed option.', '值不在允许的选项中。'],
    INVALID_CONDITION: ['Invalid applicability condition.', '适用条件无效。'],
    INVALID_CONDITION_SCOPE: ['Condition references a field from an invalid scope.', '条件引用了不允许的作用域字段。'],
    CONDITION_CYCLE: ['Applicability conditions contain a cycle.', '适用条件存在循环引用。'],
    SCOPE_MISMATCH: ['Field scope does not match its identifier prefix.', '字段作用域与标识前缀不一致。'],
    INVALID_REVIEW_OUTCOME: ['Unsupported review outcome.', '不支持的评审结论。'],
    OUTCOME_NOT_ALLOWED: ['This field does not allow the chosen verdict.', '该字段不允许所选的判定值。'],
    REVISED_VALUE_REQUIRED: ['A revised value is required for this verdict.', '该判定必须提供修订值。'],
    REVISED_VALUE_NOT_CHANGED: ['The revised value must differ from the original value.', '修订值必须不同于原值。'],
    REVISED_VALUE_NOT_ALLOWED: ['A revised value is not allowed for this verdict/mode.', '该判定/模式不允许修订值。'],
    SCORING_WEIGHT_MISMATCH: ['Inline scoring weights do not add up to maxScore.', '内联评分权重合计不等于 maxScore。'],
    INLINE_WEIGHTS_FORBIDDEN: ['Inline weights are not allowed when scoring comes from server config.', '评分配置来自服务端时不允许内联权重。'],
    SEQUENCE_ORDER: ['Segments are not ordered by start time.', '段落未按开始时间排序。'],
    SEGMENT_OVERLAP: ['Segments overlap.', '段落时间发生重叠。'],
    UNSAFE_MEDIA_URL: ['Media URL is unsafe.', '媒体 URL 不安全。'],
    SEGMENT_FIELD_NOT_ALLOWED: ['Segment fieldIds references a field that is not a valid spp field.', '段落 fieldIds 引用了无效的 spp 字段。'],
    ANSWER_UNKNOWN_FIELD: ['Answer references an unknown field.', '答案引用了未知字段。'],
    ANSWER_MISSING_VERDICT: ['Applicable field has no verdict.', '适用字段未判定。'],
    ANSWER_SCOPE_MISMATCH: ['Answer field scope mismatch.', '答案字段作用域不匹配。'],
    ANSWER_BPM_RANGE: ['Revised BPM must be an integer within the configured range.', '修订 BPM 必须是配置范围内的整数。'],
    ANSWER_EMPTY_REQUIRED: ['Required field final value is empty.', '必填字段最终值为空。'],
    ANSWER_AGGREGATE_FIRST_SEGMENT: ['Aggregation requires the first non-missing segment to carry a value.', '聚合要求第一个非 missing 段落有值。'],
    ANSWER_STRUCTURE_UNFINISHED: ['Segment structure is unfinished (zero or missing duration).', '段落结构未完成（时长为零或缺失）。'],
    ATTEMPT_SEALED: ['Attempt is sealed and cannot be modified.', '答卷已封存，不可修改。'],
    IFRAME_ORIGIN: ['Host message origin is not allowed.', '宿主消息 origin 不在白名单。'],
    IFRAME_SOURCE: ['Message source is not the trusted host.', '消息来源不是受信任宿主。'],
    IFRAME_NONCE: ['Host message nonce mismatch.', '宿主消息 nonce 不匹配。'],
    IFRAME_SCHEMA: ['Host message schema/id/version mismatch.', '宿主消息 schema/id/version 不匹配。'],
    IFRAME_SELF_REPORT: ['HTML self-reported identity/score is rejected.', '拒绝 HTML 自报身份/分数。']
  };

  function messagePair(code) {
    return MESSAGES[code] || [code, code];
  }
  function createCollector() {
    var errors = [], warnings = [];
    function add(severity, code, path, details) {
      var pair = messagePair(code);
      var issue = { severity: severity, code: code, path: path || '', message: pair[0], messageZh: pair[1] };
      if (details !== undefined) issue.details = details;
      (severity === 'error' ? errors : warnings).push(issue);
    }
    return {
      errors: errors,
      warnings: warnings,
      error: function (code, path, details) { add('error', code, path, details); },
      warning: function (code, path, details) { add('warning', code, path, details); },
      finish: function (summary) {
        var order = function (a, b) {
          return String(a.path).localeCompare(String(b.path)) || a.code.localeCompare(b.code) || a.message.localeCompare(b.message);
        };
        errors.sort(order); warnings.sort(order);
        summary = summary || {};
        return {
          ok: errors.length === 0,
          errors: errors, warnings: warnings,
          summary: Object.assign({ errorCount: errors.length, warningCount: warnings.length }, summary)
        };
      }
    };
  }
  function checkUnknownKeys(collector, value, allowedKeys, path) {
    if (!isPlainObject(value)) return;
    var allowed = allowedKeys instanceof Set ? allowedKeys : new Set(allowedKeys);
    Object.keys(value).forEach(function (key) {
      if (!allowed.has(key)) collector.error('UNKNOWN_FIELD', pointer(path, key), { key: key });
    });
  }
  function requireKeys(collector, value, keys, path) {
    if (!isPlainObject(value)) return;
    keys.forEach(function (key) {
      if (!hasOwn(value, key) || value[key] === undefined) collector.error('MISSING_FIELD', pointer(path, key), { key: key });
    });
  }
  function expectString(collector, value, path, options) {
    options = options || {};
    if (typeof value !== 'string') { collector.error('TYPE_STRING_REQUIRED', path); return false; }
    var min = options.min !== undefined ? options.min : 1;
    var max = options.max !== undefined ? options.max : 20000;
    if (value.length < min || value.length > max) { collector.error('VALUE_OUT_OF_RANGE', path, { min: min, max: max, actual: value.length }); return false; }
    if (options.pattern && !options.pattern.test(value)) { collector.error('INVALID_FORMAT', path, { pattern: String(options.pattern) }); return false; }
    return true;
  }
  function expectBoolean(collector, value, path) {
    if (typeof value !== 'boolean') { collector.error('TYPE_BOOLEAN_REQUIRED', path); return false; }
    return true;
  }
  function expectInteger(collector, value, path, min, max) {
    if (!Number.isInteger(value)) { collector.error('TYPE_INTEGER_REQUIRED', path); return false; }
    if ((min !== undefined && value < min) || (max !== undefined && value > max)) {
      collector.error('VALUE_OUT_OF_RANGE', path, { min: min, max: max, actual: value });
      return false;
    }
    return true;
  }
  function expectArray(collector, value, path, min, max) {
    if (!Array.isArray(value)) { collector.error('TYPE_ARRAY_REQUIRED', path); return false; }
    if (value.length < min || value.length > max) { collector.error('VALUE_OUT_OF_RANGE', path, { min: min, max: max, actual: value.length }); return false; }
    return true;
  }
  function isIsoDateTime(value) {
    return typeof value === 'string' && ISO_DATE_TIME_RE.test(value) && Number.isFinite(Date.parse(value));
  }

  // ---------------------------------------------------------------------------
  // 本地化文本
  // ---------------------------------------------------------------------------

  function validateLocalizedText(value, path, collector, maxLength) {
    if (!isPlainObject(value)) { collector.error('TYPE_OBJECT_REQUIRED', path); return false; }
    var keys = Object.keys(value);
    if (keys.length === 0) { collector.error('EMPTY_LIST', path); return false; }
    var ok = true;
    keys.forEach(function (key) {
      var cp = pointer(path, key);
      if (!LOCALE_RE.test(key)) { collector.error('INVALID_FORMAT', cp, { reason: 'locale', key: key }); ok = false; }
      if (!expectString(collector, value[key], cp, { min: 1, max: maxLength || 5000 })) ok = false;
    });
    return ok;
  }

  function localeText(value, locale) {
    if (!value || typeof value !== 'object') return '';
    if (value[locale]) return value[locale];
    if (value['zh-CN']) return value['zh-CN'];
    if (value['en']) return value['en'];
    var keys = Object.keys(value);
    return keys.length ? value[keys[0]] : '';
  }

  // ---------------------------------------------------------------------------
  // 判定值 / 字段最终值
  // ---------------------------------------------------------------------------

  function normalizeVerdict(v) {
    // 兼容旧草案别名，但规范值是 correct/supplement/wrong。
    if (v === 'correct_with_addition') return 'supplement';
    if (v === 'incorrect') return 'wrong';
    return v;
  }

  function normalizeToken(v) {
    return String(v == null ? '' : v).trim().toLowerCase();
  }

  // vocal_present：来自对应 scope sound_info 的最终值。
  function isVocalPresent(soundInfoFinalValue, rules) {
    rules = rules || DEFAULT_RULES;
    if (soundInfoFinalValue === undefined || soundInfoFinalValue === null) {
      return !!rules.vocalPresence.missingMeansVocal;
    }
    var exclude = rules.vocalPresence.excludeValues.map(normalizeToken);
    var values = Array.isArray(soundInfoFinalValue) ? soundInfoFinalValue : [soundInfoFinalValue];
    for (var i = 0; i < values.length; i++) {
      if (values[i] !== '' && values[i] != null && exclude.indexOf(normalizeToken(values[i])) === -1) {
        return true;
      }
    }
    return false;
  }

  // 单字段最终值（等价重写客户 Hx 语义，可配置）。
  function finalValueForField(field, answer, originalValue, rules) {
    rules = rules || DEFAULT_RULES;
    var mode = field.mode || 'replace';
    var verdict = normalizeVerdict(answer && answer.verdict != null ? answer.verdict : 'pending');
    if (mode === 'passthrough') return clone(originalValue);
    if (verdict === 'wrong' && mode === 'judge_only') {
      return rules.judgeOnlyWrongDeletesValue ? (Array.isArray(originalValue) ? [] : '') : clone(originalValue);
    }
    if (verdict === 'correct' || verdict === 'pending') return clone(originalValue);
    if (verdict === 'supplement') {
      if (!rules.supplementKeepsOriginal) return clone(answer && answer.revisedValue);
      var base = Array.isArray(originalValue) ? originalValue.slice() : (originalValue == null || originalValue === '' ? [] : [originalValue]);
      var add = Array.isArray(answer && answer.revisedValue) ? answer.revisedValue : (answer && answer.revisedValue != null ? [answer.revisedValue] : []);
      return base.concat(add.filter(function (x) { return base.indexOf(x) === -1; }));
    }
    // verdict === 'wrong' in replace mode
    return clone(answer && answer.revisedValue);
  }

  function fieldApplies(field, getValue) {
    if (!field.appliesWhen) return true;
    return evaluateCondition(field.appliesWhen, getValue);
  }

  function fieldRequired(field, context, rules) {
    var required = field.required;
    if (required === 'always') return true;
    if (required === 'vocal_present') {
      return isVocalPresent(context ? context.soundInfoFinalValue : undefined, rules);
    }
    return false;
  }

  // ---------------------------------------------------------------------------
  // 条件求值
  // ---------------------------------------------------------------------------

  function evaluateCondition(condition, getValue) {
    if (condition === null || condition === undefined) return true;
    if (!isPlainObject(condition)) return false;
    if (Array.isArray(condition.all)) return condition.all.every(function (c) { return evaluateCondition(c, getValue); });
    if (Array.isArray(condition.any)) return condition.any.some(function (c) { return evaluateCondition(c, getValue); });
    if (typeof getValue !== 'function' || typeof condition.fieldId !== 'string') return false;
    var value = getValue(condition.fieldId);
    switch (condition.op) {
      case 'exists': return value !== undefined && value !== null;
      case 'equals': return deepEqual(value, condition.value);
      case 'notEquals': return !deepEqual(value, condition.value);
      case 'in': return Array.isArray(condition.value) && condition.value.some(function (e) { return deepEqual(e, value); });
      case 'notIn': return Array.isArray(condition.value) && !condition.value.some(function (e) { return deepEqual(e, value); });
      default: return false;
    }
  }

  // ---------------------------------------------------------------------------
  // 聚合：跨所有非 missing SPP 段，取该键去重非空最终值
  // ---------------------------------------------------------------------------

  function aggregateFromSegments(question, key, rules) {
    rules = rules || DEFAULT_RULES;
    var fieldKey = key.indexOf('.') === -1 ? 'spp.' + key : key;
    var out = [];
    var seen = {};
    var segments = (question && question.spp && question.spp.segments) || [];
    segments.forEach(function (seg) {
      if (seg.status === 'missing') return;
      var values = (seg.preannotation && seg.preannotation.values) || {};
      var v = values[fieldKey];
      if (v === undefined || v === null) return;
      var list = Array.isArray(v) ? v : [v];
      list.forEach(function (x) {
        var s = String(x).trim();
        if (s && !seen[s]) { seen[s] = true; out.push(x); }
      });
    });
    return out;
  }

  // ---------------------------------------------------------------------------
  // 字段/选项字典校验
  // ---------------------------------------------------------------------------

  var FIELD_KEYS = new Set([
    'fieldId', 'label', 'scope', 'valueType', 'mode', 'required', 'soft',
    'aggregatable', 'allowNonStandard', 'reviewOutcomes', 'appliesWhen',
    'optionsDictionaryId', 'optionsDictionaryVersion'
  ]);
  var OPTION_DICT_KEYS = new Set(['dictionaryId', 'version', 'label', 'options']);
  var OPTION_KEYS = new Set(['value', 'label']);
  var MEDIA_KEYS = new Set(['mediaId', 'kind', 'url', 'mimeType', 'durationMs', 'locale', 'sha256', 'byteSize']);
  var SEGMENT_KEYS = new Set(['segmentId', 'name', 'type', 'lyrics', 'startMs', 'endMs', 'mediaId', 'status', 'fieldIds', 'appliesWhen', 'preannotation', 'referenceAnswer']);
  var SP_KEYS = new Set(['preannotation', 'referenceAnswer']);
  var ANNOTATION_KEYS = new Set(['values', 'source', 'capturedAt', 'confirmedBy', 'confirmedAt', 'note']);
  var SCORING_KEYS = new Set(['source', 'configId', 'configVersion', 'maxScore', 'passScore', 'weights', 'configDigest', 'notes']);
  var METADATA_KEYS = new Set(['fixture', 'reviewStatus', 'notes']);
  var RULES_KEYS = new Set(['vocalPresence', 'bpmRange', 'aggregatableKeys', 'linkageExcludedKeys', 'supplementKeepsOriginal', 'judgeOnlyWrongDeletesValue', 'requireFirstNonMissingSegmentValue']);
  var FIELD_VALUE_TYPES = new Set(['text', 'enum', 'multiEnum', 'integer', 'boolean', 'durationMs', 'timeRange', 'lyrics', 'mediaRef']);
  var ANNOTATION_SOURCES = new Set(['customer_page_handoff', 'import', 'model', 'manual', 'admin_confirmed']);

  function validateReviewOutcomes(value, path, collector, mode) {
    if (!Array.isArray(value)) { collector.error('TYPE_ARRAY_REQUIRED', path); return []; }
    if (value.length < 1 || value.length > 3) collector.error('VALUE_OUT_OF_RANGE', path, { min: 1, max: 3, actual: value.length });
    var seen = {}, out = [];
    value.forEach(function (raw) {
      var v = normalizeVerdict(raw);
      if (VERDICTS.indexOf(v) === -1) { collector.error('INVALID_REVIEW_OUTCOME', path, { outcome: raw }); return; }
      if (seen[v]) { collector.error('INVALID_REVIEW_OUTCOME', path, { outcome: raw, reason: 'duplicate' }); return; }
      seen[v] = true;
      if (mode === 'judge_only' && v === 'supplement') {
        collector.error('OUTCOME_NOT_ALLOWED', path, { verdict: v, reason: 'judge_only-has-no-supplement' });
        return;
      }
      out.push(v);
    });
    return out;
  }

  function validateOptionDictionaries(value, path, collector) {
    var options = new Map();
    if (!Array.isArray(value)) { collector.error('TYPE_ARRAY_REQUIRED', path); return options; }
    if (value.length > 50) collector.error('VALUE_OUT_OF_RANGE', path, { min: 0, max: 50, actual: value.length });
    var seen = new Map();
    value.forEach(function (raw, index) {
      var itemPath = pointer(path, index);
      if (!isPlainObject(raw)) { collector.error('TYPE_OBJECT_REQUIRED', itemPath); return; }
      checkUnknownKeys(collector, raw, OPTION_DICT_KEYS, itemPath);
      requireKeys(collector, raw, ['dictionaryId', 'version', 'label', 'options'], itemPath);
      var dictionaryId = null, version = null;
      if (hasOwn(raw, 'dictionaryId') && expectString(collector, raw.dictionaryId, pointer(itemPath, 'dictionaryId'), { pattern: DICTIONARY_ID_RE })) dictionaryId = raw.dictionaryId;
      if (hasOwn(raw, 'version') && expectString(collector, raw.version, pointer(itemPath, 'version'), { pattern: SEMVER_RE })) version = raw.version;
      if (hasOwn(raw, 'label')) validateLocalizedText(raw.label, pointer(itemPath, 'label'), collector);
      var optionValues = new Set();
      if (hasOwn(raw, 'options')) {
        if (expectArray(collector, raw.options, pointer(itemPath, 'options'), 1, 200)) {
          var seenOptions = new Map();
          raw.options.forEach(function (option, oi) {
            var op = pointer(pointer(itemPath, 'options'), oi);
            if (!isPlainObject(option)) { collector.error('TYPE_OBJECT_REQUIRED', op); return; }
            checkUnknownKeys(collector, option, OPTION_KEYS, op);
            requireKeys(collector, option, ['value', 'label'], op);
            if (hasOwn(option, 'value') && expectString(collector, option.value, pointer(op, 'value'), { pattern: OPTION_VALUE_RE })) {
              if (seenOptions.has(option.value)) collector.error('DUPLICATE_ID', pointer(op, 'value'), { value: option.value });
              else { seenOptions.set(option.value, pointer(op, 'value')); optionValues.add(option.value); }
            }
            if (hasOwn(option, 'label')) validateLocalizedText(option.label, pointer(op, 'label'), collector);
          });
        }
      }
      if (!dictionaryId) return;
      if (seen.has(dictionaryId)) { collector.error('DUPLICATE_ID', itemPath, { dictionaryId: dictionaryId, firstPath: seen.get(dictionaryId) }); return; }
      seen.set(dictionaryId, itemPath);
      options.set(dictionaryId, { dictionaryId: dictionaryId, version: version, optionValues: optionValues, path: itemPath });
    });
    return options;
  }

  function validateDictionaries(value, path, collector) {
    var result = { fields: new Map(), fieldEntries: [], options: new Map(), pendingConditions: [], dictionarySetVersion: null };
    if (!isPlainObject(value)) { collector.error('TYPE_OBJECT_REQUIRED', path); return result; }
    checkUnknownKeys(collector, value, new Set(['dictionarySetVersion', 'fieldDictionary', 'optionDictionaries']), path);
    requireKeys(collector, value, ['dictionarySetVersion', 'fieldDictionary', 'optionDictionaries'], path);
    if (hasOwn(value, 'dictionarySetVersion') && expectString(collector, value.dictionarySetVersion, pointer(path, 'dictionarySetVersion'), { pattern: SEMVER_RE })) {
      result.dictionarySetVersion = value.dictionarySetVersion;
    }
    if (hasOwn(value, 'optionDictionaries')) result.options = validateOptionDictionaries(value.optionDictionaries, pointer(path, 'optionDictionaries'), collector);
    if (!hasOwn(value, 'fieldDictionary')) return result;
    var fieldPath = pointer(path, 'fieldDictionary');
    if (!expectArray(collector, value.fieldDictionary, fieldPath, 1, 200)) return result;
    var seen = new Map();
    value.fieldDictionary.forEach(function (raw, index) {
      var itemPath = pointer(fieldPath, index);
      if (!isPlainObject(raw)) { collector.error('TYPE_OBJECT_REQUIRED', itemPath); return; }
      checkUnknownKeys(collector, raw, FIELD_KEYS, itemPath);
      requireKeys(collector, raw, ['fieldId', 'label', 'scope', 'valueType', 'reviewOutcomes'], itemPath);

      var fieldId = null, scope = null, valueType = null, mode = 'replace', required = null;
      if (hasOwn(raw, 'fieldId') && expectString(collector, raw.fieldId, pointer(itemPath, 'fieldId'), { pattern: FIELD_ID_RE })) {
        fieldId = raw.fieldId;
      }
      if (hasOwn(raw, 'label')) validateLocalizedText(raw.label, pointer(itemPath, 'label'), collector);
      if (hasOwn(raw, 'scope')) {
        if (raw.scope === 'sp' || raw.scope === 'spp') scope = raw.scope;
        else collector.error('INVALID_FORMAT', pointer(itemPath, 'scope'), { allowed: ['sp', 'spp'] });
      }
      if (hasOwn(raw, 'valueType')) {
        if (FIELD_VALUE_TYPES.has(raw.valueType)) valueType = raw.valueType;
        else collector.error('INVALID_FORMAT', pointer(itemPath, 'valueType'), { allowed: Array.from(FIELD_VALUE_TYPES) });
      }
      if (hasOwn(raw, 'mode')) {
        if (MODES.indexOf(raw.mode) !== -1) mode = raw.mode;
        else collector.error('INVALID_FORMAT', pointer(itemPath, 'mode'), { allowed: MODES });
      }
      if (hasOwn(raw, 'required')) {
        if (raw.required === null || REQUIRED_MODES.indexOf(raw.required) !== -1) required = raw.required;
        else collector.error('INVALID_FORMAT', pointer(itemPath, 'required'), { allowed: REQUIRED_MODES });
      }
      if (hasOwn(raw, 'soft')) expectBoolean(collector, raw.soft, pointer(itemPath, 'soft'));
      if (hasOwn(raw, 'aggregatable')) expectBoolean(collector, raw.aggregatable, pointer(itemPath, 'aggregatable'));
      if (hasOwn(raw, 'allowNonStandard')) expectBoolean(collector, raw.allowNonStandard, pointer(itemPath, 'allowNonStandard'));

      var reviewOutcomes = [];
      if (hasOwn(raw, 'reviewOutcomes')) reviewOutcomes = validateReviewOutcomes(raw.reviewOutcomes, pointer(itemPath, 'reviewOutcomes'), collector, mode);

      if (fieldId && scope) {
        var prefix = fieldId.slice(0, fieldId.indexOf('.'));
        if (prefix !== scope) collector.error('SCOPE_MISMATCH', itemPath, { fieldId: fieldId, scope: scope, prefix: prefix });
      }

      var isOptionType = valueType === 'enum' || valueType === 'multiEnum';
      if (isOptionType) {
        if (!hasOwn(raw, 'optionsDictionaryId')) collector.error('MISSING_FIELD', pointer(itemPath, 'optionsDictionaryId'));
        if (!hasOwn(raw, 'optionsDictionaryVersion')) collector.error('MISSING_FIELD', pointer(itemPath, 'optionsDictionaryVersion'));
      } else if (hasOwn(raw, 'optionsDictionaryId') || hasOwn(raw, 'optionsDictionaryVersion')) {
        collector.error('INVALID_FORMAT', itemPath, { reason: 'options-dictionary-on-non-option-type' });
      }

      var optionsDictionaryId = null, optionsDictionaryVersion = null, optionValues = null;
      if (hasOwn(raw, 'optionsDictionaryId') && expectString(collector, raw.optionsDictionaryId, pointer(itemPath, 'optionsDictionaryId'), { pattern: DICTIONARY_ID_RE })) optionsDictionaryId = raw.optionsDictionaryId;
      if (hasOwn(raw, 'optionsDictionaryVersion') && expectString(collector, raw.optionsDictionaryVersion, pointer(itemPath, 'optionsDictionaryVersion'), { pattern: SEMVER_RE })) optionsDictionaryVersion = raw.optionsDictionaryVersion;
      if (optionsDictionaryId) {
        var dict = result.options.get(optionsDictionaryId);
        if (!dict) collector.error('UNKNOWN_REFERENCE', pointer(itemPath, 'optionsDictionaryId'), { dictionaryId: optionsDictionaryId });
        else if (optionsDictionaryVersion && dict.version && dict.version !== optionsDictionaryVersion) collector.error('VERSION_MISMATCH', pointer(itemPath, 'optionsDictionaryVersion'), { dictionaryId: optionsDictionaryId, expected: dict.version, actual: optionsDictionaryVersion });
        else optionValues = dict.optionValues;
      }

      if (hasOwn(raw, 'appliesWhen') && raw.appliesWhen !== null) {
        if (!isPlainObject(raw.appliesWhen)) collector.error('INVALID_CONDITION', pointer(itemPath, 'appliesWhen'));
        else result.pendingConditions.push({ condition: raw.appliesWhen, path: pointer(itemPath, 'appliesWhen'), ownerScope: scope, ownerFieldId: fieldId });
      }

      if (!fieldId) return;
      if (seen.has(fieldId)) { collector.error('DUPLICATE_ID', itemPath, { fieldId: fieldId, firstPath: seen.get(fieldId) }); return; }
      seen.set(fieldId, itemPath);
      var field = {
        fieldId: fieldId, label: raw.label, scope: scope, valueType: valueType,
        mode: mode, required: required, soft: !!raw.soft, aggregatable: !!raw.aggregatable,
        allowNonStandard: !!raw.allowNonStandard, reviewOutcomes: reviewOutcomes,
        optionsDictionaryId: optionsDictionaryId, optionsDictionaryVersion: optionsDictionaryVersion,
        optionValues: optionValues, appliesWhen: raw.appliesWhen || null, path: itemPath, conditionRefs: new Set()
      };
      result.fields.set(fieldId, field);
      result.fieldEntries.push(field);
    });

    result.pendingConditions.forEach(function (pending) {
      var refs = validateCondition(pending.condition, pending.path, collector, { ownerScope: pending.ownerScope, fields: result.fields });
      if (pending.ownerFieldId && result.fields.has(pending.ownerFieldId)) {
        var f = result.fields.get(pending.ownerFieldId);
        refs.forEach(function (r) { f.conditionRefs.add(r); });
      }
    });
    detectConditionCycles(result.fields, collector);
    return result;
  }

  function conditionScalarAllowed(value, field, collector, path) {
    if (!field || !field.valueType) return false;
    switch (field.valueType) {
      case 'text': case 'lyrics':
        if (typeof value !== 'string') { collector.error('INVALID_CONDITION', path, { expected: 'string' }); return false; }
        return true;
      case 'enum':
        if (typeof value !== 'string') { collector.error('INVALID_CONDITION', path, { expected: 'enum string' }); return false; }
        if (field.optionValues && !field.optionValues.has(value)) { collector.error('INVALID_OPTION', path, { value: value }); return false; }
        return true;
      case 'boolean':
        if (typeof value !== 'boolean') { collector.error('INVALID_CONDITION', path, { expected: 'boolean' }); return false; }
        return true;
      case 'integer': case 'durationMs':
        if (!Number.isInteger(value)) { collector.error('INVALID_CONDITION', path, { expected: 'integer' }); return false; }
        return true;
      default:
        collector.error('INVALID_CONDITION', path, { reason: 'unsupported-condition-value-type', valueType: field.valueType });
        return false;
    }
  }

  function validateCondition(condition, path, collector, options) {
    options = options || {};
    var refs = new Set();
    if (!isPlainObject(condition)) { collector.error('INVALID_CONDITION', path); return refs; }
    if (hasOwn(condition, 'all') || hasOwn(condition, 'any')) {
      if (hasOwn(condition, 'all') && hasOwn(condition, 'any')) { collector.error('INVALID_CONDITION', path, { reason: 'all-and-any' }); return refs; }
      var groupKey = hasOwn(condition, 'all') ? 'all' : 'any';
      checkUnknownKeys(collector, condition, [groupKey], path);
      if (!expectArray(collector, condition[groupKey], pointer(path, groupKey), 1, 20)) return refs;
      condition[groupKey].forEach(function (child, i) {
        validateCondition(child, pointer(pointer(path, groupKey), i), collector, options).forEach(function (r) { refs.add(r); });
      });
      return refs;
    }
    checkUnknownKeys(collector, condition, ['fieldId', 'op', 'value'], path);
    requireKeys(collector, condition, ['fieldId', 'op'], path);
    var fieldId = condition.fieldId, op = condition.op;
    if (!expectString(collector, fieldId, pointer(path, 'fieldId'), { pattern: FIELD_ID_RE })) return refs;
    if (['equals', 'notEquals', 'in', 'notIn', 'exists'].indexOf(op) === -1) {
      collector.error('INVALID_CONDITION', pointer(path, 'op'), { allowed: ['equals', 'notEquals', 'in', 'notIn', 'exists'] });
      return refs;
    }
    var field = options.fields && options.fields.get(fieldId);
    if (!field) { collector.error('UNKNOWN_REFERENCE', pointer(path, 'fieldId'), { fieldId: fieldId }); return refs; }
    refs.add(fieldId);
    if (options.ownerScope === 'sp' && field.scope !== 'sp') {
      collector.error('INVALID_CONDITION_SCOPE', pointer(path, 'fieldId'), { ownerScope: options.ownerScope, referencedScope: field.scope, fieldId: fieldId });
    }
    if (op === 'exists') {
      if (hasOwn(condition, 'value')) collector.error('INVALID_CONDITION', pointer(path, 'value'), { reason: 'exists-takes-no-value' });
      return refs;
    }
    if (!hasOwn(condition, 'value')) { collector.error('MISSING_FIELD', pointer(path, 'value')); return refs; }
    if (op === 'in' || op === 'notIn') {
      if (!Array.isArray(condition.value) || condition.value.length < 1 || condition.value.length > 20) {
        collector.error('INVALID_CONDITION', pointer(path, 'value'), { reason: 'in-requires-non-empty-array' });
        return refs;
      }
      condition.value.forEach(function (entry, i) { conditionScalarAllowed(entry, field, collector, pointer(pointer(path, 'value'), i)); });
      return refs;
    }
    conditionScalarAllowed(condition.value, field, collector, pointer(path, 'value'));
    return refs;
  }

  function detectConditionCycles(fields, collector) {
    var color = new Map(), stack = [], reported = new Set();
    function visit(fieldId) {
      color.set(fieldId, 1); stack.push(fieldId);
      var field = fields.get(fieldId);
      (field && field.conditionRefs ? Array.from(field.conditionRefs) : []).forEach(function (ref) {
        if (!fields.has(ref)) return;
        var rc = color.get(ref) || 0;
        if (rc === 0) visit(ref);
        else if (rc === 1) {
          var start = stack.indexOf(ref);
          var cycle = stack.slice(start).concat([ref]);
          var key = Array.from(new Set(cycle)).sort().join('|');
          if (!reported.has(key)) { reported.add(key); collector.error('CONDITION_CYCLE', field.path, { cycle: cycle }); }
        }
      });
      stack.pop(); color.set(fieldId, 2);
    }
    fields.forEach(function (_, fieldId) { if ((color.get(fieldId) || 0) === 0) visit(fieldId); });
  }

  // ---------------------------------------------------------------------------
  // 媒体校验
  // ---------------------------------------------------------------------------

  function validateMedia(value, path, collector, rules) {
    rules = rules || DEFAULT_RULES;
    var media = new Map();
    if (!Array.isArray(value)) { collector.error('MISSING_MEDIA', path, { reason: 'media-is-not-an-array' }); return media; }
    if (value.length === 0) { collector.error('MISSING_MEDIA', path, { reason: 'empty-media-array' }); return media; }
    if (value.length > rules.maxMedia) collector.error('VALUE_OUT_OF_RANGE', path, { min: 1, max: rules.maxMedia, actual: value.length });
    var seen = new Map();
    value.forEach(function (raw, index) {
      var itemPath = pointer(path, index);
      if (!isPlainObject(raw)) { collector.error('TYPE_OBJECT_REQUIRED', itemPath); return; }
      checkUnknownKeys(collector, raw, MEDIA_KEYS, itemPath);
      requireKeys(collector, raw, ['mediaId', 'kind', 'url', 'mimeType'], itemPath);
      var mediaId = null, kind = null;
      if (hasOwn(raw, 'mediaId') && expectString(collector, raw.mediaId, pointer(itemPath, 'mediaId'), { pattern: SIMPLE_ID_RE })) mediaId = raw.mediaId;
      if (hasOwn(raw, 'kind')) {
        if (raw.kind === 'audio' || raw.kind === 'video' || raw.kind === 'image') kind = raw.kind;
        else collector.error('INVALID_FORMAT', pointer(itemPath, 'kind'), { allowed: ['audio', 'video', 'image'] });
      }
      if (hasOwn(raw, 'url')) {
        if (!expectString(collector, raw.url, pointer(itemPath, 'url'), { min: 1, max: 500 })) {
          // already recorded
        } else if (!isSafeMediaPath(raw.url)) {
          collector.error('UNSAFE_MEDIA_URL', pointer(itemPath, 'url'), { url: raw.url });
        }
      }
      if (hasOwn(raw, 'mimeType')) {
        if (expectString(collector, raw.mimeType, pointer(itemPath, 'mimeType'), { pattern: MIME_RE })) {
          if (kind && !raw.mimeType.toLowerCase().startsWith(kind + '/')) collector.error('INVALID_FORMAT', pointer(itemPath, 'mimeType'), { reason: 'kind-mismatch', kind: kind });
        }
      }
      var durationMs = null;
      if (hasOwn(raw, 'durationMs')) {
        if (!Number.isInteger(raw.durationMs)) collector.error('TYPE_INTEGER_REQUIRED', pointer(itemPath, 'durationMs'));
        else if (raw.durationMs < 1 || raw.durationMs > 86400000) collector.error('INVALID_DURATION', pointer(itemPath, 'durationMs'), { min: 1, max: 86400000, actual: raw.durationMs });
        else durationMs = raw.durationMs;
      } else if (kind === 'audio' || kind === 'video') collector.error('INVALID_DURATION', pointer(itemPath, 'durationMs'), { reason: 'missing-duration-for-timed-media', kind: kind });
      if (hasOwn(raw, 'locale')) expectString(collector, raw.locale, pointer(itemPath, 'locale'), { pattern: LOCALE_RE });
      if (hasOwn(raw, 'sha256')) expectString(collector, raw.sha256, pointer(itemPath, 'sha256'), { pattern: SHA256_RE });
      if (hasOwn(raw, 'byteSize')) expectInteger(collector, raw.byteSize, pointer(itemPath, 'byteSize'), 1, 1000000000000);
      if (!mediaId) return;
      if (seen.has(mediaId)) { collector.error('DUPLICATE_ID', itemPath, { mediaId: mediaId, firstPath: seen.get(mediaId) }); return; }
      seen.set(mediaId, itemPath);
      media.set(mediaId, { mediaId: mediaId, kind: kind, durationMs: durationMs, url: raw.url, path: itemPath });
    });
    return media;
  }

  // ---------------------------------------------------------------------------
  // 标注（preannotation / referenceAnswer）校验
  // ---------------------------------------------------------------------------

  function validateFieldValue(value, field, path, collector, media) {
    if (!field || !field.valueType) { collector.error('INVALID_FORMAT', path, { reason: 'unknown-field' }); return; }
    switch (field.valueType) {
      case 'text': case 'lyrics':
        expectString(collector, value, path, { min: 0, max: 20000 });
        return;
      case 'enum':
        if (typeof value !== 'string') { collector.error('TYPE_STRING_REQUIRED', path); return; }
        if (field.optionValues && !field.optionValues.has(value)) collector.error('INVALID_OPTION', path, { fieldId: field.fieldId, value: value });
        return;
      case 'multiEnum': {
        if (!expectArray(collector, value, path, 1, 100)) return;
        var seen = new Set();
        value.forEach(function (entry, i) {
          var ep = pointer(path, i);
          if (typeof entry !== 'string') { collector.error('TYPE_STRING_REQUIRED', ep); return; }
          // Instrument preannotations can include a technique after a known instrument.
        var technique = /^(.*?): ([A-Za-z][A-Za-z0-9 .,_/&'+()-]{0,79})$/.exec(entry);
        var instrumentWithTechnique = /[.]instrument_playing$/.test(field.fieldId) &&
          technique && field.optionValues && field.optionValues.has(technique[1]);
        if (field.optionValues && !field.optionValues.has(entry) && !instrumentWithTechnique) {
          collector.error('INVALID_OPTION', ep, { fieldId: field.fieldId, value: entry });
        }
          if (seen.has(entry)) collector.error('INVALID_OPTION', ep, { fieldId: field.fieldId, value: entry, reason: 'duplicate' });
          seen.add(entry);
        });
        return;
      }
      case 'boolean': expectBoolean(collector, value, path); return;
      case 'integer': expectInteger(collector, value, path); return;
      case 'durationMs': expectInteger(collector, value, path, 0, 86400000); return;
      case 'timeRange': {
        if (!isPlainObject(value)) { collector.error('TYPE_OBJECT_REQUIRED', path); return; }
        checkUnknownKeys(collector, value, new Set(['startMs', 'endMs']), path);
        requireKeys(collector, value, ['startMs', 'endMs'], path);
        var startMs, endMs;
        if (hasOwn(value, 'startMs') && expectInteger(collector, value.startMs, pointer(path, 'startMs'), 0, 86400000)) startMs = value.startMs;
        if (hasOwn(value, 'endMs') && expectInteger(collector, value.endMs, pointer(path, 'endMs'), 0, 86400000)) endMs = value.endMs;
        if (startMs !== undefined && endMs !== undefined && endMs <= startMs) collector.error('INVALID_DURATION', path, { startMs: startMs, endMs: endMs, reason: 'end<=start' });
        return;
      }
      case 'mediaRef':
        if (typeof value !== 'string') { collector.error('TYPE_STRING_REQUIRED', path); return; }
        if (!media || !media.has(value)) collector.error('MISSING_MEDIA', path, { mediaId: value });
        return;
      default:
        collector.error('INVALID_FORMAT', path, { reason: 'unknown-field-value-type', valueType: field.valueType });
    }
  }

  function validateAnnotationValues(values, path, collector, options) {
    if (!isPlainObject(values)) { collector.error('TYPE_OBJECT_REQUIRED', path); return; }
    var keys = Object.keys(values);
    // Empty preannotation is valid; administrators may start with unlabelled audio.
    keys.forEach(function (fieldId) {
      var vp = pointer(path, fieldId);
      var field = options.fields.get(fieldId);
      if (!field) { collector.error('UNKNOWN_REFERENCE', vp, { fieldId: fieldId }); return; }
      if (field.scope !== options.scope) { collector.error('SCOPE_MISMATCH', vp, { fieldId: fieldId, expected: options.scope, actual: field.scope }); return; }
      if (options.allowedFieldIds && options.allowedFieldIds.indexOf(fieldId) === -1) {
        collector.error('SEGMENT_FIELD_NOT_ALLOWED', vp, { fieldId: fieldId, reason: 'not-in-segment-fieldIds' });
        return;
      }
      validateFieldValue(values[fieldId], field, vp, collector, options.media);
    });
  }

  function validateAnnotation(value, path, collector, options) {
    if (value === undefined || value === null) return; // 可选
    if (!isPlainObject(value)) { collector.error('TYPE_OBJECT_REQUIRED', path); return; }
    checkUnknownKeys(collector, value, ANNOTATION_KEYS, path);
    requireKeys(collector, value, ['values'], path);
    if (hasOwn(value, 'values')) validateAnnotationValues(value.values, pointer(path, 'values'), collector, options);
    if (hasOwn(value, 'source')) {
      if (!ANNOTATION_SOURCES.has(value.source)) collector.error('INVALID_FORMAT', pointer(path, 'source'), { allowed: Array.from(ANNOTATION_SOURCES) });
    }
    if (hasOwn(value, 'capturedAt') && (!expectString(collector, value.capturedAt, pointer(path, 'capturedAt'), { pattern: ISO_DATE_TIME_RE }) || !isIsoDateTime(value.capturedAt))) {
      collector.error('INVALID_FORMAT', pointer(path, 'capturedAt'), { reason: 'date-time' });
    }
    if (hasOwn(value, 'confirmedAt') && (!expectString(collector, value.confirmedAt, pointer(path, 'confirmedAt'), { pattern: ISO_DATE_TIME_RE }) || !isIsoDateTime(value.confirmedAt))) {
      collector.error('INVALID_FORMAT', pointer(path, 'confirmedAt'), { reason: 'date-time' });
    }
    if (hasOwn(value, 'confirmedBy')) expectString(collector, value.confirmedBy, pointer(path, 'confirmedBy'), { min: 1, max: 200 });
    if (hasOwn(value, 'note')) expectString(collector, value.note, pointer(path, 'note'), { min: 0, max: 2000 });
  }

  function validateSp(value, path, collector, state) {
    if (!isPlainObject(value)) { collector.error('TYPE_OBJECT_REQUIRED', path); return; }
    checkUnknownKeys(collector, value, SP_KEYS, path);
    // referenceAnswer 可选（未知答案允许人工评审）；preannotation 亦允许缺省用于新建草稿。
    if (hasOwn(value, 'preannotation')) validateAnnotation(value.preannotation, pointer(path, 'preannotation'), collector, { kind: 'preannotation', scope: 'sp', fields: state.fields, media: state.media });
    if (hasOwn(value, 'referenceAnswer')) validateAnnotation(value.referenceAnswer, pointer(path, 'referenceAnswer'), collector, { kind: 'reference', scope: 'sp', fields: state.fields, media: state.media });
  }

  function validateSpp(value, path, collector, state, rules) {
    rules = rules || DEFAULT_RULES;
    if (!isPlainObject(value)) { collector.error('TYPE_OBJECT_REQUIRED', path); return; }
    checkUnknownKeys(collector, value, new Set(['segments']), path);
    requireKeys(collector, value, ['segments'], path);
    if (!hasOwn(value, 'segments')) return;
    var segmentsPath = pointer(path, 'segments');
    if (!expectArray(collector, value.segments, segmentsPath, 1, rules.maxSegments)) return;
    var seen = new Map(), segments = [];
    value.segments.forEach(function (raw, index) {
      var itemPath = pointer(segmentsPath, index);
      if (!isPlainObject(raw)) { collector.error('TYPE_OBJECT_REQUIRED', itemPath); return; }
      checkUnknownKeys(collector, raw, SEGMENT_KEYS, itemPath);
      requireKeys(collector, raw, ['segmentId', 'name', 'type', 'lyrics', 'startMs', 'endMs', 'mediaId', 'fieldIds'], itemPath);
      var segmentId = null, startMs = null, endMs = null, mediaId = null, status = 'positioned';
      if (hasOwn(raw, 'segmentId') && expectString(collector, raw.segmentId, pointer(itemPath, 'segmentId'), { pattern: SIMPLE_ID_RE })) segmentId = raw.segmentId;
      if (hasOwn(raw, 'name')) expectString(collector, raw.name, pointer(itemPath, 'name'), { min: 1, max: 200 });
      if (hasOwn(raw, 'type')) expectString(collector, raw.type, pointer(itemPath, 'type'), { min: 1, max: 64 });
      if (hasOwn(raw, 'lyrics')) expectString(collector, raw.lyrics, pointer(itemPath, 'lyrics'), { min: 0, max: 20000 });
      if (hasOwn(raw, 'startMs')) {
        if (!Number.isInteger(raw.startMs)) collector.error('TYPE_INTEGER_REQUIRED', pointer(itemPath, 'startMs'));
        else if (raw.startMs < 0 || raw.startMs > 86400000) collector.error('INVALID_DURATION', pointer(itemPath, 'startMs'), { min: 0, max: 86400000, actual: raw.startMs });
        else startMs = raw.startMs;
      }
      if (hasOwn(raw, 'endMs')) {
        if (!Number.isInteger(raw.endMs)) collector.error('TYPE_INTEGER_REQUIRED', pointer(itemPath, 'endMs'));
        else if (raw.endMs < 0 || raw.endMs > 86400000) collector.error('INVALID_DURATION', pointer(itemPath, 'endMs'), { min: 0, max: 86400000, actual: raw.endMs });
        else endMs = raw.endMs;
      }
      if (startMs !== null && endMs !== null && endMs <= startMs) collector.error('INVALID_DURATION', itemPath, { startMs: startMs, endMs: endMs, reason: 'end<=start' });
      if (hasOwn(raw, 'mediaId') && expectString(collector, raw.mediaId, pointer(itemPath, 'mediaId'), { pattern: SIMPLE_ID_RE })) mediaId = raw.mediaId;
      if (mediaId) {
        var media = state.media.get(mediaId);
        if (!media) collector.error('MISSING_MEDIA', pointer(itemPath, 'mediaId'), { mediaId: mediaId });
        else if (startMs !== null && endMs !== null && media.durationMs != null) {
          if (startMs >= media.durationMs) collector.error('INVALID_DURATION', pointer(itemPath, 'startMs'), { mediaId: mediaId, mediaDurationMs: media.durationMs, startMs: startMs, reason: 'start-outside-media' });
          if (endMs > media.durationMs) collector.error('INVALID_DURATION', pointer(itemPath, 'endMs'), { mediaId: mediaId, mediaDurationMs: media.durationMs, endMs: endMs, reason: 'end-outside-media' });
        }
      }
      if (hasOwn(raw, 'status')) {
        if (raw.status === 'positioned' || raw.status === 'missing') status = raw.status;
        else collector.error('INVALID_FORMAT', pointer(itemPath, 'status'), { allowed: ['positioned', 'missing'] });
      }

      var fieldIds = [];
      if (hasOwn(raw, 'fieldIds')) {
        if (!expectArray(collector, raw.fieldIds, pointer(itemPath, 'fieldIds'), 1, 200)) { /* skip */ }
        else {
          var seenFids = new Set();
          raw.fieldIds.forEach(function (fid, fi) {
            var fp = pointer(pointer(itemPath, 'fieldIds'), fi);
            if (!expectString(collector, fid, fp, { pattern: FIELD_ID_RE })) return;
            if (seenFids.has(fid)) { collector.error('DUPLICATE_ID', fp, { fieldId: fid }); return; }
            seenFids.add(fid);
            var f = state.fields.get(fid);
            if (!f) collector.error('UNKNOWN_REFERENCE', fp, { fieldId: fid });
            else if (f.scope !== 'spp') collector.error('SEGMENT_FIELD_NOT_ALLOWED', fp, { fieldId: fid, reason: 'not-spp-scope' });
            else fieldIds.push(fid);
          });
        }
      }

      if (hasOwn(raw, 'appliesWhen') && raw.appliesWhen !== null) {
        if (!isPlainObject(raw.appliesWhen)) collector.error('INVALID_CONDITION', pointer(itemPath, 'appliesWhen'));
        else validateCondition(raw.appliesWhen, pointer(itemPath, 'appliesWhen'), collector, { ownerScope: 'spp', fields: state.fields });
      }

      if (hasOwn(raw, 'preannotation')) validateAnnotation(raw.preannotation, pointer(itemPath, 'preannotation'), collector, { kind: 'preannotation', scope: 'spp', fields: state.fields, media: state.media, allowedFieldIds: fieldIds });
      if (hasOwn(raw, 'referenceAnswer')) validateAnnotation(raw.referenceAnswer, pointer(itemPath, 'referenceAnswer'), collector, { kind: 'reference', scope: 'spp', fields: state.fields, media: state.media, allowedFieldIds: fieldIds });

      if (!segmentId) return;
      if (seen.has(segmentId)) { collector.error('DUPLICATE_ID', itemPath, { segmentId: segmentId, firstPath: seen.get(segmentId) }); return; }
      seen.set(segmentId, itemPath);
      segments.push({ segmentId: segmentId, startMs: startMs, endMs: endMs, mediaId: mediaId, status: status, path: itemPath });
    });

    // 时间连续性告警（不阻断）
    var byMedia = new Map();
    segments.forEach(function (s) { if (!s.mediaId) return; if (!byMedia.has(s.mediaId)) byMedia.set(s.mediaId, []); byMedia.get(s.mediaId).push(s); });
    byMedia.forEach(function (group, mediaId) {
      var ordered = group.slice().sort(function (a, b) { return (a.startMs == null ? 0 : a.startMs) - (b.startMs == null ? 0 : b.startMs); });
      var prev = null;
      ordered.forEach(function (s) {
        if (prev && s.startMs != null && prev.endMs != null && s.startMs < prev.endMs) collector.warning('SEGMENT_OVERLAP', s.path, { mediaId: mediaId, previousSegmentId: prev.segmentId, startMs: s.startMs });
        prev = s;
      });
      group.forEach(function (s, i) {
        if (i > 0 && group[i - 1].startMs != null && s.startMs != null && s.startMs < group[i - 1].startMs) collector.warning('SEQUENCE_ORDER', s.path, { previousSegmentId: group[i - 1].segmentId, startMs: s.startMs });
      });
    });
    state.segments = segments;
  }

  function validateScoring(value, path, collector, state) {
    if (!isPlainObject(value)) { collector.error('TYPE_OBJECT_REQUIRED', path); return; }
    checkUnknownKeys(collector, value, SCORING_KEYS, path);
    requireKeys(collector, value, ['source', 'configId', 'configVersion', 'maxScore', 'passScore'], path);
    var source = null, maxScore = null;
    if (hasOwn(value, 'source')) {
      if (value.source === 'server_config' || value.source === 'question_inline') source = value.source;
      else collector.error('INVALID_FORMAT', pointer(path, 'source'), { allowed: ['server_config', 'question_inline'] });
    }
    if (hasOwn(value, 'configId')) expectString(collector, value.configId, pointer(path, 'configId'), { pattern: DICTIONARY_ID_RE });
    if (hasOwn(value, 'configVersion')) expectString(collector, value.configVersion, pointer(path, 'configVersion'), { pattern: SEMVER_RE });
    if (hasOwn(value, 'maxScore') && expectInteger(collector, value.maxScore, pointer(path, 'maxScore'), 1, 1000)) maxScore = value.maxScore;
    if (hasOwn(value, 'passScore')) expectInteger(collector, value.passScore, pointer(path, 'passScore'), 0, maxScore == null ? 1000 : maxScore);
    if (hasOwn(value, 'configDigest')) expectString(collector, value.configDigest, pointer(path, 'configDigest'), { pattern: SHA256_RE });
    if (hasOwn(value, 'notes')) expectString(collector, value.notes, pointer(path, 'notes'), { min: 0, max: 2000 });
    var weightsPath = pointer(path, 'weights');
    if (source === 'server_config' && hasOwn(value, 'weights')) collector.error('INLINE_WEIGHTS_FORBIDDEN', weightsPath);
    if (source === 'question_inline' && !hasOwn(value, 'weights')) collector.error('MISSING_FIELD', weightsPath);
    if (!hasOwn(value, 'weights')) return;
    var weights = value.weights;
    if (!isPlainObject(weights)) { collector.error('TYPE_OBJECT_REQUIRED', weightsPath); return; }
    var entries = Object.entries(weights);
    if (entries.length === 0) { collector.error('EMPTY_LIST', weightsPath); return; }
    var sum = 0, allValid = true;
    entries.forEach(function (entry) {
      var fieldId = entry[0], weight = entry[1];
      var wp = pointer(weightsPath, fieldId);
      if (!state.fields.has(fieldId)) collector.error('UNKNOWN_REFERENCE', wp, { fieldId: fieldId });
      if (!Number.isInteger(weight) || weight <= 0 || weight > 1000) { collector.error('VALUE_OUT_OF_RANGE', wp, { min: 1, max: 1000, actual: weight }); allValid = false; }
      else sum += weight;
    });
    if (allValid && maxScore != null && sum !== maxScore) collector.error('SCORING_WEIGHT_MISMATCH', weightsPath, { sum: sum, maxScore: maxScore });
  }

  // ---------------------------------------------------------------------------
  // 主校验入口
  // ---------------------------------------------------------------------------

  var TOP_LEVEL_KEYS = new Set([
    'schemaVersion', 'projectId', 'questionId', 'questionVersionId', 'questionVersion',
    'title', 'instructions', 'status', 'metadata', 'rules', 'dictionaries', 'media', 'sp', 'spp', 'scoring'
  ]);
  var TOP_LEVEL_REQUIRED = [
    'schemaVersion', 'projectId', 'questionId', 'questionVersionId', 'questionVersion',
    'title', 'instructions', 'status', 'dictionaries', 'media', 'sp', 'spp', 'scoring'
  ];

  function validateVersionFields(input, collector) {
    if (hasOwn(input, 'schemaVersion')) {
      if (typeof input.schemaVersion !== 'string') collector.error('TYPE_STRING_REQUIRED', '/schemaVersion');
      else if (input.schemaVersion !== SCHEMA_VERSION) collector.error('UNSUPPORTED_SCHEMA_VERSION', '/schemaVersion', { expected: SCHEMA_VERSION, actual: input.schemaVersion });
    }
    if (hasOwn(input, 'projectId')) {
      if (typeof input.projectId !== 'string') collector.error('TYPE_STRING_REQUIRED', '/projectId');
      else if (input.projectId !== PROJECT_ID) collector.error('PROJECT_MISMATCH', '/projectId', { expected: PROJECT_ID, actual: input.projectId });
    }
    var questionId = null, questionVersion = null;
    if (hasOwn(input, 'questionId') && expectString(collector, input.questionId, '/questionId', { pattern: QUESTION_ID_RE })) questionId = input.questionId;
    if (hasOwn(input, 'questionVersion') && expectInteger(collector, input.questionVersion, '/questionVersion', 1, 1000000)) questionVersion = input.questionVersion;
    if (hasOwn(input, 'questionVersionId') && expectString(collector, input.questionVersionId, '/questionVersionId', { pattern: VERSIONED_ID_RE })) {
      if (questionId != null && questionVersion != null) {
        var expected = questionId + '@' + questionVersion;
        if (input.questionVersionId !== expected) collector.error('VERSION_MISMATCH', '/questionVersionId', { expected: expected, actual: input.questionVersionId });
      }
    }
    if (hasOwn(input, 'status') && ['draft', 'published', 'retired'].indexOf(input.status) === -1) {
      collector.error('INVALID_FORMAT', '/status', { allowed: ['draft', 'published', 'retired'] });
    }
  }

  function validateMetadata(value, path, collector) {
    if (!isPlainObject(value)) { collector.error('TYPE_OBJECT_REQUIRED', path); return; }
    checkUnknownKeys(collector, value, METADATA_KEYS, path);
    if (hasOwn(value, 'fixture')) expectBoolean(collector, value.fixture, pointer(path, 'fixture'));
    if (hasOwn(value, 'reviewStatus') && ['pending_user_review', 'approved_for_local_save', 'rejected'].indexOf(value.reviewStatus) === -1) {
      collector.error('INVALID_FORMAT', pointer(path, 'reviewStatus'), { allowed: ['pending_user_review', 'approved_for_local_save', 'rejected'] });
    }
    if (hasOwn(value, 'notes')) expectString(collector, value.notes, pointer(path, 'notes'), { min: 0, max: 2000 });
  }

  function validateRules(value, path, collector) {
    if (!isPlainObject(value)) { collector.error('TYPE_OBJECT_REQUIRED', path); return; }
    checkUnknownKeys(collector, value, RULES_KEYS, path);
    if (hasOwn(value, 'vocalPresence') && isPlainObject(value.vocalPresence)) {
      var vp = pointer(path, 'vocalPresence');
      if (hasOwn(value.vocalPresence, 'sourceFieldKey') && !expectString(collector, value.vocalPresence.sourceFieldKey, pointer(vp, 'sourceFieldKey'), { min: 1, max: 64 })) {}
      if (hasOwn(value.vocalPresence, 'excludeValues')) expectArray(collector, value.vocalPresence.excludeValues, pointer(vp, 'excludeValues'), 0, 100);
    }
    if (hasOwn(value, 'bpmRange') && isPlainObject(value.bpmRange)) {
      if (hasOwn(value.bpmRange, 'min')) expectInteger(collector, value.bpmRange.min, pointer(path, 'bpmRange/min'), 1, 1000);
      if (hasOwn(value.bpmRange, 'max')) expectInteger(collector, value.bpmRange.max, pointer(path, 'bpmRange/max'), 1, 1000);
    }
    if (hasOwn(value, 'aggregatableKeys')) expectArray(collector, value.aggregatableKeys, pointer(path, 'aggregatableKeys'), 0, 50);
    if (hasOwn(value, 'linkageExcludedKeys')) expectArray(collector, value.linkageExcludedKeys, pointer(path, 'linkageExcludedKeys'), 0, 100);
  }

  function validateM034Question(input, rulesOverride) {
    var rules = mergeRules(rulesOverride);
    var collector = createCollector();
    if (!isPlainObject(input)) { collector.error('TYPE_OBJECT_REQUIRED', ''); return collector.finish({}); }
    checkUnknownKeys(collector, input, TOP_LEVEL_KEYS, '');
    requireKeys(collector, input, TOP_LEVEL_REQUIRED, '');
    validateVersionFields(input, collector);
    if (hasOwn(input, 'title')) validateLocalizedText(input.title, '/title', collector, 10000);
    if (hasOwn(input, 'instructions')) validateLocalizedText(input.instructions, '/instructions', collector, 20000);
    if (hasOwn(input, 'metadata')) validateMetadata(input.metadata, '/metadata', collector);
    if (hasOwn(input, 'rules')) validateRules(input.rules, '/rules', collector);

    var dictionaries = hasOwn(input, 'dictionaries')
      ? validateDictionaries(input.dictionaries, '/dictionaries', collector)
      : { fields: new Map(), fieldEntries: [], options: new Map(), pendingConditions: [], dictionarySetVersion: null };
    var media = hasOwn(input, 'media')
      ? validateMedia(input.media, '/media', collector, rules)
      : (collector.error('MISSING_MEDIA', '/media', { reason: 'missing-media-array' }), new Map());

    var state = { fields: dictionaries.fields, options: dictionaries.options, media: media, segments: [] };
    if (hasOwn(input, 'sp')) validateSp(input.sp, '/sp', collector, state);
    if (hasOwn(input, 'spp')) validateSpp(input.spp, '/spp', collector, state, rules);
    if (hasOwn(input, 'scoring')) validateScoring(input.scoring, '/scoring', collector, state);

    return collector.finish({
      schemaVersion: typeof input.schemaVersion === 'string' ? input.schemaVersion : null,
      projectId: typeof input.projectId === 'string' ? input.projectId : null,
      questionId: typeof input.questionId === 'string' ? input.questionId : null,
      questionVersionId: typeof input.questionVersionId === 'string' ? input.questionVersionId : null,
      dictionarySetVersion: dictionaries.dictionarySetVersion,
      fieldCount: state.fields.size,
      optionDictionaryCount: state.options.size,
      mediaCount: state.media.size,
      segmentCount: state.segments.length
    });
  }

  // ---------------------------------------------------------------------------
  // 白名单投影（candidate exam payload）
  // ---------------------------------------------------------------------------

  function candidateValues(values, visibleFieldIds) {
    var out = {};
    if (!values) return out;
    Object.keys(values).forEach(function (fieldId) {
      if (visibleFieldIds.indexOf(fieldId) !== -1) out[fieldId] = clone(values[fieldId]);
    });
    return out;
  }

  function candidateAnnotation(annotation, visibleFieldIds) {
    if (!annotation || typeof annotation !== 'object') return undefined;
    return { values: candidateValues(annotation.values, visibleFieldIds) };
  }

  function candidateField(field) {
    var out = {
      fieldId: field.fieldId,
      label: clone(field.label),
      scope: field.scope,
      valueType: field.valueType,
      mode: field.mode || 'replace',
      reviewOutcomes: clone(field.reviewOutcomes || []),
      required: field.required == null ? null : field.required
    };
    if (field.soft) out.soft = true;
    if (field.aggregatable) out.aggregatable = true;
    if (field.allowNonStandard) out.allowNonStandard = true;
    if (field.appliesWhen) out.appliesWhen = clone(field.appliesWhen);
    if (field.optionsDictionaryId) out.optionsDictionaryId = field.optionsDictionaryId;
    if (field.optionsDictionaryVersion) out.optionsDictionaryVersion = field.optionsDictionaryVersion;
    return out;
  }

  function projectExamQuestion(questionVersion, rulesOverride) {
    var validation = validateM034Question(questionVersion, rulesOverride);
    if (!validation.ok) {
      var error = new Error('M034 question version is invalid; refusing to build an exam payload.');
      error.validation = validation;
      throw error;
    }
    var fields = questionVersion.dictionaries.fieldDictionary;
    var visibleFieldIds = fields.map(function (f) { return f.fieldId; }); // judge_only 与 passthrough 也可见
    var segments = (questionVersion.spp && questionVersion.spp.segments || []).map(function (segment) {
      return {
        segmentId: segment.segmentId,
        name: segment.name,
        type: segment.type,
        lyrics: segment.lyrics || '',
        startMs: segment.startMs,
        endMs: segment.endMs,
        mediaId: segment.mediaId,
        status: segment.status || 'positioned',
        fieldIds: clone(segment.fieldIds || []),
        appliesWhen: segment.appliesWhen || null,
        preannotation: candidateAnnotation(segment.preannotation, visibleFieldIds)
      };
    });
    return {
      schemaVersion: questionVersion.schemaVersion,
      projectId: questionVersion.projectId,
      questionId: questionVersion.questionId,
      questionVersionId: questionVersion.questionVersionId,
      questionVersion: questionVersion.questionVersion,
      title: clone(questionVersion.title),
      instructions: clone(questionVersion.instructions),
      fixture: !!(questionVersion.metadata && questionVersion.metadata.fixture),
      rules: clone(questionVersion.rules || null),
      dictionaries: {
        dictionarySetVersion: questionVersion.dictionaries.dictionarySetVersion,
        fieldDictionary: fields.map(candidateField),
        optionDictionaries: clone(questionVersion.dictionaries.optionDictionaries || [])
      },
      media: clone(questionVersion.media || []),
      sp: { preannotation: candidateAnnotation(questionVersion.sp && questionVersion.sp.preannotation, visibleFieldIds) },
      spp: { segments: segments },
      scoring: {
        maxScore: questionVersion.scoring.maxScore,
        passScore: questionVersion.scoring.passScore
      }
    };
  }

  // ---------------------------------------------------------------------------
  // 答案校验 + 封存
  // ---------------------------------------------------------------------------

  function questionToProjectionSafe(questionOrProjection, rulesOverride) {
    var s = JSON.stringify(questionOrProjection);
    if (s.indexOf('referenceAnswer') !== -1 || s.indexOf('"weights"') !== -1 || s.indexOf('"confirmedBy"') !== -1) {
      return projectExamQuestion(questionOrProjection, rulesOverride);
    }
    return questionOrProjection;
  }

  function validateFieldValueNoThrow(value, field, path, collector, media) {
    var sub = createCollector();
    validateFieldValue(value, field, path, sub, media);
    sub.errors.forEach(function (e) { collector.error(e.code, e.path, e.details); });
    return sub.errors.length === 0;
  }
  function fieldAnswerValueOk(value, field, path, collector, media) {
    if (value === undefined || value === null) return true;
    return validateFieldValueNoThrow(value, field, path, collector, media);
  }

  function validateCandidateAnswer(answer, questionOrProjection, rulesOverride) {
    var rules = questionRules(questionOrProjection, rulesOverride);
    var structureCheck = validateAnswerStructure(answer, questionOrProjection, rulesOverride);
    if (!structureCheck.ok) return structureCheck;
    var collector = createCollector();
    if (!isPlainObject(answer)) { collector.error('TYPE_OBJECT_REQUIRED', ''); return collector.finish({ status: 'rejected' }); }

    var question;
    try {
      question = projectForAnswer(questionToProjectionSafe(questionOrProjection, rulesOverride), answer);
    } catch (e) {
      collector.error('INVALID_FORMAT', '/question', { reason: 'invalid-question' });
      return collector.finish({ status: 'rejected' });
    }

    checkUnknownKeys(collector, answer, new Set(['schemaVersion', 'attemptId', 'questionVersionId', 'persona', 'startedAt', 'startedMs', 'submittedAt', 'durationMs', 'sp', 'spp', 'sealed', 'spOnly']), '');
    requireKeys(collector, answer, ['schemaVersion', 'attemptId', 'questionVersionId', 'sp', 'spp'], '');
    if (hasOwn(answer, 'schemaVersion') && answer.schemaVersion !== ANSWER_SCHEMA_VERSION) collector.error('UNSUPPORTED_SCHEMA_VERSION', '/schemaVersion', { expected: ANSWER_SCHEMA_VERSION, actual: answer.schemaVersion });
    if (hasOwn(answer, 'attemptId') && !expectString(collector, answer.attemptId, '/attemptId', { pattern: ATTEMPT_ID_RE })) {}
    if (hasOwn(answer, 'questionVersionId') && answer.questionVersionId !== question.questionVersionId) collector.error('VERSION_MISMATCH', '/questionVersionId', { expected: question.questionVersionId, actual: answer.questionVersionId });
    if (hasOwn(answer, 'persona') && !isPlainObject(answer.persona)) collector.error('TYPE_OBJECT_REQUIRED', '/persona');
    if (hasOwn(answer, 'startedAt') && (!expectString(collector, answer.startedAt, '/startedAt', { pattern: ISO_DATE_TIME_RE }) || !isIsoDateTime(answer.startedAt))) collector.error('INVALID_FORMAT', '/startedAt', { reason: 'date-time' });
    if (hasOwn(answer, 'durationMs')) expectInteger(collector, answer.durationMs, '/durationMs', 0, 86400000);

    var fields = question.dictionaries.fieldDictionary;
    var fieldMap = {};
    fields.forEach(function (f) { fieldMap[f.fieldId] = f; });
    var media = new Map((question.media || []).map(function (m) { return [m.mediaId, m]; }));
    var activeAggKeySet = new Set(activeAggregateKeys(answer));

    var spAnswer = isPlainObject(answer.sp) ? answer.sp : (collector.error('TYPE_OBJECT_REQUIRED', '/sp'), {});
    var spSoundKey = rules.vocalPresence.sourceFieldKey ? 'sp.' + rules.vocalPresence.sourceFieldKey : null;
    var spSoundFinal = spSoundKey
      ? finalValueForField(fieldMap[spSoundKey] || { mode: 'replace' }, spAnswer[spSoundKey],
          question.sp && question.sp.preannotation ? question.sp.preannotation.values[spSoundKey] : undefined, rules)
      : undefined;

    Object.keys(spAnswer).forEach(function (fieldId) {
      var f = fieldMap[fieldId];
      if (!f) { collector.error('ANSWER_UNKNOWN_FIELD', '/sp/' + fieldId, { fieldId: fieldId }); return; }
      if (f.scope !== 'sp') collector.error('ANSWER_SCOPE_MISMATCH', '/sp/' + fieldId, { fieldId: fieldId, expected: 'sp' });
    });

    fields.forEach(function (f) {
      if (f.scope !== 'sp') return;
      validateFieldAnswer(f, spAnswer[f.fieldId], '/sp/' + f.fieldId,
        question.sp && question.sp.preannotation ? question.sp.preannotation.values[f.fieldId] : undefined,
        { soundInfoFinalValue: spSoundFinal, getValue: makeGetter(question, null, answer, null, fieldMap, rules), spAggregateActive: !!f.aggregatable && activeAggKeySet.has(f.fieldId.replace(/^sp\./, '')) },
        collector, rules, media, null);
    });

    if (answer.spOnly === true) return collector.finish({status:collector.errors.length ? 'rejected':'ok'});
    var sppSegments = question.spp.segments;
    var answerSegments = isPlainObject(answer.spp) && Array.isArray(answer.spp.segments) ? answer.spp.segments : [];
    if (!isPlainObject(answer.spp) || !Array.isArray(answer.spp.segments)) collector.error('TYPE_ARRAY_REQUIRED', '/spp/segments');
    var previousEndByMedia = {};
    sppSegments.forEach(function(seg,i){
      var effective = effectiveSegment(question, answer, seg.segmentId);
      if (!effective || effective.status === 'missing') return;
      // 最终提交：结构必须完成（零/负时长拒绝；草稿/恢复允许，见 validateAnswerStructure）。
      if (effective.startMs == null || effective.endMs == null || effective.endMs <= effective.startMs) {
        collector.error('ANSWER_STRUCTURE_UNFINISHED', '/spp/segments/' + i + '/structure', { segmentId: seg.segmentId, startMs: effective.startMs, endMs: effective.endMs });
      }
      var previous = previousEndByMedia[seg.mediaId];
      if (previous !== undefined && effective.startMs < previous) collector.error('INVALID_DURATION','/spp/segments/' + i + '/structure',{reason:'overlap'});
      if (effective.startMs !== (previous === undefined ? 0 : previous)) collector.error('INVALID_DURATION','/spp/segments/' + i + '/structure',{reason:'non-contiguous-boundary'});
      previousEndByMedia[seg.mediaId] = effective.endMs;
    });
    Object.keys(previousEndByMedia).forEach(function(mediaId) {
      var item = media.get(mediaId);
      if (item && previousEndByMedia[mediaId] !== item.durationMs) collector.error('INVALID_DURATION','/spp/segments',{reason:'last-segment-must-reach-audio-end'});
    });
    if (!Object.keys(previousEndByMedia).length) collector.error('ANSWER_STRUCTURE_UNFINISHED','/spp/segments',{reason:'no-positioned-segments'});
    var answerSegMap = {};
    answerSegments.forEach(function (s, i) {
      if (!isPlainObject(s)) { collector.error('TYPE_OBJECT_REQUIRED', '/spp/segments/' + i); return; }
      checkUnknownKeys(collector, s, new Set(['segmentId', 'fields', 'structure', 'addedFieldIds']), '/spp/segments/' + i);
      if (!sppSegments.some(function(seg){return seg.segmentId === s.segmentId;})) collector.error('UNKNOWN_REFERENCE','/spp/segments/' + i + '/segmentId');
      if (hasOwn(s, 'segmentId')) {
        if (answerSegMap[s.segmentId]) collector.error('DUPLICATE_ID', '/spp/segments/' + i + '/segmentId', { segmentId: s.segmentId });
        else answerSegMap[s.segmentId] = s;
      }
    });
    sppSegments.forEach(function (seg, segIndex) {
      var base = '/spp/segments/' + segIndex;
      var ansSeg = answerSegMap[seg.segmentId];
      if (!ansSeg) {
        collector.error('MISSING_FIELD', base, {reason:'missing-answer-segment'});
        (seg.fieldIds || []).forEach(function (fid) {
          var f = fieldMap[fid];
          if (!f) return;
          if (!fieldApplies(f, makeGetter(question, seg, answer, ansSeg, fieldMap, rules))) return;
          if (fieldRequired(f, { soundInfoFinalValue: segmentSoundFinal(seg, ansSeg, fieldMap, rules) }, rules)) collector.error('ANSWER_MISSING_VERDICT', base + '/' + fid, { fieldId: fid });
        });
        return;
      }
      var fieldsAns = isPlainObject(ansSeg.fields) ? ansSeg.fields : (collector.error('TYPE_OBJECT_REQUIRED', base + '/fields'), {});
      if (hasOwn(ansSeg, 'structure')) validateAnswerSegmentStructure(ansSeg.structure, base + '/structure', collector, seg, question);
      Object.keys(fieldsAns).forEach(function (fid) {
        if (!fieldMap[fid]) { collector.error('ANSWER_UNKNOWN_FIELD', base + '/fields/' + fid, { fieldId: fid }); return; }
        if (fieldMap[fid].scope !== 'spp') collector.error('ANSWER_SCOPE_MISMATCH', base + '/fields/' + fid, { fieldId: fid, expected: 'spp' });
        if ((seg.fieldIds || []).indexOf(fid) === -1) collector.error('SEGMENT_FIELD_NOT_ALLOWED', base + '/fields/' + fid, { fieldId: fid, reason: 'not-in-segment-fieldIds' });
      });
      (seg.fieldIds || []).forEach(function (fid) {
        var f = fieldMap[fid];
        if (!f) return;
        validateFieldAnswer(f, fieldsAns[fid], base + '/fields/' + fid,
          seg.preannotation ? seg.preannotation.values[fid] : undefined,
          { soundInfoFinalValue: segmentSoundFinal(seg, ansSeg, fieldMap, rules), getValue: makeGetter(question, seg, answer, ansSeg, fieldMap, rules), sppAggregateActive: activeAggKeySet.has(fid.replace(/^spp\./, '')) },
          collector, rules, media, seg);
      });
    });

    // 聚合：仅当 SP 字段显式开启 aggregate 时才按变化点记法校验（首个非 missing 段需有值）。
    fields.forEach(function (f) {
      if (f.scope !== 'sp' || !f.aggregatable) return;
      var ans = spAnswer[f.fieldId];
      if (!ans || ans.aggregate !== true || normalizeVerdict(ans.verdict) !== 'wrong') return;
      var key = f.fieldId.replace(/^sp\./, '');
      var aggregateState = aggregateChangePoints(question,answer,key,rules);
      if (rules.requireFirstNonMissingSegmentValue && !aggregateState.firstNonMissingSegmentHasValue) {
        collector.error('ANSWER_AGGREGATE_FIRST_SEGMENT', '/sp/' + f.fieldId, { fieldId: f.fieldId });
      }
    });

    return collector.finish({ status: collector.errors.length === 0 ? 'ok' : 'rejected', attemptId: answer.attemptId || null });
  }

  // 结构校验：用于草稿恢复/答案导入。只验证结构、引用、版本、判定值类型与作用域，
  // 不要求「全部适用字段已判」或「必填最终值非空」等最终提交必填项。
  function validateAnswerStructure(answer, questionOrProjection, rulesOverride) {
    var rules = questionRules(questionOrProjection, rulesOverride);
    var collector = createCollector();
    if (!isPlainObject(answer)) { collector.error('TYPE_OBJECT_REQUIRED', ''); return collector.finish({ status: 'rejected' }); }

    var question;
    try {
      question = projectForAnswer(questionToProjectionSafe(questionOrProjection, rulesOverride), answer);
    } catch (e) {
      collector.error('INVALID_FORMAT', '/question', { reason: 'invalid-question' });
      return collector.finish({ status: 'rejected' });
    }

    checkUnknownKeys(collector, answer, new Set(['schemaVersion', 'attemptId', 'questionVersionId', 'persona', 'startedAt', 'startedMs', 'submittedAt', 'durationMs', 'sp', 'spp', 'sealed', 'spOnly']), '');
    requireKeys(collector, answer, ['schemaVersion', 'attemptId', 'questionVersionId', 'sp', 'spp'], '');
    if (hasOwn(answer, 'schemaVersion') && answer.schemaVersion !== ANSWER_SCHEMA_VERSION) collector.error('UNSUPPORTED_SCHEMA_VERSION', '/schemaVersion', { expected: ANSWER_SCHEMA_VERSION, actual: answer.schemaVersion });
    if (hasOwn(answer, 'attemptId') && !expectString(collector, answer.attemptId, '/attemptId', { pattern: ATTEMPT_ID_RE })) {}
    if (hasOwn(answer, 'questionVersionId') && answer.questionVersionId !== question.questionVersionId) collector.error('VERSION_MISMATCH', '/questionVersionId', { expected: question.questionVersionId, actual: answer.questionVersionId });
    if (hasOwn(answer, 'persona') && !isPlainObject(answer.persona)) collector.error('TYPE_OBJECT_REQUIRED', '/persona');
    if (hasOwn(answer, 'startedAt') && (!expectString(collector, answer.startedAt, '/startedAt', { pattern: ISO_DATE_TIME_RE }) || !isIsoDateTime(answer.startedAt))) collector.error('INVALID_FORMAT', '/startedAt', { reason: 'date-time' });
    if (hasOwn(answer, 'startedMs')) expectInteger(collector, answer.startedMs, '/startedMs', 0, 8640000000000);
    if (hasOwn(answer, 'durationMs')) expectInteger(collector, answer.durationMs, '/durationMs', 0, 86400000);
    if (hasOwn(answer, 'sealed')) expectBoolean(collector, answer.sealed, '/sealed');

    var fields = question.dictionaries.fieldDictionary;
    var fieldMap = {};
    fields.forEach(function (f) { fieldMap[f.fieldId] = f; });
    var media = new Map((question.media || []).map(function (m) { return [m.mediaId, m]; }));

    var spAnswer = isPlainObject(answer.sp) ? answer.sp : (collector.error('TYPE_OBJECT_REQUIRED', '/sp'), {});
    Object.keys(spAnswer).forEach(function (fieldId) {
      var f = fieldMap[fieldId];
      if (!f) { collector.error('ANSWER_UNKNOWN_FIELD', '/sp/' + fieldId, { fieldId: fieldId }); return; }
      if (f.scope !== 'sp') { collector.error('ANSWER_SCOPE_MISMATCH', '/sp/' + fieldId, { fieldId: fieldId, expected: 'sp' }); return; }
      validateAnswerEntryShape(spAnswer[fieldId], f, '/sp/' + fieldId, collector, media);
    });

    var sppSegments = question.spp.segments;
    var answerSegments = isPlainObject(answer.spp) && Array.isArray(answer.spp.segments) ? answer.spp.segments : [];
    if (!isPlainObject(answer.spp) || !Array.isArray(answer.spp.segments)) collector.error('TYPE_ARRAY_REQUIRED', '/spp/segments');
    var previousEndByMedia = {};
    sppSegments.forEach(function(seg,i){
      var effective = effectiveSegment(question, answer, seg.segmentId);
      if (!effective || effective.status === 'missing') return;
      var previous = previousEndByMedia[seg.mediaId];
      if (previous !== undefined && effective.startMs < previous) collector.error('INVALID_DURATION','/spp/segments/' + i + '/structure',{reason:'overlap'});
      previousEndByMedia[seg.mediaId] = effective.endMs;
    });
    var answerSegMap = {};
    answerSegments.forEach(function (s, i) {
      if (!isPlainObject(s)) { collector.error('TYPE_OBJECT_REQUIRED', '/spp/segments/' + i); return; }
      checkUnknownKeys(collector, s, new Set(['segmentId', 'fields', 'structure', 'addedFieldIds']), '/spp/segments/' + i);
      if (!sppSegments.some(function(seg){return seg.segmentId === s.segmentId;})) collector.error('UNKNOWN_REFERENCE','/spp/segments/' + i + '/segmentId');
      if (hasOwn(s, 'segmentId')) {
        if (answerSegMap[s.segmentId]) collector.error('DUPLICATE_ID', '/spp/segments/' + i + '/segmentId', { segmentId: s.segmentId });
        else answerSegMap[s.segmentId] = s;
      }
    });
    sppSegments.forEach(function (seg, segIndex) {
      var base = '/spp/segments/' + segIndex;
      var ansSeg = answerSegMap[seg.segmentId];
      if (!ansSeg) return; // 缺段属最终提交完整性，结构校验不拦
      var fieldsAns = isPlainObject(ansSeg.fields) ? ansSeg.fields : (collector.error('TYPE_OBJECT_REQUIRED', base + '/fields'), {});
      if (hasOwn(ansSeg, 'structure')) validateAnswerSegmentStructure(ansSeg.structure, base + '/structure', collector, seg, question, { allowZeroDuration: true });
      Object.keys(fieldsAns).forEach(function (fid) {
        if (!fieldMap[fid]) { collector.error('ANSWER_UNKNOWN_FIELD', base + '/fields/' + fid, { fieldId: fid }); return; }
        if (fieldMap[fid].scope !== 'spp') { collector.error('ANSWER_SCOPE_MISMATCH', base + '/fields/' + fid, { fieldId: fid, expected: 'spp' }); return; }
        if ((seg.fieldIds || []).indexOf(fid) === -1) { collector.error('SEGMENT_FIELD_NOT_ALLOWED', base + '/fields/' + fid, { fieldId: fid, reason: 'not-in-segment-fieldIds' }); return; }
        validateAnswerEntryShape(fieldsAns[fid], fieldMap[fid], base + '/fields/' + fid, collector, media);
      });
    });

    return collector.finish({ status: collector.errors.length === 0 ? 'ok' : 'rejected', attemptId: answer.attemptId || null });
  }

  function validateAnswerEntryShape(entry, field, path, collector, media) {
    if (entry === undefined || entry === null) return; // 允许缺项（结构校验不要求全部作答）
    if (!isPlainObject(entry)) { collector.error('TYPE_OBJECT_REQUIRED', path); return; }
    checkUnknownKeys(collector, entry, new Set(['verdict', 'revisedValue', 'emptyReason', 'aggregate', 'source', 'syncPending']), path);
    if (hasOwn(entry, 'verdict') && entry.verdict !== null && entry.verdict !== 'pending') {
      var verdict = normalizeVerdict(entry.verdict);
      if (VERDICTS.indexOf(verdict) === -1) collector.error('INVALID_REVIEW_OUTCOME', pointer(path, 'verdict'), { outcome: entry.verdict });
      else if ((field.reviewOutcomes || []).indexOf(verdict) === -1) collector.error('OUTCOME_NOT_ALLOWED', pointer(path, 'verdict'), { fieldId: field.fieldId, verdict: verdict, allowed: field.reviewOutcomes });
      if (!entry.syncPending && field.mode === 'judge_only' && hasOwn(entry, 'revisedValue') && entry.revisedValue !== null && entry.revisedValue !== undefined) {
        collector.error('REVISED_VALUE_NOT_ALLOWED', pointer(path, 'revisedValue'), { fieldId: field.fieldId, reason: 'judge_only' });
      }
    }
    if (hasOwn(entry, 'revisedValue') && entry.revisedValue !== null && entry.revisedValue !== undefined) {
      validateFieldValue(entry.revisedValue, field, pointer(path, 'revisedValue'), collector, media);
    }
    if (hasOwn(entry, 'emptyReason') && entry.emptyReason !== null && entry.emptyReason !== undefined) {
      expectString(collector, entry.emptyReason, pointer(path, 'emptyReason'), { min: 1, max: 2000 });
    }
    if (hasOwn(entry, 'aggregate') && entry.aggregate !== null && entry.aggregate !== undefined) {
      expectBoolean(collector, entry.aggregate, pointer(path, 'aggregate'));
    }
    if (hasOwn(entry, 'source') && entry.source !== null && entry.source !== undefined) {
      expectString(collector, entry.source, pointer(path, 'source'), { min: 1, max: 200 });
    }
    if (hasOwn(entry, 'syncPending') && entry.syncPending !== null && entry.syncPending !== undefined) {
      expectBoolean(collector, entry.syncPending, pointer(path, 'syncPending'));
    }
  }

  function firstNonMissingSegment(question, key) {
    var fieldKey = key.indexOf('.') === -1 ? 'spp.' + key : key;
    var segs = (question.spp && question.spp.segments) || [];
    for (var i = 0; i < segs.length; i++) {
      var seg = segs[i];
      if (seg.status === 'missing') continue;
      var values = (seg.preannotation && seg.preannotation.values) || {};
      var v = values[fieldKey];
      return { segmentId: seg.segmentId, hasValue: v !== undefined && v !== null && v !== '' };
    }
    return null;
  }

  function segmentSoundFinal(seg, ansSeg, fieldMap, rules) {
    var key = rules.vocalPresence.sourceFieldKey ? 'spp.' + rules.vocalPresence.sourceFieldKey : null;
    if (!key) return undefined;
    var f = fieldMap[key];
    var answer = ansSeg && ansSeg.fields ? ansSeg.fields[key] : undefined;
    var original = seg && seg.preannotation ? seg.preannotation.values[key] : undefined;
    return finalValueForField(f || { mode: 'replace' }, answer, original, rules);
  }

  function makeGetter(question, seg, answer, ansSeg, fieldMap, rules) {
    return function (fieldId) {
      if (fieldId.indexOf('sp.') === 0) {
        var spf = fieldMap[fieldId];
        var spa = (answer && answer.sp) ? answer.sp[fieldId] : undefined;
        var orig = question.sp && question.sp.preannotation ? question.sp.preannotation.values[fieldId] : undefined;
        return finalValueForField(spf || { mode: 'replace' }, spa, orig, rules);
      }
      if (seg) {
        var sf = fieldMap[fieldId];
        var sfa = (ansSeg && ansSeg.fields) ? ansSeg.fields[fieldId] : undefined;
        var sOrig = seg.preannotation ? seg.preannotation.values[fieldId] : undefined;
        return finalValueForField(sf || { mode: 'replace' }, sfa, sOrig, rules);
      }
      return undefined;
    };
  }

  function validateFieldAnswer(field, answer, path, originalValue, context, collector, rules, media, seg) {
    var mode = field.mode || 'replace';
    if (answer && answer.syncPending) { collector.error('ANSWER_MISSING_VERDICT',path,{reason:'sync-awaiting-confirmation'}); return; }
    if (mode === 'passthrough') return; // 不要求判定
    if (!fieldApplies(field, context && context.getValue ? context.getValue : function () { return undefined; })) return;

    // 聚合变化点（spp.<key>）允许逐段空/未判；SP 聚合开关字段（sp.<key>.aggregate）值来自 SPP 聚合。
    var aggSpp = !!(context && context.sppAggregateActive);
    var aggSp = !!(context && context.spAggregateActive);

    if (!answer || !hasOwn(answer, 'verdict') || answer.verdict == null || normalizeVerdict(answer.verdict) === 'pending') {
      if (!aggSpp) collector.error('ANSWER_MISSING_VERDICT', path, { fieldId: field.fieldId });
      return;
    }
    var verdict = normalizeVerdict(answer.verdict);
    if (VERDICTS.indexOf(verdict) === -1 || (field.reviewOutcomes || []).indexOf(verdict) === -1) {
      collector.error('OUTCOME_NOT_ALLOWED', path + '/verdict', { fieldId: field.fieldId, verdict: verdict, allowed: field.reviewOutcomes });
    }
    var hasRevised = hasOwn(answer, 'revisedValue') && answer.revisedValue !== null && answer.revisedValue !== undefined;

    if (mode === 'judge_only') {
      if (hasRevised) collector.error('REVISED_VALUE_NOT_ALLOWED', path + '/revisedValue', { fieldId: field.fieldId, reason: 'judge_only' });
    } else {
      if (verdict === 'correct') {
        if (hasRevised) collector.error('REVISED_VALUE_NOT_ALLOWED', path + '/revisedValue', { fieldId: field.fieldId, reason: 'correct' });
      } else if (verdict === 'supplement') {
        if (!aggSpp && !hasRevised) collector.error('REVISED_VALUE_REQUIRED', path + '/revisedValue', { verdict: verdict });
        else if (hasRevised) fieldAnswerValueOk(answer.revisedValue, field, path + '/revisedValue', collector, media);
      } else if (verdict === 'wrong') {
        if (!aggSp && !aggSpp && !hasRevised && !hasEmptyReason(answer)) collector.error('REVISED_VALUE_REQUIRED', path + '/revisedValue', { verdict: verdict });
        else if (hasRevised) {
          fieldAnswerValueOk(answer.revisedValue, field, path + '/revisedValue', collector, media);
          if (deepEqual(answer.revisedValue, originalValue)) collector.error('REVISED_VALUE_NOT_CHANGED', path + '/revisedValue', { fieldId: field.fieldId });
        }
        if (!aggSp && isBpmField(field, rules) && hasRevised && (!Number.isInteger(answer.revisedValue) || answer.revisedValue < rules.bpmRange.min || answer.revisedValue > rules.bpmRange.max)) {
          collector.error('ANSWER_BPM_RANGE', path + '/revisedValue', { fieldId: field.fieldId, min: rules.bpmRange.min, max: rules.bpmRange.max });
        }
      }
    }

    if (fieldRequired(field, context, rules) && !field.soft) {
      if (!aggSpp && !aggSp && finalIsEmptyFor(field, answer, originalValue, rules) && !hasEmptyReason(answer)) collector.error('ANSWER_EMPTY_REQUIRED', path, { fieldId: field.fieldId, reason: 'required' });
    } else if (field.soft && fieldRequired(field, context, rules)) {
      if (!aggSpp && !aggSp && finalIsEmptyFor(field, answer, originalValue, rules) && !hasEmptyReason(answer)) collector.warning('ANSWER_EMPTY_REQUIRED', path, { fieldId: field.fieldId, reason: 'soft' });
    }
    if (hasOwn(answer, 'emptyReason') && answer.emptyReason != null && !expectString(collector, answer.emptyReason, path + '/emptyReason', { min: 1, max: 2000 })) {}
  }

  // 学员结构标注：可修正段落类型/起止时间/状态，不改题干。可选，但一旦出现必须结构合法。
  // opts.allowZeroDuration：true 为草稿/恢复/导入（允许未切完零时长），false 为最终提交（end<=start 拒绝）。
  function validateAnswerSegmentStructure(structure, path, collector, original, question, opts) {
    opts = opts || {};
    var allowZeroDuration = opts.allowZeroDuration === true;
    if (structure === undefined || structure === null) return;
    if (!isPlainObject(structure)) { collector.error('TYPE_OBJECT_REQUIRED', path); return; }
    checkUnknownKeys(collector, structure, new Set(['type', 'startMs', 'endMs', 'status']), path);
    if (hasOwn(structure, 'type')) expectString(collector, structure.type, pointer(path, 'type'), { min: 1, max: 64 });
    var startMs = original && original.startMs, endMs = original && original.endMs;
    if (original && question) {
      var mediaItem = (question.media || []).find(function(m){return m.mediaId === original.mediaId;});
      var effectiveEnd = structure.endMs != null ? structure.endMs : original.endMs;
      if (mediaItem && effectiveEnd > mediaItem.durationMs) collector.error('INVALID_DURATION', path + '/endMs', {reason:'beyond-media-duration'});
    }
    if (hasOwn(structure, 'startMs')) {
      if (expectInteger(collector, structure.startMs, pointer(path, 'startMs'), 0, 86400000)) startMs = structure.startMs;
    }
    if (hasOwn(structure, 'endMs')) {
      if (expectInteger(collector, structure.endMs, pointer(path, 'endMs'), 0, 86400000)) endMs = structure.endMs;
    }
    if (startMs !== undefined && endMs !== undefined) {
      if (allowZeroDuration ? endMs < startMs : endMs <= startMs) {
        collector.error('INVALID_DURATION', path, { startMs: startMs, endMs: endMs, reason: allowZeroDuration ? 'end<start' : 'end<=start' });
      }
    }
    if (hasOwn(structure, 'status') && structure.status !== 'positioned' && structure.status !== 'missing') {
      collector.error('INVALID_FORMAT', pointer(path, 'status'), { allowed: ['positioned', 'missing'] });
    }
  }

  function hasEmptyReason(answer) {
    return answer && typeof answer.emptyReason === 'string' && answer.emptyReason.trim().length > 0;
  }
  function isBpmField(field, rules) {
    return field.fieldId === 'sp.bpm' || field.fieldId === 'spp.bpm';
  }
  function finalIsEmptyFor(field, answer, originalValue, rules) {
    var fv = finalValueForField(field, answer, originalValue, rules);
    if (fv === null || fv === undefined) return true;
    if (Array.isArray(fv)) return fv.length === 0 || fv.every(function (x) { return x === '' || x == null; });
    return String(fv).trim() === '';
  }

  // ---------------------------------------------------------------------------
  // 共享结构投影（结构结果 / 同步字段 / 草稿恢复 / 导入 / 封存 统一使用）。
  // effectiveSegments：按稳定段 ID 合并题干段与学员 structure 标注，输出第三视图投影。
  // 修订 type/startMs/endMs/status；保留题干 name/lyrics/fieldIds/mediaId。
  // ---------------------------------------------------------------------------

  function bareKey(fieldId) {
    var s = String(fieldId == null ? '' : fieldId);
    var i = s.indexOf('.');
    return i === -1 ? s : s.slice(i + 1);
  }

  function fieldMapFor(question) {
    var map = {};
    var fields = (question && question.dictionaries && question.dictionaries.fieldDictionary) || [];
    fields.forEach(function (f) { if (f && f.fieldId) map[f.fieldId] = f; });
    return map;
  }

  function projectForAnswer(question, answer) {
    var q = clone(question);
    if (!answer) return q;
    if (hasOwn(answer, 'spOnly') && typeof answer.spOnly !== 'boolean') throw new Error('spOnly must be boolean');
    if (hasOwn(answer, 'sealed') && typeof answer.sealed !== 'boolean') throw new Error('sealed must be boolean');
    ((answer.spp && answer.spp.segments) || []).forEach(function(entry) {
      if (!hasOwn(entry, 'addedFieldIds')) return;
      if (!Array.isArray(entry.addedFieldIds) || entry.addedFieldIds.length > 200) throw new Error('Invalid addedFieldIds');
      var target = q.spp.segments.find(function(segment) { return segment.segmentId === entry.segmentId; });
      if (!target || new Set(entry.addedFieldIds).size !== entry.addedFieldIds.length) throw new Error('Invalid attribute segment or duplicate ID');
      entry.addedFieldIds.forEach(function(fieldId) {
        if (!q.dictionaries.fieldDictionary.some(function(field) { return field.fieldId === fieldId && field.scope === 'spp'; })) throw new Error('Unknown SPP attribute');
        if (!target.fieldIds.includes(fieldId)) target.fieldIds.push(fieldId);
      });
    });
    var allowed = (q.rules && q.rules.aggregatableKeys) || DEFAULT_RULES.aggregatableKeys;
    var active = activeAggregateKeys(answer).filter(function(k){return allowed.indexOf(k)>=0;});
    active.forEach(function(key){
      var fid = 'spp.' + key;
      if (!q.dictionaries.fieldDictionary.some(function(f){return f.fieldId === fid;})) {
        var source = q.dictionaries.fieldDictionary.find(function(f){return f.fieldId === 'sp.' + key && f.aggregatable;});
        if (!source) return;
        var f=clone(source); f.fieldId=fid; f.scope='spp'; f.required=null; f.aggregatable=false;
        q.dictionaries.fieldDictionary.push(f);
      }
      q.spp.segments.forEach(function(seg){if (!seg.fieldIds.includes(fid)) seg.fieldIds.push(fid);});
    });
    return q;
  }

  function effectiveSegments(question, answer) {
    question = projectForAnswer(question,answer);
    var segments = (question && question.spp && question.spp.segments) || [];
    var answerSegments = (answer && answer.spp && answer.spp.segments) || [];
    return segments.map(function (seg) {
      var ansSeg = null;
      for (var i = 0; i < answerSegments.length; i++) {
        if (answerSegments[i] && answerSegments[i].segmentId === seg.segmentId) { ansSeg = answerSegments[i]; break; }
      }
      var structure = (ansSeg && ansSeg.structure) || {};
      return {
        segmentId: seg.segmentId,
        name: seg.name || '',
        type: structure.type != null ? structure.type : seg.type,
        startMs: structure.startMs != null ? structure.startMs : seg.startMs,
        endMs: structure.endMs != null ? structure.endMs : seg.endMs,
        status: structure.status != null ? structure.status : (seg.status || 'positioned'),
        lyrics: seg.lyrics || '',
        fieldIds: clone(seg.fieldIds || []),
        mediaId: seg.mediaId != null ? seg.mediaId : null
      };
    });
  }

  function effectiveSegment(question, answer, segmentId) {
    var list = effectiveSegments(question, answer);
    for (var i = 0; i < list.length; i++) {
      if (list[i].segmentId === segmentId) return list[i];
    }
    return null;
  }

  // 当前开启「聚合 SPP」的 SP 字段键集合（来源：answer.sp[sp.<key>].aggregate === true）。
  function activeAggregateKeys(answer) {
    var out = [];
    var sp = (answer && answer.sp) || {};
    Object.keys(sp).forEach(function (fieldId) {
      if (fieldId.indexOf('sp.') !== 0) return;
      var entry = sp[fieldId];
      if (entry && entry.aggregate === true && normalizeVerdict(entry.verdict) === 'wrong') out.push(bareKey(fieldId));
    });
    return out;
  }

  function valueAsArray(v) {
    if (v === undefined || v === null) return [];
    var list = Array.isArray(v) ? v.slice() : [v];
    var out = [];
    list.forEach(function (x) {
      var s = String(x);
      if (s.indexOf(',') !== -1) {
        s.split(',').forEach(function (p) { var t = p.trim(); if (t !== '') out.push(t); });
      } else if (s !== '' && s !== 'undefined' && s !== 'null') {
        out.push(x);
      }
    });
    return out;
  }

  function sameValues(a, b) {
    if (a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) if (String(a[i]) !== String(b[i])) return false;
    return true;
  }

  // 4.4 聚合变化点记法：第一非 missing 段填值；中间未变化段允许空；变化段再填。
  // 返回显式变化点（保留回转顺序）与继承后的各段有效值。计算用学员当前答案。
  function aggregateChangePoints(question, answer, key, rules) {
    rules = rules || DEFAULT_RULES;
    var fieldId = key.indexOf('.') === -1 ? 'spp.' + key : key;
    var fields = fieldMapFor(question);
    var field = fields[fieldId] || { mode: 'replace', valueType: 'text' };
    var segments = (question && question.spp && question.spp.segments) || [];
    var answerSegments = (answer && answer.spp && answer.spp.segments) || [];
    var changePoints = [];
    var effectiveBySegment = [];
    var inherited = null;
    var firstSeen = false;
    var firstHasValue = false;
    var index = 0;

    segments.forEach(function (seg) {
      var eff = effectiveSegment(question, answer, seg.segmentId);
      if (!eff || eff.status === 'missing') return;
      var ansSeg = null;
      for (var i = 0; i < answerSegments.length; i++) {
        if (answerSegments[i] && answerSegments[i].segmentId === seg.segmentId) { ansSeg = answerSegments[i]; break; }
      }
      var entry = (ansSeg && ansSeg.fields) ? ansSeg.fields[fieldId] : undefined;
      var original = seg.preannotation ? seg.preannotation.values[fieldId] : undefined;
      var fv = finalValueForField(field, entry, original, rules);
      var confirmed = entry && !entry.syncPending && entry.verdict != null && entry.verdict !== 'pending';
      var arr = confirmed ? valueAsArray(fv) : [];
      var hasValue = arr.length > 0;
      if (!firstSeen) { firstSeen = true; firstHasValue = hasValue; }
      var isChange = hasValue && (inherited === null || !sameValues(arr, inherited));
      if (isChange) {
        changePoints.push({ segmentId: seg.segmentId, index: index, value: clone(arr) });
        inherited = arr;
      }
      effectiveBySegment.push({
        segmentId: seg.segmentId, index: index,
        value: inherited ? clone(inherited) : [],
        hasValue: hasValue, isChangePoint: isChange
      });
      index++;
    });

    return {
      key: bareKey(fieldId),
      fieldId: fieldId,
      active: true,
      changePoints: changePoints,
      effectiveBySegment: effectiveBySegment,
      aggregateValue: changePoints.map(function (cp) { return cp.value; }),
      firstNonMissingSegmentHasValue: firstHasValue
    };
  }

  function aggregateResult(question, answer, key, rules) {
    return aggregateChangePoints(question, answer, key, rules).aggregateValue;
  }

  function sealAttempt(answer) {
    if (isAttemptSealed(answer)) throw new Error('ATTEMPT_SEALED');
    var out = clone(answer);
    out.submittedAt = out.submittedAt || new Date().toISOString();
    out.sealed = true;
    return deepFreeze(out);
  }
  function isAttemptSealed(answer) {
    return !!(answer && answer.sealed === true);
  }
  function deepFreeze(obj) {
    Object.keys(obj).forEach(function (k) {
      var v = obj[k];
      if (v && typeof v === 'object') deepFreeze(v);
    });
    return Object.freeze(obj);
  }
  function guardAttemptMutable(attempt) {
    if (isAttemptSealed(attempt)) {
      var err = new Error('ATTEMPT_SEALED');
      err.code = 'ATTEMPT_SEALED';
      throw err;
    }
    return attempt;
  }

  // ---------------------------------------------------------------------------
  // iframe 接入契约草稿（origin/source/nonce/schema/id/version 校验；拒绝自报）
  // ---------------------------------------------------------------------------

  function buildHostEnvelope(payload, opts) {
    opts = opts || {};
    return {
      envelope: 'm034.host.v1',
      id: opts.id || ('msg-' + Date.now()),
      nonce: opts.nonce,
      source: 'host',
      schema: opts.schema || 'm034.result.v1',
      version: opts.version || '1.0.0',
      payload: payload
    };
  }
  function validateHostMessage(message, opts) {
    opts = opts || {};
    var allowedOrigins = opts.allowedOrigins || [];
    var expectedNonce = opts.nonce;
    var schema = opts.schema || 'm034.result.v1';
    var version = opts.version || '1.0.0';
    var fail = function (code, details) { return { ok: false, code: code, details: details }; };
    if (!message || typeof message !== 'object') return fail('IFRAME_SCHEMA');
    if (message.origin !== undefined && allowedOrigins.length && allowedOrigins.indexOf(message.origin) === -1) return fail('IFRAME_ORIGIN', { origin: message.origin });
    if (message.source !== 'host') return fail('IFRAME_SOURCE', { source: message.source });
    if (message.envelope !== 'm034.host.v1') return fail('IFRAME_SCHEMA', { envelope: message.envelope });
    if (message.schema !== schema) return fail('IFRAME_SCHEMA', { schema: message.schema });
    if (message.version !== version) return fail('IFRAME_SCHEMA', { version: message.version });
    if (expectedNonce !== undefined && message.nonce !== expectedNonce) return fail('IFRAME_NONCE', { nonce: message.nonce });
    if (message.payload && typeof message.payload === 'object' && (message.payload.score !== undefined || message.payload.identity !== undefined)) {
      if (!message.payload.hostAuthorized) return fail('IFRAME_SELF_REPORT', { reason: 'score/identity requires host authorization' });
    }
    return { ok: true, code: null };
  }
  function simulateHostReceipt(payload, opts) {
    opts = opts || {};
    var nonce = opts.nonce || ('nonce-' + Date.now());
    return {
      envelope: 'm034.host.v1',
      id: opts.id || ('ack-' + Date.now()),
      nonce: nonce,
      source: 'host',
      schema: opts.schema || 'm034.result.v1',
      version: opts.version || '1.0.0',
      payload: payload,
      simulated: true,
      note: '模拟宿主回执；未调用正式 API，服务端才是最终鉴权与存储。'
    };
  }

  function rejectDuplicateVersionId(existingVersionIds, newVersionId) {
    if (Array.isArray(existingVersionIds) && existingVersionIds.indexOf(newVersionId) !== -1) {
      return { ok: false, code: 'DUPLICATE_ID', details: { questionVersionId: newVersionId } };
    }
    return { ok: true, code: null };
  }

  // ---------------------------------------------------------------------------
  // 导出
  // ---------------------------------------------------------------------------

  return {
    SCHEMA_VERSION: SCHEMA_VERSION,
    ANSWER_SCHEMA_VERSION: ANSWER_SCHEMA_VERSION,
    PROJECT_ID: PROJECT_ID,
    VERDICTS: VERDICTS,
    MODES: MODES,
    SEGMENT_TYPES: SEGMENT_TYPES,
    DEFAULT_RULES: DEFAULT_RULES,
    mergeRules: mergeRules,
    isPlainObject: isPlainObject,
    hasOwn: hasOwn,
    deepEqual: deepEqual,
    clone: clone,
    pointer: pointer,
    localeText: localeText,
    createCollector: createCollector,
    isSafeMediaPath: isSafeMediaPath,
    isIsoDateTime: isIsoDateTime,
    normalizeVerdict: normalizeVerdict,
    isVocalPresent: isVocalPresent,
    finalValueForField: finalValueForField,
    fieldApplies: fieldApplies,
    fieldRequired: fieldRequired,
    evaluateCondition: evaluateCondition,
    aggregateFromSegments: aggregateFromSegments,
    projectForAnswer: projectForAnswer,
    effectiveSegments: effectiveSegments,
    effectiveSegment: effectiveSegment,
    activeAggregateKeys: activeAggregateKeys,
    aggregateChangePoints: aggregateChangePoints,
    aggregateResult: aggregateResult,
    bareKey: bareKey,
    fieldMapFor: fieldMapFor,
    validateM034Question: validateM034Question,
    projectExamQuestion: projectExamQuestion,
    validateCandidateAnswer: validateCandidateAnswer,
    validateAnswerStructure: validateAnswerStructure,
    sealAttempt: sealAttempt,
    isAttemptSealed: isAttemptSealed,
    guardAttemptMutable: guardAttemptMutable,
    rejectDuplicateVersionId: rejectDuplicateVersionId,
    buildHostEnvelope: buildHostEnvelope,
    validateHostMessage: validateHostMessage,
    simulateHostReceipt: simulateHostReceipt
  };
});
