import * as THREE from 'three';
import { gameConfig } from '../data/gameConfig.js';
import { SpriteSheet, SpriteAnimator } from '../core/SpriteSheet.js';
import { resolvePlayerSkin } from '../data/skins/playerSkins.js';

/**
 * Baby dragon — sprite sheets (back/top) with procedural geometry fallback.
 * Appearance packs (palette skins) live in playerSkins.js and can be swapped
 * at runtime via applyAppearance().
 */
export class Player {
  /**
   * @param {import('../data/skins/defaultSkin.js').defaultSkin} skin full world theme
   * @param {object} [appearance] player pack from playerSkins (optional)
   */
  constructor(skin, appearance) {
    this.skin = skin;
    this.maxHealth = gameConfig.player.maxHealth;
    this.health = this.maxHealth;
    this.radius = gameConfig.player.radius;
    this.moveSpeed = gameConfig.player.moveSpeed;

    this.currency = 0;
    this.distance = 0;

    this.group = new THREE.Group();
    this.group.name = 'player';

    this._useSprites = false;
    this._hitTimer = 0;
    this._invuln = 0;
    this.animator = null;
    this._proceduralRoot = new THREE.Group();
    this._proceduralRoot.name = 'procedural';
    this.group.add(this._proceduralRoot);

    this._bobPhase = 0;
    this._tiltX = 0;
    this._tiltZ = 0;

    /** @type {string} */
    this.appearanceId = '';
    const pack = appearance ?? resolvePlayerSkin(null);
    this.applyAppearance(pack);
  }

  /**
   * Swap dragon palette / sprite sheets. Safe to call from the title screen.
   * @param {object} pack player skin pack ({ id, procedural, sprites })
   */
  applyAppearance(pack) {
    if (!pack) return;
    this.appearanceId = pack.id ?? '';
    this.appearance = pack;

    // Procedural fallback mesh always rebuilds (cheap) so colors match
    this._clearProcedural();
    this._buildProceduralMesh(pack.procedural ?? this.skin.player.procedural);

    this._disposeSprites();
    this._tryInitSprites(pack.sprites ?? this.skin.player.sprites);
  }

  _clearProcedural() {
    const root = this._proceduralRoot;
    while (root.children.length) {
      const child = root.children[0];
      root.remove(child);
      child.traverse?.((obj) => {
        if (obj.geometry) obj.geometry.dispose?.();
        if (obj.material) {
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose?.());
          } else {
            obj.material.dispose?.();
          }
        }
      });
    }
    this.wingL = null;
    this.wingR = null;
    this._glow = null;
  }

  _disposeSprites() {
    if (this.animator) {
      this.group.remove(this.animator.sprite);
      this.animator.dispose();
      this.animator = null;
    }
    this._useSprites = false;
    this._proceduralRoot.visible = true;
  }

  /**
   * @param {object | undefined} sprites
   */
  _tryInitSprites(sprites) {
    if (!sprites?.fly?.url) return;

    try {
      const fly = new SpriteSheet({
        url: sprites.fly.url,
        cols: sprites.fly.cols ?? 4,
        rows: sprites.fly.rows ?? 1,
        frameCount: sprites.fly.frameCount ?? 4,
        fps: sprites.fly.fps ?? 10,
        loop: true,
      });
      const hit = new SpriteSheet({
        url: sprites.hit?.url ?? sprites.fly.url,
        cols: sprites.hit?.cols ?? 4,
        rows: sprites.hit?.rows ?? 1,
        frameCount: sprites.hit?.frameCount ?? 4,
        fps: sprites.hit?.fps ?? 12,
        loop: false,
      });

      hit.onComplete(() => {
        this.animator?.play('fly', { restart: false });
      });

      const size = sprites.worldSize ?? 1.8;
      this.animator = new SpriteAnimator({ fly, hit }, 'fly', size);
      this.group.add(this.animator.sprite);

      const loadToken = (this._spriteLoadToken = (this._spriteLoadToken ?? 0) + 1);
      this.animator
        .whenReady()
        .then(() => {
          // Ignore stale loads if the player cycled skins mid-load
          if (loadToken !== this._spriteLoadToken) return;
          this._useSprites = true;
          this._proceduralRoot.visible = false;
          this.animator.play('fly', { restart: true });
        })
        .catch((err) => {
          if (loadToken !== this._spriteLoadToken) return;
          console.warn('[Player] Sprite load failed, keeping procedural mesh', err);
          this._useSprites = false;
          this._proceduralRoot.visible = true;
        });
    } catch (err) {
      console.warn('[Player] Sprite init failed', err);
    }
  }

  /**
   * @param {object} p
   */
  _buildProceduralMesh(p) {
    const scale = p.scale ?? 1;
    const root = this._proceduralRoot;

    const bodyGeo = new THREE.ConeGeometry(0.55 * scale, 1.15 * scale, 5);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: p.bodyColor,
      roughness: 0.55,
      metalness: 0.05,
      flatShading: true,
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.rotation.x = Math.PI;
    body.position.y = 0.1;
    body.castShadow = true;
    root.add(body);

    const bellyGeo = new THREE.SphereGeometry(0.32 * scale, 8, 6);
    const bellyMat = new THREE.MeshStandardMaterial({
      color: p.bellyColor,
      roughness: 0.65,
      flatShading: true,
    });
    const belly = new THREE.Mesh(bellyGeo, bellyMat);
    belly.position.set(0, -0.05, 0.28 * scale);
    belly.scale.set(0.85, 1, 0.55);
    root.add(belly);

    const headGeo = new THREE.SphereGeometry(0.38 * scale, 8, 6);
    const head = new THREE.Mesh(headGeo, bodyMat);
    head.position.set(0, 0.55 * scale, 0.12 * scale);
    head.castShadow = true;
    root.add(head);

    const snoutGeo = new THREE.ConeGeometry(0.16 * scale, 0.28 * scale, 5);
    const snout = new THREE.Mesh(snoutGeo, bellyMat);
    snout.rotation.x = -Math.PI / 2;
    snout.position.set(0, 0.5 * scale, 0.38 * scale);
    root.add(snout);

    const eyeGeo = new THREE.SphereGeometry(0.07 * scale, 6, 6);
    const eyeMat = new THREE.MeshStandardMaterial({
      color: p.eyeColor,
      roughness: 0.3,
    });
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.12 * scale, 0.62 * scale, 0.4 * scale);
    eyeR.position.set(0.12 * scale, 0.62 * scale, 0.4 * scale);
    root.add(eyeL, eyeR);

    const hornGeo = new THREE.ConeGeometry(0.06 * scale, 0.22 * scale, 4);
    const hornMat = new THREE.MeshStandardMaterial({
      color: p.hornColor,
      roughness: 0.4,
      flatShading: true,
    });
    const hornL = new THREE.Mesh(hornGeo, hornMat);
    const hornR = new THREE.Mesh(hornGeo, hornMat);
    hornL.position.set(-0.14 * scale, 0.88 * scale, 0.05 * scale);
    hornR.position.set(0.14 * scale, 0.88 * scale, 0.05 * scale);
    hornL.rotation.z = 0.25;
    hornR.rotation.z = -0.25;
    root.add(hornL, hornR);

    const wingShape = (side) => {
      const geo = new THREE.BufferGeometry();
      const s = 0.9 * scale * side;
      const vertices = new Float32Array([
        0, 0.1, 0,
        s, 0.35, -0.1,
        s * 0.7, -0.25, -0.05,
      ]);
      geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
      geo.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({
        color: p.wingColor,
        roughness: 0.55,
        flatShading: true,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(side * 0.2 * scale, 0.15 * scale, -0.05);
      return mesh;
    };

    this.wingL = wingShape(-1);
    this.wingR = wingShape(1);
    root.add(this.wingL, this.wingR);

    const glowGeo = new THREE.SphereGeometry(0.2 * scale, 8, 8);
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xff8844,
      transparent: true,
      opacity: 0.35,
    });
    const glow = new THREE.Mesh(glowGeo, glowMat);
    glow.position.set(0, 0.05, 0.15);
    root.add(glow);
    this._glow = glow;

    root.rotation.x = -0.25;
  }

  /**
   * @param {number} dt
   * @param {{ moveX: number, moveY: number, touchTarget?: { x: number, y: number } | null }} input
   * @param {{ minX: number, maxX: number, minY: number, maxY: number } | { halfWidth: number, minY: number, maxY: number }} bounds
   * @param {number} scrollSpeed
   */
  update(dt, input, bounds, scrollSpeed) {
    const sp = this.moveSpeed;
    const prevX = this.group.position.x;
    const prevY = this.group.position.y;

    // Mobile follow-finger: snap to converted world target (set by Game).
    // Desktop / gamepad / keyboard: velocity axes as before.
    if (input.touchTarget) {
      this.group.position.x = input.touchTarget.x;
      this.group.position.y = input.touchTarget.y;
    } else {
      this.group.position.x += input.moveX * sp * dt;
      this.group.position.y += input.moveY * sp * dt;
    }

    // Prefer explicit edges (view frustum). halfWidth is a legacy fallback.
    const minX =
      bounds.minX ??
      -(bounds.halfWidth ?? gameConfig.playfield.halfWidth);
    const maxX =
      bounds.maxX ?? (bounds.halfWidth ?? gameConfig.playfield.halfWidth);
    const minY = bounds.minY;
    const maxY = bounds.maxY;

    this.group.position.x = THREE.MathUtils.clamp(
      this.group.position.x,
      minX,
      maxX,
    );
    this.group.position.y = THREE.MathUtils.clamp(
      this.group.position.y,
      minY,
      maxY,
    );

    // Bank from actual motion (works for both velocity and follow-finger)
    const inv = 1 / Math.max(dt * sp, 1e-4);
    let mx = input.touchTarget
      ? THREE.MathUtils.clamp((this.group.position.x - prevX) * inv, -1, 1)
      : input.moveX;
    let my = input.touchTarget
      ? THREE.MathUtils.clamp((this.group.position.y - prevY) * inv, -1, 1)
      : input.moveY;

    const bank = this._useSprites ? 0.22 : 0.45;
    const targetTiltZ = -mx * bank;
    const targetTiltX = this._useSprites
      ? my * 0.05
      : -0.25 + my * 0.15;
    this._tiltZ = THREE.MathUtils.damp(this._tiltZ, targetTiltZ, 8, dt);
    this._tiltX = THREE.MathUtils.damp(this._tiltX, targetTiltX, 8, dt);

    if (this._useSprites) {
      // Billboard sprite faces camera; only Z-roll for bank
      this.group.rotation.z = this._tiltZ;
      this.group.rotation.x = 0;
      this.animator?.update(dt);
      if (this._hitTimer > 0) {
        this._hitTimer -= dt;
      }
    } else {
      this.group.rotation.z = this._tiltZ;
      this.group.rotation.x = this._tiltX;
      this._bobPhase += dt * 10;
      const flap = Math.sin(this._bobPhase) * 0.35;
      if (this.wingL) this.wingL.rotation.z = flap;
      if (this.wingR) this.wingR.rotation.z = -flap;
      this.group.position.z = Math.sin(this._bobPhase * 0.5) * 0.08;
      if (this._glow) {
        this._glow.material.opacity = 0.25 + Math.sin(this._bobPhase * 1.5) * 0.1;
      }
    }

    if (this._invuln > 0) this._invuln -= dt;

    this.distance += scrollSpeed * dt + Math.max(0, my) * 2 * dt;
  }

  /**
   * @param {number} amount
   */
  heal(amount) {
    this.health = Math.min(this.maxHealth, this.health + amount);
  }

  /**
   * @param {number} amount
   * @returns {boolean} true if dead
   */
  damage(amount) {
    if (this._invuln > 0) return false;
    this.health = Math.max(0, this.health - amount);
    this._invuln = gameConfig.player.invulnDuration ?? 0.65;
    this.playHit();
    return this.health <= 0;
  }

  /** Trigger hit animation if sprites are loaded */
  playHit() {
    if (this._useSprites && this.animator) {
      this._hitTimer = 0.35;
      this.animator.play('hit', { restart: true });
    }
  }

  resetRun() {
    this.health = this.maxHealth;
    this.currency = 0;
    this.distance = 0;
    this.group.position.set(0, -2, 0);
    this._tiltX = this._useSprites ? 0 : -0.25;
    this._tiltZ = 0;
    this.group.rotation.set(this._tiltX, 0, 0);
    this._invuln = 0;
    this._hitTimer = 0;
    if (this._useSprites) {
      this.animator?.play('fly', { restart: true });
    }
  }
}
