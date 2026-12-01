/**
 * M034 UI 共享工具（m034-ui.js）。只做 DOM 安全拼接，永不 innerHTML 拼接导入内容。
 * UMD → M034.UI。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    var ns = root.M034 = root.M034 || {};
    ns.UI = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var VERDICT_LABEL = { correct: '正确', supplement: '正确但补充', wrong: '有误' };
  var MODE_LABEL = { replace: '可修订', judge_only: '只判', passthrough: '透传' };
  var REQUIRED_LABEL = { always: '必填', vocal_present: '有声时必填' };
  var VALUE_TYPE_LABEL = {
    text: '文本', enum: '单选', multiEnum: '多选', integer: '整数', boolean: '布尔',
    durationMs: '时长', timeRange: '时间段', lyrics: '歌词', mediaRef: '媒体引用'
  };

  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (attrs[k] === undefined) return;
        if (k === 'class') el.className = attrs[k];
        else if (k === 'text') el.textContent = attrs[k];
        else if (k === 'html') { /* 禁止 */ }
        else if (k.indexOf('data-') === 0 || k.indexOf('aria-') === 0 || k === 'type' || k === 'value' || k === 'name' || k === 'id' || k === 'for' || k === 'href' || k === 'placeholder' || k === 'title' || k === 'role' || k === 'tabindex' || k === 'min' || k === 'max' || k === 'step' || k === 'rows' || k === 'autocomplete') {
          el.setAttribute(k, attrs[k]);
        } else {
          try { el[k] = attrs[k]; } catch (e) { el.setAttribute(k, attrs[k]); }
        }
      });
    }
    (children || []).forEach(function (c) {
      if (c == null || c === false) return;
      el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
    });
    return el;
  }

  function svg(paths, opts) {
    opts = opts || {};
    var ns = 'http://www.w3.org/2000/svg';
    var el = document.createElementNS(ns, 'svg');
    el.setAttribute('viewBox', opts.viewBox || '0 0 24 24');
    el.setAttribute('width', String(opts.size || 14));
    el.setAttribute('height', String(opts.size || 14));
    el.setAttribute('fill', opts.fill || 'none');
    el.setAttribute('stroke', opts.stroke || 'currentColor');
    el.setAttribute('stroke-width', String(opts.strokeWidth || 2));
    el.setAttribute('stroke-linecap', 'round');
    el.setAttribute('stroke-linejoin', 'round');
    el.setAttribute('aria-hidden', 'true');
    if (opts.className) el.setAttribute('class', opts.className);
    (paths || []).forEach(function (item) {
      if (typeof item === 'string') {
        var p = document.createElementNS(ns, 'path');
        p.setAttribute('d', item);
        el.appendChild(p);
      } else if (item && item.tag) {
        var node = document.createElementNS(ns, item.tag);
        Object.keys(item).forEach(function (k) {
          if (k !== 'tag') node.setAttribute(k, String(item[k]));
        });
        el.appendChild(node);
      }
    });
    return el;
  }

  function text(s) { return document.createTextNode(String(s == null ? '' : s)); }
  function clear(el) { el.replaceChildren(); }

  function verdictLabel(v) { return VERDICT_LABEL[v] || v; }
  function modeLabel(m) { return MODE_LABEL[m] || m; }
  function requiredLabel(r) { return r == null ? '' : (REQUIRED_LABEL[r] || r); }
  function valueTypeLabel(v) { return VALUE_TYPE_LABEL[v] || v; }

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function fmtMs(ms) {
    var total = Math.max(0, Math.round(Number(ms) || 0));
    var m = Math.floor(total / 60000);
    var s = Math.floor((total % 60000) / 1000);
    var mm = Math.floor((total % 1000));
    return pad2(m) + ':' + pad2(s) + '.' + String(mm).padStart(3, '0');
  }

  function fmtClockSec(ms) {
    var totalSec = Math.max(0, Math.round((Number(ms) || 0) / 1000));
    var m = Math.floor(totalSec / 60);
    var s = totalSec % 60;
    return pad2(m) + ':' + pad2(s);
  }

  function fmtElapsedHms(ms) {
    var totalSec = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    var h = Math.floor(totalSec / 3600);
    var m = Math.floor((totalSec % 3600) / 60);
    var s = totalSec % 60;
    return pad2(h) + ':' + pad2(m) + ':' + pad2(s);
  }

  function fmtDuration(ms) {
    var total = Math.round(Number(ms) || 0);
    var m = Math.floor(total / 60000), s = Math.floor((total % 60000) / 1000);
    return m + ' 分 ' + s + ' 秒';
  }

  function toast(msg, kind) {
    document.querySelectorAll('.m034-toast').forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
    var dot = h('span', { class: 'm034-toast-dot' }, []);
    var el = h('div', { class: 'm034-toast ' + (kind || 'info'), role: 'status' }, [dot, h('span', {}, [String(msg || '')])]);
    document.body.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 2800);
  }

  function safeJsonParse(src) {
    try {
      var v = JSON.parse(src);
      return { ok: true, value: v };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }

  function download(filename, content, mime) {
    var blob = new Blob([content], { type: mime || 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = h('a', { href: url, download: filename }, []);
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 0);
  }

  function fieldOptions(field, question) {
    var dicts = (question.dictionaries && question.dictionaries.optionDictionaries) || [];
    var dict = dicts.find(function (d) { return d.dictionaryId === field.optionsDictionaryId; });
    return (dict && dict.options) || [];
  }

  return {
    h: h, svg: svg, text: text, clear: clear, toast: toast,
    verdictLabel: verdictLabel, modeLabel: modeLabel, requiredLabel: requiredLabel, valueTypeLabel: valueTypeLabel,
    fmtMs: fmtMs, fmtClockSec: fmtClockSec, fmtElapsedHms: fmtElapsedHms, fmtDuration: fmtDuration,
    safeJsonParse: safeJsonParse, download: download, fieldOptions: fieldOptions
  };
});
