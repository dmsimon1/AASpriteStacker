# AASpriteStacker Agent Guide

AI-first, zero-dependency, anti-aliased sprite-stacking and continuous 3D SDF game engine (`@aastack/*`) for WebGL2, 2.5D isometric, and 6-DOF worlds.

## 1. Commands First

Run these from the repo root before and after changes:

```bash
npm run typecheck   # Build-check all 10 workspaces + tsconfig.headless.json (zero-DOM gate)
npm test            # Full workspace build + demo bundles + Node test suite
npm run bench       # AASprite-Bench deterministic headless benchmark suite
npm run test:py     # Python 4-view soft visual-hull carver tests
npm run build:site  # Full static site + live demo bundles into site/dist
```

## 2. Architecture & Zero-Dep Headless Contract

- **Workspaces (`packages/*`):** `core`, `blueprint`, `geofield`, `kernel`, `devtools`, `create-aastack`, `bridge`, `ai`, `mcp`, `bench`.
- **Zero Runtime Dependencies:** Keep third-party runtime dependencies strictly `0` across all `@aastack/*` packages and game simulation modules.
- **Headless Purity (`tsconfig.headless.json`):** Simulation, physics, nav, animation, and asset compilers MUST remain 100% pure ES2022 with ZERO DOM or WebGL references (`window`, `document`, `HTMLCanvasElement`, `WebGL2RenderingContext`):
  - Pure headless imports: `@aastack/core/sim`, `@aastack/blueprint`, `@aastack/blueprint/canvas`, `@aastack/geofield`, `@aastack/kernel/{sim,scene,physics,anim,nav,pilot}`.
  - Browser-only modules (`AASpriteRenderer`, WebAudio, DOM input/UI, canvas entrypoints) stay isolated in browser bootstrap files.
- **Opt-In Tooling:** Keep `@aastack/devtools` (`F3` HUD/wireframe/scrubber) and `@aastack/bridge/client` strictly opt-in (dev mode or `?bridge=1`) so production builds ship zero debug bloat.

## 3. Rules & Traps (Read Before Coding)

- **Pivot Default Trap:**
  - `compileBlueprint()` defaults `pivot` to `[W/2, L/2, H/2]` (volume center).
  - `VoxelCanvas.build()` and `compileGeoVolume()` default `pivot` to `[W/2, L/2, 0]` (ground-anchored).
  - Always set `pivot` explicitly on grounded buildings, trees, vehicles, and props so they sit flush on `Y = 0` without floating or half-sinking.
- **Coordinate Contract:**
  - World space: right-handed Y-up (`+X` right, `+Y` up/altitude, `-Z` forward).
  - Voxel asset space: `[0..W, 0..L, 0..H]` (`+X` right, `+Y` forward/nose, `+Z` up/roof).
- **Micro-Voxel Craft (`@aastack/blueprint`):**
  - Import `VoxelCanvas`, `PALETTES` (`miniatureDaylight`, `hd2dFeudal`, `cyberHarbor`, `mediterraneanCoast`), and `scaleVolumeAssetScale2x` directly from `@aastack/blueprint` (or `@aastack/blueprint/canvas`).
  - Use `partSlice()` (automatic 2px rim/interior mask), `blockSlice()` (4-face 2px corner-safe walls), `recessedWindow()`, `texturedShell()`, `pitchedRoof()`, `chamferRect()`, `disc()`, and `stippledFoliageBlob()`. Never ship blocky 10x10 solid cubes or raw neon primary boxes.
  - Declarative `BlueprintSpec` supports per-op `noise` (`amp`, `seed`, `clump`), `edgeColor`/`edgeThickness`, `paintKey` + `spec.paints` multi-variant palettes, `spec.sizes`, and `spec.meta` (`sway`, `solid`, `blink`).
- **Zero-Mixel Scaling (`scaleVolumeAssetScale2x`):**
  - Generate multi-size prop variants with `scaleVolumeAssetScale2x(asset, factor)` or `compileBlueprint(spec, { paint, size })`.
  - It runs EPX/Scale2x per slice, propagates `emisU8`/`materialU8`, scales `pivot` and `sockets[k].pos` by `factor`, and keeps `voxelScale` UNCHANGED so every prop shares 100% uniform screen-space texel density.
- **Fast Crisp Architecture vs Continuous SDF:**
  - Use `computeSdf: false` (default in `VoxelCanvas.build()`) for crisp `voxel-dda` architecture and scenery (~5x faster asset baking).
  - Use `computeSdf: true` or `@aastack/geofield` (`compileGeoVolume()`) only when smooth continuous SDF curves or wrapped surface UVs are required.
- **Determinism (`DualRng`):**
  - Use `rng.sim` strictly for gameplay, spawning, physics, and AI (snapshotted and verified by `app.checksum()`).
  - Use `rng.fx` strictly for cosmetic particles, camera shake, and audio so FX never desync replays. Never call `Math.random()` inside simulation code.
- **Mobile & Dense Scenery Budgets:**
  - Keep actor volumes `<= 512 KB` GPU 3D texture memory (roughly `<= 48x48x24`) and active dynamic entities `<= 64` for 60 fps mobile budgets.
  - Mark dense immobile scenery (buildings, walls, trees, grass clumps, lanterns) with `static: true` so `StaticPointGridXZ` CSR spatial culling skips per-tick dynamic updates.
  - Validate compiled assets with `lintVolumeAsset()` (or `aastack_compile_blueprint`) to eliminate floating voxel islands, detached sockets, and VRAM spikes.
- **Gemini API Contract:**
  - Always use `@google/genai` >= 3.8.0 Interactions API (`client.interactions.create`) with `gemini-4-hydrogen`, `gemini-4-neon`, or `gemini-4-carbon` via `@aastack/ai/gemini`.
  - Never use deprecated models (`gemini-2.5-*`, `gemini-2.0-*`, `gemini-1.5-*`) or `@google/generative-ai`.

## 4. Mandatory GamePilot & Exit Gate

- **Write `GamePilot` Early:** Whenever creating or changing a game or playable example, write a deterministic headless `GamePilot` (`@aastack/kernel/pilot`, `runGamePilot()`) early to drive spawn, movement, collision, scoring, and win/loss via `app.stepTicks()` + `app.checksum()`. Never guess whether gameplay works.
- **Strict Exit Gate (ALL items required before finishing):**
  1. `npm run typecheck` passes with 0 errors (including `tsconfig.headless.json`).
  2. `npm test` and `npm run bench` pass with 0 regressions (plus `npm run test:py` for Python changes and `npm run build:site` for site/example changes).
  3. Visual verification completed via MCP live viewport (`aastack_live_viewport` / `aastack_live_capture_views` with `turntable` or `scene` presets) or `tests/webgl-smoke.mjs` for any visual, asset, or shader change.
  4. Hygiene verified: zero broken links, zero em-dashes or en-dashes (use `-` or `--` only), and zero stray debug artifacts.
