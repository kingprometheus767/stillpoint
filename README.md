# STILLPOINT

An original minimalist 3D time-dilation FPS built with **Vite**, **TypeScript**, and **Three.js**.
Inspired by the "time moves only when you do" mechanic, featuring stark white brutalist architecture, faceted maroon crystal enemies with glowing ruby cores, crimson bullets/telegraphs, obsidian steel weapons, handcrafted arenas, and **STILL / POINT** real-time victory replay.

## Running Locally

```bash
npm install
npm run dev      # starts Vite dev server on http://localhost:5173
npm run build    # type-checks (tsc --noEmit) and builds production bundle
npm run sim      # runs headless tactical AI verification across all 3 arenas
```

## Controls

| Action | Key / Input |
| --- | --- |
| Move | `W` `A` `S` `D` |
| Jump / Mid-Air Float | `Space` (hold while falling to float slowly) |
| Fire / Punch / Katana Slash | `Left Click` (also tight-aim pickup of usable items) |
| Pick Up / Catch / Throw | `Right Click` (grabs when unarmed, throws when holding) |
| Restart Arena | `R` |
| Pause / Settings | `Esc` |
| Tactical AI Debug Overlay | `F2` |

## Arenas

1. **The Atrium** — Open sunlit reception hall with central pillars, counter cover, and flankable side corridors.
2. **The Subway Corridor** — Asymmetric transit hall with a raised platform, ramps, turnstiles, staggered benches, and alternating side rooms.
3. **The Brutalist Gallery** — Multi-tiered pavilion with upper balconies, two ramps, breakable glass parapets/partitions, and vertical crossfire.

## Architecture

- `src/engine/` — Headless `FixedStepLoop` (dual real-time + scaled-time accumulators), `TimeDilationManager`, `Physics`, `Interp`, `EventBus`, `Rng`, `ReplayRecorder`, `InputManager`
- `src/gameplay/` — `GameWorld`, `PlayerController`, `WeaponSystem`, `ProjectileManager`, `Items`
- `src/ai/` — Multi-elevation `NavGrid`, `CoverEvaluator`, `TacticalDirector` (squad blackboard + fire tokens), `Perception`, `EnemyAgent`
- `src/levels/` — Pure data definitions for all 3 arenas
- `src/rendering/` — `SceneSetup`, `PostProcessing` (MSAA HalfFloat render target + GTAO + ViewmodelPass + HDR UnrealBloom + Vignette/Chromatic Aberration + OutputPass), `ProceduralMaterials`, `LevelBuilder`, `EnemyView`, `WeaponModels`, `Viewmodel`, `BulletTrails`, `ShatterSystem`, `Effects`, `DebugOverlay`, `ReplayView`
- `src/audio/` — `DynamicWebAudio` procedural Web Audio synthesizer with real-time low-pass cutoff, playback-rate scaling, and time-dilation hum
- `src/ui/` — Minimalist `Hud`, `MenuUI`, and `styles.css`
- `scripts/ai-sim.ts` — Headless Node verification script testing reachability, cover, flanking, telegraphing, friendly-fire clearance, disarm recovery, and threat evasion across all 3 arenas

## URL Parameters (Dev / Inspection)

- `?level=1|2|3` — Choose starting arena
- `?autostart=1` — Skip main menu
- `?god=1` — Invulnerable player
- `?debug=1` — Start with `F2` AI debug overlay enabled
- `?scenario=trails|shatter|observe|disarm` — Automated inspection scenarios
