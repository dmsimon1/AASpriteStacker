/**
 * @aastack/blueprint/preview - Pure ES2022 Software PNG Encoder, Base64 Encoder,
 * Orthographic Volume Turntable Renderer, and Zero-Mixel Scale2x AssetSizeFamily.
 *
 * 100% pure zero-DOM, zero-Node-builtin ES2022 (safe under tsconfig.headless.json,
 * browsers, Node.js, Deno, Bun, and Web Workers) with zero external runtime dependencies.
 */

import { clamp } from "@aastack/core";
import type { RGB, SceneWorld, Vec3, VolumeAsset } from "@aastack/core";
import { scaleVolumeAssetScale2x } from "./canvas.js";

const BASE64_TABLE = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MAX_STORED_DEFLATE_BLOCK = 65535;
const ADLER_MOD = 65521;

let crcTable: Uint32Array | null = null;

function getCrc32Table(): Uint32Array {
  if (crcTable) return crcTable;
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? (0xedb88320 ^ (c >>> 1)) >>> 0 : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  crcTable = table;
  return table;
}

function crc32Slice(data: Uint8Array, start: number, length: number): number {
  const table = getCrc32Table();
  let c = 0xffffffff;
  const end = start + length;
  for (let i = start; i < end; i++) {
    c = table[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(data: Uint8Array): number {
  let s1 = 1;
  let s2 = 0;
  const len = data.length;
  let i = 0;
  // Process in chunks of <= 5552 bytes to avoid 32-bit overflow before modulo
  while (i < len) {
    const end = Math.min(len, i + 5552);
    for (; i < end; i++) {
      s1 += data[i];
      s2 += s1;
    }
    s1 %= ADLER_MOD;
    s2 %= ADLER_MOD;
  }
  return ((s2 << 16) | s1) >>> 0;
}

function writeUint32BE(buf: Uint8Array, offset: number, value: number): void {
  buf[offset] = (value >>> 24) & 0xff;
  buf[offset + 1] = (value >>> 16) & 0xff;
  buf[offset + 2] = (value >>> 8) & 0xff;
  buf[offset + 3] = value & 0xff;
}

function writeAscii4(buf: Uint8Array, offset: number, tag: string): void {
  buf[offset] = tag.charCodeAt(0) & 0xff;
  buf[offset + 1] = tag.charCodeAt(1) & 0xff;
  buf[offset + 2] = tag.charCodeAt(2) & 0xff;
  buf[offset + 3] = tag.charCodeAt(3) & 0xff;
}

/**
 * Pure ES2022 Base64 encoder (zero Buffer / btoa dependencies).
 */
export function encodeBase64(bytes: Uint8Array): string {
  const len = bytes.length;
  if (len === 0) return "";

  const chunks: string[] = [];
  const blockSize = 3072; // Multiple of 3 -> 4096 chars per chunk
  for (let start = 0; start < len; start += blockSize) {
    const end = Math.min(len, start + blockSize);
    let out = "";
    let i = start;
    const limit = end - ((end - start) % 3);
    for (; i < limit; i += 3) {
      const triple = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
      out +=
        BASE64_TABLE[(triple >>> 18) & 63] +
        BASE64_TABLE[(triple >>> 12) & 63] +
        BASE64_TABLE[(triple >>> 6) & 63] +
        BASE64_TABLE[triple & 63];
    }
    const rem = end - i;
    if (rem === 1) {
      const b0 = bytes[i];
      out +=
        BASE64_TABLE[(b0 >>> 2) & 63] +
        BASE64_TABLE[(b0 << 4) & 63] +
        "==";
    } else if (rem === 2) {
      const b0 = bytes[i];
      const b1 = bytes[i + 1];
      out +=
        BASE64_TABLE[(b0 >>> 2) & 63] +
        BASE64_TABLE[((b0 << 4) | (b1 >>> 4)) & 63] +
        BASE64_TABLE[(b1 << 2) & 63] +
        "=";
    }
    chunks.push(out);
  }
  return chunks.join("");
}

/**
 * Pure ES2022 RGBA8-to-PNG encoder using IEEE CRC32, Adler32, and RFC-1950 zlib
 * wrapping uncompressed RFC-1951 stored-DEFLATE blocks (<= 65535 bytes each).
 *
 * Outputs a valid 8-bit RGBA (color type 6) PNG buffer in < 5 ms for 256x256 images
 * with zero DOM or Node.js built-in dependencies.
 */
export function encodeRgbaToPng(rgba: Uint8Array, width: number, height: number): Uint8Array {
  const w = Math.floor(width);
  const h = Math.floor(height);
  if (!Number.isFinite(width) || !Number.isFinite(height) || w < 1 || h < 1 || w !== width || h !== height) {
    throw new RangeError(`Invalid PNG dimensions: ${width}x${height}`);
  }
  const rowBytes = w * 4;
  if (rgba.length < rowBytes * h) {
    throw new RangeError(
      `RGBA buffer too small for ${w}x${h}: expected at least ${rowBytes * h} bytes, got ${rgba.length}`,
    );
  }

  // Build filtered scanline stream: 1 filter byte (0 = None) + rowBytes per scanline
  const stride = rowBytes + 1;
  const rawLen = stride * h;
  const raw = new Uint8Array(rawLen);
  for (let y = 0; y < h; y++) {
    const dst = y * stride;
    raw[dst] = 0;
    const src = y * rowBytes;
    raw.set(rgba.subarray(src, src + rowBytes), dst + 1);
  }

  const checksum = adler32(raw);
  const blockCount = Math.max(1, Math.ceil(rawLen / MAX_STORED_DEFLATE_BLOCK));
  // zlib header (2) + N stored block headers (5 each) + raw payload + adler32 (4)
  const zlibLen = 2 + blockCount * 5 + rawLen + 4;

  // Total PNG: sig (8) + IHDR chunk (25) + IDAT chunk (12 + zlibLen) + IEND chunk (12)
  const totalLen = 8 + 25 + 12 + zlibLen + 12;
  const out = new Uint8Array(totalLen);

  let pos = 0;
  // 1. PNG Signature
  out.set(PNG_SIGNATURE, pos);
  pos += 8;

  // 2. IHDR chunk (13 bytes payload)
  writeUint32BE(out, pos, 13);
  pos += 4;
  const ihdrStart = pos;
  writeAscii4(out, pos, "IHDR");
  pos += 4;
  writeUint32BE(out, pos, w);
  pos += 4;
  writeUint32BE(out, pos, h);
  pos += 4;
  out[pos++] = 8; // Bit depth = 8
  out[pos++] = 6; // Color type = 6 (Truecolour with alpha)
  out[pos++] = 0; // Compression method = 0 (deflate/inflate)
  out[pos++] = 0; // Filter method = 0 (adaptive)
  out[pos++] = 0; // Interlace method = 0 (none)
  writeUint32BE(out, pos, crc32Slice(out, ihdrStart, 4 + 13));
  pos += 4;

  // 3. IDAT chunk
  writeUint32BE(out, pos, zlibLen);
  pos += 4;
  const idatStart = pos;
  writeAscii4(out, pos, "IDAT");
  pos += 4;

  // RFC-1950 zlib header: CMF=0x78 (DEFLATE, 32K window), FLG=0x01 (FCHECK passes % 31 === 0)
  out[pos++] = 0x78;
  out[pos++] = 0x01;

  // RFC-1951 stored DEFLATE blocks (<= 65535 bytes per block)
  let rawOff = 0;
  for (let b = 0; b < blockCount; b++) {
    const remaining = rawLen - rawOff;
    const len = Math.min(MAX_STORED_DEFLATE_BLOCK, remaining);
    const isFinal = b === blockCount - 1;
    out[pos++] = isFinal ? 0x01 : 0x00;
    out[pos++] = len & 0xff;
    out[pos++] = (len >>> 8) & 0xff;
    const nlen = (~len) & 0xffff;
    out[pos++] = nlen & 0xff;
    out[pos++] = (nlen >>> 8) & 0xff;
    if (len > 0) {
      out.set(raw.subarray(rawOff, rawOff + len), pos);
      pos += len;
      rawOff += len;
    }
  }

  // RFC-1950 Adler32 trailer (big-endian)
  writeUint32BE(out, pos, checksum);
  pos += 4;

  writeUint32BE(out, pos, crc32Slice(out, idatStart, 4 + zlibLen));
  pos += 4;

  // 4. IEND chunk (0 bytes payload)
  writeUint32BE(out, pos, 0);
  pos += 4;
  const iendStart = pos;
  writeAscii4(out, pos, "IEND");
  pos += 4;
  writeUint32BE(out, pos, crc32Slice(out, iendStart, 4));

  return out;
}

export interface VolumeTurntablePngOptions {
  cellSize?: number;
  anglesDeg?: [number, number, number, number];
  outline?: boolean;
  background?: RGB;
}

export interface VolumeTurntablePngResult {
  png: Uint8Array;
  rgba: Uint8Array;
  base64: string;
  width: number;
  height: number;
}

export interface VolumeOccupiedBounds {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  empty: boolean;
}

/** Computes the tight inclusive integer voxel bounds of solid voxels (alpha >= 128). */
export function computeVolumeOccupiedBounds(asset: VolumeAsset): VolumeOccupiedBounds {
  const { w, l, h, rgba } = asset;
  const area = w * l;
  let minX = w;
  let minY = l;
  let minZ = h;
  let maxX = -1;
  let maxY = -1;
  let maxZ = -1;

  for (let z = 0; z < h; z++) {
    const zBase = z * area;
    for (let y = 0; y < l; y++) {
      const rowBase = zBase + y * w;
      for (let x = 0; x < w; x++) {
        if (rgba[(rowBase + x) * 4 + 3] >= 128) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          if (z < minZ) minZ = z;
          if (z > maxZ) maxZ = z;
        }
      }
    }
  }

  if (maxX < minX) {
    return { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0, empty: true };
  }
  return { minX, minY, minZ, maxX, maxY, maxZ, empty: false };
}

export interface OrthoViewBasis {
  camDir: Vec3;
  rayDir: Vec3;
  right: Vec3;
  up: Vec3;
}

/** Computes an orthographic camera basis looking at the volume center from `(yawDeg, elevDeg)`. */
export function buildOrthoBasis(yawDeg: number, elevDeg: number): OrthoViewBasis {
  const yaw = (yawDeg * Math.PI) / 180;
  const elev = (elevDeg * Math.PI) / 180;
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  const cosE = Math.cos(elev);
  const sinE = Math.sin(elev);

  // Direction FROM center TO camera (+Y is front/nose, +Z is up)
  const camDir: Vec3 = [sinY * cosE, cosY * cosE, sinE];
  const rayDir: Vec3 = [-camDir[0], -camDir[1], -camDir[2]];
  const right: Vec3 = [-cosY, sinY, 0];
  const up: Vec3 = [-sinY * sinE, -cosY * sinE, cosE];
  return { camDir, rayDir, right, up };
}

/** Computes a uniform voxels-per-pixel scale framing `bounds` across all `anglesDeg` cleanly. */
export function computeUniformOrthoScale(
  bounds: VolumeOccupiedBounds,
  anglesDeg: readonly number[],
  elevDeg: number,
  cellSize: number,
  fillRatio = 0.84,
): number {
  if (bounds.empty) return 1;
  const ex = bounds.maxX - bounds.minX + 1;
  const ey = bounds.maxY - bounds.minY + 1;
  const ez = bounds.maxZ - bounds.minZ + 1;

  let maxSpan = 1;
  for (let i = 0; i < anglesDeg.length; i++) {
    const basis = buildOrthoBasis(anglesDeg[i], elevDeg);
    const spanU =
      Math.abs(basis.right[0]) * ex +
      Math.abs(basis.right[1]) * ey +
      Math.abs(basis.right[2]) * ez;
    const spanV =
      Math.abs(basis.up[0]) * ex +
      Math.abs(basis.up[1]) * ey +
      Math.abs(basis.up[2]) * ez;
    if (spanU > maxSpan) maxSpan = spanU;
    if (spanV > maxSpan) maxSpan = spanV;
  }

  const usablePx = Math.max(4, cellSize * fillRatio - 2);
  return maxSpan / usablePx;
}

export interface RenderVolumeOrthoCellOptions {
  asset: VolumeAsset;
  bounds: VolumeOccupiedBounds;
  dstRgba: Uint8Array;
  dstWidth: number;
  dstX: number;
  dstY: number;
  cellSize: number;
  yawDeg: number;
  elevDeg?: number;
  center: Vec3;
  voxelsPerPixel: number;
  outline?: boolean;
  celShaded?: boolean;
  background?: RGB | null;
  outlineColor?: RGB;
  depthBuf?: Float32Array;
  hitMask?: Uint8Array;
}

/**
 * Renders a crisp, depth-buffered orthographic 3D-DDA view of a `VolumeAsset` into a
 * `cellSize x cellSize` tile inside `dstRgba`, with directional sunlight, baked voxel AO,
 * emissive glow lift, depth-discontinuity rim darkening, and optional 1px silhouette outline.
 */
export function renderVolumeOrthoCell(opts: RenderVolumeOrthoCellOptions): void {
  const {
    asset,
    bounds,
    dstRgba,
    dstWidth,
    dstX,
    dstY,
    cellSize,
    yawDeg,
    center,
    voxelsPerPixel,
  } = opts;
  const elevDeg = opts.elevDeg ?? 30;
  const outline = opts.outline ?? true;
  const celShaded = opts.celShaded ?? false;
  const background = opts.background ?? null;
  const outlineCol: RGB = opts.outlineColor ?? [20, 22, 32];

  const cellPixels = cellSize * cellSize;
  const depthBuf = opts.depthBuf && opts.depthBuf.length >= cellPixels
    ? opts.depthBuf
    : new Float32Array(cellPixels);
  const hitMask = opts.hitMask && opts.hitMask.length >= cellPixels
    ? opts.hitMask
    : new Uint8Array(cellPixels);

  depthBuf.fill(1e30, 0, cellPixels);
  hitMask.fill(0, 0, cellPixels);

  if (background !== null) {
    const br = background[0];
    const bg = background[1];
    const bb = background[2];
    for (let py = 0; py < cellSize; py++) {
      const rowOff = ((dstY + py) * dstWidth + dstX) * 4;
      for (let px = 0; px < cellSize; px++) {
        const p = rowOff + px * 4;
        dstRgba[p] = br;
        dstRgba[p + 1] = bg;
        dstRgba[p + 2] = bb;
        dstRgba[p + 3] = 255;
      }
    }
  }

  if (bounds.empty) return;

  const { w, l, h, rgba, emisU8, normAo } = asset;
  const area = w * l;
  const hasNormAo = normAo.length >= w * l * h * 4;
  const hasEmis = emisU8.length >= w * l * h;

  const basis = buildOrthoBasis(yawDeg, elevDeg);
  const rdx = basis.rayDir[0];
  const rdy = basis.rayDir[1];
  const rdz = basis.rayDir[2];
  const rx = basis.right[0];
  const ry = basis.right[1];
  const rz = basis.right[2];
  const ux = basis.up[0];
  const uy = basis.up[1];
  const uz = basis.up[2];

  // View-relative upper-left-front sun direction so every angle has clear plane separation
  let lx = -0.44 * rx + 0.66 * ux + 0.61 * basis.camDir[0];
  let ly = -0.44 * ry + 0.66 * uy + 0.61 * basis.camDir[1];
  let lz = -0.44 * rz + 0.66 * uz + 0.61 * basis.camDir[2];
  const lLen = Math.hypot(lx, ly, lz);
  if (lLen > 1e-6) {
    lx /= lLen;
    ly /= lLen;
    lz /= lLen;
  }

  const bMinX = bounds.minX;
  const bMinY = bounds.minY;
  const bMinZ = bounds.minZ;
  const bMaxX = bounds.maxX;
  const bMaxY = bounds.maxY;
  const bMaxZ = bounds.maxZ;
  const boxMaxX = bMaxX + 1;
  const boxMaxY = bMaxY + 1;
  const boxMaxZ = bMaxZ + 1;

  // Project occupied box corners to tightly bound the active pixel region
  const halfCell = cellSize * 0.5;
  const invVpp = 1 / Math.max(1e-6, voxelsPerPixel);
  let minPx = cellSize - 1;
  let maxPx = 0;
  let minPy = cellSize - 1;
  let maxPy = 0;
  for (let iz = 0; iz < 2; iz++) {
    const cz = (iz === 0 ? bMinZ : boxMaxZ) - center[2];
    for (let iy = 0; iy < 2; iy++) {
      const cy = (iy === 0 ? bMinY : boxMaxY) - center[1];
      for (let ix = 0; ix < 2; ix++) {
        const cx = (ix === 0 ? bMinX : boxMaxX) - center[0];
        const pu = cx * rx + cy * ry + cz * rz;
        const pv = cx * ux + cy * uy + cz * uz;
        const px = halfCell + pu * invVpp;
        const py = halfCell - pv * invVpp;
        if (px < minPx) minPx = px;
        if (px > maxPx) maxPx = px;
        if (py < minPy) minPy = py;
        if (py > maxPy) maxPy = py;
      }
    }
  }

  const px0 = Math.max(0, Math.floor(minPx) - 1);
  const px1 = Math.min(cellSize - 1, Math.ceil(maxPx) + 1);
  const py0 = Math.max(0, Math.floor(minPy) - 1);
  const py1 = Math.min(cellSize - 1, Math.ceil(maxPy) + 1);
  if (px1 < px0 || py1 < py0) return;

  const camDist = Math.hypot(w, l, h) + 4;
  const baseOrigX = center[0] + basis.camDir[0] * camDist;
  const baseOrigY = center[1] + basis.camDir[1] * camDist;
  const baseOrigZ = center[2] + basis.camDir[2] * camDist;

  const absRdx = Math.abs(rdx);
  const absRdy = Math.abs(rdy);
  const absRdz = Math.abs(rdz);
  const invRdx = absRdx > 1e-8 ? 1 / rdx : 0;
  const invRdy = absRdy > 1e-8 ? 1 / rdy : 0;
  const invRdz = absRdz > 1e-8 ? 1 / rdz : 0;
  const stepX = rdx >= 0 ? 1 : -1;
  const stepY = rdy >= 0 ? 1 : -1;
  const stepZ = rdz >= 0 ? 1 : -1;
  const tDeltaX = absRdx > 1e-8 ? Math.abs(invRdx) : 1e30;
  const tDeltaY = absRdy > 1e-8 ? Math.abs(invRdy) : 1e30;
  const tDeltaZ = absRdz > 1e-8 ? Math.abs(invRdz) : 1e30;
  const maxSteps = (bMaxX - bMinX + 1) + (bMaxY - bMinY + 1) + (bMaxZ - bMinZ + 1) + 3;

  for (let py = py0; py <= py1; py++) {
    const vOff = (halfCell - (py + 0.5)) * voxelsPerPixel;
    const rowBaseOrigX = baseOrigX + ux * vOff;
    const rowBaseOrigY = baseOrigY + uy * vOff;
    const rowBaseOrigZ = baseOrigZ + uz * vOff;
    const cellRow = py * cellSize;
    const dstRowOff = ((dstY + py) * dstWidth + dstX) * 4;

    for (let px = px0; px <= px1; px++) {
      const uOff = ((px + 0.5) - halfCell) * voxelsPerPixel;
      const ox = rowBaseOrigX + rx * uOff;
      const oy = rowBaseOrigY + ry * uOff;
      const oz = rowBaseOrigZ + rz * uOff;

      // Ray-AABB slab intersection against occupied bounds
      let tEnter = -1e30;
      let tExit = 1e30;
      let hitNx = 0;
      let hitNy = 0;
      let hitNz = 1;

      if (absRdx <= 1e-8) {
        if (ox < bMinX || ox >= boxMaxX) continue;
      } else {
        const ta = (bMinX - ox) * invRdx;
        const tb = (boxMaxX - ox) * invRdx;
        const t0 = ta < tb ? ta : tb;
        const t1 = ta < tb ? tb : ta;
        if (t0 > tEnter) {
          tEnter = t0;
          hitNx = -stepX;
          hitNy = 0;
          hitNz = 0;
        }
        if (t1 < tExit) tExit = t1;
        if (tExit < tEnter) continue;
      }

      if (absRdy <= 1e-8) {
        if (oy < bMinY || oy >= boxMaxY) continue;
      } else {
        const ta = (bMinY - oy) * invRdy;
        const tb = (boxMaxY - oy) * invRdy;
        const t0 = ta < tb ? ta : tb;
        const t1 = ta < tb ? tb : ta;
        if (t0 > tEnter) {
          tEnter = t0;
          hitNx = 0;
          hitNy = -stepY;
          hitNz = 0;
        }
        if (t1 < tExit) tExit = t1;
        if (tExit < tEnter) continue;
      }

      if (absRdz <= 1e-8) {
        if (oz < bMinZ || oz >= boxMaxZ) continue;
      } else {
        const ta = (bMinZ - oz) * invRdz;
        const tb = (boxMaxZ - oz) * invRdz;
        const t0 = ta < tb ? ta : tb;
        const t1 = ta < tb ? tb : ta;
        if (t0 > tEnter) {
          tEnter = t0;
          hitNx = 0;
          hitNy = 0;
          hitNz = -stepZ;
        }
        if (t1 < tExit) tExit = t1;
        if (tExit < tEnter) continue;
      }

      // Initialize Amanatides & Woo 3D DDA just inside entry point
      const tStart = tEnter + 1e-4 <= tExit ? tEnter + 1e-4 : 0.5 * (tEnter + tExit);
      const sx = ox + rdx * tStart;
      const sy = oy + rdy * tStart;
      const sz = oz + rdz * tStart;

      let vx = Math.floor(sx);
      let vy = Math.floor(sy);
      let vz = Math.floor(sz);
      if (vx < bMinX) vx = bMinX;
      else if (vx > bMaxX) vx = bMaxX;
      if (vy < bMinY) vy = bMinY;
      else if (vy > bMaxY) vy = bMaxY;
      if (vz < bMinZ) vz = bMinZ;
      else if (vz > bMaxZ) vz = bMaxZ;

      let tMaxX = absRdx > 1e-8 ? tStart + ((stepX > 0 ? vx + 1 : vx) - sx) * invRdx : 1e30;
      let tMaxY = absRdy > 1e-8 ? tStart + ((stepY > 0 ? vy + 1 : vy) - sy) * invRdy : 1e30;
      let tMaxZ = absRdz > 1e-8 ? tStart + ((stepZ > 0 ? vz + 1 : vz) - sz) * invRdz : 1e30;

      let tCur = tEnter;
      let hitIdx = -1;

      for (let s = 0; s < maxSteps; s++) {
        const idx = vz * area + vy * w + vx;
        if (rgba[idx * 4 + 3] >= 128) {
          hitIdx = idx;
          break;
        }
        if (tMaxX <= tMaxY && tMaxX <= tMaxZ) {
          tCur = tMaxX;
          vx += stepX;
          tMaxX += tDeltaX;
          hitNx = -stepX;
          hitNy = 0;
          hitNz = 0;
          if (vx < bMinX || vx > bMaxX) break;
        } else if (tMaxY <= tMaxZ) {
          tCur = tMaxY;
          vy += stepY;
          tMaxY += tDeltaY;
          hitNx = 0;
          hitNy = -stepY;
          hitNz = 0;
          if (vy < bMinY || vy > bMaxY) break;
        } else {
          tCur = tMaxZ;
          vz += stepZ;
          tMaxZ += tDeltaZ;
          hitNx = 0;
          hitNy = 0;
          hitNz = -stepZ;
          if (vz < bMinZ || vz > bMaxZ) break;
        }
      }

      if (hitIdx < 0) continue;

      const vp = hitIdx * 4;
      const ar = rgba[vp];
      const ag = rgba[vp + 1];
      const ab = rgba[vp + 2];
      const em = hasEmis ? emisU8[hitIdx] / 255 : 0;

      let bnx = hitNx;
      let bny = hitNy;
      let bnz = hitNz;
      let ao = 1.0;

      if (hasNormAo) {
        const snx = normAo[vp] / 127.5 - 1;
        const sny = normAo[vp + 1] / 127.5 - 1;
        const snz = normAo[vp + 2] / 127.5 - 1;
        bnx = hitNx * 0.78 + snx * 0.22;
        bny = hitNy * 0.78 + sny * 0.22;
        bnz = hitNz * 0.78 + snz * 0.22;
        const nLen = Math.hypot(bnx, bny, bnz);
        if (nLen > 1e-5) {
          bnx /= nLen;
          bny /= nLen;
          bnz /= nLen;
        }
        ao = normAo[vp + 3] / 255;
      }

      const rawDot = Math.max(0, bnx * lx + bny * ly + bnz * lz);
      // Optional crisp cel-shading ramp for 8-dir sprite readability
      let sun = rawDot;
      if (celShaded) {
        if (rawDot > 0.62) sun = 0.94;
        else if (rawDot > 0.28) sun = 0.56;
        else sun = 0.16;
      }

      const sky = 0.5 + 0.5 * bnz;
      const aoAmb = 0.56 + 0.44 * ao;
      const aoSun = 0.74 + 0.26 * ao;
      const shadeR = (0.34 + 0.14 * sky) * aoAmb + 0.64 * sun * aoSun;
      const shadeG = (0.36 + 0.14 * sky) * aoAmb + 0.62 * sun * aoSun;
      const shadeB = (0.42 + 0.16 * sky) * aoAmb + 0.55 * sun * aoSun;

      let fr = ar * shadeR;
      let fg = ag * shadeG;
      let fb = ab * shadeB;

      if (em > 0) {
        const glowR = Math.min(255, ar * 1.18 + 26);
        const glowG = Math.min(255, ag * 1.18 + 26);
        const glowB = Math.min(255, ab * 1.18 + 26);
        fr += (glowR - fr) * em;
        fg += (glowG - fg) * em;
        fb += (glowB - fb) * em;
      }

      const cellIdx = cellRow + px;
      depthBuf[cellIdx] = tCur;
      hitMask[cellIdx] = 1;

      const dp = dstRowOff + px * 4;
      dstRgba[dp] = clamp(Math.round(fr), 0, 255);
      dstRgba[dp + 1] = clamp(Math.round(fg), 0, 255);
      dstRgba[dp + 2] = clamp(Math.round(fb), 0, 255);
      dstRgba[dp + 3] = 255;
    }
  }

  // Post-pass: depth-gradient rim darken on overlapping silhouettes + 1px outer silhouette outline
  const postX0 = Math.max(0, px0 - 1);
  const postX1 = Math.min(cellSize - 1, px1 + 1);
  const postY0 = Math.max(0, py0 - 1);
  const postY1 = Math.min(cellSize - 1, py1 + 1);
  const creaseThreshold = Math.max(1.4, voxelsPerPixel * 3.5);

  for (let py = postY0; py <= postY1; py++) {
    const cellRow = py * cellSize;
    const dstRowOff = ((dstY + py) * dstWidth + dstX) * 4;
    for (let px = postX0; px <= postX1; px++) {
      const idx = cellRow + px;
      const dp = dstRowOff + px * 4;
      if (hitMask[idx] === 1) {
        const d = depthBuf[idx];
        let crease = false;
        if (px > 0 && hitMask[idx - 1] === 1 && depthBuf[idx - 1] - d > creaseThreshold) crease = true;
        else if (px + 1 < cellSize && hitMask[idx + 1] === 1 && depthBuf[idx + 1] - d > creaseThreshold) crease = true;
        else if (py > 0 && hitMask[idx - cellSize] === 1 && depthBuf[idx - cellSize] - d > creaseThreshold) crease = true;
        else if (py + 1 < cellSize && hitMask[idx + cellSize] === 1 && depthBuf[idx + cellSize] - d > creaseThreshold) crease = true;
        if (crease) {
          dstRgba[dp] = Math.round(dstRgba[dp] * 0.84);
          dstRgba[dp + 1] = Math.round(dstRgba[dp + 1] * 0.84);
          dstRgba[dp + 2] = Math.round(dstRgba[dp + 2] * 0.84);
        }
      } else if (outline) {
        const adj =
          (px > 0 && hitMask[idx - 1] === 1) ||
          (px + 1 < cellSize && hitMask[idx + 1] === 1) ||
          (py > 0 && hitMask[idx - cellSize] === 1) ||
          (py + 1 < cellSize && hitMask[idx + cellSize] === 1);
        if (adj) {
          dstRgba[dp] = outlineCol[0];
          dstRgba[dp + 1] = outlineCol[1];
          dstRgba[dp + 2] = outlineCol[2];
          dstRgba[dp + 3] = 255;
        }
      }
    }
  }
}

/**
 * Renders a crisp 2x2 orthographic turntable contact sheet (default 256x256, 4 views at
 * [35, 125, 215, 305] deg, 30-deg isometric elevation) directly in pure ES2022 with zero
 * browser or DOM dependencies, returning PNG bytes, raw RGBA pixels, and Base64 string.
 */
export function renderVolumeTurntablePng(
  asset: VolumeAsset,
  opts: VolumeTurntablePngOptions = {},
): VolumeTurntablePngResult {
  const cellSize = Math.max(16, Math.round(opts.cellSize ?? 128));
  const anglesDeg: [number, number, number, number] = opts.anglesDeg ?? [35, 125, 215, 305];
  const outline = opts.outline ?? true;
  const background: RGB = opts.background ?? [26, 30, 40];
  const elevDeg = 30;

  const width = cellSize * 2;
  const height = cellSize * 2;
  const rgba = new Uint8Array(width * height * 4);

  const bounds = computeVolumeOccupiedBounds(asset);
  const center: Vec3 = bounds.empty
    ? [asset.w * 0.5, asset.l * 0.5, asset.h * 0.5]
    : [
        0.5 * (bounds.minX + bounds.maxX + 1),
        0.5 * (bounds.minY + bounds.maxY + 1),
        0.5 * (bounds.minZ + bounds.maxZ + 1),
      ];
  const voxelsPerPixel = computeUniformOrthoScale(bounds, anglesDeg, elevDeg, cellSize, 0.84);

  const depthBuf = new Float32Array(cellSize * cellSize);
  const hitMask = new Uint8Array(cellSize * cellSize);

  const quadrants: ReadonlyArray<[number, number, number]> = [
    [0, 0, anglesDeg[0]],
    [cellSize, 0, anglesDeg[1]],
    [0, cellSize, anglesDeg[2]],
    [cellSize, cellSize, anglesDeg[3]],
  ];

  for (let q = 0; q < 4; q++) {
    const [dx, dy, yawDeg] = quadrants[q];
    renderVolumeOrthoCell({
      asset,
      bounds,
      dstRgba: rgba,
      dstWidth: width,
      dstX: dx,
      dstY: dy,
      cellSize,
      yawDeg,
      elevDeg,
      center,
      voxelsPerPixel,
      outline,
      celShaded: false,
      background,
      depthBuf,
      hitMask,
    });
  }

  // Subtle 1px divider crosshair between quadrants
  const divR = Math.max(0, Math.round(background[0] * 0.65));
  const divG = Math.max(0, Math.round(background[1] * 0.65));
  const divB = Math.max(0, Math.round(background[2] * 0.65));
  for (let y = 0; y < height; y++) {
    const p = (y * width + cellSize) * 4;
    rgba[p] = divR;
    rgba[p + 1] = divG;
    rgba[p + 2] = divB;
    rgba[p + 3] = 255;
  }
  const midRow = cellSize * width * 4;
  for (let x = 0; x < width; x++) {
    const p = midRow + x * 4;
    rgba[p] = divR;
    rgba[p + 1] = divG;
    rgba[p + 2] = divB;
    rgba[p + 3] = 255;
  }

  const png = encodeRgbaToPng(rgba, width, height);
  const base64 = encodeBase64(png);
  return { png, rgba, base64, width, height };
}

export interface AssetSizeFamily {
  baseId: string;
  scales: number[];
  assetIds: string[];
  assets: VolumeAsset[];
  pickId(scale: number): string;
}

/**
 * Generates zero-mixel EPX/Scale2x size variants of `baseAsset` (preserving `voxelScale`
 * identically across every scale), registers `baseAsset` (scale 1) and all variants on `world`
 * with deterministic IDs (`${baseAsset.id}_s${Math.round(s * 100)}`), and returns an
 * `AssetSizeFamily` helper with `pickId(scale)` returning the nearest registered variant ID.
 */
export function registerSizedAssetVariants(
  world: SceneWorld,
  baseAsset: VolumeAsset,
  scales: readonly number[],
): AssetSizeFamily {
  const uniqueByPct = new Map<number, number>();
  uniqueByPct.set(100, 1);

  for (let i = 0; i < scales.length; i++) {
    const s = scales[i];
    if (!Number.isFinite(s) || s <= 0) continue;
    const pct = Math.max(1, Math.round(s * 100));
    if (pct === 100) {
      uniqueByPct.set(100, 1);
    } else if (!uniqueByPct.has(pct)) {
      uniqueByPct.set(pct, s);
    }
  }

  const sortedEntries = Array.from(uniqueByPct.entries()).sort((a, b) => a[0] - b[0]);
  const outScales: number[] = [];
  const assetIds: string[] = [];
  const assets: VolumeAsset[] = [];

  for (let i = 0; i < sortedEntries.length; i++) {
    const [pct, scaleVal] = sortedEntries[i];
    if (pct === 100) {
      world.registerAsset(baseAsset);
      outScales.push(1);
      assetIds.push(baseAsset.id);
      assets.push(baseAsset);
    } else {
      const variantId = `${baseAsset.id}_s${pct}`;
      const variant = scaleVolumeAssetScale2x(baseAsset, scaleVal, { id: variantId });
      world.registerAsset(variant);
      outScales.push(scaleVal);
      assetIds.push(variantId);
      assets.push(variant);
    }
  }

  return {
    baseId: baseAsset.id,
    scales: outScales,
    assetIds,
    assets,
    pickId(scale: number): string {
      if (!Number.isFinite(scale) || outScales.length === 0) {
        return baseAsset.id;
      }
      let bestIdx = 0;
      let bestDist = Math.abs(outScales[0] - scale);
      for (let i = 1; i < outScales.length; i++) {
        const d = Math.abs(outScales[i] - scale);
        if (d < bestDist - 1e-9) {
          bestDist = d;
          bestIdx = i;
        }
      }
      return assetIds[bestIdx];
    },
  };
}
