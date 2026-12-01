/**
 * M034 media assets store (m034-media-assets.js). UMD → M034.MediaAssets。
 *
 * 受控 base64 音频存储：与题目主 schema 分离，题目 media 仅保留引用（url 为
 * `mediaAsset/<mediaId>` 这种安全相对 token），真实字节放这里。刷新可恢复；
 * 导出候选单 HTML 时把本存储快照内嵌进 buildConfig.mediaAssets，避免「保存后文件丢失仍合成替代」。
 *
 * 安全限制：
 * - 仅允许白名单 audio/* 类型；限制单文件大小（默认 8MiB）。
 * - dataUrl 必须为 `data:audio/...;base64,...`，不落地任何远程请求。
 * - 不下发参考答案/私有评分；本模块不含任何评分或答案数据。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    var ns = root.M034 = root.M034 || {};
    ns.MediaAssets = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var STORAGE_KEY = 'm034.mediaAssets.v1.review-v2';
  var MAX_BYTES = 8 * 1024 * 1024; // 8 MiB，受控 base64 存储上限
  var SAFE_ID_RE = /^[a-z0-9][a-z0-9._-]{1,63}$/;
  var ALLOWED_AUDIO_TYPES = [
    'audio/wav', 'audio/x-wav', 'audio/wave',
    'audio/mpeg', 'audio/mp3',
    'audio/mp4', 'audio/m4a', 'audio/x-m4a',
    'audio/ogg', 'audio/oga',
    'audio/webm', 'audio/aac', 'audio/flac', 'audio/x-flac'
  ];

  function isAllowedMime(mime) {
    if (typeof mime !== 'string') return false;
    var v = mime.toLowerCase();
    return ALLOWED_AUDIO_TYPES.indexOf(v) !== -1;
  }

  function safeId(mediaId) {
    return typeof mediaId === 'string' && SAFE_ID_RE.test(mediaId);
  }

  function fileLike(file) {
    return file && typeof file === 'object' &&
      typeof file.size === 'number' &&
      (typeof file.type === 'string' || typeof file.name === 'string');
  }

  /**
   * 校验待上传音频。返回 { ok, meta?, error? }。meta: { mediaId, mimeType, byteSize, name }。
   */
  function validateUpload(file, mediaId) {
    if (!fileLike(file)) return { ok: false, error: '不是可读取的文件（File/Blob）。' };
    var mime = (file.type || '').toLowerCase();
    if (!isAllowedMime(mime)) return { ok: false, error: '不支持的音频格式：' + (mime || '（未知）') + '。允许 wav/mp3/m4a/ogg/webm/aac/flac。' };
    if (!(file.size > 0)) return { ok: false, error: '文件为空，无法作为音频。' };
    if (file.size > MAX_BYTES) return { ok: false, error: '音频过大（' + Math.round(file.size / 1024 / 1024 * 10) / 10 + 'MiB），上限 ' + (MAX_BYTES / 1024 / 1024) + 'MiB。' };
    if (!safeId(mediaId)) return { ok: false, error: 'mediaId 非法。' };
    return {
      ok: true,
      meta: {
        mediaId: mediaId,
        mimeType: mime,
        byteSize: file.size,
        name: typeof file.name === 'string' ? file.name : (mediaId + '.' + mime.replace('audio/', ''))
      }
    };
  }

  function fileToDataUrl(file) {
    return new Promise(function (resolve, reject) {
      if (typeof FileReader === 'undefined') { reject(new Error('FileReader 不可用。')); return; }
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result)); };
      reader.onerror = function () { reject(new Error('读取文件失败。')); };
      reader.readAsDataURL(file);
    });
  }

  function base64ToBytes(b64) {
    if (typeof Buffer !== 'undefined') {
      var buf = Buffer.from(b64, 'base64');
      return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    }
    if (typeof atob === 'undefined') throw new Error('当前环境无法解码 base64。');
    var bin = atob(b64);
    var len = bin.length;
    var bytes = new Uint8Array(len);
    for (var i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function dataUrlToBlob(dataUrl) {
    var m = /^data:([^;]+);base64,([\s\S]*)$/.exec(dataUrl || '');
    if (!m) throw new Error('非法 data URL。');
    return new Blob([base64ToBytes(m[2])], { type: m[1] });
  }

  /**
   * 用临时 Audio 元素测量音频时长（毫秒）。Node 环境无 Audio，resolve 0。
   */
  function measureDurationMs(blob) {
    return new Promise(function (resolve) {
      if (typeof Audio === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) { resolve(0); return; }
      var url = URL.createObjectURL(blob);
      var audio = new Audio();
      var done = false;
      function finish(value) {
        if (done) return; done = true;
        try { audio.pause(); } catch (e) {}
        try { audio.src = ''; } catch (e) {}
        try { URL.revokeObjectURL(url); } catch (e) {}
        resolve(value);
      }
      audio.addEventListener('loadedmetadata', function () {
        var ms = Number.isFinite(audio.duration) ? Math.round(audio.duration * 1000) : 0;
        finish(ms > 0 ? ms : 0);
      });
      audio.addEventListener('error', function () { finish(0); });
      setTimeout(function () { finish(0); }, 8000);
      audio.preload = 'metadata';
      audio.src = url;
      if (typeof audio.load === 'function') audio.load();
    });
  }

  function normalizeAsset(asset) {
    if (!asset || typeof asset !== 'object') return null;
    if (!safeId(asset.mediaId)) return null;
    if (!isAllowedMime(asset.mimeType)) return null;
    if (typeof asset.dataUrl !== 'string' || !/^data:audio\/[^;]+;base64,[\s\S]+$/.test(asset.dataUrl)) return null;
    var byteSize = Number.isInteger(asset.byteSize) && asset.byteSize > 0 ? asset.byteSize : 0;
    var durationMs = Number.isInteger(asset.durationMs) && asset.durationMs > 0 ? asset.durationMs : 0;
    return {
      mediaId: asset.mediaId,
      mimeType: asset.mimeType.toLowerCase(),
      byteSize: byteSize,
      durationMs: durationMs,
      name: typeof asset.name === 'string' ? asset.name : asset.mediaId,
      dataUrl: asset.dataUrl
    };
  }

  function readAll() {
    try {
      if (typeof localStorage === 'undefined') return {};
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      var parsed = JSON.parse(raw);
      var out = {};
      if (parsed && typeof parsed === 'object') {
        Object.keys(parsed).forEach(function (k) {
          var a = normalizeAsset(parsed[k]);
          if (a) out[k] = a;
        });
      }
      return out;
    } catch (e) { return {}; }
  }

  function writeAll(map) {
    try {
      if (typeof localStorage === 'undefined') return { ok: false, error: 'localStorage 不可用' };
      var out = {};
      Object.keys(map || {}).forEach(function (k) { out[k] = normalizeAsset(map[k]) || map[k]; });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(out));
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e && e.message ? e.message : String(e) };
    }
  }

  function get(mediaId) {
    var all = readAll();
    return all[mediaId] || null;
  }
  function has(mediaId) { return !!get(mediaId); }

  function save(asset) {
    var a = normalizeAsset(asset);
    if (!a) return { ok: false, error: 'media asset 非法（mediaId/mime/dataUrl 不符安全要求）。' };
    var all = readAll();
    all[a.mediaId] = a;
    return writeAll(all);
  }

  function remove(mediaId) {
    var all = readAll();
    if (!all[mediaId]) return { ok: true, removed: false };
    delete all[mediaId];
    var res = writeAll(all);
    res.removed = res.ok;
    return res;
  }

  function list() {
    return Object.keys(readAll());
  }

  function snapshot() {
    return readAll();
  }

  function assetToBlob(asset) {
    var a = normalizeAsset(asset);
    if (!a) throw new Error('media asset 非法。');
    return dataUrlToBlob(a.dataUrl);
  }

  function mediaTokenUrl(mediaId) {
    return 'mediaAsset/' + mediaId;
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    MAX_BYTES: MAX_BYTES,
    ALLOWED_AUDIO_TYPES: ALLOWED_AUDIO_TYPES,
    isAllowedMime: isAllowedMime,
    safeId: safeId,
    validateUpload: validateUpload,
    fileToDataUrl: fileToDataUrl,
    dataUrlToBlob: dataUrlToBlob,
    base64ToBytes: base64ToBytes,
    measureDurationMs: measureDurationMs,
    readAll: readAll,
    writeAll: writeAll,
    get: get,
    has: has,
    save: save,
    remove: remove,
    list: list,
    snapshot: snapshot,
    assetToBlob: assetToBlob,
    mediaTokenUrl: mediaTokenUrl
  };
});
