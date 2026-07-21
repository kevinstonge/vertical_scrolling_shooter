/**
 * Boss laser pew/zap SFX — short sci-fi zap with a pew body.
 *
 * Layers:
 *   A. Zap crack  — sharp high noise + square bite
 *   B. Pew body   — filtered saw/square pitch drop
 *   C. Electric hiss — brief mid-high sizzle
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
 *   power?: number,
 * }} [opts]
 */
export function playBossLaser(ctx, destination, opts = {}) {
  const t0 = opts.when ?? ctx.currentTime;
  const power = normalizeScale(opts.power ?? 1);
  const blend = powerBlend(power);
  const volume = (opts.volume ?? 0.16) * lerp(0.9, 1.25, blend);
  const detune = randomDetune(0.07);

  const master = ctx.createGain();
  master.gain.value = volume;
  master.connect(destination);

  const zapDur = lerp(0.04, 0.055, blend);
  const pewDur = lerp(0.09, 0.13, blend);
  const hissDur = lerp(0.06, 0.09, blend);

  // --- A: Zap crack (noise + square bite) ---
  {
    const src = ctx.createBufferSource();
    src.buffer = makeNoiseBuffer(ctx, zapDur);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = lerp(2.2, 1.4, blend);
    const f0 = lerp(4200, 3200, blend) * detune;
    const f1 = lerp(1400, 900, blend) * detune;
    bp.frequency.setValueAtTime(f0, t0);
    bp.frequency.exponentialRampToValueAtTime(f1, t0 + zapDur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(lerp(0.55, 0.75, blend), t0 + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + zapDur);

    src.connect(bp);
    bp.connect(g);
    g.connect(master);
    src.start(t0);
    src.stop(t0 + zapDur + 0.01);
  }

  {
    const osc = ctx.createOscillator();
    osc.type = 'square';
    const fStart = lerp(1400, 980, blend) * detune;
    const fEnd = lerp(380, 240, blend) * detune;
    osc.frequency.setValueAtTime(fStart, t0);
    osc.frequency.exponentialRampToValueAtTime(fEnd, t0 + zapDur * 1.1);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.8;
    bp.frequency.setValueAtTime(fStart, t0);
    bp.frequency.exponentialRampToValueAtTime(fEnd * 1.2, t0 + zapDur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(lerp(0.18, 0.28, blend), t0 + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + zapDur * 1.15);

    osc.connect(bp);
    bp.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + zapDur + 0.03);
  }

  // --- B: Pew body (softer saw drop) ---
  {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const fStart = lerp(720, 520, blend) * detune;
    const fEnd = lerp(180, 120, blend) * detune;
    osc.frequency.setValueAtTime(fStart, t0);
    osc.frequency.exponentialRampToValueAtTime(fEnd, t0 + pewDur);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(lerp(2600, 3200, blend) * detune, t0);
    lp.frequency.exponentialRampToValueAtTime(
      lerp(500, 320, blend) * detune,
      t0 + pewDur,
    );
    lp.Q.value = 0.9;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(lerp(0.22, 0.32, blend), t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + pewDur);

    osc.connect(lp);
    lp.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + pewDur + 0.02);
  }

  // --- C: Electric hiss ---
  {
    const src = ctx.createBufferSource();
    src.buffer = makeNoiseBuffer(ctx, hissDur);

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = lerp(1800, 1400, blend) * detune;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.7;
    bp.frequency.setValueAtTime(lerp(2800, 2200, blend) * detune, t0);
    bp.frequency.exponentialRampToValueAtTime(
      lerp(900, 600, blend) * detune,
      t0 + hissDur,
    );

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(lerp(0.12, 0.2, blend), t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + hissDur);

    src.connect(hp);
    hp.connect(bp);
    bp.connect(g);
    g.connect(master);
    src.start(t0);
    src.stop(t0 + hissDur + 0.01);
  }
}
