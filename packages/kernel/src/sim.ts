/**
 * Deterministic Fixed-Timestep Simulation Clock, Dual-Stream Seeded PRNG (sim vs fx),
 * Multi-Slot Quantized InputFrame + Binary Replay Codec, Fast Binary SimSnapshot,
 * and FNV-1a Determinism Checksum for @aastack/kernel/sim (100% zero-DOM pure ES2022).
 */

import { normalizeScale3 } from "@aastack/core/sim";
import type { SceneWorld, Vec3 } from "@aastack/core/sim";

/** Deterministic Mulberry32 PRNG with explicit serializable 32-bit state. */
export class SeededRng {
  private state: number;

  constructor(seed = 1337) {
    this.state = seed >>> 0 || 0x9e3779b9;
  }

  getState(): number {
    return this.state >>> 0;
  }

  setState(state: number): void {
    this.state = state >>> 0;
  }

  nextUint32(): number {
    let t = (this.state = (this.state + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  }

  /** Uniform float in [0, 1). */
  next(): number {
    return this.nextUint32() / 4294967296;
  }

  /** Uniform float in [min, max). */
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  /** Uniform integer in [min, max] inclusive. */
  int(min: number, max: number): number {
    const lo = Math.ceil(min);
    const hi = Math.floor(max);
    if (hi <= lo) return lo;
    return lo + (this.nextUint32() % (hi - lo + 1));
  }

  chance(probability: number): boolean {
    return this.next() < probability;
  }

  pick<T>(items: readonly T[]): T | undefined {
    if (items.length === 0) return undefined;
    return items[this.nextUint32() % items.length];
  }
}

export interface DualRng {
  /** Strictly deterministic gameplay PRNG (snapshotted & checksummed). */
  sim: SeededRng;
  /** Cosmetic visual/audio juice PRNG (isolated so FX never desync gameplay). */
  fx: SeededRng;
}

export function createDualRng(seed = 1337): DualRng {
  const s = seed >>> 0;
  return {
    sim: new SeededRng(s),
    fx: new SeededRng((s ^ 0x85ebca6b) >>> 0),
  };
}

/** Single-player quantized input slot (12 bytes on the wire / replay log). */
export interface InputSlot {
  /** Move X in [-1, 1] (quantized to Int16). */
  moveX: number;
  /** Move Y in [-1, 1] (quantized to Int16). */
  moveY: number;
  /** Aim X in [-1, 1] (quantized to Int16). */
  aimX: number;
  /** Aim Y in [-1, 1] (quantized to Int16). */
  aimY: number;
  /** 32-bit action button bitmask. */
  buttons: number;
}

export interface InputFrame {
  tick: number;
  slots: InputSlot[];
}

function quantizeAxis(v: number): number {
  const clamped = v < -1 ? -1 : v > 1 ? 1 : v;
  return Math.round(clamped * 32767);
}

function dequantizeAxis(q: number): number {
  return Math.max(-1, Math.min(1, q / 32767));
}

export function createEmptyInputSlot(): InputSlot {
  return { moveX: 0, moveY: 0, aimX: 0, aimY: 0, buttons: 0 };
}

/** Encode a multi-slot InputFrame into compact binary (5 + 12 * slots.length bytes). */
export function encodeInputFrame(frame: InputFrame): Uint8Array {
  const count = Math.min(4, Math.max(0, frame.slots.length));
  const buf = new Uint8Array(5 + count * 12);
  const dv = new DataView(buf.buffer);
  dv.setUint32(0, frame.tick >>> 0, true);
  dv.setUint8(4, count);
  for (let i = 0; i < count; i++) {
    const s = frame.slots[i];
    const o = 5 + i * 12;
    dv.setInt16(o + 0, quantizeAxis(s.moveX), true);
    dv.setInt16(o + 2, quantizeAxis(s.moveY), true);
    dv.setInt16(o + 4, quantizeAxis(s.aimX), true);
    dv.setInt16(o + 6, quantizeAxis(s.aimY), true);
    dv.setUint32(o + 8, s.buttons >>> 0, true);
  }
  return buf;
}

export function decodeInputFrame(bytes: Uint8Array): InputFrame {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tick = dv.getUint32(0, true);
  const count = dv.getUint8(4);
  const slots: InputSlot[] = [];
  for (let i = 0; i < count; i++) {
    const o = 5 + i * 12;
    slots.push({
      moveX: dequantizeAxis(dv.getInt16(o + 0, true)),
      moveY: dequantizeAxis(dv.getInt16(o + 2, true)),
      aimX: dequantizeAxis(dv.getInt16(o + 4, true)),
      aimY: dequantizeAxis(dv.getInt16(o + 6, true)),
      buttons: dv.getUint32(o + 8, true),
    });
  }
  return { tick, slots };
}

/** Compact deterministic binary replay log (seed + fixedDt + quantized InputFrames). */
export class ReplayBuffer {
  public readonly seed: number;
  public readonly fixedDt: number;
  private frames = new Map<number, InputFrame>();

  constructor(seed = 1337, fixedDt = 1 / 60) {
    this.seed = seed >>> 0;
    this.fixedDt = fixedDt;
  }

  record(frame: InputFrame): void {
    // Round-trip quantize immediately so live play and replay observe identical quantized floats!
    const quantized = decodeInputFrame(encodeInputFrame(frame));
    this.frames.set(quantized.tick, quantized);
  }

  getFrame(tick: number): InputFrame | undefined {
    return this.frames.get(tick);
  }

  get size(): number {
    return this.frames.size;
  }

  encode(): Uint8Array {
    const sorted = Array.from(this.frames.values()).sort((a, b) => a.tick - b.tick);
    const chunks = sorted.map((f) => encodeInputFrame(f));
    let total = 16;
    for (const c of chunks) total += 2 + c.byteLength;
    const out = new Uint8Array(total);
    const dv = new DataView(out.buffer);
    out[0] = 0x41; out[1] = 0x41; out[2] = 0x52; out[3] = 0x50; // "AARP"
    dv.setUint32(4, this.seed, true);
    dv.setFloat32(8, this.fixedDt, true);
    dv.setUint32(12, chunks.length, true);
    let pos = 16;
    for (const c of chunks) {
      dv.setUint16(pos, c.byteLength, true);
      pos += 2;
      out.set(c, pos);
      pos += c.byteLength;
    }
    return out;
  }

  static decode(bytes: Uint8Array): ReplayBuffer {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (bytes.byteLength < 16 || bytes[0] !== 0x41 || bytes[1] !== 0x41 || bytes[2] !== 0x52 || bytes[3] !== 0x50) {
      throw new Error("Invalid AASprite replay header.");
    }
    const seed = dv.getUint32(4, true);
    const fixedDt = dv.getFloat32(8, true);
    const count = dv.getUint32(12, true);
    const buf = new ReplayBuffer(seed, fixedDt);
    let pos = 16;
    for (let i = 0; i < count && pos + 2 <= bytes.byteLength; i++) {
      const len = dv.getUint16(pos, true);
      pos += 2;
      if (pos + len > bytes.byteLength) break;
      buf.frames.set(
        dv.getUint32(pos, true),
        decodeInputFrame(bytes.subarray(pos, pos + len)),
      );
      pos += len;
    }
    return buf;
  }
}

export interface FixedLoopOptions {
  /** Fixed simulation step in seconds (default 1/60). */
  fixedDt?: number;
  /** Maximum catch-up steps per frame to prevent spiral-of-death (default 5). */
  maxSubSteps?: number;
  /** Maximum frame delta accepted before clamping (default 0.25s). */
  maxFrameDt?: number;
}

export interface FixedLoopSnapshot {
  tick: number;
  accumulator: number;
  timeScale: number;
  paused: boolean;
  hitStopTicks: number;
  frozenTicks: number;
}

/**
 * Exact integer-tick fixed-timestep simulation clock with render interpolation alpha,
 * pause/step debugging, hit-stop freeze counters, timeScale, and resimulation flag for netcode/replay rollback.
 */
export class FixedLoop {
  public readonly fixedDt: number;
  public readonly maxSubSteps: number;
  public readonly maxFrameDt: number;
  public tick = 0;
  public timeScale = 1.0;
  public paused = false;
  public isResimulating = false;
  public hitStopTicks = 0;
  public frozenTicks = 0;
  private accumulator = 0;

  constructor(opts: FixedLoopOptions = {}) {
    this.fixedDt = opts.fixedDt ?? 1 / 60;
    this.maxSubSteps = Math.max(1, opts.maxSubSteps ?? 5);
    this.maxFrameDt = Math.max(this.fixedDt, opts.maxFrameDt ?? 0.25);
  }

  /** Exact deterministic simulation time (`tick * fixedDt`, zero cumulative floating-point drift). */
  get time(): number {
    return this.tick * this.fixedDt;
  }

  /** Render interpolation fraction in [0, 1) between previous and current fixed ticks. */
  get alpha(): number {
    return Math.max(0, Math.min(1, this.accumulator / this.fixedDt));
  }

  reset(tick = 0): void {
    this.tick = Math.max(0, Math.floor(tick));
    this.accumulator = 0;
    this.hitStopTicks = 0;
    this.frozenTicks = 0;
  }

  /** Peak-latch deterministic hit-stop freeze frames without shortening an active stronger freeze. */
  freezeSim(ticks: number): void {
    const n = Math.max(0, Math.floor(ticks));
    if (n > this.hitStopTicks) {
      this.hitStopTicks = n;
    }
  }

  /** Consume one pending hit-stop tick (returns true if simulation should stay frozen on this step). */
  consumeHitStopTick(): boolean {
    if (this.hitStopTicks > 0) {
      this.hitStopTicks -= 1;
      this.frozenTicks += 1;
      return true;
    }
    return false;
  }

  snapshot(): FixedLoopSnapshot {
    return {
      tick: this.tick,
      accumulator: this.accumulator,
      timeScale: this.timeScale,
      paused: this.paused,
      hitStopTicks: this.hitStopTicks,
      frozenTicks: this.frozenTicks,
    };
  }

  restore(snap: FixedLoopSnapshot): void {
    this.tick = Math.max(0, Math.floor(snap.tick));
    this.accumulator = Math.max(0, snap.accumulator);
    this.timeScale = snap.timeScale;
    this.paused = snap.paused;
    this.hitStopTicks = Math.max(0, Math.floor(snap.hitStopTicks));
    this.frozenTicks = Math.max(0, Math.floor(snap.frozenTicks));
  }

  pause(): void {
    this.paused = true;
  }

  resume(): void {
    this.paused = false;
  }

  /** Advance one exact fixed tick (useful for paused frame-by-frame inspection & headless tests). */
  stepOnce(onStep: (dt: number, tick: number) => void): void {
    this.tick += 1;
    onStep(this.fixedDt, this.tick);
  }

  /** Advance real-time accumulator by `rawFrameDt` seconds and run 0..maxSubSteps deterministic fixed ticks. */
  advance(
    rawFrameDt: number,
    onStep: (dt: number, tick: number) => void,
  ): { steps: number; alpha: number } {
    if (this.paused || this.timeScale <= 0) {
      return { steps: 0, alpha: this.alpha };
    }
    const clampedDt = Math.max(0, Math.min(this.maxFrameDt, rawFrameDt)) * this.timeScale;
    this.accumulator += clampedDt;
    let steps = 0;
    while (this.accumulator >= this.fixedDt - 1e-9 && steps < this.maxSubSteps) {
      this.accumulator -= this.fixedDt;
      if (this.accumulator < 0) this.accumulator = 0;
      this.tick += 1;
      onStep(this.fixedDt, this.tick);
      steps++;
    }
    // Drop excess backlog if frame stalled beyond maxSubSteps to avoid permanent slow-mo spiral
    if (steps === this.maxSubSteps && this.accumulator > this.fixedDt) {
      this.accumulator = this.fixedDt * 0.5;
    }
    return { steps, alpha: this.alpha };
  }
}

/** Fast 32-bit FNV-1a hash over raw bytes. */
export function fnv1a32(data: Uint8Array, seed = 0x811c9dc5): number {
  let h = seed >>> 0;
  for (let i = 0; i < data.length; i++) {
    h ^= data[i];
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

/**
 * Fast (<0.2ms) compact binary simulation snapshot capturing tick, RNG state,
 * every entity's transform/visual state, and optional custom game state bytes.
 */
export function captureSimSnapshot(
  world: SceneWorld,
  opts: { tick: number; rngState: number; customState?: Uint8Array },
): Uint8Array {
  const entities = world.doc.entities;
  const idBytesList: Uint8Array[] = [];
  let entityBytes = 0;
  // Each entity record: 2B idLen + idBytes + 57B numeric state (14 f32 = 56B + 1B flags)
  for (let i = 0; i < entities.length; i++) {
    const idB = textEncoder.encode(entities[i].id);
    idBytesList.push(idB);
    entityBytes += 2 + idB.byteLength + 57;
  }
  const customLen = opts.customState ? opts.customState.byteLength : 0;
  const total = 24 + entityBytes + customLen;
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);

  // Header (24 bytes): "AASS" + version(u32) + tick(u32) + rngState(u32) + entityCount(u32) + customLen(u32)
  out[0] = 0x41; out[1] = 0x41; out[2] = 0x53; out[3] = 0x53;
  dv.setUint32(4, 1, true);
  dv.setUint32(8, opts.tick >>> 0, true);
  dv.setUint32(12, opts.rngState >>> 0, true);
  dv.setUint32(16, entities.length, true);
  dv.setUint32(20, customLen, true);

  let pos = 24;
  const scaleTmp: Vec3 = [1, 1, 1];
  for (let i = 0; i < entities.length; i++) {
    const e = entities[i];
    const idB = idBytesList[i];
    dv.setUint16(pos, idB.byteLength, true);
    pos += 2;
    out.set(idB, pos);
    pos += idB.byteLength;

    const sc = normalizeScale3(e.scale, scaleTmp);
    dv.setFloat32(pos + 0, e.pos[0], true);
    dv.setFloat32(pos + 4, e.pos[1], true);
    dv.setFloat32(pos + 8, e.pos[2], true);
    dv.setFloat32(pos + 12, e.rot[0], true);
    dv.setFloat32(pos + 16, e.rot[1], true);
    dv.setFloat32(pos + 20, e.rot[2], true);
    dv.setFloat32(pos + 24, e.rot[3], true);
    dv.setFloat32(pos + 28, sc[0], true);
    dv.setFloat32(pos + 32, sc[1], true);
    dv.setFloat32(pos + 36, sc[2], true);
    dv.setFloat32(pos + 40, e.sliceClip ? e.sliceClip[0] : 0, true);
    dv.setFloat32(pos + 44, e.sliceClip ? e.sliceClip[1] : 1, true);
    dv.setFloat32(pos + 48, e.bend ? e.bend[0] : 0, true);
    dv.setFloat32(pos + 52, e.bend ? e.bend[1] : 0, true);
    const flags = (e.visible === false ? 0 : 1) | (e.sliceClip ? 2 : 0) | (e.bend ? 4 : 0);
    dv.setUint8(pos + 56, flags);
    pos += 57;
  }

  if (opts.customState && customLen > 0) {
    out.set(opts.customState, pos);
  }
  return out;
}

/** Restore a binary simulation snapshot back into an existing SceneWorld (<0.2ms, zero JSON parse). */
export function restoreSimSnapshot(
  world: SceneWorld,
  bytes: Uint8Array,
): { tick: number; rngState: number; customState: Uint8Array } {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 24 || bytes[0] !== 0x41 || bytes[1] !== 0x41 || bytes[2] !== 0x53 || bytes[3] !== 0x53) {
    throw new Error("Invalid AASprite SimSnapshot binary header.");
  }
  const tick = dv.getUint32(8, true);
  const rngState = dv.getUint32(12, true);
  const count = dv.getUint32(16, true);
  const customLen = dv.getUint32(20, true);

  let pos = 24;
  for (let i = 0; i < count && pos + 2 <= bytes.byteLength; i++) {
    const idLen = dv.getUint16(pos, true);
    pos += 2;
    const id = textDecoder.decode(bytes.subarray(pos, pos + idLen));
    pos += idLen;
    const ent = world.getEntity(id);
    if (ent && pos + 57 <= bytes.byteLength) {
      ent.pos = [dv.getFloat32(pos + 0, true), dv.getFloat32(pos + 4, true), dv.getFloat32(pos + 8, true)];
      ent.rot = [
        dv.getFloat32(pos + 12, true),
        dv.getFloat32(pos + 16, true),
        dv.getFloat32(pos + 20, true),
        dv.getFloat32(pos + 24, true),
      ];
      const sx = dv.getFloat32(pos + 28, true);
      const sy = dv.getFloat32(pos + 32, true);
      const sz = dv.getFloat32(pos + 36, true);
      ent.scale = sx === sy && sy === sz ? sx : [sx, sy, sz];
      const sc0 = dv.getFloat32(pos + 40, true);
      const sc1 = dv.getFloat32(pos + 44, true);
      const bx = dv.getFloat32(pos + 48, true);
      const by = dv.getFloat32(pos + 52, true);
      const flags = dv.getUint8(pos + 56);
      ent.visible = (flags & 1) !== 0;
      if (flags & 2) ent.sliceClip = [sc0, sc1];
      else delete ent.sliceClip;
      if (flags & 4) ent.bend = [bx, by];
      else delete ent.bend;
    }
    pos += 57;
  }

  world.doc.tick = tick;
  const customState = customLen > 0 ? bytes.slice(pos, pos + customLen) : new Uint8Array(0);
  return { tick, rngState, customState };
}

/** Deterministic 32-bit FNV-1a world state checksum for replay/netcode desync verification. */
export function computeWorldChecksum(world: SceneWorld, tick: number, rngState: number): number {
  let h = 0x811c9dc5;
  const mixInt = (v: number) => {
    const u = v | 0;
    h ^= u & 0xff; h = Math.imul(h, 0x01000193) >>> 0;
    h ^= (u >>> 8) & 0xff; h = Math.imul(h, 0x01000193) >>> 0;
    h ^= (u >>> 16) & 0xff; h = Math.imul(h, 0x01000193) >>> 0;
    h ^= (u >>> 24) & 0xff; h = Math.imul(h, 0x01000193) >>> 0;
  };
  mixInt(tick);
  mixInt(rngState);
  const scaleTmp: Vec3 = [1, 1, 1];
  for (const e of world.doc.entities) {
    mixInt(e.visible === false ? 0 : 1);
    mixInt(Math.round(e.pos[0] * 1000));
    mixInt(Math.round(e.pos[1] * 1000));
    mixInt(Math.round(e.pos[2] * 1000));
    mixInt(Math.round(e.rot[0] * 10000));
    mixInt(Math.round(e.rot[1] * 10000));
    mixInt(Math.round(e.rot[2] * 10000));
    mixInt(Math.round(e.rot[3] * 10000));
    const sc = normalizeScale3(e.scale, scaleTmp);
    mixInt(Math.round(sc[0] * 1000));
    mixInt(Math.round(sc[1] * 1000));
    mixInt(Math.round(sc[2] * 1000));
  }
  return h >>> 0;
}
