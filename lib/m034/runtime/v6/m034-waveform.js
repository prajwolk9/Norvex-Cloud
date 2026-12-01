(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.M034Waveform = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';

  function peaks(samples, count) {
    var output = [];
    count = count || 256;
    for (var index = 0; index < count; index++) {
      var start = Math.floor(index * samples.length / count);
      var end = Math.floor((index + 1) * samples.length / count);
      var sum = 0;
      for (var sample = start; sample < end; sample++) sum += samples[sample] * samples[sample];
      output.push(end > start ? Math.sqrt(sum / (end - start)) : 0);
    }
    var maximum = Math.max.apply(null, output) || 1;
    return output.map(function(value) { return value / maximum; });
  }

  function fromWav(bytes, count) {
    var view = new DataView(bytes.buffer, bytes.byteOffset || 0, bytes.byteLength);
    function text(offset, length) {
      var result = '';
      for (var index = 0; index < length; index++) result += String.fromCharCode(view.getUint8(offset + index));
      return result;
    }
    if (text(0, 4) !== 'RIFF' || text(8, 4) !== 'WAVE') throw new Error('Expected WAV');
    var channels, bits, format, dataOffset, dataLength;
    for (var offset = 12; offset + 8 <= bytes.byteLength;) {
      var size = view.getUint32(offset + 4, true);
      if (offset + 8 + size > bytes.byteLength) throw new Error('Truncated WAV');
      if (text(offset, 4) === 'fmt ') {
        format = view.getUint16(offset + 8, true);
        channels = view.getUint16(offset + 10, true);
        bits = view.getUint16(offset + 22, true);
      }
      if (text(offset, 4) === 'data') { dataOffset = offset + 8; dataLength = size; }
      offset += 8 + size + (size % 2);
    }
    if (format !== 1 || bits !== 16 || !channels || dataOffset == null) throw new Error('Expected 16-bit PCM WAV');
    var length = Math.floor(dataLength / (channels * 2));
    var samples = new Float32Array(length);
    for (var frame = 0; frame < length; frame++) {
      var amplitude = 0;
      for (var channel = 0; channel < channels; channel++) amplitude = Math.max(amplitude, Math.abs(view.getInt16(dataOffset + (frame * channels + channel) * 2, true) / 32768));
      samples[frame] = amplitude;
    }
    return peaks(samples, count);
  }

  return { peaks: peaks, fromWav: fromWav };
});
