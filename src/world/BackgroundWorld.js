import * as THREE from 'three';
import { gameConfig } from '../data/gameConfig.js';

/**
 * Continuous vertical scroll via recycled background segments.
 * Procedural placeholder islands/clouds — replace with skin tiles later.
 */
export class BackgroundWorld {
  /**
   * 3/4 top-down prop lean: rotate local +Y (mesh "up") toward the camera
   * around world X. 70° reads as elevated view; 90° is flat face-on.
   */
  static PROP_TILT_X = (70 * Math.PI) / 180;

  /**
   * @param {THREE.Scene} scene
   * @param {import('../data/skins/defaultSkin.js').defaultSkin} skin
   */
  constructor(scene, skin) {
    this.scene = scene;
    this.skin = skin;
    this.scrollY = 0;
    this.scrollSpeed = gameConfig.playfield.scrollSpeed;

    this.root = new THREE.Group();
    this.root.name = 'backgroundWorld';
    scene.add(this.root);

    /** @type {Segment[]} */
    this.segments = [];
    this.segmentHeight = gameConfig.segments.height;
    this.poolSize = gameConfig.segments.poolSize;

    this._rngState = 12345;
    /** @type {THREE.Texture | null} */
    this._skyTex = null;
    this._loadBackgroundTextures();

    for (let i = 0; i < this.poolSize; i++) {
      const seg = this._createSegment(i);
      this.segments.push(seg);
      this.root.add(seg.group);
    }

    this._placeSegments(0);
  }

  _loadBackgroundTextures() {
    const url = this.skin.backgrounds?.skyFar;
    if (!url) return;
    const loader = new THREE.TextureLoader();
    loader.load(url, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      this._skyTex = tex;
      for (const seg of this.segments) {
        const sky = seg.group.children[0];
        if (sky?.isMesh && sky.material) {
          sky.material.map = tex;
          sky.material.opacity = 0.85;
          sky.material.needsUpdate = true;
        }
      }
    });
  }

  _rand() {
    // Simple LCG for stable-enough procedural props
    this._rngState = (this._rngState * 1664525 + 1013904223) >>> 0;
    return this._rngState / 0xffffffff;
  }

  /**
   * @param {number} index
   */
  _createSegment(index) {
    const group = new THREE.Group();
    group.name = `segment_${index}`;

    const layers = this.skin.background.layers;
    const props = [];

    // Soft sky card per segment (far) — wide enough to fill portrait FOV
    const far = layers[0];
    const skyWidth = gameConfig.segments.skyWidth ?? 72;
    const skyGeo = new THREE.PlaneGeometry(skyWidth, this.segmentHeight + 2);
    const skyMat = new THREE.MeshBasicMaterial({
      color: far.color,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    sky.position.set(0, 0, far.z);
    group.add(sky);

    // Cloud puffs
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 1,
      transparent: true,
      opacity: 0.75,
      flatShading: true,
    });
    for (let c = 0; c < 5; c++) {
      const cloud = this._makeCloud(cloudMat);
      cloud.position.set(
        (this._rand() - 0.5) * 28,
        (this._rand() - 0.5) * this.segmentHeight,
        far.z + 1 + this._rand() * 3,
      );
      cloud.scale.setScalar(0.7 + this._rand() * 1.4);
      group.add(cloud);
      props.push({
        mesh: cloud,
        layerSpeed: far.speed,
        baseX: cloud.position.x,
        originX: cloud.position.x,
      });
    }

    // Floating islands (mid)
    const mid = layers[1];
    const islandMat = new THREE.MeshStandardMaterial({
      color: mid.color,
      roughness: 0.85,
      flatShading: true,
    });
    const dirtMat = new THREE.MeshStandardMaterial({
      color: 0x8b6914,
      roughness: 0.9,
      flatShading: true,
    });

    for (let i = 0; i < 3; i++) {
      const island = this._makeIsland(islandMat, dirtMat);
      island.position.set(
        (this._rand() - 0.5) * 22,
        (this._rand() - 0.5) * this.segmentHeight * 0.85,
        mid.z + this._rand() * 2,
      );
      island.scale.setScalar(0.6 + this._rand() * 1.1);
      // 3/4 view: tip local +Y toward camera (~70°), not full face-on (90°)
      island.rotation.x = BackgroundWorld.PROP_TILT_X;
      group.add(island);
      props.push({
        mesh: island,
        layerSpeed: mid.speed,
        baseX: island.position.x,
        originX: island.position.x,
      });
    }

    // Near props — trees / rocks as simple cones
    const near = layers[2];
    const treeMat = new THREE.MeshStandardMaterial({
      color: near.color,
      roughness: 0.8,
      flatShading: true,
    });
    for (let t = 0; t < 4; t++) {
      const tree = new THREE.Mesh(
        new THREE.ConeGeometry(0.35, 1.1, 5),
        treeMat,
      );
      tree.position.set(
        (this._rand() > 0.5 ? 1 : -1) * (6 + this._rand() * 10),
        (this._rand() - 0.5) * this.segmentHeight,
        near.z,
      );
      // 3/4 view: tip toward camera (~70°), not full face-on (90°)
      tree.rotation.x = BackgroundWorld.PROP_TILT_X;
      group.add(tree);
      props.push({
        mesh: tree,
        layerSpeed: near.speed,
        baseX: tree.position.x,
        originX: tree.position.x,
      });
    }

    // Sparkles
    const sparkleMat = new THREE.MeshBasicMaterial({
      color: 0xfff4a8,
      transparent: true,
      opacity: 0.8,
    });
    for (let s = 0; s < 8; s++) {
      const sp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 4, 4), sparkleMat);
      sp.position.set(
        (this._rand() - 0.5) * 20,
        (this._rand() - 0.5) * this.segmentHeight,
        -2 - this._rand() * 8,
      );
      group.add(sp);
      props.push({
        mesh: sp,
        layerSpeed: 1.1,
        baseX: sp.position.x,
        originX: sp.position.x,
        sparkle: true,
      });
    }

    return { group, props, index };
  }

  /**
   * @param {THREE.Material} mat
   */
  _makeCloud(mat) {
    const g = new THREE.Group();
    const a = new THREE.Mesh(new THREE.SphereGeometry(0.7, 6, 6), mat);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.5, 6, 6), mat);
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.45, 6, 6), mat);
    b.position.set(0.55, -0.05, 0.1);
    c.position.set(-0.5, -0.08, -0.05);
    g.add(a, b, c);
    return g;
  }

  /**
   * @param {THREE.Material} topMat
   * @param {THREE.Material} dirtMat
   */
  _makeIsland(topMat, dirtMat) {
    // Local +Y is mesh "up"; group.rotation.x applies the 3/4 lean (see PROP_TILT_X).
    const g = new THREE.Group();
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.4, 0.35, 6), topMat);
    const bottom = new THREE.Mesh(new THREE.ConeGeometry(1.3, 1.6, 6), dirtMat);
    bottom.rotation.x = Math.PI;
    bottom.position.y = -0.9;
    g.add(top, bottom);

    // Tiny tree — local up already matches island up
    const tree = new THREE.Mesh(
      new THREE.ConeGeometry(0.25, 0.7, 5),
      topMat,
    );
    tree.position.set(0.2, 0.45, 0);
    g.add(tree);
    return g;
  }

  /**
   * Full stage restart — segments + scroll back to the start of the journey.
   * Call when beginning a new run (title start or death retry).
   */
  reset() {
    this.scrollSpeed = gameConfig.playfield.scrollSpeed;
    this.scrollY = 0;
    this._rngState = 12345;
    this._placeSegments(0);
    // Undo recycle drift so props match the initial layout
    for (const seg of this.segments) {
      for (const p of seg.props) {
        p.baseX = p.originX ?? p.baseX;
        p.mesh.position.x = p.baseX;
      }
    }
  }

  /**
   * @param {number} baseScrollY
   */
  _placeSegments(baseScrollY) {
    const start = Math.floor(baseScrollY / this.segmentHeight) - 1;
    for (let i = 0; i < this.segments.length; i++) {
      const worldIndex = start + i;
      const seg = this.segments[i];
      seg.worldIndex = worldIndex;
      // Segments laid out along +Y (upward journey)
      seg.group.position.y = worldIndex * this.segmentHeight;
      // Mild palette shift by altitude band
      this._tintSegment(seg, worldIndex);
    }
  }

  /**
   * @param {object} seg
   * @param {number} worldIndex
   */
  _tintSegment(seg, worldIndex) {
    const band = ((worldIndex % 5) + 5) % 5;
    const hues = [0x8fd0ff, 0x9ad4ff, 0xa8c8ff, 0x7ec8e8, 0xb0d8ff];
    const sky = seg.group.children[0];
    if (sky?.material) {
      sky.material.color.setHex(hues[band]);
    }
  }

  /**
   * @param {number} dt
   * @param {THREE.Vector3} focusWorld player focus in world space for recycling
   */
  update(dt, focusWorld) {
    this.scrollY += this.scrollSpeed * dt;

    // Parallax micro-motion + sparkle twinkle
    const t = performance.now() * 0.001;
    for (const seg of this.segments) {
      for (const p of seg.props) {
        if (p.sparkle) {
          p.mesh.material.opacity = 0.35 + Math.sin(t * 3 + p.baseX) * 0.35;
          p.mesh.position.x = p.baseX + Math.sin(t + p.baseX) * 0.15;
        } else {
          // Slight horizontal drift by layer speed
          p.mesh.position.x =
            p.baseX + Math.sin(t * 0.2 * p.layerSpeed + p.baseX) * 0.25;
        }
      }
    }

    // Recycle segments relative to player world Y
    const playerY = focusWorld.y;
    const minIndex = Math.floor(playerY / this.segmentHeight) - 1;
    const maxNeeded = minIndex + this.poolSize - 1;

    for (const seg of this.segments) {
      if (seg.worldIndex < minIndex) {
        // Move this segment above the top
        let highest = minIndex;
        for (const s of this.segments) {
          if (s.worldIndex > highest) highest = s.worldIndex;
        }
        seg.worldIndex = Math.max(highest + 1, maxNeeded);
        seg.group.position.y = seg.worldIndex * this.segmentHeight;
        this._tintSegment(seg, seg.worldIndex);
        // Reseed prop X slightly for variety
        for (const p of seg.props) {
          if (!p.sparkle) {
            p.baseX += (Math.random() - 0.5) * 0.5;
          }
        }
      }
    }
  }

  /**
   * World Y of the "journey" for UI (scroll progress).
   */
  getJourneyDistance() {
    return this.scrollY;
  }
}
