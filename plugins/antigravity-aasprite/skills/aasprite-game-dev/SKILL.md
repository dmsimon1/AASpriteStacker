---
name: aasprite-game-dev
description: End-to-end workflow for building, sculpting, headless-playtesting, visually inspecting, and ejecting anti-aliased 2.5D and 6-DOF sprite-stacking games with AASpriteStacker v0.3 (@aastack/core, @aastack/kernel, @aastack/blueprint, @aastack/devtools, @aastack/mcp, @aastack/bench, and create-aastack).
---

# AASpriteStacker v0.3 Game Development Workflow

Follow this 6-stage loop whenever creating or upgrading an AASpriteStacker game. Keep simulation modules pure ES2022 (`@aastack/core/sim` + `@aastack/kernel/*`) so every gameplay rule executes identically in Node.js and WebGL2.

## Stage 1: Scaffold or Wire `createGameApp()`
- Start from `create-aastack` (`npx create-aastack my-game --template unstack-arcade`) or bootstrap directly with `createGameApp()` from `@aastack/kernel`:
  - Provides `world` (`SceneWorld`), `loop` (`FixedLoop`), `rng` (`DualRng`: deterministic `rng.sim` + cosmetic `rng.fx`), `events` (`EventBus`), `scenes` (`SceneStack`), `prefabs` (`PrefabRegistry`), `physics` (`PhysicsWorld`), `tweens` (`TweenManager`), `input` (`InputManager`), `audio` (`AudioEngine`), `ui` (`UIManager`), plus browser `renderer` (`AASpriteRenderer`) and `viewport` (`ViewportManager`).
  - Pass `canvas: null` or `headless: true` to run the exact same `GameApp` in Node.js tests.
- Choose a crisp camera and render style up front:
  - 2.5D isometric/city games: `createIsometricCamera({ preset: "dimetric-2to1" | "isometric" | "oblique-stack" | "topdown-3quarter" })` with `style: "miniature-daylight"` or `"hd-2d"` and `aaMode: "voxel-dda"`.
  - 6-DOF flight/action games: `mode: "chase"` / `"overhead"` / `"cockpit"` with optional `{ TERRAIN_FS } from "@aastack/core/terrain"`.
- Persist slots, settings, high scores, and replays with `createSaveSystem()` from `@aastack/core/save`, and stream assets with `AssetManager` (`@aastack/core/assets`) + `createVolumeWorkerPool()` (`@aastack/core/worker`).
- Attach F3 profiling and 3D collider wireframes only in dev mode via `attachDevTools(app)` from `@aastack/devtools`.

## Stage 2: Sculpt Micro-Voxel Assets (`sliceGrid` or `VoxelCanvas`)
- **Declarative Blueprints (`@aastack/blueprint`):** Use `compileBlueprint({ id, size: [W, L, H], voxelScale, pivot, ops, sockets })` combining `sliceGrid` (layered ASCII Z-slices with `palette`, `emissiveKeys`, `eraseKeys`, `repeat`, `mirrorX`) and CSG ops (`box`, `sphere`, `ellipsoid`, `capsule`, `wedge`, `torus`, `paint`, `subtract: true`).
- **Procedural Micro-Voxel Architecture (`VoxelCanvas`):** For dense urban buildings, vehicles, and stippled trees, write directly into an RGBA + emissive `Uint8Array` buffer and compile with `createVolumeAsset({ ..., computeSdf: false })` for fast crisp `voxel-dda` output:
  - Carve 1-2 voxel recessed windows with frames, sills, and mullions.
  - Add subtle per-voxel tonal variation (`hash3` noise), mortar/panel lines, rooftop HVAC units, awnings, and multi-tone foliage canopies.
  - Ground every palette (`miniature-daylight` or `hd-2d`); avoid flat 10x10 solid cubes or saturated neon primaries.
- **Smooth Continuous Forms (`@aastack/geofield`):** Use `compileGeoVolume()` with exact `R16F` SDFs, `MATERIAL_ID`, and periodic wrapped `uvPhaseU8`.
- **Lint Early:** Run `aastack_compile_blueprint` (or `lintVolumeAsset()`) to catch `EMPTY_VOLUME`, `FLOATING_VOXEL_ISLAND`, `SOCKET_OUT_OF_BOUNDS`, `SOCKET_DETACHED`, and `MOBILE_VRAM_BUDGET` issues before spawning entities.

## Stage 3: Add Physics, Un-Stacking, Animation, and Navigation
- **Physics & Destruction (`@aastack/kernel/physics`):**
  - Register colliders with `physics.addBody({ id, entityId, kind, shape, pos, layer, mask, ccd })`.
  - Move characters cleanly across slopes and terraces with `physics.moveAndSlide(bodyId, velocity, dt, { maxSlopeDeg, stepHeight, world })`.
  - Trigger signature 1-draw-call destruction with `unstackEntity(world, physics, entityId, { slices, burstSpeed, liftSpeed, spinSpeed, lifetime, rng: app.rng.sim })`, which slices a single `VolumeAsset` via `sliceClip` with accurate center-of-mass (`sliceComOffsetY`) tumble physics.
  - Add `physics.addForceField({ id, kind: "radial" | "vortex" | "directional", pos, radius, strength, bendTag })` to push dynamic debris and drive spring-damped GPU foliage bending (`EntityState.bend`).
- **Animation & Game Feel (`@aastack/kernel/anim`):**
  - Use `TweenManager` groups (`"sim"` pauses with gameplay; `"ui"` and `"camera"` keep animating), `Spring` / `SpringVec3` analytical harmonic springs, volume-preserving `squashStretch(amount, axis)`, `AnimFSM` with frame events, and socket-hierarchy `RigAnimator`.
- **Navigation & AI (`@aastack/kernel/nav`):**
  - Build a `NavGrid` and call `grid.bakeFromPhysics(physics, { world, inflate, maxSlopeDeg })`.
  - Run zero-GC typed-array `findPath(grid, start, goal, { allowDiagonal: true, smooth: true })`, `hasLineOfSight()`, and O(1) crowd `buildFlowField(grid, goals)`.
  - Combine Reynolds steering (`steerSeek`, `steerArrive`, `steerAvoidObstacles`, `steerFlock`) with JSON-serializable `StateMachine` and `BehaviorTree` (`btSelector`, `btSequence`, `btParallel`, `btCooldown`, `btCondition`, `btAction`).

## Stage 4: Playtest Headlessly & Benchmark
- Drive scripted inputs with `app.input.injectAction(action, value)` or quantized `ReplayBuffer`, step exact ticks with `app.stepTicks(N)`, and assert determinism via `app.checksum()` and `app.snapshotBinary()` / `app.restoreBinary()`.
- Call the MCP tool `aastack_simulate_playtest` to verify reachability, combat/unstack scoring, entity bounds, audio triggers (`app.audio.getLog()`), and zero-NaN physics invariants in milliseconds without launching a browser.
- Run `npx @aastack/bench` (`AASprite-Bench`) to score deterministic gameplay tasks, geometric craft, and multi-turn repair performance across models.

## Stage 5: Inspect Live in Antigravity `AASprite Live Viewport`
- Open the live MCP App side pane with `aastack_live_viewport` (`ui://aastack/viewport.html`) or connect a running dev tab (`?bridge=1` using `@aastack/bridge/client` `connectDevBridge()`).
- Use `aastack_live_state`, `aastack_live_patch`, `aastack_live_hot_swap_blueprint`, and `aastack_live_undo` / `aastack_live_redo` to iterate live with zero page reloads.
- Critique visual craft from every angle with `aastack_live_capture_views` (`preset: "turntable"` for 0/90/180/270 degrees or `preset: "scene"` for Chase/Overhead/Side 3/4/Normals Debug) and single-shot `aastack_live_capture`.
- Save validated assets and scenes back to Git-diffable files via `aastack_save_blueprint` and `aastack_export_scene`.

## Stage 6: Eject to Standalone Vite + TypeScript
- Scaffold a new project via CLI or the `aastack_scaffold_project` MCP tool:
  ```bash
  npx create-aastack my-voxel-game --template unstack-arcade
  # Templates: unstack-arcade | isometric-rpg | flight-6dof | blank
  ```
- Or eject any live `SceneDocument` programmatically (including in browsers for 1-click Eject!) with `ejectSceneToProjectFiles()` from `create-aastack/templates` (or `ejectSceneToDir()` in Node).
- Generated projects ship ready to run with `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.ts`, `src/game.ts`, `tests/headless-sim.test.mjs`, `.mcp.json` wired to `@aastack/mcp`, and `README.md`.
