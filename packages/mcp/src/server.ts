#!/usr/bin/env node
/**
 * @aastack/mcp - Zero-dependency Model Context Protocol (MCP) stdio + Streamable HTTP
 * router, embedded localhost RFC 6455 WebSocket dev bridge, deterministic headless
 * playtest simulator, project scaffolder, and SEP-1865 MCP App live viewport.
 */

import { execFile } from "node:child_process";
import { realpathSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

import { parseVox, quatFromAxisAngle, SceneWorld } from "@aastack/core";
import type { SceneDocument, ScenePatchOp, Vec3 } from "@aastack/core";
import {
  compileBlueprint,
  createCloudBlueprint,
  createFighterJetBlueprint,
  createSkyGateBlueprint,
  renderVolumeTurntablePng,
} from "@aastack/blueprint";
import type { BlueprintSpec } from "@aastack/blueprint";
import {
  BLUEPRINT_SPEC_SCHEMA,
  ENGINE_TOOL_DEFINITIONS,
  SCENE_DOCUMENT_SCHEMA,
  SCENE_PATCH_OPS_SCHEMA,
  lintSceneWorld,
  lintVolumeAsset,
  validateBlueprintSpec,
  validateSceneDocument,
  validateScenePatchOps,
} from "@aastack/bridge";
import type { EngineToolResult } from "@aastack/bridge";
import { GameApp, unstackEntity } from "@aastack/kernel";
import type { CreateBodyOptions, PhysicsWorldOptions, UnstackOptions } from "@aastack/kernel";
import {
  normalizePackageName,
  SCAFFOLD_TEMPLATES,
  scaffoldProjectToDir,
} from "create-aastack";
import type { ScaffoldTemplate } from "create-aastack";
import { startBridgeRelay } from "./ws-relay.js";
import type { BridgeRelayHandle } from "./ws-relay.js";
import {
  buildViewportStructuredContent,
  renderAsciiSpatialRadar,
  renderViewportAppHtml,
  VIEWPORT_APP_MIME,
  VIEWPORT_APP_URI,
} from "./viewport-app.js";

const execFileAsync = promisify(execFile);
const HERE = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = resolve(HERE, "..", "..", "..");

export const MCP_SERVER_VERSION = "0.3.0";

/** Resolve active workspace root (explicit override -> AASTACK_WORKSPACE_ROOT -> process.cwd()). */
export function getWorkspaceRoot(explicitRoot?: string): string {
  if (explicitRoot && explicitRoot.trim().length > 0) {
    return resolve(explicitRoot);
  }
  const envRoot = process.env.AASTACK_WORKSPACE_ROOT;
  if (envRoot && envRoot.trim().length > 0) {
    return resolve(envRoot);
  }
  return process.cwd();
}

/** Confine all MCP disk reads/writes strictly within the workspace root (blocks ../ traversal). */
export function resolveSafeWorkspacePath(targetPath: string, rootDir = getWorkspaceRoot()): string {
  if (!targetPath || typeof targetPath !== "string") {
    throw new Error("File path must be a non-empty string.");
  }
  if (targetPath.includes("\0")) {
    throw new Error(`Path "${targetPath}" contains illegal null byte.`);
  }
  const normalizedRoot = resolve(rootDir);
  const resolved = resolve(normalizedRoot, targetPath);
  const rel = relative(normalizedRoot, resolved);
  if (rel.startsWith("..") || isAbsolute(rel)) {
    throw new Error(`Path "${targetPath}" escapes workspace root "${normalizedRoot}".`);
  }
  return resolved;
}

/** Read bundled dist/llms-full.txt first (standalone npx @aastack/mcp safe), falling back to repo root. */
async function readLlmsFullSpec(workspaceRoot: string): Promise<string> {
  const candidates = [
    resolve(HERE, "llms-full.txt"),
    resolve(REPO_ROOT, "llms-full.txt"),
    resolve(workspaceRoot, "llms-full.txt"),
  ];
  let lastErr: unknown = null;
  for (const candidate of candidates) {
    try {
      return await readFile(candidate, "utf-8");
    } catch (err) {
      lastErr = err;
    }
  }
  throw new Error(
    `Unable to locate llms-full.txt in package dist or repo root: ${lastErr instanceof Error ? lastErr.message : String(lastErr)}`,
  );
}

interface JsonRpcReq {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

type McpContentBlock =
  | { type: "text"; text: string }
  | { type: "image"; mimeType: string; data: string };

interface McpToolCallResult {
  isError?: boolean;
  content: McpContentBlock[];
  structuredContent?: unknown;
}

export interface McpRouterOptions {
  workspaceRoot?: string;
}

interface PlaytestInputEvent {
  tick: number;
  action: string;
  value: number | boolean;
}

interface PlaytestAudioCue {
  tick: number;
  sound: string;
  volume?: number;
}

interface PlaytestMinDisplacementSpec {
  entityId: string;
  minDist: number;
}

interface PlaytestAssertion {
  label?: string;
  kind?: string;
  entityId?: string;
  otherEntityId?: string;
  action?: string;
  value?: number;
  minDist?: number;
  expected?: boolean;
  zeroNaN?: boolean;
  minDisplacement?: PlaytestMinDisplacementSpec;
  audioPlayed?: readonly string[];
  soundId?: string;
  min?: [number, number, number];
  max?: [number, number, number];
}

interface PlaytestAssertionObject {
  zeroNaN?: boolean;
  minDisplacement?: PlaytestMinDisplacementSpec;
  audioPlayed?: readonly string[];
  checks?: PlaytestAssertion[];
}

const MCP_RESOURCES = [
  {
    uri: "aastack://docs/llms-full",
    name: "AASpriteStacker SDK Spec (llms-full.txt)",
    description:
      "Concise full-stack specification of @aastack/core, @aastack/blueprint, @aastack/kernel, @aastack/bridge, create-aastack, and @aastack/mcp.",
    mimeType: "text/plain",
  },
  {
    uri: "aastack://schemas/blueprint",
    name: "BlueprintSpec JSON Schema",
    description: "Draft 2020-12 JSON Schema for declarative voxel + 3D SDF BlueprintSpec assets.",
    mimeType: "application/json",
  },
  {
    uri: "aastack://schemas/scene",
    name: "SceneDocument JSON Schema",
    description: "Draft 2020-12 JSON Schema for AASpriteStacker SceneIR documents.",
    mimeType: "application/json",
  },
  {
    uri: VIEWPORT_APP_URI,
    name: "AASprite Live Viewport",
    description:
      "Interactive SEP-1865 MCP App live viewport displaying isometric/top-down scene preview, entity inspector, draw-call/VRAM/checksum telemetry, and interactive tick stepping.",
    mimeType: VIEWPORT_APP_MIME,
    _meta: {
      ui: {
        prefersBorder: false,
      },
    },
  },
];

const OFFLINE_AND_PERSIST_TOOLS = [
  {
    name: "aastack_compile_blueprint",
    description:
      "Validate, 3D-lint (floating voxel islands, socket bounds/proximity, mobile VRAM budget), and compile a declarative BlueprintSpec JSON into a VolumeAsset. Pass previewPng: true to attach a pure-Node 2x2 turntable PNG preview.",
    inputSchema: {
      type: "object",
      required: ["spec"],
      properties: {
        spec: BLUEPRINT_SPEC_SCHEMA,
        previewPng: {
          type: "boolean",
          description:
            "When true, software-render a 2x2 isometric turntable PNG in pure Node and attach it as an MCP image/png content block.",
        },
        previewCellSize: {
          type: "integer",
          minimum: 48,
          maximum: 192,
          description: "Per-cell pixel dimension for previewPng (48..192, default 96).",
        },
      },
    },
  },
  {
    name: "aastack_inspect_vox",
    description:
      "Parse a MagicaVoxel .vox file inside the workspace and return dimensions, solid voxel metrics, geometric lint diagnostics, and GPU 3D texture budget.",
    inputSchema: {
      type: "object",
      required: ["path"],
      properties: {
        path: { type: "string", description: "Workspace-relative path to a .vox file" },
        id: { type: "string", description: "Asset identifier" },
      },
    },
  },
  {
    name: "aastack_carve_4view",
    description:
      "Run the soft visual-hull 3D SDF carver (aa_views_to_slices.py) on a 4-view orthographic PNG to produce edge-dilated slices.png, sdf.png, normals.png, comparison preview, and interactive HTML viewer.",
    inputSchema: {
      type: "object",
      required: ["inputPng", "outputSlicesPng"],
      properties: {
        inputPng: { type: "string" },
        outputSlicesPng: { type: "string" },
        slices: { type: "number" },
        round: { type: "boolean" },
        previewPng: { type: "string" },
        sdfPng: { type: "string" },
      },
    },
  },
  {
    name: "aastack_validate_scene_ir",
    description:
      "Validate a SceneDocument IR (and optional ScenePatchOp[] list) against strict schemas, RenderStyle, dangling parentIds, and mobile GPU fill-rate budgets.",
    inputSchema: {
      type: "object",
      required: ["scene"],
      properties: {
        scene: SCENE_DOCUMENT_SCHEMA,
        patches: SCENE_PATCH_OPS_SCHEMA,
      },
    },
  },
  {
    name: "aastack_get_sdk_spec",
    description:
      "Return the concise llms-full.txt specification of @aastack/core, @aastack/blueprint, @aastack/bridge, and @aastack/mcp.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "aastack_live_sessions",
    description:
      "List all live WebGL2 browser tabs currently connected to the localhost @aastack/mcp WebSocket dev bridge (ws://127.0.0.1:<port>).",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "aastack_save_blueprint",
    description:
      "Validate, 3D-lint, and persist a BlueprintSpec as a clean Git-diffable JSON file inside the workspace.",
    inputSchema: {
      type: "object",
      required: ["path", "spec"],
      properties: {
        path: { type: "string", description: "Workspace-relative output path (e.g. assets/interceptor.blueprint.json)." },
        spec: BLUEPRINT_SPEC_SCHEMA,
      },
    },
  },
  {
    name: "aastack_export_scene",
    description:
      "Export the live connected browser tab's SceneDocument (or an explicit scene object) as a clean Git-diffable .scene.json file inside the workspace.",
    inputSchema: {
      type: "object",
      required: ["path"],
      properties: {
        path: { type: "string", description: "Workspace-relative output path (e.g. scenes/level1.scene.json)." },
        sessionId: { type: "string", description: "Optional live browser sessionId to export from." },
        scene: SCENE_DOCUMENT_SCHEMA,
      },
    },
  },
  {
    name: "aastack_simulate_playtest",
    description:
      "Run a deterministic headless @aastack/kernel GameApp simulation (1..3600 ticks, default 60), compiling optional BlueprintSpec assets, applying ScenePatchOps, injecting tick-scheduled inputs, optionally unstacking entities into dynamic physics slabs, evaluating assertions (including zeroNaN, minDisplacement, and audioPlayed), and returning deterministic checksum, entity transforms, active physics bodies, audio event log summary, and a compact ASCII top-down spatial radar.",
    inputSchema: {
      type: "object",
      properties: {
        seed: { type: "integer", description: "Deterministic PRNG seed (default 7)." },
        world: SCENE_DOCUMENT_SCHEMA,
        scene: SCENE_DOCUMENT_SCHEMA,
        blueprints: {
          type: "array",
          items: BLUEPRINT_SPEC_SCHEMA,
          description: "Optional BlueprintSpec assets to compile and register before simulation.",
        },
        patches: SCENE_PATCH_OPS_SCHEMA,
        inputs: {
          type: "array",
          description: "Optional tick-scheduled action inputs injected into GameApp.input.",
          items: {
            type: "object",
            required: ["tick", "action", "value"],
            properties: {
              tick: { type: "integer", minimum: 0 },
              action: { type: "string", minLength: 1 },
              value: { oneOf: [{ type: "number" }, { type: "boolean" }] },
            },
          },
        },
        audioCues: {
          type: "array",
          description: "Optional tick-scheduled audio cues triggered on GameApp.audio during playtest.",
          items: {
            type: "object",
            required: ["tick", "sound"],
            properties: {
              tick: { type: "integer", minimum: 0 },
              sound: { type: "string", minLength: 1 },
              volume: { type: "number", minimum: 0, maximum: 2 },
            },
          },
        },
        unstackEntityIds: {
          type: "array",
          items: { type: "string", minLength: 1 },
          description: "Optional entity IDs to burst into hardware-instanced dynamic slabs via unstackEntity().",
        },
        unstackOptions: {
          type: "object",
          properties: {
            slices: { type: "integer", minimum: 2, maximum: 32 },
            burstSpeed: { type: "number", minimum: 0 },
            liftSpeed: { type: "number" },
            spinSpeed: { type: "number", minimum: 0 },
            lifetime: { type: "number", minimum: 0 },
            originalAction: { type: "string", enum: ["hide", "remove", "keep"] },
          },
        },
        physics: {
          type: "object",
          properties: {
            gravity: { type: "array", items: { type: "number" }, minItems: 3, maxItems: 3 },
            groundY: { type: ["number", "null"] },
            useTerrain: { type: "boolean" },
            bodies: { type: "array", items: { type: "object" } },
          },
        },
        ticks: {
          type: "integer",
          minimum: 1,
          maximum: 3600,
          description: "Number of fixed simulation ticks to step (1..3600, default 60).",
        },
        assertions: {
          description:
            "Optional declarative post-simulation assertions (array of assertion rules or object with zeroNaN, minDisplacement, audioPlayed).",
          items: {
            type: "object",
            properties: {
              label: { type: "string" },
              kind: {
                type: "string",
                enum: [
                  "entityExists",
                  "entityMissing",
                  "entityCountMin",
                  "entityCountMax",
                  "visibleEntityCountMin",
                  "entityWithinBounds",
                  "entityMinY",
                  "entityMaxY",
                  "entityDistanceMax",
                  "physicsBodyCountMin",
                  "physicsBodyCountMax",
                  "checksumEquals",
                  "actionPressed",
                  "zeroNaN",
                  "minDisplacement",
                  "audioPlayed",
                ],
              },
              entityId: { type: "string" },
              otherEntityId: { type: "string" },
              action: { type: "string" },
              value: { type: "number" },
              minDist: { type: "number", minimum: 0 },
              expected: { type: "boolean" },
              zeroNaN: { type: "boolean" },
              minDisplacement: {
                type: "object",
                required: ["entityId", "minDist"],
                properties: {
                  entityId: { type: "string" },
                  minDist: { type: "number", minimum: 0 },
                },
              },
              audioPlayed: {
                type: "array",
                items: { type: "string" },
              },
              soundId: { type: "string" },
              min: { type: "array", items: { type: "number" }, minItems: 3, maxItems: 3 },
              max: { type: "array", items: { type: "number" }, minItems: 3, maxItems: 3 },
            },
          },
          properties: {
            zeroNaN: {
              type: "boolean",
              description: "Verify zero NaN/Infinity coordinates across all world entities and physics bodies (default true).",
            },
            minDisplacement: {
              type: "object",
              required: ["entityId", "minDist"],
              properties: {
                entityId: { type: "string" },
                minDist: { type: "number", minimum: 0 },
              },
              description: "Verify the specified entity moved at least minDist units from its spawn position.",
            },
            audioPlayed: {
              type: "array",
              items: { type: "string" },
              description: "Verify every listed sound ID appears in app.audio.getLog() during the playtest.",
            },
          },
        },
      },
    },
  },
  {
    name: "aastack_scaffold_project",
    description:
      "Scaffold a complete Vite + TypeScript AASpriteStacker game project (with optional @aastack/devtools and .mcp.json) strictly inside a workspace-relative target directory via create-aastack.",
    inputSchema: {
      type: "object",
      required: ["targetDir"],
      properties: {
        targetDir: {
          type: "string",
          minLength: 1,
          description: "Workspace-relative target directory for the scaffolded Vite + TS project.",
        },
        name: {
          type: "string",
          description: "Optional npm package name (defaults to targetDir folder name).",
        },
        template: {
          type: "string",
          enum: [...SCAFFOLD_TEMPLATES],
          description: "Starter template preset (default: unstack-arcade).",
        },
        engineVersion: {
          type: "string",
          description: "Optional semver range for @aastack/* dependencies.",
        },
        includeDevtools: {
          type: "boolean",
          description: "Include @aastack/devtools F3 overlay (default: true).",
        },
        includeMcpConfig: {
          type: "boolean",
          description: "Include .mcp.json pre-wired to @aastack/mcp (default: true).",
        },
      },
    },
  },
  {
    name: "aastack_live_viewport",
    description:
      "Open or update the interactive AASprite Live Viewport MCP App (2D isometric/top-down scene preview, entity bounding boxes, orientation arrows, sliceClip inspector, draw-call/VRAM/checksum telemetry, and Step +10 Ticks simulation). All arguments are optional; calling with {} launches a miniature preview diorama.",
    inputSchema: {
      type: "object",
      properties: {
        scene: SCENE_DOCUMENT_SCHEMA,
        world: SCENE_DOCUMENT_SCHEMA,
        blueprints: {
          type: "array",
          items: BLUEPRINT_SPEC_SCHEMA,
          description: "Optional BlueprintSpec assets to compile and register into the viewport scene.",
        },
        patches: SCENE_PATCH_OPS_SCHEMA,
        label: { type: "string", description: "Optional viewport display title." },
        seed: { type: "integer", description: "Deterministic seed (default 7)." },
        ticks: {
          type: "integer",
          minimum: 0,
          maximum: 600,
          description: "Optional headless simulation ticks to advance before previewing.",
        },
        sessionId: {
          type: "string",
          description: "Optional live browser bridge sessionId to snapshot if no explicit scene is provided.",
        },
      },
    },
    _meta: {
      ui: { resourceUri: VIEWPORT_APP_URI },
      "com.google.antigravity/ui": {
        entrypoints: [
          {
            type: "aux_pane",
            title: "AASprite Live Viewport",
            hideFloatingComposer: true,
          },
        ],
      },
    },
  },
];

const LIVE_TOOL_NAMES = new Set(ENGINE_TOOL_DEFINITIONS.map((t) => t.name));
const ALL_TOOLS = [...OFFLINE_AND_PERSIST_TOOLS, ...ENGINE_TOOL_DEFINITIONS];

let relayPromise: Promise<BridgeRelayHandle | null> | null = null;

function getRelay(): Promise<BridgeRelayHandle | null> {
  if (!relayPromise) {
    const port = Number(process.env.AASTACK_BRIDGE_PORT) || 8787;
    relayPromise = startBridgeRelay({ port }).catch(() => null);
  }
  return relayPromise;
}

function registerKnownPresetIfMissing(world: SceneWorld, assetId: string): boolean {
  if (world.getAsset(assetId)) return true;
  if (assetId === "fighter-jet") {
    world.registerAsset(compileBlueprint(createFighterJetBlueprint("fighter-jet")));
    return true;
  }
  if (assetId === "sky-gate") {
    world.registerAsset(compileBlueprint(createSkyGateBlueprint("sky-gate")));
    return true;
  }
  if (assetId === "cloud-0") {
    world.registerAsset(compileBlueprint(createCloudBlueprint(0, "cloud-0")));
    return true;
  }
  if (assetId === "cloud-1") {
    world.registerAsset(compileBlueprint(createCloudBlueprint(1, "cloud-1")));
    return true;
  }
  if (assetId === "cloud-2") {
    world.registerAsset(compileBlueprint(createCloudBlueprint(2, "cloud-2")));
    return true;
  }
  return false;
}

function ensureAssetForUnstack(world: SceneWorld, assetId: string): void {
  if (registerKnownPresetIfMissing(world, assetId)) return;
  const fallbackSpec: BlueprintSpec = {
    id: assetId,
    name: assetId,
    size: [8, 8, 8],
    voxelScale: 0.25,
    ops: [{ op: "box", min: [1, 1, 1], max: [6, 6, 6], color: [180, 200, 225] }],
  };
  world.registerAsset(compileBlueprint(fallbackSpec));
}

function buildDefaultViewportApp(seed: number): GameApp {
  const app = new GameApp({
    headless: true,
    seed,
    world: {
      seed,
      style: "miniature-daylight",
      aaMode: "voxel-dda",
      camera: {
        mode: "chase",
        pos: [0, 26, 36],
        target: [0, 10, -4],
        up: [0, 1, 0],
        fovDeg: 48,
        orthoSize: 24,
        near: 0.4,
        far: 600,
      },
    },
  });

  app.world.registerAsset(compileBlueprint(createFighterJetBlueprint("fighter-jet")));
  app.world.registerAsset(compileBlueprint(createSkyGateBlueprint("sky-gate")));
  app.world.registerAsset(compileBlueprint(createCloudBlueprint(0, "cloud-0")));

  app.world.applyPatch(
    [
      {
        op: "spawn",
        entity: {
          id: "interceptor-1",
          assetId: "fighter-jet",
          pos: [0, 12, 6],
          rot: [0, 0, 0, 1],
          scale: 1,
          tag: "player",
          visible: true,
        },
      },
      {
        op: "spawn",
        entity: {
          id: "gate-north",
          assetId: "sky-gate",
          pos: [0, 12, -14],
          rot: [0, 0, 0, 1],
          scale: 1,
          tag: "gate",
          visible: true,
        },
      },
      {
        op: "spawn",
        entity: {
          id: "wingman-east",
          assetId: "fighter-jet",
          pos: [12, 10, -4],
          rot: quatFromAxisAngle([0, 1, 0], 0.42),
          scale: 0.9,
          tag: "enemy",
          visible: true,
        },
      },
      {
        op: "spawn",
        entity: {
          id: "cloud-west",
          assetId: "cloud-0",
          pos: [-14, 15, -6],
          rot: [0, 0, 0, 1],
          scale: 0.85,
          tag: "cloud",
          visible: true,
        },
      },
      {
        op: "spawn",
        entity: {
          id: "slice-demo",
          assetId: "sky-gate",
          pos: [-9, 4, 8],
          rot: quatFromAxisAngle([0, 1, 0], -0.35),
          scale: 0.7,
          sliceClip: [0.25, 0.75],
          tag: "unstack-slab",
          visible: true,
        },
      },
    ],
    false,
  );

  return app;
}

function collectNonFiniteCoordinates(app: GameApp): string[] {
  const issues: string[] = [];
  for (const e of app.world.doc.entities) {
    if (!e.pos.every(Number.isFinite)) {
      issues.push(`entity:${e.id}.pos`);
    }
    if (!e.rot.every(Number.isFinite)) {
      issues.push(`entity:${e.id}.rot`);
    }
    if (typeof e.scale === "number") {
      if (!Number.isFinite(e.scale)) issues.push(`entity:${e.id}.scale`);
    } else if (!e.scale.every(Number.isFinite)) {
      issues.push(`entity:${e.id}.scale`);
    }
    if (e.sliceClip && !e.sliceClip.every(Number.isFinite)) {
      issues.push(`entity:${e.id}.sliceClip`);
    }
    if (e.bend && !e.bend.every(Number.isFinite)) {
      issues.push(`entity:${e.id}.bend`);
    }
  }
  for (const b of app.physics.listBodies()) {
    if (!b.pos.every(Number.isFinite)) issues.push(`body:${b.id}.pos`);
    if (!b.vel.every(Number.isFinite)) issues.push(`body:${b.id}.vel`);
    if (!b.rot.every(Number.isFinite)) issues.push(`body:${b.id}.rot`);
    if (!b.angVel.every(Number.isFinite)) issues.push(`body:${b.id}.angVel`);
  }
  return issues;
}

function normalizePlaytestAssertions(args: Record<string, unknown>): {
  list: PlaytestAssertion[];
  zeroNaNEnabled: boolean;
} {
  const list: PlaytestAssertion[] = [];
  let zeroNaNEnabled = true;

  const pushExpanded = (raw: PlaytestAssertion) => {
    if (!raw || typeof raw !== "object") return;
    if (typeof raw.kind === "string" && raw.kind.length > 0) {
      if (raw.kind === "zeroNaN" && (raw.zeroNaN === false || raw.expected === false)) {
        zeroNaNEnabled = false;
        return;
      }
      list.push(raw);
      return;
    }
    if (raw.zeroNaN !== undefined) {
      if (raw.zeroNaN === false) {
        zeroNaNEnabled = false;
      } else {
        list.push({ label: raw.label ?? "zeroNaN", kind: "zeroNaN", zeroNaN: true });
      }
    }
    if (raw.minDisplacement && typeof raw.minDisplacement === "object") {
      list.push({
        label: raw.label ?? `minDisplacement:${raw.minDisplacement.entityId}`,
        kind: "minDisplacement",
        minDisplacement: raw.minDisplacement,
      });
    }
    if (Array.isArray(raw.audioPlayed)) {
      list.push({
        label: raw.label ?? "audioPlayed",
        kind: "audioPlayed",
        audioPlayed: raw.audioPlayed,
      });
    }
  };

  if (Array.isArray(args.assertions)) {
    for (const item of args.assertions) {
      pushExpanded(item as PlaytestAssertion);
    }
  } else if (args.assertions && typeof args.assertions === "object") {
    const obj = args.assertions as PlaytestAssertionObject;
    if (obj.zeroNaN === false) {
      zeroNaNEnabled = false;
    } else {
      list.push({ label: "zeroNaN", kind: "zeroNaN", zeroNaN: true });
    }
    if (obj.minDisplacement && typeof obj.minDisplacement === "object") {
      list.push({
        label: `minDisplacement:${obj.minDisplacement.entityId}`,
        kind: "minDisplacement",
        minDisplacement: obj.minDisplacement,
      });
    }
    if (Array.isArray(obj.audioPlayed)) {
      list.push({
        label: "audioPlayed",
        kind: "audioPlayed",
        audioPlayed: obj.audioPlayed,
      });
    }
    if (Array.isArray(obj.checks)) {
      for (const item of obj.checks) {
        pushExpanded(item);
      }
    }
  }

  if (typeof args.zeroNaN === "boolean") {
    if (args.zeroNaN === false) {
      zeroNaNEnabled = false;
    } else if (!list.some((a) => a.kind === "zeroNaN")) {
      list.push({ label: "zeroNaN", kind: "zeroNaN", zeroNaN: true });
    }
  }
  if (args.minDisplacement && typeof args.minDisplacement === "object") {
    const md = args.minDisplacement as PlaytestMinDisplacementSpec;
    list.push({
      label: `minDisplacement:${md.entityId}`,
      kind: "minDisplacement",
      minDisplacement: md,
    });
  }
  if (Array.isArray(args.audioPlayed)) {
    list.push({
      label: "audioPlayed",
      kind: "audioPlayed",
      audioPlayed: args.audioPlayed as string[],
    });
  }

  return { list, zeroNaNEnabled };
}

function evaluatePlaytestAssertions(
  app: GameApp,
  checksum: number,
  assertions: PlaytestAssertion[],
  ctx: {
    initialEntityPos: Map<string, [number, number, number]>;
    initialBodyPos: Map<string, [number, number, number]>;
    nanIssues: string[];
    audioCounts: Map<string, number>;
  },
): {
  passed: boolean;
  total: number;
  passedCount: number;
  failedCount: number;
  results: Array<{ label: string; kind: string; passed: boolean; detail: string }>;
} {
  const results: Array<{ label: string; kind: string; passed: boolean; detail: string }> = [];
  const bodiesCount = app.physics.listBodies().length;
  const visibleCount = app.world.doc.entities.filter((e) => e.visible !== false).length;

  for (let i = 0; i < assertions.length; i++) {
    const a = assertions[i];
    const kind = String(a.kind ?? "");
    const label = a.label || `${kind}#${i + 1}`;
    let passed = false;
    let detail = "";

    if (kind === "entityExists") {
      const ent = a.entityId ? app.world.getEntity(a.entityId) : undefined;
      passed = Boolean(ent);
      detail = ent
        ? `Entity "${a.entityId}" exists at [${ent.pos.map((n) => n.toFixed(2)).join(", ")}] (visible=${ent.visible !== false}).`
        : `Entity "${a.entityId ?? ""}" not found.`;
    } else if (kind === "entityMissing") {
      const ent = a.entityId ? app.world.getEntity(a.entityId) : undefined;
      passed = !ent;
      detail = passed
        ? `Entity "${a.entityId ?? ""}" is absent as expected.`
        : `Entity "${a.entityId}" unexpectedly exists.`;
    } else if (kind === "entityCountMin" || kind === "minEntityCount") {
      const minVal = Number(a.value ?? 0);
      passed = app.world.doc.entities.length >= minVal;
      detail = `entityCount=${app.world.doc.entities.length} (expected >= ${minVal}).`;
    } else if (kind === "entityCountMax" || kind === "maxEntityCount") {
      const maxVal = Number(a.value ?? 0);
      passed = app.world.doc.entities.length <= maxVal;
      detail = `entityCount=${app.world.doc.entities.length} (expected <= ${maxVal}).`;
    } else if (kind === "visibleEntityCountMin") {
      const minVal = Number(a.value ?? 0);
      passed = visibleCount >= minVal;
      detail = `visibleEntityCount=${visibleCount} (expected >= ${minVal}).`;
    } else if (kind === "entityWithinBounds") {
      const ent = a.entityId ? app.world.getEntity(a.entityId) : undefined;
      if (!ent || !Array.isArray(a.min) || !Array.isArray(a.max)) {
        passed = false;
        detail = `Missing entity "${a.entityId ?? ""}" or invalid min/max bounds.`;
      } else {
        passed =
          ent.pos[0] >= a.min[0] && ent.pos[0] <= a.max[0] &&
          ent.pos[1] >= a.min[1] && ent.pos[1] <= a.max[1] &&
          ent.pos[2] >= a.min[2] && ent.pos[2] <= a.max[2];
        detail = `pos=[${ent.pos.map((n) => n.toFixed(2)).join(", ")}], bounds=[${a.min.join(",")}]..[${a.max.join(",")}].`;
      }
    } else if (kind === "entityMinY") {
      const ent = a.entityId ? app.world.getEntity(a.entityId) : undefined;
      const minY = Number(a.value ?? 0);
      passed = Boolean(ent && ent.pos[1] >= minY);
      detail = ent
        ? `entity "${a.entityId}" y=${ent.pos[1].toFixed(3)} (expected >= ${minY}).`
        : `Entity "${a.entityId ?? ""}" not found.`;
    } else if (kind === "entityMaxY") {
      const ent = a.entityId ? app.world.getEntity(a.entityId) : undefined;
      const maxY = Number(a.value ?? 0);
      passed = Boolean(ent && ent.pos[1] <= maxY);
      detail = ent
        ? `entity "${a.entityId}" y=${ent.pos[1].toFixed(3)} (expected <= ${maxY}).`
        : `Entity "${a.entityId ?? ""}" not found.`;
    } else if (kind === "entityDistanceMax") {
      const entA = a.entityId ? app.world.getEntity(a.entityId) : undefined;
      const entB = a.otherEntityId ? app.world.getEntity(a.otherEntityId) : undefined;
      const maxD = Number(a.value ?? 0);
      if (!entA || !entB) {
        passed = false;
        detail = `Missing entity for distance check ("${a.entityId ?? ""}", "${a.otherEntityId ?? ""}").`;
      } else {
        const d = Math.hypot(
          entA.pos[0] - entB.pos[0],
          entA.pos[1] - entB.pos[1],
          entA.pos[2] - entB.pos[2],
        );
        passed = d <= maxD;
        detail = `distance=${d.toFixed(3)} (expected <= ${maxD}).`;
      }
    } else if (kind === "physicsBodyCountMin" || kind === "minPhysicsBodies") {
      const minVal = Number(a.value ?? 0);
      passed = bodiesCount >= minVal;
      detail = `activePhysicsBodyCount=${bodiesCount} (expected >= ${minVal}).`;
    } else if (kind === "physicsBodyCountMax" || kind === "maxPhysicsBodies") {
      const maxVal = Number(a.value ?? 0);
      passed = bodiesCount <= maxVal;
      detail = `activePhysicsBodyCount=${bodiesCount} (expected <= ${maxVal}).`;
    } else if (kind === "checksumEquals") {
      const expectedSum = Number(a.value ?? 0) >>> 0;
      passed = (checksum >>> 0) === expectedSum;
      detail = `checksum=${checksum >>> 0} (expected ${expectedSum}).`;
    } else if (kind === "actionPressed") {
      const act = String(a.action ?? "");
      const want = a.expected !== undefined ? Boolean(a.expected) : true;
      const got = app.input.pressed(act);
      passed = got === want;
      detail = `action "${act}" pressed=${got} (expected ${want}).`;
    } else if (kind === "zeroNaN") {
      passed = ctx.nanIssues.length === 0;
      detail = passed
        ? `All ${app.world.doc.entities.length} entities and ${bodiesCount} physics bodies have finite coordinates.`
        : `Found ${ctx.nanIssues.length} non-finite fields: ${ctx.nanIssues.slice(0, 8).join(", ")}.`;
    } else if (kind === "minDisplacement") {
      const targetId = String(a.minDisplacement?.entityId ?? a.entityId ?? "");
      const minDist = Number(a.minDisplacement?.minDist ?? a.minDist ?? a.value ?? 0);
      const ent = targetId ? app.world.getEntity(targetId) : undefined;
      const body = targetId ? app.physics.getBody(targetId) : undefined;
      const startEnt = ctx.initialEntityPos.get(targetId);
      const startBody = ctx.initialBodyPos.get(targetId);
      if (ent && startEnt) {
        const dist = Math.hypot(
          ent.pos[0] - startEnt[0],
          ent.pos[1] - startEnt[1],
          ent.pos[2] - startEnt[2],
        );
        passed = Number.isFinite(dist) && dist >= minDist;
        detail = `entity "${targetId}" displacement=${dist.toFixed(3)} (expected >= ${minDist}).`;
      } else if (body && startBody) {
        const dist = Math.hypot(
          body.pos[0] - startBody[0],
          body.pos[1] - startBody[1],
          body.pos[2] - startBody[2],
        );
        passed = Number.isFinite(dist) && dist >= minDist;
        detail = `body "${targetId}" displacement=${dist.toFixed(3)} (expected >= ${minDist}).`;
      } else {
        passed = false;
        detail = `Entity/body "${targetId}" not found or missing spawn position.`;
      }
    } else if (kind === "audioPlayed") {
      const requiredSounds = Array.isArray(a.audioPlayed)
        ? a.audioPlayed.map((s) => String(s))
        : (typeof a.soundId === "string" && a.soundId.length > 0 ? [a.soundId] : []);
      const missing = requiredSounds.filter((sid) => !ctx.audioCounts.has(sid));
      passed = missing.length === 0;
      detail = passed
        ? `All required sounds played: [${requiredSounds.join(", ")}].`
        : `Missing required audio events: [${missing.join(", ")}] (played: [${Array.from(ctx.audioCounts.keys()).join(", ")}]).`;
    } else {
      passed = false;
      detail = `Unknown assertion kind "${kind}".`;
    }

    results.push({ label, kind, passed, detail });
  }

  const passedCount = results.filter((r) => r.passed).length;
  return {
    passed: passedCount === results.length,
    total: results.length,
    passedCount,
    failedCount: results.length - passedCount,
    results,
  };
}

async function formatLiveResultToMcp(
  res: EngineToolResult,
  workspaceRoot: string,
  savePath?: string,
): Promise<McpToolCallResult> {
  const content: McpContentBlock[] = [];
  const savedFiles: string[] = [];

  if (res.images && res.images.length > 0) {
    for (let i = 0; i < res.images.length; i++) {
      const img = res.images[i];
      if (savePath && i === 0) {
        const outPath = resolveSafeWorkspacePath(savePath, workspaceRoot);
        await mkdir(dirname(outPath), { recursive: true });
        await writeFile(outPath, Buffer.from(img.base64, "base64"));
        savedFiles.push(relative(workspaceRoot, outPath));
      }
      content.push({
        type: "image",
        data: img.base64,
        mimeType: img.mimeType,
      });
    }
  }

  const textPayload = {
    ok: res.ok,
    ...(res.summary ? { summary: res.summary } : {}),
    ...(res.error ? { error: res.error } : {}),
    ...(savedFiles.length > 0 ? { savedFiles } : {}),
    ...(res.data ? { data: res.data } : {}),
    ...(res.diagnostics && res.diagnostics.length > 0 ? { diagnostics: res.diagnostics } : {}),
  };
  content.push({ type: "text", text: JSON.stringify(textPayload, null, 2) });
  return { ...(res.ok ? {} : { isError: true }), content };
}

async function handleToolCall(
  name: string,
  args: Record<string, unknown>,
  workspaceRoot: string,
): Promise<McpToolCallResult> {
  const okJson = (payload: unknown, isError = false, structuredContent?: unknown): McpToolCallResult => ({
    ...(isError ? { isError: true } : {}),
    content: [{ type: "text" as const, text: JSON.stringify(payload, null, 2) }],
    ...(structuredContent !== undefined ? { structuredContent } : {}),
  });

  if (name === "aastack_compile_blueprint") {
    const schemaDiags = validateBlueprintSpec(args.spec);
    if (schemaDiags.some((d) => d.severity === "error")) {
      return okJson({ ok: false, diagnostics: schemaDiags }, true);
    }
    const spec = args.spec as BlueprintSpec;
    const asset = compileBlueprint(spec);
    const report = lintVolumeAsset(asset);

    if (args.previewPng === true) {
      const rawCellSize =
        typeof args.previewCellSize === "number" && Number.isFinite(args.previewCellSize)
          ? Math.floor(args.previewCellSize)
          : 96;
      const cellSize = Math.max(48, Math.min(192, rawCellSize));
      const preview = renderVolumeTurntablePng(asset, { cellSize });
      const summaryPayload = {
        ok: report.ok,
        id: asset.id,
        hash: asset.hash,
        ...report.metrics,
        diagnostics: report.diagnostics,
        preview: {
          width: preview.width,
          height: preview.height,
          byteLength: preview.png.byteLength,
        },
      };
      return {
        ...(report.ok ? {} : { isError: true }),
        content: [
          { type: "text", text: JSON.stringify(summaryPayload, null, 2) },
          { type: "image", mimeType: "image/png", data: preview.base64 },
        ],
      };
    }

    return okJson(
      {
        ok: report.ok,
        id: asset.id,
        hash: asset.hash,
        ...report.metrics,
        diagnostics: report.diagnostics,
      },
      !report.ok,
    );
  }

  if (name === "aastack_inspect_vox") {
    const filePath = resolveSafeWorkspacePath(String(args.path ?? ""), workspaceRoot);
    const buf = await readFile(filePath);
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    const asset = parseVox(ab, { id: String(args.id ?? "vox-asset") });
    const report = lintVolumeAsset(asset);
    return okJson({
      ok: report.ok,
      id: asset.id,
      hash: asset.hash,
      ...report.metrics,
      diagnostics: report.diagnostics,
    });
  }

  if (name === "aastack_carve_4view") {
    const script = resolve(REPO_ROOT, "skills/aa-sprite-stacking/scripts/aa_views_to_slices.py");
    const pyBin = resolve(REPO_ROOT, ".venv/bin/python");
    const inPng = resolveSafeWorkspacePath(String(args.inputPng ?? ""), workspaceRoot);
    const outSlices = resolveSafeWorkspacePath(String(args.outputSlicesPng ?? ""), workspaceRoot);
    const cliArgs = [script, inPng, outSlices];
    if (typeof args.slices === "number") cliArgs.push("--slices", String(args.slices));
    if (args.round) cliArgs.push("--round");
    if (args.previewPng) cliArgs.push("--preview", resolveSafeWorkspacePath(String(args.previewPng), workspaceRoot));
    if (args.sdfPng) cliArgs.push("--sdf", resolveSafeWorkspacePath(String(args.sdfPng), workspaceRoot));
    const { stdout, stderr } = await execFileAsync(pyBin, cliArgs, { timeout: 60_000 });
    return okJson({ ok: true, stdout: stdout.trim(), stderr: stderr.trim() });
  }

  if (name === "aastack_validate_scene_ir") {
    const docDiags = validateSceneDocument(args.scene);
    const patchDiags = Array.isArray(args.patches) ? validateScenePatchOps(args.patches) : [];
    const schemaErrors = [...docDiags, ...patchDiags].filter((d) => d.severity === "error");
    if (schemaErrors.length > 0) {
      return okJson({ ok: false, diagnostics: [...docDiags, ...patchDiags] }, true);
    }
    const world = new SceneWorld(args.scene as Partial<SceneDocument>);
    if (Array.isArray(args.patches)) {
      world.applyPatch(args.patches as ScenePatchOp[]);
    }
    const diagnostics = [...docDiags, ...patchDiags, ...lintSceneWorld(world, false)];
    const ok = !diagnostics.some((d) => d.severity === "error");
    return okJson({
      ok,
      entityCount: world.doc.entities.length,
      ribbonCount: world.doc.ribbons.length,
      cameraMode: world.doc.camera.mode,
      style: world.doc.style,
      diagnostics,
      warnings: diagnostics.map((d) => d.message),
    });
  }

  if (name === "aastack_get_sdk_spec") {
    const specText = await readLlmsFullSpec(workspaceRoot);
    return okJson({ ok: true, spec: specText });
  }

  if (name === "aastack_save_blueprint") {
    const schemaDiags = validateBlueprintSpec(args.spec);
    if (schemaDiags.some((d) => d.severity === "error")) {
      return okJson({ ok: false, error: "BlueprintSpec failed validation; file not written.", diagnostics: schemaDiags }, true);
    }
    const spec = args.spec as BlueprintSpec;
    const asset = compileBlueprint(spec);
    const report = lintVolumeAsset(asset);
    if (!report.ok) {
      return okJson({ ok: false, error: "BlueprintSpec failed geometric lint; file not written.", diagnostics: report.diagnostics }, true);
    }
    const outPath = resolveSafeWorkspacePath(String(args.path ?? ""), workspaceRoot);
    await mkdir(dirname(outPath), { recursive: true });
    await writeFile(outPath, JSON.stringify(spec, null, 2) + "\n", "utf-8");
    return okJson({
      ok: true,
      savedPath: relative(workspaceRoot, outPath),
      id: asset.id,
      hash: asset.hash,
      metrics: report.metrics,
      diagnostics: report.diagnostics,
    });
  }

  if (name === "aastack_export_scene") {
    let sceneObj: unknown = args.scene;
    if (!sceneObj) {
      const relay = await getRelay();
      if (!relay) {
        return okJson({ ok: false, error: "Bridge relay unavailable and no explicit scene provided." }, true);
      }
      const snapRes = await relay.callLiveTool(
        "aastack_live_snapshot",
        {},
        typeof args.sessionId === "string" ? args.sessionId : undefined,
      );
      if (!snapRes.ok || typeof snapRes.data?.snapshot !== "string") {
        return okJson({ ok: false, error: snapRes.error || "Failed to snapshot live browser scene." }, true);
      }
      sceneObj = JSON.parse(snapRes.data.snapshot);
    }
    const diags = validateSceneDocument(sceneObj);
    if (diags.some((d) => d.severity === "error")) {
      return okJson({ ok: false, error: "SceneDocument validation failed; file not written.", diagnostics: diags }, true);
    }
    const outPath = resolveSafeWorkspacePath(String(args.path ?? ""), workspaceRoot);
    await mkdir(dirname(outPath), { recursive: true });
    await writeFile(outPath, JSON.stringify(sceneObj, null, 2) + "\n", "utf-8");
    return okJson({
      ok: true,
      savedPath: relative(workspaceRoot, outPath),
      diagnostics: diags,
    });
  }

  if (name === "aastack_simulate_playtest") {
    const rawWorld = (args.world ?? args.scene) as Partial<SceneDocument> | undefined;
    if (rawWorld !== undefined) {
      const docDiags = validateSceneDocument(rawWorld);
      if (docDiags.some((d) => d.severity === "error")) {
        return okJson({ ok: false, error: "SceneDocument validation failed.", diagnostics: docDiags }, true);
      }
    }

    if (Array.isArray(args.patches) && args.patches.length > 0) {
      const patchDiags = validateScenePatchOps(args.patches);
      if (patchDiags.some((d) => d.severity === "error")) {
        return okJson({ ok: false, error: "ScenePatchOps validation failed.", diagnostics: patchDiags }, true);
      }
    }

    const compiledBlueprints: BlueprintSpec[] = [];
    if (Array.isArray(args.blueprints)) {
      for (const rawBp of args.blueprints) {
        const bpDiags = validateBlueprintSpec(rawBp);
        if (bpDiags.some((d) => d.severity === "error")) {
          return okJson({ ok: false, error: "BlueprintSpec validation failed.", diagnostics: bpDiags }, true);
        }
        compiledBlueprints.push(rawBp as BlueprintSpec);
      }
    }

    const rawTicks = typeof args.ticks === "number" && Number.isFinite(args.ticks) ? Math.floor(args.ticks) : 60;
    const ticks = Math.max(1, Math.min(3600, rawTicks));
    const seed = typeof args.seed === "number" && Number.isFinite(args.seed)
      ? Math.floor(args.seed)
      : (typeof rawWorld?.seed === "number" ? Math.floor(rawWorld.seed) : 7);

    const rawPhysics = (args.physics && typeof args.physics === "object" ? args.physics : undefined) as
      | (PhysicsWorldOptions & { bodies?: CreateBodyOptions[] })
      | undefined;

    const app = new GameApp({
      headless: true,
      seed,
      world: rawWorld ? { ...rawWorld, seed } : { seed },
      physics: rawPhysics
        ? {
            gravity: rawPhysics.gravity as Vec3 | undefined,
            groundY: rawPhysics.groundY,
            useTerrain: rawPhysics.useTerrain,
          }
        : undefined,
    });

    try {
      if (rawWorld && typeof rawWorld.tick === "number" && rawWorld.tick > 0) {
        app.loop.reset(rawWorld.tick);
      }

      for (const spec of compiledBlueprints) {
        app.world.registerAsset(compileBlueprint(spec));
      }

      if (Array.isArray(args.patches) && args.patches.length > 0) {
        app.world.applyPatch(args.patches as ScenePatchOp[], false);
      }

      // Auto-register any built-in presets referenced by entities so bounds, VRAM, and unstack work seamlessly
      for (const ent of app.world.doc.entities) {
        registerKnownPresetIfMissing(app.world, ent.assetId);
      }

      if (rawPhysics && Array.isArray(rawPhysics.bodies)) {
        for (const bodySpec of rawPhysics.bodies) {
          if (bodySpec && typeof bodySpec === "object" && typeof bodySpec.id === "string" && bodySpec.shape && Array.isArray(bodySpec.pos)) {
            app.physics.addBody(bodySpec);
          }
        }
      }

      const unstacked: Array<{ entityId: string; slabIds: string[] }> = [];
      if (Array.isArray(args.unstackEntityIds) && args.unstackEntityIds.length > 0) {
        const unstackOpts = (args.unstackOptions && typeof args.unstackOptions === "object"
          ? args.unstackOptions
          : {}) as UnstackOptions;
        for (const rawId of args.unstackEntityIds) {
          const entityId = String(rawId ?? "");
          const ent = app.world.getEntity(entityId);
          if (!ent) {
            unstacked.push({ entityId, slabIds: [] });
            continue;
          }
          ensureAssetForUnstack(app.world, ent.assetId);
          const res = unstackEntity(app.world, app.physics, entityId, {
            ...unstackOpts,
            rng: app.rng.sim,
          });
          if (res.slabIds.length > 0) {
            app.audio.playSynth("unstack");
          }
          unstacked.push({ entityId, slabIds: res.slabIds });
        }
      }

      const initialEntityPos = new Map<string, [number, number, number]>();
      for (const ent of app.world.doc.entities) {
        initialEntityPos.set(ent.id, [ent.pos[0], ent.pos[1], ent.pos[2]]);
      }
      const initialBodyPos = new Map<string, [number, number, number]>();
      for (const body of app.physics.listBodies()) {
        initialBodyPos.set(body.id, [body.pos[0], body.pos[1], body.pos[2]]);
      }

      const inputEvents: PlaytestInputEvent[] = Array.isArray(args.inputs)
        ? args.inputs
            .filter(
              (ev): ev is PlaytestInputEvent =>
                Boolean(ev) &&
                typeof ev === "object" &&
                typeof (ev as PlaytestInputEvent).tick === "number" &&
                typeof (ev as PlaytestInputEvent).action === "string",
            )
            .map((ev) => ({
              tick: Math.max(0, Math.floor(ev.tick)),
              action: ev.action,
              value: ev.value,
            }))
        : [];

      const inputsByTick = new Map<number, PlaytestInputEvent[]>();
      for (const ev of inputEvents) {
        const list = inputsByTick.get(ev.tick) ?? [];
        list.push(ev);
        inputsByTick.set(ev.tick, list);
      }

      const audioCuesByTick = new Map<number, PlaytestAudioCue[]>();
      if (Array.isArray(args.audioCues)) {
        for (const rawCue of args.audioCues) {
          if (
            rawCue &&
            typeof rawCue === "object" &&
            typeof (rawCue as PlaytestAudioCue).tick === "number" &&
            typeof (rawCue as PlaytestAudioCue).sound === "string"
          ) {
            const cue = rawCue as PlaytestAudioCue;
            const cueTick = Math.max(0, Math.floor(cue.tick));
            const list = audioCuesByTick.get(cueTick) ?? [];
            list.push({ tick: cueTick, sound: cue.sound, volume: cue.volume });
            audioCuesByTick.set(cueTick, list);
          }
        }
      }

      let inputsApplied = 0;
      const startTick = app.loop.tick;

      // Apply tick-0 inputs and audio cues before stepping tick 1
      const tickZeroInputs = inputsByTick.get(0);
      if (tickZeroInputs) {
        for (const ev of tickZeroInputs) {
          app.input.injectAction(ev.action, ev.value);
          inputsApplied += 1;
        }
      }
      const tickZeroAudio = audioCuesByTick.get(0);
      if (tickZeroAudio) {
        for (const cue of tickZeroAudio) {
          app.audio.play(cue.sound, cue.volume !== undefined ? { volume: cue.volume } : undefined);
        }
      }

      for (let stepIdx = 1; stepIdx <= ticks; stepIdx++) {
        const stepInputs = inputsByTick.get(stepIdx);
        if (stepInputs) {
          for (const ev of stepInputs) {
            app.input.injectAction(ev.action, ev.value);
            inputsApplied += 1;
          }
        }
        const stepAudio = audioCuesByTick.get(stepIdx);
        if (stepAudio) {
          for (const cue of stepAudio) {
            app.audio.play(cue.sound, cue.volume !== undefined ? { volume: cue.volume } : undefined);
          }
        }
        const absoluteTick = startTick + stepIdx;
        if (absoluteTick !== stepIdx) {
          const absInputs = inputsByTick.get(absoluteTick);
          if (absInputs) {
            for (const ev of absInputs) {
              app.input.injectAction(ev.action, ev.value);
              inputsApplied += 1;
            }
          }
          const absAudio = audioCuesByTick.get(absoluteTick);
          if (absAudio) {
            for (const cue of absAudio) {
              app.audio.play(cue.sound, cue.volume !== undefined ? { volume: cue.volume } : undefined);
            }
          }
        }
        app.stepTicks(1);
      }

      const checksum = app.checksum() >>> 0;
      const checksumHex = "0x" + checksum.toString(16).padStart(8, "0");
      const activePhysicsBodyCount = app.physics.listBodies().length;
      const radar = renderAsciiSpatialRadar(app.world);
      const structured = buildViewportStructuredContent(app.world, {
        checksum,
        ticks,
        label: "Headless Playtest",
      });

      const audioLog = app.audio.getLog();
      const audioCounts = new Map<string, number>();
      let audioLogCount = 0;
      for (const entry of audioLog) {
        if (entry.kind === "bus") continue;
        audioLogCount += 1;
        audioCounts.set(entry.id, (audioCounts.get(entry.id) ?? 0) + 1);
      }
      const audioEvents = Array.from(audioCounts.entries()).map(([id, count]) => ({ id, count }));

      const nanIssues = collectNonFiniteCoordinates(app);
      const { list: normalizedAssertions, zeroNaNEnabled } = normalizePlaytestAssertions(args);

      const assertionSummary =
        normalizedAssertions.length > 0
          ? evaluatePlaytestAssertions(app, checksum, normalizedAssertions, {
              initialEntityPos,
              initialBodyPos,
              nanIssues,
              audioCounts,
            })
          : undefined;

      const zeroNaNOk = !zeroNaNEnabled || nanIssues.length === 0;
      const allPassed = (assertionSummary ? assertionSummary.passed : true) && zeroNaNOk;
      const payload = {
        ok: allPassed,
        seed,
        ticks,
        tick: app.loop.tick,
        time: Number(app.world.doc.time.toFixed(4)),
        checksum,
        checksumHex,
        zeroNaN: nanIssues.length === 0,
        entityCount: app.world.doc.entities.length,
        visibleEntityCount: app.world.doc.entities.filter((e) => e.visible !== false).length,
        activePhysicsBodyCount,
        inputsApplied,
        audioLogCount,
        audioEvents,
        ...(unstacked.length > 0 ? { unstacked } : {}),
        entities: app.world.doc.entities.map((e) => ({
          id: e.id,
          assetId: e.assetId,
          tag: e.tag ?? "prop",
          visible: e.visible !== false,
          pos: [Number(e.pos[0].toFixed(3)), Number(e.pos[1].toFixed(3)), Number(e.pos[2].toFixed(3))],
          rot: [
            Number(e.rot[0].toFixed(4)),
            Number(e.rot[1].toFixed(4)),
            Number(e.rot[2].toFixed(4)),
            Number(e.rot[3].toFixed(4)),
          ],
          scale: e.scale,
          ...(e.sliceClip ? { sliceClip: e.sliceClip } : {}),
        })),
        radar,
        ...(assertionSummary ? { assertions: assertionSummary } : {}),
      };

      return okJson(payload, !allPassed, structured);
    } finally {
      app.dispose();
    }
  }

  if (name === "aastack_scaffold_project") {
    const rawTargetDir = String(args.targetDir ?? "");
    const safeDir = resolveSafeWorkspacePath(rawTargetDir, workspaceRoot);
    const projectName =
      typeof args.name === "string" && args.name.trim().length > 0
        ? args.name.trim()
        : basename(safeDir) || "aastack-game";
    const template =
      typeof args.template === "string" && args.template.length > 0
        ? (args.template as ScaffoldTemplate)
        : "unstack-arcade";
    const result = await scaffoldProjectToDir(safeDir, {
      name: projectName,
      template,
      engineVersion: typeof args.engineVersion === "string" ? args.engineVersion : undefined,
      includeDevtools: typeof args.includeDevtools === "boolean" ? args.includeDevtools : true,
      includeMcpConfig: typeof args.includeMcpConfig === "boolean" ? args.includeMcpConfig : true,
    });
    return okJson({
      ok: true,
      dir: relative(workspaceRoot, result.dir) || ".",
      absoluteDir: result.dir,
      packageName: normalizePackageName(projectName),
      template,
      fileCount: result.files.length,
      files: result.files,
    });
  }

  if (name === "aastack_live_viewport") {
    const seed = typeof args.seed === "number" && Number.isFinite(args.seed) ? Math.floor(args.seed) : 7;
    const label = typeof args.label === "string" && args.label.trim().length > 0
      ? args.label.trim()
      : "AASprite Live Viewport";
    const rawTicks = typeof args.ticks === "number" && Number.isFinite(args.ticks)
      ? Math.max(0, Math.min(600, Math.floor(args.ticks)))
      : 0;

    let explicitScene = (args.scene ?? args.world) as Partial<SceneDocument> | undefined;

    if (!explicitScene && typeof args.sessionId === "string" && args.sessionId.trim().length > 0) {
      const relay = await getRelay();
      if (relay) {
        const snapRes = await relay.callLiveTool("aastack_live_snapshot", {}, args.sessionId);
        if (snapRes.ok && typeof snapRes.data?.snapshot === "string") {
          explicitScene = JSON.parse(snapRes.data.snapshot) as Partial<SceneDocument>;
        }
      }
    }

    if (explicitScene !== undefined) {
      const docDiags = validateSceneDocument(explicitScene);
      if (docDiags.some((d) => d.severity === "error")) {
        return okJson({ ok: false, error: "SceneDocument validation failed.", diagnostics: docDiags }, true);
      }
    }

    if (Array.isArray(args.patches) && args.patches.length > 0) {
      const patchDiags = validateScenePatchOps(args.patches);
      if (patchDiags.some((d) => d.severity === "error")) {
        return okJson({ ok: false, error: "ScenePatchOps validation failed.", diagnostics: patchDiags }, true);
      }
    }

    const compiledBlueprints: BlueprintSpec[] = [];
    if (Array.isArray(args.blueprints)) {
      for (const rawBp of args.blueprints) {
        const bpDiags = validateBlueprintSpec(rawBp);
        if (bpDiags.some((d) => d.severity === "error")) {
          return okJson({ ok: false, error: "BlueprintSpec validation failed.", diagnostics: bpDiags }, true);
        }
        compiledBlueprints.push(rawBp as BlueprintSpec);
      }
    }

    const app = explicitScene
      ? new GameApp({ headless: true, seed, world: { ...explicitScene, seed } })
      : buildDefaultViewportApp(seed);

    try {
      for (const spec of compiledBlueprints) {
        app.world.registerAsset(compileBlueprint(spec));
      }
      if (Array.isArray(args.patches) && args.patches.length > 0) {
        app.world.applyPatch(args.patches as ScenePatchOp[], false);
      }
      for (const ent of app.world.doc.entities) {
        registerKnownPresetIfMissing(app.world, ent.assetId);
      }
      if (rawTicks > 0) {
        app.stepTicks(rawTicks);
      }

      const checksum = app.checksum() >>> 0;
      const structuredContent = buildViewportStructuredContent(app.world, {
        checksum,
        ticks: rawTicks,
        label,
      });
      const radar = renderAsciiSpatialRadar(app.world);
      const summaryLines = [
        `${label} (${structuredContent.style} / ${structuredContent.aaMode})`,
        `Entities: ${structuredContent.stats.visibleEntities}/${structuredContent.stats.entityCount} | Draw Calls: ~${structuredContent.stats.estimatedDrawCalls} | VRAM: ${structuredContent.stats.estimatedVramKB} KB | Tick: ${structuredContent.sim.tick} | Checksum: ${structuredContent.sim.checksumHex}`,
        "",
        radar,
      ];

      return {
        content: [{ type: "text", text: summaryLines.join("\n") }],
        structuredContent,
      };
    } finally {
      app.dispose();
    }
  }

  if (name === "aastack_live_sessions") {
    const relay = await getRelay();
    if (!relay) {
      return okJson({ ok: false, error: "Failed to initialize localhost WebSocket bridge relay." }, true);
    }
    const sessions = await relay.listSessions();
    return okJson({
      ok: true,
      relayUrl: `ws://127.0.0.1:${relay.port}`,
      relayMode: relay.mode,
      count: sessions.length,
      sessions,
    });
  }

  if (LIVE_TOOL_NAMES.has(name)) {
    const relay = await getRelay();
    if (!relay) {
      return okJson({ ok: false, error: "Failed to initialize localhost WebSocket bridge relay." }, true);
    }
    const sessionId = typeof args.sessionId === "string" ? args.sessionId : undefined;
    const savePath = typeof args.savePath === "string" ? args.savePath : undefined;
    const res = await relay.callLiveTool(name, args, sessionId);
    return formatLiveResultToMcp(res, workspaceRoot, savePath);
  }

  throw new Error(`Unknown tool: ${name}`);
}

async function handleResourceRead(
  uri: string,
  workspaceRoot: string,
): Promise<{
  contents: Array<{
    uri: string;
    mimeType: string;
    text: string;
    _meta?: Record<string, unknown>;
  }>;
}> {
  if (uri === "aastack://docs/llms-full") {
    const specText = await readLlmsFullSpec(workspaceRoot);
    return {
      contents: [
        {
          uri,
          mimeType: "text/plain",
          text: specText,
        },
      ],
    };
  }
  if (uri === "aastack://schemas/blueprint") {
    return {
      contents: [
        {
          uri,
          mimeType: "application/json",
          text: JSON.stringify(BLUEPRINT_SPEC_SCHEMA, null, 2),
        },
      ],
    };
  }
  if (uri === "aastack://schemas/scene") {
    return {
      contents: [
        {
          uri,
          mimeType: "application/json",
          text: JSON.stringify(SCENE_DOCUMENT_SCHEMA, null, 2),
        },
      ],
    };
  }
  if (uri === VIEWPORT_APP_URI) {
    return {
      contents: [
        {
          uri: VIEWPORT_APP_URI,
          mimeType: VIEWPORT_APP_MIME,
          text: renderViewportAppHtml(),
          _meta: {
            ui: {
              prefersBorder: false,
            },
          },
        },
      ],
    };
  }
  throw new Error(`Unknown resource URI: ${uri}`);
}

/**
 * Shared MCP JSON-RPC 2.0 router used by BOTH stdio (`server.ts`) and
 * Streamable HTTP (`http-daemon.ts`). Returns `null` for JSON-RPC notifications.
 */
export async function handleMcpJsonRpc(
  msg: Record<string, unknown>,
  opts: McpRouterOptions = {},
): Promise<Record<string, unknown> | null> {
  const req = msg as JsonRpcReq;
  const method = typeof req.method === "string" ? req.method : "";
  const id = req.id;
  const isNotification = id === undefined;
  const params = (req.params && typeof req.params === "object" && !Array.isArray(req.params)
    ? req.params
    : {}) as Record<string, unknown>;
  const workspaceRoot = getWorkspaceRoot(opts.workspaceRoot);

  if (method === "notifications/initialized" || method.startsWith("notifications/")) {
    return null;
  }

  if (method === "ping") {
    return isNotification ? null : { jsonrpc: "2.0", id, result: {} };
  }

  if (method === "initialize") {
    const requestedVersion =
      typeof params.protocolVersion === "string" && params.protocolVersion.trim().length > 0
        ? params.protocolVersion
        : "2025-06-18";
    return isNotification
      ? null
      : {
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion: requestedVersion,
            capabilities: {
              tools: {},
              resources: {},
            },
            serverInfo: {
              name: "@aastack/mcp",
              version: MCP_SERVER_VERSION,
            },
          },
        };
  }

  if (method === "tools/list") {
    return isNotification ? null : { jsonrpc: "2.0", id, result: { tools: ALL_TOOLS } };
  }

  if (method === "tools/call") {
    try {
      const result = await handleToolCall(
        String(params.name ?? ""),
        (params.arguments && typeof params.arguments === "object" && !Array.isArray(params.arguments)
          ? params.arguments
          : {}) as Record<string, unknown>,
        workspaceRoot,
      );
      return isNotification ? null : { jsonrpc: "2.0", id, result };
    } catch (err) {
      return isNotification
        ? null
        : {
            jsonrpc: "2.0",
            id,
            result: {
              isError: true,
              content: [{ type: "text", text: err instanceof Error ? err.message : String(err) }],
            },
          };
    }
  }

  if (method === "resources/list") {
    return isNotification ? null : { jsonrpc: "2.0", id, result: { resources: MCP_RESOURCES } };
  }

  if (method === "resources/read") {
    try {
      const uri = String(params.uri ?? "");
      const result = await handleResourceRead(uri, workspaceRoot);
      return isNotification ? null : { jsonrpc: "2.0", id, result };
    } catch (err) {
      return isNotification
        ? null
        : {
            jsonrpc: "2.0",
            id,
            error: {
              code: -32602,
              message: err instanceof Error ? err.message : String(err),
            },
          };
    }
  }

  if (isNotification) {
    return null;
  }

  return {
    jsonrpc: "2.0",
    id,
    error: {
      code: -32601,
      message: `Method not found: ${method}`,
    },
  };
}

function send(msg: Record<string, unknown>): void {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

function runStdioServer(): void {
  // Eagerly bring up localhost WebSocket relay so ?bridge=1 browser tabs connect immediately
  void getRelay();

  process.stdout.on("error", () => process.exit(0));
  const cleanup = async () => {
    const r = await relayPromise?.catch(() => null);
    await r?.close();
    process.exit(0);
  };
  process.on("SIGINT", () => void cleanup());
  process.on("SIGTERM", () => void cleanup());

  let buffer = "";
  process.stdin.setEncoding("utf-8");
  process.stdin.on("data", async (chunk: string) => {
    buffer += chunk;
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      let req: Record<string, unknown>;
      try {
        req = JSON.parse(trimmed) as Record<string, unknown>;
      } catch {
        continue;
      }
      const response = await handleMcpJsonRpc(req);
      if (response !== null) {
        send(response);
      }
    }
  });
}

function isExecutedDirectly(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  if (import.meta.url === pathToFileURL(resolve(entry)).href) return true;
  try {
    return import.meta.url === pathToFileURL(realpathSync(entry)).href;
  } catch {
    return false;
  }
}

if (isExecutedDirectly()) {
  runStdioServer();
}
