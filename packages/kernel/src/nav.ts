/**
 * Deterministic Navigation, Pathfinding, Crowd Flow Fields, Steering/Flocking,
 * Finite State Machines, and Serializable Behavior Trees for @aastack/kernel/nav
 * (100% zero-DOM pure ES2022, zero-GC typed-array hot paths).
 */

import { clamp, vec3ClampLen } from "@aastack/core/sim";
import type { SceneWorld, Vec3 } from "@aastack/core/sim";
import { LAYER_WORLD, resolveObb2DYaw, type PhysicsWorld } from "./physics.js";

const SQRT2 = Math.SQRT2;
const COST_SCALE = 100;
const COST_DIAG_SCALE = 141;
const FLOW_UNREACHABLE = 0xffffffff;

// 8-neighbor offsets: indices 0..3 are cardinal (E, W, S, N), 4..7 are diagonal (SE, SW, NE, NW)
const DIR_X = new Int8Array([1, -1, 0, 0, 1, -1, 1, -1]);
const DIR_Z = new Int8Array([0, 0, 1, -1, 1, 1, -1, -1]);

interface GridSearchScratch {
  size: number;
  gen: number;
  visitedGen: Uint32Array;
  gScore: Float32Array;
  fScore: Float32Array;
  cameFrom: Int32Array;
  closed: Uint8Array;
  heap: Int32Array;
  heapPos: Int32Array;
}

// ============================================================================
// NavGrid
// ============================================================================

export interface NavGridOptions {
  width: number;
  depth: number;
  cellSize?: number;
  originX?: number;
  originZ?: number;
  /** Default traversal cost for all cells in [0..254] (0 = blocked, 1 = normal; default 1). */
  defaultCost?: number;
}

export interface BakeFromPhysicsOptions {
  /** Static collider layer mask to rasterize as obstacles (default LAYER_WORLD). */
  mask?: number;
  /** Agent radius inflation around static colliders in world units (default 0.35). */
  inflate?: number;
  /** Optional SceneWorld for terrain slope baking when world.doc.terrain.enabled is true. */
  world?: SceneWorld;
  /** Maximum walkable terrain slope angle in degrees (default 45). */
  maxSlopeDeg?: number;
}

/**
 * Compact 2D XZ navigation cost grid backed by a flat Uint8Array:
 *  - 0 = blocked / impassable
 *  - 1..254 = walkable traversal cost multiplier (1 = base cost)
 */
export class NavGrid {
  public readonly width: number;
  public readonly depth: number;
  public readonly cellSize: number;
  public readonly originX: number;
  public readonly originZ: number;
  public readonly costs: Uint8Array;
  private scratch: GridSearchScratch | null = null;

  constructor(opts: NavGridOptions);
  constructor(
    width: number,
    depth: number,
    cellSize?: number,
    originX?: number,
    originZ?: number,
    defaultCost?: number,
  );
  constructor(
    widthOrOpts: number | NavGridOptions,
    depthArg?: number,
    cellSizeArg = 1,
    originXArg = 0,
    originZArg = 0,
    defaultCostArg = 1,
  ) {
    if (typeof widthOrOpts === "object") {
      this.width = Math.max(1, Math.floor(widthOrOpts.width));
      this.depth = Math.max(1, Math.floor(widthOrOpts.depth));
      this.cellSize = Math.max(1e-4, widthOrOpts.cellSize ?? 1);
      this.originX = widthOrOpts.originX ?? 0;
      this.originZ = widthOrOpts.originZ ?? 0;
      const initCost = clamp(Math.round(widthOrOpts.defaultCost ?? 1), 0, 254);
      this.costs = new Uint8Array(this.width * this.depth);
      if (initCost !== 0) this.costs.fill(initCost);
    } else {
      this.width = Math.max(1, Math.floor(widthOrOpts));
      this.depth = Math.max(1, Math.floor(depthArg ?? widthOrOpts));
      this.cellSize = Math.max(1e-4, cellSizeArg);
      this.originX = originXArg;
      this.originZ = originZArg;
      const initCost = clamp(Math.round(defaultCostArg), 0, 254);
      this.costs = new Uint8Array(this.width * this.depth);
      if (initCost !== 0) this.costs.fill(initCost);
    }
  }

  /** @internal Obtain lazily allocated reusable typed-array scratch buffers for zero-GC pathfinding. */
  _getScratch(): GridSearchScratch {
    const size = this.width * this.depth;
    if (!this.scratch || this.scratch.size !== size) {
      this.scratch = {
        size,
        gen: 0,
        visitedGen: new Uint32Array(size),
        gScore: new Float32Array(size),
        fScore: new Float32Array(size),
        cameFrom: new Int32Array(size),
        closed: new Uint8Array(size),
        heap: new Int32Array(size),
        heapPos: new Int32Array(size),
      };
    }
    return this.scratch;
  }

  inBounds(cx: number, cz: number): boolean {
    return cx >= 0 && cx < this.width && cz >= 0 && cz < this.depth;
  }

  worldToCell(x: number, z: number): [number, number] {
    return [
      Math.floor((x - this.originX) / this.cellSize),
      Math.floor((z - this.originZ) / this.cellSize),
    ];
  }

  cellToWorld(cx: number, cz: number, y = 0): Vec3 {
    return [
      this.originX + (cx + 0.5) * this.cellSize,
      y,
      this.originZ + (cz + 0.5) * this.cellSize,
    ];
  }

  isWalkable(cx: number, cz: number): boolean {
    if (cx < 0 || cx >= this.width || cz < 0 || cz >= this.depth) return false;
    return this.costs[cz * this.width + cx] > 0;
  }

  getCost(cx: number, cz: number): number {
    if (cx < 0 || cx >= this.width || cz < 0 || cz >= this.depth) return 0;
    return this.costs[cz * this.width + cx];
  }

  setBlocked(cx: number, cz: number, blocked = true): void {
    if (cx < 0 || cx >= this.width || cz < 0 || cz >= this.depth) return;
    const idx = cz * this.width + cx;
    if (blocked) {
      this.costs[idx] = 0;
    } else if (this.costs[idx] === 0) {
      this.costs[idx] = 1;
    }
  }

  setCost(cx: number, cz: number, cost: number): void {
    if (cx < 0 || cx >= this.width || cz < 0 || cz >= this.depth) return;
    this.costs[cz * this.width + cx] = clamp(Math.round(cost), 0, 254);
  }

  clear(defaultCost = 1): void {
    this.costs.fill(clamp(Math.round(defaultCost), 0, 254));
  }

  /** Rasterize a world-space XZ box footprint onto the grid (blocked = true marks cells as 0, false sets cost 1). */
  stampBox(minX: number, minZ: number, maxX: number, maxZ: number, blocked = true): void {
    const xLo = Math.min(minX, maxX);
    const xHi = Math.max(minX, maxX);
    const zLo = Math.min(minZ, maxZ);
    const zHi = Math.max(minZ, maxZ);

    const inv = 1 / this.cellSize;
    const rawCx0 = Math.floor((xLo - this.originX) * inv);
    const rawCx1 = xHi > xLo + 1e-6 ? Math.floor((xHi - this.originX - 1e-6) * inv) : rawCx0;
    const rawCz0 = Math.floor((zLo - this.originZ) * inv);
    const rawCz1 = zHi > zLo + 1e-6 ? Math.floor((zHi - this.originZ - 1e-6) * inv) : rawCz0;

    if (rawCx1 < 0 || rawCx0 >= this.width || rawCz1 < 0 || rawCz0 >= this.depth) return;

    const cx0 = Math.max(0, rawCx0);
    const cx1 = Math.min(this.width - 1, rawCx1);
    const cz0 = Math.max(0, rawCz0);
    const cz1 = Math.min(this.depth - 1, rawCz1);
    const val = blocked ? 0 : 1;

    for (let cz = cz0; cz <= cz1; cz++) {
      const row = cz * this.width;
      for (let cx = cx0; cx <= cx1; cx++) {
        this.costs[row + cx] = val;
      }
    }
  }

  /** Rasterize a world-space XZ circle onto the grid using conservative cell-AABB overlap. */
  stampCircle(x: number, z: number, radius: number, blocked = true): void {
    if (radius < 0) return;
    const val = blocked ? 0 : 1;
    if (radius <= 1e-6) {
      const cx = Math.floor((x - this.originX) / this.cellSize);
      const cz = Math.floor((z - this.originZ) / this.cellSize);
      if (this.inBounds(cx, cz)) this.costs[cz * this.width + cx] = val;
      return;
    }

    const inv = 1 / this.cellSize;
    const rawCx0 = Math.floor((x - radius - this.originX) * inv);
    const rawCx1 = Math.floor((x + radius - this.originX) * inv);
    const rawCz0 = Math.floor((z - radius - this.originZ) * inv);
    const rawCz1 = Math.floor((z + radius - this.originZ) * inv);

    if (rawCx1 < 0 || rawCx0 >= this.width || rawCz1 < 0 || rawCz0 >= this.depth) return;

    const cx0 = Math.max(0, rawCx0);
    const cx1 = Math.min(this.width - 1, rawCx1);
    const cz0 = Math.max(0, rawCz0);
    const cz1 = Math.min(this.depth - 1, rawCz1);
    const r2 = radius * radius;
    const cs = this.cellSize;

    for (let cz = cz0; cz <= cz1; cz++) {
      const cellMinZ = this.originZ + cz * cs;
      const cellMaxZ = cellMinZ + cs;
      const clampedZ = z < cellMinZ ? cellMinZ : z > cellMaxZ ? cellMaxZ : z;
      const dz = z - clampedZ;
      const dz2 = dz * dz;
      const row = cz * this.width;

      for (let cx = cx0; cx <= cx1; cx++) {
        const cellMinX = this.originX + cx * cs;
        const cellMaxX = cellMinX + cs;
        const clampedX = x < cellMinX ? cellMinX : x > cellMaxX ? cellMaxX : x;
        const dx = x - clampedX;
        if (dx * dx + dz2 < r2) {
          this.costs[row + cx] = val;
        }
      }
    }
  }

  /**
   * Rasterize a rotated 2D XZ oriented bounding box (OBB) onto the grid.
   * Tests every cell center inside the world-space AABB in the OBB local frame (`|lx| <= hx + inflate && |lz| <= hz + inflate`).
   */
  stampObb(
    cx: number,
    cz: number,
    hx: number,
    hz: number,
    cosY: number,
    sinY: number,
    inflate = 0,
    blocked = true,
  ): void {
    if (hx < 0 || hz < 0) return;
    const inf = Math.max(0, inflate);
    const ihx = hx + inf;
    const ihz = hz + inf;
    const len = Math.hypot(cosY, sinY);
    const c = len > 1e-8 ? cosY / len : 1;
    const s = len > 1e-8 ? sinY / len : 0;

    const worldHx = Math.abs(c) * ihx + Math.abs(s) * ihz;
    const worldHz = Math.abs(s) * ihx + Math.abs(c) * ihz;

    const inv = 1 / this.cellSize;
    const rawCx0 = Math.floor((cx - worldHx - this.originX) * inv);
    const rawCx1 = Math.floor((cx + worldHx - this.originX) * inv);
    const rawCz0 = Math.floor((cz - worldHz - this.originZ) * inv);
    const rawCz1 = Math.floor((cz + worldHz - this.originZ) * inv);

    if (rawCx1 < 0 || rawCx0 >= this.width || rawCz1 < 0 || rawCz0 >= this.depth) return;

    const gx0 = Math.max(0, rawCx0);
    const gx1 = Math.min(this.width - 1, rawCx1);
    const gz0 = Math.max(0, rawCz0);
    const gz1 = Math.min(this.depth - 1, rawCz1);
    const val = blocked ? 0 : 1;
    const cs = this.cellSize;

    for (let gz = gz0; gz <= gz1; gz++) {
      const wz = this.originZ + (gz + 0.5) * cs;
      const dz = wz - cz;
      const row = gz * this.width;
      for (let gx = gx0; gx <= gx1; gx++) {
        const wx = this.originX + (gx + 0.5) * cs;
        const dx = wx - cx;
        const lx = dx * c - dz * s;
        const lz = dx * s + dz * c;
        if (Math.abs(lx) <= ihx && Math.abs(lz) <= ihz) {
          this.costs[row + gx] = val;
        }
      }
    }
  }

  /**
   * Reset grid to walkable (cost 1), rasterize static colliders matching `mask` inflated by `inflate`,
   * and when `world?.doc.terrain.enabled`, block cells whose surface slope exceeds `maxSlopeDeg`.
   */
  bakeFromPhysics(physics: PhysicsWorld, opts: BakeFromPhysicsOptions = {}): this {
    this.costs.fill(1);
    const mask = opts.mask ?? LAYER_WORLD;
    const inflate = Math.max(0, opts.inflate ?? 0.35);
    const obbAxes: [number, number] = [1, 0];

    for (const b of physics.listBodies()) {
      if (b.kind !== "static") continue;
      if ((b.layer & mask) === 0) continue;

      if (b.shape.type === "aabb") {
        const hx = b.shape.halfExtents[0] + inflate;
        const hz = b.shape.halfExtents[2] + inflate;
        this.stampBox(b.pos[0] - hx, b.pos[2] - hz, b.pos[0] + hx, b.pos[2] + hz, true);
      } else if (b.shape.type === "obb2d") {
        resolveObb2DYaw(b.shape, b.rot, obbAxes);
        this.stampObb(
          b.pos[0],
          b.pos[2],
          b.shape.halfExtents[0],
          b.shape.halfExtents[2],
          obbAxes[0],
          obbAxes[1],
          inflate,
          true,
        );
      } else {
        this.stampCircle(b.pos[0], b.pos[2], b.shape.radius + inflate, true);
      }
    }

    if (opts.world?.doc.terrain.enabled) {
      const world = opts.world;
      const maxSlopeDeg = clamp(opts.maxSlopeDeg ?? 45, 0, 90);
      const minNormalY = Math.cos((maxSlopeDeg * Math.PI) / 180);
      const cs = this.cellSize;

      for (let cz = 0; cz < this.depth; cz++) {
        const wz = this.originZ + (cz + 0.5) * cs;
        const row = cz * this.width;
        for (let cx = 0; cx < this.width; cx++) {
          if (this.costs[row + cx] === 0) continue;
          const wx = this.originX + (cx + 0.5) * cs;
          const normal = world.sampleTerrainNormal(wx, wz);
          if (normal[1] < minNormalY) {
            this.costs[row + cx] = 0;
          }
        }
      }
    }

    return this;
  }
}

// ============================================================================
// Grid DDA Line-of-Sight & String-Pulling Path Smoothing
// ============================================================================

export interface LineOfSightOptions {
  /** Optional SceneWorld; when doc.terrain.enabled is true, also checks terrain crest occlusion. */
  world?: SceneWorld;
  /** Vertical eye height above ground/entity Y for terrain crest occlusion checks (default 1.5). */
  eyeHeight?: number;
}

/**
 * Internal grid Amanatides-Woo DDA traversal with supercover diagonal corner check.
 * Rejects any cell with cost === 0 (blocked) or cost > maxAllowedCost.
 */
function gridLineClear(
  grid: NavGrid,
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  maxAllowedCost = 254,
): boolean {
  const inv = 1 / grid.cellSize;
  const gx0 = (fromX - grid.originX) * inv;
  const gz0 = (fromZ - grid.originZ) * inv;
  const gx1 = (toX - grid.originX) * inv;
  const gz1 = (toZ - grid.originZ) * inv;

  let cx = Math.floor(gx0);
  let cz = Math.floor(gz0);
  const ex = Math.floor(gx1);
  const ez = Math.floor(gz1);

  const cellOk = (x: number, z: number): boolean => {
    if (x < 0 || x >= grid.width || z < 0 || z >= grid.depth) return false;
    const c = grid.costs[z * grid.width + x];
    return c > 0 && c <= maxAllowedCost;
  };

  if (!cellOk(cx, cz) || !cellOk(ex, ez)) return false;
  if (cx === ex && cz === ez) return true;

  const dx = gx1 - gx0;
  const dz = gz1 - gz0;
  const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
  const stepZ = dz > 0 ? 1 : dz < 0 ? -1 : 0;

  const tDeltaX = stepX !== 0 ? Math.abs(1 / dx) : Infinity;
  const tDeltaZ = stepZ !== 0 ? Math.abs(1 / dz) : Infinity;

  let tMaxX =
    stepX > 0 ? (cx + 1 - gx0) / dx : stepX < 0 ? (cx - gx0) / dx : Infinity;
  let tMaxZ =
    stepZ > 0 ? (cz + 1 - gz0) / dz : stepZ < 0 ? (cz - gz0) / dz : Infinity;

  const maxSteps = Math.abs(ex - cx) + Math.abs(ez - cz) + 2;

  for (let s = 0; s < maxSteps; s++) {
    if (cx === ex && cz === ez) return true;

    const effTx = stepX !== 0 && cx !== ex ? tMaxX : Infinity;
    const effTz = stepZ !== 0 && cz !== ez ? tMaxZ : Infinity;
    if (effTx === Infinity && effTz === Infinity) break;

    if (Math.abs(effTx - effTz) <= 1e-7) {
      // Passing through a grid corner: require both orthogonal neighbors to be clear (no corner-cutting)
      if (!cellOk(cx + stepX, cz) || !cellOk(cx, cz + stepZ)) return false;
      cx += stepX;
      cz += stepZ;
      tMaxX += tDeltaX;
      tMaxZ += tDeltaZ;
      if (!cellOk(cx, cz)) return false;
    } else if (effTx < effTz) {
      cx += stepX;
      tMaxX += tDeltaX;
      if (!cellOk(cx, cz)) return false;
    } else {
      cz += stepZ;
      tMaxZ += tDeltaZ;
      if (!cellOk(cx, cz)) return false;
    }
  }

  return cx === ex && cz === ez;
}

/**
 * Fast 2D grid DDA line-of-sight query with early exit on the first blocked cell,
 * plus optional 3D terrain crest occlusion check when `opts.world?.doc.terrain.enabled`.
 */
export function hasLineOfSight(
  grid: NavGrid,
  from: Vec3,
  to: Vec3,
  opts?: LineOfSightOptions,
): boolean {
  if (!gridLineClear(grid, from[0], from[2], to[0], to[2], 254)) return false;

  if (opts?.world?.doc.terrain.enabled) {
    const world = opts.world;
    const eyeHeight = opts.eyeHeight ?? 1.5;
    const startGround = world.sampleTerrainHeight(from[0], from[2]);
    const endGround = world.sampleTerrainHeight(to[0], to[2]);
    const startY = Math.max(from[1], startGround) + eyeHeight;
    const endY = Math.max(to[1], endGround) + eyeHeight;
    const dist = Math.hypot(to[0] - from[0], to[2] - from[2]);

    if (dist > 1e-4) {
      const sampleSpacing = Math.max(0.25, Math.min(grid.cellSize * 0.5, 1.0));
      const steps = Math.max(2, Math.ceil(dist / sampleSpacing));
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const sx = from[0] + (to[0] - from[0]) * t;
        const sz = from[2] + (to[2] - from[2]) * t;
        const rayY = startY + (endY - startY) * t;
        if (world.sampleTerrainHeight(sx, sz) > rayY + 1e-4) {
          return false;
        }
      }
    }
  }

  return true;
}

/**
 * String-pull a waypoint path using cost-aware grid DDA line-of-sight checks.
 * Removes redundant intermediate cells without cutting corners or crossing higher-cost terrain.
 */
export function smoothPath(
  grid: NavGrid,
  path: readonly Vec3[],
  opts?: LineOfSightOptions,
): Vec3[] {
  if (path.length <= 2) {
    return path.map((p) => [p[0], p[1], p[2]]);
  }

  // Precompute traversal cost at each input waypoint to avoid pulling shortcuts through mud/hazards
  const wpCosts = new Uint8Array(path.length);
  for (let i = 0; i < path.length; i++) {
    const [cx, cz] = grid.worldToCell(path[i][0], path[i][2]);
    wpCosts[i] = grid.getCost(cx, cz);
  }

  const out: Vec3[] = [[path[0][0], path[0][1], path[0][2]]];
  let anchor = 0;

  while (anchor < path.length - 1) {
    let bestNext = anchor + 1;

    for (let cand = path.length - 1; cand > anchor + 1; cand--) {
      let maxSegCost = 1;
      for (let k = anchor; k <= cand; k++) {
        if (wpCosts[k] > maxSegCost) maxSegCost = wpCosts[k];
      }

      const a = path[anchor];
      const b = path[cand];
      if (!gridLineClear(grid, a[0], a[2], b[0], b[2], maxSegCost)) continue;
      if (opts?.world?.doc.terrain.enabled && !hasLineOfSight(grid, a, b, opts)) continue;

      bestNext = cand;
      break;
    }

    const p = path[bestNext];
    out.push([p[0], p[1], p[2]]);
    anchor = bestNext;
  }

  return out;
}

// ============================================================================
// Zero-GC Typed-Array Binary-Heap A* Pathfinding
// ============================================================================

export interface FindPathOptions {
  /** Allow 8-directional movement with corner-cutting prevention (default true). */
  allowDiagonal?: boolean;
  /** Apply grid DDA line-of-sight string-pulling to the resulting path (default false). */
  smooth?: boolean;
  /** Maximum node expansions before aborting search (default grid.width * grid.depth). */
  maxExpansions?: number;
}

/**
 * Zero-GC typed-array binary-heap A* pathfinder over a NavGrid.
 * Prevents diagonal corner-cutting and returns an empty array if no path exists.
 */
export function findPath(
  grid: NavGrid,
  start: Vec3,
  goal: Vec3,
  opts: FindPathOptions = {},
): Vec3[] {
  const width = grid.width;
  const depth = grid.depth;
  const costs = grid.costs;

  const [sx, sz] = grid.worldToCell(start[0], start[2]);
  const [gx, gz] = grid.worldToCell(goal[0], goal[2]);

  if (!grid.isWalkable(sx, sz) || !grid.isWalkable(gx, gz)) {
    return [];
  }

  if (sx === gx && sz === gz) {
    const d = Math.hypot(goal[0] - start[0], goal[1] - start[1], goal[2] - start[2]);
    if (d > 1e-4) {
      return [
        [start[0], start[1], start[2]],
        [goal[0], goal[1], goal[2]],
      ];
    }
    return [[goal[0], goal[1], goal[2]]];
  }

  const allowDiagonal = opts.allowDiagonal ?? true;
  const dirCount = allowDiagonal ? 8 : 4;
  const maxExpansions = Math.max(1, Math.floor(opts.maxExpansions ?? width * depth));

  const scratch = grid._getScratch();
  scratch.gen = (scratch.gen + 1) >>> 0;
  if (scratch.gen === 0) {
    scratch.visitedGen.fill(0);
    scratch.gen = 1;
  }
  const gen = scratch.gen;
  const { visitedGen, gScore, fScore, cameFrom, closed, heap, heapPos } = scratch;

  let heapSize = 0;

  const lessThan = (idxA: number, idxB: number): boolean => {
    const fa = fScore[idxA];
    const fb = fScore[idxB];
    if (fa !== fb) return fa < fb;
    const ga = gScore[idxA];
    const gb = gScore[idxB];
    if (ga !== gb) return ga > gb;
    return idxA < idxB;
  };

  const siftUp = (pos: number): void => {
    const node = heap[pos];
    while (pos > 0) {
      const parent = (pos - 1) >> 1;
      const pNode = heap[parent];
      if (!lessThan(node, pNode)) break;
      heap[pos] = pNode;
      heapPos[pNode] = pos;
      pos = parent;
    }
    heap[pos] = node;
    heapPos[node] = pos;
  };

  const siftDown = (pos: number): void => {
    const node = heap[pos];
    const half = heapSize >> 1;
    while (pos < half) {
      let child = (pos << 1) + 1;
      let cNode = heap[child];
      const right = child + 1;
      if (right < heapSize && lessThan(heap[right], cNode)) {
        child = right;
        cNode = heap[right];
      }
      if (!lessThan(cNode, node)) break;
      heap[pos] = cNode;
      heapPos[cNode] = pos;
      pos = child;
    }
    heap[pos] = node;
    heapPos[node] = pos;
  };

  const pushHeap = (node: number): void => {
    const pos = heapSize++;
    heap[pos] = node;
    heapPos[node] = pos;
    siftUp(pos);
  };

  const popHeap = (): number => {
    const top = heap[0];
    heapPos[top] = -1;
    heapSize--;
    if (heapSize > 0) {
      const last = heap[heapSize];
      heap[0] = last;
      heapPos[last] = 0;
      siftDown(0);
    }
    return top;
  };

  const heuristic = (cx: number, cz: number): number => {
    const adx = cx > gx ? cx - gx : gx - cx;
    const adz = cz > gz ? cz - gz : gz - cz;
    if (!allowDiagonal) return adx + adz;
    return adx > adz ? adx - adz + SQRT2 * adz : adz - adx + SQRT2 * adx;
  };

  const startIdx = sz * width + sx;
  const goalIdx = gz * width + gx;

  visitedGen[startIdx] = gen;
  gScore[startIdx] = 0;
  fScore[startIdx] = heuristic(sx, sz);
  cameFrom[startIdx] = -1;
  closed[startIdx] = 0;
  heapPos[startIdx] = -1;
  pushHeap(startIdx);

  let expansions = 0;
  let found = false;

  while (heapSize > 0) {
    const curIdx = popHeap();
    if (curIdx === goalIdx) {
      found = true;
      break;
    }

    if (expansions >= maxExpansions) break;
    closed[curIdx] = 1;
    expansions++;

    const cx = curIdx % width;
    const cz = (curIdx - cx) / width;
    const curG = gScore[curIdx];

    for (let d = 0; d < dirCount; d++) {
      const dx = DIR_X[d];
      const dz = DIR_Z[d];
      const nx = cx + dx;
      const nz = cz + dz;

      if (nx < 0 || nx >= width || nz < 0 || nz >= depth) continue;
      const nIdx = nz * width + nx;
      const nCost = costs[nIdx];
      if (nCost === 0) continue;

      // Prevent diagonal corner-cutting: both adjacent orthogonal cells must be walkable
      if (d >= 4) {
        if (costs[cz * width + nx] === 0 || costs[nz * width + cx] === 0) continue;
      }

      if (visitedGen[nIdx] !== gen) {
        visitedGen[nIdx] = gen;
        gScore[nIdx] = Infinity;
        cameFrom[nIdx] = -1;
        closed[nIdx] = 0;
        heapPos[nIdx] = -1;
      } else if (closed[nIdx] === 1) {
        continue;
      }

      const stepCost = d >= 4 ? nCost * SQRT2 : nCost;
      const tentativeG = curG + stepCost;

      if (tentativeG < gScore[nIdx]) {
        cameFrom[nIdx] = curIdx;
        gScore[nIdx] = tentativeG;
        fScore[nIdx] = tentativeG + heuristic(nx, nz);

        const existingPos = heapPos[nIdx];
        if (existingPos === -1) {
          pushHeap(nIdx);
        } else {
          siftUp(existingPos);
        }
      }
    }
  }

  if (!found) return [];

  // Reconstruct cell chain backwards (reusing scratch.heap as an index stack, zero extra typed array!)
  let pathLen = 0;
  let trace = goalIdx;
  while (trace !== -1) {
    heap[pathLen++] = trace;
    trace = cameFrom[trace];
  }

  const out: Vec3[] = new Array(pathLen);
  const cs = grid.cellSize;
  const ox = grid.originX;
  const oz = grid.originZ;
  const y0 = start[1];
  const yDelta = goal[1] - y0;
  const denom = Math.max(1, pathLen - 1);

  for (let i = 0; i < pathLen; i++) {
    const cellIdx = heap[pathLen - 1 - i];
    const cx = cellIdx % width;
    const cz = (cellIdx - cx) / width;
    const y = y0 + (yDelta * i) / denom;
    out[i] = [ox + (cx + 0.5) * cs, y, oz + (cz + 0.5) * cs];
  }

  return opts.smooth ? smoothPath(grid, out) : out;
}

// ============================================================================
// O(1) Crowd Flow Field (Dijkstra Integration + Quantized Int8 Vector Field)
// ============================================================================

function isSingleVec3(goal: Vec3 | Vec3[]): goal is Vec3 {
  return Array.isArray(goal) && goal.length >= 3 && typeof goal[0] === "number";
}

/**
 * Compact O(1) crowd navigation flow field backed by:
 *  - `integration`: Uint32Array Dijkstra cost-to-goal field (0xffffffff = unreachable)
 *  - `vectors`: Int8Array quantized unit XZ flow vectors (dx, dz) in [-127, 127]
 */
export class FlowField {
  public readonly grid: NavGrid;
  public readonly width: number;
  public readonly depth: number;
  public readonly integration: Uint32Array;
  public readonly vectors: Int8Array;

  constructor(grid: NavGrid) {
    this.grid = grid;
    this.width = grid.width;
    this.depth = grid.depth;
    const size = this.width * this.depth;
    this.integration = new Uint32Array(size);
    this.integration.fill(FLOW_UNREACHABLE);
    this.vectors = new Int8Array(size * 2);
  }

  /** Recompute integration and vector fields in-place (zero allocation when updating moving goals). */
  rebuild(goal: Vec3 | Vec3[]): this {
    const grid = this.grid;
    const width = this.width;
    const depth = this.depth;
    const size = width * depth;
    const costs = grid.costs;
    const integration = this.integration;
    const vectors = this.vectors;

    integration.fill(FLOW_UNREACHABLE);
    vectors.fill(0);

    const scratch = grid._getScratch();
    const heap = scratch.heap;
    const heapPos = scratch.heapPos;
    heapPos.fill(-1);

    let heapSize = 0;

    const lessThan = (idxA: number, idxB: number): boolean => {
      const da = integration[idxA];
      const db = integration[idxB];
      if (da !== db) return da < db;
      return idxA < idxB;
    };

    const siftUp = (pos: number): void => {
      const node = heap[pos];
      while (pos > 0) {
        const parent = (pos - 1) >> 1;
        const pNode = heap[parent];
        if (!lessThan(node, pNode)) break;
        heap[pos] = pNode;
        heapPos[pNode] = pos;
        pos = parent;
      }
      heap[pos] = node;
      heapPos[node] = pos;
    };

    const siftDown = (pos: number): void => {
      const node = heap[pos];
      const half = heapSize >> 1;
      while (pos < half) {
        let child = (pos << 1) + 1;
        let cNode = heap[child];
        const right = child + 1;
        if (right < heapSize && lessThan(heap[right], cNode)) {
          child = right;
          cNode = heap[right];
        }
        if (!lessThan(cNode, node)) break;
        heap[pos] = cNode;
        heapPos[cNode] = pos;
        pos = child;
      }
      heap[pos] = node;
      heapPos[node] = pos;
    };

    const pushOrDecrease = (idx: number): void => {
      const existing = heapPos[idx];
      if (existing === -1) {
        const pos = heapSize++;
        heap[pos] = idx;
        heapPos[idx] = pos;
        siftUp(pos);
      } else {
        siftUp(existing);
      }
    };

    const goals: Vec3[] = isSingleVec3(goal) ? [goal] : goal;
    for (let i = 0; i < goals.length; i++) {
      const g = goals[i];
      const [gx, gz] = grid.worldToCell(g[0], g[2]);
      if (!grid.isWalkable(gx, gz)) continue;
      const gIdx = gz * width + gx;
      if (integration[gIdx] !== 0) {
        integration[gIdx] = 0;
        pushOrDecrease(gIdx);
      }
    }

    // 1. Dijkstra integration sweep (8-connected with corner-cutting prevention)
    while (heapSize > 0) {
      const curIdx = heap[0];
      heapPos[curIdx] = -1;
      heapSize--;
      if (heapSize > 0) {
        const last = heap[heapSize];
        heap[0] = last;
        heapPos[last] = 0;
        siftDown(0);
      }

      const curDist = integration[curIdx];
      const cx = curIdx % width;
      const cz = (curIdx - cx) / width;

      for (let d = 0; d < 8; d++) {
        const dx = DIR_X[d];
        const dz = DIR_Z[d];
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nx >= width || nz < 0 || nz >= depth) continue;
        const nIdx = nz * width + nx;
        const nCost = costs[nIdx];
        if (nCost === 0) continue;

        if (d >= 4) {
          if (costs[cz * width + nx] === 0 || costs[nz * width + cx] === 0) continue;
        }

        const step = d >= 4 ? nCost * COST_DIAG_SCALE : nCost * COST_SCALE;
        const nextDist = curDist + step;
        if (nextDist < integration[nIdx]) {
          integration[nIdx] = nextDist;
          pushOrDecrease(nIdx);
        }
      }
    }

    // 2. Compute quantized Int8 flow directions in [-127, 127]
    for (let idx = 0; idx < size; idx++) {
      const curDist = integration[idx];
      if (curDist === 0) continue;

      const cx = idx % width;
      const cz = (idx - cx) / width;

      if (curDist === FLOW_UNREACHABLE) {
        // Blocked cell: store escape vector toward nearest reachable neighbor if adjacent
        let bestDist = FLOW_UNREACHABLE;
        let bestDx = 0;
        let bestDz = 0;
        for (let d = 0; d < 8; d++) {
          const nx = cx + DIR_X[d];
          const nz = cz + DIR_Z[d];
          if (nx < 0 || nx >= width || nz < 0 || nz >= depth) continue;
          const nDist = integration[nz * width + nx];
          if (nDist < bestDist) {
            bestDist = nDist;
            bestDx = DIR_X[d];
            bestDz = DIR_Z[d];
          }
        }
        if (bestDist !== FLOW_UNREACHABLE) {
          const len = Math.hypot(bestDx, bestDz) || 1;
          vectors[idx * 2] = Math.round((bestDx / len) * 127);
          vectors[idx * 2 + 1] = Math.round((bestDz / len) * 127);
        }
        continue;
      }

      // Find strictly steepest downhill valid neighbor (respecting corner-cutting)
      let bestDist = curDist;
      let bestDx = 0;
      let bestDz = 0;
      for (let d = 0; d < 8; d++) {
        const dx = DIR_X[d];
        const dz = DIR_Z[d];
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nx >= width || nz < 0 || nz >= depth) continue;
        const nIdx = nz * width + nx;
        if (costs[nIdx] === 0) continue;
        if (d >= 4) {
          if (costs[cz * width + nx] === 0 || costs[nz * width + cx] === 0) continue;
        }
        const nDist = integration[nIdx];
        if (nDist < bestDist) {
          bestDist = nDist;
          bestDx = dx;
          bestDz = dz;
        }
      }

      if (bestDx === 0 && bestDz === 0) continue;

      const bLen = Math.hypot(bestDx, bestDz);
      let vx = bestDx / bLen;
      let vz = bestDz / bLen;

      // Compute smooth cardinal central-difference gradient when all 4 orthogonal neighbors are clear
      const lVal = cx > 0 && costs[idx - 1] > 0 && integration[idx - 1] < FLOW_UNREACHABLE
        ? integration[idx - 1]
        : curDist;
      const rVal = cx < width - 1 && costs[idx + 1] > 0 && integration[idx + 1] < FLOW_UNREACHABLE
        ? integration[idx + 1]
        : curDist;
      const uVal = cz > 0 && costs[idx - width] > 0 && integration[idx - width] < FLOW_UNREACHABLE
        ? integration[idx - width]
        : curDist;
      const dVal = cz < depth - 1 && costs[idx + width] > 0 && integration[idx + width] < FLOW_UNREACHABLE
        ? integration[idx + width]
        : curDist;

      const gx = lVal - rVal;
      const gz = uVal - dVal;
      const gLen = Math.hypot(gx, gz);
      if (gLen > 1e-4) {
        const ugx = gx / gLen;
        const ugz = gz / gLen;
        // Adopt smooth gradient only if it agrees with steepest downhill and does not point into a blocked cell
        if (ugx * vx + ugz * vz > 0.35) {
          const checkX = cx + (ugx > 0.25 ? 1 : ugx < -0.25 ? -1 : 0);
          const checkZ = cz + (ugz > 0.25 ? 1 : ugz < -0.25 ? -1 : 0);
          if (grid.isWalkable(checkX, checkZ)) {
            vx = ugx;
            vz = ugz;
          }
        }
      }

      vectors[idx * 2] = Math.round(clamp(vx, -1, 1) * 127);
      vectors[idx * 2 + 1] = Math.round(clamp(vz, -1, 1) * 127);
    }

    return this;
  }

  /**
   * Sample O(1) unit XZ flow direction at world position (x, z), with bilinear smoothing
   * across walkable neighbors and automatic escape fallback if inside a blocked cell.
   */
  sample(x: number, z: number, out?: [number, number]): [number, number] {
    const res: [number, number] = out ?? [0, 0];
    const grid = this.grid;
    const width = this.width;
    const depth = this.depth;
    const cs = grid.cellSize;

    const cxRaw = Math.floor((x - grid.originX) / cs);
    const czRaw = Math.floor((z - grid.originZ) / cs);

    // Out of bounds: steer straight back toward the nearest grid boundary
    if (cxRaw < 0 || cxRaw >= width || czRaw < 0 || czRaw >= depth) {
      const clampedCx = clamp(cxRaw, 0, width - 1);
      const clampedCz = clamp(czRaw, 0, depth - 1);
      const tx = grid.originX + (clampedCx + 0.5) * cs;
      const tz = grid.originZ + (clampedCz + 0.5) * cs;
      const dx = tx - x;
      const dz = tz - z;
      const len = Math.hypot(dx, dz);
      if (len > 1e-6) {
        res[0] = dx / len;
        res[1] = dz / len;
      } else {
        res[0] = 0;
        res[1] = 0;
      }
      return res;
    }

    const idx = czRaw * width + cxRaw;
    const dist = this.integration[idx];

    if (dist === 0) {
      res[0] = 0;
      res[1] = 0;
      return res;
    }

    // Blocked or unreachable cell: use precomputed neighbor escape vector or expanding ring search
    if (dist === FLOW_UNREACHABLE) {
      const qx = this.vectors[idx * 2];
      const qz = this.vectors[idx * 2 + 1];
      if (qx !== 0 || qz !== 0) {
        const len = Math.hypot(qx, qz);
        res[0] = qx / len;
        res[1] = qz / len;
        return res;
      }

      let bestDist = FLOW_UNREACHABLE;
      let bestCx = -1;
      let bestCz = -1;
      for (let r = 1; r <= 3; r++) {
        for (let dz = -r; dz <= r; dz++) {
          const nz = czRaw + dz;
          if (nz < 0 || nz >= depth) continue;
          for (let dx = -r; dx <= r; dx++) {
            if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
            const nx = cxRaw + dx;
            if (nx < 0 || nx >= width) continue;
            const nDist = this.integration[nz * width + nx];
            if (nDist < bestDist) {
              bestDist = nDist;
              bestCx = nx;
              bestCz = nz;
            }
          }
        }
        if (bestCx !== -1) break;
      }

      if (bestCx !== -1) {
        const tx = grid.originX + (bestCx + 0.5) * cs;
        const tz = grid.originZ + (bestCz + 0.5) * cs;
        const dx = tx - x;
        const dz = tz - z;
        const len = Math.hypot(dx, dz);
        if (len > 1e-6) {
          res[0] = dx / len;
          res[1] = dz / len;
          return res;
        }
      }

      res[0] = 0;
      res[1] = 0;
      return res;
    }

    // Bilinear interpolation across surrounding walkable cell centers
    const fx = (x - grid.originX) / cs - 0.5;
    const fz = (z - grid.originZ) / cs - 0.5;
    const x0 = Math.floor(fx);
    const z0 = Math.floor(fz);
    const tx = fx - x0;
    const tz = fz - z0;

    let sumX = 0;
    let sumZ = 0;
    let weightSum = 0;

    const accum = (cx: number, cz: number, w: number): void => {
      if (w <= 0 || cx < 0 || cx >= width || cz < 0 || cz >= depth) return;
      const cIdx = cz * width + cx;
      if (this.integration[cIdx] === FLOW_UNREACHABLE) return;
      const vx = this.vectors[cIdx * 2];
      const vz = this.vectors[cIdx * 2 + 1];
      if (vx === 0 && vz === 0) return;
      sumX += (vx / 127) * w;
      sumZ += (vz / 127) * w;
      weightSum += w;
    };

    accum(x0, z0, (1 - tx) * (1 - tz));
    accum(x0 + 1, z0, tx * (1 - tz));
    accum(x0, z0 + 1, (1 - tx) * tz);
    accum(x0 + 1, z0 + 1, tx * tz);

    if (weightSum > 0) {
      const len = Math.hypot(sumX, sumZ);
      if (len > 1e-4) {
        res[0] = sumX / len;
        res[1] = sumZ / len;
        return res;
      }
    }

    // Fallback directly to primary cell's exact vector
    const px = this.vectors[idx * 2];
    const pz = this.vectors[idx * 2 + 1];
    const pLen = Math.hypot(px, pz);
    if (pLen > 0) {
      res[0] = px / pLen;
      res[1] = pz / pLen;
    } else {
      res[0] = 0;
      res[1] = 0;
    }
    return res;
  }

  /** Return world-unit shortest traversal distance from (x, z) to the nearest goal (Infinity if unreachable). */
  getDistance(x: number, z: number): number {
    const [cx, cz] = this.grid.worldToCell(x, z);
    if (!this.grid.inBounds(cx, cz)) return Infinity;
    const raw = this.integration[cz * this.width + cx];
    if (raw === FLOW_UNREACHABLE) return Infinity;
    return (raw / COST_SCALE) * this.grid.cellSize;
  }
}

/** Build an O(1) crowd navigation FlowField for one or more goal positions. */
export function buildFlowField(grid: NavGrid, goal: Vec3 | Vec3[]): FlowField {
  return new FlowField(grid).rebuild(goal);
}

// ============================================================================
// Steering & Flocking Helpers (Pure XZ / 3D Zero-DOM Math)
// ============================================================================

/** Reynolds Seek steering force toward `target`, clamped to `maxForce`. */
export function steerSeek(
  pos: Vec3,
  vel: Vec3,
  target: Vec3,
  maxSpeed: number,
  maxForce: number,
): Vec3 {
  const dx = target[0] - pos[0];
  const dy = target[1] - pos[1];
  const dz = target[2] - pos[2];
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-6 || maxSpeed <= 0 || maxForce <= 0) return [0, 0, 0];

  const inv = maxSpeed / dist;
  return vec3ClampLen(
    [dx * inv - vel[0], dy * inv - vel[1], dz * inv - vel[2]],
    maxForce,
  );
}

/** Reynolds Arrive steering force that smoothly decelerates within `slowRadius` of `target`. */
export function steerArrive(
  pos: Vec3,
  vel: Vec3,
  target: Vec3,
  maxSpeed: number,
  maxForce: number,
  slowRadius: number,
): Vec3 {
  if (maxForce <= 0) return [0, 0, 0];
  const dx = target[0] - pos[0];
  const dy = target[1] - pos[1];
  const dz = target[2] - pos[2];
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-6 || maxSpeed <= 0) {
    return vec3ClampLen([-vel[0], -vel[1], -vel[2]], maxForce);
  }

  const desiredSpeed =
    slowRadius > 1e-6 && dist < slowRadius ? maxSpeed * (dist / slowRadius) : maxSpeed;
  const inv = desiredSpeed / dist;
  return vec3ClampLen(
    [dx * inv - vel[0], dy * inv - vel[1], dz * inv - vel[2]],
    maxForce,
  );
}

/**
 * Cast forward + side feeler rays against a NavGrid to compute an XZ obstacle avoidance steering force.
 */
export function steerAvoidObstacles(
  pos: Vec3,
  vel: Vec3,
  grid: NavGrid,
  lookahead: number,
  maxForce: number,
): Vec3 {
  const speed = Math.hypot(vel[0], vel[2]);
  if (speed < 1e-5 || lookahead <= 0 || maxForce <= 0) return [0, 0, 0];

  const fwdX = vel[0] / speed;
  const fwdZ = vel[2] / speed;
  // Right-handed Y-up XZ right vector perpendicular to forward
  const rightX = -fwdZ;
  const rightZ = fwdX;

  const cos30 = 0.8660254037844387;
  const sin30 = 0.5;
  const leftDirX = fwdX * cos30 - rightX * sin30;
  const leftDirZ = fwdZ * cos30 - rightZ * sin30;
  const rightDirX = fwdX * cos30 + rightX * sin30;
  const rightDirZ = fwdZ * cos30 + rightZ * sin30;

  const step = Math.max(0.1, Math.min(grid.cellSize * 0.45, lookahead * 0.25));

  const castFeeler = (dirX: number, dirZ: number, len: number): number => {
    for (let d = step; d <= len + 1e-5; d += step) {
      const dist = d < len ? d : len;
      const sx = pos[0] + dirX * dist;
      const sz = pos[2] + dirZ * dist;
      const [cx, cz] = grid.worldToCell(sx, sz);
      if (!grid.isWalkable(cx, cz)) {
        return dist;
      }
    }
    return -1;
  };

  const whiskerLen = lookahead * 0.75;
  const centerHit = castFeeler(fwdX, fwdZ, lookahead);
  const leftHit = castFeeler(leftDirX, leftDirZ, whiskerLen);
  const rightHit = castFeeler(rightDirX, rightDirZ, whiskerLen);

  let fx = 0;
  let fz = 0;

  if (centerHit >= 0) {
    const urgency = 1 - centerHit / lookahead;
    const hitX = pos[0] + fwdX * centerHit;
    const hitZ = pos[2] + fwdZ * centerHit;
    const [cx, cz] = grid.worldToCell(hitX, hitZ);
    const cellCenterX = grid.originX + (cx + 0.5) * grid.cellSize;
    const cellCenterZ = grid.originZ + (cz + 0.5) * grid.cellSize;

    // Push away from blocked cell center plus strong lateral steer toward the clearer side
    let awayX = hitX - cellCenterX;
    let awayZ = hitZ - cellCenterZ;
    const awayLen = Math.hypot(awayX, awayZ);
    if (awayLen > 1e-4) {
      awayX /= awayLen;
      awayZ /= awayLen;
    } else {
      awayX = -fwdX;
      awayZ = -fwdZ;
    }

    const leftClear = leftHit < 0 ? whiskerLen : leftHit;
    const rightClear = rightHit < 0 ? whiskerLen : rightHit;
    const sideSign = rightClear >= leftClear ? 1 : -1;

    const weight = (0.6 + urgency) * maxForce;
    fx += (awayX * 0.55 - fwdX * 0.35 + rightX * sideSign * 0.9) * weight;
    fz += (awayZ * 0.55 - fwdZ * 0.35 + rightZ * sideSign * 0.9) * weight;
  }

  if (leftHit >= 0) {
    const w = (1 - leftHit / whiskerLen) * maxForce * 0.85;
    fx += rightX * w;
    fz += rightZ * w;
  }

  if (rightHit >= 0) {
    const w = (1 - rightHit / whiskerLen) * maxForce * 0.85;
    fx -= rightX * w;
    fz -= rightZ * w;
  }

  if (fx === 0 && fz === 0) return [0, 0, 0];
  return vec3ClampLen([fx, 0, fz], maxForce);
}

export interface FlockAgent {
  pos: Vec3;
  vel: Vec3;
}

export interface FlockOptions {
  separationRadius?: number;
  alignRadius?: number;
  cohesionRadius?: number;
  separationWeight?: number;
  alignWeight?: number;
  cohesionWeight?: number;
  maxSpeed?: number;
  maxForce?: number;
}

/**
 * Combined Reynolds flocking steering force (separation + alignment + cohesion),
 * compatible with both 2D XZ ground crowds and 3D flying swarms.
 */
export function steerFlock(
  agent: FlockAgent,
  neighbors: readonly FlockAgent[],
  opts: FlockOptions = {},
): Vec3 {
  const sepR = Math.max(0, opts.separationRadius ?? 2.0);
  const aliR = Math.max(0, opts.alignRadius ?? 4.5);
  const cohR = Math.max(0, opts.cohesionRadius ?? 6.0);
  const sepW = opts.separationWeight ?? 1.5;
  const aliW = opts.alignWeight ?? 1.0;
  const cohW = opts.cohesionWeight ?? 1.0;
  const maxSpeed = opts.maxSpeed ?? 6.0;
  const maxForce = opts.maxForce ?? 10.0;

  if (maxForce <= 0 || neighbors.length === 0) return [0, 0, 0];

  const sepR2 = sepR * sepR;
  const aliR2 = aliR * aliR;
  const cohR2 = cohR * cohR;

  let sepX = 0, sepY = 0, sepZ = 0, sepCount = 0;
  let aliX = 0, aliY = 0, aliZ = 0, aliCount = 0;
  let cohX = 0, cohY = 0, cohZ = 0, cohCount = 0;

  const ax = agent.pos[0];
  const ay = agent.pos[1];
  const az = agent.pos[2];

  for (let i = 0; i < neighbors.length; i++) {
    const other = neighbors[i];
    if (other === agent) continue;

    const dx = ax - other.pos[0];
    const dy = ay - other.pos[1];
    const dz = az - other.pos[2];
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < 1e-10) continue;

    if (d2 < sepR2) {
      const invD2 = 1 / d2;
      sepX += dx * invD2;
      sepY += dy * invD2;
      sepZ += dz * invD2;
      sepCount++;
    }
    if (d2 < aliR2) {
      aliX += other.vel[0];
      aliY += other.vel[1];
      aliZ += other.vel[2];
      aliCount++;
    }
    if (d2 < cohR2) {
      cohX += other.pos[0];
      cohY += other.pos[1];
      cohZ += other.pos[2];
      cohCount++;
    }
  }

  let totalX = 0;
  let totalY = 0;
  let totalZ = 0;

  if (sepCount > 0 && sepW > 0) {
    const len = Math.hypot(sepX, sepY, sepZ);
    if (len > 1e-6) {
      const inv = maxSpeed / len;
      const f = vec3ClampLen(
        [sepX * inv - agent.vel[0], sepY * inv - agent.vel[1], sepZ * inv - agent.vel[2]],
        maxForce,
      );
      totalX += f[0] * sepW;
      totalY += f[1] * sepW;
      totalZ += f[2] * sepW;
    }
  }

  if (aliCount > 0 && aliW > 0) {
    const avgX = aliX / aliCount;
    const avgY = aliY / aliCount;
    const avgZ = aliZ / aliCount;
    const len = Math.hypot(avgX, avgY, avgZ);
    if (len > 1e-6) {
      const inv = maxSpeed / len;
      const f = vec3ClampLen(
        [avgX * inv - agent.vel[0], avgY * inv - agent.vel[1], avgZ * inv - agent.vel[2]],
        maxForce,
      );
      totalX += f[0] * aliW;
      totalY += f[1] * aliW;
      totalZ += f[2] * aliW;
    }
  }

  if (cohCount > 0 && cohW > 0) {
    const f = steerSeek(
      agent.pos,
      agent.vel,
      [cohX / cohCount, cohY / cohCount, cohZ / cohCount],
      maxSpeed,
      maxForce,
    );
    totalX += f[0] * cohW;
    totalY += f[1] * cohW;
    totalZ += f[2] * cohW;
  }

  return vec3ClampLen([totalX, totalY, totalZ], maxForce);
}

// ============================================================================
// Serializable Finite State Machine (StateMachine<TContext>)
// ============================================================================

export interface StateDef<TContext = unknown> {
  onEnter?(ctx: TContext, prevState: string, fsm: StateMachine<TContext>): void;
  /** Optional update callback; returning a state name string automatically transitions to it. */
  onUpdate?(ctx: TContext, dt: number, fsm: StateMachine<TContext>): string | void;
  onExit?(ctx: TContext, nextState: string, fsm: StateMachine<TContext>): void;
}

export interface StateMachineSnapshot {
  current: string;
  elapsed: number;
}

/** Deterministic, JSON-serializable Finite State Machine for game AI agents and bosses. */
export class StateMachine<TContext = undefined> {
  public context: TContext;
  private states = new Map<string, StateDef<TContext>>();
  private _current = "";
  private _elapsed = 0;

  constructor(context?: TContext, initialState?: string) {
    this.context = context as TContext;
    if (initialState) this._current = initialState;
  }

  get current(): string {
    return this._current;
  }

  get elapsed(): number {
    return this._elapsed;
  }

  addState(name: string, def: StateDef<TContext>): this {
    this.states.set(name, def);
    return this;
  }

  hasState(name: string): boolean {
    return this.states.has(name);
  }

  transition(name: string, force = false): void {
    const nextDef = this.states.get(name);
    if (!nextDef) {
      throw new Error(`Unknown StateMachine state "${name}".`);
    }
    if (this._current === name && !force) return;

    const prev = this._current;
    const prevDef = prev ? this.states.get(prev) : undefined;
    prevDef?.onExit?.(this.context, name, this);

    this._current = name;
    this._elapsed = 0;
    nextDef.onEnter?.(this.context, prev, this);
  }

  step(dt: number): void {
    const safeDt = Math.max(0, dt);
    if (!this._current) return;
    const def = this.states.get(this._current);
    if (!def) return;

    this._elapsed += safeDt;
    const stateBefore = this._current;
    const next = def.onUpdate?.(this.context, safeDt, this);
    if (
      typeof next === "string" &&
      next.length > 0 &&
      this._current === stateBefore &&
      next !== this._current
    ) {
      this.transition(next);
    }
  }

  serialize(): StateMachineSnapshot {
    return {
      current: this._current,
      elapsed: this._elapsed,
    };
  }

  restore(snap: StateMachineSnapshot): void {
    if (snap.current && !this.states.has(snap.current)) {
      throw new Error(`Cannot restore unknown StateMachine state "${snap.current}".`);
    }
    this._current = snap.current;
    this._elapsed = Math.max(0, snap.elapsed);
  }
}

// ============================================================================
// Serializable Behavior Tree (BehaviorTree<TContext>)
// ============================================================================

export type BTStatus = "success" | "failure" | "running";

export type BTParallelPolicy =
  | "require-all"
  | "require-one"
  | { success?: "all" | "one"; failure?: "all" | "one" };

export type BTNode<TContext = unknown> =
  | { kind: "selector"; id: string; children: BTNode<TContext>[] }
  | { kind: "sequence"; id: string; children: BTNode<TContext>[] }
  | { kind: "parallel"; id: string; children: BTNode<TContext>[]; policy: BTParallelPolicy }
  | { kind: "inverter"; id: string; child: BTNode<TContext> }
  | { kind: "repeater"; id: string; child: BTNode<TContext>; count: number }
  | { kind: "cooldown"; id: string; child: BTNode<TContext>; cooldownSec: number }
  | { kind: "condition"; id: string; fn: (ctx: TContext, dt: number) => boolean }
  | { kind: "action"; id: string; fn: (ctx: TContext, dt: number) => BTStatus };

export interface BTSnapshot {
  runningIndices: Record<string, number>;
  repeatCounts: Record<string, number>;
  cooldowns: Record<string, number>;
  parallelStates: Record<string, Array<BTStatus | "idle">>;
}

export function btSelector<TContext = unknown>(
  id: string,
  children: BTNode<TContext>[],
): BTNode<TContext> {
  return { kind: "selector", id, children };
}

export function btSequence<TContext = unknown>(
  id: string,
  children: BTNode<TContext>[],
): BTNode<TContext> {
  return { kind: "sequence", id, children };
}

export function btParallel<TContext = unknown>(
  id: string,
  children: BTNode<TContext>[],
  policy: BTParallelPolicy = "require-all",
): BTNode<TContext> {
  return { kind: "parallel", id, children, policy };
}

export function btInverter<TContext = unknown>(
  id: string,
  child: BTNode<TContext>,
): BTNode<TContext> {
  return { kind: "inverter", id, child };
}

export function btRepeater<TContext = unknown>(
  id: string,
  child: BTNode<TContext>,
  count: number,
): BTNode<TContext> {
  return { kind: "repeater", id, child, count };
}

export function btCooldown<TContext = unknown>(
  id: string,
  child: BTNode<TContext>,
  cooldownSec: number,
): BTNode<TContext> {
  return { kind: "cooldown", id, child, cooldownSec: Math.max(0, cooldownSec) };
}

export function btCondition<TContext = unknown>(
  id: string,
  fn: (ctx: TContext, dt: number) => boolean,
): BTNode<TContext> {
  return { kind: "condition", id, fn };
}

export function btAction<TContext = unknown>(
  id: string,
  fn: (ctx: TContext, dt: number) => BTStatus,
): BTNode<TContext> {
  return { kind: "action", id, fn };
}

/**
 * Deterministic, JSON-serializable Behavior Tree runtime.
 * Preserves running child indices, repeat counts, parallel child statuses,
 * and cooldown timers cleanly across `serialize()` / `restore()` save-load cycles.
 */
export class BehaviorTree<TContext = unknown> {
  public readonly root: BTNode<TContext>;
  private runningIndices = new Map<string, number>();
  private repeatCounts = new Map<string, number>();
  private cooldowns = new Map<string, number>();
  private parallelStates = new Map<string, Array<BTStatus | "idle">>();

  constructor(root: BTNode<TContext>) {
    this.root = root;
  }

  /** Advance all active cooldown timers by `dt` and evaluate the root node. */
  tick(ctx: TContext, dt: number): BTStatus {
    const safeDt = Math.max(0, dt);
    if (safeDt > 0 && this.cooldowns.size > 0) {
      for (const [id, rem] of this.cooldowns.entries()) {
        const next = rem - safeDt;
        if (next <= 1e-6) {
          this.cooldowns.delete(id);
        } else {
          this.cooldowns.set(id, next);
        }
      }
    }
    return this.evalNode(this.root, ctx, safeDt);
  }

  /** Reset all execution state (running indices, repeat counts, cooldowns, and parallel states). */
  reset(): void {
    this.runningIndices.clear();
    this.repeatCounts.clear();
    this.cooldowns.clear();
    this.parallelStates.clear();
  }

  serialize(): BTSnapshot {
    const runningIndices: Record<string, number> = {};
    for (const [k, v] of this.runningIndices.entries()) runningIndices[k] = v;

    const repeatCounts: Record<string, number> = {};
    for (const [k, v] of this.repeatCounts.entries()) repeatCounts[k] = v;

    const cooldowns: Record<string, number> = {};
    for (const [k, v] of this.cooldowns.entries()) cooldowns[k] = v;

    const parallelStates: Record<string, Array<BTStatus | "idle">> = {};
    for (const [k, v] of this.parallelStates.entries()) parallelStates[k] = [...v];

    return { runningIndices, repeatCounts, cooldowns, parallelStates };
  }

  restore(snap: BTSnapshot): void {
    this.reset();
    if (snap.runningIndices) {
      for (const [k, v] of Object.entries(snap.runningIndices)) {
        if (v > 0) this.runningIndices.set(k, v);
      }
    }
    if (snap.repeatCounts) {
      for (const [k, v] of Object.entries(snap.repeatCounts)) {
        if (v > 0) this.repeatCounts.set(k, v);
      }
    }
    if (snap.cooldowns) {
      for (const [k, v] of Object.entries(snap.cooldowns)) {
        if (v > 1e-6) this.cooldowns.set(k, v);
      }
    }
    if (snap.parallelStates) {
      for (const [k, v] of Object.entries(snap.parallelStates)) {
        this.parallelStates.set(k, [...v]);
      }
    }
  }

  private resetSubtreeProgress(node: BTNode<TContext>): void {
    switch (node.kind) {
      case "selector":
      case "sequence":
        this.runningIndices.delete(node.id);
        for (const c of node.children) this.resetSubtreeProgress(c);
        break;
      case "parallel":
        this.parallelStates.delete(node.id);
        for (const c of node.children) this.resetSubtreeProgress(c);
        break;
      case "repeater":
        this.repeatCounts.delete(node.id);
        this.resetSubtreeProgress(node.child);
        break;
      case "inverter":
      case "cooldown":
        // Preserve active cooldown timers when parent aborts; only reset child progress
        this.resetSubtreeProgress(node.child);
        break;
      case "condition":
      case "action":
        break;
    }
  }

  private evalNode(node: BTNode<TContext>, ctx: TContext, dt: number): BTStatus {
    switch (node.kind) {
      case "condition":
        return node.fn(ctx, dt) ? "success" : "failure";

      case "action":
        return node.fn(ctx, dt);

      case "inverter": {
        const st = this.evalNode(node.child, ctx, dt);
        if (st === "success") return "failure";
        if (st === "failure") return "success";
        return "running";
      }

      case "sequence": {
        const startIdx = this.runningIndices.get(node.id) ?? 0;
        for (let i = startIdx; i < node.children.length; i++) {
          const st = this.evalNode(node.children[i], ctx, dt);
          if (st === "running") {
            this.runningIndices.set(node.id, i);
            return "running";
          }
          if (st === "failure") {
            this.runningIndices.delete(node.id);
            return "failure";
          }
        }
        this.runningIndices.delete(node.id);
        return "success";
      }

      case "selector": {
        const startIdx = this.runningIndices.get(node.id) ?? 0;
        for (let i = startIdx; i < node.children.length; i++) {
          const st = this.evalNode(node.children[i], ctx, dt);
          if (st === "running") {
            this.runningIndices.set(node.id, i);
            return "running";
          }
          if (st === "success") {
            this.runningIndices.delete(node.id);
            return "success";
          }
        }
        this.runningIndices.delete(node.id);
        return "failure";
      }

      case "parallel": {
        const count = node.children.length;
        if (count === 0) return "success";

        let statuses = this.parallelStates.get(node.id);
        if (!statuses || statuses.length !== count) {
          statuses = new Array<BTStatus | "idle">(count).fill("idle");
          this.parallelStates.set(node.id, statuses);
        }

        let successCount = 0;
        let failureCount = 0;
        for (let i = 0; i < count; i++) {
          if (statuses[i] === "idle" || statuses[i] === "running") {
            statuses[i] = this.evalNode(node.children[i], ctx, dt);
          }
          if (statuses[i] === "success") successCount++;
          else if (statuses[i] === "failure") failureCount++;
        }

        let successMode: "all" | "one";
        let failureMode: "all" | "one";
        if (node.policy === "require-one") {
          successMode = "one";
          failureMode = "all";
        } else if (node.policy === "require-all") {
          successMode = "all";
          failureMode = "one";
        } else {
          successMode = node.policy.success ?? "all";
          failureMode = node.policy.failure ?? "one";
        }

        const succMet = successMode === "one" ? successCount >= 1 : successCount === count;
        const failMet = failureMode === "all" ? failureCount === count : failureCount >= 1;

        const finish = (result: BTStatus): BTStatus => {
          for (let i = 0; i < count; i++) {
            if (statuses![i] === "running") {
              this.resetSubtreeProgress(node.children[i]);
            }
          }
          this.parallelStates.delete(node.id);
          return result;
        };

        if (successMode === "one") {
          if (succMet) return finish("success");
          if (failMet) return finish("failure");
        } else {
          if (failMet) return finish("failure");
          if (succMet) return finish("success");
        }

        return "running";
      }

      case "repeater": {
        if (node.count === 0) {
          this.repeatCounts.delete(node.id);
          return "success";
        }

        const infinite = node.count < 0 || !Number.isFinite(node.count);
        const st = this.evalNode(node.child, ctx, dt);

        if (st === "running") return "running";
        if (st === "failure") {
          this.repeatCounts.delete(node.id);
          return "failure";
        }

        const completed = (this.repeatCounts.get(node.id) ?? 0) + 1;
        if (!infinite && completed >= node.count) {
          this.repeatCounts.delete(node.id);
          return "success";
        }
        this.repeatCounts.set(node.id, completed);
        return "running";
      }

      case "cooldown": {
        const rem = this.cooldowns.get(node.id) ?? 0;
        if (rem > 1e-6) return "failure";

        const st = this.evalNode(node.child, ctx, dt);
        if (st === "success" && node.cooldownSec > 0) {
          this.cooldowns.set(node.id, node.cooldownSec);
        }
        return st;
      }
    }
  }
}
