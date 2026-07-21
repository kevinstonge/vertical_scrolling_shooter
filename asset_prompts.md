# Asset Prompts — Dragon Scroll

Templates and concrete prompts for Grok Imagine (images) and Suno (music).  
Style is fixed: **whimsical fantasy, bright colors, charming/cartoonish, readable at small sizes.**

**Reskinning an existing character (player skins, costumes, palette packs):** follow  
[`docs/character_skinning.md`](docs/character_skinning.md) — master-mask composite, Imagine edit-chain,  
emblem multi-image, install + registry. This file is for *first-time* masters and one-off prompts.

---

## Camera / Perspective Rules (critical)

This is a **vertical scrolling shooter**. The camera looks down the playfield from a raised 3/4 vantage. Combatants move **up** the screen (enemies approach from the top).

| Subject | In-game angle | Notes |
|---------|---------------|--------|
| **Player (gameplay)** | **Back / top** | Dragon flies **away from the camera** toward enemies. We see the back of the head, wing tops, spine, and a bit of the top of the snout — **not** a face-forward portrait. |
| **Player (front ref)** | Front / face | Reference for identity + splash screen + future lower-left face insert (emotions). **Not** used as the main in-world sprite. |
| **Enemies** | **Front / top** | Facing the player / camera. Readable faces and weapons as they dive toward the player. |
| **Accessories (layers)** | Match player back/top attach points | Head crest from behind, wing adornments on wing tops, etc. |
| **Backgrounds** | Top-down-ish sky / floating world | Tileable or strip-friendly for vertical scroll. |

**Sprite technical defaults:** flat solid keyable background (prefer pure magenta `#FF00FF` or pure green `#00FF00` for easy chroma — or pure white if cleaner), isolated subject, clean silhouette, no baked ground shadows, no text, consistent upper-left light, cel-shaded whimsical style.

**Animation:** Prefer video-first pipeline (base still → `image_to_video` in-place motion → harvest frames → composite sheet). Sheets use **uniform cells, no divider lines**, subject locked to the same position in every cell.

---

## Style Guide Summary

| Trait | Guidance |
|-------|----------|
| Tone | Whimsical, charming, slightly cartoonish — never grimdark |
| Palette | Bright primaries + soft pastels; clear silhouette colors |
| Dragon | Baby: big eyes (front only), stubby wings, rounded snout, short horns, warm orange-red scales with cream belly |
| Enemies | Readable silhouettes; distinct color families per type |
| Backgrounds | Soft atmospheric depth; near-seamless tileable; parallax-friendly |
| UI | Friendly fantasy frames, rounded panels, clear iconography |

---

## Priority 1 — Player Character

### 1A. Baby Dragon — FRONT VIEW (reference / splash / face HUD)

**Use:** Identity anchor for all other dragon gens; title splash; future lower-left face insert for hit/happy/worried reactions (see `plan.md`).

```
Whimsical cartoon baby dragon game character portrait, full front view facing the camera,
big cute expressive eyes, rounded snout, short gold horns, stubby wings visible at sides,
warm orange-red scales with cream underbelly, cheerful friendly smile, cel-shaded bright
fantasy colors, full body centered, isolated on flat solid magenta background #FF00FF,
clean silhouette, no text, no ground, no shadow under feet, game sprite style
```

**Output:** `public/assets/sprites/player/baby_dragon_front.png`

### 1B. Baby Dragon — BACK/TOP GAMEPLAY BASE (neutral fly pose)

**Use:** Primary in-world sprite base. Edit-chain from front ref when possible.

```
Same whimsical cartoon baby dragon character, BACK and TOP view for a vertical scrolling
shooter — the dragon flies AWAY from the camera toward the top of the screen. Camera is
slightly elevated behind the dragon (3/4 from rear). Visible: back of head, short horns,
wing tops spread, orange-red scaled back, cream belly edges barely at sides, tail trailing
toward bottom of frame, tiny claws. Head points toward top of image (flight direction).
NO face visible to camera — we see the back of the skull and horns. Cel-shaded, clean
silhouette, isolated on flat solid magenta #FF00FF, no text, no ground shadow, game sprite
```

**Output:** `public/assets/sprites/player/baby_dragon_back_base.png`

### 1C. Fly cycle sheet (back/top) — 4 frames

Video-first: animate base with gentle wing flap + bob **in place**, static camera, same back/top angle. Harvest 4 looping frames.

**Sheet layout:** 1 row × 4 columns, uniform cells, no dividers.  
**Intended fps:** ~10–12  
**Output:** `public/assets/sprites/player/baby_dragon_fly_sheet.png`  
**Manifest:** `cols: 4, rows: 1, frameW/H` from sheet size

### 1D. Hit reaction sheet (back/top) — 3–4 frames

Same angle/identity. Flash recoil: wings tuck, body flash lighter/redder, slight squash — still back/top, not face. Can be non-looping oneshot.

**Output:** `public/assets/sprites/player/baby_dragon_hit_sheet.png`  
**Layout:** 1×3 or 1×4, no dividers

### 1E. Adult / upgraded variant (back/top, optional later)

```
Same orange-red cream whimsical dragon grown larger, longer wings and prouder horns,
still charming, BACK/TOP 3/4 rear view flying away from camera, vertical shooter sprite,
flat magenta #FF00FF background, cel-shaded, no text
```

---

## Priority 2 — Enemies (front / top view)

All enemies face **toward the player** (camera-facing / diving down the screen). Head toward bottom of sprite or readable front; consistent elevated 3/4 front-top.

### Bat

```
Cute whimsical cartoon fantasy bat enemy, FRONT-TOP view as if diving toward the camera,
dark purple body, wings spread wide, small fangs charming not scary, cel-shaded game sprite,
isolated on flat solid magenta #FF00FF, clean silhouette, no text, no ground
```

**Output:** `public/assets/sprites/enemies/bat.png`

### Wizard

```
Whimsical cartoon floating wizard enemy, FRONT-TOP view facing the player/camera, tall
pointed hat, starry blue robe, glowing staff raised, mischievous smile, full body readable,
cel-shaded bright fantasy game sprite, flat solid magenta #FF00FF background, no text
```

**Output:** `public/assets/sprites/enemies/wizard.png`

### Renaissance archer

```
Whimsical cartoon renaissance archer enemy, FRONT-TOP view facing the player, leather tunic,
longbow drawn aiming toward camera/player, feathered cap, charming fantasy game sprite,
full figure, flat solid magenta #FF00FF, cel-shaded, no text
```

**Output:** `public/assets/sprites/enemies/archer.png`

### Rival dragon

```
Whimsical cartoon rival dragon enemy, emerald green scales gold belly, slightly mean cute
eyebrows, FRONT-TOP view diving toward the camera/player, full body, cel-shaded game sprite,
flat solid magenta #FF00FF background, no text
```

**Output:** `public/assets/sprites/enemies/rival_dragon.png`

---

## Priority 3 — Accessories (icons + back/top layer pieces)

### Fire breath upgrade icon

```
Game UI icon swirling fire breath flame, warm orange yellow core, rounded whimsical style,
centered on flat solid magenta #FF00FF, square composition, no text
```

**Output:** `public/assets/sprites/accessories/icon_fire_breath.png`

### Wing booster (back/top layer)

```
Magical cyan glowing wing adornments for a dragon seen from BACK/TOP, energy feathers
that would sit on wing tops, attachable game sprite layer piece, flat magenta #FF00FF,
whimsical fantasy, no body, no text
```

**Output:** `public/assets/sprites/accessories/layer_wing_booster.png`

### Shield aura icon

```
Game UI icon hexagonal magical shield bubble, soft blue gold rim, whimsical fantasy,
flat solid magenta #FF00FF, centered, no text
```

**Output:** `public/assets/sprites/accessories/icon_shield.png`

### Horn crown (head layer, from behind)

```
Small decorative fantasy gold and ruby crown/horn ornaments for a baby dragon head seen
from BEHIND (back view attachable piece), game sprite layer, flat magenta #FF00FF, no text
```

**Output:** `public/assets/sprites/accessories/layer_horn_crown.png`

---

## Priority 4 — Backgrounds (tileable)

### Soft sky / cloud field (far)

```
Seamless tileable soft fantasy sky texture, gentle blue gradient with fluffy pastel clouds,
low contrast, edges match for tiling, whimsical, far parallax game background, square
```

**Output:** `public/assets/backgrounds/sky_far.png`

### Floating islands (mid)

```
Near-seamless whimsical floating island strip for vertical scrolling game, green hills,
tiny trees, soft cliffs, bright fantasy colors, soft lighting, midground parallax strip
```

**Output:** `public/assets/backgrounds/islands_mid.png`

### Castle approach (far/mid)

```
Whimsical floating castle towers in distant sky for scrolling shooter background, pastel
stone banners soft clouds, charming fairy-tale style, soft depth, vertical-scroll friendly
```

**Output:** `public/assets/backgrounds/castle_far.png`

---

## Priority 5 — UI Chrome

### Shop panel frame

```
Whimsical fantasy UI panel frame ornate but soft wood and gold, rounded corners, EMPTY
center for content, transparent outside the frame, game interface style, no text
```

**Output:** `public/assets/sprites/ui/shop_panel.png`

### Buttons idle / hover / pressed

```
Three matching whimsical fantasy game UI buttons side by side: idle, hover, pressed states,
soft rounded wood and gold, empty label area, consistent size, transparent background, no text
```

**Output:** `public/assets/sprites/ui/buttons_sheet.png` (3 cells horizontal)  
Or separate: `button_idle.png`, `button_hover.png`, `button_pressed.png`

---

## Music / SFX (user generates — not Imagine)

See Suno prompts below. Code will use ZzFX procedural SFX until file overrides exist.

### Area 1 — Gentle journey

```
Whimsical fantasy adventure background music, light orchestral with soft choir,
gentle flute and pizzicato strings, warm major key, cheerful but not frantic,
loop-friendly, approximately 110–120 BPM, no vocals with lyrics, seamless loop feel
```

### Shop / safe zone

```
Cozy fantasy shop music, soft harp and music box, warm and restful, quiet
background loop, whimsical, gentle tempo ~90 BPM, no lyrics
```

### Boss battle

```
Whimsical but exciting boss battle music, brighter brass and percussion,
still cartoon fantasy not dark metal, driving 130 BPM, loop-friendly, no lyrics
```

### Victory / loop transition

```
Short triumphant whimsical fanfare, fantasy adventure, bright major key,
celebratory 8–15 seconds then soft loop tail, no lyrics
```

**Suggested music paths:**

```
public/assets/audio/music/area1_loop.mp3
public/assets/audio/music/shop_loop.mp3
public/assets/audio/music/boss_loop.mp3
public/assets/audio/music/victory.mp3
```

---

## Expected File Layout

```
public/assets/
  sprites/
    player/
      baby_dragon_front.png          # ref + splash + future face HUD
      baby_dragon_back_base.png      # single back/top still
      baby_dragon_fly_sheet.png      # 4-frame fly cycle (1×4)
      baby_dragon_hit_sheet.png      # 3–4 frame hit (1×N)
      manifest.json                  # frame sizes / fps / animations
    enemies/
      bat.png
      wizard.png
      archer.png
      rival_dragon.png
    accessories/
      icon_fire_breath.png
      icon_shield.png
      layer_wing_booster.png
      layer_horn_crown.png
    ui/
      shop_panel.png
      button_idle.png
      button_hover.png
      button_pressed.png
  backgrounds/
    sky_far.png
    islands_mid.png
    castle_far.png
  audio/                             # USER-GENERATED
    music/
    sfx/
```

Wire paths through `src/data/skins/` and manifests — never hardcode only in systems.

---

## Generation session notes

- Prefer **edit-chain** from `baby_dragon_front.png` → back base → animations for identity lock.
- Enemies do not need multi-frame sheets for v1 (static OK); optional 2-frame wing flap later.
- Code: `SpriteAnimator` + skin config consume sheets; procedural mesh remains fallback if load fails.
