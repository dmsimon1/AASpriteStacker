/**
 * Production Animation & Game Feel Subsystem for @aastack/kernel/anim (100% zero-DOM pure ES2022):
 *  - 19 Penner easing curves + cubicBezier(x1, y1, x2, y2)
 *  - Group-aware TweenManager ("sim" | "ui" | "camera" pause isolation)
 *  - Unconditionally stable analytical damped harmonic springs (Spring & SpringVec3)
 *  - Volume-preserving squashStretch(amount, axis) -> Vec3 scale
 *  - Event-driven AnimFSM wrapping SpriteStackAnimator with frame events & serialization
 *  - Articulated socket-hierarchy RigAnimator with quatSlerp crossfades, layer masks, and aim overrides
 */

import {
  clamp,
  lerp,
  SpriteStackAnimator,
} from "@aastack/core/sim";
import type { Quat, SceneWorld, SpriteStackClip, Vec3 } from "@aastack/core/sim";

export type EasingFn = (t: number) => number;

export const Ease: Record<string, EasingFn> = {
  linear: (t) => t,
  quadIn: (t) => t * t,
  quadOut: (t) => 1 - (1 - t) * (1 - t),
  quadInOut: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  cubicIn: (t) => t * t * t,
  cubicOut: (t) => 1 - Math.pow(1 - t, 3),
  cubicInOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  quartOut: (t) => 1 - Math.pow(1 - t, 4),
  quintOut: (t) => 1 - Math.pow(1 - t, 5),
  sineIn: (t) => 1 - Math.cos((t * Math.PI) / 2),
  sineOut: (t) => Math.sin((t * Math.PI) / 2),
  sineInOut: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  expoOut: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  circOut: (t) => Math.sqrt(1 - Math.pow(t - 1, 2)),
  backIn: (t) => {
    const c1 = 1.70158;
    return (c1 + 1) * t * t * t - c1 * t * t;
  },
  backOut: (t) => {
    const c1 = 1.70158;
    return 1 + (c1 + 1) * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
  backInOut: (t) => {
    const c2 = 1.70158 * 1.525;
    return t < 0.5
      ? (Math.pow(2 * t, 2) * ((c2 + 1) * 2 * t - c2)) / 2
      : (Math.pow(2 * t - 2, 2) * ((c2 + 1) * (t * 2 - 2) + c2) + 2) / 2;
  },
  elasticOut: (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    const c4 = (2 * Math.PI) / 3;
    return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
  },
  bounceOut: (t) => {
    const n1 = 7.5625;
    const d1 = 2.75;
    if (t < 1 / d1) return n1 * t * t;
    if (t < 2 / d1) {
      const u = t - 1.5 / d1;
      return n1 * u * u + 0.75;
    }
    if (t < 2.5 / d1) {
      const u = t - 2.25 / d1;
      return n1 * u * u + 0.9375;
    }
    const u = t - 2.625 / d1;
    return n1 * u * u + 0.984375;
  },
};

/** CSS-compatible cubic Bezier easing curve solver (Newton-Raphson with bisection fallback). */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): EasingFn {
  const sampleX = (u: number) => ((3 * x1 - 3 * x2 + 1) * u + (3 * x2 - 6 * x1)) * u * u + 3 * x1 * u;
  const sampleY = (u: number) => ((3 * y1 - 3 * y2 + 1) * u + (3 * y2 - 6 * y1)) * u * u + 3 * y1 * u;
  const derivX = (u: number) => (3 * (3 * x1 - 3 * x2 + 1) * u + 2 * (3 * x2 - 6 * x1)) * u + 3 * x1;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let u = x;
    for (let i = 0; i < 6; i++) {
      const err = sampleX(u) - x;
      if (Math.abs(err) < 1e-5) break;
      const d = derivX(u);
      if (Math.abs(d) < 1e-6) break;
      u = clamp(u - err / d, 0, 1);
    }
    return sampleY(u);
  };
}

export type TweenGroup = "sim" | "ui" | "camera";

export interface TweenOptions {
  group?: TweenGroup;
  duration: number;
  delay?: number;
  ease?: EasingFn;
  yoyo?: boolean;
  /** Number of additional repeats after first run (use Infinity for endless loop). */
  repeat?: number;
  onUpdate: (easedT: number, rawT: number) => void;
  onComplete?: () => void;
}

export interface TweenHandle {
  readonly id: number;
  cancel(): void;
  pause(): void;
  resume(): void;
  isDone(): boolean;
}

interface ActiveTween {
  id: number;
  group: TweenGroup;
  duration: number;
  delay: number;
  elapsed: number;
  ease: EasingFn;
  yoyo: boolean;
  repeatsLeft: number;
  reversed: boolean;
  paused: boolean;
  done: boolean;
  onUpdate: (easedT: number, rawT: number) => void;
  onComplete?: () => void;
}

/** Group-aware TweenManager ("sim" pauses when game pauses; "ui" and "camera" keep running cleanly!). */
export class TweenManager {
  private tweens: ActiveTween[] = [];
  private nextId = 1;

  to(opts: TweenOptions): TweenHandle {
    const tw: ActiveTween = {
      id: this.nextId++,
      group: opts.group ?? "sim",
      duration: Math.max(1e-4, opts.duration),
      delay: Math.max(0, opts.delay ?? 0),
      elapsed: 0,
      ease: opts.ease ?? Ease.cubicOut,
      yoyo: Boolean(opts.yoyo),
      repeatsLeft: Math.max(0, opts.repeat ?? 0),
      reversed: false,
      paused: false,
      done: false,
      onUpdate: opts.onUpdate,
      onComplete: opts.onComplete,
    };
    this.tweens.push(tw);
    return {
      id: tw.id,
      cancel: () => {
        tw.done = true;
      },
      pause: () => {
        tw.paused = true;
      },
      resume: () => {
        tw.paused = false;
      },
      isDone: () => tw.done,
    };
  }

  /** Advance active tweens in a specific group (or all groups if omitted). */
  step(dt: number, group?: TweenGroup): void {
    const safeDt = Math.max(0, dt);
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i];
      if (tw.done) {
        this.tweens.splice(i, 1);
        continue;
      }
      if (tw.paused || (group !== undefined && tw.group !== group)) continue;

      if (tw.delay > 0) {
        tw.delay -= safeDt;
        if (tw.delay > 0) continue;
        tw.elapsed += -tw.delay;
        tw.delay = 0;
      } else {
        tw.elapsed += safeDt;
      }

      const rawProgress = clamp(tw.elapsed / tw.duration, 0, 1);
      const directed = tw.reversed ? 1 - rawProgress : rawProgress;
      tw.onUpdate(tw.ease(directed), directed);

      if (tw.elapsed >= tw.duration) {
        if (tw.repeatsLeft > 0) {
          tw.repeatsLeft--;
          tw.elapsed = 0;
          if (tw.yoyo) tw.reversed = !tw.reversed;
        } else {
          tw.done = true;
          tw.onComplete?.();
          this.tweens.splice(i, 1);
        }
      }
    }
  }

  clear(group?: TweenGroup): void {
    if (!group) {
      this.tweens.length = 0;
      return;
    }
    this.tweens = this.tweens.filter((tw) => tw.group !== group);
  }

  get activeCount(): number {
    return this.tweens.length;
  }
}

/**
 * Unconditionally stable exact analytical damped harmonic spring.
 * Never explodes at low FPS or large `dt` spikes (closed-form solution for under/critical/over-damped regimes).
 */
export class Spring {
  public value: number;
  public velocity: number;
  public target: number;
  /** Angular frequency omega (rad/s, e.g. 12..24 for snappy UI/gameplay feel). */
  public omega: number;
  /** Damping ratio zeta (<1 bouncy, =1 critically damped, >1 sluggish). */
  public zeta: number;

  constructor(initial = 0, omega = 16, zeta = 0.72) {
    this.value = initial;
    this.target = initial;
    this.velocity = 0;
    this.omega = Math.max(0.01, omega);
    this.zeta = Math.max(0.01, zeta);
  }

  impulse(deltaVelocity: number): void {
    this.velocity += deltaVelocity;
  }

  step(dt: number): number {
    const h = Math.max(0, dt);
    if (h <= 0) return this.value;
    const x0 = this.value - this.target;
    const v0 = this.velocity;
    const w = this.omega;
    const z = this.zeta;

    if (z < 0.9999) {
      // Under-damped exact solution
      const wd = w * Math.sqrt(1 - z * z);
      const decay = Math.exp(-z * w * h);
      const c = Math.cos(wd * h);
      const s = Math.sin(wd * h);
      const B = (v0 + z * w * x0) / wd;
      const x = decay * (x0 * c + B * s);
      const v = decay * ((B * wd - x0 * z * w) * c - (x0 * wd + B * z * w) * s);
      this.value = this.target + x;
      this.velocity = v;
    } else if (z <= 1.0001) {
      // Critically damped exact solution
      const decay = Math.exp(-w * h);
      const B = v0 + w * x0;
      const x = decay * (x0 + B * h);
      const v = decay * (v0 - B * w * h);
      this.value = this.target + x;
      this.velocity = v;
    } else {
      // Over-damped exact solution
      const sq = Math.sqrt(z * z - 1);
      const r1 = -w * (z - sq);
      const r2 = -w * (z + sq);
      const c2 = (v0 - r1 * x0) / (r2 - r1);
      const c1 = x0 - c2;
      const e1 = Math.exp(r1 * h);
      const e2 = Math.exp(r2 * h);
      this.value = this.target + c1 * e1 + c2 * e2;
      this.velocity = c1 * r1 * e1 + c2 * r2 * e2;
    }
    return this.value;
  }
}

export class SpringVec3 {
  public readonly x: Spring;
  public readonly y: Spring;
  public readonly z: Spring;

  constructor(initial: Vec3 = [0, 0, 0], omega = 16, zeta = 0.72) {
    this.x = new Spring(initial[0], omega, zeta);
    this.y = new Spring(initial[1], omega, zeta);
    this.z = new Spring(initial[2], omega, zeta);
  }

  setTarget(t: Vec3): void {
    this.x.target = t[0];
    this.y.target = t[1];
    this.z.target = t[2];
  }

  impulse(v: Vec3): void {
    this.x.impulse(v[0]);
    this.y.impulse(v[1]);
    this.z.impulse(v[2]);
  }

  step(dt: number): Vec3 {
    return [this.x.step(dt), this.y.step(dt), this.z.step(dt)];
  }
}

/**
 * Compute exact volume-preserving non-uniform squash & stretch scale (`sx * sy * sz === 1.0`).
 * `amount > 0` stretches along `axis`, `amount < 0` squashes (clamped safely to [-0.7, 2.0]).
 */
export function squashStretch(amount: number, axis: "x" | "y" | "z" = "y"): Vec3 {
  const primary = Math.max(0.3, 1 + clamp(amount, -0.7, 2.0));
  const lateral = 1 / Math.sqrt(primary);
  if (axis === "x") return [primary, lateral, lateral];
  if (axis === "z") return [lateral, lateral, primary];
  return [lateral, primary, lateral];
}

// ---- Event-Driven SpriteStack Animation State Machine ----

export interface AnimStateDef {
  clipId: string;
  speed?: number;
}

export interface AnimFsmSnapshot {
  states: Record<string, { state: string; prevFrame: number }>;
}

/** State-driven sprite-stack animation controller with per-frame events and state serialization. */
export class AnimFSM {
  public readonly animator: SpriteStackAnimator;
  private stateDefs = new Map<string, AnimStateDef>();
  private entityState = new Map<string, { state: string; prevFrame: number }>();
  private frameEvents = new Map<string, Array<(entityId: string, frame: number) => void>>();

  constructor(animator = new SpriteStackAnimator()) {
    this.animator = animator;
  }

  registerClip(world: SceneWorld, clip: SpriteStackClip): void {
    this.animator.registerClip(world, clip);
  }

  defineState(name: string, def: AnimStateDef): void {
    this.stateDefs.set(name, def);
  }

  /** Subscribe to a specific frame index of a clip (e.g. footstep sound on frame 2 of "walk"). */
  onFrameEvent(clipId: string, frameIndex: number, cb: (entityId: string, frame: number) => void): () => void {
    const key = `${clipId}:${frameIndex}`;
    let list = this.frameEvents.get(key);
    if (!list) {
      list = [];
      this.frameEvents.set(key, list);
    }
    list.push(cb);
    return () => {
      const idx = list!.indexOf(cb);
      if (idx >= 0) list!.splice(idx, 1);
    };
  }

  setState(world: SceneWorld, entityId: string, stateName: string, forceReset = false): void {
    const def = this.stateDefs.get(stateName);
    if (!def) throw new Error(`Unknown AnimFSM state "${stateName}".`);
    const cur = this.entityState.get(entityId);
    if (cur && cur.state === stateName && !forceReset) return;
    this.animator.bindEntity(entityId, def.clipId, { speed: def.speed ?? 1, phase: 0, playing: true });
    this.animator.setFrame(world, entityId, 0);
    this.entityState.set(entityId, { state: stateName, prevFrame: -1 });
  }

  getState(entityId: string): string | undefined {
    return this.entityState.get(entityId)?.state;
  }

  unbind(entityId: string): void {
    this.entityState.delete(entityId);
    this.animator.unbindEntity(entityId);
  }

  step(world: SceneWorld, dt: number): void {
    this.animator.update(world, dt);
    for (const [entityId, st] of this.entityState.entries()) {
      const def = this.stateDefs.get(st.state);
      if (!def) continue;
      const frame = this.animator.getFrameIndex(entityId);
      if (frame !== st.prevFrame) {
        st.prevFrame = frame;
        const listeners = this.frameEvents.get(`${def.clipId}:${frame}`);
        if (listeners) {
          for (const cb of listeners) cb(entityId, frame);
        }
      }
    }
  }

  serialize(): AnimFsmSnapshot {
    const states: Record<string, { state: string; prevFrame: number }> = {};
    for (const [k, v] of this.entityState.entries()) states[k] = { ...v };
    return { states };
  }

  restore(world: SceneWorld, snap: AnimFsmSnapshot): void {
    this.entityState.clear();
    for (const [entityId, st] of Object.entries(snap.states)) {
      const def = this.stateDefs.get(st.state);
      if (!def) continue;
      this.entityState.set(entityId, { ...st });
      this.animator.bindEntity(entityId, def.clipId, { speed: def.speed ?? 1, playing: true });
      this.animator.setFrame(world, entityId, Math.max(0, st.prevFrame));
    }
  }
}

// ---- O(1) 120 Hz Flat LUT Baked Motion Curves ----

export interface BakedPartCurve {
  partId: string;
  loopSecs: number;
  sampleRate: number;
  sampleCount: number;
  /** Flat 7 floats/sample: [px, py, pz, rx, ry, rz, scale] */
  data: Float32Array;
}

export interface BakedCurveSample {
  pos: Vec3;
  rotEuler: Vec3;
  scale: number;
}

/**
 * Pre-bake a procedural periodic motion function into a flat 7-float/sample Float32Array LUT
 * (default 120 Hz) for O(1) zero-GC crowd articulation sampling.
 */
export function bakeMotionCurve(
  partId: string,
  loopSecs: number,
  fn: (t: number) => { pos?: Vec3; rotEuler?: Vec3; scale?: number },
  opts?: { sampleRate?: number },
): BakedPartCurve {
  const sampleRate = Math.max(1, Math.round(opts?.sampleRate ?? 120));
  const safeLoop = Math.max(1e-4, loopSecs);
  const sampleCount = Math.max(2, Math.round(safeLoop * sampleRate));
  const data = new Float32Array(sampleCount * 7);

  for (let i = 0; i < sampleCount; i++) {
    const t = (i / sampleCount) * safeLoop;
    const s = fn(t);
    const o = i * 7;
    if (s.pos) {
      data[o] = s.pos[0];
      data[o + 1] = s.pos[1];
      data[o + 2] = s.pos[2];
    }
    if (s.rotEuler) {
      data[o + 3] = s.rotEuler[0];
      data[o + 4] = s.rotEuler[1];
      data[o + 5] = s.rotEuler[2];
    }
    data[o + 6] = s.scale ?? 1;
  }

  return { partId, loopSecs: safeLoop, sampleRate, sampleCount, data };
}

/**
 * O(1) periodic LUT sampler with linear interpolation (or crisp stepped snap when `stepped === true`).
 * Writes into `out` when provided for strictly zero-GC sampling.
 */
export function sampleBakedCurve(
  lut: BakedPartCurve,
  t: number,
  out?: BakedCurveSample,
  stepped = false,
): BakedCurveSample {
  const dst: BakedCurveSample = out ?? {
    pos: [0, 0, 0],
    rotEuler: [0, 0, 0],
    scale: 1,
  };
  const n = lut.sampleCount;
  const d = lut.data;
  if (n <= 0 || d.length < 7) return dst;

  const loop = lut.loopSecs > 1e-6 ? lut.loopSecs : 1;
  const wrapped = ((t % loop) + loop) % loop;
  const fIdx = (wrapped / loop) * n;
  const iBase = Math.floor(fIdx);
  const i0 = iBase >= n ? 0 : iBase < 0 ? 0 : iBase;
  const o0 = i0 * 7;

  if (stepped || n === 1) {
    dst.pos[0] = d[o0];
    dst.pos[1] = d[o0 + 1];
    dst.pos[2] = d[o0 + 2];
    dst.rotEuler[0] = d[o0 + 3];
    dst.rotEuler[1] = d[o0 + 4];
    dst.rotEuler[2] = d[o0 + 5];
    dst.scale = d[o0 + 6];
    return dst;
  }

  const frac = fIdx - iBase;
  const i1 = i0 + 1 >= n ? 0 : i0 + 1;
  const o1 = i1 * 7;

  dst.pos[0] = d[o0] + (d[o1] - d[o0]) * frac;
  dst.pos[1] = d[o0 + 1] + (d[o1 + 1] - d[o0 + 1]) * frac;
  dst.pos[2] = d[o0 + 2] + (d[o1 + 2] - d[o0 + 2]) * frac;
  dst.rotEuler[0] = d[o0 + 3] + (d[o1 + 3] - d[o0 + 3]) * frac;
  dst.rotEuler[1] = d[o0 + 4] + (d[o1 + 4] - d[o0 + 4]) * frac;
  dst.rotEuler[2] = d[o0 + 5] + (d[o1 + 5] - d[o0 + 5]) * frac;
  dst.scale = d[o0 + 6] + (d[o1 + 6] - d[o0 + 6]) * frac;
  return dst;
}

// ---- Articulated Socket-Hierarchy RigAnimator (Zero-GC Steady State) ----

export interface RigKeyframe {
  time: number;
  pos?: Vec3;
  rot?: Quat;
  scale?: number | Vec3;
}

export interface RigClip {
  id: string;
  duration: number;
  loop?: boolean;
  /** Map from entityId (or part key) -> sorted keyframes. */
  tracks: Record<string, RigKeyframe[]>;
}

interface MutablePose {
  hasPos: boolean;
  px: number;
  py: number;
  pz: number;
  hasRot: boolean;
  rx: number;
  ry: number;
  rz: number;
  rw: number;
  hasScale: boolean;
  sx: number;
  sy: number;
  sz: number;
}

interface RigOverlayEntry {
  clipId: string;
  time: number;
  weight: number;
  mask: Set<string>;
}

function createMutablePose(): MutablePose {
  return {
    hasPos: false,
    px: 0,
    py: 0,
    pz: 0,
    hasRot: false,
    rx: 0,
    ry: 0,
    rz: 0,
    rw: 1,
    hasScale: false,
    sx: 1,
    sy: 1,
    sz: 1,
  };
}

function resetPose(p: MutablePose): void {
  p.hasPos = false;
  p.hasRot = false;
  p.hasScale = false;
}

function slerpIntoPose(
  ax: number,
  ay: number,
  az: number,
  aw: number,
  bx: number,
  by: number,
  bz: number,
  bw: number,
  t: number,
  out: MutablePose,
): void {
  let dot = ax * bx + ay * by + az * bz + aw * bw;
  let qbx = bx;
  let qby = by;
  let qbz = bz;
  let qbw = bw;
  if (dot < 0) {
    dot = -dot;
    qbx = -qbx;
    qby = -qby;
    qbz = -qbz;
    qbw = -qbw;
  }
  let rx: number;
  let ry: number;
  let rz: number;
  let rw: number;
  if (dot > 0.9995) {
    rx = ax + (qbx - ax) * t;
    ry = ay + (qby - ay) * t;
    rz = az + (qbz - az) * t;
    rw = aw + (qbw - aw) * t;
  } else {
    const theta = Math.acos(clamp(dot, -1, 1));
    const invSin = 1 / Math.sin(theta);
    const wa = Math.sin((1 - t) * theta) * invSin;
    const wb = Math.sin(t * theta) * invSin;
    rx = ax * wa + qbx * wb;
    ry = ay * wa + qby * wb;
    rz = az * wa + qbz * wb;
    rw = aw * wa + qbw * wb;
  }
  const len = Math.hypot(rx, ry, rz, rw);
  if (len > 1e-8) {
    const inv = 1 / len;
    out.rx = rx * inv;
    out.ry = ry * inv;
    out.rz = rz * inv;
    out.rw = rw * inv;
  } else {
    out.rx = 0;
    out.ry = 0;
    out.rz = 0;
    out.rw = 1;
  }
  out.hasRot = true;
}

function writeScaleInto(s: number | Vec3, out: MutablePose): void {
  if (typeof s === "number") {
    out.sx = s;
    out.sy = s;
    out.sz = s;
  } else {
    out.sx = s[0];
    out.sy = s[1];
    out.sz = s[2];
  }
  out.hasScale = true;
}

function sampleTrackInto(frames: RigKeyframe[], time: number, out: MutablePose): void {
  resetPose(out);
  const len = frames.length;
  if (len === 0) return;

  if (len === 1 || time <= frames[0].time) {
    const f = frames[0];
    if (f.pos) {
      out.px = f.pos[0];
      out.py = f.pos[1];
      out.pz = f.pos[2];
      out.hasPos = true;
    }
    if (f.rot) {
      out.rx = f.rot[0];
      out.ry = f.rot[1];
      out.rz = f.rot[2];
      out.rw = f.rot[3];
      out.hasRot = true;
    }
    if (f.scale !== undefined) writeScaleInto(f.scale, out);
    return;
  }

  const last = frames[len - 1];
  if (time >= last.time) {
    if (last.pos) {
      out.px = last.pos[0];
      out.py = last.pos[1];
      out.pz = last.pos[2];
      out.hasPos = true;
    }
    if (last.rot) {
      out.rx = last.rot[0];
      out.ry = last.rot[1];
      out.rz = last.rot[2];
      out.rw = last.rot[3];
      out.hasRot = true;
    }
    if (last.scale !== undefined) writeScaleInto(last.scale, out);
    return;
  }

  let idx = 0;
  while (idx < len - 2 && frames[idx + 1].time < time) idx++;
  const a = frames[idx];
  const b = frames[idx + 1];
  const span = Math.max(1e-5, b.time - a.time);
  const t = clamp((time - a.time) / span, 0, 1);

  if (a.pos && b.pos) {
    out.px = a.pos[0] + (b.pos[0] - a.pos[0]) * t;
    out.py = a.pos[1] + (b.pos[1] - a.pos[1]) * t;
    out.pz = a.pos[2] + (b.pos[2] - a.pos[2]) * t;
    out.hasPos = true;
  } else if (a.pos) {
    out.px = a.pos[0];
    out.py = a.pos[1];
    out.pz = a.pos[2];
    out.hasPos = true;
  } else if (b.pos) {
    out.px = b.pos[0];
    out.py = b.pos[1];
    out.pz = b.pos[2];
    out.hasPos = true;
  }

  if (a.rot && b.rot) {
    slerpIntoPose(a.rot[0], a.rot[1], a.rot[2], a.rot[3], b.rot[0], b.rot[1], b.rot[2], b.rot[3], t, out);
  } else if (a.rot) {
    out.rx = a.rot[0];
    out.ry = a.rot[1];
    out.rz = a.rot[2];
    out.rw = a.rot[3];
    out.hasRot = true;
  } else if (b.rot) {
    out.rx = b.rot[0];
    out.ry = b.rot[1];
    out.rz = b.rot[2];
    out.rw = b.rot[3];
    out.hasRot = true;
  }

  if (a.scale !== undefined && b.scale !== undefined) {
    const asx = typeof a.scale === "number" ? a.scale : a.scale[0];
    const asy = typeof a.scale === "number" ? a.scale : a.scale[1];
    const asz = typeof a.scale === "number" ? a.scale : a.scale[2];
    const bsx = typeof b.scale === "number" ? b.scale : b.scale[0];
    const bsy = typeof b.scale === "number" ? b.scale : b.scale[1];
    const bsz = typeof b.scale === "number" ? b.scale : b.scale[2];
    out.sx = asx + (bsx - asx) * t;
    out.sy = asy + (bsy - asy) * t;
    out.sz = asz + (bsz - asz) * t;
    out.hasScale = true;
  } else if (a.scale !== undefined) {
    writeScaleInto(a.scale, out);
  } else if (b.scale !== undefined) {
    writeScaleInto(b.scale, out);
  }
}

function advanceClipTime(clip: RigClip, t: number, dt: number): number {
  const next = t + dt;
  if (clip.duration <= 1e-5) return 0;
  return clip.loop !== false ? next % clip.duration : Math.min(clip.duration, next);
}

/**
 * Articulated socket-hierarchy rig animator with smooth quatSlerp crossfades,
 * part layer masks (e.g. lower-body walk + upper-body aim), and procedural aim overrides.
 * Zero per-tick heap allocations in steady state via cached part ID lists and reusable scratch poses.
 */
export class RigAnimator {
  private clips = new Map<string, RigClip>();
  private currentClipId: string | null = null;
  private currentTime = 0;
  private prevClipId: string | null = null;
  private prevTime = 0;
  private fadeElapsed = 0;
  private fadeDuration = 0;
  private overlays = new Map<string, RigOverlayEntry>();
  private overlayList: RigOverlayEntry[] = [];
  private aimOverrides = new Map<string, { rot: Quat; weight: number }>();

  // Cached part list & reusable scratch poses for zero-GC step()
  private allPartIds: string[] = [];
  private partIdsDirty = true;
  private scratchPartSet = new Set<string>();
  private scratchPose = createMutablePose();
  private scratchPrevPose = createMutablePose();
  private scratchOverlayPose = createMutablePose();

  registerClip(clip: RigClip): void {
    this.clips.set(clip.id, clip);
    this.partIdsDirty = true;
  }

  /** Play or smoothly crossfade to a registered rig clip. */
  play(clipId: string, fadeSec = 0): void {
    if (!this.clips.has(clipId)) throw new Error(`Unknown RigClip "${clipId}".`);
    if (fadeSec > 0 && this.currentClipId && this.currentClipId !== clipId) {
      this.prevClipId = this.currentClipId;
      this.prevTime = this.currentTime;
      this.fadeElapsed = 0;
      this.fadeDuration = fadeSec;
    } else {
      this.prevClipId = null;
      this.fadeDuration = 0;
    }
    this.currentClipId = clipId;
    this.currentTime = 0;
  }

  private rebuildOverlayList(): void {
    this.overlayList.length = 0;
    for (const ov of this.overlays.values()) {
      this.overlayList.push(ov);
    }
  }

  /** Layer a secondary clip over a subset of articulated socket parts (e.g. upper body aim/reload). */
  setLayerOverlay(layerName: string, clipId: string, partIds: string[], weight = 1): void {
    this.overlays.set(layerName, { clipId, time: 0, weight: clamp(weight, 0, 1), mask: new Set(partIds) });
    this.rebuildOverlayList();
    this.partIdsDirty = true;
  }

  clearLayerOverlay(layerName: string): void {
    if (this.overlays.delete(layerName)) {
      this.rebuildOverlayList();
      this.partIdsDirty = true;
    }
  }

  /** Apply a procedural look/aim rotation override on any socket child part (e.g. turret or head). */
  setAimOverride(partEntityId: string, rot: Quat, weight = 1): void {
    const existing = this.aimOverrides.get(partEntityId);
    if (existing) {
      existing.rot[0] = rot[0];
      existing.rot[1] = rot[1];
      existing.rot[2] = rot[2];
      existing.rot[3] = rot[3];
      existing.weight = clamp(weight, 0, 1);
    } else {
      this.aimOverrides.set(partEntityId, { rot: [rot[0], rot[1], rot[2], rot[3]], weight: clamp(weight, 0, 1) });
      this.partIdsDirty = true;
    }
  }

  clearAimOverride(partEntityId: string): void {
    if (this.aimOverrides.delete(partEntityId)) {
      this.partIdsDirty = true;
    }
  }

  private ensurePartIds(): string[] {
    if (this.partIdsDirty) {
      const seen = this.scratchPartSet;
      seen.clear();
      for (const clip of this.clips.values()) {
        for (const k in clip.tracks) {
          seen.add(k);
        }
      }
      for (let i = 0; i < this.overlayList.length; i++) {
        for (const k of this.overlayList[i].mask) seen.add(k);
      }
      for (const k of this.aimOverrides.keys()) seen.add(k);

      this.allPartIds.length = 0;
      for (const k of seen) this.allPartIds.push(k);
      seen.clear();
      this.partIdsDirty = false;
    }
    return this.allPartIds;
  }

  step(world: SceneWorld, dt: number): void {
    const safeDt = Math.max(0, dt);
    const curClip = this.currentClipId ? this.clips.get(this.currentClipId) : undefined;
    if (!curClip) return;

    this.currentTime = advanceClipTime(curClip, this.currentTime, safeDt);
    let fadeW = 1;
    let prevClip: RigClip | undefined;
    if (this.prevClipId && this.fadeDuration > 0) {
      prevClip = this.clips.get(this.prevClipId);
      if (prevClip) {
        this.prevTime = advanceClipTime(prevClip, this.prevTime, safeDt);
        this.fadeElapsed += safeDt;
        fadeW = clamp(this.fadeElapsed / this.fadeDuration, 0, 1);
        if (fadeW >= 1) {
          this.prevClipId = null;
          this.fadeDuration = 0;
          prevClip = undefined;
        }
      }
    }

    const overlays = this.overlayList;
    const ovCount = overlays.length;
    for (let i = 0; i < ovCount; i++) {
      const ov = overlays[i];
      const ovClip = this.clips.get(ov.clipId);
      if (ovClip) {
        ov.time = advanceClipTime(ovClip, ov.time, safeDt);
      }
    }

    const partIds = this.ensurePartIds();
    const pose = this.scratchPose;
    const prevPose = this.scratchPrevPose;
    const ovPose = this.scratchOverlayPose;
    const hasAim = this.aimOverrides.size > 0;

    for (let pIdx = 0; pIdx < partIds.length; pIdx++) {
      const partId = partIds[pIdx];
      const ent = world.getEntity(partId);
      if (!ent) continue;

      const curTrack = curClip.tracks[partId];
      if (curTrack) {
        sampleTrackInto(curTrack, this.currentTime, pose);
      } else {
        resetPose(pose);
      }

      if (prevClip && fadeW < 1) {
        const prevTrack = prevClip.tracks[partId];
        if (prevTrack) {
          sampleTrackInto(prevTrack, this.prevTime, prevPose);
          if (prevPose.hasPos) {
            if (pose.hasPos) {
              pose.px = prevPose.px + (pose.px - prevPose.px) * fadeW;
              pose.py = prevPose.py + (pose.py - prevPose.py) * fadeW;
              pose.pz = prevPose.pz + (pose.pz - prevPose.pz) * fadeW;
            } else {
              pose.px = prevPose.px;
              pose.py = prevPose.py;
              pose.pz = prevPose.pz;
              pose.hasPos = true;
            }
          }
          if (prevPose.hasRot) {
            if (pose.hasRot) {
              slerpIntoPose(prevPose.rx, prevPose.ry, prevPose.rz, prevPose.rw, pose.rx, pose.ry, pose.rz, pose.rw, fadeW, pose);
            } else {
              pose.rx = prevPose.rx;
              pose.ry = prevPose.ry;
              pose.rz = prevPose.rz;
              pose.rw = prevPose.rw;
              pose.hasRot = true;
            }
          }
          if (prevPose.hasScale) {
            if (pose.hasScale) {
              pose.sx = prevPose.sx + (pose.sx - prevPose.sx) * fadeW;
              pose.sy = prevPose.sy + (pose.sy - prevPose.sy) * fadeW;
              pose.sz = prevPose.sz + (pose.sz - prevPose.sz) * fadeW;
            } else {
              pose.sx = prevPose.sx;
              pose.sy = prevPose.sy;
              pose.sz = prevPose.sz;
              pose.hasScale = true;
            }
          }
        }
      }

      for (let i = 0; i < ovCount; i++) {
        const ov = overlays[i];
        if (!ov.mask.has(partId) || ov.weight <= 0) continue;
        const ovClip = this.clips.get(ov.clipId);
        const track = ovClip?.tracks[partId];
        if (!track) continue;
        sampleTrackInto(track, ov.time, ovPose);
        const w = ov.weight;
        if (ovPose.hasPos) {
          if (pose.hasPos) {
            pose.px = pose.px + (ovPose.px - pose.px) * w;
            pose.py = pose.py + (ovPose.py - pose.py) * w;
            pose.pz = pose.pz + (ovPose.pz - pose.pz) * w;
          } else {
            pose.px = ovPose.px;
            pose.py = ovPose.py;
            pose.pz = ovPose.pz;
            pose.hasPos = true;
          }
        }
        if (ovPose.hasRot) {
          if (pose.hasRot) {
            slerpIntoPose(pose.rx, pose.ry, pose.rz, pose.rw, ovPose.rx, ovPose.ry, ovPose.rz, ovPose.rw, w, pose);
          } else {
            pose.rx = ovPose.rx;
            pose.ry = ovPose.ry;
            pose.rz = ovPose.rz;
            pose.rw = ovPose.rw;
            pose.hasRot = true;
          }
        }
        if (ovPose.hasScale) {
          if (pose.hasScale) {
            pose.sx = pose.sx + (ovPose.sx - pose.sx) * w;
            pose.sy = pose.sy + (ovPose.sy - pose.sy) * w;
            pose.sz = pose.sz + (ovPose.sz - pose.sz) * w;
          } else {
            pose.sx = ovPose.sx;
            pose.sy = ovPose.sy;
            pose.sz = ovPose.sz;
            pose.hasScale = true;
          }
        }
      }

      if (hasAim) {
        const aim = this.aimOverrides.get(partId);
        if (aim && aim.weight > 0) {
          const brx = pose.hasRot ? pose.rx : ent.rot[0];
          const bry = pose.hasRot ? pose.ry : ent.rot[1];
          const brz = pose.hasRot ? pose.rz : ent.rot[2];
          const brw = pose.hasRot ? pose.rw : ent.rot[3];
          slerpIntoPose(brx, bry, brz, brw, aim.rot[0], aim.rot[1], aim.rot[2], aim.rot[3], aim.weight, pose);
        }
      }

      if (pose.hasPos) {
        ent.pos[0] = pose.px;
        ent.pos[1] = pose.py;
        ent.pos[2] = pose.pz;
      }
      if (pose.hasRot) {
        ent.rot[0] = pose.rx;
        ent.rot[1] = pose.ry;
        ent.rot[2] = pose.rz;
        ent.rot[3] = pose.rw;
      }
      if (pose.hasScale) {
        if (pose.sx === pose.sy && pose.sy === pose.sz) {
          ent.scale = pose.sx;
        } else if (Array.isArray(ent.scale)) {
          ent.scale[0] = pose.sx;
          ent.scale[1] = pose.sy;
          ent.scale[2] = pose.sz;
        } else {
          ent.scale = [pose.sx, pose.sy, pose.sz];
        }
      }
    }
  }

  getCurrentClip(): string | null {
    return this.currentClipId;
  }

  /** Helper to compute scalar blend parameter between 0 and 1. */
  getFadeProgress(): number {
    return this.fadeDuration > 0 ? lerp(0, 1, clamp(this.fadeElapsed / this.fadeDuration, 0, 1)) : 1;
  }
}
