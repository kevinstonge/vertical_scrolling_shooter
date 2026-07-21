# Stage 1 Boss — Development Plan

## Goals (testing slice)

1. **Stage length = 100** world units (temporary for testing).
2. When distance ≥ stage length:
   - Reduce **other** enemy spawn frequency to **10%** (bats + rocks still can spawn, rarely).
   - Spawn **stage1 boss** once (if not already alive / defeated this run).
3. Boss uses sprite sheets generated from `stage1_boss.jpg`: **fly**, **hit**, **attack**.
4. Attack art has **no muzzle projectiles** — barrels identified in UV space; combat VFX layered in Three.js.
5. Combat feel:
   - **Telegraph**: glow at barrel tips before each shot.
   - **Weapons**: short **red laser beams**, very high speed (dodge via telegraph).
   - Pattern: **3-shot burst over ~1s**, then **2s cooldown**.
6. Defeat: large Three.js **explosion** (palette-matched particles), drops **cluster of large + small gems** and **meat pieces**.
7. Presentation: ~**30% of playfield width**; stays in **top third**; **random looping flight paths**.

## Architecture

| Piece | Approach |
|-------|----------|
| Config | `gameConfig.stage.length = 100`; `gameConfig.enemies.stage1Boss` + laser projectile config |
| Skin | `defaultSkin.enemies.stage1Boss` sprite sheet URLs + barrel UV anchors |
| Entity | New `Stage1Boss.js` (not pooled bat) — single instance managed by CombatSystem |
| Sprites | `SpriteSheet` / `SpriteAnimator` (same as player) |
| Lasers | Extend `Projectile` or dedicated short laser mesh; own pool / type flag |
| Spawner | CombatSystem: distance gate → throttle bat/rock intervals ×10; `_spawnStage1Boss()` once |
| Drops | Custom multi-drop helper on boss kill (gems + meat, always drop cluster) |

## Asset pipeline

1. Key black background from `stage1_boss.jpg` → clean base PNG (engine-ready alpha).
2. **Fly**: `image_to_video` wing-flap / hover bob in place → harvest frames → pick loopable set → sheet.
3. **Hit**: edit/video recoil / flash pose (no beams) → short non-loop sheet.
4. **Attack**: pose with guns forward/engaged, **no projectiles from barrels** → short sheet or hold.
5. Composite uniform-cell sheets under `public/assets/sprites/enemies/stage1_boss_*`.
6. Measure **barrel tip UVs** on final fly frame (normalized 0–1, top-left origin) → config.

## Entity behavior

### Flight (top third, looping)

- Anchor Y in top ~33% of view bounds (lerp between `maxY - pad` and `maxY - zoneHeight`).
- Path: continuous curve (sum of two out-of-phase sinusoids + slow center drift, reseed targets periodically) so motion loops without leaving the band.
- Clamp X to playfield with margin for large hitbox.

### Size / hitbox

- `worldWidth ≈ 0.30 * (bounds.maxX - bounds.minX) * 2` is wrong — use full width `(maxX-minX)`.
- Sprite world size ≈ `0.30 * playfieldWidth`; hit radius ≈ ~0.28 × half-width (generous body).

### Combat states

```
cruise  → (cooldown ready) → telegraph (glow ramps) → burst (3 shots @ ~0.33s)
        → cooldown 2s → cruise
hit     → brief hit sheet overlay, return to fly
dying   → hide sprite, play explosion FX, drop loot once
```

### Lasers

- Spawn at each barrel world pos when a burst tick fires (both guns or alternate — **both** for readability).
- Direction: toward player at fire moment (or straight down-ish with aim). Prefer **aim at player** so telegraph matters.
- Speed: very high (~45–55 u/s); short lifetime / length visual (elongated red capsule + glow).
- Damage: config (e.g. 18–22 per beam).

### Death / drops

- Explosion: multi-layer particles (brass, cape black, wing brown, eye red-orange, white flash) — larger/longer than bat (~1.1s).
- Drops: e.g. 3–5 small gems, 1–2 large gems, 2–4 meat pieces with outward pop velocities.

## Integration checklist

- [x] `gameConfig` stage + boss + laser + boss drop knobs
- [x] Skin sprite paths + barrel UVs
- [x] Asset sheets installed
- [x] `Stage1Boss.js`
- [x] CombatSystem: spawn throttle, boss update, laser collisions vs player, fireball vs boss, drops
- [x] Reset clears boss + lasers on retry
- [x] Smoke: build passes; in-browser playtest recommended

## Out of scope (this pass)

- Stage 2 / multi-stage state machine
- Boss BGM swap (hook exists; not required)
- True multi-phase boss HP bars (simple large HP ok)
- Perfect barrel auto-detect every frame (static UV anchors + scale is enough)
