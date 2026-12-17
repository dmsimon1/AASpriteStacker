/**
 * Pure ES2022, zero-DOM spatial acceleration grids for @aastack/core & @aastack/core/sim:
 *  - StaticPointGridXZ: 2-pass counting-sort CSR point grid for O(visible) static entity culling
 *  - CsrAabbGridXZ: Multi-cell CSR AABB grid with O(1) generation-stamped deduplication and 2D DDA ray/segment walk
 */

import type { EntityState } from "./types.js";

const MAX_GRID_AXIS = 1024;
const MAX_GRID_CELLS = 1_048_576;

function clampInt(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Compressed Sparse Row (CSR) 2D XZ point grid for static unparented entities (`ent.static === true && !ent.parentId`).
 * Built via 2-pass counting sort with adaptive cell doubling; queries extract contiguous row slices with zero allocations.
 */
export class StaticPointGridXZ {
  public minX = 0;
  public minZ = 0;
  public minY = 0;
  public maxY = 0;
  public cellSize = 8;
  public invCell = 0.125;
  public cols = 0;
  public rows = 0;
  public start = new Uint32Array(0);
  public items = new Uint32Array(0);
  public movers = new Uint32Array(0);
  public moverCount = 0;
  public maxBoundR = 0;
  public revision = -1;

  private cursor = new Uint32Array(0);

  /**
   * Rebuild the CSR grid over all `entities`.
   * Entities with `ent.static === true && !ent.parentId` are indexed into cells; all other entities go into `movers`.
   */
  rebuild(
    entities: readonly EntityState[],
    getBoundR: (ent: EntityState) => number,
    cellSize = 8,
  ): void {
    const n = entities.length;
    let staticCount = 0;
    let moverCount = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    let maxBoundR = 0;

    for (let i = 0; i < n; i++) {
      const ent = entities[i];
      if (ent.static === true && !ent.parentId) {
        staticCount++;
        const x = ent.pos[0];
        const y = ent.pos[1];
        const z = ent.pos[2];
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
        const r = getBoundR(ent);
        if (r > maxBoundR) maxBoundR = r;
      } else {
        moverCount++;
      }
    }

    if (this.movers.length < moverCount) {
      let cap = Math.max(16, this.movers.length);
      while (cap < moverCount) cap *= 2;
      this.movers = new Uint32Array(cap);
    }
    this.moverCount = moverCount;

    if (staticCount === 0) {
      for (let i = 0; i < n; i++) this.movers[i] = i;
      this.minX = 0;
      this.minZ = 0;
      this.minY = 0;
      this.maxY = 0;
      this.cellSize = Math.max(1e-3, cellSize);
      this.invCell = 1 / this.cellSize;
      this.cols = 0;
      this.rows = 0;
      this.maxBoundR = 0;
      if (this.start.length !== 0) this.start = new Uint32Array(0);
      if (this.items.length !== 0) this.items = new Uint32Array(0);
      return;
    }

    let cs = Math.max(1e-3, cellSize);
    const spanX = Math.max(0, maxX - minX);
    const spanZ = Math.max(0, maxZ - minZ);
    let cols = Math.max(1, Math.floor(spanX / cs) + 1);
    let rows = Math.max(1, Math.floor(spanZ / cs) + 1);
    while ((cols > MAX_GRID_AXIS || rows > MAX_GRID_AXIS || cols * rows > MAX_GRID_CELLS) && cs < 1e12) {
      cs *= 2;
      cols = Math.max(1, Math.floor(spanX / cs) + 1);
      rows = Math.max(1, Math.floor(spanZ / cs) + 1);
    }
    cols = clampInt(cols, 1, MAX_GRID_AXIS);
    rows = clampInt(rows, 1, MAX_GRID_AXIS);

    const invCell = 1 / cs;
    const numCells = cols * rows;
    const colsM1 = cols - 1;
    const rowsM1 = rows - 1;

    if (this.start.length !== numCells + 1) {
      this.start = new Uint32Array(numCells + 1);
    } else {
      this.start.fill(0);
    }
    if (this.items.length !== staticCount) {
      this.items = new Uint32Array(staticCount);
    }
    if (this.cursor.length < numCells) {
      this.cursor = new Uint32Array(numCells);
    }

    const start = this.start;
    const items = this.items;
    const movers = this.movers;
    const cursor = this.cursor;

    // Pass 1: count static items per cell and populate movers
    let mOut = 0;
    for (let i = 0; i < n; i++) {
      const ent = entities[i];
      if (ent.static === true && !ent.parentId) {
        const c = clampInt(Math.floor((ent.pos[0] - minX) * invCell), 0, colsM1);
        const r = clampInt(Math.floor((ent.pos[2] - minZ) * invCell), 0, rowsM1);
        start[r * cols + c + 1]++;
      } else {
        movers[mOut++] = i;
      }
    }

    // Prefix sum into CSR start offsets
    for (let k = 1; k <= numCells; k++) {
      start[k] += start[k - 1];
    }
    for (let k = 0; k < numCells; k++) {
      cursor[k] = start[k];
    }

    // Pass 2: scatter static entity indices into contiguous cell buckets
    for (let i = 0; i < n; i++) {
      const ent = entities[i];
      if (ent.static === true && !ent.parentId) {
        const c = clampInt(Math.floor((ent.pos[0] - minX) * invCell), 0, colsM1);
        const r = clampInt(Math.floor((ent.pos[2] - minZ) * invCell), 0, rowsM1);
        const cell = r * cols + c;
        items[cursor[cell]++] = i;
      }
    }

    this.minX = minX;
    this.minZ = minZ;
    this.minY = minY;
    this.maxY = maxY;
    this.cellSize = cs;
    this.invCell = invCell;
    this.cols = cols;
    this.rows = rows;
    this.maxBoundR = maxBoundR;
  }

  /**
   * Extract all static entity indices inside `[minX, maxX] x [minZ, maxZ]` via contiguous row slices,
   * followed by all dynamic/parented `movers`, writing into `out` with zero heap allocations.
   */
  queryAabb(minX: number, minZ: number, maxX: number, maxZ: number, out: Uint32Array): number {
    let count = 0;
    const cap = out.length;

    if (this.cols > 0 && this.rows > 0 && this.items.length > 0 && minX <= maxX && minZ <= maxZ) {
      let c0 = Math.floor((minX - this.minX) * this.invCell);
      let c1 = Math.floor((maxX - this.minX) * this.invCell);
      let r0 = Math.floor((minZ - this.minZ) * this.invCell);
      let r1 = Math.floor((maxZ - this.minZ) * this.invCell);

      if (c1 >= 0 && c0 < this.cols && r1 >= 0 && r0 < this.rows) {
        if (c0 < 0) c0 = 0;
        if (c1 >= this.cols) c1 = this.cols - 1;
        if (r0 < 0) r0 = 0;
        if (r1 >= this.rows) r1 = this.rows - 1;

        const cols = this.cols;
        const start = this.start;
        const items = this.items;
        for (let r = r0; r <= r1; r++) {
          const rowBase = r * cols;
          const s = start[rowBase + c0];
          const e = start[rowBase + c1 + 1];
          for (let k = s; k < e && count < cap; k++) {
            out[count++] = items[k];
          }
        }
      }
    }

    const movers = this.movers;
    const mc = this.moverCount;
    for (let i = 0; i < mc && count < cap; i++) {
      out[count++] = movers[i];
    }
    return count;
  }
}

/**
 * Multi-cell Compressed Sparse Row (CSR) 2D XZ AABB grid with adaptive cell doubling (<= 1,048,576 cells),
 * O(1) generation-stamped deduplication, AABB range iteration, and 2D Amanatides-Woo DDA segment walking.
 */
export class CsrAabbGridXZ {
  public minX = 0;
  public minZ = 0;
  public cellSize = 4;
  public invCell = 0.25;
  public cols = 0;
  public rows = 0;
  public start = new Uint32Array(0);
  public items = new Uint32Array(0);

  private seenStamp = new Uint32Array(0);
  private stamp = 0;
  private cursor = new Uint32Array(0);

  /**
   * Rebuild the multi-cell AABB grid from parallel min/max XZ arrays of length >= `count`.
   * Entries with `minXs[i] > maxXs[i] || minZs[i] > maxZs[i]` are treated as empty/inactive and skipped.
   */
  rebuild(
    minXs: Float32Array,
    minZs: Float32Array,
    maxXs: Float32Array,
    maxZs: Float32Array,
    count: number,
    desiredCell = 4,
  ): void {
    if (count <= 0) {
      this.minX = 0;
      this.minZ = 0;
      this.cellSize = Math.max(1e-3, desiredCell);
      this.invCell = 1 / this.cellSize;
      this.cols = 0;
      this.rows = 0;
      if (this.start.length !== 0) this.start = new Uint32Array(0);
      if (this.items.length !== 0) this.items = new Uint32Array(0);
      return;
    }

    let gMinX = Infinity;
    let gMaxX = -Infinity;
    let gMinZ = Infinity;
    let gMaxZ = -Infinity;
    let activeCount = 0;

    for (let i = 0; i < count; i++) {
      const x0 = minXs[i];
      const x1 = maxXs[i];
      const z0 = minZs[i];
      const z1 = maxZs[i];
      if (x0 > x1 || z0 > z1 || Number.isNaN(x0) || Number.isNaN(z0)) continue;
      activeCount++;
      if (x0 < gMinX) gMinX = x0;
      if (x1 > gMaxX) gMaxX = x1;
      if (z0 < gMinZ) gMinZ = z0;
      if (z1 > gMaxZ) gMaxZ = z1;
    }

    if (activeCount === 0) {
      this.minX = 0;
      this.minZ = 0;
      this.cellSize = Math.max(1e-3, desiredCell);
      this.invCell = 1 / this.cellSize;
      this.cols = 0;
      this.rows = 0;
      if (this.start.length !== 0) this.start = new Uint32Array(0);
      if (this.items.length !== 0) this.items = new Uint32Array(0);
      return;
    }

    let cs = Math.max(1e-3, desiredCell);
    const spanX = Math.max(0, gMaxX - gMinX);
    const spanZ = Math.max(0, gMaxZ - gMinZ);
    let cols = Math.max(1, Math.floor(spanX / cs) + 1);
    let rows = Math.max(1, Math.floor(spanZ / cs) + 1);
    while ((cols > MAX_GRID_AXIS || rows > MAX_GRID_AXIS || cols * rows > MAX_GRID_CELLS) && cs < 1e12) {
      cs *= 2;
      cols = Math.max(1, Math.floor(spanX / cs) + 1);
      rows = Math.max(1, Math.floor(spanZ / cs) + 1);
    }
    cols = clampInt(cols, 1, MAX_GRID_AXIS);
    rows = clampInt(rows, 1, MAX_GRID_AXIS);

    const invCell = 1 / cs;
    const numCells = cols * rows;
    const colsM1 = cols - 1;
    const rowsM1 = rows - 1;

    if (this.seenStamp.length < count) {
      let cap = Math.max(32, this.seenStamp.length);
      while (cap < count) cap *= 2;
      this.seenStamp = new Uint32Array(cap);
      this.stamp = 0;
    }
    if (this.start.length !== numCells + 1) {
      this.start = new Uint32Array(numCells + 1);
    } else {
      this.start.fill(0);
    }
    if (this.cursor.length < numCells) {
      this.cursor = new Uint32Array(numCells);
    }

    const start = this.start;
    const cursor = this.cursor;

    // Pass 1: count cell references across all active AABBs
    for (let i = 0; i < count; i++) {
      const x0 = minXs[i];
      const x1 = maxXs[i];
      const z0 = minZs[i];
      const z1 = maxZs[i];
      if (x0 > x1 || z0 > z1 || Number.isNaN(x0) || Number.isNaN(z0)) continue;
      const c0 = clampInt(Math.floor((x0 - gMinX) * invCell), 0, colsM1);
      const c1 = clampInt(Math.floor((x1 - gMinX) * invCell), 0, colsM1);
      const r0 = clampInt(Math.floor((z0 - gMinZ) * invCell), 0, rowsM1);
      const r1 = clampInt(Math.floor((z1 - gMinZ) * invCell), 0, rowsM1);
      for (let r = r0; r <= r1; r++) {
        const rb = r * cols + 1;
        for (let c = c0; c <= c1; c++) {
          start[rb + c]++;
        }
      }
    }

    // Prefix sum into CSR offsets
    for (let k = 1; k <= numCells; k++) {
      start[k] += start[k - 1];
    }
    const totalRefs = start[numCells];
    if (this.items.length !== totalRefs) {
      this.items = new Uint32Array(totalRefs);
    }
    for (let k = 0; k < numCells; k++) {
      cursor[k] = start[k];
    }

    const items = this.items;

    // Pass 2: scatter item indices into every overlapped cell
    for (let i = 0; i < count; i++) {
      const x0 = minXs[i];
      const x1 = maxXs[i];
      const z0 = minZs[i];
      const z1 = maxZs[i];
      if (x0 > x1 || z0 > z1 || Number.isNaN(x0) || Number.isNaN(z0)) continue;
      const c0 = clampInt(Math.floor((x0 - gMinX) * invCell), 0, colsM1);
      const c1 = clampInt(Math.floor((x1 - gMinX) * invCell), 0, colsM1);
      const r0 = clampInt(Math.floor((z0 - gMinZ) * invCell), 0, rowsM1);
      const r1 = clampInt(Math.floor((z1 - gMinZ) * invCell), 0, rowsM1);
      for (let r = r0; r <= r1; r++) {
        const rb = r * cols;
        for (let c = c0; c <= c1; c++) {
          items[cursor[rb + c]++] = i;
        }
      }
    }

    this.minX = gMinX;
    this.minZ = gMinZ;
    this.cellSize = cs;
    this.invCell = invCell;
    this.cols = cols;
    this.rows = rows;
  }

  private nextStamp(): number {
    let s = (this.stamp + 1) >>> 0;
    if (s === 0) {
      this.seenStamp.fill(0);
      s = 1;
    }
    this.stamp = s;
    return s;
  }

  /** Invoke `cb(idx)` once per unique item whose indexed cells overlap `[minX, maxX] x [minZ, maxZ]`. */
  forEachInAabb(
    minX: number,
    minZ: number,
    maxX: number,
    maxZ: number,
    cb: (idx: number) => void,
  ): void {
    if (this.cols === 0 || this.rows === 0 || this.items.length === 0) return;
    if (minX > maxX || minZ > maxZ) return;

    let c0 = Math.floor((minX - this.minX) * this.invCell);
    let c1 = Math.floor((maxX - this.minX) * this.invCell);
    let r0 = Math.floor((minZ - this.minZ) * this.invCell);
    let r1 = Math.floor((maxZ - this.minZ) * this.invCell);
    if (c1 < 0 || c0 >= this.cols || r1 < 0 || r0 >= this.rows) return;

    if (c0 < 0) c0 = 0;
    if (c1 >= this.cols) c1 = this.cols - 1;
    if (r0 < 0) r0 = 0;
    if (r1 >= this.rows) r1 = this.rows - 1;

    const stamp = this.nextStamp();
    const cols = this.cols;
    const start = this.start;
    const items = this.items;
    const seen = this.seenStamp;

    for (let r = r0; r <= r1; r++) {
      const rowBase = r * cols;
      const s = start[rowBase + c0];
      const e = start[rowBase + c1 + 1];
      for (let k = s; k < e; k++) {
        const idx = items[k];
        if (seen[idx] !== stamp) {
          seen[idx] = stamp;
          cb(idx);
        }
      }
    }
  }

  /**
   * 2D Amanatides-Woo DDA walk along segment `(x0, z0) -> (x1, z1)` expanded by half-extents `(padX, padZ)`.
   * Deduplicates multi-cell items via generation counter and exits immediately if `cb(idx)` returns `true`.
   */
  forEachAlongSegment(
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    padX: number,
    padZ: number,
    cb: (idx: number) => boolean | void,
  ): void {
    if (this.cols === 0 || this.rows === 0 || this.items.length === 0) return;

    const px = padX > 0 ? padX : 0;
    const pz = padZ > 0 ? padZ : 0;
    const gMinX = this.minX;
    const gMaxX = gMinX + this.cols * this.cellSize;
    const gMinZ = this.minZ;
    const gMaxZ = gMinZ + this.rows * this.cellSize;

    const dx = x1 - x0;
    const dz = z1 - z0;
    let tMin = 0;
    let tMax = 1;

    // Clip segment against padded grid bounds in X
    const bMinX = gMinX - px;
    const bMaxX = gMaxX + px;
    if (Math.abs(dx) < 1e-12) {
      if (x0 < bMinX || x0 > bMaxX) return;
    } else {
      const invDx = 1 / dx;
      let tx0 = (bMinX - x0) * invDx;
      let tx1 = (bMaxX - x0) * invDx;
      if (tx0 > tx1) {
        const tmp = tx0;
        tx0 = tx1;
        tx1 = tmp;
      }
      if (tx0 > tMin) tMin = tx0;
      if (tx1 < tMax) tMax = tx1;
      if (tMin > tMax) return;
    }

    // Clip segment against padded grid bounds in Z
    const bMinZ = gMinZ - pz;
    const bMaxZ = gMaxZ + pz;
    if (Math.abs(dz) < 1e-12) {
      if (z0 < bMinZ || z0 > bMaxZ) return;
    } else {
      const invDz = 1 / dz;
      let tz0 = (bMinZ - z0) * invDz;
      let tz1 = (bMaxZ - z0) * invDz;
      if (tz0 > tz1) {
        const tmp = tz0;
        tz0 = tz1;
        tz1 = tmp;
      }
      if (tz0 > tMin) tMin = tz0;
      if (tz1 < tMax) tMax = tz1;
      if (tMin > tMax) return;
    }

    const sx0 = x0 + dx * tMin;
    const sz0 = z0 + dz * tMin;
    const sx1 = x0 + dx * tMax;
    const sz1 = z0 + dz * tMax;

    const invCell = this.invCell;
    const gx0 = (sx0 - gMinX) * invCell;
    const gz0 = (sz0 - gMinZ) * invCell;
    const gx1 = (sx1 - gMinX) * invCell;
    const gz1 = (sz1 - gMinZ) * invCell;

    const cols = this.cols;
    const rows = this.rows;
    const colsM1 = cols - 1;
    const rowsM1 = rows - 1;

    let cx = Math.floor(gx0);
    let cz = Math.floor(gz0);
    let endCx = Math.floor(gx1);
    let endCz = Math.floor(gz1);

    const dgx = gx1 - gx0;
    const dgz = gz1 - gz0;
    const stepX = dgx > 0 ? 1 : dgx < 0 ? -1 : 0;
    const stepZ = dgz > 0 ? 1 : dgz < 0 ? -1 : 0;

    // Handle exact boundary grazing on right/bottom edges
    if (cx === cols && gx0 <= cols + 1e-6 && stepX <= 0) cx = colsM1;
    if (cz === rows && gz0 <= rows + 1e-6 && stepZ <= 0) cz = rowsM1;
    if (endCx === cols && gx1 <= cols + 1e-6 && stepX >= 0) endCx = colsM1;
    if (endCz === rows && gz1 <= rows + 1e-6 && stepZ >= 0) endCz = rowsM1;

    const rX = px > 0 ? Math.ceil(px * invCell + 1e-6) : 0;
    const rZ = pz > 0 ? Math.ceil(pz * invCell + 1e-6) : 0;

    const tDeltaX = stepX !== 0 ? Math.abs(1 / dgx) : Infinity;
    const tDeltaZ = stepZ !== 0 ? Math.abs(1 / dgz) : Infinity;
    let tMaxX =
      stepX > 0 ? (cx + 1 - gx0) / dgx : stepX < 0 ? (cx - gx0) / dgx : Infinity;
    let tMaxZ =
      stepZ > 0 ? (cz + 1 - gz0) / dgz : stepZ < 0 ? (cz - gz0) / dgz : Infinity;

    const stamp = this.nextStamp();
    const start = this.start;
    const items = this.items;
    const seen = this.seenStamp;
    const maxSteps = Math.abs(endCx - cx) + Math.abs(endCz - cz) + 2;

    for (let step = 0; step < maxSteps; step++) {
      if (rX === 0 && rZ === 0) {
        if (cx >= 0 && cx < cols && cz >= 0 && cz < rows) {
          const cell = cz * cols + cx;
          const s = start[cell];
          const e = start[cell + 1];
          for (let k = s; k < e; k++) {
            const idx = items[k];
            if (seen[idx] !== stamp) {
              seen[idx] = stamp;
              if (cb(idx) === true) return;
            }
          }
        }
      } else {
        const cLo = cx - rX < 0 ? 0 : cx - rX;
        const cHi = cx + rX > colsM1 ? colsM1 : cx + rX;
        const rLo = cz - rZ < 0 ? 0 : cz - rZ;
        const rHi = cz + rZ > rowsM1 ? rowsM1 : cz + rZ;
        if (cLo <= cHi && rLo <= rHi) {
          for (let r = rLo; r <= rHi; r++) {
            const rowBase = r * cols;
            const s = start[rowBase + cLo];
            const e = start[rowBase + cHi + 1];
            for (let k = s; k < e; k++) {
              const idx = items[k];
              if (seen[idx] !== stamp) {
                seen[idx] = stamp;
                if (cb(idx) === true) return;
              }
            }
          }
        }
      }

      if (cx === endCx && cz === endCz) break;
      if (cx !== endCx && (cz === endCz || tMaxX <= tMaxZ)) {
        cx += stepX;
        tMaxX += tDeltaX;
      } else {
        cz += stepZ;
        tMaxZ += tDeltaZ;
      }
    }
  }
}
