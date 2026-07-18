import * as THREE from 'three';

/**
 * Loads a horizontal/grid sprite sheet and exposes UV-animated materials.
 * Cells are uniform; no divider lines. Config-driven via skin/manifest.
 */
export class SpriteSheet {
  /**
   * @param {object} opts
   * @param {string} opts.url
   * @param {number} opts.cols
   * @param {number} [opts.rows=1]
   * @param {number} [opts.frameCount] defaults to cols * rows
   * @param {number} [opts.fps=10]
   * @param {boolean} [opts.loop=True]
   * @param {THREE.LoadingManager} [opts.manager]
   */
  constructor(opts) {
    this.url = opts.url;
    this.cols = opts.cols ?? 1;
    this.rows = opts.rows ?? 1;
    this.frameCount = opts.frameCount ?? this.cols * this.rows;
    this.fps = opts.fps ?? 10;
    this.loop = opts.loop !== false;

    this.texture = null;
    this.material = null;
    this.ready = false;
    this._frame = 0;
    this._accum = 0;
    this._playing = true;
    this._finished = false;
    this._onComplete = null;

    this._loadPromise = this._load(opts.manager);
  }

  /**
   * @param {THREE.LoadingManager} [manager]
   */
  _load(manager) {
    const loader = new THREE.TextureLoader(manager);
    return new Promise((resolve, reject) => {
      loader.load(
        this.url,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.magFilter = THREE.LinearFilter;
          tex.minFilter = THREE.LinearFilter;
          tex.generateMipmaps = false;
          // Flip Y handled via repeat/offset; Three textures default flipY true
          tex.wrapS = THREE.ClampToEdgeWrapping;
          tex.wrapT = THREE.ClampToEdgeWrapping;
          this.texture = tex;
          this.material = new THREE.SpriteMaterial({
            map: tex,
            transparent: true,
            depthWrite: false,
            alphaTest: 0.1,
          });
          this._applyFrame(0);
          this.ready = true;
          resolve(this);
        },
        undefined,
        (err) => reject(err),
      );
    });
  }

  whenReady() {
    return this._loadPromise;
  }

  /**
   * @param {number} index
   */
  _applyFrame(index) {
    if (!this.texture) return;
    const i = ((index % this.frameCount) + this.frameCount) % this.frameCount;
    this._frame = i;
    const col = i % this.cols;
    const row = Math.floor(i / this.cols);
    // Three.js UV origin bottom-left; row 0 is top of sheet → flip V
    const u = 1 / this.cols;
    const v = 1 / this.rows;
    this.texture.repeat.set(u, v);
    this.texture.offset.set(col * u, 1 - v - row * v);
  }

  setFrame(index) {
    this._applyFrame(index);
    this._accum = 0;
  }

  play(fromStart = false) {
    if (fromStart) {
      this._applyFrame(0);
      this._accum = 0;
      this._finished = false;
    }
    this._playing = true;
  }

  stop() {
    this._playing = false;
  }

  /**
   * @param {() => void} cb
   */
  onComplete(cb) {
    this._onComplete = cb;
  }

  /**
   * @param {number} dt
   */
  update(dt) {
    if (!this.ready || !this._playing || this.frameCount <= 1) return;
    if (this._finished && !this.loop) return;

    this._accum += dt;
    const frameDur = 1 / Math.max(this.fps, 0.01);
    while (this._accum >= frameDur) {
      this._accum -= frameDur;
      const next = this._frame + 1;
      if (next >= this.frameCount) {
        if (this.loop) {
          this._applyFrame(0);
        } else {
          this._finished = true;
          this._playing = false;
          this._onComplete?.();
          break;
        }
      } else {
        this._applyFrame(next);
      }
    }
  }

  dispose() {
    this.material?.dispose();
    this.texture?.dispose();
  }
}

/**
 * Multi-clip animator sharing one THREE.Sprite, swapping materials/sheets.
 */
export class SpriteAnimator {
  /**
   * @param {Record<string, SpriteSheet>} clips name → sheet
   * @param {string} initial
   * @param {number} [worldSize=1.6]
   */
  constructor(clips, initial, worldSize = 1.6) {
    /** @type {Record<string, SpriteSheet>} */
    this.clips = clips;
    this.currentName = initial;
    this.sprite = new THREE.Sprite();
    this.sprite.scale.set(worldSize, worldSize, 1);
    this.sprite.center.set(0.5, 0.5);
    this.worldSize = worldSize;
    this._bindClip(initial);
  }

  whenReady() {
    return Promise.all(Object.values(this.clips).map((c) => c.whenReady()));
  }

  /**
   * @param {string} name
   */
  _bindClip(name) {
    const clip = this.clips[name];
    if (!clip) return;
    this.currentName = name;
    if (clip.material) {
      this.sprite.material = clip.material;
    } else {
      clip.whenReady().then(() => {
        if (this.currentName === name) {
          this.sprite.material = clip.material;
        }
      });
    }
  }

  /**
   * @param {string} name
   * @param {{ restart?: boolean }} [opts]
   */
  play(name, opts = {}) {
    const restart = opts.restart !== false;
    if (name !== this.currentName) {
      this.clips[this.currentName]?.stop();
      this._bindClip(name);
    }
    this.clips[name]?.play(restart);
  }

  /**
   * @param {number} dt
   */
  update(dt) {
    const clip = this.clips[this.currentName];
    clip?.update(dt);
    // Ensure material is attached once ready
    if (clip?.ready && this.sprite.material !== clip.material) {
      this.sprite.material = clip.material;
    }
  }

  dispose() {
    for (const c of Object.values(this.clips)) c.dispose();
  }
}
