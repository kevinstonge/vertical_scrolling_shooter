# Character Skinning Procedure

Practical guide for reskinning **hero-class** characters (player dragon today; allies / detailed enemies later).  
This is the procedure that produced working skins in-repo (`emerald`, `neon_purple`, `spider_dragon`). Use it as the default playbook in any agent chat.

For high-level product intent, see also `plan.md` → *Hybrid visuals & master-mask sprite skinning*.  
For first-time master generation prompts, see `asset_prompts.md`.

---

## 1. Mental model (do not skip)

| Layer | Who owns it | Rule |
|-------|-------------|------|
| **Pose / silhouette / soft edge** | **Master sheet alpha** (locked once) | Never trust Imagine transparency. Always composite. |
| **Colors / costume / logos** | **Imagine RGB** (or a recolor script) | Edit from the master image; change appearance only. |
| **Runtime load** | Skin folder + `playerSkins.js` (or future pack registry) | Folder name = skin id. Game never loads raw AI output. |

```text
MASTER (RGBA, trusted A)
    │
    ├─ image_edit (opaque RGB reskin; keep poses)
    │       optional: multi-image ref for logos / identity
    ▼
AI sheet (often JPG, solid black bg, wrong size OK)
    │
    ▼
apply_skin_mask / composite script
    RGB ← AI (resized to master)
    A   ← MASTER alpha only
    │
    ▼
public/.../skins/<id>/{front,fly_sheet,hit_sheet,...}.png
    │
    ▼
Register id in src/data/skins/playerSkins.js  →  title cycle / setPlayerSkin
```

**If you only remember three things:**

1. Always **image-edit the master**, never text-generate a new pose sheet from scratch.  
2. Always **replace alpha with the master** after AI.  
3. **One clip per sheet** (fly, hit, front…) — same frame count forever for that unit.

---

## 2. Choose the right path

| Goal | Path | Tools | When to use |
|------|------|-------|-------------|
| **Palette swap** (same art, new hues) | Recolor script | `_asset_work/recolor_player_skins.py` (or equivalent) | Green / purple-style variants. Perfect alpha, zero pose drift. |
| **Costume / theme** (suit, armor, 80s, etc.) | Imagine edit-chain + mask composite | `image_edit` + `_asset_work/apply_skin_mask.py` | Spider-Dragon, themed outfits. |
| **Shared logo / emblem** | Make logo first, pass as 2nd image | Imagine multi-image edit | Any mark that must match across front + all frames. |

Do **not** start a full Imagine costume job for a pure hue change. Do **not** try to “fix” a broken pose sheet with chroma alone.

---

## 3. Prerequisites (masters)

Before any skin, the **unit** needs locked masters:

| Clip | Player dragon (today) | Role |
|------|----------------------|------|
| Front still | `public/assets/sprites/player/baby_dragon_front.png` | Title splash, face HUD later |
| Back still | `baby_dragon_back_base.png` | Identity / logo source / stills |
| Fly sheet | `baby_dragon_fly_sheet.png` (4×1, 256 cells) | In-world loop |
| Hit sheet | `baby_dragon_hit_sheet.png` (4×1) | Hit reaction |

**Master rules**

- Uniform cell size (default **256×256**), no divider lines.  
- Perspective locked (player in-world = **back/top**; enemies = **front/top**).  
- Soft outer alpha; eyes/mouth **opaque** where they should be solid.  
- Frame order and count are permanent for that unit’s skins.

For a **new character** (not the player), lock the same set of masters under e.g. `public/assets/sprites/<unit>/` first, then skin against those paths.

---

## 4. Procedure A — Palette skin (no costume)

**Example:** Emerald, Neon Purple.

1. Identify body/wing hues on the master (HSV bands). Leave belly, horns, eyes alone unless intentional.  
2. Run a recolor that **only remaps RGB** and **copies alpha from the master** (or never touches A).  
3. Write:

```text
public/assets/sprites/player/skins/<skinId>/
  front.png
  back_base.png
  fly_sheet.png
  hit_sheet.png
  manifest.json
```

4. Register (see §7).  
5. In-game: cycle skin, fly, take a hit, check title portrait.

**Player recolor helper (repo):**

```bash
python _asset_work/recolor_player_skins.py
```

Add new targets in that script’s `SKINS` dict, or fork the same pattern for another unit.

---

## 5. Procedure B — Costume skin (Imagine) — **default for complex looks**

**Example:** Spider-Dragon.

### 5.1 Prep

1. Pick `skinId` (snake_case, stable): e.g. `spider_dragon`, `ice_knight`.  
2. Create a work folder if useful: `_asset_work/<skinId>/` for AI dumps (this tree is gitignored).  
3. List every clip you must ship (player: front, back, fly, hit).

### 5.2 Optional but high-value: shared emblem / logo first

If the skin needs a **logo, crest, or number** that appears on multiple views:

1. Derive a **simple silhouette or badge** from a stable master view (player: back_base is ideal).  
2. Clean to pure black-on-white or white-on-black, high contrast.  
3. Save as e.g. `public/assets/sprites/player/skins/<id>/emblem_logo.png` (or under `_asset_work` until the skin exists).  
4. Pass that file as a **second image** on every `image_edit` so Imagine copies the same mark.

**Emblem lessons (Spider-Dragon):**

| Bad | Good |
|-----|------|
| “Put a spider logo” (model invents a different mark per frame) | Multi-image: “use the second image as the ONLY emblem” |
| White round sticker / circle badge | Filled silhouette **printed into** the fabric; “no circle badge, no sticker” |
| Emblem color that fights the suit | Choose black **or** white for contrast on the costume color; stay consistent |
| Emblem-only follow-up that triggers moderation | Soft rephrase (“mascot badge”, “dragon silhouette”) or regenerate full sheet with multi-image |

### 5.3 Imagine edit — one clip at a time

**Always** use the **master PNG** as image #1 (edit-chain).  
**Never** cold-generate a 4-frame sheet from text alone.

#### Prompt skeleton (copy and fill)

```
Using the first image as the exact [pose / 4-frame sprite sheet layout] and
[optional: the second image as the ONLY emblem design]:

Reskin only the appearance of this character into: <costume description>.
Keep identical pose(s), proportions, framing, frame count, and solid black background.
Do not move limbs, merge frames, or change the grid.
Whimsical cel-shaded 2D game sprite style matching the master, fully opaque, no text,
no transparency, no cutout, no divider lines.

CRITICAL identity to preserve (unless the costume intentionally covers them):
- <e.g. bright teal eyes with white sparkle highlights — thin mask rim only, never solid black lenses>
- <e.g. gold horns visible>
- <e.g. same wing shape>

Emblem (if any): print the <black/white> silhouette from the second image as a small
fabric mark sewn into the suit — same shape, filled, no circle badge, web/suit pattern
continues around it.
```

#### Clip checklist

| Clip | Source master | Notes |
|------|---------------|--------|
| `front` | `baby_dragon_front.png` | Eyes are most visible here — call them out explicitly. |
| `back` / `back_base` | `baby_dragon_back_base.png` | Good emblem placement check. |
| `fly` | `baby_dragon_fly_sheet.png` | Stress “every frame”, same emblem, same layout. |
| `hit` | `baby_dragon_hit_sheet.png` | Keep impact bursts; still recolor costume + emblem. |

Run **front + fly first**. If those fail pose lock or moderation, fix before burning hit/back budget.

### 5.4 Verify AI output **before** compositing

Blind read each image:

- [ ] Frame count / layout still matches master (fly/hit = 4 in a row)  
- [ ] Silhouette roughly aligns with master (no huge limb stretch)  
- [ ] Eyes not hollow, not fully blacked out if they should sparkle  
- [ ] Emblem same shape on all frames (if used)  
- [ ] Background solid (black is fine); no random scenery  

**If pose drifts on a full sheet:** crop each cell → edit per cell with the **same** prompt + logo → reassemble → still apply **per-cell master alpha**. Prefer small sheets (4 frames) over giant atlases for AI.

**If content moderation blocks:** rephrase trademarks / famous logos; use original emblems (dragon silhouette, not third-party marks); avoid naming protected IP when a visual description of *your* costume works.

### 5.5 Composite master alpha (mandatory)

Do **not** ship AI JPG/PNG alpha. Use the tool:

```bash
# Player dragon helpers (paths default to baby_dragon masters)
python _asset_work/apply_skin_mask.py --skin <skinId> \
  --front <path_to_ai_front> \
  --back  <path_to_ai_back> \
  --fly   <path_to_ai_fly> \
  --hit   <path_to_ai_hit>
```

Or the equivalent Pillow logic:

```python
# Pseudo-code — RGB from AI, A from master
ai = Image.open(ai_path).convert("RGBA").resize(master.size, LANCZOS)
r, g, b, _ = ai.split()
a = master.split()[3]
Image.merge("RGBA", (r, g, b, a)).save(out_path)
```

**Expected:** `alpha match` with master ~100% for palette and good costume jobs.  
If AI left black holes under the mask (pose drift), `apply_skin_mask.py` can dilate neighboring colors into holes under the mask — fix the pose if holes are large.

Output lands in:

```text
public/assets/sprites/player/skins/<skinId>/
  front.png
  back_base.png
  fly_sheet.png
  hit_sheet.png
  manifest.json          # optional but recommended
  emblem_*.png           # if you made a logo
```

### 5.6 Register the skin in code

Edit `src/data/skins/playerSkins.js`:

1. `pack('<skinId>', 'Display Name', { bodyColor, bellyColor, wingColor, hornColor, eyeColor })`  
2. Append to `playerSkinList` (title-screen cycle order).  
3. Procedural colors should roughly match the suit (fallback if sprites fail).

Console / API:

```js
__dragonScroll.setPlayerSkin("<skinId>")
__dragonScroll.cyclePlayerSkin()
```

Selection persists in `localStorage` key `dragonScroll.playerSkin`.

### 5.7 In-game verification

- [ ] Title portrait updates (hard-refresh if PNG cached)  
- [ ] Fly loop looks correct against sky (soft edge, no magenta fringe)  
- [ ] Hit clip plays and returns to fly  
- [ ] No transparent eye holes  
- [ ] Emblem readable on back in flight (player)  
- [ ] Procedural fallback colors acceptable if you force a bad URL  

---

## 6. Procedure C — Iterate a skin that is “almost right”

Common in costume work (Spider-Dragon took several passes).

1. **Change one variable per pass** (emblem color **or** eyes **or** suit palette — not all three).  
2. Prefer **re-edit the best AI still** (or re-edit the master again with a tighter prompt) over editing a composited RGBA (alpha confusion).  
3. For emblem color flip: invert the logo asset, re-run multi-image edits, re-composite.  
4. For eyes only: explicit CRITICAL line + optional multi-image of the **original front** as eye reference.  
5. When satisfied, **overwrite** the skin folder (or rename `_2` → final id and delete the loser).  
6. Keep **one** public id per look unless you intentionally A/B two costumes.

**Rename pattern used here:** delete old `skins/spider_dragon/`, rename `spider_dragon_2` → `spider_dragon`, update registry + legacy id map in `resolvePlayerSkin`.

---

## 7. Drop-in conventions (player today)

| Item | Convention |
|------|------------|
| Skin id | `snake_case`, matches folder name |
| Paths | `/assets/sprites/player/skins/<id>/front.png` etc. |
| Coral (default) | Masters live at `/assets/sprites/player/baby_dragon_*.png` (no skins folder) |
| Registry | `src/data/skins/playerSkins.js` → `playerSkinList` |
| World theme | `defaultSkin.js` stays separate; player packs only swap dragon appearance |
| Runtime swap | `Player.applyAppearance(pack)` / `Game.setPlayerSkin(id)` |

**Generalizing to another unit:** same folder pattern under `public/assets/sprites/<unit>/skins/<id>/`, same master-mask composite, a unit-specific registry (or a shared skin pack table keyed by unit id).

---

## 8. Prompt do / don’t

### Do

- “Keep this exact 4-frame layout / pose / proportions.”  
- “Fully opaque, solid black background, no transparency.”  
- “Cel-shaded whimsical 2D game sprite.”  
- Name **what must stay** (eyes, horns, wing shape) in CRITICAL lines.  
- Multi-image for logos and identity locks.  
- Positive description of the costume (colors, materials, where blue vs red sits).

### Don’t

- “Remove background” / “transparent PNG” / “cutout” (Imagine alpha is untrusted).  
- “Same character” with no master image attached.  
- Changing pose, camera angle, or frame count mid-skin.  
- Magenta key as the *final* hero matte (hostile to pink/purple; soft edge dies).  
- Shipping different emblems per frame and hoping nobody notices.

---

## 9. Failure modes & fixes

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| Jagged / missing edge in game | Used AI alpha or hard chroma | Re-composite with master A |
| Holes in eyes | AI alpha or over-keyed matte | Master A must keep eyes opaque; re-edit RGB if eyes painted wrong |
| Wings clip or frames uneven | Pose drift | Per-cell edit + reassemble; reject bad sheets |
| Emblem looks stickered / inconsistent | No logo ref; circle badge | Shared silhouette logo as image #2; “fabric print, no badge” |
| Eyes look dead / dim on front | Solid black lenses | Explicit “bright teal + sparkles, thin rim only” |
| Moderation block | IP-like logos / names | Original emblem; softer wording; retry once |
| Title shows old art | Browser cache | Hard refresh; cache-bust query only if needed |
| Skin missing in cycle | Not registered | Add to `playerSkinList` |

---

## 10. Minimal end-to-end checklist (copy into a task)

```text
[ ] skinId chosen (snake_case)
[ ] Path selected: palette (A) / costume (B)
[ ] Masters identified (front, back, fly, hit)
[ ] (B) Emblem asset created if needed
[ ] (B) image_edit each master with pose-lock prompts
[ ] AI QA: layout, eyes, emblem, no scenery
[ ] Composite RGB+master A → public/.../skins/<id>/
[ ] manifest.json written
[ ] playerSkins.js pack + playerSkinList
[ ] In-game: title, fly, hit, hard-refresh if needed
[ ] Commit when happy (assets + registry)
```

---

## 11. Worked examples in this repo

| Skin id | Path | Notes |
|---------|------|--------|
| `coral` | Masters at `player/baby_dragon_*.png` | Default; not under `skins/` |
| `emerald` | Palette recolor | Green body/wings; belly/horns/eyes preserved |
| `neon_purple` | Palette recolor | High sat purple |
| `spider_dragon` | Costume + logo ref | Black dragon silhouette emblem; multi-image consistency; master alpha composite |

Tools:

- `_asset_work/recolor_player_skins.py` — palette packs  
- `_asset_work/apply_skin_mask.py` — AI RGB + master alpha install  
- `_asset_work/process_assets.py` — older chroma / sheet helpers (prefer master-mask for hero skins)

---

## 12. Agent brief (paste into a stuck chat)

```text
Follow docs/character_skinning.md.

Unit: player dragon (or name another unit + its master paths).
Skin id: <id>
Look: <one paragraph>

Rules:
1. image_edit from masters only; opaque black bg; no AI alpha.
2. If logo/emblem needed: make silhouette first; multi-image every clip.
3. Composite with apply_skin_mask / master A before install.
4. Register in playerSkins.js; verify title + fly + hit.
5. One change per iteration if refining.
```

That sequence is enough to reproduce Spider-Dragon quality without rediscovering the pipeline each session.
