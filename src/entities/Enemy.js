import * as THREE from 'three';
import { gameConfig } from '../data/gameConfig.js';

/**
 * Bat (and later enemy types). No projectiles for bats — contact damage only.
 *
 * Visual modes (from skin.enemies.bat):
 *   - mode: 'procedural'  — algorithmic mesh + wing flap + death burst (default when set)
 *   - mode: 'sprite'      — static texture (jpg/png) via ensureSprite
 *
 * Death: alive → dying (VFX) → pool release. Collisions only while alive.
 */
export class Enemy {
  constructor() {
    this.type = 'bat';
    this.alive = false;
    /** True while death burst is playing (not collidable, still updating). */
    this.dying = false;
    this.health = 1;
    this.maxHealth = 1;
    this.radius = 0.4;
    this.scoreValue = 10;
    this.contactDamage = 15;
    /** 'straight' | 'sine' */
    this.pattern = 'sine';
    this.speed = 3.5;
    this.age = 0;
    this._phase = 0;
    this._baseX = 0;
    this._hitFlash = 0;

    this.group = new THREE.Group();
    this.group.name = 'enemy';
    this.group.visible = false;

    /** @type {'procedural' | 'sprite' | 'none'} */
    this._visualMode = 'none';
    /** @type {THREE.Sprite | null} */
    this._sprite = null;
    this._useSprite = false;
    /** @type {THREE.SpriteMaterial | null} */
    this._flashMat = null;

    this._proceduralRoot = new THREE.Group();
    this._proceduralRoot.name = 'proceduralBat';
    this.group.add(this._proceduralRoot);

    /** @type {THREE.Group | null} */
    this.wingL = null;
    /** @type {THREE.Group | null} */
    this.wingR = null;
    /** @type {THREE.Mesh[]} */
    this._bodyParts = [];
    /** @type {THREE.MeshStandardMaterial[]} */
    this._procMats = [];

    /** Death VFX containers (reused) */
    this._fxRoot = new THREE.Group();
    this._fxRoot.name = 'deathFx';
    this._fxRoot.visible = false;
    this.group.add(this._fxRoot);

    /** @type {DebrisPiece[]} */
    this._debris = [];
    /** @type {BurstParticle[]} */
    this._burst = [];
    this._deathT = 0;
    this._deathDuration = 0.55;
    this._flashMesh = null;

    this._builtProcedural = false;
    this._procCfg = null;
  }

  /**
   * Configure visual from skin entry. Call once when enemy is created (pool factory).
   * @param {object} batSkin skin.enemies.bat
   */
  configureVisual(batSkin) {
    if (!batSkin) return;
    const mode = batSkin.mode ?? (batSkin.url ? 'sprite' : 'procedural');

    if (mode === 'procedural') {
      this._visualMode = 'procedural';
      this._procCfg = batSkin.procedural ?? {};
      if (!this._builtProcedural) {
        this._buildProceduralBat(this._procCfg);
        this._builtProcedural = true;
      }
      this._proceduralRoot.visible = true;
      if (this._sprite) this._sprite.visible = false;
      this._useSprite = false;
    } else if (mode === 'sprite' && batSkin.url) {
      this._visualMode = 'sprite';
      this.ensureSprite(batSkin.url, batSkin.worldSize ?? 1.2);
      // Keep procedural as fallback until texture loads
      if (!this._useSprite && !this._builtProcedural) {
        this._procCfg = batSkin.procedural ?? {};
        this._buildProceduralBat(this._procCfg);
        this._builtProcedural = true;
        this._proceduralRoot.visible = true;
      }
    } else {
      // No url, no explicit mode — always procedural
      this._visualMode = 'procedural';
      this._procCfg = batSkin.procedural ?? {};
      if (!this._builtProcedural) {
        this._buildProceduralBat(this._procCfg);
        this._builtProcedural = true;
      }
      this._proceduralRoot.visible = true;
    }
  }

  /**
   * Attach bat sprite from skin (shared texture ok — each enemy gets own material).
   * @param {string} url
   * @param {number} worldSize
   */
  ensureSprite(url, worldSize = 1.2) {
    if (this._sprite) return;
    const loader = new THREE.TextureLoader();
    loader.load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.magFilter = THREE.LinearFilter;
        tex.minFilter = THREE.LinearFilter;
        const mat = new THREE.SpriteMaterial({
          map: tex,
          transparent: true,
          depthWrite: false,
          alphaTest: 0.1,
        });
        this._flashMat = mat;
        const sprite = new THREE.Sprite(mat);
        sprite.scale.set(worldSize, worldSize, 1);
        this._sprite = sprite;
        this.group.add(sprite);
        // Only switch if still in sprite mode (procedural may have been chosen later)
        if (this._visualMode === 'sprite') {
          this._useSprite = true;
          this._proceduralRoot.visible = false;
          sprite.visible = true;
        } else {
          sprite.visible = false;
        }
      },
      undefined,
      () => {
        console.warn('[Enemy] Bat sprite failed to load, using procedural mesh');
        if (!this._builtProcedural) {
          this._buildProceduralBat(this._procCfg ?? {});
          this._builtProcedural = true;
        }
        this._visualMode = 'procedural';
        this._proceduralRoot.visible = true;
      },
    );
  }

  /**
   * Small readable bat: body, ears, eyes, membrane wings that flap.
   * Oriented for 3/4 camera (slight pitch so silhouette reads).
   * @param {object} p
   */
  _buildProceduralBat(p) {
    const root = this._proceduralRoot;
    while (root.children.length) root.remove(root.children[0]);
    this._bodyParts = [];
    this._procMats = [];

    const s = p.scale ?? 1;
    const bodyColor = p.bodyColor ?? 0x2b1f38;
    const wingColor = p.wingColor ?? 0x3d2a4f;
    const membraneColor = p.membraneColor ?? 0x4a3560;
    const eyeColor = p.eyeColor ?? 0xff3355;
    const earColor = p.earColor ?? 0x241830;
    const bellyColor = p.bellyColor ?? 0x4a3a55;

    const bodyMat = new THREE.MeshStandardMaterial({
      color: bodyColor,
      roughness: 0.72,
      metalness: 0.05,
      flatShading: true,
    });
    const wingMat = new THREE.MeshStandardMaterial({
      color: wingColor,
      roughness: 0.65,
      metalness: 0.02,
      flatShading: true,
      side: THREE.DoubleSide,
    });
    const membraneMat = new THREE.MeshStandardMaterial({
      color: membraneColor,
      roughness: 0.8,
      metalness: 0,
      flatShading: true,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
    });
    const earMat = new THREE.MeshStandardMaterial({
      color: earColor,
      roughness: 0.7,
      flatShading: true,
    });
    const bellyMat = new THREE.MeshStandardMaterial({
      color: bellyColor,
      roughness: 0.75,
      flatShading: true,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: eyeColor,
      emissive: eyeColor,
      emissiveIntensity: 0.55,
      roughness: 0.35,
    });
    this._procMats.push(bodyMat, wingMat, membraneMat, earMat, bellyMat, eyeMat);

    // --- Body: elongated / lean (real bats are furry tubes, not spheres) ---
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.155 * s, 8, 6),
      bodyMat,
    );
    // Narrow width/depth, longer along Y
    body.scale.set(0.72, 1.35, 0.78);
    body.position.y = -0.02 * s;
    body.castShadow = true;
    root.add(body);
    this._bodyParts.push(body);

    // Subtle belly (thin, not a potbelly)
    const belly = new THREE.Mesh(
      new THREE.SphereGeometry(0.07 * s, 6, 5),
      bellyMat,
    );
    belly.position.set(0, -0.02 * s, 0.1 * s);
    belly.scale.set(0.85, 1.15, 0.45);
    root.add(belly);
    this._bodyParts.push(belly);

    // Compact head (slightly fox-like, not apple-round)
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.1 * s, 7, 6),
      bodyMat,
    );
    head.position.set(0, 0.2 * s, 0.06 * s);
    head.scale.set(0.85, 0.95, 1.05);
    root.add(head);
    this._bodyParts.push(head);

    // Short snout — reads more “bat”, less “blob”
    const snout = new THREE.Mesh(
      new THREE.SphereGeometry(0.045 * s, 5, 4),
      bellyMat,
    );
    snout.position.set(0, 0.17 * s, 0.14 * s);
    snout.scale.set(0.75, 0.65, 1.1);
    root.add(snout);
    this._bodyParts.push(snout);

    // Tall thin ears (classic chiropteran)
    const earGeo = new THREE.ConeGeometry(0.032 * s, 0.2 * s, 4);
    const earL = new THREE.Mesh(earGeo, earMat);
    const earR = new THREE.Mesh(earGeo, earMat);
    earL.position.set(-0.055 * s, 0.34 * s, 0.02 * s);
    earR.position.set(0.055 * s, 0.34 * s, 0.02 * s);
    earL.rotation.z = 0.28;
    earR.rotation.z = -0.28;
    earL.rotation.x = -0.25;
    earR.rotation.x = -0.25;
    root.add(earL, earR);
    this._bodyParts.push(earL, earR);

    // Small glowing eyes
    const eyeGeo = new THREE.SphereGeometry(0.022 * s, 6, 5);
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.035 * s, 0.21 * s, 0.14 * s);
    eyeR.position.set(0.035 * s, 0.21 * s, 0.14 * s);
    root.add(eyeL, eyeR);
    this._bodyParts.push(eyeL, eyeR);

    // Tiny tucked feet
    const footGeo = new THREE.ConeGeometry(0.018 * s, 0.06 * s, 4);
    const footL = new THREE.Mesh(footGeo, earMat);
    const footR = new THREE.Mesh(footGeo, earMat);
    footL.position.set(-0.035 * s, -0.2 * s, 0.01 * s);
    footR.position.set(0.035 * s, -0.2 * s, 0.01 * s);
    footL.rotation.x = Math.PI;
    footR.rotation.x = Math.PI;
    root.add(footL, footR);
    this._bodyParts.push(footL, footR);

    // --- Wings dominate the silhouette (wide span vs lean body) ---
    this.wingL = this._makeWing(-1, s, wingMat, membraneMat);
    this.wingR = this._makeWing(1, s, wingMat, membraneMat);
    this.wingL.position.set(-0.07 * s, 0.06 * s, -0.02 * s);
    this.wingR.position.set(0.07 * s, 0.06 * s, -0.02 * s);
    root.add(this.wingL, this.wingR);

    // Slight pitch so silhouette reads under 3/4 camera
    root.rotation.x = -0.35;
    root.scale.setScalar(1);
  }

  /**
   * Bat wing: long arm bone + wide membrane (span >> body width).
   * @param {number} side -1 left, +1 right
   * @param {number} s scale
   * @param {THREE.Material} boneMat
   * @param {THREE.Material} membraneMat
   */
  _makeWing(side, s, boneMat, membraneMat) {
    const wing = new THREE.Group();
    wing.name = side < 0 ? 'wingL' : 'wingR';

    // Long thin leading bone (forearm)
    const bone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012 * s, 0.009 * s, 0.62 * s, 4),
      boneMat,
    );
    bone.rotation.z = side * (Math.PI / 2 + 0.08);
    bone.position.set(side * 0.28 * s, 0.1 * s, 0);
    wing.add(bone);
    this._bodyParts.push(bone);

    // Secondary finger bone (mid span)
    const finger = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008 * s, 0.006 * s, 0.38 * s, 4),
      boneMat,
    );
    finger.rotation.z = side * (Math.PI / 2 - 0.55);
    finger.position.set(side * 0.32 * s, -0.06 * s, 0.01 * s);
    wing.add(finger);
    this._bodyParts.push(finger);

    // Membrane — wide classic bat silhouette (outward + trailing edge down)
    const ox = side;
    const geo = new THREE.BufferGeometry();
    // Shoulder → wingtip → mid → trailing → near body
    const verts = new Float32Array([
      // upper lobe (to wingtip)
      0, 0.02 * s, 0,
      ox * 0.72 * s, 0.28 * s, -0.05 * s,
      ox * 0.55 * s, 0.02 * s, -0.03 * s,
      // mid lobe
      0, 0.02 * s, 0,
      ox * 0.55 * s, 0.02 * s, -0.03 * s,
      ox * 0.62 * s, -0.22 * s, 0.0,
      // trailing lobe
      0, 0.02 * s, 0,
      ox * 0.62 * s, -0.22 * s, 0.0,
      ox * 0.28 * s, -0.36 * s, 0.02 * s,
      // inner trailing (toward feet)
      0, 0.02 * s, 0,
      ox * 0.28 * s, -0.36 * s, 0.02 * s,
      ox * 0.06 * s, -0.22 * s, 0.02 * s,
    ]);
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    const membrane = new THREE.Mesh(geo, membraneMat);
    wing.add(membrane);
    this._bodyParts.push(membrane);

    // Finger tip joints (reads as structure at small scale)
    const tipGeo = new THREE.SphereGeometry(0.018 * s, 4, 4);
    const tips = [
      [ox * 0.72 * s, 0.28 * s, -0.05 * s],
      [ox * 0.62 * s, -0.22 * s, 0.0],
      [ox * 0.28 * s, -0.36 * s, 0.02 * s],
    ];
    for (const [x, y, z] of tips) {
      const tip = new THREE.Mesh(tipGeo, boneMat);
      tip.position.set(x, y, z);
      wing.add(tip);
      this._bodyParts.push(tip);
    }

    return wing;
  }

  /**
   * @param {object} opts
   * @param {string} [opts.type]
   * @param {number} opts.x
   * @param {number} opts.y
   * @param {number} [opts.z]
   * @param {'straight' | 'sine'} [opts.pattern]
   * @param {object} [opts.stats] from gameConfig.enemies.bat
   */
  spawn(opts) {
    const stats = opts.stats ?? gameConfig.enemies.bat;
    this.type = opts.type ?? 'bat';
    this.alive = true;
    this.dying = false;
    this.age = 0;
    this._phase = Math.random() * Math.PI * 2;
    this.maxHealth = stats.health;
    this.health = stats.health;
    this.radius = stats.radius;
    this.speed = stats.speed;
    this.scoreValue = stats.score;
    this.contactDamage = stats.contactDamage;
    this.pattern = opts.pattern ?? stats.pattern ?? 'sine';
    this._baseX = opts.x;
    this._hitFlash = 0;
    this._deathT = 0;

    this._clearDeathFx();
    this._fxRoot.visible = false;

    // Restore living visuals
    if (this._visualMode === 'sprite' && this._useSprite && this._sprite) {
      this._sprite.visible = true;
      this._proceduralRoot.visible = false;
    } else {
      this._proceduralRoot.visible = true;
      if (this._sprite) this._sprite.visible = false;
      this._resetProcMaterials();
    }

    this.group.position.set(opts.x, opts.y, opts.z ?? 0.1);
    this.group.rotation.set(0, 0, 0);
    this.group.visible = true;
    this.group.scale.setScalar(1);
    if (this._flashMat) {
      this._flashMat.color.setHex(0xffffff);
      this._flashMat.opacity = 1;
    }
  }

  _resetProcMaterials() {
    // Hit flash only tints body emissive; clear it on respawn
    if (this._bodyParts[0]?.material?.emissive) {
      this._bodyParts[0].material.emissive.setHex(0x000000);
    }
  }

  /**
   * @param {number} dt
   * @param {{ minY: number }} cull — kill if below view
   * @returns {boolean} still active (alive or dying with FX)
   */
  update(dt, cull) {
    if (this.dying) {
      return this._updateDeath(dt);
    }
    if (!this.alive) return false;

    this.age += dt;

    // Fly toward player (down the playfield, -Y)
    this.group.position.y -= this.speed * dt;

    if (this.pattern === 'sine') {
      const amp = gameConfig.enemies.bat.sineAmplitude ?? 1.4;
      const freq = gameConfig.enemies.bat.sineFrequency ?? 2.2;
      this.group.position.x =
        this._baseX + Math.sin(this.age * freq + this._phase) * amp;
    } else {
      this.group.position.x =
        this._baseX + Math.sin(this.age * 0.8 + this._phase) * 0.3;
    }

    // Gentle bob
    this.group.position.z = 0.1 + Math.sin(this.age * 6 + this._phase) * 0.06;

    // Wing flap (procedural)
    if (this._proceduralRoot.visible && this.wingL && this.wingR) {
      const flapSpeed = 16;
      const flap = Math.sin(this.age * flapSpeed + this._phase) * 0.72;
      // Up/down flap around local X (horizontal wing hinge)
      this.wingL.rotation.x = flap * 0.35;
      this.wingR.rotation.x = flap * 0.35;
      // Spread / fold around Z
      this.wingL.rotation.z = 0.15 + flap * 0.55;
      this.wingR.rotation.z = -0.15 - flap * 0.55;
      // Slight Y twist for organic motion
      this.wingL.rotation.y = 0.25 + Math.sin(this.age * flapSpeed * 0.5) * 0.12;
      this.wingR.rotation.y =
        -0.25 - Math.sin(this.age * flapSpeed * 0.5) * 0.12;
      // Tiny body roll with flap
      this._proceduralRoot.rotation.z =
        Math.sin(this.age * flapSpeed * 0.5 + this._phase) * 0.08;
    }

    if (this._hitFlash > 0) {
      this._hitFlash -= dt;
      const t = Math.max(0, this._hitFlash / 0.12);
      if (this._flashMat) {
        this._flashMat.color.setRGB(1, 1 - t * 0.5, 1 - t * 0.5);
      }
      if (this._proceduralRoot.visible && this._bodyParts[0]) {
        const bm = this._bodyParts[0].material;
        if (bm.emissive) {
          bm.emissive.setRGB(t * 0.9, t * 0.15, t * 0.15);
        }
      }
      if (this._hitFlash <= 0) {
        if (this._flashMat) this._flashMat.color.setHex(0xffffff);
        if (this._bodyParts[0]?.material?.emissive) {
          this._bodyParts[0].material.emissive.setHex(0x000000);
        }
      }
    }

    if (this.group.position.y < cull.minY) {
      this.kill();
      return false;
    }
    return true;
  }

  /**
   * @param {number} amount
   * @returns {boolean} true if killed by this hit
   */
  takeDamage(amount) {
    if (!this.alive || this.dying) return false;
    this.health -= amount;
    this._hitFlash = 0.12;
    if (this._flashMat) {
      this._flashMat.color.setRGB(1, 0.4, 0.4);
    }
    if (this._bodyParts[0]?.material?.emissive) {
      this._bodyParts[0].material.emissive.setRGB(0.9, 0.2, 0.15);
    }
    if (this.health <= 0) {
      this.startDeath();
      return true;
    }
    return false;
  }

  /**
   * Begin death sequence (explosion + debris). Entity stays active until FX ends.
   */
  startDeath() {
    if (this.dying) return;
    this.alive = false;
    this.dying = true;
    this._deathT = 0;
    this._deathDuration = 0.55;

    // Hide living presentation
    this._proceduralRoot.visible = false;
    if (this._sprite) this._sprite.visible = false;

    this._spawnDeathFx();
    this._fxRoot.visible = true;
  }

  /**
   * Immediate despawn (cull / pool reset) — no VFX.
   */
  kill() {
    this.alive = false;
    this.dying = false;
    this._clearDeathFx();
    this._fxRoot.visible = false;
    this.group.visible = false;
  }

  _spawnDeathFx() {
    this._clearDeathFx();

    const s = this._procCfg?.scale ?? 1;
    const bodyCol = this._procCfg?.bodyColor ?? 0x2b1f38;
    const wingCol = this._procCfg?.wingColor ?? 0x3d2a4f;
    const memCol = this._procCfg?.membraneColor ?? 0x4a3560;

    // --- Central flash ---
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xffaa44,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const flash = new THREE.Mesh(
      new THREE.SphereGeometry(0.15 * s, 8, 8),
      flashMat,
    );
    this._flashMesh = flash;
    this._fxRoot.add(flash);

    // Secondary white core
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xfff0c8,
      transparent: true,
      opacity: 1,
      depthWrite: false,
    });
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.08 * s, 6, 6),
      coreMat,
    );
    this._fxRoot.add(core);
    this._burst.push({
      mesh: core,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0.2,
      maxLife: 0.2,
      grow: 3.5,
      kind: 'core',
    });

    // --- Burst sparks (orange / yellow / red) ---
    const sparkColors = [0xff6622, 0xffcc33, 0xff3344, 0xffaa66, 0xffee88];
    const nSparks = 10;
    for (let i = 0; i < nSparks; i++) {
      const ang = (i / nSparks) * Math.PI * 2 + Math.random() * 0.4;
      const elev = (Math.random() - 0.35) * 1.2;
      const speed = 2.8 + Math.random() * 3.5;
      const life = 0.28 + Math.random() * 0.22;
      const mat = new THREE.MeshBasicMaterial({
        color: sparkColors[i % sparkColors.length],
        transparent: true,
        opacity: 1,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.04 + Math.random() * 0.035, 5, 5),
        mat,
      );
      mesh.position.set(0, 0, 0);
      this._fxRoot.add(mesh);
      this._burst.push({
        mesh,
        vx: Math.cos(ang) * speed * Math.cos(elev),
        vy: Math.sin(elev) * speed * 0.85 + 0.5,
        vz: Math.sin(ang) * speed * Math.cos(elev) * 0.5,
        life,
        maxLife: life,
        grow: 0.3,
        kind: 'spark',
      });
    }

    // Soft smoke puffs
    for (let i = 0; i < 4; i++) {
      const life = 0.4 + Math.random() * 0.2;
      const mat = new THREE.MeshBasicMaterial({
        color: 0x3a3048,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.1 + Math.random() * 0.06, 6, 6),
        mat,
      );
      const ang = Math.random() * Math.PI * 2;
      mesh.position.set(
        Math.cos(ang) * 0.05,
        (Math.random() - 0.5) * 0.08,
        Math.sin(ang) * 0.05,
      );
      this._fxRoot.add(mesh);
      this._burst.push({
        mesh,
        vx: Math.cos(ang) * 0.6,
        vy: 0.4 + Math.random() * 0.5,
        vz: Math.sin(ang) * 0.4,
        life,
        maxLife: life,
        grow: 2.2,
        kind: 'smoke',
      });
    }

    // --- Bat body pieces ---
    const pieceDefs = [
      { geo: new THREE.SphereGeometry(0.12 * s, 5, 4), color: bodyCol, scale: [1.1, 0.8, 0.9] },
      { geo: new THREE.SphereGeometry(0.08 * s, 5, 4), color: bodyCol, scale: [1, 1, 1] },
      { geo: new THREE.ConeGeometry(0.05 * s, 0.12 * s, 4), color: bodyCol, scale: [1, 1, 1] },
      { geo: new THREE.ConeGeometry(0.05 * s, 0.12 * s, 4), color: bodyCol, scale: [1, 1, 1] },
      // Wing shards
      { geo: this._wingShardGeo(s, -1), color: memCol, scale: [1, 1, 1] },
      { geo: this._wingShardGeo(s, 1), color: memCol, scale: [1, 1, 1] },
      { geo: this._wingShardGeo(s * 0.7, -1), color: wingCol, scale: [1, 1, 1] },
      { geo: this._wingShardGeo(s * 0.7, 1), color: wingCol, scale: [1, 1, 1] },
    ];

    for (let i = 0; i < pieceDefs.length; i++) {
      const def = pieceDefs[i];
      const mat = new THREE.MeshStandardMaterial({
        color: def.color,
        roughness: 0.7,
        flatShading: true,
        transparent: true,
        opacity: 1,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(def.geo, mat);
      mesh.scale.fromArray(def.scale);
      const ang = (i / pieceDefs.length) * Math.PI * 2 + Math.random() * 0.5;
      const speed = 2.2 + Math.random() * 3.2;
      const elev = (Math.random() - 0.2) * 1.4;
      mesh.position.set(
        Math.cos(ang) * 0.05,
        (Math.random() - 0.5) * 0.1,
        Math.sin(ang) * 0.04,
      );
      this._fxRoot.add(mesh);
      const life = 0.4 + Math.random() * 0.2;
      this._debris.push({
        mesh,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(elev) * speed * 0.7 + 1.2,
        vz: Math.sin(ang) * speed * 0.45,
        rx: (Math.random() - 0.5) * 14,
        ry: (Math.random() - 0.5) * 14,
        rz: (Math.random() - 0.5) * 14,
        life,
        maxLife: life,
        gravity: 6.5,
      });
    }

  }

  /**
   * Simple triangular wing fragment.
   * @param {number} s
   * @param {number} side
   */
  _wingShardGeo(s, side) {
    const geo = new THREE.BufferGeometry();
    const verts = new Float32Array([
      0, 0, 0,
      side * 0.38 * s, 0.14 * s, -0.03 * s,
      side * 0.3 * s, -0.2 * s, 0.01 * s,
    ]);
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    return geo;
  }

  /**
   * @param {number} dt
   * @returns {boolean} still playing
   */
  _updateDeath(dt) {
    this._deathT += dt;
    const t = this._deathT;

    // Expand / fade central flash
    if (this._flashMesh) {
      const u = Math.min(1, t / 0.18);
      const scale = 0.4 + u * 2.8;
      this._flashMesh.scale.setScalar(scale);
      this._flashMesh.material.opacity = Math.max(0, 0.9 * (1 - t / 0.28));
      if (t > 0.28) this._flashMesh.visible = false;
    }

    for (const p of this._burst) {
      p.life -= dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      // Drag
      p.vx *= 1 - 2.5 * dt;
      p.vy *= 1 - 1.5 * dt;
      p.vz *= 1 - 2.5 * dt;
      const u = Math.max(0, p.life / p.maxLife);
      p.mesh.material.opacity =
        p.kind === 'smoke' ? 0.4 * u : p.kind === 'core' ? u : u;
      const g = 1 + (1 - u) * p.grow;
      p.mesh.scale.setScalar(g);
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
      // Shrink slightly as they vanish
      const sc = 0.55 + 0.45 * u;
      d.mesh.scale.setScalar(sc);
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
    // Dispose meshes created for this burst (geometries may be shared for spheres — ok to dispose per instance for simplicity)
    while (this._fxRoot.children.length) {
      const child = this._fxRoot.children[0];
      this._fxRoot.remove(child);
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => m.dispose());
        } else {
          child.material.dispose();
        }
      }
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

/**
 * @typedef {{ mesh: THREE.Mesh, vx: number, vy: number, vz: number, rx: number, ry: number, rz: number, life: number, maxLife: number, gravity: number }} DebrisPiece
 * @typedef {{ mesh: THREE.Mesh, vx: number, vy: number, vz: number, life: number, maxLife: number, grow: number, kind: string }} BurstParticle
 */
