# AASpriteStacker Roadmap

This document tracks completed milestones through **`v0.3.0`** and the upcoming **`v0.4.0`** roadmap.

---

## Milestone 1: Core Engine & Look-Dev Foundation (`v0.1.0`, Completed)

- [x] Zero-dependency WebGL2 ES 3.00 6-DOF & 2.5D AA renderer (`@aastack/core`) with hardware-instanced OBB batching (`64x` entities in 1 draw call)
- [x] Amanatides-Woo 3D Voxel DDA + Continuous 3D SDF Sphere Tracing + `1x/2x/4x/8x` RGSS + runtime `setQuality("eco" | "balanced" | "ultra")`
- [x] 16-bit packed `RGBA8` 4-pass JFA outlines (zero float-FBO extensions; mobile-safe) and premultiplied transparent overlay mode
- [x] First-class 2.5D isometric, dimetric, oblique, and 3/4 cameras (`createIsometricCamera`) + screen-to-ground picking
- [x] Declarative Voxel + 3D SDF Blueprint CSG compiler (`@aastack/blueprint`), multi-model MagicaVoxel `.vox` scene graphs, `slices.png` strips, and multi-frame `SpriteStackAnimator`
- [x] Python 4-view soft visual-hull + 3D SDF carver + zero-install Browser Look-Dev Studio (`viewer.html`)
- [x] Ready-to-open Godot 4.3 project (`shaders/godot4/`) and Unity URP UPM Git package (`shaders/unity-urp/`)
- [x] Flagship `SkyStack` 6-DOF Flight Demo (`/play/`), 2.5D Isometric Sandbox (`/iso/`), Airwolf Midnight City (`/heli/`), Main Street Christmas (`/xmas/`), and Normandy 1944 Deferred AA (`/normandy/`)
- [x] Hosted `aasprite.com` static showcase, documentation hub, and automated CI (`typecheck`, Node tests, Python tests, headless WebGL2 smoke tests)

---

## Milestone 2: AA-GeoField Continuous SDF & Wrapped UVs (`v0.2.0`, Completed)

- [x] Zero-dependency `@aastack/geofield` procedural continuous-SDF engine inspired by Blender Geometry Nodes (`fbm3`, `ridge3`, `voronoi3`, exact continuous 3D primitives, allocation-free CSG, slope-filtered scattering, `SimulationZone`)
- [x] `4x4x4` coarse-to-fine narrow-band SDF compiler (`compileGeoVolume`) with ~3x faster CPU baking and `packHorizontalSliceStrip()` 2D export parity
- [x] Unquantized IEEE-754 `R16F` 3D SDF textures, `RG8` material classes (`MATERIAL_ID`), and `RGBA8` seam-free periodic wrapped surface UVs (`uvPhaseU8`)
- [x] Amortized 1x SDF shading (7x-11.7x faster Ultra 8x Metal GPU frame times: `3.4-6.5 ms`) and lazy `uNormalTex` VRAM savings (~26%)
- [x] Unified real-time 3D point & spot lights (`lighting.pointLights`) shared across Pass-0 and Pass-1
- [x] Dual-world AA-GeoField showcase (`examples/geofield-showcase/` & `/geofield/`)

---

## Milestone 3: AI-Native Production Game Engine (`v0.3.0`, Completed)

- [x] **Production Game Runtime (`@aastack/core`):** Fixed-timestep `createGameApp()` (`@aastack/core/sim`), `InputManager` + replays (`@aastack/core/input`), WebAudio synth + spatial audio (`@aastack/core/audio`), `SaveSystem` with checksums & rotating backups (`@aastack/core/save`), `Viewport`, `AssetPipeline`, `SimWorker`, `OverlayRoot`, `miniature-daylight` style, `aSliceBend` foliage bend, `DEPTH_COMPONENT24`, and `registerWorldPass`/`registerPostPass`
- [x] **Headless Physics, Sprite Un-Stacking & Nav Kernel (`@aastack/kernel`):** Pure zero-DOM `PhysicsWorld` (swept CCD, `moveAndSlide`, triggers, GPU `ForceField`), 1-draw-call Center-of-Mass thin-sheet `unstackEntity()` (`maxSlabErrorY = 0`), `NavGrid` + zero-GC binary-heap A* + supercover DDA smoothing, `FlowField`, steering/flocking, `StateMachine`, and `BehaviorTree`
- [x] **Opt-In Runtime DevTools (`@aastack/devtools`):** `0 KB` in prod; `F3` `ProfilerHud`, single-draw-call WebGL2 `gl.LINES` 3D Wireframe `WorldPass`, 10s binary `TimeScrubber`, and `<dialog>` `CrashOverlay` with Copy AI Debug Bundle
- [x] **Zero-Dep Project Scaffolder & 1-Click Eject (`create-aastack`):** Vite + TypeScript CLI across 4 templates (`unstack-arcade`, `isometric-rpg`, `flight-6dof`, `blank`) + pure browser `ejectSceneToProjectFiles()`
- [x] **Frontier Multi-Provider AI Codecs (`@aastack/ai` & `@aastack/bridge`):** Zero-dep codecs for Google Gemini 4 Interactions API (`@aastack/ai/gemini`), OpenAI Responses strict (`@aastack/ai/openai`), Anthropic cached Messages (`@aastack/ai/anthropic`), and Ollama / vLLM / llama.cpp + ASCII spatial radar (`@aastack/ai/ollama`, `@aastack/ai/radar`), plus `compileStrictSchema()`
- [x] **MCP v0.3, `aastackd`, SEP-1865 Live Viewport App & Google Antigravity Plugin:** Loopback-only Streamable HTTP daemon (`/health`, `/mcp`, `/proxy/ollama/*`), `aastack_simulate_playtest`, `aastack_scaffold_project`, `aastack_live_viewport` (`ui://aastack/viewport.html`), and official `plugins/antigravity-aasprite/` bundle
- [x] **Deterministic Eval Suite (`@aastack/bench` / `AASprite-Bench`):** 6 Stage-1 headless benchmarks running at ~2,657x realtime (`100/100` score, `50/50` assertions)
- [x] **Flagship Showcase (`examples/unstack-city/` & `/unstack/`):** Playable micro-voxel Japanese city with 27 high-res assets, OBB collision recoil/sparks/shudder, reactive braking traffic, Center-of-Mass thin-sheet un-stacking, and Rescue Helicopter GPU downwash

---

## Milestone 4: Multi-Target Commercial Exporters & Next-Gen Backend (`v0.4.0+`, Planned)

- [ ] **Commercial Build Exporters (`aastack build --target ...`):** Zero-config targets for standalone single-file HTML, itch.io ZIP, offline installable PWA, Desktop (Tauri / Electron), and Mobile (Capacitor iOS/Android)
- [ ] **Pre-Baked Hydraulic & Thermal Erosion Terrain:** Deterministic eroded heightfield baking + chunk streaming for large outdoor worlds
- [ ] **WebGPU Renderer Backend:** Drop-in `WebGPURenderer` behind the `AASpriteRenderer` interface (compute-accelerated JFA and indirect OBB culling)
- [ ] **AASprite-Bench Stage 2 (Visual & Multimodal Agent Leaderboard):** Automated WebGL2 visual fidelity, frame-time stability, and multi-turn frontier-model agent game-creation scoring
- [ ] **Multiplayer Rollback Netcode Primitives:** Built atop `@aastack/core/sim` fixed-timestep determinism, `InputRecorder`, and `app.checksum()`
