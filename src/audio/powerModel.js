import { gameConfig } from '../data/gameConfig.js';

/**
 * Relative audio scales for combat SFX.
 *
 * power    — weapon strength (1.0 = basic fireball damage)
 * strength — enemy bulk (1.0 = basic bat max health)
 *
 * Synths take these as continuous params so upgrades / new enemies
 * sound different without new samples.
 */

/**
 * @param {number} damage
 * @returns {number} power relative to reference fireball damage
 */
export function weaponPowerFromDamage(damage) {
  const ref = gameConfig.audio?.power?.referenceDamage ?? 25;
  return (damage ?? ref) / ref;
}

/**
 * @param {{ maxHealth?: number, health?: number, scoreValue?: number, contactDamage?: number }} enemy
 * @returns {number} strength relative to reference enemy health
 */
export function enemyStrengthFromStats(enemy) {
  const ref = gameConfig.audio?.strength?.referenceHealth ?? 30;
  const hp = enemy?.maxHealth ?? enemy?.health ?? ref;
  // Optional light score bias so glass-cannon high-value targets still feel “notable”
  const score = enemy?.scoreValue ?? 0;
  const scoreBias = 1 + Math.min(0.35, score / 100);
  return (hp / ref) * scoreBias;
}

/**
 * @param {string} [weapon]
 * @returns {string}
 */
export function normalizeWeapon(weapon) {
  if (weapon === 'body' || weapon === 'collision') return 'body';
  if (weapon === 'fireball' || weapon === 'fire') return 'fireball';
  return weapon || 'fireball';
}
