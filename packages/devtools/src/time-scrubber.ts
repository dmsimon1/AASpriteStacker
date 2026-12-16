/**
 * 10-second binary SimSnapshot circular ring buffer and time scrubber for @aastack/devtools.
 * Captures and restores compact binary snapshots (<0.2ms) via `@aastack/kernel/sim`
 * with zero JSON serialization overhead, supporting both browser DevTools and headless Node tests.
 */

import type { GameApp } from "@aastack/kernel";
import { captureSimSnapshot, restoreSimSnapshot } from "@aastack/kernel/sim";

export interface TimeScrubberOptions {
  /** Maximum number of frames retained in the circular ring buffer (default 600 = 10s @ 60Hz). */
  capacity?: number;
  /** Optional hook to append custom binary gameplay state into each snapshot. */
  captureCustomState?: (app: GameApp) => Uint8Array | undefined;
  /** Optional hook invoked with restored custom bytes during scrubTo/stepBack/stepForward. */
  onRestoreCustomState?: (customState: Uint8Array, app: GameApp) => void;
  /** Sync physics bodies bound to entities via `body.entityId` when scrubbing (default true). */
  syncPhysicsBodies?: boolean;
}

interface ScrubberEntry {
  tick: number;
  time: number;
  rngState: number;
  bytes: Uint8Array;
}

export interface ScrubberRange {
  /** Logical minimum valid index (always 0). */
  min: number;
  /** Logical maximum valid index (count - 1, or 0 when empty). */
  max: number;
  /** Current logical cursor index in [0..max], or -1 when empty. */
  current: number;
  /** Number of snapshots currently stored in the ring buffer. */
  count: number;
  /** Maximum ring buffer capacity in frames. */
  capacity: number;
  /** Earliest recorded tick (0 when empty). */
  minTick: number;
  /** Latest recorded tick (0 when empty). */
  maxTick: number;
  /** Tick at the current cursor (0 when empty). */
  currentTick: number;
  /** Total snapshot payload bytes currently stored in memory. */
  totalBytes: number;
}

export interface ScrubRestoreResult {
  index: number;
  tick: number;
  time: number;
  rngState: number;
  customState: Uint8Array;
}

export class TimeScrubber {
  public readonly capacity: number;
  private readonly captureCustomState?: (app: GameApp) => Uint8Array | undefined;
  private readonly onRestoreCustomState?: (customState: Uint8Array, app: GameApp) => void;
  private readonly syncPhysicsBodies: boolean;

  private slots: Array<ScrubberEntry | null>;
  private head = 0;
  private count = 0;
  private cursor = -1;
  private totalBytes = 0;
  private paused = false;
  private restoring = false;
  private boundApp: GameApp | null = null;

  constructor(opts: TimeScrubberOptions = {}) {
    this.capacity = Math.max(1, Math.floor(opts.capacity ?? 600));
    this.captureCustomState = opts.captureCustomState;
    this.onRestoreCustomState = opts.onRestoreCustomState;
    this.syncPhysicsBodies = opts.syncPhysicsBodies !== false;
    this.slots = new Array<ScrubberEntry | null>(this.capacity).fill(null);
  }

  /** Optionally bind a GameApp so setPaused() synchronizes app.loop.paused automatically. */
  attach(app: GameApp | null): void {
    this.boundApp = app;
    if (app) {
      if (this.paused) app.loop.pause();
    }
  }

  private physicalIndex(logicalIndex: number): number {
    return (this.head + logicalIndex) % this.capacity;
  }

  private getEntry(logicalIndex: number): ScrubberEntry | null {
    if (logicalIndex < 0 || logicalIndex >= this.count) return null;
    return this.slots[this.physicalIndex(logicalIndex)];
  }

  /**
   * Capture a compact binary SimSnapshot of the current app state into the circular ring buffer.
   * Returns the logical index of the newly recorded frame.
   */
  record(app: GameApp, customState?: Uint8Array): number {
    if (this.restoring) return this.cursor;

    // If user previously scrubbed into the past and resumed simulation, discard stale future branch
    if (this.cursor >= 0 && this.cursor < this.count - 1) {
      for (let i = this.cursor + 1; i < this.count; i++) {
        const phys = this.physicalIndex(i);
        const old = this.slots[phys];
        if (old) {
          this.totalBytes -= old.bytes.byteLength;
          this.slots[phys] = null;
        }
      }
      this.count = this.cursor + 1;
    }

    const extra = customState ?? this.captureCustomState?.(app);
    const tick = app.loop.tick;
    const rngState = app.rng.sim.getState();
    const bytes = captureSimSnapshot(app.world, {
      tick,
      rngState,
      customState: extra,
    });
    const entry: ScrubberEntry = {
      tick,
      time: tick * app.loop.fixedDt,
      rngState,
      bytes,
    };

    if (this.count < this.capacity) {
      const phys = this.physicalIndex(this.count);
      this.slots[phys] = entry;
      this.count++;
    } else {
      const evicted = this.slots[this.head];
      if (evicted) {
        this.totalBytes -= evicted.bytes.byteLength;
      }
      this.slots[this.head] = entry;
      this.head = (this.head + 1) % this.capacity;
    }

    this.totalBytes += bytes.byteLength;
    this.cursor = this.count - 1;
    return this.cursor;
  }

  /** Restore simulation state cleanly to the recorded logical frame `index` in [0..count-1]. */
  scrubTo(index: number, app: GameApp): ScrubRestoreResult | null {
    if (this.count === 0) return null;
    const clamped = Math.max(0, Math.min(this.count - 1, Math.floor(index)));
    const entry = this.getEntry(clamped);
    if (!entry) return null;

    this.restoring = true;
    try {
      const res = restoreSimSnapshot(app.world, entry.bytes);
      app.loop.reset(res.tick);
      app.rng.sim.setState(res.rngState);
      app.world.doc.tick = res.tick;
      app.world.doc.time = res.tick * app.loop.fixedDt;

      if (this.syncPhysicsBodies) {
        for (const body of app.physics.listBodies()) {
          if (!body.entityId) continue;
          const ent = app.world.getEntity(body.entityId);
          if (!ent) continue;
          body.pos = [ent.pos[0], ent.pos[1], ent.pos[2]];
          body.rot = [ent.rot[0], ent.rot[1], ent.rot[2], ent.rot[3]];
        }
      }

      if (this.onRestoreCustomState) {
        this.onRestoreCustomState(res.customState, app);
      }

      this.cursor = clamped;
      return {
        index: clamped,
        tick: res.tick,
        time: app.world.doc.time,
        rngState: res.rngState,
        customState: res.customState,
      };
    } finally {
      this.restoring = false;
    }
  }

  /** Step backward by `frames` recorded snapshots (default 1), clamping at index 0. */
  stepBack(app: GameApp, frames = 1): ScrubRestoreResult | null {
    if (this.count === 0) return null;
    const delta = Math.max(1, Math.floor(frames));
    const target = Math.max(0, (this.cursor < 0 ? this.count - 1 : this.cursor) - delta);
    return this.scrubTo(target, app);
  }

  /** Step forward by `frames` recorded snapshots (default 1), clamping at the newest recorded frame. */
  stepForward(app: GameApp, frames = 1): ScrubRestoreResult | null {
    if (this.count === 0) return null;
    const delta = Math.max(1, Math.floor(frames));
    const target = Math.min(this.count - 1, (this.cursor < 0 ? 0 : this.cursor) + delta);
    return this.scrubTo(target, app);
  }

  /** Pause or resume simulation playback (syncing app.loop if attached or passed). */
  setPaused(paused: boolean, app?: GameApp): void {
    this.paused = Boolean(paused);
    const target = app ?? this.boundApp;
    if (target) {
      if (this.paused) target.loop.pause();
      else target.loop.resume();
    }
  }

  isPaused(): boolean {
    return this.paused;
  }

  /** Return current ring buffer bounds, cursor, tick range, and memory footprint. */
  getRange(): ScrubberRange {
    if (this.count === 0) {
      return {
        min: 0,
        max: 0,
        current: -1,
        count: 0,
        capacity: this.capacity,
        minTick: 0,
        maxTick: 0,
        currentTick: 0,
        totalBytes: 0,
      };
    }
    const oldest = this.getEntry(0)!;
    const newest = this.getEntry(this.count - 1)!;
    const cur = this.getEntry(Math.max(0, this.cursor)) ?? newest;
    return {
      min: 0,
      max: this.count - 1,
      current: this.cursor,
      count: this.count,
      capacity: this.capacity,
      minTick: oldest.tick,
      maxTick: newest.tick,
      currentTick: cur.tick,
      totalBytes: this.totalBytes,
    };
  }

  /** Read metadata for a single recorded logical index without modifying cursor. */
  getFrameInfo(index: number): { tick: number; time: number; bytes: number } | null {
    const entry = this.getEntry(index);
    if (!entry) return null;
    return { tick: entry.tick, time: entry.time, bytes: entry.bytes.byteLength };
  }

  /** Empty all recorded snapshots and reset cursor. */
  clear(): void {
    this.slots.fill(null);
    this.head = 0;
    this.count = 0;
    this.cursor = -1;
    this.totalBytes = 0;
  }
}
