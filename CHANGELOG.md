# Changelog

All notable changes to **AASpriteStacker** (`@aastack/*`) are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html) starting at `0.1.0`.

## [0.4.0] - 2026-12-19

### Added
- **Living 34K-Tuft Worlds, 96B GPU TRS & Atmospheric Lighting (`@aastack/core`):**
  - **Compact 96-Byte GPU TRS Stream & Immutable Static Chunks:** Cut per-instance GPU payload from 212 B to 96 B (6 vertex attributes + vertex-shader quaternion-to-mat3 + vertex-shader frustum culling) and added immutable `STATIC_DRAW` static chunk VBOs (`static: true`) for 0 B/frame scenery streaming.
  - **2-Level `4x4x4` Occupancy Mip DDA, Volume Atlases & Bent Chord DDA:** Added `buildOccupancyMips3D()` empty-space skipping in `uAlbedoTex` mips 1-2, `packVolumeAtlas()` 3D atlas packing, `packAoIntoAlpha()` alpha-packed ambient occlusion, and Piecewise-Linear Chord bent DDA for smooth curving structures and foliage.
  - **1-Draw-Call GPU Foliage & Billboards (`GpuFoliagePass`, `GpuBillboardPass`):** Added `WindState` with up to 16 3D `verticalSpan` entity pushers (`FoliagePusher`), Early-Z cutout 32 B GPU tuft instancing (`FoliageFieldDef`) supporting 34,000+ waving and trodden grass/reed tufts in 1 draw call, plus `BillboardInstance` fireflies, rain streaks, slash arcs, and smoke sprites.
  - **Pass 0.5 Directional PCF Shadow Map & 255-Light `RGBA16UI` Tile Grid:** Added texel-snapped `DEPTH_COMPONENT16` 4-tap PCF shadow maps (`ShadowMapPass`, `computeSunLightViewProj`) and 16x16 screen-space tiled lighting (`TiledLightGrid`, up to 255 live point/spot lights, 8 per tile) shared across entities, foliage, and custom Pass-0 ground shaders.
  - **3-Mip Dual-Kawase Bloom, Focus Cutouts & Weather/SSR-Lite Post:** Added `BloomPyramid`, `FocusCutoutState` (art-pixel Bayer 4x4 dissolve + smooth translucency around player/target occluders), depth-discontinuity JFA outlines, and screen-space rain/water reflection accents.
  - **CSR Spatial Acceleration & Memory Lifecycle (`@aastack/core/spatial`):** Added `StaticPointGridXZ` and `CsrAabbGridXZ` flat CSR grids with exact DDA traversal, plus `releaseCpuVolume()` (preserving 1-bit occupancy `raycastEntities` parity while freeing CPU voxel buffers).
- **120 Hz Combat Kernel, Rotated OBBs & Gust-Synced Procedural Audio (`@aastack/kernel`, `@aastack/core/audio`, `@aastack/blueprint`):**
  - **Rotated `obb2d` Physics & Melee Helpers (`@aastack/kernel/physics`, `@aastack/kernel/combat`):** Added rotated 2D OBB colliders, `computeAssetFootprintCollider()`, CSR `querySector()`, `moveCircle2D()`, `pushOut()`, `separateCircles()`, `NavGrid.stampObb()`, `FixedLoop.freezeSim` hit-stop isolation, hit-stop-safe `InputManager` latching, 120 Hz `BakedPartCurve`, zero-GC `RigAnimator`, and `@aastack/kernel/combat` strike/parry/poise helpers.
  - **Pure Zero-DOM Procedural Weather Audio & Offline WAV (`@aastack/core/audio`):** Added `TptSvf` zero-delay-feedback filter, `WeatherSynth` (gust-synced wind/rain/rustle with Padé `[3/2]` saturation), modal impact/blade foley, `AudioEngine` world-wind synchronization, and stereo RIFF/WAVE offline export (`mixAudioLogToWav`).
  - **Micro-Voxel Craft, Zero-Mixel `Scale2x`, 2-Bone IK Baker & Headless PNG Turntable (`@aastack/blueprint`):** Added `VoxelCanvas` (`partSlice`, `blockSlice`, `recessedWindow`, `texturedShell`, `pitchedRoof`, `chamferRect`, `disc`, `stippledFoliageBlob`), curated `PALETTES`, EPX `scaleVolumeAssetScale2x()` & `registerSizedAssetVariants()` for uniform screen-space texel density, `@aastack/blueprint/rig` 2-bone IK articulated voxel baker & 8-dir sprites, and pure-ES2022 `renderVolumeTurntablePng()` (`@aastack/blueprint/preview`).
  - **Closed-Loop Agent QA (`@aastack/kernel/pilot`, `@aastack/mcp`, `@aastack/bench`, `create-aastack`):** Added deterministic `GamePilot` (`runGamePilot()`), MCP `previewPng` + 3,600-tick headless playtest + strict-CSP `Voxel Slices` viewport toggle, `AASprite-Bench` upgraded to **8/8 tasks** (adding `spatial-34k-cull` and `weather-audio-foley-wav`) plus `--compare` image-diff tooling, and `create-aastack` starter `tests/pilot.mjs` + `AGENTS.md`.
- **Flagship `v0.4.0` Showcase: *The Field* (`examples/the-field/` & `/field/`):**
  - Playable WebGL2 twilight samurai combat diorama ported from Baylel Games' MIT-licensed *Susuki: The Field* (`examples/the-field/LICENSE-baylel.txt`): **34,660** interactive trodden & wind-swept GPU Susuki/grass tufts, **59** micro-voxel & 2-bone IK assets (`0` lint warnings, `38.1 ms` CPU bake), 16 tiled stone lanterns, Zen raked-sand courtyard shrine, torii arch, crossing stream (`FIELD_GROUND_FS`), 120 Hz katana combat (slash/dash/Whirl/Gale/Parry/hit-stop), gust-synced procedural audio, live draggable **Retro 1x vs. 8x RGSS AA** split curtain, 360-degree orbit/tilt camera, and deterministic `GamePilot` + WAV CI tests.
- **Specialized Entity/Shadow Shader Variants & Non-Blocking Parallel Compilation (`@aastack/core`):**
  - Split the monolithic 54 KB uber-shader into `buildEntityObbFs("voxel" | "voxelBent" | "sdf")` and `buildShadowObbFs("voxel" | "voxelBent" | "sdf")` (keeping `ENTITY_OBB_FS` / `SHADOW_OBB_FS` backward compatible), reducing default voxel shader size by ~48.5%.
  - Added `KHR_parallel_shader_compile` probing, lazy compilation for `voxelBent`/`sdf`/shadow variants, pixel-exact `gl.SCISSOR_TEST` for mixed SDF-vs-voxel split comparisons, and public `async renderer.warmupShaders()`.

### Fixed
- **Windows ANGLE/D3D11 `linkProgram` ~35s Tab Freeze ([#21](https://github.com/dmsimon1/AASpriteStacker/issues/21), [#23](https://github.com/dmsimon1/AASpriteStacker/pull/23), thanks to [@piecarlos](https://github.com/piecarlos) for the detailed reproduction and profiling):**
  - Eliminated all implicit-gradient 3D `texture()` calls inside varying-exit raymarch loops (replaced with `textureLod(..., 0.0)` and `texelFetch`), including the `COMPOSITE_FS` SSR loop.
  - Eliminated all depth-3 nested loops (`8x6x160` bent DDA and `8x96x4` SDF bisection), switched RGSS outer loops to dynamic `s < spp` bounds so FXC never attempts static 8x unrolling while preserving full SIMD lockstep (also cutting steady-state SwiftShader frame time 36% vs `main`), moved `traceLocalShadow()` strictly post-loop (1x/pixel instead of up to 8x), and collapsed `shadeSmoothSdfHit` from 4 call sites to 1.
  - Removed all dynamic-indexed function-local `const` arrays (`r4`, `r8`, `bayer4`, `m2`, `m4`, `steps`) to prevent HLSL `dcl_indexableTemp` (`x[]`) stalls.
  - Deferred `getProgramParameter(LINK_STATUS)` out of `initGL()` so ANGLE compiles all startup shaders on background worker threads while JS initializes assets.
- **Foreground Foliage Outline Speckle (`@aastack/core`):** Added opaque Early-Z cutout in `GpuFoliagePass` and depth-gated exterior JFA outlines (`myD >= sdD - 0.04`) in `COMPOSITE_FS`, eliminating dark outline speckle over foreground grass blades while cutting Metal GPU frame time from `5.99 ms` to `4.62 ms`.
- **v0.3.0 Core & SaveSystem Hardening ([#18](https://github.com/dmsimon1/AASpriteStacker/pull/18)):** Resolved 10 `v0.3.0` core hotfixes including `SaveSystem` backup-first delete, NaN/validator guards, quarantine ring, debounced flushing, and `PhysicsWorld` CSR broadphase + analytical raycast + exponential drag.

## [0.3.0] - 2026-12-16

### Added
- **Production Game Engine Runtime (`@aastack/core` Subpaths, Zero Runtime Dependencies):**
  - **`@aastack/core/sim` (`createGameApp`):** Pure zero-DOM fixed-timestep accumulator (`1/60s` default, configurable `fixedDt` and `maxSubSteps`), deterministic `Mulberry32` PRNG (`app.rng`), `app.checksum()` state verification hash, typed `EventBus`, `EntityStore` (`tags`, `components`, `groups`), `TweenManager` + `Spring` + `Spring3` + `CameraRig`, `SceneRouter`, `Plugin` lifecycle, and `app.stepFixed(n)` headless execution (enforced by `tsconfig.headless.json`).
  - **`@aastack/core/input` (`InputManager`):** Semantic action bindings across keyboard, gamepad, pointer, and virtual touch stick with action buffering, coyote time, programmatic `injectAction()`, and deterministic `InputRecorder` / `InputReplayer`.
  - **`@aastack/core/audio` (`AudioEngine`):** Lazy WebAudio procedural synthesizer with category mixer (`sfx`, `music`, `ambient`, `ui`), spatial 3D distance and panning attenuation, Safari/iOS unlock handling, and headless `AudioSpy`.
  - **`@aastack/core/save` (`SaveSystem`):** Tiered `IndexedDB -> localStorage -> Memory` persistence (Safari private-mode safe), FNV-1a checksum integrity verification with automatic `:__bak` rotating backup recovery, sequential schema migrations, settings, high scores, binary replays, JSON export/import, and `pagehide` flush.
  - **`@aastack/core/viewport`, `@aastack/core/assets`, `@aastack/core/worker`, `@aastack/core/ui`:** DPR-aware `ResizeObserver` viewport controller with `visibilitychange` + `content-visibility` auto-pause, concurrent async `AssetPipeline` loader/cache, optional off-main-thread `SimWorker` protocol, and `OverlayRoot` + `projectWorldPoint()` world-to-screen HUD helpers.
- **Headless Physics, Sprite Un-Stacking & Navigation Kernel (`@aastack/kernel`):**
  - Pure zero-DOM ES2022 package (`@aastack/kernel`, `@aastack/kernel/physics`, `@aastack/kernel/nav`).
  - **`PhysicsWorld`:** Spatial-hash broadphase, AABB / OBB / Sphere / Capsule colliders, swept Continuous Collision Detection (`sweepShape`), stair and curb `moveAndSlide()` step-up, `raycast()`, `overlapSphere()`, trigger volumes, and GPU-synchronized `ForceField` (rotor downwash, wind gusts, radial shockwaves).
  - **1-Draw-Call Center-of-Mass Thin-Sheet Sprite Un-Stacking (`unstackEntity`):** Slices any `VolumeAsset` into `8..24` rigid thin-sheet slabs rendered via GPU `sliceClip` (`[zMin, zMax]`), with exact Center-of-Mass vertical grounding (`sliceComOffsetY`, `maxSlabErrorY = 0`) so tumbling slabs rest flush on the street and pile naturally.
  - **Navigation & AI Steering (`@aastack/kernel/nav`):** `NavGrid` with `bakeFromPhysics()`, zero-GC typed-array binary-heap A* (`findPath`) + supercover DDA line-of-sight smoothing (`smoothPath`, `hasLineOfSight`), O(1)-lookup Dijkstra `FlowField` for crowds, steering and flocking behaviors (`seek`, `flee`, `arrive`, `wander`, `separate`, `align`, `cohere`, `avoidObstacles`), and serializable `StateMachine` & `BehaviorTree`.
- **Renderer Upgrades (`@aastack/core`):**
  - Added 5th `RenderStyle`: **`"miniature-daylight"`** (`uStyle = 4`) tuned for sunlit miniature diorama clarity, crisp dark ink outlines, vibrant masonry/foliage contrast, and soft contact shadows.
  - Added `aSliceBend` vertex attribute (location `15`) for zero-extra-draw-call GPU foliage and structure bending under `ForceField` downwash and wind.
  - Upgraded scene depth attachment to explicit `DEPTH_COMPONENT24` and added extensible `renderer.registerWorldPass()` and `renderer.registerPostPass()` hooks.
- **Opt-In Runtime DevTools (`@aastack/devtools`):**
  - `0 KB` overhead in production unless mounted. Includes `F3` `ProfilerHud`, single-draw-call WebGL2 `gl.LINES` 3D Wireframe `WorldPass` (colliders, triggers, force fields, nav paths), 10-second circular binary `TimeScrubber`, and native `<dialog>` `CrashOverlay` with 1-click Copy AI Debug Bundle (`buildAiDebugBundle()`).
- **Zero-Dep Project Scaffolder & 1-Click Browser Eject (`create-aastack`):**
  - CLI (`npm create aastack@latest <name>`) generating standalone Vite + TypeScript projects across 4 templates (`unstack-arcade`, `isometric-rpg`, `flight-6dof`, `blank`) with pre-wired `@aastack/devtools` and `.mcp.json`.
  - Pure browser-safe `ejectSceneToProjectFiles()` (`create-aastack/templates`) for 1-click ejection from web studios.
- **Frontier Multi-Provider AI Codecs (`@aastack/ai` & `@aastack/bridge`):**
  - Zero-dependency `@aastack/ai` package with unified `createAgentDriver()` multi-turn loop and provider-native codecs:
    - `@aastack/ai/gemini`: Google Gemini Interactions API (`POST /v1/interactions`, `@google/genai >= 3.8.0` wire protocol) targeting Gemini 4 (`gemini-4-hydrogen` default, `gemini-4-neon`, `gemini-4-carbon`, `gemini-3.5-flash-lite`) with `previous_interaction_id` chaining and multimodal `function_result` PNG blocks.
    - `@aastack/ai/openai`: OpenAI Responses API with recursive `strict: true` schemas (`additionalProperties: false`) and `previous_response_id` chaining.
    - `@aastack/ai/anthropic`: Anthropic Messages API with `cache_control: { type: "ephemeral" }` caching and native `tool_result` image blocks.
    - `@aastack/ai/ollama`: Local Ollama, vLLM, and llama.cpp OpenAI-compatible runtime with compact token-budget schemas and `vision: false` default paired with `@aastack/ai/radar` (`renderAsciiRadar()`).
  - Added `compileStrictSchema()`, `toGeminiInteractionsTools()`, `toOpenAIResponsesTools()`, and `toAnthropicCachedTools()` in `@aastack/bridge/schemas`.
- **MCP v0.3, `aastackd` Daemon, SEP-1865 Live Viewport App & Google Antigravity Plugin (`@aastack/mcp`, `plugins/antigravity-aasprite/`):**
  - Added loopback-only Streamable HTTP daemon (`aastackd`) exposing `/health`, `/mcp`, and `/proxy/ollama/*` with strict loopback `Origin` `403` enforcement.
  - Added MCP `resources/list` + `resources/read`, `aastack_simulate_playtest` deterministic headless verifier, `aastack_scaffold_project`, and the interactive SEP-1865 **AASprite Live Viewport** MCP App (`aastack_live_viewport`, `ui://aastack/viewport.html`, `text/html;profile=mcp-app`, zero external URLs, strict CSP compliant).
  - Shipped official publishable Google Antigravity plugin bundle in `plugins/antigravity-aasprite/` (`plugin.json`, `mcp_config.json`, `assets/logo.svg`, `rules/AGENTS.md`, `skills/aasprite-game-dev/SKILL.md`, `README.md`).
- **Headless Benchmark Suite (`@aastack/bench` / `AASprite-Bench`):**
  - 6 deterministic Stage-1 benchmarks (`microvoxel-sculpt-lint`, `physics-ccd-stepup`, `sprite-unstack-com`, `crowd-flowfield-nav`, `deterministic-replay-save`, `scaffold-and-tool-dispatch`) running via `npm run bench` (`100/100` score, `50/50` assertions, `~2,657x` realtime speedup, deterministic `suiteChecksum`).
- **Tokyo Un-Stacking Micro-Voxel City Showcase (`examples/unstack-city/` & `/unstack/`):**
  - Interactive sunlit Japanese city diorama rendered in `miniature-daylight` style with 27 bespoke micro-voxel assets (up to `52x44x92`), procedural `CITY_GROUND_FS` asphalt/crosswalk/tactile-paving/canal shader, exact `circleVsObb` collision solver, chassis wall-sliding, armored blade recoil + sparks + building structural shudder + `"NEED LvX"` callouts, 35ms micro hit-stop, chain-reaction knock-ons, rubble plowing, reactive braking/honking traffic, 8-to-24 slice thin-sheet building un-stacking, and Rescue Helicopter GPU `ForceField` foliage downwash.

### Fixed
- **MCP Workspace Root & Bundled Spec (`@aastack/mcp`):** Updated `resolveWorkspaceRoot()` to prefer `AASTACK_WORKSPACE_ROOT || process.cwd()` and read the bundled `dist/llms-full.txt` so `npx @aastack/mcp` works outside a monorepo checkout.
- **Center-of-Mass Thin-Sheet Slab Grounding (`@aastack/kernel/physics`):** Backported `sliceComOffsetY` into `unstackEntity()` and `PhysicsWorld.step()` so un-stacked `sliceClip` slabs align cleanly with their physical box centers (`maxSlabErrorY = 0`).
- **Canonical Lowercase Docs Path:** Consolidated `docs/ai-integration.md` to lowercase so Linux CI and static site generation match macOS identically.

## [0.2.0] - 2026-12-09

### Added
- **New `@aastack/geofield` Procedural Continuous-SDF Package:**
  - Zero-dependency TypeScript package implementing Blender Geometry Nodes-inspired functional fields (`fbm3`, `ridge3`, `voronoi3`, `vnoise3`, `hash31`), exact continuous 3D SDF primitives (`sdRoundBox`, `sdCylinderX/Y/Z`, `sdCappedConeZ`, `sdEllipsoid`, `sdTorus`, `sdCapsule`, `sdPitchedRoofY`, `sdArchY`, `sdLatheZ`, `sdSplineLoft` via `sampleCatmullRomSpline`), allocation-free CSG operators (`GeoFieldState.union`, `smoothUnion`, `subtract`, `paint`, `setUv`, `opSmoothMinD`, `opSmoothSubtract`, `opOnion`, `opPolarFold`), slope-filtered surface scattering (`scatterOnSdf`), and deterministic `SimulationZone`.
  - **`4x4x4` Coarse-to-Fine Narrow-Band SDF Compiler (`compileGeoVolume`):** Evaluates exact continuous SDF, color, emissive, material, and wrapped UV phase across the `|d| <= 2.2` surface band while filling deep empty air and deep uniform interiors via conservative trilinear interpolation, cutting CPU bake times by ~3x with bit-identical surface parity and lazy `uvPhaseU8` allocation.
- **Unquantized `R16F` Continuous SDF, `RG8` Materials & Periodic Wrapped Surface UVs (`@aastack/core`):**
  - Added `float32ToFloat16Array()` IEEE-754 half-float encoder and `R16F` 3D SDF texture uploads (`hasExactSdf`) with hardware trilinear filtering and 4-step bisection refinement.
  - Added `RGBA8` seam-free periodic wrapped surface UV volume support (`uvPhaseU8` / `uUvTex` on `TEXTURE4`) storing `[cos(2*pi*u), sin(2*pi*u), cos(2*pi*v), sin(2*pi*v)]` for seamless 360-degree cylindrical masonry, radiating conical barrel roof tiles, and radial bridge arch voussoirs, paired with UV-phase-gradient tangent alignment, `texelFetch` chart-seam fallback, and distance-bandlimited mortar anti-aliasing.
  - Added per-voxel material classes (`MATERIAL_ID`: matte, stone, wood, foliage, terracotta, metal, glass, bioFluid in `uEmisTex.g`), anti-oversmoothing curvature pass (`e = 0.085`), 5-tap multi-scale SDF AO, 24-step analytical soft penumbra SDF shadows, and `packHorizontalSliceStrip()` 2D horizontal sprite-stack export parity.
- **Unified Real-Time 3D Point & Spot Lights Across Pass-0 & Pass-1 (`@aastack/core`):**
  - Up to 16 live 3D point and directional spot lights (`lighting.pointLights`) packed once per frame and uploaded to both Pass-1 entity shaders (continuous SDF and voxel-DDA) and Pass-0 custom ground/water shaders when declared, driving live underwater spotlight cones, coral glows, and bridge lantern water shimmer from one source of truth.
- **Amortized 1x SDF Shading & Lazy `normAo` VRAM Optimization (`@aastack/core`):**
  - Decoupled continuous SDF geometry coverage (`intersectSmoothSdfRay`) from lighting/relief (`shadeSmoothSdfHit`) with 1-ray empty-OBB rejection, 4-tap tangent-plane interior surface validation, exact RGSS sub-pixel silhouette coverage, and 2x self-occlusion depth-split blending, reducing Ultra 8x Metal GPU frame time from `~40-48 ms` to `3.4-6.5 ms` (7x-11.7x faster).
  - Lazy `uNormalTex` GPU upload for `hasExactSdf` assets cuts smooth-SDF VRAM by ~26% while still uploading normals on demand for `voxel-dda` split comparisons.
- **AA-GeoField Dual-World Showcase (`examples/geofield-showcase/`):**
  - Two interactive procedural worlds (*Sunken Bioluminescent Roman Rotunda & Volcanic Sea Cave* with articulated Brass Bathysphere + live underwater spotlight, and *Mediterranean Cliffside Arch, Curved Stone Viaduct & Lookout Tower* with socket-driven bridge lanterns), live A/B split curtain against classic blocky voxel cubes, 1-draw-call 46-slice Exploded View, 2D `slices.png` export, lazy per-world asset loading, and a bounded LRU parametric cache.
- **Note on Terrain Generator:** Procedural multifractal terrain generation is intentionally deferred from `v0.2.0` and slated for a dedicated future release with pre-baked hydraulic and thermal erosion heightfields.

### Fixed
- **IEEE-754 Float16 Mantissa Carry & Overflow (`@aastack/core`):** Replaced bitwise OR with round-to-nearest-even addition and finite `0x7bff` (`65504`) clamping in `float32ToFloat16Array()`, fixing `1.9999 -> 1.0` exponent carry corruption and `65520 -> +Infinity` NaN leakage in `gl.LINEAR` 3D SDF textures.
- **Narrow-Band Color Seam Preservation (`@aastack/core`):** Added `skipEdgeDilation` on `CreateVolumeAssetOptions` so `compileGeoVolume` exterior narrow-band colors are not overwritten by 6-neighbor RGB dilation across material boundaries.
- **Matte Material Specular Gating (`@aastack/core`):** Gated both sun and point-light specular strictly to genuine metals and glass (`specMask`), eliminating plastic Phong gloss on matte stone, brick, roof tiles, timber, and foliage.
- **Continuous Radial Bloom (`@aastack/core`):** Replaced the sparse `rStep * 2.0` bloom pre-probe in `COMPOSITE_FS` with a continuous radial Gaussian kernel, eliminating detached 4-dot cross artifacts around small glowing fireflies and beacons.
- **WebGL2 Context-Restore Cleanup (`@aastack/core`):** Nulled all stale FBO attachments and dummy 3D texture handles in `onContextRestoredBound` so context recovery never calls `gl.delete*` on handles from a lost context.
- **SDF & UV Edge Defects (`@aastack/geofield` & Showcase):** Clamped `sdArchY` cylinder base against `z = 0` for low piers (`pierH < halfW`), replaced the arch spring-line branch with a C0-continuous clamped SDF, fixed bridge roadway flagstone UVs, and switched terracotta barrel-tile color variation to tile-center coherent hashing.

## [0.1.0] — 2026-11-21

### Added
- **WebGL2 Hardware-Instanced OBB Batching & Tree-Shakeable Terrain (`@aastack/core`):**
  - Upgraded `ENTITY_OBB_VS` / `ENTITY_OBB_FS` and `AASpriteRenderer` to WebGL2 `drawElementsInstanced` (15 vertex attributes, 12 `flat` varyings, 212-byte dynamic instance buffer) with configurable `instanceBatching: "auto" | "aggressive" | "off"` — rendering 64+ animated same-asset sprite stacks in **1 single OBB draw call**.
  - Added live **`64× Instanced`** toggle to `/iso/` (`examples/minimal-2d/`).
  - Extracted the procedural ocean & island raymarcher into a tree-shakeable subpath export (`@aastack/core/terrain` → `TERRAIN_FS`), keeping the 2D/isometric/studio core at `23.9 KB` gzipped (`STUDIO_BG_FS` handles studio backdrops cleanly).
- **Multi-Model MagicaVoxel `.vox` Scene Graphs & Multi-Frame Sprite-Stack Animation (`@aastack/core` & Browser Studio):**
  - Upgraded `parseVox()` (and Studio `viewer.html`) to traverse full MagicaVoxel `nTRN` / `nGRP` / `nSHP` scene graphs (`_t` translation, `_r` bit-packed orthogonal rotation matrix, `_hidden` skipping, plus optional `modelIndex`).
  - Added `SpriteStackAnimator`, `createSpriteStackClip()`, `loadAnimatedStripGridPixels()`, and `loadAnimatedStripGridUrl()` for zero-GC frame-by-frame animated sprite stacks (`loop` & `pingPong`).
- **Ready-to-Open Godot 4 Sample Project & Unity URP UPM Git Package (`shaders/`):**
  - Upgraded `shaders/godot4/` into an open-and-press-F5 Godot 4.3 project (`project.godot`, `main.tscn`, `aa_sprite_stack.gd`, `car_slices.png`, `cottage_slices.png`, live `1×/2×/4×/8×` RGSS toggle).
  - Upgraded `shaders/unity-urp/` into a 1-click Unity Package Manager Git package (`com.aastack.spritestack`, `?path=/shaders/unity-urp`, `MaterialPropertyBlock` controller `AASpriteStackController.cs`, and importable Car/Cottage demo samples).
- **Headless WebGL2 Shader Smoke Test in CI (`tests/webgl-smoke.mjs`):**
  - Automated Playwright + Chromium SwiftShader CI job compiling and rendering `/`, `/iso/` (including verifying `64` visible cars in `<= 8` draw calls), `/play/`, and `/studio/` with zero WebGL/console errors.
- **First-Class 2.5D Isometric & Oblique Projection System (`@aastack/core`):**
  - Added `createIsometricCamera({ preset: "dimetric-2to1" | "isometric" | "oblique-stack" | "topdown-3quarter", pixelsPerUnit?, viewportHeightCss?, obliqueSkew? })`, `mat4ObliqueOrtho()`, `CameraMode: "oblique"`, `projectWorldToScreen()`, and `unprojectScreenToGround()` ground picking.
  - Upgraded `examples/minimal-2d/` (and published live at `/iso/`) into an interactive 2.5D Isometric & Oblique Transparent Overlay sandbox synchronized with a real Canvas2D tilemap and click-to-tile picking.
- **Low-Level GPU & Zero-GC Performance Pass (`@aastack/core`):**
  - Exact homogeneous column-step RGSS ray setup (`16 -> 2` `mat4*vec4` per pixel at `8×` RGSS, bit-identical).
  - Same-voxel sample shading cache + mathematically exact back-face self-shadow early-out (`ndotl <= -0.28`).
  - 6-plane Gribb-Hartmann frustum sphere culling (`extractFrustumPlanes` / `sphereInFrustum`), parallel-projection signed depth sorting, lazy `TERRAIN_FS` shader compilation, lazy `uSdfTex` GPU upload, `renderer.evictAsset()`, `renderer.dispose()`, `webglcontextlost` recovery, `computeSdf?: boolean`, and zero-GC scratch matrices/pools.
- **True Drop-In WebGL2 Ergonomics (`@aastack/core`):**
  - Premultiplied transparent overlay mode (`background: "transparent" | "studio" | "solid" | "terrain"` + `backgroundColor` + runtime `renderer.setBackground()`) for layering anti-aliased sprite stacks over existing 2D canvases/tilemaps with zero dark halos.
  - One-line browser asset loaders: `loadSliceStripUrl()`, `loadSliceStripFromImage()`, and `loadVoxUrl()`.
  - Live runtime AA quality softswitch (`renderer.setQuality("eco" | "balanced" | "ultra", world)`) toggling `2×` / `4×` / `8×` RGSS, DPR (`1.25×` / `1.5×` / `2.0×`), and half-res vs. full-res JFA outlines on the fly.
  - Hardware WebGL2 GPU frame timer (`EXT_disjoint_timer_query_webgl2` → `EngineTelemetry.gpuMs`) and 60 fps frame pacing for cool thermal efficiency.
  - Genre-agnostic engine decoupling: explicit `EntityState.normalSmoothness` and `EntityState.aaPriority` (removing implicit outline-to-cloud coupling), nested partial `SceneWorld` constructor merging, and `VirtualStickState` alias.
- **Minimal 2.5D Transparent-Overlay Starter (`examples/minimal-2d/`):** ~45-line TypeScript example showing an orthographic AA sprite stack layered cleanly over an existing 2D tilemap.
- **MagicaVoxel `.vox` Drag-and-Drop & Auto Camera Reset in Studio (`skills/aa-sprite-stacking/scripts/viewer.html`):** Load any `.vox` binary or horizontal `slices.png` strip directly via file picker or drag-and-drop, inspect live with the 4× loupe, export 16-dir AA sheets, and automatically reset camera framing on model or view switches.
- **Standalone Engine Reference Shaders (`shaders/godot4/` & `shaders/unity-urp/`):** Copy-paste `aa_sprite_stack.gdshader` and `AASpriteStack.shader` reference ports of single-quad 4× RGSS 3D Voxel DDA.
- **Publish-Ready Package Manifests & Expanded CI:** Added npm publishing metadata across all 4 workspaces (`@aastack/{core,blueprint,bridge,mcp}`), `createCottageBlueprint()` preset, `aasprite.com` static website (`site/` + `/primer/` visual sprite-stacking primer), and tarball verification (`npm pack --dry-run`) in `.github/workflows/ci.yml`.
- **Isomorphic LLM Bridge Package (`@aastack/bridge`):** Zero-dependency Draft 2020-12 JSON Schemas, vendor-neutral tool adapters (MCP, OpenAI, Anthropic, Gemini), 3D 6-connected-component geometric & socket linter, in-process `executeEngineTool()` dispatcher, and lazy-loaded browser `connectDevBridge()` client with single-frame & 2×2 labeled PNG contact sheet rendering.
- **Live Localhost WebSocket Relay (`@aastack/mcp`):** Embedded zero-dep RFC 6455 loopback relay (`ws://127.0.0.1:8787`) with automatic multi-agent leader/follower port sharing, strict local `Origin` allowlist, native MCP `image/png` capture responses, and workspace-confined `aastack_save_blueprint` / `aastack_export_scene` tools (18 MCP tools total).
- **Live Co-Editing UX (`examples/flight-6dof`):** Opt-in `?bridge=1` / IR toggle lazy-loading the dev bridge chunk (`30.7 KB` gz initial load; `0` bridge bytes when off) plus subtle `"Agent Live"` status pill with 1-click `Undo`.
- **`SceneWorld.getSocketWorldDir()` (`@aastack/core`):** Returns normalized world-space direction for named semantic sockets.
- **Live `RenderStyle` Softswitch (`@aastack/core`):** First-class `SceneDocument.style` (`"arcade-8bit" | "hd-2d" | "smooth-toy" | "retro-raw"`, defaulting to `"arcade-8bit"`), switchable atomically via `world.applyPatch` or live UI (`M` key in demo).
- **8/16-Bit Arcade Shader Profile:** Derivative-width (`fwidth`) crisp contour bands (`aaBand`), vivid cobalt/azure/turquoise ocean with razor-thin shoreline surf foam, jittered clustered 8-bit highland trees, multi-lobe royal-indigo cloud shadows, cohesive billowing cloud normals, and subtle arcade vibrance/contrast punch.
- **Flagship Demo Upgrades (`examples/flight-6dof`):**
  - Live `Style` softswitch button (`8-Bit AA` / `HD-2D` / `Smooth Toy` / `Retro 1×`) integrated with the live A/B split curtain.
  - Multi-layer fiery dual afterburner thruster plumes (orange-red outer ribbon + white-gold core) active at cruise and roaring on boost.
  - Style-aware chunky 16-bit Cockpit HUD with dynamic compass tape, rolling pitch ladder, beveled metallic console with rivets, `27×27` rotating green CRT island radar minimap with sweep & sky-gate blips, 4 live analog dials (`SPD`, `ALT`, `THR`, `BNK`), artificial horizon ball, tilting physical flight yoke, toggle switches, `AB BOOST` lamp, and top-down pixel-art fighter jet MFD with segmented bar gauges.
- **Complete Engine Documentation Suite:** Flagship `README.md`, `docs/architecture.md`, `docs/getting-started.md`, `docs/api-reference.md`, `docs/flight-demo.md`, `docs/ai-integration.md`, package READMEs, `ROADMAP.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, and GitHub issue/PR templates.

### Fixed
- **Coastline Ray-Step Parity (`TERRAIN_FS` & `sampleTerrainHeight`):** Prevented low terrace band `0` from collapsing coastal beaches to `0.0` height and added exact water-plane heightfield check + 4-step bisection to eliminate grazing-angle ray skipping across thin shorelines.
- **Cloud Dome Shading:** Smooth SDF normal blending (`0.78`) on soft non-outlined volumetric clouds removes checkerboard staircase artifacts while keeping crisp faceted planes (`0.24`) on hard-surface outlined actors.

### Initial Foundation (`0.1.0-alpha`)
- **`@aastack/core`:** Zero-dependency WebGL2 ES 3.00 6-DOF & 2.5D anti-aliased sprite-stacking renderer (Amanatides–Woo 3D Voxel DDA, 3D SDF sphere tracing, `1×/4×/8×` RGSS, 16-bit packed `RGBA8` 4-pass JFA outlines, emissive bloom, depth-tested 3D ribbons, adaptive DPR/DRS mobile governor), `O(N)` 3-pass 3D EDT + RGB edge dilation, MagicaVoxel `.vox` binary parser, `slices.png` strip loader, patchable `SceneIR` with undo/redo, deterministic clock + `snapshot`/`restore`, semantic sockets, 1:1 CPU/GPU heightfield & 3D voxel raycast, and multi-touch mobile virtual thumbstick controller.
- **`@aastack/blueprint`:** Declarative JSON/TS Voxel + 3D SDF CSG compiler (`box`, `sphere`, `ellipsoid`, `capsule`, `wedge`, `torus`, `paint`, `subtract`, `mirrorX`, `emissive`, `sockets`) plus `FighterJet`, 3 `Cloud` variants, and hollow `SkyGate` presets.
- **`@aastack/mcp`:** Zero-dependency stdio JSON-RPC 2.0 MCP server (`aastack_compile_blueprint`, `aastack_inspect_vox`, `aastack_carve_4view`, `aastack_validate_scene_ir`, `aastack_get_sdk_spec`).
- **4-View Carving Pipeline & Look-Dev Studio (`skills/aa-sprite-stacking/`):** Soft visual-hull + 3D SDF Python carver (`aa_views_to_slices.py`), browser Look-Dev Studio (`viewer.html`), and Godot 4 / Unity URP shaders (`references/engines.md`).
- **Automated Verification:** Node test suite (`tests/core.test.mjs`), Python test suite (`tests/test_aa_stacker.py`), and GitHub Actions CI.
