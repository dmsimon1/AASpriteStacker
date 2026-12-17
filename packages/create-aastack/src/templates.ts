/**
 * Pure, zero-DOM, zero-FS project generator for AASpriteStacker.
 *
 * Works identically in:
 *  - Node >= 20 CLI (`npm create aastack@latest`)
 *  - Browsers for 1-click "Eject to Vite + TypeScript Project"
 */

export type ScaffoldTemplate = "unstack-arcade" | "isometric-rpg" | "flight-6dof" | "blank";

export const SCAFFOLD_TEMPLATES: readonly ScaffoldTemplate[] = [
  "unstack-arcade",
  "isometric-rpg",
  "flight-6dof",
  "blank",
] as const;

export interface ScaffoldOptions {
  /** Project directory / npm package name. */
  name: string;
  /** Starter template preset (default "unstack-arcade"). */
  template?: ScaffoldTemplate;
  /** Semver range for @aastack/* packages (default "^0.3.0"). */
  engineVersion?: string;
  /** Include @aastack/devtools dependency and F3 overlay hook in dev mode (default true). */
  includeDevtools?: boolean;
  /** Include .mcp.json pre-wired to @aastack/mcp for coding agents (default true). */
  includeMcpConfig?: boolean;
}

export interface EjectOptions {
  /** Project directory / npm package name. */
  name: string;
  /** Existing SceneDocument object or serialized JSON string saved to src/scene.json. */
  scene: Record<string, unknown> | string;
  /** Optional custom src/game.ts source code replacing the generated scene loader plugin. */
  gameSource?: string;
  /** Optional BlueprintSpec[] or asset manifest JSON (object/array or string) saved to src/assets.json. */
  assetsJson?: unknown;
  /** Semver range for @aastack/* packages (default "^0.3.0"). */
  engineVersion?: string;
  /** Include @aastack/devtools dependency and F3 overlay hook in dev mode (default true). */
  includeDevtools?: boolean;
  /** Include .mcp.json pre-wired to @aastack/mcp for coding agents (default true). */
  includeMcpConfig?: boolean;
}

const DEFAULT_ENGINE_VERSION = "^0.3.0";

/** Normalize any user-provided string into a valid lowercase npm package name. */
export function normalizePackageName(raw: string): string {
  const cleaned = (raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^[._-]+/, "")
    .replace(/[._-]+$/, "")
    .replace(/-{2,}/g, "-");
  return cleaned || "aastack-game";
}

function formatDisplayTitle(raw: string): string {
  const words = (raw ?? "")
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean);
  if (words.length === 0) return "AASpriteStacker Game";
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function assertValidTemplate(template?: string): ScaffoldTemplate {
  const resolved = template ?? "unstack-arcade";
  if ((SCAFFOLD_TEMPLATES as readonly string[]).includes(resolved)) {
    return resolved as ScaffoldTemplate;
  }
  throw new Error(
    `Unknown template "${resolved}". Supported templates: ${SCAFFOLD_TEMPLATES.join(", ")}.`,
  );
}

function parseJsonObject(input: Record<string, unknown> | string, label: string): Record<string, unknown> {
  let parsed: unknown = input;
  if (typeof input === "string") {
    try {
      parsed = JSON.parse(input);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`Invalid ${label} JSON: ${msg}`);
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`${label} must be a JSON object.`);
  }
  return parsed as Record<string, unknown>;
}

function formatJsonValue(input: unknown, label: string): string {
  if (typeof input === "string") {
    try {
      const parsed = JSON.parse(input) as unknown;
      return `${JSON.stringify(parsed, null, 2)}\n`;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`Invalid ${label} JSON: ${msg}`);
    }
  }
  return `${JSON.stringify(input, null, 2)}\n`;
}

function renderPackageJson(opts: {
  pkgName: string;
  engineVersion: string;
  includeDevtools: boolean;
  includeBlueprint?: boolean;
}): string {
  const dependencies: Record<string, string> = {
    "@aastack/core": opts.engineVersion,
    "@aastack/kernel": opts.engineVersion,
  };
  if (opts.includeBlueprint) {
    dependencies["@aastack/blueprint"] = opts.engineVersion;
  }

  const devDependencies: Record<string, string> = {};
  if (opts.includeDevtools) {
    devDependencies["@aastack/devtools"] = opts.engineVersion;
  }
  devDependencies.typescript = "^5.8.0";
  devDependencies.vite = "^6.2.0";

  const pkg = {
    name: opts.pkgName,
    version: "0.1.0",
    private: true,
    type: "module",
    scripts: {
      dev: "vite",
      build: "tsc --noEmit && vite build",
      preview: "vite preview",
      typecheck: "tsc --noEmit",
      test: "node --test tests/*.test.mjs",
      "test:pilot": "node tests/pilot.mjs",
    },
    dependencies,
    devDependencies,
  };

  return `${JSON.stringify(pkg, null, 2)}\n`;
}

function renderTsConfig(): string {
  const cfg = {
    compilerOptions: {
      target: "ES2022",
      useDefineForClassFields: true,
      module: "ESNext",
      lib: ["ES2022", "DOM", "DOM.Iterable"],
      skipLibCheck: true,
      moduleResolution: "Bundler",
      allowImportingTsExtensions: true,
      resolveJsonModule: true,
      isolatedModules: true,
      moduleDetection: "force",
      noEmit: true,
      strict: true,
      noUnusedLocals: true,
      noUnusedParameters: true,
      noImplicitReturns: true,
      noFallthroughCasesInSwitch: true,
    },
    include: ["src"],
  };
  return `${JSON.stringify(cfg, null, 2)}\n`;
}

function renderViteConfig(): string {
  return `import { defineConfig } from "vite";

// Relative base "./" keeps dist/ portable across itch.io, GitHub Pages, and static CDNs.
export default defineConfig({
  base: "./",
  server: {
    port: 5173,
    open: false,
  },
  build: {
    target: "es2022",
    sourcemap: true,
  },
});
`;
}

function renderMcpJson(): string {
  const cfg = {
    mcpServers: {
      aastack: {
        command: "npx",
        args: ["-y", "@aastack/mcp"],
      },
    },
  };
  return `${JSON.stringify(cfg, null, 2)}\n`;
}

function getControlsSummary(template: ScaffoldTemplate | "ejected"): string {
  switch (template) {
    case "unstack-arcade":
      return "WASD / Arrows: Move | Space / Click: Un-Stack | E: Respawn";
    case "isometric-rpg":
      return "WASD / Arrows: Move | Click Ground: Pathfind | Space: Dash";
    case "flight-6dof":
      return "W/S: Pitch | A/D: Roll | Space / Shift: Boost";
    case "blank":
      return "WASD / Arrows: Move | Space: Spin Boost";
    case "ejected":
      return "WASD / Arrows: Pan Camera | E: Reset View";
  }
}

function renderIndexHtml(title: string, controlsText: string, includeDevtools: boolean): string {
  const safeTitle = escapeHtml(title);
  const safeControls = escapeHtml(
    includeDevtools ? `${controlsText} | F3: Devtools` : controlsText,
  );
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <title>${safeTitle}</title>
    <style>
      *,
      *::before,
      *::after {
        box-sizing: border-box;
      }

      html,
      body {
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
        overflow: hidden;
        background: #0d1220;
        color: #eef4ff;
        font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        -webkit-user-select: none;
        user-select: none;
      }

      #stage {
        position: relative;
        width: 100vw;
        height: 100vh;
        height: 100dvh;
        overflow: hidden;
        touch-action: none;
      }

      #gl-canvas,
      #ui-canvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        display: block;
      }

      #ui-canvas {
        pointer-events: none;
      }

      #hud {
        position: fixed;
        top: max(12px, env(safe-area-inset-top));
        left: max(12px, env(safe-area-inset-left));
        z-index: 10;
        pointer-events: none;
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding: 8px 12px;
        border-radius: 10px;
        background: rgba(13, 18, 32, 0.72);
        border: 1px solid rgba(255, 255, 255, 0.14);
        backdrop-filter: blur(8px);
      }

      #hud-title {
        font-size: 13px;
        font-weight: 700;
        letter-spacing: 0.03em;
      }

      #hud-controls {
        font-size: 11px;
        color: rgba(238, 244, 255, 0.78);
      }
    </style>
  </head>
  <body>
    <div id="stage">
      <canvas id="gl-canvas" aria-label="${safeTitle} WebGL2 Viewport"></canvas>
      <canvas id="ui-canvas" aria-hidden="true"></canvas>
    </div>
    <div id="hud">
      <div id="hud-title">${safeTitle}</div>
      <div id="hud-controls">${safeControls}</div>
    </div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
`;
}

function renderMainTs(opts: {
  includeDevtools: boolean;
  useTerrainShader: boolean;
  ejectedScene?: boolean;
}): string {
  const terrainImport = opts.useTerrainShader
    ? 'import { TERRAIN_FS } from "@aastack/core/terrain";\n'
    : "";

  const devtoolsBlock = opts.includeDevtools
    ? `
// Press F3 during local development to toggle the live @aastack/devtools inspector.
if (import.meta.env.DEV) {
  void import("@aastack/devtools").then(({ attachDevTools }) => {
    attachDevTools(app, { toggleKey: "F3" });
  });
}
`
    : "";

  if (opts.ejectedScene) {
    const rendererBlock = opts.useTerrainShader
      ? `{
    background: initialScene.terrain?.enabled ? "terrain" : "studio",
    terrainShader: TERRAIN_FS,
    instanceBatching: "auto",
  }`
      : `{
    background: initialScene.terrain?.enabled ? "terrain" : "studio",
    instanceBatching: "auto",
  }`;

    return `/// <reference types="vite/client" />
import type { SceneDocument } from "@aastack/core";
${terrainImport}import { createGameApp } from "@aastack/kernel";
import { createGamePlugin } from "./game";
import sceneData from "./scene.json";

const container = document.getElementById("stage");
const canvas = document.getElementById("gl-canvas") as HTMLCanvasElement | null;
const uiCanvas = document.getElementById("ui-canvas") as HTMLCanvasElement | null;

if (!container || !canvas || !uiCanvas) {
  throw new Error("Missing #stage, #gl-canvas, or #ui-canvas mount elements.");
}

const initialScene = sceneData as unknown as SceneDocument;

const app = createGameApp({
  seed: typeof initialScene.seed === "number" ? initialScene.seed : 7,
  canvas,
  uiCanvas,
  container,
  world: initialScene,
  physics: {
    gravity: [0, -28, 0],
    groundY: initialScene.terrain?.enabled ? null : 0,
    useTerrain: Boolean(initialScene.terrain?.enabled),
  },
  renderer: ${rendererBlock},
  viewport: { mode: "expand", maxDpr: 2 },
});

app.use(createGamePlugin());
${devtoolsBlock}
app.start();

window.addEventListener("beforeunload", () => {
  app.dispose();
});
`;
  }

  const rendererExpr = opts.useTerrainShader
    ? `{
    ...GAME_CONFIG.renderer,
    background: "terrain",
    terrainShader: TERRAIN_FS,
  }`
    : "GAME_CONFIG.renderer";

  return `/// <reference types="vite/client" />
import { createGameApp } from "@aastack/kernel";
${terrainImport}import { createGamePlugin, GAME_CONFIG } from "./game";

const container = document.getElementById("stage");
const canvas = document.getElementById("gl-canvas") as HTMLCanvasElement | null;
const uiCanvas = document.getElementById("ui-canvas") as HTMLCanvasElement | null;

if (!container || !canvas || !uiCanvas) {
  throw new Error("Missing #stage, #gl-canvas, or #ui-canvas mount elements.");
}

const app = createGameApp({
  seed: GAME_CONFIG.seed,
  canvas,
  uiCanvas,
  container,
  world: GAME_CONFIG.world,
  physics: GAME_CONFIG.physics,
  renderer: ${rendererExpr},
  viewport: { mode: "expand", maxDpr: 2 },
});

app.use(createGamePlugin());
${devtoolsBlock}
app.start();

window.addEventListener("beforeunload", () => {
  app.dispose();
});
`;
}

function renderUnstackArcadeGameTs(): string {
  return `/**
 * Pure zero-DOM simulation & voxel blueprints for the "unstack-arcade" starter.
 * Showcases 1-draw-call Sprite Un-Stacking (unstackEntity) and GPU/physics ForceField downwash.
 */

import type { RendererOptions } from "@aastack/core";
import {
  createIsometricCamera,
  createVolumeAsset,
  dampAngle,
  quatFromYawPitchRoll,
  quatIdentity,
  type SceneWorld,
  type Vec3,
  type VolumeAsset,
} from "@aastack/core/sim";
import {
  createGameApp,
  LAYER_DEBRIS,
  LAYER_PLAYER,
  LAYER_TRIGGER,
  LAYER_WORLD,
  unstackEntity,
  type GameApp,
  type KernelPlugin,
} from "@aastack/kernel";

export interface UnstackArcadeState {
  score: number;
  unstackedCount: number;
  playerYaw: number;
  intactTargets: string[];
}

interface TowerBlueprint {
  id: string;
  pos: Vec3;
}

const TOWER_SPOTS: readonly TowerBlueprint[] = [
  { id: "tower_nw", pos: [-7.5, 0, -6.5] },
  { id: "tower_ne", pos: [7.5, 0, -6.5] },
  { id: "tower_sw", pos: [-7.5, 0, 6.5] },
  { id: "tower_se", pos: [7.5, 0, 6.5] },
];

const PINE_SPOTS: readonly Vec3[] = [
  [-12, 0, -2],
  [-11, 0, 4],
  [12, 0, -3],
  [11, 0, 4],
  [0, 0, -11],
  [0, 0, 11],
];

export const GAME_CONFIG = {
  seed: 1337,
  world: {
    seed: 1337,
    style: "miniature-daylight" as const,
    aaMode: "voxel-dda" as const,
    samples: 4 as const,
    camera: createIsometricCamera({
      preset: "dimetric-2to1",
      target: [0, 2, 0],
      orthoSize: 16,
      distance: 72,
    }),
    lighting: {
      sunAzimuthDeg: 36,
      sunElevationDeg: 58,
      timeOfDay: 0.0,
      fogDensity: 0.08,
      shadeStyle: "toon-aa" as const,
      outlineWidth: 0.85,
      selfShadow: true,
    },
    terrain: {
      enabled: false,
      seed: 1337,
      maxHeight: 0,
      scale: 0.01,
      waveTime: 0,
      terraceSteps: 0,
    },
  },
  physics: {
    gravity: [0, -28, 0] as Vec3,
    groundY: 0,
  },
  renderer: {
    background: "studio",
    instanceBatching: "auto",
  } satisfies RendererOptions,
};

function paintBox(
  rgba: Uint8Array,
  w: number,
  l: number,
  h: number,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  r: number,
  g: number,
  b: number,
): void {
  const minX = Math.max(0, Math.floor(x0));
  const maxX = Math.min(w - 1, Math.floor(x1));
  const minY = Math.max(0, Math.floor(y0));
  const maxY = Math.min(l - 1, Math.floor(y1));
  const minZ = Math.max(0, Math.floor(z0));
  const maxZ = Math.min(h - 1, Math.floor(z1));
  for (let z = minZ; z <= maxZ; z++) {
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const idx = (z * w * l + y * w + x) * 4;
        rgba[idx] = r;
        rgba[idx + 1] = g;
        rgba[idx + 2] = b;
        rgba[idx + 3] = 255;
      }
    }
  }
}

function buildMechAsset(): VolumeAsset {
  const w = 12;
  const l = 12;
  const h = 14;
  const rgba = new Uint8Array(w * l * h * 4);
  paintBox(rgba, w, l, h, 2, 4, 0, 4, 8, 4, 62, 72, 92);
  paintBox(rgba, w, l, h, 7, 4, 0, 9, 8, 4, 62, 72, 92);
  paintBox(rgba, w, l, h, 2, 3, 5, 9, 9, 10, 214, 58, 62);
  paintBox(rgba, w, l, h, 3, 9, 7, 8, 10, 9, 92, 238, 255);
  paintBox(rgba, w, l, h, 4, 4, 11, 7, 8, 13, 240, 244, 250);
  paintBox(rgba, w, l, h, 0, 4, 6, 1, 9, 9, 44, 52, 68);
  paintBox(rgba, w, l, h, 10, 4, 6, 11, 10, 9, 44, 52, 68);
  return createVolumeAsset({
    id: "mech",
    name: "Arcade Mech",
    w,
    l,
    h,
    rgba,
    voxelScale: 0.24,
    pivot: [w * 0.5, l * 0.5, 0],
    sockets: {
      visor: { pos: [6, 10, 8], dir: [0, 1, 0] },
    },
  });
}

function buildTowerAsset(): VolumeAsset {
  const w = 12;
  const l = 12;
  const h = 20;
  const rgba = new Uint8Array(w * l * h * 4);
  paintBox(rgba, w, l, h, 1, 1, 0, 10, 10, 18, 214, 196, 168);
  paintBox(rgba, w, l, h, 0, 0, 18, 11, 11, 19, 86, 98, 116);
  for (let floor = 2; floor <= 14; floor += 4) {
    paintBox(rgba, w, l, h, 2, 10, floor, 4, 10, floor + 1, 255, 224, 128);
    paintBox(rgba, w, l, h, 7, 10, floor, 9, 10, floor + 1, 255, 224, 128);
    paintBox(rgba, w, l, h, 2, 1, floor, 4, 1, floor + 1, 255, 224, 128);
    paintBox(rgba, w, l, h, 7, 1, floor, 9, 1, floor + 1, 255, 224, 128);
  }
  return createVolumeAsset({
    id: "tower",
    name: "Destructible Tower",
    w,
    l,
    h,
    rgba,
    voxelScale: 0.28,
    pivot: [w * 0.5, l * 0.5, 0],
  });
}

function buildPineAsset(): VolumeAsset {
  const w = 10;
  const l = 10;
  const h = 16;
  const rgba = new Uint8Array(w * l * h * 4);
  paintBox(rgba, w, l, h, 4, 4, 0, 5, 5, 4, 116, 78, 52);
  paintBox(rgba, w, l, h, 1, 1, 4, 8, 8, 7, 46, 134, 72);
  paintBox(rgba, w, l, h, 2, 2, 8, 7, 7, 11, 62, 164, 86);
  paintBox(rgba, w, l, h, 3, 3, 12, 6, 6, 14, 88, 192, 104);
  paintBox(rgba, w, l, h, 4, 4, 15, 5, 5, 15, 112, 214, 124);
  return createVolumeAsset({
    id: "pine",
    name: "Bending Pine",
    w,
    l,
    h,
    rgba,
    voxelScale: 0.26,
    pivot: [w * 0.5, l * 0.5, 0],
  });
}

function buildCopterAsset(): VolumeAsset {
  const w = 10;
  const l = 12;
  const h = 8;
  const rgba = new Uint8Array(w * l * h * 4);
  paintBox(rgba, w, l, h, 3, 3, 2, 6, 9, 5, 245, 196, 56);
  paintBox(rgba, w, l, h, 4, 0, 3, 5, 3, 4, 54, 68, 96);
  paintBox(rgba, w, l, h, 3, 9, 3, 6, 10, 4, 96, 224, 255);
  paintBox(rgba, w, l, h, 0, 6, 7, 9, 6, 7, 232, 238, 246);
  paintBox(rgba, w, l, h, 4, 2, 7, 5, 10, 7, 232, 238, 246);
  return createVolumeAsset({
    id: "copter",
    name: "Downwash Copter",
    w,
    l,
    h,
    rgba,
    voxelScale: 0.24,
    pivot: [w * 0.5, l * 0.5, h * 0.5],
  });
}

export function registerStarterAssets(world: SceneWorld): void {
  world.registerAsset(buildMechAsset());
  world.registerAsset(buildTowerAsset());
  world.registerAsset(buildPineAsset());
  world.registerAsset(buildCopterAsset());
}

export function createGamePlugin(
  initialState: Partial<UnstackArcadeState> = {},
): KernelPlugin & { state: UnstackArcadeState } {
  const state: UnstackArcadeState = {
    score: initialState.score ?? 0,
    unstackedCount: initialState.unstackedCount ?? 0,
    playerYaw: initialState.playerYaw ?? 0,
    intactTargets: initialState.intactTargets ? [...initialState.intactTargets] : [],
  };

  let removeForceField: (() => void) | null = null;

  const spawnTowers = (app: GameApp) => {
    state.intactTargets.length = 0;
    for (const spot of TOWER_SPOTS) {
      app.world.applyPatch(
        [
          {
            op: "spawn",
            entity: {
              id: spot.id,
              assetId: "tower",
              pos: [spot.pos[0], spot.pos[1], spot.pos[2]],
              rot: quatIdentity(),
              scale: 1,
              castShadow: true,
              tag: "destructible",
              visible: true,
            },
          },
        ],
        false,
      );
      app.physics.addBody({
        id: spot.id,
        entityId: spot.id,
        kind: "static",
        shape: { type: "aabb", halfExtents: [1.5, 2.8, 1.5] },
        pos: [spot.pos[0], 2.8, spot.pos[2]],
        layer: LAYER_WORLD,
      });
      state.intactTargets.push(spot.id);
    }
  };

  return {
    id: "unstack-arcade",
    state,

    install(app: GameApp) {
      registerStarterAssets(app.world);

      app.world.applyPatch(
        [
          {
            op: "spawn",
            entity: {
              id: "player",
              assetId: "mech",
              pos: [0, 0, 0],
              rot: quatIdentity(),
              scale: 1,
              aaPriority: "hero",
              castShadow: true,
              tag: "player",
            },
          },
          {
            op: "spawn",
            entity: {
              id: "copter",
              assetId: "copter",
              pos: [0, 7.5, -5],
              rot: quatIdentity(),
              scale: 1,
              castShadow: true,
              tag: "drone",
            },
          },
          ...PINE_SPOTS.map((pos, idx) => ({
            op: "spawn" as const,
            entity: {
              id: \`pine_\${idx}\`,
              assetId: "pine",
              pos: [pos[0], pos[1], pos[2]] as Vec3,
              rot: quatIdentity(),
              scale: 1,
              castShadow: true,
              tag: "tree",
            },
          })),
        ],
        false,
      );

      app.physics.addBody({
        id: "player",
        entityId: "player",
        kind: "kinematic",
        shape: { type: "capsule", radius: 0.9, halfHeight: 0.7 },
        pos: [0, 1.6, 0],
        layer: LAYER_PLAYER,
        mask: LAYER_WORLD | LAYER_TRIGGER,
      });

      spawnTowers(app);

      // Live ForceField drives GPU pine tree bending (EntityState.bend) and swirls debris slabs.
      removeForceField = app.physics.addForceField({
        id: "rotor_wash",
        kind: "vortex",
        pos: [0, 6.5, -5],
        radius: 13.5,
        strength: 38,
        lift: 4.5,
        bendTag: "tree",
        maxBend: 5.5,
        mask: LAYER_DEBRIS,
      });
    },

    onBeforeStep(dt: number, tick: number, app: GameApp) {
      const [ix, iy] = app.input.vector2();
      const moveSpeed = 10.5;
      const slide = app.physics.moveAndSlide("player", [ix * moveSpeed, -14, iy * moveSpeed], dt, {
        stepHeight: 0.65,
        world: app.world,
      });

      const playerEnt = app.world.getEntity("player");
      if (playerEnt) {
        playerEnt.pos = [slide.pos[0], Math.max(0, slide.pos[1] - 1.6), slide.pos[2]];
        if (Math.hypot(ix, iy) > 0.08) {
          const targetYaw = Math.atan2(-ix, -iy);
          state.playerYaw = dampAngle(state.playerYaw, targetYaw, 14, dt);
        }
        playerEnt.rot = quatFromYawPitchRoll(state.playerYaw, 0, 0);

        // Keep isometric camera smoothly centered on the player mech.
        const cam = createIsometricCamera({
          preset: "dimetric-2to1",
          target: [playerEnt.pos[0], 2, playerEnt.pos[2]],
          orthoSize: 16,
          distance: 72,
        });
        app.world.doc.camera = cam;
      }

      // Deterministic overhead copter orbit + rotor downwash ForceField position sync.
      const t = tick * app.loop.fixedDt;
      const cx = Math.sin(t * 0.72) * 10.5;
      const cz = Math.cos(t * 0.48) * 8.5;
      const copter = app.world.getEntity("copter");
      if (copter) {
        copter.pos = [cx, 7.5 + Math.sin(t * 2.2) * 0.45, cz];
        copter.rot = quatFromYawPitchRoll(-t * 0.72, 0.08, Math.cos(t * 0.72) * 0.14);
      }
      const field = app.physics.getForceField("rotor_wash");
      if (field) {
        field.pos = [cx, 6.5, cz];
      }

      // Trigger 1-draw-call Sprite Un-Stacking on Space / Click.
      if (app.input.justPressed("fire") || app.input.justPressed("jump")) {
        const px = playerEnt?.pos[0] ?? 0;
        const pz = playerEnt?.pos[2] ?? 0;
        let nearestId: string | null = null;
        let nearestDist = Infinity;

        for (const id of state.intactTargets) {
          const ent = app.world.getEntity(id);
          if (!ent || ent.visible === false) continue;
          const d = Math.hypot(ent.pos[0] - px, ent.pos[2] - pz);
          if (d < nearestDist) {
            nearestDist = d;
            nearestId = id;
          }
        }

        if (nearestId) {
          const targetEnt = app.world.getEntity(nearestId);
          unstackEntity(app.world, app.physics, nearestId, {
            slices: 10,
            burstSpeed: 8.5,
            liftSpeed: 10.5,
            spinSpeed: 6.5,
            lifetime: 4.5,
            originalAction: "hide",
            rng: app.rng.sim,
          });
          app.physics.removeBody(nearestId);
          state.intactTargets = state.intactTargets.filter((id) => id !== nearestId);
          state.score += 100;
          state.unstackedCount += 1;
          app.audio.playSynth("unstack");
          if (targetEnt) {
            app.ui.addFloatingText([targetEnt.pos[0], 4.5, targetEnt.pos[2]], "+100 UNSTACK!", {
              color: "#ffe47a",
              scale: 2,
            });
          }
        }
      }

      if (app.input.justPressed("interact")) {
        spawnTowers(app);
        app.audio.playSynth("powerup");
      }
    },

    onRender(_alpha: number, app: GameApp) {
      const hudY = (app.viewport?.getState().logicalHeight ?? 360) - 30;
      app.ui.drawText(
        \`SCORE \${state.score}  TOWERS \${state.intactTargets.length}/\${TOWER_SPOTS.length}\`,
        16,
        hudY,
        { color: "#fff4b8", scale: 2 },
      );
    },

    dispose() {
      removeForceField?.();
      removeForceField = null;
    },
  };
}

/** Boot a pure headless instance for deterministic Node tests and CI verification. */
export function createHeadlessGame(seed = GAME_CONFIG.seed): {
  app: GameApp;
  state: UnstackArcadeState;
} {
  const app = createGameApp({
    seed,
    headless: true,
    world: { ...GAME_CONFIG.world, seed },
    physics: GAME_CONFIG.physics,
  });
  const plugin = createGamePlugin();
  app.use(plugin);
  return { app, state: plugin.state };
}
`;
}

function renderIsometricRpgGameTs(): string {
  return `/**
 * Pure zero-DOM simulation & voxel blueprints for the "isometric-rpg" starter.
 * Combines 2:1 dimetric projection, NavGrid + findPath A* navigation, and moveAndSlide terrace stepping.
 */

import type { RendererOptions } from "@aastack/core";
import {
  createIsometricCamera,
  createVolumeAsset,
  dampAngle,
  quatFromYawPitchRoll,
  quatIdentity,
  unprojectScreenToGround,
  type SceneWorld,
  type Vec3,
  type VolumeAsset,
} from "@aastack/core/sim";
import {
  createGameApp,
  findPath,
  LAYER_PLAYER,
  LAYER_TRIGGER,
  LAYER_WORLD,
  NavGrid,
  type GameApp,
  type KernelPlugin,
} from "@aastack/kernel";

export interface IsometricRpgState {
  gold: number;
  chestOpened: boolean;
  heroYaw: number;
  activeWaypoints: Vec3[];
  companionWaypoints: Vec3[];
}

const PILLAR_SPOTS: readonly Vec3[] = [
  [-4.5, 0, -3.0],
  [0.0, 0, -3.0],
  [4.5, 0, -3.0],
  [-3.0, 0, 3.0],
  [3.0, 0, 3.0],
];

const PATROL_GOALS: readonly Vec3[] = [
  [-9.0, 0, -7.5],
  [9.0, 0, -7.5],
  [9.0, 0, 7.5],
  [-9.0, 0, 7.5],
];

export const GAME_CONFIG = {
  seed: 2048,
  world: {
    seed: 2048,
    style: "hd-2d" as const,
    aaMode: "voxel-dda" as const,
    samples: 4 as const,
    camera: createIsometricCamera({
      preset: "dimetric-2to1",
      target: [0, 1.5, 0],
      orthoSize: 15,
      distance: 72,
    }),
    lighting: {
      sunAzimuthDeg: 42,
      sunElevationDeg: 52,
      timeOfDay: 0.12,
      fogDensity: 0.1,
      shadeStyle: "toon-aa" as const,
      outlineWidth: 0.9,
      selfShadow: true,
    },
    terrain: {
      enabled: false,
      seed: 2048,
      maxHeight: 0,
      scale: 0.01,
      waveTime: 0,
      terraceSteps: 0,
    },
  },
  physics: {
    gravity: [0, -28, 0] as Vec3,
    groundY: 0,
  },
  renderer: {
    background: "studio",
    instanceBatching: "auto",
  } satisfies RendererOptions,
};

function paintBox(
  rgba: Uint8Array,
  w: number,
  l: number,
  h: number,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  r: number,
  g: number,
  b: number,
): void {
  const minX = Math.max(0, Math.floor(x0));
  const maxX = Math.min(w - 1, Math.floor(x1));
  const minY = Math.max(0, Math.floor(y0));
  const maxY = Math.min(l - 1, Math.floor(y1));
  const minZ = Math.max(0, Math.floor(z0));
  const maxZ = Math.min(h - 1, Math.floor(z1));
  for (let z = minZ; z <= maxZ; z++) {
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const idx = (z * w * l + y * w + x) * 4;
        rgba[idx] = r;
        rgba[idx + 1] = g;
        rgba[idx + 2] = b;
        rgba[idx + 3] = 255;
      }
    }
  }
}

function buildHeroAsset(): VolumeAsset {
  const w = 10;
  const l = 10;
  const h = 14;
  const rgba = new Uint8Array(w * l * h * 4);
  paintBox(rgba, w, l, h, 3, 4, 0, 4, 6, 3, 72, 54, 42);
  paintBox(rgba, w, l, h, 5, 4, 0, 6, 6, 3, 72, 54, 42);
  paintBox(rgba, w, l, h, 2, 3, 4, 7, 7, 9, 44, 114, 214);
  paintBox(rgba, w, l, h, 2, 2, 4, 7, 3, 9, 218, 66, 66);
  paintBox(rgba, w, l, h, 3, 3, 10, 6, 7, 13, 246, 208, 174);
  paintBox(rgba, w, l, h, 2, 3, 12, 7, 7, 13, 240, 192, 68);
  return createVolumeAsset({
    id: "hero",
    name: "Courtyard Hero",
    w,
    l,
    h,
    rgba,
    voxelScale: 0.22,
    pivot: [w * 0.5, l * 0.5, 0],
  });
}

function buildCompanionAsset(): VolumeAsset {
  const w = 8;
  const l = 8;
  const h = 8;
  const rgba = new Uint8Array(w * l * h * 4);
  paintBox(rgba, w, l, h, 1, 1, 0, 6, 6, 4, 58, 198, 128);
  paintBox(rgba, w, l, h, 2, 2, 5, 5, 5, 6, 98, 232, 162);
  paintBox(rgba, w, l, h, 2, 6, 3, 2, 6, 4, 255, 255, 255);
  paintBox(rgba, w, l, h, 5, 6, 3, 5, 6, 4, 255, 255, 255);
  return createVolumeAsset({
    id: "companion",
    name: "Pathfinding Slime",
    w,
    l,
    h,
    rgba,
    voxelScale: 0.22,
    pivot: [w * 0.5, l * 0.5, 0],
  });
}

function buildPillarAsset(): VolumeAsset {
  const w = 10;
  const l = 10;
  const h = 16;
  const rgba = new Uint8Array(w * l * h * 4);
  paintBox(rgba, w, l, h, 0, 0, 0, 9, 9, 2, 124, 132, 146);
  paintBox(rgba, w, l, h, 1, 1, 3, 8, 8, 13, 154, 162, 176);
  paintBox(rgba, w, l, h, 0, 0, 14, 9, 9, 15, 118, 128, 142);
  paintBox(rgba, w, l, h, 2, 8, 12, 7, 8, 13, 76, 156, 84);
  return createVolumeAsset({
    id: "pillar",
    name: "Ruin Pillar",
    w,
    l,
    h,
    rgba,
    voxelScale: 0.24,
    pivot: [w * 0.5, l * 0.5, 0],
  });
}

function buildTerraceAsset(): VolumeAsset {
  const w = 16;
  const l = 16;
  const h = 3;
  const rgba = new Uint8Array(w * l * h * 4);
  paintBox(rgba, w, l, h, 0, 0, 0, 15, 15, 2, 184, 172, 152);
  paintBox(rgba, w, l, h, 1, 1, 2, 14, 14, 2, 206, 194, 172);
  return createVolumeAsset({
    id: "terrace",
    name: "Stone Terrace",
    w,
    l,
    h,
    rgba,
    voxelScale: 0.24,
    pivot: [w * 0.5, l * 0.5, 0],
  });
}

function buildChestAsset(): VolumeAsset {
  const w = 10;
  const l = 8;
  const h = 8;
  const rgba = new Uint8Array(w * l * h * 4);
  paintBox(rgba, w, l, h, 1, 1, 0, 8, 6, 5, 142, 86, 44);
  paintBox(rgba, w, l, h, 1, 1, 5, 8, 6, 7, 168, 102, 52);
  paintBox(rgba, w, l, h, 4, 6, 3, 5, 7, 5, 255, 214, 78);
  return createVolumeAsset({
    id: "chest",
    name: "Treasure Chest",
    w,
    l,
    h,
    rgba,
    voxelScale: 0.22,
    pivot: [w * 0.5, l * 0.5, 0],
  });
}

export function registerStarterAssets(world: SceneWorld): void {
  world.registerAsset(buildHeroAsset());
  world.registerAsset(buildCompanionAsset());
  world.registerAsset(buildPillarAsset());
  world.registerAsset(buildTerraceAsset());
  world.registerAsset(buildChestAsset());
}

export function buildCourtyardNavGrid(): NavGrid {
  const grid = new NavGrid({
    width: 24,
    depth: 24,
    cellSize: 1.5,
    originX: -18,
    originZ: -18,
  });
  for (const p of PILLAR_SPOTS) {
    grid.stampBox(p[0] - 1.25, p[2] - 1.25, p[0] + 1.25, p[2] + 1.25, true);
  }
  return grid;
}

export function createGamePlugin(
  initialState: Partial<IsometricRpgState> = {},
): KernelPlugin & { state: IsometricRpgState; navGrid: NavGrid } {
  const navGrid = buildCourtyardNavGrid();
  const state: IsometricRpgState = {
    gold: initialState.gold ?? 0,
    chestOpened: initialState.chestOpened ?? false,
    heroYaw: initialState.heroYaw ?? 0,
    activeWaypoints: initialState.activeWaypoints ? [...initialState.activeWaypoints] : [],
    companionWaypoints: initialState.companionWaypoints ? [...initialState.companionWaypoints] : [],
  };

  let patrolIndex = 0;
  let unsubTrigger: (() => void) | null = null;

  return {
    id: "isometric-rpg",
    state,
    navGrid,

    install(app: GameApp) {
      registerStarterAssets(app.world);

      app.world.applyPatch(
        [
          {
            op: "spawn",
            entity: {
              id: "hero",
              assetId: "hero",
              pos: [0, 0, 8],
              rot: quatIdentity(),
              scale: 1,
              aaPriority: "hero",
              castShadow: true,
              tag: "player",
            },
          },
          {
            op: "spawn",
            entity: {
              id: "companion",
              assetId: "companion",
              pos: [-9, 0, 7.5],
              rot: quatIdentity(),
              scale: 1,
              castShadow: true,
              tag: "npc",
            },
          },
          {
            op: "spawn",
            entity: {
              id: "terrace_center",
              assetId: "terrace",
              pos: [0, 0, 0],
              rot: quatIdentity(),
              scale: 1,
              castShadow: false,
              tag: "terrace",
            },
          },
          {
            op: "spawn",
            entity: {
              id: "chest_main",
              assetId: "chest",
              pos: [0, 0.45, 0],
              rot: quatIdentity(),
              scale: 1,
              castShadow: true,
              tag: "loot",
            },
          },
          ...PILLAR_SPOTS.map((pos, idx) => ({
            op: "spawn" as const,
            entity: {
              id: \`pillar_\${idx}\`,
              assetId: "pillar",
              pos: [pos[0], pos[1], pos[2]] as Vec3,
              rot: quatIdentity(),
              scale: 1,
              castShadow: true,
              tag: "obstacle",
            },
          })),
        ],
        false,
      );

      // Kinematic hero capsule configured for moveAndSlide wall sliding + terrace step-up.
      app.physics.addBody({
        id: "hero",
        entityId: "hero",
        kind: "kinematic",
        shape: { type: "capsule", radius: 0.65, halfHeight: 0.65 },
        pos: [0, 1.3, 8],
        layer: LAYER_PLAYER,
        mask: LAYER_WORLD | LAYER_TRIGGER,
      });

      // Raised stone terrace block (height 0.45 <= stepHeight 0.65 -> automatic smooth step-up).
      app.physics.addBody({
        id: "terrace_center",
        entityId: "terrace_center",
        kind: "static",
        shape: { type: "aabb", halfExtents: [1.9, 0.225, 1.9] },
        pos: [0, 0.225, 0],
        layer: LAYER_WORLD,
      });

      PILLAR_SPOTS.forEach((pos, idx) => {
        app.physics.addBody({
          id: \`pillar_\${idx}\`,
          entityId: \`pillar_\${idx}\`,
          kind: "static",
          shape: { type: "aabb", halfExtents: [1.15, 1.9, 1.15] },
          pos: [pos[0], 1.9, pos[2]],
          layer: LAYER_WORLD,
        });
      });

      // Deterministic chest sensor trigger.
      app.physics.addBody({
        id: "chest_sensor",
        entityId: "chest_main",
        kind: "sensor",
        shape: { type: "sphere", radius: 1.8 },
        pos: [0, 1.0, 0],
        layer: LAYER_TRIGGER,
        mask: LAYER_PLAYER,
      });

      unsubTrigger = app.physics.onTriggerEnter((ev) => {
        if (ev.sensorId === "chest_sensor" && ev.otherId === "hero" && !state.chestOpened) {
          state.chestOpened = true;
          state.gold += 50;
          const chest = app.world.getEntity("chest_main");
          if (chest) chest.tint = [255, 240, 160, 0.25];
          app.audio.playSynth("coin");
          app.ui.addFloatingText([0, 2.8, 0], "+50 GOLD", { color: "#ffe47a", scale: 2 });
        }
      });

      // Seed initial A* patrol route for the courtyard companion.
      state.companionWaypoints = findPath(navGrid, [-9, 0, 7.5], PATROL_GOALS[0], {
        allowDiagonal: true,
        smooth: true,
      });
    },

    onBeforeStep(dt: number, _tick: number, app: GameApp) {
      const heroEnt = app.world.getEntity("hero");
      const [ix, iy] = app.input.vector2();
      let moveX = ix;
      let moveZ = iy;

      // Click-to-pathfind on the ground plane when running in a browser viewport.
      if (app.input.justPressed("fire") && heroEnt && app.viewport) {
        const ptr = app.input.getPointer();
        const vp = app.viewport.getState();
        const goal = unprojectScreenToGround(
          ptr.x,
          ptr.y,
          app.world.doc.camera,
          vp.logicalWidth,
          vp.logicalHeight,
          0,
        );
        if (goal) {
          state.activeWaypoints = findPath(navGrid, heroEnt.pos, goal, {
            allowDiagonal: true,
            smooth: true,
          });
        }
      }

      if (Math.hypot(ix, iy) > 0.08) {
        state.activeWaypoints.length = 0;
      } else if (state.activeWaypoints.length > 0 && heroEnt) {
        const nextWp = state.activeWaypoints[0];
        const dx = nextWp[0] - heroEnt.pos[0];
        const dz = nextWp[2] - heroEnt.pos[2];
        const dist = Math.hypot(dx, dz);
        if (dist < 0.45) {
          state.activeWaypoints.shift();
        } else {
          moveX = dx / dist;
          moveZ = dz / dist;
        }
      }

      const dashMul = app.input.pressed("dash") || app.input.pressed("jump") ? 1.45 : 1.0;
      const speed = 7.5 * dashMul;
      const slide = app.physics.moveAndSlide("hero", [moveX * speed, -14, moveZ * speed], dt, {
        stepHeight: 0.65,
        world: app.world,
      });

      if (heroEnt) {
        heroEnt.pos = [slide.pos[0], Math.max(0, slide.pos[1] - 1.3), slide.pos[2]];
        if (Math.hypot(moveX, moveZ) > 0.08) {
          const targetYaw = Math.atan2(-moveX, -moveZ);
          state.heroYaw = dampAngle(state.heroYaw, targetYaw, 14, dt);
        }
        heroEnt.rot = quatFromYawPitchRoll(state.heroYaw, 0, 0);

        app.world.doc.camera = createIsometricCamera({
          preset: "dimetric-2to1",
          target: [heroEnt.pos[0], 1.5, heroEnt.pos[2]],
          orthoSize: 15,
          distance: 72,
        });
      }

      // Autonomous A* companion patrol around stone pillars.
      const companion = app.world.getEntity("companion");
      if (companion) {
        if (state.companionWaypoints.length === 0) {
          patrolIndex = (patrolIndex + 1) % PATROL_GOALS.length;
          state.companionWaypoints = findPath(navGrid, companion.pos, PATROL_GOALS[patrolIndex], {
            allowDiagonal: true,
            smooth: true,
          });
        }
        const wp = state.companionWaypoints[0];
        if (wp) {
          const dx = wp[0] - companion.pos[0];
          const dz = wp[2] - companion.pos[2];
          const dist = Math.hypot(dx, dz);
          if (dist < 0.35) {
            state.companionWaypoints.shift();
          } else {
            const stepDist = Math.min(dist, 4.2 * dt);
            companion.pos = [
              companion.pos[0] + (dx / dist) * stepDist,
              0,
              companion.pos[2] + (dz / dist) * stepDist,
            ];
            companion.rot = quatFromYawPitchRoll(Math.atan2(-dx, -dz), 0, 0);
          }
        }
      }
    },

    onRender(_alpha: number, app: GameApp) {
      const hudY = (app.viewport?.getState().logicalHeight ?? 360) - 30;
      app.ui.drawText(
        \`GOLD \${state.gold}  WAYPOINTS \${state.activeWaypoints.length}\`,
        16,
        hudY,
        { color: "#c8f6ff", scale: 2 },
      );
    },

    dispose() {
      unsubTrigger?.();
      unsubTrigger = null;
    },
  };
}

/** Boot a pure headless instance for deterministic Node tests and CI verification. */
export function createHeadlessGame(seed = GAME_CONFIG.seed): {
  app: GameApp;
  state: IsometricRpgState;
  navGrid: NavGrid;
} {
  const app = createGameApp({
    seed,
    headless: true,
    world: { ...GAME_CONFIG.world, seed },
    physics: GAME_CONFIG.physics,
  });
  const plugin = createGamePlugin();
  app.use(plugin);
  return { app, state: plugin.state, navGrid: plugin.navGrid };
}
`;
}

function renderFlight6DofGameTs(): string {
  return `/**
 * Pure zero-DOM simulation & voxel blueprints for the "flight-6dof" starter.
 * Full quaternion 6-DOF flight kinematics, wingtip contrail ribbons, and sky-ring gates.
 */

import type { RendererOptions } from "@aastack/core";
import {
  clamp,
  createVolumeAsset,
  damp,
  quatFromAxisAngle,
  quatIdentity,
  quatMul,
  quatNorm,
  quatRotateVec3,
  vec3Add,
  vec3Lerp,
  vec3Scale,
  type Quat,
  type RibbonPoint,
  type SceneWorld,
  type Vec3,
  type VolumeAsset,
} from "@aastack/core/sim";
import { createGameApp, type GameApp, type KernelPlugin } from "@aastack/kernel";

export interface Flight6DofState {
  speed: number;
  ringsCleared: number;
  clearedIds: string[];
  jetPos: Vec3;
  jetRot: Quat;
}

const RING_SPOTS: readonly Vec3[] = [
  [0, 24, -45],
  [22, 28, -95],
  [-18, 26, -145],
  [0, 30, -195],
];

const CLOUD_SPOTS: readonly Vec3[] = [
  [-36, 34, -30],
  [40, 38, -60],
  [-28, 32, -110],
  [34, 36, -160],
];

export const GAME_CONFIG = {
  seed: 4096,
  world: {
    seed: 4096,
    style: "arcade-8bit" as const,
    aaMode: "voxel-dda" as const,
    samples: 4 as const,
    camera: {
      mode: "chase" as const,
      pos: [0, 29, 18] as Vec3,
      target: [0, 24, -12] as Vec3,
      up: [0, 1, 0] as Vec3,
      fovDeg: 54,
      orthoSize: 28,
      near: 0.4,
      far: 650,
    },
    lighting: {
      sunAzimuthDeg: 38,
      sunElevationDeg: 54,
      timeOfDay: 0.0,
      fogDensity: 0.32,
      shadeStyle: "toon-aa" as const,
      outlineWidth: 0.85,
      selfShadow: true,
    },
    terrain: {
      enabled: true,
      seed: 4096,
      maxHeight: 16,
      scale: 0.0085,
      waveTime: 0,
      terraceSteps: 6,
    },
  },
  physics: {
    gravity: [0, 0, 0] as Vec3,
    groundY: null,
    useTerrain: true,
  },
  renderer: {
    background: "terrain",
    instanceBatching: "auto",
  } satisfies RendererOptions,
};

function paintBox(
  rgba: Uint8Array,
  w: number,
  l: number,
  h: number,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  r: number,
  g: number,
  b: number,
): void {
  const minX = Math.max(0, Math.floor(x0));
  const maxX = Math.min(w - 1, Math.floor(x1));
  const minY = Math.max(0, Math.floor(y0));
  const maxY = Math.min(l - 1, Math.floor(y1));
  const minZ = Math.max(0, Math.floor(z0));
  const maxZ = Math.min(h - 1, Math.floor(z1));
  for (let z = minZ; z <= maxZ; z++) {
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const idx = (z * w * l + y * w + x) * 4;
        rgba[idx] = r;
        rgba[idx + 1] = g;
        rgba[idx + 2] = b;
        rgba[idx + 3] = 255;
      }
    }
  }
}

function buildJetAsset(): VolumeAsset {
  const w = 18;
  const l = 20;
  const h = 8;
  const rgba = new Uint8Array(w * l * h * 4);
  // Fuselage + nosecone (+Y is nose forward in asset voxel space)
  paintBox(rgba, w, l, h, 7, 2, 2, 10, 16, 5, 236, 240, 248);
  paintBox(rgba, w, l, h, 8, 16, 3, 9, 19, 4, 224, 58, 62);
  // Swept delta wings
  paintBox(rgba, w, l, h, 1, 5, 3, 16, 9, 4, 224, 58, 62);
  paintBox(rgba, w, l, h, 3, 9, 3, 14, 12, 4, 236, 240, 248);
  // Twin vertical stabilizers + cockpit canopy + glowing thruster
  paintBox(rgba, w, l, h, 5, 2, 5, 6, 6, 7, 48, 62, 86);
  paintBox(rgba, w, l, h, 11, 2, 5, 12, 6, 7, 48, 62, 86);
  paintBox(rgba, w, l, h, 8, 10, 5, 9, 14, 6, 86, 226, 255);
  paintBox(rgba, w, l, h, 8, 1, 3, 9, 2, 4, 255, 184, 72);
  return createVolumeAsset({
    id: "jet",
    name: "SkyStack Fighter",
    w,
    l,
    h,
    rgba,
    voxelScale: 0.25,
    pivot: [w * 0.5, l * 0.5, h * 0.5],
    sockets: {
      wingtipL: { pos: [1, 6, 3.5], dir: [0, -1, 0] },
      wingtipR: { pos: [17, 6, 3.5], dir: [0, -1, 0] },
      thruster: { pos: [9, 1, 3.5], dir: [0, -1, 0] },
    },
  });
}

function buildRingAsset(): VolumeAsset {
  const w = 16;
  const l = 4;
  const h = 16;
  const rgba = new Uint8Array(w * l * h * 4);
  for (let z = 0; z < h; z++) {
    for (let x = 0; x < w; x++) {
      const dist = Math.hypot(x - 7.5, z - 7.5);
      if (dist >= 5.4 && dist <= 7.2) {
        paintBox(rgba, w, l, h, x, 1, z, x, 2, z, 255, 212, 76);
      }
    }
  }
  return createVolumeAsset({
    id: "ring",
    name: "Sky Gate Ring",
    w,
    l,
    h,
    rgba,
    voxelScale: 0.5,
    pivot: [w * 0.5, l * 0.5, h * 0.5],
  });
}

function buildCloudAsset(): VolumeAsset {
  const w = 16;
  const l = 12;
  const h = 8;
  const rgba = new Uint8Array(w * l * h * 4);
  paintBox(rgba, w, l, h, 2, 2, 1, 13, 9, 4, 242, 248, 255);
  paintBox(rgba, w, l, h, 4, 3, 4, 11, 8, 6, 252, 254, 255);
  return createVolumeAsset({
    id: "cloud",
    name: "Cumulus Cloud",
    w,
    l,
    h,
    rgba,
    voxelScale: 0.75,
    pivot: [w * 0.5, l * 0.5, h * 0.5],
  });
}

export function registerStarterAssets(world: SceneWorld): void {
  world.registerAsset(buildJetAsset());
  world.registerAsset(buildRingAsset());
  world.registerAsset(buildCloudAsset());
}

function pushContrailPoint(points: RibbonPoint[], pos: Vec3, dt: number): void {
  for (let i = points.length - 1; i >= 0; i--) {
    points[i].age += dt * 1.15;
    if (points[i].age >= 1) {
      points.splice(i, 1);
    }
  }
  points.unshift({ pos: [pos[0], pos[1], pos[2]], age: 0, width: 0.24 });
  if (points.length > 36) points.length = 36;
}

export function createGamePlugin(
  initialState: Partial<Flight6DofState> = {},
): KernelPlugin & { state: Flight6DofState } {
  const state: Flight6DofState = {
    speed: initialState.speed ?? 26,
    ringsCleared: initialState.ringsCleared ?? 0,
    clearedIds: initialState.clearedIds ? [...initialState.clearedIds] : [],
    jetPos: initialState.jetPos ? [...initialState.jetPos] : [0, 24, 0],
    jetRot: initialState.jetRot ? [...initialState.jetRot] : quatIdentity(),
  };

  return {
    id: "flight-6dof",
    state,

    install(app: GameApp) {
      registerStarterAssets(app.world);

      app.world.applyPatch(
        [
          {
            op: "spawn",
            entity: {
              id: "player",
              assetId: "jet",
              pos: [...state.jetPos],
              rot: [...state.jetRot],
              scale: 1,
              aaPriority: "hero",
              castShadow: true,
              tag: "player",
            },
          },
          ...RING_SPOTS.map((pos, idx) => ({
            op: "spawn" as const,
            entity: {
              id: \`ring_\${idx}\`,
              assetId: "ring",
              pos: [pos[0], pos[1], pos[2]] as Vec3,
              rot: quatIdentity(),
              scale: 1,
              emissiveBoost: 1.35,
              tag: "ring",
            },
          })),
          ...CLOUD_SPOTS.map((pos, idx) => ({
            op: "spawn" as const,
            entity: {
              id: \`cloud_\${idx}\`,
              assetId: "cloud",
              pos: [pos[0], pos[1], pos[2]] as Vec3,
              rot: quatIdentity(),
              scale: 1,
              outline: false,
              castShadow: false,
              tag: "cloud",
            },
          })),
        ],
        false,
      );

      app.world.doc.ribbons = [
        { id: "contrail_l", points: [], color: [236, 248, 255], alpha: 0.72, emissive: true },
        { id: "contrail_r", points: [], color: [236, 248, 255], alpha: 0.72, emissive: true },
      ];
    },

    onBeforeStep(dt: number, _tick: number, app: GameApp) {
      const [rollInput, pitchInput] = app.input.vector2();
      const boosting = app.input.pressed("jump") || app.input.pressed("dash") || app.input.pressed("fire");
      const targetSpeed = boosting ? 44 : 26;
      state.speed = damp(state.speed, targetSpeed, 5.5, dt);

      // Pure 6-DOF local-space quaternion integration (supports full loops and barrel rolls).
      const qPitch = quatFromAxisAngle([1, 0, 0], -pitchInput * 1.65 * dt);
      const qRoll = quatFromAxisAngle([0, 0, 1], -rollInput * 2.25 * dt);
      const qYaw = quatFromAxisAngle([0, 1, 0], -rollInput * 0.45 * dt);
      state.jetRot = quatNorm(quatMul(state.jetRot, quatMul(qYaw, quatMul(qPitch, qRoll))));

      const forward = quatRotateVec3(state.jetRot, [0, 0, -1]);
      const up = quatRotateVec3(state.jetRot, [0, 1, 0]);
      state.jetPos = vec3Add(state.jetPos, vec3Scale(forward, state.speed * dt));

      const floorY = app.world.sampleTerrainHeight(state.jetPos[0], state.jetPos[2]) + 3.0;
      state.jetPos[1] = clamp(state.jetPos[1], floorY, 96);

      const jetEnt = app.world.getEntity("player");
      if (jetEnt) {
        jetEnt.pos = [...state.jetPos];
        jetEnt.rot = [...state.jetRot];
      }

      // Emit twin wingtip contrails from semantic asset sockets.
      const tipL = app.world.getSocketWorldPos("player", "wingtipL");
      const tipR = app.world.getSocketWorldPos("player", "wingtipR");
      const rL = app.world.doc.ribbons.find((r) => r.id === "contrail_l");
      const rR = app.world.doc.ribbons.find((r) => r.id === "contrail_r");
      if (tipL && rL) pushContrailPoint(rL.points, tipL, dt);
      if (tipR && rR) pushContrailPoint(rR.points, tipR, dt);

      // Ring pass-through checks.
      for (let i = 0; i < RING_SPOTS.length; i++) {
        const ringId = \`ring_\${i}\`;
        if (state.clearedIds.includes(ringId)) continue;
        const ring = app.world.getEntity(ringId);
        if (!ring) continue;
        const d = Math.hypot(
          state.jetPos[0] - ring.pos[0],
          state.jetPos[1] - ring.pos[1],
          state.jetPos[2] - ring.pos[2],
        );
        if (d < 5.5) {
          state.clearedIds.push(ringId);
          state.ringsCleared += 1;
          ring.tint = [120, 255, 180, 0.35];
          app.audio.playSynth("coin");
          app.ui.addFloatingText(ring.pos, "+1 RING!", { color: "#fff4b8", scale: 2 });
        }
      }

      // Smooth 6-DOF chase camera tracking jet attitude and banked horizon.
      const camPosTarget = vec3Add(vec3Add(state.jetPos, vec3Scale(forward, -16)), vec3Scale(up, 5.2));
      const camLookTarget = vec3Add(state.jetPos, vec3Scale(forward, 14));
      const cam = app.world.doc.camera;
      cam.pos = vec3Lerp(cam.pos, camPosTarget, clamp(dt * 8, 0, 1));
      cam.target = vec3Lerp(cam.target, camLookTarget, clamp(dt * 12, 0, 1));
      cam.up = vec3Lerp(cam.up, up, clamp(dt * 5, 0, 1));
    },

    onRender(_alpha: number, app: GameApp) {
      const hudY = (app.viewport?.getState().logicalHeight ?? 360) - 30;
      app.ui.drawText(
        \`SPD \${Math.round(state.speed)}  ALT \${Math.round(state.jetPos[1])}  RINGS \${state.ringsCleared}/\${RING_SPOTS.length}\`,
        16,
        hudY,
        { color: "#eef8ff", scale: 2 },
      );
    },
  };
}

/** Boot a pure headless instance for deterministic Node tests and CI verification. */
export function createHeadlessGame(seed = GAME_CONFIG.seed): {
  app: GameApp;
  state: Flight6DofState;
} {
  const app = createGameApp({
    seed,
    headless: true,
    world: { ...GAME_CONFIG.world, seed },
    physics: GAME_CONFIG.physics,
  });
  const plugin = createGamePlugin();
  app.use(plugin);
  return { app, state: plugin.state };
}
`;
}

function renderBlankGameTs(): string {
  return `/**
 * Minimal pure zero-DOM starter plugin for AASpriteStacker.
 * Add your own VolumeAssets, entities, and KernelPlugin hooks here.
 */

import type { RendererOptions } from "@aastack/core";
import {
  createVolumeAsset,
  quatFromYawPitchRoll,
  quatIdentity,
  type SceneWorld,
  type Vec3,
  type VolumeAsset,
} from "@aastack/core/sim";
import { createGameApp, type GameApp, type KernelPlugin } from "@aastack/kernel";

export interface BlankGameState {
  yaw: number;
  pos: Vec3;
}

export const GAME_CONFIG = {
  seed: 7,
  world: {
    seed: 7,
    style: "arcade-8bit" as const,
    aaMode: "voxel-dda" as const,
    samples: 4 as const,
    camera: {
      mode: "chase" as const,
      pos: [0, 8, 14] as Vec3,
      target: [0, 1.5, 0] as Vec3,
      up: [0, 1, 0] as Vec3,
      fovDeg: 48,
      orthoSize: 12,
      near: 0.4,
      far: 240,
    },
    lighting: {
      sunAzimuthDeg: 38,
      sunElevationDeg: 54,
      timeOfDay: 0.0,
      fogDensity: 0.1,
      shadeStyle: "toon-aa" as const,
      outlineWidth: 0.85,
      selfShadow: true,
    },
    terrain: {
      enabled: false,
      seed: 7,
      maxHeight: 0,
      scale: 0.01,
      waveTime: 0,
      terraceSteps: 0,
    },
  },
  physics: {
    gravity: [0, -28, 0] as Vec3,
    groundY: 0,
  },
  renderer: {
    background: "studio",
    instanceBatching: "auto",
  } satisfies RendererOptions,
};

function buildStarterCubeAsset(): VolumeAsset {
  const w = 10;
  const l = 10;
  const h = 10;
  const rgba = new Uint8Array(w * l * h * 4);
  for (let z = 0; z < h; z++) {
    for (let y = 0; y < l; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (z * w * l + y * w + x) * 4;
        const border = x === 0 || x === w - 1 || y === 0 || y === l - 1 || z === 0 || z === h - 1;
        rgba[idx] = border ? 72 : 244;
        rgba[idx + 1] = border ? 186 : 124;
        rgba[idx + 2] = border ? 255 : 92;
        rgba[idx + 3] = 255;
      }
    }
  }
  return createVolumeAsset({
    id: "starter_cube",
    name: "Starter Cube",
    w,
    l,
    h,
    rgba,
    voxelScale: 0.25,
    pivot: [w * 0.5, l * 0.5, 0],
  });
}

export function registerStarterAssets(world: SceneWorld): void {
  world.registerAsset(buildStarterCubeAsset());
}

export function createGamePlugin(
  initialState: Partial<BlankGameState> = {},
): KernelPlugin & { state: BlankGameState } {
  const state: BlankGameState = {
    yaw: initialState.yaw ?? 0,
    pos: initialState.pos ? [...initialState.pos] : [0, 0, 0],
  };

  return {
    id: "blank-game",
    state,

    install(app: GameApp) {
      registerStarterAssets(app.world);
      app.world.applyPatch(
        [
          {
            op: "spawn",
            entity: {
              id: "hero",
              assetId: "starter_cube",
              pos: [...state.pos],
              rot: quatIdentity(),
              scale: 1,
              aaPriority: "hero",
              castShadow: true,
              tag: "player",
            },
          },
        ],
        false,
      );
    },

    onBeforeStep(dt: number, tick: number, app: GameApp) {
      const [ix, iy] = app.input.vector2();
      const spinSpeed = app.input.pressed("jump") ? 3.2 : 0.9;
      state.yaw += spinSpeed * dt;
      state.pos[0] += ix * 6.5 * dt;
      state.pos[2] += iy * 6.5 * dt;

      const hero = app.world.getEntity("hero");
      if (hero) {
        const bob = Math.sin(tick * app.loop.fixedDt * 3) * 0.18;
        hero.pos = [state.pos[0], Math.max(0, 0.25 + bob), state.pos[2]];
        hero.rot = quatFromYawPitchRoll(state.yaw, 0, 0);
      }
    },
  };
}

/** Boot a pure headless instance for deterministic Node tests and CI verification. */
export function createHeadlessGame(seed = GAME_CONFIG.seed): {
  app: GameApp;
  state: BlankGameState;
} {
  const app = createGameApp({
    seed,
    headless: true,
    world: { ...GAME_CONFIG.world, seed },
    physics: GAME_CONFIG.physics,
  });
  const plugin = createGamePlugin();
  app.use(plugin);
  return { app, state: plugin.state };
}
`;
}

function renderEjectedGameTs(hasAssetsJson: boolean, sceneSeed: number): string {
  const assetsImports = hasAssetsJson
    ? `import { compileBlueprint, type BlueprintSpec } from "@aastack/blueprint";\nimport assetsData from "./assets.json";\n`
    : "";

  const blueprintRegistration = hasAssetsJson
    ? `
  const rawAssets: unknown[] = Array.isArray(assetsData)
    ? assetsData
    : assetsData && typeof assetsData === "object" && "assets" in assetsData && Array.isArray((assetsData as { assets?: unknown[] }).assets)
      ? (assetsData as { assets: unknown[] }).assets
      : [];

  for (const spec of rawAssets) {
    if (spec && typeof spec === "object" && "id" in spec && "size" in spec && "ops" in spec) {
      world.registerAsset(compileBlueprint(spec as BlueprintSpec));
    }
  }
`
    : "";

  return `/**
 * Ejected AASpriteStacker scene runner.
 * Loads src/scene.json directly into @aastack/kernel's deterministic GameApp runtime.
 */

import type { RendererOptions } from "@aastack/core";
import {
  createVolumeAsset,
  type SceneDocument,
  type SceneWorld,
  type Vec3,
  type VolumeAsset,
} from "@aastack/core/sim";
${assetsImports}import { createGameApp, type GameApp, type KernelPlugin } from "@aastack/kernel";
import sceneData from "./scene.json";

const INITIAL_SCENE = sceneData as unknown as SceneDocument;

export const GAME_CONFIG = {
  seed: typeof INITIAL_SCENE.seed === "number" ? INITIAL_SCENE.seed : ${sceneSeed},
  world: INITIAL_SCENE,
  physics: {
    gravity: [0, -28, 0] as Vec3,
    groundY: INITIAL_SCENE.terrain?.enabled ? null : 0,
    useTerrain: Boolean(INITIAL_SCENE.terrain?.enabled),
  },
  renderer: {
    background: INITIAL_SCENE.terrain?.enabled ? "terrain" : "studio",
    instanceBatching: "auto",
  } satisfies RendererOptions,
};

function createPlaceholderAsset(assetId: string): VolumeAsset {
  const w = 8;
  const l = 8;
  const h = 8;
  const rgba = new Uint8Array(w * l * h * 4);
  let hash = 2166136261;
  for (let i = 0; i < assetId.length; i++) {
    hash = Math.imul(hash ^ assetId.charCodeAt(i), 16777619) >>> 0;
  }
  const r = 90 + (hash & 0x7f);
  const g = 90 + ((hash >>> 8) & 0x7f);
  const b = 90 + ((hash >>> 16) & 0x7f);
  for (let i = 0; i < w * l * h; i++) {
    const p = i * 4;
    rgba[p] = r;
    rgba[p + 1] = g;
    rgba[p + 2] = b;
    rgba[p + 3] = 255;
  }
  return createVolumeAsset({
    id: assetId,
    name: assetId,
    w,
    l,
    h,
    rgba,
    voxelScale: 0.25,
    pivot: [w * 0.5, l * 0.5, 0],
  });
}

export function registerSceneAssets(world: SceneWorld): void {${blueprintRegistration}
  for (const ent of world.doc.entities) {
    if (!world.getAsset(ent.assetId)) {
      world.registerAsset(createPlaceholderAsset(ent.assetId));
    }
  }
}

export function createGamePlugin(): KernelPlugin {
  const homeCamPos: Vec3 = [...INITIAL_SCENE.camera.pos];
  const homeCamTarget: Vec3 = [...INITIAL_SCENE.camera.target];

  return {
    id: "ejected-scene",

    install(app: GameApp) {
      app.world.restore(JSON.stringify(INITIAL_SCENE));
      registerSceneAssets(app.world);
    },

    onBeforeStep(dt: number, _tick: number, app: GameApp) {
      const [ix, iy] = app.input.vector2();
      if (Math.hypot(ix, iy) > 0.05) {
        const panSpeed = 16 * dt;
        app.world.doc.camera.pos[0] += ix * panSpeed;
        app.world.doc.camera.pos[2] += iy * panSpeed;
        app.world.doc.camera.target[0] += ix * panSpeed;
        app.world.doc.camera.target[2] += iy * panSpeed;
      }

      if (app.input.justPressed("interact")) {
        app.world.doc.camera.pos = [...homeCamPos];
        app.world.doc.camera.target = [...homeCamTarget];
      }
    },
  };
}

/** Boot a pure headless instance for deterministic Node tests and CI verification. */
export function createHeadlessGame(seed = GAME_CONFIG.seed): { app: GameApp } {
  const app = createGameApp({
    seed,
    headless: true,
    world: { ...GAME_CONFIG.world, seed },
    physics: GAME_CONFIG.physics,
  });
  app.use(createGamePlugin());
  return { app };
}
`;
}

function renderHeadlessTestMjs(template: ScaffoldTemplate | "ejected"): string {
  if (template === "ejected") {
    return `import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { computeWorldChecksum, createGameApp } from "@aastack/kernel";

const sceneDoc = JSON.parse(
  readFileSync(new URL("../src/scene.json", import.meta.url), "utf8"),
);

function runEjectedSim(ticks) {
  const app = createGameApp({
    seed: typeof sceneDoc.seed === "number" ? sceneDoc.seed : 7,
    headless: true,
    world: sceneDoc,
  });
  app.world.restore(JSON.stringify(sceneDoc));
  app.stepTicks(ticks);
  const checksum = computeWorldChecksum(app.world, app.loop.tick, app.rng.sim.getState());
  return { app, checksum };
}

test("ejected scene simulates deterministically with bit-exact checksum parity", () => {
  const runA = runEjectedSim(60);
  const runB = runEjectedSim(60);

  assert.equal(runA.checksum, runB.checksum);
  assert.equal(runA.app.checksum(), runA.checksum);
  assert.equal(runA.app.world.doc.entities.length, sceneDoc.entities.length);

  const snap = runA.app.snapshotBinary();
  runA.app.stepTicks(15);
  runA.app.restoreBinary(snap);
  assert.equal(runA.app.checksum(), runB.checksum);

  runA.app.dispose();
  runB.app.dispose();
});
`;
  }

  if (template === "unstack-arcade") {
    return `import test from "node:test";
import assert from "node:assert/strict";

import { createVolumeAsset, quatIdentity } from "@aastack/core/sim";
import {
  computeWorldChecksum,
  createGameApp,
  LAYER_DEBRIS,
  unstackEntity,
} from "@aastack/kernel";

function createCrateAsset(id) {
  const rgba = new Uint8Array(6 * 6 * 8 * 4);
  rgba.fill(220);
  return createVolumeAsset({ id, w: 6, l: 6, h: 8, rgba, voxelScale: 0.25, pivot: [3, 3, 0] });
}

function runUnstackSim(seed) {
  const app = createGameApp({
    seed,
    headless: true,
    world: { seed, terrain: { enabled: false } },
    physics: { groundY: 0 },
  });

  app.world.registerAsset(createCrateAsset("tower"));
  app.world.registerAsset(createCrateAsset("pine"));
  app.world.applyPatch(
    [
      {
        op: "spawn",
        entity: { id: "tower_0", assetId: "tower", pos: [0, 0, 0], rot: quatIdentity(), scale: 1 },
      },
      {
        op: "spawn",
        entity: {
          id: "pine_0",
          assetId: "pine",
          pos: [4, 0, 0],
          rot: quatIdentity(),
          scale: 1,
          tag: "tree",
        },
      },
    ],
    false,
  );

  app.physics.addForceField({
    id: "rotor_wash",
    kind: "vortex",
    pos: [1, 4, 0],
    radius: 12,
    strength: 38,
    lift: 4,
    bendTag: "tree",
    mask: LAYER_DEBRIS,
  });

  const unstacked = unstackEntity(app.world, app.physics, "tower_0", {
    slices: 8,
    rng: app.rng.sim,
  });

  app.stepTicks(90);
  const checksum = computeWorldChecksum(app.world, app.loop.tick, app.rng.sim.getState());
  return { app, unstacked, checksum };
}

test("unstack-arcade headless sim is bit-exact deterministic with ForceField bend", () => {
  const runA = runUnstackSim(1337);
  const runB = runUnstackSim(1337);

  assert.equal(runA.unstacked.slabIds.length, 8);
  assert.equal(runA.checksum, runB.checksum);
  assert.equal(runA.app.checksum(), runA.checksum);

  const pineBend = runA.app.world.getEntity("pine_0")?.bend;
  assert.ok(pineBend && Math.hypot(pineBend[0], pineBend[1]) > 0.1, "ForceField should bend tree");

  const snap = runA.app.snapshotBinary();
  runA.app.stepTicks(20);
  runA.app.restoreBinary(snap);
  assert.equal(runA.app.checksum(), runB.checksum);

  runA.app.dispose();
  runB.app.dispose();
});
`;
  }

  if (template === "isometric-rpg") {
    return `import test from "node:test";
import assert from "node:assert/strict";

import { quatIdentity } from "@aastack/core/sim";
import {
  computeWorldChecksum,
  createGameApp,
  findPath,
  LAYER_PLAYER,
  LAYER_WORLD,
  NavGrid,
} from "@aastack/kernel";

function runRpgSim(seed) {
  const app = createGameApp({
    seed,
    headless: true,
    world: { seed, terrain: { enabled: false } },
    physics: { groundY: 0 },
  });

  app.world.applyPatch(
    [
      {
        op: "spawn",
        entity: { id: "hero", assetId: "hero", pos: [0, 0, 5], rot: quatIdentity(), scale: 1 },
      },
    ],
    false,
  );

  app.physics.addBody({
    id: "terrace",
    kind: "static",
    shape: { type: "aabb", halfExtents: [2, 0.225, 2] },
    pos: [0, 0.225, 0],
    layer: LAYER_WORLD,
  });

  app.physics.addBody({
    id: "hero",
    entityId: "hero",
    kind: "kinematic",
    shape: { type: "capsule", radius: 0.5, halfHeight: 0.6 },
    pos: [0, 1.1, 3.0],
    layer: LAYER_PLAYER,
    mask: LAYER_WORLD,
  });

  const grid = new NavGrid({ width: 16, depth: 16, cellSize: 1.5, originX: -12, originZ: -12 });
  grid.stampBox(-1.2, -1.2, 1.2, 1.2, true);
  const path = findPath(grid, [-6, 0, 0], [6, 0, 0], { allowDiagonal: true, smooth: true });

  app.use({
    id: "test-driver",
    onBeforeStep(dt) {
      const res = app.physics.moveAndSlide("hero", [0, -14, -7], dt, {
        stepHeight: 0.65,
        world: app.world,
      });
      const ent = app.world.getEntity("hero");
      if (ent) ent.pos = [res.pos[0], Math.max(0, res.pos[1] - 1.1), res.pos[2]];
    },
  });

  app.stepTicks(60);
  const checksum = computeWorldChecksum(app.world, app.loop.tick, app.rng.sim.getState());
  return { app, path, checksum };
}

test("isometric-rpg headless sim verifies NavGrid A*, moveAndSlide, and deterministic checksum", () => {
  const runA = runRpgSim(2048);
  const runB = runRpgSim(2048);

  assert.ok(runA.path.length >= 2, "findPath should return waypoints around obstacle");
  assert.equal(runA.checksum, runB.checksum);
  assert.equal(runA.app.checksum(), runA.checksum);

  runA.app.dispose();
  runB.app.dispose();
});
`;
  }

  if (template === "flight-6dof") {
    return `import test from "node:test";
import assert from "node:assert/strict";

import {
  quatFromAxisAngle,
  quatIdentity,
  quatMul,
  quatNorm,
  quatRotateVec3,
  vec3Add,
  vec3Scale,
} from "@aastack/core/sim";
import { computeWorldChecksum, createGameApp } from "@aastack/kernel";

function runFlightSim(seed) {
  const app = createGameApp({
    seed,
    headless: true,
    world: { seed, terrain: { enabled: true, seed } },
    physics: { gravity: [0, 0, 0], groundY: null, useTerrain: true },
  });

  app.world.applyPatch(
    [
      {
        op: "spawn",
        entity: { id: "player", assetId: "jet", pos: [0, 24, 0], rot: quatIdentity(), scale: 1 },
      },
    ],
    false,
  );

  app.use({
    id: "flight-driver",
    onBeforeStep(dt) {
      const jet = app.world.getEntity("player");
      if (!jet) return;
      const qTurn = quatFromAxisAngle([0, 0, 1], -0.8 * dt);
      jet.rot = quatNorm(quatMul(jet.rot, qTurn));
      const fwd = quatRotateVec3(jet.rot, [0, 0, -1]);
      jet.pos = vec3Add(jet.pos, vec3Scale(fwd, 28 * dt));
    },
  });

  app.stepTicks(120);
  const checksum = computeWorldChecksum(app.world, app.loop.tick, app.rng.sim.getState());
  return { app, checksum };
}

test("flight-6dof headless sim advances deterministically with identical checksum", () => {
  const runA = runFlightSim(4096);
  const runB = runFlightSim(4096);

  assert.equal(runA.checksum, runB.checksum);
  assert.equal(runA.app.checksum(), runA.checksum);
  assert.ok(runA.app.world.getEntity("player").pos[2] < -40);

  runA.app.dispose();
  runB.app.dispose();
});
`;
  }

  return `import test from "node:test";
import assert from "node:assert/strict";

import { quatFromYawPitchRoll, quatIdentity } from "@aastack/core/sim";
import { computeWorldChecksum, createGameApp } from "@aastack/kernel";

function runBlankSim(seed) {
  const app = createGameApp({
    seed,
    headless: true,
    world: { seed, terrain: { enabled: false } },
  });

  app.world.applyPatch(
    [
      {
        op: "spawn",
        entity: { id: "hero", assetId: "starter_cube", pos: [0, 0, 0], rot: quatIdentity(), scale: 1 },
      },
    ],
    false,
  );

  app.use({
    id: "blank-driver",
    onBeforeStep(_dt, tick) {
      const hero = app.world.getEntity("hero");
      if (!hero) return;
      const t = tick * app.loop.fixedDt;
      hero.rot = quatFromYawPitchRoll(t, 0, 0);
      hero.pos = [Math.sin(t) * 2, 0.25, Math.cos(t) * 2];
    },
  });

  app.stepTicks(90);
  const checksum = computeWorldChecksum(app.world, app.loop.tick, app.rng.sim.getState());
  return { app, checksum };
}

test("blank starter headless sim is bit-exact deterministic", () => {
  const runA = runBlankSim(7);
  const runB = runBlankSim(7);

  assert.equal(runA.checksum, runB.checksum);
  assert.equal(runA.app.checksum(), runA.checksum);

  const snap = runA.app.snapshotBinary();
  runA.app.stepTicks(15);
  runA.app.restoreBinary(snap);
  assert.equal(runA.app.checksum(), runB.checksum);

  runA.app.dispose();
  runB.app.dispose();
});
`;
}

function renderPilotMjs(template: ScaffoldTemplate | "ejected"): string {
  const zeroNanHelper = `function checkZeroNaN(app) {
  for (const e of app.world.doc.entities) {
    if (!e.pos.every(Number.isFinite) || !e.rot.every(Number.isFinite)) {
      return { ok: false, detail: \`Non-finite transform on entity "\${e.id}"\` };
    }
    const sc = Array.isArray(e.scale) ? e.scale : [e.scale, e.scale, e.scale];
    if (!sc.every(Number.isFinite)) {
      return { ok: false, detail: \`Non-finite scale on entity "\${e.id}"\` };
    }
  }
  for (const b of app.physics.listBodies()) {
    if (!b.pos.every(Number.isFinite) || !b.vel.every(Number.isFinite) || !b.rot.every(Number.isFinite)) {
      return { ok: false, detail: \`Non-finite physics body "\${b.id}"\` };
    }
  }
  return { ok: true, detail: \`\${app.world.doc.entities.length} entities, \${app.physics.listBodies().length} bodies finite\` };
}`;

  if (template === "ejected") {
    return `/**
 * Deterministic headless GamePilot verification script for the ejected scene.
 * Run via: npm run test:pilot
 */

import { readFileSync } from "node:fs";
import { createGameApp } from "@aastack/kernel";
import { formatPilotReport, runGamePilot } from "@aastack/kernel/pilot";

const sceneDoc = JSON.parse(
  readFileSync(new URL("../src/scene.json", import.meta.url), "utf8"),
);

${zeroNanHelper}

function createPilotApp() {
  const seed = typeof sceneDoc.seed === "number" ? sceneDoc.seed : 7;
  const app = createGameApp({
    seed,
    headless: true,
    world: sceneDoc,
  });
  app.world.restore(JSON.stringify(sceneDoc));
  app.use({
    id: "pilot-camera-pan",
    onBeforeStep(dt, _tick, a) {
      const [ix, iy] = a.input.vector2();
      if (Math.hypot(ix, iy) > 0.05) {
        const pan = 16 * dt;
        a.world.doc.camera.pos[0] += ix * pan;
        a.world.doc.camera.pos[2] += iy * pan;
        a.world.doc.camera.target[0] += ix * pan;
        a.world.doc.camera.target[2] += iy * pan;
      }
    },
  });
  return app;
}

const pilot = {
  name: "ejected-scene-pilot",
  maxTicks: 120,
  init(app) {
    return {
      startCamX: app.world.doc.camera.pos[0],
      initialEntityCount: app.world.doc.entities.length,
    };
  },
  step(app, ctx) {
    if (ctx.tick === 0) {
      ctx.mark("pan-right-start");
      app.input.injectAction("moveRight", 1);
    } else if (ctx.tick === 60) {
      ctx.mark("pan-right-stop");
      app.input.injectAction("moveRight", 0);
    }
  },
  report(app, state) {
    const nan = checkZeroNaN(app);
    const camMoved = Math.abs(app.world.doc.camera.pos[0] - state.startCamX);
    return [
      { name: "zeroNaN", pass: nan.ok, detail: nan.detail },
      {
        name: "cameraRespondsToInput",
        pass: camMoved > 5,
        detail: \`deltaX=\${camMoved.toFixed(2)}\`,
      },
      {
        name: "entityCountPreserved",
        pass: app.world.doc.entities.length === state.initialEntityCount,
        detail: \`entities=\${app.world.doc.entities.length}\`,
      },
    ];
  },
};

const appA = createPilotApp();
const appB = createPilotApp();
const runA = runGamePilot(appA, pilot);
const runB = runGamePilot(appB, pilot);
appA.dispose();
appB.dispose();

console.log(formatPilotReport(runA));
const parity = runA.checksum === runB.checksum;
console.log(\`\${parity ? "PASS" : "FAIL"} deterministicChecksumParity: runA=0x\${runA.checksum}, runB=0x\${runB.checksum}\`);

if (!runA.ok || !runB.ok || !parity) {
  process.exit(1);
}
`;
  }

  if (template === "unstack-arcade") {
    return `/**
 * Deterministic headless GamePilot verification script for unstack-arcade.
 * Run via: npm run test:pilot
 */

import { createVolumeAsset, quatIdentity } from "@aastack/core/sim";
import {
  createGameApp,
  LAYER_DEBRIS,
  LAYER_PLAYER,
  LAYER_WORLD,
  unstackEntity,
} from "@aastack/kernel";
import { formatPilotReport, runGamePilot } from "@aastack/kernel/pilot";

${zeroNanHelper}

function createBoxAsset(id, h = 10) {
  const rgba = new Uint8Array(6 * 6 * h * 4).fill(220);
  return createVolumeAsset({
    id,
    w: 6,
    l: 6,
    h,
    rgba,
    voxelScale: 0.25,
    pivot: [3, 3, 0],
    computeSdf: false,
  });
}

function createPilotApp(seed = 1337) {
  const app = createGameApp({
    seed,
    headless: true,
    world: { seed, terrain: { enabled: false } },
    physics: { groundY: 0, gravity: [0, -28, 0] },
  });

  app.world.registerAsset(createBoxAsset("mech", 10));
  app.world.registerAsset(createBoxAsset("tower", 16));
  app.world.applyPatch(
    [
      {
        op: "spawn",
        entity: { id: "player", assetId: "mech", pos: [0, 0, 0], rot: quatIdentity(), scale: 1, tag: "player" },
      },
      {
        op: "spawn",
        entity: { id: "tower_0", assetId: "tower", pos: [6, 0, 0], rot: quatIdentity(), scale: 1, tag: "destructible" },
      },
    ],
    false,
  );

  app.physics.addBody({
    id: "player",
    entityId: "player",
    kind: "kinematic",
    shape: { type: "capsule", radius: 0.9, halfHeight: 0.7 },
    pos: [0, 1.6, 0],
    layer: LAYER_PLAYER,
    mask: LAYER_WORLD,
  });

  app.physics.addForceField({
    id: "rotor_wash",
    kind: "vortex",
    pos: [4, 5, 0],
    radius: 12,
    strength: 32,
    lift: 4,
    mask: LAYER_DEBRIS,
  });

  let unstacked = false;
  app.use({
    id: "unstack-pilot-sim",
    onBeforeStep(dt, _tick, a) {
      const [ix, iy] = a.input.vector2();
      const slide = a.physics.moveAndSlide("player", [ix * 10.5, -14, iy * 10.5], dt, {
        stepHeight: 0.65,
        world: a.world,
      });
      const ent = a.world.getEntity("player");
      if (ent) {
        ent.pos = [slide.pos[0], Math.max(0, slide.pos[1] - 1.6), slide.pos[2]];
      }
      if (!unstacked && a.input.justPressed("fire")) {
        unstacked = true;
        unstackEntity(a.world, a.physics, "tower_0", {
          slices: 8,
          burstSpeed: 8,
          liftSpeed: 9,
          spinSpeed: 5,
          lifetime: 0,
          originalAction: "hide",
          rng: a.rng.sim,
        });
        a.audio.playSynth("unstack");
      }
    },
  });

  return app;
}

const pilot = {
  name: "unstack-arcade-pilot",
  maxTicks: 180,
  init(app) {
    const p = app.world.getEntity("player");
    return { startPos: p ? [...p.pos] : [0, 0, 0] };
  },
  step(app, ctx) {
    if (ctx.tick === 0) {
      ctx.mark("move-toward-tower");
      app.input.injectAction("moveRight", 1);
    } else if (ctx.tick === 24) {
      app.input.injectAction("moveRight", 0);
      ctx.mark("trigger-unstack");
      app.input.injectAction("fire", true);
    } else if (ctx.tick === 25) {
      app.input.injectAction("fire", false);
    }
  },
  report(app, state) {
    const nan = checkZeroNaN(app);
    const p = app.world.getEntity("player");
    const moved = p
      ? Math.hypot(p.pos[0] - state.startPos[0], p.pos[1] - state.startPos[1], p.pos[2] - state.startPos[2])
      : 0;
    const slabs = app.world.doc.entities.filter((e) => Array.isArray(e.sliceClip));
    const audioPlayed = app.audio.getLog().some((e) => e.id === "unstack");
    return [
      { name: "zeroNaN", pass: nan.ok, detail: nan.detail },
      { name: "playerMoved", pass: moved >= 2.5, detail: \`displacement=\${moved.toFixed(2)}\` },
      { name: "towerUnstackedSlabs", pass: slabs.length === 8, detail: \`slabs=\${slabs.length}\` },
      { name: "unstackAudioLogged", pass: audioPlayed, detail: \`audioEvents=\${app.audio.getLog().length}\` },
    ];
  },
};

const appA = createPilotApp(1337);
const appB = createPilotApp(1337);
const runA = runGamePilot(appA, pilot);
const runB = runGamePilot(appB, pilot);
appA.dispose();
appB.dispose();

console.log(formatPilotReport(runA));
const parity = runA.checksum === runB.checksum;
console.log(\`\${parity ? "PASS" : "FAIL"} deterministicChecksumParity: runA=0x\${runA.checksum}, runB=0x\${runB.checksum}\`);

if (!runA.ok || !runB.ok || !parity) {
  process.exit(1);
}
`;
  }

  if (template === "isometric-rpg") {
    return `/**
 * Deterministic headless GamePilot verification script for isometric-rpg.
 * Run via: npm run test:pilot
 */

import { quatIdentity } from "@aastack/core/sim";
import {
  createGameApp,
  findPath,
  LAYER_PLAYER,
  LAYER_WORLD,
  NavGrid,
} from "@aastack/kernel";
import { formatPilotReport, runGamePilot } from "@aastack/kernel/pilot";

${zeroNanHelper}

function createPilotApp(seed = 2048) {
  const app = createGameApp({
    seed,
    headless: true,
    world: { seed, terrain: { enabled: false } },
    physics: { groundY: 0 },
  });

  app.world.applyPatch(
    [
      {
        op: "spawn",
        entity: { id: "hero", assetId: "hero", pos: [0, 0, 4.5], rot: quatIdentity(), scale: 1, tag: "player" },
      },
    ],
    false,
  );

  app.physics.addBody({
    id: "terrace",
    kind: "static",
    shape: { type: "aabb", halfExtents: [2.0, 0.225, 2.0] },
    pos: [0, 0.225, 0],
    layer: LAYER_WORLD,
  });

  app.physics.addBody({
    id: "hero",
    entityId: "hero",
    kind: "kinematic",
    shape: { type: "capsule", radius: 0.65, halfHeight: 0.65 },
    pos: [0, 1.3, 4.5],
    layer: LAYER_PLAYER,
    mask: LAYER_WORLD,
  });

  app.use({
    id: "rpg-pilot-sim",
    onBeforeStep(dt, _tick, a) {
      const [ix, iy] = a.input.vector2();
      const dash = a.input.pressed("jump") ? 1.45 : 1.0;
      const slide = a.physics.moveAndSlide("hero", [ix * 7.5 * dash, -14, iy * 7.5 * dash], dt, {
        stepHeight: 0.65,
        world: a.world,
      });
      const hero = a.world.getEntity("hero");
      if (hero) {
        hero.pos = [slide.pos[0], Math.max(0, slide.pos[1] - 1.3), slide.pos[2]];
      }
    },
  });

  return app;
}

const navGrid = new NavGrid({ width: 16, depth: 16, cellSize: 1.5, originX: -12, originZ: -12 });
navGrid.stampBox(-1.2, -1.2, 1.2, 1.2, true);
const navPath = findPath(navGrid, [-6, 0, 0], [6, 0, 0], { allowDiagonal: true, smooth: true });

const pilot = {
  name: "isometric-rpg-pilot",
  maxTicks: 120,
  init(app) {
    const hero = app.world.getEntity("hero");
    return { startPos: hero ? [...hero.pos] : [0, 0, 0], maxY: 0 };
  },
  step(app, ctx, state) {
    if (ctx.tick === 0) {
      ctx.mark("advance-north-onto-terrace");
      app.input.injectAction("moveUp", 1);
      app.input.injectAction("jump", true);
    } else if (ctx.tick === 75) {
      ctx.mark("stop-movement");
      app.input.injectAction("moveUp", 0);
      app.input.injectAction("jump", false);
    }
    const hero = app.world.getEntity("hero");
    if (hero && hero.pos[1] > state.maxY) state.maxY = hero.pos[1];
  },
  report(app, state) {
    const nan = checkZeroNaN(app);
    const hero = app.world.getEntity("hero");
    const moved = hero
      ? Math.hypot(hero.pos[0] - state.startPos[0], hero.pos[1] - state.startPos[1], hero.pos[2] - state.startPos[2])
      : 0;
    return [
      { name: "zeroNaN", pass: nan.ok, detail: nan.detail },
      { name: "heroDisplaced", pass: moved >= 3.0, detail: \`displacement=\${moved.toFixed(2)}\` },
      { name: "steppedOntoTerrace", pass: state.maxY >= 0.4, detail: \`maxY=\${state.maxY.toFixed(3)}\` },
      { name: "navPathFound", pass: navPath.length >= 2, detail: \`waypoints=\${navPath.length}\` },
    ];
  },
};

const appA = createPilotApp(2048);
const appB = createPilotApp(2048);
const runA = runGamePilot(appA, pilot);
const runB = runGamePilot(appB, pilot);
appA.dispose();
appB.dispose();

console.log(formatPilotReport(runA));
const parity = runA.checksum === runB.checksum;
console.log(\`\${parity ? "PASS" : "FAIL"} deterministicChecksumParity: runA=0x\${runA.checksum}, runB=0x\${runB.checksum}\`);

if (!runA.ok || !runB.ok || !parity) {
  process.exit(1);
}
`;
  }

  if (template === "flight-6dof") {
    return `/**
 * Deterministic headless GamePilot verification script for flight-6dof.
 * Run via: npm run test:pilot
 */

import {
  clamp,
  quatFromAxisAngle,
  quatIdentity,
  quatMul,
  quatNorm,
  quatRotateVec3,
  vec3Add,
  vec3Scale,
} from "@aastack/core/sim";
import { createGameApp } from "@aastack/kernel";
import { formatPilotReport, runGamePilot } from "@aastack/kernel/pilot";

${zeroNanHelper}

function createPilotApp(seed = 4096) {
  const app = createGameApp({
    seed,
    headless: true,
    world: { seed, terrain: { enabled: true, seed, maxHeight: 16, scale: 0.0085, waveTime: 0, terraceSteps: 6 } },
    physics: { gravity: [0, 0, 0], groundY: null, useTerrain: true },
  });

  app.world.applyPatch(
    [
      {
        op: "spawn",
        entity: { id: "player", assetId: "jet", pos: [0, 24, 0], rot: quatIdentity(), scale: 1, tag: "player" },
      },
    ],
    false,
  );

  app.use({
    id: "flight-pilot-sim",
    onBeforeStep(dt, _tick, a) {
      const jet = a.world.getEntity("player");
      if (!jet) return;
      const [rollInput, pitchInput] = a.input.vector2();
      const speed = a.input.pressed("jump") ? 42 : 26;
      const qPitch = quatFromAxisAngle([1, 0, 0], -pitchInput * 1.4 * dt);
      const qRoll = quatFromAxisAngle([0, 0, 1], -rollInput * 2.0 * dt);
      jet.rot = quatNorm(quatMul(jet.rot, quatMul(qPitch, qRoll)));
      const fwd = quatRotateVec3(jet.rot, [0, 0, -1]);
      const next = vec3Add(jet.pos, vec3Scale(fwd, speed * dt));
      const floorY = a.world.sampleTerrainHeight(next[0], next[2]) + 3.0;
      jet.pos = [next[0], clamp(next[1], floorY, 96), next[2]];
    },
  });

  return app;
}

const pilot = {
  name: "flight-6dof-pilot",
  maxTicks: 180,
  init(app) {
    const jet = app.world.getEntity("player");
    return { startPos: jet ? [...jet.pos] : [0, 24, 0] };
  },
  step(app, ctx) {
    if (ctx.tick === 0) {
      ctx.mark("afterburner-climb-and-bank");
      app.input.injectAction("jump", true);
      app.input.injectAction("moveRight", 0.5);
    } else if (ctx.tick === 90) {
      ctx.mark("level-cruise");
      app.input.injectAction("moveRight", 0);
      app.input.injectAction("jump", false);
    }
  },
  report(app, state) {
    const nan = checkZeroNaN(app);
    const jet = app.world.getEntity("player");
    const dist = jet
      ? Math.hypot(jet.pos[0] - state.startPos[0], jet.pos[1] - state.startPos[1], jet.pos[2] - state.startPos[2])
      : 0;
    return [
      { name: "zeroNaN", pass: nan.ok, detail: nan.detail },
      { name: "flightDisplacement", pass: dist >= 40, detail: \`distance=\${dist.toFixed(2)}\` },
      { name: "altitudeInSafeEnvelope", pass: Boolean(jet && jet.pos[1] >= 3 && jet.pos[1] <= 96), detail: \`alt=\${jet ? jet.pos[1].toFixed(2) : "missing"}\` },
    ];
  },
};

const appA = createPilotApp(4096);
const appB = createPilotApp(4096);
const runA = runGamePilot(appA, pilot);
const runB = runGamePilot(appB, pilot);
appA.dispose();
appB.dispose();

console.log(formatPilotReport(runA));
const parity = runA.checksum === runB.checksum;
console.log(\`\${parity ? "PASS" : "FAIL"} deterministicChecksumParity: runA=0x\${runA.checksum}, runB=0x\${runB.checksum}\`);

if (!runA.ok || !runB.ok || !parity) {
  process.exit(1);
}
`;
  }

  // blank template
  return `/**
 * Deterministic headless GamePilot verification script for blank starter.
 * Run via: npm run test:pilot
 */

import { quatFromYawPitchRoll, quatIdentity } from "@aastack/core/sim";
import { createGameApp } from "@aastack/kernel";
import { formatPilotReport, runGamePilot } from "@aastack/kernel/pilot";

${zeroNanHelper}

function createPilotApp(seed = 7) {
  const app = createGameApp({
    seed,
    headless: true,
    world: { seed, terrain: { enabled: false } },
  });

  app.world.applyPatch(
    [
      {
        op: "spawn",
        entity: { id: "hero", assetId: "starter_cube", pos: [0, 0, 0], rot: quatIdentity(), scale: 1, tag: "player" },
      },
    ],
    false,
  );

  let yaw = 0;
  const pos = [0, 0, 0];
  app.use({
    id: "blank-pilot-sim",
    onBeforeStep(dt, tick, a) {
      const [ix, iy] = a.input.vector2();
      const spin = a.input.pressed("jump") ? 3.2 : 0.9;
      yaw += spin * dt;
      pos[0] += ix * 6.5 * dt;
      pos[2] += iy * 6.5 * dt;
      const hero = a.world.getEntity("hero");
      if (hero) {
        const bob = Math.sin(tick * a.loop.fixedDt * 3) * 0.18;
        hero.pos = [pos[0], Math.max(0, 0.25 + bob), pos[2]];
        hero.rot = quatFromYawPitchRoll(yaw, 0, 0);
      }
    },
  });

  return app;
}

const pilot = {
  name: "blank-starter-pilot",
  maxTicks: 120,
  init(app) {
    const hero = app.world.getEntity("hero");
    return { startPos: hero ? [...hero.pos] : [0, 0, 0] };
  },
  step(app, ctx) {
    if (ctx.tick === 0) {
      ctx.mark("move-and-spin-boost");
      app.input.injectAction("moveRight", 1);
      app.input.injectAction("jump", true);
    } else if (ctx.tick === 60) {
      ctx.mark("coast");
      app.input.injectAction("moveRight", 0);
      app.input.injectAction("jump", false);
    }
  },
  report(app, state) {
    const nan = checkZeroNaN(app);
    const hero = app.world.getEntity("hero");
    const moved = hero
      ? Math.hypot(hero.pos[0] - state.startPos[0], hero.pos[1] - state.startPos[1], hero.pos[2] - state.startPos[2])
      : 0;
    return [
      { name: "zeroNaN", pass: nan.ok, detail: nan.detail },
      { name: "heroDisplaced", pass: moved >= 3.0, detail: \`displacement=\${moved.toFixed(2)}\` },
    ];
  },
};

const appA = createPilotApp(7);
const appB = createPilotApp(7);
const runA = runGamePilot(appA, pilot);
const runB = runGamePilot(appB, pilot);
appA.dispose();
appB.dispose();

console.log(formatPilotReport(runA));
const parity = runA.checksum === runB.checksum;
console.log(\`\${parity ? "PASS" : "FAIL"} deterministicChecksumParity: runA=0x\${runA.checksum}, runB=0x\${runB.checksum}\`);

if (!runA.ok || !runB.ok || !parity) {
  process.exit(1);
}
`;
}

function renderAgentsMd(opts: {
  title: string;
  template: ScaffoldTemplate | "ejected";
}): string {
  return `# ${opts.title} - Agent Guide

Project-local AI agent instructions for this AASpriteStacker (\`${opts.template}\`) workspace.

## 1. Commands

Run these commands before and after every change:

\`\`\`bash
npm run typecheck   # Strict TypeScript check (tsc --noEmit)
npm run test:pilot  # Deterministic headless GamePilot soak & checksum parity
npm test            # Node unit/simulation test suite
npm run build       # Typecheck + portable Vite production bundle (dist/)
\`\`\`

## 2. Coordinate System & Pivot Contract

- **World Space:** Right-handed Y-up (\`+X\` right, \`+Y\` up/altitude, \`-Z\` forward).
- **Voxel Asset Space:** \`[0..W, 0..L, 0..H]\` (\`+X\` right, \`+Y\` forward/nose, \`+Z\` up/roof).
- **Pivot Contract:**
  - \`VoxelCanvas.build()\` defaults \`pivot\` to \`[W/2, L/2, 0]\` (ground-anchored).
  - \`compileBlueprint()\` defaults \`pivot\` to \`[W/2, L/2, H/2]\` (volume center).
  - Always set \`pivot\` explicitly on grounded buildings, trees, vehicles, and props so they sit flush on \`Y = 0\`.

## 3. Headless Purity & Determinism

- Keep \`src/game.ts\` 100% pure zero-DOM ES2022 (no \`window\`, \`document\`, or WebGL2 calls); isolate browser boot inside \`src/main.ts\`.
- Use \`app.rng.sim\` for gameplay, spawning, physics, and AI; use \`app.rng.fx\` strictly for cosmetic particles/audio. Never call \`Math.random()\` in simulation code.
- Mark dense immobile scenery with \`static: true\` so \`StaticPointGridXZ\` CSR spatial culling skips dynamic per-tick updates.

## 4. VoxelCanvas & GamePilot Workflow

- Build detailed micro-voxel assets with \`VoxelCanvas\`, curated \`PALETTES\`, and \`scaleVolumeAssetScale2x\` from \`@aastack/blueprint\` (or declarative \`BlueprintSpec\` JSON + \`compileBlueprint\`).
- Keep actor volumes \`<= 512 KB\` GPU texture budget and use \`computeSdf: false\` for fast crisp \`voxel-dda\` architecture.
- Update \`tests/pilot.mjs\` (\`runGamePilot\` + \`formatPilotReport\` from \`@aastack/kernel/pilot\`) whenever adding gameplay loops, inputs, or win/loss states, and verify \`npm run test:pilot\` passes with zero NaNs and identical checksums across repeated runs.
`;
}

function renderProjectReadme(opts: {
  title: string;
  pkgName: string;
  template: ScaffoldTemplate | "ejected";
  includeDevtools: boolean;
  includeMcpConfig: boolean;
  hasAssetsJson?: boolean;
}): string {
  const templateDesc: Record<ScaffoldTemplate | "ejected", string> = {
    "unstack-arcade":
      "Isometric miniature-daylight arcade arena with 1-draw-call Sprite Un-Stacking (`unstackEntity`) and GPU/physics `ForceField` downwash.",
    "isometric-rpg":
      "2:1 dimetric isometric courtyard starter with `NavGrid` + `findPath` A* navigation, `moveAndSlide` terrace step-up, and trigger sensors.",
    "flight-6dof":
      "6-DOF quaternion voxel flight starter over the procedural island archipelago with wingtip contrail ribbons and sky-ring gates.",
    blank:
      "Minimal zero-boilerplate AASpriteStacker starter ready for custom voxel assets and `KernelPlugin` gameplay.",
    ejected:
      "Standalone Vite + TypeScript repository ejected directly from an existing `SceneDocument` (`src/scene.json`).",
  };

  const lines = [
    `# ${opts.title}`,
    "",
    templateDesc[opts.template],
    "",
    "## Quick Start",
    "",
    "```bash",
    "npm install",
    "npm run dev",
    "```",
    "",
    "## Scripts",
    "",
    "- `npm run dev` : Launch Vite development server with instant HMR.",
    "- `npm run build` : Typecheck (`tsc --noEmit`) and bundle portable static files into `dist/` (relative `base: \"./\"` for itch.io and static hosts).",
    "- `npm run preview` : Preview the production build locally.",
    "- `npm run typecheck` : Run strict TypeScript typechecking.",
    "- `npm run test:pilot` : Run deterministic headless `GamePilot` verification (`tests/pilot.mjs`) with zero-NaN and checksum parity checks.",
    "- `npm test` : Run deterministic headless Node simulation tests (`tests/headless-sim.test.mjs`) with `computeWorldChecksum()`.",
    "",
    "## Project Layout",
    "",
    "- `src/game.ts` : Pure zero-DOM simulation plugin and procedural voxel assets (runs identically in browser and headless Node).",
    "- `src/main.ts` : Browser WebGL2 + 2D HUD entrypoint wired to `createGameApp()`.",
    ...(opts.template === "ejected" ? ["- `src/scene.json` : Embedded `SceneDocument` snapshot loaded on startup."] : []),
    ...(opts.hasAssetsJson ? ["- `src/assets.json` : Ejected `BlueprintSpec` asset definitions compiled on boot."] : []),
    "- `tests/pilot.mjs` : Deterministic headless `GamePilot` playtest harness (`@aastack/kernel/pilot`).",
    "- `tests/headless-sim.test.mjs` : Deterministic fixed-step simulation and checksum verification suite.",
    "- `AGENTS.md` : Project-local AI agent guide (commands, coordinate/pivot contract, `VoxelCanvas` and `GamePilot` workflow).",
    "- `vite.config.ts` : Vite configuration using relative `./` asset paths.",
    "",
  ];

  if (opts.includeDevtools) {
    lines.push(
      "## Live Devtools",
      "",
      "During `npm run dev`, press `F3` to toggle the `@aastack/devtools` overlay (automatically tree-shaken out of production builds via `import.meta.env.DEV`).",
      "",
    );
  }

  if (opts.includeMcpConfig) {
    lines.push(
      "## AI Coding Agent Setup (MCP)",
      "",
      "This repository includes `.mcp.json` pre-configured for `@aastack/mcp` (`npx -y @aastack/mcp`).",
      "Antigravity, Cursor, Claude Code, and Gemini CLI detect `.mcp.json` automatically for live SceneIR patching, blueprint linting, and visual self-critique.",
      "",
    );
  }

  lines.push(
    "## Scaffolding & Eject",
    "",
    "Create another starter or eject a live scene JSON anytime with `create-aastack`:",
    "",
    "```bash",
    `npm create aastack@latest ${opts.pkgName} -- --template unstack-arcade`,
    "```",
    "",
  );

  return lines.join("\n");
}

function renderGameSourceForTemplate(template: ScaffoldTemplate): string {
  switch (template) {
    case "unstack-arcade":
      return renderUnstackArcadeGameTs();
    case "isometric-rpg":
      return renderIsometricRpgGameTs();
    case "flight-6dof":
      return renderFlight6DofGameTs();
    case "blank":
      return renderBlankGameTs();
  }
}

/**
 * Pure zero-DOM, zero-FS generator producing a complete Vite + TypeScript
 * AASpriteStacker project as a relative-path -> UTF-8 content map.
 */
export function generateProjectFiles(opts: ScaffoldOptions): Record<string, string> {
  const pkgName = normalizePackageName(opts.name);
  const title = formatDisplayTitle(opts.name || pkgName);
  const template = assertValidTemplate(opts.template);
  const engineVersion = opts.engineVersion?.trim() || DEFAULT_ENGINE_VERSION;
  const includeDevtools = opts.includeDevtools !== false;
  const includeMcpConfig = opts.includeMcpConfig !== false;

  const files: Record<string, string> = {
    "package.json": renderPackageJson({
      pkgName,
      engineVersion,
      includeDevtools,
    }),
    "tsconfig.json": renderTsConfig(),
    "vite.config.ts": renderViteConfig(),
    "index.html": renderIndexHtml(title, getControlsSummary(template), includeDevtools),
    "src/game.ts": renderGameSourceForTemplate(template),
    "src/main.ts": renderMainTs({
      includeDevtools,
      useTerrainShader: template === "flight-6dof",
    }),
    "tests/headless-sim.test.mjs": renderHeadlessTestMjs(template),
    "tests/pilot.mjs": renderPilotMjs(template),
    "AGENTS.md": renderAgentsMd({ title, template }),
    "README.md": renderProjectReadme({
      title,
      pkgName,
      template,
      includeDevtools,
      includeMcpConfig,
    }),
  };

  if (includeMcpConfig) {
    files[".mcp.json"] = renderMcpJson();
  }

  return files;
}

/**
 * Pure 1-click Eject generator: takes an existing SceneDocument JSON (plus optional
 * custom game source and BlueprintSpec assets JSON) and emits a complete, runnable
 * Vite + TypeScript project with `src/scene.json` pre-loaded into `createGameApp()`.
 */
export function ejectSceneToProjectFiles(opts: EjectOptions): Record<string, string> {
  const pkgName = normalizePackageName(opts.name);
  const title = formatDisplayTitle(opts.name || pkgName);
  const engineVersion = opts.engineVersion?.trim() || DEFAULT_ENGINE_VERSION;
  const includeDevtools = opts.includeDevtools !== false;
  const includeMcpConfig = opts.includeMcpConfig !== false;

  const sceneObj = parseJsonObject(opts.scene, "SceneDocument");
  const sceneJson = `${JSON.stringify(sceneObj, null, 2)}\n`;
  const sceneSeed = typeof sceneObj.seed === "number" && Number.isFinite(sceneObj.seed) ? sceneObj.seed : 7;
  const terrainObj = sceneObj.terrain;
  const terrainEnabled = Boolean(
    terrainObj && typeof terrainObj === "object" && (terrainObj as { enabled?: unknown }).enabled,
  );

  const hasAssetsJson = opts.assetsJson !== undefined && opts.assetsJson !== null;
  const customGameSource =
    typeof opts.gameSource === "string" && opts.gameSource.trim().length > 0
      ? opts.gameSource
      : null;

  const files: Record<string, string> = {
    "package.json": renderPackageJson({
      pkgName,
      engineVersion,
      includeDevtools,
      includeBlueprint: hasAssetsJson,
    }),
    "tsconfig.json": renderTsConfig(),
    "vite.config.ts": renderViteConfig(),
    "index.html": renderIndexHtml(title, getControlsSummary("ejected"), includeDevtools),
    "src/scene.json": sceneJson,
    "src/game.ts": customGameSource ?? renderEjectedGameTs(hasAssetsJson, sceneSeed),
    "src/main.ts": renderMainTs({
      includeDevtools,
      useTerrainShader: terrainEnabled,
      ejectedScene: true,
    }),
    "tests/headless-sim.test.mjs": renderHeadlessTestMjs("ejected"),
    "tests/pilot.mjs": renderPilotMjs("ejected"),
    "AGENTS.md": renderAgentsMd({ title, template: "ejected" }),
    "README.md": renderProjectReadme({
      title,
      pkgName,
      template: "ejected",
      includeDevtools,
      includeMcpConfig,
      hasAssetsJson,
    }),
  };

  if (hasAssetsJson) {
    files["src/assets.json"] = formatJsonValue(opts.assetsJson, "assetsJson");
  }

  if (includeMcpConfig) {
    files[".mcp.json"] = renderMcpJson();
  }

  return files;
}
