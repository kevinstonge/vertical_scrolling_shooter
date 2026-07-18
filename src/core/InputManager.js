/**
 * Unified input: keyboard, gamepad (Xbox-style), mouse assist, touch drag.
 * Mobile: drag anywhere (except fire / auto-fire) to move; fire button or auto-fire.
 * Desktop: keyboard / gamepad / mouse — unchanged.
 * Consumable "actions" for fire/pause edge triggers.
 */

const AUTOFIRE_STORAGE_KEY = 'dragonScroll.autoFire';

export class InputManager {
  /**
   * @param {HTMLElement} root
   */
  constructor(root) {
    this.root = root;

    this.moveX = 0;
    this.moveY = 0;
    this.fireHeld = false;

    /**
     * When set by Game after screen→world conversion, Player snaps toward this
     * focus-local position (mobile follow-finger only).
     * @type {{ x: number, y: number } | null}
     */
    this.touchTarget = null;

    /** @type {'keyboard' | 'gamepad' | 'touch' | 'mouse'} */
    this.lastDevice = 'keyboard';

    this._keys = new Set();
    /** Edge actions queued by DOM events between frames */
    this._pendingActions = new Set();
    /** Edge actions readable this frame via wasPressed() */
    this._frameActions = new Set();

    /** @type {Record<string, boolean>} previous gamepad digital buttons for edge detect */
    this._padPrev = { pause: false, confirm: false, fire: false };

    // Mouse assist: pull toward cursor when button held
    this.mouseActive = false;
    this.mouseNdcX = 0;
    this.mouseNdcY = 0;

    // Touch (mobile)
    this.touchEnabled = false;
    /** @type {number | null} */
    this._moveTouchId = null;
    this.touchMoveActive = false;
    this.touchClientX = 0;
    this.touchClientY = 0;
    /** True only on the first frame after a new move touch begins (for grab offset). */
    this.touchMoveBegan = false;
    this._fireTouchIds = new Set();
    this.autoFireEnabled = false;

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onMouseMove = this._onMouseMove.bind(this);
    this._onMouseDown = this._onMouseDown.bind(this);
    this._onMouseUp = this._onMouseUp.bind(this);
    this._onBlur = this._onBlur.bind(this);

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mouseup', this._onMouseUp);
    window.addEventListener('blur', this._onBlur);

    this._setupTouch();
  }

  _setupTouch() {
    const movePad = document.getElementById('touch-move');
    const fireBtn = document.getElementById('touch-fire');
    const autoBtn = document.getElementById('touch-autofire');
    const touchRoot = document.getElementById('touch-controls');

    const isTouchDevice =
      'ontouchstart' in window || navigator.maxTouchPoints > 0;

    if (isTouchDevice && touchRoot) {
      this.touchEnabled = true;
      touchRoot.classList.remove('hidden');
      touchRoot.setAttribute('aria-hidden', 'false');
      this._loadAutoFire();
      this._syncAutoFireUi();
    }

    if (movePad) {
      movePad.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          // Only claim a new move touch if we don't already have one
          if (this._moveTouchId !== null) return;
          const t = e.changedTouches[0];
          this._moveTouchId = t.identifier;
          this.touchMoveActive = true;
          this.touchMoveBegan = true;
          this.touchClientX = t.clientX;
          this.touchClientY = t.clientY;
          this.lastDevice = 'touch';
        },
        { passive: false },
      );

      movePad.addEventListener(
        'touchmove',
        (e) => {
          e.preventDefault();
          for (const t of e.changedTouches) {
            if (t.identifier === this._moveTouchId) {
              this.touchClientX = t.clientX;
              this.touchClientY = t.clientY;
            }
          }
        },
        { passive: false },
      );

      const endMove = (e) => {
        for (const t of e.changedTouches) {
          if (t.identifier === this._moveTouchId) {
            this._moveTouchId = null;
            this.touchMoveActive = false;
            this.touchTarget = null;
          }
        }
      };
      movePad.addEventListener('touchend', endMove);
      movePad.addEventListener('touchcancel', endMove);
    }

    if (fireBtn) {
      fireBtn.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          for (const t of e.changedTouches) {
            this._fireTouchIds.add(t.identifier);
          }
          this.lastDevice = 'touch';
        },
        { passive: false },
      );
      const endFire = (e) => {
        for (const t of e.changedTouches) {
          this._fireTouchIds.delete(t.identifier);
        }
      };
      fireBtn.addEventListener('touchend', endFire);
      fireBtn.addEventListener('touchcancel', endFire);
      // Block mouse-emulated clicks from also bubbling as move
      fireBtn.addEventListener('click', (e) => e.preventDefault());
    }

    if (autoBtn) {
      // Single pointer path avoids touchstart+click double-toggle on mobile
      autoBtn.addEventListener(
        'pointerup',
        (e) => {
          if (e.button != null && e.button !== 0) return;
          e.preventDefault();
          e.stopPropagation();
          this.setAutoFire(!this.autoFireEnabled);
          this.lastDevice = e.pointerType === 'touch' ? 'touch' : this.lastDevice;
        },
        { passive: false },
      );
      // Keep the button from stealing a move-drag if the finger slides off
      autoBtn.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          e.stopPropagation();
        },
        { passive: false },
      );
    }
  }

  _loadAutoFire() {
    try {
      this.autoFireEnabled = localStorage.getItem(AUTOFIRE_STORAGE_KEY) === '1';
    } catch {
      this.autoFireEnabled = false;
    }
  }

  /**
   * @param {boolean} on
   */
  setAutoFire(on) {
    this.autoFireEnabled = !!on;
    try {
      localStorage.setItem(AUTOFIRE_STORAGE_KEY, this.autoFireEnabled ? '1' : '0');
    } catch {
      /* private mode / blocked storage */
    }
    this._syncAutoFireUi();
  }

  _syncAutoFireUi() {
    const autoBtn = document.getElementById('touch-autofire');
    if (!autoBtn) return;
    autoBtn.setAttribute('aria-pressed', this.autoFireEnabled ? 'true' : 'false');
    autoBtn.classList.toggle('is-on', this.autoFireEnabled);
    autoBtn.title = this.autoFireEnabled
      ? 'Auto-fire on (tap to disable)'
      : 'Auto-fire off (tap for one-hand play)';
  }

  _onKeyDown(e) {
    if (e.repeat) return;
    this._keys.add(e.code);
    this.lastDevice = 'keyboard';

    if (e.code === 'Space') {
      e.preventDefault();
    }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      this._pendingActions.add('pause');
    }
    if (e.code === 'Enter' || e.code === 'Space') {
      this._pendingActions.add('confirm');
    }
    if (e.code === 'KeyH') {
      this._pendingActions.add('debugHit');
    }
  }

  _onKeyUp(e) {
    this._keys.delete(e.code);
  }

  _onMouseMove(e) {
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    this.mouseNdcX = (e.clientX / w) * 2 - 1;
    this.mouseNdcY = -((e.clientY / h) * 2 - 1);
  }

  _onMouseDown(e) {
    if (e.button === 0) {
      this.mouseActive = true;
      this.lastDevice = 'mouse';
    }
  }

  _onMouseUp(e) {
    if (e.button === 0) {
      this.mouseActive = false;
    }
  }

  _onBlur() {
    this._keys.clear();
    this.mouseActive = false;
    this._fireTouchIds.clear();
    this._moveTouchId = null;
    this.touchMoveActive = false;
    this.touchTarget = null;
  }

  /**
   * Call once per frame before reading movement/actions.
   */
  update() {
    // Promote DOM-queued edges, then accept gamepad edges into the same set
    this._frameActions = this._pendingActions;
    this._pendingActions = new Set();

    let mx = 0;
    let my = 0;

    // Keyboard
    if (this._keys.has('KeyA') || this._keys.has('ArrowLeft')) mx -= 1;
    if (this._keys.has('KeyD') || this._keys.has('ArrowRight')) mx += 1;
    if (this._keys.has('KeyW') || this._keys.has('ArrowUp')) my += 1;
    if (this._keys.has('KeyS') || this._keys.has('ArrowDown')) my -= 1;

    // Gamepad (edge-detect Start / A so held buttons don't spam actions)
    const pad = this._readGamepad();
    if (pad) {
      if (Math.abs(pad.ax) > 0.15 || Math.abs(pad.ay) > 0.15) {
        mx = pad.ax;
        my = pad.ay;
        this.lastDevice = 'gamepad';
      }
      if (pad.fire) {
        this.lastDevice = 'gamepad';
      }
      if (pad.pause && !this._padPrev.pause) {
        this._frameActions.add('pause');
        this.lastDevice = 'gamepad';
      }
      if (pad.confirm && !this._padPrev.confirm) {
        this._frameActions.add('confirm');
        this.lastDevice = 'gamepad';
      }
      this._padPrev.pause = pad.pause;
      this._padPrev.confirm = pad.confirm;
      this._padPrev.fire = pad.fire;
    } else {
      this._padPrev.pause = false;
      this._padPrev.confirm = false;
      this._padPrev.fire = false;
    }

    // Touch movement is position-based (touchTarget set by Game). Do not
    // overwrite keyboard/gamepad axes with a stick vector — leave mx/my for
    // non-touch devices only. When touch drag is active, zero velocity axes
    // so Player uses touchTarget exclusively.
    if (this.touchMoveActive) {
      mx = 0;
      my = 0;
      this.lastDevice = 'touch';
    }

    // Normalize digital keyboard diagonals
    const mag = Math.hypot(mx, my);
    if (mag > 1) {
      mx /= mag;
      my /= mag;
    }

    this.moveX = mx;
    this.moveY = my;

    const keyFire =
      this._keys.has('Space') || this._keys.has('KeyZ') || this._keys.has('KeyJ');
    const padFire = pad?.fire ?? false;
    // Auto-fire only when the mobile touch chrome is actually visible
    // (never forces fire on desktop keyboard / wide layouts).
    const touchUiLive = this._isTouchUiLive();
    const touchFire =
      this._fireTouchIds.size > 0 ||
      (touchUiLive && this.autoFireEnabled);
    const mouseFire = this.mouseActive;

    this.fireHeld = keyFire || padFire || touchFire || mouseFire;
  }

  /**
   * True when touch controls are enabled and shown (mobile / force-show).
   * Mirrors CSS: hidden when min-width ≥ 900px unless .force-show.
   */
  _isTouchUiLive() {
    if (!this.touchEnabled) return false;
    const root = document.getElementById('touch-controls');
    if (!root || root.classList.contains('hidden')) return false;
    if (root.classList.contains('force-show')) return true;
    return window.matchMedia('(max-width: 899px)').matches;
  }

  /**
   * Clears the one-frame "move touch just began" flag. Call after Game has
   * captured the grab offset for follow-finger control.
   */
  clearTouchMoveBegan() {
    this.touchMoveBegan = false;
  }

  _readGamepad() {
    const pads = navigator.getGamepads?.() ?? [];
    for (const gp of pads) {
      if (!gp) continue;

      const ax = this._deadzone(gp.axes[0] ?? 0);
      // Invert Y so up is positive (gamepad up is typically -1)
      const ay = -this._deadzone(gp.axes[1] ?? 0);

      // A / RT / RB as fire (standard mapping)
      const fire =
        !!gp.buttons[0]?.pressed ||
        !!gp.buttons[7]?.pressed ||
        !!gp.buttons[5]?.pressed;

      const pause = !!gp.buttons[9]?.pressed; // Start
      const confirm = !!gp.buttons[0]?.pressed; // A

      // D-pad
      let dx = ax;
      let dy = ay;
      if (gp.buttons[14]?.pressed) dx = -1;
      if (gp.buttons[15]?.pressed) dx = 1;
      if (gp.buttons[12]?.pressed) dy = 1;
      if (gp.buttons[13]?.pressed) dy = -1;

      return {
        ax: dx,
        ay: dy,
        fire,
        pause,
        confirm,
      };
    }
    return null;
  }

  _deadzone(v, z = 0.18) {
    return Math.abs(v) < z ? 0 : v;
  }

  /** Edge-triggered action available after update() this frame */
  wasPressed(action) {
    return this._frameActions.has(action);
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('mousemove', this._onMouseMove);
    window.removeEventListener('mousedown', this._onMouseDown);
    window.removeEventListener('mouseup', this._onMouseUp);
    window.removeEventListener('blur', this._onBlur);
  }
}
