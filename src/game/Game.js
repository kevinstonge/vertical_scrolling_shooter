import * as THREE from 'three';
import { gameConfig } from '../data/gameConfig.js';
import { defaultSkin } from '../data/skins/defaultSkin.js';
import {
  loadStoredPlayerSkinId,
  nextPlayerSkin,
  resolvePlayerSkin,
  SKIN_NEW_CALLOUT_STORAGE_KEY,
  storePlayerSkinId,
} from '../data/skins/playerSkins.js';
import { EventBus } from '../core/EventBus.js';
import { InputManager } from '../core/InputManager.js';
import { Player } from '../entities/Player.js';
import { BackgroundWorld } from '../world/BackgroundWorld.js';
import { CombatSystem } from '../systems/CombatSystem.js';
import { SoundManager } from '../audio/SoundManager.js';
import { HUD } from '../ui/HUD.js';

/** @typedef {'title' | 'playing' | 'paused' | 'dead'} GameState */

/**
 * Owns the Three.js scene, game loop, and high-level state.
 */
export class Game {
  /**
   * @param {HTMLCanvasElement} canvas
   */
  constructor(canvas) {
    this.canvas = canvas;
    this.skin = defaultSkin;
    this.playerAppearance = resolvePlayerSkin(loadStoredPlayerSkinId());
    this.events = new EventBus();
    this.input = new InputManager(document.getElementById('app') ?? document.body);
    this.audio = new SoundManager(this.events);
    this.hud = new HUD();

    /** @type {GameState} */
    this.state = 'title';
    this.time = 0;
    this._running = false;
    this._raf = 0;
    this._lastTs = 0;

    /** Portrait play viewport in canvas CSS pixels (x/y from top-left of canvas). */
    this.viewport = { x: 0, y: 0, w: 1, h: 1 };

    /** Scratch vectors for frustum / camera math */
    this._tmpV = new THREE.Vector3();
    this._tmpDir = new THREE.Vector3();
    this._camDesired = new THREE.Vector3();
    this._camLook = new THREE.Vector3();
    this._focusWorld = new THREE.Vector3();

    /** Grab offset so follow-finger doesn't jump the ship under the thumb */
    this._touchGrabOffset = { x: 0, y: 0 };

    this._initRenderer();
    this._initScene();
    this._initPlayer();
    this._initWorld();
    this._initCombat();
    this._bindUI();
    this._bindFeedback();
    this._syncTitleSkinPreview();
    this._syncSkinNewCallout();

    this._onResize = this._onResize.bind(this);
    window.addEventListener('resize', this._onResize);
    this._onResize();

    this.hud.showTitle(true);
    this.hud.showPause(false);
    this.hud.showGameOver(false);
  }

  /** Non-audio combat / pickup feedback (float text, etc.) */
  _bindFeedback() {
    this.events.on('pickup:meat-full', () => {
      const pos = this._playerMouthScreenPct();
      this.hud.spawnFloatText('full', {
        variant: 'full',
        xPct: pos.xPct,
        yPct: pos.yPct,
      });
    });

    this.events.on('pickup:gem', (payload) => {
      const value = Math.max(1, Math.floor(payload?.value ?? 1));
      const pos = this._playerMouthScreenPct();
      this.hud.spawnFloatText(`+${value}`, {
        variant: 'gem',
        xPct: pos.xPct,
        yPct: pos.yPct,
      });
    });
  }

  /**
   * Project the dragon's mouth (fire origin) into play-frame CSS percentages.
   * Used to anchor float text "in front of" the snout rather than screen center.
   * @returns {{ xPct: number, yPct: number }}
   */
  _playerMouthScreenPct() {
    const mouth = gameConfig.player.mouthOffset ?? { x: 0, y: 0.52, z: 0.12 };
    this.focus.getWorldPosition(this._focusWorld);
    // A hair ahead of the mouth along fire (+Y) so the label sits in front of the snout
    const ahead = 0.14;
    const wx = this._focusWorld.x + this.player.group.position.x + mouth.x;
    const wy =
      this._focusWorld.y + this.player.group.position.y + mouth.y + ahead;
    const wz =
      this._focusWorld.z +
      (this.player.group.position.z || 0) +
      (mouth.z ?? 0.12);

    this.camera.updateMatrixWorld(true);
    this._tmpV.set(wx, wy, wz).project(this.camera);

    // NDC (-1..1) → % of the portrait play frame
    const xPct = ((this._tmpV.x + 1) * 0.5) * 100;
    const yPct = ((1 - this._tmpV.y) * 0.5) * 100;
    return {
      xPct: Math.max(4, Math.min(96, xPct)),
      yPct: Math.max(4, Math.min(96, yPct)),
    };
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(gameConfig.view.letterboxColor, 1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.autoClear = false;
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(
      this.skin.world.fogColor,
      this.skin.world.fogNear,
      this.skin.world.fogFar,
    );

    const cam = gameConfig.camera;
    this.camera = new THREE.PerspectiveCamera(cam.fov, 9 / 16, 0.1, 200);
    // Fixed horizontal origin — never pans with the player
    this.camera.position.set(0, -2, cam.distance * (cam.zFactor ?? 0.65));
    this.camera.up.set(0, 1, 0);

    // Lighting
    const ambient = new THREE.AmbientLight(
      this.skin.world.ambientColor,
      this.skin.world.ambientIntensity,
    );
    this.scene.add(ambient);

    const sun = new THREE.DirectionalLight(
      this.skin.world.sunColor,
      this.skin.world.sunIntensity,
    );
    sun.position.fromArray(this.skin.world.sunPosition);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 80;
    sun.shadow.camera.left = -20;
    sun.shadow.camera.right = 20;
    sun.shadow.camera.top = 20;
    sun.shadow.camera.bottom = -20;
    this.scene.add(sun);
    this.sun = sun;

    // Playfield guide (subtle plane for depth reference)
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 80),
      new THREE.MeshStandardMaterial({
        color: 0x7ec8ff,
        transparent: true,
        opacity: 0.12,
        depthWrite: false,
      }),
    );
    plane.position.z = -0.5;
    plane.receiveShadow = true;
    this.scene.add(plane);
    this._playPlane = plane;

    // Focus point the camera follows vertically (scrolls upward with journey)
    this.focus = new THREE.Object3D();
    this.focus.position.set(0, 0, 0);
    this.scene.add(this.focus);
  }

  _initPlayer() {
    this.player = new Player(this.skin, this.playerAppearance);
    this.player.group.position.set(0, -2, 0);
    // Player lives in focus space so local Y is relative to scroll
    this.focus.add(this.player.group);
  }

  _initWorld() {
    this.world = new BackgroundWorld(this.scene, this.skin);
  }

  _initCombat() {
    this.combat = new CombatSystem(this.focus, this.skin, this.events);
  }

  _bindUI() {
    document.getElementById('btn-start')?.addEventListener('click', () => {
      this.startRun();
    });
    document.getElementById('btn-resume')?.addEventListener('click', () => {
      this.resume();
    });
    document.getElementById('btn-retry')?.addEventListener('click', () => {
      this.startRun();
    });
    document.getElementById('btn-skin-cycle')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cyclePlayerSkin();
      this._dismissSkinNewCallout();
    });
  }

  /**
   * Cycle coral → emerald → neon purple (and wrap). Title preview + in-world mesh update.
   * Only meaningful on the title screen, but harmless elsewhere.
   */
  cyclePlayerSkin() {
    const next = nextPlayerSkin(this.playerAppearance?.id);
    this.setPlayerSkin(next.id);
  }

  /** Show comic "NEW!" bang near the skin button until the player cycles once. */
  _syncSkinNewCallout() {
    const el = document.getElementById('skin-new-callout');
    if (!el) return;
    let seen = false;
    try {
      seen = localStorage.getItem(SKIN_NEW_CALLOUT_STORAGE_KEY) === '1';
    } catch {
      /* private mode / blocked storage */
    }
    el.classList.toggle('hidden', seen);
  }

  _dismissSkinNewCallout() {
    const el = document.getElementById('skin-new-callout');
    el?.classList.add('hidden');
    try {
      localStorage.setItem(SKIN_NEW_CALLOUT_STORAGE_KEY, '1');
    } catch {
      /* ignore */
    }
  }

  /**
   * @param {string} id
   */
  setPlayerSkin(id) {
    const pack = resolvePlayerSkin(id);
    this.playerAppearance = pack;
    storePlayerSkinId(pack.id);
    this.player?.applyAppearance(pack);
    this._syncTitleSkinPreview();
    this.events.emit('player:skin', { id: pack.id, name: pack.name });
  }

  /** Update title portrait + cycle button label to match selected pack. */
  _syncTitleSkinPreview() {
    const pack = this.playerAppearance;
    if (!pack) return;
    const img = document.getElementById('title-dragon');
    if (img && pack.sprites?.frontUrl) {
      img.setAttribute('src', pack.sprites.frontUrl);
      img.setAttribute('alt', `${pack.name} baby dragon`);
    }
    const btn = document.getElementById('btn-skin-cycle');
    if (btn) {
      btn.textContent = `Skin: ${pack.name}`;
      btn.setAttribute('aria-label', `Change dragon skin (current: ${pack.name})`);
      btn.title = 'Cycle dragon color';
    }
    const label = document.getElementById('skin-cycle-label');
    if (label) {
      label.textContent = pack.name;
    }
  }

  startRun() {
    // Start button / confirm is a user gesture — unlock audio so the first shot works
    this.audio.unlock();
    this.player.resetRun();
    this.hud.resetRun(this.player);
    this.focus.position.set(0, 0, 0);
    this.world.reset();
    this.combat.reset();
    // Snap camera/sun to start immediately — lerping from the death location
    // made view bounds thrash (dragon stutter at top) on the first frames.
    this._snapCameraToFocus();
    if (this._playPlane) {
      this._playPlane.position.y = 0;
    }
    // If a move-finger is already down (retry without lifting), re-grab offset
    // against the reset ship position instead of the previous run's offset.
    if (this.input.touchMoveActive) {
      this.input.touchMoveBegan = true;
      this.input.touchTarget = null;
    }
    this.state = 'playing';
    this.hud.showTitle(false);
    this.hud.showPause(false);
    this.hud.showGameOver(false);
    // Level-1 BGM (swap track id later for shops / bosses / stages)
    const trackId = gameConfig.audio?.defaultMusic ?? 'level1';
    this.audio.playMusic(trackId, { fadeIn: 0.7 });
    this.events.emit('run:start');
  }

  /**
   * @param {{ score?: number }} [info]
   */
  onPlayerDeath(info = {}) {
    if (this.state === 'dead') return;
    this.state = 'dead';
    this.combat.enabled = false;
    this.audio.stopMusic({ fadeOut: 0.9 });
    this.hud.showGameOver(true, {
      score: info.score ?? this.combat.score,
      distance: Math.floor(this.player.distance),
    });
    this.events.emit('run:death', info);
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.audio.pauseMusic();
    this.hud.showPause(true);
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.audio.resumeMusic();
    this.hud.showPause(false);
  }

  togglePause() {
    if (this.state === 'playing') this.pause();
    else if (this.state === 'paused') this.resume();
  }

  start() {
    if (this._running) return;
    this._running = true;
    this._lastTs = performance.now();
    const loop = (ts) => {
      this._raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (ts - this._lastTs) / 1000);
      this._lastTs = ts;
      this._tick(dt);
    };
    this._raf = requestAnimationFrame(loop);
  }

  /**
   * @param {number} dt
   */
  _tick(dt) {
    this.input.update();
    this.time += dt;

    // Global pause / start from title / retry from death
    if (this.input.wasPressed('pause')) {
      if (this.state === 'title' || this.state === 'dead') {
        // ignore
      } else {
        this.togglePause();
      }
    }
    if (
      (this.state === 'title' || this.state === 'dead') &&
      this.input.wasPressed('confirm')
    ) {
      this.startRun();
    }

    if (this.state === 'playing') {
      this._updatePlaying(dt);
    } else {
      // Title / pause / dead: still track camera (fixed X)
      this._updateCamera(dt);
    }

    this.hud.update(this.player, this.input.lastDevice, this.combat?.score ?? 0, {
      bossFightActive: this.combat?.isBossFightActive?.() ?? false,
    });
    this._render();
  }

  _render() {
    const { x, y, w, h } = this.viewport;
    // setViewport / setScissor take CSS pixels — Three multiplies by pixelRatio internally.
    const canvasW = this.canvas.clientWidth || window.innerWidth;
    const canvasH = this.canvas.clientHeight || window.innerHeight;
    // CSS y is top-down; WebGL scissor y is bottom-up
    const vx = x;
    const vy = canvasH - y - h;
    const vw = Math.max(1, w);
    const vh = Math.max(1, h);

    // Full canvas: neutral letterbox / pillarbox
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, canvasW, canvasH);
    this.renderer.setClearColor(gameConfig.view.letterboxColor, 1);
    this.renderer.clear(true, true, true);

    // Playable portrait region (aligned with CSS --play-* / HUD frame)
    this.renderer.setScissorTest(true);
    this.renderer.setScissor(vx, vy, vw, vh);
    this.renderer.setViewport(vx, vy, vw, vh);
    this.renderer.setClearColor(this.skin.world.clearColor, 1);
    this.renderer.clear(true, true, true);
    this.renderer.render(this.scene, this.camera);

    this.renderer.setScissorTest(false);
  }

  /**
   * @param {number} dt
   */
  _updatePlaying(dt) {
    // Boss arena: stop (or heavily slow) camera/world scroll so the fight
    // stays on-screen and the player can fly freely under the boss.
    const bossMul = this.combat?.isBossFightActive?.()
      ? (gameConfig.stage?.bossPhaseScrollMul ?? 0)
      : 1;
    const baseScroll = gameConfig.playfield.scrollSpeed;
    const scrollSpeed = baseScroll * bossMul;
    this.world.scrollSpeed = scrollSpeed;

    // Advance journey upward
    this.focus.position.y += scrollSpeed * dt;

    // Camera + matrices must be current before NDC frustum sampling
    this._updateCamera(dt);
    this.camera.updateMatrixWorld(true);
    const bounds = this._computeViewBounds();

    // Mobile follow-finger: convert screen drag → focus-local target
    this._resolveTouchTarget();

    this.player.update(dt, this.input, bounds, scrollSpeed);

    const { playerDied } = this.combat.update(
      dt,
      this.player,
      this.input,
      bounds,
    );
    if (playerDied) {
      this.onPlayerDeath({ score: this.combat.score });
    }

    // World focus for segment recycle
    this.focus.getWorldPosition(this._focusWorld);
    // Include player offset so segments cover visible range
    this._focusWorld.y += this.player.group.position.y;
    this.world.update(dt, this._focusWorld);

    // Keep play plane under focus
    if (this._playPlane) {
      this._playPlane.position.y = this.focus.position.y;
    }
  }

  /**
   * Instant camera placement for run start / retry (no lerp lag).
   */
  _snapCameraToFocus() {
    this._updateCamera(0, true);
  }

  /**
   * Camera tracks scroll vertically only. World X is always 0 — no side pan,
   * no bank/tilt. Vertical tracking relative to the journey is unchanged.
   * @param {number} dt
   * @param {boolean} [snap=false] if true, jump to target (no smooth follow / shake)
   */
  _updateCamera(dt, snap = false) {
    const cam = gameConfig.camera;
    this.focus.getWorldPosition(this._tmpV);

    // Look slightly ahead along the scroll path; do NOT follow player X
    const targetY =
      this._tmpV.y + this.player.group.position.y * 0.5 + cam.lookAhead;
    const targetX = 0;
    const targetZ = this._tmpV.z;

    this._camDesired.set(
      0,
      targetY - (cam.height ?? 2),
      cam.distance * (cam.zFactor ?? 0.65),
    );

    if (snap || dt <= 0) {
      this.camera.position.copy(this._camDesired);
    } else {
      this.camera.position.lerp(this._camDesired, 1 - Math.exp(-6 * dt));
    }
    // Hard-lock X so lerp can never leave residual horizontal drift
    this.camera.position.x = 0;
    this.camera.up.set(0, 1, 0);

    // Light hit shake (skip on snap so retry starts clean)
    const shake = snap ? 0 : (this.combat?.shakeAmount ?? 0);
    if (shake > 0) {
      const t = this.time * 40;
      this.camera.position.x += Math.sin(t * 1.7) * shake * 0.35;
      this.camera.position.y += Math.cos(t * 2.1) * shake * 0.2;
    }

    this._camLook.set(targetX, targetY + cam.lookAhead * 0.5, targetZ);
    this.camera.lookAt(this._camLook);
    this.camera.updateMatrixWorld(true);

    if (this.sun) {
      this.sun.position.set(
        20,
        this.camera.position.y + 40,
        this.camera.position.z + 10,
      );
      this.sun.target.position.set(0, targetY, targetZ);
      this.sun.target.updateMatrixWorld();
    }
  }

  /**
   * Movement limits in focus-local space so the full hitbox stays inside the
   * visible portrait frame. Computed in NDC (screen space) then mapped back to
   * the play plane — world-Y insets alone are wrong under a tilted camera
   * (especially the top edge).
   */
  _computeViewBounds() {
    const radius = this.player.radius;
    this.focus.getWorldPosition(this._focusWorld);
    const planeZ = this._focusWorld.z + this.player.group.position.z;

    // Player center on the play plane (world)
    const cx = this._focusWorld.x + this.player.group.position.x;
    const cy = this._focusWorld.y + this.player.group.position.y;

    // Hitbox extent in NDC at the current depth (perspective + tilt aware)
    this._tmpV.set(cx, cy, planeZ).project(this.camera);
    const ndcX = this._tmpV.x;
    const ndcY = this._tmpV.y;

    this._tmpV.set(cx + radius, cy, planeZ).project(this.camera);
    const rNdcX = Math.max(1e-4, Math.abs(this._tmpV.x - ndcX));

    this._tmpV.set(cx, cy + radius, planeZ).project(this.camera);
    const rNdcY = Math.max(1e-4, Math.abs(this._tmpV.y - ndcY));

    // Screen edges inset by projected hitbox half-size
    const ndcMinX = -1 + rNdcX;
    const ndcMaxX = 1 - rNdcX;
    const ndcMinY = -1 + rNdcY;
    const ndcMaxY = 1 - rNdcY;

    // Map those NDC limits back onto the play plane → focus-local bounds
    const left = this._unprojectToPlane(ndcMinX, ndcY, planeZ);
    const right = this._unprojectToPlane(ndcMaxX, ndcY, planeZ);
    const bottom = this._unprojectToPlane(ndcX, ndcMinY, planeZ);
    const top = this._unprojectToPlane(ndcX, ndcMaxY, planeZ);

    let bMinX = left.x - this._focusWorld.x;
    let bMaxX = right.x - this._focusWorld.x;
    let bMinY = bottom.y - this._focusWorld.y;
    let bMaxY = top.y - this._focusWorld.y;

    // Ensure ordering if a sample lands oddly
    if (bMinX > bMaxX) {
      const mid = (bMinX + bMaxX) * 0.5;
      bMinX = mid - 0.01;
      bMaxX = mid + 0.01;
    }
    if (bMinY > bMaxY) {
      const mid = (bMinY + bMaxY) * 0.5;
      bMinY = mid - 0.01;
      bMaxY = mid + 0.01;
    }

    return {
      minX: bMinX,
      maxX: bMaxX,
      minY: bMinY,
      maxY: bMaxY,
    };
  }

  /**
   * Map active touch client coords to a focus-local player target.
   * Preserves grab offset so the ship doesn't jump under the finger.
   */
  _resolveTouchTarget() {
    const input = this.input;
    if (!input.touchEnabled || !input.touchMoveActive) {
      input.touchTarget = null;
      input.clearTouchMoveBegan();
      return;
    }

    const finger = this._clientToPlayerLocal(
      input.touchClientX,
      input.touchClientY,
    );

    if (input.touchMoveBegan) {
      this._touchGrabOffset.x = this.player.group.position.x - finger.x;
      this._touchGrabOffset.y = this.player.group.position.y - finger.y;
      input.clearTouchMoveBegan();
    }

    input.touchTarget = {
      x: finger.x + this._touchGrabOffset.x,
      y: finger.y + this._touchGrabOffset.y,
    };
  }

  /**
   * Client (CSS) pixel → focus-local play-plane position.
   * @param {number} clientX
   * @param {number} clientY
   * @returns {{ x: number, y: number }}
   */
  _clientToPlayerLocal(clientX, clientY) {
    const { x, y, w, h } = this.viewport;
    const vw = Math.max(w, 1);
    const vh = Math.max(h, 1);
    const ndcX = ((clientX - x) / vw) * 2 - 1;
    const ndcY = -((clientY - y) / vh) * 2 + 1;

    this.focus.getWorldPosition(this._focusWorld);
    const planeZ = this._focusWorld.z + this.player.group.position.z;
    const world = this._unprojectToPlane(ndcX, ndcY, planeZ);
    return {
      x: world.x - this._focusWorld.x,
      y: world.y - this._focusWorld.y,
    };
  }

  /**
   * Ray from camera through NDC (x,y) → intersection with world plane z = planeZ.
   * @param {number} ndcX
   * @param {number} ndcY
   * @param {number} planeZ
   */
  _unprojectToPlane(ndcX, ndcY, planeZ) {
    // unproject needs a valid depth; use mid-frustum then ray-intersect the plane
    this._tmpV.set(ndcX, ndcY, 0.5).unproject(this.camera);
    this._tmpDir.copy(this._tmpV).sub(this.camera.position);
    if (Math.abs(this._tmpDir.z) < 1e-6) {
      return new THREE.Vector3(this.camera.position.x, this.camera.position.y, planeZ);
    }
    const t = (planeZ - this.camera.position.z) / this._tmpDir.z;
    return new THREE.Vector3(
      this.camera.position.x + this._tmpDir.x * t,
      this.camera.position.y + this._tmpDir.y * t,
      planeZ,
    );
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);

    const targetAspect = gameConfig.view.aspect;
    let viewW = w;
    let viewH = h;
    let viewX = 0;
    let viewY = 0;

    // Desktop / landscape: pillarbox to a portrait column.
    // Phones already at or narrower than 9:16 fill the whole display (no bars).
    if (w / Math.max(h, 1) > targetAspect) {
      viewW = h * targetAspect;
      viewX = (w - viewW) * 0.5;
    }

    this.viewport = { x: viewX, y: viewY, w: viewW, h: viewH };
    this.camera.aspect = viewW / Math.max(viewH, 1);
    this.camera.updateProjectionMatrix();

    // Align HTML HUD / overlays / touch with the play frame
    const root = document.documentElement;
    root.style.setProperty('--play-x', `${viewX}px`);
    root.style.setProperty('--play-y', `${viewY}px`);
    root.style.setProperty('--play-w', `${viewW}px`);
    root.style.setProperty('--play-h', `${viewH}px`);
  }

  dispose() {
    this._running = false;
    cancelAnimationFrame(this._raf);
    window.removeEventListener('resize', this._onResize);
    this.input.dispose();
    this.audio.dispose();
    this.events.clear();
    this.renderer.dispose();
  }
}
