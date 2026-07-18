/**
 * HTML HUD bindings — health, currency, distance, score, control hints.
 */
export class HUD {
  constructor() {
    this.healthFill = document.getElementById('health-fill');
    this.currencyEl = document.getElementById('currency-value');
    this.distanceEl = document.getElementById('distance-value');
    this.scoreEl = document.getElementById('score-value');
    this.controlHint = document.getElementById('control-hint');
    this.gameOverScore = document.getElementById('gameover-score');
    this.gameOverDistance = document.getElementById('gameover-distance');

    this._lastDevice = '';
  }

  /**
   * @param {{ health: number, maxHealth: number, currency: number, distance: number }} player
   * @param {string} [device]
   * @param {number} [score=0]
   */
  update(player, device, score = 0) {
    if (this.healthFill) {
      const pct = Math.max(0, Math.min(100, (player.health / player.maxHealth) * 100));
      this.healthFill.style.width = `${pct}%`;
    }
    if (this.currencyEl) {
      this.currencyEl.textContent = String(Math.floor(player.currency));
    }
    if (this.distanceEl) {
      this.distanceEl.textContent = String(Math.floor(player.distance));
    }
    if (this.scoreEl) {
      this.scoreEl.textContent = String(Math.floor(score));
    }

    if (device && device !== this._lastDevice && this.controlHint) {
      this._lastDevice = device;
      this.controlHint.textContent = this._hintFor(device);
    }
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
        this.gameOverScore.textContent = String(Math.floor(stats.score ?? 0));
      }
      if (this.gameOverDistance) {
        this.gameOverDistance.textContent = String(Math.floor(stats.distance ?? 0));
      }
    }
  }
}
