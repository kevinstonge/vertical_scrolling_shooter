/**
 * Lightweight instrument voices for looped BGM.
 * Each note is a self-contained graph (safe to stack / overlap).
 */

import { midiToFreq } from './notes.js';

/**
 * @typedef {{
 *   when: number,
 *   midi: number,
 *   duration: number,
 *   velocity?: number,
 *   gain?: number,
 * }} NoteOpts
 */

/**
 * Upbeat synth bass — filtered square with a soft pluck envelope.
 * Root-y and punchy without eating the mix.
 * @param {AudioContext} ctx
 * @param {AudioNode} dest
 * @param {NoteOpts} opts
 */
export function playBass(ctx, dest, opts) {
  const t0 = opts.when;
  const dur = Math.max(0.05, opts.duration);
  const vel = opts.velocity ?? 0.85;
  const peak = (opts.gain ?? 0.22) * vel;
  const freq = midiToFreq(opts.midi);

  const osc = ctx.createOscillator();
  osc.type = 'square';
  osc.frequency.setValueAtTime(freq, t0);
  // Tiny pitch dip for pluck character
  osc.frequency.exponentialRampToValueAtTime(freq * 0.97, t0 + 0.04);

  const sub = ctx.createOscillator();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(freq * 0.5, t0);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(520, t0);
  lp.frequency.exponentialRampToValueAtTime(180, t0 + Math.min(dur, 0.18));
  lp.Q.value = 1.1;

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(peak * 0.55, t0 + 0.06);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 0.92);

  const subG = ctx.createGain();
  subG.gain.setValueAtTime(0.0001, t0);
  subG.gain.exponentialRampToValueAtTime(peak * 0.35, t0 + 0.02);
  subG.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 0.85);

  osc.connect(lp);
  lp.connect(g);
  g.connect(dest);
  sub.connect(subG);
  subG.connect(dest);

  osc.start(t0);
  sub.start(t0);
  osc.stop(t0 + dur + 0.05);
  sub.stop(t0 + dur + 0.05);
}

/**
 * Airy pad — detuned sine stack + slow attack, soft low-pass.
 * @param {AudioContext} ctx
 * @param {AudioNode} dest
 * @param {NoteOpts} opts
 */
export function playPad(ctx, dest, opts) {
  const t0 = opts.when;
  const dur = Math.max(0.2, opts.duration);
  const vel = opts.velocity ?? 0.7;
  const peak = (opts.gain ?? 0.08) * vel;
  const freq = midiToFreq(opts.midi);
  const attack = Math.min(0.45, dur * 0.22);
  const release = Math.min(0.7, dur * 0.35);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + attack);
  g.gain.setValueAtTime(peak * 0.92, t0 + Math.max(attack, dur - release));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(1400, t0);
  lp.frequency.linearRampToValueAtTime(900, t0 + dur);
  lp.Q.value = 0.4;

  g.connect(lp);
  lp.connect(dest);

  // Three gently detuned partials for width
  const ratios = [1, 1.003, 0.997];
  const types = /** @type {OscillatorType[]} */ (['sine', 'triangle', 'sine']);
  for (let i = 0; i < ratios.length; i++) {
    const osc = ctx.createOscillator();
    osc.type = types[i];
    osc.frequency.setValueAtTime(freq * ratios[i], t0);
    const og = ctx.createGain();
    og.gain.value = i === 0 ? 0.55 : 0.28;
    osc.connect(og);
    og.connect(g);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }
}

/**
 * Pleasant open lead — soft triangle + sine shimmer.
 * @param {AudioContext} ctx
 * @param {AudioNode} dest
 * @param {NoteOpts} opts
 */
export function playLead(ctx, dest, opts) {
  const t0 = opts.when;
  const dur = Math.max(0.06, opts.duration);
  const vel = opts.velocity ?? 0.85;
  const peak = (opts.gain ?? 0.11) * vel;
  const freq = midiToFreq(opts.midi);

  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, t0);

  const shimmer = ctx.createOscillator();
  shimmer.type = 'sine';
  shimmer.frequency.setValueAtTime(freq * 2.005, t0);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(3200, t0);
  lp.frequency.exponentialRampToValueAtTime(1600, t0 + Math.min(dur, 0.25));
  lp.Q.value = 0.6;

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(peak * 0.7, t0 + dur * 0.45);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  const shG = ctx.createGain();
  shG.gain.setValueAtTime(0.0001, t0);
  shG.gain.exponentialRampToValueAtTime(peak * 0.18, t0 + 0.03);
  shG.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 0.9);

  osc.connect(lp);
  lp.connect(g);
  g.connect(dest);
  shimmer.connect(shG);
  shG.connect(dest);

  osc.start(t0);
  shimmer.start(t0);
  osc.stop(t0 + dur + 0.05);
  shimmer.stop(t0 + dur + 0.05);

  // Soft echo for air (one slapback)
  if (dur >= 0.08) {
    const delay = 0.14;
    const echo = ctx.createOscillator();
    echo.type = 'sine';
    echo.frequency.setValueAtTime(freq, t0 + delay);
    const eg = ctx.createGain();
    eg.gain.setValueAtTime(0.0001, t0 + delay);
    eg.gain.exponentialRampToValueAtTime(peak * 0.22, t0 + delay + 0.02);
    eg.gain.exponentialRampToValueAtTime(0.0001, t0 + delay + dur * 0.7);
    echo.connect(eg);
    eg.connect(dest);
    echo.start(t0 + delay);
    echo.stop(t0 + delay + dur + 0.05);
  }
}

/**
 * Gentle high sparkle — sparse pentatonic plucks for fantasy lift.
 * @param {AudioContext} ctx
 * @param {AudioNode} dest
 * @param {NoteOpts} opts
 */
export function playSparkle(ctx, dest, opts) {
  const t0 = opts.when;
  const dur = Math.max(0.08, opts.duration);
  const vel = opts.velocity ?? 0.7;
  const peak = (opts.gain ?? 0.05) * vel;
  const freq = midiToFreq(opts.midi);

  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, t0);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 600;

  osc.connect(hp);
  hp.connect(g);
  g.connect(dest);
  osc.start(t0);
  osc.stop(t0 + dur + 0.03);
}

/** @type {Record<string, (ctx: AudioContext, dest: AudioNode, opts: NoteOpts) => void>} */
export const INSTRUMENTS = {
  bass: playBass,
  pad: playPad,
  lead: playLead,
  sparkle: playSparkle,
};
