/**
 * Core gameplay constants (theme-agnostic numbers).
 */
export const gameConfig = {
  playfield: {
    /**
     * Fallback bounds used only before the first view-frustum sample.
     * Runtime movement is clamped to the visible portrait frame (hitbox inset).
     */
    halfWidth: 8,
    minY: -5.5,
    maxY: 4.5,
    /** World units scrolled per second at base speed */
    scrollSpeed: 6,
  },

  /**
   * Portrait play frame: game view is letter/pillar-boxed to this aspect (w/h).
   * Wider desktops show neutral side panels; phones near 9:16 fill the screen.
   */
  view: {
    /** Width / height of the playable frame */
    aspect: 9 / 16,
    /** Neutral color for desktop side (and letterbox) panels */
    letterboxColor: 0x0b1020,
  },

  /**
   * Stage / journey progression (HUD + boss schedule).
   *
   * Each stage is `length` world distance units. Boss spawns at every multiple of
   * length (200, 400, …). The distance cell fill = (distance % length) / length
   * while flying a stage; stays full during the boss fight; resets empty once the
   * boss is defeated (fight ends) and fills again toward the next encounter.
   */
  stage: {
    /**
     * Stage / boss interval in world distance units.
     * Later stages can raise length and swap boss sprites/mechanics.
     * @type {number}
     */
    length: 200,
    /**
     * While a boss fight is active (alive or death FX), other enemy spawn
     * intervals are multiplied by this factor (0.1 → 10% of normal frequency).
     * Restored to full rate after the boss dies.
     */
    bossPhaseOtherEnemyRate: 0.1,
    /**
     * World/camera scroll multiplier while the stage-1 boss is alive or dying.
     * 0 = arena fight (player free, boss stays on screen). Restored after death.
     */
    bossPhaseScrollMul: 0,
  },

  camera: {
    /** Distance from playfield focus */
    distance: 18,
    /** Height offset below look target */
    height: 2,
    /** Look-at offset slightly ahead of player in scroll direction */
    lookAhead: 2,
    /** FOV for perspective camera */
    fov: 42,
    /**
     * Camera Z as a fraction of distance (elevated, looking slightly down the path).
     * Horizontal position stays fixed at world X = 0 — no side pan or bank.
     */
    zFactor: 0.65,
  },

  player: {
    maxHealth: 100,
    moveSpeed: 12,
    /**
     * Collision radius — intentionally smaller than the sprite (~1.85 world units)
     * so there is grace padding inside the visible silhouette.
     */
    radius: 0.38,
    fireCooldown: 0.2,
    /** Fireball damage to enemies */
    fireballDamage: 25,
    /** Body-check damage dealt TO enemies (much weaker than fireballs) */
    collisionDamageToEnemy: 6,
    /** Fallback contact damage taken FROM enemies if type has no contactDamage */
    collisionDamageToPlayer: 14,
    invulnDuration: 0.65,
    /** Mouth offset in player-local space (fireball spawn, toward head / top of sprite) */
    mouthOffset: { x: 0, y: 0.52, z: 0.12 },
  },

  projectile: {
    fireball: {
      speed: 20,
      radius: 0.2,
      lifetime: 1.6,
      /** Uses player.fireballDamage when spawning; kept here for reference */
      damage: 25,
      color: 0xff2a1a,
      glowColor: 0xff6633,
    },
    /**
     * Boss short red lasers — straight volleys (aim locked for the whole burst).
     */
    bossLaser: {
      speed: 42,
      radius: 0.14,
      lifetime: 0.7,
      damage: 18,
      color: 0xff1a1a,
      glowColor: 0xff5533,
      length: 0.85,
      /** Burst locks aim on first shot; no mid-flight chase */
      homing: false,
      homingTurnRate: 0,
    },
  },

  enemies: {
    bat: {
      health: 30,
      radius: 0.42,
      speed: 3.8,
      score: 10,
      /** Damage applied to player on contact */
      contactDamage: 14,
      /** Default flight pattern; spawner may override */
      pattern: 'sine',
      sineAmplitude: 1.35,
      sineFrequency: 2.1,
      /**
       * Progress-scaled aggression. Distance expands the *range* of aggression
       * a spawn can roll — not a single fixed value. Early: only basic.
       * Late: mix of basic → purple → red (biased high, basic still possible).
       */
      aggression: {
        /**
         * Distance before mix expands / where ceiling hits 1.0.
         * Intentionally snappy so purple → red mix shows up within a short run.
         */
        startDistance: 10,
        fullDistance: 110,
        /**
         * Mix sampling within [0, ceiling(progress)]:
         *   basicChance* — flat chance of agr = 0 (vanilla black bat)
         *   bias*        — power on random for the non-basic draw;
         *                  >1 favors low agr, <1 favors high agr
         */
        mix: {
          /** At full progress, still this chance of a pure basic bat */
          basicChanceAtStart: 0.85,
          basicChanceAtFull: 0.16,
          /** Power for U^bias * ceiling (after basic roll fails) */
          biasAtStart: 2.1,
          biasAtFull: 0.5,
        },
        /** Multipliers at aggression = 1 (linear from 1.0 at agr = 0) */
        maxSpeedMul: 1.42,
        maxHealthMul: 1.65,
        maxScoreMul: 1.8,
        maxContactMul: 1.25,
        /**
         * Dive-bomb (suicide dive at the player).
         * Only considered once aggression ≥ minAggression.
         * Chance is rolled at spawn; actual dive triggers when in range.
         */
        diveBomb: {
          minAggression: 0.4,
          /** Chance at minAggression that a bat is a “diver” type */
          chanceAtMin: 0.12,
          /** Chance at aggression = 1 */
          chanceAtMax: 0.62,
          /** Brief pose before committing direction (wings up, claws out) */
          telegraphDuration: 0.28,
          /** Locked dive speed (dodgeable but urgent) */
          diveSpeed: 10.5,
          /** Don’t dive immediately on spawn */
          minAge: 0.55,
          /**
           * Only consider diving when bat is this far above the player (Y).
           * Too close → already past the window; too far → wait.
           */
          triggerYAbovePlayer: 1.1,
          triggerYMaxAbove: 7.5,
          /** Contact damage multiplier while diving (suicide strike) */
          contactMul: 1.35,
        },
      },
    },
    /**
     * Floating rock — map-stationary obstacle (drifts top→bottom with scroll).
     * Fireballs damage it; body collision hurts the player only (rock unharmed).
     * High gem drop rate; no meat.
     */
    /**
     * Stage-1 boss (vampire bat on steampunk gun-machine).
     * Recurs every stage.length distance units (default placeholder boss).
     */
    stage1Boss: {
      health: 420,
      /** Hit radius scales with world size at spawn; this is the base at worldWidth=1 */
      radius: 0.38,
      score: 500,
      contactDamage: 22,
      /** Target width as fraction of playfield width (maxX - minX); ~2× prior 0.3 */
      screenWidthFraction: 0.58,
      /**
       * Stay in the top half of the view (0 = bottom, 1 = top).
       * Recomputed every frame from current frustum so the boss can't scroll off.
       */
      topBandMin: 0.52,
      topBandMax: 0.9,
      /** Looping path */
      path: {
        /** Horizontal wander amplitude as fraction of half playfield width */
        xAmpFraction: 0.58,
        /** Vertical wander inside the top band (fraction of band height) */
        yAmpFraction: 0.4,
        /** A bit snappier patrol */
        speed: 0.58,
        /** Secondary loop frequencies (rad-ish multipliers) */
        freqA: 0.7,
        freqB: 1.35,
        reseedMin: 4.5,
        reseedMax: 8.5,
      },
      /** Weapon: tight 3-shot burst (shared aim), then cooldown */
      weapon: {
        telegraphDuration: 0.55,
        burstCount: 3,
        /** Wall-clock for the whole burst — shots grouped close together */
        burstDuration: 0.42,
        cooldown: 2.0,
        /**
         * If true, all shots in a burst reuse the aim computed on the first
         * shot (no re-track between volleys).
         */
        lockBurstAim: true,
        /** Damage per short red laser */
        laserDamage: 18,
        laserSpeed: 42,
        laserRadius: 0.14,
        laserLifetime: 0.7,
        laserLength: 0.85,
        laserColor: 0xff1a1a,
        laserGlow: 0xff5533,
        /** Telegraph glow at barrel tips */
        telegraphColor: 0xff3344,
        telegraphMaxScale: 0.38,
      },
      death: {
        duration: 1.15,
        /** Palette sampled from boss art */
        colors: [
          0xc9a26a, // brass
          0x8a6a3e, // dark brass
          0x1a1218, // cape black
          0x4a3428, // wing brown
          0xff4422, // eye / core orange-red
          0xffcc66, // spark gold
          0xe8e0d8, // pale skin flash
        ],
      },
      drops: {
        smallGems: 4,
        largeGems: 2,
        largeGemMul: 4,
        meatPieces: 3,
        meatHealBase: 8,
        meatHealVariance: 0.3,
        scatterSpeed: 2.4,
      },
    },
    rock: {
      /** Mean max HP; ~2 fireballs (25 dmg) kill most, 3 for chunkier ones */
      health: 48,
      /** Random HP mul range: health * [1 - variance, 1 + variance] */
      healthVariance: 0.18,
      /** Hitbox — ~20% smaller than first pass */
      radius: 0.44,
      /**
       * Focus-local speed toward -Y. Match scroll so the rock feels planted
       * on the map while the dragon flies past.
       */
      speed: 6,
      score: 25,
      contactDamage: 18,
      /**
       * Procedural size mul rolled at spawn (visual + hitbox scale together).
       * ~20% smaller average than first pass (was 0.88–1.18).
       */
      scaleMin: 0.7,
      scaleMax: 0.94,
      /** Mild lumpiness only — cartoony, not gravelly */
      bumpiness: 0.32,
      bumpinessVariance: 0.12,
    },
  },

  /**
   * World pickups. Balance knobs for difficulty:
   *   expectedHealPerKill ≈ dropChance * baseHeal
   * Target: ~100 bat kills restore one full health bar (maxHealth).
   * With maxHealth=100 → aim for expectedHealPerKill ≈ 1.0
   */
  collectibles: {
    meat: {
      /**
       * Chance a killed bat drops meat. Not every bat drops.
       * 0.25 * 4 baseHeal ≈ 1 HP expected per kill.
       */
      dropChance: 0.25,
      /** Mean heal when a piece drops (before variance / strength). */
      baseHeal: 4,
      /**
       * Random heal multiplier range: [1 - variance, 1 + variance].
       * Symmetric so average stays near baseHeal * strengthMul.
       */
      healVariance: 0.35,
      /**
       * Scales heal (and visual size) with enemy strength.
       * strength 1.0 (basic bat) → no change.
       * heal *= 1 + strengthInfluence * (strength - 1)
       */
      strengthInfluence: 0.5,
      /** Collision radius at scale 1.0 (mesh is compact; stay generous enough to grab) */
      radius: 0.2,
      /**
       * Visual size: (heal / baseHeal) * visualSize, then clamped.
       * visualSize ~0.55 keeps average snacks small; max stays below old “large” pieces.
       */
      visualSize: 0.55,
      minScale: 0.38,
      maxScale: 0.78,
      /** Fall toward bottom of playfield (world units / s) */
      fallSpeed: 1.55,
      /** Horizontal drift amplitude */
      driftSpeed: 0.45,
      lifetime: 14,
      bobSpeed: 3.8,
      bobAmp: 0.05,
      /** Neon-ish purple powerup glow */
      glowColor: 0xc44dff,
      glowPulseSpeed: 5.2,
      /** Raw-steak red flesh */
      fleshColor: 0xb82828,
      fleshDeep: 0x7a1616,
      fleshHighlight: 0xd44a42,
      /** Charred / bat-skin edge (near black) */
      skinColor: 0x0e0c10,
      skinEdge: 0x1c161c,
    },
    /**
     * Currency gems — primarily from rocks (~70% drop). HUD already shows ◆ currency.
     */
    gem: {
      /** Chance a killed rock drops a gem */
      dropChance: 0.7,
      /** Mean currency value when a gem drops */
      baseValue: 1,
      /** Random value mul: [1 - variance, 1 + variance]; rounded to int ≥ 1 */
      valueVariance: 0.35,
      /**
       * Chance for a slightly larger multi-gem (value * bigMul) — keeps most drops small.
       */
      bigChance: 0.12,
      bigMul: 3,
      radius: 0.18,
      visualSize: 0.62,
      minScale: 0.48,
      maxScale: 0.95,
      fallSpeed: 1.35,
      driftSpeed: 0.4,
      lifetime: 16,
      bobSpeed: 4.2,
      bobAmp: 0.07,
      /** Crystal cyan / aqua — matches HUD gem icon */
      color: 0x5ad4ff,
      colorDeep: 0x1a7ab8,
      colorHighlight: 0xc8f4ff,
      glowColor: 0x6ee8ff,
      glowPulseSpeed: 5.6,
    },
  },

  spawner: {
    initialDelay: 1.2,
    /** Base delay between bat spawns early on */
    interval: 1.15,
    /**
     * Progress (same distance curve as bat aggression) shortens spawn delay
     * and raises the active cap slightly — denser, not a flood.
     */
    intervalAtFull: 0.78,
    maxActive: 16,
    maxActiveAtFull: 22,
    /**
     * Rocks are intentionally rarer than bats — sparse obstacles + gem sources.
     */
    rock: {
      initialDelay: 5.5,
      interval: 5.2,
      intervalAtFull: 3.8,
      maxActive: 4,
    },
  },

  segments: {
    height: 20,
    poolSize: 6,
    /** Sky card width — must cover portrait FOV with margin */
    skyWidth: 72,
  },

  /**
   * Audio defaults. Procedural SFX live in `src/audio/`; file overrides later.
   * Levels are intentionally conservative — early fireballs should feel soft.
   *
   * power / strength: relative scales used by synths (1.0 = reference).
   *   power    = damage / referenceDamage
   *   strength = enemy.maxHealth / referenceHealth (light score bias in code)
   */
  audio: {
    masterVolume: 0.7,
    /** SFX bus scale — sit clearly above BGM in the mix */
    sfxVolume: 1.45,
    /** BGM bus level — keep under SFX so combat stays readable */
    musicVolume: 0.32,
    muted: false,
    /** Default track id when a run starts (see src/audio/music/tracks) */
    defaultMusic: 'level1',
    power: {
      /** Damage that maps to power = 1.0 (basic fireball) */
      referenceDamage: 25,
    },
    strength: {
      /** Max health that maps to strength = 1.0 (basic bat) */
      referenceHealth: 30,
    },
    sfx: {
      /** Base peak gains before power/strength shaping */
      fireball: 0.2,
      hit: 0.24,
      enemyDeath: 0.28,
      meatPickup: 0.3,
      gemPickup: 0.28,
      bossLaser: 0.22,
    },
  },
};
