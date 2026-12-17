/**
 * Zero-dependency Web Worker Pool for off-main-thread volumetric asset compilation
 * (.vox parsing, slice strips, animated strip grids, 3D EDT SDF generation).
 * Transfers TypedArray buffers zero-copy without SharedArrayBuffer (100% compatible with itch.io / standard hosting),
 * and transparently falls back to microtask-yielded synchronous execution in Node.js or restricted CSP.
 */

import {
  createSpriteStackClip,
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
      frameOffset?: number;
    }
  | { id: number; kind: "volume"; opts: CreateVolumeAssetOptions };

export type VolumeWorkerResponse =
  | { id: number; ok: true; kind: "asset"; asset: VolumeAsset }
  | { id: number; ok: true; kind: "clip"; clip: SpriteStackClip }
  | { id: number; ok: false; error: string };

function compileAnimGridRange(
  gridRgba: Uint8Array | Uint8ClampedArray,
  gridWidth: number,
  gridHeight: number,
  opts: AnimatedStripGridOptions,
  frameOffset = 0,
): SpriteStackClip {
  const numFrames = opts.frames;
  if (numFrames < 1 || gridHeight % numFrames !== 0) {
    throw new Error(`Grid height ${gridHeight} is not evenly divisible by frames=${numFrames}`);
  }
  const frameH = gridHeight / numFrames;
  const frameBytes = frameH * gridWidth * 4;
  const frames: VolumeAsset[] = new Array(numFrames);

  for (let f = 0; f < numFrames; f++) {
    const absFrame = frameOffset + f;
    const sliceBuf = gridRgba.subarray(f * frameBytes, (f + 1) * frameBytes);
    frames[f] = loadSliceStripPixels(sliceBuf, gridWidth, frameH, {
      id: `${opts.id}#f${absFrame}`,
      name: `${opts.id} [frame ${absFrame}]`,
      slices: opts.slices,
      voxelScale: opts.voxelScale,
      pivot: opts.pivot,
      computeSdf: opts.computeSdf,
      skipEdgeDilation: opts.skipEdgeDilation,
      autoEmissive: opts.autoEmissive,
      sockets: opts.sockets,
    });
  }

  return createSpriteStackClip({
    id: opts.id,
    frames,
    fps: opts.fps,
    loop: opts.loop,
    pingPong: opts.pingPong,
  });
}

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
  add(asset.occupancyBits);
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
      const clip = compileAnimGridRange(req.pixels, req.width, req.height, req.opts, req.frameOffset ?? 0);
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
  /** Default transferOwnership setting when not passed per call (default false: copies input buffers to keep caller data intact). */
  transferOwnership?: boolean;
}

export interface VolumeWorkerPool {
  readonly mode: "worker" | "sync";
  readonly maxWorkers: number;
  compileVox(buffer: ArrayBuffer, opts: VoxParseOptions, transferOwnership?: boolean): Promise<VolumeAsset>;
  compileSliceStrip(
    pixels: Uint8Array | Uint8ClampedArray,
    width: number,
    height: number,
    opts: SliceStripOptions,
    transferOwnership?: boolean,
  ): Promise<VolumeAsset>;
  compileAnimatedGrid(
    pixels: Uint8Array | Uint8ClampedArray,
    width: number,
    height: number,
    opts: AnimatedStripGridOptions,
    transferOwnership?: boolean,
  ): Promise<SpriteStackClip>;
  compileVolume(opts: CreateVolumeAssetOptions, transferOwnership?: boolean): Promise<VolumeAsset>;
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
  const defaultTransfer = Boolean(opts.transferOwnership);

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
          return compileAnimGridRange(req.pixels, req.width, req.height, req.opts, req.frameOffset ?? 0) as T;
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

  const canTransferTight = (view: ArrayBufferView): boolean =>
    view.buffer instanceof ArrayBuffer &&
    view.byteOffset === 0 &&
    view.byteLength === view.buffer.byteLength;

  return {
    mode: canUseWorkers ? "worker" : "sync",
    maxWorkers,
    compileVox(buffer, parseOpts, transferOwnership) {
      const id = nextId++;
      const shouldTransfer = transferOwnership ?? defaultTransfer;
      const payload = !canUseWorkers || shouldTransfer ? buffer : buffer.slice(0);
      const xfer = canUseWorkers ? [payload] : [];
      return runJob<VolumeAsset>({ id, kind: "vox", buffer: payload, opts: parseOpts }, xfer);
    },
    compileSliceStrip(pixels, width, height, stripOpts, transferOwnership) {
      const id = nextId++;
      const shouldTransfer = transferOwnership ?? defaultTransfer;
      const payload =
        !canUseWorkers || (shouldTransfer && canTransferTight(pixels))
          ? pixels
          : new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength).slice();
      const xfer = canUseWorkers && payload.buffer instanceof ArrayBuffer ? [payload.buffer] : [];
      return runJob<VolumeAsset>({ id, kind: "slices", pixels: payload, width, height, opts: stripOpts }, xfer);
    },
    compileAnimatedGrid(pixels, width, height, gridOpts, transferOwnership) {
      const numFrames = gridOpts.frames;
      if (numFrames < 1 || height % numFrames !== 0) {
        return Promise.reject(new Error(`Grid height ${height} is not evenly divisible by frames=${numFrames}`));
      }
      const shouldTransfer = transferOwnership ?? defaultTransfer;
      const chunkCount = canUseWorkers ? Math.min(maxWorkers, numFrames) : 1;
      if (chunkCount <= 1) {
        const id = nextId++;
        const payload =
          !canUseWorkers || (shouldTransfer && canTransferTight(pixels))
            ? pixels
            : new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength).slice();
        const xfer = canUseWorkers && payload.buffer instanceof ArrayBuffer ? [payload.buffer] : [];
        return runJob<SpriteStackClip>(
          { id, kind: "animGrid", pixels: payload, width, height, opts: gridOpts, frameOffset: 0 },
          xfer,
        );
      }

      const frameH = height / numFrames;
      const frameBytes = frameH * width * 4;
      const baseCount = Math.floor(numFrames / chunkCount);
      const rem = numFrames % chunkCount;
      const jobs: Array<Promise<SpriteStackClip>> = [];
      let cursor = 0;

      for (let c = 0; c < chunkCount; c++) {
        const count = baseCount + (c < rem ? 1 : 0);
        const byteStart = pixels.byteOffset + cursor * frameBytes;
        const byteLen = count * frameBytes;
        const chunkPixels = new Uint8Array(pixels.buffer, byteStart, byteLen).slice();
        const id = nextId++;
        jobs.push(
          runJob<SpriteStackClip>(
            {
              id,
              kind: "animGrid",
              pixels: chunkPixels,
              width,
              height: count * frameH,
              opts: { ...gridOpts, frames: count },
              frameOffset: cursor,
            },
            [chunkPixels.buffer],
          ),
        );
        cursor += count;
      }

      return Promise.all(jobs).then((clips) => {
        const allFrames: VolumeAsset[] = [];
        for (const clip of clips) {
          for (const frame of clip.frames) allFrames.push(frame);
        }
        return createSpriteStackClip({
          id: gridOpts.id,
          frames: allFrames,
          fps: gridOpts.fps,
          loop: gridOpts.loop,
          pingPong: gridOpts.pingPong,
        });
      });
    },
    compileVolume(volOpts, transferOwnership) {
      const id = nextId++;
      const shouldTransfer = transferOwnership ?? defaultTransfer;
      if (!canUseWorkers) {
        return runJob<VolumeAsset>({ id, kind: "volume", opts: volOpts }, []);
      }
      const xferSet = new Set<ArrayBuffer>();
      const rgbaPayload = shouldTransfer && canTransferTight(volOpts.rgba)
        ? volOpts.rgba
        : new Uint8Array(volOpts.rgba);
      if (rgbaPayload.buffer instanceof ArrayBuffer) xferSet.add(rgbaPayload.buffer);
      const nextOpts: CreateVolumeAssetOptions = { ...volOpts, rgba: rgbaPayload };
      if (volOpts.explicitSdf) {
        const sdfPayload = shouldTransfer && canTransferTight(volOpts.explicitSdf)
          ? volOpts.explicitSdf
          : new Float32Array(volOpts.explicitSdf);
        nextOpts.explicitSdf = sdfPayload;
        if (sdfPayload.buffer instanceof ArrayBuffer) xferSet.add(sdfPayload.buffer);
      }
      if (volOpts.explicitEmissive) {
        const emisPayload = shouldTransfer && canTransferTight(volOpts.explicitEmissive)
          ? volOpts.explicitEmissive
          : new Uint8Array(volOpts.explicitEmissive);
        nextOpts.explicitEmissive = emisPayload;
        if (emisPayload.buffer instanceof ArrayBuffer) xferSet.add(emisPayload.buffer);
      }
      if (volOpts.explicitMaterial) {
        const matPayload = shouldTransfer && canTransferTight(volOpts.explicitMaterial)
          ? volOpts.explicitMaterial
          : new Uint8Array(volOpts.explicitMaterial);
        nextOpts.explicitMaterial = matPayload;
        if (matPayload.buffer instanceof ArrayBuffer) xferSet.add(matPayload.buffer);
      }
      if (volOpts.explicitUvPhase) {
        const uvPayload = shouldTransfer && canTransferTight(volOpts.explicitUvPhase)
          ? volOpts.explicitUvPhase
          : new Uint8Array(volOpts.explicitUvPhase);
        nextOpts.explicitUvPhase = uvPayload;
        if (uvPayload.buffer instanceof ArrayBuffer) xferSet.add(uvPayload.buffer);
      }
      return runJob<VolumeAsset>({ id, kind: "volume", opts: nextOpts }, Array.from(xferSet));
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
