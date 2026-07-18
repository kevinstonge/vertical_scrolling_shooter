/**
 * Procedural impact SFX when a projectile (or body) hits an enemy.
 *
 * Weapon power drives mass of the hit:
 *   low power  — thin, higher, short “tick”
 *   high power — deeper thud, more noise/crack, slightly longer
 *
 * Weapon type tweaks color:
 *   fireball — warm mid crackle
 *   body     — soft flesh/bump thump (always weak flavor)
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
export function playHit(ctx, destination, opts = {}) {
  const t0 = opts.when ?? ctx.currentTime;
  const weapon = opts.weapon === 'body' ? 'body' : 'fireball';
  const power = normalizeScale(opts.power ?? 1);
  const blend = powerBlend(weapon === 'body' ? Math.min(power, 0.45) : power);
  const volume = (opts.volume ?? 0.16) * lerp(0.75, 1.4, blend);
  const detune = randomDetune(0.05);

  const master = ctx.createGain();
  master.gain.value = volume;
  master.connect(destination);

  if (weapon === 'body') {
    playBodyHit(ctx, master, t0, detune, blend);
  } else {
    playFireHit(ctx, master, t0, detune, blend);
  }
}

/**
 * Fire impact: quick noise slap + short low tone.
 * @param {AudioContext} ctx
 * @param {AudioNode} dest
 * @param {number} t0
 * @param {number} detune
 * @param {number} blend
 */
function playFireHit(ctx, dest, t0, detune, blend) {
  const noiseDur = lerp(0.035, 0.065, blend);
  const toneDur = lerp(0.05, 0.09, blend);

  // Noise slap (fire crack on impact)
  {
    const src = ctx.createBufferSource();
    src.buffer = makeNoiseBuffer(ctx, noiseDur);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = lerp(1.2, 0.7, blend);
    const f0 = lerp(2200, 1200, blend) * detune;
    const f1 = lerp(900, 400, blend) * detune;
    bp.frequency.setValueAtTime(f0, t0);
    bp.frequency.exponentialRampToValueAtTime(f1, t0 + noiseDur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(lerp(0.45, 0.7, blend), t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + noiseDur);

    src.connect(bp);
    bp.connect(g);
    g.connect(dest);
    src.start(t0);
    src.stop(t0 + noiseDur + 0.01);
  }

  // Body thud (sine/triangle, pitch drops with power)
  {
    const osc = ctx.createOscillator();
    osc.type = blend > 0.55 ? 'triangle' : 'sine';
    const fStart = lerp(280, 160, blend) * detune;
    const fEnd = lerp(140, 70, blend) * detune;
    osc.frequency.setValueAtTime(fStart, t0);
    osc.frequency.exponentialRampToValueAtTime(fEnd, t0 + toneDur);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = lerp(1200, 800, blend);
    lp.Q.value = 0.8;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(lerp(0.28, 0.42, blend), t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + toneDur);

    osc.connect(lp);
    lp.connect(g);
    g.connect(dest);
    osc.start(t0);
    osc.stop(t0 + toneDur + 0.02);
  }
}

/**
 * Body-check: soft muted bump, always subtle.
 * @param {AudioContext} ctx
 * @param {AudioNode} dest
 * @param {number} t0
 * @param {number} detune
 * @param {number} blend
 */
function playBodyHit(ctx, dest, t0, detune, blend) {
  const dur = lerp(0.05, 0.07, blend);

  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(120 * detune, t0);
  osc.frequency.exponentialRampToValueAtTime(55 * detune, t0 + dur);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.35, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  // Tiny noise grit
  const src = ctx.createBufferSource();
  src.buffer = makeNoiseBuffer(ctx, 0.025);
  const bp = ctx.createBiquadFilter();
  bp.type = 'lowpass';
  bp.frequency.value = 600;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.0001, t0);
  ng.gain.exponentialRampToValueAtTime(0.15, t0 + 0.003);
  ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.025);

  osc.connect(g);
  g.connect(dest);
  src.connect(bp);
  bp.connect(ng);
  ng.connect(dest);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
  src.start(t0);
  src.stop(t0 + 0.04);
}
