# AASpriteStacker Engine Rules (v0.3.0)

Always apply these rules when building, sculpting, testing, or debugging games with `@aastack/*`.

## 1. Zero Dependencies & Pure Headless Simulation
- Keep runtime dependencies strictly zero across `@aastack/*` packages and game simulation modules.
- Put all deterministic gameplay, physics, navigation, and animation state inside pure ES2022 modules importing only `@aastack/core/sim` and `@aastack/kernel` subpaths (`@aastack/kernel/sim`, `@aastack/kernel/scene`, `@aastack/kernel/physics`, `@aastack/kernel/anim`, `@aastack/kernel/nav`).
- Never reference `window`, `document`, `HTMLCanvasElement`, or `WebGL2RenderingContext` inside simulation code so the exact same fixed-timestep loop runs identically in headless Node.js tests (`app.stepTicks()`, `app.checksum()`) and WebGL2 browsers.
- Keep `@aastack/devtools` and `@aastack/bridge/client` strictly opt-in (dev mode or `?bridge=1`) so production bundles ship zero debug bloat.

## 2. Coordinate Conventions
- **World Space:** Right-handed Y-up (`+X` right, `+Y` up/altitude, `-Z` forward).
- **Voxel Asset Space:** `[0..W, 0..L, 0..H]` (`+X` right, `+Y` nose/forward, `+Z` up/roof). Grounded props and buildings should place `pivot` at `[W * 0.5, L * 0.5, 0]`.

## 3. Micro-Voxel Craft Over Blocky Cubes
- Sculpt detailed micro-voxel architecture, vehicles, characters, and props using `@aastack/blueprint` (`sliceGrid` ASCII Z-layers combined with CSG ops) or a `VoxelCanvas` helper passed to `createVolumeAsset({ ..., computeSdf: false })` for fast, crisp `voxel-dda` silhouettes.
- Use recessed windows with frames/mullions, rooftop units, eaves, stepped trim, subtle per-voxel tonal noise, and cohesive `miniature-daylight` or `hd-2d` color palettes. Never ship blocky 10x10 solid cubes or raw neon primary boxes.
- Use `@aastack/geofield` (`compileGeoVolume`) when smooth organic curves, wrapped surface UVs, or exact continuous SDF materials are needed.
- Always validate blueprints with `aastack_compile_blueprint` or `lintVolumeAsset()` to eliminate floating voxel islands, detached sockets, and mobile VRAM spikes.

## 4. Deterministic Playtesting & Visual Verification
- Always verify gameplay mechanics deterministically via `aastack_simulate_playtest` (and deterministic `app.checksum()` replay tests or `AASprite-Bench`) instead of guessing whether controls, physics, or win/loss states work.
- Always inspect visual quality through the live MCP viewport (`aastack_live_viewport`) and multi-angle captures (`aastack_live_capture_views` with `turntable` or `scene` presets) before finishing a scene or asset pass.

## 5. Google Gemini API Integration
- Whenever integrating Google Gemini API in AASprite tooling or agent scripts, always use `@google/genai` >= 3.8.0 Interactions API (`client.interactions.create`) with `gemini-4-hydrogen`, `gemini-4-neon`, or `gemini-4-carbon` via `@aastack/ai/gemini`.
- Never use deprecated models (`gemini-2.5-*`, `gemini-2.0-*`, `gemini-1.5-*`) or the deprecated `@google/generative-ai` SDK.
