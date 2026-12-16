/**
 * Unified Asset Pipeline, Manifest Preloader, Ref-Counted Scopes, VRAM LRU Cache,
 * and Zero-Dependency Tiled (.tmj) / LDtk (.ldtk) Tilemap Normalizer for @aastack/core/assets.
 */

import type { AnimatedStripGridOptions, SpriteStackClip } from "./animator-core.js";
import { loadAnimatedStripGridPixels } from "./animator-core.js";
import { loadSliceStripPixels, parseVox } from "./parsers.js";
import type { SceneWorld } from "./scene.js";
import type { SocketDef, Vec3, VolumeAsset } from "./types.js";
import type { VolumeWorkerPool } from "./worker.js";

export interface NormalizedTileLayer {
  name: string;
  width: number;
  height: number;
  /** Row-major tile IDs (0 = empty, >0 = 1-based tile ID). */
  tiles: Int32Array;
  opacity: number;
  visible: boolean;
}

export interface NormalizedMapObject {
  id: string;
  name: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  properties: Record<string, unknown>;
}

export interface NormalizedTilemap {
  sourceFormat: "tiled" | "ldtk";
  width: number;
  height: number;
  tileWidth: number;
  tileHeight: number;
  layers: NormalizedTileLayer[];
  objects: NormalizedMapObject[];
}

/**
 * Zero-dependency normalizer converting Tiled JSON (.tmj) or LDtk (.ldtk) levels
 * into a unified tile-layer + object-spawn structure for 2.5D & isometric games.
 */
export function normalizeTilemap(raw: unknown, format: "tiled" | "ldtk" | "auto" = "auto"): NormalizedTilemap {
  if (!raw || typeof raw !== "object") {
    throw new Error("Tilemap input must be a parsed JSON object.");
  }
  const obj = raw as Record<string, unknown>;
  const detected: "tiled" | "ldtk" =
    format !== "auto"
      ? format
      : Array.isArray(obj.levels) || "__header__" in obj || Array.isArray(obj.layerInstances)
        ? "ldtk"
        : "tiled";

  if (detected === "tiled") {
    const width = Math.max(0, Number(obj.width ?? 0));
    const height = Math.max(0, Number(obj.height ?? 0));
    const tileWidth = Math.max(1, Number(obj.tilewidth ?? 16));
    const tileHeight = Math.max(1, Number(obj.tileheight ?? 16));
    const layers: NormalizedTileLayer[] = [];
    const objects: NormalizedMapObject[] = [];
    const rawLayers = Array.isArray(obj.layers) ? (obj.layers as Array<Record<string, unknown>>) : [];

    for (const layer of rawLayers) {
      const lType = String(layer.type ?? "");
      if (lType === "tilelayer") {
        const lw = Math.max(0, Number(layer.width ?? width));
        const lh = Math.max(0, Number(layer.height ?? height));
        const data = Array.isArray(layer.data) ? (layer.data as number[]) : [];
        const tiles = new Int32Array(lw * lh);
        const count = Math.min(tiles.length, data.length);
        // Strip Tiled high flip bits (0x1FFFFFFF) to preserve clean tile GIDs
        for (let i = 0; i < count; i++) tiles[i] = (data[i] | 0) & 0x1fffffff;
        layers.push({
          name: String(layer.name ?? `layer_${layers.length}`),
          width: lw,
          height: lh,
          tiles,
          opacity: typeof layer.opacity === "number" ? layer.opacity : 1,
          visible: layer.visible !== false,
        });
      } else if (lType === "objectgroup" && Array.isArray(layer.objects)) {
        for (const o of layer.objects as Array<Record<string, unknown>>) {
          const props: Record<string, unknown> = {};
          if (Array.isArray(o.properties)) {
            for (const p of o.properties as Array<Record<string, unknown>>) {
              if (typeof p.name === "string") props[p.name] = p.value;
            }
          }
          objects.push({
            id: String(o.id ?? `obj_${objects.length}`),
            name: String(o.name ?? ""),
            type: String(o.type ?? o.class ?? ""),
            x: Number(o.x ?? 0),
            y: Number(o.y ?? 0),
            width: Number(o.width ?? 0),
            height: Number(o.height ?? 0),
            properties: props,
          });
        }
      }
    }
    return { sourceFormat: "tiled", width, height, tileWidth, tileHeight, layers, objects };
  }

  // LDtk format (accepts either a root .ldtk project with levels[0] or a single level object)
  const level = Array.isArray(obj.levels) && obj.levels.length > 0
    ? (obj.levels[0] as Record<string, unknown>)
    : obj;
  const pxWid = Math.max(0, Number(level.pxWid ?? 0));
  const pxHei = Math.max(0, Number(level.pxHei ?? 0));
  const layerInstances = Array.isArray(level.layerInstances)
    ? (level.layerInstances as Array<Record<string, unknown>>)
    : [];

  let tileWidth = Math.max(1, Number(obj.defaultGridSize ?? 16));
  let tileHeight = tileWidth;
  let mapW = Math.ceil(pxWid / tileWidth);
  let mapH = Math.ceil(pxHei / tileHeight);
  const layers: NormalizedTileLayer[] = [];
  const objects: NormalizedMapObject[] = [];

  for (const li of layerInstances) {
    const gridSize = Math.max(1, Number(li.__gridSize ?? tileWidth));
    const cWid = Math.max(0, Number(li.__cWid ?? Math.ceil(pxWid / gridSize)));
    const cHei = Math.max(0, Number(li.__cHei ?? Math.ceil(pxHei / gridSize)));
    if (layers.length === 0 && cWid > 0 && cHei > 0) {
      tileWidth = gridSize;
      tileHeight = gridSize;
      mapW = cWid;
      mapH = cHei;
    }
    const lType = String(li.__type ?? "");
    const visible = li.visible !== false;
    const opacity = typeof li.__opacity === "number" ? li.__opacity : 1;
    const name = String(li.__identifier ?? `layer_${layers.length}`);

    if (lType === "Tiles" || lType === "AutoLayer" || lType === "IntGrid") {
      const tiles = new Int32Array(cWid * cHei);
      if (Array.isArray(li.intGridCsv) && li.intGridCsv.length > 0) {
        const csv = li.intGridCsv as number[];
        for (let i = 0; i < Math.min(tiles.length, csv.length); i++) tiles[i] = csv[i] | 0;
      }
      const tileList =
        (Array.isArray(li.gridTiles) && li.gridTiles.length > 0
          ? li.gridTiles
          : Array.isArray(li.autoLayerTiles)
            ? li.autoLayerTiles
            : null) as Array<Record<string, unknown>> | null;
      if (tileList) {
        for (const t of tileList) {
          const px = Array.isArray(t.px) ? (t.px as number[]) : [0, 0];
          const cx = Math.floor(px[0] / gridSize);
          const cy = Math.floor(px[1] / gridSize);
          if (cx >= 0 && cx < cWid && cy >= 0 && cy < cHei) {
            tiles[cy * cWid + cx] = (Number(t.t ?? 0) | 0) + 1;
          }
        }
      }
      layers.push({ name, width: cWid, height: cHei, tiles, opacity, visible });
    }
    if (Array.isArray(li.entityInstances)) {
      for (const ei of li.entityInstances as Array<Record<string, unknown>>) {
        const px = Array.isArray(ei.px) ? (ei.px as number[]) : [0, 0];
        const props: Record<string, unknown> = {};
        if (Array.isArray(ei.fieldInstances)) {
          for (const fi of ei.fieldInstances as Array<Record<string, unknown>>) {
            if (typeof fi.__identifier === "string") props[fi.__identifier] = fi.__value;
          }
        }
        objects.push({
          id: String(ei.iid ?? `ent_${objects.length}`),
          name: String(ei.__identifier ?? ""),
          type: String(ei.__identifier ?? ""),
          x: Number(px[0] ?? 0),
          y: Number(px[1] ?? 0),
          width: Number(ei.width ?? gridSize),
          height: Number(ei.height ?? gridSize),
          properties: props,
        });
      }
    }
  }

  return { sourceFormat: "ldtk", width: mapW, height: mapH, tileWidth, tileHeight, layers, objects };
}

export type AssetManifestEntry =
  | {
      id: string;
      kind: "vox";
      url: string;
      name?: string;
      voxelScale?: number;
      pivot?: Vec3;
      computeSdf?: boolean;
      modelIndex?: number;
      sockets?: Record<string, SocketDef>;
      scope?: string;
    }
  | {
      id: string;
      kind: "slices";
      url: string;
      slices: number;
      name?: string;
      voxelScale?: number;
      pivot?: Vec3;
      computeSdf?: boolean;
      sockets?: Record<string, SocketDef>;
      scope?: string;
    }
  | {
      id: string;
      kind: "animGrid";
      url: string;
      slices: number;
      frames: number;
      fps?: number;
      loop?: boolean;
      pingPong?: boolean;
      voxelScale?: number;
      pivot?: Vec3;
      computeSdf?: boolean;
      sockets?: Record<string, SocketDef>;
      scope?: string;
    }
  | {
      id: string;
      kind: "blueprint";
      spec?: unknown;
      url?: string;
      compiler: (spec: unknown) => VolumeAsset;
      scope?: string;
    }
  | {
      id: string;
      kind: "geofield";
      build: () => VolumeAsset | Promise<VolumeAsset>;
      scope?: string;
    }
  | { id: string; kind: "audio"; url: string; scope?: string }
  | { id: string; kind: "font"; family: string; url: string; descriptors?: Record<string, string>; scope?: string }
  | { id: string; kind: "tilemap"; format?: "tiled" | "ldtk" | "auto"; url?: string; data?: unknown; scope?: string }
  | { id: string; kind: "json"; url: string; scope?: string };

export type LoadedAssetValue =
  | VolumeAsset
  | SpriteStackClip
  | ArrayBuffer
  | NormalizedTilemap
  | unknown;

export interface ManifestProgress {
  loaded: number;
  total: number;
  fraction: number;
  lastId: string;
}

export interface LoadManifestOptions {
  concurrency?: number;
  signal?: AbortSignal;
  scope?: string;
  onProgress?: (progress: ManifestProgress) => void;
}

export interface AssetManagerOptions {
  world?: SceneWorld;
  renderer?: { evictAsset(id: string): boolean };
  /** Soft byte cap in megabytes for resident VolumeAssets (default 192 MB). */
  maxVramMB?: number;
  workerPool?: VolumeWorkerPool;
  fetcher?: typeof fetch;
}

interface CacheRecord {
  id: string;
  kind: AssetManifestEntry["kind"];
  value: LoadedAssetValue;
  bytes: number;
  scopes: Set<string>;
  lastUsed: number;
  volumeIds: string[];
}

function estimateVolumeBytes(asset: VolumeAsset): number {
  const voxels = asset.w * asset.l * asset.h;
  // Approximate resident GPU + CPU memory footprint (RGBA8 + normAo + emis + SDF)
  return voxels * (4 + 4 + (asset.materialU8 ? 2 : 1) + (asset.hasExactSdf ? 2 : 1) + (asset.uvPhaseU8 ? 4 : 0));
}

async function decodeImagePixels(blob: Blob): Promise<{ pixels: Uint8ClampedArray; width: number; height: number }> {
  if (typeof createImageBitmap === "function" && typeof OffscreenCanvas !== "undefined") {
    const bmp = await createImageBitmap(blob);
    try {
      const off = new OffscreenCanvas(bmp.width, bmp.height);
      const ctx = off.getContext("2d");
      if (!ctx) throw new Error("OffscreenCanvas 2D context unavailable.");
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(bmp, 0, 0);
      return { pixels: ctx.getImageData(0, 0, bmp.width, bmp.height).data, width: bmp.width, height: bmp.height };
    } finally {
      bmp.close();
    }
  }
  if (typeof document !== "undefined" && typeof URL !== "undefined") {
    const objUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Failed to decode image blob."));
        el.src = objUrl;
      });
      const off = document.createElement("canvas");
      off.width = img.naturalWidth;
      off.height = img.naturalHeight;
      const ctx = off.getContext("2d");
      if (!ctx) throw new Error("2D canvas context unavailable.");
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0);
      return { pixels: ctx.getImageData(0, 0, off.width, off.height).data, width: off.width, height: off.height };
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  }
  throw new Error("Image decoding requires browser createImageBitmap/OffscreenCanvas or DOM Image.");
}

export class AssetManager {
  private world?: SceneWorld;
  private renderer?: { evictAsset(id: string): boolean };
  private maxVramBytes: number;
  private workerPool?: VolumeWorkerPool;
  private fetcher: typeof fetch;
  private records = new Map<string, CacheRecord>();
  private inflight = new Map<string, Promise<LoadedAssetValue>>();
  private scopeRefs = new Map<string, number>();
  private clock = 0;

  constructor(opts: AssetManagerOptions = {}) {
    this.world = opts.world;
    this.renderer = opts.renderer;
    this.maxVramBytes = Math.max(4, opts.maxVramMB ?? 192) * 1024 * 1024;
    this.workerPool = opts.workerPool;
    this.fetcher = opts.fetcher ?? globalThis.fetch.bind(globalThis);
  }

  /** Increment reference count for a named asset scope (e.g. "level-1", "boss-room"). */
  acquireScope(scope: string): number {
    const next = (this.scopeRefs.get(scope) ?? 0) + 1;
    this.scopeRefs.set(scope, next);
    return next;
  }

  /** Decrement scope ref count; when it reaches 0, unregisters and evicts assets owned exclusively by that scope. */
  releaseScope(scope: string): number {
    const cur = this.scopeRefs.get(scope) ?? 0;
    const next = Math.max(0, cur - 1);
    if (next > 0) {
      this.scopeRefs.set(scope, next);
      return 0;
    }
    this.scopeRefs.delete(scope);
    let evicted = 0;
    for (const rec of Array.from(this.records.values())) {
      if (!rec.scopes.has(scope)) continue;
      rec.scopes.delete(scope);
      // Evict only when no active ref-counted scopes still pin this asset
      let stillPinned = false;
      for (const s of rec.scopes) {
        if ((this.scopeRefs.get(s) ?? 0) > 0) {
          stillPinned = true;
          break;
        }
      }
      if (!stillPinned && rec.scopes.size === 0) {
        this.evictRecord(rec);
        evicted++;
      }
    }
    return evicted;
  }

  private evictRecord(rec: CacheRecord): void {
    for (const vid of rec.volumeIds) {
      this.world?.unregisterAsset(vid);
      this.renderer?.evictAsset(vid);
    }
    this.records.delete(rec.id);
  }

  private enforceVramBudget(): void {
    let total = 0;
    for (const rec of this.records.values()) total += rec.bytes;
    if (total <= this.maxVramBytes) return;

    // Sort evictable (unpinned) volume records oldest-first (LRU)
    const candidates = Array.from(this.records.values())
      .filter((r) => {
        if (r.bytes <= 0) return false;
        for (const s of r.scopes) {
          if ((this.scopeRefs.get(s) ?? 0) > 0) return false;
        }
        return true;
      })
      .sort((a, b) => a.lastUsed - b.lastUsed);

    for (const rec of candidates) {
      if (total <= this.maxVramBytes) break;
      total -= rec.bytes;
      this.evictRecord(rec);
    }
  }

  private async loadOne(entry: AssetManifestEntry, signal?: AbortSignal, defaultScope?: string): Promise<LoadedAssetValue> {
    const scope = entry.scope ?? defaultScope;
    const existing = this.records.get(entry.id);
    if (existing) {
      existing.lastUsed = ++this.clock;
      if (scope) existing.scopes.add(scope);
      return existing.value;
    }

    const active = this.inflight.get(entry.id);
    if (active) {
      const val = await active;
      const rec = this.records.get(entry.id);
      if (rec && scope) rec.scopes.add(scope);
      return val;
    }

    const job = (async (): Promise<LoadedAssetValue> => {
      if (signal?.aborted) throw new Error(`Aborted loading asset "${entry.id}".`);

      let value: LoadedAssetValue;
      let bytes = 0;
      const volumeIds: string[] = [];

      if (entry.kind === "vox") {
        const res = await this.fetcher(entry.url, { signal });
        if (!res.ok) throw new Error(`Failed to fetch .vox "${entry.id}" (HTTP ${res.status}).`);
        const buf = await res.arrayBuffer();
        const opts = {
          id: entry.id,
          name: entry.name,
          voxelScale: entry.voxelScale,
          pivot: entry.pivot,
          computeSdf: entry.computeSdf,
          modelIndex: entry.modelIndex,
          sockets: entry.sockets,
        };
        const asset = this.workerPool ? await this.workerPool.compileVox(buf, opts) : parseVox(buf, opts);
        this.world?.registerAsset(asset);
        value = asset;
        bytes = estimateVolumeBytes(asset);
        volumeIds.push(asset.id);
      } else if (entry.kind === "slices") {
        const res = await this.fetcher(entry.url, { signal });
        if (!res.ok) throw new Error(`Failed to fetch slice strip "${entry.id}" (HTTP ${res.status}).`);
        const { pixels, width, height } = await decodeImagePixels(await res.blob());
        const opts = {
          id: entry.id,
          name: entry.name,
          slices: entry.slices,
          voxelScale: entry.voxelScale,
          pivot: entry.pivot,
          computeSdf: entry.computeSdf,
          sockets: entry.sockets,
        };
        const asset = this.workerPool
          ? await this.workerPool.compileSliceStrip(pixels, width, height, opts)
          : loadSliceStripPixels(pixels, width, height, opts);
        this.world?.registerAsset(asset);
        value = asset;
        bytes = estimateVolumeBytes(asset);
        volumeIds.push(asset.id);
      } else if (entry.kind === "animGrid") {
        const res = await this.fetcher(entry.url, { signal });
        if (!res.ok) throw new Error(`Failed to fetch animGrid "${entry.id}" (HTTP ${res.status}).`);
        const { pixels, width, height } = await decodeImagePixels(await res.blob());
        const opts: AnimatedStripGridOptions = {
          id: entry.id,
          slices: entry.slices,
          frames: entry.frames,
          fps: entry.fps,
          loop: entry.loop,
          pingPong: entry.pingPong,
          voxelScale: entry.voxelScale,
          pivot: entry.pivot,
          computeSdf: entry.computeSdf,
          sockets: entry.sockets,
        };
        const clip = this.workerPool
          ? await this.workerPool.compileAnimatedGrid(pixels, width, height, opts)
          : loadAnimatedStripGridPixels(pixels, width, height, opts);
        for (const frame of clip.frames) {
          this.world?.registerAsset(frame);
          bytes += estimateVolumeBytes(frame);
          volumeIds.push(frame.id);
        }
        value = clip;
      } else if (entry.kind === "blueprint") {
        let spec = entry.spec;
        if (spec === undefined && entry.url) {
          const res = await this.fetcher(entry.url, { signal });
          if (!res.ok) throw new Error(`Failed to fetch blueprint "${entry.id}" (HTTP ${res.status}).`);
          spec = await res.json();
        }
        const asset = entry.compiler(spec);
        this.world?.registerAsset(asset);
        value = asset;
        bytes = estimateVolumeBytes(asset);
        volumeIds.push(asset.id);
      } else if (entry.kind === "geofield") {
        const asset = await entry.build();
        this.world?.registerAsset(asset);
        value = asset;
        bytes = estimateVolumeBytes(asset);
        volumeIds.push(asset.id);
      } else if (entry.kind === "audio") {
        const res = await this.fetcher(entry.url, { signal });
        if (!res.ok) throw new Error(`Failed to fetch audio "${entry.id}" (HTTP ${res.status}).`);
        const buf = await res.arrayBuffer();
        value = buf;
      } else if (entry.kind === "font") {
        if (typeof FontFace !== "undefined" && typeof document !== "undefined") {
          const ff = new FontFace(entry.family, `url(${entry.url})`, entry.descriptors);
          await ff.load();
          document.fonts.add(ff);
          value = ff;
        } else {
          value = { family: entry.family, url: entry.url };
        }
      } else if (entry.kind === "tilemap") {
        let rawData = entry.data;
        if (rawData === undefined && entry.url) {
          const res = await this.fetcher(entry.url, { signal });
          if (!res.ok) throw new Error(`Failed to fetch tilemap "${entry.id}" (HTTP ${res.status}).`);
          rawData = await res.json();
        }
        value = normalizeTilemap(rawData, entry.format ?? "auto");
      } else {
        const res = await this.fetcher(entry.url, { signal });
        if (!res.ok) throw new Error(`Failed to fetch json "${entry.id}" (HTTP ${res.status}).`);
        value = await res.json();
      }

      const scopes = new Set<string>();
      if (scope) scopes.add(scope);
      this.records.set(entry.id, {
        id: entry.id,
        kind: entry.kind,
        value,
        bytes,
        scopes,
        lastUsed: ++this.clock,
        volumeIds,
      });
      this.enforceVramBudget();
      return value;
    })();

    this.inflight.set(entry.id, job);
    try {
      return await job;
    } finally {
      this.inflight.delete(entry.id);
    }
  }

  /** Load a manifest of heterogeneous assets with bounded concurrency, deduplication, cancellation, and progress. */
  async loadManifest(
    entries: AssetManifestEntry[],
    opts: LoadManifestOptions = {},
  ): Promise<Map<string, LoadedAssetValue>> {
    const results = new Map<string, LoadedAssetValue>();
    const total = entries.length;
    if (total === 0) return results;

    const concurrency = Math.max(1, Math.min(16, opts.concurrency ?? 6));
    let cursor = 0;
    let loaded = 0;

    const worker = async () => {
      while (cursor < total) {
        if (opts.signal?.aborted) throw new Error("Manifest load aborted.");
        const entry = entries[cursor++];
        const val = await this.loadOne(entry, opts.signal, opts.scope);
        results.set(entry.id, val);
        loaded++;
        opts.onProgress?.({
          loaded,
          total,
          fraction: loaded / total,
          lastId: entry.id,
        });
      }
    };

    const runners: Promise<void>[] = [];
    for (let i = 0; i < Math.min(concurrency, total); i++) runners.push(worker());
    await Promise.all(runners);
    return results;
  }

  get<T = LoadedAssetValue>(id: string): T | undefined {
    const rec = this.records.get(id);
    if (!rec) return undefined;
    rec.lastUsed = ++this.clock;
    return rec.value as T;
  }

  has(id: string): boolean {
    return this.records.has(id);
  }

  evict(id: string): boolean {
    const rec = this.records.get(id);
    if (!rec) return false;
    this.evictRecord(rec);
    return true;
  }

  getStats(): { totalAssets: number; residentVolumeMB: number; scopes: Record<string, number> } {
    let bytes = 0;
    for (const r of this.records.values()) bytes += r.bytes;
    const scopes: Record<string, number> = {};
    for (const [k, v] of this.scopeRefs.entries()) scopes[k] = v;
    return {
      totalAssets: this.records.size,
      residentVolumeMB: Number((bytes / (1024 * 1024)).toFixed(2)),
      scopes,
    };
  }

  dispose(): void {
    for (const rec of Array.from(this.records.values())) {
      this.evictRecord(rec);
    }
    this.scopeRefs.clear();
  }
}
