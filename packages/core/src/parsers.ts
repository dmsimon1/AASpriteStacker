/**
 * Pure ES2022, zero-DOM volumetric asset parsers for @aastack/core & @aastack/core/sim:
 *  - MagicaVoxel `.vox` binary parser (zero external deps, supports SIZE, XYZI, RGBA, MATL, nTRN, nGRP, nSHP)
 *  - Horizontal `slices.png` raw pixel strip compiler (compatible with sprite-stacking & Aseprite strips)
 */

import { createVolumeAsset } from "./volume.js";
import { MATERIAL_ID, type SocketDef, type Vec3, type VolumeAsset } from "./types.js";

// Official MagicaVoxel default 256-color palette (subset generator matching ephtracy spec)
function defaultVoxPalette(): Uint8Array {
  const pal = new Uint8Array(256 * 4);
  const vals = [0xff, 0xcc, 0x99, 0x66, 0x33, 0x00];
  let idx = 1;
  for (let b = 0; b < 6 && idx < 216; b++) {
    for (let g = 0; g < 6 && idx < 216; g++) {
      for (let r = 0; r < 6 && idx < 216; r++) {
        pal[idx * 4 + 0] = vals[r];
        pal[idx * 4 + 1] = vals[g];
        pal[idx * 4 + 2] = vals[b];
        pal[idx * 4 + 3] = 255;
        idx++;
      }
    }
  }
  for (let i = idx; i < 256; i++) {
    const v = Math.round(((255 - i) / (256 - idx)) * 255);
    pal[i * 4 + 0] = v;
    pal[i * 4 + 1] = v;
    pal[i * 4 + 2] = v;
    pal[i * 4 + 3] = 255;
  }
  return pal;
}

export interface VoxParseOptions {
  id: string;
  name?: string;
  voxelScale?: number;
  pivot?: Vec3;
  computeSdf?: boolean;
  /** Skip 3-pass RGB edge dilation (defaults to true when computeSdf is false). */
  skipEdgeDilation?: boolean;
  /** Run automatic bright-voxel emissive heuristic when no MATL _emit chunk is present (default true). */
  autoEmissive?: boolean;
  /** Optional explicit sub-model index to extract instead of stitching the full nTRN/nSHP scene graph. */
  modelIndex?: number;
  sockets?: Record<string, SocketDef>;
}

interface RawVoxModel {
  sx: number;
  sy: number;
  sz: number;
  xyziOffset: number;
  xyziCount: number;
}

type Mat3Tuple = [number, number, number, number, number, number, number, number, number];

interface VoxShapePlacement {
  modelIdx: number;
  rot: Mat3Tuple;
  tx: number;
  ty: number;
  tz: number;
}

interface VoxTransformNode {
  kind: "trn";
  childId: number;
  tx: number;
  ty: number;
  tz: number;
  rotByte: number;
  hidden: boolean;
}

interface VoxGroupNode {
  kind: "grp";
  children: number[];
}

interface VoxShapeNode {
  kind: "shp";
  modelIds: number[];
}

type VoxSceneNode = VoxTransformNode | VoxGroupNode | VoxShapeNode;

function decodeVoxRotMatrix(rotByte: number): [number, number, number, number, number, number, number, number, number] {
  const c0 = rotByte & 3;
  const c1 = (rotByte >> 2) & 3;
  if (c0 > 2 || c1 > 2 || c0 === c1) {
    return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  }
  const c2 = 3 - c0 - c1;
  const s0 = (rotByte & 16) ? -1 : 1;
  const s1 = (rotByte & 32) ? -1 : 1;
  const s2 = (rotByte & 64) ? -1 : 1;
  const m: [number, number, number, number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  m[0 * 3 + c0] = s0;
  m[1 * 3 + c1] = s1;
  m[2 * 3 + c2] = s2;
  return m;
}

function mulMat3(
  a: [number, number, number, number, number, number, number, number, number],
  b: [number, number, number, number, number, number, number, number, number],
): [number, number, number, number, number, number, number, number, number] {
  return [
    a[0] * b[0] + a[1] * b[3] + a[2] * b[6],
    a[0] * b[1] + a[1] * b[4] + a[2] * b[7],
    a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
    a[3] * b[0] + a[4] * b[3] + a[5] * b[6],
    a[3] * b[1] + a[4] * b[4] + a[5] * b[7],
    a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
    a[6] * b[0] + a[7] * b[3] + a[8] * b[6],
    a[6] * b[1] + a[7] * b[4] + a[8] * b[7],
    a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
  ];
}

/**
 * Parse a MagicaVoxel `.vox` binary buffer into an AA-ready VolumeAsset.
 * Supports single-model files AND multi-object MagicaVoxel scene graphs (SIZE, XYZI, RGBA, nTRN, nGRP, nSHP).
 */
export function parseVox(buffer: ArrayBuffer, opts: VoxParseOptions): VolumeAsset {
  const view = new DataView(buffer);
  const u8 = new Uint8Array(buffer);
  if (buffer.byteLength < 20) throw new Error("Invalid .vox file: too short");

  const readStr = (off: number): string =>
    String.fromCharCode(u8[off], u8[off + 1], u8[off + 2], u8[off + 3]);

  if (readStr(0) !== "VOX ") {
    throw new Error(`Invalid .vox magic: "${readStr(0)}"`);
  }

  const readDict = (pos: number, limit: number): { dict: Record<string, string>; next: number } => {
    const dict: Record<string, string> = {};
    if (pos + 4 > limit) return { dict, next: limit };
    const n = view.getInt32(pos, true);
    let cur = pos + 4;
    for (let i = 0; i < n && cur + 4 <= limit; i++) {
      const kLen = view.getInt32(cur, true);
      cur += 4;
      if (kLen < 0 || cur + kLen > limit) return { dict, next: limit };
      let k = "";
      for (let j = 0; j < kLen; j++) k += String.fromCharCode(u8[cur + j]);
      cur += kLen;
      if (cur + 4 > limit) return { dict, next: limit };
      const vLen = view.getInt32(cur, true);
      cur += 4;
      if (vLen < 0 || cur + vLen > limit) return { dict, next: limit };
      let v = "";
      for (let j = 0; j < vLen; j++) v += String.fromCharCode(u8[cur + j]);
      cur += vLen;
      dict[k] = v;
    }
    return { dict, next: cur };
  };

  const models: RawVoxModel[] = [];
  const nodes = new Map<number, VoxSceneNode>();
  const referencedChildren = new Set<number>();
  let palette = defaultVoxPalette();
  const matByColor = new Uint8Array(256);
  const emisByColor = new Uint8Array(256);
  let hasMatlMat = false;
  let hasMatlEmis = false;

  let offset = 8;
  const end = buffer.byteLength;

  const parseChunk = (pos: number, limit: number): number => {
    if (pos + 12 > limit) return limit;
    const id = readStr(pos);
    const contentBytes = view.getInt32(pos + 4, true);
    const childBytes = view.getInt32(pos + 8, true);
    const contentStart = pos + 12;
    const childStart = Math.min(limit, contentStart + Math.max(0, contentBytes));
    const chunkEnd = Math.min(limit, childStart + Math.max(0, childBytes));

    if (id === "SIZE" && contentBytes >= 12) {
      models.push({
        sx: view.getInt32(contentStart, true),
        sy: view.getInt32(contentStart + 4, true),
        sz: view.getInt32(contentStart + 8, true),
        xyziOffset: 0,
        xyziCount: 0,
      });
    } else if (id === "XYZI" && contentBytes >= 4 && models.length > 0) {
      const target = models[models.length - 1];
      const rawCount = view.getInt32(contentStart, true);
      const maxAvail = Math.max(0, ((childStart - (contentStart + 4)) / 4) | 0);
      target.xyziOffset = contentStart + 4;
      target.xyziCount = Math.max(0, Math.min(rawCount, maxAvail));
    } else if (id === "RGBA" && contentBytes >= 1024) {
      const pal = new Uint8Array(256 * 4);
      for (let i = 0; i < 255; i++) {
        const src = contentStart + i * 4;
        const dst = (i + 1) * 4;
        pal[dst + 0] = u8[src + 0];
        pal[dst + 1] = u8[src + 1];
        pal[dst + 2] = u8[src + 2];
        pal[dst + 3] = u8[src + 3];
      }
      palette = pal;
    } else if (id === "MATL" && contentBytes >= 8) {
      const matId = view.getInt32(contentStart, true);
      if (matId >= 1 && matId <= 255) {
        const { dict } = readDict(contentStart + 4, childStart);
        const mType = dict._type;
        if (mType === "_metal") {
          matByColor[matId] = MATERIAL_ID.metal;
          hasMatlMat = true;
        } else if (mType === "_glass") {
          matByColor[matId] = MATERIAL_ID.glass;
          hasMatlMat = true;
        } else if (mType === "_emit") {
          const rawE = dict._emit !== undefined ? Number(dict._emit) : 1.0;
          const e = Number.isFinite(rawE) ? Math.max(0, Math.min(1, rawE)) : 1.0;
          const q = Math.round(e * 255);
          emisByColor[matId] = q;
          if (q > 0) hasMatlEmis = true;
        }
      }
    } else if (id === "nTRN" && contentBytes >= 24) {
      const nodeId = view.getInt32(contentStart, true);
      const { dict: attrs, next: p1 } = readDict(contentStart + 4, childStart);
      if (p1 + 16 <= childStart) {
        const childId = view.getInt32(p1, true);
        const numFrames = view.getInt32(p1 + 12, true);
        let tx = 0, ty = 0, tz = 0;
        let rotByte = 0x04;
        if (numFrames > 0) {
          const { dict: f0 } = readDict(p1 + 16, childStart);
          if (f0._t) {
            const parts = f0._t.trim().split(/\s+/).map(Number);
            if (parts.length >= 3 && parts.every(Number.isFinite)) {
              tx = parts[0]; ty = parts[1]; tz = parts[2];
            }
          }
          if (f0._r !== undefined) {
            const parsed = Number(f0._r);
            if (Number.isFinite(parsed)) rotByte = parsed & 0xff;
          }
        }
        nodes.set(nodeId, { kind: "trn", childId, tx, ty, tz, rotByte, hidden: attrs._hidden === "1" });
        referencedChildren.add(childId);
      }
    } else if (id === "nGRP" && contentBytes >= 8) {
      const nodeId = view.getInt32(contentStart, true);
      const { next: p1 } = readDict(contentStart + 4, childStart);
      if (p1 + 4 <= childStart) {
        const numChildren = view.getInt32(p1, true);
        const children: number[] = [];
        for (let i = 0; i < numChildren; i++) {
          const cp = p1 + 4 + i * 4;
          if (cp + 4 > childStart) break;
          const cid = view.getInt32(cp, true);
          children.push(cid);
          referencedChildren.add(cid);
        }
        nodes.set(nodeId, { kind: "grp", children });
      }
    } else if (id === "nSHP" && contentBytes >= 8) {
      const nodeId = view.getInt32(contentStart, true);
      const { next: p1 } = readDict(contentStart + 4, childStart);
      if (p1 + 4 <= childStart) {
        const numModels = view.getInt32(p1, true);
        const modelIds: number[] = [];
        let cur = p1 + 4;
        for (let i = 0; i < numModels && cur + 4 <= childStart; i++) {
          modelIds.push(view.getInt32(cur, true));
          const { next: afterAttr } = readDict(cur + 4, childStart);
          cur = afterAttr;
        }
        nodes.set(nodeId, { kind: "shp", modelIds });
      }
    }

    let cPos = childStart;
    while (cPos < chunkEnd) {
      const next = parseChunk(cPos, chunkEnd);
      if (next <= cPos) break;
      cPos = next;
    }
    return chunkEnd;
  };

  while (offset < end) {
    const next = parseChunk(offset, end);
    if (next <= offset) break;
    offset = next;
  }

  if (models.length === 0 || models[0].sx <= 0 || models[0].sy <= 0 || models[0].sz <= 0) {
    throw new Error("Invalid .vox file: missing SIZE chunk");
  }

  let sizeX = 0, sizeY = 0, sizeZ = 0;
  let singleModel: RawVoxModel | null = null;
  let placements: VoxShapePlacement[] | null = null;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  const useSceneGraph = opts.modelIndex === undefined && nodes.size > 0;
  if (!useSceneGraph) {
    const mIdx = Math.max(0, Math.min(models.length - 1, opts.modelIndex ?? 0));
    singleModel = models[mIdx];
    sizeX = singleModel.sx;
    sizeY = singleModel.sy;
    sizeZ = singleModel.sz;
  } else {
    const collected: VoxShapePlacement[] = [];
    let hasRotation = false;
    let totalPlaced = 0;

    const visit = (
      nodeId: number,
      rot: Mat3Tuple,
      tx: number,
      ty: number,
      tz: number,
      depth: number,
    ) => {
      if (depth > 32) return;
      const node = nodes.get(nodeId);
      if (!node) return;
      if (node.kind === "trn") {
        if (node.hidden) return;
        const ntx = tx + rot[0] * node.tx + rot[1] * node.ty + rot[2] * node.tz;
        const nty = ty + rot[3] * node.tx + rot[4] * node.ty + rot[5] * node.tz;
        const ntz = tz + rot[6] * node.tx + rot[7] * node.ty + rot[8] * node.tz;
        const nrot = mulMat3(rot, decodeVoxRotMatrix(node.rotByte));
        if (node.rotByte !== 0x04) hasRotation = true;
        visit(node.childId, nrot, ntx, nty, ntz, depth + 1);
      } else if (node.kind === "grp") {
        for (const cid of node.children) visit(cid, rot, tx, ty, tz, depth + 1);
      } else if (node.kind === "shp") {
        const mid = node.modelIds[0];
        const m = mid !== undefined ? models[mid] : undefined;
        if (!m) return;
        collected.push({ modelIdx: mid, rot, tx, ty, tz });
        const cx = Math.floor(m.sx / 2);
        const cy = Math.floor(m.sy / 2);
        const cz = Math.floor(m.sz / 2);
        const base = m.xyziOffset;
        const cnt = m.xyziCount;
        for (let i = 0; i < cnt; i++) {
          const vp = base + i * 4;
          const ci = u8[vp + 3];
          if (ci === 0) continue;
          const lx = u8[vp] - cx;
          const ly = u8[vp + 1] - cy;
          const lz = u8[vp + 2] - cz;
          const wx = Math.round(tx + rot[0] * lx + rot[1] * ly + rot[2] * lz);
          const wy = Math.round(ty + rot[3] * lx + rot[4] * ly + rot[5] * lz);
          const wz = Math.round(tz + rot[6] * lx + rot[7] * ly + rot[8] * lz);
          if (wx < minX) minX = wx; if (wx > maxX) maxX = wx;
          if (wy < minY) minY = wy; if (wy > maxY) maxY = wy;
          if (wz < minZ) minZ = wz; if (wz > maxZ) maxZ = wz;
          totalPlaced++;
        }
      }
    };

    const ident: Mat3Tuple = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    const roots = Array.from(nodes.keys()).filter((id) => !referencedChildren.has(id));
    for (const rootId of roots.length > 0 ? roots : [0]) {
      visit(rootId, ident, 0, 0, 0, 0);
    }

    if (totalPlaced === 0 || (collected.length === 1 && !hasRotation)) {
      singleModel = models[collected.length === 1 ? collected[0].modelIdx : 0];
      sizeX = singleModel.sx;
      sizeY = singleModel.sy;
      sizeZ = singleModel.sz;
    } else {
      sizeX = Math.min(256, maxX - minX + 1);
      sizeY = Math.min(256, maxY - minY + 1);
      sizeZ = Math.min(128, maxZ - minZ + 1);
      placements = collected;
    }
  }

  const area = sizeX * sizeY;
  const totalVoxels = sizeZ * area;
  const rgba = new Uint8Array(totalVoxels * 4);
  const materialU8 = hasMatlMat ? new Uint8Array(totalVoxels) : undefined;
  const explicitEmissive = hasMatlEmis ? new Uint8Array(totalVoxels) : undefined;

  if (singleModel) {
    const base = singleModel.xyziOffset;
    const cnt = singleModel.xyziCount;
    for (let i = 0; i < cnt; i++) {
      const vp = base + i * 4;
      const vx = u8[vp];
      const vy = u8[vp + 1];
      const vz = u8[vp + 2];
      const ci = u8[vp + 3];
      if (vx >= sizeX || vy >= sizeY || vz >= sizeZ || ci === 0) continue;
      // MagicaVoxel is Z-up; flip Y so nose (+Y) matches sprite-stacking convention
      const idx = vz * area + (sizeY - 1 - vy) * sizeX + vx;
      const p = idx * 4;
      const cp = ci * 4;
      rgba[p + 0] = palette[cp + 0];
      rgba[p + 1] = palette[cp + 1];
      rgba[p + 2] = palette[cp + 2];
      rgba[p + 3] = palette[cp + 3] || 255;
      if (materialU8) materialU8[idx] = matByColor[ci];
      if (explicitEmissive) explicitEmissive[idx] = emisByColor[ci];
    }
  } else if (placements) {
    for (let pi = 0; pi < placements.length; pi++) {
      const pl = placements[pi];
      const m = models[pl.modelIdx];
      const rot = pl.rot;
      const tx = pl.tx;
      const ty = pl.ty;
      const tz = pl.tz;
      const cx = Math.floor(m.sx / 2);
      const cy = Math.floor(m.sy / 2);
      const cz = Math.floor(m.sz / 2);
      const base = m.xyziOffset;
      const cnt = m.xyziCount;
      for (let i = 0; i < cnt; i++) {
        const vp = base + i * 4;
        const ci = u8[vp + 3];
        if (ci === 0) continue;
        const lx = u8[vp] - cx;
        const ly = u8[vp + 1] - cy;
        const lz = u8[vp + 2] - cz;
        const vx = Math.round(tx + rot[0] * lx + rot[1] * ly + rot[2] * lz) - minX;
        const vy = Math.round(ty + rot[3] * lx + rot[4] * ly + rot[5] * lz) - minY;
        const vz = Math.round(tz + rot[6] * lx + rot[7] * ly + rot[8] * lz) - minZ;
        if (vx < 0 || vy < 0 || vz < 0 || vx >= sizeX || vy >= sizeY || vz >= sizeZ) continue;
        const idx = vz * area + (sizeY - 1 - vy) * sizeX + vx;
        const p = idx * 4;
        const cp = ci * 4;
        rgba[p + 0] = palette[cp + 0];
        rgba[p + 1] = palette[cp + 1];
        rgba[p + 2] = palette[cp + 2];
        rgba[p + 3] = palette[cp + 3] || 255;
        if (materialU8) materialU8[idx] = matByColor[ci];
        if (explicitEmissive) explicitEmissive[idx] = emisByColor[ci];
      }
    }
  }

  return createVolumeAsset({
    id: opts.id,
    name: opts.name ?? opts.id,
    w: sizeX,
    l: sizeY,
    h: sizeZ,
    rgba,
    voxelScale: opts.voxelScale ?? 1.0,
    pivot: opts.pivot,
    computeSdf: opts.computeSdf,
    skipEdgeDilation: opts.skipEdgeDilation,
    autoEmissive: opts.autoEmissive,
    explicitMaterial: materialU8,
    explicitEmissive,
    sockets: opts.sockets,
    provenance: { kind: "vox", source: opts.id },
  });
}

export interface SliceStripOptions {
  id: string;
  slices: number;
  name?: string;
  voxelScale?: number;
  pivot?: Vec3;
  computeSdf?: boolean;
  /** Skip 3-pass RGB edge dilation (defaults to true when computeSdf is false). */
  skipEdgeDilation?: boolean;
  /** Run automatic bright-voxel emissive heuristic (default true). */
  autoEmissive?: boolean;
  sockets?: Record<string, SocketDef>;
}

/** Build a VolumeAsset from raw horizontal slice-strip RGBA pixels (width = w * slices, height = l). */
export function loadSliceStripPixels(
  stripRgba: Uint8Array | Uint8ClampedArray,
  stripWidth: number,
  stripHeight: number,
  opts: SliceStripOptions,
): VolumeAsset {
  const h = opts.slices;
  if (h < 1 || stripWidth % h !== 0) {
    throw new Error(`Strip width ${stripWidth} is not evenly divisible by slices=${h}`);
  }
  const w = stripWidth / h;
  const l = stripHeight;
  const area = w * l;
  const rgba = new Uint8Array(h * area * 4);

  if ((stripRgba.byteOffset & 3) === 0 && (stripRgba.byteLength & 3) === 0) {
    const src32 = new Uint32Array(stripRgba.buffer, stripRgba.byteOffset, stripRgba.byteLength >>> 2);
    const dst32 = new Uint32Array(rgba.buffer, 0, h * area);
    for (let z = 0; z < h; z++) {
      const zBase = z * area;
      const zCol = z * w;
      for (let y = 0; y < l; y++) {
        let s = y * stripWidth + zCol;
        let d = zBase + y * w;
        const dEnd = d + w;
        while (d < dEnd) dst32[d++] = src32[s++];
      }
    }
  } else {
    const rowBytes = w * 4;
    for (let z = 0; z < h; z++) {
      const zBase = z * area;
      const zCol = z * w;
      for (let y = 0; y < l; y++) {
        let s = (y * stripWidth + zCol) * 4;
        let d = (zBase + y * w) * 4;
        const dEnd = d + rowBytes;
        while (d < dEnd) rgba[d++] = stripRgba[s++];
      }
    }
  }

  return createVolumeAsset({
    id: opts.id,
    name: opts.name ?? opts.id,
    w,
    l,
    h,
    rgba,
    voxelScale: opts.voxelScale ?? 1.0,
    pivot: opts.pivot,
    computeSdf: opts.computeSdf,
    skipEdgeDilation: opts.skipEdgeDilation,
    autoEmissive: opts.autoEmissive,
    sockets: opts.sockets,
    provenance: { kind: "slices", source: opts.id },
  });
}
