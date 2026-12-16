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
  normalizeScale3,
  quatIdentity,
  quatSlerp,
  SpriteStackAnimator,
  vec3Lerp,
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

// ---- Articulated Socket-Hierarchy RigAnimator ----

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

interface SampledPose {
  pos?: Vec3;
  rot?: Quat;
  scale?: Vec3;
}

function sampleTrack(frames: RigKeyframe[], time: number): SampledPose {
  if (frames.length === 0) return {};
  if (frames.length === 1 || time <= frames[0].time) {
    const f = frames[0];
    return {
      pos: f.pos ? [...f.pos] : undefined,
      rot: f.rot ? [...f.rot] : undefined,
      scale: f.scale !== undefined ? normalizeScale3(f.scale) : undefined,
    };
  }
  const last = frames[frames.length - 1];
  if (time >= last.time) {
    return {
      pos: last.pos ? [...last.pos] : undefined,
      rot: last.rot ? [...last.rot] : undefined,
      scale: last.scale !== undefined ? normalizeScale3(last.scale) : undefined,
    };
  }
  let idx = 0;
  while (idx < frames.length - 2 && frames[idx + 1].time < time) idx++;
  const a = frames[idx];
  const b = frames[idx + 1];
  const span = Math.max(1e-5, b.time - a.time);
  const t = clamp((time - a.time) / span, 0, 1);

  return {
    pos: a.pos && b.pos ? vec3Lerp(a.pos, b.pos, t) : a.pos ? [...a.pos] : b.pos ? [...b.pos] : undefined,
    rot: a.rot && b.rot ? quatSlerp(a.rot, b.rot, t) : a.rot ? [...a.rot] : b.rot ? [...b.rot] : undefined,
    scale:
      a.scale !== undefined && b.scale !== undefined
        ? vec3Lerp(normalizeScale3(a.scale), normalizeScale3(b.scale), t)
        : a.scale !== undefined
          ? normalizeScale3(a.scale)
          : b.scale !== undefined
            ? normalizeScale3(b.scale)
            : undefined,
  };
}

/**
 * Articulated socket-hierarchy rig animator with smooth quatSlerp crossfades,
 * part layer masks (e.g. lower-body walk + upper-body aim), and procedural aim overrides.
 */
export class RigAnimator {
  private clips = new Map<string, RigClip>();
  private currentClipId: string | null = null;
  private currentTime = 0;
  private prevClipId: string | null = null;
  private prevTime = 0;
  private fadeElapsed = 0;
  private fadeDuration = 0;
  private overlays = new Map<string, { clipId: string; time: number; weight: number; mask: Set<string> }>();
  private aimOverrides = new Map<string, { rot: Quat; weight: number }>();

  registerClip(clip: RigClip): void {
    this.clips.set(clip.id, clip);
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

  /** Layer a secondary clip over a subset of articulated socket parts (e.g. upper body aim/reload). */
  setLayerOverlay(layerName: string, clipId: string, partIds: string[], weight = 1): void {
    this.overlays.set(layerName, { clipId, time: 0, weight: clamp(weight, 0, 1), mask: new Set(partIds) });
  }

  clearLayerOverlay(layerName: string): void {
    this.overlays.delete(layerName);
  }

  /** Apply a procedural look/aim rotation override on any socket child part (e.g. turret or head). */
  setAimOverride(partEntityId: string, rot: Quat, weight = 1): void {
    this.aimOverrides.set(partEntityId, { rot: [...rot], weight: clamp(weight, 0, 1) });
  }

  clearAimOverride(partEntityId: string): void {
    this.aimOverrides.delete(partEntityId);
  }

  step(world: SceneWorld, dt: number): void {
    const safeDt = Math.max(0, dt);
    const curClip = this.currentClipId ? this.clips.get(this.currentClipId) : undefined;
    if (!curClip) return;

    const advanceTime = (clip: RigClip, t: number): number => {
      const next = t + safeDt;
      if (clip.duration <= 1e-5) return 0;
      return clip.loop !== false ? next % clip.duration : Math.min(clip.duration, next);
    };

    this.currentTime = advanceTime(curClip, this.currentTime);
    let fadeW = 1;
    let prevClip: RigClip | undefined;
    if (this.prevClipId && this.fadeDuration > 0) {
      prevClip = this.clips.get(this.prevClipId);
      if (prevClip) {
        this.prevTime = advanceTime(prevClip, this.prevTime);
        this.fadeElapsed += safeDt;
        fadeW = clamp(this.fadeElapsed / this.fadeDuration, 0, 1);
        if (fadeW >= 1) {
          this.prevClipId = null;
          this.fadeDuration = 0;
          prevClip = undefined;
        }
      }
    }

    // Collect all affected part entity IDs
    const partIds = new Set<string>(Object.keys(curClip.tracks));
    if (prevClip) for (const k of Object.keys(prevClip.tracks)) partIds.add(k);
    for (const ov of this.overlays.values()) {
      const ovClip = this.clips.get(ov.clipId);
      if (ovClip) {
        ov.time = advanceTime(ovClip, ov.time);
        for (const k of ov.mask) partIds.add(k);
      }
    }
    for (const k of this.aimOverrides.keys()) partIds.add(k);

    for (const partId of partIds) {
      const ent = world.getEntity(partId);
      if (!ent) continue;

      let pose: SampledPose = curClip.tracks[partId]
        ? sampleTrack(curClip.tracks[partId], this.currentTime)
        : {};

      if (prevClip && prevClip.tracks[partId] && fadeW < 1) {
        const pPose = sampleTrack(prevClip.tracks[partId], this.prevTime);
        if (pPose.pos && pose.pos) pose.pos = vec3Lerp(pPose.pos, pose.pos, fadeW);
        else if (pPose.pos) pose.pos = pPose.pos;
        if (pPose.rot && pose.rot) pose.rot = quatSlerp(pPose.rot, pose.rot, fadeW);
        else if (pPose.rot) pose.rot = pPose.rot;
        if (pPose.scale && pose.scale) pose.scale = vec3Lerp(pPose.scale, pose.scale, fadeW);
        else if (pPose.scale) pose.scale = pPose.scale;
      }

      for (const ov of this.overlays.values()) {
        if (!ov.mask.has(partId) || ov.weight <= 0) continue;
        const ovClip = this.clips.get(ov.clipId);
        const track = ovClip?.tracks[partId];
        if (!track) continue;
        const oPose = sampleTrack(track, ov.time);
        if (oPose.pos) pose.pos = pose.pos ? vec3Lerp(pose.pos, oPose.pos, ov.weight) : oPose.pos;
        if (oPose.rot) pose.rot = pose.rot ? quatSlerp(pose.rot, oPose.rot, ov.weight) : oPose.rot;
        if (oPose.scale) pose.scale = pose.scale ? vec3Lerp(pose.scale, oPose.scale, ov.weight) : oPose.scale;
      }

      const aim = this.aimOverrides.get(partId);
      if (aim && aim.weight > 0) {
        const baseRot = pose.rot ?? ent.rot ?? quatIdentity();
        pose.rot = quatSlerp(baseRot, aim.rot, aim.weight);
      }

      if (pose.pos) ent.pos = pose.pos;
      if (pose.rot) ent.rot = pose.rot;
      if (pose.scale) {
        ent.scale =
          pose.scale[0] === pose.scale[1] && pose.scale[1] === pose.scale[2]
            ? pose.scale[0]
            : pose.scale;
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
