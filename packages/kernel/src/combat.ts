/**
 * Deterministic Action-Combat & Game-Feel Primitives for @aastack/kernel/combat
 * (100% zero-DOM pure ES2022):
 *  - Frame-rate-independent exponential friction damping
 *  - Soft-lock cone aim-assist targeting
 *  - Deterministic Arkham-style EngagementSlots combat token ring & flanking positions
 *  - Peak-latching irrational dual-sine PixelShake with exponential decay and optional pixel snapping
 */

import type { Vec3 } from "@aastack/core/sim";

/**
 * Apply exact frame-rate-independent exponential velocity damping (`vel *= exp(-friction * dt)`).
 * Mutates and returns `vel` in-place (zero allocations). Defaults to horizontal XZ damping only;
 * pass `includeY = true` to damp vertical velocity as well.
 */
export function applyExponentialFriction(
  vel: Vec3,
  friction: number,
  dt: number,
  includeY = false,
): Vec3 {
  const f = friction > 0 ? friction : 0;
  const h = dt > 0 ? dt : 0;
  if (f === 0 || h === 0) return vel;
  const factor = Math.exp(-f * h);
  vel[0] *= factor;
  if (includeY) vel[1] *= factor;
  vel[2] *= factor;
  return vel;
}

export interface ConeAimTarget {
  id: string;
  pos: Vec3;
  radius?: number;
  weight?: number;
}

/**
 * Find the highest-priority target inside a horizontal XZ cone of reach `reach` and cosine cutoff `minCos`
 * (default 0.5 = 60 deg half-angle). Scores candidates by blending alignment + proximity scaled by `weight`,
 * with deterministic ID tie-breaking.
 */
export function findConeAimTarget<T extends ConeAimTarget>(
  origin: Vec3,
  dirXZ: [number, number],
  targets: readonly T[],
  reach: number,
  minCos = 0.5,
): T | null {
  if (reach <= 0 || targets.length === 0) return null;
  const dirLen = Math.hypot(dirXZ[0], dirXZ[1]);
  if (dirLen < 1e-8) return null;
  const fx = dirXZ[0] / dirLen;
  const fz = dirXZ[1] / dirLen;
  const clampedMinCos = Math.max(-1, Math.min(1, minCos));
  const cosSpan = Math.max(1e-4, 1 - clampedMinCos);
  const invReach = 1 / Math.max(1e-4, reach);

  let best: T | null = null;
  let bestScore = -Infinity;

  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    const w = t.weight ?? 1;
    if (w <= 0) continue;

    const dx = t.pos[0] - origin[0];
    const dz = t.pos[2] - origin[2];
    const dist = Math.hypot(dx, dz);
    const tr = t.radius && t.radius > 0 ? t.radius : 0;
    const effDist = Math.max(0, dist - tr);
    if (effDist > reach) continue;

    const cosAngle = dist > 1e-6 ? (dx * fx + dz * fz) / dist : 1;
    if (cosAngle < clampedMinCos - 1e-6) continue;

    const alignScore = Math.max(0, Math.min(1, (cosAngle - clampedMinCos) / cosSpan));
    const proxScore = Math.max(0, Math.min(1, 1 - effDist * invReach));
    const score = (alignScore * 0.65 + proxScore * 0.35) * w;

    if (score > bestScore || (score === bestScore && (!best || t.id < best.id))) {
      bestScore = score;
      best = t;
    }
  }

  return best;
}

export interface EngagementSlotsOptions {
  /** Maximum simultaneous attackers permitted to engage closely (default 2). */
  maxEngaged?: number;
  /** Orbit / flanking waiting ring radius around the target (default 3.2). */
  ringRadius?: number;
  /** Minimum global gap in seconds between enemy melee swings (default 0.65). */
  swingGapSec?: number;
  /** Angular flanking spread in radians for waiting attackers (default 0.85). */
  flankBias?: number;
}

export interface EngagementSlotsSnapshot {
  engaged: Array<{ id: string; grantedAt: number }>;
  lastSwingSec: number | null;
  lastSwingerId: string | null;
}

function hashIdDeterministic(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/**
 * Deterministic combat token ring controlling how many melee attackers may engage at once,
 * pacing enemy attacks with a global swing gap, and computing horizontal flanking orbit positions
 * for waiting attackers.
 */
export class EngagementSlots {
  public readonly maxEngaged: number;
  public readonly ringRadius: number;
  public readonly swingGapSec: number;
  public readonly flankBias: number;

  private engaged = new Map<string, number>();
  private lastSwingSec = -Infinity;
  private lastSwingerId: string | null = null;

  constructor(opts: EngagementSlotsOptions = {}) {
    this.maxEngaged = Math.max(1, Math.floor(opts.maxEngaged ?? 2));
    this.ringRadius = Math.max(0.1, opts.ringRadius ?? 3.2);
    this.swingGapSec = Math.max(0, opts.swingGapSec ?? 0.65);
    this.flankBias = Math.max(0.1, opts.flankBias ?? 0.85);
  }

  /** Request an active engagement slot. Returns true if already held or newly granted. */
  requestSlot(attackerId: string, nowSec: number): boolean {
    if (this.engaged.has(attackerId)) return true;
    if (this.engaged.size < this.maxEngaged) {
      this.engaged.set(attackerId, nowSec);
      return true;
    }
    return false;
  }

  /** Release a held engagement slot so waiting attackers can rotate in. */
  releaseSlot(attackerId: string): void {
    this.engaged.delete(attackerId);
  }

  /** True if `attackerId` holds an active slot and the global swing cooldown has elapsed. */
  canSwing(attackerId: string, nowSec: number): boolean {
    if (!this.engaged.has(attackerId)) return false;
    return nowSec - this.lastSwingSec >= this.swingGapSec - 1e-6;
  }

  /** Record a committed melee swing timestamp to enforce `swingGapSec` pacing across attackers. */
  recordSwing(attackerId: string, nowSec: number): void {
    this.lastSwingSec = nowSec;
    this.lastSwingerId = attackerId;
  }

  /**
   * Compute a deterministic ring / flanking destination around `targetPos` in XZ.
   * Attackers waiting for a slot flank horizontally around the target using `flankBias` so crowds
   * encircle cleanly instead of stacking along a single approach line.
   */
  computeRingPos(
    attackerId: string,
    targetPos: Vec3,
    attackerPos: Vec3,
    slotIndex?: number,
  ): Vec3 {
    const dx = attackerPos[0] - targetPos[0];
    const dz = attackerPos[2] - targetPos[2];
    const baseAngle = Math.hypot(dx, dz) > 1e-5 ? Math.atan2(dz, dx) : 0;

    let angle = baseAngle;
    const isEngaged = this.engaged.has(attackerId);

    if (slotIndex !== undefined) {
      const idx = Math.max(0, Math.floor(slotIndex));
      const side = (idx & 1) === 0 ? 1 : -1;
      const tier = Math.floor(idx / 2) + 1;
      angle = baseAngle + side * tier * this.flankBias;
    } else if (isEngaged) {
      let idx = 0;
      for (const id of this.engaged.keys()) {
        if (id === attackerId) break;
        idx++;
      }
      if (idx > 0) {
        const side = (idx & 1) === 1 ? 1 : -1;
        const tier = Math.ceil(idx / 2);
        angle = baseAngle + side * tier * this.flankBias * 0.5;
      }
    } else {
      // Waiting attacker: flank horizontally left or right based on deterministic ID hash
      const h = hashIdDeterministic(attackerId);
      const side = (h & 1) === 0 ? 1 : -1;
      const tier = ((h >>> 1) % 3) + 1;
      angle = baseAngle + side * tier * this.flankBias;
    }

    return [
      targetPos[0] + Math.cos(angle) * this.ringRadius,
      targetPos[1],
      targetPos[2] + Math.sin(angle) * this.ringRadius,
    ];
  }

  hasSlot(attackerId: string): boolean {
    return this.engaged.has(attackerId);
  }

  get count(): number {
    return this.engaged.size;
  }

  activeIds(): string[] {
    return Array.from(this.engaged.keys());
  }

  clear(): void {
    this.engaged.clear();
    this.lastSwingSec = -Infinity;
    this.lastSwingerId = null;
  }

  snapshot(): EngagementSlotsSnapshot {
    const engaged: Array<{ id: string; grantedAt: number }> = [];
    for (const [id, grantedAt] of this.engaged.entries()) {
      engaged.push({ id, grantedAt });
    }
    return {
      engaged,
      lastSwingSec: Number.isFinite(this.lastSwingSec) ? this.lastSwingSec : null,
      lastSwingerId: this.lastSwingerId,
    };
  }

  restore(snap: EngagementSlotsSnapshot): void {
    this.engaged.clear();
    for (let i = 0; i < snap.engaged.length; i++) {
      const e = snap.engaged[i];
      this.engaged.set(e.id, e.grantedAt);
    }
    this.lastSwingSec = snap.lastSwingSec === null ? -Infinity : snap.lastSwingSec;
    this.lastSwingerId = snap.lastSwingerId;
  }
}

export interface PixelShakeOptions {
  /** Default exponential decay rate in 1/sec (default 14). */
  decay?: number;
  /** Optional snap grid in pixels or world units (0 = unsnapped, default 0). */
  snapPx?: number;
  /** Amplitude cutoff below which shake zeroes cleanly (default 1e-3). */
  epsilon?: number;
}

/**
 * Deterministic peak-latching irrational dual-sine camera/screen shake with exponential decay
 * and optional pixel-grid snapping (`snapPx`). Zero allocations when `out` tuple is provided.
 */
export class PixelShake {
  private amp = 0;
  private decay: number;
  private defaultDecay: number;
  private snapPx: number;
  private epsilon: number;
  private time = 0;

  constructor(opts: PixelShakeOptions = {}) {
    this.defaultDecay = Math.max(0.01, opts.decay ?? 14);
    this.decay = this.defaultDecay;
    this.snapPx = Math.max(0, opts.snapPx ?? 0);
    this.epsilon = Math.max(1e-6, opts.epsilon ?? 1e-3);
  }

  get amplitude(): number {
    return this.amp;
  }

  /** Trigger or peak-latch a shake impulse without weakening a stronger active shake. */
  trigger(amp: number, decay?: number): void {
    const a = Math.max(0, amp);
    const wasIdle = this.amp <= this.epsilon;
    if (a >= this.amp || wasIdle) {
      this.amp = Math.max(this.amp, a);
      if (decay !== undefined) {
        this.decay = Math.max(0.01, decay);
      } else if (wasIdle) {
        this.decay = this.defaultDecay;
      }
    }
  }

  /** Advance shake clock by `dt` seconds and return snapped `[ox, oy]` offset. */
  step(dt: number, out?: [number, number]): [number, number] {
    const safeDt = Math.max(0, dt);
    this.time += safeDt;

    if (this.amp <= this.epsilon) {
      this.amp = 0;
      if (out) {
        out[0] = 0;
        out[1] = 0;
        return out;
      }
      return [0, 0];
    }

    const t = this.time;
    const wx = (Math.sin(t * 53.7) + 0.5 * Math.sin(t * 89.3)) / 1.5;
    const wy = (Math.cos(t * 61.1) + 0.5 * Math.sin(t * 97.7)) / 1.5;

    let ox = wx * this.amp;
    let oy = wy * this.amp;
    if (this.snapPx > 0) {
      ox = Math.round(ox / this.snapPx) * this.snapPx;
      oy = Math.round(oy / this.snapPx) * this.snapPx;
    }
    if (ox === 0) ox = 0;
    if (oy === 0) oy = 0;

    this.amp *= Math.exp(-this.decay * safeDt);
    if (this.amp < this.epsilon) {
      this.amp = 0;
    }

    if (out) {
      out[0] = ox;
      out[1] = oy;
      return out;
    }
    return [ox, oy];
  }

  reset(): void {
    this.amp = 0;
    this.time = 0;
    this.decay = this.defaultDecay;
  }
}
