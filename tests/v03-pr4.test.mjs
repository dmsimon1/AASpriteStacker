/**
 * Exhaustive integration tests for v0.3 PR 4:
 *  - @aastack/bridge compileStrictSchema (gemini, openai-strict, anthropic, ollama-compact)
 *  - @aastack/ai multi-provider codecs:
 *      * Google Gemini Interactions API (gemini-4-hydrogen/neon/carbon, multimodal function_result, zero deprecated models)
 *      * OpenAI Responses API (strict: true, additionalProperties: false, nullable optionals, function_call_output)
 *      * Anthropic Messages API (cache_control ephemeral breakpoints, tool_use/tool_result base64 PNG)
 *      * Ollama / vLLM / llama.cpp (compact schemas, vision: false auto-ASCII spatial radar, zero base64 leakage)
 *      * createAgentDriver multi-turn tool execution loop across all 4 providers
 *  - @aastack/mcp v0.3 + aastackd Streamable HTTP daemon + Ollama loopback proxy + SEP-1865 Live Viewport MCP App
 *  - Google Antigravity native plugin bundle schema & structural validation (plugins/antigravity-aasprite/)
 *  - @aastack/bench (AASprite-Bench) deterministic 6-task benchmark verification
 */

import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { createVolumeAsset, quatIdentity, SceneWorld } from "@aastack/core";
import {
  compileStrictSchema,
  ENGINE_TOOL_DEFINITIONS,
  executeEngineTool,
  toAnthropicCachedTools,
  toGeminiInteractionsTools,
  toOpenAIResponsesTools,
} from "@aastack/bridge";
import {
  ANTHROPIC_MODELS,
  buildGeminiStructuredFormat,
  createAgentDriver,
  createAnthropicCodec,
  createGeminiCodec,
  createOllamaCodec,
  createOpenAICodec,
  GEMINI_MODELS,
  OLLAMA_MODELS,
  OPENAI_MODELS,
  renderAsciiRadar,
} from "@aastack/ai";
import { handleMcpJsonRpc } from "@aastack/mcp";
import { startAastackDaemon } from "@aastack/mcp/daemon";
import { renderViewportAppHtml, VIEWPORT_APP_MIME, VIEWPORT_APP_URI } from "@aastack/mcp/app";
import { formatBenchMarkdown, runBenchmarkSuite } from "@aastack/bench";

const SAMPLE_PNG_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

function createDemoWorld() {
  const world = new SceneWorld({ seed: 77, style: "miniature-daylight" });
  const rgba = new Uint8Array(4 * 4 * 8 * 4).fill(220);
  world.registerAsset(createVolumeAsset({
    id: "house",
    name: "House",
    w: 4, l: 4, h: 8,
    voxelScale: 0.25,
    pivot: [2, 2, 0],
    rgba,
    computeSdf: false,
  }));
  world.applyPatch([
    { op: "spawn", entity: { id: "player_1", assetId: "house", pos: [0, 0, 0], rot: quatIdentity(), scale: 1, tag: "player" } },
    { op: "spawn", entity: { id: "bldg_1", assetId: "house", pos: [5, 0, -4], rot: quatIdentity(), scale: 1, tag: "city" } },
    { op: "spawn", entity: { id: "tree_1", assetId: "house", pos: [-4, 0, 3], rot: quatIdentity(), scale: 1, tag: "tree" } },
  ], false);
  return world;
}

test("@aastack/bridge: compileStrictSchema & provider tool adapters across Gemini, OpenAI, Anthropic, Ollama", () => {
  const sample = {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    type: "object",
    required: ["id"],
    properties: {
      id: { type: "string", minLength: 1, maxLength: 32, description: "A".repeat(140) },
      count: { type: "integer" },
      tags: { type: "array", items: { type: "string" }, uniqueItems: true },
    },
  };

  const gem = compileStrictSchema(sample, "gemini");
  assert.equal("$schema" in gem, false);
  assert.equal("minLength" in gem.properties.id, false);
  assert.equal("uniqueItems" in gem.properties.tags, false);

  const oai = compileStrictSchema(sample, "openai-strict");
  assert.equal(oai.additionalProperties, false);
  assert.deepEqual(new Set(oai.required), new Set(["id", "count", "tags"]));
  assert.deepEqual(oai.properties.count.type, ["integer", "null"]);

  const ant = compileStrictSchema(sample, "anthropic");
  assert.equal("$schema" in ant, false);

  const oll = compileStrictSchema(sample, "ollama-compact");
  assert.ok(oll.properties.id.description.length <= 96);

  const gemTools = toGeminiInteractionsTools(ENGINE_TOOL_DEFINITIONS);
  assert.equal(gemTools[0].type, "function");
  assert.ok(gemTools[0].parameters);

  const oaiTools = toOpenAIResponsesTools(ENGINE_TOOL_DEFINITIONS);
  assert.equal(oaiTools[0].strict, true);
  assert.equal(oaiTools[0].parameters.additionalProperties, false);

  const antTools = toAnthropicCachedTools(ENGINE_TOOL_DEFINITIONS);
  assert.deepEqual(antTools[antTools.length - 1].cache_control, { type: "ephemeral" });
});

test("@aastack/ai: Google Gemini Interactions, OpenAI Responses, Anthropic Cached & Ollama codecs + ASCII radar", () => {
  // Verify Gemini uses modern Gemini 4 models and ZERO deprecated gemini-2.5/2.0/1.5 strings
  const gemini = createGeminiCodec({ apiKey: "test-key" });
  assert.equal(gemini.defaultModel, GEMINI_MODELS.hydrogen);
  assert.equal(gemini.defaultModel, "gemini-4-hydrogen");
  assert.equal(GEMINI_MODELS.carbon, "gemini-4-carbon");
  assert.equal(GEMINI_MODELS.neon, "gemini-4-neon");
  for (const m of Object.values(GEMINI_MODELS)) {
    assert.equal(/gemini-(1\.5|2\.0|2\.5)/.test(m), false, `Deprecated Gemini model found: ${m}`);
  }
  const gemFmt = buildGeminiStructuredFormat({ type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"] });
  assert.equal(gemFmt.type, "text");
  assert.equal(gemFmt.mime_type, "application/json");

  const gemReq = gemini.buildRequest({
    prompt: "Build a miniature tower",
    previousResponseId: "int_prev_1",
    tools: ENGINE_TOOL_DEFINITIONS.slice(0, 2),
    toolResults: [{
      callId: "c1",
      name: "aastack_live_capture",
      ok: true,
      text: "Captured frame",
      images: [{ base64: SAMPLE_PNG_B64, mimeType: "image/png" }],
    }],
  });
  assert.ok(gemReq.url.endsWith("/v1/interactions"));
  assert.equal(gemReq.body.previous_interaction_id, "int_prev_1");
  const gemParsed = gemini.parseResponse({
    id: "int_2",
    model: "gemini-4-hydrogen",
    outputs: [
      { type: "text", text: "Spawning entity." },
      { type: "function_call", id: "call_g1", name: "aastack_live_scene_summary", arguments: { includeEntities: true } },
    ],
  });
  assert.equal(gemParsed.responseId, "int_2");
  assert.equal(gemParsed.toolCalls.length, 1);
  assert.equal(gemParsed.toolCalls[0].name, "aastack_live_scene_summary");

  // OpenAI Responses API strict: true
  const openai = createOpenAICodec({ apiKey: "test-oai" });
  assert.equal(openai.defaultModel, OPENAI_MODELS.gpt52);
  const oaiReq = openai.buildRequest({
    prompt: "Inspect scene",
    previousResponseId: "resp_1",
    tools: ENGINE_TOOL_DEFINITIONS.slice(0, 2),
  });
  assert.ok(oaiReq.url.endsWith("/v1/responses"));
  assert.equal(oaiReq.body.previous_response_id, "resp_1");
  assert.equal(oaiReq.body.tools[0].strict, true);

  // Anthropic Messages API ephemeral prompt caching
  const anthropic = createAnthropicCodec({ apiKey: "test-ant", systemInstruction: "You build AASprite games." });
  assert.equal(anthropic.defaultModel, ANTHROPIC_MODELS.sonnet);
  const antReq = anthropic.buildRequest({
    prompt: "Add a car",
    tools: ENGINE_TOOL_DEFINITIONS.slice(0, 2),
  });
  assert.ok(antReq.url.endsWith("/v1/messages"));
  assert.equal(antReq.headers["anthropic-version"], "2023-06-01");
  assert.deepEqual(antReq.body.system[0].cache_control, { type: "ephemeral" });
  assert.deepEqual(antReq.body.tools[antReq.body.tools.length - 1].cache_control, { type: "ephemeral" });

  // Ollama local OSS codec + vision: false ASCII spatial radar (zero base64 PNG leakage!)
  const world = createDemoWorld();
  const radar = renderAsciiRadar(world, { width: 24, height: 12 });
  assert.ok(radar.includes("P"), "ASCII radar must plot player glyph P");
  assert.ok(radar.includes("bldg_1"), "ASCII radar must list entity IDs in spatial table");

  const ollama = createOllamaCodec({ model: OLLAMA_MODELS.qwenCoder });
  assert.equal(ollama.supportsVision, false);
  const formatted = ollama.formatToolResults([{
    callId: "oc1",
    name: "aastack_live_capture",
    ok: true,
    text: "Frame ok",
    images: [{ base64: SAMPLE_PNG_B64, mimeType: "image/png" }],
    asciiRadar: radar,
  }]);
  const serialized = JSON.stringify(formatted);
  assert.equal(serialized.includes(SAMPLE_PNG_B64), false, "vision:false Ollama must NOT leak base64 PNG bytes");
  assert.equal(serialized.includes("bldg_1"), true, "vision:false Ollama must include ASCII spatial radar");
});

test("@aastack/ai: createAgentDriver runs deterministic 2-turn tool loops across all 4 frontier providers", async () => {
  const world = createDemoWorld();
  const codecs = [
    {
      codec: createGeminiCodec({ apiKey: "k" }),
      turn1: () => ({
        id: "g1",
        outputs: [{ type: "function_call", id: "gc1", name: "aastack_live_scene_summary", arguments: {} }],
      }),
      turn2: () => ({ id: "g2", outputs: [{ type: "text", text: "Gemini done." }] }),
    },
    {
      codec: createOpenAICodec({ apiKey: "k" }),
      turn1: () => ({
        id: "o1",
        output: [{ type: "function_call", call_id: "oc1", name: "aastack_live_scene_summary", arguments: "{}" }],
      }),
      turn2: () => ({ id: "o2", output_text: "OpenAI done.", output: [] }),
    },
    {
      codec: createAnthropicCodec({ apiKey: "k" }),
      turn1: () => ({
        id: "a1",
        content: [{ type: "tool_use", id: "ac1", name: "aastack_live_scene_summary", input: {} }],
      }),
      turn2: () => ({ id: "a2", content: [{ type: "text", text: "Anthropic done." }] }),
    },
    {
      codec: createOllamaCodec({ apiMode: "ollama" }),
      turn1: () => ({
        message: { role: "assistant", content: "", tool_calls: [{ function: { name: "aastack_live_scene_summary", arguments: {} } }] },
      }),
      turn2: () => ({ message: { role: "assistant", content: "Ollama done." } }),
    },
  ];

  for (const entry of codecs) {
    let callIdx = 0;
    const driver = createAgentDriver({
      codec: entry.codec,
      tools: ENGINE_TOOL_DEFINITIONS.slice(0, 3),
      world,
      executeTool: async (call) => {
        const res = executeEngineTool({ world }, call.name, call.args);
        return {
          ok: res.ok,
          text: JSON.stringify(res.data ?? res.summary ?? {}),
          images: [{ base64: SAMPLE_PNG_B64, mimeType: "image/png" }],
        };
      },
      fetchImpl: async () => {
        callIdx++;
        const payload = callIdx === 1 ? entry.turn1() : entry.turn2();
        return { ok: true, status: 200, json: async () => payload, text: async () => JSON.stringify(payload) };
      },
    });
    const res = await driver.run("Inspect the scene");
    assert.equal(res.turns.length, 2, `${entry.codec.provider}: expected 2 turns`);
    assert.ok(res.finalText.includes("done"), `${entry.codec.provider}: unexpected finalText ${res.finalText}`);
  }
});

test("@aastack/mcp v0.3: resources, SEP-1865 Live Viewport MCP App, headless playtest, scaffolder & aastackd HTTP/Ollama proxy", async () => {
  // 1. Verify MCP App HTML is self-contained with zero external URLs
  const appHtml = renderViewportAppHtml();
  assert.equal(VIEWPORT_APP_URI, "ui://aastack/viewport.html");
  assert.equal(VIEWPORT_APP_MIME, "text/html;profile=mcp-app");
  assert.equal(/https?:\/\//i.test(appHtml), false, "MCP App HTML must not load external HTTP/HTTPS scripts or styles");
  assert.ok(appHtml.includes("ui/initialize"));
  assert.ok(appHtml.includes("aastack_simulate_playtest"));

  // 2. Verify MCP JSON-RPC initialize, resources/list, resources/read, tools/list
  const initRes = await handleMcpJsonRpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} });
  assert.ok(initRes.result.capabilities.resources);
  const resList = await handleMcpJsonRpc({ jsonrpc: "2.0", id: 2, method: "resources/list" });
  const uris = resList.result.resources.map((r) => r.uri);
  assert.ok(uris.includes("aastack://docs/llms-full"));
  assert.ok(uris.includes(VIEWPORT_APP_URI));

  const readDocs = await handleMcpJsonRpc({ jsonrpc: "2.0", id: 3, method: "resources/read", params: { uri: "aastack://docs/llms-full" } });
  assert.ok(readDocs.result.contents[0].text.includes("v0.4.0"));

  const toolsRes = await handleMcpJsonRpc({ jsonrpc: "2.0", id: 4, method: "tools/list" });
  const viewportTool = toolsRes.result.tools.find((t) => t.name === "aastack_live_viewport");
  assert.equal(viewportTool._meta.ui.resourceUri, VIEWPORT_APP_URI);
  assert.equal(viewportTool._meta["com.google.antigravity/ui"].entrypoints[0].type, "aux_pane");

  // 3. Call aastack_live_viewport with empty {} entrypoint args!
  const vpCall = await handleMcpJsonRpc({
    jsonrpc: "2.0",
    id: 5,
    method: "tools/call",
    params: { name: "aastack_live_viewport", arguments: {} },
  });
  assert.ok(vpCall.result.structuredContent);
  assert.ok(vpCall.result.structuredContent.entities.length >= 1);

  // 4. Deterministic headless aastack_simulate_playtest + unstack + assertions
  const playRes = await handleMcpJsonRpc({
    jsonrpc: "2.0",
    id: 6,
    method: "tools/call",
    params: {
      name: "aastack_simulate_playtest",
      arguments: {
        seed: 7,
        ticks: 30,
        scene: {
          entities: [
            { id: "hero", assetId: "cottage", pos: [0, 0, 0], rot: [0, 0, 0, 1], scale: 1, tag: "player" },
          ],
        },
        assertions: [{ kind: "entityExists", entityId: "hero" }],
      },
    },
  });
  const playData = JSON.parse(playRes.result.content[0].text);
  assert.equal(playData.ok, true);
  assert.equal(playData.ticks, 30);
  assert.equal(typeof playData.checksum, "number");
  assert.ok(playData.radar.includes("P"), "Headless playtest ASCII radar must plot player glyph P");
  assert.ok(playData.entities.some((e) => e.id === "hero"));

  // 5. Scaffold inside isolated temp dir & block traversal
  const tmpRoot = await mkdtemp(join(tmpdir(), "aastack-mcp-test-"));
  try {
    const scRes = await handleMcpJsonRpc(
      {
        jsonrpc: "2.0",
        id: 7,
        method: "tools/call",
        params: {
          name: "aastack_scaffold_project",
          arguments: { targetDir: "demo-game", name: "Demo Game", template: "unstack-arcade" },
        },
      },
      { workspaceRoot: tmpRoot },
    );
    const scData = JSON.parse(scRes.result.content[0].text);
    assert.equal(scData.ok, true);
    assert.equal(existsSync(join(tmpRoot, "demo-game", ".mcp.json")), true);

    const badRes = await handleMcpJsonRpc(
      {
        jsonrpc: "2.0",
        id: 8,
        method: "tools/call",
        params: { name: "aastack_scaffold_project", arguments: { targetDir: "../escape", name: "Bad" } },
      },
      { workspaceRoot: tmpRoot },
    );
    assert.equal(badRes.result.isError, true);
  } finally {
    await rm(tmpRoot, { recursive: true, force: true });
  }

  // 6. Live aastackd Streamable HTTP daemon + Ollama proxy + non-loopback Origin 403 block!
  const mockOllama = createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ models: [{ name: "qwen2.5-coder:14b" }], path: req.url }));
  });
  await new Promise((r) => mockOllama.listen(0, "127.0.0.1", r));
  const ollamaPort = mockOllama.address().port;
  const daemon = await startAastackDaemon({ port: 0, host: "127.0.0.1", ollamaBaseUrl: `http://127.0.0.1:${ollamaPort}` });

  try {
    const health = await fetch(`http://127.0.0.1:${daemon.port}/health`).then((r) => r.json());
    assert.equal(health.ok, true);
    assert.equal(health.service, "aastackd");

    const evilOrigin = await fetch(`http://127.0.0.1:${daemon.port}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://evil.example.com" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
    });
    assert.equal(evilOrigin.status, 403);

    const mcpHttp = await fetch(`http://127.0.0.1:${daemon.port}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:5173" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 99, method: "ping" }),
    }).then((r) => r.json());
    assert.equal(mcpHttp.id, 99);

    const proxied = await fetch(`http://127.0.0.1:${daemon.port}/proxy/ollama/api/tags`, {
      headers: { Origin: "http://127.0.0.1:5173" },
    }).then((r) => r.json());
    assert.equal(proxied.models[0].name, "qwen2.5-coder:14b");
  } finally {
    await daemon.close();
    await new Promise((r) => mockOllama.close(r));
  }
});

test("Google Antigravity native plugin bundle passes strict manifest, asset, MCP & skill validation", async () => {
  const dir = resolve("plugins/antigravity-aasprite");
  const manifest = JSON.parse(await readFile(join(dir, "plugin.json"), "utf-8"));
  const allowedKeys = new Set([
    "name", "displayName", "version", "description", "logo",
    "suggestedPrompts", "author", "homepage", "repository", "disabled",
  ]);
  for (const key of Object.keys(manifest)) {
    assert.equal(allowedKeys.has(key), true, `Unexpected top-level plugin.json field: ${key}`);
  }
  assert.equal(manifest.name, "aasprite");
  assert.equal(manifest.version, "0.4.0");
  assert.equal(manifest.suggestedPrompts.length, 3);
  assert.equal(existsSync(join(dir, manifest.logo)), true);

  const mcpCfg = JSON.parse(await readFile(join(dir, "mcp_config.json"), "utf-8"));
  assert.ok(mcpCfg.mcpServers?.aasprite);

  const rules = await readFile(join(dir, "rules/AGENTS.md"), "utf-8");
  assert.equal(rules.trimStart().startsWith("---"), false, "Plugin rules/AGENTS.md must not have YAML frontmatter");

  const skill = await readFile(join(dir, "skills/aasprite-game-dev/SKILL.md"), "utf-8");
  assert.equal(skill.startsWith("---"), true, "SKILL.md must begin with YAML frontmatter");
  assert.ok(skill.includes("name: aasprite-game-dev"));
});

test("@aastack/bench (AASprite-Bench): 8/8 deterministic Stage-1 benchmarks score 100/100 at >250x realtime", async () => {
  const r1 = await runBenchmarkSuite();
  const r2 = await runBenchmarkSuite();
  assert.equal(r1.passedCount, 8);
  assert.equal(r1.totalCount, 8);
  assert.equal(r1.overallScore, 100);
  assert.equal(r1.suiteChecksum, r2.suiteChecksum, "Benchmark suite must be bit-exact deterministic");
  assert.ok(r2.overallSpeedupX > 250, `Expected >250x realtime speedup on warm pass, got ${r2.overallSpeedupX}x (cold=${r1.overallSpeedupX}x)`);
  const md = formatBenchMarkdown(r1);
  assert.ok(md.includes("AASprite-Bench"));
  assert.ok(md.includes("100/100"));
});
