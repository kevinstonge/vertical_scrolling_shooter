import { gameConfig } from '../data/gameConfig.js';
import { playFireball } from './synths/fireball.js';
import { playHit } from './synths/hit.js';
import { playEnemyDeath } from './synths/enemyDeath.js';
import { playMeatPickup } from './synths/meatPickup.js';
import { playGemPickup } from './synths/gemPickup.js';
import { playBossLaser } from './synths/bossLaser.js';
import {
  weaponPowerFromDamage,
  enemyStrengthFromStats,
  normalizeWeapon,
} from './powerModel.js';
import { MusicSequencer } from './music/MusicSequencer.js';
import { getTrack, musicTracks } from './music/tracks/index.js';

/**
 * Event-driven audio hub.
 *
 * Phase 1: pure Web Audio procedural SFX + sequenced BGM (no file assets required).
 * Combat emits semantic events with damage / health; this layer maps them
 * to power/strength and plays the right synth.
 * Music: `playMusic('level1')` / `stopMusic()` via MusicSequencer + track registry.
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
    /** @type {GainNode | null} */
    this.sfxBus = null;
    /** @type {GainNode | null} */
    this.musicBus = null;

    this.unlocked = false;
    this.muted = gameConfig.audio?.muted ?? false;
    this.masterVolume = gameConfig.audio?.masterVolume ?? 0.7;
    this.sfxVolume = gameConfig.audio?.sfxVolume ?? 1.45;
    this.musicVolume = gameConfig.audio?.musicVolume ?? 0.32;

    /**
     * Named procedural synths. Each receives (ctx, destination, opts).
     * @type {Map<string, (ctx: AudioContext, dest: AudioNode, opts?: object) => void>}
     */
    this._synths = new Map([
      ['fireball', playFireball],
      ['hit', playHit],
      ['enemyDeath', playEnemyDeath],
      ['meatPickup', playMeatPickup],
      ['gemPickup', playGemPickup],
      ['bossLaser', playBossLaser],
    ]);

    /** Per-sound default volumes (pre-sfxVolume / power scale). */
    this._defaultVolumes = {
      fireball: gameConfig.audio?.sfx?.fireball ?? 0.2,
      hit: gameConfig.audio?.sfx?.hit ?? 0.24,
      enemyDeath: gameConfig.audio?.sfx?.enemyDeath ?? 0.28,
      meatPickup: gameConfig.audio?.sfx?.meatPickup ?? 0.3,
      gemPickup: gameConfig.audio?.sfx?.gemPickup ?? 0.28,
      bossLaser: gameConfig.audio?.sfx?.bossLaser ?? 0.22,
    };

    this.music = new MusicSequencer(
      () => this._ensureContext(),
      () => {
        this._ensureContext();
        return this.musicBus;
      },
    );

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
        const type = payload?.type ?? 'bat';
        // Boss: same death synth as other enemies, louder + layered second
        // hit staggered ~0.2s for a longer, heavier boom.
        if (type === 'stage1Boss') {
          const vol = 1.55;
          this.play('enemyDeath', {
            strength: Math.max(strength, 2.2),
            type,
            volume: vol,
          });
          // Second layer slightly softer / detuned via random synth internals
          const ctx = this._ensureContext();
          const when = ctx ? ctx.currentTime + 0.2 : undefined;
          this.play('enemyDeath', {
            strength: Math.max(strength * 0.85, 1.8),
            type,
            volume: vol * 0.85,
            when,
          });
          return;
        }
        this.play('enemyDeath', {
          strength,
          type,
        });
      }),
    );

    this._unsubs.push(
      this.events.on('boss:fire', () => {
        this.play('bossLaser', { power: 1 });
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

    this._unsubs.push(
      this.events.on('pickup:gem', (payload) => {
        const value = payload?.value ?? 1;
        this.play('gemPickup', { value });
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

    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = this.sfxVolume;
    this.sfxBus.connect(this.master);

    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = this.musicVolume;
    this.musicBus.connect(this.master);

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
    if (!ctx || !this.sfxBus) return;

    if (ctx.state === 'suspended') {
      ctx.resume().then(() => {
        this.unlocked = ctx.state === 'running';
      }).catch(() => {});
      if (!this.unlocked) return;
    }

    const base = this._defaultVolumes[name] ?? 0.15;
    // sfxBus already carries sfxVolume; keep per-call scale on the note only
    const volume = base * (opts.volume ?? 1);

    try {
      synth(ctx, this.sfxBus, { ...opts, volume });
    } catch (err) {
      console.warn('[SoundManager] play failed', name, err);
    }
  }

  /**
   * Start (or restart) a named BGM track.
   * @param {string} [trackId='level1']
   * @param {{ fadeIn?: number }} [opts]
   */
  playMusic(trackId = 'level1', opts = {}) {
    if (this.muted) {
      // Still remember intent so unmute can resume if we later track it;
      // for now, skip until unmuted and caller starts again.
      return;
    }
    const track = getTrack(trackId);
    if (!track) {
      console.warn('[SoundManager] unknown music track', trackId);
      return;
    }
    const ctx = this._ensureContext();
    if (!ctx || !this.musicBus) return;

    if (ctx.state === 'suspended') {
      ctx.resume().then(() => {
        this.unlocked = ctx.state === 'running';
        if (this.unlocked && !this.muted) {
          this.music.play(track, opts);
        }
      }).catch(() => {});
      return;
    }

    this.music.play(track, opts);
  }

  /**
   * @param {{ fadeOut?: number }} [opts]
   */
  stopMusic(opts = {}) {
    this.music.stop(opts);
  }

  pauseMusic() {
    this.music.pause();
  }

  resumeMusic() {
    if (this.muted) return;
    this.music.resume();
  }

  /**
   * @returns {string[]}
   */
  listMusicTracks() {
    return Object.keys(musicTracks);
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
    if (this.muted) {
      this.music.pause();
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

  /**
   * @param {number} v 0..1
   */
  setMusicVolume(v) {
    this.musicVolume = Math.max(0, Math.min(1, v));
    if (this.musicBus) {
      this.musicBus.gain.value = this.musicVolume;
    }
  }

  /**
   * @param {number} v 0..1
   */
  setSfxVolume(v) {
    this.sfxVolume = Math.max(0, Math.min(1, v));
    if (this.sfxBus) {
      this.sfxBus.gain.value = this.sfxVolume;
    }
  }

  dispose() {
    for (const off of this._unsubs) off();
    this._unsubs = [];
    for (const off of this._unlockCleanups) off();
    this._unlockCleanups = [];
    this.music.dispose();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.master = null;
      this.sfxBus = null;
      this.musicBus = null;
    }
  }
}
