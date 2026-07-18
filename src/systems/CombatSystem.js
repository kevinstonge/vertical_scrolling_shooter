import * as THREE from 'three';
import { gameConfig } from '../data/gameConfig.js';
import { ObjectPool } from '../core/ObjectPool.js';
import { Projectile } from '../entities/Projectile.js';
import { Enemy } from '../entities/Enemy.js';
import { MeatPickup } from '../entities/MeatPickup.js';
import {
  weaponPowerFromDamage,
  enemyStrengthFromStats,
} from '../audio/powerModel.js';

/**
 * Fireballs, bat spawner, collisions, light juice (shake).
 * All combat entities live in focus-local space (same as the player).
 */
export class CombatSystem {
  /**
   * @param {THREE.Object3D} focus
   * @param {import('../data/skins/defaultSkin.js').defaultSkin} skin
   * @param {import('../core/EventBus.js').EventBus} events
   */
  constructor(focus, skin, events) {
    this.focus = focus;
    this.skin = skin;
    this.events = events;

    this.root = new THREE.Group();
    this.root.name = 'combat';
    focus.add(this.root);

    this.projectiles = new ObjectPool(
      () => {
        const p = new Projectile();
        this.root.add(p.mesh);
        return p;
      },
      (p) => p.kill(),
      24,
    );

    this.enemies = new ObjectPool(
      () => {
        const e = new Enemy();
        const bat = skin.enemies?.bat;
        // mode: 'procedural' | 'sprite' — procedural is preferred for bats when set
        if (bat) e.configureVisual(bat);
        this.root.add(e.group);
        return e;
      },
      (e) => e.kill(),
      // Prefill past maxActiveAtFull so late-game density doesn't hitch
      gameConfig.spawner.maxActiveAtFull ?? gameConfig.spawner.maxActive ?? 22,
    );

    this.meat = new ObjectPool(
      () => {
        const m = new MeatPickup();
        this.root.add(m.group);
        return m;
      },
      (m) => m.kill(),
      12,
    );

    this._fireCd = 0;
    this._spawnTimer = gameConfig.spawner.initialDelay;
    this._shake = 0;
    this.score = 0;
    this.enabled = true;
  }

  reset() {
    this.projectiles.releaseAll((p) => p.kill());
    this.enemies.releaseAll((e) => e.kill());
    this.meat.releaseAll((m) => m.kill());
    this._fireCd = 0;
    this._spawnTimer = gameConfig.spawner.initialDelay;
    this._shake = 0;
    this.score = 0;
    this.enabled = true;
  }

  /**
   * @param {number} dt
   * @param {import('../entities/Player.js').Player} player
   * @param {{ fireHeld: boolean }} input
   * @param {{ minX: number, maxX: number, minY: number, maxY: number }} bounds
   * @returns {{ playerDied: boolean }}
   */
  update(dt, player, input, bounds) {
    if (!this.enabled) {
      return { playerDied: false };
    }

    let playerDied = false;

    // --- Fire ---
    this._fireCd = Math.max(0, this._fireCd - dt);
    if (input.fireHeld && this._fireCd <= 0) {
      this._spawnFireball(player);
      this._fireCd = gameConfig.player.fireCooldown;
    }

    // --- Projectiles ---
    const toReleaseP = [];
    for (const p of this.projectiles.active()) {
      const ok = p.update(dt);
      // Cull if far off sides / behind player
      if (
        !ok ||
        p.y > bounds.maxY + 6 ||
        p.y < bounds.minY - 4 ||
        p.x < bounds.minX - 4 ||
        p.x > bounds.maxX + 4
      ) {
        p.kill();
        toReleaseP.push(p);
      }
    }
    for (const p of toReleaseP) this.projectiles.release(p);

    // --- Spawn bats (interval + cap scale gently with progress) ---
    this._spawnTimer -= dt;
    const progress = this._distanceProgress(player.distance ?? 0);
    const maxActive = this._spawnMaxActive(progress);
    if (this._spawnTimer <= 0 && this.enemies.activeCount < maxActive) {
      this._spawnBat(player, bounds);
      this._spawnTimer = this._spawnInterval(progress);
    }

    // --- Enemies (alive + dying death-FX) ---
    const cull = {
      minY: bounds.minY - 3,
      maxY: bounds.maxY,
      minX: bounds.minX,
      maxX: bounds.maxX,
    };
    const playerPos = {
      x: player.group.position.x,
      y: player.group.position.y,
    };
    const toReleaseE = [];
    for (const e of this.enemies.active()) {
      // Cull only living enemies that leave the view; dying ones finish VFX in place
      if (!e.update(dt, cull, playerPos)) {
        toReleaseE.push(e);
      }
    }
    for (const e of toReleaseE) this.enemies.release(e);

    // --- Meat pickups (fall, pulse, expire) ---
    const toReleaseM = [];
    for (const m of this.meat.active()) {
      if (!m.update(dt, { minY: cull.minY })) {
        toReleaseM.push(m);
      }
    }
    for (const m of toReleaseM) this.meat.release(m);

    // --- Collisions: fireball ↔ enemy (alive only; dying is not collidable) ---
    // Off-screen hits are ignored entirely (no damage, SFX, score, or drops).
    // Fireballs pass through enemies outside the play frame until they enter view.
    for (const p of [...this.projectiles.active()]) {
      if (!p.alive) continue;
      for (const e of [...this.enemies.active()]) {
        if (!e.alive) continue;
        if (!this._inView(e.x, e.y, bounds)) continue;
        if (this._circlesHit(p.x, p.y, p.radius, e.x, e.y, e.radius)) {
          const hitPayload = {
            weapon: p.weapon ?? 'fireball',
            damage: p.damage,
            power: p.power ?? weaponPowerFromDamage(p.damage),
            enemyType: e.type,
            enemyMaxHealth: e.maxHealth,
          };
          p.kill();
          this.projectiles.release(p);
          const killed = e.takeDamage(p.damage);
          // Hit SFX always; death SFX is separate (and more characterful)
          this.events.emit('enemy:hit', { ...hitPayload, killed });
          if (killed) {
            // Keep entity active while death burst plays; update() releases when done
            this._onEnemyKilled(e);
          }
          break;
        }
      }
    }

    // --- Collisions: player ↔ enemy (mutual damage; dive-bomb = suicide hit) ---
    if (player._invuln <= 0) {
      for (const e of [...this.enemies.active()]) {
        if (!e.alive) continue;
        if (
          this._circlesHit(
            player.group.position.x,
            player.group.position.y,
            player.radius,
            e.x,
            e.y,
            e.radius,
          )
        ) {
          // Dive-bomb: bat sacrifices itself on impact (no partial body scrape)
          if (e.isDiveBombing) {
            const diveMul =
              gameConfig.enemies.bat.aggression?.diveBomb?.contactMul ?? 1.35;
            const dmg = Math.round(
              (e.contactDamage ?? gameConfig.player.collisionDamageToPlayer) *
                diveMul,
            );
            e.startDeath();
            this.events.emit('enemy:hit', {
              weapon: 'dive',
              damage: e.maxHealth,
              power: weaponPowerFromDamage(e.maxHealth),
              enemyType: e.type,
              enemyMaxHealth: e.maxHealth,
              killed: true,
            });
            this._onEnemyKilled(e);
            playerDied = player.damage(dmg) || playerDied;
            this._shake = Math.max(this._shake, 0.32);
            this.events.emit('player:hurt', { amount: dmg, source: 'dive' });
            break;
          }

          const bodyDmg = gameConfig.player.collisionDamageToEnemy;
          const bodyPower = weaponPowerFromDamage(bodyDmg);
          const batDied = e.takeDamage(bodyDmg);
          this.events.emit('enemy:hit', {
            weapon: 'body',
            damage: bodyDmg,
            power: bodyPower,
            enemyType: e.type,
            enemyMaxHealth: e.maxHealth,
            killed: batDied,
          });
          if (batDied) {
            this._onEnemyKilled(e);
          }

          // Player takes contact damage
          const dmg =
            e.contactDamage ?? gameConfig.player.collisionDamageToPlayer;
          playerDied = player.damage(dmg) || playerDied;
          this._shake = Math.max(this._shake, 0.22);
          this.events.emit('player:hurt', { amount: dmg });

          // Only one contact resolve per frame while invuln starts
          break;
        }
      }
    }

    // --- Collisions: player ↔ meat ---
    // Heal when damaged; at full HP touch shows a "full" float (item stays).
    for (const m of [...this.meat.active()]) {
      if (!m.alive) continue;
      if (
        !this._circlesHit(
          player.group.position.x,
          player.group.position.y,
          player.radius,
          m.x,
          m.y,
          m.radius,
        )
      ) {
        continue;
      }

      if (player.health >= player.maxHealth) {
        const now = performance.now();
        // Debounce so parking on a piece doesn't spam popups
        if (!m._fullPopupAt || now - m._fullPopupAt > 1100) {
          m._fullPopupAt = now;
          this.events.emit('pickup:meat-full', {
            x: m.x,
            y: m.y,
            healAmount: m.healAmount,
          });
        }
        continue;
      }

      const amount = m.healAmount;
      const prevHealth = player.health;
      player.heal(amount);
      const baseHeal = gameConfig.collectibles?.meat?.baseHeal ?? 4;
      this.events.emit('pickup:meat', {
        amount,
        size: amount / baseHeal,
        prevHealth,
        health: player.health,
        maxHealth: player.maxHealth,
      });
      m.kill();
      this.meat.release(m);
      // If this piece topped us off, leave remaining meat on the ground
      if (player.health >= player.maxHealth) break;
    }

    // Decay screen shake
    if (this._shake > 0) {
      this._shake = Math.max(0, this._shake - dt);
    }

    return { playerDied };
  }

  /**
   * @param {import('../entities/Player.js').Player} player
   */
  _spawnFireball(player) {
    const mouth = gameConfig.player.mouthOffset;
    const x = player.group.position.x + mouth.x;
    const y = player.group.position.y + mouth.y;
    const z = (player.group.position.z || 0) + (mouth.z ?? 0.15);
    const damage =
      player.fireballDamage ?? gameConfig.player.fireballDamage ?? 25;
    const power = weaponPowerFromDamage(damage);
    const p = this.projectiles.acquire();
    // Straight up the playfield (toward enemies / top of screen)
    p.spawn(x, y, z, 0, 1, { damage, weapon: 'fireball', power });
    this.events.emit('player:fire', {
      weapon: 'fireball',
      damage,
      power,
    });
  }

  /**
   * @param {import('../entities/Player.js').Player} player
   * @param {{ minX: number, maxX: number, maxY: number }} bounds
   */
  _spawnBat(player, bounds) {
    const base = gameConfig.enemies.bat;
    const agr = this._sampleBatAggression(player.distance ?? 0);
    const stats = this._scaleBatStats(base, agr);
    const canDiveBomb = this._rollDiveBomb(agr);

    const margin = 0.8;
    const minX = bounds.minX + margin;
    const maxX = bounds.maxX - margin;
    const x = minX + Math.random() * Math.max(0.1, maxX - minX);
    // Ahead of the visible top
    const y = bounds.maxY + 1.2 + Math.random() * 2.5;
    const pattern = Math.random() < 0.55 ? 'sine' : 'straight';

    const e = this.enemies.acquire();
    e.spawn({
      type: 'bat',
      x,
      y,
      z: 0.1,
      pattern,
      stats,
      aggression: agr,
      canDiveBomb,
    });
  }

  /**
   * Journey progress 0..1 from player.distance (smoothstep).
   * Shared by aggression mix ceiling and spawn density.
   * @param {number} distance
   * @returns {number}
   */
  _distanceProgress(distance) {
    const cfg = gameConfig.enemies.bat.aggression;
    if (!cfg) return 0;
    const start = cfg.startDistance ?? 70;
    const full = cfg.fullDistance ?? 750;
    if (distance <= start) return 0;
    if (distance >= full) return 1;
    const t = (distance - start) / Math.max(1, full - start);
    return t * t * (3 - 2 * t); // smoothstep
  }

  /**
   * Sample one bat's aggression from an expanding mix.
   * - Ceiling grows with progress (early: only basics; later: up to red).
   * - Weighted so late game favors high agr, but basic still rolls.
   * @param {number} distance
   * @returns {number} 0..1
   */
  _sampleBatAggression(distance) {
    const progress = this._distanceProgress(distance);
    const ceiling = progress; // expanding max aggression
    if (ceiling <= 0.001) return 0;

    const mix = gameConfig.enemies.bat.aggression?.mix ?? {};
    const basicChance = this._lerp(
      mix.basicChanceAtStart ?? 0.85,
      mix.basicChanceAtFull ?? 0.16,
      progress,
    );
    if (Math.random() < basicChance) return 0;

    // Non-basic: power-bias within [0, ceiling]
    // bias > 1 → more low agr; bias < 1 → more high agr
    const bias = this._lerp(
      mix.biasAtStart ?? 2.1,
      mix.biasAtFull ?? 0.5,
      progress,
    );
    const u = Math.pow(Math.random(), Math.max(0.05, bias));
    return Math.min(1, u * ceiling);
  }

  /**
   * Spawn delay for current progress (shorter later).
   * @param {number} progress 0..1
   */
  _spawnInterval(progress) {
    const s = gameConfig.spawner;
    const start = s.interval ?? 1.15;
    const end = s.intervalAtFull ?? start * 0.7;
    return this._lerp(start, end, progress);
  }

  /**
   * Active enemy cap for current progress.
   * @param {number} progress 0..1
   */
  _spawnMaxActive(progress) {
    const s = gameConfig.spawner;
    const start = s.maxActive ?? 16;
    const end = s.maxActiveAtFull ?? start;
    return Math.round(this._lerp(start, end, progress));
  }

  /**
   * @param {number} a
   * @param {number} b
   * @param {number} t
   */
  _lerp(a, b, t) {
    const u = Math.max(0, Math.min(1, t));
    return a + (b - a) * u;
  }

  /**
   * @param {typeof gameConfig.enemies.bat} base
   * @param {number} agr 0..1
   */
  _scaleBatStats(base, agr) {
    const cfg = base.aggression ?? {};
    const a = Math.max(0, Math.min(1, agr));
    const speedMul = 1 + a * ((cfg.maxSpeedMul ?? 1.42) - 1);
    const healthMul = 1 + a * ((cfg.maxHealthMul ?? 1.65) - 1);
    const scoreMul = 1 + a * ((cfg.maxScoreMul ?? 1.8) - 1);
    const contactMul = 1 + a * ((cfg.maxContactMul ?? 1.25) - 1);
    return {
      ...base,
      health: Math.round(base.health * healthMul),
      speed: base.speed * speedMul,
      score: Math.round(base.score * scoreMul),
      contactDamage: Math.round(base.contactDamage * contactMul),
    };
  }

  /**
   * Spawn-time roll: can this bat dive-bomb later?
   * Tied to aggression — low agr never, high agr often.
   * @param {number} agr
   * @returns {boolean}
   */
  _rollDiveBomb(agr) {
    const dive = gameConfig.enemies.bat.aggression?.diveBomb;
    if (!dive) return false;
    const minA = dive.minAggression ?? 0.4;
    if (agr < minA) return false;
    const t = (agr - minA) / Math.max(0.001, 1 - minA);
    const chance =
      (dive.chanceAtMin ?? 0.12) +
      t * ((dive.chanceAtMax ?? 0.62) - (dive.chanceAtMin ?? 0.12));
    return Math.random() < chance;
  }

  /**
   * @param {Enemy} e
   */
  _onEnemyKilled(e) {
    this.score += e.scoreValue;
    const strength = enemyStrengthFromStats(e);
    this.events.emit('enemy:killed', {
      type: e.type,
      score: e.scoreValue,
      maxHealth: e.maxHealth,
      contactDamage: e.contactDamage,
      strength,
    });
    this._shake = Math.max(this._shake, 0.08);
    this._tryDropMeat(e, strength);
  }

  /**
   * Random meat drop scaled by enemy strength + small heal variance.
   * Balance: dropChance * baseHeal ≈ 1 HP expected per basic-bat kill
   * (so ~100 bats ≈ one full health bar on average).
   *
   * @param {Enemy} e
   * @param {number} strength
   */
  _tryDropMeat(e, strength) {
    const cfg = gameConfig.collectibles?.meat;
    if (!cfg) return;

    if (Math.random() > (cfg.dropChance ?? 0.25)) return;

    const strengthMul =
      1 + (cfg.strengthInfluence ?? 0.5) * ((strength ?? 1) - 1);
    const variance = cfg.healVariance ?? 0.35;
    const randMul = 1 + (Math.random() * 2 - 1) * variance;
    const raw = (cfg.baseHeal ?? 4) * Math.max(0.25, strengthMul) * randMul;
    // Keep one decimal so small pieces still differ; floor at 1 HP
    const healAmount = Math.max(1, Math.round(raw * 10) / 10);
    const scale = healAmount / (cfg.baseHeal || 1);

    const m = this.meat.acquire();
    m.spawn(e.x, e.y, (e.group?.position?.z ?? 0.1) + 0.05, {
      healAmount,
      scale,
    });
  }

  /**
   * @param {number} x1
   * @param {number} y1
   * @param {number} r1
   * @param {number} x2
   * @param {number} y2
   * @param {number} r2
   */
  _circlesHit(x1, y1, r1, x2, y2, r2) {
    const dx = x1 - x2;
    const dy = y1 - y2;
    const r = r1 + r2;
    return dx * dx + dy * dy <= r * r;
  }

  /**
   * True if a point is inside the playable view frame (focus-local).
   * Used to ignore off-screen combat hits (no damage / events / drops).
   * @param {number} x
   * @param {number} y
   * @param {{ minX: number, maxX: number, minY: number, maxY: number }} bounds
   */
  _inView(x, y, bounds) {
    return (
      x >= bounds.minX &&
      x <= bounds.maxX &&
      y >= bounds.minY &&
      y <= bounds.maxY
    );
  }

  /** Current shake amplitude (0..~0.25) for camera offset */
  get shakeAmount() {
    return this._shake;
  }
}
