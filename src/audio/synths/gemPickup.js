/**
 * Procedural gem pickup SFX — bright crystal chime with sparkle.
 *
 * Distinct from meat (gulp + ding): pure high glass/crystal tones,
 * a quick ascending major arpeggio, short metallic shimmer.
 *
 * `value` (1 = base gem):
 *   larger multi-gems → slightly louder / fuller chord, same pitch family
 *
 * Layers:
 *   A. Soft crystal “tap” body (brief mid ping)
 *   B. Ascending major arpeggio (root → 3rd → 5th)
 *   C. Airy sparkle partials + tiny room for glassy sustain
 */

import {
  lerp,
  randomDetune,
  normalizeScale,
  powerBlend,
} from './util.js';

/**
 * @param {AudioContext} ctx
 * @param {AudioNode} destination
 * @param {{
 *   when?: number,
 *   volume?: number,
 *   value?: number,
 * }} [opts]
 */
export function playGemPickup(ctx, destination, opts = {}) {
  const t0 = opts.when ?? ctx.currentTime;
  // value 1 = typical base gem; scale gently for multi-gem drops
  const value = normalizeScale(opts.value ?? 1, 0.5, 3.5);
  const blend = powerBlend(value);
  const volume = (opts.volume ?? 0.22) * lerp(0.88, 1.28, blend);
  const detune = randomDetune(0.04);

  const master = ctx.createGain();
  master.gain.value = volume;
  master.connect(destination);

  // Bright fixed-family pitch (around E6 / ~1319 Hz) — crystal, not meat ding
  const root = 1318.5 * detune;
  const third = root * 1.26; // major 3rd-ish (just-ish sparkle)
  const fifth = root * 1.498;
  const octave = root * 2.0;

  // Short glassy room
  const delay = ctx.createDelay(0.2);
  delay.delayTime.value = 0.042;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.26;
  const delayFilter = ctx.createBiquadFilter();
  delayFilter.type = 'highshelf';
  delayFilter.frequency.value = 3200;
  delayFilter.gain.value = -3;
  const delayGain = ctx.createGain();
  delayGain.gain.value = 0.32;

  delay.connect(delayFilter);
  delayFilter.connect(feedback);
  feedback.connect(delay);
  delayFilter.connect(delayGain);
  delayGain.connect(master);

  // --- A: Soft crystal tap (body) ---
  {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(root * 0.5, t0);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2400;
    lp.Q.value = 0.8;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(lerp(0.16, 0.24, blend), t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.07);

    osc.connect(lp);
    lp.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + 0.09);
  }

  // --- B: Ascending major arpeggio (the chime) ---
  const notes = [
    { f: root, delay: 0.0, peak: 0.3, dur: 0.38 },
    { f: third, delay: 0.038, peak: 0.24, dur: 0.36 },
    { f: fifth, delay: 0.072, peak: 0.2, dur: 0.4 },
  ];

  for (const n of notes) {
    const tNote = t0 + n.delay;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(n.f, tNote);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, tNote);
    g.gain.exponentialRampToValueAtTime(n.peak, tNote + 0.004);
    g.gain.exponentialRampToValueAtTime(n.peak * 0.35, tNote + 0.07);
    g.gain.exponentialRampToValueAtTime(0.0001, tNote + n.dur);

    osc.connect(g);
    g.connect(master);
    g.connect(delay);
    osc.start(tNote);
    osc.stop(tNote + n.dur + 0.02);
  }

  // --- C: Sparkle partials (octave + high fifth shimmer) ---
  const sparkles = [
    { f: octave, delay: 0.02, peak: 0.1, dur: 0.28 },
    { f: fifth * 2, delay: 0.055, peak: 0.055, dur: 0.24 },
    { f: third * 2, delay: 0.09, peak: 0.04, dur: 0.22 },
  ];

  for (const s of sparkles) {
    const tS = t0 + s.delay;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(s.f, tS);

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    hp.Q.value = 0.7;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, tS);
    g.gain.exponentialRampToValueAtTime(s.peak * lerp(0.9, 1.15, blend), tS + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, tS + s.dur);

    osc.connect(hp);
    hp.connect(g);
    g.connect(master);
    g.connect(delay);
    osc.start(tS);
    osc.stop(tS + s.dur + 0.02);
  }

  // Kill delay feedback after the ring so it stays a clean chime
  const ringEnd = t0 + 0.42;
  feedback.gain.setValueAtTime(0.26, t0 + 0.14);
  feedback.gain.exponentialRampToValueAtTime(0.0001, ringEnd + 0.1);
}
