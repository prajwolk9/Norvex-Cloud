/**
 * M034 Audio Controller (audio-controller.js)
 * -------------------------------------------------------------
 * Pure native JavaScript audio controller for M034 exam/annotation module.
 * Zero-dependency, single HTML / ZIP embeddable.
 *
 * Security & Restrictions:
 * - Strictly allows ONLY local File/Blob or controlled same-origin relative paths.
 * - Rejects any external http(s) URLs, absolute schemes, or customer domains.
 * - No automatic network requests.
 *
 * Real Audio Engine:
 * - Uses real HTMLAudioElement (or injected mock in Node test environments).
 * - Real audio clock (never uses fake setInterval to simulate audio progress).
 * - Transparent accuracy (does not falsely claim 20ms precision; bounds checked on real currentTime).
 *
 * Export:
 * - Browser: window.M034Audio.M034AudioController
 * - CommonJS / Node: module.exports = { M034AudioController, validateAudioSource, ... }
 */

(function (root, factory) {
  if (typeof module === 'object' && typeof module.exports === 'object') {
    module.exports = factory();
  } else {
    var exports = factory();
    root.M034Audio = exports;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /**
   * Source validation: ONLY local File/Blob or controlled relative path.
   * Rejects external http(s) URLs, absolute protocol schemes, customer domains.
   */
  function validateAudioSource(source) {
    if (!source) {
      throw new Error('Audio source cannot be null or empty.');
    }

    // Check if source is a browser File or Blob (or duck-typed object in tests)
    var isBlobOrFile = false;
    if (typeof Blob !== 'undefined' && source instanceof Blob) {
      isBlobOrFile = true;
    } else if (typeof File !== 'undefined' && source instanceof File) {
      isBlobOrFile = true;
    } else if (typeof window === 'undefined' && typeof source === 'object' && source !== null && (source.type === 'Blob' || source._isMockBlob)) {
      isBlobOrFile = true;
    }

    if (isBlobOrFile) {
      return { type: 'blob', source: source };
    }

    if (typeof source !== 'string') {
      throw new TypeError('Source must be a File, Blob, or relative path string.');
    }

    var trimmed = source.trim();
    if (!trimmed || /[\\%?#\x00-\x1f\x7f]/.test(trimmed)) {
      throw new Error('SecurityError: Empty, encoded, backslash, query or control paths are rejected.');
    }

    // Reject protocol schemes (http:, https:, ftp:, file:, data:, blob:, ws:, javascript:)
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/i.test(trimmed)) {
      throw new Error('SecurityError: External protocols or absolute URLs (' + trimmed + ') are strictly rejected.');
    }

    // Reject network-path references starting with //
    if (/^\/\//.test(trimmed)) {
      throw new Error('SecurityError: Network-path URLs (//...) are strictly rejected.');
    }

    // Reject absolute filesystem or server root paths
    if (/^\//.test(trimmed) || /^[a-zA-Z]:\\/.test(trimmed)) {
      throw new Error('SecurityError: Absolute root paths are not allowed; use relative paths within the bundle.');
    }

    // Reject suspicious domain-like patterns or IP addresses
    if (/^([a-z0-9-]+\.)+[a-z]{2,}(\/.*)?$/i.test(trimmed) || /^\d{1,3}(\.\d{1,3}){3}/.test(trimmed)) {
      throw new Error('SecurityError: Domain names or IP references are rejected in relative audio paths.');
    }

    // Reject directory traversal escaping the bundle root
    if (trimmed.indexOf('..') !== -1) {
      var segments = trimmed.split(/[\/\\]+/);
      var depth = 0;
      for (var i = 0; i < segments.length; i++) {
        if (segments[i] === '..') {
          depth--;
          if (depth < 0) {
            throw new Error('SecurityError: Path traversal escaping bundle directory is rejected: ' + trimmed);
          }
        } else if (segments[i] !== '' && segments[i] !== '.') {
          depth++;
        }
      }
    }

    return { type: 'relative_path', source: trimmed };
  }

  /**
   * Safe clamp helper
   */
  function clamp(val, min, max) {
    if (typeof val !== 'number' || isNaN(val)) return min;
    if (val < min) return min;
    if (val > max) return max;
    return val;
  }

  /**
   * Main M034AudioController Class
   */
  function M034AudioController(options) {
    options = options || {};

    // Dependency injection for testing or custom Audio element
    this._audio = options.audioElement || (typeof Audio !== 'undefined' ? new Audio() : null);
    if (!this._audio) {
      throw new Error('HTMLAudioElement not available and not provided in options.');
    }

    this._listeners = {};
    this._state = 'idle'; // idle | loading | ready | playing | paused | ended | error | destroyed
    this._currentSource = null;
    this._currentObjectURL = null;
    this._activeSegment = null; // { start: number, end: number, loop: boolean }
    this._pendingSeekTime = null;
    this._monitorRafId = null;
    this._boundAudioEvents = {};

    this._bindAudioEvents();
  }

  // Event Emitter methods
  M034AudioController.prototype.on = function (event, handler) {
    if (typeof handler !== 'function') return;
    if (!this._listeners[event]) {
      this._listeners[event] = [];
    }
    this._listeners[event].push(handler);
  };

  M034AudioController.prototype.off = function (event, handler) {
    if (!this._listeners[event]) return;
    if (!handler) {
      this._listeners[event] = [];
      return;
    }
    this._listeners[event] = this._listeners[event].filter(function (fn) {
      return fn !== handler;
    });
  };

  M034AudioController.prototype._emit = function (event, data) {
    var list = this._listeners[event];
    if (list && list.length) {
      for (var i = 0; i < list.length; i++) {
        try {
          list[i](data);
        } catch (err) {
          if (typeof console !== 'undefined' && console.error) {
            console.error('Error in M034AudioController listener [' + event + ']:', err);
          }
        }
      }
    }
  };

  M034AudioController.prototype._setState = function (newState, extra) {
    if (this._state === 'destroyed' && newState !== 'destroyed') return;
    if (this._state === newState && !extra) return;
    var prevState = this._state;
    this._state = newState;
    this._emit('statechange', {
      previousState: prevState,
      currentState: newState,
      extra: extra || null
    });
  };

  M034AudioController.prototype.getState = function () {
    return this._state;
  };

  M034AudioController.prototype.getAudioElement = function () {
    return this._audio;
  };

  M034AudioController.prototype.getCurrentTime = function () {
    return this._audio ? this._audio.currentTime : 0;
  };

  M034AudioController.prototype.getDuration = function () {
    if (!this._audio || isNaN(this._audio.duration)) return 0;
    return this._audio.duration;
  };

  M034AudioController.prototype.getPlaybackRate = function () {
    return this._audio ? this._audio.playbackRate : 1.0;
  };

  M034AudioController.prototype.getActiveSegment = function () {
    return this._activeSegment ? Object.assign({}, this._activeSegment) : null;
  };

  // Internal audio element DOM event binding with single-registration guarantee
  M034AudioController.prototype._bindAudioEvents = function () {
    var self = this;
    var audio = this._audio;

    function add(eventName, fn) {
      self._boundAudioEvents[eventName] = fn;
      if (audio.addEventListener) {
        audio.addEventListener(eventName, fn);
      }
    }

    add('loadedmetadata', function () {
      if (self._state === 'destroyed') return;
      var dur = self.getDuration();
      // Apply pending seek if any
      if (self._pendingSeekTime !== null) {
        var seekTo = clamp(self._pendingSeekTime, 0, dur);
        self._pendingSeekTime = null;
        try {
          audio.currentTime = seekTo;
        } catch (e) {
          // ignore seek error on early state
        }
      }
      self._setState('ready', { duration: dur });
      self._emit('loadedmetadata', { duration: dur });
    });

    add('canplay', function () {
      if (self._state === 'destroyed') return;
      if (self._state === 'loading') {
        self._setState('ready');
      }
      self._emit('canplay', {});
    });

    add('play', function () {
      if (self._state === 'destroyed') return;
      self._setState('playing');
      self._startSegmentMonitor();
    });

    add('pause', function () {
      if (self._state === 'destroyed') return;
      self._stopSegmentMonitor();
      if (self._state !== 'loading' && self._state !== 'ended' && self._state !== 'error') {
        self._setState('paused');
      }
    });

    add('ended', function () {
      if (self._state === 'destroyed') return;
      if (self._activeSegment && self._activeSegment.loop) {
        audio.currentTime = self._activeSegment.start;
        self.play().catch(function () { self.clearSegment(); });
        return;
      }
      self._stopSegmentMonitor();
      self._setState('ended');
      self._emit('ended', { currentTime: audio.currentTime });
    });

    add('timeupdate', function () {
      if (self._state === 'destroyed') return;
      self._checkSegmentBoundary();
      self._emit('timeupdate', {
        currentTime: audio.currentTime,
        duration: self.getDuration()
      });
    });

    add('error', function (e) {
      if (self._state === 'destroyed') return;
      self._stopSegmentMonitor();
      var mediaError = audio.error;
      var errMsg = 'Audio loading or playback error';
      if (mediaError) {
        switch (mediaError.code) {
          case 1: errMsg = 'Audio fetching process aborted by user.'; break;
          case 2: errMsg = 'Network error while fetching audio.'; break;
          case 3: errMsg = 'Audio decoding failed (format corrupted or unsupported).'; break;
          case 4: errMsg = 'Audio source not supported or not found.'; break;
          default: errMsg = 'Unknown MediaError (code ' + mediaError.code + ').';
        }
      }
      self._setState('error', { error: errMsg, mediaError: mediaError });
      self._emit('error', { message: errMsg, mediaError: mediaError });
    });
  };

  M034AudioController.prototype._unbindAudioEvents = function () {
    var audio = this._audio;
    if (!audio) return;
    for (var ev in this._boundAudioEvents) {
      if (Object.prototype.hasOwnProperty.call(this._boundAudioEvents, ev)) {
        if (audio.removeEventListener) {
          audio.removeEventListener(ev, this._boundAudioEvents[ev]);
        }
      }
    }
    this._boundAudioEvents = {};
  };

  /**
   * Load an audio source.
   * Source must pass validateAudioSource.
   */
  M034AudioController.prototype.loadSource = function (source) {
    if (this._state === 'destroyed') {
      throw new Error('Cannot load source on a destroyed M034AudioController instance.');
    }

    var validated = validateAudioSource(source);

    // Stop and reset current audio if playing
    if (this._state === 'playing') {
      this.pause();
    }
    this.clearSegment();
    this._stopSegmentMonitor();

    // Revoke previous blob URL if any
    if (this._currentObjectURL) {
      if (typeof URL !== 'undefined' && URL.revokeObjectURL) {
        URL.revokeObjectURL(this._currentObjectURL);
      }
      this._currentObjectURL = null;
    }

    this._currentSource = validated;
    this._pendingSeekTime = null;
    this._setState('loading', { source: validated });

    var resolvedSrc = '';
    if (validated.type === 'blob') {
      if (typeof URL !== 'undefined' && URL.createObjectURL) {
        this._currentObjectURL = URL.createObjectURL(validated.source);
        resolvedSrc = this._currentObjectURL;
      } else {
        // Fallback for tests or environments without URL.createObjectURL
        resolvedSrc = 'blob:mock/' + Math.random().toString(36).substr(2, 9);
      }
    } else {
      resolvedSrc = validated.source;
    }

    this._audio.src = resolvedSrc;
    if (this._audio.load) {
      this._audio.load();
    }

    return resolvedSrc;
  };

  /**
   * Play audio. Returns Promise (or undefined if old environment).
   */
  M034AudioController.prototype.play = function () {
    if (this._state === 'destroyed') {
      return Promise.reject(new Error('Cannot play on destroyed controller.'));
    }
    if (!this._audio.src) {
      return Promise.reject(new Error('No audio source loaded.'));
    }

    var self = this;
    var res;
    try {
      res = this._audio.play();
    } catch (err) {
      self._setState('error', { error: err.message });
      self._emit('error', { message: err.message });
      return Promise.reject(err);
    }

    if (res && typeof res.then === 'function') {
      return res.catch(function (err) {
        // Browser Autoplay Policy or abort error
        var msg = 'Autoplay blocked or play aborted: ' + (err.name || 'Error') + ' - ' + err.message;
        self._setState('paused', { reason: 'play_rejected', error: msg });
        self._emit('error', { message: msg, error: err });
        throw err;
      });
    }

    return Promise.resolve();
  };

  /**
   * Pause audio.
   */
  M034AudioController.prototype.pause = function () {
    if (this._state === 'destroyed' || this._state === 'idle') return;
    this._stopSegmentMonitor();
    if (this._audio && typeof this._audio.pause === 'function') {
      this._audio.pause();
      if (this._state !== 'loading' && this._state !== 'error' && this._state !== 'ended') this._setState('paused');
    }
  };

  /**
   * Seek to absolute timestamp in seconds.
   * Handles metadata not ready by buffering to pendingSeekTime.
   */
  M034AudioController.prototype.seek = function (timeSeconds) {
    if (this._state === 'destroyed') return;
    if (typeof timeSeconds !== 'number' || !Number.isFinite(timeSeconds)) {
      throw new TypeError('Seek time must be a valid number.');
    }
    if (timeSeconds < 0) {
      timeSeconds = 0;
    }

    var dur = this.getDuration();
    if (!dur || isNaN(dur) || (this._audio.readyState !== undefined && this._audio.readyState < 1)) {
      // Metadata not loaded yet; queue seek
      this._pendingSeekTime = timeSeconds;
      return;
    }

    var target = clamp(timeSeconds, 0, dur);
    this._audio.currentTime = target;
    this._emit('seeked', { currentTime: target });
  };

  /**
   * Set playback rate (e.g. 0.5, 0.75, 1.0, 1.25, 1.5, 2.0).
   */
  M034AudioController.prototype.setPlaybackRate = function (rate) {
    if (this._state === 'destroyed') return;
    if (typeof rate !== 'number' || isNaN(rate) || rate <= 0 || rate > 16) {
      throw new RangeError('Playback rate must be a positive number between 0.05 and 16.0.');
    }
    this._audio.playbackRate = rate;
    this._emit('ratechange', { playbackRate: rate });
  };

  /**
   * Set volume (0.0 to 1.0).
   */
  M034AudioController.prototype.setVolume = function (vol) {
    if (this._state === 'destroyed') return;
    if (typeof vol !== 'number' || isNaN(vol)) {
      throw new TypeError('Volume must be a number.');
    }
    var clamped = clamp(vol, 0.0, 1.0);
    this._audio.volume = clamped;
    this._emit('volumechange', { volume: clamped });
  };

  /**
   * Play a specific segment: [startSeconds, endSeconds].
   * Options:
   *   loop: boolean (default false). If true, loops when reaching endSeconds.
   *   autoPlay: boolean (default true). If true, immediately starts playing.
   */
  M034AudioController.prototype.playSegment = function (startSeconds, endSeconds, options) {
    if (this._state === 'destroyed') {
      return Promise.reject(new Error('Controller destroyed.'));
    }
    if (typeof startSeconds !== 'number' || !Number.isFinite(startSeconds) || startSeconds < 0) {
      throw new RangeError('startSeconds must be a non-negative number.');
    }
    if (typeof endSeconds !== 'number' || !Number.isFinite(endSeconds) || endSeconds <= startSeconds) {
      throw new RangeError('endSeconds must be greater than startSeconds.');
    }

    if (this._audio.readyState < 1 || !Number.isFinite(this.getDuration()) || this.getDuration() <= 0) throw new Error('Audio metadata not ready for segment playback.');
    if (endSeconds > this.getDuration()) throw new RangeError('Segment end exceeds audio duration.');
    options = options || {};
    var isLoop = Boolean(options.loop);
    var autoPlay = options.autoPlay !== false;

    this._activeSegment = {
      start: startSeconds,
      end: endSeconds,
      loop: isLoop
    };

    this.seek(startSeconds);

    this._emit('segmentstart', {
      segment: Object.assign({}, this._activeSegment)
    });

    if (autoPlay) {
      return this.play();
    }
    return Promise.resolve();
  };

  /**
   * Clear active segment constraints.
   */
  M034AudioController.prototype.clearSegment = function () {
    this._activeSegment = null;
    this._emit('segmentcleared', {});
  };

  /**
   * High-accuracy segment boundary check.
   * Called on timeupdate and per-frame monitor.
   * Notice: We read real audio.currentTime, never fake clock.
   */
  M034AudioController.prototype._checkSegmentBoundary = function () {
    if (!this._activeSegment || !this._audio) return;
    var seg = this._activeSegment;
    var cur = this._audio.currentTime;

    // Check if reached or exceeded segment end
    if (cur >= seg.end) {
      if (seg.loop) {
        this._audio.currentTime = seg.start;
        this._emit('segmentloop', {
          segment: Object.assign({}, seg),
          currentTime: seg.start
        });
      } else {
        // Stop at end
        this.pause();
        this._audio.currentTime = seg.end;
        var finishedSeg = Object.assign({}, seg);
        this._activeSegment = null;
        this._stopSegmentMonitor();
        this._emit('segmentended', {
          segment: finishedSeg,
          currentTime: finishedSeg.end
        });
      }
    }
  };

  /**
   * Monitor loop using requestAnimationFrame while playing.
   * Note: This does NOT simulate time. It polls audio.currentTime to catch segment end
   * ahead of the ~250ms native timeupdate cadence.
   */
  M034AudioController.prototype._startSegmentMonitor = function () {
    var self = this;
    if (typeof requestAnimationFrame === 'undefined') return;
    if (this._monitorRafId) return;

    function step() {
      if (self._state !== 'playing' || self._state === 'destroyed') {
        self._monitorRafId = null;
        return;
      }
      self._checkSegmentBoundary();
      self._monitorRafId = self._state === 'playing' ? requestAnimationFrame(step) : null;
    }

    this._monitorRafId = requestAnimationFrame(step);
  };

  M034AudioController.prototype._stopSegmentMonitor = function () {
    if (this._monitorRafId && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this._monitorRafId);
    }
    this._monitorRafId = null;
  };

  /**
   * Destroy the controller instance and release all resources.
   * Idempotent.
   */
  M034AudioController.prototype.destroy = function () {
    if (this._state === 'destroyed') return;

    this._stopSegmentMonitor();
    this.pause();
    this._unbindAudioEvents();

    if (this._currentObjectURL) {
      if (typeof URL !== 'undefined' && URL.revokeObjectURL) {
        URL.revokeObjectURL(this._currentObjectURL);
      }
      this._currentObjectURL = null;
    }

    if (this._audio) {
      try {
        this._audio.src = '';
      } catch (e) {
        // ignore
      }
    }

    this._activeSegment = null;
    this._currentSource = null;
    this._pendingSeekTime = null;
    this._setState('destroyed');
    this._listeners = {};
  };

  return {
    M034AudioController: M034AudioController,
    validateAudioSource: validateAudioSource
  };
});
