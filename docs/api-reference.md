# API Reference (`v0.3.0`)

Concise, exact TypeScript and MCP API reference across all 10 zero-dependency `@aastack/*` packages.

---

## 1. `@aastack/core`

Zero external runtime dependencies. Root entry: `packages/core/src/index.ts`, plus tree-shakeable subpaths:
- `@aastack/core/sim` (zero-DOM pure ES2022 headless simulation runtime)
- `@aastack/core/input` (`InputManager`, `InputRecorder`, `InputReplayer`)
- `@aastack/core/audio` (`AudioEngine`, `AudioSpy`)
- `@aastack/core/save` (`SaveSystem`, rotating checksum backups, migrations)
- `@aastack/core/viewport` (`createViewport`, DPR & visibility auto-pause)
- `@aastack/core/assets` (`AssetPipeline`, concurrent loader & cache)
- `@aastack/core/worker` (`createSimWorkerHost`, `createSimWorkerClient`)
- `@aastack/core/ui` (`OverlayRoot`, `projectWorldPoint`)
- `@aastack/core/terrain` (`TERRAIN_FS` procedural archipelago shader)

### Core Types (`types.ts`)

| Type | Definition |
| --- | --- |
| `Vec2`, `Vec3`, `Quat`, `RGB` | Tuple types: `[number, number]`, `[number, number, number]`, `[x, y, z, w]`, `[r, g, b]` (`0..255`) |
| `RenderStyle` | `"arcade-8bit" \| "hd-2d" \| "smooth-toy" \| "retro-raw" \| "miniature-daylight"` |
| `AAMode` | `"legacy" \| "voxel-dda" \| "smooth-sdf" \| "bandlimited"` |
| `AAQuality` | `"eco" \| "balanced" \| "ultra"` |
| `BackgroundMode` | `"terrain" \| "studio" \| "solid" \| "transparent"` |
| `ShadeStyle` | `"toon-aa" \| "pbr-lite" \| "unlit"` |
| `CameraMode` | `"overhead" \| "chase" \| "cockpit" \| "ortho" \| "oblique" \| "free"` |
| `IsometricPreset` | `"dimetric-2to1" \| "isometric" \| "oblique-stack" \| "topdown-3quarter"` |
| `QualityTier` | `"auto" \| "mobile" \| "desktop" \| "eco" \| "balanced" \| "ultra"` |
| `DebugOverlay` | `"none" \| "normals" \| "depth" \| "object-id" \| "overdraw"` |
| `OverdrawReport` | `{ writtenAvg, writtenMax, coveredAvg, coveredMax, drawCalls, visibleEntities, pixels, exact }` |
| `EntityState` | `{ id, assetId, pos, rot, scale, outline?, normalSmoothness?, aaPriority?, castShadow?, emissiveBoost?, sliceClip?, sliceBend?, tint?, tag?, visible?, parentId?, parentSocket? }` |
| `PointLightDef` | `{ pos: Vec3; color: RGB; intensity: number; radius: number; dir?: Vec3; innerCos?: number; outerCos?: number }` |
| `SocketDef` | `{ pos: Vec3; dir?: Vec3 }` in voxel asset space `[0..W, 0..L, 0..H]` |
| `ScenePatchOp` | `{ op: "set"; path: string; value: unknown }` \| `{ op: "spawn"; entity: EntityState }` \| `{ op: "remove"; entityId: string }` \| `{ op: "updateEntity"; entityId: string; patch: Partial<Omit<EntityState, "id">> }` |

### `createGameApp` & Headless Simulation (`@aastack/core/sim`)

| Export | Description |
| --- | --- |
| `createGameApp(opts?)` | Creates a fixed-timestep `GameApp` (`world`, optional `renderer`, `rng`, `events`, `entities`, `tweens`, `scenes`, `input`, `audio`, `start()`, `stop()`, `stepFixed(n)`, `checksum()`, `use(plugin)`, `onFixedUpdate()`, `onRender()`, `dispose()`) |
| `createMulberry32(seed)` | Deterministic PRNG (`next()`, `range(min, max)`, `int(min, max)`, `pick(arr)`, `getState()`, `setState(s)`) |
| `EventBus` | Typed pub/sub event bus (`on`, `once`, `off`, `emit`, `clear`) |
| `EntityStore` | Lightweight ECS-style component, tag, and group store (`create`, `destroy`, `set`, `get`, `has`, `query`, `byTag`) |
| `TweenManager`, `Spring`, `Spring3`, `CameraRig` | Frame-rate-independent tweens, critically/under-damped springs (`new Spring(val, omega, zeta)`), and damped chase/iso camera rig |
| `SceneRouter` | Lifecycle scene state machine (`register`, `goto`, `push`, `pop`, `current`) |

### `SceneWorld` (`scene.ts`)

| Method / Property | Description |
| --- | --- |
| `world.doc` | Current `SceneDocument` (`style`, `aaMode`, `samples`, `camera`, `lighting`, `terrain`, `splitCompare`, `debugOverlay`, `entities`, `ribbons`, `time`, `tick`, `seed`) |
| `world.registerAsset(asset: VolumeAsset)` | Registers or hot-swaps a `VolumeAsset` by `asset.id`; GPU textures update automatically when `asset.hash` changes |
| `world.getAsset(id)` / `world.listAssets()` | Lookup and list registered `VolumeAsset` entries |
| `world.applyPatch(ops, recordUndo = true)` | Applies atomic edits to `world.doc` and pushes an undo entry when `recordUndo` is `true` |
| `world.undo()` / `world.redo()` | Steps backward/forward through SceneIR patch history |
| `world.stepClock(dt)` | Advances deterministic simulation `time`, `tick`, and `terrain.waveTime` |
| `world.snapshot()` / `world.restore(json)` | Full deterministic JSON serialization and restore |
| `world.getEntity(id)` / `getEntityWorldMatrix` / `getVoxelToWorldMatrix` | Hierarchical entity lookup and zero-GC matrix transforms |
| `world.getSocketWorldPos(entityId, socketName)` / `getSocketWorldDir` | Returns world-space position or normalized direction for a named asset socket |
| `world.sampleTerrainHeight(x, z)` / `world.raycastEntities(ro, rd, maxDist?)` | Exact CPU/GPU heightfield height and 3D voxel DDA entity raycast |

### `AASpriteRenderer` (`renderer.ts`)

| Method / Property | Description |
| --- | --- |
| `new AASpriteRenderer(canvas, opts?)` | Instantiates WebGL2 ES 3.00 renderer (`quality`, `background`, `backgroundColor`, `terrainShader`, `instanceBatching`, `adaptiveDpr`, `maxDpr`, `powerPreference`, `preserveDrawingBuffer`) |
| `renderer.setQuality(preset, world?)` / `getQuality()` | Runtime AA softswitch (`"eco"` 2x, `"balanced"` 4x, `"ultra"` 8x Retina + full-res JFA) |
| `renderer.setBackground(mode, color?)` / `getBackground()` | Runtime backdrop mode (`"transparent"`, `"studio"`, `"solid"`, `"terrain"`) |
| `renderer.setTerrainShader(glsl \| null)` | Registers or swaps the Pass-0 custom ground/water/terrain shader (receives `uPointLight*` uniforms automatically) |
| `renderer.registerWorldPass(pass)` / `registerPostPass(pass)` | Extensible render pass hooks executing inside the depth-tested scene FBO or after Pass-3 composite (returns unregister function) |
| `renderer.render(world)` / `renderer.getStats()` | Renders all active passes and reports `{ fps, frameMs, gpuMs?, drawCalls, visibleEntities, totalEntities, dpr, drsScale, activeSamples, tick, time }` |
| `renderer.measureOverdraw(world)` / `captureDataUrl(world)` | Exact additive GPU overdraw telemetry and PNG/WebP frame capture |
| `renderer.evictAsset(assetId)` / `renderer.dispose()` | Frees single-asset 3D textures or releases all WebGL2 resources |

### Input, Audio, Save, Viewport, Assets, UI & Loaders
- **`@aastack/core/input`:** `InputManager` (`bindAction`, `pressed`, `justPressed`, `vector2`, `injectAction`, `step`), `InputRecorder`, `InputReplayer`.
- **`@aastack/core/audio`:** `AudioEngine` (`playTone`, `playNoise`, `playPreset`, `setCategoryVolume`, `setListener`, `unlock`), `AudioSpy`.
- **`@aastack/core/save`:** `SaveSystem` (`save`, `load`, `delete`, `listSlots`, `saveSettings`, `loadSettings`, `recordHighScore`, `getHighScores`, `saveReplay`, `loadReplay`, `exportJson`, `importJson`, `flush`).
- **`@aastack/core/viewport`:** `createViewport(canvas, opts)` (DPR ResizeObserver, visibility/content-visibility auto-pause, pointer lock, fullscreen).
- **`@aastack/core/assets`:** `AssetPipeline` (`load`, `preload`, `get`, `evict`, `clear`).
- **`@aastack/core/ui`:** `OverlayRoot`, `projectWorldPoint(worldPos, viewProj, width, height, marginPx?, out?)`.
- **`@aastack/core/worker`:** `createSimWorkerHost`, `createSimWorkerClient`.
- **Cameras & Picking:** `createIsometricCamera`, `computeCameraViewProj`, `projectWorldToScreen`, `unprojectScreenToGround`.
- **Volumes & Animation:** `createVolumeAsset`, `compute3DSdf`, `float32ToFloat16Array`, `packHorizontalSliceStrip`, `parseVox`, `loadVoxUrl`, `loadSliceStripPixels`, `loadSliceStripFromImage`, `loadSliceStripUrl`, `createSpriteStackClip`, `loadAnimatedStripGridPixels`, `loadAnimatedStripGridUrl`, `SpriteStackAnimator`.

---

## 2. `@aastack/kernel`

Zero-DOM pure ES2022 gameplay kernel (verified by `tsconfig.headless.json`). Subpaths: `@aastack/kernel`, `@aastack/kernel/physics`, `@aastack/kernel/nav`.

### Physics & Sprite Un-Stacking (`@aastack/kernel/physics`)
- **`PhysicsWorld`:** `addBody(def)`, `removeBody(id)`, `getBody(id)`, `addTrigger(def)`, `addForceField(def)`, `removeForceField(id)`, `sweepShape(shape, from, delta, opts?)`, `moveAndSlide(bodyId, velocity, dt, opts?)`, `raycast(origin, dir, maxDist, mask?)`, `overlapSphere(center, radius, mask?)`, `step(dt, world?)`, `snapshot()`, `restore(snap)`.
- **`unstackEntity(world, physics, entityId, opts?)`:** Splits any `VolumeAsset` entity into `8..24` rigid thin-sheet slabs sharing the original 3D texture via `sliceClip` (`[zMin, zMax]`) with exact Center-of-Mass alignment (`sliceComOffsetY`, `maxSlabErrorY = 0`) for 1-draw-call instanced collapse physics.

### Navigation, Steering & AI (`@aastack/kernel/nav`)
- **`NavGrid`:** `setBlocked`, `setCost`, `isWalkable`, `worldToCell`, `cellToWorld`, `bakeFromPhysics(physics, opts?)`.
- **Pathfinding & Crowds:** `findPath(grid, start, goal, opts?)` (zero-GC typed-array binary-heap A*), `hasLineOfSight(grid, a, b)` (supercover DDA), `smoothPath(grid, path)`, `buildFlowField(grid, goal)` + `sampleFlowField(field, x, z)` (O(1) Dijkstra crowd lookup).
- **Steering & Behaviors:** `seek`, `flee`, `arrive`, `wander`, `separate`, `align`, `cohere`, `avoidObstacles`, `StateMachine`, `BehaviorTree` (`Selector`, `Sequence`, `Condition`, `Action`, `Inverter`, `Repeat`, `Cooldown`).

---

## 3. `@aastack/geofield`

Zero-dependency procedural continuous-SDF engine inspired by Blender Geometry Nodes:
- **Noise & Fields:** `hash31`, `vnoise3`, `fbm3`, `ridge3`, `voronoi3`, `sampleCatmullRomSpline`.
- **Continuous 3D Primitives:** `sdRoundBox`, `sdCylinderX/Y/Z`, `sdCappedConeZ`, `sdEllipsoid`, `sdTorus`, `sdCapsule`, `sdPitchedRoofY`, `sdArchY`, `sdLatheZ`, `sdSplineLoft`.
- **CSG & Compiler:** `GeoFieldState` (`union`, `smoothUnion`, `subtract`, `paint`, `setUv`), `opSmoothMinD`, `opSmoothSubtract`, `opOnion`, `opPolarFold`, `scatterOnSdf`, `SimulationZone`, `compileGeoVolume()` (`4x4x4` coarse-to-fine narrow-band compiler emitting `R16F` exact SDF, `RG8` material IDs, and `RGBA8` periodic wrapped surface UV phase).

---

## 4. `@aastack/blueprint`

Zero-dependency declarative JSON/TS Voxel + 3D SDF CSG compiler (`compileBlueprint(spec)`):
- **Ops:** `box`, `sphere`, `ellipsoid`, `capsule`, `wedge`, `torus`, `paint` with `subtract`, `mirrorX`, `emissive`, and named `sockets`.
- **Built-In Presets:** `createSportsCarBlueprint`, `createCottageBlueprint`, `createFighterJetBlueprint`, `createCloudBlueprint`, `createSkyGateBlueprint`.

---

## 5. `@aastack/devtools`

Opt-in runtime debugging suite (`0 KB` in production when tree-shaken / dev-gated):
- `mountDevTools({ app, physics?, nav? })` (`F3` toggle)
- `ProfilerHud`, `createWireframeWorldPass` (single-draw-call WebGL2 `gl.LINES` 3D debug overlay), `TimeScrubber` (10s circular binary ring buffer with `stepBack()` / `stepForward()`), `CrashOverlay` (native `<dialog>` + `buildAiDebugBundle()` 1-click AI debug JSON copy).

---

## 6. `create-aastack`

Zero-dependency Vite + TypeScript project scaffolder & pure browser eject generator:
- **CLI:** `npm create aastack@latest <name> [--template unstack-arcade|isometric-rpg|flight-6dof|blank] [--no-devtools] [--no-mcp]`
- **Pure Templates (`create-aastack/templates`):** `generateProjectFiles(opts)`, `ejectSceneToProjectFiles(opts)`, `normalizePackageName(raw)`.

---

## 7. `@aastack/bridge`

Zero-dependency isomorphic schemas, 3D geometric linter, tool dispatcher, and lazy browser WS client:
- **`@aastack/bridge/schemas`:** `BLUEPRINT_SPEC_SCHEMA`, `SCENE_PATCH_OPS_SCHEMA`, `SCENE_DOCUMENT_SCHEMA`, `ENGINE_TOOL_DEFINITIONS`, `compileStrictSchema(schema, target)` (`"gemini" | "openai-strict" | "anthropic" | "ollama-compact"`), `toGeminiInteractionsTools()`, `toOpenAIResponsesTools()`, `toAnthropicCachedTools()`, `toOpenAITools()`, `toAnthropicTools()`, `toGeminiFunctionDeclarations()`, `validateBlueprintSpec`, `validateScenePatchOps`, `validateSceneDocument`.
- **`@aastack/bridge/linter`:** `lintVolumeAsset(asset)` (3D 6-connected-component floating island detection, socket bounds, occupancy, mobile VRAM budget), `lintSceneWorld(world)`.
- **`@aastack/bridge/tools`:** `executeEngineTool(ctx, tool, args)` (in-process live and headless tool dispatcher).
- **`@aastack/bridge/client`:** `connectDevBridge(ctx, opts)` (loopback WS client for `?bridge=1`).

---

## 8. `@aastack/ai`

Zero-dependency frontier multi-provider AI codecs & agent loop:
- **`@aastack/ai`:** `createAgentDriver(opts)` (multi-turn tool execution, multimodal capture loop, retry/budget guards).
- **`@aastack/ai/gemini`:** `createGeminiCodec(opts)`, `GEMINI_MODELS` (`hydrogen: "gemini-4-hydrogen"`, `neon: "gemini-4-neon"`, `carbon: "gemini-4-carbon"`, `flashLite: "gemini-3.5-flash-lite"`), Google Gemini Interactions API (`POST /v1/interactions`, `previous_interaction_id`, multimodal `function_result`).
- **`@aastack/ai/openai`:** `createOpenAICodec(opts)` (OpenAI Responses API, `strict: true`, `previous_response_id`).
- **`@aastack/ai/anthropic`:** `createAnthropicCodec(opts)` (Anthropic Messages API, `cache_control: { type: "ephemeral" }`).
- **`@aastack/ai/ollama`:** `createOllamaCodec(opts)` (Ollama / vLLM / llama.cpp OpenAI-compatible client, compact schemas, `vision: false` default).
- **`@aastack/ai/radar`:** `renderAsciiRadar(world, opts?)` (token-efficient 2D spatial radar map for text-only local models).

---

## 9. `@aastack/mcp`

Zero-dependency stdio MCP server, `aastackd` Streamable HTTP daemon, loopback WS relay, and SEP-1865 Live Viewport MCP App:
- **Binaries:** `aastack-mcp` (`npx -y @aastack/mcp`, stdio JSON-RPC 2.0 + embedded loopback WS relay on `127.0.0.1:8787`) and `aastackd` (Streamable HTTP `/health`, `/mcp`, `/proxy/ollama/*` with strict loopback `Origin` `403` guard).
- **MCP Resources & SEP-1865 App:** `resources/list`, `resources/read` serving `ui://aastack/viewport.html` (`text/html;profile=mcp-app`, zero external URLs) and `aastack://docs/llms-full.txt`.
- **Tools:** `aastack_live_viewport`, `aastack_simulate_playtest`, `aastack_scaffold_project`, `aastack_live_sessions`, `aastack_live_state`, `aastack_live_patch`, `aastack_live_undo`, `aastack_live_redo`, `aastack_live_hot_swap_blueprint`, `aastack_live_query`, `aastack_live_snapshot`, `aastack_live_restore`, `aastack_live_capture`, `aastack_live_capture_views`, `aastack_compile_blueprint`, `aastack_save_blueprint`, `aastack_export_scene`, `aastack_inspect_vox`, `aastack_carve_4view`, `aastack_validate_scene_ir`, `aastack_get_sdk_spec`.

---

## 10. `@aastack/bench` (`AASprite-Bench`)

Deterministic Stage-1 headless benchmark suite:
- **CLI:** `npm run bench` (`node packages/bench/dist/cli.js [--json] [--markdown] [--only <id>]`).
- **API:** `runAllBenchmarks(opts?)`, `BENCHMARKS`, `formatBenchMarkdown(report)`.
- **6 Built-In Tasks:** `microvoxel-sculpt-lint`, `physics-ccd-stepup`, `sprite-unstack-com`, `crowd-flowfield-nav`, `deterministic-replay-save`, `scaffold-and-tool-dispatch`.
