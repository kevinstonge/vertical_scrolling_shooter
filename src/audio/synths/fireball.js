/**
 * Procedural fireball emission SFX (Web Audio).
 *
 * Layers:
 *   A. Attack pop  — short band-passed noise click
 *   B. Pew body    — filtered sawtooth with pitch drop + low-pass sweep
 *   C. Fire hiss   — soft mid/high noise for ignition texture
 *
 * `power` (1.0 = basic fireball): higher → louder, deeper, longer, more crackle.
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
 *   weapon?: string,
 * }} [opts]
 */
export function playFireball(ctx, destination, opts = {}) {
  const t0 = opts.when ?? ctx.currentTime;
  const power = normalizeScale(opts.power ?? 1);
  const blend = powerBlend(power);
  // Base volume from SoundManager; scale gently with power
  const volume = (opts.volume ?? 0.14) * lerp(0.85, 1.35, blend);
  const detune = randomDetune(0.06);

  const master = ctx.createGain();
  master.gain.value = volume;
  master.connect(destination);

  // Higher power: slightly longer body, more noise, lower pitch, more open filter
  const bodyDur = lerp(0.11, 0.16, blend);
  const hissDur = lerp(0.07, 0.12, blend);
  const popDur = lerp(0.028, 0.04, blend);
  const fStart = lerp(340, 240, blend) * detune;
  const fEnd = lerp(145, 95, blend) * detune;
  const popHi = lerp(2000, 1600, blend) * detune;
  const popLo = lerp(700, 450, blend) * detune;
  const lpOpen = lerp(2000, 2800, blend) * detune;
  const lpClose = lerp(400, 280, blend) * detune;
  const noiseMix = lerp(0.5, 0.85, blend);
  const bodyMix = lerp(0.2, 0.28, blend);
  const hissMix = lerp(0.09, 0.16, blend);

  // --- A: Attack pop ---
  {
    const src = ctx.createBufferSource();
    src.buffer = makeNoiseBuffer(ctx, popDur);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = lerp(0.9, 0.7, blend);
    bp.frequency.setValueAtTime(popHi, t0);
    bp.frequency.exponentialRampToValueAtTime(popLo, t0 + popDur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(noiseMix, t0 + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + popDur);

    src.connect(bp);
    bp.connect(g);
    g.connect(master);
    src.start(t0);
    src.stop(t0 + popDur + 0.01);
  }

  // --- B: Pew body ---
  {
    const osc = ctx.createOscillator();
    // Stronger weapons lean square-ish (thicker); weak stay saw
    osc.type = blend > 0.7 ? 'square' : 'sawtooth';
    osc.frequency.setValueAtTime(fStart, t0);
    osc.frequency.exponentialRampToValueAtTime(fEnd, t0 + bodyDur);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = lerp(1.15, 0.9, blend);
    lp.frequency.setValueAtTime(lerp(850, 700, blend) * detune, t0);
    lp.frequency.exponentialRampToValueAtTime(lpOpen, t0 + 0.018);
    lp.frequency.exponentialRampToValueAtTime(lpClose, t0 + bodyDur + 0.01);

    const hs = ctx.createBiquadFilter();
    hs.type = 'highshelf';
    hs.frequency.value = 2500;
    hs.gain.value = lerp(-6, -3, blend);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(bodyMix, t0 + 0.007);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + bodyDur + 0.02);

    osc.connect(lp);
    lp.connect(hs);
    hs.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + bodyDur + 0.03);
  }

  // --- C: Fire hiss ---
  {
    const src = ctx.createBufferSource();
    src.buffer = makeNoiseBuffer(ctx, hissDur);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = lerp(2800, 1800, blend) * detune;
    bp.Q.value = 0.55;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(hissMix, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + hissDur);

    src.connect(bp);
    bp.connect(g);
    g.connect(master);
    src.start(t0);
    src.stop(t0 + hissDur + 0.01);
  }
}
