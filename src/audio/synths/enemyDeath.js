/**
 * Procedural enemy death / pop SFX.
 *
 * `strength` (1.0 = basic bat):
 *   weak  — short high squeak + light airy poof
 *   strong — lower pitch, longer decay, deeper thump + denser noise
 *
 * `type` can tint the squeak (bat = fluttery, future types later).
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
 *   strength?: number,
 *   type?: string,
 * }} [opts]
 */
export function playEnemyDeath(ctx, destination, opts = {}) {
  const t0 = opts.when ?? ctx.currentTime;
  const strength = normalizeScale(opts.strength ?? 1);
  const blend = powerBlend(strength);
  const type = opts.type || 'bat';
  const volume = (opts.volume ?? 0.18) * lerp(0.8, 1.45, blend);
  const detune = randomDetune(0.07);

  const master = ctx.createGain();
  master.gain.value = volume;
  master.connect(destination);

  // Pitch: weak = high chirp, strong = lower groan
  const squeakStart = lerp(980, 420, blend) * detune;
  const squeakEnd = lerp(520, 180, blend) * detune;
  const squeakDur = lerp(0.07, 0.14, blend);
  const poofDur = lerp(0.08, 0.18, blend);
  const thumpF = lerp(140, 70, blend) * detune;

  // Bat flutter: slight vibrato; other types stay clean
  const vibrato = type === 'bat' ? 1 : 0;

  // --- A: Death squeak / cry ---
  {
    const osc = ctx.createOscillator();
    // Weak: square chirp; strong: saw growl
    osc.type = blend < 0.4 ? 'square' : blend < 0.75 ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(squeakStart, t0);
    osc.frequency.exponentialRampToValueAtTime(squeakEnd, t0 + squeakDur);

    if (vibrato) {
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = lerp(18, 10, blend);
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = lerp(18, 8, blend) * detune;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      lfo.start(t0);
      lfo.stop(t0 + squeakDur + 0.02);
    }

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = lerp(2.5, 1.2, blend);
    bp.frequency.setValueAtTime(squeakStart * 0.9, t0);
    bp.frequency.exponentialRampToValueAtTime(squeakEnd * 0.85, t0 + squeakDur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(lerp(0.22, 0.32, blend), t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + squeakDur);

    osc.connect(bp);
    bp.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + squeakDur + 0.02);
  }

  // --- B: Airy poof (noise) ---
  {
    const src = ctx.createBufferSource();
    src.buffer = makeNoiseBuffer(ctx, poofDur);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.6;
    const n0 = lerp(2400, 900, blend) * detune;
    const n1 = lerp(900, 300, blend) * detune;
    bp.frequency.setValueAtTime(n0, t0);
    bp.frequency.exponentialRampToValueAtTime(n1, t0 + poofDur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(lerp(0.28, 0.48, blend), t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + poofDur);

    src.connect(bp);
    bp.connect(g);
    g.connect(master);
    src.start(t0);
    src.stop(t0 + poofDur + 0.01);
  }

  // --- C: Low thump (stronger enemies only, but always a whisper) ---
  {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(thumpF, t0);
    osc.frequency.exponentialRampToValueAtTime(thumpF * 0.55, t0 + lerp(0.06, 0.12, blend));

    const g = ctx.createGain();
    const thumpLevel = lerp(0.08, 0.35, blend);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(thumpLevel, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + lerp(0.07, 0.14, blend));

    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + 0.16);
  }
}
