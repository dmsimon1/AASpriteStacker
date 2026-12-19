# AASpriteStacker (`@aastack/*`)

> **The AI-native, zero-dependency, anti-aliased sprite-stacking game engine for WebGL2, 2.5D isometric, and full 6-DOF.**  
> Zero triangle meshes. Zero runtime dependencies across all 10 workspaces. Fixed-timestep headless runtime (`createGameApp`), swept CCD physics & 1-draw-call Center-of-Mass Sprite Un-Stacking (`@aastack/kernel`), continuous `R16F` SDFs & periodic wrapped UVs (`@aastack/geofield`), opt-in `F3` DevTools (`@aastack/devtools`), `npm create aastack@latest` scaffolder, native codecs for Google Gemini 4 Interactions / OpenAI Responses / Anthropic / Ollama (`@aastack/ai`), official Google Antigravity Plugin + SEP-1865 Live Viewport MCP App (`@aastack/mcp`), and deterministic `AASprite-Bench` (`@aastack/bench`).

[![Release: v0.4.0](https://img.shields.io/badge/Release-v0.4.0-00d4ff.svg)](https://github.com/dmsimon1/AASpriteStacker/releases/tag/v0.4.0)
[![Website: aasprite.com](https://img.shields.io/badge/Website-aasprite.com-38bdf8.svg)](https://aasprite.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![WebGL2 ES 3.00](https://img.shields.io/badge/Renderer-WebGL2%20ES%203.00-0ea5e9.svg)](docs/architecture.md)
[![Zero Runtime Deps](https://img.shields.io/badge/Runtime%20Deps-0-22c55e.svg)](packages/core/package.json)

![The Field: 34K Living Susuki Meadow & Samurai Combat Showcase (v0.4.0)](docs/assets/field-preview.png)

*Flagship `v0.4.0` showcase [**The Field**](examples/the-field/) running live at [aasprite.com/field/](https://aasprite.com/field/) (ported from Baylel Games' MIT-licensed Susuki: The Field): **34,660** wind-swept & trodden GPU Susuki/grass tufts in 1 draw call, **59** micro-voxel & 2-bone IK assets, Pass 0.5 PCF shadows, 255-light tiled lighting (16 glowing stone lanterns), 120 Hz samurai combat with hit-stop, gust-synced procedural audio, and a live **Retro 1x vs. 8x RGSS AA** split curtain.*

---

## Why AASpriteStacker?

Traditional sprite stacking breaks under rotation, perspective, physics, and multi-turn AI workflows:

| Failure Mode in Classic Sprite Stacking | How AASpriteStacker (`v0.4.0`) Solves It |
| --- | --- |
| **Pixel crawl & 1px post dropout** on non-cardinal rotations | **Ray-first 3D Voxel DDA & Continuous `R16F` SDF Sphere Tracing** with `1x/2x/4x/8x` Rotated Grid Supersampling (**RGSS**) |
| **Vertical-wall alpha buildup** & black bilinear halos | **Linear-light occlusion** + **3D RGB Edge Dilation** + premultiplied transparent overlay mode (`background: "transparent"`) |
| **Jagged 1px 4-neighbor outlines** that pop during motion | **Object-ID-aware 4-pass 2D Jump Flooding Algorithm (JFA)** SDF outlines in standard `RGBA8` textures (mobile-safe, zero float-FBO extensions) |
| **Breaks under 6-DOF pitch, roll, or flying inside clouds** | **12-triangle instanced OBB proxy volumes** with back-face culling, `DEPTH_COMPONENT24`, and exact `gl_FragDepth` interleaving |
| **Toy demos without real gameplay foundations** | Complete zero-DOM game runtime (`@aastack/core/sim|input|audio|save|viewport|assets|worker|ui`) + `@aastack/kernel` swept CCD physics, `unstackEntity()`, zero-GC A*/FlowField nav, and opt-in `F3` `@aastack/devtools` |
| **Hard for frontier models & coding agents to iterate on** | Native `@aastack/ai` codecs (**Gemini 4 Interactions**, **OpenAI Responses strict**, **Anthropic cached**, **Ollama + ASCII radar**), official **Google Antigravity Plugin**, SEP-1865 **Live Viewport MCP App** (`ui://aastack/viewport.html`), headless `aastack_simulate_playtest`, and deterministic **`AASprite-Bench`** |

![4-View Anti-Aliased Carving Comparison](docs/assets/cottage-aa-comparison.png)

*Left to right: Legacy nearest-neighbor `1x` stack vs. **AA Crisp Voxel DDA (`4x` RGSS)** vs. **AA Smooth 3D SDF (`4x` RGSS)**, reducing 1-degree temporal rotation shimmer RMS by **50.3%** and **58.0%** respectively.*

---

## Live `RenderStyle` Softswitch (5 Styles)

Switch the entire art direction in one atomic patch without rebuilding assets or reloading shaders:

```ts
world.applyPatch([{ op: "set", path: "style", value: "miniature-daylight" }]);
```

| Style | Visual Character | Geometry & Sampling |
| --- | --- | --- |
| **`"arcade-8bit"`** *(default)* | Vibrant 8/16-bit color punch: derivative-width (`fwidth`) crisp ocean/beach/meadow bands, deep royal-indigo cloud shadows, tight hue-shifted cel steps, subtle vibrance boost | Crisp Voxel DDA + `4x/8x` RGSS AA + smooth JFA outlines |
| **`"hd-2d"`** | Atmospheric HD-2D look: softer horizon haze, gentler hemisphere & penumbra lighting, broader cel ramp | Crisp Voxel DDA + `4x/8x` RGSS AA + smooth JFA outlines |
| **`"smooth-toy"`** | Sculpted miniature / vinyl-toy aesthetic with curved beveled silhouettes, `R16F` continuous SDFs, and periodic wrapped surface UVs | Continuous 3D SDF Sphere Tracing (`1x` amortized shading) + `4x/8x` RGSS AA |
| **`"retro-raw"`** | Authentic low-res `1x` nearest-neighbor pixel look for classic purists or live A/B split curtain comparisons | `1x` quantized voxel raycast + classic 4-neighbor outlines |
| **`"miniature-daylight"`** *(new in v0.3)* | Sunlit miniature Japanese diorama look: crisp dark ink silhouettes, bright pastel masonry & foliage, soft ambient contact shading | Crisp Voxel DDA + `4x/8x` RGSS AA + thin ink JFA outlines |

---

## Monorepo Layout (10 Zero-Dep Packages + Antigravity Plugin)

```text
packages/
  core/           # @aastack/core         : WebGL2 instanced AA renderer, RenderStyle (5), aSliceBend, sim, input, audio, save, viewport, assets, worker, ui, terrain
  kernel/         # @aastack/kernel       : Pure zero-DOM swept CCD PhysicsWorld, moveAndSlide, ForceField, Center-of-Mass unstackEntity, NavGrid A*, FlowField, steering, FSM/BT
  blueprint/      # @aastack/blueprint    : Declarative JSON/TS Voxel + 3D SDF CSG compiler & built-in presets
  geofield/       # @aastack/geofield     : Blender Geometry Nodes-inspired continuous R16F SDF engine, periodic wrapped UVs, 4x4x4 narrow-band compiler
  devtools/       # @aastack/devtools     : Opt-in (0 KB in prod) F3 ProfilerHud, 1-draw-call WebGL2 gl.LINES 3D Wireframe, 10s TimeScrubber, CrashOverlay AI Debug Bundle
  create-aastack/ # create-aastack        : Zero-dep Vite + TypeScript CLI scaffolder (4 templates) + pure browser 1-click ejectSceneToProjectFiles()
  bridge/         # @aastack/bridge       : Draft 2020-12 schemas, compileStrictSchema (Gemini/OpenAI/Anthropic/Ollama), 3D geometric linter, tool dispatcher & WS browser client
  ai/             # @aastack/ai           : Zero-dep multi-provider codecs (Gemini 4 Interactions, OpenAI Responses strict, Anthropic cached, Ollama + ASCII radar) & createAgentDriver
  mcp/            # @aastack/mcp          : Stdio MCP server + aastackd Streamable HTTP daemon + SEP-1865 Live Viewport MCP App (ui://aastack/viewport.html) + loopback WS relay
  bench/          # @aastack/bench        : AASprite-Bench Stage-1 deterministic headless benchmark suite (8 benchmarks, 100/100 score, ~1,369x realtime)
plugins/
  antigravity-aasprite/                   # Official publishable Google Antigravity plugin (plugin.json, mcp_config.json, rules/AGENTS.md, skills/aasprite-game-dev/SKILL.md)
examples/
  the-field/      # Flagship v0.4.0 The Field showcase: 34,660 GPU foliage tufts, PCF shadows, 255 tiled lights, 120 Hz samurai combat (/field/)
  unstack-city/   # Tokyo Un-Stacking micro-voxel city showcase (/unstack/)
  geofield-showcase/ # AA-GeoField dual-world continuous R16F SDF & wrapped UVs showcase (/geofield/)
  flight-6dof/    # SkyStack 6-DOF Overhead/Chase/Cockpit flight sandbox (29.8 KB gz initial load, /play/)
  minimal-2d/     # 2.5D Isometric / Oblique transparent-overlay starter + 64x Instanced toggle (/iso/)
  airwolf-city/   # 28-slice articulated helicopter + midnight pixel city + volumetric searchlight (/heli/)
  xmas-mainstreet/# HD-2D micro-voxel winter village diorama + 132-slice Clocktower (/xmas/)
  normandy-aa/    # Normandy 1944 Deferred AA + 6-DOF Spitfire (/normandy/)
shaders/
  godot4/         # Ready-to-open Godot 4.3 project (project.godot, main.tscn, aa_sprite_stack.gdshader + sample strips)
  unity-urp/      # Unity UPM Git package (?path=/shaders/unity-urp : AASpriteStack.shader, MaterialPropertyBlock controller & samples)
site/             # Zero-framework static site for aasprite.com (live A/B loupe hero, /unstack/, /geofield/, /primer/, /iso/, /play/, /studio/, /docs/)
skills/
  aa-sprite-stacking/                     # Python 4-view soft visual-hull + 3D SDF carver CLI & zero-install Browser Look-Dev Studio (viewer.html)
```

---

## 60-Second Quick Start

### Option A: Scaffold a New Vite + TypeScript Game (`create-aastack`)

```bash
npm create aastack@latest my-voxel-game
# Templates: unstack-arcade (default) | isometric-rpg | flight-6dof | blank
cd my-voxel-game
npm install && npm run dev
```

Every scaffolded project ships with `createGameApp()`, pure headless `KernelPlugin`, deterministic test harness, `F3` `@aastack/devtools`, and a ready-to-use `.mcp.json` for coding agents.

### Option B: Clone & Run the Full Monorepo

**Prerequisites:** Node.js `>= 20` and npm *(optional: Python `>= 3.11` for 4-view image carving CLI & tests)*.

```bash
git clone https://github.com/dmsimon1/AASpriteStacker.git
cd AASpriteStacker

npm install
npm run build
npm run typecheck
npm test        # 73/73 headless Node tests
npm run bench   # AASprite-Bench (8/8 deterministic benchmarks, 100/100 score)
npm run dev:serve
```

Open in any WebGL2 desktop or mobile browser:
- **The Field (v0.4.0 Flagship):** `http://127.0.0.1:8765/examples/the-field/index.html`
- **Tokyo Un-Stacking:** `http://127.0.0.1:8765/examples/unstack-city/index.html`
- **AA-GeoField Continuous SDF Showcase:** `http://127.0.0.1:8765/examples/geofield-showcase/index.html`
- **SkyStack 6-DOF Flight Demo:** `http://127.0.0.1:8765/examples/flight-6dof/index.html`
- **Minimal 2.5D Isometric & 64x Instanced Starter:** `http://127.0.0.1:8765/examples/minimal-2d/index.html`
- **4-View & `.vox` Look-Dev Studio:** `http://127.0.0.1:8765/skills/aa-sprite-stacking/scripts/viewer.html`

*(Optional)* Set up the Python 4-view carver virtual environment and run the Python test suite (`8/8` passing):

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
npm run test:py
```

### Minimal Production Game Loop (`createGameApp` + `@aastack/kernel`)

```ts
import { createGameApp, createIsometricCamera, quatFromYawPitchRoll } from "@aastack/core";
import { compileBlueprint, createCottageBlueprint } from "@aastack/blueprint";
import { PhysicsWorld, unstackEntity } from "@aastack/kernel/physics";

const app = createGameApp({
  canvas: document.querySelector("canvas")!, // Omit canvas to run 100% headless in Node.js!
  seed: 42,
  fixedDt: 1 / 60,
  renderer: { quality: "balanced" },
  scene: {
    style: "miniature-daylight",
    camera: createIsometricCamera({ preset: "dimetric-2to1", target: [0, 2, 0], orthoSize: 16 }),
  },
});

const physics = new PhysicsWorld();
const cottage = compileBlueprint(createCottageBlueprint("cottage"));
app.world.registerAsset(cottage);
app.world.applyPatch([
  { op: "spawn", entity: { id: "house-1", assetId: "cottage", pos: [0, 0, 0], rot: quatFromYawPitchRoll(0, 0, 0), scale: 1, outline: true } },
]);

// Slice the building into thin physical sprite-stack layers in 1 instanced draw call:
unstackEntity(app.world, physics, "house-1", { sliceCount: 12, impulseDir: [1, 0.25, 0], impulseSpeed: 9 });

app.onFixedUpdate((dt) => physics.step(dt, app.world));
app.start();
```

---

## Frontier AI, Google Antigravity Plugin & Live MCP App

### 1. Google Antigravity Plugin & MCP Coding Agents

Point Google Antigravity to [`plugins/antigravity-aasprite/`](plugins/antigravity-aasprite/), or register `@aastack/mcp` in **Antigravity, Gemini CLI, Claude Code, Cursor, or Codex**:

```json
{
  "mcpServers": {
    "aastack": {
      "command": "npx",
      "args": ["-y", "@aastack/mcp"]
    }
  }
}
```

- **SEP-1865 Live Viewport MCP App:** Call `aastack_live_viewport` inside Antigravity to open the interactive `ui://aastack/viewport.html` side pane (zero external URLs, strict CSP compliant).
- **Headless Deterministic Playtesting:** Call `aastack_simulate_playtest` to run fixed-timestep scripted playtests in pure Node.js and verify transforms, collisions, audio logs, ASCII radar, and bit-exact `checksum`.
- **2x2 Visual Self-Critique:** Call `aastack_live_capture_views` (`turntable` or `scene`) to return labeled PNG contact sheets directly to your agent's vision encoder.
- **Streamable HTTP & Local Ollama Proxy:** Run `npx aastackd` to start the loopback-only HTTP daemon (`/health`, `/mcp`, `/proxy/ollama/*` with strict `Origin` `403` protection).

![Live 2x2 Contact Sheet Captured via @aastack/mcp](docs/assets/mcp-capture-2x2.png)

### 2. Zero-Dep Frontier Provider SDK (`@aastack/ai`)

Drive live or headless scenes directly from **Google Gemini 4 Interactions API**, **OpenAI Responses API (`strict: true`)**, **Anthropic Messages API (prompt caching)**, or **local Ollama / vLLM / llama.cpp** with one unified loop:

```ts
import { createAgentDriver } from "@aastack/ai";
import { createGeminiCodec, GEMINI_MODELS } from "@aastack/ai/gemini";
import { executeEngineTool } from "@aastack/bridge/tools";

const driver = createAgentDriver({
  codec: createGeminiCodec({ apiKey: process.env.GEMINI_API_KEY!, model: GEMINI_MODELS.hydrogen }),
  executeTool: (name, args) => executeEngineTool({ world: app.world, renderer: app.renderer }, name, args),
});
await driver.run("Build a sunlit Japanese corner store, lint it, and capture a 2x2 turntable.");
```

See [`docs/ai-integration.md`](docs/ai-integration.md) and [`llms-full.txt`](llms-full.txt) for complete examples across Gemini 4, OpenAI, Anthropic, and Ollama.

---

## SkyStack 6-DOF & Other Interactive Showcases

![SkyStack 6-DOF Flight Demo in 8-Bit AA Mode](docs/assets/skystack-chase-8bit.png)

*Live interactive web showcases at [aasprite.com](https://aasprite.com):*
- [**The Field (`/field/`)**](https://aasprite.com/field/): Flagship `v0.4.0` twilight Susuki meadow with **34,660** interactive GPU grass/reed tufts, Pass 0.5 PCF shadows, 16 tiled glowing stone lanterns, 120 Hz samurai combat, gust-synced procedural audio, and live 1x vs. 8x AA split curtain.
- [**Tokyo Un-Stacking (`/unstack/`)**](https://aasprite.com/unstack/): Micro-voxel Japanese city, OBB collision recoil, thin-sheet building un-stacking, reactive traffic, and helicopter GPU downwash.
- [**AA-GeoField Continuous SDF (`/geofield/`)**](https://aasprite.com/geofield/): Unquantized `R16F` SDFs, periodic wrapped UVs, amortized `1x` shading (`3.4-6.5 ms` Metal GPU), and 46-slice exploded view.
- [**SkyStack 6-DOF Flight (`/play/`)**](https://aasprite.com/play/): Locked 60 fps (`29.8 KB` gz), Overhead / Chase / Cockpit HUD, live A/B split curtain.
- [**2.5D Isometric & 64x Instanced (`/iso/`)**](https://aasprite.com/iso/): Premultiplied transparent overlay over Canvas2D tilemap with 64 animated cars in 1 instanced draw call.
- [**Airwolf Midnight City (`/heli/`)**](https://aasprite.com/heli/), [**Main Street Christmas (`/xmas/`)**](https://aasprite.com/xmas/), [**Normandy 1944 AA (`/normandy/`)**](https://aasprite.com/normandy/), and [**4-View A/B Studio (`/studio/`)**](https://aasprite.com/studio/).

---

## Documentation Hub

| Document | What It Covers |
| --- | --- |
| [**Getting Started**](docs/getting-started.md) | `create-aastack` CLI, `createGameApp()`, `@aastack/kernel`, Blueprint CSG, `.vox` & `slices.png` ingest, 4-view Python carver, mobile touch & `?bridge=1` |
| [**Architecture & How It Works**](docs/architecture.md) | First-principles AA math, 3D EDT, 4-pass WebGL2 pipeline, `DEPTH_COMPONENT24`, `aSliceBend`, `RenderStyle` (5 styles), headless-first `@aastack/core/sim` & `@aastack/kernel` |
| [**AA-GeoField SDF Architecture**](docs/geofield-architecture.md) | Continuous `R16F` SDF fields, periodic wrapped surface UVs, `4x4x4` narrow-band baking, amortized `1x` shading |
| [**API Reference**](docs/api-reference.md) | Complete TypeScript & MCP API across all 10 `@aastack/*` packages |
| [**Frontier AI & MCP Guide**](docs/ai-integration.md) | Google Antigravity Plugin, SEP-1865 Live Viewport MCP App, Gemini 4 / OpenAI / Anthropic / Ollama codecs, `aastackd`, `AASprite-Bench`, and [`llms-full.txt`](llms-full.txt) |
| [**SkyStack 6-DOF Demo Guide**](docs/flight-demo.md) | Controls, camera rigs, semantic sockets, 16-bit Cockpit HUD, `?bridge=1` co-editing |
| [**Godot 4 & Unity URP Shaders**](skills/aa-sprite-stacking/references/engines.md) | Ready-to-open Godot 4.3 project & Unity URP UPM package (`shaders/godot4/`, `shaders/unity-urp/`) |
| [**Roadmap**](ROADMAP.md) & [**Changelog**](CHANGELOG.md) | Completed `v0.1.0`-`v0.4.0` milestones and `v0.5.0+` multi-target exporters |

---

## Verified Benchmarks & Footprint (`v0.4.0`)

| Metric | Measured Result |
| --- | --- |
| **Automated Test Suites** | **73/73** Node tests (`~480 ms`) + **8/8** Python AA carving tests + Headless WebGL2 CI smoke suite (7 live routes) |
| **AASprite-Bench Stage 1 (`npm run bench`)** | **8/8 PASS (`100/100` score, `63/63` assertions)** in `~99 ms` wall for `135.25 s` simulated (**`~1,369x` realtime**) |
| **34K Living Foliage & CSR Spatial Culling (`/field/`)** | **34,660** waving & trodden GPU Susuki/grass tufts in 1 draw call, `< 2.8%` CSR query scan, `4.62 ms` Metal GPU frame time |
| **Windows ANGLE/D3D11 Shader Variants (`#21`)** | Specialized `voxel` shader `-48.5%` smaller (`54,196 -> 27,924` chars), zero depth-3 loops, `KHR_parallel_shader_compile`, `36%` faster steady-state SwiftShader frame time vs `v0.3.0` |
| **Center-of-Mass Thin-Sheet Un-Stacking** | **`0.00 m`** vertical ground alignment error (`maxSlabErrorY = 0`) across 8-to-24 sliced layers in 1 instanced draw call |
| **Hardware-Instanced 64x Crowd (`/iso/`)** | **64 animated cars in 1 instanced OBB draw call** (`<= 7` total draw calls including JFA outlines) |
| **AA-GeoField Continuous SDF (`Ultra 8x` Metal)** | `3.4-6.5 ms` GPU frame time via amortized `1x` SDF shading (`7x-11.7x` faster than naive 8x shading) |
| **Temporal Rotation Shimmer (1-deg delta RMS)** | **-50.3%** in AA Voxel DDA (`4.83 -> 2.40`), **-58.0%** in AA Smooth SDF (`4.83 -> 2.03`), `0.00 px` cardinal drift, `0` 1px post dropouts |

---

## Contributing & Community

Contributions are welcome! Please read [Contributing](CONTRIBUTING.md), [Code of Conduct](CODE_OF_CONDUCT.md), [Security Policy](SECURITY.md), and [Changelog](CHANGELOG.md).

## License

Released under the [MIT License](LICENSE).
