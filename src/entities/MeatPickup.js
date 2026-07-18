import * as THREE from 'three';
import { gameConfig } from '../data/gameConfig.js';

/**
 * Meat powerup — raw-steak red flesh with a black bat-skin edge, neon-purple pulse glow.
 * Restores a small amount of health on pickup. Simple flat-shaded vector look.
 */
export class MeatPickup {
  constructor() {
    const cfg = gameConfig.collectibles.meat;

    this.alive = false;
    this.age = 0;
    this.healAmount = cfg.baseHeal;
    this.radius = cfg.radius;
    this.lifetime = cfg.lifetime;
    this._scale = 1;
    this._vx = 0;
    this._vy = 0;
    this._phase = 0;

    this.group = new THREE.Group();
    this.group.name = 'meatPickup';
    this.group.visible = false;

    this._visual = new THREE.Group();
    this._visual.name = 'meatVisual';
    this.group.add(this._visual);

    this._buildMeatMesh(cfg);
  }

  /**
   * Flat-shaded chunk: raw-steak red body + black skin strip on one long edge.
   * Base mesh is intentionally small; spawn scale clamps keep even big heals snack-sized.
   * @param {typeof gameConfig.collectibles.meat} cfg
   */
  _buildMeatMesh(cfg) {
    // --- Soft powerup glow (behind meat) ---
    const glowGeo = new THREE.SphereGeometry(0.28, 12, 10);
    const glowMat = new THREE.MeshBasicMaterial({
      color: cfg.glowColor,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
    this._glow = new THREE.Mesh(glowGeo, glowMat);
    this._glow.position.z = -0.02;
    this._visual.add(this._glow);

    // Outer halo for "powerup" readability
    const haloGeo = new THREE.SphereGeometry(0.36, 10, 8);
    const haloMat = new THREE.MeshBasicMaterial({
      color: cfg.glowColor,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    this._halo = new THREE.Mesh(haloGeo, haloMat);
    this._halo.position.z = -0.04;
    this._visual.add(this._halo);

    // --- Main flesh chunk (irregular meaty blob) ---
    const fleshGeo = new THREE.SphereGeometry(0.14, 6, 5);
    const fleshMat = new THREE.MeshBasicMaterial({
      color: cfg.fleshColor,
    });
    this._flesh = new THREE.Mesh(fleshGeo, fleshMat);
    // Flatten / stretch into a chunk rather than a ball
    this._flesh.scale.set(1.15, 0.72, 0.85);
    this._flesh.rotation.z = 0.35;
    this._visual.add(this._flesh);

    // Deeper red underside for volume without lighting
    const deepGeo = new THREE.SphereGeometry(0.1, 5, 4);
    const deepMat = new THREE.MeshBasicMaterial({
      color: cfg.fleshDeep,
    });
    const deep = new THREE.Mesh(deepGeo, deepMat);
    deep.scale.set(1.05, 0.55, 0.7);
    deep.position.set(0.012, -0.04, 0.025);
    deep.rotation.z = 0.4;
    this._visual.add(deep);

    // Small highlight facet (raw steak sheen — brighter red, not pink)
    const hiGeo = new THREE.SphereGeometry(0.045, 4, 3);
    const hiMat = new THREE.MeshBasicMaterial({
      color: cfg.fleshHighlight ?? 0xd44a42,
    });
    const highlight = new THREE.Mesh(hiGeo, hiMat);
    highlight.scale.set(1.2, 0.5, 0.6);
    highlight.position.set(-0.038, 0.038, 0.075);
    this._visual.add(highlight);

    // --- Bat-skin edge (near-black strip along one side) ---
    const skinGeo = new THREE.CapsuleGeometry(0.035, 0.18, 3, 6);
    const skinMat = new THREE.MeshBasicMaterial({
      color: cfg.skinColor,
    });
    this._skin = new THREE.Mesh(skinGeo, skinMat);
    this._skin.scale.set(0.85, 1, 0.55);
    this._skin.position.set(0.1, 0.012, 0.012);
    this._skin.rotation.z = -0.55;
    this._visual.add(this._skin);

    // Slightly lighter rim so the skin reads as a peel edge
    const rimGeo = new THREE.CapsuleGeometry(0.022, 0.14, 2, 5);
    const rimMat = new THREE.MeshBasicMaterial({
      color: cfg.skinEdge,
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.scale.set(0.7, 1, 0.45);
    rim.position.set(0.075, 0.025, 0.05);
    rim.rotation.z = -0.55;
    this._visual.add(rim);

    // Tiny membrane flap on the skin edge (reads as leftover bat wing scrap)
    const flapShape = new THREE.Shape();
    flapShape.moveTo(0, 0);
    flapShape.quadraticCurveTo(0.08, 0.035, 0.1, -0.025);
    flapShape.quadraticCurveTo(0.05, -0.05, 0, -0.012);
    flapShape.closePath();
    const flapGeo = new THREE.ShapeGeometry(flapShape);
    const flapMat = new THREE.MeshBasicMaterial({
      color: cfg.skinEdge,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    const flap = new THREE.Mesh(flapGeo, flapMat);
    flap.position.set(0.09, -0.012, 0.038);
    flap.rotation.z = -0.3;
    flap.scale.set(0.7, 0.7, 1);
    this._visual.add(flap);

    // Slight tilt so it reads under the 3/4 camera
    this._visual.rotation.x = -0.35;
  }

  /**
   * @param {number} x
   * @param {number} y
   * @param {number} z
   * @param {{ healAmount: number, scale?: number }} opts
   */
  spawn(x, y, z, opts) {
    const cfg = gameConfig.collectibles.meat;
    this.alive = true;
    this.age = 0;
    this.healAmount = opts.healAmount;
    this.lifetime = cfg.lifetime;
    this._phase = Math.random() * Math.PI * 2;
    /** @type {number} last "full" popup time (ms); 0 = never */
    this._fullPopupAt = 0;

    // Scale from heal value; visualSize shrinks all pieces (max still snack-sized)
    const ratio = opts.scale ?? this.healAmount / (cfg.baseHeal || 1);
    const visualSize = cfg.visualSize ?? 0.55;
    this._scale = THREE.MathUtils.clamp(
      ratio * visualSize,
      cfg.minScale ?? 0.38,
      cfg.maxScale ?? 0.78,
    );
    this.radius = cfg.radius * this._scale;

    // Pop slightly outward + drift; fall slowly down the playfield
    const ang = Math.random() * Math.PI * 2;
    const pop = 0.6 + Math.random() * 0.8;
    this._vx = Math.cos(ang) * pop * 0.55 + (Math.random() - 0.5) * cfg.driftSpeed;
    this._vy = -cfg.fallSpeed + Math.sin(ang) * 0.3;

    this.group.position.set(x, y, z);
    this.group.scale.setScalar(this._scale);
    this.group.rotation.z = (Math.random() - 0.5) * 0.8;
    this.group.visible = true;

    // Reset glow materials (pool reuse)
    if (this._glow?.material) {
      this._glow.material.color.setHex(cfg.glowColor);
      this._glow.material.opacity = 0.38;
    }
    if (this._halo?.material) {
      this._halo.material.color.setHex(cfg.glowColor);
      this._halo.material.opacity = 0.14;
    }
  }

  /**
   * @param {number} dt
   * @param {{ minY: number }} cull
   * @returns {boolean} still active
   */
  update(dt, cull) {
    if (!this.alive) return false;

    const cfg = gameConfig.collectibles.meat;
    this.age += dt;

    // Ease horizontal drift to a gentle sway; keep falling
    this._vx *= Math.pow(0.25, dt); // damp pop
    this._vy = THREE.MathUtils.damp(this._vy, -cfg.fallSpeed, 2.5, dt);

    this.group.position.x += this._vx * dt;
    this.group.position.y += this._vy * dt;

    // Bob + slow spin
    const bob = Math.sin(this.age * cfg.bobSpeed + this._phase) * cfg.bobAmp;
    this.group.position.z = 0.15 + bob;
    this.group.rotation.z += dt * 0.55;

    // Pulsing neon glow (scale + opacity)
    const pulse =
      0.5 + 0.5 * Math.sin(this.age * cfg.glowPulseSpeed + this._phase);
    const glowScale = 1 + pulse * 0.22;
    if (this._glow) {
      this._glow.scale.setScalar(glowScale);
      this._glow.material.opacity = 0.22 + pulse * 0.32;
    }
    if (this._halo) {
      this._halo.scale.setScalar(0.95 + pulse * 0.28);
      this._halo.material.opacity = 0.08 + pulse * 0.14;
    }
    // Subtle meat scale breathe so the powerup feels alive
    const breathe = 1 + pulse * 0.06;
    this._visual.scale.setScalar(breathe);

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
