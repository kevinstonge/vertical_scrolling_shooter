/**
 * Level 1 BGM — "Skyward Breeze"
 *
 * Light airy fantasy over open G major harmony.
 * Form: 8 bars @ 16th-note grid (128 steps), seamless loop.
 *
 * Progression (2 bars each): I – vi – IV – V
 *   G  → Em → C  → D
 *
 * Layers:
 *   bass    — upbeat filtered square groove (action pulse)
 *   pad     — long airy chord beds
 *   lead    — open pleasant melody (G-major pentatonic bias)
 *   sparkle — sparse high chimes for fantasy lift
 *
 * Later stages can reuse the same schema with different progressions/BPMs.
 */

import { NOTE as N } from '../notes.js';

const R = null; // rest

/**
 * Build an 8-bar pattern (128 sixteenths) from 8 bar-chunks of 16 steps.
 * @param {import('../notes.js').PatternEvent[][]} bars
 */
function fromBars(bars) {
  /** @type {import('../notes.js').PatternEvent[]} */
  const out = [];
  for (const bar of bars) {
    if (bar.length !== 16) {
      throw new Error(`Bar must have 16 steps, got ${bar.length}`);
    }
    out.push(...bar);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Bass — driving 8th/16th bounce on roots + fifths
// Pattern feel: 1 & 2 e & a | 3 & 4 e & a  with light syncopation
// ---------------------------------------------------------------------------
const bass = fromBars([
  // Bar 1 — G
  [N.G2, R, N.G2, R, N.G2, R, N.D3, R, N.G2, R, N.G2, N.G2, N.D3, R, N.B2, R],
  // Bar 2 — G (variation: walk to B then D)
  [N.G2, R, N.G2, R, N.G2, R, N.D3, N.D3, N.G2, R, N.B2, R, N.D3, R, N.G2, N.D3],
  // Bar 3 — Em
  [N.E2, R, N.E2, R, N.E2, R, N.B2, R, N.E2, R, N.E2, N.E2, N.B2, R, N.G2, R],
  // Bar 4 — Em
  [N.E2, R, N.E2, R, N.E2, R, N.B2, N.B2, N.E2, R, N.G2, R, N.B2, R, N.E2, N.B2],
  // Bar 5 — C
  [N.C3, R, N.C3, R, N.C3, R, N.G2, R, N.C3, R, N.C3, N.C3, N.G2, R, N.E2, R],
  // Bar 6 — C
  [N.C3, R, N.C3, R, N.C3, R, N.G2, N.G2, N.C3, R, N.E2, R, N.G2, R, N.C3, N.G2],
  // Bar 7 — D
  [N.D3, R, N.D3, R, N.D3, R, N.A2, R, N.D3, R, N.D3, N.D3, N.A2, R, N.Fs2, R],
  // Bar 8 — D (turnaround lift into G)
  [N.D3, R, N.D3, R, N.D3, R, N.A2, N.A2, N.D3, R, N.Fs2, R, N.A2, R, N.D3, N.A2],
]);

// ---------------------------------------------------------------------------
// Pad — whole-bar (and 2-bar) chord beds; open voicings
// ---------------------------------------------------------------------------
const pad = fromBars([
  // G major: G3 B3 D4 (open)
  [{ n: [N.G3, N.B3, N.D4], d: 32, v: 0.65 }, R, R, R, R, R, R, R, R, R, R, R, R, R, R, R],
  // hold through bar 2
  [R, R, R, R, R, R, R, R, R, R, R, R, R, R, R, R],
  // Em: E3 G3 B3
  [{ n: [N.E3, N.G3, N.B3], d: 32, v: 0.62 }, R, R, R, R, R, R, R, R, R, R, R, R, R, R, R],
  [R, R, R, R, R, R, R, R, R, R, R, R, R, R, R, R],
  // C: C3 E3 G3
  [{ n: [N.C3, N.E3, N.G3], d: 32, v: 0.64 }, R, R, R, R, R, R, R, R, R, R, R, R, R, R, R],
  [R, R, R, R, R, R, R, R, R, R, R, R, R, R, R, R],
  // D: D3 Fs3 A3
  [{ n: [N.D3, N.Fs3, N.A3], d: 32, v: 0.66 }, R, R, R, R, R, R, R, R, R, R, R, R, R, R, R],
  [R, R, R, R, R, R, R, R, R, R, R, R, R, R, R, R],
]);

// ---------------------------------------------------------------------------
// Lead — airy open melody. Mostly G major pentatonic (G A B D E),
// phrases land on chord tones; leaps of 3rds/5ths keep it open.
// ---------------------------------------------------------------------------
const lead = fromBars([
  // Bar 1 — over G: lift from D up to G then settle
  [
    { n: N.D5, d: 4, v: 0.8 }, R, R, R,
    { n: N.E5, d: 2, v: 0.75 }, R,
    { n: N.G5, d: 4, v: 0.85 }, R, R, R,
    { n: N.D5, d: 2, v: 0.7 }, R,
    { n: N.B4, d: 4, v: 0.75 }, R, R, R,
  ],
  // Bar 2 — answer: A–B–D with a small fall
  [
    { n: N.A4, d: 2, v: 0.7 }, R,
    { n: N.B4, d: 2, v: 0.75 }, R,
    { n: N.D5, d: 4, v: 0.8 }, R, R, R,
    { n: N.E5, d: 2, v: 0.72 }, R,
    { n: N.D5, d: 2, v: 0.7 }, R,
    { n: N.B4, d: 4, v: 0.68 }, R, R, R,
  ],
  // Bar 3 — over Em: darker color, same contour family
  [
    { n: N.E5, d: 4, v: 0.8 }, R, R, R,
    { n: N.B4, d: 2, v: 0.72 }, R,
    { n: N.G4, d: 4, v: 0.7 }, R, R, R,
    { n: N.A4, d: 2, v: 0.72 }, R,
    { n: N.B4, d: 4, v: 0.78 }, R, R, R,
  ],
  // Bar 4 — rise back toward D
  [
    { n: N.D5, d: 2, v: 0.78 }, R,
    { n: N.E5, d: 2, v: 0.8 }, R,
    { n: N.G5, d: 6, v: 0.82 }, R, R, R, R, R,
    { n: N.E5, d: 2, v: 0.7 }, R,
    { n: N.D5, d: 4, v: 0.72 }, R, R, R,
  ],
  // Bar 5 — over C: sunny IV color
  [
    { n: N.C5, d: 4, v: 0.8 }, R, R, R,
    { n: N.E5, d: 2, v: 0.75 }, R,
    { n: N.G5, d: 4, v: 0.85 }, R, R, R,
    { n: N.E5, d: 2, v: 0.72 }, R,
    { n: N.D5, d: 4, v: 0.75 }, R, R, R,
  ],
  // Bar 6 — gentle cascade
  [
    { n: N.C5, d: 2, v: 0.72 }, R,
    { n: N.D5, d: 2, v: 0.75 }, R,
    { n: N.E5, d: 4, v: 0.8 }, R, R, R,
    { n: N.G5, d: 2, v: 0.78 }, R,
    { n: N.E5, d: 2, v: 0.72 }, R,
    { n: N.D5, d: 4, v: 0.7 }, R, R, R,
  ],
  // Bar 7 — over D: dominant tension (F# colors via bass/pad; lead stays open)
  [
    { n: N.D5, d: 4, v: 0.82 }, R, R, R,
    { n: N.Fs5, d: 2, v: 0.78 }, R,
    { n: N.A5, d: 4, v: 0.85 }, R, R, R,
    { n: N.G5, d: 2, v: 0.75 }, R,
    { n: N.E5, d: 4, v: 0.72 }, R, R, R,
  ],
  // Bar 8 — resolve toward G for loop seam
  [
    { n: N.D5, d: 2, v: 0.78 }, R,
    { n: N.E5, d: 2, v: 0.8 }, R,
    { n: N.G5, d: 4, v: 0.88 }, R, R, R,
    { n: N.D5, d: 2, v: 0.72 }, R,
    { n: N.B4, d: 2, v: 0.7 }, R,
    { n: N.A4, d: 2, v: 0.65 }, R,
    { n: N.G4, d: 2, v: 0.6 }, R,
  ],
]);

// ---------------------------------------------------------------------------
// Sparkle — sparse high chimes on strong bars (fantasy dust)
// ---------------------------------------------------------------------------
const sparkle = fromBars([
  [R, R, R, R, R, R, R, R, { n: N.D6, d: 2, v: 0.55 }, R, R, R, R, R, R, R],
  [R, R, R, R, { n: N.G5, d: 2, v: 0.45 }, R, R, R, R, R, R, R, R, R, R, R],
  [R, R, R, R, R, R, R, R, R, R, R, R, { n: N.E6, d: 2, v: 0.5 }, R, R, R],
  [R, R, R, R, R, R, R, R, R, R, R, R, R, R, R, R],
  [R, R, R, R, R, R, R, R, { n: N.C6, d: 2, v: 0.5 }, R, R, R, R, R, R, R],
  [R, R, R, R, R, R, R, R, R, R, { n: N.G5, d: 2, v: 0.42 }, R, R, R, R, R],
  [R, R, R, R, R, R, R, R, { n: N.A5, d: 2, v: 0.52 }, R, R, R, R, R, R, R],
  [R, R, R, R, { n: N.D6, d: 2, v: 0.55 }, R, R, R, R, R, R, R, { n: N.G5, d: 2, v: 0.48 }, R, R, R],
]);

/** @type {import('../MusicSequencer.js').MusicTrack} */
export const level1Fantasy = {
  id: 'level1',
  name: 'Skyward Breeze',
  bpm: 118,
  stepsPerBar: 16,
  bars: 8,
  layers: [
    { id: 'bass', instrument: 'bass', gain: 0.95, pattern: bass },
    { id: 'pad', instrument: 'pad', gain: 0.9, pattern: pad },
    { id: 'lead', instrument: 'lead', gain: 0.85, pattern: lead },
    { id: 'sparkle', instrument: 'sparkle', gain: 0.75, pattern: sparkle },
  ],
};
