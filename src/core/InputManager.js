/**
 * Unified input: keyboard, gamepad (Xbox-style), mouse assist, touch virtual stick.
 * Consumable "actions" for fire/pause edge triggers.
 */
export class InputManager {
  /**
   * @param {HTMLElement} root
   */
  constructor(root) {
    this.root = root;

    this.moveX = 0;
    this.moveY = 0;
    this.fireHeld = false;

    /** @type {'keyboard' | 'gamepad' | 'touch' | 'mouse'} */
    this.lastDevice = 'keyboard';

    this._keys = new Set();
    /** Edge actions queued by DOM events between frames */
    this._pendingActions = new Set();
    /** Edge actions readable this frame via wasPressed() */
    this._frameActions = new Set();

    /** @type {Record<string, boolean>} previous gamepad digital buttons for edge detect */
    this._padPrev = { pause: false, confirm: false, fire: false };

    // Mouse assist: pull toward cursor when button held or always-soft mode off
    this.mouseActive = false;
    this.mouseNdcX = 0;
    this.mouseNdcY = 0;

    // Touch stick
    this.touchEnabled = false;
    this._stickTouchId = null;
    this._stickOrigin = { x: 0, y: 0 };
    this._stickVec = { x: 0, y: 0 };
    this._fireTouchIds = new Set();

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
    const stick = document.getElementById('virtual-stick');
    const fireBtn = document.getElementById('touch-fire');
    const touchRoot = document.getElementById('touch-controls');

    const isTouchDevice =
      'ontouchstart' in window || navigator.maxTouchPoints > 0;

    if (isTouchDevice && touchRoot) {
      this.touchEnabled = true;
      touchRoot.classList.remove('hidden');
      touchRoot.setAttribute('aria-hidden', 'false');
    }

    if (stick) {
      stick.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          const t = e.changedTouches[0];
          this._stickTouchId = t.identifier;
          const rect = stick.getBoundingClientRect();
          this._stickOrigin.x = rect.left + rect.width / 2;
          this._stickOrigin.y = rect.top + rect.height / 2;
          this._updateStick(t.clientX, t.clientY);
          this.lastDevice = 'touch';
        },
        { passive: false },
      );

      stick.addEventListener(
        'touchmove',
        (e) => {
          e.preventDefault();
          for (const t of e.changedTouches) {
            if (t.identifier === this._stickTouchId) {
              this._updateStick(t.clientX, t.clientY);
            }
          }
        },
        { passive: false },
      );

      const endStick = (e) => {
        for (const t of e.changedTouches) {
          if (t.identifier === this._stickTouchId) {
            this._stickTouchId = null;
            this._stickVec.x = 0;
            this._stickVec.y = 0;
            this._setKnob(0, 0);
          }
        }
      };
      stick.addEventListener('touchend', endStick);
      stick.addEventListener('touchcancel', endStick);
    }

    if (fireBtn) {
      fireBtn.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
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
    }
  }

  _updateStick(clientX, clientY) {
    const dx = clientX - this._stickOrigin.x;
    const dy = clientY - this._stickOrigin.y;
    const max = 44;
    const len = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(len, max);
    const nx = (dx / len) * clamped;
    const ny = (dy / len) * clamped;
    this._stickVec.x = nx / max;
    this._stickVec.y = ny / max;
    this._setKnob(nx, ny);
  }

  _setKnob(x, y) {
    const knob = document.getElementById('stick-knob');
    if (knob) {
      knob.style.transform = `translate(${x}px, ${y}px)`;
    }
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
    this._stickVec.x = 0;
    this._stickVec.y = 0;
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

    // Touch stick
    if (this._stickTouchId !== null || Math.hypot(this._stickVec.x, this._stickVec.y) > 0.05) {
      mx = this._stickVec.x;
      // Screen Y down → world Y up inverted for stick
      my = -this._stickVec.y;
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
    const touchFire = this._fireTouchIds.size > 0;
    const mouseFire = this.mouseActive;

    this.fireHeld = keyFire || padFire || touchFire || mouseFire;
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
