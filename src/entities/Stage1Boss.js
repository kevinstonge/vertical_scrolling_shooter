import * as THREE from 'three';
import { gameConfig } from '../data/gameConfig.js';
import { SpriteSheet, SpriteAnimator } from '../core/SpriteSheet.js';

/**
 * Stage-1 boss: large sprite enemy, top-band looping flight, dual red lasers
 * with barrel telegraph glows. Death is a palette-matched particle burst.
 *
 * Not pooled — single instance owned by CombatSystem.
 */
export class Stage1Boss {
  /**
   * @param {object} [skin] skin.enemies.stage1Boss
   */
  constructor(skin) {
    this.type = 'stage1Boss';
    this.alive = false;
    this.dying = false;
    this.health = 1;
    this.maxHealth = 1;
    this.radius = 1.2;
    this.scoreValue = 500;
    this.contactDamage = 22;
    this.age = 0;
    this._hitFlash = 0;
    this._worldSize = 4.2;

    /** @type {'cruise' | 'telegraph' | 'burst' | 'cooldown'} */
    this._weaponPhase = 'cooldown';
    this._weaponT = 0;
    this._burstShotsFired = 0;
    this._burstNextShotAt = 0;
    /**
     * Locked aim for the current burst: one dir per barrel from first shot.
     * @type {{ left: { dirX: number, dirY: number }, right: { dirX: number, dirY: number } } | null}
     */
    this._burstAim = null;

    /** Path state */
    this._pathT = 0;
    this._pathPhase = Math.random() * Math.PI * 2;
    this._pathPhase2 = Math.random() * Math.PI * 2;
    this._centerX = 0;
    this._bandMinY = 2;
    this._bandMaxY = 4;
    this._halfW = 6;
    this._reseedIn = 6;
    this._xAmp = 3;
    this._yAmp = 0.8;
    this._pathSpeed = 0.55;
    this._freqA = 0.7;
    this._freqB = 1.35;

    this.group = new THREE.Group();
    this.group.name = 'stage1Boss';
    this.group.visible = false;

    this._visual = new THREE.Group();
    this._visual.name = 'bossVisual';
    this.group.add(this._visual);

    this._fxRoot = new THREE.Group();
    this._fxRoot.name = 'bossDeathFx';
    this._fxRoot.visible = false;
    this.group.add(this._fxRoot);

    /** Barrel FX (telegraph glows) — world-local offsets updated each frame */
    this._barrelRoot = new THREE.Group();
    this._barrelRoot.name = 'barrelFx';
    this.group.add(this._barrelRoot);

    this._glowL = this._makeBarrelGlow();
    this._glowR = this._makeBarrelGlow();
    this._barrelRoot.add(this._glowL, this._glowR);

    /** @type {SpriteAnimator | null} */
    this.animator = null;
    this._useSprites = false;
    this._skin = skin ?? null;
    this._barrels = {
      left: { xNorm: -0.32, yNorm: -0.32 },
      right: { xNorm: 0.32, yNorm: -0.32 },
    };

    this._deathT = 0;
    this._deathDuration = 1.15;
    /** @type {Array<{ mesh: THREE.Mesh, vx: number, vy: number, vz: number, life: number, maxLife: number, grow: number, kind: string }>} */
    this._burst = [];
    /** @type {Array<{ mesh: THREE.Mesh, vx: number, vy: number, vz: number, rx: number, ry: number, rz: number, life: number, maxLife: number, gravity: number }>} */
    this._debris = [];
    this._flashMesh = null;

    /** Pending laser fire requests consumed by CombatSystem */
    /** @type {Array<{ x: number, y: number, z: number, dirX: number, dirY: number }>} */
    this.pendingShots = [];

    this._hitAnimT = 0;
    this._attackAnimHold = false;

    if (skin) this.configureVisual(skin);
  }

  /**
   * @param {object} skin skin.enemies.stage1Boss
   */
  configureVisual(skin) {
    this._skin = skin;
    if (skin.barrels) {
      this._barrels = {
        left: { ...this._barrels.left, ...skin.barrels.left },
        right: { ...this._barrels.right, ...skin.barrels.right },
      };
    }
    this._worldSize = skin.worldSize ?? 4.2;
    this._tryInitSprites(skin);
  }

  /**
   * @param {object} sprites
   */
  _tryInitSprites(sprites) {
    if (!sprites?.fly?.url) return;
    if (this.animator) {
      this._visual.remove(this.animator.sprite);
      this.animator.dispose();
      this.animator = null;
    }

    const fly = new SpriteSheet({
      url: sprites.fly.url,
      cols: sprites.fly.cols ?? 4,
      rows: sprites.fly.rows ?? 1,
      frameCount: sprites.fly.frameCount ?? 4,
      fps: sprites.fly.fps ?? 8,
      loop: true,
    });
    const hit = new SpriteSheet({
      url: sprites.hit?.url ?? sprites.fly.url,
      cols: sprites.hit?.cols ?? 4,
      rows: sprites.hit?.rows ?? 1,
      frameCount: sprites.hit?.frameCount ?? 4,
      fps: sprites.hit?.fps ?? 10,
      loop: false,
    });
    const attack = new SpriteSheet({
      url: sprites.attack?.url ?? sprites.fly.url,
      cols: sprites.attack?.cols ?? 4,
      rows: sprites.attack?.rows ?? 1,
      frameCount: sprites.attack?.frameCount ?? 4,
      fps: sprites.attack?.fps ?? 8,
      loop: true,
    });

    hit.onComplete(() => {
      if (!this.alive || this.dying) return;
      if (this._weaponPhase === 'telegraph' || this._weaponPhase === 'burst') {
        this.animator?.play('attack', { restart: false });
      } else {
        this.animator?.play('fly', { restart: false });
      }
    });

    this.animator = new SpriteAnimator(
      { fly, hit, attack },
      'fly',
      this._worldSize,
    );
    this._visual.add(this.animator.sprite);
    this._useSprites = true;

    this.animator.whenReady().then(() => {
      if (this.alive && this.animator) {
        this.animator.play('fly', { restart: true });
      }
    });
  }

  _makeBarrelGlow() {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xff3344,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), mat);
    mesh.visible = false;
    // Soft outer halo
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xff8866,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), haloMat);
    mesh.add(halo);
    mesh.userData.halo = halo;
    mesh.userData.haloMat = haloMat;
    mesh.userData.mat = mat;
    return mesh;
  }

  /**
   * @param {object} opts
   * @param {number} opts.x
   * @param {number} opts.y
   * @param {{ minX: number, maxX: number, minY: number, maxY: number }} opts.bounds
   * @param {object} [opts.stats]
   */
  spawn(opts) {
    const stats = opts.stats ?? gameConfig.enemies.stage1Boss;
    const bounds = opts.bounds;
    const pfW = Math.max(1, bounds.maxX - bounds.minX);
    const frac = stats.screenWidthFraction ?? 0.3;
    this._worldSize = pfW * frac;
    if (this.animator) {
      this.animator.sprite.scale.set(this._worldSize, this._worldSize, 1);
      this.animator.worldSize = this._worldSize;
    }

    this.type = 'stage1Boss';
    this.alive = true;
    this.dying = false;
    this.age = 0;
    this.maxHealth = stats.health ?? 420;
    this.health = this.maxHealth;
    this.radius = (stats.radius ?? 0.42) * this._worldSize;
    this.scoreValue = stats.score ?? 500;
    this.contactDamage = stats.contactDamage ?? 22;
    this._hitFlash = 0;
    this._hitAnimT = 0;
    this._deathT = 0;
    this.pendingShots.length = 0;

    // Top band of playfield
    const bandMinF = stats.topBandMin ?? 0.62;
    const bandMaxF = stats.topBandMax ?? 0.92;
    const h = bounds.maxY - bounds.minY;
    this._bandMinY = bounds.minY + h * bandMinF;
    this._bandMaxY = bounds.minY + h * bandMaxF;
    this._halfW = pfW * 0.5;
    this._centerX = 0;

    const path = stats.path ?? {};
    this._xAmp = this._halfW * (path.xAmpFraction ?? 0.72);
    this._yAmp =
      ((this._bandMaxY - this._bandMinY) * 0.5) * (path.yAmpFraction ?? 0.55);
    this._pathSpeed = path.speed ?? 0.55;
    this._freqA = path.freqA ?? 0.7;
    this._freqB = path.freqB ?? 1.35;
    this._pathT = Math.random() * Math.PI * 2;
    this._pathPhase = Math.random() * Math.PI * 2;
    this._pathPhase2 = Math.random() * Math.PI * 2;
    this._reseedIn =
      (path.reseedMin ?? 4.5) +
      Math.random() * ((path.reseedMax ?? 8.5) - (path.reseedMin ?? 4.5));

    // Start weapon on cooldown so player gets a beat to react
    this._weaponPhase = 'cooldown';
    this._weaponT = 0.6;
    this._burstShotsFired = 0;
    this._burstNextShotAt = 0;
    this._burstAim = null;
    this._attackAnimHold = false;

    this._clearDeathFx();
    this._fxRoot.visible = false;
    this._visual.visible = true;
    this._setTelegraphGlow(0);

    const midY = (this._bandMinY + this._bandMaxY) * 0.5;
    this.group.position.set(opts.x ?? 0, opts.y ?? midY, opts.z ?? 0.15);
    this.group.visible = true;
    this.group.scale.setScalar(1);

    if (this.animator) {
      this.animator.play('fly', { restart: true });
    }
  }

  /**
   * @param {number} dt
   * @param {{ minX: number, maxX: number, minY: number, maxY: number }} bounds
   * @param {{ x: number, y: number } | null} target player focus-local pos
   * @returns {boolean} still active
   */
  update(dt, bounds, target = null) {
    if (this.dying) {
      return this._updateDeath(dt);
    }
    if (!this.alive) return false;

    this.age += dt;
    this._updatePath(dt, bounds);
    this._updateWeapon(dt, target);
    this._updateBarrels();
    this._updateHitFlash(dt);

    if (this.animator) {
      this.animator.update(dt);
      // Hit flash tint
      const mat = this.animator.sprite?.material;
      if (mat?.color) {
        if (this._hitFlash > 0) {
          const t = Math.min(1, this._hitFlash / 0.12);
          mat.color.setRGB(1, 1 - t * 0.55, 1 - t * 0.55);
        } else {
          mat.color.setHex(0xffffff);
        }
      }
    }

    // Gentle bob
    this._visual.position.z = Math.sin(this.age * 3.2) * 0.04;
    return true;
  }

  /**
   * Refresh top-band Y limits from the current view frustum so the boss
   * stays in the top half even if the camera / player shift slightly.
   * @param {{ minX: number, maxX: number, minY: number, maxY: number }} bounds
   */
  _refreshBand(bounds) {
    if (!bounds) return;
    const stats = gameConfig.enemies.stage1Boss ?? {};
    const bandMinF = stats.topBandMin ?? 0.52;
    const bandMaxF = stats.topBandMax ?? 0.9;
    const h = bounds.maxY - bounds.minY;
    this._bandMinY = bounds.minY + h * bandMinF;
    this._bandMaxY = bounds.minY + h * bandMaxF;
    const pfW = Math.max(1, bounds.maxX - bounds.minX);
    this._halfW = pfW * 0.5;
    const path = stats.path ?? {};
    this._xAmp = this._halfW * (path.xAmpFraction ?? 0.58);
    this._yAmp =
      ((this._bandMaxY - this._bandMinY) * 0.5) * (path.yAmpFraction ?? 0.4);
  }

  /**
   * @param {number} dt
   * @param {{ minX: number, maxX: number, minY: number, maxY: number }} bounds
   */
  _updatePath(dt, bounds) {
    const stats = gameConfig.enemies.stage1Boss;
    const path = stats?.path ?? {};
    this._refreshBand(bounds);
    this._pathT += dt * this._pathSpeed;
    this._reseedIn -= dt;
    if (this._reseedIn <= 0) {
      this._pathPhase += (Math.random() - 0.5) * 1.2;
      this._pathPhase2 += (Math.random() - 0.5) * 1.6;
      this._centerX = THREE.MathUtils.clamp(
        this._centerX + (Math.random() - 0.5) * this._halfW * 0.35,
        -this._halfW * 0.35,
        this._halfW * 0.35,
      );
      this._reseedIn =
        (path.reseedMin ?? 4.5) +
        Math.random() * ((path.reseedMax ?? 8.5) - (path.reseedMin ?? 4.5));
    }

    // Two out-of-phase loops → figure-eight-ish wandering
    const t = this._pathT;
    const x =
      this._centerX +
      Math.sin(t * this._freqA + this._pathPhase) * this._xAmp +
      Math.sin(t * this._freqB * 0.55 + this._pathPhase2) * this._xAmp * 0.28;
    const midY = (this._bandMinY + this._bandMaxY) * 0.5;
    const y =
      midY +
      Math.sin(t * this._freqB + this._pathPhase2) * this._yAmp +
      Math.cos(t * this._freqA * 0.8 + this._pathPhase) * this._yAmp * 0.35;

    // Keep the large sprite mostly on-screen (margin scales with size)
    const marginX = this._worldSize * 0.28;
    const marginY = this._worldSize * 0.18;
    const minX = (bounds?.minX ?? -8) + marginX;
    const maxX = (bounds?.maxX ?? 8) - marginX;
    const minY = Math.max(this._bandMinY, (bounds?.minY ?? -6) + marginY);
    const maxY = Math.min(this._bandMaxY, (bounds?.maxY ?? 6) - marginY);
    this.group.position.x = THREE.MathUtils.clamp(x, minX, maxX);
    this.group.position.y = THREE.MathUtils.clamp(y, minY, maxY);
  }

  /**
   * @param {number} dt
   * @param {{ x: number, y: number } | null} target
   */
  _updateWeapon(dt, target) {
    const wpn = gameConfig.enemies.stage1Boss?.weapon ?? {};
    const telegraphDur = wpn.telegraphDuration ?? 0.55;
    const burstCount = wpn.burstCount ?? 3;
    const burstDur = wpn.burstDuration ?? 0.42;
    const cooldown = wpn.cooldown ?? 2.0;
    const lockAim = wpn.lockBurstAim !== false;

    this._weaponT += dt;

    if (this._weaponPhase === 'cooldown') {
      this._setTelegraphGlow(0);
      if (this._weaponT >= cooldown) {
        this._weaponPhase = 'telegraph';
        this._weaponT = 0;
        this._burstShotsFired = 0;
        this._burstAim = null;
        if (this._hitAnimT <= 0) {
          this.animator?.play('attack', { restart: true });
        }
      }
      return;
    }

    if (this._weaponPhase === 'telegraph') {
      const u = Math.min(1, this._weaponT / telegraphDur);
      // Ease-in pulse so glow is obvious before shot 1
      const pulse = u * u * (0.75 + 0.25 * Math.sin(this._weaponT * 22));
      this._setTelegraphGlow(pulse);
      if (this._weaponT >= telegraphDur) {
        this._weaponPhase = 'burst';
        this._weaponT = 0;
        this._burstShotsFired = 0;
        this._burstNextShotAt = 0;
        this._burstAim = null;
        // First shot: aim at player and lock that direction for the whole burst
        this._fireBurstShot(target, { lock: lockAim, useLocked: false });
        this._burstShotsFired = 1;
        this._burstNextShotAt = burstDur / burstCount;
      }
      return;
    }

    if (this._weaponPhase === 'burst') {
      // Keep a small residual glow between shots
      const shotGap = burstDur / burstCount;
      const since = this._weaponT - (this._burstShotsFired - 1) * shotGap;
      const glow = Math.max(0, 1 - since / Math.max(0.08, shotGap * 0.45));
      this._setTelegraphGlow(0.25 + glow * 0.75);

      if (
        this._burstShotsFired < burstCount &&
        this._weaponT >= this._burstNextShotAt
      ) {
        // Follow-up shots: same original direction (no re-track)
        this._fireBurstShot(target, {
          lock: lockAim,
          useLocked: lockAim && !!this._burstAim,
        });
        this._burstShotsFired += 1;
        this._burstNextShotAt = this._burstShotsFired * shotGap;
      }

      if (this._burstShotsFired >= burstCount && this._weaponT >= burstDur) {
        this._weaponPhase = 'cooldown';
        this._weaponT = 0;
        this._burstAim = null;
        this._setTelegraphGlow(0);
        if (this._hitAnimT <= 0) {
          this.animator?.play('fly', { restart: false });
        }
      }
    }
  }

  /**
   * Aim direction from a barrel origin toward target (or straight down).
   * @param {{ x: number, y: number }} origin
   * @param {{ x: number, y: number } | null} target
   * @returns {{ dirX: number, dirY: number }}
   */
  _aimFrom(origin, target) {
    let dirX = 0;
    let dirY = -1;
    if (target) {
      dirX = target.x - origin.x;
      dirY = target.y - origin.y;
      const len = Math.hypot(dirX, dirY) || 1;
      dirX /= len;
      dirY /= len;
    }
    return { dirX, dirY };
  }

  /**
   * Queue laser spawns from both barrels.
   * Burst can lock aim on the first shot so all three volleys share that direction.
   * @param {{ x: number, y: number } | null} target
   * @param {{ lock?: boolean, useLocked?: boolean }} [opts]
   */
  _fireBurstShot(target, opts = {}) {
    const lock = opts.lock !== false;
    const useLocked = !!opts.useLocked && this._burstAim;
    const left = this.getBarrelWorldPos('left');
    const right = this.getBarrelWorldPos('right');

    let aimL;
    let aimR;
    if (useLocked) {
      aimL = this._burstAim.left;
      aimR = this._burstAim.right;
    } else {
      aimL = this._aimFrom(left, target);
      aimR = this._aimFrom(right, target);
      if (lock) {
        this._burstAim = {
          left: { ...aimL },
          right: { ...aimR },
        };
      }
    }

    for (const [origin, aim] of [
      [left, aimL],
      [right, aimR],
    ]) {
      this.pendingShots.push({
        x: origin.x,
        y: origin.y,
        z: origin.z,
        dirX: aim.dirX,
        dirY: aim.dirY,
      });
    }
    // Muzzle flash pop on glows
    this._setTelegraphGlow(1);
  }

  /**
   * @param {'left' | 'right'} side
   * @returns {{ x: number, y: number, z: number }}
   */
  getBarrelWorldPos(side) {
    const b = this._barrels[side] ?? { xNorm: 0, yNorm: -0.28 };
    const s = this._worldSize;
    return {
      x: this.group.position.x + (b.xNorm ?? 0) * s,
      y: this.group.position.y + (b.yNorm ?? 0) * s,
      z: this.group.position.z + 0.05,
    };
  }

  _updateBarrels() {
    const s = this._worldSize;
    const L = this._barrels.left;
    const R = this._barrels.right;
    this._glowL.position.set((L.xNorm ?? 0) * s, (L.yNorm ?? 0) * s, 0.08);
    this._glowR.position.set((R.xNorm ?? 0) * s, (R.yNorm ?? 0) * s, 0.08);
  }

  /**
   * @param {number} amount 0..1
   */
  _setTelegraphGlow(amount) {
    const a = Math.max(0, Math.min(1, amount));
    const wpn = gameConfig.enemies.stage1Boss?.weapon ?? {};
    const col = wpn.telegraphColor ?? 0xff3344;
    const maxS = wpn.telegraphMaxScale ?? 0.38;
    for (const g of [this._glowL, this._glowR]) {
      const mat = g.userData.mat;
      const haloMat = g.userData.haloMat;
      if (a <= 0.01) {
        g.visible = false;
        if (mat) mat.opacity = 0;
        if (haloMat) haloMat.opacity = 0;
        continue;
      }
      g.visible = true;
      g.scale.setScalar(0.35 + a * maxS * 2.2);
      if (mat) {
        mat.color.setHex(col);
        mat.opacity = 0.35 + a * 0.65;
      }
      if (haloMat) {
        haloMat.color.setHex(0xffaa66);
        haloMat.opacity = 0.15 + a * 0.45;
      }
    }
  }

  /** @param {number} dt */
  _updateHitFlash(dt) {
    if (this._hitFlash > 0) this._hitFlash -= dt;
    if (this._hitAnimT > 0) {
      this._hitAnimT -= dt;
    }
  }

  /**
   * @param {number} amount
   * @returns {boolean} true if killed
   */
  takeDamage(amount) {
    if (!this.alive || this.dying) return false;
    this.health -= amount;
    this._hitFlash = 0.14;
    this._hitAnimT = 0.35;
    this.animator?.play('hit', { restart: true });
    if (this.health <= 0) {
      this.startDeath();
      return true;
    }
    return false;
  }

  startDeath() {
    if (this.dying) return;
    this.alive = false;
    this.dying = true;
    this._deathT = 0;
    this._deathDuration =
      gameConfig.enemies.stage1Boss?.death?.duration ?? 1.15;
    this._setTelegraphGlow(0);
    this._visual.visible = false;
    this.pendingShots.length = 0;
    this._spawnDeathFx();
    this._fxRoot.visible = true;
  }

  kill() {
    this.alive = false;
    this.dying = false;
    this.pendingShots.length = 0;
    this._clearDeathFx();
    this._fxRoot.visible = false;
    this.group.visible = false;
    this._setTelegraphGlow(0);
  }

  _spawnDeathFx() {
    this._clearDeathFx();
    const colors =
      gameConfig.enemies.stage1Boss?.death?.colors ?? [
        0xc9a26a, 0x8a6a3e, 0x1a1218, 0x4a3428, 0xff4422, 0xffcc66, 0xe8e0d8,
      ];
    const s = this._worldSize * 0.35;

    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xfff0d0,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this._flashMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.35 * s, 12, 10),
      flashMat,
    );
    this._fxRoot.add(this._flashMesh);

    // Core fireball
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i === 0 ? 0xffffff : colors[4 + (i % 2)],
        transparent: true,
        opacity: 1,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.2 * s * (1 - i * 0.2), 10, 8),
        mat,
      );
      this._fxRoot.add(mesh);
      this._burst.push({
        mesh,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0.28 + i * 0.08,
        maxLife: 0.28 + i * 0.08,
        grow: 4.5 - i,
        kind: 'core',
      });
    }

    // Sparks
    for (let i = 0; i < 28; i++) {
      const ang = (i / 28) * Math.PI * 2 + Math.random() * 0.4;
      const elev = (Math.random() - 0.35) * 1.4;
      const speed = 3.5 + Math.random() * 6;
      const life = 0.35 + Math.random() * 0.45;
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 1,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.04 + Math.random() * 0.05, 5, 5),
        mat,
      );
      this._fxRoot.add(mesh);
      this._burst.push({
        mesh,
        vx: Math.cos(ang) * speed * Math.cos(elev),
        vy: Math.sin(elev) * speed * 0.9 + 0.5,
        vz: Math.sin(ang) * speed * Math.cos(elev) * 0.45,
        life,
        maxLife: life,
        grow: 0.3,
        kind: 'spark',
      });
    }

    // Smoke / wing dust
    for (let i = 0; i < 10; i++) {
      const life = 0.55 + Math.random() * 0.4;
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 ? 0x3a2a22 : 0x1a1218,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.14 + Math.random() * 0.12, 7, 6),
        mat,
      );
      const ang = Math.random() * Math.PI * 2;
      mesh.position.set(Math.cos(ang) * 0.1, (Math.random() - 0.5) * 0.1, 0);
      this._fxRoot.add(mesh);
      this._burst.push({
        mesh,
        vx: Math.cos(ang) * 1.2,
        vy: 0.4 + Math.random() * 0.8,
        vz: Math.sin(ang) * 0.5,
        life,
        maxLife: life,
        grow: 3.2,
        kind: 'smoke',
      });
    }

    // Brass / body debris chunks
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: colors[i % 4],
        roughness: 0.55,
        metalness: i < 6 ? 0.55 : 0.1,
        flatShading: true,
        transparent: true,
        opacity: 1,
      });
      const size = 0.08 * s + Math.random() * 0.14 * s;
      const mesh = new THREE.Mesh(
        i % 3 === 0
          ? new THREE.BoxGeometry(size, size * 0.6, size * 0.5)
          : new THREE.IcosahedronGeometry(size, 0),
        mat,
      );
      const ang = (i / 14) * Math.PI * 2 + Math.random() * 0.5;
      const speed = 2.2 + Math.random() * 4.5;
      const elev = (Math.random() - 0.15) * 1.4;
      mesh.position.set(
        Math.cos(ang) * 0.08,
        (Math.random() - 0.5) * 0.1,
        Math.sin(ang) * 0.05,
      );
      this._fxRoot.add(mesh);
      const life = 0.55 + Math.random() * 0.4;
      this._debris.push({
        mesh,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(elev) * speed * 0.75 + 1.4,
        vz: Math.sin(ang) * speed * 0.4,
        rx: (Math.random() - 0.5) * 14,
        ry: (Math.random() - 0.5) * 14,
        rz: (Math.random() - 0.5) * 14,
        life,
        maxLife: life,
        gravity: 8.5,
      });
    }
  }

  /**
   * @param {number} dt
   * @returns {boolean}
   */
  _updateDeath(dt) {
    this._deathT += dt;
    const t = this._deathT;

    if (this._flashMesh) {
      const u = Math.min(1, t / 0.22);
      this._flashMesh.scale.setScalar(0.5 + u * 4.5);
      this._flashMesh.material.opacity = Math.max(0, 0.95 * (1 - t / 0.4));
      if (t > 0.4) this._flashMesh.visible = false;
    }

    for (const p of this._burst) {
      p.life -= dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.vx *= 1 - 1.8 * dt;
      p.vy *= 1 - 1.2 * dt;
      p.vz *= 1 - 1.8 * dt;
      const u = Math.max(0, p.life / p.maxLife);
      p.mesh.material.opacity = p.kind === 'smoke' ? 0.5 * u : u;
      p.mesh.scale.setScalar(1 + (1 - u) * p.grow);
      p.mesh.visible = p.life > 0;
    }

    for (const d of this._debris) {
      d.life -= dt;
      d.vy -= d.gravity * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      d.mesh.rotation.x += d.rx * dt;
      d.mesh.rotation.y += d.ry * dt;
      d.mesh.rotation.z += d.rz * dt;
      const u = Math.max(0, d.life / d.maxLife);
      d.mesh.material.opacity = u;
      d.mesh.scale.setScalar(0.5 + 0.5 * u);
      d.mesh.visible = d.life > 0;
    }

    if (t >= this._deathDuration) {
      this.dying = false;
      this._clearDeathFx();
      this._fxRoot.visible = false;
      this.group.visible = false;
      return false;
    }
    return true;
  }

  _clearDeathFx() {
    while (this._fxRoot.children.length) {
      const child = this._fxRoot.children[0];
      this._fxRoot.remove(child);
      child.traverse?.((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
    }
    this._debris.length = 0;
    this._burst.length = 0;
    this._flashMesh = null;
  }

  get x() {
    return this.group.position.x;
  }
  get y() {
    return this.group.position.y;
  }
}
