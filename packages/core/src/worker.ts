/**
 * Zero-dependency Web Worker Pool for off-main-thread volumetric asset compilation
 * (.vox parsing, slice strips, animated strip grids, 3D EDT SDF generation).
 * Transfers TypedArray buffers zero-copy without SharedArrayBuffer (100% compatible with itch.io / standard hosting),
 * and transparently falls back to microtask-yielded synchronous execution in Node.js or restricted CSP.
 */

import {
  loadAnimatedStripGridPixels,
  type AnimatedStripGridOptions,
  type SpriteStackClip,
} from "./animator-core.js";
import {
  loadSliceStripPixels,
  parseVox,
  type SliceStripOptions,
  type VoxParseOptions,
} from "./parsers.js";
import type { VolumeAsset } from "./types.js";
import { createVolumeAsset, type CreateVolumeAssetOptions } from "./volume.js";

export type VolumeWorkerRequest =
  | { id: number; kind: "vox"; buffer: ArrayBuffer; opts: VoxParseOptions }
  | {
      id: number;
      kind: "slices";
      pixels: Uint8Array | Uint8ClampedArray;
      width: number;
      height: number;
      opts: SliceStripOptions;
    }
  | {
      id: number;
      kind: "animGrid";
      pixels: Uint8Array | Uint8ClampedArray;
      width: number;
      height: number;
      opts: AnimatedStripGridOptions;
    }
  | { id: number; kind: "volume"; opts: CreateVolumeAssetOptions };

export type VolumeWorkerResponse =
  | { id: number; ok: true; kind: "asset"; asset: VolumeAsset }
  | { id: number; ok: true; kind: "clip"; clip: SpriteStackClip }
  | { id: number; ok: false; error: string };

/** Collect unique transferable ArrayBuffers owned by a VolumeAsset (deduplicated to avoid DataCloneError). */
export function collectVolumeTransferables(asset: VolumeAsset, into?: Set<ArrayBuffer>): ArrayBuffer[] {
  const set = into ?? new Set<ArrayBuffer>();
  const add = (view?: ArrayBufferView) => {
    if (view && view.buffer instanceof ArrayBuffer) set.add(view.buffer);
  };
  add(asset.rgba);
  add(asset.sdfF32);
  add(asset.sdfU8);
  add(asset.normAo);
  add(asset.emisU8);
  add(asset.materialU8);
  add(asset.uvPhaseU8);
  return Array.from(set);
}

/**
 * Worker-side message handler. Drop into any bundled module Worker in 3 lines:
 *   import { handleVolumeWorkerMessage } from "@aastack/core/worker";
 *   self.onmessage = (e) => handleVolumeWorkerMessage(e.data, (msg, xfer) => self.postMessage(msg, xfer));
 */
export function handleVolumeWorkerMessage(
  req: VolumeWorkerRequest,
  post: (res: VolumeWorkerResponse, transfer: ArrayBuffer[]) => void,
): void {
  try {
    if (req.kind === "vox") {
      const asset = parseVox(req.buffer, req.opts);
      post({ id: req.id, ok: true, kind: "asset", asset }, collectVolumeTransferables(asset));
    } else if (req.kind === "slices") {
      const asset = loadSliceStripPixels(req.pixels, req.width, req.height, req.opts);
      post({ id: req.id, ok: true, kind: "asset", asset }, collectVolumeTransferables(asset));
    } else if (req.kind === "animGrid") {
      const clip = loadAnimatedStripGridPixels(req.pixels, req.width, req.height, req.opts);
      const set = new Set<ArrayBuffer>();
      for (const f of clip.frames) collectVolumeTransferables(f, set);
      post({ id: req.id, ok: true, kind: "clip", clip }, Array.from(set));
    } else {
      const asset = createVolumeAsset(req.opts);
      post({ id: req.id, ok: true, kind: "asset", asset }, collectVolumeTransferables(asset));
    }
  } catch (err) {
    post({ id: req.id, ok: false, error: err instanceof Error ? err.message : String(err) }, []);
  }
}

export interface VolumeWorkerPoolOptions {
  /** Maximum concurrent workers (default min(4, hardwareConcurrency - 1)). */
  maxWorkers?: number;
  /** Optional module Worker script URL (e.g. from Vite `new URL("./worker.ts", import.meta.url)`). */
  workerUrl?: string | URL;
}

export interface VolumeWorkerPool {
  readonly mode: "worker" | "sync";
  readonly maxWorkers: number;
  compileVox(buffer: ArrayBuffer, opts: VoxParseOptions): Promise<VolumeAsset>;
  compileSliceStrip(
    pixels: Uint8Array | Uint8ClampedArray,
    width: number,
    height: number,
    opts: SliceStripOptions,
  ): Promise<VolumeAsset>;
  compileAnimatedGrid(
    pixels: Uint8Array | Uint8ClampedArray,
    width: number,
    height: number,
    opts: AnimatedStripGridOptions,
  ): Promise<SpriteStackClip>;
  compileVolume(opts: CreateVolumeAssetOptions): Promise<VolumeAsset>;
  dispose(): void;
}

interface PendingJob {
  req: VolumeWorkerRequest;
  transfer: ArrayBuffer[];
  resolve: (value: VolumeAsset | SpriteStackClip) => void;
  reject: (err: Error) => void;
}

export function createVolumeWorkerPool(opts: VolumeWorkerPoolOptions = {}): VolumeWorkerPool {
  const hw = typeof navigator !== "undefined" && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 2;
  const maxWorkers = Math.max(1, Math.min(8, opts.maxWorkers ?? Math.max(1, Math.min(4, hw - 1))));
  const canUseWorkers = Boolean(opts.workerUrl && typeof Worker !== "undefined");

  const workers: Array<{ worker: Worker; busy: boolean; activeId: number | null }> = [];
  const pending = new Map<number, PendingJob>();
  const queue: PendingJob[] = [];
  let nextId = 1;
  let disposed = false;

  const pumpQueue = () => {
    if (disposed || !canUseWorkers) return;
    while (queue.length > 0) {
      let slot = workers.find((w) => !w.busy);
      if (!slot && workers.length < maxWorkers && opts.workerUrl) {
        try {
          const worker = new Worker(opts.workerUrl, { type: "module" });
          const created = { worker, busy: false, activeId: null as number | null };
          worker.onmessage = (ev: MessageEvent<VolumeWorkerResponse>) => {
            const msg = ev.data;
            created.busy = false;
            created.activeId = null;
            const job = pending.get(msg.id);
            if (job) {
              pending.delete(msg.id);
              if (msg.ok) {
                job.resolve(msg.kind === "asset" ? msg.asset : msg.clip);
              } else {
                job.reject(new Error(msg.error));
              }
            }
            pumpQueue();
          };
          worker.onerror = (ev: ErrorEvent) => {
            const aid = created.activeId;
            created.busy = false;
            created.activeId = null;
            if (aid !== null) {
              const job = pending.get(aid);
              if (job) {
                pending.delete(aid);
                job.reject(new Error(ev.message || "Volume worker error"));
              }
            }
            pumpQueue();
          };
          workers.push(created);
          slot = created;
        } catch {
          break;
        }
      }
      if (!slot) break;
      const job = queue.shift()!;
      slot.busy = true;
      slot.activeId = job.req.id;
      pending.set(job.req.id, job);
      slot.worker.postMessage(job.req, job.transfer);
    }
  };

  const runJob = <T extends VolumeAsset | SpriteStackClip>(
    req: VolumeWorkerRequest,
    transfer: ArrayBuffer[],
  ): Promise<T> => {
    if (disposed) return Promise.reject(new Error("VolumeWorkerPool has been disposed."));
    if (!canUseWorkers) {
      // Microtask-yielded sync fallback for Node.js, headless tests, or zero-config single-file bundles
      return Promise.resolve().then(() => {
        if (req.kind === "vox") return parseVox(req.buffer, req.opts) as T;
        if (req.kind === "slices") return loadSliceStripPixels(req.pixels, req.width, req.height, req.opts) as T;
        if (req.kind === "animGrid") {
          return loadAnimatedStripGridPixels(req.pixels, req.width, req.height, req.opts) as T;
        }
        return createVolumeAsset(req.opts) as T;
      });
    }
    return new Promise<T>((resolve, reject) => {
      queue.push({
        req,
        transfer,
        resolve: resolve as (v: VolumeAsset | SpriteStackClip) => void,
        reject,
      });
      pumpQueue();
    });
  };

  return {
    mode: canUseWorkers ? "worker" : "sync",
    maxWorkers,
    compileVox(buffer, parseOpts) {
      const id = nextId++;
      // Transfer a copy if caller might reuse buffer, or direct when unique; copy keeps caller safe
      const copy = buffer.slice(0);
      return runJob<VolumeAsset>({ id, kind: "vox", buffer: copy, opts: parseOpts }, [copy]);
    },
    compileSliceStrip(pixels, width, height, stripOpts) {
      const id = nextId++;
      const copy = new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength).slice();
      return runJob<VolumeAsset>({ id, kind: "slices", pixels: copy, width, height, opts: stripOpts }, [copy.buffer]);
    },
    compileAnimatedGrid(pixels, width, height, gridOpts) {
      const id = nextId++;
      const copy = new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength).slice();
      return runJob<SpriteStackClip>(
        { id, kind: "animGrid", pixels: copy, width, height, opts: gridOpts },
        [copy.buffer],
      );
    },
    compileVolume(volOpts) {
      const id = nextId++;
      const rgbaCopy = new Uint8Array(volOpts.rgba);
      const transfer: ArrayBuffer[] = [rgbaCopy.buffer];
      const nextOpts: CreateVolumeAssetOptions = { ...volOpts, rgba: rgbaCopy };
      if (volOpts.explicitSdf) {
        const sdfCopy = new Float32Array(volOpts.explicitSdf);
        nextOpts.explicitSdf = sdfCopy;
        transfer.push(sdfCopy.buffer);
      }
      if (volOpts.explicitEmissive) {
        const emisCopy = new Uint8Array(volOpts.explicitEmissive);
        nextOpts.explicitEmissive = emisCopy;
        transfer.push(emisCopy.buffer);
      }
      if (volOpts.explicitMaterial) {
        const matCopy = new Uint8Array(volOpts.explicitMaterial);
        nextOpts.explicitMaterial = matCopy;
        transfer.push(matCopy.buffer);
      }
      if (volOpts.explicitUvPhase) {
        const uvCopy = new Uint8Array(volOpts.explicitUvPhase);
        nextOpts.explicitUvPhase = uvCopy;
        transfer.push(uvCopy.buffer);
      }
      return runJob<VolumeAsset>({ id, kind: "volume", opts: nextOpts }, transfer);
    },
    dispose() {
      disposed = true;
      for (const w of workers) w.worker.terminate();
      workers.length = 0;
      for (const j of queue) j.reject(new Error("VolumeWorkerPool disposed."));
      queue.length = 0;
      for (const j of pending.values()) j.reject(new Error("VolumeWorkerPool disposed."));
      pending.clear();
    },
  };
}
