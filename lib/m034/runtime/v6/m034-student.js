/**
 * M034 学员工作台（m034-student.js）。BeatHamster 产线高保真视觉与交互还原，UMD → M034.Student。
 * 支持三种挂载：独立学员版（candidate.html）、完整原型学员页（index.html）、平台受控实训 iframe（platformMode:true）。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.M034 = root.M034 || {};
    root.M034.Student = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var CORE, UI;
  function init(core, ui) { CORE = core; UI = ui; }
  function DICT() { return (typeof globalThis !== 'undefined' && globalThis.M034 && globalThis.M034.Dictionaries) || {}; }

  var SEGMENT_COLORS = ['#3370ff', '#00a870', '#f54a45', '#7f3bf5', '#00a1d6', '#f76707', '#00848a'];
  var TREE_FIELD_KEYS = new Set([
    'sound_info', 'language', 'genre', 'theme', 'scene', 'mood',
    'vocal_gender', 'vocal_timbre', 'vocal_register', 'vocal_technique', 'instrument_playing'
  ]);
  var FIXED_CHECK_MULTI_KEYS = new Set(['backing_vocal', 'pitch_range', 'groove']);

  function iconSvg(kind) {
    if (kind === 'back') return UI.svg(['M15 18l-6-6 6-6'], { size: 15 });
    if (kind === 'copy') return UI.svg([{ tag: 'rect', x: 9, y: 9, width: 13, height: 13, rx: 2 }, 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'], { size: 14 });
    if (kind === 'info') return UI.svg([{ tag: 'circle', cx: 12, cy: 12, r: 10 }, 'M12 16v-4', 'M12 8h.01'], { size: 15 });
    if (kind === 'clock') return UI.svg([{ tag: 'circle', cx: 12, cy: 12, r: 9 }, 'M12 7v5l3 2'], { size: 14 });
    if (kind === 'eye') return UI.svg(['M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z', { tag: 'circle', cx: 12, cy: 12, r: 2.5 }], { size: 14 });
    if (kind === 'eye-off') return UI.svg(['M17.94 17.94A10.94 10.94 0 0 1 12 18c-6.5 0-10-6-10-6a18.5 18.5 0 0 1 5.06-5.94', 'M9.9 4.24A10.9 10.9 0 0 1 12 4c6.5 0 10 6 10 6a18.5 18.5 0 0 1-2.16 3.19', 'M1 1l22 22'], { size: 14 });
    if (kind === 'play') return UI.svg(['M8 5v14l11-7z'], { size: 14, fill: 'currentColor', stroke: 'none' });
    if (kind === 'pause') return UI.svg([{ tag: 'rect', x: 6, y: 5, width: 4, height: 14, rx: 1 }, { tag: 'rect', x: 14, y: 5, width: 4, height: 14, rx: 1 }], { size: 14, fill: 'currentColor', stroke: 'none' });
    if (kind === 'music') return UI.svg(['M9 18V5l12-2v13', { tag: 'circle', cx: 6, cy: 18, r: 3 }, { tag: 'circle', cx: 18, cy: 16, r: 3 }], { size: 20 });
    if (kind === 'trash') return UI.svg(['M3 6h18', 'M8 6V4h8v2', 'M19 6l-1 14H6L5 6'], { size: 13 });
    if (kind === 'reset') return UI.svg(['M3 12a9 9 0 1 0 3-6.7L3 8', 'M3 3v5h5'], { size: 13 });
    if (kind === 'chev-down') return UI.svg(['M6 9l6 6 6-6'], { size: 12 });
    return UI.svg(['M9 18l6-6-6-6'], { size: 12 });
  }

  function create(container, options) {
    options = options || {};
    var questions = options.questions || [];
    var language = options.language === 'en' ? 'en' : 'zh';
    var i18n = globalThis.M034 && globalThis.M034.I18n;
    function T(value) { return i18n ? i18n.text(value, language) : value; }
    function localized(value) { return CORE.localeText(value, language === 'en' ? 'en' : 'zh-CN'); }
    function segmentLabel(value) { return i18n ? i18n.segment(value, language) : value; }
    function segmentName(segment) {
      var index = question().spp.segments.findIndex(function (item) { return item.segmentId === segment.segmentId; });
      return index >= 0 ? (index + 1) + '. ' + segmentLabel(segment.type) : segmentLabel(segment.type);
    }
    function optionName(en, cn) { return language === 'en' ? en : (cn && cn !== en ? cn + ' (' + en + ')' : en); }
    function setLanguage(next) {
      if ((next !== 'zh' && next !== 'en') || next === language) return;
      language = next;
      document.documentElement.lang = next === 'en' ? 'en' : 'zh-CN';
      if (state.disposed) return;
      var scroll = window.scrollY;
      render();
      window.scrollTo(0, scroll);
    }

    var config = options.config || {};
    var storageKey = options.storageKey || 'm034.student.draft.v7';
    var state = {
      index: 0,
      answers: {},
      tab: 'sp',
      segmentId: null,
      overview: true,
      infoOpen: false,
      spOnlyConfirmOpen: false,
      resetConfirmOpen: false,
      audio: null,
      playingSegmentId: null,
      boundFiles: {},
      mediaError: false,
      mediaReady: false,
      peaks: null,
      disposed: false,
      generation: 0,
      searchByRow: {},
      openNodesByRow: {},
      scrollByRow: {},
      timerHandle: null,
      lastTimeRenderSec: -1
    };

    var shell = UI.h('div', { class: 'm034-shell m034-bh' + (options.platformMode ? ' m034-platform' : '') }, []);
    var topHeader = UI.h('div', { class: 'm034-bh-header' }, []);
    var workspace = UI.h('div', { class: 'm034-workspace' }, []);
    var overview = UI.h('div', { class: 'm034-overview-slot' }, []);
    var audioBar = UI.h('div', { class: 'm034-bh-audiobar' }, []);
    var body = UI.h('div', { class: 'm034-view-body' }, []);
    var footer = UI.h('div', { class: 'm034-actions' }, []);
    workspace.append(overview, audioBar, body);
    shell.append(topHeader, workspace, footer);
    container.appendChild(shell);

    if (!questions.length) {
      body.appendChild(UI.h('div', { class: 'm034-card' }, [T('暂无可作答的已发布题目。')]));
      return { destroy: function () { shell.remove(); } };
    }

    function baseQuestion() { return questions[state.index]; }
    function question() {
      var base = baseQuestion();
      return CORE.projectForAnswer(base, state.answers[base.questionVersionId]);
    }
    function emptyEntry() { return { verdict: null, revisedValue: null, emptyReason: null }; }
    function answer() {
      var base = baseQuestion();
      var result = state.answers[base.questionVersionId];
      if (!result) {
        result = {
          schemaVersion: CORE.ANSWER_SCHEMA_VERSION,
          attemptId: options.attemptId || ('m034-attempt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8)),
          questionVersionId: base.questionVersionId,
          persona: options.platformMode
            ? { displayName: T('项目实训学员'), role: 'candidate' }
            : { displayName: T('演示标注员'), role: 'demo_candidate' },
          startedAt: new Date().toISOString(),
          startedMs: Date.now(),
          durationMs: 0,
          sp: {},
          spp: { segments: [] },
          sealed: false,
          spOnly: false
        };
        state.answers[base.questionVersionId] = result;
      }
      if (!result.sealed) {
        var projected = question();
        projected.dictionaries.fieldDictionary.filter(function (f) { return f.scope === 'sp'; }).forEach(function (f) {
          if (!result.sp[f.fieldId]) result.sp[f.fieldId] = emptyEntry();
        });
        projected.spp.segments.forEach(function (seg) {
          var target = result.spp.segments.find(function (entry) { return entry.segmentId === seg.segmentId; });
          if (!target) { target = { segmentId: seg.segmentId, fields: {} }; result.spp.segments.push(target); }
          seg.fieldIds.forEach(function (fid) { if (!target.fields[fid]) target.fields[fid] = emptyEntry(); });
        });
      }
      if (!state.segmentId || !base.spp.segments.some(function (s) { return s.segmentId === state.segmentId; })) {
        state.segmentId = base.spp.segments[0] && base.spp.segments[0].segmentId;
      }
      return result;
    }

    function sealed() { return options.readOnly === true || answer().sealed === true; }
    function rules() { return CORE.mergeRules(question().rules); }
    function fieldMap() { return CORE.fieldMapFor(question()); }
    function bareKey(fieldId) { return String(fieldId || '').replace(/^(?:sp|spp)\./, ''); }
    function segmentAnswer(segmentId) { return answer().spp.segments.find(function (s) { return s.segmentId === segmentId; }); }
    function entryFor(fieldId, segmentId) {
      if (segmentId) {
        var s = segmentAnswer(segmentId);
        return s && s.fields ? s.fields[fieldId] : undefined;
      }
      return answer().sp[fieldId];
    }
    function originalFor(fieldId, segmentId) {
      var source = segmentId
        ? question().spp.segments.find(function (s) { return s.segmentId === segmentId; })
        : question().sp;
      return source && source.preannotation && source.preannotation.values ? source.preannotation.values[fieldId] : undefined;
    }
    function finalValue(fieldId, segmentId) {
      return CORE.finalValueForField(
        fieldMap()[fieldId] || {},
        entryFor(fieldId, fieldId.indexOf('sp.') === 0 ? null : segmentId),
        originalFor(fieldId, fieldId.indexOf('sp.') === 0 ? null : segmentId),
        rules()
      );
    }
    function applies(field, segmentId) {
      return !field.appliesWhen || CORE.evaluateCondition(field.appliesWhen, function (fid) { return finalValue(fid, segmentId); });
    }
    function required(field, segmentId) {
      return CORE.fieldRequired(field, { soundInfoFinalValue: finalValue(field.scope + '.' + rules().vocalPresence.sourceFieldKey, segmentId) }, rules());
    }
    function asList(value) { return value == null || value === '' ? [] : (Array.isArray(value) ? value : [value]); }
    function same(left, right) { return JSON.stringify(left) === JSON.stringify(right); }
    function display(value) {
      return asList(value).map(function (item) { return typeof item === 'object' ? JSON.stringify(item) : String(item); }).join(' / ') || T('无值');
    }
    function media() { return question().media[0]; }
    function isNonEmptyValue(v) {
      if (v === undefined || v === null) return false;
      if (Array.isArray(v)) return v.length > 0 && v.some(function (x) { return x !== '' && x != null; });
      return String(v).trim() !== '';
    }
    function displayTagLabel(fieldKey, rawVal) {
      var d = DICT();
      var zh = d.zhFor ? d.zhFor(fieldKey, rawVal, question()) : null;
      if (language === 'en' || !zh || zh === String(rawVal)) return String(rawVal);
      return String(rawVal) + ' · ' + zh;
    }

    function save(silent) {
      if (options.platformMode) {
        if (!options.readOnly && options.onAnswerChange) options.onAnswerChange(CORE.clone(answer()));
        if (!silent) UI.toast(T('答案已传递到项目实训页面，请使用外层“保存答案”写入服务器。'));
        return true;
      }
      if (options.preview) return true;
      try {
        localStorage.setItem(storageKey, JSON.stringify({
          answers: state.answers,
          index: state.index,
          questionVersionId: baseQuestion().questionVersionId,
          tab: state.tab,
          activeSegmentId: state.segmentId,
          overview: state.overview
        }));
        state.storageFailed = false;
        if (!silent) UI.toast(T('草稿已保存'));
        return true;
      } catch (error) {
        if (!state.storageFailed) UI.toast(T('草稿保存失败，请导出答案备份：') + error.message, 'error');
        state.storageFailed = true;
        return false;
      }
    }

    function restore() {
      try {
        var saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
        if (!saved || !saved.answers) return;
        Object.keys(saved.answers).forEach(function (versionId) {
          var base = questions.find(function (item) { return item.questionVersionId === versionId; });
          if (base && CORE.validateAnswerStructure(saved.answers[versionId], base).ok) {
            state.answers[versionId] = saved.answers[versionId];
          }
        });
        var selected = questions.findIndex(function (item) { return item.questionVersionId === saved.questionVersionId; });
        state.index = selected >= 0 ? selected : 0;
        if (['sp', 'spp', 'spp-detail'].indexOf(saved.tab) !== -1) state.tab = saved.tab;
        state.segmentId = saved.activeSegmentId;
        state.overview = saved.overview !== false;
      } catch (error) {
        UI.toast(T('保存的草稿无法读取，请导入备份。'), 'error');
      }
    }

    function commit(field, segmentId, next, redraw) {
      if (sealed()) return;
      if (Array.isArray(next.revisedValue) && !next.revisedValue.length) next.revisedValue = null;
      var current = answer();
      var prior = CORE.clone(entryFor(field.fieldId, segmentId) || emptyEntry());
      if (segmentId) {
        segmentAnswer(segmentId).fields[field.fieldId] = next;
      } else {
        var changed = CORE.Linkage.applySpChange(question(), current, field.fieldId, prior, next);
        current.sp[field.fieldId] = changed.answer.sp[field.fieldId];
        current.spp = changed.answer.spp;
        if (prior.aggregate && !next.aggregate) {
          var targetId = field.fieldId.replace(/^sp\./, 'spp.');
          current.spp.segments.forEach(function (segment) {
            var original = baseQuestion().spp.segments.find(function (item) { return item.segmentId === segment.segmentId; });
            if (!original.fieldIds.includes(targetId) && !(segment.addedFieldIds || []).includes(targetId)) {
              delete segment.fields[targetId];
            }
          });
        }
      }
      save(true);
      if (redraw !== false) refreshField(field, segmentId);
      else { renderOverview(); updateCardDots(); updateProgressPill(); }
      refreshDependencies(field, segmentId);
    }

    function refreshDependencies(field, segmentId) {
      question().dictionaries.fieldDictionary.forEach(function (dependent) {
        if (dependent.fieldId === field.fieldId) return;
        if ((dependent.appliesWhen && JSON.stringify(dependent.appliesWhen).indexOf(field.fieldId) !== -1) ||
            (field.fieldId.slice(-11) === '.sound_info' && dependent.required === 'vocal_present')) {
          refreshField(dependent, dependent.scope === 'sp' ? null : segmentId);
        }
      });
    }

    function rowId(field, segmentId) { return 'fld-' + (segmentId ? segmentId + '-' : '') + field.fieldId; }

    function preserveRow(row, operation, controlKey, treeScrollTop) {
      var position = row.getBoundingClientRect().top;
      var identifier = row.id;
      operation();
      var replacement = document.getElementById(identifier);
      if (!replacement) return;
      if (typeof window !== 'undefined' && typeof window.scrollBy === 'function') {
        window.scrollBy(0, replacement.getBoundingClientRect().top - position);
      }
      if (treeScrollTop != null) {
        var newTree = replacement.querySelector('.m034-tree-scroll');
        if (newTree) newTree.scrollTop = treeScrollTop;
      }
      if (controlKey) {
        var focus = replacement.querySelector('[data-control="' + controlKey + '"]');
        if (focus) {
          focus.focus({ preventScroll: true });
          if (typeof focus.selectionStart === 'number' && focus.value && (controlKey === 'search' || controlKey.indexOf('tech-') === 0)) {
            try { focus.setSelectionRange(focus.value.length, focus.value.length); } catch (e) {}
          }
        }
      }
    }

    function refreshField(field, segmentId) {
      var id = rowId(field, segmentId);
      var row = document.getElementById(id);
      if (!row) return;
      var active = document.activeElement;
      var key = row.contains(active) && active.getAttribute('data-control');
      var tree = row.querySelector('.m034-tree-scroll');
      var scrollTop = tree ? tree.scrollTop : (state.scrollByRow[id] != null ? state.scrollByRow[id] : null);
      var replacement = renderField(field, segmentId, { compactAggregate: !!row.dataset.aggCompact });
      preserveRow(row, function () {
        row.replaceWith(replacement);
        renderOverview();
        updateCardDots();
        updateProgressPill();
      }, key, scrollTop);
    }

    function valueTags(containerNode, value, className, fieldKey) {
      var values = asList(value);
      if (!values.length) {
        containerNode.appendChild(UI.h('span', { class: 'm034-empty-note' }, [T('无值')]));
        return;
      }
      values.forEach(function (item) {
        var text = String(item);
        var titleText = fieldKey ? displayTagLabel(fieldKey, text) : text;
        containerNode.appendChild(UI.h('span', { class: className || 'm034-tag-chip-blue', title: titleText }, [text]));
      });
    }

    function getOpenSet(rId) {
      if (!state.openNodesByRow[rId]) state.openNodesByRow[rId] = {};
      return state.openNodesByRow[rId];
    }

    function renderTreePicker(opts) {
      var field = opts.field;
      var rId = opts.rowId;
      var key = bareKey(field.fieldId);
      var dict = DICT();
      var tree = dict.getTree ? dict.getTree(key) : null;
      var fixed = dict.getFixedOptions ? dict.getFixedOptions(key) : null;
      var isSingle = field.valueType === 'enum';
      var origList = opts.originalList;
      var currentList = opts.currentList;
      var isSupp = opts.verdict === 'supplement';
      var storeList = opts.storeList;
      var storeSingle = opts.storeSingle;
      var searchQ = state.searchByRow[rId] || '';
      var openSet = getOpenSet(rId);

      // Default open root branches that already contain a selected item (first render only)
      if (!state.openNodesByRow[rId + ':init']) {
        state.openNodesByRow[rId + ':init'] = true;
        if (tree && dict.ancestorsFor) {
          currentList.forEach(function (val) {
            dict.ancestorsFor(key, val).forEach(function (anc) { openSet[anc] = true; });
            // For instrument_playing, expand branch holding checked instrument
            if (key === 'instrument_playing' && dict.canon) {}
          });
          if (key === 'instrument_playing') {
            var baseSet = new Set(currentList.map(function (v) { return String(v).split(':')[0].trim().toLowerCase(); }));
            (function markOpen(nodes) {
              var any = false;
              nodes.forEach(function (n) {
                var hit = baseSet.has(n.en.toLowerCase());
                if (n.c && markOpen(n.c)) { openSet[n.en] = true; any = true; }
                if (hit) any = true;
              });
              return any;
            })(tree);
          }
          if (key === 'sound_info' && tree[0]) openSet[tree[0].en] = true;
        }
      }

      var card = UI.h('div', { class: 'm034-editor-card' }, [
        UI.h('div', { class: 'm034-editor-card-title' }, [
          UI.h('span', {}, [T('选择正确的') + localized(field.label)]),
          UI.h('span', { class: 'm034-editor-card-sub' }, [isSingle ? T('单选') : T('已选 ') + currentList.length + T(' 项')])
        ])
      ]);

      // Search box for trees & multi-option lists
      if (tree || (fixed && fixed.length > 5)) {
        var searchInput = UI.h('input', {
          type: 'text',
          class: 'm034-input m034-tree-search',
          placeholder: T('搜索中文或英文标签...'),
          value: searchQ,
          'data-control': 'search',
          'aria-label': T('搜索') + localized(field.label)
        }, []);
        searchInput.oninput = function () {
          state.searchByRow[rId] = searchInput.value;
          refreshField(field, opts.segmentId);
        };
        card.appendChild(searchInput);
      }

      var scrollBox = UI.h('div', { class: 'm034-tree-scroll' }, []);
      scrollBox.onscroll = function () { state.scrollByRow[rId] = scrollBox.scrollTop; };

      function selectedInstrumentEntry(baseEn) {
        return currentList.find(function (val) {
          return String(val).split(':')[0].trim().toLowerCase() === baseEn.toLowerCase();
        });
      }

      function toggleTag(nodeEn) {
        if (isSingle) {
          storeSingle(currentList[0] === nodeEn ? null : nodeEn);
          return;
        }
        if (key === 'instrument_playing') {
          var existing = selectedInstrumentEntry(nodeEn);
          if (existing) {
            if (isSupp && origList.indexOf(existing) !== -1) return;
            storeList(currentList.filter(function (v) { return v !== existing; }));
          } else {
            storeList(currentList.concat([nodeEn]));
          }
          return;
        }
        var isChecked = currentList.indexOf(nodeEn) !== -1;
        if (isChecked) {
          if (isSupp && origList.indexOf(nodeEn) !== -1) return;
          var desc = dict.descendantsFor ? dict.descendantsFor(key, nodeEn) : [];
          var removeSet = new Set([nodeEn].concat(desc));
          var next = currentList.filter(function (v) {
            if (isSupp && origList.indexOf(v) !== -1) return true;
            return !removeSet.has(v);
          });
          storeList(next);
        } else {
          var toAdd = dict.ancestorsFor ? dict.ancestorsFor(key, nodeEn) : [nodeEn];
          var merged = currentList.slice();
          toAdd.forEach(function (item) { if (merged.indexOf(item) === -1) merged.push(item); });
          storeList(merged);
        }
      }

      function renderRowItem(node, optsRow) {
        optsRow = optsRow || {};
        var isVirtualRoot = (key === 'sound_info' && node.en === 'Music' && optsRow.depth === 0);
        var existingInst = key === 'instrument_playing' ? selectedInstrumentEntry(node.en) : null;
        var isChecked = key === 'instrument_playing' ? !!existingInst : currentList.indexOf(node.en) !== -1;
        var isLockedOrig = !isSingle && isSupp && (isChecked && origList.indexOf(existingInst || node.en) !== -1);

        var row = UI.h('div', {
          class: 'm034-tree-row' + (isChecked ? ' checked' : '') + (isLockedOrig ? ' disabled' : '')
        }, []);

        if (optsRow.hasChildren) {
          var expBtn = UI.h('button', {
            type: 'button',
            class: 'm034-tree-expand',
            'aria-label': (optsRow.isOpen ? T('收起 ') : T('展开 ')) + (language === 'en' ? node.en : node.cn)
          }, [iconSvg(optsRow.isOpen ? 'chev-down' : 'chev-right')]);
          expBtn.onclick = function (e) {
            e.stopPropagation();
            openSet[node.en] = !openSet[node.en];
            refreshField(field, opts.segmentId);
          };
          row.appendChild(expBtn);
        } else if (optsRow.showSpacer) {
          row.appendChild(UI.h('span', { class: 'm034-tree-spacer' }, []));
        }

        if (isVirtualRoot) {
          var rootTitle = UI.h('span', { class: 'm034-tree-check-label' }, [
            UI.h('span', { class: 'm034-tree-cn' }, [language === 'en' ? node.en : node.cn]),
            language === 'zh' ? UI.h('span', { class: 'm034-tree-en' }, [node.en]) : null
          ]);
          rootTitle.onclick = function () { openSet[node.en] = !openSet[node.en]; refreshField(field, opts.segmentId); };
          row.appendChild(rootTitle);
          return row;
        }

        var ctrl = UI.h('input', {
          type: isSingle ? 'radio' : 'checkbox',
          name: isSingle ? ('tree-radio-' + rId) : undefined,
          checked: isChecked,
          disabled: isLockedOrig,
          'data-control': optsRow.ctrlKey
        }, []);
        ctrl.onchange = function () { toggleTag(node.en); };

        var lbl = UI.h('label', { class: 'm034-tree-check-label' }, [
          ctrl,
          UI.h('span', { class: 'm034-tree-cn' }, [language === 'en' ? node.en : (node.cn || node.en)]),
          language === 'zh' && node.cn && node.cn !== node.en ? UI.h('span', { class: 'm034-tree-en' }, [node.en]) : null
        ]);
        if (optsRow.pathHint) {
          lbl.appendChild(UI.h('span', { class: 'm034-tree-path' }, [optsRow.pathHint]));
        }
        row.appendChild(lbl);

        // Instrument playing inline technique remark input
        if (key === 'instrument_playing' && isChecked && !isLockedOrig) {
          var parsedInst = dict.canonicalInstrumentBase ? dict.canonicalInstrumentBase(existingInst) : { base: node.en, technique: '' };
          var techInput = UI.h('input', {
            type: 'text',
            class: 'm034-tech-input',
            placeholder: T('演奏技法（如 Arpeggio）'),
            value: parsedInst.technique || '',
            'data-control': 'tech-' + node.en,
            'aria-label': (language === 'en' ? node.en : node.cn) + T(' 演奏技法')
          }, []);
          techInput.onclick = function (e) { e.stopPropagation(); };
          techInput.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); techInput.blur(); } };
          techInput.onchange = function () {
            var res = dict.validateTechniqueRemark ? dict.validateTechniqueRemark(techInput.value) : { ok: true, value: techInput.value.trim() };
            if (!res.ok) {
              UI.toast(res.error, 'error');
              techInput.value = parsedInst.technique || '';
              return;
            }
            var replacement = res.value ? (parsedInst.base + ': ' + res.value) : parsedInst.base;
            var next = currentList.map(function (item) { return item === existingInst ? replacement : item; });
            storeList(next);
          };
          row.appendChild(techInput);
        }
        return row;
      }

      if (tree) {
        var trimmedQ = searchQ.trim();
        if (trimmedQ) {
          var matches = dict.searchTree ? dict.searchTree(key, trimmedQ) : [];
          if (!matches.length) {
            scrollBox.appendChild(UI.h('div', { class: 'm034-empty-note', style: 'padding:12px;text-align:center;' }, [T('未找到匹配的标签')]));
          } else {
            matches.slice(0, 120).forEach(function (item, idx) {
              var path = language === 'en' ? (item.pathEn || [item.en]) : item.pathCn;
              var parentPath = path.length > 1 ? path.slice(0, -1).join(' / ') : '';
              scrollBox.appendChild(renderRowItem(item, { depth: 0, hasChildren: false, showSpacer: false, pathHint: parentPath, ctrlKey: 'option-search-' + idx }));
            });
          }
        } else {
          var optIdx = 0;
          function renderTreeNodes(nodes, depth) {
            var frag = document.createDocumentFragment();
            nodes.forEach(function (node) {
              var wrap = UI.h('div', { class: 'm034-tree-node' }, []);
              var hasChildren = !!(node.c && node.c.length);
              var isOpen = !!openSet[node.en];
              wrap.appendChild(renderRowItem(node, { depth: depth, hasChildren: hasChildren, showSpacer: true, isOpen: isOpen, ctrlKey: 'option-' + (optIdx++) }));
              if (hasChildren && isOpen) {
                var sub = UI.h('div', { class: 'm034-tree-children' }, []);
                sub.appendChild(renderTreeNodes(node.c, depth + 1));
                wrap.appendChild(sub);
              }
              frag.appendChild(wrap);
            });
            return frag;
          }
          scrollBox.appendChild(renderTreeNodes(tree, 0));
        }
      } else if (fixed) {
        var qLower = searchQ.trim().toLowerCase();
        fixed.filter(function (f) {
          return !qLower || f.cn.toLowerCase().indexOf(qLower) !== -1 || f.en.toLowerCase().indexOf(qLower) !== -1;
        }).forEach(function (f, idx) {
          scrollBox.appendChild(renderRowItem({ en: f.value, cn: f.cn }, { depth: 0, hasChildren: false, showSpacer: false, ctrlKey: 'option-' + idx }));
        });
      }

      card.appendChild(scrollBox);
      card.appendChild(UI.h('div', { class: 'm034-editor-foot' }, [T('选择区辅助展示中文，保存和预览使用英文标准标签。')]));
      return card;
    }

    function renderSideColumn(opts) {
      var field = opts.field;
      var key = bareKey(field.fieldId);
      var dict = DICT();
      var origList = opts.originalList;
      var currentList = opts.currentList;
      var isSingle = field.valueType !== 'multiEnum';
      var side = UI.h('div', { class: 'm034-editor-side' }, []);

      // 1) 体系外补充 card
      if (!opts.hideNonStandard) {
        var nsCard = UI.h('div', { class: 'm034-editor-card' }, [
          UI.h('div', { class: 'm034-editor-card-title' }, [
            UI.h('span', {}, [T('体系外补充')]),
            UI.h('span', { class: 'm034-editor-card-sub' }, [field.allowNonStandard ? T('Title Case 英文') : T('不支持')])
          ])
        ]);
        if (field.allowNonStandard) {
          var customItems = currentList.filter(function (item) {
            return dict.isStandardValue ? !dict.isStandardValue(key, item, question()) : true;
          });
          if (customItems.length) {
            var chips = UI.h('div', { class: 'm034-custom-chips' }, []);
            customItems.forEach(function (item) {
              var locked = opts.verdict === 'supplement' && origList.indexOf(item) !== -1;
              var delBtn = locked ? null : UI.h('button', { type: 'button', class: 'm034-chip-del', 'aria-label': T('删除 ') + item }, ['×']);
              if (delBtn) {
                delBtn.onclick = function () {
                  if (isSingle) opts.storeSingle(null);
                  else opts.storeList(currentList.filter(function (x) { return x !== item; }));
                };
              }
              chips.appendChild(UI.h('span', { class: 'm034-orange-chip' }, [String(item), delBtn]));
            });
            nsCard.appendChild(chips);
          }
          var customInput = UI.h('input', {
            type: 'text',
            class: 'm034-input',
            placeholder: key === 'instrument_playing' ? T('输入如 Vibraphone: Bowing 按 Enter') : T('输入英文标签后按 Enter'),
            'data-control': 'custom',
            'aria-label': T('体系外补充')
          }, []);
          customInput.onkeydown = function (event) {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            var res = dict.validateNonStandardTag
              ? dict.validateNonStandardTag(customInput.value)
              : { ok: true, value: customInput.value.trim() };
            if (!res.ok) { UI.toast(res.error, 'error'); return; }
            if (isSingle) {
              opts.storeSingle(res.value);
            } else if (currentList.indexOf(res.value) === -1) {
              opts.storeList(currentList.concat([res.value]));
            }
          };
          nsCard.appendChild(customInput);
        } else {
          nsCard.appendChild(UI.h('div', { class: 'm034-empty-note' }, [T('当前维度不支持体系外标签')]));
        }
        side.appendChild(nsCard);
      }

      // 2) 留空原因 card
      if (opts.verdict === 'wrong' && !opts.aggregateSegment) {
        var reasonCard = UI.h('div', { class: 'm034-editor-card' }, [
          UI.h('div', { class: 'm034-editor-card-title' }, [
            UI.h('span', {}, [T('留空原因')]),
            UI.h('span', { class: 'm034-editor-card-sub' }, [T('无值时填写')])
          ])
        ]);
        var reasonInput = UI.h('input', {
          type: 'text',
          class: 'm034-input',
          placeholder: T('无法给出值时填写留空原因'),
          value: opts.record.emptyReason || '',
          'data-control': 'reason',
          'aria-label': T('留空原因')
        }, []);
        reasonInput.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); reasonInput.blur(); } };
        reasonInput.onchange = function () {
          var next = CORE.clone(entryFor(field.fieldId, opts.segmentId) || emptyEntry());
          next.emptyReason = reasonInput.value.trim() || null;
          commit(field, opts.segmentId, next);
        };
        reasonCard.appendChild(reasonInput);
        side.appendChild(reasonCard);
      }

      return side;
    }

    function renderEditor(field, segmentId, record, original, aggregateSegment) {
      var rId = rowId(field, segmentId);
      var key = bareKey(field.fieldId);
      var dict = DICT();
      var origList = asList(original);
      var verdict = record.verdict;
      var effectiveCurrent = finalValue(field.fieldId, segmentId);
      var currentList = verdict === 'supplement'
        ? asList(effectiveCurrent)
        : asList(aggregateSegment ? effectiveCurrent : record.revisedValue);

      function storeSingle(value) {
        var next = CORE.clone(entryFor(field.fieldId, segmentId) || emptyEntry());
        next.revisedValue = value;
        if (aggregateSegment) {
          next.verdict = same(value, original) ? 'correct' : (value == null || value === '' ? null : 'wrong');
          if (next.verdict === 'correct') next.revisedValue = null;
        }
        commit(field, segmentId, next);
      }

      function storeList(mergedList) {
        var next = CORE.clone(entryFor(field.fieldId, segmentId) || emptyEntry());
        if (next.verdict === 'supplement') {
          var additions = mergedList.filter(function (v) { return origList.indexOf(v) === -1; });
          next.revisedValue = additions.length ? additions : null;
        } else {
          next.revisedValue = mergedList.length ? mergedList : null;
        }
        commit(field, segmentId, next);
      }

      var hasTreeOrFixedMulti = TREE_FIELD_KEYS.has(key) || (field.valueType === 'multiEnum' && FIXED_CHECK_MULTI_KEYS.has(key));
      var showSide = field.allowNonStandard || (verdict === 'wrong' && !aggregateSegment);
      var wrap = UI.h('div', { class: 'm034-bh-editor' + (!showSide ? ' single-col' : '') }, []);

      var commonOpts = {
        field: field,
        segmentId: segmentId,
        rowId: rId,
        record: record,
        verdict: verdict,
        originalList: origList,
        currentList: currentList,
        aggregateSegment: aggregateSegment,
        storeSingle: storeSingle,
        storeList: storeList
      };

      if (hasTreeOrFixedMulti && (dict.getTree && dict.getTree(key) || dict.getFixedOptions && dict.getFixedOptions(key))) {
        wrap.appendChild(renderTreePicker(commonOpts));
        if (showSide) wrap.appendChild(renderSideColumn(commonOpts));
        return wrap;
      }

      if (key === 'meter') {
        var meterCfg = dict.meterConfig || { numerators: ['1','2','3','4','5','6','7','8','9','12'], denominators: ['2','4','8','16'], presets: ['4/4','3/4','2/4','6/8','12/8'] };
        var shownMeter = aggregateSegment ? (record.verdict ? effectiveCurrent : record.revisedValue) : record.revisedValue;
        var parsedMeter = dict.parseMeter ? dict.parseMeter(shownMeter || '') : { num: '', den: '' };
        var mCard = UI.h('div', { class: 'm034-editor-card' }, [
          UI.h('div', { class: 'm034-editor-card-title' }, [UI.h('span', {}, [T('修订节拍')]), UI.h('span', { class: 'm034-editor-card-sub' }, [T('分子 / 分母')])])
        ]);
        var numSel = UI.h('select', { class: 'm034-select', 'data-control': 'revision', 'aria-label': T('拍号分子') }, [UI.h('option', { value: '' }, [T('分子')])]);
        meterCfg.numerators.forEach(function (n) { numSel.appendChild(UI.h('option', { value: n }, [n])); });
        numSel.value = parsedMeter.num || '';
        var denSel = UI.h('select', { class: 'm034-select', 'data-control': 'meter-den', 'aria-label': T('拍号分母') }, [UI.h('option', { value: '' }, [T('分母')])]);
        meterCfg.denominators.forEach(function (d) { denSel.appendChild(UI.h('option', { value: d }, [d])); });
        denSel.value = parsedMeter.den || '';
        function applyMeter() {
          var n = numSel.value || (denSel.value ? '4' : '');
          var d = denSel.value || (numSel.value ? '4' : '');
          storeSingle(n && d ? (n + '/' + d) : null);
        }
        numSel.onchange = applyMeter;
        denSel.onchange = applyMeter;
        mCard.appendChild(UI.h('div', { class: 'm034-dual-select' }, [numSel, UI.h('span', {}, ['/']), denSel]));
        var presets = UI.h('div', { class: 'm034-preset-row' }, []);
        meterCfg.presets.forEach(function (p) {
          var b = UI.h('button', { type: 'button', class: 'm034-preset-btn' + (shownMeter === p ? ' on' : '') }, [p]);
          b.onclick = function () { storeSingle(p); };
          presets.appendChild(b);
        });
        mCard.appendChild(presets);
        wrap.appendChild(mCard);
        if (showSide) wrap.appendChild(renderSideColumn(Object.assign({}, commonOpts, { hideNonStandard: true })));
        return wrap;
      }

      if (key === 'tonality') {
        var tonCfg = dict.tonalityConfig || { roots: [], scales: [] };
        var shownTon = aggregateSegment ? (record.verdict ? effectiveCurrent : record.revisedValue) : record.revisedValue;
        var parsedTon = dict.parseTonality ? dict.parseTonality(shownTon || '') : { root: '', scale: '' };
        var tCard = UI.h('div', { class: 'm034-editor-card' }, [
          UI.h('div', { class: 'm034-editor-card-title' }, [UI.h('span', {}, [T('修订调式调性')]), UI.h('span', { class: 'm034-editor-card-sub' }, [T('主音 + 调式')])])
        ]);
        var rootSel = UI.h('select', { class: 'm034-select', 'data-control': 'revision', 'aria-label': T('调性主音') }, [UI.h('option', { value: '' }, [T('选择主音')])]);
        tonCfg.roots.forEach(function (r) { rootSel.appendChild(UI.h('option', { value: r.value }, [language === 'en' ? r.value : r.label])); });
        rootSel.value = parsedTon.root || '';
        var scaleSel = UI.h('select', { class: 'm034-select', 'data-control': 'tonality-scale', 'aria-label': T('调式种类'), disabled: rootSel.value === 'Atonal' }, [UI.h('option', { value: '' }, [T('选择调式')])]);
        tonCfg.scales.forEach(function (sc) {
          scaleSel.appendChild(UI.h('option', { value: sc.value }, [optionName(sc.value, sc.cn)]));
        });
        if (parsedTon.scale && !tonCfg.scales.some(function (sc) { return sc.value === parsedTon.scale; })) {
          scaleSel.appendChild(UI.h('option', { value: parsedTon.scale }, [parsedTon.scale]));
        }
        scaleSel.value = parsedTon.scale || '';
        function applyTon() {
          if (rootSel.value === 'Atonal') { storeSingle('Atonal'); return; }
          if (!rootSel.value) { storeSingle(null); return; }
          var sc = scaleSel.value || 'Natural major scale';
          storeSingle(rootSel.value + ' ' + sc);
        }
        rootSel.onchange = applyTon;
        scaleSel.onchange = applyTon;
        tCard.appendChild(UI.h('div', { class: 'm034-dual-select' }, [rootSel, scaleSel]));
        wrap.appendChild(tCard);
        if (showSide) wrap.appendChild(renderSideColumn(Object.assign({}, commonOpts, { hideNonStandard: true })));
        return wrap;
      }

      // Generic multiEnum (custom fixture fields without hardcoded tree)
      if (field.valueType === 'multiEnum') {
        var choices = UI.fieldOptions(field, question());
        var allChoices = choices.map(function (o) { return { value: o.value, label: localized(o.label) }; });
        currentList.forEach(function (v) { if (!allChoices.some(function (c) { return c.value === v; })) allChoices.push({ value: v, label: v }); });
        var gCard = UI.h('div', { class: 'm034-editor-card' }, [
          UI.h('div', { class: 'm034-editor-card-title' }, [UI.h('span', {}, [T('选择') + localized(field.label)])])
        ]);
        var listBox = UI.h('div', { class: 'm034-tree-scroll' }, []);
        allChoices.forEach(function (option, idx) {
          var isChecked = currentList.indexOf(option.value) !== -1;
          var locked = record.verdict === 'supplement' && origList.indexOf(option.value) !== -1;
          var cb = UI.h('input', { type: 'checkbox', checked: isChecked, disabled: locked, 'data-control': 'option-' + idx }, []);
          cb.onchange = function () {
            if (isChecked) storeList(currentList.filter(function (v) { return v !== option.value; }));
            else storeList(currentList.concat([option.value]));
          };
          listBox.appendChild(UI.h('div', { class: 'm034-tree-row' + (isChecked ? ' checked' : '') }, [
            UI.h('label', { class: 'm034-tree-check-label' }, [
              cb,
              UI.h('span', { class: 'm034-tree-cn' }, [option.label]),
              option.label !== option.value ? UI.h('span', { class: 'm034-tree-en' }, [option.value]) : null
            ])
          ]));
        });
        gCard.appendChild(listBox);
        wrap.appendChild(gCard);
        if (showSide) wrap.appendChild(renderSideColumn(commonOpts));
        return wrap;
      }

      // Fixed select / boolean / integer (BPM) / text / lyrics
      var sCard = UI.h('div', { class: 'm034-editor-card' }, [
        UI.h('div', { class: 'm034-editor-card-title' }, [
          UI.h('span', {}, [T('修订') + localized(field.label)]),
          key === 'bpm' ? UI.h('span', { class: 'm034-editor-card-sub' }, [rules().bpmRange.min + ' - ' + rules().bpmRange.max + T(' 整数')]) : null
        ])
      ]);

      var value = aggregateSegment ? (record.verdict ? effectiveCurrent : record.revisedValue) : record.revisedValue;
      if (field.valueType === 'enum' || field.valueType === 'boolean') {
        var fixedSelect = dict.getFixedOptions ? dict.getFixedOptions(key) : null;
        var selectOpts = field.valueType === 'boolean'
          ? [{ value: 'true', label: T('是 (true)') }, { value: 'false', label: T('否 (false)') }]
          : fixedSelect
            ? fixedSelect.map(function (o) { return { value: o.value, label: optionName(o.en, o.cn) }; })
            : UI.fieldOptions(field, question()).map(function (o) {
                var zh = dict.zhFor ? dict.zhFor(key, o.value, question()) : null;
                var lbl = language === 'zh' && zh && zh !== o.value ? (zh + ' (' + o.value + ')') : localized(o.label);
                return { value: String(o.value), label: lbl };
              });
        var sel = UI.h('select', { class: 'm034-select', 'data-control': 'revision', 'aria-label': T('修订') + localized(field.label) }, [
          UI.h('option', { value: '' }, [T('请选择')])
        ]);
        selectOpts.forEach(function (o) { sel.appendChild(UI.h('option', { value: o.value }, [o.label])); });
        if (value != null && !selectOpts.some(function (o) { return o.value === String(value); })) {
          sel.appendChild(UI.h('option', { value: String(value) }, [String(value)]));
        }
        sel.value = value == null ? '' : String(value);
        sel.onchange = function () {
          storeSingle(sel.value === '' ? null : (field.valueType === 'boolean' ? sel.value === 'true' : sel.value));
        };
        sCard.appendChild(sel);
      } else if (field.valueType === 'lyrics') {
        var ta = UI.h('textarea', { class: 'm034-textarea', 'data-control': 'revision', 'aria-label': T('修订') + localized(field.label) }, []);
        ta.value = value == null ? '' : String(value);
        ta.onchange = function () { storeSingle(ta.value === '' ? null : ta.value); };
        sCard.appendChild(ta);
      } else {
        var inp = UI.h('input', {
          class: 'm034-input',
          type: field.valueType === 'integer' ? 'number' : 'text',
          min: key === 'bpm' ? String(rules().bpmRange.min) : undefined,
          max: key === 'bpm' ? String(rules().bpmRange.max) : undefined,
          step: field.valueType === 'integer' ? '1' : undefined,
          placeholder: key === 'bpm' ? (T('输入 ') + rules().bpmRange.min + '–' + rules().bpmRange.max + T(' 的整数 BPM')) : T('请输入修订值'),
          'data-control': 'revision',
          'aria-label': T('修订') + localized(field.label)
        }, []);
        inp.value = value == null ? '' : (typeof value === 'object' ? JSON.stringify(value) : String(value));
        inp.onchange = function () {
          var revised = inp.value === '' ? null : (field.valueType === 'integer' ? Number(inp.value) : inp.value);
          if (field.valueType === 'timeRange' && revised) {
            try { revised = JSON.parse(revised); } catch (e) { UI.toast(T('时间段需为合法 JSON'), 'error'); return; }
          }
          storeSingle(revised);
        };
        sCard.appendChild(inp);
      }

      wrap.appendChild(sCard);
      if (showSide) wrap.appendChild(renderSideColumn(commonOpts));
      return wrap;
    }

    function renderField(field, segmentId, renderOpts) {
      renderOpts = renderOpts || {};
      var record = entryFor(field.fieldId, segmentId) || emptyEntry();
      var original = originalFor(field.fieldId, segmentId);
      var verdict = record.verdict;
      var isApplicable = applies(field, segmentId);
      var readOnly = sealed() || !isApplicable || field.mode === 'passthrough';
      var key = bareKey(field.fieldId);
      var aggregateSegment = segmentId && CORE.activeAggregateKeys(answer()).includes(key);

      var row = UI.h('div', { class: 'm034-field-tri', id: rowId(field, segmentId) }, []);
      if (renderOpts.compactAggregate) row.dataset.aggCompact = '1';

      var head = UI.h('div', { class: 'm034-field-tri-header' }, []);
      var titleLeft = UI.h('span', { class: 'm034-ft-title' }, []);
      if (required(field, segmentId)) titleLeft.appendChild(UI.h('span', { class: 'm034-ft-star', title: T('必填') }, ['*']));
      titleLeft.appendChild(UI.h('span', { class: 'm034-ft-name' }, [localized(field.label)]));
      titleLeft.appendChild(UI.h('span', { class: 'm034-ft-key' }, [key]));
      if (required(field, segmentId)) titleLeft.appendChild(UI.h('span', { class: 'm034-ft-tag req' }, [T(UI.requiredLabel(field.required))]));
      if (field.mode === 'judge_only') titleLeft.appendChild(UI.h('span', { class: 'm034-ft-tag judge' }, [T('只判')]));
      if (field.soft) titleLeft.appendChild(UI.h('span', { class: 'm034-ft-tag soft' }, [T('选填')]));
      if (field.aggregatable && !segmentId) titleLeft.appendChild(UI.h('span', { class: 'm034-ft-tag agg' }, [T('有误时可聚合 SPP')]));
      head.appendChild(titleLeft);

      var headActions = UI.h('div', { class: 'm034-ft-actions' }, []);
      if (!readOnly && !aggregateSegment) {
        var reset = UI.h('button', { type: 'button', class: 'm034-ft-reset', 'data-control': 'reset' }, [iconSvg('reset'), T('还原')]);
        reset.onclick = function () { commit(field, segmentId, emptyEntry()); };
        headActions.appendChild(reset);
      }
      if (!readOnly && segmentId && !aggregateSegment) {
        var segAns = segmentAnswer(segmentId);
        if (segAns && Array.isArray(segAns.addedFieldIds) && segAns.addedFieldIds.indexOf(field.fieldId) !== -1) {
          var removeBtn = UI.h('button', {
            type: 'button',
            class: 'm034-btn danger-ghost',
            title: T('移除已添加的 SPP 属性'),
            'aria-label': T('移除属性 ') + localized(field.label),
            'data-control': 'remove-attr'
          }, [iconSvg('trash'), T('移除')]);
          removeBtn.onclick = function () {
            segAns.addedFieldIds = segAns.addedFieldIds.filter(function (id) { return id !== field.fieldId; });
            delete segAns.fields[field.fieldId];
            save(true);
            renderView();
            renderOverview();
            updateProgressPill();
          };
          headActions.appendChild(removeBtn);
        }
      }
      head.appendChild(headActions);
      row.appendChild(head);

      var columns = UI.h('div', { class: 'm034-field-tri-body' }, []);
      var currentValue = finalValue(field.fieldId, segmentId);

      // Column 1: 原始值
      var raw = UI.h('div', { class: 'm034-tri-col m034-raw-col' }, [UI.h('div', { class: 'm034-col-label' }, [T('原始值')])]);
      var rawTags = UI.h('div', { class: 'm034-orig-tags' }, []);
      var origItems = asList(original);
      var deletedOrig = [];
      var canToggleOriginal = !readOnly && verdict === 'wrong' && field.mode !== 'judge_only' && !record.aggregate;

      if (!origItems.length) {
        rawTags.appendChild(UI.h('span', { class: 'm034-empty-note' }, [T('原始无值')]));
      } else {
        origItems.forEach(function (item, index) {
          var itemStr = String(item);
          var isRemoved = verdict === 'wrong' && asList(currentValue).indexOf(item) === -1;
          if (isRemoved) deletedOrig.push(itemStr);

          if (!canToggleOriginal) {
            var staticCls = isRemoved ? 'm034-tag-chip-struck' : 'm034-tag-chip';
            var staticChip = UI.h('button', {
              type: 'button',
              class: staticCls,
              disabled: true,
              title: displayTagLabel(key, itemStr),
              'data-control': 'original-' + index
            }, [itemStr]);
            rawTags.appendChild(staticChip);
          } else {
            var wrap = UI.h('span', { class: 'm034-orig-chip-wrap ' + (isRemoved ? 'removed' : 'kept') }, []);
            var toggleBtn = UI.h('button', {
              type: 'button',
              class: 'm034-orig-toggle',
              title: (isRemoved ? T('点击恢复保留：') : T('点击标记删除：')) + displayTagLabel(key, itemStr),
              'data-control': 'original-' + index
            }, [
              UI.h('span', { class: 'm034-orig-toggle-text' }, [itemStr]),
              UI.h('span', { class: 'm034-orig-state-badge' }, [isRemoved ? T('已删除') : T('保留')])
            ]);
            toggleBtn.onclick = function () {
              var next = CORE.clone(entryFor(field.fieldId, segmentId) || emptyEntry());
              var values = asList(finalValue(field.fieldId, segmentId)).slice();
              var found = values.indexOf(item);
              if (found >= 0) values.splice(found, 1); else values.push(item);
              next.revisedValue = field.valueType === 'multiEnum' ? (values.length ? values : null) : (values[0] == null ? null : values[0]);
              commit(field, segmentId, next);
            };
            wrap.appendChild(toggleBtn);
            if (key === 'instrument_playing' && !isRemoved && itemStr.indexOf(':') !== -1) {
              var baseOnly = itemStr.split(':')[0].trim();
              var stripTechBtn = UI.h('button', {
                type: 'button',
                class: 'm034-orig-del-tech',
                title: T('仅删除演奏技法，保留乐器 ') + baseOnly,
                'data-control': 'del-tech-' + index
              }, [T('删技法')]);
              stripTechBtn.onclick = function (e) {
                e.stopPropagation();
                var next = CORE.clone(entryFor(field.fieldId, segmentId) || emptyEntry());
                var values = asList(finalValue(field.fieldId, segmentId)).map(function (v) { return v === item ? baseOnly : v; });
                next.revisedValue = values.filter(function (v, idx, arr) { return arr.indexOf(v) === idx; });
                commit(field, segmentId, next);
              };
              wrap.appendChild(stripTechBtn);
            }
            rawTags.appendChild(wrap);
          }
        });
      }
      raw.appendChild(rawTags);

      // Column 2: 处理情况 (or 继承/变化点 hint in SPP 聚合修订)
      var decision = UI.h('div', { class: 'm034-tri-col' }, [UI.h('div', { class: 'm034-col-label' }, [aggregateSegment ? T('变化点状态') : T('处理情况')])]);
      var aggPoint = null;
      var aggConfirmed = false;
      if (aggregateSegment) {
        var points = CORE.aggregateChangePoints(question(), answer(), key);
        aggPoint = points.effectiveBySegment.find(function (item) { return item.segmentId === segmentId; });
        aggConfirmed = !!(record && !record.syncPending && record.verdict != null && record.verdict !== 'pending');
        var badgeCls = (aggPoint && aggPoint.isChangePoint) ? 'explicit' : 'inherited';
        var badgeText = T('留空则沿用上段');
        if (aggPoint && aggPoint.isChangePoint) badgeText = T('本段变化点：') + display(aggPoint.value);
        else if (aggPoint && aggPoint.value && aggPoint.value.length) badgeText = T('沿用上段：') + display(aggPoint.value);
        else if (aggPoint && aggPoint.index === 0) badgeText = T('首段必填起始值');

        decision.appendChild(UI.h('span', { class: 'm034-agg-badge ' + badgeCls }, [badgeText]));
        if (!readOnly && aggPoint && aggPoint.index === 0 && !aggConfirmed && isNonEmptyValue(original)) {
          var confirmOrigBtn = UI.h('button', { type: 'button', class: 'm034-btn light-blue', style: 'margin-top:6px;' }, [T('确认原值 (') + display(original) + ')']);
          confirmOrigBtn.onclick = function () { commit(field, segmentId, { verdict: 'correct', revisedValue: null, emptyReason: null }); };
          decision.appendChild(confirmOrigBtn);
        } else if (!readOnly && aggPoint && aggPoint.index > 0 && aggConfirmed) {
          var inheritBtn = UI.h('button', { type: 'button', class: 'm034-btn sm', style: 'margin-top:6px;' }, [T('清除并沿用上段')]);
          inheritBtn.onclick = function () { commit(field, segmentId, emptyEntry()); };
          decision.appendChild(inheritBtn);
        }
      } else if (!isApplicable) {
        decision.appendChild(UI.h('span', { class: 'm034-empty-note' }, [T('不适用')]));
      } else {
        var radios = UI.h('div', { class: 'm034-verdict-radios' }, []);
        (field.reviewOutcomes || []).forEach(function (value) {
          var radio = UI.h('input', {
            type: 'radio',
            name: row.id,
            value: value,
            checked: verdict === value,
            disabled: readOnly,
            'data-control': 'verdict-' + value
          }, []);
          radio.onchange = function () {
            var next = CORE.clone(entryFor(field.fieldId, segmentId) || emptyEntry());
            next.verdict = value;
            next.syncPending = false;
            next.emptyReason = null;
            if (value === 'correct' || field.mode === 'judge_only') next.revisedValue = null;
            else if (value === 'wrong' && next.revisedValue == null && field.valueType === 'multiEnum') next.revisedValue = asList(original).slice();
            else if (value === 'supplement') next.revisedValue = null;
            if (value !== 'wrong') next.aggregate = false;
            commit(field, segmentId, next);
          };
          radios.appendChild(UI.h('label', { class: verdict === value ? 'on' : '' }, [radio, UI.h('span', {}, [T(UI.verdictLabel(value))])]));
        });
        decision.appendChild(radios);
        if (field.aggregatable && !segmentId && verdict === 'wrong' && !readOnly) {
          var aggRow = UI.h('div', { class: 'm034-agg-row' }, []);
          var aggBtn = UI.h('button', {
            type: 'button',
            class: 'm034-agg-btn' + (record.aggregate ? ' active' : ''),
            'aria-pressed': String(record.aggregate === true),
            'data-control': 'aggregate'
          }, [record.aggregate ? T('已启用聚合 SPP') : T('聚合 SPP')]);
          aggBtn.onclick = function () {
            var next = CORE.clone(entryFor(field.fieldId) || emptyEntry());
            next.aggregate = !next.aggregate;
            next.revisedValue = null;
            commit(field, null, next);
          };
          aggRow.append(aggBtn, UI.h('div', { class: 'm034-agg-hint' }, [T('导出时按段落物理顺序自动聚合该字段，SP 原值不会直接覆盖 SPP 结果。')]));
          decision.appendChild(aggRow);
        }
      }

      // Column 3: 修订后值
      var output = UI.h('div', { class: 'm034-tri-col' }, [UI.h('div', { class: 'm034-col-label' }, [T('修订后值')])]);
      var outTags = UI.h('div', { class: 'm034-revise-tags' }, []);
      if (!isApplicable) {
        outTags.appendChild(UI.h('span', { class: 'm034-empty-note' }, [T('不适用')]));
      } else if (aggregateSegment) {
        if (aggConfirmed) valueTags(outTags, currentValue, 'm034-tag-chip-blue', key);
        else if (aggPoint && aggPoint.value && aggPoint.value.length) outTags.appendChild(UI.h('span', { class: 'm034-tag-chip' }, [T('沿用 ') + display(aggPoint.value)]));
        else outTags.appendChild(UI.h('span', { class: 'm034-empty-note' }, [T('待填或沿用')]));
      } else if (record.aggregate) {
        outTags.appendChild(UI.h('span', { class: 'm034-ft-tag agg' }, [T('聚合 SPP（详见 SPP 明细面板）')]));
      } else if (verdict === 'wrong' && field.mode === 'judge_only') {
        outTags.appendChild(UI.h('span', { class: 'm034-empty-note' }, [T('只判有误（已删除原值）')]));
      } else {
        var displayVal = record.syncPending ? record.revisedValue : currentValue;
        if (!asList(displayVal).length) {
          outTags.appendChild(UI.h('span', { class: 'm034-empty-note' }, [verdict === 'wrong' ? T('无值，请填写留空原因') : T('无值')]));
        } else {
          valueTags(outTags, displayVal, 'm034-tag-chip-blue', key);
        }
      }
      output.appendChild(outTags);

      columns.append(raw, decision, output);
      row.appendChild(columns);

      if (canToggleOriginal && deletedOrig.length) {
        row.appendChild(UI.h('div', { class: 'm034-delete-summary-note' }, [
          T('已标记删除：') + deletedOrig.join('、') + T('；其余原始标签会保留。')
        ]));
      }

      if (record.syncPending) {
        var pending = UI.h('div', { class: 'm034-pending-note' }, [UI.h('span', {}, [T('待回听确认：') + display(record.revisedValue)])]);
        if (!readOnly) {
          var confirmBtn = UI.h('button', { type: 'button', class: 'm034-btn primary sm', 'data-control': 'confirm' }, [T('确认同步值')]);
          confirmBtn.onclick = function () {
            var next = CORE.clone(entryFor(field.fieldId, segmentId));
            next.verdict = same(next.revisedValue, original) ? 'correct' : 'wrong';
            next.syncPending = false;
            if (next.verdict === 'correct' || field.mode === 'judge_only') next.revisedValue = null;
            commit(field, segmentId, next);
          };
          pending.appendChild(confirmBtn);
        }
        row.appendChild(pending);
      }

      var editing = !readOnly && field.mode !== 'judge_only' && !record.aggregate &&
        (verdict === 'wrong' || verdict === 'supplement' || aggregateSegment);
      if (editing) row.appendChild(renderEditor(field, segmentId, record, original, aggregateSegment));
      return row;
    }

    function completed(segment) {
      if (segment.endMs <= segment.startMs) return false;
      return segment.fieldIds.every(function (fieldId) {
        var field = fieldMap()[fieldId];
        if (!field || !applies(field, segment.segmentId) || field.mode === 'passthrough') return true;
        var record = entryFor(fieldId, segment.segmentId);
        if (CORE.activeAggregateKeys(answer()).includes(bareKey(fieldId))) return !record || !record.syncPending;
        return !!(record && record.verdict && record.verdict !== 'pending' && !record.syncPending);
      });
    }

    function updateCardDots() {
      CORE.effectiveSegments(question(), answer()).forEach(function (segment) {
        var dot = document.querySelector('#seg-card-' + CSS.escape(segment.segmentId) + ' .s-dot');
        if (dot) dot.classList.toggle('done', completed(segment));
      });
    }

    function computeProgress() {
      var projected = question(), current = answer();
      var spFields = projected.dictionaries.fieldDictionary.filter(function (f) { return f.scope === 'sp' && f.mode !== 'passthrough'; });
      var spDone = spFields.filter(function (f) {
        var rec = current.sp[f.fieldId];
        return rec && rec.verdict && rec.verdict !== 'pending';
      }).length;
      if (current.spOnly) {
        return { done: spDone, total: Math.max(1, spFields.length), ratio: spFields.length ? spDone / spFields.length : 1 };
      }
      var segs = CORE.effectiveSegments(projected, current);
      var segDone = segs.filter(completed).length;
      var totalUnits = spFields.length + segs.length;
      var doneUnits = spDone + segDone;
      return { done: doneUnits, total: Math.max(1, totalUnits), ratio: totalUnits ? doneUnits / totalUnits : 1 };
    }

    function updateProgressPill() {
      var progEl = topHeader.querySelector('.m034-progress-fill');
      var progText = topHeader.querySelector('.m034-progress-label');
      var info = computeProgress();
      if (progEl) progEl.style.width = Math.round(info.ratio * 100) + '%';
      if (progText) progText.textContent = (state.index + 1) + ' / ' + questions.length + ' · ' + Math.round(info.ratio * 100) + '%';
    }

    function renderTopHeader() {
      UI.clear(topHeader);
      var left = UI.h('div', { class: 'm034-bh-header-left' }, []);
      var backBtn = UI.h('button', { type: 'button', class: 'm034-bh-back-btn', title: options.onSwitchAdmin ? T('返回管理员界面') : T('切换概览展开状态'), 'aria-label': T('返回') }, [iconSvg('back')]);
      backBtn.onclick = function () {
        if (options.onSwitchAdmin) options.onSwitchAdmin();
        else { state.overview = !state.overview; save(true); renderOverview(); }
      };
      left.appendChild(backBtn);

      var titleWrap = UI.h('div', { class: 'm034-bh-title-wrap' }, [
        UI.h('h1', { class: 'm034-bh-title', title: localized(question().title) }, [localized(question().title)])
      ]);

      var copyBtn = UI.h('button', { type: 'button', class: 'm034-icon-btn', title: T('复制数据 ID：') + question().questionVersionId, 'aria-label': T('复制数据 ID') }, [iconSvg('copy')]);
      copyBtn.onclick = function () {
        var idStr = question().questionVersionId;
        if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(idStr).then(function () { UI.toast(T('已复制数据 ID：') + idStr); }, function () { UI.toast(T('数据 ID：') + idStr); });
        } else {
          UI.toast(T('数据 ID：') + idStr);
        }
      };

      var infoWrap = UI.h('div', { class: 'm034-info-wrap' }, []);
      var infoBtn = UI.h('button', {
        type: 'button',
        class: 'm034-icon-btn',
        title: T('题目说明与音频信息'),
        'aria-expanded': String(state.infoOpen),
        'aria-label': T('题目说明')
      }, [iconSvg('info')]);
      infoBtn.onclick = function (e) {
        e.stopPropagation();
        state.infoOpen = !state.infoOpen;
        renderTopHeader();
      };
      infoWrap.appendChild(infoBtn);

      if (state.infoOpen) {
        var pop = UI.h('div', { class: 'm034-popover', role: 'dialog', 'aria-label': T('题目说明') }, [
          UI.h('div', { class: 'm034-popover-title' }, [
            UI.h('span', {}, [T('题目与标注说明')]),
            UI.h('button', { type: 'button', class: 'm034-btn sm', onclick: function () { state.infoOpen = false; renderTopHeader(); } }, [T('关闭')])
          ]),
          UI.h('p', {}, [localized(question().instructions)]),
          UI.h('p', {}, [T('数据版本：') + question().questionVersionId + T(' · 时长 ') + UI.fmtMs(media().durationMs) + (question().fixture ? T(' · 虚构合成编曲（非真实客户音频）') : '')])
        ]);
        if (!options.platformMode) {
          var upWrap = UI.h('div', { class: 'm034-popover-upload' }, [
            UI.h('label', {}, [T('绑定本地验证音频（可选，须同为 WAV/MP3 且时长匹配）：')])
          ]);
          var upload = UI.h('input', { type: 'file', accept: 'audio/*', 'aria-label': T('绑定本地音频') }, []);
          upload.onchange = function () {
            var file = upload.files && upload.files[0];
            if (!file) return;
            var validation = CORE.MediaAssets.validateUpload(file, media().mediaId);
            if (!validation.ok) { UI.toast(validation.error, 'error'); return; }
            state.boundFiles[baseQuestion().questionVersionId + ':' + media().mediaId] = file;
            state.infoOpen = false;
            renderTopHeader();
            loadMedia();
          };
          upWrap.appendChild(upload);
          pop.appendChild(upWrap);
        }
        infoWrap.appendChild(pop);
      }

      titleWrap.append(copyBtn, infoWrap);
      left.appendChild(titleWrap);

      var right = UI.h('div', { class: 'm034-bh-header-right' }, []);
      var languageButton = UI.h('button', { type: 'button', class: 'm034-btn sm', 'aria-label': language === 'en' ? 'Switch to Chinese' : '切换到英文' }, [language === 'en' ? '中文' : 'English']);
      languageButton.onclick = function () {
        var next = language === 'en' ? 'zh' : 'en';
        setLanguage(next);
        if (options.onLanguageChange) options.onLanguageChange(next);
      };
      right.appendChild(languageButton);
      if (questions.length > 1) {
        var selector = UI.h('select', { 'aria-label': T('选择题目'), class: 'm034-question-select', style: 'max-width:220px;' }, []);
        questions.forEach(function (item, index) {
          selector.appendChild(UI.h('option', { value: String(index) }, [T('第 ') + (index + 1) + T(' 题 · ') + localized(item.title)]));
        });
        selector.value = String(state.index);
        selector.onchange = function () {
          save(true);
          state.index = Number(selector.value);
          state.segmentId = null;
          state.infoOpen = false;
          answer();
          save(true);
          render();
          loadMedia();
        };
        right.appendChild(selector);
      }
      var statusLabel = sealed() ? (options.readOnly ? T('只读记录') : T('已封存')) : (options.platformMode ? T('项目实训作答') : T('自动保存草稿'));
      right.appendChild(UI.h('span', { class: 'm034-pill status' + (sealed() ? ' sealed' : '') }, [statusLabel]));

      var pInfo = computeProgress();
      var progPill = UI.h('span', { class: 'm034-pill', title: T('总体作答进度') }, [
        UI.h('span', { class: 'm034-progress-label' }, [(state.index + 1) + ' / ' + questions.length + ' · ' + Math.round(pInfo.ratio * 100) + '%']),
        UI.h('span', { class: 'm034-progress-track' }, [
          UI.h('span', { class: 'm034-progress-fill', style: 'width:' + Math.round(pInfo.ratio * 100) + '%' }, [])
        ])
      ]);
      var elapsed = sealed() ? (answer().durationMs || 0) : (Date.now() - (answer().startedMs || Date.now()));
      var timerPill = UI.h('span', { class: 'm034-pill m034-timer-pill', title: T('任务用时') }, [
        iconSvg('clock'),
        UI.h('span', { class: 'm034-timer-text' }, [UI.fmtElapsedHms(elapsed)])
      ]);

      right.append(progPill, timerPill);
      topHeader.append(left, right);
    }

    function renderOverview() {
      var projected = question(), current = answer();
      UI.clear(overview);
      var panel = UI.h('div', { class: 'm034-overview' + (state.overview ? '' : ' collapsed'), id: 'm034-overview' }, []);
      var toggle = UI.h('button', { type: 'button', class: 'm034-btn sm' }, [
        iconSvg(state.overview ? 'eye-off' : 'eye'),
        state.overview ? T('隐藏概览') : T('显示概览')
      ]);
      toggle.onclick = function () { state.overview = !state.overview; save(true); renderOverview(); };
      panel.appendChild(UI.h('div', { class: 'm034-overview-head' }, [
        UI.h('span', { class: 'm034-overview-title-main' }, [T('SP/SPP 标注')]),
        toggle
      ]));

      if (state.overview) {
        var fields = projected.dictionaries.fieldDictionary.filter(function (f) { return f.scope === 'sp'; });
        var done = fields.filter(function (f) { var r = current.sp[f.fieldId]; return r && r.verdict && r.verdict !== 'pending'; }).length;
        var segments = CORE.effectiveSegments(projected, current);
        var basic = UI.h('div', { class: 'm034-overview-basic' }, [
          UI.h('strong', {}, [T('标注内容基础信息')]),
          UI.h('div', { class: 'm034-overview-basic-row' }, [UI.h('span', {}, [T('数据 ID')]), UI.h('span', { class: 'm034-overview-basic-val' }, [projected.questionVersionId])]),
          UI.h('div', { class: 'm034-overview-basic-row' }, [UI.h('span', {}, [T('时长')]), UI.h('span', { class: 'm034-overview-basic-val' }, [UI.fmtMs(media().durationMs)])]),
          UI.h('div', { class: 'm034-overview-basic-row' }, [UI.h('span', {}, ['SP']), UI.h('span', { class: 'm034-overview-basic-val', id: 'm034-sp-count' }, [done + '/' + fields.length])]),
          !current.spOnly ? UI.h('div', { class: 'm034-overview-basic-row' }, [UI.h('span', {}, ['SPP']), UI.h('span', { class: 'm034-overview-basic-val', id: 'm034-spp-count' }, [segments.filter(completed).length + '/' + segments.length])]) : null
        ]);

        var summary = UI.h('div', { class: 'm034-summary-panel' }, []);
        var tags = UI.h('div', { class: 'm034-summary-tags' }, []);
        var counts = { original: 0, added: 0, removed: 0 };
        fields.forEach(function (field) {
          var fk = bareKey(field.fieldId);
          var before = asList(originalFor(field.fieldId));
          var after = asList(finalValue(field.fieldId));
          var block = UI.h('span', { class: 'm034-summary-field' }, [
            UI.h('span', { class: 'm034-summary-field-label' }, [localized(field.label)])
          ]);
          before.forEach(function (item) {
            var removed = after.indexOf(item) === -1;
            counts.original++;
            if (removed) counts.removed++;
            block.appendChild(UI.h('span', {
              class: removed ? 'm034-ov-removed' : 'm034-ov-kept',
              title: displayTagLabel(fk, item)
            }, [String(item) + (removed ? ' -' : '')]));
          });
          after.filter(function (item) { return before.indexOf(item) === -1; }).forEach(function (item) {
            counts.added++;
            block.appendChild(UI.h('span', {
              class: 'm034-ov-added',
              title: displayTagLabel(fk, item)
            }, [String(item) + ' +']));
          });
          if (before.length || after.length) tags.appendChild(block);
        });

        summary.appendChild(UI.h('div', { class: 'm034-summary-head' }, [
          UI.h('strong', {}, [T('SP 标签修订概览')]),
          UI.h('span', { class: 'm034-summary-counts', id: 'm034-summary-counts' }, [T('原投产 ') + counts.original + T('　补充 ') + counts.added + T('　删除 ') + counts.removed])
        ]));
        summary.appendChild(tags);
        summary.appendChild(UI.h('div', { class: 'm034-summary-legend' }, [
          UI.h('span', { class: 'm034-ov-kept' }, [T('原投产')]),
          UI.h('span', { class: 'm034-ov-added' }, [T('补充 +')]),
          UI.h('span', { class: 'm034-ov-removed' }, [T('删除 -')])
        ]));
        panel.appendChild(UI.h('div', { class: 'm034-overview-grid' }, [basic, summary]));
      }
      overview.appendChild(panel);
    }

    function ensureAudio() {
      if (state.audio) return state.audio;
      var element = document.createElement('audio');
      element.controls = true;
      element.preload = 'auto';
      element.className = 'm034-native-audio';
      state.audio = new window.M034Audio.M034AudioController({ audioElement: element });
      state.audio.on('timeupdate', renderTime);
      state.audio.on('seeked', renderTime);
      state.audio.on('loadedmetadata', function () { state.mediaReady = true; renderTime(); });
      state.audio.on('statechange', function (info) {
        if (!info || info.state !== 'playing') state.playingSegmentId = null;
        var circle = body.querySelector('.m034-play-circle');
        if (circle) {
          UI.clear(circle);
          circle.appendChild(iconSvg(state.audio.getState() === 'playing' ? 'pause' : 'play'));
        }
        body.querySelectorAll('.m034-listen').forEach(function (btn) {
          var isPlayingSeg = state.audio.getState() === 'playing' && btn.dataset.segmentId === state.playingSegmentId;
          btn.textContent = isPlayingSeg ? T('⏸ 暂停') : T('▶ 试听');
        });
      });
      state.audio.on('error', function (error) {
        state.mediaError = true;
        UI.toast(T('音频播放失败：') + error.message, 'error');
      });
      return state.audio;
    }

    function resolveMedia() {
      var item = media();
      var key = baseQuestion().questionVersionId + ':' + item.mediaId;
      if (state.boundFiles[key]) return { blob: state.boundFiles[key] };
      if (options.audioBlob instanceof Blob) return { blob: options.audioBlob };
      if (options.platformMode && !question().fixture) return null;
      var asset = (config.mediaAssets && config.mediaAssets[item.mediaId]) || CORE.MediaAssets.get(item.mediaId);
      if (asset) return { blob: CORE.MediaAssets.assetToBlob(asset) };
      if (config.mediaDir === 'relative' && CORE.isSafeMediaPath(item.url)) return { relative: item.url };
      if (question().fixture) return { blob: window.M034Audio.createToneBlob(item.durationMs) };
      return null;
    }

    async function loadMedia() {
      var token = ++state.generation;
      state.mediaReady = false; state.mediaError = false; state.peaks = null;
      var source = resolveMedia();
      var audio = ensureAudio(); audio.pause(); audio.clearSegment(); state.playingSegmentId = null;
      if (!source) {
        state.mediaError = true;
        audio.getAudioElement().removeAttribute('src');
        audio.getAudioElement().load();
        UI.toast(T('题目缺少音频，请在顶部“说明”里绑定本地音频。'), 'error');
        drawPeaks();
        return;
      }
      try {
        audio.loadSource(source.blob || source.relative);
        if (source.blob) {
          var AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (AudioCtx) {
            var context = new AudioCtx();
            try {
              var buffer = await context.decodeAudioData(await source.blob.arrayBuffer());
              if (token === state.generation && !state.disposed) {
                state.peaks = window.M034Waveform.peaks(buffer.getChannelData(0), 256);
              }
            } finally { await context.close(); }
          }
        } else {
          state.peaks = (config.waveformPeaks && config.waveformPeaks[baseQuestion().questionVersionId]) || null;
        }
      } catch (error) {
        if (token === state.generation) UI.toast(T('波形暂不可用：') + error.message, 'error');
      }
      if (token === state.generation && !state.disposed) { drawPeaks(); renderTime(); }
    }

    function drawPeaks() {
      var bars = body.querySelector('.m034-waveform-bars');
      if (!bars) return;
      UI.clear(bars);
      if (!state.peaks) {
        bars.appendChild(UI.h('span', { class: 'm034-waveform-placeholder' }, [T('波形加载中；仍可使用时间框切分')]));
        return;
      }
      state.peaks.forEach(function (peak) {
        var bar = UI.h('i', {}, []);
        bar.style.height = Math.max(4, Math.round(peak * 68)) + 'px';
        bars.appendChild(bar);
      });
    }

    function renderTime() {
      if (!state.audio || state.disposed) return;
      var totalSec = state.audio.getDuration() || (media().durationMs / 1000);
      var currentSec = state.audio.getCurrentTime();
      var ratio = totalSec > 0 ? Math.min(1, Math.max(0, currentSec / totalSec)) : 0;
      var head = body.querySelector('.m034-waveform-playhead');
      if (head) head.style.left = (ratio * 100) + '%';
      var slider = body.querySelector('.m034-player-slider');
      if (slider) slider.value = String(Math.round(currentSec * 1000));
      var subTime = body.querySelector('.m034-transport-sub');
      if (subTime) subTime.textContent = UI.fmtClockSec(currentSec * 1000) + ' / ' + UI.fmtClockSec(totalSec * 1000);
      var barNodes = body.querySelectorAll('.m034-waveform-bars i');
      if (barNodes.length) {
        var cutoff = Math.floor(ratio * barNodes.length);
        for (var i = 0; i < barNodes.length; i++) {
          barNodes[i].classList.toggle('played', i <= cutoff);
        }
      }
    }

    function playSegment(segment, quiet) {
      if (!state.mediaReady || state.mediaError) {
        if (!quiet) UI.toast(T('请等待音频加载完成'), 'error');
        return;
      }
      if (segment.endMs <= segment.startMs || segment.startMs < 0 || segment.endMs > media().durationMs) {
        if (!quiet) UI.toast(T('该段时间无效，请先完成切分'), 'error');
        return;
      }
      if (state.playingSegmentId === segment.segmentId && ensureAudio().getState() === 'playing') {
        ensureAudio().pause();
        state.playingSegmentId = null;
        return;
      }
      state.playingSegmentId = segment.segmentId;
      try {
        ensureAudio().playSegment(segment.startMs / 1000, segment.endMs / 1000).catch(function (error) {
          state.playingSegmentId = null;
          if (!quiet) UI.toast(T('无法试听：') + error.message, 'error');
        });
      } catch (error) {
        state.playingSegmentId = null;
        if (!quiet) UI.toast(error.message, 'error');
      }
    }

    function sppHasEdits() {
      var base = baseQuestion();
      return (answer().spp.segments || []).some(function (s) {
        var origSeg = base.spp.segments.find(function (os) { return os.segmentId === s.segmentId; });
        var hasFieldEdit = Object.keys(s.fields || {}).some(function (fid) {
          var e = s.fields[fid];
          return e && (e.verdict && e.verdict !== 'pending' || e.revisedValue != null || e.emptyReason);
        });
        var hasAdded = Array.isArray(s.addedFieldIds) && s.addedFieldIds.length > 0;
        var hasStruct = s.structure && origSeg && (
          (s.structure.startMs != null && s.structure.startMs !== origSeg.startMs) ||
          (s.structure.endMs != null && s.structure.endMs !== origSeg.endMs) ||
          (s.structure.type && s.structure.type !== origSeg.type)
        );
        return hasFieldEdit || hasAdded || hasStruct;
      });
    }

    function resetSppEdits() {
      var base = baseQuestion();
      answer().spp.segments = base.spp.segments.map(function (s) {
        var fields = {};
        (s.fieldIds || []).forEach(function (fid) { fields[fid] = emptyEntry(); });
        return { segmentId: s.segmentId, fields: fields };
      });
      state.segmentId = base.spp.segments[0] && base.spp.segments[0].segmentId;
    }

    function renderAudioBar() {
      UI.clear(audioBar);
      audioBar.appendChild(ensureAudio().getAudioElement());

      var wrap = UI.h('div', { class: 'm034-sp-only-wrap' }, []);
      var chk = UI.h('input', {
        type: 'checkbox',
        class: 'm034-switch-input',
        role: 'switch',
        checked: answer().spOnly,
        disabled: sealed(),
        'aria-label': T('仅保留SP全局校对标注区')
      }, []);

      function applySpOnly(checked) {
        answer().spOnly = checked;
        if (checked) state.tab = 'sp';
        state.spOnlyConfirmOpen = false;
        save(true);
        render();
      }

      chk.onclick = function (e) {
        if (chk.checked && sppHasEdits()) {
          e.preventDefault();
          chk.checked = false;
          state.spOnlyConfirmOpen = true;
          renderAudioBar();
        }
      };
      chk.onchange = function () {
        if (!state.spOnlyConfirmOpen) applySpOnly(chk.checked);
      };

      var switchLbl = UI.h('label', { class: 'm034-sp-only-switch' }, [
        UI.h('span', {}, [T('仅保留SP全局校对标注区')]),
        chk,
        UI.h('span', { class: 'm034-switch-track', 'aria-hidden': 'true' }, [])
      ]);
      wrap.appendChild(switchLbl);

      if (state.spOnlyConfirmOpen) {
        var pop = UI.h('div', { class: 'm034-popover right', role: 'alertdialog' }, [
          UI.h('div', { class: 'm034-popover-title' }, [T('开启“仅保留SP全局校对标注区”？')]),
          UI.h('p', {}, [T('注意：开关开启后，SPP结构切分/SPP明细标注已标注内容将被清空。')]),
          UI.h('div', { class: 'm034-popover-actions' }, [
            UI.h('button', {
              type: 'button',
              class: 'm034-btn sm',
              onclick: function () { state.spOnlyConfirmOpen = false; renderAudioBar(); }
            }, [T('取消')]),
            UI.h('button', {
              type: 'button',
              class: 'm034-btn danger sm',
              onclick: function () { resetSppEdits(); applySpOnly(true); }
            }, [T('确认清空并开启')])
          ])
        ]);
        wrap.appendChild(pop);
      }

      audioBar.appendChild(wrap);
      renderTime();
    }

    function setBoundary(segmentId, value) {
      if (sealed()) return;
      var projected = question(), current = answer();
      var segments = CORE.effectiveSegments(projected, current);
      var target = segments.find(function (s) { return s.segmentId === segmentId; });
      if (!target || !Number.isInteger(value) || value <= target.startMs || value > media().durationMs) {
        UI.toast(T('结束时间必须晚于起点且不超过音频时长'), 'error');
        return;
      }
      current.spp = CORE.Linkage.updateSegmentBoundary(projected, current, segmentId, { endMs: value }).answer.spp;
      var previous = 0;
      CORE.effectiveSegments(projected, current).forEach(function (segment, index, all) {
        var record = segmentAnswer(segment.segmentId);
        var ending = index === all.length - 1 ? media().durationMs : Math.max(previous, segment.endMs);
        record.structure = Object.assign({}, record.structure, { startMs: previous, endMs: ending });
        previous = ending;
      });
      save(true);
      renderView();
      renderOverview();
      updateProgressPill();
    }

    function parseTime(text) {
      var match = /^(\d+):([0-5]\d)\.(\d{3})$/.exec(String(text || '').trim());
      return match ? (Number(match[1]) * 60 + Number(match[2])) * 1000 + Number(match[3]) : null;
    }

    function selectSegment(segmentId, goToDetail, autoPlay) {
      state.segmentId = segmentId;
      save(true);
      if (goToDetail) {
        state.tab = 'spp-detail';
        renderView();
      } else {
        body.querySelectorAll('.m034-seg-row').forEach(function (row) {
          row.classList.toggle('active', row.dataset.segmentId === segmentId);
        });
        body.querySelectorAll('.m034-boundary').forEach(function (b) {
          b.classList.toggle('active', b.dataset.segmentId === segmentId);
        });
        var seg = CORE.effectiveSegment(question(), answer(), segmentId);
        var tBox = body.querySelector('.m034-transport-time-box');
        if (tBox && seg) {
          tBox.value = UI.fmtMs(seg.endMs);
          var all = CORE.effectiveSegments(question(), answer());
          tBox.readOnly = sealed() || (all[all.length - 1] && all[all.length - 1].segmentId === segmentId);
        }
      }
      if (autoPlay) {
        var eff = CORE.effectiveSegment(question(), answer(), segmentId);
        if (eff) playSegment(eff, true);
      }
    }

    function renderSplit() {
      var segments = CORE.effectiveSegments(question(), answer());
      var activeSeg = segments.find(function (s) { return s.segmentId === state.segmentId; }) || segments[0];
      var activeIdx = segments.indexOf(activeSeg);

      var wrapper = UI.h('div', { id: 'm034-split' }, []);
      var topCard = UI.h('div', { class: 'm034-split-top-card' }, []);
      var waveform = UI.h('div', { class: 'm034-waveform', 'aria-label': T('音频波形与切分边界') }, [
        UI.h('div', { class: 'm034-waveform-bars' }, []),
        UI.h('div', { class: 'm034-waveform-playhead' }, [])
      ]);

      waveform.onclick = function (event) {
        if (event.target.closest('.m034-boundary')) return;
        var rect = waveform.getBoundingClientRect();
        var sec = Math.max(0, Math.min(media().durationMs / 1000, (event.clientX - rect.left) / rect.width * media().durationMs / 1000));
        ensureAudio().seek(sec);
        renderTime();
      };

      segments.slice(0, -1).forEach(function (segment) {
        var isActiveBound = segment.segmentId === state.segmentId;
        var boundary = UI.h('button', {
          type: 'button',
          class: 'm034-boundary' + (isActiveBound ? ' active' : ''),
          title: T('拖动 ') + segmentLabel(segment.type) + T(' 结束边界 (') + UI.fmtMs(segment.endMs) + ')',
          disabled: sealed(),
          'data-segment-id': segment.segmentId,
          'aria-label': segmentLabel(segment.type) + T(' 结束边界')
        }, []);
        boundary.style.left = (segment.endMs / media().durationMs * 100) + '%';
        boundary.onclick = function (e) { e.stopPropagation(); selectSegment(segment.segmentId); };
        boundary.onpointerdown = function (event) {
          event.stopPropagation();
          selectSegment(segment.segmentId);
          boundary.setPointerCapture(event.pointerId);
          var ending = segment.endMs;
          boundary.onpointermove = function (move) {
            var rect = waveform.getBoundingClientRect();
            ending = Math.round(Math.max(segment.startMs + 1, Math.min(media().durationMs, (move.clientX - rect.left) / rect.width * media().durationMs)));
            boundary.style.left = (ending / media().durationMs * 100) + '%';
            boundary.title = UI.fmtMs(ending);
          };
          boundary.onpointerup = function () {
            boundary.onpointermove = null;
            boundary.onpointerup = null;
            setBoundary(segment.segmentId, ending);
          };
        };
        boundary.onkeydown = function (event) {
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            setBoundary(segment.segmentId, segment.endMs + (event.key === 'ArrowLeft' ? -100 : 100));
          }
        };
        waveform.appendChild(boundary);
      });

      var sliderRow = UI.h('div', { class: 'm034-player-slider-row' }, []);
      var slider = UI.h('input', {
        type: 'range',
        class: 'm034-player-slider',
        min: '0',
        max: String(media().durationMs),
        step: '50',
        value: '0',
        'aria-label': T('音频播放进度条')
      }, []);
      slider.oninput = function () {
        ensureAudio().seek(Number(slider.value) / 1000);
        renderTime();
      };
      sliderRow.appendChild(slider);

      var transport = UI.h('div', { class: 'm034-transport-row' }, []);
      var tMeta = UI.h('div', { class: 'm034-transport-meta' }, [
        UI.h('div', { class: 'm034-audio-tile' }, [iconSvg('music')]),
        UI.h('div', {}, [
          UI.h('div', { class: 'm034-transport-title' }, [question().questionVersionId]),
          UI.h('div', { class: 'm034-transport-sub' }, ['00:00 / ' + UI.fmtMs(media().durationMs)])
        ])
      ]);

      var tCenter = UI.h('div', { class: 'm034-transport-center' }, []);
      var centerBox = UI.h('input', {
        type: 'text',
        class: 'm034-transport-time-box',
        value: activeSeg ? UI.fmtMs(activeSeg.endMs) : '00:00.000',
        readOnly: sealed() || activeIdx === segments.length - 1,
        'aria-label': T('当前选中段结束时间')
      }, []);
      function applyCenterTime() {
        var seg = CORE.effectiveSegment(question(), answer(), state.segmentId);
        if (!seg) return;
        var parsed = parseTime(centerBox.value);
        if (parsed == null || parsed <= seg.startMs || parsed > media().durationMs) {
          UI.toast(T('时间应为 mm:ss.mmm，且结束须晚于开始、不超过音频总长'), 'error');
          centerBox.value = UI.fmtMs(seg.endMs);
          return;
        }
        if (parsed !== seg.endMs) setBoundary(seg.segmentId, parsed);
      }
      centerBox.onchange = applyCenterTime;
      centerBox.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); applyCenterTime(); } };

      var playCircle = UI.h('button', {
        type: 'button',
        class: 'm034-play-circle',
        title: T('播放 / 暂停'),
        'aria-label': T('播放或暂停整首音频')
      }, [iconSvg(ensureAudio().getState() === 'playing' ? 'pause' : 'play')]);
      playCircle.onclick = function () {
        var audio = ensureAudio();
        if (state.mediaError) { UI.toast(T('音频不可用'), 'error'); return; }
        state.playingSegmentId = null;
        if (audio.getState() === 'playing') audio.pause();
        else { audio.clearSegment(); audio.play().catch(function (e) { UI.toast(e.message, 'error'); }); }
      };

      var totalMsLabel = UI.h('span', { class: 'm034-transport-sub' }, [UI.fmtMs(media().durationMs)]);
      tCenter.append(centerBox, playCircle, totalMsLabel);
      transport.append(tMeta, tCenter);

      topCard.append(waveform, sliderRow, transport);

      var listCard = UI.h('div', { class: 'm034-seg-list-card' }, []);
      segments.forEach(function (segment, index) {
        var row = UI.h('div', {
          class: 'm034-seg-row' + (segment.segmentId === state.segmentId ? ' active' : ''),
          id: 'spp-seg-' + segment.segmentId,
          'data-segment-id': segment.segmentId
        }, []);

        var type = UI.h('select', { class: 's-type', disabled: sealed(), 'aria-label': T('段落类型') }, []);
        var types = CORE.SEGMENT_TYPES.slice();
        if (types.indexOf(segment.type) === -1) types.push(segment.type);
        types.forEach(function (val) { type.appendChild(UI.h('option', { value: val }, [segmentLabel(val)])); });
        type.value = segment.type;
        type.onclick = function (e) { e.stopPropagation(); };
        type.onchange = function () {
          var current = answer();
          current.spp = CORE.Linkage.updateSegmentBoundary(question(), current, segment.segmentId, { type: type.value }).answer.spp;
          save(true);
          renderView();
        };

        var isSegPlaying = state.playingSegmentId === segment.segmentId && ensureAudio().getState() === 'playing';
        var listen = UI.h('button', {
          type: 'button',
          class: 'm034-btn m034-listen',
          disabled: segment.endMs <= segment.startMs,
          'data-segment-id': segment.segmentId
        }, [isSegPlaying ? T('⏸ 暂停') : T('▶ 试听')]);
        listen.onclick = function (e) {
          e.stopPropagation();
          selectSegment(segment.segmentId);
          playSegment(segment);
        };

        var start = UI.h('input', {
          class: 'm034-time-box',
          type: 'text',
          value: UI.fmtMs(segment.startMs),
          readOnly: true,
          'aria-label': T('开始时间')
        }, []);
        var end = UI.h('input', {
          class: 'm034-time-box',
          type: 'text',
          value: UI.fmtMs(segment.endMs),
          readOnly: sealed() || index === segments.length - 1,
          'aria-label': T('结束时间')
        }, []);
        function changeEnd() {
          var value = parseTime(end.value);
          var latest = CORE.effectiveSegment(question(), answer(), segment.segmentId);
          if (value == null || value <= latest.startMs || value > media().durationMs) {
            UI.toast(T('时间应为 mm:ss.mmm，且结束须晚于开始、不超过音频总长'), 'error');
            end.value = UI.fmtMs(latest.endMs);
            return;
          }
          if (value !== latest.endMs) setBoundary(segment.segmentId, value);
        }
        end.onclick = function (e) { e.stopPropagation(); selectSegment(segment.segmentId); };
        end.onchange = changeEnd;
        end.onkeydown = function (event) { if (event.key === 'Enter') { event.preventDefault(); changeEnd(); } };

        var lyric = UI.h('button', {
          type: 'button',
          class: 'm034-lyrics-bar',
          title: segment.lyrics || T('暂无歌词'),
          'aria-label': T('选择片段 ') + segmentName(segment)
        }, [segment.lyrics || T('暂无歌词')]);
        lyric.onclick = function () { selectSegment(segment.segmentId); };

        row.onclick = function () { selectSegment(segment.segmentId); };
        row.append(type, listen, start, UI.h('span', { class: 'm034-arrow' }, ['->']), end, lyric);
        if (segment.endMs <= segment.startMs) row.appendChild(UI.h('span', { class: 'm034-zero-warn' }, [T('待切分')]));
        listCard.appendChild(row);
      });

      wrapper.append(topCard, listCard);
      body.appendChild(wrapper);
      drawPeaks();
      renderTime();
    }

    function syncGroup(fields, source, targetId) {
      if (sealed()) return;
      if (!source) { UI.toast(T('请先选择来源'), 'error'); return; }
      var count = 0;
      fields.forEach(function (field) {
        if (!applies(field, targetId)) return;
        var projected = question(), current = answer();
        var sourceFieldId = field.fieldId.replace(/^spp\./, 'sp.');
        if (source === 'sp' && (!fieldMap()[sourceFieldId] || (current.sp[sourceFieldId] && current.sp[sourceFieldId].aggregate))) return;
        try {
          var result = CORE.Linkage.syncFieldToSegment(projected, current, targetId, source, field.fieldId);
          current.spp = result.answer.spp;
          count += result.impacts.filter(function (item) { return item.type === 'sync'; }).length;
        } catch (error) { UI.toast(error.message, 'error'); }
      });
      save(true);
      renderView();
      UI.toast(T('已同步 ') + count + T(' 个字段，请回听当前片段后确认'));
    }

    function makeSyncBox(members, segmentId, allowSpSource) {
      var box = UI.h('div', { class: 'm034-sync-box' }, []);
      var source = UI.h('select', { 'aria-label': T('选择同步来源') }, [UI.h('option', { value: '' }, [T('选择来源片段')])]);
      if (allowSpSource !== false) source.appendChild(UI.h('option', { value: 'sp' }, [T('SP 全局校对结果')]));
      question().spp.segments.filter(function (s) { return s.segmentId !== segmentId; }).forEach(function (seg, idx) {
        var origIdx = question().spp.segments.findIndex(function (x) { return x.segmentId === seg.segmentId; }) + 1;
        source.appendChild(UI.h('option', { value: seg.segmentId }, [T('片段 ') + origIdx + ' · ' + segmentLabel(seg.type)]));
      });
      var sync = UI.h('button', { type: 'button', class: 'm034-btn light-blue', disabled: true }, [T('同步')]);
      source.onchange = function () { sync.disabled = !source.value; };
      sync.onclick = function () { syncGroup(members, source.value, segmentId); };
      box.append(source, sync);
      return box;
    }

    function groupsForFields(fields, segmentId) {
      var wrapper = UI.h('div', { class: 'm034-spp-groups masonry' }, []);
      var used = new Set();
      function group(title, members) {
        if (!members.length) return;
        var card = UI.h('section', { class: 'm034-field-group' }, []);
        var head = UI.h('div', { class: 'm034-field-group-header' }, [UI.h('strong', {}, [title])]);
        if (segmentId && !sealed()) head.appendChild(makeSyncBox(members, segmentId, true));
        card.appendChild(head);
        members.forEach(function (field) {
          used.add(field.fieldId);
          card.appendChild(renderField(field, segmentId));
        });
        wrapper.appendChild(card);
      }
      (config.templateGroups || []).forEach(function (item) {
        var members = item.keys.map(function (k) {
          return fields.find(function (f) { return f.fieldId === (segmentId ? 'spp.' : 'sp.') + k; });
        }).filter(Boolean);
        group(localized(item.title), members);
      });
      var remaining = fields.filter(function (f) { return !used.has(f.fieldId); });
      if (remaining.length) group(T('其它属性'), remaining);
      return wrapper;
    }

    function renderDetail() {
      var segments = CORE.effectiveSegments(question(), answer());
      var active = segments.find(function (s) { return s.segmentId === state.segmentId; }) || segments[0];
      if (!active) { body.appendChild(UI.h('div', { class: 'm034-card' }, [T('没有可选片段')])); return; }

      var stickyCard = UI.h('div', { class: 'm034-detail-sticky-card' }, []);
      var bar = UI.h('div', { class: 'm034-segment-bar' }, []);
      var track = UI.h('div', { class: 'm034-cards-track' }, []);

      segments.forEach(function (segment, idx) {
        var blockColor = segment.endMs <= segment.startMs ? '#8f959e' : SEGMENT_COLORS[idx % SEGMENT_COLORS.length];
        var block = UI.h('button', {
          type: 'button',
          class: 'm034-seg-block' + (segment.segmentId === active.segmentId ? ' active' : ''),
          title: segmentName(segment) + ' ' + UI.fmtMs(segment.startMs) + ' - ' + UI.fmtMs(segment.endMs),
          'aria-label': T('选择 ') + segmentName(segment)
        }, [segmentLabel(segment.type)]);
        block.style.flex = Math.max(0.3, (segment.endMs - segment.startMs) / media().durationMs * 100) + ' 1 0%';
        block.style.backgroundColor = blockColor;
        block.onclick = function () { selectSegment(segment.segmentId, true, true); };
        bar.appendChild(block);

        var cardBtn = UI.h('button', {
          type: 'button',
          class: 'm034-seg-card' + (segment.segmentId === active.segmentId ? ' active' : ''),
          id: 'seg-card-' + segment.segmentId
        }, [
          UI.h('span', { class: 's-type-row' }, [
            UI.h('span', { class: 's-dot' + (completed(segment) ? ' done' : '') }, []),
            UI.h('span', {}, [segmentLabel(segment.type)])
          ]),
          UI.h('span', { class: 's-time' }, [UI.fmtMs(segment.startMs) + ' - ' + UI.fmtMs(segment.endMs)])
        ]);
        cardBtn.onclick = function () {
          var left = track.scrollLeft;
          selectSegment(segment.segmentId, true, true);
          var newTrack = body.querySelector('.m034-cards-track');
          if (newTrack) newTrack.scrollLeft = left;
        };
        track.appendChild(cardBtn);
      });

      var arrows = UI.h('div', { class: 'm034-cards-track-wrap' }, []);
      var prevArr = UI.h('button', { type: 'button', class: 'm034-scroll-arrow', 'aria-label': T('前一组片段') }, ['‹']);
      prevArr.onclick = function () { track.scrollBy({ left: -260, behavior: 'smooth' }); };
      var nextArr = UI.h('button', { type: 'button', class: 'm034-scroll-arrow', 'aria-label': T('后一组片段') }, ['›']);
      nextArr.onclick = function () { track.scrollBy({ left: 260, behavior: 'smooth' }); };
      arrows.append(prevArr, track, nextArr);
      stickyCard.append(bar, arrows);
      body.appendChild(stickyCard);

      var addSelect = UI.h('select', { class: 'm034-add-spp-attr', 'aria-label': T('添加 SPP 属性'), disabled: sealed() }, [
        UI.h('option', { value: '' }, [T('添加 SPP 属性')])
      ]);
      question().dictionaries.fieldDictionary.filter(function (f) {
        return f.scope === 'spp' && active.fieldIds.indexOf(f.fieldId) === -1;
      }).forEach(function (f) {
        addSelect.appendChild(UI.h('option', { value: f.fieldId }, [localized(f.label) + ' (' + bareKey(f.fieldId) + ')']));
      });
      addSelect.onchange = function () {
        if (!addSelect.value || sealed()) return;
        var segAns = segmentAnswer(active.segmentId);
        segAns.addedFieldIds = (segAns.addedFieldIds || []).concat([addSelect.value]);
        segAns.fields[addSelect.value] = emptyEntry();
        save(true);
        renderView();
        renderOverview();
        updateProgressPill();
      };

      var listenBtn = UI.h('button', { type: 'button', class: 'm034-btn light-blue', disabled: active.endMs <= active.startMs }, [T('▶ 试听本段')]);
      listenBtn.onclick = function () { playSegment(active); };

      body.appendChild(UI.h('div', { class: 'm034-detail-tools' }, [
        addSelect,
        UI.h('div', { style: 'display:flex;align-items:center;gap:10px;flex-wrap:wrap;' }, [
          UI.h('span', { class: 'm034-note' }, [active.name + ' (' + active.type + ')　' + UI.fmtMs(active.startMs) + ' – ' + UI.fmtMs(active.endMs)]),
          listenBtn
        ])
      ]));

      if (active.endMs <= active.startMs) {
        body.appendChild(UI.h('div', { class: 'm034-warn' }, [T('当前片段待切分，请先在“SPP 结构切分”定位时间。')]));
      }

      var aggKeys = CORE.activeAggregateKeys(answer());
      var segFields = active.fieldIds.map(function (fid) { return fieldMap()[fid]; }).filter(Boolean);

      if (aggKeys.length > 0) {
        var nonAggFields = segFields.filter(function (f) { return aggKeys.indexOf(bareKey(f.fieldId)) === -1; });
        var aggFields = aggKeys.map(function (k) { return fieldMap()['spp.' + k]; }).filter(Boolean);
        var splitLayout = UI.h('div', { class: 'm034-spp-split-layout' }, [
          groupsForFields(nonAggFields, active.segmentId)
        ]);
        var aggPanel = UI.h('aside', { class: 'm034-agg-panel', id: 'm034-agg-panel' }, []);
        var aggHead = UI.h('div', { class: 'm034-agg-panel-head' }, [UI.h('strong', {}, [T('SPP 聚合修订')])]);
        if (!sealed() && aggFields.length) aggHead.appendChild(makeSyncBox(aggFields, active.segmentId, false));
        aggPanel.appendChild(aggHead);
        aggFields.forEach(function (f) {
          aggPanel.appendChild(renderField(f, active.segmentId, { compactAggregate: true }));
        });
        splitLayout.appendChild(aggPanel);
        body.appendChild(splitLayout);
      } else {
        body.appendChild(groupsForFields(segFields, active.segmentId));
      }
    }

    function renderView() {
      var scroll = typeof window !== 'undefined' ? window.scrollY : 0;
      UI.clear(body);
      var tabs = UI.h('div', { class: 'm034-tabs' }, []);
      var tabList = answer().spOnly
        ? [['sp', T('SP 全局校对')]]
        : [['sp', T('SP 全局校对')], ['spp', T('SPP 结构切分')], ['spp-detail', T('SPP 明细标注')]];
      tabList.forEach(function (item) {
        var btn = UI.h('button', { type: 'button', class: 'm034-tab' + (state.tab === item[0] ? ' on' : '') }, [item[1]]);
        btn.onclick = function () { state.tab = item[0]; save(true); renderView(); };
        tabs.appendChild(btn);
      });
      body.appendChild(tabs);

      if (state.tab === 'sp') {
        body.appendChild(groupsForFields(question().dictionaries.fieldDictionary.filter(function (f) { return f.scope === 'sp'; }), null));
      } else if (state.tab === 'spp') {
        renderSplit();
      } else {
        renderDetail();
      }
      if (typeof window !== 'undefined') {
        window.scrollTo(0, Math.min(scroll, Math.max(0, document.documentElement.scrollHeight - window.innerHeight)));
      }
    }

    function showErrors(validation) {
      body.querySelectorAll('.m034-errors').forEach(function (n) { n.remove(); });
      var panel = UI.h('div', { class: 'm034-errors', role: 'alert' }, [
        UI.h('strong', {}, [T('提交前校验未通过（') + validation.errors.length + T(' 项）')])
      ]);
      var list = UI.h('ul', {}, []);
      validation.errors.forEach(function (error) {
        var button = UI.h('button', { type: 'button', class: 'm034-error-link' }, [error.path + ' — ' + (language === 'en' ? error.message : error.messageZh)]);
        button.onclick = function () {
          var match = /^\/spp\/segments\/(\d+)/.exec(error.path), fieldId;
          if (match) {
            var seg = question().spp.segments[Number(match[1])];
            state.segmentId = seg && seg.segmentId;
            state.tab = error.path.indexOf('structure') !== -1 ? 'spp' : 'spp-detail';
            fieldId = error.path.split('/fields/')[1];
          } else {
            state.tab = 'sp';
            fieldId = error.path.replace(/^\/sp\//, '').split('/')[0];
          }
          save(true);
          renderView();
          body.insertBefore(panel, body.firstChild.nextSibling);
          var target = fieldId && document.getElementById('fld-' + (match ? state.segmentId + '-' : '') + fieldId.split('/')[0]);
          if (target) {
            target.scrollIntoView({ block: 'center' });
            var focus = target.querySelector('input,button,select');
            if (focus) focus.focus({ preventScroll: true });
          }
        };
        list.appendChild(UI.h('li', {}, [button]));
      });
      panel.appendChild(list);
      body.insertBefore(panel, body.firstChild.nextSibling);
      panel.scrollIntoView({ block: 'center' });
    }

    function submit() {
      if (sealed()) { UI.toast(T('该答卷已封存'), 'error'); return; }
      if (!state.mediaReady || state.mediaError) { UI.toast(T('音频尚未加载成功，不能提交'), 'error'); return; }
      if (Math.abs(ensureAudio().getDuration() * 1000 - media().durationMs) > 250) {
        UI.toast(T('所绑定音频的时长与题目不符，请检查媒体文件。'), 'error');
        return;
      }
      var current = answer();
      current.durationMs = Math.max(0, Math.min(86400000, Date.now() - current.startedMs));
      var validation = CORE.validateCandidateAnswer(current, baseQuestion());
      if (!validation.ok) { showErrors(validation); return; }
      var sealedAnswer = CORE.sealAttempt(current);
      if (CORE.Review && !options.preview) {
        try { CORE.Review.repository().receive(baseQuestion(), sealedAnswer); }
        catch (error) { UI.toast(T('管理员答卷队列保存失败，尚未封存：') + error.message, 'error'); return; }
      }
      state.answers[current.questionVersionId] = sealedAnswer;
      var persisted = save(true);
      render();
      body.insertBefore(UI.h('div', { class: 'm034-ok', role: 'status' }, [
        T('已封存（本地演示）。请导出答案备份；未发送到正式平台。') + (persisted ? '' : T(' 自动保存失败，请立即导出。'))
      ]), body.firstChild.nextSibling);
    }

    function exportAnswer() {
      var copy = CORE.clone(answer());
      if (!copy.sealed) copy.durationMs = Math.max(0, Math.min(86400000, Date.now() - copy.startedMs));
      UI.download('m034-answer-' + copy.questionVersionId + '.json', JSON.stringify(copy, null, 2), 'application/json');
    }

    function importAnswer() {
      if (sealed()) { UI.toast(T('已封存，不能导入覆盖'), 'error'); return; }
      var input = UI.h('input', { type: 'file', accept: '.json,application/json', 'aria-label': T('导入答案文件') }, []);
      input.onchange = async function () {
        var file = input.files && input.files[0];
        if (!file) return;
        try {
          var incoming = JSON.parse(await file.text());
          var validation = CORE.validateAnswerStructure(incoming, baseQuestion());
          if (!validation.ok) { showErrors(validation); return; }
          state.answers[baseQuestion().questionVersionId] = incoming;
          answer(); save(true); render(); UI.toast(T('答案已导入'));
        } catch (error) { UI.toast(T('答案导入失败：') + error.message, 'error'); }
      };
      input.click();
    }

    function resetTask() {
      if (sealed()) return;
      delete state.answers[baseQuestion().questionVersionId];
      state.resetConfirmOpen = false;
      state.tab = 'sp';
      state.searchByRow = {};
      state.openNodesByRow = {};
      state.scrollByRow = {};
      answer();
      save(true);
      render();
      UI.toast(T('已重置本题标注内容'));
    }

    function renderFooter() {
      UI.clear(footer);
      var left = UI.h('div', { class: 'm034-actions-left' }, []);
      if (!sealed()) {
        var resetBtn = UI.h('button', { type: 'button', class: 'm034-btn link-indigo' }, [iconSvg('reset'), T('重置任务')]);
        resetBtn.onclick = function () { state.resetConfirmOpen = !state.resetConfirmOpen; renderFooter(); };
        left.appendChild(resetBtn);
        if (state.resetConfirmOpen) {
          left.appendChild(UI.h('div', { class: 'm034-popover', style: 'top:auto;bottom:calc(100% + 8px);left:0;', role: 'alertdialog' }, [
            UI.h('div', { class: 'm034-popover-title' }, [T('确认重置本题？')]),
            UI.h('p', {}, [T('将清空本题所有 SP 与 SPP 修订并恢复初始状态。')]),
            UI.h('div', { class: 'm034-popover-actions' }, [
              UI.h('button', { type: 'button', class: 'm034-btn sm', onclick: function () { state.resetConfirmOpen = false; renderFooter(); } }, [T('取消')]),
              UI.h('button', { type: 'button', class: 'm034-btn danger sm', onclick: resetTask }, [T('确认重置')])
            ])
          ]));
        }
      }

      var right = UI.h('div', { class: 'm034-actions-right' }, []);
      if (options.platformMode) {
        right.appendChild(UI.h('span', { class: 'm034-note' }, [
          options.readOnly ? T('平台答卷只读视图') : T('请使用页面底部“保存答案”和“提交已保存答案”；以服务器回执为准')
        ]));
        var checkBtn = UI.h('button', { type: 'button', class: 'm034-btn primary m034-submit-btn', disabled: sealed() }, [T('检查作答完整性')]);
        checkBtn.onclick = function () {
          var result = CORE.validateCandidateAnswer(answer(), baseQuestion());
          if (!result.ok) showErrors(result);
          else UI.toast(T('本题完整性检查通过，请点击外层保存与提交。'));
        };
        right.appendChild(checkBtn);
      } else {
        var impBtn = UI.h('button', { type: 'button', class: 'm034-btn sm', disabled: sealed() }, [T('导入答案')]);
        impBtn.onclick = importAnswer;
        var expBtn = UI.h('button', { type: 'button', class: 'm034-btn sm' }, [T('导出备份')]);
        expBtn.onclick = exportAnswer;
        var draftBtn = UI.h('button', { type: 'button', class: 'm034-btn indigo-soft', disabled: sealed() }, [T('保存草稿')]);
        draftBtn.onclick = function () { save(false); };
        var subBtn = UI.h('button', { type: 'button', class: 'm034-btn primary m034-submit-btn', disabled: sealed() }, [T('提交')]);
        subBtn.onclick = submit;
        right.append(impBtn, expBtn, draftBtn, subBtn);
      }

      footer.append(left, right);
      if (CORE.Review && !options.preview && sealed()) {
        var rec = CORE.Review.repository().attempt(answer().attemptId);
        if (rec && rec.review) {
          footer.appendChild(UI.h('div', { class: 'm034-review-feedback' }, [
            T('项目试标评审：') + (rec.review.decision === 'passed' ? T('通过') : T('需改进')) +
            (rec.review.score == null ? '' : T(' · 人工评分 ') + rec.review.score) + ' · ' + rec.review.feedback
          ]));
        }
      }
    }

    function render() {
      if (answer().spOnly) state.tab = 'sp';
      renderTopHeader();
      renderOverview();
      renderAudioBar();
      renderView();
      renderFooter();
    }

    if (!options.preview && !options.platformMode) restore();
    if (options.answerSnapshot) state.answers[baseQuestion().questionVersionId] = CORE.clone(options.answerSnapshot);
    answer();
    document.documentElement.lang = language === 'en' ? 'en' : 'zh-CN';
    render();
    loadMedia();
    if (options.platformMode && !options.answerSnapshot && !options.readOnly) save(true);

    if (typeof setInterval === 'function') {
      state.timerHandle = setInterval(function () {
        if (state.disposed) return;
        var tEl = topHeader.querySelector('.m034-timer-text');
        if (tEl && !sealed()) {
          tEl.textContent = UI.fmtElapsedHms(Date.now() - (answer().startedMs || Date.now()));
        }
      }, 1000);
    }

    return {
      render: render,
      setLanguage: setLanguage,
      loadMedia: loadMedia,
      destroy: function () {
        state.disposed = true;
        state.generation++;
        if (state.timerHandle) { clearInterval(state.timerHandle); state.timerHandle = null; }
        if (state.audio) state.audio.destroy();
        shell.remove();
      }
    };
  }

  return { init: init, create: create };
});
