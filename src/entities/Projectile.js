import * as THREE from 'three';
import { gameConfig } from '../data/gameConfig.js';

/**
 * Player fireball — red sphere placeholder (sprite later).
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

    /** Velocity in focus-local space */
    this.vx = 0;
    this.vy = 0;

    const geo = new THREE.SphereGeometry(this.radius, 10, 8);
    const mat = new THREE.MeshBasicMaterial({
      color: cfg.color,
      transparent: true,
      opacity: 0.95,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.visible = false;
    this.mesh.name = 'fireball';

    // Soft outer glow (larger, translucent)
    const glowGeo = new THREE.SphereGeometry(this.radius * 1.55, 8, 6);
    const glowMat = new THREE.MeshBasicMaterial({
      color: cfg.glowColor ?? 0xff6622,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    this._glow = new THREE.Mesh(glowGeo, glowMat);
    this.mesh.add(this._glow);
  }

  /**
   * @param {number} x
   * @param {number} y
   * @param {number} z
   * @param {number} dirX unit direction X
   * @param {number} dirY unit direction Y
   * @param {{ damage?: number, weapon?: string, power?: number }} [opts]
   */
  spawn(x, y, z, dirX, dirY, opts = {}) {
    const cfg = gameConfig.projectile.fireball;
    this.alive = true;
    this.age = 0;
    this.radius = cfg.radius;
    this.speed = cfg.speed;
    this.damage = opts.damage ?? gameConfig.player.fireballDamage ?? cfg.damage;
    this.weapon = opts.weapon ?? 'fireball';
    const ref = gameConfig.audio?.power?.referenceDamage ?? 25;
    this.power = opts.power ?? this.damage / ref;
    this.lifetime = cfg.lifetime;
    this.vx = dirX * this.speed;
    this.vy = dirY * this.speed;
    this.mesh.position.set(x, y, z);
    this.mesh.visible = true;
    this.mesh.scale.setScalar(1);
  }

  /**
   * @param {number} dt
   * @returns {boolean} still alive
   */
  update(dt) {
    if (!this.alive) return false;
    this.age += dt;
    this.mesh.position.x += this.vx * dt;
    this.mesh.position.y += this.vy * dt;

    // Subtle pulse
    const pulse = 1 + Math.sin(this.age * 18) * 0.08;
    this.mesh.scale.setScalar(pulse);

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
