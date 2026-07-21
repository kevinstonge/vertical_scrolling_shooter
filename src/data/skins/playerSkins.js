/**
 * Player appearance packs (palette / costume variants).
 * Full world theme stays in defaultSkin; these only swap dragon art + procedural colors.
 *
 * Drop-in convention:
 *   public/assets/sprites/player/skins/<id>/{front,fly_sheet,hit_sheet}.png
 * Register here with the same id.
 */

const DEFAULT_CLIP_META = {
  fly: { cols: 4, rows: 1, frameCount: 4, fps: 10 },
  hit: { cols: 4, rows: 1, frameCount: 4, fps: 12 },
};

/**
 * @param {string} id
 * @param {string} name
 * @param {object} procedural
 * @param {{ base?: string }} [opts] if base omitted, uses skins/<id>/ paths
 */
function pack(id, name, procedural, opts = {}) {
  const base =
    opts.base ?? `/assets/sprites/player/skins/${id}`;
  const isDefaultRoot = opts.base === '/assets/sprites/player';

  return {
    id,
    name,
    procedural: {
      scale: 1,
      ...procedural,
    },
    sprites: {
      worldSize: 1.85,
      frontUrl: isDefaultRoot
        ? `${base}/baby_dragon_front.png`
        : `${base}/front.png`,
      fly: {
        url: isDefaultRoot
          ? `${base}/baby_dragon_fly_sheet.png`
          : `${base}/fly_sheet.png`,
        ...DEFAULT_CLIP_META.fly,
      },
      hit: {
        url: isDefaultRoot
          ? `${base}/baby_dragon_hit_sheet.png`
          : `${base}/hit_sheet.png`,
        ...DEFAULT_CLIP_META.hit,
      },
    },
  };
}

/** Coral — original locked master art */
export const coralSkin = pack(
  'coral',
  'Coral',
  {
    bodyColor: 0xe85d4c,
    bellyColor: 0xffe8c8,
    wingColor: 0xc44a3a,
    hornColor: 0xf0c14b,
    eyeColor: 0x1a1430,
  },
  { base: '/assets/sprites/player' },
);

/** Leafy green variant */
export const emeraldSkin = pack('emerald', 'Emerald', {
  bodyColor: 0x2ecc71,
  bellyColor: 0xfff0d0,
  wingColor: 0x1f9e55,
  hornColor: 0xf0c14b,
  eyeColor: 0x1a4a40,
});

/** Bright near-neon purple variant */
export const neonPurpleSkin = pack('neon_purple', 'Neon Purple', {
  bodyColor: 0xc44dff,
  bellyColor: 0xffe8f8,
  wingColor: 0x9a2dff,
  hornColor: 0xf0c14b,
  eyeColor: 0x1a1430,
});

/**
 * Web-suit costume (hero red/blue with webbing).
 * Black dragon silhouette emblem + bright teal eyes.
 * Logo: skins/spider_dragon/emblem_logo_black_on_white.png
 */
export const spiderDragonSkin = pack('spider_dragon', 'Spider-Dragon', {
  bodyColor: 0xe53935,
  bellyColor: 0x1e3a8a,
  wingColor: 0x1d4ed8,
  hornColor: 0xf0c14b,
  eyeColor: 0x1a9e8a,
});

/**
 * 1980s neon fashion costume: hot magenta body, cyan wings, sweatband,
 * cyan wayfarers, lightning/triangle face paint, wristbands.
 */
export const rad80sSkin = pack('rad_80s', 'Rad 80s', {
  bodyColor: 0xff2d95,
  bellyColor: 0xffe8c8,
  wingColor: 0x00d4ff,
  hornColor: 0xf0c14b,
  eyeColor: 0x1a1430,
});

/**
 * 80s fashion v2: Memphis graphic tee, blue jeans, yellow/cyan headband
 * (contrasts skin), cyan shades, face paint. Coral-pink scales under clothes.
 */
export const rad80sV2Skin = pack('rad_80s_v2', 'Rad 80s v2', {
  bodyColor: 0xe85d4c,
  bellyColor: 0xffe8c8,
  wingColor: 0x00d4ff,
  hornColor: 0xf0c14b,
  eyeColor: 0x1a1430,
});

/**
 * 80s fashion v3: same coral dragon + Memphis geometric graphic tee only.
 * Wayfarer sunglasses on front portrait; bare scale legs (no pants).
 */
export const rad80sV3Skin = pack('rad_80s_v3', 'Rad 80s v3', {
  bodyColor: 0xe85d4c,
  bellyColor: 0xffe8c8,
  wingColor: 0xc44a3a,
  hornColor: 0xf0c14b,
  eyeColor: 0x1a1430,
});

/** Ordered list for title-screen cycle */
export const playerSkinList = [
  coralSkin,
  emeraldSkin,
  neonPurpleSkin,
  spiderDragonSkin,
  rad80sSkin,
  rad80sV2Skin,
  rad80sV3Skin,
];

/** @type {Record<string, typeof coralSkin>} */
export const playerSkinsById = Object.fromEntries(
  playerSkinList.map((s) => [s.id, s]),
);

export const DEFAULT_PLAYER_SKIN_ID = 'coral';
export const PLAYER_SKIN_STORAGE_KEY = 'dragonScroll.playerSkin';

/**
 * @param {string | null | undefined} id
 */
export function resolvePlayerSkin(id) {
  // Legacy id from the spider_dragon_2 work folder (renamed to spider_dragon)
  if (id === 'spider_dragon_2') id = 'spider_dragon';
  if (id && playerSkinsById[id]) return playerSkinsById[id];
  return playerSkinsById[DEFAULT_PLAYER_SKIN_ID] ?? coralSkin;
}

/**
 * @returns {string}
 */
export function loadStoredPlayerSkinId() {
  try {
    let raw = localStorage.getItem(PLAYER_SKIN_STORAGE_KEY);
    if (raw === 'spider_dragon_2') {
      raw = 'spider_dragon';
      try {
        localStorage.setItem(PLAYER_SKIN_STORAGE_KEY, raw);
      } catch {
        /* ignore */
      }
    }
    if (raw && playerSkinsById[raw]) return raw;
  } catch {
    /* private mode / blocked storage */
  }
  return DEFAULT_PLAYER_SKIN_ID;
}

/**
 * @param {string} id
 */
export function storePlayerSkinId(id) {
  try {
    if (playerSkinsById[id]) {
      localStorage.setItem(PLAYER_SKIN_STORAGE_KEY, id);
    }
  } catch {
    /* ignore */
  }
}

/**
 * @param {string} currentId
 * @returns {typeof coralSkin}
 */
export function nextPlayerSkin(currentId) {
  const i = playerSkinList.findIndex((s) => s.id === currentId);
  const next = playerSkinList[(i + 1) % playerSkinList.length];
  return next;
}
