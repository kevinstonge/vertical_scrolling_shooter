import * as THREE from 'three';
import { gameConfig } from '../data/gameConfig.js';

/**
 * Floating rock obstacle — map-stationary (drifts top→bottom with scroll).
 * Procedural irregular gray stone with angry face. Fireballs damage it;
 * body contact damages the player only (rock is unharmed).
 *
 * Lifecycle mirrors Enemy: alive → dying (debris burst) → pool release.
 */
export class RockEnemy {
  constructor() {
    this.type = 'rock';
    this.alive = false;
    this.dying = false;
    this.health = 1;
    this.maxHealth = 1;
    this.radius = 0.55;
    this.scoreValue = 25;
    this.contactDamage = 18;
    this.speed = 6;
    this.age = 0;
    this._phase = 0;
    this._hitFlash = 0;
    this._scale = 1;
    /** Body collision never damages rocks (CombatSystem checks this). */
    this.invulnerableToBody = true;
    /** Rocks never dive-bomb; keep API compatible with bat collision branch. */
    this.isDiveBombing = false;
    this.canDiveBomb = false;

    this.group = new THREE.Group();
    this.group.name = 'rockEnemy';
    this.group.visible = false;

    this._visual = new THREE.Group();
    this._visual.name = 'rockVisual';
    this.group.add(this._visual);

    this._fxRoot = new THREE.Group();
    this._fxRoot.name = 'rockDeathFx';
    this._fxRoot.visible = false;
    this.group.add(this._fxRoot);

    /** @type {THREE.MeshStandardMaterial[]} */
    this._mats = [];
    /** @type {THREE.Mesh | null} */
    this._bodyMesh = null;
    /** @type {THREE.Mesh | null} */
    this._bodyDark = null;
    /** @type {THREE.Mesh | null} */
    this._bodyLight = null;
    /** @type {THREE.MeshStandardMaterial | null} */
    this._bodyMat = null;

    this._procCfg = null;
    this._built = false;

    /** @type {import('./Enemy.js').DebrisPiece[]} */
    this._debris = [];
    /** @type {import('./Enemy.js').BurstParticle[]} */
    this._burst = [];
    this._deathT = 0;
    this._deathDuration = 0.55;
    this._flashMesh = null;

    this._liveColors = {
      body: 0x6a6e74,
      dark: 0x3e4248,
      light: 0x8a9098,
    };
  }

  /**
   * @param {object} [rockSkin] skin.enemies.rock
   */
  configureVisual(rockSkin) {
    this._procCfg = rockSkin?.procedural ?? rockSkin ?? {};
    if (!this._built) {
      this._buildProceduralRock(this._procCfg, 1, 0.42, 1);
      this._built = true;
    }
  }

  /**
   * Seeded-ish PRNG from a float seed (spawn seed).
   * @param {number} seed
   */
  _rng(seed) {
    let s = (seed * 10000) | 0;
    return () => {
      s = (s * 1664525 + 1013904223) | 0;
      return (s >>> 0) / 4294967296;
    };
  }

  /**
   * Cartoony rock: one simple lumpy body + bold outlined angry face.
   * Kept deliberately uncluttered so eyes/mouth read at game scale.
   * @param {object} p
   * @param {number} scale
   * @param {number} bumpiness 0..1
   * @param {number} seed
   */
  _buildProceduralRock(p, scale, bumpiness, seed) {
    while (this._visual.children.length) {
      const c = this._visual.children[0];
      this._visual.remove(c);
      if (c.geometry) c.geometry.dispose();
    }
    for (const m of this._mats) m.dispose();
    this._mats = [];

    const rand = this._rng(seed);
    const s = (p.scale ?? 1) * scale;
    const bodyColor = p.bodyColor ?? 0x7a8088;
    const bodyDark = p.bodyDark ?? 0x4a5058;
    const bodyLight = p.bodyLight ?? 0x9aa0a8;
    const eyeColor = p.eyeColor ?? 0xff2244;
    const outlineColor = p.outlineColor ?? 0x1a1c22;
    const mouthColor = p.mouthColor ?? 0x1a1c22;
    const browColor = p.browColor ?? 0x2a2e36;

    this._liveColors = { body: bodyColor, dark: bodyDark, light: bodyLight };

    // Flat, readable materials (cartoon stone, not photo-real grit)
    const bodyMat = new THREE.MeshStandardMaterial({
      color: bodyColor,
      roughness: 0.88,
      metalness: 0.02,
      flatShading: true,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: bodyDark,
      roughness: 0.9,
      metalness: 0,
      flatShading: true,
    });
    const outlineMat = new THREE.MeshBasicMaterial({
      color: outlineColor,
      side: THREE.DoubleSide,
    });
    const toothMat = new THREE.MeshBasicMaterial({ color: 0xfff5e8 });
    const eyeMat = new THREE.MeshBasicMaterial({
      color: eyeColor,
      side: THREE.DoubleSide,
    });
    // Soft additive halo (kept gentle so pupils stay readable)
    const eyeGlowMat = new THREE.MeshBasicMaterial({
      color: eyeColor,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const eyeGlowOuterMat = new THREE.MeshBasicMaterial({
      color: 0xff4466,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    // Opaque pupils — depthWrite so they sit cleanly in front of the glow
    const pupilMat = new THREE.MeshBasicMaterial({
      color: 0x0a0a0c,
      depthWrite: true,
      depthTest: true,
    });
    const mouthMat = new THREE.MeshBasicMaterial({ color: 0x050508 });
    const browMat = new THREE.MeshBasicMaterial({ color: browColor });
    this._mats.push(
      bodyMat,
      darkMat,
      outlineMat,
      toothMat,
      eyeMat,
      eyeGlowMat,
      eyeGlowOuterMat,
      pupilMat,
      mouthMat,
      browMat,
    );
    this._bodyMat = bodyMat;

    // --- Body: flattened toward camera so it shares depth with the face ---
    // A deep sphere + pitched face plane causes true perspective parallax:
    // mouth (lower Y) gets a different world-depth than the body center after
    // rotation.x, so it slides on screen as the rock moves through the FOV.
    // Mouth IS parented to the rock (moves with it); the "slide" was projection.
    const bodyR = 0.36 * s;
    const bodyZScale = 0.38; // pancake the rock on Z (card-like depth)
    const bodyGeo = this._makeRockGeometry(bodyR, bumpiness * 0.55, rand);
    this._bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    this._bodyMesh.castShadow = true;
    this._bodyMesh.scale.set(
      1.02 + rand() * 0.08,
      0.92 + rand() * 0.08,
      bodyZScale,
    );
    this._visual.add(this._bodyMesh);

    const shade = new THREE.Mesh(
      new THREE.SphereGeometry(0.22 * s, 7, 6),
      darkMat,
    );
    shade.position.set(0.02 * s, -0.14 * s, 0);
    shade.scale.set(1.05, 0.55, bodyZScale * 0.9);
    this._bodyDark = shade;
    this._visual.add(shade);
    this._bodyLight = null;

    // --- Face: single constant-Z plane just in front of the rock (no pitch) ---
    // All features share the same local Z → same camera depth → no relative
    // parallax. Sit slightly past the flattened body's front so mouth/eyes
    // don't z-fight / clip through the stone.
    const bodyFrontZ = bodyR * bodyZScale; // ~outer +Z of scaled body
    const faceZ = bodyFrontZ + 0.025 * s;
    const eyeX = 0.12 * s;
    const eyeY = 0.12 * s;
    const mouthY = -0.45 * bodyR;

    this._addAngryEye(
      -1,
      -eyeX,
      eyeY,
      faceZ,
      s,
      outlineMat,
      eyeMat,
      eyeGlowMat,
      eyeGlowOuterMat,
      pupilMat,
    );
    this._addAngryEye(
      1,
      eyeX,
      eyeY,
      faceZ,
      s,
      outlineMat,
      eyeMat,
      eyeGlowMat,
      eyeGlowOuterMat,
      pupilMat,
    );

    const browW = 0.14 * s;
    const browH = 0.04 * s;
    const browOutGeo = new THREE.BoxGeometry(browW * 1.2, browH * 1.4, 0.008 * s);
    const browInGeo = new THREE.BoxGeometry(browW, browH, 0.01 * s);
    for (const side of [-1, 1]) {
      const out = new THREE.Mesh(browOutGeo, outlineMat);
      const inn = new THREE.Mesh(browInGeo, browMat);
      const bx = side * 0.12 * s;
      const by = eyeY + 0.095 * s;
      out.position.set(bx, by, faceZ);
      inn.position.set(bx, by, faceZ + 0.003 * s);
      out.rotation.z = side * 0.55;
      inn.rotation.z = side * 0.55;
      this._visual.add(out, inn);
    }

    this._addSharkMouth(mouthY, faceZ, s, outlineMat, mouthMat, toothMat);

    // NO rotation.x pitch — that was converting mouth Y into world depth and
    // causing the top-of-screen vs bottom-of-screen mouth slide.
    // In-plane Z spin only (keeps the face plane facing +Z / the camera).
    this._visual.rotation.set(0, 0, 0);
  }

  /**
   * Angry glowing eye: almond top slopes down toward face center.
   * Black pupil centered; layered additive glow around the red.
   * @param {number} side -1 left, +1 right
   * @param {number} x
   * @param {number} y
   * @param {number} z
   * @param {number} s
   * @param {THREE.Material} outlineMat
   * @param {THREE.Material} eyeMat
   * @param {THREE.Material} glowMat
   * @param {THREE.Material} glowOuterMat
   * @param {THREE.Material} pupilMat
   */
  _addAngryEye(
    side,
    x,
    y,
    z,
    s,
    outlineMat,
    eyeMat,
    glowMat,
    glowOuterMat,
    pupilMat,
  ) {
    // Local eye polygon (outer = away from nose). Top: outer high → inner low.
    const outer = side;
    const shape = new THREE.Shape();
    shape.moveTo(outer * 0.09, 0.055); // outer top (high)
    shape.lineTo(outer * -0.08, 0.01); // inner top (low)
    shape.lineTo(outer * -0.07, -0.045);
    shape.lineTo(outer * 0.08, -0.05);
    shape.lineTo(outer * 0.095, 0.01);
    shape.closePath();

    const outlineShape = new THREE.Shape();
    const pad = 1.22;
    outlineShape.moveTo(outer * 0.09 * pad, 0.055 * pad + 0.008);
    outlineShape.lineTo(outer * -0.08 * pad, 0.01 * pad);
    outlineShape.lineTo(outer * -0.07 * pad, -0.045 * pad - 0.006);
    outlineShape.lineTo(outer * 0.08 * pad, -0.05 * pad - 0.006);
    outlineShape.lineTo(outer * 0.095 * pad, 0.01 * pad);
    outlineShape.closePath();

    // Glow behind / under the eye; pupil furthest forward + highest renderOrder.
    const eps = 0.004 * s;

    const glowOuter = new THREE.Mesh(
      new THREE.SphereGeometry(0.14 * s, 12, 10),
      glowOuterMat,
    );
    glowOuter.position.set(x, y, z - eps * 2);
    glowOuter.scale.set(1.2, 1.0, 0.2);
    glowOuter.renderOrder = -2;

    const glowMid = new THREE.Mesh(
      new THREE.SphereGeometry(0.1 * s, 10, 8),
      glowMat,
    );
    glowMid.position.set(x, y, z - eps);
    glowMid.scale.set(1.05, 0.85, 0.18);
    glowMid.renderOrder = -1;

    const bloom = new THREE.Mesh(
      new THREE.CircleGeometry(0.12 * s, 16),
      glowOuterMat,
    );
    bloom.position.set(x, y, z - eps * 1.5);
    bloom.scale.set(1.05, 0.9, 1);
    bloom.renderOrder = -1;

    const outlineMesh = new THREE.Mesh(
      new THREE.ShapeGeometry(outlineShape),
      outlineMat,
    );
    outlineMesh.position.set(x, y, z);
    outlineMesh.scale.set(s, s, 1);
    outlineMesh.renderOrder = 0;

    const eyeMesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), eyeMat);
    eyeMesh.position.set(x, y, z + eps);
    eyeMesh.scale.set(s, s, 1);
    eyeMesh.renderOrder = 1;

    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.04 * s, 8, 7),
      eyeMat,
    );
    core.position.set(x, y - 0.005 * s, z + eps * 1.5);
    core.scale.set(1.15, 0.9, 0.28);
    core.renderOrder = 1;

    // Slightly larger pupil, drawn in front of red fill + glow
    const pupil = new THREE.Mesh(
      new THREE.SphereGeometry(0.028 * s, 8, 7),
      pupilMat,
    );
    pupil.position.set(x, y - 0.005 * s, z + eps * 3.5);
    pupil.scale.set(1.05, 0.95, 0.35);
    pupil.renderOrder = 3;

    const lid = new THREE.Mesh(
      new THREE.BoxGeometry(0.16 * s, 0.022 * s, 0.01 * s),
      outlineMat,
    );
    lid.position.set(x + outer * 0.005 * s, y + 0.035 * s, z + eps * 2);
    lid.rotation.z = side * 0.48;
    lid.renderOrder = 2;

    this._visual.add(
      glowOuter,
      bloom,
      glowMid,
      outlineMesh,
      eyeMesh,
      core,
      lid,
      pupil,
    );
  }

  /**
   * Open shark mouth mid-body: black cavity + rows of pointy triangular teeth.
   * Top teeth point down, bottom teeth point up, with black space between.
   * @param {number} y
   * @param {number} z
   * @param {number} s
   * @param {THREE.Material} outlineMat
   * @param {THREE.Material} mouthMat black interior
   * @param {THREE.Material} toothMat
   */
  _addSharkMouth(y, z, s, outlineMat, mouthMat, toothMat) {
    // Keep the entire mouth nearly coplanar with the body surface (`z`).
    // Thick / stacked +Z offsets caused strong parallax vs the rock body.
    const mw = 0.28 * s;
    const mh = 0.11 * s;
    const eps = 0.004 * s;
    const depth = 0.012 * s; // thin slabs, not extruded blocks

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(mw * 1.1, mh * 1.15, depth),
      outlineMat,
    );
    frame.position.set(0, y, z);
    this._visual.add(frame);

    const cavity = new THREE.Mesh(
      new THREE.BoxGeometry(mw, mh, depth * 0.9),
      mouthMat,
    );
    cavity.position.set(0, y, z + eps);
    this._visual.add(cavity);

    const gape = new THREE.Mesh(
      new THREE.BoxGeometry(mw * 0.92, mh * 0.5, depth * 0.8),
      mouthMat,
    );
    gape.position.set(0, y, z + eps * 1.5);
    this._visual.add(gape);

    // Pointy triangular teeth — same face plane as cavity (tiny ε only)
    const nTop = 6;
    const nBot = 5;
    const span = mw * 0.86;
    const toothH = 0.048 * s;
    const toothR = 0.026 * s;
    const lipTop = y + mh * 0.42;
    const lipBot = y - mh * 0.42;
    const toothZ = z + eps * 2;

    const makeTooth = (height, radius) =>
      new THREE.ConeGeometry(radius, height, 4);

    for (let i = 0; i < nTop; i++) {
      const t = nTop === 1 ? 0.5 : i / (nTop - 1);
      const tx = -span * 0.5 + t * span;
      const h = toothH * (0.85 + (i % 2) * 0.22);
      const tooth = new THREE.Mesh(
        makeTooth(h, toothR * (0.9 + (i % 2) * 0.12)),
        toothMat,
      );
      tooth.rotation.x = Math.PI;
      // Flatten cones along Z so they don't stick out toward camera
      tooth.scale.set(1, 1, 0.35);
      tooth.position.set(tx, lipTop - h * 0.45, toothZ);
      this._visual.add(tooth);
    }

    for (let i = 0; i < nBot; i++) {
      const t = nBot === 1 ? 0.5 : i / (nBot - 1);
      const tx = -span * 0.42 + t * (span * 0.84);
      const h = toothH * (0.8 + ((i + 1) % 2) * 0.25);
      const tooth = new THREE.Mesh(makeTooth(h, toothR * 0.95), toothMat);
      tooth.scale.set(1, 1, 0.35);
      tooth.position.set(tx, lipBot + h * 0.45, toothZ);
      this._visual.add(tooth);
    }
  }

  /**
   * Low-detail icosahedron with mild radial noise (cartoon rock, not gravel).
   * @param {number} radius
   * @param {number} bumpiness
   * @param {() => number} rand
   */
  _makeRockGeometry(radius, bumpiness, rand) {
    // detail 0 = chunky cartoon facets
    const geo = new THREE.IcosahedronGeometry(radius, 0);
    const pos = geo.attributes.position;
    const v = new THREE.Vector3();
    const b = Math.max(0, Math.min(1, bumpiness));
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const n = (rand() - 0.5) * 2;
      const mul = 1 + n * b * 0.22;
      v.multiplyScalar(mul);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }

  /**
   * @param {object} opts
   * @param {number} opts.x
   * @param {number} opts.y
   * @param {number} [opts.z]
   * @param {object} [opts.stats]
   * @param {number} [opts.scale]
   * @param {number} [opts.bumpiness]
   * @param {number} [opts.seed]
   */
  spawn(opts) {
    const stats = opts.stats ?? gameConfig.enemies.rock;
    const p = this._procCfg ?? {};

    this.type = 'rock';
    this.alive = true;
    this.dying = false;
    this.age = 0;
    this._phase = Math.random() * Math.PI * 2;
    this.maxHealth = stats.health;
    this.health = stats.health;
    this.radius = stats.radius;
    this.speed = stats.speed ?? gameConfig.playfield.scrollSpeed ?? 6;
    this.scoreValue = stats.score;
    this.contactDamage = stats.contactDamage;
    this.invulnerableToBody = true;
    this.isDiveBombing = false;
    this.canDiveBomb = false;
    this._hitFlash = 0;
    this._deathT = 0;
    this._scale = opts.scale ?? 1;

    const bump =
      opts.bumpiness ??
      gameConfig.enemies.rock.bumpiness ??
      0.42;
    const seed = opts.seed ?? Math.random() * 1000;

    // Rebuild mesh with this spawn's scale / bumpiness (pool reuse)
    this._buildProceduralRock(p, this._scale, bump, seed);
    this._built = true;

    this._clearDeathFx();
    this._fxRoot.visible = false;
    this._visual.visible = true;

    this.group.position.set(opts.x, opts.y, opts.z ?? 0.08);
    this.group.rotation.set(0, 0, 0);
    this.group.visible = true;
    this.group.scale.setScalar(1);

    // Face stays camera-facing (no Y pitch / yaw). Slight in-plane roll only.
    this._visual.rotation.set(0, 0, (Math.random() - 0.5) * 0.15);
  }

  /**
   * @param {number} dt
   * @param {{ minY: number }} cull
   * @returns {boolean} still active
   */
  update(dt, cull) {
    if (this.dying) {
      return this._updateDeath(dt);
    }
    if (!this.alive) return false;

    this.age += dt;

    // Map-stationary: drift straight down at scroll-matched speed (no sine weave)
    this.group.position.y -= this.speed * dt;
    // In-plane wobble only — never pitch/yaw the face plane (that reintroduces
    // perspective parallax between mouth Y and body depth).
    this._visual.rotation.x = 0;
    this._visual.rotation.y = 0;
    this._visual.rotation.z +=
      Math.sin(this.age * 0.7 + this._phase) * dt * 0.05;
    // Keep whole rock on a fixed play-plane depth (no Z bob = no depth crawl)
    this.group.position.z = 0.08;

    this._updateHitFlash(dt);

    if (this.group.position.y < cull.minY) {
      this.kill();
      return false;
    }
    return true;
  }

  /** @param {number} dt */
  _updateHitFlash(dt) {
    if (this._hitFlash <= 0) return;
    this._hitFlash -= dt;
    const t = Math.max(0, this._hitFlash / 0.12);
    if (this._bodyMat?.emissive) {
      this._bodyMat.emissive.setRGB(t * 0.85, t * 0.2, t * 0.1);
    }
    if (this._hitFlash <= 0 && this._bodyMat?.emissive) {
      this._bodyMat.emissive.setHex(0x000000);
    }
  }

  /**
   * @param {number} amount
   * @returns {boolean} true if killed
   */
  takeDamage(amount) {
    if (!this.alive || this.dying) return false;
    this.health -= amount;
    this._hitFlash = 0.12;
    if (this._bodyMat?.emissive) {
      this._bodyMat.emissive.setRGB(0.85, 0.22, 0.12);
    }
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
    this._deathDuration = 0.55;
    this._visual.visible = false;
    this._spawnDeathFx();
    this._fxRoot.visible = true;
  }

  kill() {
    this.alive = false;
    this.dying = false;
    this._clearDeathFx();
    this._fxRoot.visible = false;
    this.group.visible = false;
  }

  _spawnDeathFx() {
    this._clearDeathFx();
    const s = this._scale * (this._procCfg?.scale ?? 1);
    const bodyCol = this._liveColors.body;
    const darkCol = this._liveColors.dark;
    const lightCol = this._liveColors.light;

    // Central flash (stone-dust white/orange — fireball impact)
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xffcc88,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const flash = new THREE.Mesh(
      new THREE.SphereGeometry(0.18 * s, 8, 8),
      flashMat,
    );
    this._flashMesh = flash;
    this._fxRoot.add(flash);

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xfff5e0,
      transparent: true,
      opacity: 1,
      depthWrite: false,
    });
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.09 * s, 6, 6),
      coreMat,
    );
    this._fxRoot.add(core);
    this._burst.push({
      mesh: core,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0.18,
      maxLife: 0.18,
      grow: 3.2,
      kind: 'core',
    });

    // Sparks
    const sparkColors = [0xff8844, 0xffcc55, 0xff5533, 0xddaa66];
    for (let i = 0; i < 9; i++) {
      const ang = (i / 9) * Math.PI * 2 + Math.random() * 0.4;
      const elev = (Math.random() - 0.35) * 1.2;
      const speed = 2.5 + Math.random() * 3.2;
      const life = 0.25 + Math.random() * 0.2;
      const mat = new THREE.MeshBasicMaterial({
        color: sparkColors[i % sparkColors.length],
        transparent: true,
        opacity: 1,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.035 + Math.random() * 0.03, 5, 5),
        mat,
      );
      this._fxRoot.add(mesh);
      this._burst.push({
        mesh,
        vx: Math.cos(ang) * speed * Math.cos(elev),
        vy: Math.sin(elev) * speed * 0.85 + 0.4,
        vz: Math.sin(ang) * speed * Math.cos(elev) * 0.5,
        life,
        maxLife: life,
        grow: 0.25,
        kind: 'spark',
      });
    }

    // Gray dust puffs
    for (let i = 0; i < 5; i++) {
      const life = 0.38 + Math.random() * 0.22;
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 ? 0x6a6e74 : 0x4a4e54,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.1 + Math.random() * 0.07, 6, 6),
        mat,
      );
      const ang = Math.random() * Math.PI * 2;
      mesh.position.set(Math.cos(ang) * 0.06, (Math.random() - 0.5) * 0.08, 0);
      this._fxRoot.add(mesh);
      this._burst.push({
        mesh,
        vx: Math.cos(ang) * 0.7,
        vy: 0.35 + Math.random() * 0.45,
        vz: Math.sin(ang) * 0.35,
        life,
        maxLife: life,
        grow: 2.4,
        kind: 'smoke',
      });
    }

    // Rock debris chunks
    const chunkColors = [bodyCol, darkCol, lightCol, bodyCol, darkCol, lightCol, bodyCol];
    for (let i = 0; i < chunkColors.length; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: chunkColors[i],
        roughness: 0.9,
        flatShading: true,
        transparent: true,
        opacity: 1,
      });
      const size = 0.08 * s + Math.random() * 0.1 * s;
      const mesh = new THREE.Mesh(
        new THREE.IcosahedronGeometry(size, 0),
        mat,
      );
      const ang = (i / chunkColors.length) * Math.PI * 2 + Math.random() * 0.5;
      const speed = 2.0 + Math.random() * 3.0;
      const elev = (Math.random() - 0.2) * 1.3;
      mesh.position.set(
        Math.cos(ang) * 0.04,
        (Math.random() - 0.5) * 0.08,
        Math.sin(ang) * 0.03,
      );
      this._fxRoot.add(mesh);
      const life = 0.4 + Math.random() * 0.22;
      this._debris.push({
        mesh,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(elev) * speed * 0.7 + 1.0,
        vz: Math.sin(ang) * speed * 0.4,
        rx: (Math.random() - 0.5) * 12,
        ry: (Math.random() - 0.5) * 12,
        rz: (Math.random() - 0.5) * 12,
        life,
        maxLife: life,
        gravity: 7.5,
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
      const u = Math.min(1, t / 0.18);
      this._flashMesh.scale.setScalar(0.4 + u * 2.6);
      this._flashMesh.material.opacity = Math.max(0, 0.88 * (1 - t / 0.28));
      if (t > 0.28) this._flashMesh.visible = false;
    }

    for (const p of this._burst) {
      p.life -= dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.vx *= 1 - 2.5 * dt;
      p.vy *= 1 - 1.5 * dt;
      p.vz *= 1 - 2.5 * dt;
      const u = Math.max(0, p.life / p.maxLife);
      p.mesh.material.opacity =
        p.kind === 'smoke' ? 0.45 * u : u;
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
      d.mesh.scale.setScalar(0.55 + 0.45 * u);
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
