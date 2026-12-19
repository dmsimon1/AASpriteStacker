# Frontier AI Integration Guide (`v0.4.0`)

**AASpriteStacker** is designed from first principles for iterative, verifiable AI-assisted game development across frontier cloud models, native IDE coding agents, and local open-weights models, while keeping `@aastack/core`, `@aastack/kernel`, `@aastack/bridge`, `@aastack/ai`, `@aastack/mcp`, and `@aastack/bench` 100% pure ES2022 with zero runtime dependencies.

Instead of asking a model to one-shot a game blind, AASpriteStacker closes the loop with four deterministic primitives:
1. **Strict Schemas & 3D Geometric Linting (`@aastack/bridge`):** Compile Draft 2020-12 tool schemas per provider (`compileStrictSchema`) and lint blueprints in `< 1 ms` (`lintVolumeAsset`) before touching GPU buffers.
2. **Headless Deterministic Playtesting (`@aastack/core/sim` + `@aastack/kernel` + `aastack_simulate_playtest`):** Step exact fixed ticks in Node.js with scripted inputs, verify collision/scoring/nav invariants, and assert bit-exact `app.checksum()` determinism.
3. **Live Visual Self-Critique (`@aastack/mcp` + `ui://aastack/viewport.html`):** Hot-swap blueprints with zero reload, inspect 2x2 multi-angle PNG contact sheets, or co-edit inside the SEP-1865 **AASprite Live Viewport** MCP App side pane.
4. **Zero-Dep Multi-Provider Codecs & Headless Benchmark (`@aastack/ai` + `@aastack/bench`):** Target Google Gemini 4 Interactions API, OpenAI Responses API, Anthropic Messages API, and local Ollama / vLLM / llama.cpp through one unified `createAgentDriver()` contract, and verify engine and agent performance with `AASprite-Bench`.

---

## Architecture Overview

```mermaid
flowchart LR
  IDE["Coding Agents & SDKs<br/>(Antigravity / Gemini CLI / Claude Code / Cursor / Codex / @aastack/ai)"]
  MCP["@aastack/mcp + aastackd<br/>Stdio + Streamable HTTP MCP, SEP-1865 Viewport App (ui://aastack/viewport.html)<br/>RFC 6455 WS Relay + /proxy/ollama/* (127.0.0.1:8787)"]
  BRIDGE["@aastack/bridge (0 deps)<br/>Draft 2020-12 Schemas, compileStrictSchema, 3D Linter, Tool Dispatcher"]
  HEADLESS["Headless Sim & Bench<br/>@aastack/core/sim + @aastack/kernel + @aastack/bench"]
  BROWSER["Live WebGL2 Viewport<br/>Antigravity Side Pane or Browser Tab (?bridge=1)"]

  IDE <-->|"MCP stdio / Streamable HTTP / Provider APIs"| MCP
  IDE <-->|"@aastack/ai codecs & createAgentDriver"| BRIDGE
  MCP <-->|"Schemas, Linter, Dispatch"| BRIDGE
  MCP <-->|"aastack_simulate_playtest"| HEADLESS
  MCP <-->|"Loopback WS (Origin Allowlist)"| BROWSER
```

---

## 1. Google Antigravity Native Plugin & Live MCP App

AASpriteStacker ships an official publishable Google Antigravity plugin bundle in [`plugins/antigravity-aasprite/`](../plugins/antigravity-aasprite/):

```text
plugins/antigravity-aasprite/
  plugin.json                       # Antigravity manifest (name: "aasprite", v0.4.0, suggestedPrompts)
  mcp_config.json                   # Launches npx -y @aastack/mcp
  assets/logo.svg                   # High-contrast 128x128 isometric sprite-stack icon
  rules/AGENTS.md                   # Always-on v0.3 zero-dep, micro-voxel, playtest, and Gemini 4 rules
  skills/aasprite-game-dev/SKILL.md # 6-stage agent workflow from createGameApp() to create-aastack eject
  README.md                         # Install instructions across Antigravity, Gemini CLI, Claude Code, Cursor, Codex, Ollama
```

### Installing & Launching the SEP-1865 Live Viewport MCP App

Point Google Antigravity to `plugins/antigravity-aasprite/` (or register `@aastack/mcp` in any MCP client via `npx -y @aastack/mcp`).

Inside Antigravity or any SEP-1865 MCP App host, calling `aastack_live_viewport` opens the self-contained interactive **AASprite Live Viewport** (`ui://aastack/viewport.html`, MIME type `text/html;profile=mcp-app`, zero external URLs, strict CSP compliant):

- Renders the structured `aastack.viewport.v1` scene payload (entities, bounds, camera, ticks, deterministic checksum, estimated draw calls and VRAM) directly inside the IDE side pane.
- Syncs with live edits from `aastack_live_patch`, `aastack_live_hot_swap_blueprint`, `aastack_live_undo`, and `aastack_live_redo` over the loopback WebSocket relay (`ws://127.0.0.1:8787`) with leader/follower port sharing across multiple IDE windows.
- Pairs with `aastack_live_capture_views` (`preset: "turntable"` or `"scene"`) for 2x2 multi-angle PNG self-critique and `aastack_simulate_playtest` for pure-Node fixed-timestep verification.

### Core MCP Tool Surface

| Category | Tools |
| --- | --- |
| **Live Viewport & Co-Editing** | `aastack_live_viewport` (`ui://aastack/viewport.html`), `aastack_live_sessions`, `aastack_live_state`, `aastack_live_patch`, `aastack_live_undo`, `aastack_live_redo`, `aastack_live_hot_swap_blueprint`, `aastack_live_query`, `aastack_live_snapshot`, `aastack_live_restore` |
| **Visual Self-Critique** | `aastack_live_capture` (single PNG `<= 1024px` + telemetry), `aastack_live_capture_views` (2x2 labeled contact sheet: `turntable` or `scene`) |
| **Headless Playtesting & Scaffolding** | `aastack_simulate_playtest` (runs deterministic fixed-timestep simulation with injected inputs, reporting final transforms, `checksum`, trigger/contact counts, and audio spy logs), `aastack_scaffold_project` (scaffolds a standalone Vite + TypeScript project or ejects a live scene via `create-aastack`) |
| **Offline Linting & Persistence** | `aastack_compile_blueprint`, `aastack_save_blueprint`, `aastack_export_scene`, `aastack_inspect_vox`, `aastack_carve_4view`, `aastack_validate_scene_ir`, `aastack_get_sdk_spec` |

For browser tabs outside Antigravity, lazy-load `@aastack/bridge/client` only when `?bridge=1` is present so production bundles ship zero bridge code:

```ts
if (new URLSearchParams(location.search).has("bridge")) {
  const { connectDevBridge } = await import("@aastack/bridge/client");
  connectDevBridge({ world: app.world, renderer: app.renderer! }, { title: document.title });
}
```

---

## 2. Google Gemini API (`@aastack/ai/gemini` + `@google/genai` Interactions API)

AASpriteStacker targets the stable **Google Gemini Interactions API** (`POST /v1/interactions`, `@google/genai` `>= 3.8.0` wire protocol) and the **Gemini 4** model family.

> **Important:** Always use `gemini-4-hydrogen`, `gemini-4-neon`, or `gemini-4-carbon` with `@google/genai` `>= 3.8.0` Interactions API (or `@aastack/ai/gemini`). Never use deprecated models (`gemini-2.5-*`, `gemini-2.0-*`, `gemini-1.5-*`) or the legacy `@google/generative-ai` SDK.

### Gemini 4 Models (`GEMINI_MODELS`)

| Constant | Model ID | Best Use Case in AASpriteStacker |
| --- | --- | --- |
| `GEMINI_MODELS.hydrogen` | `gemini-4-hydrogen` | Fast, balanced default for interactive scene patching, live co-editing, and rapid blueprint iteration |
| `GEMINI_MODELS.neon` | `gemini-4-neon` | Frontier-level intelligence with fast end-to-end completion for multi-asset diorama building and gameplay scripts |
| `GEMINI_MODELS.carbon` | `gemini-4-carbon` | Strongest frontier reasoning model for complex micro-voxel sculpting, multi-turn spatial debugging, and benchmark passes |
| `GEMINI_MODELS.flashLite` | `gemini-3.5-flash-lite` | Ultra-low-latency, high-throughput schema and patch loops |

### Zero-Dep Multi-Turn Loop with `@aastack/ai/gemini` & `createAgentDriver`

`createGeminiCodec()` builds Interactions API requests with `store: true`, chains turns via `previous_interaction_id`, re-sends interaction-scoped `tools` and `system_instruction` on every turn, and emits multimodal `function_result` steps containing both JSON telemetry (`{ type: "text" }`) and captured PNG screenshots (`{ type: "image", mime_type: "image/png", data }`):

```ts
import { createAgentDriver } from "@aastack/ai";
import { createGeminiCodec, GEMINI_MODELS } from "@aastack/ai/gemini";
import { executeEngineTool } from "@aastack/bridge/tools";

const codec = createGeminiCodec({
  apiKey: process.env.GEMINI_API_KEY,
  model: GEMINI_MODELS.hydrogen, // or GEMINI_MODELS.neon / GEMINI_MODELS.carbon
  store: true,
  thinkingLevel: "medium",
  systemInstruction:
    "You are an AASpriteStacker v0.3 level designer. Prefer micro-voxel sliceGrid craft and grounded miniature-daylight palettes.",
});

const driver = createAgentDriver({
  codec,
  world: app.world,
  maxTurns: 8,
  executeTool: (name, args) => executeEngineTool(toolCtx, name, args),
});

const result = await driver.run(
  "Hot-swap a two-story Japanese konbini corner shop with recessed windows and inspect a 2x2 turntable.",
);
console.log(result.finalText, result.lastResponseId);
```

### Direct `@google/genai` SDK + Structured `response_format`

When using the official `@google/genai` (`>= 3.8.0`) client directly, pair `toGeminiInteractionsTools()` and `buildGeminiStructuredFormat()` from `@aastack/bridge` and `@aastack/ai/gemini` to compile Draft 2020-12 schemas cleanly into the Gemini JSON Schema subset:

```ts
import { GoogleGenAI } from "@google/genai";
import { BLUEPRINT_SPEC_SCHEMA, toGeminiInteractionsTools } from "@aastack/bridge/schemas";
import { buildGeminiStructuredFormat, GEMINI_MODELS } from "@aastack/ai/gemini";
import { compileBlueprint } from "@aastack/blueprint";
import { lintVolumeAsset } from "@aastack/bridge/linter";

const ai = new GoogleGenAI({});

// Single-shot constrained JSON blueprint generation via response_format
const interaction = await ai.interactions.create({
  model: GEMINI_MODELS.neon,
  input: "Generate a 24x24x28 micro-voxel ramen shop BlueprintSpec with sliceGrid facade, awning, and rooftop AC socket.",
  response_format: buildGeminiStructuredFormat(BLUEPRINT_SPEC_SCHEMA),
});

const spec = JSON.parse(interaction.output_text ?? "{}");
const asset = compileBlueprint(spec);
const lint = lintVolumeAsset(asset);

// Or pass compiled Interactions API tools directly:
const tools = toGeminiInteractionsTools();
```

---

## 3. OpenAI Responses API (`@aastack/ai/openai`)

`@aastack/ai/openai` targets the OpenAI **Responses API** (`POST /v1/responses`) with strict JSON Schema enforcement (`strict: true`).

`compileStrictSchema(schema, "openai-strict")` (used automatically by `toOpenAIResponsesTools()` and `createOpenAICodec()`) enforces `additionalProperties: false` on every object, lists all keys in `required`, and converts optional properties into OpenAI-compliant nullable schemas so strict mode never rejects tool schemas or structured outputs.

```ts
import { createAgentDriver } from "@aastack/ai";
import { createOpenAICodec, OPENAI_MODELS } from "@aastack/ai/openai";
import { BLUEPRINT_SPEC_SCHEMA } from "@aastack/bridge/schemas";
import { executeEngineTool } from "@aastack/bridge/tools";

const codec = createOpenAICodec({
  apiKey: process.env.OPENAI_API_KEY,
  model: OPENAI_MODELS.gpt52, // "gpt-5.2" | "gpt-5-mini" | "o4-mini"
  systemInstruction: "Build crisp micro-voxel assets and verify layout via aastack_live_capture_views.",
});

const driver = createAgentDriver({
  codec,
  world: app.world,
  executeTool: (name, args) => executeEngineTool(toolCtx, name, args),
});

// Multi-turn tool loop with previous_response_id + multimodal function_call_output (input_text + input_image)
const run = await driver.run("Spawn a vending machine beside the crosswalk and inspect the scene.");

// Or build a strict json_schema structured output request directly:
const structuredReq = codec.buildRequest({
  prompt: "Create a micro-voxel kei truck BlueprintSpec with cab, cargo bed, and headlight sockets.",
  responseSchema: BLUEPRINT_SPEC_SCHEMA,
  responseSchemaName: "BlueprintSpec",
});
```

---

## 4. Anthropic Messages API (`@aastack/ai/anthropic`)

`@aastack/ai/anthropic` targets the Anthropic **Messages API** (`POST /v1/messages`, `anthropic-version: "2023-06-01"`) with automatic ephemeral prompt caching (`cache_control: { type: "ephemeral" }`) and multimodal `tool_result` blocks.

Because multi-turn AASprite sessions send the same system prompt (`llms-full.txt`) and 18+ tool schemas on every turn, `createAnthropicCodec()` and `toAnthropicCachedTools()` place `cache_control: { type: "ephemeral" }` breakpoints on both the `system` text block and the final tool definition so Anthropic caches the entire static prefix across iterative edits:

```ts
import { createAgentDriver } from "@aastack/ai";
import { createAnthropicCodec, ANTHROPIC_MODELS } from "@aastack/ai/anthropic";
import { executeEngineTool } from "@aastack/bridge/tools";

const codec = createAnthropicCodec({
  apiKey: process.env.ANTHROPIC_API_KEY,
  model: ANTHROPIC_MODELS.sonnet, // "claude-sonnet-4-6" | "claude-opus-4-6" | "claude-haiku-4-5"
  maxTokens: 4096,
  systemInstruction: sdkSpecText, // automatically tagged with cache_control: { type: "ephemeral" }
});

const driver = createAgentDriver({
  codec,
  world: app.world,
  executeTool: (name, args) => executeEngineTool(toolCtx, name, args),
});

// Automatically sends toAnthropicCachedTools() and encodes captured PNGs as base64 image blocks inside tool_result
const result = await driver.run(
  "Inspect the live scene, adjust sunAzimuthDeg for warm afternoon shadows, and capture a 2x2 scene sheet.",
);
```

---

## 5. Local OSS Models: Ollama / vLLM / llama.cpp (`@aastack/ai/ollama` + `aastackd`)

`@aastack/ai/ollama` runs completely offline against **Ollama** (`apiMode: "ollama"`, `POST /api/chat`) and OpenAI-compatible local inference servers such as **vLLM**, **llama.cpp**, and **LM Studio** (`apiMode: "openai-compat"`, `POST /v1/chat/completions`).

Two built-in optimizations make 7B-32B local open-weights models reliable on AASprite tasks:
1. **Compact Schemas (`ollama-compact`):** `createOllamaCodec()` compiles tool schemas with `compileStrictSchema(schema, "ollama-compact")` and truncates verbose tool descriptions to `<= 96` characters to preserve context budget and improve tool-call JSON accuracy.
2. **Automatic ASCII Spatial Radar (`vision: false` default):** When `vision: false` is set (the default for `createOllamaCodec()`), `createAgentDriver()` intercepts capture tool results and automatically attaches a pure zero-DOM top-down XZ spatial map produced by `renderAsciiRadar(world)` (`@aastack/ai/radar`):

```text
ASCII SPATIAL RADAR (top-down XZ | North=-Z, East=+X | style=miniature-daylight | tick=120 | visible=4/4)
Bounds: center=[0.0,0.0] span=32.0 X=[-16.0..16.0] Z=[-16.0..16.0] plotted=4
       X:-16.0       N(-Z)        X:16.0
       +-------------------------------+
 -16.0 |...............................| Z=min
       |.......B...............B.......|
   0.0 |...............+...............| E(+X)
       |..........P.......V............|
  16.0 |...............................| Z=max
       +-------------------------------+
       W(-X)         S(+Z)
Legend: P=player B=building/tower V=vehicle T=tree R=rubble *=prop +=origin .=empty
```

### Browser CORS Proxy via `aastackd`

Browsers block direct `fetch()` calls from `http://127.0.0.1:5173` to `http://127.0.0.1:11434` (Ollama) unless CORS headers are set. Instead of opening Ollama globally with `OLLAMA_ORIGINS=*`, run the standalone AASprite daemon (`aastackd`) shipped in `@aastack/mcp`:

```bash
# 1. Start Ollama with a local coding/tool-calling model
ollama pull qwen2.5-coder:14b
ollama serve

# 2. Start aastackd (Streamable HTTP MCP + RFC 6455 WS relay + /proxy/ollama/* CORS proxy)
npx --package @aastack/mcp aastackd --port 8787
```

`aastackd` binds strictly to loopback (`127.0.0.1:8787` default; `localhost` and `::1` allowed), rejects non-loopback `Origin` headers with `403 Forbidden`, and exposes:
- `GET /health`: daemon health and endpoint discovery JSON.
- `POST /mcp`: Streamable HTTP MCP JSON-RPC 2.0 transport (sharing the exact same handlers as stdio `aastack-mcp`).
- `ALL /proxy/ollama/*`: streaming CORS proxy to `http://127.0.0.1:11434/*` (override upstream for vLLM / llama.cpp).

```ts
import { createAgentDriver } from "@aastack/ai";
import { createOllamaCodec, OLLAMA_MODELS } from "@aastack/ai/ollama";
import { renderAsciiRadar } from "@aastack/ai/radar";
import { executeEngineTool } from "@aastack/bridge/tools";

const codec = createOllamaCodec({
  baseUrl: "http://127.0.0.1:8787/proxy/ollama", // use "http://127.0.0.1:11434" in Node.js
  model: OLLAMA_MODELS.qwen25Coder14b,           // or gemma4_31b / llama33 / deepseekR1
  apiMode: "ollama",                             // or "openai-compat" for vLLM / llama.cpp
  vision: false,                                 // auto-injects renderAsciiRadar(world)
  numCtx: 16384,
});

const driver = createAgentDriver({
  codec,
  world: app.world,
  executeTool: (name, args) => executeEngineTool(toolCtx, name, args),
});

// Direct radar inspection anytime in Node.js or browser:
console.log(renderAsciiRadar(app.world, { width: 41, height: 21 }));
```

---

## 6. `AASprite-Bench` (`npx @aastack/bench`) Evaluation & Leaderboard Workflow

**AASprite-Bench** (`@aastack/bench`, CLI `aastack-bench`) is a pure-Node, zero-DOM, deterministic benchmark suite that verifies micro-voxel craft, 3D physics, sprite un-stacking, crowd navigation, replay determinism, and AI tool/scaffolder pipelines at thousands of times realtime speed with cryptographic-style `fnv1a32` checksums.

### Built-In Stage-1 Benchmark Tasks (`BUILTIN_BENCH_TASKS`)

| Task ID | Category | What It Verifies Headlessly |
| --- | --- | --- |
| `microvoxel-sculpt-lint` | `craft` | `sliceGrid` micro-voxel building compilation, 3D BFS zero floating-island lint, socket bounds, and mobile VRAM budget |
| `physics-ccd-stepup` | `physics` | `PhysicsWorld` swept TOI CCD projectile collision, `moveAndSlide` stair/terrace step-up, and deterministic sorted triggers |
| `sprite-unstack-com` | `destruction` | 1-draw-call `unstackEntity()` slab splitting, accurate `sliceComOffsetY` center-of-mass tumble physics, and GPU `ForceField` foliage bend |
| `crowd-flowfield-nav` | `navigation` | `NavGrid.bakeFromPhysics()`, zero-GC A* `findPath()`, `smoothPath()`, `hasLineOfSight()`, O(1) `FlowField`, and serializable `BehaviorTree` |
| `deterministic-replay-save` | `determinism` | `ReplayBuffer` quantization round-trip, `SaveSystem` schema migration + rotating backup recovery, `TimeScrubber` rewind, and bit-exact `computeWorldChecksum()` |
| `scaffold-and-tool-dispatch` | `tooling` | `create-aastack` template + `ejectSceneToProjectFiles()` integrity, vendor schema compilation, and live `executeEngineTool()` round-trips |

### CLI & Programmatic Leaderboard Workflow

```bash
# Run all Stage-1 tasks and print a GitHub-flavored Markdown scorecard
npx @aastack/bench --markdown

# Export a reproducible JSON report with suiteChecksum, wall time, and realtime speedup
npx @aastack/bench --json --out ./bench-report.json

# Run a targeted subset of tasks
npx @aastack/bench --task physics-ccd-stepup --task sprite-unstack-com --markdown
```

Programmatic evaluation (or wrapping custom Stage-2 frontier model tasks with `createAgentDriver()` from `@aastack/ai`):

```ts
import { runBenchmarkSuite, formatBenchMarkdown, BUILTIN_BENCH_TASKS } from "@aastack/bench";

const report = await runBenchmarkSuite({
  tasks: [...BUILTIN_BENCH_TASKS, ...myModelEvaluationTasks],
});

console.log(formatBenchMarkdown(report));
// Check report.allPassed, report.overallScore (0..100), report.suiteChecksum, report.overallSpeedupX
```

Every `BenchReport` records `suiteChecksum`, per-task `checksum`, `durationMs`, `simulatedSec`, `speedupX`, `score`, and `runtime` metadata (Node version, platform, arch, timestamp) so CI pipelines and public leaderboards can verify identical deterministic execution across machines and compare model adapters fairly.

---

## 7. Security Boundaries

- **Loopback-Only Binding:** `@aastack/mcp` and `aastackd` bind exclusively to `127.0.0.1` and validate HTTP `Origin` headers against `127.0.0.1`, `localhost`, and `null` (external websites receive `403 Forbidden`). Optional bearer authentication is supported via `AASTACK_BRIDGE_TOKEN`.
- **Workspace-Confined Disk I/O:** All MCP disk reads and writes (`aastack_save_blueprint`, `aastack_export_scene`, `aastack_inspect_vox`, `aastack_carve_4view`, and `savePath`) are normalized and checked strictly within the workspace root; `../` path traversal and absolute out-of-tree paths are rejected.
- **Zero Production Bloat:** `@aastack/core` and `@aastack/kernel` never import AI codecs, MCP transport, or DevTools. Browser dev bridge (`@aastack/bridge/client`) and F3 DevTools (`@aastack/devtools`) stay 100% opt-in.
