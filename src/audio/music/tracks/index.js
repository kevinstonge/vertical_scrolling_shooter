/**
 * BGM track registry.
 * Add stage / boss / shop tracks here as data modules; SoundManager looks up by id.
 */

import { level1Fantasy } from './level1Fantasy.js';

/** @type {Record<string, import('../MusicSequencer.js').MusicTrack>} */
export const musicTracks = {
  level1: level1Fantasy,
  // Future:
  // shop: shopLoop,
  // boss1: bossTheme,
  // victory: victoryFanfare,
};

/**
 * @param {string} id
 * @returns {import('../MusicSequencer.js').MusicTrack | null}
 */
export function getTrack(id) {
  return musicTracks[id] ?? null;
}
