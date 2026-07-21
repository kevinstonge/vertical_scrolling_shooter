# Dragon Scroll

Whimsical fantasy vertical scrolling shooter. You pilot a baby dragon through a continuous sky journey — fight, collect treasures, rest at upgrade shops, and grow stronger.

Built as a static web game with **Three.js** + **Vite**. Theme-agnostic core; visuals and content are data-driven for easy skinning.

## Quick start

```bash
npm install
npm run dev
```

Open the URL Vite prints (default `http://localhost:5173`).

## Controls

| Device   | Move              | Fire           | Pause      |
|----------|-------------------|----------------|------------|
| Keyboard | WASD / Arrows     | Space / Z / J    | Esc / P    |
| Gamepad  | Left stick / D-pad| A / RT / RB    | Start      |
| Mouse    | WASD + aim assist | Hold LMB       | Esc        |
| Touch    | Virtual stick     | Flame button   | —          |

## Project docs

- `grok_build_instructions.md` — full design & system requirements (source of truth)
- `plan.md` — phased development roadmap
- `progress.md` — session log
- `asset_prompts.md` — Grok Imagine / Suno prompts
- `docs/character_skinning.md` — **how to reskin the player (and any hero-class character)**

## Scripts

| Command         | Description              |
|-----------------|--------------------------|
| `npm run dev`   | Local dev server         |
| `npm run build` | Production build → `dist`|
| `npm run preview` | Preview production build |

## Status

Phase 1 combat in progress: fireballs, bats, collisions, death/retry. See `plan.md` for remaining phases.
