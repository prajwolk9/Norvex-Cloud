/**
 * M034 synthetic musical test audio generator (synthetic-audio.js).
 *
 * 生成小体积、真实可播放的 PCM WAV 多段落合成乐曲片段（无真实人声、非客户歌曲）。
 * 按音频进度呈现清晰的前奏/主歌/预副歌/副歌/桥段/尾奏能量起伏，用于音乐标注切分与试听演示。
 * 浏览器：M034Audio.synthesizeToneWav / createToneBlobUrl；
 * Node：module.exports。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    var ns = root.M034Audio = root.M034Audio || {};
    var out = factory();
    Object.keys(out).forEach(function (k) { ns[k] = out[k]; });
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var SAMPLE_RATE = 8000; // 8kHz 单声道，保证体积小且可解码

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  function synthesizeSimpleTones(totalSamples, sr, tones) {
    var data = new Int16Array(totalSamples);
    var cycleSeconds = 4;
    var cycleSamples = Math.floor(sr * cycleSeconds);
    var perToneSamples = Math.max(1, Math.floor(cycleSamples / tones.length));
    for (var i = 0; i < totalSamples; i++) {
      var t = i / sr;
      var inCycle = i % cycleSamples;
      var toneIndex = Math.min(tones.length - 1, Math.floor(inCycle / perToneSamples));
      var freq = tones[toneIndex];
      var local = inCycle % perToneSamples;
      var fade = Math.min(1, local / (0.015 * sr));
      var v = Math.sin(2 * Math.PI * freq * t) * 0.28 * fade;
      data[i] = Math.round(clamp(v, -0.98, 0.98) * 32767);
    }
    return data;
  }

  /**
   * 合成多段落音乐编曲测试音 WAV（ArrayBuffer）。
   * 若传入 opts.tones 则兼容生成纯音阶循环；默认生成含和弦/贝斯/律动脉冲的 6 段编曲波形。
   */
  function synthesizeToneWav(durationMs, opts) {
    opts = opts || {};
    if (!Number.isFinite(durationMs) || durationMs <= 0) throw new Error('durationMs must be a positive finite number');
    var sr = opts.sampleRate || SAMPLE_RATE;
    var totalSamples = Math.floor(sr * (durationMs / 1000));
    if (Array.isArray(opts.tones) && opts.tones.length > 0) {
      return encodeWav(synthesizeSimpleTones(totalSamples, sr, opts.tones), sr);
    }

    var data = new Int16Array(totalSamples);
    // 108 BPM -> 0.5556s per beat; Cmaj7 - Am7 - Fmaj7 - G6 progression
    var beatSec = 60 / 108;
    var chords = [
      { bass: 130.81, triad: [261.63, 329.63, 392.00, 493.88], melody: [523.25, 659.25, 587.33, 523.25] }, // Cmaj7
      { bass: 110.00, triad: [220.00, 261.63, 329.63, 392.00], melody: [440.00, 523.25, 493.88, 440.00] }, // Am7
      { bass: 87.31,  triad: [174.61, 220.00, 261.63, 329.63], melody: [349.23, 440.00, 523.25, 440.00] }, // Fmaj7
      { bass: 98.00,  triad: [196.00, 246.94, 293.66, 329.63], melody: [392.00, 493.88, 587.33, 493.88] }  // G6
    ];
    var bridgeChords = [
      { bass: 146.83, triad: [293.66, 349.23, 440.00, 523.25], melody: [587.33, 523.25, 440.00, 392.00] }, // Dm7
      { bass: 98.00,  triad: [196.00, 246.94, 293.66, 392.00], melody: [493.88, 587.33, 659.25, 587.33] }  // G7
    ];

    for (var i = 0; i < totalSamples; i++) {
      var t = i / sr;
      var p = i / totalSamples;
      var beatFloat = t / beatSec;
      var beatIdx = Math.floor(beatFloat);
      var beatPhase = beatFloat - beatIdx;
      var eighthPhase = (beatFloat * 2) - Math.floor(beatFloat * 2);

      // 分段包络，与 6 段曲式结构对应（前奏 / 主歌 / 预副歌 / 副歌 / 桥段 / 尾奏）
      var energy, density, hasBass, hasKick, hasHihat, useBridge = false;
      if (p < 0.167) {
        energy = 0.24 + 0.10 * (p / 0.167);
        density = 0.45; hasBass = false; hasKick = false; hasHihat = false;
      } else if (p < 0.375) {
        energy = 0.46; density = 0.68; hasBass = true; hasKick = true; hasHihat = false;
      } else if (p < 0.500) {
        var build = (p - 0.375) / 0.125;
        energy = 0.52 + 0.22 * build; density = 0.80; hasBass = true; hasKick = true; hasHihat = true;
      } else if (p < 0.708) {
        energy = 0.88; density = 1.0; hasBass = true; hasKick = true; hasHihat = true;
      } else if (p < 0.854) {
        energy = 0.44; density = 0.62; hasBass = true; hasKick = false; hasHihat = false; useBridge = true;
      } else {
        var fadeOut = 1 - (p - 0.854) / 0.146;
        energy = 0.34 * (0.25 + 0.75 * Math.max(0, fadeOut));
        density = 0.42; hasBass = false; hasKick = false; hasHihat = false;
      }

      var chord = useBridge
        ? bridgeChords[Math.floor(beatIdx / 4) % bridgeChords.length]
        : chords[Math.floor(beatIdx / 4) % chords.length];

      // 温暖电钢琴分解/柱式和弦
      var arpEnv = Math.exp(-eighthPhase * 3.8);
      var pad = 0;
      for (var c = 0; c < chord.triad.length; c++) {
        var f = chord.triad[c];
        pad += Math.sin(2 * Math.PI * f * t) * (0.24 - c * 0.03);
        pad += Math.sin(4 * Math.PI * f * t) * 0.05;
      }
      var melFreq = chord.melody[Math.floor(beatFloat * 2) % chord.melody.length];
      var mel = Math.sin(2 * Math.PI * melFreq * t) * (0.14 + 0.18 * arpEnv);

      var sample = (pad * (0.55 + 0.45 * arpEnv) + mel * density) * energy;

      // 贝斯律动
      if (hasBass) {
        var bassEnv = Math.exp(-beatPhase * 3.2);
        sample += Math.sin(2 * Math.PI * chord.bass * t) * 0.36 * bassEnv * energy;
      }

      // 轻柔底鼓（低频扫频脉冲）与军鼓/踩镲高频点缀
      if (hasKick && beatPhase < 0.22) {
        var kickF = 115 * Math.exp(-beatPhase * 18) + 46;
        var kickEnv = Math.exp(-beatPhase * 16);
        sample += Math.sin(2 * Math.PI * kickF * t) * 0.42 * kickEnv * energy;
      }
      if (hasHihat && eighthPhase < 0.09 && (Math.floor(beatFloat * 2) % 2 === 1)) {
        var metallic = Math.sin(2 * Math.PI * 1950 * t) * 0.5 + Math.sin(2 * Math.PI * 2630 * t) * 0.5;
        sample += metallic * Math.exp(-eighthPhase * 42) * 0.14 * energy;
      }

      // 全局首尾 25ms 淡入淡出避免爆音
      var edgeFade = Math.min(1, i / (0.025 * sr), (totalSamples - 1 - i) / (0.025 * sr));
      sample *= Math.max(0, edgeFade);

      data[i] = Math.round(clamp(sample, -0.95, 0.95) * 32767);
    }
    return encodeWav(data, sr);
  }

  function encodeWav(samples, sampleRate) {
    var numChannels = 1;
    var bitsPerSample = 16;
    var byteRate = sampleRate * numChannels * (bitsPerSample / 8);
    var blockAlign = numChannels * (bitsPerSample / 8);
    var dataSize = samples.length * blockAlign;
    var buffer = new ArrayBuffer(44 + dataSize);
    var view = new DataView(buffer);

    function writeStr(offset, str) {
      for (var i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    }

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);          // PCM
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, byteRate, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitsPerSample, true);
    writeStr(36, 'data');
    view.setUint32(40, dataSize, true);
    for (var i = 0; i < samples.length; i++) view.setInt16(44 + i * 2, samples[i], true);
    return buffer;
  }

  function createToneBlob(durationMs, opts) {
    if (typeof Blob === 'undefined') return null;
    var buf = synthesizeToneWav(durationMs, opts);
    return new Blob([buf], { type: 'audio/wav' });
  }

  function createToneBlobUrl(durationMs, opts) {
    if (typeof Blob === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) return null;
    var blob = createToneBlob(durationMs, opts);
    return blob ? URL.createObjectURL(blob) : null;
  }

  return {
    SAMPLE_RATE: SAMPLE_RATE,
    synthesizeToneWav: synthesizeToneWav,
    encodeWav: encodeWav,
    createToneBlob: createToneBlob,
    createToneBlobUrl: createToneBlobUrl
  };
});
