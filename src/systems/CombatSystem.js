import * as THREE from 'three';
import { gameConfig } from '../data/gameConfig.js';
import { ObjectPool } from '../core/ObjectPool.js';
import { Projectile } from '../entities/Projectile.js';
import { Enemy } from '../entities/Enemy.js';
import { RockEnemy } from '../entities/RockEnemy.js';
import { Stage1Boss } from '../entities/Stage1Boss.js';
import { MeatPickup } from '../entities/MeatPickup.js';
import { GemPickup } from '../entities/GemPickup.js';
import {
  weaponPowerFromDamage,
  enemyStrengthFromStats,
} from '../audio/powerModel.js';

/**
 * Fireballs, bat/rock spawners, collisions, light juice (shake).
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
      48,
    );

    /** @type {Stage1Boss | null} */
    this.boss = null;
    /**
     * Next distance threshold for a boss encounter (every stage.length units).
     * Advanced when the current boss is defeated so fights can recur.
     */
    this._nextBossAt = gameConfig.stage?.length ?? 100;
    /** Last player distance seen in update (for next-boss scheduling). */
    this._lastPlayerDistance = 0;
    this._initBoss(skin);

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

    this.rocks = new ObjectPool(
      () => {
        const r = new RockEnemy();
        const rockSkin = skin.enemies?.rock;
        if (rockSkin) r.configureVisual(rockSkin);
        this.root.add(r.group);
        return r;
      },
      (r) => r.kill(),
      gameConfig.spawner.rock?.maxActive ?? 4,
    );

    this.meat = new ObjectPool(
      () => {
        const m = new MeatPickup();
        this.root.add(m.group);
        return m;
      },
      (m) => m.kill(),
      24,
    );

    this.gems = new ObjectPool(
      () => {
        const g = new GemPickup();
        this.root.add(g.group);
        return g;
      },
      (g) => g.kill(),
      32,
    );

    this._fireCd = 0;
    this._spawnTimer = gameConfig.spawner.initialDelay;
    this._rockSpawnTimer =
      gameConfig.spawner.rock?.initialDelay ?? 5.5;
    this._shake = 0;
    this.score = 0;
    this.enabled = true;
  }

  /**
   * @param {import('../data/skins/defaultSkin.js').defaultSkin} skin
   */
  _initBoss(skin) {
    const bossSkin = skin?.enemies?.stage1Boss;
    if (!bossSkin && !gameConfig.enemies?.stage1Boss) return;
    this.boss = new Stage1Boss(bossSkin ?? {});
    this.root.add(this.boss.group);
  }

  reset() {
    this.projectiles.releaseAll((p) => p.kill());
    this.enemies.releaseAll((e) => e.kill());
    this.rocks.releaseAll((r) => r.kill());
    this.meat.releaseAll((m) => m.kill());
    this.gems.releaseAll((g) => g.kill());
    if (this.boss) this.boss.kill();
    this._nextBossAt = gameConfig.stage?.length ?? 100;
    this._lastPlayerDistance = 0;
    this._fireCd = 0;
    this._spawnTimer = gameConfig.spawner.initialDelay;
    this._rockSpawnTimer =
      gameConfig.spawner.rock?.initialDelay ?? 5.5;
    this._shake = 0;
    this.score = 0;
    this.enabled = true;
  }

  /**
   * Multiplier on bat/rock spawn frequency while a boss fight is active.
   * Full rate before the fight and again after the boss dies.
   */
  _otherEnemyRateMul() {
    if (!this.isBossFightActive()) return 1;
    return gameConfig.stage?.bossPhaseOtherEnemyRate ?? 0.1;
  }

  /**
   * Schedule the next recurring boss after the current one is defeated.
   * Next encounter is the following stage.length milestone past current distance.
   * @param {number} [distance=0]
   */
  _scheduleNextBoss(distance = 0) {
    const interval = Math.max(1, gameConfig.stage?.length ?? 100);
    const fromDistance = (Math.floor(distance / interval) + 1) * interval;
    // Never schedule at or before the threshold we just fought
    this._nextBossAt = Math.max(this._nextBossAt + interval, fromDistance);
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

    const playerPos = {
      x: player.group.position.x,
      y: player.group.position.y,
    };

    // --- Projectiles (boss lasers get mild direction-only chase) ---
    const toReleaseP = [];
    for (const p of this.projectiles.active()) {
      const ok = p.update(
        dt,
        p.kind === 'bossLaser' ? playerPos : null,
      );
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

    const distance = player.distance ?? 0;
    this._lastPlayerDistance = distance;
    const otherRate = this._otherEnemyRateMul();

    // --- Spawn bats (interval + cap scale gently with progress) ---
    // During boss fight: frequency reduced to ~10% (interval × 1/rate)
    this._spawnTimer -= dt;
    const progress = this._distanceProgress(distance);
    const maxActive = this._spawnMaxActive(progress);
    if (this._spawnTimer <= 0 && this.enemies.activeCount < maxActive) {
      this._spawnBat(player, bounds);
      const baseInterval = this._spawnInterval(progress);
      this._spawnTimer = baseInterval / Math.max(0.01, otherRate);
    }

    // --- Spawn rocks (rarer; separate cap) ---
    this._rockSpawnTimer -= dt;
    const rockCfg = gameConfig.spawner.rock ?? {};
    const rockMax = rockCfg.maxActive ?? 4;
    if (this._rockSpawnTimer <= 0 && this.rocks.activeCount < rockMax) {
      this._spawnRock(bounds);
      const rockBase = this._rockSpawnInterval(progress);
      this._rockSpawnTimer = rockBase / Math.max(0.01, otherRate);
    }

    // --- Stage-1 boss (recurring every stage.length distance units) ---
    if (
      this.boss &&
      !this.boss.alive &&
      !this.boss.dying &&
      distance >= this._nextBossAt
    ) {
      this._spawnStage1Boss(bounds);
    }

    // --- Enemies (alive + dying death-FX) ---
    const cull = {
      minY: bounds.minY - 3,
      maxY: bounds.maxY,
      minX: bounds.minX,
      maxX: bounds.maxX,
    };
    const toReleaseE = [];
    for (const e of this.enemies.active()) {
      // Cull only living enemies that leave the view; dying ones finish VFX in place
      if (!e.update(dt, cull, playerPos)) {
        toReleaseE.push(e);
      }
    }
    for (const e of toReleaseE) this.enemies.release(e);

    // --- Rocks ---
    const toReleaseR = [];
    for (const r of this.rocks.active()) {
      if (!r.update(dt, cull)) {
        toReleaseR.push(r);
      }
    }
    for (const r of toReleaseR) this.rocks.release(r);

    // --- Boss update + laser fire queue ---
    if (this.boss && (this.boss.alive || this.boss.dying)) {
      const still = this.boss.update(dt, bounds, playerPos);
      if (this.boss.alive) {
        this._flushBossShots();
      }
      if (!still) {
        // Death FX finished — arena ends; scroll + spawns restore via isBossFightActive
        this.boss.kill();
      }
    }

    // --- Meat pickups (fall, pulse, expire) ---
    const toReleaseM = [];
    for (const m of this.meat.active()) {
      if (!m.update(dt, { minY: cull.minY })) {
        toReleaseM.push(m);
      }
    }
    for (const m of toReleaseM) this.meat.release(m);

    // --- Gem pickups ---
    const toReleaseG = [];
    for (const g of this.gems.active()) {
      if (!g.update(dt, { minY: cull.minY })) {
        toReleaseG.push(g);
      }
    }
    for (const g of toReleaseG) this.gems.release(g);

    // --- Collisions: projectiles ---
    // Friendly fireballs → bats / rocks / boss
    // Hostile boss lasers → player
    // Off-screen hits are ignored entirely (no damage, SFX, score, or drops).
    for (const p of [...this.projectiles.active()]) {
      if (!p.alive) continue;

      // Boss lasers damage the player
      if (p.kind === 'bossLaser' || p.friendly === false) {
        if (player._invuln <= 0) {
          if (
            this._circlesHit(
              p.x,
              p.y,
              p.radius,
              player.group.position.x,
              player.group.position.y,
              player.radius,
            )
          ) {
            const dmg = p.damage ?? 18;
            p.kill();
            this.projectiles.release(p);
            playerDied = player.damage(dmg) || playerDied;
            this._shake = Math.max(this._shake, 0.2);
            this.events.emit('player:hurt', {
              amount: dmg,
              source: 'bossLaser',
            });
          }
        }
        continue;
      }

      let hitSomething = false;

      for (const e of [...this.enemies.active()]) {
        if (!e.alive) continue;
        if (!this._inView(e.x, e.y, bounds)) continue;
        if (this._circlesHit(p.x, p.y, p.radius, e.x, e.y, e.radius)) {
          this._resolveFireballHit(p, e);
          hitSomething = true;
          break;
        }
      }
      if (hitSomething) continue;

      for (const r of [...this.rocks.active()]) {
        if (!r.alive) continue;
        if (!this._inView(r.x, r.y, bounds)) continue;
        if (this._circlesHit(p.x, p.y, p.radius, r.x, r.y, r.radius)) {
          this._resolveFireballHit(p, r);
          hitSomething = true;
          break;
        }
      }
      if (hitSomething) continue;

      if (this.boss?.alive) {
        const b = this.boss;
        if (
          this._inView(b.x, b.y, bounds) &&
          this._circlesHit(p.x, p.y, p.radius, b.x, b.y, b.radius)
        ) {
          this._resolveFireballHit(p, b);
        }
      }
    }

    // --- Collisions: player ↔ bat (mutual) / rock (player-only damage) / boss ---
    if (player._invuln <= 0) {
      let contactResolved = false;

      for (const e of [...this.enemies.active()]) {
        if (!e.alive) continue;
        if (
          !this._circlesHit(
            player.group.position.x,
            player.group.position.y,
            player.radius,
            e.x,
            e.y,
            e.radius,
          )
        ) {
          continue;
        }

        // Dive-bomb: bat sacrifices itself on impact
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
          contactResolved = true;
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

        const dmg =
          e.contactDamage ?? gameConfig.player.collisionDamageToPlayer;
        playerDied = player.damage(dmg) || playerDied;
        this._shake = Math.max(this._shake, 0.22);
        this.events.emit('player:hurt', { amount: dmg });
        contactResolved = true;
        break;
      }

      if (!contactResolved) {
        for (const r of [...this.rocks.active()]) {
          if (!r.alive) continue;
          if (
            !this._circlesHit(
              player.group.position.x,
              player.group.position.y,
              player.radius,
              r.x,
              r.y,
              r.radius,
            )
          ) {
            continue;
          }

          // Rock: damages player, takes no body damage itself
          const dmg =
            r.contactDamage ?? gameConfig.player.collisionDamageToPlayer;
          playerDied = player.damage(dmg) || playerDied;
          this._shake = Math.max(this._shake, 0.26);
          this.events.emit('player:hurt', {
            amount: dmg,
            source: 'rock',
          });
          contactResolved = true;
          break;
        }
      }

      if (!contactResolved && this.boss?.alive) {
        const b = this.boss;
        if (
          this._circlesHit(
            player.group.position.x,
            player.group.position.y,
            player.radius,
            b.x,
            b.y,
            b.radius,
          )
        ) {
          const bodyDmg = gameConfig.player.collisionDamageToEnemy;
          const bodyPower = weaponPowerFromDamage(bodyDmg);
          const bossDied = b.takeDamage(bodyDmg);
          this.events.emit('enemy:hit', {
            weapon: 'body',
            damage: bodyDmg,
            power: bodyPower,
            enemyType: b.type,
            enemyMaxHealth: b.maxHealth,
            killed: bossDied,
          });
          if (bossDied) {
            this._onEnemyKilled(b);
          }
          const dmg =
            b.contactDamage ?? gameConfig.player.collisionDamageToPlayer;
          playerDied = player.damage(dmg) || playerDied;
          this._shake = Math.max(this._shake, 0.28);
          this.events.emit('player:hurt', {
            amount: dmg,
            source: 'stage1Boss',
          });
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

    // --- Collisions: player ↔ gem ---
    for (const g of [...this.gems.active()]) {
      if (!g.alive) continue;
      if (
        !this._circlesHit(
          player.group.position.x,
          player.group.position.y,
          player.radius,
          g.x,
          g.y,
          g.radius,
        )
      ) {
        continue;
      }

      const value = g.value;
      player.currency = (player.currency ?? 0) + value;
      this.events.emit('pickup:gem', {
        value,
        currency: player.currency,
      });
      g.kill();
      this.gems.release(g);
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
   * Fireball hits any damageable combatant (bat or rock).
   * @param {import('../entities/Projectile.js').Projectile} p
   * @param {{ alive: boolean, type: string, maxHealth: number, takeDamage: (n: number) => boolean, x: number, y: number }} target
   */
  _resolveFireballHit(p, target) {
    const hitPayload = {
      weapon: p.weapon ?? 'fireball',
      damage: p.damage,
      power: p.power ?? weaponPowerFromDamage(p.damage),
      enemyType: target.type,
      enemyMaxHealth: target.maxHealth,
    };
    p.kill();
    this.projectiles.release(p);
    const killed = target.takeDamage(p.damage);
    this.events.emit('enemy:hit', { ...hitPayload, killed });
    if (killed) {
      this._onEnemyKilled(target);
    }
  }

  /**
   * @param {{ minX: number, maxX: number, minY: number, maxY: number }} bounds
   */
  _spawnStage1Boss(bounds) {
    if (!this.boss || this.boss.alive || this.boss.dying) return;
    const stats = gameConfig.enemies.stage1Boss;
    if (!stats) return;

    const midY =
      bounds.minY +
      (bounds.maxY - bounds.minY) *
        (((stats.topBandMin ?? 0.52) + (stats.topBandMax ?? 0.9)) * 0.5);

    this.boss.spawn({
      x: 0,
      y: midY,
      z: 0.15,
      bounds,
      stats,
    });
    this.events.emit('boss:spawned', {
      type: 'stage1Boss',
      atDistance: this._nextBossAt,
    });
  }

  /**
   * True while the stage-1 boss is on screen (alive or death FX).
   * Used to freeze world scroll into an arena fight.
   */
  isBossFightActive() {
    return !!(this.boss && (this.boss.alive || this.boss.dying));
  }

  /** Drain boss.pendingShots into hostile laser projectiles. */
  _flushBossShots() {
    if (!this.boss?.pendingShots?.length) return;
    const wpn = gameConfig.enemies.stage1Boss?.weapon ?? {};
    const laserCfg = gameConfig.projectile.bossLaser ?? {};
    let fired = false;
    while (this.boss.pendingShots.length) {
      const shot = this.boss.pendingShots.shift();
      const p = this.projectiles.acquire();
      p.spawn(shot.x, shot.y, shot.z, shot.dirX, shot.dirY, {
        kind: 'bossLaser',
        weapon: 'bossLaser',
        friendly: false,
        damage: wpn.laserDamage ?? laserCfg.damage ?? 18,
        speed: wpn.laserSpeed ?? laserCfg.speed ?? 42,
        radius: wpn.laserRadius ?? laserCfg.radius ?? 0.14,
        lifetime: wpn.laserLifetime ?? laserCfg.lifetime ?? 0.7,
        color: wpn.laserColor ?? laserCfg.color,
        glowColor: wpn.laserGlow ?? laserCfg.glowColor,
        // Burst locks aim; lasers fly straight
        homing: laserCfg.homing ?? false,
        homingTurnRate: laserCfg.homingTurnRate ?? 0,
      });
      fired = true;
    }
    // One pew/zap per dual-barrel volley (not per barrel)
    if (fired) {
      this.events.emit('boss:fire', { weapon: 'bossLaser' });
    }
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
   * Map-stationary rock: random X, enters from above the frame, drifts down.
   * @param {{ minX: number, maxX: number, maxY: number }} bounds
   */
  _spawnRock(bounds) {
    const base = gameConfig.enemies.rock;
    if (!base) return;

    const margin = 0.9;
    const minX = bounds.minX + margin;
    const maxX = bounds.maxX - margin;
    const x = minX + Math.random() * Math.max(0.1, maxX - minX);
    const y = bounds.maxY + 1.4 + Math.random() * 1.8;

    const scaleMin = base.scaleMin ?? 0.88;
    const scaleMax = base.scaleMax ?? 1.18;
    const scale = scaleMin + Math.random() * (scaleMax - scaleMin);

    const bumpBase = base.bumpiness ?? 0.42;
    const bumpVar = base.bumpinessVariance ?? 0.18;
    const bumpiness = THREE.MathUtils.clamp(
      bumpBase + (Math.random() * 2 - 1) * bumpVar,
      0.15,
      0.85,
    );

    const hv = base.healthVariance ?? 0.18;
    const healthMul = 1 + (Math.random() * 2 - 1) * hv;
    const health = Math.max(
      20,
      Math.round((base.health ?? 48) * healthMul),
    );

    // Larger rocks are slightly tankier and hit harder
    const sizeBias = 0.85 + (scale - scaleMin) / Math.max(0.01, scaleMax - scaleMin) * 0.3;
    const stats = {
      ...base,
      health: Math.round(health * sizeBias),
      radius: (base.radius ?? 0.55) * scale,
      speed: base.speed ?? gameConfig.playfield.scrollSpeed ?? 6,
      score: Math.round((base.score ?? 25) * (0.9 + (scale - 0.9) * 0.5)),
      contactDamage: Math.round((base.contactDamage ?? 18) * sizeBias),
    };

    const r = this.rocks.acquire();
    r.spawn({
      x,
      y,
      z: 0.08,
      stats,
      scale,
      bumpiness,
      seed: Math.random() * 10000,
    });
  }

  /**
   * @param {number} progress 0..1
   */
  _rockSpawnInterval(progress) {
    const s = gameConfig.spawner.rock ?? {};
    const start = s.interval ?? 5.2;
    const end = s.intervalAtFull ?? 3.8;
    return this._lerp(start, end, progress);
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
   * @param {{ type: string, scoreValue: number, maxHealth: number, contactDamage?: number, x: number, y: number, group?: { position?: { z?: number } } }} e
   */
  _onEnemyKilled(e) {
    this.score += e.scoreValue ?? 0;
    const strength = enemyStrengthFromStats(e);
    this.events.emit('enemy:killed', {
      type: e.type,
      score: e.scoreValue,
      maxHealth: e.maxHealth,
      contactDamage: e.contactDamage,
      strength,
    });
    this._shake = Math.max(this._shake, 0.08);

    // Drops by type: boss → gem/meat cluster; rocks → gems; bats → meat
    if (e.type === 'stage1Boss') {
      // Schedule next recurring encounter; scroll/spawns restore when death FX ends
      // (isBossFightActive becomes false after kill()).
      this._scheduleNextBoss(this._lastPlayerDistance);
      this._shake = Math.max(this._shake, 0.45);
      this._dropBossLoot(e);
      this.events.emit('boss:defeated', {
        type: 'stage1Boss',
        nextAt: this._nextBossAt,
      });
    } else if (e.type === 'rock') {
      this._tryDropGem(e);
    } else {
      this._tryDropMeat(e, strength);
    }
  }

  /**
   * Guaranteed cluster of large + small gems and meat pieces.
   * @param {{ x: number, y: number, group?: { position?: { z?: number } } }} e
   */
  _dropBossLoot(e) {
    const drops = gameConfig.enemies.stage1Boss?.drops ?? {};
    const gemCfg = gameConfig.collectibles?.gem;
    const meatCfg = gameConfig.collectibles?.meat;
    const z = (e.group?.position?.z ?? 0.15) + 0.06;
    const scatter = drops.scatterSpeed ?? 2.4;

    const spawnGem = (value, scaleMul = 1) => {
      if (!gemCfg) return;
      const g = this.gems.acquire();
      const ang = Math.random() * Math.PI * 2;
      const dist = 0.15 + Math.random() * 0.55;
      g.spawn(
        e.x + Math.cos(ang) * dist,
        e.y + Math.sin(ang) * dist * 0.6,
        z,
        { value, scale: scaleMul },
      );
      // Extra outward pop
      g._vx += Math.cos(ang) * scatter * (0.4 + Math.random() * 0.6);
      g._vy += Math.sin(ang) * scatter * 0.35 + 0.8;
    };

    const smallN = drops.smallGems ?? 4;
    const largeN = drops.largeGems ?? 2;
    const largeMul = drops.largeGemMul ?? 4;
    const baseVal = gemCfg?.baseValue ?? 1;

    for (let i = 0; i < smallN; i++) {
      const variance = gemCfg?.valueVariance ?? 0.35;
      const randMul = 1 + (Math.random() * 2 - 1) * variance;
      spawnGem(Math.max(1, Math.round(baseVal * randMul)), 1);
    }
    for (let i = 0; i < largeN; i++) {
      spawnGem(Math.max(1, Math.round(baseVal * largeMul)), largeMul);
    }

    const meatN = drops.meatPieces ?? 3;
    const healBase = drops.meatHealBase ?? meatCfg?.baseHeal ?? 8;
    const healVar = drops.meatHealVariance ?? 0.3;
    for (let i = 0; i < meatN; i++) {
      if (!meatCfg) break;
      const m = this.meat.acquire();
      const ang = Math.random() * Math.PI * 2;
      const dist = 0.2 + Math.random() * 0.5;
      const randMul = 1 + (Math.random() * 2 - 1) * healVar;
      const healAmount = Math.max(1, Math.round(healBase * randMul * 10) / 10);
      const scale = healAmount / (meatCfg.baseHeal || 4);
      m.spawn(
        e.x + Math.cos(ang) * dist,
        e.y + Math.sin(ang) * dist * 0.55,
        z,
        { healAmount, scale },
      );
      m._vx += Math.cos(ang) * scatter * (0.35 + Math.random() * 0.5);
      m._vy += 0.6 + Math.random() * 0.5;
    }
  }

  /**
   * Random meat drop scaled by enemy strength + small heal variance.
   * Balance: dropChance * baseHeal ≈ 1 HP expected per basic-bat kill
   * (so ~100 bats ≈ one full health bar on average).
   *
   * @param {{ x: number, y: number, group?: { position?: { z?: number } } }} e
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
   * High-probability gem drop from rocks (~70%).
   * @param {{ x: number, y: number, group?: { position?: { z?: number } } }} e
   */
  _tryDropGem(e) {
    const cfg = gameConfig.collectibles?.gem;
    if (!cfg) return;

    if (Math.random() > (cfg.dropChance ?? 0.7)) return;

    let value = cfg.baseValue ?? 1;
    const variance = cfg.valueVariance ?? 0.35;
    const randMul = 1 + (Math.random() * 2 - 1) * variance;
    value = Math.max(1, Math.round(value * randMul));

    if (Math.random() < (cfg.bigChance ?? 0.12)) {
      value = Math.max(1, Math.round(value * (cfg.bigMul ?? 3)));
    }

    const scale = value / (cfg.baseValue || 1);
    const g = this.gems.acquire();
    g.spawn(e.x, e.y, (e.group?.position?.z ?? 0.08) + 0.06, {
      value,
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
