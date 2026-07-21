import { gameConfig } from '../data/gameConfig.js';
import { formatCompact } from './formatCompact.js';

/**
 * HTML HUD bindings — health, currency, distance, score, control hints.
 */
export class HUD {
  constructor() {
    this.healthFill = document.getElementById('health-fill');
    this.healthHealGlow = document.getElementById('health-heal-glow');
    this.healthValueEl = document.getElementById('health-value');
    this.currencyEl = document.getElementById('currency-value');
    this.distanceEl = document.getElementById('distance-value');
    this.distanceFill = document.getElementById('distance-fill');
    this.scoreEl = document.getElementById('score-value');
    this.controlHint = document.getElementById('control-hint');
    this.gameOverScore = document.getElementById('gameover-score');
    this.gameOverDistance = document.getElementById('gameover-distance');
    this.floatLayer = document.getElementById('float-text-layer');

    this._lastDevice = '';
    /** @type {number | null} last health seen for heal-flash detection */
    this._lastHealth = null;
    /** @type {number | null} */
    this._healFlashTimer = null;
  }

  /**
   * @param {{ health: number, maxHealth: number, currency: number, distance: number }} player
   * @param {string} [device]
   * @param {number} [score=0]
   * @param {{ bossFightActive?: boolean }} [opts]
   */
  update(player, device, score = 0, opts = {}) {
    const maxHp = player.maxHealth || 100;
    const hp = player.health;
    const pct = maxHp > 0 ? Math.max(0, Math.min(100, (hp / maxHp) * 100)) : 0;

    if (this.healthFill) {
      this.healthFill.style.width = `${pct}%`;
    }
    if (this.healthValueEl) {
      // Percentage as the value (no % glyph) — compact for odd maxHealth
      this.healthValueEl.textContent = formatCompact(pct);
    }

    // Flash the *added* segment when health increases (meat pickup, etc.).
    // Skip huge jumps (run restart / full restore) so the whole bar doesn't flash.
    if (
      this._lastHealth != null &&
      hp > this._lastHealth + 0.05 &&
      maxHp > 0 &&
      hp - this._lastHealth <= maxHp * 0.25
    ) {
      this.flashHealSegment(this._lastHealth, hp, maxHp);
    }
    this._lastHealth = hp;

    if (this.currencyEl) {
      this.currencyEl.textContent = formatCompact(player.currency);
    }
    if (this.distanceEl) {
      this.distanceEl.textContent = formatCompact(player.distance);
    }
    this._updateDistanceProgress(player.distance ?? 0, !!opts.bossFightActive);
    if (this.scoreEl) {
      this.scoreEl.textContent = formatCompact(score);
    }

    if (device && device !== this._lastDevice && this.controlHint) {
      this._lastDevice = device;
      this.controlHint.textContent = this._hintFor(device);
    }
  }

  /**
   * Left→right fill for progress within the current stage.
   * Fills with distance into the stage; stays full during the boss fight;
   * snaps empty once the boss is gone (fight ended / death FX finished).
   *
   * e.g. stage length 200: distance 300 → halfway through stage 2 → 50% fill.
   *
   * @param {number} distance
   * @param {boolean} [bossFightActive=false]
   */
  _updateDistanceProgress(distance, bossFightActive = false) {
    if (!this.distanceFill) return;
    let t = 0;
    if (bossFightActive) {
      // Stage complete — hold full until the boss fight ends
      t = 1;
    } else {
      const stageLen = gameConfig.stage?.length ?? 200;
      if (stageLen > 0) {
        const intoStage = distance % stageLen;
        t = Math.max(0, Math.min(1, intoStage / stageLen));
      }
    }
    this.distanceFill.style.width = `${t * 100}%`;
  }

  /**
   * Brief purple glow over only the newly restored health portion.
   * @param {number} prevHealth
   * @param {number} newHealth
   * @param {number} maxHealth
   */
  flashHealSegment(prevHealth, newHealth, maxHealth) {
    const el = this.healthHealGlow;
    if (!el || !(maxHealth > 0)) return;

    const prevPct = Math.max(0, Math.min(100, (prevHealth / maxHealth) * 100));
    const newPct = Math.max(0, Math.min(100, (newHealth / maxHealth) * 100));
    const delta = newPct - prevPct;
    if (delta < 0.15) return;

    el.style.left = `${prevPct}%`;
    el.style.width = `${delta}%`;

    // Restart CSS animation
    el.classList.remove('is-flashing');
    // Force reflow so re-adding the class retriggers the keyframes
    void el.offsetWidth;
    el.classList.add('is-flashing');

    if (this._healFlashTimer != null) {
      clearTimeout(this._healFlashTimer);
    }
    this._healFlashTimer = window.setTimeout(() => {
      el.classList.remove('is-flashing');
      el.style.width = '0';
      this._healFlashTimer = null;
    }, 560);
  }

  /**
   * @param {string} device
   */
  _hintFor(device) {
    switch (device) {
      case 'gamepad':
        return 'Move: Left Stick / D-Pad · Fire: A / RT · Pause: Start';
      case 'touch':
        return 'Move: drag anywhere · Fire: 🔥 · auto fire for one-hand';
      case 'mouse':
        return 'Move: WASD · Hold click to fire · Pause: Esc';
      default:
        return 'Move: WASD / Arrows · Fire: Space · Pause: Esc';
    }
  }

  /**
   * Call on run start so health-bar heal flash does not fire on full restore.
   * @param {{ health?: number } | null} [player]
   */
  resetRun(player = null) {
    this._lastHealth = player?.health ?? null;
    if (this.healthHealGlow) {
      this.healthHealGlow.classList.remove('is-flashing');
      this.healthHealGlow.style.width = '0';
    }
    if (this._healFlashTimer != null) {
      clearTimeout(this._healFlashTimer);
      this._healFlashTimer = null;
    }
    if (this.floatLayer) {
      this.floatLayer.replaceChildren();
    }
  }

  /**
   * Floating label (e.g. "full" when meat hits at max HP).
   * @param {string} text
   * @param {{ xPct?: number, yPct?: number, variant?: string }} [opts]
   *   xPct/yPct are % of the play frame (0–100). Prefer projecting the
   *   dragon mouth via Game so the label sits in front of the snout.
   */
  spawnFloatText(text, opts = {}) {
    const layer = this.floatLayer;
    if (!layer || !text) return;

    const el = document.createElement('span');
    el.className = 'float-text';
    if (opts.variant) {
      el.classList.add(`float-text--${opts.variant}`);
    }
    el.textContent = text;
    const x = opts.xPct ?? 50;
    const y = opts.yPct ?? 58;
    el.style.left = `${x}%`;
    el.style.top = `${y}%`;

    layer.appendChild(el);
    const cleanup = () => {
      el.removeEventListener('animationend', cleanup);
      el.remove();
    };
    el.addEventListener('animationend', cleanup);
    // Fallback if animationend is missed
    window.setTimeout(cleanup, 1200);
  }

  showTitle(show) {
    const el = document.getElementById('title-screen');
    if (!el) return;
    el.classList.toggle('hidden', !show);
  }

  showPause(show) {
    const el = document.getElementById('pause-screen');
    if (!el) return;
    el.classList.toggle('hidden', !show);
  }

  /**
   * @param {boolean} show
   * @param {{ score?: number, distance?: number }} [stats]
   */
  showGameOver(show, stats = {}) {
    const el = document.getElementById('gameover-screen');
    if (!el) return;
    el.classList.toggle('hidden', !show);
    if (show) {
      if (this.gameOverScore) {
        this.gameOverScore.textContent = formatCompact(stats.score ?? 0);
      }
      if (this.gameOverDistance) {
        this.gameOverDistance.textContent = formatCompact(stats.distance ?? 0);
      }
    }
  }
}
