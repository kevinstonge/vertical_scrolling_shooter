import * as THREE from 'three';
import { gameConfig } from '../data/gameConfig.js';

/**
 * Projectiles: player fireball (sphere) or boss short red laser (elongated).
 * Travels in a straight line in focus-local space.
 */
export class Projectile {
  constructor() {
    const cfg = gameConfig.projectile.fireball;
    this.radius = cfg.radius;
    this.speed = cfg.speed;
    this.damage = cfg.damage;
    this.lifetime = cfg.lifetime;
    this.alive = false;
    this.age = 0;
    /** @type {string} weapon id for audio / VFX */
    this.weapon = 'fireball';
    /** Relative weapon power (1.0 = basic fireball damage) for SFX */
    this.power = 1;
    /** @type {'fireball' | 'bossLaser'} */
    this.kind = 'fireball';
    /** Who is hurt by this projectile */
    this.friendly = true;

    /** Velocity in focus-local space */
    this.vx = 0;
    this.vy = 0;

    this.mesh = new THREE.Group();
    this.mesh.name = 'projectile';
    this.mesh.visible = false;

    // --- Fireball visuals ---
    const ballMat = new THREE.MeshBasicMaterial({
      color: cfg.color,
      transparent: true,
      opacity: 0.95,
    });
    this._ball = new THREE.Mesh(
      new THREE.SphereGeometry(cfg.radius, 10, 8),
      ballMat,
    );
    this.mesh.add(this._ball);
    const glowMat = new THREE.MeshBasicMaterial({
      color: cfg.glowColor ?? 0xff6622,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    this._glow = new THREE.Mesh(
      new THREE.SphereGeometry(cfg.radius * 1.55, 8, 6),
      glowMat,
    );
    this._ball.add(this._glow);
    this._ballMat = ballMat;
    this._glowMat = glowMat;

    // --- Laser visuals (short red beam) ---
    const laserCfg = gameConfig.projectile.bossLaser ?? {};
    const len = laserCfg.length ?? 0.85;
    const rad = laserCfg.radius ?? 0.14;
    const laserMat = new THREE.MeshBasicMaterial({
      color: laserCfg.color ?? 0xff1a1a,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this._laserCore = new THREE.Mesh(
      new THREE.CylinderGeometry(rad * 0.35, rad * 0.45, len, 6, 1, true),
      laserMat,
    );
    // Cylinder default is Y-up; we'll orient with lookAt-style rotation
    this._laserCore.rotation.z = Math.PI / 2; // will re-orient on spawn
    this._laserGlow = new THREE.Mesh(
      new THREE.CylinderGeometry(rad * 0.85, rad, len * 1.05, 6, 1, true),
      new THREE.MeshBasicMaterial({
        color: laserCfg.glowColor ?? 0xff5533,
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this._laserGlow.rotation.z = Math.PI / 2;
    this._laserTip = new THREE.Mesh(
      new THREE.SphereGeometry(rad * 0.55, 8, 6),
      new THREE.MeshBasicMaterial({
        color: 0xffe0c0,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this._laserGroup = new THREE.Group();
    this._laserGroup.add(this._laserCore, this._laserGlow, this._laserTip);
    this._laserGroup.visible = false;
    this.mesh.add(this._laserGroup);

    this._laserMat = laserMat;
    this._dirX = 0;
    this._dirY = -1;
    /** Soft direction-only chase for boss lasers */
    this.homing = false;
    this.homingTurnRate = 0;
  }

  /**
   * @param {number} x
   * @param {number} y
   * @param {number} z
   * @param {number} dirX unit direction X
   * @param {number} dirY unit direction Y
   * @param {{ damage?: number, weapon?: string, power?: number, kind?: 'fireball' | 'bossLaser', friendly?: boolean, speed?: number, radius?: number, lifetime?: number, color?: number, glowColor?: number, homing?: boolean, homingTurnRate?: number }} [opts]
   */
  spawn(x, y, z, dirX, dirY, opts = {}) {
    const kind = opts.kind ?? 'fireball';
    this.kind = kind;
    this.alive = true;
    this.age = 0;
    this.friendly = opts.friendly !== false;
    this.weapon = opts.weapon ?? (kind === 'bossLaser' ? 'bossLaser' : 'fireball');
    this.homing = false;
    this.homingTurnRate = 0;

    if (kind === 'bossLaser') {
      const cfg = gameConfig.projectile.bossLaser ?? {};
      this.radius = opts.radius ?? cfg.radius ?? 0.14;
      this.speed = opts.speed ?? cfg.speed ?? 42;
      this.damage = opts.damage ?? cfg.damage ?? 18;
      this.lifetime = opts.lifetime ?? cfg.lifetime ?? 0.7;
      this.friendly = false;
      this.homing = opts.homing ?? cfg.homing ?? true;
      this.homingTurnRate =
        opts.homingTurnRate ?? cfg.homingTurnRate ?? 1.35;
      this._ball.visible = false;
      this._laserGroup.visible = true;
      if (opts.color != null) this._laserMat.color.setHex(opts.color);
      else this._laserMat.color.setHex(cfg.color ?? 0xff1a1a);
    } else {
      const cfg = gameConfig.projectile.fireball;
      this.radius = opts.radius ?? cfg.radius;
      this.speed = opts.speed ?? cfg.speed;
      this.damage =
        opts.damage ?? gameConfig.player.fireballDamage ?? cfg.damage;
      this.lifetime = opts.lifetime ?? cfg.lifetime;
      this.friendly = true;
      this._ball.visible = true;
      this._laserGroup.visible = false;
      this._ballMat.color.setHex(cfg.color);
      this._glowMat.color.setHex(cfg.glowColor ?? 0xff6622);
    }

    const ref = gameConfig.audio?.power?.referenceDamage ?? 25;
    this.power = opts.power ?? this.damage / ref;

    const len = Math.hypot(dirX, dirY) || 1;
    this._dirX = dirX / len;
    this._dirY = dirY / len;
    this.vx = this._dirX * this.speed;
    this.vy = this._dirY * this.speed;
    this.mesh.position.set(x, y, z);
    this.mesh.visible = true;
    this.mesh.scale.setScalar(1);

    if (kind === 'bossLaser') {
      this._orientLaser();
    }
  }

  _orientLaser() {
    // Cylinders are pre-rotated onto local +X; yaw the group to match velocity
    const ang = Math.atan2(this._dirY, this._dirX);
    this._laserGroup.rotation.z = ang;
    const halfLen =
      (gameConfig.projectile.bossLaser?.length ?? 0.85) * 0.5;
    // Tip at leading end in group-local +X
    this._laserTip.position.set(halfLen, 0, 0);
  }

  /**
   * @param {number} dt
   * @param {{ x: number, y: number } | null} [target] optional chase target (boss lasers)
   * @returns {boolean} still alive
   */
  update(dt, target = null) {
    if (!this.alive) return false;
    this.age += dt;

    // Direction-only soft chase: reorient toward target slowly; speed is fixed.
    if (
      this.homing &&
      this.kind === 'bossLaser' &&
      target &&
      this.homingTurnRate > 0
    ) {
      const dx = target.x - this.mesh.position.x;
      const dy = target.y - this.mesh.position.y;
      const len = Math.hypot(dx, dy);
      if (len > 1e-4) {
        const desiredX = dx / len;
        const desiredY = dy / len;
        const curAng = Math.atan2(this._dirY, this._dirX);
        const desAng = Math.atan2(desiredY, desiredX);
        let dAng = desAng - curAng;
        while (dAng > Math.PI) dAng -= Math.PI * 2;
        while (dAng < -Math.PI) dAng += Math.PI * 2;
        const maxTurn = this.homingTurnRate * dt;
        const turn = Math.max(-maxTurn, Math.min(maxTurn, dAng));
        const newAng = curAng + turn;
        this._dirX = Math.cos(newAng);
        this._dirY = Math.sin(newAng);
        this.vx = this._dirX * this.speed;
        this.vy = this._dirY * this.speed;
        this._orientLaser();
      }
    }

    this.mesh.position.x += this.vx * dt;
    this.mesh.position.y += this.vy * dt;

    if (this.kind === 'bossLaser') {
      // Slight trail pulse
      const pulse = 1 + Math.sin(this.age * 40) * 0.06;
      this._laserGroup.scale.set(pulse, pulse, 1);
      // Fade near end of life
      const u = 1 - this.age / Math.max(0.01, this.lifetime);
      this._laserMat.opacity = 0.55 + 0.4 * Math.max(0, u);
    } else {
      const pulse = 1 + Math.sin(this.age * 18) * 0.08;
      this._ball.scale.setScalar(pulse);
    }

    if (this.age >= this.lifetime) {
      this.kill();
      return false;
    }
    return true;
  }

  kill() {
    this.alive = false;
    this.mesh.visible = false;
  }

  get x() {
    return this.mesh.position.x;
  }
  get y() {
    return this.mesh.position.y;
  }
}
