# AASpriteStacker Engine Rules (v0.4)

Always apply these rules when building, sculpting, testing, or debugging games with `@aastack/*`.

## 1. Zero Dependencies & Pure Headless Simulation
- Keep runtime dependencies strictly zero across `@aastack/*` packages and game simulation modules.
- Put all deterministic gameplay, physics, navigation, animation, and voxel-sculpting code inside pure ES2022 modules (`tsconfig.headless.json`) importing only `@aastack/core/sim`, `@aastack/blueprint`, `@aastack/geofield`, and `@aastack/kernel/{sim,scene,physics,anim,nav,pilot}`.
- Never reference `window`, `document`, `HTMLCanvasElement`, or `WebGL2RenderingContext` inside simulation code so the exact same fixed-timestep loop runs identically in headless Node.js tests (`app.stepTicks()`, `app.checksum()`) and WebGL2 browsers.
- Keep `@aastack/devtools` and `@aastack/bridge/client` strictly opt-in (dev mode or `?bridge=1`) so production bundles ship zero debug bloat.
- Use `DualRng` strictly: `rng.sim` for gameplay/spawning/physics/AI (snapshotted and checksummed) and `rng.fx` for cosmetic particles/audio/juice. Never call `Math.random()` inside simulation code.

## 2. Coordinate Conventions & Pivot Trap
- **World Space:** Right-handed Y-up (`+X` right, `+Y` up/altitude, `-Z` forward).
- **Voxel Asset Space:** `[0..W, 0..L, 0..H]` (`+X` right, `+Y` nose/forward, `+Z` up/roof).
- **Pivot Trap:** `compileBlueprint()` defaults `pivot` to `[W/2, L/2, H/2]` (centered), whereas `VoxelCanvas.build()` and `compileGeoVolume()` default `pivot` to `[W/2, L/2, 0]` (ground-anchored). Always set `pivot` explicitly on grounded buildings, trees, vehicles, and props so they sit flush on `Y = 0`.

## 3. Micro-Voxel Craft, Scale2x & Budgets
- Import `VoxelCanvas`, `PALETTES` (`miniatureDaylight`, `hd2dFeudal`, `cyberHarbor`, `mediterraneanCoast`), and `scaleVolumeAssetScale2x` directly from `@aastack/blueprint` (or `@aastack/blueprint/canvas`).
- Sculpt rich micro-voxel architecture, vehicles, characters, and organic props with `partSlice()`, `blockSlice()`, `recessedWindow()`, `texturedShell()`, `pitchedRoof()`, `stippledFoliageBlob()`, or declarative `BlueprintSpec` (`sliceGrid` + CSG + `noise` + `edgeColor` + `paints`). Never ship blocky 10x10 solid cubes or raw neon primary boxes.
- Use `computeSdf: false` (default in `VoxelCanvas.build()`) for fast, crisp `voxel-dda` architecture and scenery; use `computeSdf: true` or `@aastack/geofield` (`compileGeoVolume()`) for smooth organic curves and wrapped surface UVs.
- Use `scaleVolumeAssetScale2x()` (or `compileBlueprint(spec, { paint, size })`) for multi-size prop variants so `voxelScale` stays uniform across every scaled prop (zero mixels).
- Keep actor volumes `<= 512 KB` GPU 3D texture memory (`<= 48x48x24`) and active dynamic entities `<= 64` on mobile; mark dense immobile scenery with `static: true`. Always validate assets with `lintVolumeAsset()` or `aastack_compile_blueprint`.

## 4. GamePilot, Deterministic Playtesting & Visual Exit Gate
- Write a deterministic headless `GamePilot` (`@aastack/kernel/pilot`, `runGamePilot()`) early (exercising movement, collision, scoring, and win/loss via `app.stepTicks()` + `app.checksum()` and `aastack_simulate_playtest`) instead of guessing whether mechanics work.
- Run `npm run typecheck`, `npm test`, and `npm run bench` before finishing.
- Always inspect visual quality through the live MCP viewport (`aastack_live_viewport`) and multi-angle captures (`aastack_live_capture_views` with `turntable` or `scene` presets) before finishing any scene or asset pass.
- Never leave broken links or em-dashes/en-dashes in code, comments, or documentation.

## 5. Google Gemini API Integration
- Whenever integrating Google Gemini API in AASprite tooling or agent scripts, always use `@google/genai` >= 3.8.0 Interactions API (`client.interactions.create`) with `gemini-4-hydrogen`, `gemini-4-neon`, or `gemini-4-carbon` via `@aastack/ai/gemini`.
- Never use deprecated models (`gemini-2.5-*`, `gemini-2.0-*`, `gemini-1.5-*`) or the deprecated `@google/generative-ai` SDK.
