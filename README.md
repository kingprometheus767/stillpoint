# STILLPOINT — Edition 02

A minimalist, razor-sharp 3D time-dilation tactical FPS built with **Vite**, **TypeScript**, **Three.js**, and **Cloudflare Workers + Durable Objects** real-time multiplayer.

> **Live Edge Deployment:** [https://stillpoint.kingprometheus767.workers.dev](https://stillpoint.kingprometheus767.workers.dev)
>
> **Saved Slot 1 (Classic Single-Player Edition):** [Branch `slot-1-classic`](https://github.com/kingprometheus767/stillpoint/tree/slot-1-classic) · [Release `v1.0-slot-1`](https://github.com/kingprometheus767/stillpoint/releases/tag/v1.0-slot-1)

## What's New in Edition 02

- **Cloudflare Edge Multiplayer:** Real-time WebSocket rooms powered by SQLite-backed **Durable Objects** (`MatchRoom` & `Matchmaker`) using the **WebSocket Hibernation API**.
  - **Quick Match** automatic matchmaking, custom **4-letter room codes**, and one-click `?room=CODE` invite links from the Pause menu.
  - **Shared Chrono-Field:** World time smoothly scales (`0.28×`–`1.0×`) from room combat activity. Hold **`Shift`** to trigger a **Chrono Pulse** (`0.24×` slow-motion across all players in the room).
  - **Cyan Challenger Silhouettes:** Remote players render as articulated electric-cyan crystal fighters with smooth pose interpolation, floating nameplates, and cyan shatter physics.
  - **AI Sparring Bots (`B`):** Press `B` in multiplayer to drop a tactical AI bot into the arena while waiting for friends.
  - **First-to-10 Arena Rotation:** Matches rotate cleanly across multiplayer arenas on round victory.
- **10 Weapons + 2 Throwables:**
  - **`.50 Magnum` (Revolver)** — High-velocity heavy round that **auto-ricochets** off any solid wall.
  - **`Hyperion Rail` (Railgun)** — Electromagnetic slug that **pierces up to 4 enemies, enemy bullets, and glass** with expanding cyan shock rings.
  - **`Akimbo Auto-9` (Dual Pistols)** — Alternating left/right hold-to-fire pistols.
  - **`Shuriken`** — Silent spinning star blades; **RMB throws a 3-blade horizontal fan** (`-7° / 0° / +7°`).
  - Plus redesigned **Katana** (*shinogi-zukuri* curved steel that slices bullets & rockets), **RPG-7**, **AK-47**, **SMG**, **Shotgun**, **Pistol**, and throwable **Bottle** / **Monitor**.
- **Zero-Lag Single-Pass GLSL Shaders & Sky Dome:** Pure-ALU `onBeforeCompile` shaders (view-space Fresnel rim glow + upward energy wave on crystal enemies/challengers/fusion cores, `fwidth` anti-aliased architectural grids with ground-contact darkening, cool-steel Fresnel weapon sheen, and a crisp gradient sky dome with solar halo) running in **one hardware-MSAA forward pass** (no heavy post-processing composer).
- **Swiss Cyber-Brutalist UI Redesign:** Tabbed main menu (`CAMPAIGN · 10 ARENAS`, `MULTIPLAYER · LIVE`, `ARSENAL & CONTROLS`), angular weapon card, `CHRONO` bar & multiplier, live combat callouts (`RICOCHET KILL`, `RAIL PIERCE ×N`, `BULLET DEFLECTED`, `MID-AIR CATCH`), and compact multiplayer scoreboard.

## Running Locally

```bash
npm install
npm run dev      # starts Vite dev server on http://localhost:5173 with local WS multiplayer parity
npm run build    # type-checks (tsc --noEmit) and builds self-contained production bundle (dist/)
npm run sim      # runs 100-check headless tactical AI verification across all 10 arenas
```

### Deploying to Cloudflare

`wrangler.jsonc` is pre-configured with Workers Static Assets (`run_worker_first: ["/api/*"]`), SQLite Durable Objects (`MatchRoom`, `Matchmaker`), and Workers observability (logs + traces):

```bash
npm run build
npx wrangler deploy
```

## Controls

| Action | Key / Input |
| --- | --- |
| Move | `W` `A` `S` `D` |
| Jump / Mid-Air Float | `Space` (hold while falling to float slowly) |
| Fire / Punch / Katana Slash | `Left Click` (hold for AK-47 & Akimbo Auto-9) |
| Pick Up / Catch / Throw / Shuriken Fan | `Right Click` |
| Chrono Pulse (Multiplayer) | Hold `Shift` |
| Spawn AI Sparring Bot (Multiplayer) | `B` |
| Restart Arena / Respawn | `R` |
| Pause / Settings / Invite Link | `Esc` |
| Tactical AI Debug Overlay | `F2` |

## 10 Handcrafted Arenas

1. **The Atrium** — Sunlit reception hall with central pillars, counter cover, and flankable side corridors.
2. **The Subway Corridor** — Asymmetric transit hall with raised platform, ramps, turnstiles, and side rooms.
3. **The Brutalist Gallery** — Multi-tiered pavilion with upper balconies, ramps, and breakable glass partitions.
4. **Skyline Helipad** — High-altitude exposed rooftop arena with sharp vertical sightlines.
5. **Monolith Courtyard** — Symmetrical brutalist plaza designed for wide flanking duels.
6. **The Executive Citadel** — Multi-wing corporate penthouse with glass offices and crossfire lanes.
7. **Hyperloop Terminal** — Lethal looping express trains, blast shutters, and volatile fusion cores.
8. **Prism Labs** — Mirror-steel ricochet chambers built for bank shots and railgun lineups.
9. **Reactor Vertigo** — Multi-elevation kinetic launch pads, sky-platforms, and chain-reaction cores.
10. **Citadel Core** — Grand finale combining every mechanic across all elevations.

## Architecture

- `worker/` — Cloudflare Worker entrypoint (`index.ts`) + shared WebSocket protocol (`protocol.ts`) with SQLite `MatchRoom` and `Matchmaker` Durable Objects (WebSocket Hibernation API)
- `src/net/` — `MultiplayerClient` WebSocket sync (30Hz state stream, Chrono Pulse, shots, hits, hazards, round rotation)
- `src/engine/` — Headless `FixedStepLoop`, `TimeDilationManager`, `Physics`, `Interp`, `EventBus`, `Rng`, `ReplayRecorder`, `InputManager`
- `src/gameplay/` — `GameWorld`, `PlayerController`, `WeaponSystem`, `ProjectileManager`, `Items`
- `src/ai/` — Multi-elevation `NavGrid`, `CoverEvaluator`, `TacticalDirector` (squad blackboard + fire tokens), `Perception`, `EnemyAgent`
- `src/levels/` — Pure data definitions for all 10 arenas (including hazards, jump pads, kinetic movers, and ricochet surfaces)
- `src/rendering/` — `CustomShaders`, `SceneSetup`, `PostProcessing` (direct MSAA forward pass + screen flash overlay), `ProceduralMaterials`, `LevelBuilder`, `EnemyView`, `WeaponModels`, `Viewmodel`, `BulletTrails`, `ShatterSystem`, `Effects`, `DebugOverlay`, `ReplayView`
- `src/audio/` — `DynamicWebAudio` procedural Web Audio synthesizer with real-time pitch/filter scaling tied to `timeScale`
- `src/ui/` — Swiss Cyber-Brutalist `Hud`, `MenuUI`, and `styles.css`
- `scripts/ai-sim.ts` — Headless Node verification suite (100/100 checks across all 10 arenas)

## URL Parameters

- `?room=CODE` — Auto-join a multiplayer room from an invite link
- `?level=1..10` — Choose starting arena
- `?autostart=1` — Skip main menu
- `?god=1` — Invulnerable player (dev)
- `?debug=1` — Start with `F2` AI debug overlay enabled
