# Dragon Scroll — Development Plan

Living roadmap. Adjust phases as the game evolves. Always keep the game runnable after each meaningful change.

---

## Phase 0 — Project Foundation ✅ (current session target)

**Goal:** Runnable shell so every later system can plug in cleanly.

- [x] Create `plan.md`, `progress.md`, `asset_prompts.md`
- [x] Vite + modern JS project scaffold
- [x] Three.js scene with 3/4-tilt camera
- [x] Placeholder baby dragon (procedural geometry)
- [x] Movement: keyboard + gamepad + mouse-assist + touch basics
- [x] Continuous vertical scroll with recycled background segments
- [x] Basic HTML HUD shell (health, currency placeholders)
- [x] Data/config-first folder layout for skins, enemies, upgrades

**Exit criteria:** Open in browser, fly a dragon upward through a scrolling whimsical sky, see HUD, all input methods respond.

---

## Phase 1 — Combat Foundation

**Goal:** Core fight loop with placeholders.

- [x] Projectile system + object pooling
- [x] Player fireball (straight-line red sphere; sprite later) — not full plume yet
- [x] Simple enemy spawner + 1–2 bat patterns (straight, sine); bats contact-only
- [x] Collision (player fireballs ↔ bats, bat bodies ↔ player; mutual body damage, low to bats)
- [x] Health damage + death state (game over → retry)
- [x] Collectibles: meat (heal) — random bat drops, size/value variance, purple glow
- [x] Collectibles: gems (currency) — drop from rocks (~70%); cyan crystal pickup
- [x] Score / distance tracking
- [x] Juice: enemy hit flash, light screen shake, procedural bat death burst
- [x] Procedural BGM loops (Web Audio sequencer) — level 1 fantasy theme; track registry for stages/bosses later

**Exit criteria:** Fly, shoot, kill enemies, take damage, pick up loot; death freezes or resets cleanly.

---

## Phase 2 — Shops, Checkpoints & Resources

**Goal:** Safe rest points and run progression.

- [ ] Shop entity in world (map location)
- [ ] Full pause on shop entry
- [ ] HTML shop UI (browse / buy with mouse, keyboard, gamepad, touch)
- [ ] Currency spend: repairs, basic upgrades
- [ ] Checkpoint system — death respawns at last shop
- [ ] Resource loss on death (unbanked gems or light debuff)

**Exit criteria:** Reach a shop, buy something, die, respawn at shop with cost applied.

---

## Phase 3 — Accessories & Entity Architecture

**Goal:** Shared combatant system + skinnable loadouts.

- [ ] Entity base + components (Stats, Visual, Weapon, AccessorySlots)
- [ ] Named slot positions (mouth, back, head, wings, tail, underbelly)
- [ ] Accessory data definitions (stats + visuals + abilities)
- [ ] Equip / unequip via shop
- [ ] Layered accessory rendering on VisualComponent
- [ ] Slot expansion upgrades
- [ ] Elite enemies using same accessory system

**Exit criteria:** Buy and equip an accessory; it visibly attaches and changes combat.

---

## Phase 4 — World Content, Bosses & Loop

**Goal:** Continuous journey that feels like a real run.

- [ ] Segment authoring + procedural upcoming segments
- [ ] Multiple biome skins (forest sky → floating isles → castle approach…)
- [ ] Mid-boss + final boss patterns
- [ ] Victory screen → difficulty-scaled loop
- [ ] Progress indicator / distance milestones

**Exit criteria:** Complete a full loop including final boss and harder second loop.

---

## Phase 5 — Audio, Polish & Assets

**Goal:** Personality and production feel.

- [x] SoundManager scaffold (Web Audio procedural; event-driven) — fireball SFX first
- [ ] More procedural SFX (hit, explode, pickup, UI) + optional file overrides
- [ ] Music loops (Suno prompts → files) with intensity zones — **user generates via Suno**
- [ ] Volume / mute UI (API exists; no UI yet); autoplay-safe unlock ✅
- [x] Grok Imagine sprites drop-in via skin config (sprite sheets + manifest)
- [ ] Particle polish, better fire breath VFX
- [ ] Adaptive control prompts (hideable legend)
- [ ] Balancing pass + accessibility (reduced motion option)
- [ ] **Face / emotion insert (later):** lower-left HUD portrait using `baby_dragon_front.png` (or a small face crop) that reacts to events — hit flash, low health worry, gem pickup joy, shop smile. Front view is also useful on the title/splash screen. Not required for combat readability (in-world dragon is back/top).

**Exit criteria:** Fun 10+ minute session; theme swap possible via data/assets only.

### Perspective lock (assets)

- Player in-world sprites: **back/top** (flying away from camera toward enemies).
- Player front portrait: ref + splash + future emotion HUD only.
- Enemies: **front/top** (facing player/camera).

---

## Architecture Notes (stable decisions)

| Area | Approach |
|------|----------|
| Language | Modern ES modules (JS). Introduce TS only if types clearly help. |
| Renderer | Three.js, perspective camera, fixed 3/4 playfield tilt |
| Build | Vite, static deploy |
| Visuals | Hybrid procedural → asset override via skin config |
| Audio | Event-driven SoundManager; ZzFX default, files optional |
| Entities | Shared Entity + components for player and enemies |
| Data | `src/data/` configs for enemies, upgrades, segments, skins |
| Pooling | Projectiles, enemies, particles, background segments |

### Suggested package layout

```
src/
  main.js                 # bootstrap
  game/Game.js            # game loop, state machine
  core/                   # Engine, Input, Events, ObjectPool
  entities/               # Entity, Player, Enemy, Projectile…
  components/             # Stats, Visual, Weapon, AccessorySlots
  systems/                # Combat, Collision, Spawner, Scroll, Shop…
  world/                  # Segment, Background, WorldManager
  ui/                     # HUD, Shop, Menus (HTML/CSS + controllers)
  audio/                  # SoundManager
  data/                   # skins, enemies, upgrades, segments
  assets/                 # sprites, music (later)
```

---

## Session Discipline

1. Read `plan.md` + `progress.md` at session start.
2. Pick the next unfinished checklist items in the current phase.
3. Keep the game runnable after each chunk.
4. Log work in `progress.md` at session end.
5. When assets are needed, add prompts to `asset_prompts.md` first.
