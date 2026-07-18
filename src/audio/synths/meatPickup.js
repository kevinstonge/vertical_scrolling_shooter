/**
 * Procedural meat pickup SFX — rewarding gulp + raindrop lift + ding.
 *
 * `size` (1.0 = baseHeal piece):
 *   small — higher/shorter gulp+drop; quieter ding
 *   large — lower/longer gulp+drop; louder ding
 *   Ding pitch is fixed — only ding volume tracks size.
 *
 * Layers:
 *   A. Wet gulp thump  — soft low body (swallow)
 *   B. Raindrop bloop  — sine that dips then rises (classic drop chirp)
 *   C. Ding            — high fixed-pitch sine stack, tight attack + short reverb
 */

import {
  makeNoiseBuffer,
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
 *   size?: number,
 *   amount?: number,
 * }} [opts]
 */
export function playMeatPickup(ctx, destination, opts = {}) {
  const t0 = opts.when ?? ctx.currentTime;
  // size 1 = typical baseHeal piece; amount can help if size omitted
  let size = opts.size;
  if (size == null && opts.amount != null) {
    size = opts.amount / 4; // fallback: baseHeal default
  }
  size = normalizeScale(size ?? 1, 0.35, 2.2);
  const blend = powerBlend(size);
  const volume = (opts.volume ?? 0.2) * lerp(0.82, 1.35, blend);
  const detune = randomDetune(0.05);

  const master = ctx.createGain();
  master.gain.value = volume;
  master.connect(destination);

  // Larger pieces: lower, longer gulp/drop body
  const gulpDur = lerp(0.055, 0.09, blend);
  const dropDur = lerp(0.1, 0.16, blend);
  // Chime pitch is fixed; only volume scales with size
  const chimeVol = lerp(0.75, 1.2, blend);

  // --- A: Wet gulp (soft low swallow) ---
  {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    // Soft “gulp” — starts mid-low, dips a touch (throat)
    const f0 = lerp(220, 150, blend) * detune;
    const f1 = lerp(140, 90, blend) * detune;
    osc.frequency.setValueAtTime(f0, t0);
    osc.frequency.exponentialRampToValueAtTime(f1, t0 + gulpDur * 0.55);
    osc.frequency.exponentialRampToValueAtTime(
      f1 * 1.08,
      t0 + gulpDur,
    );

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = lerp(900, 620, blend);
    lp.Q.value = 0.9;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(lerp(0.38, 0.52, blend), t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + gulpDur);

    osc.connect(lp);
    lp.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + gulpDur + 0.02);
  }

  // Tiny wet click (noise) for flesh texture
  {
    const src = ctx.createBufferSource();
    src.buffer = makeNoiseBuffer(ctx, 0.04);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = lerp(1400, 900, blend) * detune;
    bp.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(lerp(0.12, 0.2, blend), t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.035);
    src.connect(bp);
    bp.connect(g);
    g.connect(master);
    src.start(t0);
    src.stop(t0 + 0.05);
  }

  // --- B: Raindrop bloop (rising pitch tail — the “reward”) ---
  {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    // Classic drop: soft start → dip → rise (blip!)
    const fDip = lerp(520, 340, blend) * detune;
    const fRise = lerp(980, 720, blend) * detune;
    const fStart = fDip * 1.15;
    const tDrop = t0 + 0.018;
    osc.frequency.setValueAtTime(fStart, tDrop);
    osc.frequency.exponentialRampToValueAtTime(fDip, tDrop + dropDur * 0.28);
    osc.frequency.exponentialRampToValueAtTime(fRise, tDrop + dropDur);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = lerp(3.5, 2.2, blend);
    bp.frequency.setValueAtTime(fStart, tDrop);
    bp.frequency.exponentialRampToValueAtTime(fRise, tDrop + dropDur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, tDrop);
    g.gain.exponentialRampToValueAtTime(lerp(0.28, 0.4, blend), tDrop + 0.01);
    // Sustain a hair through the rise, then fade
    g.gain.exponentialRampToValueAtTime(
      lerp(0.18, 0.28, blend),
      tDrop + dropDur * 0.55,
    );
    g.gain.exponentialRampToValueAtTime(0.0001, tDrop + dropDur);

    osc.connect(bp);
    bp.connect(g);
    g.connect(master);
    osc.start(tDrop);
    osc.stop(tDrop + dropDur + 0.02);
  }

  // Soft second partial on the rise (more “drop in water”)
  {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const tDrop = t0 + 0.028;
    const f0 = lerp(780, 520, blend) * detune;
    const f1 = lerp(1240, 900, blend) * detune;
    osc.frequency.setValueAtTime(f0, tDrop);
    osc.frequency.exponentialRampToValueAtTime(f1, tDrop + dropDur * 0.9);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, tDrop);
    g.gain.exponentialRampToValueAtTime(lerp(0.1, 0.16, blend), tDrop + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, tDrop + dropDur * 0.9);

    osc.connect(g);
    g.connect(master);
    osc.start(tDrop);
    osc.stop(tDrop + dropDur + 0.02);
  }

  // --- C: Satisfying ding (fixed pitch; size only changes volume) ---
  playDing(ctx, master, t0 + 0.045, detune, chimeVol);
}

/**
 * Clean high ding — fixed pitch, pure sine stack, short bright reverb.
 * Size scaling is volume-only via `chimeVol` (pitch stays the same).
 *
 * @param {AudioContext} ctx
 * @param {AudioNode} dest
 * @param {number} t0
 * @param {number} detune light random pitch for variety (~±5%)
 * @param {number} chimeVol relative loudness from powerup size
 */
function playDing(ctx, dest, t0, detune, chimeVol) {
  const chimeDur = 0.32;
  // Fixed bright ding pitch (C7 / ~2093 Hz area) — higher than before
  const fund = 2093 * detune;
  const fifth = fund * 1.498; // perfect 5th partial sparkle
  const octave = fund * 2.0;

  const wet = ctx.createGain();
  wet.gain.value = chimeVol;

  // Short bright “room” — fixed, not size-dependent
  const delay = ctx.createDelay(0.15);
  delay.delayTime.value = 0.038;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.22;
  const delayFilter = ctx.createBiquadFilter();
  delayFilter.type = 'highshelf';
  delayFilter.frequency.value = 2500;
  delayFilter.gain.value = -4;
  const delayGain = ctx.createGain();
  delayGain.gain.value = 0.28;

  wet.connect(dest);
  wet.connect(delay);
  delay.connect(delayFilter);
  delayFilter.connect(feedback);
  feedback.connect(delay);
  delayFilter.connect(delayGain);
  delayGain.connect(dest);

  // Partial stack: fundamental carries the ding; 5th + octave = sparkle, not clang
  const partials = [
    { f: fund, peak: 0.34, attack: 0.003 },
    { f: fifth, peak: 0.11, attack: 0.004 },
    { f: octave, peak: 0.07, attack: 0.005 },
  ];

  for (const n of partials) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    // Steady pitch — a real ding doesn’t swoop
    osc.frequency.setValueAtTime(n.f, t0);

    const g = ctx.createGain();
    // Tight attack, smooth exponential decay (bell / UI ding envelope)
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(n.peak, t0 + n.attack);
    g.gain.exponentialRampToValueAtTime(n.peak * 0.22, t0 + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + chimeDur);

    osc.connect(g);
    g.connect(wet);
    osc.start(t0);
    osc.stop(t0 + chimeDur + 0.02);
  }

  // Kill delay feedback after the ring so it stays a clean ding, not a wash
  feedback.gain.setValueAtTime(0.22, t0 + 0.12);
  feedback.gain.exponentialRampToValueAtTime(0.0001, t0 + chimeDur + 0.08);
}
