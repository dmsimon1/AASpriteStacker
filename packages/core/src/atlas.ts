/**
 * Pure ES2022, zero-DOM 3D Volume Atlas packer, WebGL2-conformant 3D occupancy mipmap
 * builder (mip 1 & mip 2 for hierarchical empty-space DDA skipping), and 7-bit alpha-AO packer.
 */

import { clamp } from "./math.js";
import type { Vec3, VolumeAsset } from "./types.js";
import { hashBytesFNV1a } from "./volume.js";

export interface PackVolumeAtlasOptions {
  /** Backing atlas VolumeAsset ID (default `"volume-atlas"`). */
  id?: string;
  /** Maximum atlas dimension along X, Y, or Z in voxels (default 256). */
  maxDim?: number;
  /** Empty voxel gutter between packed tiles to prevent filtering bleed (default 1). */
  gutter?: number;
}

export interface VolumeAtlasSlot {
  assetId: string;
  origin: Vec3;
  size: Vec3;
}

export interface VolumeAtlas {
  atlasAsset: VolumeAsset;
  views: VolumeAsset[];
  slots: Record<string, VolumeAtlasSlot>;
}

export interface OccupancyMips3D {
  mip1: Uint8Array;
  mip1Dims: [number, number, number];
  mip2: Uint8Array;
  mip2Dims: [number, number, number];
}

function hashStringFNV1a(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i) & 0xff;
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/**
 * Packs multiple `VolumeAsset`s onto a 3D tile grid inside a single `VolumeAsset` backing texture.
 * Copies `rgba`, `emisU8`, `materialU8`, `normAo`, `uvPhaseU8`, and optional `sdfF32`/`sdfU8`.
 * Each returned view preserves its original `id`, `w`, `l`, `h`, `pivot`, `voxelScale`, and `sockets`,
 * and carries `atlasId`, `atlasOrigin`, and `atlasSize` metadata for batched GPU rendering.
 */
export function packVolumeAtlas(
  assets: readonly VolumeAsset[],
  opts?: PackVolumeAtlasOptions,
): VolumeAtlas {
  const atlasId = opts?.id ?? "volume-atlas";
  const maxDim = Math.max(1, Math.floor(opts?.maxDim ?? 256));
  const gutter = Math.max(0, Math.floor(opts?.gutter ?? 1));

  if (assets.length === 0) {
    const emptyAsset: VolumeAsset = {
      id: atlasId,
      name: atlasId,
      hash: `atlas-empty-${hashStringFNV1a(atlasId)}`,
      w: 1,
      l: 1,
      h: 1,
      voxelScale: 1,
      pivot: [0.5, 0.5, 0.5],
      sdfRange: 6,
      rgba: new Uint8Array(4),
      sdfF32: new Float32Array(0),
      sdfU8: new Uint8Array(0),
      normAo: new Uint8Array(0),
      emisU8: new Uint8Array(1),
      sockets: {},
      provenance: { kind: "slices", source: "volume-atlas" },
    };
    return { atlasAsset: emptyAsset, views: [], slots: {} };
  }

  // Sort indices by (h, l, w) descending for tight 3D shelf packing while preserving caller order in `views`
  const order = assets.map((_, i) => i);
  order.sort((ia, ib) => {
    const a = assets[ia];
    const b = assets[ib];
    if (b.h !== a.h) return b.h - a.h;
    if (b.l !== a.l) return b.l - a.l;
    if (b.w !== a.w) return b.w - a.w;
    return ia - ib;
  });

  const placements: Array<{ ox: number; oy: number; oz: number }> = new Array(assets.length);
  let curX = 0;
  let curY = 0;
  let curZ = 0;
  let rowL = 0;
  let layerH = 0;
  let usedW = 0;
  let usedL = 0;
  let usedH = 0;

  for (let k = 0; k < order.length; k++) {
    const idx = order[k];
    const a = assets[idx];
    if (a.w <= 0 || a.l <= 0 || a.h <= 0) {
      throw new Error(`packVolumeAtlas: asset "${a.id}" has invalid dimensions (${a.w}x${a.l}x${a.h}).`);
    }
    if (a.w > maxDim || a.l > maxDim || a.h > maxDim) {
      throw new Error(
        `packVolumeAtlas: asset "${a.id}" (${a.w}x${a.l}x${a.h}) exceeds maxDim=${maxDim}.`,
      );
    }

    if (curX > 0 && curX + gutter + a.w > maxDim) {
      curX = 0;
      curY += rowL + gutter;
      rowL = 0;
    }
    if (curY > 0 && curY + a.l > maxDim) {
      curX = 0;
      curY = 0;
      rowL = 0;
      curZ += layerH + gutter;
      layerH = 0;
    }
    if (curZ + a.h > maxDim) {
      throw new Error(
        `packVolumeAtlas: assets do not fit within ${maxDim}x${maxDim}x${maxDim} atlas budget (failed at "${a.id}").`,
      );
    }

    const ox = curX > 0 ? curX + gutter : 0;
    const oy = curY;
    const oz = curZ;
    placements[idx] = { ox, oy, oz };

    curX = ox + a.w;
    if (a.l > rowL) rowL = a.l;
    if (a.h > layerH) layerH = a.h;
    if (curX > usedW) usedW = curX;
    if (oy + a.l > usedL) usedL = oy + a.l;
    if (oz + a.h > usedH) usedH = oz + a.h;
  }

  const atlasW = usedW;
  const atlasL = usedL;
  const atlasH = usedH;
  const atlasArea = atlasW * atlasL;
  const atlasTotal = atlasArea * atlasH;

  let hasNormAo = false;
  let hasMaterial = false;
  let hasUvPhase = false;
  let hasSdfF32 = false;
  let hasSdfU8 = false;
  let hasExactSdf = false;
  let allAoInAlpha = true;
  let atlasSdfRange = 6.0;
  let maxSdfSeen = false;

  for (let i = 0; i < assets.length; i++) {
    const a = assets[i];
    const vox = a.w * a.l * a.h;
    if (a.normAo.length >= vox * 4) hasNormAo = true;
    if (a.materialU8 && a.materialU8.length >= vox) hasMaterial = true;
    if (a.uvPhaseU8 && a.uvPhaseU8.length >= vox * 4) hasUvPhase = true;
    if (a.sdfF32.length >= vox) hasSdfF32 = true;
    if (a.sdfU8.length >= vox) hasSdfU8 = true;
    if (a.hasExactSdf) hasExactSdf = true;
    if (!a.aoInAlpha) allAoInAlpha = false;
    if (a.sdfRange > 0 && (!maxSdfSeen || a.sdfRange > atlasSdfRange)) {
      atlasSdfRange = a.sdfRange;
      maxSdfSeen = true;
    }
  }

  const atlasRgba = new Uint8Array(atlasTotal * 4);
  const atlasEmis = new Uint8Array(atlasTotal);
  const atlasMat = hasMaterial ? new Uint8Array(atlasTotal) : undefined;
  const atlasNormAo = hasNormAo ? new Uint8Array(atlasTotal * 4) : new Uint8Array(0);
  if (hasNormAo) {
    for (let i = 0; i < atlasTotal; i++) {
      const p = i * 4;
      atlasNormAo[p] = 128;
      atlasNormAo[p + 1] = 128;
      atlasNormAo[p + 2] = 255;
      atlasNormAo[p + 3] = 255;
    }
  }
  const atlasUv = hasUvPhase ? new Uint8Array(atlasTotal * 4).fill(128) : undefined;
  const atlasSdfF32 = hasSdfF32 ? new Float32Array(atlasTotal).fill(atlasSdfRange) : new Float32Array(0);
  const atlasSdfU8 = hasSdfU8 || hasSdfF32 ? new Uint8Array(atlasTotal).fill(255) : new Uint8Array(0);
  const invAtlasSdfRange = 1.0 / Math.max(atlasSdfRange, 1e-4);

  const slots: Record<string, VolumeAtlasSlot> = {};
  const views: VolumeAsset[] = new Array(assets.length);
  const hashParts: string[] = [`${atlasW}x${atlasL}x${atlasH}`];

  for (let i = 0; i < assets.length; i++) {
    const a = assets[i];
    const { ox, oy, oz } = placements[i];
    const w = a.w;
    const l = a.l;
    const h = a.h;
    const area = w * l;
    const vox = area * h;

    const copyRgba = a.rgba.length >= vox * 4;
    const copyEmis = a.emisU8.length >= vox;
    const copyMat = Boolean(atlasMat && a.materialU8 && a.materialU8.length >= vox);
    const copyNorm = hasNormAo && a.normAo.length >= vox * 4;
    const copyUv = Boolean(atlasUv && a.uvPhaseU8 && a.uvPhaseU8.length >= vox * 4);
    const copySdfF32 = hasSdfF32 && a.sdfF32.length >= vox;
    const copySdfU8 = atlasSdfU8.length > 0 && a.sdfU8.length >= vox;
    const sameSdfRange = Math.abs(a.sdfRange - atlasSdfRange) < 1e-5;

    for (let z = 0; z < h; z++) {
      const srcZ = z * area;
      const dstZ = (oz + z) * atlasArea;
      for (let y = 0; y < l; y++) {
        const srcRow = srcZ + y * w;
        const dstRow = dstZ + (oy + y) * atlasW + ox;
        if (copyRgba) {
          atlasRgba.set(a.rgba.subarray(srcRow * 4, (srcRow + w) * 4), dstRow * 4);
        }
        if (copyEmis) {
          atlasEmis.set(a.emisU8.subarray(srcRow, srcRow + w), dstRow);
        }
        if (copyMat) {
          atlasMat!.set(a.materialU8!.subarray(srcRow, srcRow + w), dstRow);
        }
        if (copyNorm) {
          atlasNormAo.set(a.normAo.subarray(srcRow * 4, (srcRow + w) * 4), dstRow * 4);
        }
        if (copyUv) {
          atlasUv!.set(a.uvPhaseU8!.subarray(srcRow * 4, (srcRow + w) * 4), dstRow * 4);
        }
        if (copySdfF32) {
          atlasSdfF32.set(a.sdfF32.subarray(srcRow, srcRow + w), dstRow);
          if (atlasSdfU8.length > 0) {
            for (let x = 0; x < w; x++) {
              const dNorm = clamp(a.sdfF32[srcRow + x] * invAtlasSdfRange, -1.0, 1.0);
              atlasSdfU8[dstRow + x] = (dNorm * 127.0 + 128.5) | 0;
            }
          }
        } else if (copySdfU8) {
          if (sameSdfRange) {
            atlasSdfU8.set(a.sdfU8.subarray(srcRow, srcRow + w), dstRow);
          } else {
            const scale = a.sdfRange * invAtlasSdfRange;
            for (let x = 0; x < w; x++) {
              const dNorm = clamp(((a.sdfU8[srcRow + x] - 128.0) / 127.0) * scale, -1.0, 1.0);
              atlasSdfU8[dstRow + x] = (dNorm * 127.0 + 128.5) | 0;
            }
          }
        }
      }
    }

    const origin: Vec3 = [ox, oy, oz];
    slots[a.id] = {
      assetId: a.id,
      origin,
      size: [w, l, h],
    };
    views[i] = {
      ...a,
      pivot: [a.pivot[0], a.pivot[1], a.pivot[2]],
      atlasId,
      atlasOrigin: [ox, oy, oz],
      atlasSize: [atlasW, atlasL, atlasH],
    };
    hashParts.push(`${a.id}:${a.hash}@${ox},${oy},${oz}`);
  }

  const atlasHash = `${hashBytesFNV1a(atlasRgba)}-${hashStringFNV1a(hashParts.join("|"))}`;
  const atlasAsset: VolumeAsset = {
    id: atlasId,
    name: atlasId,
    hash: atlasHash,
    w: atlasW,
    l: atlasL,
    h: atlasH,
    voxelScale: assets[0].voxelScale,
    pivot: [atlasW * 0.5, atlasL * 0.5, atlasH * 0.5],
    sdfRange: atlasSdfRange,
    rgba: atlasRgba,
    sdfF32: atlasSdfF32,
    sdfU8: atlasSdfU8,
    normAo: atlasNormAo,
    emisU8: atlasEmis,
    materialU8: atlasMat,
    uvPhaseU8: atlasUv,
    hasExactSdf: hasExactSdf && hasSdfF32,
    aoInAlpha: allAoInAlpha || undefined,
    sockets: {},
    provenance: { kind: "slices", source: "volume-atlas" },
  };

  return { atlasAsset, views, slots };
}

function buildOccupancyLevel(
  rgba: Uint8Array,
  w: number,
  l: number,
  h: number,
  shift: 1 | 2,
): { data: Uint8Array; dims: [number, number, number] } {
  const mw = Math.max(1, w >> shift);
  const ml = Math.max(1, l >> shift);
  const mh = Math.max(1, h >> shift);
  const out = new Uint8Array(mw * ml * mh * 4);
  const srcArea = w * l;
  if (rgba.length < srcArea * h * 4 || w <= 0 || l <= 0 || h <= 0) {
    return { data: out, dims: [mw, ml, mh] };
  }

  const step = 1 << shift;
  const dstArea = mw * ml;

  for (let mz = 0; mz < mh; mz++) {
    const z0 = mz * step;
    const z1 = mz === mh - 1 ? h : Math.min(h, z0 + step);
    const dstZ = mz * dstArea;
    for (let my = 0; my < ml; my++) {
      const y0 = my * step;
      const y1 = my === ml - 1 ? l : Math.min(l, y0 + step);
      const dstRow = dstZ + my * mw;
      for (let mx = 0; mx < mw; mx++) {
        const x0 = mx * step;
        const x1 = mx === mw - 1 ? w : Math.min(w, x0 + step);

        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let solidCount = 0;

        for (let z = z0; z < z1; z++) {
          const zBase = z * srcArea;
          for (let y = y0; y < y1; y++) {
            const rowBase = zBase + y * w;
            for (let x = x0; x < x1; x++) {
              const p = (rowBase + x) * 4;
              if (rgba[p + 3] >= 128) {
                rSum += rgba[p];
                gSum += rgba[p + 1];
                bSum += rgba[p + 2];
                solidCount++;
              }
            }
          }
        }

        if (solidCount > 0) {
          const dp = (dstRow + mx) * 4;
          out[dp] = Math.round(rSum / solidCount);
          out[dp + 1] = Math.round(gSum / solidCount);
          out[dp + 2] = Math.round(bSum / solidCount);
          out[dp + 3] = 255;
        }
      }
    }
  }

  return { data: out, dims: [mw, ml, mh] };
}

/**
 * Builds WebGL2-conformant 3D max-alpha occupancy mipmap levels 1 and 2 from an RGBA8 volume.
 * Any 2x2x2 (mip1) or 4x4x4 (mip2) block containing at least one solid voxel (`a >= 128`) gets `a = 255`
 * and average RGB of its solid voxels (else `a = 0`). Odd trailing edges are conservatively folded into
 * the last block along each axis so hierarchical DDA skipping (`texelFetch(uAlbedoTex, cell >> 2, 2)`)
 * never misses boundary voxels.
 */
export function buildOccupancyMips3D(
  rgba: Uint8Array,
  w: number,
  l: number,
  h: number,
): OccupancyMips3D {
  const m1 = buildOccupancyLevel(rgba, w, l, h, 1);
  const m2 = buildOccupancyLevel(rgba, w, l, h, 2);
  return {
    mip1: m1.data,
    mip1Dims: m1.dims,
    mip2: m2.data,
    mip2Dims: m2.dims,
  };
}

/**
 * For crisp `voxel-dda` assets (`normalSmoothness === 0`), encodes 7-bit baked AO from `normAo`
 * directly into `rgba[a]` (`128..255` = solid + AO, `0` = empty) and marks `asset.aoInAlpha = true`.
 * Preserves the universal `alpha >= 128` (`>= 0.5`) solidity test across CPU raycasts, occupancy mips,
 * and GPU shaders while eliminating the need to bind a separate `uNormalTex` 3D texture.
 */
export function packAoIntoAlpha(asset: VolumeAsset): VolumeAsset {
  if (asset.aoInAlpha) return asset;
  const total = asset.w * asset.l * asset.h;
  const rgba = asset.rgba;
  if (rgba.length < total * 4) return asset;
  const normAo = asset.normAo;
  const hasNormAo = normAo.length >= total * 4;

  for (let i = 0; i < total; i++) {
    const p = i * 4;
    if (rgba[p + 3] >= 128) {
      const aoByte = hasNormAo ? normAo[p + 3] : 255;
      rgba[p + 3] = 128 + Math.round((aoByte * 127) / 255);
    } else {
      rgba[p + 3] = 0;
    }
  }

  asset.aoInAlpha = true;
  if (!asset.hash.endsWith("-aoa")) {
    asset.hash = `${asset.hash}-aoa`;
  }
  return asset;
}
