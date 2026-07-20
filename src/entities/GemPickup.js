import * as THREE from 'three';
import { gameConfig } from '../data/gameConfig.js';

/**
 * Currency gem — crystal diamond with cyan glow. Awards player.currency on pickup.
 */
export class GemPickup {
  constructor() {
    const cfg = gameConfig.collectibles.gem;

    this.alive = false;
    this.age = 0;
    this.value = cfg?.baseValue ?? 1;
    this.radius = cfg?.radius ?? 0.18;
    this.lifetime = cfg?.lifetime ?? 16;
    this._scale = 1;
    this._vx = 0;
    this._vy = 0;
    this._phase = 0;

    this.group = new THREE.Group();
    this.group.name = 'gemPickup';
    this.group.visible = false;

    this._visual = new THREE.Group();
    this._visual.name = 'gemVisual';
    this.group.add(this._visual);

    this._buildGemMesh(cfg ?? {});
  }

  /**
   * Faceted diamond crystal + soft cyan halo.
   * @param {typeof gameConfig.collectibles.gem} cfg
   */
  _buildGemMesh(cfg) {
    const color = cfg.color ?? 0x5ad4ff;
    const deep = cfg.colorDeep ?? 0x1a7ab8;
    const hi = cfg.colorHighlight ?? 0xc8f4ff;
    const glow = cfg.glowColor ?? 0x6ee8ff;

    // Soft powerup glow
    const glowGeo = new THREE.SphereGeometry(0.26, 12, 10);
    const glowMat = new THREE.MeshBasicMaterial({
      color: glow,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
    });
    this._glow = new THREE.Mesh(glowGeo, glowMat);
    this._glow.position.z = -0.02;
    this._visual.add(this._glow);

    const haloGeo = new THREE.SphereGeometry(0.34, 10, 8);
    const haloMat = new THREE.MeshBasicMaterial({
      color: glow,
      transparent: true,
      opacity: 0.15,
      depthWrite: false,
    });
    this._halo = new THREE.Mesh(haloGeo, haloMat);
    this._halo.position.z = -0.04;
    this._visual.add(this._halo);

    // Main diamond (octahedron = classic gem silhouette)
    const gemMat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.25,
      metalness: 0.35,
      flatShading: true,
      emissive: color,
      emissiveIntensity: 0.22,
    });
    this._gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), gemMat);
    this._gem.scale.set(0.85, 1.15, 0.85);
    this._gem.rotation.y = Math.PI / 4;
    this._visual.add(this._gem);

    // Deeper facet for volume
    const deepMat = new THREE.MeshStandardMaterial({
      color: deep,
      roughness: 0.4,
      metalness: 0.25,
      flatShading: true,
    });
    const deepMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.09, 0),
      deepMat,
    );
    deepMesh.position.set(0.02, -0.03, 0.03);
    deepMesh.scale.set(0.9, 1.0, 0.8);
    this._visual.add(deepMesh);

    // Bright top sparkle
    const hiMat = new THREE.MeshBasicMaterial({
      color: hi,
      transparent: true,
      opacity: 0.85,
    });
    const sparkle = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.04, 0),
      hiMat,
    );
    sparkle.position.set(-0.02, 0.08, 0.06);
    sparkle.scale.set(1, 0.7, 0.8);
    this._visual.add(sparkle);

    this._visual.rotation.x = -0.4;
  }

  /**
   * @param {number} x
   * @param {number} y
   * @param {number} z
   * @param {{ value: number, scale?: number }} opts
   */
  spawn(x, y, z, opts) {
    const cfg = gameConfig.collectibles.gem;
    this.alive = true;
    this.age = 0;
    this.value = Math.max(1, Math.round(opts.value ?? cfg.baseValue ?? 1));
    this.lifetime = cfg.lifetime ?? 16;
    this._phase = Math.random() * Math.PI * 2;

    const ratio = opts.scale ?? this.value / (cfg.baseValue || 1);
    const visualSize = cfg.visualSize ?? 0.62;
    this._scale = THREE.MathUtils.clamp(
      ratio * visualSize * 0.55 + visualSize * 0.45,
      cfg.minScale ?? 0.48,
      cfg.maxScale ?? 0.95,
    );
    this.radius = (cfg.radius ?? 0.18) * this._scale;

    const ang = Math.random() * Math.PI * 2;
    const pop = 0.7 + Math.random() * 0.9;
    this._vx =
      Math.cos(ang) * pop * 0.5 +
      (Math.random() - 0.5) * (cfg.driftSpeed ?? 0.4);
    this._vy = -(cfg.fallSpeed ?? 1.35) + Math.sin(ang) * 0.25;

    this.group.position.set(x, y, z);
    this.group.scale.setScalar(this._scale);
    this.group.rotation.z = (Math.random() - 0.5) * 0.5;
    this.group.visible = true;

    if (this._glow?.material) {
      this._glow.material.color.setHex(cfg.glowColor ?? 0x6ee8ff);
      this._glow.material.opacity = 0.4;
    }
    if (this._halo?.material) {
      this._halo.material.color.setHex(cfg.glowColor ?? 0x6ee8ff);
      this._halo.material.opacity = 0.15;
    }
  }

  /**
   * @param {number} dt
   * @param {{ minY: number }} cull
   * @returns {boolean}
   */
  update(dt, cull) {
    if (!this.alive) return false;

    const cfg = gameConfig.collectibles.gem;
    this.age += dt;

    this._vx *= Math.pow(0.25, dt);
    this._vy = THREE.MathUtils.damp(
      this._vy,
      -(cfg.fallSpeed ?? 1.35),
      2.5,
      dt,
    );

    this.group.position.x += this._vx * dt;
    this.group.position.y += this._vy * dt;

    const bob =
      Math.sin(this.age * (cfg.bobSpeed ?? 4.2) + this._phase) *
      (cfg.bobAmp ?? 0.07);
    this.group.position.z = 0.18 + bob;
    // Slow tumble — crystals catch light
    this.group.rotation.y += dt * 1.6;
    this.group.rotation.z += dt * 0.4;

    const pulse =
      0.5 +
      0.5 * Math.sin(this.age * (cfg.glowPulseSpeed ?? 5.6) + this._phase);
    if (this._glow) {
      this._glow.scale.setScalar(1 + pulse * 0.24);
      this._glow.material.opacity = 0.24 + pulse * 0.28;
    }
    if (this._halo) {
      this._halo.scale.setScalar(0.95 + pulse * 0.3);
      this._halo.material.opacity = 0.08 + pulse * 0.14;
    }
    if (this._gem) {
      this._visual.scale.setScalar(1 + pulse * 0.07);
    }

    if (this.age >= this.lifetime || this.group.position.y < cull.minY) {
      this.kill();
      return false;
    }
    return true;
  }

  kill() {
    this.alive = false;
    this.group.visible = false;
  }

  get x() {
    return this.group.position.x;
  }
  get y() {
    return this.group.position.y;
  }
}
