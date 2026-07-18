/**
 * Shared pitch helpers for procedural music.
 */

/** @type {Readonly<Record<string, number>>} */
export const NOTE = Object.freeze({
  C2: 36, D2: 38, E2: 40, F2: 41, Fs2: 42, G2: 43, A2: 45, B2: 47,
  C3: 48, D3: 50, E3: 52, F3: 53, Fs3: 54, G3: 55, A3: 57, B3: 59,
  C4: 60, D4: 62, E4: 64, F4: 65, Fs4: 66, G4: 67, A4: 69, B4: 71,
  C5: 72, D5: 74, E5: 76, F5: 77, Fs5: 78, G5: 79, A5: 81, B5: 83,
  C6: 84, D6: 86, E6: 88, G6: 91, A6: 93,
});

/**
 * MIDI note number → frequency (Hz). A4 = 440.
 * @param {number} midi
 */
export function midiToFreq(midi) {
  return 440 * 2 ** ((midi - 69) / 12);
}

/**
 * Compact pattern entry:
 *   null | 0           → rest
 *   number             → MIDI note, 1 step, default velocity
 *   { n, d?, v? }      → note, duration in steps, velocity 0..1
 *   number[]           → chord (each note 1 step) — pad use
 *   { n: number[], d?, v? } → chord with duration/velocity
 *
 * @typedef {null | 0 | number | number[] | { n: number | number[], d?: number, v?: number }} PatternEvent
 */

/**
 * Normalize a pattern cell into a list of note events.
 * @param {import('./notes.js').PatternEvent | undefined} cell
 * @returns {{ midi: number, steps: number, velocity: number }[]}
 */
export function expandEvent(cell) {
  if (cell == null || cell === 0) return [];
  if (typeof cell === 'number') {
    return [{ midi: cell, steps: 1, velocity: 0.85 }];
  }
  if (Array.isArray(cell)) {
    return cell.map((midi) => ({ midi, steps: 1, velocity: 0.7 }));
  }
  if (typeof cell === 'object' && cell.n != null) {
    const steps = Math.max(1, cell.d ?? 1);
    const velocity = cell.v ?? 0.85;
    if (Array.isArray(cell.n)) {
      return cell.n.map((midi) => ({ midi, steps, velocity }));
    }
    return [{ midi: cell.n, steps, velocity }];
  }
  return [];
}
