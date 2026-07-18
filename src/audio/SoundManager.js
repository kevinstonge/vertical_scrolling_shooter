import { gameConfig } from '../data/gameConfig.js';
import { playFireball } from './synths/fireball.js';
import { playHit } from './synths/hit.js';
import { playEnemyDeath } from './synths/enemyDeath.js';
import { playMeatPickup } from './synths/meatPickup.js';
import {
  weaponPowerFromDamage,
  enemyStrengthFromStats,
  normalizeWeapon,
} from './powerModel.js';

/**
 * Event-driven audio hub.
 *
 * Phase 1: pure Web Audio procedural SFX (no file assets required).
 * Combat emits semantic events with damage / health; this layer maps them
 * to power/strength and plays the right synth.
 */
export class SoundManager {
  /**
   * @param {import('../core/EventBus.js').EventBus} events
   */
  constructor(events) {
    this.events = events;

    /** @type {AudioContext | null} */
    this.ctx = null;
    /** @type {GainNode | null} */
    this.master = null;

    this.unlocked = false;
    this.muted = gameConfig.audio?.muted ?? false;
    this.masterVolume = gameConfig.audio?.masterVolume ?? 0.7;
    this.sfxVolume = gameConfig.audio?.sfxVolume ?? 1;

    /**
     * Named procedural synths. Each receives (ctx, destination, opts).
     * @type {Map<string, (ctx: AudioContext, dest: AudioNode, opts?: object) => void>}
     */
    this._synths = new Map([
      ['fireball', playFireball],
      ['hit', playHit],
      ['enemyDeath', playEnemyDeath],
      ['meatPickup', playMeatPickup],
    ]);

    /** Per-sound default volumes (pre-sfxVolume / power scale). */
    this._defaultVolumes = {
      fireball: gameConfig.audio?.sfx?.fireball ?? 0.14,
      hit: gameConfig.audio?.sfx?.hit ?? 0.16,
      enemyDeath: gameConfig.audio?.sfx?.enemyDeath ?? 0.18,
      meatPickup: gameConfig.audio?.sfx?.meatPickup ?? 0.2,
    };

    /** @type {Array<() => void>} */
    this._unsubs = [];
    /** @type {Array<() => void>} */
    this._unlockCleanups = [];

    this._bindEvents();
    this._installUnlockListeners();
  }

  _bindEvents() {
    this._unsubs.push(
      this.events.on('player:fire', (payload) => {
        const damage = payload?.damage;
        const power =
          payload?.power ??
          (damage != null ? weaponPowerFromDamage(damage) : 1);
        this.play('fireball', {
          power,
          weapon: normalizeWeapon(payload?.weapon),
        });
      }),
    );

    this._unsubs.push(
      this.events.on('enemy:hit', (payload) => {
        const damage = payload?.damage;
        const power =
          payload?.power ??
          (damage != null ? weaponPowerFromDamage(damage) : 1);
        this.play('hit', {
          power,
          weapon: normalizeWeapon(payload?.weapon),
        });
      }),
    );

    this._unsubs.push(
      this.events.on('enemy:killed', (payload) => {
        const strength =
          payload?.strength ??
          enemyStrengthFromStats({
            maxHealth: payload?.maxHealth,
            scoreValue: payload?.score,
          });
        this.play('enemyDeath', {
          strength,
          type: payload?.type ?? 'bat',
        });
      }),
    );

    this._unsubs.push(
      this.events.on('pickup:meat', (payload) => {
        const baseHeal = gameConfig.collectibles?.meat?.baseHeal ?? 4;
        const amount = payload?.amount ?? baseHeal;
        const size = payload?.size ?? amount / baseHeal;
        this.play('meatPickup', {
          size,
          amount,
        });
      }),
    );
  }

  /**
   * Browsers block audio until a user gesture. Resume on first input.
   */
  _installUnlockListeners() {
    const unlock = () => {
      this.unlock();
    };
    const opts = { capture: true, passive: true };
    window.addEventListener('pointerdown', unlock, opts);
    window.addEventListener('keydown', unlock, opts);
    window.addEventListener('touchstart', unlock, opts);
    this._unlockCleanups.push(
      () => window.removeEventListener('pointerdown', unlock, opts),
      () => window.removeEventListener('keydown', unlock, opts),
      () => window.removeEventListener('touchstart', unlock, opts),
    );
  }

  _ensureContext() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      console.warn('[SoundManager] Web Audio API not available');
      return null;
    }
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.masterVolume;
    this.master.connect(this.ctx.destination);
    return this.ctx;
  }

  /**
   * Resume AudioContext after a user gesture (autoplay policy).
   * @returns {Promise<void>}
   */
  async unlock() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch (err) {
        console.warn('[SoundManager] resume failed', err);
        return;
      }
    }
    if (ctx.state === 'running') {
      this.unlocked = true;
    }
  }

  /**
   * Play a named procedural sound.
   * @param {string} name
   * @param {object} [opts] forwarded to synth (power, strength, weapon, type, volume, …)
   */
  play(name, opts = {}) {
    if (this.muted) return;
    const synth = this._synths.get(name);
    if (!synth) return;

    const ctx = this._ensureContext();
    if (!ctx || !this.master) return;

    if (ctx.state === 'suspended') {
      ctx.resume().then(() => {
        this.unlocked = ctx.state === 'running';
      }).catch(() => {});
      if (!this.unlocked) return;
    }

    const base = this._defaultVolumes[name] ?? 0.15;
    const volume = base * this.sfxVolume * (opts.volume ?? 1);

    try {
      synth(ctx, this.master, { ...opts, volume });
    } catch (err) {
      console.warn('[SoundManager] play failed', name, err);
    }
  }

  /**
   * Register or replace a procedural synth.
   * @param {string} name
   * @param {(ctx: AudioContext, dest: AudioNode, opts?: object) => void} fn
   * @param {number} [defaultVolume]
   */
  register(name, fn, defaultVolume) {
    this._synths.set(name, fn);
    if (defaultVolume !== undefined) {
      this._defaultVolumes[name] = defaultVolume;
    }
  }

  /**
   * @param {boolean} muted
   */
  setMuted(muted) {
    this.muted = !!muted;
    if (this.master) {
      this.master.gain.value = this.muted ? 0 : this.masterVolume;
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  /**
   * @param {number} v 0..1
   */
  setMasterVolume(v) {
    this.masterVolume = Math.max(0, Math.min(1, v));
    if (this.master && !this.muted) {
      this.master.gain.value = this.masterVolume;
    }
  }

  dispose() {
    for (const off of this._unsubs) off();
    this._unsubs = [];
    for (const off of this._unlockCleanups) off();
    this._unlockCleanups = [];
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.master = null;
    }
  }
}
