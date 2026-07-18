/**
 * Lookahead step sequencer for looping multi-layer tracks.
 *
 * Tracks are pure data (bpm, grid, layers). Instruments are voice functions.
 * Designed so later stages / bosses swap track ids without new engine code.
 */

import { expandEvent } from './notes.js';
import { INSTRUMENTS } from './instruments.js';

const LOOKAHEAD_S = 0.15;
const TICK_MS = 25;

/**
 * @typedef {{
 *   id: string,
 *   name?: string,
 *   bpm: number,
 *   stepsPerBar?: number,
 *   bars?: number,
 *   layers: Array<{
 *     id: string,
 *     instrument: string,
 *     gain?: number,
 *     pattern: import('./notes.js').PatternEvent[],
 *   }>,
 * }} MusicTrack
 */

export class MusicSequencer {
  /**
   * @param {() => AudioContext | null} getCtx
   * @param {() => AudioNode | null} getDestination
   */
  constructor(getCtx, getDestination) {
    this._getCtx = getCtx;
    this._getDestination = getDestination;

    /** @type {MusicTrack | null} */
    this.track = null;
    this.playing = false;
    this.paused = false;

    this.currentStep = 0;
    this.nextStepTime = 0;
    /** seconds of pause leftover so resume stays on the grid */
    this._pauseStartedAt = 0;

    /** @type {ReturnType<typeof setTimeout> | null} */
    this._timer = null;

    /** Layer gain nodes (rebuilt per track) */
    /** @type {Map<string, GainNode>} */
    this._layerGains = new Map();
    /** @type {GainNode | null} */
    this._bus = null;
  }

  /**
   * @param {MusicTrack} track
   * @param {{ fadeIn?: number }} [opts]
   */
  play(track, opts = {}) {
    const ctx = this._getCtx();
    const dest = this._getDestination();
    if (!ctx || !dest) return;

    this.stop({ fadeOut: 0 });
    this.track = track;
    this.currentStep = 0;
    this.paused = false;
    this.playing = true;

    this._ensureBus(ctx, dest);
    this._rebuildLayers(ctx, track);

    const fadeIn = opts.fadeIn ?? 0.6;
    if (this._bus) {
      const now = ctx.currentTime;
      this._bus.gain.cancelScheduledValues(now);
      this._bus.gain.setValueAtTime(0.0001, now);
      this._bus.gain.exponentialRampToValueAtTime(1, now + Math.max(0.05, fadeIn));
    }

    this.nextStepTime = ctx.currentTime + 0.04;
    this._scheduleLoop();
  }

  /**
   * @param {{ fadeOut?: number }} [opts]
   */
  stop(opts = {}) {
    const ctx = this._getCtx();
    const fadeOut = opts.fadeOut ?? 0.4;

    this.playing = false;
    this.paused = false;
    if (this._timer != null) {
      clearTimeout(this._timer);
      this._timer = null;
    }

    if (this._bus && ctx) {
      const now = ctx.currentTime;
      this._bus.gain.cancelScheduledValues(now);
      const cur = Math.max(0.0001, this._bus.gain.value);
      this._bus.gain.setValueAtTime(cur, now);
      if (fadeOut <= 0) {
        this._bus.gain.setValueAtTime(0.0001, now);
      } else {
        this._bus.gain.exponentialRampToValueAtTime(0.0001, now + fadeOut);
      }
    }

    this.track = null;
    this.currentStep = 0;
  }

  pause() {
    if (!this.playing || this.paused) return;
    const ctx = this._getCtx();
    if (!ctx) return;
    this.paused = true;
    this._pauseStartedAt = ctx.currentTime;
    if (this._timer != null) {
      clearTimeout(this._timer);
      this._timer = null;
    }
    if (this._bus) {
      const now = ctx.currentTime;
      this._bus.gain.cancelScheduledValues(now);
      const cur = Math.max(0.0001, this._bus.gain.value);
      this._bus.gain.setValueAtTime(cur, now);
      this._bus.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    }
  }

  resume() {
    if (!this.playing || !this.paused || !this.track) return;
    const ctx = this._getCtx();
    if (!ctx) return;
    this.paused = false;
    // Shift schedule timeline so the next step lands shortly after now
    const pausedFor = ctx.currentTime - this._pauseStartedAt;
    this.nextStepTime = ctx.currentTime + 0.05;
    // pausedFor unused for step index — we keep currentStep (mid-loop resume)
    void pausedFor;

    if (this._bus) {
      const now = ctx.currentTime;
      this._bus.gain.cancelScheduledValues(now);
      this._bus.gain.setValueAtTime(0.0001, now);
      this._bus.gain.exponentialRampToValueAtTime(1, now + 0.12);
    }
    this._scheduleLoop();
  }

  /**
   * @returns {string | null}
   */
  get currentTrackId() {
    return this.track?.id ?? null;
  }

  dispose() {
    this.stop({ fadeOut: 0 });
    this._layerGains.clear();
    this._bus = null;
  }

  /**
   * @param {AudioContext} ctx
   * @param {AudioNode} dest
   */
  _ensureBus(ctx, dest) {
    if (this._bus) return;
    this._bus = ctx.createGain();
    this._bus.gain.value = 1;
    this._bus.connect(dest);
  }

  /**
   * @param {AudioContext} ctx
   * @param {MusicTrack} track
   */
  _rebuildLayers(ctx, track) {
    // Disconnect old layer gains
    for (const g of this._layerGains.values()) {
      try {
        g.disconnect();
      } catch {
        /* ignore */
      }
    }
    this._layerGains.clear();
    if (!this._bus) return;

    for (const layer of track.layers) {
      const g = ctx.createGain();
      g.gain.value = layer.gain ?? 1;
      g.connect(this._bus);
      this._layerGains.set(layer.id, g);
    }
  }

  _scheduleLoop() {
    if (!this.playing || this.paused) return;
    this._timer = setTimeout(() => {
      this._tick();
      this._scheduleLoop();
    }, TICK_MS);
  }

  _tick() {
    if (!this.playing || this.paused || !this.track) return;
    const ctx = this._getCtx();
    if (!ctx) return;

    const track = this.track;
    const stepsPerBar = track.stepsPerBar ?? 16;
    const bars = track.bars ?? 8;
    const totalSteps = stepsPerBar * bars;
    const stepDur = 60 / track.bpm / (stepsPerBar / 4); // quarter-note beat base

    const horizon = ctx.currentTime + LOOKAHEAD_S;
    while (this.nextStepTime < horizon) {
      this._scheduleStep(track, this.currentStep, this.nextStepTime, stepDur);
      this.currentStep = (this.currentStep + 1) % totalSteps;
      this.nextStepTime += stepDur;
    }
  }

  /**
   * @param {MusicTrack} track
   * @param {number} step
   * @param {number} when
   * @param {number} stepDur
   */
  _scheduleStep(track, step, when, stepDur) {
    const ctx = this._getCtx();
    if (!ctx || !this._bus) return;

    for (const layer of track.layers) {
      const cell = layer.pattern[step];
      const events = expandEvent(cell);
      if (!events.length) continue;

      const playFn = INSTRUMENTS[layer.instrument];
      if (!playFn) continue;

      const layerGain = this._layerGains.get(layer.id) ?? this._bus;
      for (const ev of events) {
        playFn(ctx, layerGain, {
          when,
          midi: ev.midi,
          duration: ev.steps * stepDur * 0.95,
          velocity: ev.velocity,
          gain: 1,
        });
      }
    }
  }
}
