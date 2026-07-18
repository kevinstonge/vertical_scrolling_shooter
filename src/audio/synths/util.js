/**
 * Shared helpers for procedural SFX.
 */

/**
 * @param {AudioContext} ctx
 * @param {number} seconds
 * @returns {AudioBuffer}
 */
export function makeNoiseBuffer(ctx, seconds) {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

/**
 * @param {number} v
 * @param {number} lo
 * @param {number} hi
 */
export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * @param {number} a
 * @param {number} b
 * @param {number} t
 */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Random pitch multiplier around 1.
 * @param {number} [amount=0.06]
 */
export function randomDetune(amount = 0.06) {
  return 1 - amount + Math.random() * amount * 2;
}

/**
 * Soft-clamp relative power/strength so extreme upgrades stay musical.
 * 1.0 = reference (basic fireball / basic bat).
 * @param {number} [v=1]
 * @param {number} [lo=0.25]
 * @param {number} [hi=2.5]
 */
export function normalizeScale(v = 1, lo = 0.25, hi = 2.5) {
  return clamp(Number.isFinite(v) ? v : 1, lo, hi);
}

/**
 * Map power (1 = basic) → 0..1 blend for synth shapes.
 * At power 0.25 → ~0, at 1 → ~0.45, at 2.5 → ~1.
 * @param {number} power
 */
export function powerBlend(power) {
  const p = normalizeScale(power);
  // log-ish feel so mid upgrades matter more than the last 2×
  return clamp(Math.log2(p + 1) / Math.log2(3.5), 0, 1);
}
