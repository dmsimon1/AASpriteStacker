# Getting Started with AASpriteStacker (`v0.3.0`)

This guide walks you through scaffolding a new game with `create-aastack`, running the full production runtime (`createGameApp` + `@aastack/kernel`), layering 2.5D isometric overlays, creating assets across all supported pipelines, and connecting frontier coding agents live.

---

## 1. Fastest Start: Scaffold a Standalone Vite + TypeScript Game

Generate a complete, zero-boilerplate AASpriteStacker project with `create-aastack`:

```bash
npm create aastack@latest my-voxel-game
# Optional templates: --template unstack-arcade | isometric-rpg | flight-6dof | blank
cd my-voxel-game
npm install
npm run dev
```

Every scaffolded project ships with:
- Pure headless simulation (`@aastack/core/sim` + `@aastack/kernel`) separated from browser rendering
- Deterministic headless unit test harness (`npm test`)
- Opt-in `F3` runtime profiler, 3D wireframe overlay, and time scrubber (`@aastack/devtools`, `0 KB` in production builds)
- Pre-wired `.mcp.json` ready for Google Antigravity, Gemini CLI, Claude Code, Cursor, or Codex

---

## 2. Monorepo Setup & Workspace Commands

Clone the repository and install dev dependencies (`typescript`, `esbuild`, and `cf`; all 10 runtime packages have **zero** dependencies):

```bash
git clone https://github.com/dmsimon1/AASpriteStacker.git
cd AASpriteStacker
npm install
npm run build
```

Useful root scripts:

| Command | Purpose |
| --- | --- |
| `npm run build` | Builds all 10 workspaces (`@aastack/{core,kernel,blueprint,geofield,devtools,bridge,ai,mcp,bench}` + `create-aastack`) and bundles all demos |
| `npm run build:site` | Builds the full static `aasprite.com` website into `site/dist/` |
| `npm run typecheck` | Strict TypeScript project-reference check across all 10 workspaces + zero-DOM `tsconfig.headless.json` |
| `npm test` | Rebuilds and runs the Node test suite (`45/45` tests across `tests/*.test.mjs`) |
| `npm run bench` | Runs `AASprite-Bench` Stage-1 deterministic headless benchmarks (`6/6` benchmarks, `50` assertions) |
| `npm run test:py` | Runs the Python 4-view carving & AA quality suite (`.venv/bin/python tests/test_aa_stacker.py`) |
| `npm run test:all` | Runs both TypeScript and Python test suites |
| `npm run dev:serve` | Starts a local static HTTP server at `http://127.0.0.1:8765` |

---

## 3. Production Game Runtime (`createGameApp` + `@aastack/kernel`)

In `v0.3.0`, `createGameApp()` ties together fixed-timestep simulation (`1/60s`), deterministic `Mulberry32` RNG, semantic input actions, spatial WebAudio, persistent `SaveSystem`, and optional WebGL2 rendering. Pass `canvas` in the browser, or omit `canvas` to execute the exact same game loop headlessly in Node.js for tests, replays, and AI playtesting:

```ts
import {
  createGameApp,
  createIsometricCamera,
  quatFromYawPitchRoll,
} from "@aastack/core";
import { SaveSystem } from "@aastack/core/save";
import { compileBlueprint, createCottageBlueprint } from "@aastack/blueprint";
import { PhysicsWorld, unstackEntity } from "@aastack/kernel/physics";
import { NavGrid } from "@aastack/kernel/nav";

const app = createGameApp({
  canvas: document.getElementById("gl") as HTMLCanvasElement,
  seed: 42,
  fixedDt: 1 / 60,
  renderer: { quality: "balanced" },
  scene: {
    style: "miniature-daylight", // "arcade-8bit" | "hd-2d" | "smooth-toy" | "retro-raw" | "miniature-daylight"
    camera: createIsometricCamera({ preset: "dimetric-2to1", target: [0, 2, 0], orthoSize: 16 }),
  },
});

const physics = new PhysicsWorld();
const saves = new SaveSystem({ namespace: "my-voxel-game", version: 1 });

// Register a compiled micro-voxel asset and spawn it:
app.world.registerAsset(compileBlueprint(createCottageBlueprint("cottage")));
app.world.applyPatch([
  {
    op: "spawn",
    entity: {
      id: "house-1",
      assetId: "cottage",
      pos: [0, 0, 0],
      rot: quatFromYawPitchRoll(0, 0, 0),
      scale: 1,
      outline: true,
      castShadow: true,
    },
  },
]);

// Bake an obstacle grid for zero-GC A* / FlowField pathfinding:
const nav = new NavGrid({ width: 64, height: 64, cellSize: 1, originX: -32, originZ: -32 });
nav.bakeFromPhysics(physics);

// Bind semantic input actions (keyboard, gamepad, pointer, or virtual touch stick):
app.input.bindAction("slice", [{ type: "key", code: "Space" }]);

app.onFixedUpdate((dt) => {
  if (app.input.justPressed("slice")) {
    // 1-draw-call Center-of-Mass thin-sheet sprite un-stacking:
    unstackEntity(app.world, physics, "house-1", {
      sliceCount: 12,
      impulseDir: [1, 0.2, 0],
      impulseSpeed: 9,
    });
  }
  physics.step(dt, app.world);
});

app.start();
```

### Opt-In `F3` Runtime DevTools (`@aastack/devtools`, `0 KB` in Production)

Lazy-load DevTools only during local development so production bundles ship zero inspector bytes:

```ts
if (import.meta.env.DEV) {
  const { mountDevTools } = await import("@aastack/devtools");
  mountDevTools({ app, physics, nav });
}
```

---

## 4. Drop-In 2.5D Isometric & Oblique Overlay (Shortest Path)

Want to layer anti-aliased sprite stacks over an existing 2D tilemap, Canvas2D, PixiJS, or Phaser game? Set `background: "transparent"`, pick a 2.5D projection preset via `createIsometricCamera()`, and load your strips with `loadSliceStripUrl` or `loadVoxUrl`:

```ts
import {
  AASpriteRenderer,
  SceneWorld,
  createIsometricCamera,
  loadSliceStripUrl,
  quatFromYawPitchRoll,
  unprojectScreenToGround,
} from "@aastack/core";

const renderer = new AASpriteRenderer(canvas, { background: "transparent", quality: "ultra" });
const world = new SceneWorld({
  // Presets: "dimetric-2to1" | "isometric" | "oblique-stack" | "topdown-3quarter"
  camera: createIsometricCamera({ preset: "dimetric-2to1", target: [0, 2.4, 0], orthoSize: 10.5 }),
});

const car = await loadSliceStripUrl("/car_slices.png", { id: "car", slices: 24 });
// Or MagicaVoxel: const car = await loadVoxUrl("/car.vox", { id: "car" });
world.registerAsset(car);
world.applyPatch([
  { op: "set", path: "aaMode", value: "voxel-dda" },
  { op: "spawn", entity: { id: "hero", assetId: "car", pos: [0, 2.8, 0], rot: quatFromYawPitchRoll(0.6, 0, 0), scale: 1, outline: true } },
]);

// Click-to-tile ground picking works identically across dimetric, true iso, oblique, and perspective:
const hit = unprojectScreenToGround(mouseX, mouseY, world.doc.camera, canvas.clientWidth, canvas.clientHeight, 0);

// Switch AA quality at runtime ("eco" 2x | "balanced" 4x | "ultra" 8x Retina + full-res JFA):
renderer.setQuality("ultra", world);
renderer.render(world);
```

Try it live at [`/iso/`](/iso/) or inspect [`examples/minimal-2d/`](../examples/minimal-2d/README.md).

---

## 5. Asset Pipelines (5 Ways to Create Volumetric Sprites)

AASpriteStacker supports five asset workflows that can be mixed freely in the same scene:

### Pipeline A: Declarative Voxel + 3D SDF Blueprints (`@aastack/blueprint`)
Best for micro-voxel props, rapid iteration, Git-diffable JSON assets, hollow cavities, and AI-assisted creation.

```ts
import { compileBlueprint } from "@aastack/blueprint";
import type { BlueprintSpec } from "@aastack/blueprint";

const turretSpec: BlueprintSpec = {
  id: "plasma-turret",
  name: "Plasma Turret",
  size: [20, 20, 16],
  voxelScale: 0.25,
  pivot: [10, 10, 2],
  ops: [
    { op: "box", min: [4, 4, 0], max: [15, 15, 4], color: [64, 74, 92] },
    { op: "sphere", center: [10, 10, 8], radius: 5.5, color: [88, 100, 122] },
    { op: "box", min: [7, 13, 7], max: [12, 16, 10], subtract: true },
    { op: "sphere", center: [10, 13.5, 8.5], radius: 1.4, color: [52, 232, 255], emissive: true },
    { op: "capsule", a: [5.5, 10, 8], b: [5.5, 18.5, 8], rA: 1.1, rB: 0.85, color: [255, 82, 40], mirrorX: true },
  ],
  sockets: {
    muzzleL: { pos: [5.5, 19.0, 8.0], dir: [0, 1, 0] },
    muzzleR: { pos: [14.5, 19.0, 8.0], dir: [0, 1, 0] },
  },
};

world.registerAsset(compileBlueprint(turretSpec));
```

### Pipeline B: Procedural Continuous `R16F` SDFs & Wrapped UVs (`@aastack/geofield`)
Use `compileGeoVolume()` for smooth stone arches, cylindrical masonry, radial roof tiles, and organic sculptures without stairstepping. See [`docs/geofield-architecture.md`](geofield-architecture.md).

### Pipeline C: MagicaVoxel `.vox` Files (`parseVox` / `loadVoxUrl`)
Zero-dependency binary parser supporting single models and multi-model scene graphs (`SIZE`, `XYZI`, `RGBA`, `nTRN`, `nGRP`, `nSHP`, `_t`, `_r`, `_hidden`):

```ts
import { loadVoxUrl } from "@aastack/core";

const asset = await loadVoxUrl("./assets/spaceship.vox", {
  id: "spaceship",
  voxelScale: 0.25,
  sockets: { engine: { pos: [12, 0, 6], dir: [0, -1, 0] } },
});
world.registerAsset(asset);
```

### Pipeline D: Classic Horizontal `slices.png` Strips (`loadSliceStripUrl` / `loadAnimatedStripGridUrl`)
100% compatible with existing sprite-stack strips and multi-frame animated strip grids (`SpriteStackAnimator`).

### Pipeline E: 4-View Orthographic PNGs (Python Carver CLI + Browser Studio)
Turn a 2x2 or 1x4 orthographic turnaround (`Front / Right / Back / Left` PNG) into an edge-dilated slice strip, 3D SDF atlas, smooth normals atlas, comparison sheet, and standalone interactive HTML viewer:

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt

.venv/bin/python skills/aa-sprite-stacking/scripts/aa_views_to_slices.py \
  views.png out/slices.png \
  --slices 36 \
  --sdf out/sdf.png \
  --normals out/normals.png \
  --preview out/comparison.png \
  --html out/viewer.html \
  --export-dirs 16
```

---

## 6. Switching Styles & Running Live A/B Comparisons

Switch art direction at runtime across all 5 built-in styles:

```ts
world.applyPatch([
  { op: "set", path: "style", value: "miniature-daylight" }, // "arcade-8bit" | "hd-2d" | "smooth-toy" | "retro-raw" | "miniature-daylight"
]);
```

Enable the built-in split-screen A/B curtain (`Retro 1x` on the left vs. AA on the right):

```ts
world.applyPatch([
  {
    op: "set",
    path: "splitCompare",
    value: { enabled: true, splitX: 0.5, leftMode: "legacy", rightMode: "voxel-dda" },
  },
]);
```

---

## 7. Mobile Multi-Touch Integration

Use `createTouchController` from `@aastack/core` (or `app.input` virtual stick binding) for concurrent steering and action buttons on phones and tablets:

```ts
import { createTouchController } from "@aastack/core";

const touch = createTouchController({
  steerZone: document.getElementById("stage")!,
  stickBase: document.getElementById("stickBase"),
  stickKnob: document.getElementById("stickKnob"),
  maxRadius: 48,
});
```

Ensure your CSS sets `touch-action: none` on the stage container, `viewport-fit=cover` in `<meta name="viewport">`, safe-area padding (`env(safe-area-inset-*)`), and `>= 44x44 px` touch targets under `@media (pointer: coarse)`.

---

## 8. Connecting Frontier AI Models & Coding Agents

- **Google Antigravity Plugin:** Load `plugins/antigravity-aasprite/` to enable `aastack_live_viewport` (SEP-1865 side-pane Live Viewport MCP App), `aastack_simulate_playtest`, `aastack_scaffold_project`, and 2x2 PNG visual critique automatically.
- **Any MCP Client (Gemini CLI, Claude Code, Cursor, Codex):** Register `npx -y @aastack/mcp` (or `npx aastackd` for Streamable HTTP + loopback Ollama proxy).
- **Direct Frontier Codecs (`@aastack/ai`):** Import `@aastack/ai/gemini` (Gemini 4 Interactions API), `@aastack/ai/openai` (Responses API `strict: true`), `@aastack/ai/anthropic` (cached Messages API), or `@aastack/ai/ollama` (with `@aastack/ai/radar` ASCII spatial map).
- **Browser `?bridge=1` Hook:** Lazy-load `@aastack/bridge/client` only when `?bridge=1` is present so production bundles ship `0` bridge bytes.

See [`docs/ai-integration.md`](ai-integration.md) for full wiring examples and security boundaries.

---

## 9. Using the Shaders in Godot 4 or Unity URP

- **Godot 4.3:** Open [`shaders/godot4/project.godot`](../shaders/godot4/) and press `F5`.
- **Unity URP:** Add `https://github.com/dmsimon1/AASpriteStacker.git?path=/shaders/unity-urp` in Unity Package Manager.
- **Shader Reference Notes:** See [`skills/aa-sprite-stacking/references/engines.md`](../skills/aa-sprite-stacking/references/engines.md).
