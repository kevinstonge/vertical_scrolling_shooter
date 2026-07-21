# Progress Log — Dragon Scroll

Session-by-session record. Read this + `plan.md` at the start of every session.

---

## 2026-07-21 — Stage-1 boss (testing slice)

### What landed

1. **Stage length = 100** (test) — `gameConfig.stage.length`; at threshold other spawns drop to **10%** frequency and the boss appears once.
2. **Assets** — fly / hit / attack sprite sheets from `stage1_boss.jpg` → `public/assets/sprites/enemies/stage1_boss_*_sheet.png` (+ manifest). Video gen blocked (ZDR); keyframe image_edit used instead.
3. **`Stage1Boss` entity** — ~30% playfield width, top-third looping paths, SpriteAnimator, barrel UV telegraph glows, 3-shot dual-laser burst / 2s cooldown, palette explosion + gem/meat cluster.
4. **Lasers** — `Projectile` supports `bossLaser` (fast short red beams, Three.js only; no baked muzzle FX on sprites).
5. **CombatSystem** — boss spawn/reset, fireball→boss, laser→player, boss loot drops.

### How to test

- Fly ~17s at base scroll (distance 100) → boss + sparse bats/rocks.
- Watch barrel tip glow before each 3-shot burst; dodge with telegraph, not reaction to the beam.
- Kill boss → large explosion, large/small gems + meat.

### Files

- `docs/stage1_boss_plan.md`
- `src/entities/Stage1Boss.js`, `Projectile.js`, `systems/CombatSystem.js`
- `src/data/gameConfig.js`, `src/data/skins/defaultSkin.js`
- `public/assets/sprites/enemies/stage1_boss*`
- `_asset_work/stage1_boss/`

### Notes / follow-ups

- Restore `stage.length` toward 3000 when done testing.
- Refine barrel UV if glow doesn’t sit on muzzle tips in-game.
- Optional boss BGM via existing music track registry.

---

## 2026-07-21 — Player palette skins (Emerald + Neon Purple)

### What landed

1. **Palette recolor pipeline** — `_asset_work/recolor_player_skins.py` remaps coral body/wing hues while **preserving master alpha 100%** (matches the master-mask skinning plan’s “keep A, change RGB” idea for cheap variants).
2. **Skin packs** under `public/assets/sprites/player/skins/{emerald,neon_purple}/` — `front`, `back_base`, `fly_sheet`, `hit_sheet` + `manifest.json`.
3. **Runtime registry** — `src/data/skins/playerSkins.js` (coral / emerald / neon_purple). Selection persists in `localStorage` (`dragonScroll.playerSkin`).
4. **Title UI** — compact **Skin: …** cycle button under the dragon portrait on Begin Flight screen; preview + in-world sprites update together.
5. **Player.applyAppearance()** — hot-swaps sprite sheets + procedural fallback colors; stale load tokens ignore mid-cycle races.

### How to test

- Open title → click **Skin: Coral** (cycles Coral → Emerald → Neon Purple).
- Begin Flight and confirm fly/hit sheets match.
- Console: `__dragonScroll.setPlayerSkin("emerald")` / `"neon_purple"` / `"coral"`.

### Files

- `_asset_work/recolor_player_skins.py`
- `public/assets/sprites/player/skins/**`
- `src/data/skins/playerSkins.js`
- `src/entities/Player.js`, `src/game/Game.js`, `index.html`, `src/styles/main.css`

### Next (skins)

- Full costume skins still use Imagine RGB + master mask composite (plan.md).
- Optional: drop coral from cycle if only green/purple should ship.

---

## 2026-07-20 — Floating rocks + gem currency

### Gameplay

1. **Rock enemy** — map-stationary obstacle: spawns at random X above the frame, drifts straight down at scroll speed (planted on the map as the dragon flies past).
2. **Procedural mesh** — irregular gray icosahedron body with shaded facets, mild size/bumpiness variance per spawn, angry red eyes + frown.
3. **Combat** — fireballs deal damage (~2 hits kill most; HP varies with size). Body contact damages the player only; rock takes no body damage.
4. **Gems** — ~70% drop chance from rocks; cyan crystal pickup adds to HUD currency. Rare “big” gem (3×). Bats still drop meat only.
5. **Spawn** — separate rarer timer (`interval` ~5.2s early → ~3.8s late, max 4 active). First rock after ~5.5s.

### Files

- `src/entities/RockEnemy.js` — new
- `src/entities/GemPickup.js` — new
- `src/systems/CombatSystem.js` — rock pool/spawn, fireball/body rules, gem drops + collect
- `src/data/gameConfig.js` — `enemies.rock`, `collectibles.gem`, `spawner.rock`
- `src/data/skins/defaultSkin.js` — rock gray palette + face colors

### Balance knobs

| Knob | Role |
|------|------|
| `enemies.rock.health` / `healthVariance` | Fireballs to kill |
| `enemies.rock.speed` | Map-stationary feel (≈ scrollSpeed) |
| `spawner.rock.interval*` | Rarity vs bats |
| `collectibles.gem.dropChance` | Default 0.7 |

### Next

- Winged rocks that chase the player (later)
- Gem pickup SFX
- Phase 2 shops that spend currency

---

## 2026-07-18 — Bat aggression + dive-bomb (distance progression)

### Gameplay

1. **Aggression 0→1 from `player.distance`** — smoothstep between `startDistance` (70) and `fullDistance` (750). Early bats stay vanilla.
2. **Stat scale** — speed / health / score / contact damage multiply with aggression (`maxSpeedMul` 1.42, `maxHealthMul` 1.65, etc.).
3. **Tint** — procedural palette lerps base purple → dark purple → dark red.
4. **Dive-bomb** — spawn roll once aggression ≥ 0.4 (chance scales to ~62% at agr 1). In range above player: telegraph (claws deploy, wings up) → locked vector dive. Miss = fly off screen (no loop). Hit = suicide explosion + boosted contact damage.

### Files

- `src/data/gameConfig.js` — `enemies.bat.aggression` + `diveBomb` knobs
- `src/entities/Enemy.js` — cruise / telegraph / dive modes, claws, aggression look
- `src/systems/CombatSystem.js` — distance→aggression, stat scale, dive collision

### Balance knobs

| Knob | Role |
|------|------|
| `startDistance` / `fullDistance` | When ramp begins / caps |
| `diveBomb.minAggression` + chances | Who can dive |
| `diveBomb.diveSpeed` | Dodge window (~10.5) |
| `diveBomb.telegraphDuration` | Readability before commit |

---

## 2026-07-18 — Procedural BGM (level 1 “Skyward Breeze”)

### Architecture

1. **MusicSequencer** — lookahead step scheduler (`src/audio/music/MusicSequencer.js`).
2. **Track registry** — pure data tracks by id (`src/audio/music/tracks/`). Swap ids for stages/shops/bosses later.
3. **Instruments** — bass / pad / lead / sparkle voices on Web Audio (`instruments.js`).
4. **SoundManager** — separate `sfxBus` + `musicBus`; `playMusic` / `stopMusic` / `pauseMusic` / `resumeMusic`.
5. **Game lifecycle** — start run → `playMusic(defaultMusic)`; death fade-out; pause ducks/resumes.

### Level 1 composition

- **Key / feel:** G major, light airy fantasy, upbeat but not frantic (**118 BPM**).
- **Progression (8 bars, 2 bars each):** I – vi – IV – V → **G – Em – C – D**.
- **Bass:** filtered square + sub, root/fifth bounce with light syncopation.
- **Pad:** detuned sine/triangle chord beds, slow attack.
- **Lead:** open pentatonic-biased melody with soft slapback echo.
- **Sparkle:** sparse high chimes for fantasy lift.

### Console

```
__dragonScroll.audio.playMusic("level1")
__dragonScroll.audio.stopMusic()
__dragonScroll.audio.listMusicTracks()
```

### Config

- `gameConfig.audio.musicVolume` (default 0.32)
- `gameConfig.audio.defaultMusic` (`'level1'`)

### Next (music)

- Shop / boss track variants on same schema
- Optional crossfade when changing tracks mid-run
- Mute toggle UI that restarts music on unmute if a run is active

---

## 2026-07-18 — Meat pickups (bat drops)

### Gameplay

1. **Random bat meat drops** — on kill, `dropChance` (25%) spawns a meat powerup at the bat.
2. **Heal variance** — piece value = `baseHeal * strengthMul * random(1±healVariance)`, min 1 HP.
   - Basic bat strength 1.0 → mean ~4 HP per drop.
   - Expected heal per kill ≈ `0.25 * 4 = 1` → ~100 bats ≈ full 100 HP bar.
3. **Strength hook** — `strengthInfluence` scales heal/size with `enemyStrengthFromStats` for future larger/tougher bats.
4. **Pickup** — player circle collision heals via `player.heal()`; emits `pickup:meat`.

### Visual

- Simple vector chunk: pink flesh + black/dark bat-skin edge + tiny membrane flap.
- Neon purple pulse glow (`glowColor: 0xc44dff`) — scale + opacity breathe so it reads as a powerup.
- Falls slowly with light pop/drift; bob + spin; lifetime cull.

### Config (`gameConfig.collectibles.meat`)

| Knob | Role |
|------|------|
| `dropChance` / `baseHeal` | Difficulty — product ≈ expected HP per kill |
| `healVariance` | Per-piece randomness |
| `strengthInfluence` | Tie size/value to enemy bulk later |
| `glowColor` | Powerup tint (light purple for now) |

### Files

- `src/entities/MeatPickup.js` — new pooled pickup
- `src/systems/CombatSystem.js` — pool, drop on kill, update, collect
- `src/data/gameConfig.js` — collectibles.meat balance + colors

### Next

- Pickup SFX on `pickup:meat`
- Gems/currency collectibles
- Optional magnet / auto-attract when low health

---

## 2026-07-18 — Procedural bat mesh + death burst

### Bat visuals

1. **`Enemy.configureVisual(skin)`** — skin-driven mode switch:
   - `mode: 'procedural'` (default for bats) — algorithmic mesh, wing flap, death VFX
   - `mode: 'sprite'` — static texture at `url` (jpg/png path kept for rollback)
2. **Procedural bat** — dark body/head, pointy ears, glowing red eyes, belly, feet, membrane wings with finger tips. Wings flap on X/Z/Y for a readable bat silhouette under the 3/4 camera.
3. **Death burst** — on kill: hide living mesh → orange flash + sparks + smoke + body/wing debris that arc outward, spin, fade, and shrink (~0.55s). Entity stays non-collidable while `dying`, then pool-released.
4. **CombatSystem** — no longer releases enemies on the kill frame; `update()` finishes death FX first. Collisions still require `alive`.

### Skin

```js
// defaultSkin.enemies.bat
{ mode: 'procedural', url: '.../bat.png', worldSize: 1.2, procedural: { ...colors, scale } }
// Flip to sprite anytime: mode: 'sprite'
```

### Files

- `src/entities/Enemy.js` — procedural mesh, flap, death FX, visual modes
- `src/systems/CombatSystem.js` — configureVisual + delayed pool release
- `src/data/skins/defaultSkin.js` — bat `mode: 'procedural'`

### Next

- Tune bat size/colors in play
- Reuse death-burst pattern for other small enemies
- Optional: sprite-sheet flap if rolling back to jpg art

---

## 2026-07-18 — Procedural SFX: fire / hit / death + power model

### Audio

1. **SoundManager** — event-driven Web Audio; unlock on gesture / `startRun`.
2. **Power model** (`src/audio/powerModel.js`):
   - `power = damage / referenceDamage` (25)
   - `strength = maxHealth / referenceHealth` (30) + light score bias
3. **Synths** (all scale with power/strength):
   - `fireball.js` — pop + pew + hiss; higher power → deeper, longer, more crackle
   - `hit.js` — fire crack + thud; `weapon: 'body'` soft bump for collisions
   - `enemyDeath.js` — squeak + poof + thump; bat vibrato; stronger → lower/longer
4. **Combat events**
   - `player:fire` → `{ weapon, damage, power }`
   - `enemy:hit` → `{ weapon, damage, power, enemyType, killed }`
   - `enemy:killed` → `{ type, score, maxHealth, strength }`
5. Projectile stores `weapon` + `power` for hit SFX.

### Preview

```js
__dragonScroll.audio.play('fireball', { power: 0.4 })
__dragonScroll.audio.play('fireball', { power: 2.2 })
__dragonScroll.audio.play('hit', { power: 0.3 })
__dragonScroll.audio.play('hit', { power: 2, weapon: 'fireball' })
__dragonScroll.audio.play('enemyDeath', { strength: 0.5, type: 'bat' })
__dragonScroll.audio.play('enemyDeath', { strength: 2.5, type: 'bat' })
```

### Next (audio)

- Player hurt SFX, UI clicks
- Mute toggle in pause UI
- Optional file overrides later

---

## 2026-07-17 — Session 4b: Retry reset + prop tilt

### Fixes

1. **Prop angle** — Islands/trees tilt `70°` on X (3/4), not `90°` (face-on).
2. **Retry stage reload** — `BackgroundWorld.reset()` re-places segment pool at journey start (was only zeroing `scrollY`, leaving segments far ahead → empty sky).
3. **Retry dragon stutter** — Camera snaps to start focus on `startRun` so frustum bounds match player spawn immediately (lerp-from-death caused top-edge thrash).

---

## 2026-07-17 — Session 4: Phase 1 combat (fireballs + bats)

### Combat

1. **Fireballs** — Straight +Y from mouth offset; red sphere + glow placeholder (`Projectile` + pool). Hold fire (Space/Z/J, mouse, gamepad, touch).
2. **Bats** — First enemy; skin sprite; sine / straight patterns; **no projectiles**; contact damage only.
3. **Collisions** — Fireball ↔ bat (full fireball damage). Player ↔ bat: **mutual** — bat takes low body damage (`collisionDamageToEnemy`), player takes contact damage + invuln + hit clip.
4. **Hitbox** — Player radius tightened to `0.38` (grace inside ~1.85 sprite).
5. **Death** — Game over overlay with score/distance; retry via button or Enter/Space/A.
6. **Score** — HUD points on kill; light camera shake on hit/kill.

### Background fix

- Islands + near trees: `rotation.x = π/2` so local “up” faces **+Z toward camera** (3/4 top-down), not +Y (top of viewport).

### Files

- `src/core/ObjectPool.js`, `src/entities/Projectile.js`, `src/entities/Enemy.js`, `src/systems/CombatSystem.js` (new)
- `src/data/gameConfig.js` — combat/spawner constants
- `src/game/Game.js`, `src/ui/HUD.js`, `index.html`, `src/styles/main.css`
- `src/world/BackgroundWorld.js` — prop orientation
- `plan.md` Phase 1 checklist partial

### Still open (Phase 1)

- Collectibles (meat, gems)
- Particle juice / better fire VFX
- Wire any remaining polish

### How to run

```bash
npm run dev
```

---

## 2026-07-17 — Session 3: Camera, bounds, portrait frame polish

### Fixes (feel / correctness — not Phase 1 combat)

1. **Camera horizontal lock** — Camera world X is always `0`. No player-X follow, no side offset, no bank/tilt. Vertical tracking of the journey (focus + partial player Y) unchanged.
2. **Movement bounds = view frustum + hitbox** — Each frame unprojects the portrait viewport onto the play plane and clamps the player so the **full radius** stays inside (left/right/top/bottom of hitbox, not center). Fixes going off the bottom of the screen while still allowing full travel across the visible area.
3. **Portrait play frame** — On wide desktops the WebGL view is scissored to 9:16 with neutral `#0b1020` side panels. Mobile portrait fills the screen. HUD / touch / overlays constrained to the same CSS play frame.
4. **Background fill** — Sky segment width increased (`segments.skyWidth: 72`); sky mesh centered at X=0. Centered camera removes the previous off-center skew.

### Fire / enemies

- **Not a bug** — Input already sets `fireHeld` (Space / Z / J / mouse / gamepad A-RT / touch 🔥). Nothing consumes it yet.
- Fire breath plume + bat enemies remain **Phase 1** (see `plan.md`). Next combat session.

### Files touched

- `src/game/Game.js` — camera lock, frustum bounds, scissor portrait render
- `src/data/gameConfig.js` — `view` + camera/`skyWidth` constants
- `src/entities/Player.js` — minX/maxX/minY/maxY clamp
- `src/world/BackgroundWorld.js` — wider centered sky cards
- `src/styles/main.css`, `index.html` — play-frame layout

### Follow-up (same day)

- **Play area vs HUD misalignment:** `setViewport`/`setScissor` were multiplied by `pixelRatio` even though Three.js already does that → double scale shifted the GL column right of the CSS play frame. Pass CSS pixels only.
- **Top hitbox could leave the screen:** world-space `±radius` inset is wrong under a tilted perspective camera. Bounds now measured in **NDC** (project hitbox half-size) and unprojected back to the play plane so top/bottom/left/right of the hitbox meet the view edges. Camera `updateMatrixWorld` before project.

### How to run

```bash
npm run dev
```

---

## 2026-07-17 — Session 2: Image assets + sprite-sheet pipeline

### Perspective & docs

- Updated `asset_prompts.md`: player **back/top** for gameplay; **front** for splash/ref/future face HUD; enemies **front/top**.
- `plan.md`: note for later lower-left emotion face insert using front portrait.
- Sprite sheets chosen for player fly (4 frames) + hit (4 frames). Enemies static for v1.

### Assets generated (Grok Imagine → chroma key → public/)

| Path | Notes |
|------|--------|
| `sprites/player/baby_dragon_front.png` | Front ref / title splash |
| `sprites/player/baby_dragon_back_base.png` | Back/top still |
| `sprites/player/baby_dragon_fly_sheet.png` | 1×4, 256px cells, ~10 fps loop |
| `sprites/player/baby_dragon_hit_sheet.png` | 1×4 hit reaction |
| `sprites/player/manifest.json` | Frame metadata |
| `sprites/enemies/{bat,wizard,archer,rival_dragon}.png` | Front/top |
| `sprites/accessories/*` | Fire/shield icons, wing + crown layers |
| `sprites/ui/*` | Shop panel + button states |
| `backgrounds/{sky_far,islands_mid,castle_far}.png` | Parallax sources |

**Not generated (user):** all music + optional file SFX under `public/assets/audio/` (see README there + Suno prompts in `asset_prompts.md`).

### Code

- `src/core/SpriteSheet.js` — sheet UV animation + multi-clip `SpriteAnimator`
- `Player` loads fly/hit sheets from skin; procedural mesh remains fallback
- `defaultSkin.js` paths for player, enemies, accessories, backgrounds, UI
- Title screen uses front dragon portrait
- Sky texture applied to background segments when available
- Dev: press **H** in-game to preview hit animation

### How to run

```bash
npm run dev
```

### Next

1. Phase 1 combat (projectiles, enemies using enemy sprites from skin)
2. Wire hit clip to real damage events
3. Face emotion HUD (later)
4. User drops Suno music into `public/assets/audio/music/`
5. SoundManager + optional SFX overrides

### Known asset notes

- Magenta keyed to transparency; hit frames may retain soft pink flash remnants (reads as impact)
- Fly cycle is subtle wing motion (video-harvested); readable at game scale
- Button strip split into 3 cells heuristically — re-gen if shop UI needs cleaner states
- Islands/castle backgrounds are full scenes, not strict tiles; fine as mid/far planes

---

## 2026-07-17 — Session 1: Project foundation (Phase 0)

### Completed

- Living docs, Vite + Three.js, input, procedural dragon, scroll world, HUD shell
- See earlier session details in git history / prior notes

### Architecture decisions locked

- ES modules + Vite
- Skin/config for theme look
- Player under scrolling `focus` object
- HTML overlay HUD; Three.js world
- Sprite sheets for player animation; static enemy sprites v1
