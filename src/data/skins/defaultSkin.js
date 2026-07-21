/**
 * Default whimsical fantasy skin.
 * All theme-specific look lives here so the engine stays theme-agnostic.
 */
export const defaultSkin = {
  id: 'default',
  name: 'Whimsical Fantasy',

  world: {
    clearColor: 0x6ec6ff,
    fogColor: 0x9ed8ff,
    fogNear: 40,
    fogFar: 120,
    ambientColor: 0xfff0e0,
    ambientIntensity: 0.75,
    sunColor: 0xffe8c8,
    sunIntensity: 1.1,
    sunPosition: [30, 50, 20],
  },

  player: {
    // Procedural fallback if sprite load fails
    procedural: {
      bodyColor: 0xe85d4c,
      bellyColor: 0xffe8c8,
      wingColor: 0xc44a3a,
      hornColor: 0xf0c14b,
      eyeColor: 0x1a1430,
      scale: 1,
    },
    /**
     * In-world sprites are BACK/TOP (flying away from camera).
     * Front portrait is for splash / future face HUD only.
     */
    sprites: {
      worldSize: 1.85,
      frontUrl: '/assets/sprites/player/baby_dragon_front.png',
      fly: {
        url: '/assets/sprites/player/baby_dragon_fly_sheet.png',
        cols: 4,
        rows: 1,
        frameCount: 4,
        fps: 10,
      },
      hit: {
        url: '/assets/sprites/player/baby_dragon_hit_sheet.png',
        cols: 4,
        rows: 1,
        frameCount: 4,
        fps: 12,
      },
    },
  },

  enemies: {
    /**
     * Bat visual:
     *   mode: 'procedural' — algorithmic mesh, wing flap, death burst (preferred when simple)
     *   mode: 'sprite'     — static texture at `url` (jpg/png fallback path)
     * Sprite URL kept so we can flip modes without regenerating assets.
     */
    bat: {
      mode: 'procedural',
      url: '/assets/sprites/enemies/bat.png',
      worldSize: 1.2,
      procedural: {
        bodyColor: 0x2b1f38,
        wingColor: 0x3d2a4f,
        membraneColor: 0x4a3560,
        bellyColor: 0x4a3a55,
        earColor: 0x241830,
        eyeColor: 0xff3355,
        scale: 1.1,
      },
    },
    /**
     * Floating rock — gray stone with shaded facets, angry red eyes + frown.
     * Always procedural for now (size/bumpiness vary per spawn).
     */
    rock: {
      mode: 'procedural',
      procedural: {
        /** Slightly warmer mid-gray so cartoon face pops */
        bodyColor: 0x7a8088,
        bodyDark: 0x4a5058,
        bodyLight: 0x9aa0a8,
        eyeColor: 0xff2244,
        outlineColor: 0x1a1c22,
        mouthColor: 0x1a1c22,
        browColor: 0x2a2e36,
        scale: 1,
      },
    },
    wizard: { url: '/assets/sprites/enemies/wizard.png', worldSize: 1.5 },
    archer: { url: '/assets/sprites/enemies/archer.png', worldSize: 1.4 },
    rivalDragon: { url: '/assets/sprites/enemies/rival_dragon.png', worldSize: 1.7 },
    /**
     * Stage-1 boss — sprite sheets from stage1_boss.jpg.
     * Barrel anchors are UV/center-normalized offsets for Three.js FX (no baked beams).
     */
    stage1Boss: {
      worldSize: 7.5,
      fly: {
        url: '/assets/sprites/enemies/stage1_boss_fly_sheet.png',
        cols: 4,
        rows: 1,
        frameCount: 4,
        fps: 8,
      },
      hit: {
        url: '/assets/sprites/enemies/stage1_boss_hit_sheet.png',
        cols: 4,
        rows: 1,
        frameCount: 4,
        fps: 10,
      },
      attack: {
        url: '/assets/sprites/enemies/stage1_boss_attack_sheet.png',
        cols: 4,
        rows: 1,
        frameCount: 4,
        fps: 8,
      },
      /**
       * Muzzle positions relative to sprite center.
       * xNorm/yNorm: fraction of sprite world width/height; +Y up.
       * Measured on attack-frame open muzzles (v4 sheet).
       */
      barrels: {
        left: { xNorm: -0.15, yNorm: -0.22 },
        right: { xNorm: 0.18, yNorm: -0.24 },
      },
    },
  },

  accessories: {
    fireBreathIcon: '/assets/sprites/accessories/icon_fire_breath.png',
    shieldIcon: '/assets/sprites/accessories/icon_shield.png',
    wingBoosterLayer: '/assets/sprites/accessories/layer_wing_booster.png',
    hornCrownLayer: '/assets/sprites/accessories/layer_horn_crown.png',
  },

  backgrounds: {
    skyFar: '/assets/backgrounds/sky_far.png',
    islandsMid: '/assets/backgrounds/islands_mid.png',
    castleFar: '/assets/backgrounds/castle_far.png',
  },

  background: {
    layers: [
      { id: 'far', color: 0x8fd0ff, speed: 0.15, z: -30, cloudDensity: 0.4 },
      { id: 'mid', color: 0x7bc47a, speed: 0.45, z: -12, islandDensity: 0.55 },
      { id: 'near', color: 0x5a9e5a, speed: 0.85, z: -4, propDensity: 0.35 },
    ],
  },

  ui: {
    accent: '#f0c14b',
    danger: '#e85d4c',
    shopPanel: '/assets/sprites/ui/shop_panel.png',
    buttonIdle: '/assets/sprites/ui/button_idle.png',
    buttonHover: '/assets/sprites/ui/button_hover.png',
    buttonPressed: '/assets/sprites/ui/button_pressed.png',
  },
};
