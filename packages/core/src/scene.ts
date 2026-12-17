/**
 * Patchable SceneIR, Deterministic Clock, Snapshot/Restore, Hierarchical Sockets,
 * and Unified Spatial Queries (1:1 parity with GPU terrain & voxel volumes).
 */

import {
  clamp,
  mat4AssetToLocal,
  mat4FromTRS,
  mat4Invert,
  mat4Mul,
  mat4TransformDir,
  mat4TransformPoint,
  normalizeScale3,
  vec3Norm,
} from "./math.js";
import { CsrAabbGridXZ, StaticPointGridXZ } from "./spatial.js";
import type {
  EntityState,
  Quat,
  RaycastFilter,
  SceneDocument,
  ScenePatchOp,
  ShadowMapOptions,
  SpatialHit,
  TerrainState,
  Vec3,
  VolumeAsset,
  WeatherState,
  WindState,
} from "./types.js";
import { createDefaultWeather, createDefaultWind } from "./wind.js";

const IDENTITY_QUAT: Quat = [0, 0, 0, 1];
const ONE_SCALE: Vec3 = [1, 1, 1];
const MAX_HIERARCHY_DEPTH = 10;

function entityMaxScale(scale: number | Vec3): number {
  if (typeof scale === "number") return Math.abs(scale);
  return Math.max(Math.abs(scale[0]), Math.abs(scale[1]), Math.abs(scale[2]));
}

function computeAssetBoundR(ent: EntityState, asset: VolumeAsset, maxSc: number): number {
  const bendPad = ent.bend ? Math.hypot(ent.bend[0], ent.bend[1]) : 0;
  const rx = Math.max(Math.abs(asset.pivot[0]), Math.abs(asset.w - asset.pivot[0])) + bendPad;
  const ry = Math.max(Math.abs(asset.pivot[1]), Math.abs(asset.l - asset.pivot[1])) + bendPad;
  const rz = Math.max(Math.abs(asset.pivot[2]), Math.abs(asset.h - asset.pivot[2]));
  return Math.hypot(rx, ry, rz) * asset.voxelScale * maxSc * 1.12;
}

// Sin-free Dave Hoskins 2D hash (bit-consistent across JS & every WebGL2 mobile/desktop GPU)
function hash21(px: number, py: number): number {
  let x = (px * 0.1031) % 1; if (x < 0) x += 1;
  let y = (py * 0.1030) % 1; if (y < 0) y += 1;
  const d = x * (y + 33.33) + y * (x + 33.33);
  x += d; y += d;
  let r = ((x + y) * x) % 1;
  if (r < 0) r += 1;
  return r;
}

function valueNoise2D(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash21(ix, iy);
  const b = hash21(ix + 1, iy);
  const c = hash21(ix, iy + 1);
  const d = hash21(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/**
 * Exact CPU twin of the GPU island archipelago heightfield shader.
 * Returns elevation >= 0 (0.0 = ocean surface, > 0 = island land/cliffs).
 */
export function sampleTerrainHeight(x: number, z: number, terrain: TerrainState): number {
  if (!terrain.enabled) return 0;
  const sc = terrain.scale;
  const sx = x * sc + terrain.seed * 17.31;
  const sz = z * sc + terrain.seed * 31.17;

  let amp = 0.54;
  let freq = 1.0;
  let sum = 0.0;
  for (let i = 0; i < 4; i++) {
    sum += amp * valueNoise2D(sx * freq, sz * freq);
    freq *= 2.07;
    amp *= 0.48;
  }

  // Sculpt broad oceanic channels between organic islands
  const raw = sum - 0.53;
  if (raw <= 0) return 0;
  let h = Math.pow(raw / 0.47, 1.32) * terrain.maxHeight;
  if (terrain.terraceSteps > 0) {
    const step = terrain.maxHeight / terrain.terraceSteps;
    const band = Math.floor(h / step);
    const frac = (h / step) - band;
    // Keep low beach shelf > 0 so coastline aligns 1:1 with surf foam, then terrace upward cleanly
    const smoothFrac = clamp((frac - 0.76) / 0.24, 0, 1);
    const stepped = (band + smoothFrac * smoothFrac * (3 - 2 * smoothFrac)) * step;
    h = Math.max(Math.min(h, 0.55), stepped);
  }
  return h;
}

/**
 * Exact finite-difference surface normal matching `sampleTerrainHeight()` 1:1.
 * Useful for aligning vehicles, foliage, and character controllers to terrain slope.
 */
export function sampleTerrainNormal(
  x: number,
  z: number,
  terrain: TerrainState,
  eps = 0.35,
): Vec3 {
  if (!terrain.enabled) return [0, 1, 0];
  const hL = sampleTerrainHeight(x - eps, z, terrain);
  const hR = sampleTerrainHeight(x + eps, z, terrain);
  const hD = sampleTerrainHeight(x, z - eps, terrain);
  const hU = sampleTerrainHeight(x, z + eps, terrain);
  return vec3Norm([hL - hR, 2 * eps, hD - hU]);
}

export function createDefaultScene(seed = 7): SceneDocument {
  return {
    version: 1,
    seed,
    time: 0,
    tick: 0,
    style: "arcade-8bit",
    aaMode: "voxel-dda",
    samples: 4,
    camera: {
      mode: "chase",
      pos: [0, 26, 42],
      target: [0, 18, 0],
      up: [0, 1, 0],
      fovDeg: 52,
      orthoSize: 28,
      near: 0.4,
      far: 650,
    },
    lighting: {
      sunAzimuthDeg: 38,
      sunElevationDeg: 54,
      timeOfDay: 0.0,
      fogDensity: 0.35,
      shadeStyle: "toon-aa",
      outlineWidth: 0.85,
      selfShadow: true,
    },
    terrain: {
      enabled: true,
      seed,
      maxHeight: 16,
      scale: 0.0085,
      waveTime: 0,
      terraceSteps: 6,
    },
    splitCompare: {
      enabled: false,
      splitX: 0.5,
      leftMode: "legacy",
      rightMode: "voxel-dda",
    },
    debugOverlay: "none",
    entities: [],
    ribbons: [],
  };
}

function cloneValue<T>(v: T): T {
  if (v === null || typeof v !== "object") return v;
  if (Array.isArray(v)) {
    const out = new Array(v.length);
    for (let i = 0; i < v.length; i++) out[i] = cloneValue(v[i]);
    return out as unknown as T;
  }
  const src = v as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(src)) out[k] = cloneValue(src[k]);
  return out as T;
}

function setByPath(obj: Record<string, unknown>, path: string, value: unknown): void {
  const parts = path.split(".").filter(Boolean);
  if (parts.length === 0) return;
  let cur: Record<string, unknown> = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const k = parts[i];
    if (cur[k] == null || typeof cur[k] !== "object") {
      cur[k] = {};
    }
    cur = cur[k] as Record<string, unknown>;
  }
  cur[parts[parts.length - 1]] = value;
}

/**
 * Stateful, patchable, deterministic SceneWorld with Undo/Redo, Snapshot/Restore,
 * Asset Registry (hot-swappable), Socket Queries, and Voxel Raycasting.
 */
export class SceneWorld {
  public doc: SceneDocument;
  private assets = new Map<string, VolumeAsset>();
  private entityIndex = new Map<string, number>();
  private indexedEntitiesRef: EntityState[] | null = null;
  private undoStack: string[] = [];
  private redoStack: string[] = [];
  private maxHistory = 64;
  private onAssetChangeListeners: Array<(assetId: string) => void> = [];
  private onAssetRemoveListeners: Array<(assetId: string) => void> = [];
  private scratchEntMat = new Float32Array(16);
  private scratchA2lMat = new Float32Array(16);
  private scratchRayV2w = new Float32Array(16);
  private scratchRayW2v = new Float32Array(16);
  private scratchLocalMats: Float32Array[] = [];
  private scratchParentMats: Float32Array[] = [];
  private scratchSockMats: Float32Array[] = [];
  private scratchSockA2lMats: Float32Array[] = [];
  private scratchTempMats: Float32Array[] = [];
  private scratchScaleVecs: Vec3[] = [];
  private staticRevision = 0;
  private staticPointGrid = new StaticPointGridXZ();
  private staticPointGridEntityCount = -1;
  private staticPointGridEntitiesRef: EntityState[] | null = null;
  private staticPointGridCellSize = 8;
  private staticAabbGrid = new CsrAabbGridXZ();
  private staticAabbMovers = new Uint32Array(0);
  private staticAabbMoverCount = 0;
  private staticAabbRevision = -1;
  private staticAabbEntityCount = -1;
  private staticAabbEntitiesRef: EntityState[] | null = null;
  private staticAabbMinXs = new Float32Array(0);
  private staticAabbMinZs = new Float32Array(0);
  private staticAabbMaxXs = new Float32Array(0);
  private staticAabbMaxZs = new Float32Array(0);
  private staticAabbResult: { grid: CsrAabbGridXZ; movers: Uint32Array; moverCount: number } = {
    grid: this.staticAabbGrid,
    movers: this.staticAabbMovers,
    moverCount: 0,
  };

  constructor(initial?: {
    seed?: number;
    style?: SceneDocument["style"];
    aaMode?: SceneDocument["aaMode"];
    samples?: SceneDocument["samples"];
    camera?: Partial<SceneDocument["camera"]>;
    lighting?: Partial<SceneDocument["lighting"]>;
    terrain?: Partial<SceneDocument["terrain"]>;
    splitCompare?: Partial<SceneDocument["splitCompare"]>;
    entities?: SceneDocument["entities"];
    ribbons?: SceneDocument["ribbons"];
    wind?: Partial<WindState>;
    weather?: Partial<WeatherState>;
    pushers?: SceneDocument["pushers"];
    focusCutouts?: SceneDocument["focusCutouts"];
    foliageFields?: SceneDocument["foliageFields"];
    billboards?: SceneDocument["billboards"];
    blinkTable?: SceneDocument["blinkTable"];
    shadows?: ShadowMapOptions;
  }) {
    const base = createDefaultScene(initial?.seed ?? 7);
    const merged: SceneDocument = {
      ...base,
      ...initial,
      camera: { ...base.camera, ...initial?.camera },
      lighting: { ...base.lighting, ...initial?.lighting },
      terrain: { ...base.terrain, ...initial?.terrain },
      splitCompare: { ...base.splitCompare, ...initial?.splitCompare },
      wind: initial?.wind ? { ...createDefaultWind(), ...initial.wind } : undefined,
      weather: initial?.weather ? { ...createDefaultWeather(), ...initial.weather } : undefined,
    };
    if (!initial?.wind) delete merged.wind;
    if (!initial?.weather) delete merged.weather;
    this.doc = merged;
    for (let i = 0; i <= MAX_HIERARCHY_DEPTH; i++) {
      this.scratchLocalMats.push(new Float32Array(16));
      this.scratchParentMats.push(new Float32Array(16));
      this.scratchSockMats.push(new Float32Array(16));
      this.scratchSockA2lMats.push(new Float32Array(16));
      this.scratchTempMats.push(new Float32Array(16));
      this.scratchScaleVecs.push([1, 1, 1]);
    }
    this.rebuildEntityIndex();
  }

  private rebuildEntityIndex(): void {
    this.entityIndex.clear();
    const list = this.doc.entities;
    for (let i = 0; i < list.length; i++) {
      this.entityIndex.set(list[i].id, i);
    }
    this.indexedEntitiesRef = list;
  }

  /** Register or hot-swap a VolumeAsset in place (emits GPU re-upload notification). */
  registerAsset(asset: VolumeAsset): void {
    this.assets.set(asset.id, asset);
    this.staticRevision++;
    for (const fn of this.onAssetChangeListeners) fn(asset.id);
  }

  /** Unregister a VolumeAsset and notify attached renderers to release its GPU textures. */
  unregisterAsset(id: string): boolean {
    const removed = this.assets.delete(id);
    if (removed) {
      this.staticRevision++;
      for (const fn of this.onAssetRemoveListeners) fn(id);
    }
    return removed;
  }

  /** Mark static entity spatial acceleration grids dirty after in-place static entity mutations. */
  markStaticDirty(): void {
    this.staticRevision++;
  }

  /**
   * Lazily built 2D XZ CSR point grid over static unparented entities (`ent.static === true && !ent.parentId`).
   * Automatically rebuilds when `staticRevision`, entity count, entity array reference, or `cellSize` changes.
   */
  getStaticGrid(cellSize?: number): StaticPointGridXZ {
    const ents = this.doc.entities;
    const targetCell = cellSize ?? this.staticPointGridCellSize;
    if (
      this.staticPointGrid.revision !== this.staticRevision ||
      this.staticPointGridEntityCount !== ents.length ||
      this.staticPointGridEntitiesRef !== ents ||
      targetCell !== this.staticPointGridCellSize
    ) {
      this.staticPointGridCellSize = targetCell;
      this.staticPointGrid.rebuild(
        ents,
        (ent) => {
          const asset = this.assets.get(ent.assetId);
          return asset ? computeAssetBoundR(ent, asset, entityMaxScale(ent.scale)) : 0;
        },
        targetCell,
      );
      this.staticPointGrid.revision = this.staticRevision;
      this.staticPointGridEntityCount = ents.length;
      this.staticPointGridEntitiesRef = ents;
    }
    return this.staticPointGrid;
  }

  /**
   * Lazily built multi-cell XZ AABB CSR grid over static unparented entities plus a dense `movers` index list.
   * Indices emitted by `grid` and stored in `movers` map directly into `world.doc.entities`.
   */
  getStaticAabbGrid(): { grid: CsrAabbGridXZ; movers: Uint32Array; moverCount: number } {
    const ents = this.doc.entities;
    const n = ents.length;
    if (
      this.staticAabbRevision !== this.staticRevision ||
      this.staticAabbEntityCount !== n ||
      this.staticAabbEntitiesRef !== ents
    ) {
      if (this.staticAabbMinXs.length < n) {
        let cap = Math.max(32, this.staticAabbMinXs.length);
        while (cap < n) cap *= 2;
        this.staticAabbMinXs = new Float32Array(cap);
        this.staticAabbMinZs = new Float32Array(cap);
        this.staticAabbMaxXs = new Float32Array(cap);
        this.staticAabbMaxZs = new Float32Array(cap);
      }
      if (this.staticAabbMovers.length < n) {
        let cap = Math.max(32, this.staticAabbMovers.length);
        while (cap < n) cap *= 2;
        this.staticAabbMovers = new Uint32Array(cap);
      }
      const minXs = this.staticAabbMinXs;
      const minZs = this.staticAabbMinZs;
      const maxXs = this.staticAabbMaxXs;
      const maxZs = this.staticAabbMaxZs;
      const movers = this.staticAabbMovers;
      let moverCount = 0;

      for (let i = 0; i < n; i++) {
        const ent = ents[i];
        if (ent.static === true && !ent.parentId) {
          const asset = this.assets.get(ent.assetId);
          if (asset) {
            const r = computeAssetBoundR(ent, asset, entityMaxScale(ent.scale));
            minXs[i] = ent.pos[0] - r;
            maxXs[i] = ent.pos[0] + r;
            minZs[i] = ent.pos[2] - r;
            maxZs[i] = ent.pos[2] + r;
          } else {
            minXs[i] = 1;
            maxXs[i] = -1;
            minZs[i] = 1;
            maxZs[i] = -1;
          }
        } else {
          minXs[i] = 1;
          maxXs[i] = -1;
          minZs[i] = 1;
          maxZs[i] = -1;
          movers[moverCount++] = i;
        }
      }

      this.staticAabbGrid.rebuild(minXs, minZs, maxXs, maxZs, n, 4);
      this.staticAabbMoverCount = moverCount;
      this.staticAabbRevision = this.staticRevision;
      this.staticAabbEntityCount = n;
      this.staticAabbEntitiesRef = ents;
      this.staticAabbResult.grid = this.staticAabbGrid;
      this.staticAabbResult.movers = this.staticAabbMovers;
      this.staticAabbResult.moverCount = this.staticAabbMoverCount;
    }
    return this.staticAabbResult;
  }

  getAsset(id: string): VolumeAsset | undefined {
    return this.assets.get(id);
  }

  listAssets(): VolumeAsset[] {
    return Array.from(this.assets.values());
  }

  onAssetChange(listener: (assetId: string) => void): () => void {
    this.onAssetChangeListeners.push(listener);
    return () => {
      const i = this.onAssetChangeListeners.indexOf(listener);
      if (i >= 0) this.onAssetChangeListeners.splice(i, 1);
    };
  }

  onAssetRemove(listener: (assetId: string) => void): () => void {
    this.onAssetRemoveListeners.push(listener);
    return () => {
      const i = this.onAssetRemoveListeners.indexOf(listener);
      if (i >= 0) this.onAssetRemoveListeners.splice(i, 1);
    };
  }

  /** O(1) entity lookup by ID (auto-resyncs if `world.doc.entities` was mutated directly). */
  getEntity(id: string): EntityState | undefined {
    const list = this.doc.entities;
    const idx = this.entityIndex.get(id);
    if (idx !== undefined && idx < list.length && list[idx].id === id) {
      return list[idx];
    }
    if (idx !== undefined || this.indexedEntitiesRef !== list || this.entityIndex.size !== list.length) {
      this.rebuildEntityIndex();
      const syncedIdx = this.entityIndex.get(id);
      return syncedIdx !== undefined ? list[syncedIdx] : undefined;
    }
    return undefined;
  }

  /** Return all entities matching a given metadata tag. */
  getEntitiesByTag(tag: string): EntityState[] {
    const out: EntityState[] = [];
    for (const ent of this.doc.entities) {
      if (ent.tag === tag) out.push(ent);
    }
    return out;
  }

  /** Apply surgical JSON patches (used by both Studio UI and Frontier AI agents/MCP). */
  applyPatch(ops: ScenePatchOp[], recordUndo = true): void {
    if (recordUndo) {
      this.undoStack.push(this.snapshot());
      if (this.undoStack.length > this.maxHistory) this.undoStack.shift();
      this.redoStack.length = 0;
    }

    for (const op of ops) {
      if (op.op === "set") {
        setByPath(this.doc as unknown as Record<string, unknown>, op.path, op.value);
        if (op.path === "entities" || op.path.startsWith("entities.")) {
          this.rebuildEntityIndex();
          this.staticRevision++;
        }
      } else if (op.op === "spawn") {
        const existing = this.getEntity(op.entity.id);
        const cloned = cloneValue(op.entity);
        if (existing) {
          const idx = this.entityIndex.get(op.entity.id)!;
          this.doc.entities[idx] = cloned;
        } else {
          this.entityIndex.set(cloned.id, this.doc.entities.length);
          this.doc.entities.push(cloned);
          this.indexedEntitiesRef = this.doc.entities;
        }
        this.staticRevision++;
      } else if (op.op === "remove") {
        if (op.cascade) {
          const toRemove = new Set<string>([op.entityId]);
          let grew = true;
          while (grew) {
            grew = false;
            for (const ent of this.doc.entities) {
              if (!toRemove.has(ent.id) && ent.parentId && toRemove.has(ent.parentId)) {
                toRemove.add(ent.id);
                grew = true;
              }
            }
          }
          this.doc.entities = this.doc.entities.filter((e) => !toRemove.has(e.id));
        } else {
          // Detach direct children gracefully at their resolved world position so they never teleport to origin
          for (const ent of this.doc.entities) {
            if (ent.parentId === op.entityId) {
              const wm = this.getEntityWorldMatrix(ent.id, 0, this.scratchTempMats[0]);
              ent.pos = [wm[12], wm[13], wm[14]];
              delete ent.parentId;
              delete ent.parentSocket;
            }
          }
          this.doc.entities = this.doc.entities.filter((e) => e.id !== op.entityId);
        }
        this.rebuildEntityIndex();
        this.staticRevision++;
      } else if (op.op === "updateEntity") {
        const ent = this.getEntity(op.entityId);
        if (ent) {
          const wasStatic = ent.static === true;
          Object.assign(ent, cloneValue(op.patch));
          if (wasStatic || ent.static === true) {
            this.staticRevision++;
          }
        }
      }
    }
  }

  undo(): boolean {
    const prev = this.undoStack.pop();
    if (!prev) return false;
    this.redoStack.push(this.snapshot());
    this.restore(prev);
    return true;
  }

  redo(): boolean {
    const next = this.redoStack.pop();
    if (!next) return false;
    this.undoStack.push(this.snapshot());
    this.restore(next);
    return true;
  }

  /** Advance deterministic fixed-step simulation clock. */
  stepClock(dt: number): void {
    this.doc.tick += 1;
    this.doc.time += dt;
    this.doc.terrain.waveTime += dt;
  }

  /** Deterministic JSON snapshot of complete SceneIR state for scrubbing/replay. */
  snapshot(): string {
    return JSON.stringify(this.doc);
  }

  restore(snap: string): void {
    this.doc = JSON.parse(snap) as SceneDocument;
    this.rebuildEntityIndex();
    this.staticRevision++;
  }

  /**
   * Compute full entity world matrix (resolving parent & socket hierarchy) with zero heap allocations
   * when `out` is supplied. Honors per-axis `scale: Vec3` and `SocketDef.rot`.
   */
  getEntityWorldMatrix(entityId: string, depth = 0, out?: Float32Array): Float32Array {
    const target = out ?? new Float32Array(16);
    const ent = this.getEntity(entityId);
    if (!ent || depth >= MAX_HIERARCHY_DEPTH) {
      return mat4FromTRS([0, 0, 0], IDENTITY_QUAT, ONE_SCALE, target);
    }
    const scaleVec = normalizeScale3(ent.scale, this.scratchScaleVecs[depth]);
    if (!ent.parentId) {
      return mat4FromTRS(ent.pos, ent.rot, scaleVec, target);
    }

    const localM = mat4FromTRS(ent.pos, ent.rot, scaleVec, this.scratchLocalMats[depth]);
    const parent = this.getEntity(ent.parentId);
    if (!parent) {
      target.set(localM);
      return target;
    }
    const parentM = this.getEntityWorldMatrix(ent.parentId, depth + 1, this.scratchParentMats[depth]);

    if (ent.parentSocket) {
      const pAsset = this.assets.get(parent.assetId);
      const sock = pAsset?.sockets[ent.parentSocket];
      if (pAsset && sock) {
        const a2l = mat4AssetToLocal(pAsset.pivot, pAsset.voxelScale, this.scratchSockA2lMats[depth]);
        const sockLocal = mat4TransformPoint(a2l, sock.pos);
        const sockM = mat4FromTRS(sockLocal, sock.rot ?? IDENTITY_QUAT, ONE_SCALE, this.scratchSockMats[depth]);
        const parentSockM = mat4Mul(parentM, sockM, this.scratchTempMats[depth]);
        return mat4Mul(parentSockM, localM, target);
      }
    }
    return mat4Mul(parentM, localM, target);
  }

  /** Matrix mapping asset voxel coords [0..W, 0..L, 0..H] directly to World coords. Pass `out` for zero-GC rendering. */
  getVoxelToWorldMatrix(entity: EntityState, out?: Float32Array): Float32Array | null {
    const asset = this.assets.get(entity.assetId);
    if (!asset) return null;
    const entM = this.getEntityWorldMatrix(entity.id, 0, this.scratchEntMat);
    const a2l = mat4AssetToLocal(asset.pivot, asset.voxelScale, this.scratchA2lMat);
    return mat4Mul(entM, a2l, out ?? new Float32Array(16));
  }

  /** Query exact world position of a named semantic socket on an entity (e.g. "wingtipL", "cockpitCam"). */
  getSocketWorldPos(entityId: string, socketName: string): Vec3 | null {
    const ent = this.getEntity(entityId);
    if (!ent) return null;
    const asset = this.assets.get(ent.assetId);
    const sock = asset?.sockets[socketName];
    if (!asset || !sock) return null;
    const v2w = this.getVoxelToWorldMatrix(ent, this.scratchRayV2w);
    if (!v2w) return null;
    return mat4TransformPoint(v2w, sock.pos);
  }

  /** Query normalized world-space direction of a named semantic socket (defaults to asset +Y nose). */
  getSocketWorldDir(entityId: string, socketName: string): Vec3 | null {
    const ent = this.getEntity(entityId);
    if (!ent) return null;
    const asset = this.assets.get(ent.assetId);
    const sock = asset?.sockets[socketName];
    if (!asset || !sock) return null;
    const v2w = this.getVoxelToWorldMatrix(ent, this.scratchRayV2w);
    if (!v2w) return null;
    return vec3Norm(mat4TransformDir(v2w, sock.dir ?? [0, 1, 0]));
  }

  /** Query terrain height matching the GPU archipelago shader 1:1. */
  sampleTerrainHeight(x: number, z: number): number {
    return sampleTerrainHeight(x, z, this.doc.terrain);
  }

  /** Query terrain surface normal matching `sampleTerrainHeight()` 1:1. */
  sampleTerrainNormal(x: number, z: number, eps = 0.35): Vec3 {
    return sampleTerrainNormal(x, z, this.doc.terrain, eps);
  }

  /**
   * Exact 3D voxel-DDA spatial raycast against all visible entities in the scene.
   * Accelerated via static AABB CSR grid DDA + bounding-sphere reject, matches rendered pixels 1:1,
   * honors `EntityState.sliceClip`, non-uniform scale normals, `VolumeAsset.occupancyBits`, and filters.
   */
  raycastEntities(
    roWorld: Vec3,
    rdWorldRaw: Vec3,
    maxDist = 500,
    filter?: RaycastFilter,
  ): SpatialHit | null {
    const rdWorld = vec3Norm(rdWorldRaw);
    let best: SpatialHit | null = null;
    const eps = 1e-6;
    const ignoreSet = filter?.ignoreIds
      ? filter.ignoreIds instanceof Set
        ? filter.ignoreIds
        : new Set(filter.ignoreIds)
      : null;
    const reqTag = filter?.tag;

    const testEntity = (ent: EntityState): void => {
      if (ent.visible === false) return;
      if (ignoreSet && ignoreSet.has(ent.id)) return;
      if (reqTag !== undefined && ent.tag !== reqTag) return;
      const asset = this.assets.get(ent.assetId);
      if (!asset) return;

      const useBits = asset.rgba.length === 0 && asset.occupancyBits !== undefined;
      if (!useBits && asset.rgba.length === 0) return;

      const clipMin = ent.sliceClip ? clamp(ent.sliceClip[0], 0, 1) : 0;
      const clipMax = ent.sliceClip ? clamp(ent.sliceClip[1], 0, 1) : 1;
      const zMinF = clipMin * asset.h;
      const zMaxF = clipMax * asset.h;
      if (zMaxF <= zMinF + 1e-4) return;

      // Bounding-sphere reject BEFORE computing voxel-to-world matrix or mat4Invert
      let entM: Float32Array | null = null;
      let cx = ent.pos[0];
      let cy = ent.pos[1];
      let cz = ent.pos[2];
      let maxSc = entityMaxScale(ent.scale);
      if (ent.parentId) {
        entM = this.getEntityWorldMatrix(ent.id, 0, this.scratchEntMat);
        cx = entM[12];
        cy = entM[13];
        cz = entM[14];
        maxSc = Math.max(
          Math.hypot(entM[0], entM[1], entM[2]),
          Math.hypot(entM[4], entM[5], entM[6]),
          Math.hypot(entM[8], entM[9], entM[10]),
        );
      }
      const boundR = computeAssetBoundR(ent, asset, maxSc);
      const ocx = cx - roWorld[0];
      const ocy = cy - roWorld[1];
      const ocz = cz - roWorld[2];
      const proj = ocx * rdWorld[0] + ocy * rdWorld[1] + ocz * rdWorld[2];
      const curMax = best ? best.distance : maxDist;
      if (proj + boundR < 0 || proj - boundR > curMax) return;
      const d2 = ocx * ocx + ocy * ocy + ocz * ocz - proj * proj;
      if (d2 > boundR * boundR) return;

      const izMin = clamp(Math.floor(zMinF), 0, asset.h - 1);
      const izMax = clamp(Math.ceil(zMaxF) - 1, 0, asset.h - 1);

      let v2w: Float32Array | null;
      if (entM !== null) {
        const a2l = mat4AssetToLocal(asset.pivot, asset.voxelScale, this.scratchA2lMat);
        v2w = mat4Mul(entM, a2l, this.scratchRayV2w);
      } else {
        v2w = this.getVoxelToWorldMatrix(ent, this.scratchRayV2w);
      }
      if (!v2w) return;
      const w2v = mat4Invert(v2w, this.scratchRayW2v);

      const ro = mat4TransformPoint(w2v, roWorld);
      const rd = mat4TransformDir(w2v, rdWorld);
      const invX = Math.abs(rd[0]) > eps ? 1 / rd[0] : 1e20;
      const invY = Math.abs(rd[1]) > eps ? 1 / rd[1] : 1e20;
      const invZ = Math.abs(rd[2]) > eps ? 1 / rd[2] : 1e20;

      const tx0 = (0 - ro[0]) * invX, tx1 = (asset.w - ro[0]) * invX;
      const ty0 = (0 - ro[1]) * invY, ty1 = (asset.l - ro[1]) * invY;
      const tz0 = (zMinF - ro[2]) * invZ, tz1 = (zMaxF - ro[2]) * invZ;

      const tminX = Math.min(tx0, tx1), tmaxX = Math.max(tx0, tx1);
      const tminY = Math.min(ty0, ty1), tmaxY = Math.max(ty0, ty1);
      const tminZ = Math.min(tz0, tz1), tmaxZ = Math.max(tz0, tz1);

      const tEnter = Math.max(tminX, tminY, tminZ, 0);
      const tExit = Math.min(tmaxX, tmaxY, tmaxZ, best ? best.distance : maxDist);
      if (tExit <= tEnter + 1e-4) return;

      const te = tEnter + 1e-4;
      const px = ro[0] + rd[0] * te;
      const py = ro[1] + rd[1] * te;
      const pz = ro[2] + rd[2] * te;

      let ix = clamp(Math.floor(px), 0, asset.w - 1);
      let iy = clamp(Math.floor(py), 0, asset.l - 1);
      let iz = clamp(Math.floor(pz), izMin, izMax);

      const stepX = rd[0] > eps ? 1 : rd[0] < -eps ? -1 : 0;
      const stepY = rd[1] > eps ? 1 : rd[1] < -eps ? -1 : 0;
      const stepZ = rd[2] > eps ? 1 : rd[2] < -eps ? -1 : 0;

      const tdx = stepX !== 0 ? Math.abs(invX) : 1e20;
      const tdy = stepY !== 0 ? Math.abs(invY) : 1e20;
      const tdz = stepZ !== 0 ? Math.abs(invZ) : 1e20;

      let tmx = stepX !== 0 ? (ix + (stepX > 0 ? 1 : 0) - px) * invX : 1e20;
      let tmy = stepY !== 0 ? (iy + (stepY > 0 ? 1 : 0) - py) * invY : 1e20;
      let tmz = stepZ !== 0 ? (iz + (stepZ > 0 ? 1 : 0) - pz) * invZ : 1e20;

      let nLocal: Vec3 = [0, 0, 1];
      if (tminX >= tminY && tminX >= tminZ) nLocal = [-stepX || 1, 0, 0];
      else if (tminY >= tminX && tminY >= tminZ) nLocal = [0, -stepY || 1, 0];
      else nLocal = [0, 0, -stepZ || 1];

      let tCur = 0;
      const area = asset.w * asset.l;
      const maxSteps = asset.w + asset.l + asset.h + 2;
      const occBits = useBits ? asset.occupancyBits! : null;
      const rgba = asset.rgba;

      for (let s = 0; s < maxSteps; s++) {
        const idx = iz * area + iy * asset.w + ix;
        const solid = occBits !== null
          ? ((occBits[idx >>> 5] >>> (idx & 31)) & 1) !== 0
          : rgba[idx * 4 + 3] >= 128;
        if (solid) {
          const hitDist = te + tCur;
          if (!best || hitDist < best.distance) {
            const hitWorld: Vec3 = [
              roWorld[0] + rdWorld[0] * hitDist,
              roWorld[1] + rdWorld[1] * hitDist,
              roWorld[2] + rdWorld[2] * hitDist,
            ];
            // Inverse-transpose normal transform (transpose of upper 3x3 of w2v) handles non-uniform scale accurately
            const worldNormal = vec3Norm([
              w2v[0] * nLocal[0] + w2v[1] * nLocal[1] + w2v[2] * nLocal[2],
              w2v[4] * nLocal[0] + w2v[5] * nLocal[1] + w2v[6] * nLocal[2],
              w2v[8] * nLocal[0] + w2v[9] * nLocal[1] + w2v[10] * nLocal[2],
            ]);
            best = {
              entityId: ent.id,
              distance: hitDist,
              point: hitWorld,
              normal: worldNormal,
              voxel: [ix, iy, iz],
            };
          }
          break;
        }
        if (tmx <= tmy && tmx <= tmz) {
          tCur = tmx; ix += stepX; tmx += tdx; nLocal = [-stepX, 0, 0];
        } else if (tmy <= tmz) {
          tCur = tmy; iy += stepY; tmy += tdy; nLocal = [0, -stepY, 0];
        } else {
          tCur = tmz; iz += stepZ; tmz += tdz; nLocal = [0, 0, -stepZ];
        }
        if (ix < 0 || ix >= asset.w || iy < 0 || iy >= asset.l || iz < izMin || iz > izMax) break;
        if (te + tCur > tExit) break;
      }
    };

    const ents = this.doc.entities;
    const { grid, movers, moverCount } = this.getStaticAabbGrid();
    for (let i = 0; i < moverCount; i++) {
      testEntity(ents[movers[i]]);
    }

    if (grid.cols > 0 && grid.rows > 0) {
      const segLen = Number.isFinite(maxDist) ? maxDist : 1e6;
      const x0 = roWorld[0];
      const z0 = roWorld[2];
      const x1 = x0 + rdWorld[0] * segLen;
      const z1 = z0 + rdWorld[2] * segLen;
      grid.forEachAlongSegment(x0, z0, x1, z1, 0, 0, (idx) => {
        testEntity(ents[idx]);
      });
    }

    return best;
  }
}
