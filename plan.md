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

## Next — Hybrid visuals & master-mask sprite skinning

> **Status:** Active plan on branch `plan/sprite-skin-pipeline`. Plan and authoring guide only in this pass — **no implementation code yet.**  
> **Intent:** Unblock complex character art and drop-in skins *now*, without waiting on better AI mesh generation. Keep simple combatants on mesh/procedural. Make alpha a trusted offline artifact, not something Grok Imagine invents.

### Decision (locked)

| Content | Visual path | Rationale |
|---------|-------------|-----------|
| **Hero-class** — player, sidekick/ally, detailed enemies (wizard, archer, rival dragon, …) | **Sprite sheets** + skin config | Pose readability, Imagine pose-lock for reskins, already partially wired (`SpriteSheet` / `SpriteAnimator`, player fly/hit) |
| **Simple units & props** — bats, rocks, trees, background bits | **Procedural / mesh** (mesh-lab optional) | Few parts, code motion, cheap variance; mesh gen “getting better later” is a free upgrade path, not a gate |
| **Accessories** | **Sprite layers** on named slots first | Matches Phase 3; mesh attachments later if needed |
| **Everywhere** | Mesh/procedural remains **fallback** if a sprite fails to load | Already the hybrid idea in skin config |

**Do not block** shops, combat, or allies on mesh-lab quality. Mesh-lab (`Desktop/mesh-lab`) stays a **side project** for simple packs and future GLBs.

**Later (not this task):** unify bat/rock dual-stack into a shared combatant framework with `visual.mode: 'sprite' | 'mesh' | 'procedural'` so both paths share AI, collision, and drops. Skin pipeline below should stay **content/tooling** that the framework can consume.

### Problem this solves

1. **Imagine + alpha** — model is strong at keeping frame layout/poses; weak at transparency (holes in eyes, broken atlas alpha).  
2. **Chroma key as final** — loses soft edge gradients; choppy or vanishing borders; magenta is hostile to pink/purple dragons.  
3. **Desired skinning UX** — master sheet → text+image edit describing the look change → drop files in a folder with algorithmic names → new skin. That UX is still the goal; the fix is **who owns alpha**.

### Core idea: master-mask transfer

- **Imagine owns RGB** (costume, colors, style) — always generate/edit **opaque** (solid bg fine; never trust AI alpha for game assets).  
- **A master mask owns alpha** (silhouette + soft edge) — produced **once** per pose sheet, carefully.  
- **Offline composite** — `output.RGB = ai_skin.RGB`, `output.A = master.A` (optional 1px dilate/erode if AI drifts).  
- **Game loads only finished RGBA sheets** via skin config (paths already pattern-ready under `public/assets/sprites/` + `src/data/skins/`).

```text
master_fly.png  ──►  [fix alpha once]  ──►  master_fly_mask.png
        │
        ▼
  Grok Imagine (image edit)
  “reskin; keep layout & poses; opaque / no transparency”
        │
        ▼
  ai_skin_fly.png  +  master_fly_mask.png
        │
        ▼
  apply_skin_mask (planned tool)  ──►  public/.../skins/<id>/fly_sheet.png
```

If pose drift is rare but real: crop cells → edit per cell → reassemble; still apply the **same cell mask** from the master. Prefer 2–3 small sheets (e.g. fly / hit / attack) over one fragile 12-frame atlas for AI edits.

---

### Authoring guide — solid skinnable master sheets

Use this when creating or locking a **master** for any hero-class unit.

#### A. Layout & pose

1. **Cell grid** — uniform cells (project default **256×256** unless a unit needs larger). No divider lines; padding inside cell (~8% of cell) so flaps/weapons don’t clip neighbors.  
2. **One clip per sheet** — e.g. `*_fly_sheet.png`, `*_hit_sheet.png`. Same frame order forever once shipped.  
3. **Perspective lock** — player/ally in-world: **back/top**; enemies: **front/top** (see Phase 5). Don’t mix angles on one master.  
4. **Pose stability** — all skins of a unit share the **same** master poses. Imagine should only change appearance, not stance or frame count.  
5. **Identity pass** — optional single-frame front ref for splash / future face HUD; not part of the in-world master.

#### B. How to generate RGB (Imagine)

1. Prefer **image edit from the master** (or a single base back view), not a cold text prompt, so layout holds.  
2. Prompt constraints: same grid, same poses, same frame count, cel-shaded whimsical style, **no text**, isolated character, **do not request transparency / alpha / cutout**.  
3. Background: solid is fine for editing; if you will matte a *new* master (not a reskin), use a key color that **does not appear on the character** (prefer **green `#00FF00` or cyan** over magenta for pink/purple dragons).  
4. Reject and re-roll if poses shift, frames merge, or eyes/silhouette collapse — don’t “fix it in the keyer.”

#### C. How to own alpha (once per master)

Pick one path; goal is **solid eyes/details + soft outer edge**:

| Path | When | Notes |
|------|------|--------|
| **Manual / touch-up** | Final master for player | Highest trust; paint alpha in any editor; eyes fully opaque |
| **Local matting (e.g. rembg)** | Building first master from a clean still or sheet | Soft matte; verify eyes; fix holes by hand |
| **Chroma → soft feather** | Disposable props or first pass only | Hard key, then **distance-to-edge feather** to rebuild gradient; **spill suppress** on fringe. Not the preferred *final* for hero skins |

**Never** ship raw Imagine alpha as the game mask for a skinnable master.

Store the trusted mask as a sibling artifact, e.g.:

- `_asset_work/masters/player/fly_master.png` (RGB reference)  
- `_asset_work/masters/player/fly_mask.png` (A only, or RGBA with A authoritative)  
- Game-facing default sheet under `public/assets/sprites/player/` after composite

#### D. Checklist before calling a master “locked”

- [ ] Frame count, cols/rows, fps documented (skin config or small manifest JSON next to sheet)  
- [ ] Eyes, mouth, dark folds are **opaque** where they should be  
- [ ] Outer edge has a short soft falloff (not pure binary, not huge glow)  
- [ ] Every frame’s silhouette is stable enough that a reskin can reuse this mask  
- [ ] In-game smoke: sheet plays via existing `SpriteAnimator` without obvious holes

---

### Authoring guide — skinning an existing master

1. **Edit** master RGB (or current default sheet) in Grok Imagine / agentic UI: describe only visual changes (armor, palette, theme). Stress **keep every frame in place, opaque output**.  
2. **Composite** with the planned tool (below): AI RGB + master mask → game-ready sheet.  
3. **Install** under a skin id folder (suggested):

```text
public/assets/sprites/player/skins/<skinId>/
  fly_sheet.png
  hit_sheet.png
  # optional: manifest.json { cols, rows, frameCount, fps }
```

4. **Register** in `src/data/skins/` (or a skin pack entry): algorithmic id → paths. Drop-in rule: **folder name = skin id**; required clip files match the master’s clip names.  
5. **Verify in game** — fly + hit (and later attack); no transparent eyes; soft edge against sky.  
6. If edges look hard-cut in Three.js, note for a later code pass: `SpriteMaterial.alphaTest` may be too aggressive for soft mattes (adjust when implementing, not in this plan-only pass).

**Fallback if full-sheet edit drifts:** per-cell crop → edit → paste back → same mask per cell → reassemble sheet (existing `_asset_work/process_assets.py` sheet helpers are the pattern to extend later).

**Cheap variants without AI:** palette/tint in material or a recolor script — does not replace full costume skins.

---

### Planned tool (implement in a later session — not now)

**Working name:** `apply_skin_mask` (Python + Pillow, live under `_asset_work/` next to `process_assets.py`).

| Concern | Behavior |
|---------|----------|
| **Inputs** | `--rgb` AI/opaque sheet, `--mask` master mask (A channel or grayscale), optional `--dilate` / `--erode` px |
| **Output** | RGBA PNG, same pixel size as inputs (fail loud on size mismatch) |
| **Rules** | Copy RGB from `--rgb`; copy A from `--mask`; no chroma in the happy path |
| **Extras (nice)** | Per-cell mode if given `cols`/`rows`; write/update a tiny manifest; batch a skin folder |
| **Non-goals for v1** | In-engine authoring UI, auto-calling Imagine APIs, mesh export |

Optional follow-on scripts (same folder, still later): `extract_mask.py` (pull A from a locked master), `feather_matte.py` (distance-field soft edge after a hard key) — only if hand/rembg isn’t enough.

Human workflow remains: **Imagine (or any image tool) → script → public/assets → skin config**.

---

### Implementation sequence (when coding starts)

Plan-only right now. When unblocked to implement, preferred order:

1. **Tooling** — `apply_skin_mask` + lock player fly/hit masters and masks under `_asset_work/masters/`.  
2. **One proof skin** — e.g. ice or knight dragon: Imagine reskin → composite → second skin id → loadable via config (even a hard-coded toggle is fine for the proof).  
3. **Conventions** — document paths + naming in `asset_prompts.md`; keep prompts RGB-opaque.  
4. **Then** combatant framework / shops as needed — sprite skins stay content; framework only needs `visual.mode` + clip URLs.

### Success criteria (for this initiative)

1. New hero-class look = new RGB + existing mask + drop-in files + skin id — not a code fork.  
2. No reliance on Imagine alpha for skinned sheets.  
3. Soft edges preserved from master mask; eyes stay solid.  
4. Bats/rocks/simple props remain mesh/procedural without being forced through this pipeline.  
5. Mesh-lab is optional side content, not a prerequisite for player/ally/complex enemy art.

### Related files (today)

- **Skinning playbook (start here):** [`docs/character_skinning.md`](docs/character_skinning.md)  
- Player sheets + skin paths: `public/assets/sprites/player/`, `src/data/skins/defaultSkin.js`, `src/data/skins/playerSkins.js`  
- Runtime: `src/core/SpriteSheet.js`, `Player.applyAppearance`  
- Tools: `_asset_work/apply_skin_mask.py`, `_asset_work/recolor_player_skins.py`  
- Legacy chroma install: `_asset_work/process_assets.py` (prefer master-mask for hero skins)  
- Prompts: `asset_prompts.md`  
- Mesh side project: `../mesh-lab/` (non-blocking)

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

> Prefer the **Next — Hybrid visuals & master-mask sprite skinning** pipeline for hero-class looks, and a shared combatant contract (sprite *or* mesh visual mode) before stacking more one-off enemy types. Accessories and elites should plug into that model rather than a second entity stack.

- [ ] Entity base + components (Stats, Visual, Weapon, AccessorySlots)
- [ ] Named slot positions (mouth, back, head, wings, tail, underbelly)
- [ ] Accessory data definitions (stats + visuals + abilities)
- [ ] Equip / unequip via shop
- [ ] Layered accessory rendering on VisualComponent (sprite layers first)
- [ ] Slot expansion upgrades
- [ ] Elite enemies using same accessory system
- [ ] Ally loadouts / unlocks (if shop- or progression-gated)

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
| Visuals | Hybrid by complexity: **sprites** (hero-class + accessories) with **master-mask skinning**; **mesh/procedural** (simple units/props); procedural/mesh fallback on load failure |
| Audio | Event-driven SoundManager; ZzFX default, files optional |
| Entities | Toward shared combatant contract (enemies, obstacles, NPC allies); faction + AI differ; `visual.mode` selects sprite vs mesh |
| Data | `src/data/` configs for enemies, allies, upgrades, segments, skins |
| Pooling | Projectiles, combatants, particles, background segments |
| Asset alpha | Owned offline (master mask + composite tool); not trusted from Imagine output |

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
