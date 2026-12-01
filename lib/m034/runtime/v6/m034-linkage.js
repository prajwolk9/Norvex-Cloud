/**
 * M034Linkage — SP 全局校对 ↔ SPP 结构切分 / SPP 明细标注 的纯逻辑联动模块。
 *
 * 状态：可审核草稿原型（PENDING USER REVIEW）。仅离线演示，不接入正式平台。
 * UMD：浏览器挂到 globalThis.M034.Linkage；Node 下 module.exports。
 * 依赖 m034-core.js（共享投影 effectiveSegments / finalValueForField / 聚合变化点）。
 *
 * 实现依据（已核实）：
 *  - component-linkage-a.json / component-linkage-b.json（客户前端等价重写，未执行客户代码）
 *  - manual-structure.txt（3.1 从零切分、连续边界、outro 自动落位）
 *  - manual-linkage-aggregation.txt（4.2 同步 / 4.4 聚合变化点记法）
 *  - source-adapter-review/coordinator-addendum.md、additional-rule-evidence.json
 *
 * 关键语义（按用户纠正后的规则）：
 *  - De/Pe/Me/Ve：按稳定段 ID 更新 type/start/end/status，保留 lyrics/fieldIds（不覆盖手工标注）。
 *  - Ie：SP 删除原始值时，按键清理 SPP 相同标签并标 wrong；dy 排除 arrangement_density /
 *    energy / melodic_contour / groove；passthrough / judge_only 不改。
 *  - be/eA：bpm / meter / tonality 聚合字段由聚合开关加入/移除；不把 SP 全局值无条件覆盖 SPP。
 *  - 聚合为「变化点记法」：首非 missing 段填值，中间未变化段可空，变化段再填，保留回转顺序。
 *  - 4.2 同步：仅在用户点击时把指定来源（SP 全局 或 某源段）的同名字段导入目标段，
 *    同步后标 pending + syncPending（待回听确认），不自动判对，不覆盖目标不匹配字段。
 *
 * 本模块只产出新对象，绝不修改传入的 question / answer。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./m034-core.js'));
  } else {
    var ns = root.M034 = root.M034 || {};
    ns.Linkage = factory(ns);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (core) {
  'use strict';

  // ---------------------------------------------------------------------------
  // 可配置默认值（不写死题目字段数 / 段数；调用方可 options 覆盖）
  // ---------------------------------------------------------------------------

  var CORE_AGGREGATABLE = (core && core.DEFAULT_RULES && Array.isArray(core.DEFAULT_RULES.aggregatableKeys))
    ? core.DEFAULT_RULES.aggregatableKeys.slice()
    : ['bpm', 'meter', 'tonality'];

  var DEFAULTS = {
    // dy：SP 删除传播时排除的键（客户源码 dy Set）。
    excludedKeys: ['arrangement_density', 'energy', 'melodic_contour', 'groove'],
    // be/eA：聚合开关控制的键（复用 core 可配置 aggregatableKeys，可 options 覆盖）。
    aggregateKeys: CORE_AGGREGATABLE,
    // 4.2 同步后的目标判定（不自动判对）。
    syncVerdict: 'pending',
    syncMarkPending: true
  };

  function mergeOptions(options) {
    var out = {};
    Object.keys(DEFAULTS).forEach(function (k) { out[k] = DEFAULTS[k]; });
    if (options && typeof options === 'object') {
      if (Array.isArray(options.excludedKeys)) out.excludedKeys = options.excludedKeys.slice();
      if (Array.isArray(options.aggregateKeys)) out.aggregateKeys = options.aggregateKeys.slice();
      if (options.syncVerdict !== undefined) out.syncVerdict = options.syncVerdict;
      if (options.syncMarkPending !== undefined) out.syncMarkPending = !!options.syncMarkPending;
    }
    return out;
  }

  function isAggregateKey(bare, options) {
    return options.aggregateKeys.indexOf(bare) !== -1;
  }

  function toArr(v) {
    if (v === undefined || v === null) return [];
    return Array.isArray(v) ? v.slice() : [v];
  }

  function containsByString(arr, v) {
    var s = String(v);
    for (var i = 0; i < arr.length; i++) if (String(arr[i]) === s) return true;
    return false;
  }

  function isEmptyValue(v) {
    if (v === undefined || v === null) return true;
    if (Array.isArray(v)) return v.length === 0 || v.every(function (x) { return x === '' || x == null; });
    return String(v).trim() === '';
  }

  function fromArrForField(arr, field, original) {
    if (arr.length === 0) return null;
    if (!field || !field.valueType) return arr;
    if (field.valueType === 'multiEnum') return arr.slice();
    if (field.valueType === 'text') {
      if (Array.isArray(original)) return arr.slice();
      return arr[0];
    }
    return arr[0];
  }

  // ---------------------------------------------------------------------------
  // 共享投影（委托 core，保证与校验/恢复/封存同一份实现）
  // ---------------------------------------------------------------------------

  function effectiveSegments(question, answer) {
    return core.effectiveSegments(question, answer);
  }

  function effectiveSegment(question, answer, segmentId) {
    return core.effectiveSegment(question, answer, segmentId);
  }

  function activeAggregateKeys(answer) {
    return core.activeAggregateKeys(answer);
  }

  function aggregateChangePoints(question, answer, key) {
    return core.aggregateChangePoints(question, answer, key);
  }

  function aggregateResult(question, answer, key) {
    return core.aggregateResult(question, answer, key);
  }

  // ---------------------------------------------------------------------------
  // 内部工具
  // ---------------------------------------------------------------------------

  function findAnswerSegment(answer, segmentId) {
    var segs = (answer && answer.spp && answer.spp.segments) || [];
    for (var i = 0; i < segs.length; i++) if (segs[i] && segs[i].segmentId === segmentId) return segs[i];
    return null;
  }

  function ensureAnswerSegment(answer, segmentId) {
    var seg = findAnswerSegment(answer, segmentId);
    if (!seg) {
      seg = { segmentId: segmentId, fields: {} };
      if (!answer.spp) answer.spp = {};
      if (!Array.isArray(answer.spp.segments)) answer.spp.segments = [];
      answer.spp.segments.push(seg);
    }
    if (!seg.fields) seg.fields = {};
    return seg;
  }

  function writeStructure(answer, segmentId, patch) {
    var seg = ensureAnswerSegment(answer, segmentId);
    if (!seg.structure) seg.structure = {};
    Object.keys(patch).forEach(function (k) { if (patch[k] !== undefined) seg.structure[k] = patch[k]; });
    return seg;
  }

  function mediaDurationFor(question, segment) {
    var mediaId = segment && segment.mediaId;
    var media = (question && question.media) || [];
    var m = null;
    for (var i = 0; i < media.length; i++) if (media[i] && media[i].mediaId === mediaId) { m = media[i]; break; }
    if (!m) m = media[0];
    return m && typeof m.durationMs === 'number' ? m.durationMs : null;
  }

  // ---------------------------------------------------------------------------
  // applySpChange：SP 全局字段变更 → 同步到 SPP（返回新 answer，不改原题/原答案）
  // ---------------------------------------------------------------------------

  function applySpChange(question, answer, fieldId, previousEntry, nextEntry, options) {
    options = mergeOptions(options);
    // 题目 rules 可覆盖联动配置（不写死字段/段数）；否则用 options/DEFAULTS。
    var qRules = (question && question.rules) || {};
    if (Array.isArray(qRules.aggregatableKeys)) options.aggregateKeys = qRules.aggregatableKeys.slice();
    if (Array.isArray(qRules.linkageExcludedKeys)) options.excludedKeys = qRules.linkageExcludedKeys.slice();

    var out = core.clone(answer);
    if (!out.sp) out.sp = {};
    var impacts = [];

    var fieldMap = core.fieldMapFor(question);
    var field = fieldMap[fieldId];
    var bare = core.bareKey(fieldId);

    // 1) 写入 SP 新条目（previousEntry/nextEntry 由 UI 提供，这里只落库 next）。
    out.sp[fieldId] = nextEntry ? core.clone(nextEntry) : { verdict: null, revisedValue: null, emptyReason: null };

    var prev = previousEntry || null;
    var next = nextEntry || null;
    var prevVerdict = prev ? core.normalizeVerdict(prev.verdict) : 'pending';
    var nextVerdict = next ? core.normalizeVerdict(next.verdict) : 'pending';

    // 2) 聚合开关（be/eA）：bpm/meter/tonality 由聚合开关加入/移除。
    //    只记录影响，不覆盖各段已有聚合值（变化点保留，计算用学员当前答案）。
    if (field && field.scope === 'sp' && isAggregateKey(bare, options)) {
      var prevAgg = !!(prev && prev.aggregate === true);
      var nextAgg = !!(next && next.aggregate === true);
      if (prevAgg !== nextAgg) {
        impacts.push({ type: 'aggregate', key: bare, fieldId: fieldId, enabled: nextAgg, note: '聚合 SPP 开关变更；SP 全局值不覆盖 SPP 各段值' });
      }
      return { answer: out, impacts: impacts };
    }

    // 3) 删除传播（Ie）：SP 删除原始值（旧/新判定为 wrong）时，按键清理 SPP 相同标签并标 wrong。
    //    dy 排除、passthrough/judge_only 不改、聚合开关键走上面分支。
    if (field && field.scope === 'sp' && !isAggregateKey(bare, options) && options.excludedKeys.indexOf(bare) === -1) {
      var original = question.sp && question.sp.preannotation ? question.sp.preannotation.values[fieldId] : undefined;
      var originalArr = toArr(original);
      var nextFinal = core.finalValueForField(field, next, original, core.DEFAULT_RULES);
      var nextArr = toArr(nextFinal);
      if ((prevVerdict === 'wrong' || nextVerdict === 'wrong') && originalArr.length) {
        var removed = originalArr.filter(function (v) { return !containsByString(nextArr, v); });
        if (removed.length) {
          propagateDelete(out, question, fieldId, removed, impacts, fieldMap);
        }
      }
    }

    return { answer: out, impacts: impacts };
  }

  function propagateDelete(answer, question, fieldId, removed, impacts, fieldMap) {
    var bare = core.bareKey(fieldId);
    var sppFieldId = 'spp.' + bare;
    var sppField = fieldMap[sppFieldId];
    var segments = (question.spp && question.spp.segments) || [];
    segments.forEach(function (seg) {
      var eff = core.effectiveSegment(question, answer, seg.segmentId);
      if (!eff || eff.status === 'missing') return;
      if (!sppField) return;
      var mode = sppField.mode || 'replace';
      if (mode === 'passthrough' || mode === 'judge_only') return; // 只判/透传不改
      if ((seg.fieldIds || []).indexOf(sppFieldId) === -1) return; // 目标不适用字段不覆盖
      var ansSeg = findAnswerSegment(answer, seg.segmentId);
      if (!ansSeg || !ansSeg.fields) return;
      var entry = ansSeg.fields[sppFieldId];
      var original = seg.preannotation ? seg.preannotation.values[sppFieldId] : undefined;
      var prevFinal = core.finalValueForField(sppField, entry, original, core.DEFAULT_RULES);
      var prevArr = toArr(prevFinal);
      var affected = removed.filter(function (v) { return containsByString(prevArr, v); });
      if (!affected.length) return;
      var kept = prevArr.filter(function (v) { return !containsByString(affected, v); });
      var keptValue = fromArrForField(kept, sppField, original);
      var originalRestored = JSON.stringify(keptValue) === JSON.stringify(original);
      ansSeg.fields[sppFieldId] = {
        verdict: originalRestored ? 'correct' : 'wrong',
        revisedValue: originalRestored ? null : keptValue,
        emptyReason: null
      };
      impacts.push({ type: 'delete', segmentId: seg.segmentId, fieldId: sppFieldId, removed: affected.slice(), kept: kept.slice() });
    });
    return answer;
  }

  // ---------------------------------------------------------------------------
  // 4.2 字段同步：显式选择来源并同步同名字段（仅用户点击导入，不自动判对）
  // ---------------------------------------------------------------------------

  function syncFieldToSegment(question, answer, targetSegmentId, source, fieldId, options) {
    options = mergeOptions(options);
    var out = core.clone(answer);
    var impacts = [];
    var fieldMap = core.fieldMapFor(question);

    if (fieldId.indexOf('spp.') !== 0) throw new Error('sync target must be an spp field');
    var targetField = fieldMap[fieldId];
    if (!targetField) throw new Error('unknown target field: ' + fieldId);

    var targetKey = core.bareKey(fieldId);
    var seg = (question.spp && question.spp.segments || []).find(function (s) { return s.segmentId === targetSegmentId; });
    if (!seg) throw new Error('unknown target segment: ' + targetSegmentId);
    if ((seg.fieldIds || []).indexOf(fieldId) === -1) throw new Error('field not applicable to target segment: ' + fieldId);

    var sourceValue, sourceTag;
    if (source === 'sp' || (source && source.kind === 'sp')) {
      var spFieldId = 'sp.' + targetKey;
      var spField = fieldMap[spFieldId];
      if (!spField) throw new Error('no matching sp field: ' + spFieldId);
      var spEntry = out.sp ? out.sp[spFieldId] : undefined;
      var spOrig = question.sp && question.sp.preannotation ? question.sp.preannotation.values[spFieldId] : undefined;
      sourceValue = core.finalValueForField(spField, spEntry, spOrig, core.DEFAULT_RULES);
      sourceTag = 'sp';
    } else {
      var srcSegId = typeof source === 'string' ? source : (source && source.segmentId);
      if (!srcSegId) throw new Error('invalid sync source');
      var srcSeg = (question.spp && question.spp.segments || []).find(function (s) { return s.segmentId === srcSegId; });
      if (!srcSeg) throw new Error('unknown source segment: ' + srcSegId);
      var srcAnsSeg = findAnswerSegment(out, srcSegId);
      var srcEntry = srcAnsSeg && srcAnsSeg.fields ? srcAnsSeg.fields[fieldId] : undefined;
      var srcOrig = srcSeg.preannotation ? srcSeg.preannotation.values[fieldId] : undefined;
      sourceValue = core.finalValueForField(targetField, srcEntry, srcOrig, core.DEFAULT_RULES);
      sourceTag = 'seg:' + srcSegId;
    }

    if (isEmptyValue(sourceValue)) {
      impacts.push({ type: 'sync-skipped', segmentId: targetSegmentId, fieldId: fieldId, source: sourceTag, reason: 'source-value-empty' });
      return { answer: out, impacts: impacts };
    }

    var ansSeg = ensureAnswerSegment(out, targetSegmentId);
    ansSeg.fields[fieldId] = {
      verdict: options.syncVerdict,
      revisedValue: core.clone(sourceValue),
      emptyReason: null,
      source: sourceTag,
      syncPending: options.syncMarkPending
    };
    impacts.push({
      type: 'sync', segmentId: targetSegmentId, fieldId: fieldId, source: sourceTag,
      value: core.clone(sourceValue), pendingConfirm: options.syncMarkPending,
      note: '同步只是效率工具，不是自动判对；需回听当前段确认'
    });
    return { answer: out, impacts: impacts };
  }

  // ---------------------------------------------------------------------------
  // 3.1 连续边界更新：前段 end 连后段 start；倒数第二段完成 → outro 自动落位媒体末尾
  // ---------------------------------------------------------------------------

  function updateSegmentBoundary(question, answer, segmentId, patch, options) {
    options = mergeOptions(options);
    var out = core.clone(answer);
    var impacts = [];
    patch = patch || {};

    var eff = core.effectiveSegments(question, out);
    var known = eff.some(function (s) { return s.segmentId === segmentId; });
    if (!known) throw new Error('unknown segment: ' + segmentId);

    writeStructure(out, segmentId, patch);

    var positioned = core.effectiveSegments(question, out).filter(function (s) { return s.status !== 'missing'; });
    var pIdx = positioned.findIndex(function (s) { return s.segmentId === segmentId; });
    if (pIdx < 0) return { answer: out, impacts: impacts };

    var cur = positioned[pIdx];

    if (patch.endMs !== undefined && pIdx + 1 < positioned.length) {
      var nxt = positioned[pIdx + 1];
      writeStructure(out, nxt.segmentId, { startMs: patch.endMs });
      impacts.push({ type: 'continuity', segmentId: nxt.segmentId, field: 'startMs', from: nxt.startMs, to: patch.endMs, reason: 'prev-end-links-next-start' });
    }
    if (patch.startMs !== undefined && pIdx - 1 >= 0) {
      var prv = positioned[pIdx - 1];
      writeStructure(out, prv.segmentId, { endMs: patch.startMs });
      impacts.push({ type: 'continuity', segmentId: prv.segmentId, field: 'endMs', from: prv.endMs, to: patch.startMs, reason: 'next-start-links-prev-end' });
    }

    // 倒数第二段填完 → 最后一段（outro）自动落位到媒体末尾
    if (patch.endMs !== undefined && pIdx === positioned.length - 2) {
      var last = positioned[positioned.length - 1];
      var mediaDur = mediaDurationFor(question, last);
      if (mediaDur != null) {
        writeStructure(out, last.segmentId, { startMs: patch.endMs, endMs: mediaDur });
        impacts.push({ type: 'auto-fill-outro', segmentId: last.segmentId, field: 'startMs', from: last.startMs, to: patch.endMs, reason: 'outro-start-follows-prev-end' });
        impacts.push({ type: 'auto-fill-outro', segmentId: last.segmentId, field: 'endMs', from: last.endMs, to: mediaDur, reason: 'outro-ends-at-media-end' });
      }
    }

    return { answer: out, impacts: impacts };
  }

  // ---------------------------------------------------------------------------
  // 结构完成度：草稿允许未切完零时长，最终提交拒绝未完成
  // ---------------------------------------------------------------------------

  function structureCompletion(question, answer) {
    var unfinished = [];
    var positionedCount = 0;
    core.effectiveSegments(question, answer).forEach(function (s, i) {
      if (s.status === 'missing') return;
      positionedCount++;
      if (s.startMs == null || s.endMs == null || s.endMs <= s.startMs) {
        unfinished.push({
          segmentId: s.segmentId, index: i,
          reason: (s.startMs == null || s.endMs == null) ? 'missing-time' : 'zero-or-negative-duration',
          startMs: s.startMs, endMs: s.endMs
        });
      }
    });
    return { complete: unfinished.length === 0, unfinished: unfinished, positionedCount: positionedCount };
  }

  // ---------------------------------------------------------------------------
  // 导出
  // ---------------------------------------------------------------------------

  return {
    DEFAULTS: DEFAULTS,
    mergeOptions: mergeOptions,
    effectiveSegments: effectiveSegments,
    effectiveSegment: effectiveSegment,
    activeAggregateKeys: activeAggregateKeys,
    aggregateChangePoints: aggregateChangePoints,
    aggregateResult: aggregateResult,
    applySpChange: applySpChange,
    syncFieldToSegment: syncFieldToSegment,
    updateSegmentBoundary: updateSegmentBoundary,
    structureCompletion: structureCompletion
  };
});
