# Grok Build Instructions: Whimsical Fantasy Vertical Scrolling Shooter

**Project Codename:** Dragon Scroll (working title — feel free to improve)  
**Genre:** Vertical scrolling shooter (shmup) with continuous progression, fantasy theme  
**Core Fantasy:** Player controls a baby dragon that grows in power through adventure, collecting treasures and visiting safe shops, facing escalating whimsical fantasy threats.

This document is the single source of truth for building the game. Follow it closely. Prioritize clean, modular, data-driven architecture so the game remains skinnable and easy to extend across multiple sessions.

---

## 1. Vision & High-Level Goals

- Continuous vertical scrolling world (no discrete “levels” or loading screens between sections). The journey progresses unbroken upward.
- Player starts as a small baby dragon with basic fire breath.
- Whimsical fantasy aesthetic: bright, colorful, charming, slightly cartoonish. Enemies and environments include other dragons, wizards, bats, renaissance-style archers, floating castles, magical creatures, etc.
- Hybrid visual system: procedural/algorithmic effects by default + easy drop-in of Grok Imagine sprites and layered accessories.
- Full controller support (Xbox-style / 8BitDo) as primary, plus mouse and touch.
- Safe upgrade shops that appear as map locations, act as checkpoints, and fully pause the game for a rich shopping UI.
- Health bar system. Death sends the player back to the last shop/checkpoint with some cost (lost unbanked resources or temporary debuff — design lightly). Infinite continues.
- Bosses appear at key points. After a final boss, the run loops with increased difficulty (true endless with escalating challenge).
- Target: A complete, polished, playable web game. Not a prototype.

**Skinnability Mandate**  
The core engine must be theme-agnostic. All visual identity (dragon appearance, enemy looks, backgrounds, UI flair, accessory art) lives in data/config + asset files. Changing the entire theme later should require almost no code changes — only new configs, sprites, and procedural parameter tweaks.

---

## 2. Technical Stack & Principles

- **Rendering**: Three.js (r170+ or latest stable). Use a perspective or carefully tuned orthographic camera with a consistent 3/4 tilt for better character readability and accessory visibility.
- **Language**: Modern JavaScript (or TypeScript if it improves clarity — prefer JS for simplicity unless types become clearly valuable).
- **Architecture Principles**:
  - Data-driven / config-first for stats, visuals, upgrades, enemies, segments, sounds.
  - Shared systems between player and enemies wherever possible.
  - Hybrid procedural + asset: every visual and sound can start procedural and later accept real assets without rewriting systems.
  - Object pooling for projectiles, enemies, particles, and background segments.
  - Clear separation: Entity → Components (Stats, Visual, Weapon, AccessorySlots, etc.).
  - Event-driven where helpful (especially audio and UI).
- **Input**: Support Gamepad API (Xbox-style), keyboard, mouse, and touch. Detect input method and adapt UI prompts.
- **Audio**: Web Audio API + lightweight libraries (prefer ZzFX for procedural SFX defaults + Howler.js for music and file-based SFX).
- **UI**: HTML/CSS overlay for complex screens (shops, menus, HUD). Canvas/Three.js for in-world elements.
- **Build / Run**: Simple static web project (Vite recommended for nice DX, or plain HTML + modules). Must run locally and be easily deployable (Netlify/Vercel/etc.).

Create and maintain these files from the start:
- `plan.md` — Living high-level development plan broken into clear phases/milestones.
- `progress.md` — Session log. At the end of every work session, update what was completed, what’s next, and any open issues.
- ` grok_build_instructions.md` — This file (do not overwrite casually).
- `asset_prompts.md` — Templates and specific prompts for generating images (Grok Imagine) and music (Suno).

When starting a new session with empty context, always read `plan.md` + `progress.md` first.

---

## 3. Core Gameplay Loop

1. Player flies upward through a continuous scrolling fantasy world.
2. Fight waves of enemies, collect meat (instant health), gems/coins/artefacts (currency).
3. Periodically encounter Upgrade Shops (safe zones / checkpoints). Entering one fully pauses the action and opens a full-screen shop UI.
4. Spend currency on repairs, permanent upgrades, new accessories, slot expansions, better fire breath, etc.
5. Continue. Face mid-bosses and a final boss.
6. After final boss: victory screen → loop back to the beginning of the journey with increased difficulty (enemy stats, density, new variants).
7. Death → lose some progress/resources → respawn at last shop/checkpoint with full (or mostly full) health.

---

## 4. Key Systems (Implementation Guidance)

### 4.1 Entity & Accessory Slot System
- Base `Entity` class/component architecture.
- Every combatant (player + enemies) has:
  - Stats (health, maxHealth, speed, etc.)
  - VisualComponent (supports procedural shape or sprite + layers)
  - AccessorySlots component: limited number of slots (e.g. start with 2–3). Upgrades can increase the maximum.
  - Named slot positions (e.g. `mouth`, `back`, `head`, `leftWing`, `rightWing`, `underbelly`, `tail`). These are offset points relative to the entity’s origin.
- Accessories (weapons, shield generators, wing enhancements, magical auras, etc.) are data objects that:
  - Occupy one or more slots.
  - Provide stat modifiers and/or new abilities.
  - Have their own visual definition (sprite layer or procedural effect) that is rendered attached to the slot position and orientation.
- Player and enemy classes share as much of this system as possible. Enemy “elites” or higher tiers simply have better base stats + more/better accessories equipped.

### 4.2 Visual System (Skinnable + Hybrid)
- Camera: Consistent 3/4 tilt (experiment with perspective camera + fixed rotation/position relative to playfield, or orthographic with careful scaling). Goal: characters and layered accessories look appealing and readable.
- VisualComponent supports:
  - Procedural mode (simple geometries + ShaderMaterials or CanvasTextures for glowing fire, auras, etc.).
  - Sprite / sprite-sheet mode with animation support.
  - Layered accessories rendered on top in correct draw order.
- All theme-specific look (dragon baby proportions, color palettes, wizard robes, castle styles…) lives in skin/config data.
- Start with simple colored shapes (triangle for dragon, circles for bats, etc.) so gameplay is testable immediately. Replace with real art later via config + assets only.

### 4.3 Progression, Resources, Shops, Checkpoints
- Health bar (not lives). Meat drops restore health instantly.
- Currency: gems, coins, artefacts (can be different rarities/values).
- Shops:
  - Appear as special map entities in the world.
  - 100% safe — entering freezes all gameplay.
  - Full-screen (or large modal) HTML UI for browsing and purchasing.
  - Act as checkpoints. Death returns player to the most recent shop.
- Upgrades are permanent within a run (or meta-progression if you later add it). Apply by modifying the player’s config/stats/accessory loadout.
- Design shops to feel rewarding and like a natural rest point.

### 4.4 World & Backgrounds
- Continuous vertical scroll using segmented recycling.
- Each segment contains: background layers (parallax), midground props, enemy spawn data, possible shop placement.
- Support both authored sequences and procedural generation of upcoming segments.
- Backgrounds: small library of seamless (or near-seamless) tiles generated via Grok Imagine + procedural variation / tinting. Far layers can be softer/blurred.
- Dynamic elements (flying birds, magic sparkles, distant moving figures) as separate lightweight objects, not baked into background images.
- Boss arenas can be special longer or unique segments.

### 4.5 Combat & Projectiles
- Player: basic fire breath (improves with upgrades). Additional weapons/abilities come from accessories.
- Projectiles: hybrid procedural (glowing orbs, fire streams with noise/animation) with option to swap in sprite versions.
- Enemy behaviors: simple patterns at first (straight, sine wave, dive, shoot), expanding later.
- Clear, readable bullet patterns. Aim for “casual-friendly with challenging bosses” rather than extreme bullet hell.

### 4.6 Audio
- SoundManager with hybrid support:
  - Procedural defaults using ZzFX (or similar lightweight synth) for lasers/fire, explosions, pickups, UI, etc.
  - Ability to override any sound with a file (mp3/ogg) via config.
- Event-driven: entities and systems request named sounds.
- Music: AI-generated tracks (Suno). Provide looping background music that can change intensity or crossfade near shops/bosses. Include guidance in `asset_prompts.md`.
- Volume controls and mute. Respect browser autoplay policies.

### 4.7 Input & Controls
- Full Gamepad support (standard Xbox layout mapping). Detect connection and show contextual button prompts.
- Keyboard + mouse (mouse for aiming or movement assist if desired).
- Touch: virtual stick or direct drag for movement + on-screen buttons / double-tap / tool panel for specials.
- Adaptive UI: when a controller is active, show a small hideable control legend. On touch, prioritize large tappable targets.
- Keep the action set reasonable so touch remains viable.

### 4.8 UI / HUD
- In-game HUD: health bar, currency, current accessories, score/distance, mini-map or progress indicator if useful.
- Shop UI: clean, fantasy-themed, easy to navigate with controller, mouse, or touch.
- Pause, game over (with checkpoint restart), victory/loop transition screens.

---

## 5. Development Workflow (Critical)

1. At the very beginning, create `plan.md` with a clear phased roadmap (e.g. Phase 1: Core loop + placeholders, Phase 2: Shops + resources, Phase 3: Accessories + upgrades, Phase 4: Bosses + audio polish, Phase 5: Content & balancing, etc.).
2. Create `progress.md` and update it at the end of every session.
3. Work in small, completable chunks. After each major piece, ensure the game is in a runnable state.
4. Prefer making systems work with placeholders first, then improve fidelity.
5. When generating assets is needed, add concrete prompts to `asset_prompts.md` and note which files are expected.
6. Keep the codebase tidy. Comment non-obvious systems. Prefer readability over cleverness.

Suggested early phases (adjust in plan.md as needed):
- Foundation: project setup, Three.js scene, camera with 3/4 tilt, basic player movement (all input methods), scrolling background segments.
- Combat foundation: shooting, simple enemies, collisions, health, basic HUD.
- Resources & shops: collectibles, shop entities, pause + shop UI, checkpoint respawn.
- Accessories & upgrades: slot system, applying upgrades, visual layering.
- Content & juice: more enemy types, bosses, procedural variety, sound, particles, screen shake, etc.
- Polish & loop: final boss, difficulty scaling on loop, balancing, asset integration.

---

## 6. Asset Generation Guidance

Create and maintain `asset_prompts.md` containing:

- Style guide summary (whimsical fantasy, bright colors, charming dragon, etc.).
- Prompts / templates for:
  - Baby dragon base (multiple angles or sprite sheet if needed).
  - Adult/upgraded dragon variants.
  - Enemy types (wizard, bat, archer, rival dragon, etc.).
  - Accessory icons and layered pieces.
  - Background tiles per biome/region (forests, floating islands, stormy skies, castle approaches…).
  - UI elements if needed.
  - Music prompts for Suno (e.g. “Area 1 – gentle whimsical adventure, light orchestral + soft choir, looping-friendly, 120 BPM…”).

Organize prompts by priority so the most important assets can be generated first.

---

## 7. Success Criteria

The game is considered in good shape when:
- It is fun to fly and fight as the baby dragon for extended periods.
- Controller, mouse, and basic touch all feel usable.
- Shops feel rewarding and safe.
- Visuals and sound have personality even with procedural fallbacks.
- The continuous journey with bosses and looping difficulty works.
- New content (enemies, accessories, background tiles) can be added primarily through data and assets.

---

## Final Notes for Grok Build

- When in doubt, choose the simpler, more modular, more data-driven solution.
- Always keep the game runnable after each meaningful change.
- Update `progress.md` diligently — future sessions depend on it.
- Have fun with the whimsical fantasy tone. The baby dragon should feel endearing and grow into something cool.

Begin by creating the project structure, `plan.md`, `progress.md`, and a minimal runnable Three.js scene with a tilted camera and a controllable placeholder dragon. Then proceed according to the plan.

Good luck — this has the potential to be a charming and distinctive little game!
