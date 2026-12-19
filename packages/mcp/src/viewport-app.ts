/**
 * SEP-1865 MCP App Live Viewport (`ui://aastack/viewport.html`) and structured scene payload
 * builders for @aastack/mcp (zero external URLs, strict CSP compliant, pure ES2022).
 */

import { normalizeScale3 } from "@aastack/core";
import type { SceneDocument, SceneWorld, Vec3, VolumeAsset } from "@aastack/core";
import { computeWorldChecksum } from "@aastack/kernel";

export const VIEWPORT_APP_URI = "ui://aastack/viewport.html";
export const VIEWPORT_APP_MIME = "text/html;profile=mcp-app";

export interface ViewportVoxelSlicePreview {
  grid: [number, number, number];
  palette: string[];
  layers: string[];
}

export interface ViewportEntitySummary {
  id: string;
  assetId: string;
  tag: string;
  visible: boolean;
  pos: [number, number, number];
  rot: [number, number, number, number];
  forward: [number, number, number];
  yawDeg: number;
  scale: [number, number, number];
  bounds: {
    size: [number, number, number];
    min: [number, number, number];
    max: [number, number, number];
  };
  sliceClip: [number, number] | null;
  parentId: string | null;
  alpha: number;
}

export interface ViewportAssetSummary {
  id: string;
  name: string;
  dimensions: [number, number, number];
  voxelScale: number;
  gpuTextureKB: number;
  slicePreview?: ViewportVoxelSlicePreview;
}

export interface ViewportStructuredContent {
  kind: "aastack.viewport.v1";
  label: string;
  style: string;
  aaMode: string;
  camera: {
    mode: string;
    pos: [number, number, number];
    target: [number, number, number];
  };
  sim: {
    seed: number;
    tick: number;
    time: number;
    ticksStepped: number;
    checksum: number;
    checksumHex: string;
  };
  stats: {
    entityCount: number;
    visibleEntities: number;
    assetCount: number;
    estimatedDrawCalls: number;
    estimatedVramKB: number;
    estimatedVramMB: number;
  };
  bounds: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    minZ: number;
    maxZ: number;
  };
  assets: ViewportAssetSummary[];
  entities: ViewportEntitySummary[];
  scene: SceneDocument;
}

export interface BuildViewportOptions {
  checksum?: number;
  ticks?: number;
  label?: string;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function cloneSceneDocument(doc: SceneDocument): SceneDocument {
  return JSON.parse(JSON.stringify(doc)) as SceneDocument;
}

const SLICE_PALETTE_CHARS = "0123456789abcdefghijklmnopqrstuv";

function rgbToHex(r: number, g: number, b: number): string {
  const hr = Math.max(0, Math.min(255, r | 0)).toString(16).padStart(2, "0");
  const hg = Math.max(0, Math.min(255, g | 0)).toString(16).padStart(2, "0");
  const hb = Math.max(0, Math.min(255, b | 0)).toString(16).padStart(2, "0");
  return `#${hr}${hg}${hb}`;
}

/**
 * Downsample a VolumeAsset's RGBA voxel grid into a compact <= 12x12x12
 * palette-indexed slice preview for the SEP-1865 2D canvas Voxel Slices mode.
 */
function buildAssetSlicePreview(asset: VolumeAsset): ViewportVoxelSlicePreview | undefined {
  const { w, l, h, rgba } = asset;
  const total = w * l * h;
  if (total <= 0 || rgba.length < total * 4) return undefined;

  const gw = Math.max(1, Math.min(12, w));
  const gl = Math.max(1, Math.min(12, l));
  const gh = Math.max(1, Math.min(12, h));
  const area = w * l;

  const paletteRgb: Array<[number, number, number]> = [];
  const paletteHex: string[] = [];
  const bucketToIdx = new Map<number, number>();

  const colorCharFor = (r: number, g: number, b: number): string => {
    const key = ((r >>> 3) << 10) | ((g >>> 3) << 5) | (b >>> 3);
    const existing = bucketToIdx.get(key);
    if (existing !== undefined) return SLICE_PALETTE_CHARS[existing];
    if (paletteRgb.length < SLICE_PALETTE_CHARS.length) {
      const idx = paletteRgb.length;
      paletteRgb.push([r, g, b]);
      paletteHex.push(rgbToHex(r, g, b));
      bucketToIdx.set(key, idx);
      return SLICE_PALETTE_CHARS[idx];
    }
    let bestIdx = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < paletteRgb.length; i++) {
      const pr = paletteRgb[i];
      const dr = r - pr[0];
      const dg = g - pr[1];
      const db = b - pr[2];
      const d2 = dr * dr + dg * dg + db * db;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIdx = i;
      }
    }
    bucketToIdx.set(key, bestIdx);
    return SLICE_PALETTE_CHARS[bestIdx];
  };

  const layers: string[] = [];
  let solidSamples = 0;

  for (let gz = 0; gz < gh; gz++) {
    const z0 = Math.floor((gz * h) / gh);
    const z1 = Math.max(z0 + 1, Math.floor(((gz + 1) * h) / gh));
    const chars: string[] = new Array(gw * gl);

    for (let gy = 0; gy < gl; gy++) {
      const y0 = Math.floor((gy * l) / gl);
      const y1 = Math.max(y0 + 1, Math.floor(((gy + 1) * l) / gl));
      for (let gx = 0; gx < gw; gx++) {
        const x0 = Math.floor((gx * w) / gw);
        const x1 = Math.max(x0 + 1, Math.floor(((gx + 1) * w) / gw));

        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let hits = 0;
        for (let z = z0; z < z1; z++) {
          const zBase = z * area;
          for (let y = y0; y < y1; y++) {
            const rowBase = zBase + y * w;
            for (let x = x0; x < x1; x++) {
              const p = (rowBase + x) * 4;
              if (rgba[p + 3] >= 128) {
                rSum += rgba[p];
                gSum += rgba[p + 1];
                bSum += rgba[p + 2];
                hits++;
              }
            }
          }
        }

        if (hits > 0) {
          solidSamples++;
          chars[gy * gw + gx] = colorCharFor(
            Math.round(rSum / hits),
            Math.round(gSum / hits),
            Math.round(bSum / hits),
          );
        } else {
          chars[gy * gw + gx] = ".";
        }
      }
    }
    layers.push(chars.join(""));
  }

  if (solidSamples === 0) return undefined;
  return {
    grid: [gw, gl, gh],
    palette: paletteHex,
    layers,
  };
}

/**
 * Build a deterministic, JSON-clean structured payload for BOTH the SEP-1865
 * MCP App viewport iframe and concise LLM text summaries.
 */
export function buildViewportStructuredContent(
  world: SceneWorld,
  opts: BuildViewportOptions = {},
): ViewportStructuredContent {
  const doc = world.doc;
  const scaleTmp: Vec3 = [1, 1, 1];
  const matTmp = new Float32Array(16);

  const assets: ViewportAssetSummary[] = world.listAssets().map((a) => {
    const total = a.w * a.l * a.h;
    const gpuTextureKB = Number(((total * 10) / 1024).toFixed(1));
    const slicePreview = buildAssetSlicePreview(a);
    return {
      id: a.id,
      name: a.name,
      dimensions: [a.w, a.l, a.h],
      voxelScale: a.voxelScale,
      gpuTextureKB,
      ...(slicePreview ? { slicePreview } : {}),
    };
  });

  const batchKeys = new Set<string>();
  const entities: ViewportEntitySummary[] = [];

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let visibleEntities = 0;

  for (const ent of doc.entities) {
    const visible = ent.visible !== false;
    if (visible) {
      visibleEntities += 1;
      batchKeys.add(`${ent.assetId}:${ent.aaMode ?? doc.aaMode}`);
    }

    const wm = world.getEntityWorldMatrix(ent.id, 0, matTmp);
    const wx = wm[12];
    const wy = wm[13];
    const wz = wm[14];

    // Local forward (-Z) mapped to world space is negated column 2 of the world matrix
    let fx = -wm[8];
    let fy = -wm[9];
    let fz = -wm[10];
    const fLen = Math.hypot(fx, fy, fz);
    if (fLen > 1e-6) {
      fx /= fLen;
      fy /= fLen;
      fz /= fLen;
    } else {
      fx = 0;
      fy = 0;
      fz = -1;
    }

    const sc = normalizeScale3(ent.scale, scaleTmp);
    const asset = world.getAsset(ent.assetId);
    const sizeX = Math.max(0.25, (asset ? asset.w * asset.voxelScale : 2) * Math.abs(sc[0]));
    const sizeY = Math.max(0.25, (asset ? asset.h * asset.voxelScale : 2) * Math.abs(sc[1]));
    const sizeZ = Math.max(0.25, (asset ? asset.l * asset.voxelScale : 2) * Math.abs(sc[2]));

    const hx = sizeX * 0.5;
    const hy = sizeY * 0.5;
    const hz = sizeZ * 0.5;

    const bMin: [number, number, number] = [round3(wx - hx), round3(wy - hy), round3(wz - hz)];
    const bMax: [number, number, number] = [round3(wx + hx), round3(wy + hy), round3(wz + hz)];

    if (visible) {
      if (bMin[0] < minX) minX = bMin[0];
      if (bMax[0] > maxX) maxX = bMax[0];
      if (bMin[1] < minY) minY = bMin[1];
      if (bMax[1] > maxY) maxY = bMax[1];
      if (bMin[2] < minZ) minZ = bMin[2];
      if (bMax[2] > maxZ) maxZ = bMax[2];
    }

    const yawDeg = round1((Math.atan2(fx, -fz) * 180) / Math.PI);

    entities.push({
      id: ent.id,
      assetId: ent.assetId,
      tag: ent.tag ?? "prop",
      visible,
      pos: [round3(wx), round3(wy), round3(wz)],
      rot: [round3(ent.rot[0]), round3(ent.rot[1]), round3(ent.rot[2]), round3(ent.rot[3])],
      forward: [round3(fx), round3(fy), round3(fz)],
      yawDeg,
      scale: [round3(sc[0]), round3(sc[1]), round3(sc[2])],
      bounds: {
        size: [round3(sizeX), round3(sizeY), round3(sizeZ)],
        min: bMin,
        max: bMax,
      },
      sliceClip: ent.sliceClip
        ? [round3(ent.sliceClip[0]), round3(ent.sliceClip[1])]
        : null,
      parentId: ent.parentId ?? null,
      alpha: ent.alpha === undefined ? 1 : round3(ent.alpha),
    });
  }

  if (!Number.isFinite(minX)) {
    minX = -10;
    maxX = 10;
    minY = 0;
    maxY = 10;
    minZ = -10;
    maxZ = 10;
  }

  const terrainCalls = doc.terrain.enabled ? 1 : 0;
  const ribbonCalls = doc.ribbons.filter((r) => r.points.length >= 2).length;
  const estimatedDrawCalls = batchKeys.size + terrainCalls + ribbonCalls;
  const estimatedVramKB = Number(assets.reduce((acc, a) => acc + a.gpuTextureKB, 0).toFixed(1));
  const estimatedVramMB = Number((estimatedVramKB / 1024).toFixed(3));

  const checksum = (opts.checksum ?? computeWorldChecksum(world, doc.tick, doc.seed >>> 0)) >>> 0;
  const checksumHex = "0x" + checksum.toString(16).padStart(8, "0");

  return {
    kind: "aastack.viewport.v1",
    label: opts.label ?? "AASprite Live Viewport",
    style: doc.style,
    aaMode: doc.aaMode,
    camera: {
      mode: doc.camera.mode,
      pos: [round3(doc.camera.pos[0]), round3(doc.camera.pos[1]), round3(doc.camera.pos[2])],
      target: [round3(doc.camera.target[0]), round3(doc.camera.target[1]), round3(doc.camera.target[2])],
    },
    sim: {
      seed: doc.seed,
      tick: doc.tick,
      time: round3(doc.time),
      ticksStepped: opts.ticks ?? 0,
      checksum,
      checksumHex,
    },
    stats: {
      entityCount: doc.entities.length,
      visibleEntities,
      assetCount: assets.length,
      estimatedDrawCalls,
      estimatedVramKB,
      estimatedVramMB,
    },
    bounds: {
      minX: round3(minX),
      maxX: round3(maxX),
      minY: round3(minY),
      maxY: round3(maxY),
      minZ: round3(minZ),
      maxZ: round3(maxZ),
    },
    assets,
    entities,
    scene: cloneSceneDocument(doc),
  };
}

/**
 * Render a compact, low-token ASCII top-down spatial radar (X right, -Z North/up)
 * suitable for vision-less local LLMs and headless playtest diagnostics.
 */
export function renderAsciiSpatialRadar(
  world: SceneWorld,
  opts: { width?: number; height?: number } = {},
): string {
  const width = Math.max(11, Math.min(41, Math.floor(opts.width ?? 25)));
  const height = Math.max(7, Math.min(21, Math.floor(opts.height ?? 13)));
  const matTmp = new Float32Array(16);

  const visible = world.doc.entities
    .filter((e) => e.visible !== false)
    .map((e) => {
      const wm = world.getEntityWorldMatrix(e.id, 0, matTmp);
      return {
        id: e.id,
        tag: e.tag ?? "prop",
        hasSlice: Boolean(e.sliceClip),
        x: wm[12],
        y: wm[13],
        z: wm[14],
      };
    });

  let minX = -10;
  let maxX = 10;
  let minZ = -10;
  let maxZ = 10;

  if (visible.length > 0) {
    minX = Infinity;
    maxX = -Infinity;
    minZ = Infinity;
    maxZ = -Infinity;
    for (const p of visible) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    const spanX = Math.max(4, maxX - minX);
    const spanZ = Math.max(4, maxZ - minZ);
    const padX = Math.max(2, spanX * 0.15);
    const padZ = Math.max(2, spanZ * 0.15);
    minX -= padX;
    maxX += padX;
    minZ -= padZ;
    maxZ += padZ;
  }

  const grid: string[][] = Array.from({ length: height }, () => Array.from({ length: width }, () => "."));

  // Mark world origin [0, 0] if inside bounds
  if (minX <= 0 && maxX >= 0 && minZ <= 0 && maxZ >= 0) {
    const oc = Math.round(((0 - minX) / Math.max(1e-4, maxX - minX)) * (width - 1));
    const or = Math.round(((0 - minZ) / Math.max(1e-4, maxZ - minZ)) * (height - 1));
    if (or >= 0 && or < height && oc >= 0 && oc < width) {
      grid[or][oc] = "+";
    }
  }

  const symbolFor = (tag: string, hasSlice: boolean, idx: number): string => {
    const t = tag.toLowerCase();
    if (t === "player") return "P";
    if (t === "enemy" || t === "boss") return "E";
    if (t === "unstack-slab" || hasSlice) return "*";
    if (t === "gate" || t === "goal" || t === "trigger") return "G";
    if (t === "cloud") return "C";
    return String(idx % 10);
  };

  const legend: string[] = [];
  visible.forEach((p, idx) => {
    const sym = symbolFor(p.tag, p.hasSlice, idx);
    const c = Math.max(0, Math.min(width - 1, Math.round(((p.x - minX) / Math.max(1e-4, maxX - minX)) * (width - 1))));
    const r = Math.max(0, Math.min(height - 1, Math.round(((p.z - minZ) / Math.max(1e-4, maxZ - minZ)) * (height - 1))));
    grid[r][c] = sym;
    if (legend.length < 12) {
      legend.push(`${sym}=${p.id}(${round1(p.x)},${round1(p.y)},${round1(p.z)})`);
    }
  });
  if (visible.length > 12) {
    legend.push(`+${visible.length - 12} more`);
  }

  const header = `RADAR XZ [${round1(minX)}..${round1(maxX)}, ${round1(minZ)}..${round1(maxZ)}] N(-Z) E(+X)`;
  const border = "+" + "-".repeat(width) + "+";
  const rows = grid.map((row) => "|" + row.join("") + "|");
  const lines = [header, border, ...rows, border];
  if (legend.length > 0) {
    lines.push("KEY: " + legend.join(" "));
  } else {
    lines.push("KEY: (empty scene; +=origin)");
  }
  return lines.join("\n");
}

/**
 * Self-contained single-file HTML/CSS/JS SEP-1865 MCP App document (`ui://aastack/viewport.html`).
 * Contains zero external script, style, or font URLs so strict MCP App CSP passes cleanly.
 */
export function renderViewportAppHtml(): string {
  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>AASprite Live Viewport</title>
  <style>
    :root {
      --bg: var(--color-background-primary, #0b101b);
      --surface: var(--color-background-secondary, #121a2a);
      --surface-elev: var(--color-background-tertiary, #182338);
      --border: var(--color-border-primary, #25344f);
      --text: var(--color-text-primary, #e6eefc);
      --muted: var(--color-text-secondary, #8fa2c2);
      --accent: var(--color-accent-primary, #38bdf8);
      --accent-strong: #0ea5e9;
      --ok: #34d399;
      --warn: #f59e0b;
      --danger: #f87171;
      --radius: var(--border-radius-md, 8px);
      --font-sans: var(--font-sans, ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
      --font-mono: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace);
    }

    html[data-theme="light"] {
      --bg: var(--color-background-primary, #f4f7fb);
      --surface: var(--color-background-secondary, #ffffff);
      --surface-elev: var(--color-background-tertiary, #eaf0f8);
      --border: var(--color-border-primary, #cfd9e8);
      --text: var(--color-text-primary, #0f172a);
      --muted: var(--color-text-secondary, #475569);
      --accent: var(--color-accent-primary, #0284c7);
      --accent-strong: #0369a1;
    }

    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      background: var(--bg);
      color: var(--text);
      font-family: var(--font-sans);
      font-size: 12px;
      overflow: hidden;
    }

    .app-shell {
      display: grid;
      grid-template-rows: auto 1fr auto;
      height: 100vh;
      width: 100vw;
    }

    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 12px;
      background: var(--surface);
      border-bottom: 1px solid var(--border);
      flex-wrap: wrap;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 700;
      letter-spacing: 0.02em;
    }

    .brand-dot {
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: var(--accent);
      box-shadow: 0 0 8px var(--accent);
    }

    .badge {
      font-family: var(--font-mono);
      font-size: 11px;
      padding: 2px 7px;
      border-radius: 999px;
      background: var(--surface-elev);
      border: 1px solid var(--border);
      color: var(--muted);
    }

    .controls {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }

    button {
      appearance: none;
      border: 1px solid var(--border);
      background: var(--surface-elev);
      color: var(--text);
      font-family: var(--font-sans);
      font-size: 11px;
      font-weight: 600;
      padding: 5px 10px;
      border-radius: 6px;
      cursor: pointer;
      transition: border-color 120ms ease, background 120ms ease, opacity 120ms ease;
    }

    button:hover:not(:disabled) {
      border-color: var(--accent);
    }

    button:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }

    button.primary {
      background: var(--accent);
      border-color: var(--accent-strong);
      color: #04111d;
    }

    button.primary:hover:not(:disabled) {
      filter: brightness(1.08);
    }

    button.active {
      border-color: var(--accent);
      color: var(--accent);
    }

    .btn-group {
      display: inline-flex;
      align-items: center;
      border: 1px solid var(--border);
      border-radius: 6px;
      overflow: hidden;
      background: var(--surface-elev);
    }

    .btn-group button {
      border: none;
      border-radius: 0;
      border-right: 1px solid var(--border);
    }

    .btn-group button:last-child {
      border-right: none;
    }

    .btn-group button.active {
      background: rgba(56, 189, 248, 0.16);
      color: var(--accent);
    }

    .workspace {
      display: grid;
      grid-template-columns: minmax(220px, 1fr) 256px;
      min-height: 0;
      overflow: hidden;
    }

    @media (max-width: 680px) {
      .workspace {
        grid-template-columns: 1fr;
        grid-template-rows: 1fr 210px;
      }
    }

    .canvas-pane {
      position: relative;
      background: var(--bg);
      overflow: hidden;
    }

    canvas {
      display: block;
      width: 100%;
      height: 100%;
      cursor: grab;
    }

    canvas:active {
      cursor: grabbing;
    }

    .canvas-overlay {
      position: absolute;
      left: 10px;
      bottom: 10px;
      display: flex;
      gap: 6px;
      pointer-events: none;
      flex-wrap: wrap;
    }

    .chip {
      font-family: var(--font-mono);
      font-size: 10px;
      padding: 3px 7px;
      border-radius: 5px;
      background: rgba(11, 16, 27, 0.78);
      border: 1px solid var(--border);
      color: #dbe7fb;
    }

    html[data-theme="light"] .chip {
      background: rgba(255, 255, 255, 0.88);
      color: #0f172a;
    }

    .inspector {
      display: flex;
      flex-direction: column;
      background: var(--surface);
      border-left: 1px solid var(--border);
      min-height: 0;
    }

    .inspector-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 10px;
      border-bottom: 1px solid var(--border);
      font-weight: 700;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--muted);
    }

    .entity-list {
      flex: 1 1 auto;
      overflow-y: auto;
      padding: 6px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .entity-row {
      display: flex;
      flex-direction: column;
      gap: 3px;
      padding: 6px 8px;
      border-radius: 6px;
      border: 1px solid transparent;
      background: var(--surface-elev);
      cursor: pointer;
    }

    .entity-row:hover {
      border-color: var(--border);
    }

    .entity-row.selected {
      border-color: var(--accent);
      box-shadow: inset 0 0 0 1px var(--accent);
    }

    .entity-row-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }

    .entity-name {
      display: flex;
      align-items: center;
      gap: 6px;
      font-weight: 600;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .tag-dot {
      width: 8px;
      height: 8px;
      border-radius: 2px;
      flex: 0 0 auto;
    }

    .entity-sub {
      font-family: var(--font-mono);
      font-size: 10px;
      color: var(--muted);
      display: flex;
      justify-content: space-between;
      gap: 4px;
    }

    .slice-track {
      position: relative;
      height: 5px;
      width: 100%;
      border-radius: 3px;
      background: rgba(148, 163, 184, 0.22);
      overflow: hidden;
      margin-top: 2px;
    }

    .slice-fill {
      position: absolute;
      top: 0;
      bottom: 0;
      background: var(--warn);
      border-radius: 3px;
    }

    .detail-box {
      border-top: 1px solid var(--border);
      padding: 8px 10px;
      background: var(--bg);
      font-family: var(--font-mono);
      font-size: 10px;
      line-height: 1.45;
      max-height: 170px;
      overflow-y: auto;
    }

    .detail-title {
      font-family: var(--font-sans);
      font-weight: 700;
      font-size: 11px;
      margin-bottom: 4px;
      color: var(--text);
    }

    .detail-kv {
      display: flex;
      justify-content: space-between;
      gap: 6px;
      color: var(--muted);
    }

    .detail-kv strong {
      color: var(--text);
      font-weight: 600;
    }

    .statusbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 6px 12px;
      background: var(--surface);
      border-top: 1px solid var(--border);
      font-family: var(--font-mono);
      font-size: 11px;
      flex-wrap: wrap;
    }

    .metrics {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }

    .metric-label {
      color: var(--muted);
      margin-right: 4px;
    }

    .status-msg {
      color: var(--accent);
      font-size: 11px;
    }
  </style>
</head>
<body>
  <div class="app-shell">
    <header class="topbar">
      <div class="brand">
        <span class="brand-dot"></span>
        <span id="viewport-title">AASprite Live Viewport</span>
        <span class="badge" id="style-badge">arcade-8bit</span>
      </div>
      <div class="controls">
        <div class="btn-group" role="group" aria-label="View Mode">
          <button id="btn-mode-box" class="active" type="button">Box Schematic</button>
          <button id="btn-mode-voxel" type="button">Voxel Slices</button>
        </div>
        <button id="btn-outline" class="active" type="button" title="Toggle slice outline">Outline</button>
        <button id="btn-iso" class="active" type="button">Isometric</button>
        <button id="btn-top" type="button">Top-Down</button>
        <button id="btn-reset" type="button">Reset View</button>
        <button id="btn-unstack" type="button" disabled>Unstack Selected</button>
        <button id="btn-step" class="primary" type="button">Step +10 Ticks</button>
      </div>
    </header>

    <main class="workspace">
      <section class="canvas-pane">
        <canvas id="scene-canvas"></canvas>
        <div class="canvas-overlay">
          <span class="chip" id="view-chip">ISO 2.5D | Box Schematic | Drag to pan, scroll to zoom</span>
          <span class="chip" id="bounds-chip">Waiting for scene data...</span>
        </div>
      </section>

      <aside class="inspector">
        <div class="inspector-head">
          <span>Entity Inspector</span>
          <span id="entity-count-badge">0</span>
        </div>
        <div class="entity-list" id="entity-list"></div>
        <div class="detail-box" id="detail-box">
          <div class="detail-title">Selection</div>
          <div style="color: var(--muted);">Click any entity on the canvas or list to inspect bounds, orientation, and sliceClip.</div>
        </div>
      </aside>
    </main>

    <footer class="statusbar">
      <div class="metrics">
        <span><span class="metric-label">Draws:</span><strong id="m-draws">0</strong></span>
        <span><span class="metric-label">VRAM:</span><strong id="m-vram">0 KB</strong></span>
        <span><span class="metric-label">Tick:</span><strong id="m-tick">0</strong></span>
        <span><span class="metric-label">Checksum:</span><strong id="m-checksum">0x00000000</strong></span>
      </div>
      <div class="status-msg" id="status-msg">Initializing MCP App...</div>
    </footer>
  </div>

  <script>
    (function () {
      "use strict";

      var TAG_COLORS = {
        player: "#38bdf8",
        enemy: "#fb7185",
        boss: "#f43f5e",
        gate: "#34d399",
        goal: "#34d399",
        "unstack-slab": "#f59e0b",
        cloud: "#e2e8f0",
        prop: "#a78bfa",
        tree: "#4ade80",
        foliage: "#4ade80"
      };

      function colorForTag(tag) {
        var key = String(tag || "prop").toLowerCase();
        return TAG_COLORS[key] || "#818cf8";
      }

      var state = {
        viewMode: "iso",
        renderMode: "box",
        showOutline: true,
        zoom: 1,
        panX: 0,
        panY: 0,
        selectedId: null,
        stepping: false,
        data: null,
        assetMap: Object.create(null),
        hitTargets: []
      };

      var rpcSeq = 1;
      var pendingRpc = new Map();
      var initializedSent = false;

      var canvas = document.getElementById("scene-canvas");
      var ctx = canvas.getContext("2d");
      var titleEl = document.getElementById("viewport-title");
      var styleBadgeEl = document.getElementById("style-badge");
      var entityListEl = document.getElementById("entity-list");
      var entityCountBadgeEl = document.getElementById("entity-count-badge");
      var detailBoxEl = document.getElementById("detail-box");
      var mDrawsEl = document.getElementById("m-draws");
      var mVramEl = document.getElementById("m-vram");
      var mTickEl = document.getElementById("m-tick");
      var mChecksumEl = document.getElementById("m-checksum");
      var statusMsgEl = document.getElementById("status-msg");
      var boundsChipEl = document.getElementById("bounds-chip");
      var viewChipEl = document.getElementById("view-chip");
      var btnModeBox = document.getElementById("btn-mode-box");
      var btnModeVoxel = document.getElementById("btn-mode-voxel");
      var btnOutline = document.getElementById("btn-outline");
      var btnIso = document.getElementById("btn-iso");
      var btnTop = document.getElementById("btn-top");
      var btnReset = document.getElementById("btn-reset");
      var btnStep = document.getElementById("btn-step");
      var btnUnstack = document.getElementById("btn-unstack");

      function updateViewChip() {
        var projLabel = state.viewMode === "top" ? "TOP-DOWN XZ" : "ISO 2.5D";
        var modeLabel = state.renderMode === "voxel" ? "Voxel Slices" : "Box Schematic";
        viewChipEl.textContent = projLabel + " | " + modeLabel + " | Drag to pan, scroll to zoom";
      }

      function hexToRgb(hex) {
        var clean = String(hex || "#818cf8").replace("#", "");
        if (clean.length === 3) {
          clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
        }
        var num = parseInt(clean, 16);
        if (isNaN(num)) return [129, 140, 248];
        return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
      }

      function shadeColor(hex, factor, delta) {
        var rgb = hexToRgb(hex);
        var d = delta || 0;
        var r = Math.max(0, Math.min(255, Math.round(rgb[0] * factor + d)));
        var g = Math.max(0, Math.min(255, Math.round(rgb[1] * factor + d)));
        var b = Math.max(0, Math.min(255, Math.round(rgb[2] * factor + d)));
        return "rgb(" + r + "," + g + "," + b + ")";
      }

      function rebuildAssetMap(assets) {
        var map = Object.create(null);
        if (Array.isArray(assets)) {
          for (var i = 0; i < assets.length; i++) {
            var a = assets[i];
            if (a && typeof a.id === "string") {
              map[a.id] = a;
            }
          }
        }
        state.assetMap = map;
      }

      function postToHost(payload) {
        if (window.parent && window.parent !== window) {
          window.parent.postMessage(payload, "*");
        }
      }

      function sendNotification(method, params) {
        postToHost({
          jsonrpc: "2.0",
          method: method,
          params: params || {}
        });
      }

      function sendRequest(method, params) {
        var id = rpcSeq++;
        return new Promise(function (resolve, reject) {
          var timer = setTimeout(function () {
            pendingRpc.delete(id);
            reject(new Error("Host RPC timed out: " + method));
          }, 15000);
          pendingRpc.set(id, {
            resolve: function (v) { clearTimeout(timer); resolve(v); },
            reject: function (e) { clearTimeout(timer); reject(e); }
          });
          postToHost({
            jsonrpc: "2.0",
            id: id,
            method: method,
            params: params || {}
          });
        });
      }

      function applyHostContext(hostCtx) {
        if (!hostCtx || typeof hostCtx !== "object") return;
        if (hostCtx.theme === "light" || hostCtx.theme === "dark") {
          document.documentElement.setAttribute("data-theme", hostCtx.theme);
        }
        var vars = (hostCtx.styles && hostCtx.styles.variables) || hostCtx.cssVariables || hostCtx.variables;
        if (vars && typeof vars === "object") {
          var keys = Object.keys(vars);
          for (var i = 0; i < keys.length; i++) {
            var k = keys[i];
            var val = vars[k];
            if (typeof val === "string" && k.indexOf("--") === 0) {
              document.documentElement.style.setProperty(k, val);
            }
          }
        }
        draw();
      }

      function extractStructuredFromResult(result) {
        if (!result || typeof result !== "object") return null;
        if (result.structuredContent && typeof result.structuredContent === "object") {
          return result.structuredContent;
        }
        if (Array.isArray(result.content)) {
          for (var i = 0; i < result.content.length; i++) {
            var block = result.content[i];
            if (block && block.type === "text" && typeof block.text === "string") {
              try {
                var parsed = JSON.parse(block.text);
                if (parsed && typeof parsed === "object") return parsed;
              } catch (_err) {
                // plain text summary
              }
            }
          }
        }
        return null;
      }

      function normalizePayload(raw) {
        if (!raw || typeof raw !== "object") return null;
        if (raw.kind === "aastack.viewport.v1" && Array.isArray(raw.entities)) {
          return raw;
        }
        if (Array.isArray(raw.entities)) {
          var entities = raw.entities.map(function (e) {
            var pos = Array.isArray(e.pos) ? e.pos : [0, 0, 0];
            var rot = Array.isArray(e.rot) ? e.rot : [0, 0, 0, 1];
            var sc = Array.isArray(e.scale) ? e.scale : [e.scale || 1, e.scale || 1, e.scale || 1];
            return {
              id: String(e.id || "entity"),
              assetId: String(e.assetId || "asset"),
              tag: String(e.tag || "prop"),
              visible: e.visible !== false,
              pos: pos,
              rot: rot,
              forward: Array.isArray(e.forward) ? e.forward : [0, 0, -1],
              yawDeg: typeof e.yawDeg === "number" ? e.yawDeg : 0,
              scale: sc,
              bounds: e.bounds || {
                size: [2 * sc[0], 2 * sc[1], 2 * sc[2]],
                min: [pos[0] - sc[0], pos[1] - sc[1], pos[2] - sc[2]],
                max: [pos[0] + sc[0], pos[1] + sc[1], pos[2] + sc[2]]
              },
              sliceClip: Array.isArray(e.sliceClip) ? e.sliceClip : null,
              parentId: e.parentId || null,
              alpha: typeof e.alpha === "number" ? e.alpha : 1
            };
          });
          var prev = state.data;
          return {
            kind: "aastack.viewport.v1",
            label: (prev && prev.label) || "AASprite Live Viewport",
            style: (prev && prev.style) || "arcade-8bit",
            aaMode: (prev && prev.aaMode) || "voxel-dda",
            camera: (prev && prev.camera) || { mode: "chase", pos: [0, 26, 42], target: [0, 10, 0] },
            sim: {
              seed: typeof raw.seed === "number" ? raw.seed : (prev ? prev.sim.seed : 7),
              tick: typeof raw.tick === "number" ? raw.tick : (prev ? prev.sim.tick : 0),
              time: typeof raw.time === "number" ? raw.time : (prev ? prev.sim.time : 0),
              ticksStepped: typeof raw.ticks === "number" ? raw.ticks : 0,
              checksum: typeof raw.checksum === "number" ? raw.checksum : (prev ? prev.sim.checksum : 0),
              checksumHex: typeof raw.checksumHex === "string"
                ? raw.checksumHex
                : ("0x" + ((typeof raw.checksum === "number" ? raw.checksum : 0) >>> 0).toString(16).padStart(8, "0"))
            },
            stats: {
              entityCount: entities.length,
              visibleEntities: entities.filter(function (x) { return x.visible; }).length,
              assetCount: prev ? prev.stats.assetCount : 0,
              estimatedDrawCalls: prev ? prev.stats.estimatedDrawCalls : entities.length,
              estimatedVramKB: prev ? prev.stats.estimatedVramKB : 0,
              estimatedVramMB: prev ? prev.stats.estimatedVramMB : 0
            },
            bounds: prev ? prev.bounds : { minX: -20, maxX: 20, minY: 0, maxY: 20, minZ: -20, maxZ: 20 },
            assets: Array.isArray(raw.assets) ? raw.assets : (prev ? prev.assets : []),
            entities: entities,
            scene: raw.scene || (prev ? prev.scene : { version: 1, seed: 7, entities: entities })
          };
        }
        if (raw.slicePreview && typeof raw.slicePreview === "object") {
          var bpId = String(raw.id || "blueprint");
          var dims = Array.isArray(raw.dimensions) ? raw.dimensions : [16, 16, 16];
          var vs = typeof raw.voxelScale === "number" ? raw.voxelScale : 0.25;
          var sx = Math.max(1, dims[0] * vs);
          var sy = Math.max(1, dims[2] * vs);
          var sz = Math.max(1, dims[1] * vs);
          return {
            kind: "aastack.viewport.v1",
            label: "Blueprint Preview: " + bpId,
            style: "miniature-daylight",
            aaMode: "voxel-dda",
            camera: { mode: "orbit", pos: [0, sy * 1.5, sx * 2.5], target: [0, sy * 0.5, 0] },
            sim: { seed: 0, tick: 0, time: 0, ticksStepped: 0, checksum: 0, checksumHex: "0x00000000" },
            stats: {
              entityCount: 1,
              visibleEntities: 1,
              assetCount: 1,
              estimatedDrawCalls: 1,
              estimatedVramKB: typeof raw.gpuTextureKB === "number" ? raw.gpuTextureKB : 0,
              estimatedVramMB: typeof raw.gpuTextureKB === "number" ? Number((raw.gpuTextureKB / 1024).toFixed(3)) : 0
            },
            bounds: { minX: -sx, maxX: sx, minY: 0, maxY: sy * 1.5, minZ: -sz, maxZ: sz },
            assets: [{ id: bpId, name: bpId, dimensions: dims, voxelScale: vs, gpuTextureKB: raw.gpuTextureKB || 0, slicePreview: raw.slicePreview }],
            entities: [{
              id: bpId,
              assetId: bpId,
              tag: "prop",
              visible: true,
              pos: [0, sy * 0.5, 0],
              rot: [0, 0, 0, 1],
              forward: [0, 0, -1],
              yawDeg: 0,
              scale: [1, 1, 1],
              bounds: { size: [sx, sy, sz], min: [-sx * 0.5, 0, -sz * 0.5], max: [sx * 0.5, sy, sz * 0.5] },
              sliceClip: null,
              parentId: null,
              alpha: 1,
              slicePreview: raw.slicePreview
            }],
            scene: { version: 1, seed: 0, entities: [] }
          };
        }
        return null;
      }

      function applyViewportData(payload, statusLabel) {
        var normalized = normalizePayload(payload);
        if (!normalized) return;
        state.data = normalized;
        rebuildAssetMap(normalized.assets);
        if (state.selectedId && !normalized.entities.some(function (e) { return e.id === state.selectedId; })) {
          state.selectedId = null;
        }
        titleEl.textContent = normalized.label || "AASprite Live Viewport";
        styleBadgeEl.textContent = normalized.style + " / " + normalized.aaMode;
        entityCountBadgeEl.textContent = String(normalized.stats.visibleEntities) + "/" + String(normalized.stats.entityCount);
        mDrawsEl.textContent = String(normalized.stats.estimatedDrawCalls);
        mVramEl.textContent = normalized.stats.estimatedVramKB >= 1024
          ? String(normalized.stats.estimatedVramMB) + " MB"
          : String(normalized.stats.estimatedVramKB) + " KB";
        mTickEl.textContent = String(normalized.sim.tick);
        mChecksumEl.textContent = normalized.sim.checksumHex;
        boundsChipEl.textContent =
          "Bounds X[" + normalized.bounds.minX + ".." + normalized.bounds.maxX + "] " +
          "Y[" + normalized.bounds.minY + ".." + normalized.bounds.maxY + "] " +
          "Z[" + normalized.bounds.minZ + ".." + normalized.bounds.maxZ + "]";
        if (statusLabel) {
          statusMsgEl.textContent = statusLabel;
        }
        renderInspector();
        draw();
      }

      function renderInspector() {
        var data = state.data;
        entityListEl.innerHTML = "";
        if (!data || !data.entities || data.entities.length === 0) {
          var empty = document.createElement("div");
          empty.style.padding = "8px";
          empty.style.color = "var(--muted)";
          empty.textContent = "No entities in scene.";
          entityListEl.appendChild(empty);
          btnUnstack.disabled = true;
          renderDetail();
          return;
        }

        for (var i = 0; i < data.entities.length; i++) {
          (function (ent) {
            var row = document.createElement("div");
            row.className = "entity-row" + (state.selectedId === ent.id ? " selected" : "");
            row.addEventListener("click", function () {
              state.selectedId = ent.id;
              renderInspector();
              draw();
            });

            var top = document.createElement("div");
            top.className = "entity-row-top";

            var nameWrap = document.createElement("div");
            nameWrap.className = "entity-name";
            var dot = document.createElement("span");
            dot.className = "tag-dot";
            dot.style.background = colorForTag(ent.tag);
            var label = document.createElement("span");
            label.textContent = ent.id + (ent.visible ? "" : " (hidden)");
            nameWrap.appendChild(dot);
            nameWrap.appendChild(label);

            var tagSpan = document.createElement("span");
            tagSpan.style.color = "var(--muted)";
            tagSpan.style.fontSize = "10px";
            tagSpan.textContent = ent.tag;

            top.appendChild(nameWrap);
            top.appendChild(tagSpan);
            row.appendChild(top);

            var sub = document.createElement("div");
            sub.className = "entity-sub";
            sub.textContent = ent.assetId + " (" + ent.pos[0] + ", " + ent.pos[1] + ", " + ent.pos[2] + ")";
            row.appendChild(sub);

            if (ent.sliceClip) {
              var track = document.createElement("div");
              track.className = "slice-track";
              var fill = document.createElement("div");
              fill.className = "slice-fill";
              fill.style.left = Math.max(0, Math.min(100, ent.sliceClip[0] * 100)) + "%";
              fill.style.width = Math.max(4, Math.min(100, (ent.sliceClip[1] - ent.sliceClip[0]) * 100)) + "%";
              track.appendChild(fill);
              row.appendChild(track);
            }

            entityListEl.appendChild(row);
          })(data.entities[i]);
        }

        btnUnstack.disabled = !state.selectedId || state.stepping;
        renderDetail();
      }

      function renderDetail() {
        var data = state.data;
        var ent = null;
        if (data && state.selectedId) {
          for (var i = 0; i < data.entities.length; i++) {
            if (data.entities[i].id === state.selectedId) {
              ent = data.entities[i];
              break;
            }
          }
        }
        if (!ent) {
          detailBoxEl.innerHTML =
            '<div class="detail-title">Selection</div>' +
            '<div style="color: var(--muted);">Click any entity on the canvas or list to inspect bounds, orientation, and sliceClip.</div>';
          return;
        }
        var html = '<div class="detail-title">' + escapeHtml(ent.id) + ' (' + escapeHtml(ent.tag) + ')</div>';
        html += kvRow("Asset", ent.assetId);
        html += kvRow("Pos", "[" + ent.pos.join(", ") + "]");
        html += kvRow("Bounds", "[" + ent.bounds.size.join(" x ") + "]");
        html += kvRow("Yaw / Fwd", ent.yawDeg + " deg [" + ent.forward.join(", ") + "]");
        html += kvRow("Scale", "[" + ent.scale.join(", ") + "]");
        if (ent.parentId) html += kvRow("Parent", ent.parentId);
        if (ent.sliceClip) {
          var p0 = Math.max(0, Math.min(100, ent.sliceClip[0] * 100));
          var pw = Math.max(4, Math.min(100, (ent.sliceClip[1] - ent.sliceClip[0]) * 100));
          html += kvRow("sliceClip", "[" + ent.sliceClip[0] + " .. " + ent.sliceClip[1] + "]");
          html += '<div class="slice-track"><div class="slice-fill" style="left:' + p0 + '%;width:' + pw + '%"></div></div>';
        }
        detailBoxEl.innerHTML = html;
      }

      function kvRow(k, v) {
        return '<div class="detail-kv"><span>' + escapeHtml(k) + '</span><strong>' + escapeHtml(String(v)) + '</strong></div>';
      }

      function escapeHtml(s) {
        return String(s)
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;");
      }

      function getProjection(w, h) {
        var b = (state.data && state.data.bounds) || { minX: -16, maxX: 16, minY: 0, maxY: 16, minZ: -16, maxZ: 16 };
        var cx = (b.minX + b.maxX) * 0.5;
        var cy = (b.minY + b.maxY) * 0.5;
        var cz = (b.minZ + b.maxZ) * 0.5;
        var span = Math.max(12, b.maxX - b.minX, b.maxZ - b.minZ, b.maxY - b.minY);
        var baseScale = (Math.min(w, h) * 0.36) / (span * 0.5);
        var scale = Math.max(2, baseScale * state.zoom);
        var ox = w * 0.5 + state.panX;
        var oy = h * 0.54 + state.panY;

        return function project(x, y, z) {
          var dx = x - cx;
          var dy = y - cy;
          var dz = z - cz;
          if (state.viewMode === "top") {
            return {
              x: ox + dx * scale,
              y: oy + dz * scale,
              depth: y
            };
          }
          var isoX = (dx - dz) * 0.8660254;
          var isoY = (dx + dz) * 0.45 - dy * 0.92;
          return {
            x: ox + isoX * scale,
            y: oy + isoY * scale,
            depth: dx + dz - dy * 0.25
          };
        };
      }

      function draw() {
        var rect = canvas.getBoundingClientRect();
        var dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
        var w = Math.max(100, Math.floor(rect.width));
        var h = Math.max(100, Math.floor(rect.height));
        if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
          canvas.width = Math.floor(w * dpr);
          canvas.height = Math.floor(h * dpr);
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        var isLight = document.documentElement.getAttribute("data-theme") === "light";
        ctx.fillStyle = isLight ? "#f4f7fb" : "#0b101b";
        ctx.fillRect(0, 0, w, h);

        var project = getProjection(w, h);
        var b = (state.data && state.data.bounds) || { minX: -16, maxX: 16, minY: 0, maxY: 16, minZ: -16, maxZ: 16 };
        var gridMin = Math.floor(Math.min(b.minX, b.minZ, -16) / 4) * 4;
        var gridMax = Math.ceil(Math.max(b.maxX, b.maxZ, 16) / 4) * 4;
        var step = Math.max(4, Math.ceil((gridMax - gridMin) / 14 / 2) * 2);

        // Ground grid at Y = 0
        ctx.strokeStyle = isLight ? "rgba(15, 23, 42, 0.09)" : "rgba(148, 163, 184, 0.14)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (var g = gridMin; g <= gridMax; g += step) {
          var p1 = project(g, 0, gridMin);
          var p2 = project(g, 0, gridMax);
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);

          var q1 = project(gridMin, 0, g);
          var q2 = project(gridMax, 0, g);
          ctx.moveTo(q1.x, q1.y);
          ctx.lineTo(q2.x, q2.y);
        }
        ctx.stroke();

        // Origin axes (+X red, -Z cyan north)
        var orig = project(0, 0, 0);
        var axX = project(6, 0, 0);
        var axN = project(0, 0, -6);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "#f87171";
        ctx.beginPath();
        ctx.moveTo(orig.x, orig.y);
        ctx.lineTo(axX.x, axX.y);
        ctx.stroke();
        ctx.strokeStyle = "#38bdf8";
        ctx.beginPath();
        ctx.moveTo(orig.x, orig.y);
        ctx.lineTo(axN.x, axN.y);
        ctx.stroke();

        ctx.font = "10px monospace";
        ctx.fillStyle = "#f87171";
        ctx.fillText("+X", axX.x + 4, axX.y);
        ctx.fillStyle = "#38bdf8";
        ctx.fillText("N(-Z)", axN.x + 4, axN.y);

        state.hitTargets = [];
        if (!state.data || !state.data.entities) return;

        var visible = state.data.entities.filter(function (e) { return e.visible; });
        var sorted = visible.slice().sort(function (a, c) {
          var pa = project(a.pos[0], a.pos[1], a.pos[2]);
          var pc = project(c.pos[0], c.pos[1], c.pos[2]);
          return pa.depth - pc.depth;
        });

        for (var i = 0; i < sorted.length; i++) {
          drawEntity(sorted[i], project, isLight);
        }
      }

      function drawEntityVoxelSlices(ent, project, isLight, col, isSel, bMin, bMax) {
        var asset = state.assetMap[ent.assetId] || null;
        var preview = (asset && asset.slicePreview) || ent.slicePreview || null;
        var sizeX = Math.max(0.25, bMax[0] - bMin[0]);
        var sizeY = Math.max(0.25, bMax[1] - bMin[1]);
        var sizeZ = Math.max(0.25, bMax[2] - bMin[2]);

        var clipMin = ent.sliceClip ? Math.max(0, Math.min(1, ent.sliceClip[0])) : 0;
        var clipMax = ent.sliceClip ? Math.max(0, Math.min(1, ent.sliceClip[1])) : 1;
        if (clipMax <= clipMin) clipMax = Math.min(1, clipMin + 0.08);

        var fx = ent.forward && typeof ent.forward[0] === "number" ? ent.forward[0] : 0;
        var fz = ent.forward && typeof ent.forward[2] === "number" ? ent.forward[2] : -1;
        var fLen = Math.hypot(fx, fz);
        if (fLen > 1e-4) {
          fx /= fLen;
          fz /= fLen;
        } else {
          fx = 0;
          fz = -1;
        }
        // Local +X right = cross(forward, +Y) = (-fz, fx); Local +Y nose = forward = (fx, fz)
        var rx = -fz;
        var rz = fx;
        var cx = (bMin[0] + bMax[0]) * 0.5;
        var cz = (bMin[2] + bMax[2]) * 0.5;

        function localToWorld(lx, ly, lz) {
          return [
            cx + lx * rx + lz * fx,
            bMin[1] + ly,
            cz + lx * rz + lz * fz
          ];
        }

        function drawQuad(p0, p1, p2, p3, fillStyle, strokeStyle) {
          ctx.fillStyle = fillStyle;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.lineTo(p3.x, p3.y);
          ctx.closePath();
          ctx.fill();
          if (strokeStyle) {
            ctx.strokeStyle = strokeStyle;
            ctx.lineWidth = 0.85;
            ctx.stroke();
          }
        }

        var outlineCol = state.showOutline
          ? (isSel ? "#ffffff" : (isLight ? "rgba(15, 23, 42, 0.55)" : "rgba(6, 10, 18, 0.78)"))
          : null;

        ctx.save();
        ctx.globalAlpha = Math.max(0.25, ent.alpha);

        if (preview && Array.isArray(preview.grid) && Array.isArray(preview.layers) && preview.layers.length > 0) {
          var gw = preview.grid[0] || 1;
          var gl = preview.grid[1] || 1;
          var gh = preview.grid[2] || preview.layers.length;
          var pal = Array.isArray(preview.palette) ? preview.palette : [col];
          var cellX = sizeX / gw;
          var cellZ = sizeZ / gl;
          var cellY = sizeY / gh;

          // Determine back-to-front painter's iteration order along grid X and Y
          var pO = project(cx, bMin[1], cz);
          var pDx = project(cx + rx, bMin[1], cz + rz);
          var pDy = project(cx + fx, bMin[1], cz + fz);
          var xStart = pDx.depth >= pO.depth ? 0 : gw - 1;
          var xEnd = pDx.depth >= pO.depth ? gw : -1;
          var xStep = pDx.depth >= pO.depth ? 1 : -1;
          var yStart = pDy.depth >= pO.depth ? 0 : gl - 1;
          var yEnd = pDy.depth >= pO.depth ? gl : -1;
          var yStep = pDy.depth >= pO.depth ? 1 : -1;

          var zIdxMin = Math.max(0, Math.floor(clipMin * gh));
          var zIdxMax = Math.min(gh - 1, Math.max(zIdxMin, Math.ceil(clipMax * gh) - 1));

          for (var iz = zIdxMin; iz <= zIdxMax; iz++) {
            var layer = preview.layers[iz] || "";
            var zNorm = gh > 1 ? iz / (gh - 1) : 1;
            var shade = 0.74 + 0.32 * zNorm;
            var ly0 = iz * cellY;
            var ly1 = (iz + 1) * cellY;

            for (var iy = yStart; iy !== yEnd; iy += yStep) {
              var lz0 = -sizeZ * 0.5 + iy * cellZ;
              var lz1 = lz0 + cellZ;
              var rowOff = iy * gw;
              for (var ix = xStart; ix !== xEnd; ix += xStep) {
                var ch = layer.charAt(rowOff + ix);
                if (!ch || ch === ".") continue;
                var code = ch.charCodeAt(0);
                var palIdx = code >= 48 && code <= 57 ? code - 48 : (code >= 97 ? code - 87 : 0);
                var baseHex = pal[palIdx] || col;
                var lx0 = -sizeX * 0.5 + ix * cellX;
                var lx1 = lx0 + cellX;

                var w00 = localToWorld(lx0, ly1, lz0);
                var w10 = localToWorld(lx1, ly1, lz0);
                var w11 = localToWorld(lx1, ly1, lz1);
                var w01 = localToWorld(lx0, ly1, lz1);
                var t0 = project(w00[0], w00[1], w00[2]);
                var t1 = project(w10[0], w10[1], w10[2]);
                var t2 = project(w11[0], w11[1], w11[2]);
                var t3 = project(w01[0], w01[1], w01[2]);

                if (state.viewMode !== "top") {
                  var b00 = localToWorld(lx0, ly0, lz0);
                  var b10 = localToWorld(lx1, ly0, lz0);
                  var b11 = localToWorld(lx1, ly0, lz1);
                  var b01 = localToWorld(lx0, ly0, lz1);
                  var q0 = project(b00[0], b00[1], b00[2]);
                  var q1 = project(b10[0], b10[1], b10[2]);
                  var q2 = project(b11[0], b11[1], b11[2]);
                  var q3 = project(b01[0], b01[1], b01[2]);
                  var sideCol = shadeColor(baseHex, shade * 0.72, -6);
                  var sideCol2 = shadeColor(baseHex, shade * 0.84, -3);
                  drawQuad(q0, q1, t1, t0, sideCol, null);
                  drawQuad(q1, q2, t2, t1, sideCol2, null);
                  drawQuad(q2, q3, t3, t2, sideCol, null);
                  drawQuad(q3, q0, t0, t3, sideCol2, null);
                }
                drawQuad(t0, t1, t2, t3, shadeColor(baseHex, shade, 4), outlineCol);
              }
            }
          }
        } else {
          // Procedural stacked-slice preview from entity bounds, tag palette, and orientation
          var sliceCount = 8;
          var sStart = Math.max(0, Math.floor(clipMin * sliceCount));
          var sEnd = Math.min(sliceCount - 1, Math.max(sStart, Math.ceil(clipMax * sliceCount) - 1));
          var tagKey = String(ent.tag || "prop").toLowerCase();

          for (var s = sStart; s <= sEnd; s++) {
            var frac = sliceCount > 1 ? s / (sliceCount - 1) : 1;
            var lyTop = ((s + 1) / sliceCount) * sizeY;
            var lyBot = (s / sliceCount) * sizeY;
            var shrinkX = 1.0;
            var shrinkZ = 1.0;

            if (tagKey === "tree" || tagKey === "foliage") {
              if (frac < 0.3) { shrinkX = 0.32; shrinkZ = 0.32; }
              else { shrinkX = Math.max(0.25, 1.15 - frac * 0.9); shrinkZ = shrinkX; }
            } else if (tagKey === "cloud") {
              var bulge = Math.sin(Math.max(0.15, frac) * Math.PI);
              shrinkX = 0.58 + 0.42 * bulge;
              shrinkZ = 0.58 + 0.42 * bulge;
            } else if (tagKey === "player" || tagKey === "enemy") {
              shrinkX = frac > 0.65 ? 0.55 : 0.92;
              shrinkZ = frac > 0.65 ? 0.62 : 0.95;
            } else {
              shrinkX = frac > 0.78 ? 0.86 : 0.96;
              shrinkZ = frac > 0.78 ? 0.86 : 0.96;
            }

            var hx = sizeX * 0.5 * shrinkX;
            var hz = sizeZ * 0.5 * shrinkZ;
            var sliceHex = col;
            if ((tagKey === "tree" || tagKey === "foliage") && frac < 0.3) {
              sliceHex = "#8b5a3c";
            }

            var st0 = localToWorld(-hx, lyTop, -hz);
            var st1 = localToWorld(hx, lyTop, -hz);
            var st2 = localToWorld(hx, lyTop, hz);
            var st3 = localToWorld(-hx, lyTop, hz);
            var pt0 = project(st0[0], st0[1], st0[2]);
            var pt1 = project(st1[0], st1[1], st1[2]);
            var pt2 = project(st2[0], st2[1], st2[2]);
            var pt3 = project(st3[0], st3[1], st3[2]);

            var sShade = 0.72 + 0.34 * frac;
            if (state.viewMode !== "top") {
              var sb0 = localToWorld(-hx, lyBot, -hz);
              var sb1 = localToWorld(hx, lyBot, -hz);
              var sb2 = localToWorld(hx, lyBot, hz);
              var sb3 = localToWorld(-hx, lyBot, hz);
              var pb0 = project(sb0[0], sb0[1], sb0[2]);
              var pb1 = project(sb1[0], sb1[1], sb1[2]);
              var pb2 = project(sb2[0], sb2[1], sb2[2]);
              var pb3 = project(sb3[0], sb3[1], sb3[2]);
              var skirtDark = shadeColor(sliceHex, sShade * 0.70, -8);
              var skirtMid = shadeColor(sliceHex, sShade * 0.82, -4);
              drawQuad(pb0, pb1, pt1, pt0, skirtDark, null);
              drawQuad(pb1, pb2, pt2, pt1, skirtMid, null);
              drawQuad(pb2, pb3, pt3, pt2, skirtDark, null);
              drawQuad(pb3, pb0, pt0, pt3, skirtMid, null);
            }
            drawQuad(pt0, pt1, pt2, pt3, shadeColor(sliceHex, sShade, 8), outlineCol);
          }
        }
        ctx.restore();
      }

      function drawEntity(ent, project, isLight) {
        var col = colorForTag(ent.tag);
        var isSel = state.selectedId === ent.id;
        var bMin = ent.bounds.min;
        var bMax = ent.bounds.max;
        var center = project(ent.pos[0], ent.pos[1], ent.pos[2]);

        var c000 = project(bMin[0], bMin[1], bMin[2]);
        var c100 = project(bMax[0], bMin[1], bMin[2]);
        var c101 = project(bMax[0], bMin[1], bMax[2]);
        var c001 = project(bMin[0], bMin[1], bMax[2]);

        var c010 = project(bMin[0], bMax[1], bMin[2]);
        var c110 = project(bMax[0], bMax[1], bMin[2]);
        var c111 = project(bMax[0], bMax[1], bMax[2]);
        var c011 = project(bMin[0], bMax[1], bMax[2]);

        // Drop shadow footprint at Y = 0 in isometric mode
        if (state.viewMode === "iso" && bMin[1] > 0.25) {
          var s0 = project(bMin[0], 0, bMin[2]);
          var s1 = project(bMax[0], 0, bMin[2]);
          var s2 = project(bMax[0], 0, bMax[2]);
          var s3 = project(bMin[0], 0, bMax[2]);
          ctx.fillStyle = isLight ? "rgba(15, 23, 42, 0.08)" : "rgba(0, 0, 0, 0.35)";
          ctx.beginPath();
          ctx.moveTo(s0.x, s0.y);
          ctx.lineTo(s1.x, s1.y);
          ctx.lineTo(s2.x, s2.y);
          ctx.lineTo(s3.x, s3.y);
          ctx.closePath();
          ctx.fill();
        }

        if (state.renderMode === "voxel") {
          drawEntityVoxelSlices(ent, project, isLight, col, isSel, bMin, bMax);
        }

        // Filled translucent base / top polygon (Box Schematic mode)
        if (state.renderMode !== "voxel") {
          ctx.save();
          ctx.globalAlpha = Math.max(0.25, ent.alpha * (isSel ? 0.42 : 0.22));
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(c010.x, c010.y);
          ctx.lineTo(c110.x, c110.y);
          ctx.lineTo(c111.x, c111.y);
          ctx.lineTo(c011.x, c011.y);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // Bounding box wireframe (full in Box Schematic mode, selection highlight in Voxel Slices mode)
        if (state.renderMode !== "voxel" || isSel) {
          ctx.strokeStyle = isSel ? "#ffffff" : col;
          ctx.lineWidth = isSel ? 2.2 : 1.4;
          ctx.beginPath();
          if (state.viewMode === "top") {
            ctx.moveTo(c000.x, c000.y);
            ctx.lineTo(c100.x, c100.y);
            ctx.lineTo(c101.x, c101.y);
            ctx.lineTo(c001.x, c001.y);
            ctx.closePath();
          } else {
            // Bottom face
            ctx.moveTo(c000.x, c000.y); ctx.lineTo(c100.x, c100.y);
            ctx.lineTo(c101.x, c101.y); ctx.lineTo(c001.x, c001.y); ctx.closePath();
            // Top face
            ctx.moveTo(c010.x, c010.y); ctx.lineTo(c110.x, c110.y);
            ctx.lineTo(c111.x, c111.y); ctx.lineTo(c011.x, c011.y); ctx.closePath();
            // Vertical edges
            ctx.moveTo(c000.x, c000.y); ctx.lineTo(c010.x, c010.y);
            ctx.moveTo(c100.x, c100.y); ctx.lineTo(c110.x, c110.y);
            ctx.moveTo(c101.x, c101.y); ctx.lineTo(c111.x, c111.y);
            ctx.moveTo(c001.x, c001.y); ctx.lineTo(c011.x, c011.y);
          }
          ctx.stroke();
        }

        // Orientation forward arrow
        var arrowLen = Math.max(2.5, Math.max(ent.bounds.size[0], ent.bounds.size[2]) * 0.85);
        var tipWorld = [
          ent.pos[0] + ent.forward[0] * arrowLen,
          ent.pos[1] + ent.forward[1] * arrowLen,
          ent.pos[2] + ent.forward[2] * arrowLen
        ];
        var tip = project(tipWorld[0], tipWorld[1], tipWorld[2]);
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(center.x, center.y);
        ctx.lineTo(tip.x, tip.y);
        ctx.stroke();

        var ang = Math.atan2(tip.y - center.y, tip.x - center.x);
        var headLen = 6;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(tip.x, tip.y);
        ctx.lineTo(tip.x - headLen * Math.cos(ang - 0.45), tip.y - headLen * Math.sin(ang - 0.45));
        ctx.lineTo(tip.x - headLen * Math.cos(ang + 0.45), tip.y - headLen * Math.sin(ang + 0.45));
        ctx.closePath();
        ctx.fill();

        // SliceClip visual bar beside entity when active
        if (ent.sliceClip) {
          var barX = Math.max(c100.x, c101.x, c110.x, c111.x) + 6;
          var barTop = Math.min(c010.y, c110.y, c111.y, c011.y);
          var barBot = Math.max(c000.y, c100.y, c101.y, c001.y);
          var barH = Math.max(22, barBot - barTop);
          var yStart = barTop;
          ctx.fillStyle = isLight ? "rgba(15,23,42,0.16)" : "rgba(148,163,184,0.28)";
          ctx.fillRect(barX, yStart, 5, barH);
          var fillBottom = yStart + barH * (1 - ent.sliceClip[0]);
          var fillTop = yStart + barH * (1 - ent.sliceClip[1]);
          ctx.fillStyle = "#f59e0b";
          ctx.fillRect(barX, fillTop, 5, Math.max(3, fillBottom - fillTop));
        }

        // Entity ID label
        ctx.font = isSel ? "bold 11px monospace" : "10px monospace";
        ctx.fillStyle = isSel ? (isLight ? "#0f172a" : "#ffffff") : (isLight ? "#1e293b" : "#cbd5e1");
        ctx.fillText(ent.id, center.x + 6, Math.min(c010.y, c011.y, center.y) - 6);

        var xs = [c000.x, c100.x, c101.x, c001.x, c010.x, c110.x, c111.x, c011.x];
        var ys = [c000.y, c100.y, c101.y, c001.y, c010.y, c110.y, c111.y, c011.y];
        state.hitTargets.push({
          id: ent.id,
          minX: Math.min.apply(null, xs) - 6,
          maxX: Math.max.apply(null, xs) + 6,
          minY: Math.min.apply(null, ys) - 6,
          maxY: Math.max.apply(null, ys) + 6
        });
      }

      async function runSimulationStep(unstackIds) {
        if (state.stepping) return;
        state.stepping = true;
        btnStep.disabled = true;
        btnUnstack.disabled = true;
        statusMsgEl.textContent = unstackIds ? "Unstacking & stepping +10 ticks..." : "Stepping +10 ticks...";
        try {
          var args = {
            seed: state.data ? state.data.sim.seed : 7,
            ticks: 10
          };
          if (state.data && state.data.scene) {
            args.world = state.data.scene;
          }
          if (unstackIds && unstackIds.length > 0) {
            args.unstackEntityIds = unstackIds;
          }
          var res = await sendRequest("tools/call", {
            name: "aastack_simulate_playtest",
            arguments: args
          });
          var extracted = extractStructuredFromResult(res);
          if (extracted) {
            applyViewportData(extracted, "Stepped +10 ticks (tick " + (extracted.sim ? extracted.sim.tick : extracted.tick) + ")");
          } else {
            statusMsgEl.textContent = "Step completed (no scene payload returned).";
          }
        } catch (err) {
          statusMsgEl.textContent = "Step failed: " + (err && err.message ? err.message : String(err));
        } finally {
          state.stepping = false;
          btnStep.disabled = false;
          btnUnstack.disabled = !state.selectedId;
        }
      }

      // Wire UI controls
      btnModeBox.addEventListener("click", function () {
        state.renderMode = "box";
        btnModeBox.classList.add("active");
        btnModeVoxel.classList.remove("active");
        updateViewChip();
        draw();
      });

      btnModeVoxel.addEventListener("click", function () {
        state.renderMode = "voxel";
        btnModeVoxel.classList.add("active");
        btnModeBox.classList.remove("active");
        updateViewChip();
        draw();
      });

      btnOutline.addEventListener("click", function () {
        state.showOutline = !state.showOutline;
        if (state.showOutline) {
          btnOutline.classList.add("active");
        } else {
          btnOutline.classList.remove("active");
        }
        draw();
      });

      btnIso.addEventListener("click", function () {
        state.viewMode = "iso";
        btnIso.classList.add("active");
        btnTop.classList.remove("active");
        updateViewChip();
        draw();
      });

      btnTop.addEventListener("click", function () {
        state.viewMode = "top";
        btnTop.classList.add("active");
        btnIso.classList.remove("active");
        updateViewChip();
        draw();
      });

      btnReset.addEventListener("click", function () {
        state.zoom = 1;
        state.panX = 0;
        state.panY = 0;
        draw();
      });

      btnStep.addEventListener("click", function () {
        void runSimulationStep(null);
      });

      btnUnstack.addEventListener("click", function () {
        if (state.selectedId) {
          void runSimulationStep([state.selectedId]);
        }
      });

      // Canvas pan, zoom, and entity click-select
      var dragging = false;
      var moved = false;
      var lastX = 0;
      var lastY = 0;

      canvas.addEventListener("pointerdown", function (ev) {
        dragging = true;
        moved = false;
        lastX = ev.clientX;
        lastY = ev.clientY;
        canvas.setPointerCapture(ev.pointerId);
      });

      canvas.addEventListener("pointermove", function (ev) {
        if (!dragging) return;
        var dx = ev.clientX - lastX;
        var dy = ev.clientY - lastY;
        if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
        state.panX += dx;
        state.panY += dy;
        lastX = ev.clientX;
        lastY = ev.clientY;
        draw();
      });

      canvas.addEventListener("pointerup", function (ev) {
        dragging = false;
        if (!moved) {
          var rect = canvas.getBoundingClientRect();
          var px = ev.clientX - rect.left;
          var py = ev.clientY - rect.top;
          var hit = null;
          for (var i = state.hitTargets.length - 1; i >= 0; i--) {
            var t = state.hitTargets[i];
            if (px >= t.minX && px <= t.maxX && py >= t.minY && py <= t.maxY) {
              hit = t.id;
              break;
            }
          }
          state.selectedId = hit;
          renderInspector();
          draw();
        }
      });

      canvas.addEventListener("wheel", function (ev) {
        ev.preventDefault();
        var factor = ev.deltaY < 0 ? 1.12 : 0.89;
        state.zoom = Math.max(0.25, Math.min(8, state.zoom * factor));
        draw();
      }, { passive: false });

      window.addEventListener("resize", draw);

      // SEP-1865 JSON-RPC postMessage listener
      window.addEventListener("message", function (ev) {
        var msg = ev.data;
        if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0") return;

        // Response to an outbound request (ui/initialize or tools/call)
        if (msg.id !== undefined && !msg.method) {
          var waiter = pendingRpc.get(msg.id);
          if (waiter) {
            pendingRpc.delete(msg.id);
            if (msg.error) {
              waiter.reject(new Error(msg.error.message || "JSON-RPC error"));
            } else {
              waiter.resolve(msg.result);
            }
          }
          return;
        }

        if (msg.method === "ui/notifications/host-context-changed") {
          applyHostContext(msg.params && msg.params.hostContext ? msg.params.hostContext : msg.params);
        } else if (msg.method === "ui/notifications/tool-input") {
          var label = msg.params && msg.params.arguments && msg.params.arguments.label;
          statusMsgEl.textContent = label ? ("Loading: " + label + "...") : "Receiving tool input...";
        } else if (msg.method === "ui/notifications/tool-result") {
          var extracted = extractStructuredFromResult(msg.params);
          if (extracted) {
            applyViewportData(extracted, "Live scene synced");
          }
        }
      });

      // Handshake on load: ui/initialize -> ui/notifications/initialized
      function emitInitializedOnce() {
        if (initializedSent) return;
        initializedSent = true;
        sendNotification("ui/notifications/initialized", {});
      }

      sendRequest("ui/initialize", {
        protocolVersion: "2026-01-26",
        appInfo: { name: "AASprite Live Viewport", version: "0.4.0" },
        appCapabilities: {}
      }).then(function (initResult) {
        if (initResult && initResult.hostContext) {
          applyHostContext(initResult.hostContext);
        }
        emitInitializedOnce();
        statusMsgEl.textContent = "Connected to MCP App host";
      }).catch(function () {
        emitInitializedOnce();
        statusMsgEl.textContent = "Standalone preview mode";
      });

      setTimeout(emitInitializedOnce, 300);
      draw();
    })();
  </script>
</body>
</html>
`;
}
