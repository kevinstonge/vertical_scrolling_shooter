/**
 * Compact numeric display for HUD / overlays.
 * At most 3 significant figures, with k / m / b / t multipliers.
 *
 * Examples: 5 · 50 · 500 · 5.2k · 50.3k · 500k · 5.2m · 50.3m · 500m · 5.2b
 *
 * @param {number} value
 * @returns {string}
 */
export function formatCompact(value) {
  let n = Number(value);
  if (!Number.isFinite(n)) n = 0;
  const neg = n < 0;
  n = Math.abs(n);

  if (n < 1000) {
    return (neg ? '-' : '') + String(Math.round(n));
  }

  /** @type {{ thr: number, s: string }[]} */
  const tiers = [
    { thr: 1e12, s: 't' },
    { thr: 1e9, s: 'b' },
    { thr: 1e6, s: 'm' },
    { thr: 1e3, s: 'k' },
  ];

  for (let i = 0; i < tiers.length; i++) {
    const { thr, s } = tiers[i];
    if (n < thr) continue;

    let scaled = n / thr;
    let text = formatSig3(scaled);

    // Rounding can push 999.5k → 1000k; promote to next tier
    if (text === '1000') {
      const next = tiers[i - 1];
      if (next) {
        return (neg ? '-' : '') + '1' + next.s;
      }
      // Above t: fall through as 1000t
    }

    return (neg ? '-' : '') + text + s;
  }

  return (neg ? '-' : '') + String(Math.round(n));
}

/**
 * Format a positive scaled magnitude with ≤3 significant figures
 * (no scientific notation, trailing zeros trimmed).
 * @param {number} scaled
 * @returns {string}
 */
function formatSig3(scaled) {
  let decimals;
  if (scaled >= 100) decimals = 0;
  else if (scaled >= 10) decimals = 1;
  else decimals = 2;

  let text = scaled.toFixed(decimals);
  // toFixed can yield "1000.0" / "1000" from 999.6
  if (Number(text) >= 1000) return '1000';

  if (decimals > 0) {
    text = text.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
  }
  return text;
}
