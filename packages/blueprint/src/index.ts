/**
 * @aastack/blueprint - Frontier-AI-friendly Declarative Voxel + 3D SDF Blueprint DSL,
 * Micro-Voxel VoxelCanvas Sculpting Kit, Multi-Genre Palettes, and EPX/Scale2x Upscaler.
 *
 * Accepts pure JSON specs (for MCP / LLM codegen / Git diffs) or procedural VoxelCanvas builders,
 * compiling deterministically into @aastack/core VolumeAssets with optional 3D SDF,
 * smooth normals, RGB edge dilation, emissive masks, and named semantic sockets.
 */

import { clamp, createVolumeAsset } from "@aastack/core";
import type { RGB, SocketDef, Vec3, VolumeAsset } from "@aastack/core";
import {
  attachVolumeMetadata,
  scaleVolumeAssetScale2x,
  shadeRgb,
  valueNoise3D,
} from "./canvas.js";
import type { VoxelMetaBlink } from "./canvas.js";

export interface BlueprintNoiseSpec {
  /** Maximum +/- RGB variation amplitude (e.g. 8..24). */
  amp: number;
  /** Deterministic 3D value-noise seed (default 17). */
  seed?: number;
  /** Organic tonal clump radius in voxels (default 1 = per-voxel stipple). */
  clump?: number;
}

export interface BlueprintOpSurfaceOpts {
  /** Optional deterministic 3D value-noise RGB variation applied to voxels painted by this op. */
  noise?: BlueprintNoiseSpec;
  /** Optional perimeter rim color applied along each XY slice silhouette of this op. */
  edgeColor?: RGB;
  /** Perimeter rim thickness in voxels when `edgeColor` is set (default 1). */
  edgeThickness?: number;
  /** Named paint key resolved against `spec.paints?.[activePaint]?.[paintKey]`. */
  paintKey?: string;
}

export interface BlueprintMeta {
  sway?: number;
  solid?: number | [number, number];
  blink?: VoxelMetaBlink[];
}

export type BlueprintOp =
  | ({
      op: "box";
      min: Vec3;
      max: Vec3;
      color?: RGB;
      emissive?: boolean;
      subtract?: boolean;
      mirrorX?: boolean;
    } & BlueprintOpSurfaceOpts)
  | ({
      op: "sphere";
      center: Vec3;
      radius: number;
      color?: RGB;
      emissive?: boolean;
      subtract?: boolean;
      mirrorX?: boolean;
    } & BlueprintOpSurfaceOpts)
  | ({
      op: "ellipsoid";
      center: Vec3;
      radii: Vec3;
      color?: RGB;
      emissive?: boolean;
      subtract?: boolean;
      mirrorX?: boolean;
    } & BlueprintOpSurfaceOpts)
  | ({
      op: "capsule";
      a: Vec3;
      b: Vec3;
      rA: number;
      rB?: number;
      color?: RGB;
      emissive?: boolean;
      subtract?: boolean;
      mirrorX?: boolean;
    } & BlueprintOpSurfaceOpts)
  | ({
      op: "wedge";
      min: Vec3;
      max: Vec3;
      /** Axis along which the prism tapers ("+y" nose taper, "+z" roof taper, "+x" wing sweep). */
      taperAxis: "+x" | "-x" | "+y" | "-y" | "+z" | "-z";
      /** Axis that narrows as taper progresses. */
      shrinkAxis: "x" | "y" | "z";
      minScale?: number;
      color?: RGB;
      emissive?: boolean;
      mirrorX?: boolean;
    } & BlueprintOpSurfaceOpts)
  | ({
      op: "torus";
      center: Vec3;
      majorRadius: number;
      minorRadius: number;
      /** Normal axis of the ring ("x", "y" forward-facing flight gate, or "z"). */
      axis: "x" | "y" | "z";
      color?: RGB;
      emissive?: boolean;
    } & BlueprintOpSurfaceOpts)
  | ({
      op: "paint";
      min: Vec3;
      max: Vec3;
      color?: RGB;
      emissive?: boolean;
      mirrorX?: boolean;
    } & BlueprintOpSurfaceOpts)
  | ({
      op: "sliceGrid";
      /** Map of single-character keys (e.g. "W", "R", "#") to [r, g, b] colors. "." and " " are transparent air. */
      palette: Record<string, RGB>;
      /** Optional single-character keys treated as glowing emissive voxels. */
      emissiveKeys?: string[];
      /** Optional single-character keys that erase existing voxels instead of painting. */
      eraseKeys?: string[];
      /** Optional [x, y, z] origin offset in voxels (defaults to [0, 0, 0]). */
      offset?: Vec3;
      /** Optional X-axis mirroring across blueprint volume width. */
      mirrorX?: boolean;
      /** When true (default), row 0 is north/front (+Y, visual top of ASCII art); false maps row 0 to y=0. */
      flipY?: boolean;
      /** Horizontal Z slices ordered bottom-to-top. */
      slices: Array<{
        /** Optional explicit Z start layer (defaults to previous slice end Z). */
        z?: number;
        /** Number of consecutive Z layers to extrude this slice (default 1). */
        repeat?: number;
        /** Rows of single-character palette keys (characters along X, rows along Y). */
        rows: string[];
      }>;
    } & BlueprintOpSurfaceOpts);

export interface BlueprintSpec {
  id: string;
  name?: string;
  /** Grid size [W (right), L (nose=+Y), H (up=+Z)]. */
  size: [number, number, number];
  voxelScale?: number;
  pivot?: Vec3;
  smoothSdf?: number;
  /** Named multi-variant paint tables (e.g. `{ crimson: { leaf: [176, 44, 40] }, amber: { leaf: [218, 128, 46] } }`). */
  paints?: Record<string, Record<string, RGB>>;
  /** Optional Scale2x size multipliers supported by this blueprint (e.g. [0.85, 1.0, 1.35]). */
  sizes?: number[];
  /** Optional semantic asset metadata (sway, collision solidity, blink cycles). */
  meta?: BlueprintMeta;
  ops: BlueprintOp[];
  sockets?: Record<string, SocketDef>;
}

export interface CompileBlueprintOptions {
  /** Optional override for the compiled VolumeAsset ID (defaults to `spec.id`). */
  id?: string;
  /** Active named paint variant resolved from `spec.paints`. */
  paint?: string;
  /** Optional Scale2x scale multiplier (applies `scaleVolumeAssetScale2x` when !== 1). */
  size?: number;
  /** Compute full 3D EDT Signed Distance Field (default true; pass false for fast crisp voxel-dda assets). */
  computeSdf?: boolean;
}

function distPointSegment(px: number, py: number, pz: number, a: Vec3, b: Vec3): [number, number] {
  const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
  const apx = px - a[0], apy = py - a[1], apz = pz - a[2];
  const ab2 = abx * abx + aby * aby + abz * abz;
  const t = ab2 > 1e-8 ? clamp((apx * abx + apy * aby + apz * abz) / ab2, 0, 1) : 0;
  const dx = apx - abx * t;
  const dy = apy - aby * t;
  const dz = apz - abz * t;
  return [Math.hypot(dx, dy, dz), t];
}

function applyOpNoise(base: RGB, x: number, y: number, z: number, noise: BlueprintNoiseSpec | undefined): RGB {
  if (!noise || noise.amp === 0) return base;
  const n = valueNoise3D(x, y, z, noise.seed ?? 17, noise.clump ?? 1);
  return shadeRgb(base, n * noise.amp);
}

function buildEdgeOffsets(thickness: number): Array<[number, number]> {
  if (thickness <= 0) return [];
  const r = Math.ceil(thickness);
  const r2 = thickness * thickness + 1e-6;
  const offs: Array<[number, number]> = [];
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const d2 = dx * dx + dy * dy;
      if (d2 > 0 && d2 <= r2) offs.push([dx, dy]);
    }
  }
  offs.sort((a, b) => (a[0] * a[0] + a[1] * a[1]) - (b[0] * b[0] + b[1] * b[1]));
  return offs;
}

export function compileBlueprint(spec: BlueprintSpec, opts?: CompileBlueprintOptions): VolumeAsset {
  const [w, l, h] = spec.size;
  if (w < 1 || l < 1 || h < 1 || w * l * h > 256 * 256 * 128) {
    throw new Error(`Invalid blueprint grid size [${w}, ${l}, ${h}]`);
  }

  const area = w * l;
  const total = h * area;
  const rgba = new Uint8Array(total * 4);
  const emis = new Uint8Array(total);
  const cxMirror = w - 1;

  const activePaintTable = opts?.paint !== undefined ? spec.paints?.[opts.paint] : undefined;
  const defaultPaintTable = spec.paints
    ? (spec.paints["default"] ?? Object.values(spec.paints)[0])
    : undefined;

  const resolveOpColor = (color: RGB | undefined, paintKey: string | undefined): RGB => {
    if (paintKey !== undefined) {
      if (activePaintTable && activePaintTable[paintKey]) return activePaintTable[paintKey];
      if (opts?.paint === undefined && color) return color;
      if (defaultPaintTable && defaultPaintTable[paintKey]) return defaultPaintTable[paintKey];
    }
    return color ?? [200, 200, 200];
  };

  const setVox = (x: number, y: number, z: number, col: RGB, isEmis: boolean, erase: boolean) => {
    if (x < 0 || x >= w || y < 0 || y >= l || z < 0 || z >= h) return;
    const idx = z * area + y * w + x;
    const p = idx * 4;
    if (erase) {
      rgba[p + 3] = 0;
      emis[idx] = 0;
    } else {
      rgba[p + 0] = col[0];
      rgba[p + 1] = col[1];
      rgba[p + 2] = col[2];
      rgba[p + 3] = 255;
      emis[idx] = isEmis ? 255 : 0;
    }
  };

  const paintOnly = (x: number, y: number, z: number, col: RGB, isEmis: boolean) => {
    if (x < 0 || x >= w || y < 0 || y >= l || z < 0 || z >= h) return;
    const idx = z * area + y * w + x;
    const p = idx * 4;
    if (rgba[p + 3] < 128) return;
    rgba[p + 0] = col[0];
    rgba[p + 1] = col[1];
    rgba[p + 2] = col[2];
    if (isEmis) emis[idx] = 255;
  };

  const applyWithMirror = (x: number, _y: number, _z: number, mirrorX: boolean, fn: (xx: number) => void) => {
    fn(x);
    if (mirrorX) {
      const mx = cxMirror - x;
      if (mx !== x) fn(mx);
    }
  };

  for (const op of spec.ops) {
    const rawColor = "color" in op ? op.color : undefined;
    const col: RGB = resolveOpColor(rawColor, op.paintKey);
    const isEmis = "emissive" in op ? Boolean(op.emissive) : false;
    const erase = "subtract" in op ? Boolean(op.subtract) : false;
    const mirrorX = "mirrorX" in op ? Boolean(op.mirrorX) : false;
    const noise = op.noise;
    const edgeColor = !erase ? op.edgeColor : undefined;
    const edgeThickness = op.edgeThickness ?? 1;

    let opMask: Uint8Array | null = null;
    let mMinX = w, mMaxX = -1;
    let mMinY = l, mMaxY = -1;
    let mMinZ = h, mMaxZ = -1;

    if (edgeColor) {
      opMask = new Uint8Array(total);
    }

    const markMask = (x: number, y: number, z: number) => {
      if (x < 0 || x >= w || y < 0 || y >= l || z < 0 || z >= h) return;
      const idx = z * area + y * w + x;
      if (op.op === "paint" && rgba[idx * 4 + 3] < 128) return;
      opMask![idx] = 1;
      if (x < mMinX) mMinX = x;
      if (x > mMaxX) mMaxX = x;
      if (y < mMinY) mMinY = y;
      if (y > mMaxY) mMaxY = y;
      if (z < mMinZ) mMinZ = z;
      if (z > mMaxZ) mMaxZ = z;
    };

    const writeGeometric = (x: number, y: number, z: number) => {
      if (opMask) {
        markMask(x, y, z);
        return;
      }
      const c = erase ? col : applyOpNoise(col, x, y, z, noise);
      if (op.op === "paint") paintOnly(x, y, z, c, isEmis);
      else setVox(x, y, z, c, isEmis, erase);
    };

    if (op.op === "box" || op.op === "paint") {
      const x0 = Math.max(0, Math.floor(Math.min(op.min[0], op.max[0])));
      const x1 = Math.min(w - 1, Math.floor(Math.max(op.min[0], op.max[0])));
      const y0 = Math.max(0, Math.floor(Math.min(op.min[1], op.max[1])));
      const y1 = Math.min(l - 1, Math.floor(Math.max(op.min[1], op.max[1])));
      const z0 = Math.max(0, Math.floor(Math.min(op.min[2], op.max[2])));
      const z1 = Math.min(h - 1, Math.floor(Math.max(op.min[2], op.max[2])));
      for (let z = z0; z <= z1; z++) {
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            applyWithMirror(x, y, z, mirrorX, (xx) => writeGeometric(xx, y, z));
          }
        }
      }
    } else if (op.op === "sphere") {
      const [cx, cy, cz] = op.center;
      const r = op.radius;
      const r2 = r * r;
      const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(w - 1, Math.ceil(cx + r));
      const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(l - 1, Math.ceil(cy + r));
      const z0 = Math.max(0, Math.floor(cz - r)), z1 = Math.min(h - 1, Math.ceil(cz + r));
      for (let z = z0; z <= z1; z++) {
        const dz = z + 0.5 - cz;
        for (let y = y0; y <= y1; y++) {
          const dy = y + 0.5 - cy;
          for (let x = x0; x <= x1; x++) {
            const dx = x + 0.5 - cx;
            if (dx * dx + dy * dy + dz * dz <= r2) {
              applyWithMirror(x, y, z, mirrorX, (xx) => writeGeometric(xx, y, z));
            }
          }
        }
      }
    } else if (op.op === "ellipsoid") {
      const [cx, cy, cz] = op.center;
      const [rx, ry, rz] = op.radii;
      const x0 = Math.max(0, Math.floor(cx - rx)), x1 = Math.min(w - 1, Math.ceil(cx + rx));
      const y0 = Math.max(0, Math.floor(cy - ry)), y1 = Math.min(l - 1, Math.ceil(cy + ry));
      const z0 = Math.max(0, Math.floor(cz - rz)), z1 = Math.min(h - 1, Math.ceil(cz + rz));
      for (let z = z0; z <= z1; z++) {
        const nz = (z + 0.5 - cz) / Math.max(rz, 0.25);
        for (let y = y0; y <= y1; y++) {
          const ny = (y + 0.5 - cy) / Math.max(ry, 0.25);
          for (let x = x0; x <= x1; x++) {
            const nx = (x + 0.5 - cx) / Math.max(rx, 0.25);
            if (nx * nx + ny * ny + nz * nz <= 1.0) {
              applyWithMirror(x, y, z, mirrorX, (xx) => writeGeometric(xx, y, z));
            }
          }
        }
      }
    } else if (op.op === "capsule") {
      const rB = op.rB ?? op.rA;
      const rMax = Math.max(op.rA, rB);
      const x0 = Math.max(0, Math.floor(Math.min(op.a[0], op.b[0]) - rMax));
      const x1 = Math.min(w - 1, Math.ceil(Math.max(op.a[0], op.b[0]) + rMax));
      const y0 = Math.max(0, Math.floor(Math.min(op.a[1], op.b[1]) - rMax));
      const y1 = Math.min(l - 1, Math.ceil(Math.max(op.a[1], op.b[1]) + rMax));
      const z0 = Math.max(0, Math.floor(Math.min(op.a[2], op.b[2]) - rMax));
      const z1 = Math.min(h - 1, Math.ceil(Math.max(op.a[2], op.b[2]) + rMax));
      for (let z = z0; z <= z1; z++) {
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            const [d, t] = distPointSegment(x + 0.5, y + 0.5, z + 0.5, op.a, op.b);
            const r = op.rA + (rB - op.rA) * t;
            if (d <= r) {
              applyWithMirror(x, y, z, mirrorX, (xx) => writeGeometric(xx, y, z));
            }
          }
        }
      }
    } else if (op.op === "wedge") {
      const x0 = Math.max(0, Math.floor(Math.min(op.min[0], op.max[0])));
      const x1 = Math.min(w - 1, Math.floor(Math.max(op.min[0], op.max[0])));
      const y0 = Math.max(0, Math.floor(Math.min(op.min[1], op.max[1])));
      const y1 = Math.min(l - 1, Math.floor(Math.max(op.min[1], op.max[1])));
      const z0 = Math.max(0, Math.floor(Math.min(op.min[2], op.max[2])));
      const z1 = Math.min(h - 1, Math.floor(Math.max(op.min[2], op.max[2])));
      const minS = op.minScale ?? 0.05;
      const midX = 0.5 * (x0 + x1), midY = 0.5 * (y0 + y1), midZ = 0.5 * (z0 + z1);
      const halfX = Math.max(0.5, 0.5 * (x1 - x0)), halfY = Math.max(0.5, 0.5 * (y1 - y0)), halfZ = Math.max(0.5, 0.5 * (z1 - z0));

      for (let z = z0; z <= z1; z++) {
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            let t = 0;
            if (op.taperAxis === "+x") t = (x - x0) / Math.max(1, x1 - x0);
            else if (op.taperAxis === "-x") t = (x1 - x) / Math.max(1, x1 - x0);
            else if (op.taperAxis === "+y") t = (y - y0) / Math.max(1, y1 - y0);
            else if (op.taperAxis === "-y") t = (y1 - y) / Math.max(1, y1 - y0);
            else if (op.taperAxis === "+z") t = (z - z0) / Math.max(1, z1 - z0);
            else t = (z1 - z) / Math.max(1, z1 - z0);

            const scale = 1.0 - (1.0 - minS) * clamp(t, 0, 1);
            let inside = true;
            if (op.shrinkAxis === "x") inside = Math.abs(x - midX) <= halfX * scale + 0.1;
            else if (op.shrinkAxis === "y") inside = Math.abs(y - midY) <= halfY * scale + 0.1;
            else inside = Math.abs(z - midZ) <= halfZ * scale + 0.1;
            if (inside) {
              applyWithMirror(x, y, z, mirrorX, (xx) => writeGeometric(xx, y, z));
            }
          }
        }
      }
    } else if (op.op === "torus") {
      const [cx, cy, cz] = op.center;
      const R = op.majorRadius;
      const r = op.minorRadius;
      const ext = R + r + 1;
      const x0 = Math.max(0, Math.floor(cx - ext)), x1 = Math.min(w - 1, Math.ceil(cx + ext));
      const y0 = Math.max(0, Math.floor(cy - ext)), y1 = Math.min(l - 1, Math.ceil(cy + ext));
      const z0 = Math.max(0, Math.floor(cz - ext)), z1 = Math.min(h - 1, Math.ceil(cz + ext));
      for (let z = z0; z <= z1; z++) {
        const dz = z + 0.5 - cz;
        for (let y = y0; y <= y1; y++) {
          const dy = y + 0.5 - cy;
          for (let x = x0; x <= x1; x++) {
            const dx = x + 0.5 - cx;
            let qx = 0, qy = 0;
            if (op.axis === "y") { qx = Math.hypot(dx, dz) - R; qy = dy; }
            else if (op.axis === "x") { qx = Math.hypot(dy, dz) - R; qy = dx; }
            else { qx = Math.hypot(dx, dy) - R; qy = dz; }
            if (qx * qx + qy * qy <= r * r) {
              writeGeometric(x, y, z);
            }
          }
        }
      }
    } else if (op.op === "sliceGrid") {
      const offX = op.offset ? Math.floor(op.offset[0]) : 0;
      const offY = op.offset ? Math.floor(op.offset[1]) : 0;
      const offZ = op.offset ? Math.floor(op.offset[2]) : 0;
      const flipY = op.flipY !== false;
      const emisSet = new Set(op.emissiveKeys ?? []);
      const eraseSet = new Set(op.eraseKeys ?? []);
      let cursorZ = offZ;
      for (const slice of op.slices) {
        const zStart = slice.z !== undefined ? Math.floor(slice.z) : cursorZ;
        const rep = Math.max(1, Math.floor(slice.repeat ?? 1));
        const rowCount = slice.rows.length;
        for (let dz = 0; dz < rep; dz++) {
          const z = zStart + dz;
          if (z < 0 || z >= h) continue;
          for (let r = 0; r < rowCount; r++) {
            const row = slice.rows[r];
            const y = offY + (flipY ? rowCount - 1 - r : r);
            if (y < 0 || y >= l) continue;
            for (let c = 0; c < row.length; c++) {
              const ch = row[c];
              if (ch === "." || ch === " ") continue;
              const x = offX + c;
              if (eraseSet.has(ch)) {
                applyWithMirror(x, y, z, mirrorX, (xx) => setVox(xx, y, z, [0, 0, 0], false, true));
                continue;
              }
              const rgb = (activePaintTable && activePaintTable[ch]) ?? op.palette[ch];
              if (!rgb) continue;
              const chEmis = emisSet.has(ch);
              applyWithMirror(x, y, z, mirrorX, (xx) => {
                if (opMask) {
                  setVox(xx, y, z, rgb, chEmis, false);
                  markMask(xx, y, z);
                } else {
                  setVox(xx, y, z, applyOpNoise(rgb, xx, y, z, noise), chEmis, false);
                }
              });
            }
          }
        }
        cursorZ = zStart + rep;
      }
    }

    if (opMask && edgeColor && mMaxZ >= mMinZ) {
      const offsets = buildEdgeOffsets(edgeThickness);
      const hasEdgeCheck = offsets.length > 0;
      for (let z = mMinZ; z <= mMaxZ; z++) {
        const zBase = z * area;
        for (let y = mMinY; y <= mMaxY; y++) {
          const rowBase = zBase + y * w;
          for (let x = mMinX; x <= mMaxX; x++) {
            const idx = rowBase + x;
            if (!opMask[idx]) continue;
            let isEdge = false;
            if (hasEdgeCheck) {
              for (let k = 0; k < offsets.length; k++) {
                const nx = x + offsets[k][0];
                const ny = y + offsets[k][1];
                if (nx < 0 || nx >= w || ny < 0 || ny >= l || !opMask[zBase + ny * w + nx]) {
                  isEdge = true;
                  break;
                }
              }
            }
            if (op.op === "sliceGrid") {
              const p = idx * 4;
              const baseCol: RGB = isEdge ? edgeColor : [rgba[p], rgba[p + 1], rgba[p + 2]];
              const finalCol = applyOpNoise(baseCol, x, y, z, noise);
              rgba[p] = finalCol[0];
              rgba[p + 1] = finalCol[1];
              rgba[p + 2] = finalCol[2];
            } else {
              const finalCol = applyOpNoise(isEdge ? edgeColor : col, x, y, z, noise);
              if (op.op === "paint") paintOnly(x, y, z, finalCol, isEmis);
              else setVox(x, y, z, finalCol, isEmis, false);
            }
          }
        }
      }
    }
  }

  const targetSize = opts?.size;
  const needsScale = targetSize !== undefined && targetSize !== 1;
  const wantSdf = opts?.computeSdf ?? true;

  const baseAsset = createVolumeAsset({
    id: opts?.id ?? spec.id,
    name: spec.name ?? spec.id,
    w,
    l,
    h,
    rgba,
    voxelScale: spec.voxelScale ?? 1.0,
    pivot: spec.pivot ?? [w * 0.5, l * 0.5, h * 0.5],
    smoothSdf: spec.smoothSdf ?? 0.14,
    computeSdf: needsScale ? false : wantSdf,
    explicitEmissive: emis,
    sockets: spec.sockets ?? {},
    provenance: { kind: "blueprint", source: spec.id },
  });

  attachVolumeMetadata(baseAsset, spec.meta);

  if (needsScale) {
    return scaleVolumeAssetScale2x(baseAsset, targetSize, {
      id: opts?.id ?? spec.id,
      computeSdf: wantSdf,
    });
  }

  return baseAsset;
}

export * from "./canvas.js";
export * from "./presets.js";
export * from "./rig.js";
export * from "./preview.js";
