/**
 * 3D Layered Physics Engine, Swept TOI CCD, Kinematic moveAndSlide (Slopes + Terrace Step-Up),
 * Deterministic Sorted Triggers, 1-Draw-Call Sprite Un-Stacking Destruction, and GPU Force Fields
 * for @aastack/kernel/physics (100% zero-DOM pure ES2022).
 */

import {
  clamp,
  CsrAabbGridXZ,
  quatFromAxisAngle,
  quatIdentity,
  quatMul,
  quatNorm,
  quatRotateVec3,
  vec3Norm,
} from "@aastack/core/sim";
import type { EntityState, Quat, SceneWorld, Vec3 } from "@aastack/core/sim";
import type { SeededRng } from "./sim.js";

export const LAYER_WORLD = 1 << 0;
export const LAYER_PLAYER = 1 << 1;
export const LAYER_ENEMY = 1 << 2;
export const LAYER_PROJECTILE = 1 << 3;
export const LAYER_TRIGGER = 1 << 4;
export const LAYER_DEBRIS = 1 << 5;
export const LAYER_FOLIAGE = 1 << 6;
export const LAYER_ALL = 0xffffffff;

export type BodyKind = "static" | "kinematic" | "dynamic" | "sensor";

export type ColliderShape =
  | { type: "aabb"; halfExtents: Vec3 }
  | { type: "sphere"; radius: number }
  | { type: "capsule"; radius: number; halfHeight: number };

export interface PhysicsBody {
  id: string;
  entityId?: string;
  kind: BodyKind;
  shape: ColliderShape;
  pos: Vec3;
  vel: Vec3;
  angVel: Vec3;
  rot: Quat;
  mass: number;
  invMass: number;
  restitution: number;
  friction: number;
  gravityScale: number;
  layer: number;
  mask: number;
  ccd: boolean;
  sleeping: boolean;
  sleepTimer: number;
  onFloor: boolean;
  lifetime?: number;
  age: number;
  /** Optional local +Y offset from asset pivot to slice center of mass (for sliceClip unstack slabs). */
  sliceComOffsetY?: number;
  tag?: string;
  userData?: unknown;
}

export interface CreateBodyOptions {
  id: string;
  entityId?: string;
  kind?: BodyKind;
  shape: ColliderShape;
  pos: Vec3;
  vel?: Vec3;
  angVel?: Vec3;
  rot?: Quat;
  mass?: number;
  restitution?: number;
  friction?: number;
  gravityScale?: number;
  layer?: number;
  mask?: number;
  ccd?: boolean;
  lifetime?: number;
  /** Optional local +Y offset from asset pivot to slice center of mass (for sliceClip unstack slabs). */
  sliceComOffsetY?: number;
  tag?: string;
  userData?: unknown;
}

export interface ContactManifold {
  bodyA: string;
  bodyB: string;
  /** Collision normal pointing from B toward A (push direction for A). */
  normal: Vec3;
  penetration: number;
  point: Vec3;
}

export interface SweepHit {
  bodyId: string;
  t: number;
  point: Vec3;
  normal: Vec3;
}

export interface RaycastHit {
  bodyId: string;
  entityId?: string;
  /** Hit distance along the normalized ray direction (world units in [0, maxDist]). */
  distance: number;
  /** Normalized fraction along the ray segment in [0, 1] (`distance / maxDist`). */
  t: number;
  point: Vec3;
  normal: Vec3;
}

export interface PhysicsWorldSnapshot {
  gravity: Vec3;
  groundY: number | null;
  useTerrain: boolean;
  bodies: PhysicsBody[];
  forceFields: ForceField[];
  activeTriggers: string[];
}

export interface MoveAndSlideResult {
  pos: Vec3;
  vel: Vec3;
  onFloor: boolean;
  onWall: boolean;
  onCeiling: boolean;
  steppedUp: boolean;
  floorNormal: Vec3;
  hitIds: string[];
}

export interface TriggerEvent {
  sensorId: string;
  otherId: string;
  sensorEntityId?: string;
  otherEntityId?: string;
}

export interface ForceField {
  id: string;
  kind: "radial" | "vortex" | "directional";
  pos: Vec3;
  /** Direction vector for "directional" fields (or swirl axis for "vortex", default [0,1,0]). */
  dir?: Vec3;
  radius: number;
  strength: number;
  /** Optional upward lift added to debris & radial fields (default 0). */
  lift?: number;
  /** Optional entity tag filter for GPU foliage bending (e.g. "tree" or "foliage"). */
  bendTag?: string;
  /** Maximum voxel bend amplitude applied to EntityState.bend (default 6.5). */
  maxBend?: number;
  /** Collision layer mask affected by dynamic physics forces (default LAYER_ALL). */
  mask?: number;
  enabled?: boolean;
}

export interface PhysicsWorldOptions {
  gravity?: Vec3;
  cellSize?: number;
  /** Optional flat ground plane Y coordinate (set null to disable). */
  groundY?: number | null;
  /** Enable automatic terrain heightfield grounding via SceneWorld.sampleTerrainHeight(). */
  useTerrain?: boolean;
}

function shapeHalfX(shape: ColliderShape): number {
  return shape.type === "aabb" ? shape.halfExtents[0] : shape.radius;
}

function shapeHalfY(shape: ColliderShape): number {
  return shape.type === "aabb"
    ? shape.halfExtents[1]
    : shape.type === "sphere"
      ? shape.radius
      : shape.halfHeight + shape.radius;
}

function shapeHalfZ(shape: ColliderShape): number {
  return shape.type === "aabb" ? shape.halfExtents[2] : shape.radius;
}

function cloneShape(shape: ColliderShape): ColliderShape {
  if (shape.type === "aabb") {
    return {
      type: "aabb",
      halfExtents: [shape.halfExtents[0], shape.halfExtents[1], shape.halfExtents[2]],
    };
  }
  if (shape.type === "sphere") {
    return { type: "sphere", radius: shape.radius };
  }
  return { type: "capsule", radius: shape.radius, halfHeight: shape.halfHeight };
}

function cloneBody(b: PhysicsBody): PhysicsBody {
  return {
    id: b.id,
    entityId: b.entityId,
    kind: b.kind,
    shape: cloneShape(b.shape),
    pos: [b.pos[0], b.pos[1], b.pos[2]],
    vel: [b.vel[0], b.vel[1], b.vel[2]],
    angVel: [b.angVel[0], b.angVel[1], b.angVel[2]],
    rot: [b.rot[0], b.rot[1], b.rot[2], b.rot[3]],
    mass: b.mass,
    invMass: b.invMass,
    restitution: b.restitution,
    friction: b.friction,
    gravityScale: b.gravityScale,
    layer: b.layer,
    mask: b.mask,
    ccd: b.ccd,
    sleeping: b.sleeping,
    sleepTimer: b.sleepTimer,
    onFloor: b.onFloor,
    lifetime: b.lifetime,
    age: b.age,
    sliceComOffsetY: b.sliceComOffsetY,
    tag: b.tag,
    userData: b.userData,
  };
}

function cloneForceField(f: ForceField): ForceField {
  return {
    ...f,
    pos: [f.pos[0], f.pos[1], f.pos[2]],
    dir: f.dir ? [f.dir[0], f.dir[1], f.dir[2]] : undefined,
  };
}

function sortAndDedupInt32(buf: Int32Array, count: number): number {
  if (count <= 1) return count;
  for (let i = 1; i < count; i++) {
    const v = buf[i];
    let j = i - 1;
    while (j >= 0 && buf[j] > v) {
      buf[j + 1] = buf[j];
      j--;
    }
    buf[j + 1] = v;
  }
  let out = 1;
  for (let i = 1; i < count; i++) {
    if (buf[i] !== buf[out - 1]) {
      buf[out++] = buf[i];
    }
  }
  return out;
}

function layersMatch(a: PhysicsBody, b: PhysicsBody): boolean {
  return ((a.layer & b.mask) !== 0) && ((b.layer & a.mask) !== 0);
}

/** Narrowphase contact test returning normal pointing from B -> A, penetration > 0, and contact point. */
function testOverlap(a: PhysicsBody, b: PhysicsBody): { normal: Vec3; penetration: number; point: Vec3 } | null {
  const sa = a.shape;
  const sb = b.shape;

  // Sphere vs Sphere
  if (sa.type === "sphere" && sb.type === "sphere") {
    const dx = a.pos[0] - b.pos[0];
    const dy = a.pos[1] - b.pos[1];
    const dz = a.pos[2] - b.pos[2];
    const rSum = sa.radius + sb.radius;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= rSum * rSum) return null;
    const d = Math.sqrt(d2);
    const n: Vec3 = d > 1e-6 ? [dx / d, dy / d, dz / d] : [0, 1, 0];
    return {
      normal: n,
      penetration: rSum - d,
      point: [b.pos[0] + n[0] * sb.radius, b.pos[1] + n[1] * sb.radius, b.pos[2] + n[2] * sb.radius],
    };
  }

  // AABB vs AABB
  if (sa.type === "aabb" && sb.type === "aabb") {
    const dx = a.pos[0] - b.pos[0];
    const dy = a.pos[1] - b.pos[1];
    const dz = a.pos[2] - b.pos[2];
    const ox = sa.halfExtents[0] + sb.halfExtents[0] - Math.abs(dx);
    if (ox <= 0) return null;
    const oy = sa.halfExtents[1] + sb.halfExtents[1] - Math.abs(dy);
    if (oy <= 0) return null;
    const oz = sa.halfExtents[2] + sb.halfExtents[2] - Math.abs(dz);
    if (oz <= 0) return null;

    if (oy <= ox && oy <= oz) {
      const sy = dy >= 0 ? 1 : -1;
      return {
        normal: [0, sy, 0],
        penetration: oy,
        point: [a.pos[0], b.pos[1] + sy * sb.halfExtents[1], a.pos[2]],
      };
    }
    if (ox <= oz) {
      const sx = dx >= 0 ? 1 : -1;
      return {
        normal: [sx, 0, 0],
        penetration: ox,
        point: [b.pos[0] + sx * sb.halfExtents[0], a.pos[1], a.pos[2]],
      };
    }
    const sz = dz >= 0 ? 1 : -1;
    return {
      normal: [0, 0, sz],
      penetration: oz,
      point: [a.pos[0], a.pos[1], b.pos[2] + sz * sb.halfExtents[2]],
    };
  }

  // Sphere or Capsule vs AABB (project vertical capsule segment to nearest Y to AABB)
  const testSphereAabb = (
    spPos: Vec3,
    r: number,
    boxPos: Vec3,
    he: Vec3,
  ): { normal: Vec3; penetration: number; point: Vec3 } | null => {
    const cx = clamp(spPos[0], boxPos[0] - he[0], boxPos[0] + he[0]);
    const cy = clamp(spPos[1], boxPos[1] - he[1], boxPos[1] + he[1]);
    const cz = clamp(spPos[2], boxPos[2] - he[2], boxPos[2] + he[2]);
    const dx = spPos[0] - cx;
    const dy = spPos[1] - cy;
    const dz = spPos[2] - cz;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= r * r) return null;
    if (d2 > 1e-10) {
      const d = Math.sqrt(d2);
      return { normal: [dx / d, dy / d, dz / d], penetration: r - d, point: [cx, cy, cz] };
    }
    // Sphere center is strictly inside the AABB: push out along minimum face distance
    const px = he[0] - Math.abs(spPos[0] - boxPos[0]);
    const py = he[1] - Math.abs(spPos[1] - boxPos[1]);
    const pz = he[2] - Math.abs(spPos[2] - boxPos[2]);
    if (py <= px && py <= pz) {
      const sy = spPos[1] >= boxPos[1] ? 1 : -1;
      return { normal: [0, sy, 0], penetration: py + r, point: [cx, boxPos[1] + sy * he[1], cz] };
    }
    if (px <= pz) {
      const sx = spPos[0] >= boxPos[0] ? 1 : -1;
      return { normal: [sx, 0, 0], penetration: px + r, point: [boxPos[0] + sx * he[0], cy, cz] };
    }
    const sz = spPos[2] >= boxPos[2] ? 1 : -1;
    return { normal: [0, 0, sz], penetration: pz + r, point: [cx, cy, boxPos[2] + sz * he[2]] };
  };

  const capsuleClosestY = (capPos: Vec3, hh: number, minY: number, maxY: number): number => {
    const segMin = capPos[1] - hh;
    const segMax = capPos[1] + hh;
    if (maxY < segMin) return segMin;
    if (minY > segMax) return segMax;
    return clamp((minY + maxY) * 0.5, Math.max(segMin, minY), Math.min(segMax, maxY));
  };

  if ((sa.type === "sphere" || sa.type === "capsule") && sb.type === "aabb") {
    const sy =
      sa.type === "capsule"
        ? capsuleClosestY(a.pos, sa.halfHeight, b.pos[1] - sb.halfExtents[1], b.pos[1] + sb.halfExtents[1])
        : a.pos[1];
    return testSphereAabb([a.pos[0], sy, a.pos[2]], sa.radius, b.pos, sb.halfExtents);
  }
  if (sa.type === "aabb" && (sb.type === "sphere" || sb.type === "capsule")) {
    const sy =
      sb.type === "capsule"
        ? capsuleClosestY(b.pos, sb.halfHeight, a.pos[1] - sa.halfExtents[1], a.pos[1] + sa.halfExtents[1])
        : b.pos[1];
    const hit = testSphereAabb([b.pos[0], sy, b.pos[2]], sb.radius, a.pos, sa.halfExtents);
    if (!hit) return null;
    return { normal: [-hit.normal[0], -hit.normal[1], -hit.normal[2]], penetration: hit.penetration, point: hit.point };
  }

  // Capsule vs Sphere / Capsule vs Capsule
  const aMinY = sa.type === "capsule" ? a.pos[1] - sa.halfHeight : a.pos[1];
  const aMaxY = sa.type === "capsule" ? a.pos[1] + sa.halfHeight : a.pos[1];
  const bMinY = sb.type === "capsule" ? b.pos[1] - sb.halfHeight : b.pos[1];
  const bMaxY = sb.type === "capsule" ? b.pos[1] + sb.halfHeight : b.pos[1];
  const ay = clamp((bMinY + bMaxY) * 0.5, aMinY, aMaxY);
  const by = clamp(ay, bMinY, bMaxY);
  const dx = a.pos[0] - b.pos[0];
  const dy = ay - by;
  const dz = a.pos[2] - b.pos[2];
  const rSum = (sa.type === "aabb" ? 0 : sa.radius) + (sb.type === "aabb" ? 0 : sb.radius);
  const d2 = dx * dx + dy * dy + dz * dz;
  if (d2 >= rSum * rSum) return null;
  const d = Math.sqrt(d2);
  const n: Vec3 = d > 1e-6 ? [dx / d, dy / d, dz / d] : [0, 1, 0];
  return { normal: n, penetration: rSum - d, point: [b.pos[0] + n[0] * rSum * 0.5, by, b.pos[2] + n[2] * rSum * 0.5] };
}

// Module-level scratch for zero-GC analytical ray/sweep hit normals
let _hitNx = 0;
let _hitNy = 0;
let _hitNz = 0;

/** Exact analytical ray-vs-AABB slab intersection returning t in [0, maxT], or -1 on miss. */
function intersectRayAabbScalar(
  rox: number,
  roy: number,
  roz: number,
  rdx: number,
  rdy: number,
  rdz: number,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
  maxT: number,
  allowInside: boolean,
): number {
  let tMin = 0;
  let tMax = maxT;
  let hitAxis = -1;
  let hitSign = 1;

  // X slab
  if (Math.abs(rdx) < 1e-8) {
    if (rox < minX || rox > maxX) return -1;
  } else {
    const inv = 1 / rdx;
    let t1 = (minX - rox) * inv;
    let t2 = (maxX - rox) * inv;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1; t1 = t2; t2 = tmp;
      sign = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      hitAxis = 0;
      hitSign = sign;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return -1;
  }

  // Y slab
  if (Math.abs(rdy) < 1e-8) {
    if (roy < minY || roy > maxY) return -1;
  } else {
    const inv = 1 / rdy;
    let t1 = (minY - roy) * inv;
    let t2 = (maxY - roy) * inv;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1; t1 = t2; t2 = tmp;
      sign = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      hitAxis = 1;
      hitSign = sign;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return -1;
  }

  // Z slab
  if (Math.abs(rdz) < 1e-8) {
    if (roz < minZ || roz > maxZ) return -1;
  } else {
    const inv = 1 / rdz;
    let t1 = (minZ - roz) * inv;
    let t2 = (maxZ - roz) * inv;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1; t1 = t2; t2 = tmp;
      sign = 1;
    }
    if (t1 > tMin) {
      tMin = t1;
      hitAxis = 2;
      hitSign = sign;
    }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return -1;
  }

  if (hitAxis < 0) {
    if (!allowInside) return -1;
    const len = Math.hypot(rdx, rdy, rdz);
    if (len > 1e-8) {
      _hitNx = -rdx / len;
      _hitNy = -rdy / len;
      _hitNz = -rdz / len;
    } else {
      _hitNx = 0;
      _hitNy = 1;
      _hitNz = 0;
    }
    return 0;
  }

  _hitNx = hitAxis === 0 ? hitSign : 0;
  _hitNy = hitAxis === 1 ? hitSign : 0;
  _hitNz = hitAxis === 2 ? hitSign : 0;
  return tMin;
}

/** Exact analytical unit-ray vs sphere intersection returning distance in [0, maxT], or -1 on miss. */
function intersectRaySphereScalar(
  rox: number,
  roy: number,
  roz: number,
  ux: number,
  uy: number,
  uz: number,
  cx: number,
  cy: number,
  cz: number,
  r: number,
  maxT: number,
): number {
  const ocx = rox - cx;
  const ocy = roy - cy;
  const ocz = roz - cz;
  const b = ocx * ux + ocy * uy + ocz * uz;
  const c = ocx * ocx + ocy * ocy + ocz * ocz - r * r;
  if (c <= 0) {
    _hitNx = -ux;
    _hitNy = -uy;
    _hitNz = -uz;
    return 0;
  }
  if (b > 0) return -1;
  const disc = b * b - c;
  if (disc < 0) return -1;
  const t = -b - Math.sqrt(disc);
  if (t < 0 || t > maxT) return -1;
  const invR = r > 1e-8 ? 1 / r : 1;
  _hitNx = (ocx + ux * t) * invR;
  _hitNy = (ocy + uy * t) * invR;
  _hitNz = (ocz + uz * t) * invR;
  return t;
}

/** Exact analytical unit-ray vs vertical Y-capsule intersection returning distance in [0, maxT], or -1 on miss. */
function intersectRayCapsuleScalar(
  rox: number,
  roy: number,
  roz: number,
  ux: number,
  uy: number,
  uz: number,
  cx: number,
  cy: number,
  cz: number,
  r: number,
  hh: number,
  maxT: number,
): number {
  const minY = cy - hh;
  const maxY = cy + hh;
  const clampedY = clamp(roy, minY, maxY);
  const dx0 = rox - cx;
  const dy0 = roy - clampedY;
  const dz0 = roz - cz;
  if (dx0 * dx0 + dy0 * dy0 + dz0 * dz0 <= r * r) {
    _hitNx = -ux;
    _hitNy = -uy;
    _hitNz = -uz;
    return 0;
  }

  let bestT = -1;
  let bestNx = 0;
  let bestNy = 1;
  let bestNz = 0;
  let curLimit = maxT;

  // Finite vertical cylinder wall
  const a = ux * ux + uz * uz;
  if (a > 1e-10) {
    const ocx = rox - cx;
    const ocz = roz - cz;
    const b = ocx * ux + ocz * uz;
    const c = ocx * ocx + ocz * ocz - r * r;
    const disc = b * b - a * c;
    if (disc >= 0) {
      const tCyl = (-b - Math.sqrt(disc)) / a;
      if (tCyl >= 0 && tCyl <= curLimit) {
        const hy = roy + uy * tCyl;
        if (hy >= minY && hy <= maxY) {
          const invR = r > 1e-8 ? 1 / r : 1;
          bestT = tCyl;
          curLimit = tCyl;
          bestNx = (ocx + ux * tCyl) * invR;
          bestNy = 0;
          bestNz = (ocz + uz * tCyl) * invR;
        }
      }
    }
  }

  // Top hemisphere cap
  const tTop = intersectRaySphereScalar(rox, roy, roz, ux, uy, uz, cx, maxY, cz, r, curLimit);
  if (tTop >= 0 && (bestT < 0 || tTop < bestT)) {
    bestT = tTop;
    curLimit = tTop;
    bestNx = _hitNx;
    bestNy = _hitNy;
    bestNz = _hitNz;
  }

  // Bottom hemisphere cap
  const tBot = intersectRaySphereScalar(rox, roy, roz, ux, uy, uz, cx, minY, cz, r, curLimit);
  if (tBot >= 0 && (bestT < 0 || tBot < bestT)) {
    bestT = tBot;
    bestNx = _hitNx;
    bestNy = _hitNy;
    bestNz = _hitNz;
  }

  if (bestT < 0) return -1;
  _hitNx = bestNx;
  _hitNy = bestNy;
  _hitNz = bestNz;
  return bestT;
}

/** Exact analytical unit-ray vs PhysicsBody collider intersection returning distance in [0, maxT], or -1 on miss. */
function intersectRayBodyScalar(
  rox: number,
  roy: number,
  roz: number,
  ux: number,
  uy: number,
  uz: number,
  b: PhysicsBody,
  maxT: number,
): number {
  const s = b.shape;
  if (s.type === "aabb") {
    const he = s.halfExtents;
    return intersectRayAabbScalar(
      rox, roy, roz,
      ux, uy, uz,
      b.pos[0] - he[0], b.pos[1] - he[1], b.pos[2] - he[2],
      b.pos[0] + he[0], b.pos[1] + he[1], b.pos[2] + he[2],
      maxT,
      true,
    );
  }
  if (s.type === "sphere") {
    return intersectRaySphereScalar(rox, roy, roz, ux, uy, uz, b.pos[0], b.pos[1], b.pos[2], s.radius, maxT);
  }
  return intersectRayCapsuleScalar(
    rox, roy, roz, ux, uy, uz,
    b.pos[0], b.pos[1], b.pos[2],
    s.radius, s.halfHeight, maxT,
  );
}

/** Exact 3D sphere-vs-PhysicsBody overlap test (zero allocations). */
function testSphereBodyOverlap(
  cx: number,
  cy: number,
  cz: number,
  radius: number,
  b: PhysicsBody,
): boolean {
  const s = b.shape;
  if (s.type === "sphere") {
    const dx = cx - b.pos[0];
    const dy = cy - b.pos[1];
    const dz = cz - b.pos[2];
    const rSum = radius + s.radius;
    return dx * dx + dy * dy + dz * dz <= rSum * rSum;
  }
  if (s.type === "aabb") {
    const he = s.halfExtents;
    const qx = clamp(cx, b.pos[0] - he[0], b.pos[0] + he[0]);
    const qy = clamp(cy, b.pos[1] - he[1], b.pos[1] + he[1]);
    const qz = clamp(cz, b.pos[2] - he[2], b.pos[2] + he[2]);
    const dx = cx - qx;
    const dy = cy - qy;
    const dz = cz - qz;
    return dx * dx + dy * dy + dz * dz <= radius * radius;
  }
  const qy = clamp(cy, b.pos[1] - s.halfHeight, b.pos[1] + s.halfHeight);
  const dx = cx - b.pos[0];
  const dy = cy - qy;
  const dz = cz - b.pos[2];
  const rSum = radius + s.radius;
  return dx * dx + dy * dy + dz * dz <= rSum * rSum;
}

export class PhysicsWorld {
  public gravity: Vec3;
  public groundY: number | null;
  public useTerrain: boolean;
  private cellSize: number;
  private bodies = new Map<string, PhysicsBody>();
  private staticBodies: PhysicsBody[] = [];
  private dynamicBodies: PhysicsBody[] = [];
  private staticGrid = new CsrAabbGridXZ();
  private dynamicGrid = new CsrAabbGridXZ();
  private staticDirty = true;
  private dynamicOrderDirty = true;
  private dynamicGridDirty = true;
  private timedStaticCount = 0;

  // Reusable scratch bounds arrays (grow monotonically, 0 B/tick GC in steady state)
  private staticMinX = new Float32Array(64);
  private staticMinZ = new Float32Array(64);
  private staticMaxX = new Float32Array(64);
  private staticMaxZ = new Float32Array(64);
  private dynMinX = new Float32Array(64);
  private dynMinZ = new Float32Array(64);
  private dynMaxX = new Float32Array(64);
  private dynMaxZ = new Float32Array(64);

  // Reusable scratch candidate index arrays for deterministic sorted narrowphase & depenetration
  private candStatic = new Int32Array(64);
  private candStaticCount = 0;
  private candDyn = new Int32Array(64);
  private candDynCount = 0;
  private queryMinDynIdx = -1;

  private candMoveStatic = new Int32Array(32);
  private candMoveStaticCount = 0;
  private candMoveDyn = new Int32Array(32);
  private candMoveDynCount = 0;

  private expiredIds: string[] = [];
  private nextTriggers = new Map<string, TriggerEvent>();

  private forceFields = new Map<string, ForceField>();
  private bendVelocities = new Map<string, [number, number]>();

  private activeTriggers = new Set<string>();
  private triggerEnterListeners: Array<(ev: TriggerEvent) => void> = [];
  private triggerStayListeners: Array<(ev: TriggerEvent) => void> = [];
  private triggerExitListeners: Array<(ev: TriggerEvent) => void> = [];
  private contactListeners: Array<(m: ContactManifold) => void> = [];

  private readonly onStaticCand = (idx: number): void => {
    if (this.candStaticCount >= this.candStatic.length) {
      const next = new Int32Array(this.candStatic.length * 2);
      next.set(this.candStatic);
      this.candStatic = next;
    }
    this.candStatic[this.candStaticCount++] = idx;
  };

  private readonly onDynCand = (idx: number): void => {
    if (idx <= this.queryMinDynIdx) return;
    if (this.candDynCount >= this.candDyn.length) {
      const next = new Int32Array(this.candDyn.length * 2);
      next.set(this.candDyn);
      this.candDyn = next;
    }
    this.candDyn[this.candDynCount++] = idx;
  };

  private readonly onMoveStaticCand = (idx: number): void => {
    if (this.candMoveStaticCount >= this.candMoveStatic.length) {
      const next = new Int32Array(this.candMoveStatic.length * 2);
      next.set(this.candMoveStatic);
      this.candMoveStatic = next;
    }
    this.candMoveStatic[this.candMoveStaticCount++] = idx;
  };

  private readonly onMoveDynCand = (idx: number): void => {
    if (this.candMoveDynCount >= this.candMoveDyn.length) {
      const next = new Int32Array(this.candMoveDyn.length * 2);
      next.set(this.candMoveDyn);
      this.candMoveDyn = next;
    }
    this.candMoveDyn[this.candMoveDynCount++] = idx;
  };

  constructor(opts: PhysicsWorldOptions = {}) {
    this.gravity = opts.gravity ? [...opts.gravity] : [0, -28, 0];
    this.cellSize = Math.max(1, opts.cellSize ?? 6);
    this.groundY = opts.groundY === undefined ? 0 : opts.groundY;
    this.useTerrain = Boolean(opts.useTerrain);
  }

  private static compareBodyIds(a: PhysicsBody, b: PhysicsBody): number {
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  }

  private removeBodyFromPartition(body: PhysicsBody): void {
    if (body.kind === "static") {
      const idx = this.staticBodies.indexOf(body);
      if (idx >= 0) {
        const last = this.staticBodies.length - 1;
        if (idx !== last) this.staticBodies[idx] = this.staticBodies[last];
        this.staticBodies.pop();
      }
      if (body.lifetime !== undefined && this.timedStaticCount > 0) {
        this.timedStaticCount--;
      }
      this.staticDirty = true;
    } else {
      const idx = this.dynamicBodies.indexOf(body);
      if (idx >= 0) {
        const last = this.dynamicBodies.length - 1;
        if (idx !== last) this.dynamicBodies[idx] = this.dynamicBodies[last];
        this.dynamicBodies.pop();
      }
      this.dynamicOrderDirty = true;
      this.dynamicGridDirty = true;
    }
  }

  /** Force static CSR broadphase rebuild on the next query or step (call after mutating a static body's pos/shape). */
  markStaticDirty(): void {
    this.staticDirty = true;
  }

  addBody(opts: CreateBodyOptions): PhysicsBody {
    const existing = this.bodies.get(opts.id);
    if (existing) {
      this.removeBodyFromPartition(existing);
    }
    const kind = opts.kind ?? "dynamic";
    const mass = kind === "dynamic" ? Math.max(1e-3, opts.mass ?? 1) : 0;
    const body: PhysicsBody = {
      id: opts.id,
      entityId: opts.entityId,
      kind,
      shape: opts.shape,
      pos: [opts.pos[0], opts.pos[1], opts.pos[2]],
      vel: opts.vel ? [opts.vel[0], opts.vel[1], opts.vel[2]] : [0, 0, 0],
      angVel: opts.angVel ? [opts.angVel[0], opts.angVel[1], opts.angVel[2]] : [0, 0, 0],
      rot: opts.rot ? [...opts.rot] : quatIdentity(),
      mass,
      invMass: mass > 0 ? 1 / mass : 0,
      restitution: clamp(opts.restitution ?? 0.25, 0, 1),
      friction: clamp(opts.friction ?? 0.65, 0, 1),
      gravityScale: opts.gravityScale ?? 1,
      layer: opts.layer ?? (kind === "sensor" ? LAYER_TRIGGER : kind === "static" ? LAYER_WORLD : LAYER_PLAYER),
      mask: opts.mask ?? LAYER_ALL,
      ccd: Boolean(opts.ccd),
      sleeping: false,
      sleepTimer: 0,
      onFloor: false,
      lifetime: opts.lifetime,
      age: 0,
      sliceComOffsetY: opts.sliceComOffsetY,
      tag: opts.tag,
      userData: opts.userData,
    };
    this.bodies.set(body.id, body);
    if (kind === "static") {
      this.staticBodies.push(body);
      if (body.lifetime !== undefined) this.timedStaticCount++;
      this.staticDirty = true;
    } else {
      this.dynamicBodies.push(body);
      this.dynamicOrderDirty = true;
      this.dynamicGridDirty = true;
    }
    return body;
  }

  getBody(id: string): PhysicsBody | undefined {
    return this.bodies.get(id);
  }

  removeBody(id: string): boolean {
    const existing = this.bodies.get(id);
    if (!existing) return false;
    this.bodies.delete(id);
    this.removeBodyFromPartition(existing);
    if (this.activeTriggers.size > 0) {
      for (const k of Array.from(this.activeTriggers)) {
        if (k.startsWith(`${id}|`) || k.endsWith(`|${id}`)) {
          this.activeTriggers.delete(k);
        }
      }
    }
    return true;
  }

  listBodies(): PhysicsBody[] {
    return Array.from(this.bodies.values());
  }

  listForceFields(): ForceField[] {
    return Array.from(this.forceFields.values());
  }

  /** Capture a deep snapshot of all bodies, force fields, and active triggers. */
  snapshot(): PhysicsWorldSnapshot {
    const bodies: PhysicsBody[] = [];
    for (const b of this.bodies.values()) bodies.push(cloneBody(b));
    bodies.sort(PhysicsWorld.compareBodyIds);
    const forceFields: ForceField[] = [];
    for (const f of this.forceFields.values()) forceFields.push(cloneForceField(f));
    return {
      gravity: [this.gravity[0], this.gravity[1], this.gravity[2]],
      groundY: this.groundY,
      useTerrain: this.useTerrain,
      bodies,
      forceFields,
      activeTriggers: Array.from(this.activeTriggers).sort(),
    };
  }

  /** Restore a previously captured snapshot and mark both CSR broadphase grids dirty. */
  restore(snap: PhysicsWorldSnapshot): void {
    this.gravity = [snap.gravity[0], snap.gravity[1], snap.gravity[2]];
    this.groundY = snap.groundY;
    this.useTerrain = snap.useTerrain;
    this.bodies.clear();
    this.staticBodies.length = 0;
    this.dynamicBodies.length = 0;
    this.timedStaticCount = 0;
    this.forceFields.clear();
    this.bendVelocities.clear();
    this.activeTriggers.clear();
    this.nextTriggers.clear();

    for (const src of snap.bodies) {
      const b = cloneBody(src);
      this.bodies.set(b.id, b);
      if (b.kind === "static") {
        this.staticBodies.push(b);
        if (b.lifetime !== undefined) this.timedStaticCount++;
      } else {
        this.dynamicBodies.push(b);
      }
    }
    for (const f of snap.forceFields) {
      this.forceFields.set(f.id, cloneForceField(f));
    }
    for (const key of snap.activeTriggers) {
      this.activeTriggers.add(key);
    }

    this.staticDirty = true;
    this.dynamicOrderDirty = true;
    this.dynamicGridDirty = true;
  }

  wakeBody(id: string): void {
    const b = this.bodies.get(id);
    if (b) {
      b.sleeping = false;
      b.sleepTimer = 0;
    }
  }

  addForceField(field: ForceField): () => void {
    this.forceFields.set(field.id, { enabled: true, ...field });
    return () => {
      this.forceFields.delete(field.id);
    };
  }

  removeForceField(id: string): boolean {
    return this.forceFields.delete(id);
  }

  getForceField(id: string): ForceField | undefined {
    return this.forceFields.get(id);
  }

  onTriggerEnter(fn: (ev: TriggerEvent) => void): () => void {
    this.triggerEnterListeners.push(fn);
    return () => {
      const i = this.triggerEnterListeners.indexOf(fn);
      if (i >= 0) this.triggerEnterListeners.splice(i, 1);
    };
  }

  onTriggerStay(fn: (ev: TriggerEvent) => void): () => void {
    this.triggerStayListeners.push(fn);
    return () => {
      const i = this.triggerStayListeners.indexOf(fn);
      if (i >= 0) this.triggerStayListeners.splice(i, 1);
    };
  }

  onTriggerExit(fn: (ev: TriggerEvent) => void): () => void {
    this.triggerExitListeners.push(fn);
    return () => {
      const i = this.triggerExitListeners.indexOf(fn);
      if (i >= 0) this.triggerExitListeners.splice(i, 1);
    };
  }

  onContact(fn: (m: ContactManifold) => void): () => void {
    this.contactListeners.push(fn);
    return () => {
      const i = this.contactListeners.indexOf(fn);
      if (i >= 0) this.contactListeners.splice(i, 1);
    };
  }

  private ensureStaticCapacity(n: number): void {
    if (n <= this.staticMinX.length) return;
    let cap = this.staticMinX.length;
    while (cap < n) cap *= 2;
    this.staticMinX = new Float32Array(cap);
    this.staticMinZ = new Float32Array(cap);
    this.staticMaxX = new Float32Array(cap);
    this.staticMaxZ = new Float32Array(cap);
  }

  private ensureDynamicCapacity(n: number): void {
    if (n <= this.dynMinX.length) return;
    let cap = this.dynMinX.length;
    while (cap < n) cap *= 2;
    this.dynMinX = new Float32Array(cap);
    this.dynMinZ = new Float32Array(cap);
    this.dynMaxX = new Float32Array(cap);
    this.dynMaxZ = new Float32Array(cap);
  }

  private ensureStaticGrid(): void {
    if (!this.staticDirty) return;
    const count = this.staticBodies.length;
    if (count > 1) {
      this.staticBodies.sort(PhysicsWorld.compareBodyIds);
    }
    this.ensureStaticCapacity(count);
    const minX = this.staticMinX;
    const minZ = this.staticMinZ;
    const maxX = this.staticMaxX;
    const maxZ = this.staticMaxZ;
    for (let i = 0; i < count; i++) {
      const b = this.staticBodies[i];
      const hx = shapeHalfX(b.shape);
      const hz = shapeHalfZ(b.shape);
      const epsX = Math.max(1e-4, Math.abs(b.pos[0]) * 1e-6);
      const epsZ = Math.max(1e-4, Math.abs(b.pos[2]) * 1e-6);
      minX[i] = b.pos[0] - hx - epsX;
      minZ[i] = b.pos[2] - hz - epsZ;
      maxX[i] = b.pos[0] + hx + epsX;
      maxZ[i] = b.pos[2] + hz + epsZ;
    }
    this.staticGrid.rebuild(minX, minZ, maxX, maxZ, count, this.cellSize);
    this.staticDirty = false;
  }

  private rebuildDynamicGrid(): void {
    const count = this.dynamicBodies.length;
    if (this.dynamicOrderDirty) {
      if (count > 1) {
        this.dynamicBodies.sort(PhysicsWorld.compareBodyIds);
      }
      this.dynamicOrderDirty = false;
    }
    this.ensureDynamicCapacity(count);
    const minX = this.dynMinX;
    const minZ = this.dynMinZ;
    const maxX = this.dynMaxX;
    const maxZ = this.dynMaxZ;
    for (let i = 0; i < count; i++) {
      const b = this.dynamicBodies[i];
      const hx = shapeHalfX(b.shape);
      const hz = shapeHalfZ(b.shape);
      const epsX = Math.max(1e-4, Math.abs(b.pos[0]) * 1e-6);
      const epsZ = Math.max(1e-4, Math.abs(b.pos[2]) * 1e-6);
      minX[i] = b.pos[0] - hx - epsX;
      minZ[i] = b.pos[2] - hz - epsZ;
      maxX[i] = b.pos[0] + hx + epsX;
      maxZ[i] = b.pos[2] + hz + epsZ;
    }
    this.dynamicGrid.rebuild(minX, minZ, maxX, maxZ, count, this.cellSize);
    this.dynamicGridDirty = false;
  }

  private ensureDynamicGrid(): void {
    if (this.dynamicGridDirty || this.dynamicOrderDirty) {
      this.rebuildDynamicGrid();
    }
  }

  /** Swept continuous collision test along `pos -> pos + delta` against non-sensor solid colliders via CSR DDA. */
  sweepShape(
    pos: Vec3,
    delta: Vec3,
    shape: ColliderShape,
    mask = LAYER_ALL,
    ignoreId?: string,
  ): SweepHit | null {
    this.ensureStaticGrid();
    this.ensureDynamicGrid();

    const rox = pos[0];
    const roy = pos[1];
    const roz = pos[2];
    const rdx = delta[0];
    const rdy = delta[1];
    const rdz = delta[2];
    const hx = shapeHalfX(shape);
    const hy = shapeHalfY(shape);
    const hz = shapeHalfZ(shape);

    let bestBody: PhysicsBody | null = null;
    let bestT = 2;
    let bestNx = 0;
    let bestNy = 1;
    let bestNz = 0;

    const testCandidate = (other: PhysicsBody): void => {
      if (other.id === ignoreId || other.kind === "sensor") return;
      if ((other.layer & mask) === 0) return;
      const ohx = shapeHalfX(other.shape) + hx;
      const ohy = shapeHalfY(other.shape) + hy;
      const ohz = shapeHalfZ(other.shape) + hz;
      const t = intersectRayAabbScalar(
        rox, roy, roz,
        rdx, rdy, rdz,
        other.pos[0] - ohx, other.pos[1] - ohy, other.pos[2] - ohz,
        other.pos[0] + ohx, other.pos[1] + ohy, other.pos[2] + ohz,
        1,
        false,
      );
      if (t >= 0 && (t < bestT || (t === bestT && (!bestBody || other.id < bestBody.id)))) {
        bestT = t;
        bestBody = other;
        bestNx = _hitNx;
        bestNy = _hitNy;
        bestNz = _hitNz;
      }
    };

    const padX = hx + 1e-4;
    const padZ = hz + 1e-4;
    const verticalOnly = Math.abs(rdx) < 1e-9 && Math.abs(rdz) < 1e-9;

    if (this.staticBodies.length > 0) {
      if (verticalOnly) {
        this.staticGrid.forEachInAabb(rox - padX, roz - padZ, rox + padX, roz + padZ, (idx) => {
          testCandidate(this.staticBodies[idx]);
        });
      } else {
        this.staticGrid.forEachAlongSegment(rox, roz, rox + rdx, roz + rdz, padX, padZ, (idx) => {
          testCandidate(this.staticBodies[idx]);
        });
      }
    }

    if (this.dynamicBodies.length > 0) {
      if (verticalOnly) {
        this.dynamicGrid.forEachInAabb(rox - padX, roz - padZ, rox + padX, roz + padZ, (idx) => {
          testCandidate(this.dynamicBodies[idx]);
        });
      } else {
        this.dynamicGrid.forEachAlongSegment(rox, roz, rox + rdx, roz + rdz, padX, padZ, (idx) => {
          testCandidate(this.dynamicBodies[idx]);
        });
      }
    }

    if (!bestBody) return null;
    const hitBody: PhysicsBody = bestBody;
    return {
      bodyId: hitBody.id,
      t: bestT,
      point: [rox + rdx * bestT, roy + rdy * bestT, roz + rdz * bestT],
      normal: [bestNx, bestNy, bestNz],
    };
  }

  /** Analytical 3D raycast against non-sensor solid colliders accelerated by CSR DDA traversal. */
  raycast(
    origin: Vec3,
    dir: Vec3,
    maxDist = 100,
    mask = LAYER_ALL,
    ignoreId?: string,
  ): RaycastHit | null {
    const dirLen = Math.hypot(dir[0], dir[1], dir[2]);
    if (dirLen < 1e-8 || maxDist <= 0) return null;

    this.ensureStaticGrid();
    this.ensureDynamicGrid();

    const rox = origin[0];
    const roy = origin[1];
    const roz = origin[2];
    const invLen = 1 / dirLen;
    const ux = dir[0] * invLen;
    const uy = dir[1] * invLen;
    const uz = dir[2] * invLen;

    let bestBody: PhysicsBody | null = null;
    let bestDist = maxDist;
    let bestNx = 0;
    let bestNy = 1;
    let bestNz = 0;

    const testCandidate = (other: PhysicsBody): void => {
      if (other.id === ignoreId || other.kind === "sensor") return;
      if ((other.layer & mask) === 0) return;
      const d = intersectRayBodyScalar(rox, roy, roz, ux, uy, uz, other, bestDist);
      if (d >= 0 && (bestBody === null || d < bestDist || (d === bestDist && other.id < bestBody.id))) {
        bestDist = d;
        bestBody = other;
        bestNx = _hitNx;
        bestNy = _hitNy;
        bestNz = _hitNz;
      }
    };

    const endX = rox + ux * maxDist;
    const endZ = roz + uz * maxDist;
    const verticalOnly = Math.abs(ux) < 1e-9 && Math.abs(uz) < 1e-9;

    if (this.staticBodies.length > 0) {
      if (verticalOnly) {
        this.staticGrid.forEachInAabb(rox - 1e-4, roz - 1e-4, rox + 1e-4, roz + 1e-4, (idx) => {
          testCandidate(this.staticBodies[idx]);
        });
      } else {
        this.staticGrid.forEachAlongSegment(rox, roz, endX, endZ, 1e-4, 1e-4, (idx) => {
          testCandidate(this.staticBodies[idx]);
        });
      }
    }

    if (this.dynamicBodies.length > 0) {
      if (verticalOnly) {
        this.dynamicGrid.forEachInAabb(rox - 1e-4, roz - 1e-4, rox + 1e-4, roz + 1e-4, (idx) => {
          testCandidate(this.dynamicBodies[idx]);
        });
      } else {
        this.dynamicGrid.forEachAlongSegment(rox, roz, endX, endZ, 1e-4, 1e-4, (idx) => {
          testCandidate(this.dynamicBodies[idx]);
        });
      }
    }

    if (!bestBody) return null;
    const hitBody: PhysicsBody = bestBody;
    return {
      bodyId: hitBody.id,
      entityId: hitBody.entityId,
      distance: bestDist,
      t: bestDist / maxDist,
      point: [rox + ux * bestDist, roy + uy * bestDist, roz + uz * bestDist],
      normal: [bestNx, bestNy, bestNz],
    };
  }

  /** Broadphase-accelerated sphere overlap query returning matching bodies in deterministic id order. */
  overlapSphere(
    center: Vec3,
    radius: number,
    mask = LAYER_ALL,
    ignoreId?: string,
    includeSensors = true,
  ): PhysicsBody[] {
    if (radius < 0) return [];
    this.ensureStaticGrid();
    this.ensureDynamicGrid();

    const cx = center[0];
    const cy = center[1];
    const cz = center[2];
    const pad = radius + 1e-4;
    const out: PhysicsBody[] = [];

    const testCandidate = (other: PhysicsBody): void => {
      if (other.id === ignoreId) return;
      if (!includeSensors && other.kind === "sensor") return;
      if ((other.layer & mask) === 0) return;
      if (testSphereBodyOverlap(cx, cy, cz, radius, other)) {
        out.push(other);
      }
    };

    if (this.staticBodies.length > 0) {
      this.staticGrid.forEachInAabb(cx - pad, cz - pad, cx + pad, cz + pad, (idx) => {
        testCandidate(this.staticBodies[idx]);
      });
    }
    if (this.dynamicBodies.length > 0) {
      this.dynamicGrid.forEachInAabb(cx - pad, cz - pad, cx + pad, cz + pad, (idx) => {
        testCandidate(this.dynamicBodies[idx]);
      });
    }

    if (out.length > 1) {
      out.sort(PhysicsWorld.compareBodyIds);
      let write = 1;
      for (let i = 1; i < out.length; i++) {
        if (out[i].id !== out[write - 1].id) {
          out[write++] = out[i];
        }
      }
      out.length = write;
    }
    return out;
  }

  private sampleGround(x: number, z: number, world?: SceneWorld): number | null {
    let g = this.groundY;
    if (this.useTerrain && world?.doc.terrain.enabled) {
      const th = world.sampleTerrainHeight(x, z);
      g = g === null ? th : Math.max(g, th);
    }
    return g;
  }

  /**
   * Kinematic character controller with wall sliding, slope detection, terrain grounding,
   * and automatic stair / terrace step-up.
   */
  moveAndSlide(
    bodyId: string,
    velocity: Vec3,
    dt: number,
    opts: { maxSlopeDeg?: number; stepHeight?: number; world?: SceneWorld } = {},
  ): MoveAndSlideResult {
    const body = this.bodies.get(bodyId);
    if (!body) {
      return {
        pos: [0, 0, 0],
        vel: [0, 0, 0],
        onFloor: false,
        onWall: false,
        onCeiling: false,
        steppedUp: false,
        floorNormal: [0, 1, 0],
        hitIds: [],
      };
    }

    const maxSlopeCos = Math.cos(((opts.maxSlopeDeg ?? 46) * Math.PI) / 180);
    const stepHeight = Math.max(0, opts.stepHeight ?? 0.65);
    const wasGrounded = body.onFloor;
    const hx = shapeHalfX(body.shape);
    const hy = shapeHalfY(body.shape);
    const hz = shapeHalfZ(body.shape);

    let vx = velocity[0];
    let vy = velocity[1];
    let vz = velocity[2];
    let onFloor = false;
    let onWall = false;
    let onCeiling = false;
    let steppedUp = false;
    let floorNormal: Vec3 = [0, 1, 0];
    const hitIds: string[] = [];

    let remX = vx * dt;
    let remY = vy * dt;
    let remZ = vz * dt;

    for (let iter = 0; iter < 4; iter++) {
      if (Math.hypot(remX, remY, remZ) < 1e-6) break;
      const hit = this.sweepShape(body.pos, [remX, remY, remZ], body.shape, body.mask, body.id);
      if (!hit) {
        body.pos[0] += remX;
        body.pos[1] += remY;
        body.pos[2] += remZ;
        break;
      }

      // Attempt automatic terrace / stair step-up on steep wall hits when grounded
      const hitBody = this.bodies.get(hit.bodyId);
      if (
        hitBody &&
        stepHeight > 0 &&
        (wasGrounded || onFloor) &&
        Math.abs(hit.normal[1]) < maxSlopeCos
      ) {
        const hitHy = shapeHalfY(hitBody.shape);
        const obstacleTop = hitBody.pos[1] + hitHy;
        const feetY = body.pos[1] - hy;
        const climb = obstacleTop - feetY;
        if (climb > 0.01 && climb <= stepHeight + 0.02) {
          const testPos: Vec3 = [body.pos[0], body.pos[1] + climb + 0.02, body.pos[2]];
          const clearStep = this.sweepShape(testPos, [remX, 0, remZ], body.shape, body.mask, body.id);
          if (!clearStep) {
            body.pos[0] = testPos[0] + remX;
            body.pos[1] = testPos[1];
            body.pos[2] = testPos[2] + remZ;
            onFloor = true;
            steppedUp = true;
            floorNormal = [0, 1, 0];
            if (vy < 0) vy = 0;
            break;
          }
        }
      }

      const safeT = Math.max(0, hit.t - 1e-3);
      body.pos[0] += remX * safeT;
      body.pos[1] += remY * safeT;
      body.pos[2] += remZ * safeT;
      if (!hitIds.includes(hit.bodyId)) hitIds.push(hit.bodyId);

      const n = hit.normal;
      if (n[1] >= maxSlopeCos) {
        onFloor = true;
        floorNormal = [...n];
      } else if (n[1] <= -maxSlopeCos) {
        onCeiling = true;
      } else {
        onWall = true;
      }

      // Slide remaining motion & velocity along contact plane
      const remFrac = 1 - safeT;
      remX *= remFrac;
      remY *= remFrac;
      remZ *= remFrac;
      const vn = remX * n[0] + remY * n[1] + remZ * n[2];
      if (vn < 0) {
        remX -= n[0] * vn;
        remY -= n[1] * vn;
        remZ -= n[2] * vn;
      }
      const velN = vx * n[0] + vy * n[1] + vz * n[2];
      if (velN < 0) {
        vx -= n[0] * velN;
        vy -= n[1] * velN;
        vz -= n[2] * velN;
      }
    }

    // Depenetrate any resting overlaps against static/kinematic bodies via CSR grids
    this.ensureStaticGrid();
    this.ensureDynamicGrid();
    const depMinX = body.pos[0] - hx - 1e-4;
    const depMaxX = body.pos[0] + hx + 1e-4;
    const depMinZ = body.pos[2] - hz - 1e-4;
    const depMaxZ = body.pos[2] + hz + 1e-4;

    if (this.staticBodies.length > 0) {
      this.candMoveStaticCount = 0;
      this.staticGrid.forEachInAabb(depMinX, depMinZ, depMaxX, depMaxZ, this.onMoveStaticCand);
      const sCount = sortAndDedupInt32(this.candMoveStatic, this.candMoveStaticCount);
      for (let k = 0; k < sCount; k++) {
        const other = this.staticBodies[this.candMoveStatic[k]];
        if (other.id === body.id || !layersMatch(body, other)) continue;
        if (Math.abs(body.pos[1] - other.pos[1]) >= hy + shapeHalfY(other.shape)) continue;
        const ov = testOverlap(body, other);
        if (ov && ov.penetration > 0) {
          body.pos[0] += ov.normal[0] * ov.penetration;
          body.pos[1] += ov.normal[1] * ov.penetration;
          body.pos[2] += ov.normal[2] * ov.penetration;
          if (ov.normal[1] >= maxSlopeCos) {
            onFloor = true;
            floorNormal = ov.normal;
            if (vy < 0) vy = 0;
          }
        }
      }
    }

    if (this.dynamicBodies.length > 1) {
      this.candMoveDynCount = 0;
      this.dynamicGrid.forEachInAabb(depMinX, depMinZ, depMaxX, depMaxZ, this.onMoveDynCand);
      const dCount = sortAndDedupInt32(this.candMoveDyn, this.candMoveDynCount);
      for (let k = 0; k < dCount; k++) {
        const other = this.dynamicBodies[this.candMoveDyn[k]];
        if (other.id === body.id || other.kind !== "kinematic" || !layersMatch(body, other)) continue;
        if (Math.abs(body.pos[1] - other.pos[1]) >= hy + shapeHalfY(other.shape)) continue;
        const ov = testOverlap(body, other);
        if (ov && ov.penetration > 0) {
          body.pos[0] += ov.normal[0] * ov.penetration;
          body.pos[1] += ov.normal[1] * ov.penetration;
          body.pos[2] += ov.normal[2] * ov.penetration;
          if (ov.normal[1] >= maxSlopeCos) {
            onFloor = true;
            floorNormal = ov.normal;
            if (vy < 0) vy = 0;
          }
        }
      }
    }

    // Ground plane / terrain grounding
    const g = this.sampleGround(body.pos[0], body.pos[2], opts.world);
    if (g !== null && body.pos[1] - hy <= g + 1e-4) {
      body.pos[1] = g + hy;
      if (vy < 0) vy = 0;
      onFloor = true;
      floorNormal = opts.world && this.useTerrain ? opts.world.sampleTerrainNormal(body.pos[0], body.pos[2]) : [0, 1, 0];
    }

    body.vel = [vx, vy, vz];
    body.onFloor = onFloor;
    if (body.kind === "static") {
      this.staticDirty = true;
    } else {
      this.dynamicGridDirty = true;
    }
    if (opts.world && body.entityId) {
      const ent = opts.world.getEntity(body.entityId);
      if (ent) ent.pos = [body.pos[0], body.pos[1], body.pos[2]];
    }

    return { pos: [...body.pos], vel: [...body.vel], onFloor, onWall, onCeiling, steppedUp, floorNormal, hitIds };
  }

  private resolvePair(a: PhysicsBody, b: PhysicsBody): boolean {
    if (!layersMatch(a, b)) return false;
    if (a.kind === "static" && b.kind === "static") return false;
    if (Math.abs(a.pos[1] - b.pos[1]) >= shapeHalfY(a.shape) + shapeHalfY(b.shape)) return false;

    const ov = testOverlap(a, b);
    if (!ov) return false;

    if (a.kind === "sensor" || b.kind === "sensor") {
      const sensor = a.kind === "sensor" ? a : b;
      const other = a.kind === "sensor" ? b : a;
      const tKey = `${sensor.id}|${other.id}`;
      this.nextTriggers.set(tKey, {
        sensorId: sensor.id,
        otherId: other.id,
        sensorEntityId: sensor.entityId,
        otherEntityId: other.entityId,
      });
      return false;
    }

    // Resolve solid impulse & positional separation
    let moved = false;
    const totalInvMass = a.invMass + b.invMass;
    if (totalInvMass > 0) {
      const corr = ov.penetration / totalInvMass;
      a.pos[0] += ov.normal[0] * corr * a.invMass;
      a.pos[1] += ov.normal[1] * corr * a.invMass;
      a.pos[2] += ov.normal[2] * corr * a.invMass;
      b.pos[0] -= ov.normal[0] * corr * b.invMass;
      b.pos[1] -= ov.normal[1] * corr * b.invMass;
      b.pos[2] -= ov.normal[2] * corr * b.invMass;
      moved = true;

      const rvx = a.vel[0] - b.vel[0];
      const rvy = a.vel[1] - b.vel[1];
      const rvz = a.vel[2] - b.vel[2];
      const vn = rvx * ov.normal[0] + rvy * ov.normal[1] + rvz * ov.normal[2];
      if (vn < 0) {
        const e = Math.min(a.restitution, b.restitution);
        const j = (-(1 + e) * vn) / totalInvMass;
        a.vel[0] += ov.normal[0] * j * a.invMass;
        a.vel[1] += ov.normal[1] * j * a.invMass;
        a.vel[2] += ov.normal[2] * j * a.invMass;
        b.vel[0] -= ov.normal[0] * j * b.invMass;
        b.vel[1] -= ov.normal[1] * j * b.invMass;
        b.vel[2] -= ov.normal[2] * j * b.invMass;
        a.sleeping = false;
        b.sleeping = false;
      }
      if (ov.normal[1] > 0.65) a.onFloor = true;
      if (ov.normal[1] < -0.65) b.onFloor = true;
    }

    if (this.contactListeners.length > 0) {
      const manifold: ContactManifold = {
        bodyA: a.id,
        bodyB: b.id,
        normal: ov.normal,
        penetration: ov.penetration,
        point: ov.point,
      };
      for (const fn of this.contactListeners) fn(manifold);
    }
    return moved;
  }

  /** Advance dynamic bodies, CCD sweeps, impulse resolution, sorted trigger events, and GPU force fields. */
  step(dt: number, world?: SceneWorld): void {
    const safeDt = Math.max(0, dt);
    const expired = this.expiredIds;
    expired.length = 0;

    // 1. Apply force fields to dynamic bodies & GPU foliage bending
    this.stepForceFields(safeDt, world);

    // 2. Integrate dynamic bodies (with swept TOI CCD when enabled)
    if (this.timedStaticCount > 0) {
      for (let i = 0; i < this.staticBodies.length; i++) {
        const b = this.staticBodies[i];
        if (b.lifetime !== undefined) {
          b.age += safeDt;
          if (b.age >= b.lifetime) expired.push(b.id);
        }
      }
    }

    for (let i = 0; i < this.dynamicBodies.length; i++) {
      const b = this.dynamicBodies[i];
      b.age += safeDt;
      if (b.lifetime !== undefined && b.age >= b.lifetime) {
        expired.push(b.id);
        continue;
      }
      if (b.kind !== "dynamic" || b.sleeping) continue;

      b.vel[0] += this.gravity[0] * b.gravityScale * safeDt;
      b.vel[1] += this.gravity[1] * b.gravityScale * safeDt;
      b.vel[2] += this.gravity[2] * b.gravityScale * safeDt;
      b.onFloor = false;

      const dx = b.vel[0] * safeDt;
      const dy = b.vel[1] * safeDt;
      const dz = b.vel[2] * safeDt;

      if (b.ccd && Math.hypot(dx, dy, dz) > 1e-4) {
        const hit = this.sweepShape(b.pos, [dx, dy, dz], b.shape, b.mask, b.id);
        if (hit) {
          const tSafe = Math.max(0, hit.t - 1e-3);
          b.pos[0] += dx * tSafe;
          b.pos[1] += dy * tSafe;
          b.pos[2] += dz * tSafe;
          const vn = b.vel[0] * hit.normal[0] + b.vel[1] * hit.normal[1] + b.vel[2] * hit.normal[2];
          if (vn < 0) {
            const j = -(1 + b.restitution) * vn;
            b.vel[0] += hit.normal[0] * j;
            b.vel[1] += hit.normal[1] * j;
            b.vel[2] += hit.normal[2] * j;
          }
          if (this.contactListeners.length > 0) {
            const manifold: ContactManifold = {
              bodyA: b.id,
              bodyB: hit.bodyId,
              normal: hit.normal,
              penetration: 0,
              point: hit.point,
            };
            for (const fn of this.contactListeners) fn(manifold);
          }
        } else {
          b.pos[0] += dx;
          b.pos[1] += dy;
          b.pos[2] += dz;
        }
      } else {
        b.pos[0] += dx;
        b.pos[1] += dy;
        b.pos[2] += dz;
      }

      // Integrate angular tumble quaternion
      const angSpeed = Math.hypot(b.angVel[0], b.angVel[1], b.angVel[2]);
      if (angSpeed > 1e-5) {
        const dq = quatFromAxisAngle(
          [b.angVel[0] / angSpeed, b.angVel[1] / angSpeed, b.angVel[2] / angSpeed],
          angSpeed * safeDt,
        );
        b.rot = quatNorm(quatMul(dq, b.rot));
      }

      // Ground plane / terrain bounce + exact frame-rate-independent exponential drag
      const hy = shapeHalfY(b.shape);
      const g = this.sampleGround(b.pos[0], b.pos[2], world);
      if (g !== null && b.pos[1] - hy <= g) {
        b.pos[1] = g + hy;
        b.onFloor = true;
        if (b.vel[1] < 0) {
          b.vel[1] = Math.abs(b.vel[1]) > 1.2 ? -b.vel[1] * b.restitution : 0;
        }
        const drag = Math.exp(-b.friction * 8 * safeDt);
        b.vel[0] *= drag;
        b.vel[2] *= drag;
        b.angVel[0] *= drag;
        b.angVel[1] *= drag;
        b.angVel[2] *= drag;
      }

      // Sleep threshold for resting debris/bodies
      const linSpeed = Math.hypot(b.vel[0], b.vel[1], b.vel[2]);
      if (b.onFloor && linSpeed < 0.08 && angSpeed < 0.08) {
        b.sleepTimer += safeDt;
        if (b.sleepTimer > 0.45) {
          b.sleeping = true;
          b.vel[0] = 0;
          b.vel[1] = 0;
          b.vel[2] = 0;
          b.angVel[0] = 0;
          b.angVel[1] = 0;
          b.angVel[2] = 0;
        }
      } else {
        b.sleepTimer = 0;
      }
    }

    // 3. Static/Dynamic CSR broadphase & deterministic integer-index narrowphase resolution
    this.ensureStaticGrid();
    this.rebuildDynamicGrid();
    if (this.nextTriggers.size > 0) this.nextTriggers.clear();

    const dynCount = this.dynamicBodies.length;
    const staticCount = this.staticBodies.length;
    let anySeparated = false;

    for (let i = 0; i < dynCount; i++) {
      const a = this.dynamicBodies[i];
      if (!a) continue;
      const hx = shapeHalfX(a.shape);
      const hz = shapeHalfZ(a.shape);
      const minX = a.pos[0] - hx;
      const maxX = a.pos[0] + hx;
      const minZ = a.pos[2] - hz;
      const maxZ = a.pos[2] + hz;

      let sCount = 0;
      if (staticCount > 0) {
        this.candStaticCount = 0;
        this.staticGrid.forEachInAabb(minX, minZ, maxX, maxZ, this.onStaticCand);
        sCount = sortAndDedupInt32(this.candStatic, this.candStaticCount);
      }

      let dCount = 0;
      if (dynCount > 1) {
        this.candDynCount = 0;
        this.queryMinDynIdx = i;
        this.dynamicGrid.forEachInAabb(minX, minZ, maxX, maxZ, this.onDynCand);
        dCount = sortAndDedupInt32(this.candDyn, this.candDynCount);
      }

      for (let k = 0; k < sCount; k++) {
        const sIdx = this.candStatic[k];
        if (sIdx >= this.staticBodies.length) continue;
        const stat = this.staticBodies[sIdx];
        const first = a.id < stat.id ? a : stat;
        const second = a.id < stat.id ? stat : a;
        if (this.resolvePair(first, second)) anySeparated = true;
      }

      for (let k = 0; k < dCount; k++) {
        const j = this.candDyn[k];
        if (j >= this.dynamicBodies.length) continue;
        const other = this.dynamicBodies[j];
        if (this.resolvePair(a, other)) anySeparated = true;
      }
    }

    if (anySeparated) {
      this.dynamicGridDirty = true;
    }

    // 4. Deterministic sorted trigger enter / stay / exit dispatch
    if (this.nextTriggers.size > 0 || this.activeTriggers.size > 0) {
      const sortedNextKeys = Array.from(this.nextTriggers.keys()).sort();
      const sortedPrevKeys = Array.from(this.activeTriggers).sort();

      for (const key of sortedNextKeys) {
        const ev = this.nextTriggers.get(key)!;
        if (!this.activeTriggers.has(key)) {
          for (const fn of this.triggerEnterListeners) fn(ev);
        } else {
          for (const fn of this.triggerStayListeners) fn(ev);
        }
      }
      for (const key of sortedPrevKeys) {
        if (!this.nextTriggers.has(key)) {
          const [sensorId, otherId] = key.split("|");
          const ev: TriggerEvent = {
            sensorId,
            otherId,
            sensorEntityId: this.bodies.get(sensorId)?.entityId,
            otherEntityId: this.bodies.get(otherId)?.entityId,
          };
          for (const fn of this.triggerExitListeners) fn(ev);
        }
      }
      this.activeTriggers.clear();
      for (const key of sortedNextKeys) this.activeTriggers.add(key);
    }

    // 5. Sync dynamic bodies back to SceneWorld entities and clean up expired debris
    if (world) {
      for (let i = 0; i < this.dynamicBodies.length; i++) {
        const b = this.dynamicBodies[i];
        if (b.kind !== "dynamic" || !b.entityId) continue;
        const ent = world.getEntity(b.entityId);
        if (!ent) continue;
        if (b.sliceComOffsetY) {
          const off = quatRotateVec3(b.rot, [0, b.sliceComOffsetY, 0]);
          ent.pos = [b.pos[0] - off[0], b.pos[1] - off[1], b.pos[2] - off[2]];
        } else {
          ent.pos = [b.pos[0], b.pos[1], b.pos[2]];
        }
        ent.rot = [b.rot[0], b.rot[1], b.rot[2], b.rot[3]];
        if (b.lifetime !== undefined && b.age > b.lifetime * 0.72) {
          ent.alpha = clamp(1 - (b.age - b.lifetime * 0.72) / (b.lifetime * 0.28), 0, 1);
        }
      }
      for (let i = 0; i < expired.length; i++) {
        const id = expired[i];
        const b = this.bodies.get(id);
        if (b?.entityId) {
          world.applyPatch([{ op: "remove", entityId: b.entityId }], false);
        }
        this.removeBody(id);
      }
    } else {
      for (let i = 0; i < expired.length; i++) this.removeBody(expired[i]);
    }
  }

  /** Apply radial/vortex/directional force fields to dynamic bodies and GPU foliage `EntityState.bend`. */
  private stepForceFields(dt: number, world?: SceneWorld): void {
    if (this.forceFields.size === 0 && this.bendVelocities.size === 0) return;
    const activeFields: ForceField[] = [];
    for (const f of this.forceFields.values()) {
      if (f.enabled !== false) activeFields.push(f);
    }

    // A. Dynamic physics bodies
    if (activeFields.length > 0) {
      for (let i = 0; i < this.dynamicBodies.length; i++) {
        const b = this.dynamicBodies[i];
        if (b.kind !== "dynamic") continue;
        for (const f of activeFields) {
          if (f.mask !== undefined && (b.layer & f.mask) === 0) continue;
          const dx = b.pos[0] - f.pos[0];
          const dy = b.pos[1] - f.pos[1];
          const dz = b.pos[2] - f.pos[2];
          const dist = Math.hypot(dx, dy, dz);
          if (dist >= f.radius) continue;
          const falloff = 1 - dist / Math.max(f.radius, 1e-4);
          const mag = f.strength * falloff * falloff * b.invMass * dt;
          if (f.kind === "directional") {
            const d = vec3Norm(f.dir ?? [1, 0, 0]);
            b.vel[0] += d[0] * mag;
            b.vel[1] += d[1] * mag + (f.lift ?? 0) * falloff * dt;
            b.vel[2] += d[2] * mag;
          } else if (f.kind === "vortex") {
            const horiz = Math.hypot(dx, dz) || 1;
            const tx = -dz / horiz;
            const tz = dx / horiz;
            b.vel[0] += (tx * 0.75 + (dx / horiz) * 0.35) * mag;
            b.vel[1] += (f.lift ?? 0) * falloff * dt;
            b.vel[2] += (tz * 0.75 + (dz / horiz) * 0.35) * mag;
          } else {
            const invD = dist > 1e-4 ? 1 / dist : 0;
            b.vel[0] += dx * invD * mag;
            b.vel[1] += (dy * invD * mag) + (f.lift ?? 0) * falloff * dt;
            b.vel[2] += dz * invD * mag;
          }
          b.sleeping = false;
          b.sleepTimer = 0;
        }
      }
    }

    // B. Spring-damped GPU foliage bending (EntityState.bend -> WebGL2 aSliceBend.zw!)
    if (!world) return;
    const bendTargets = new Map<string, [number, number]>();
    for (const f of activeFields) {
      if (!f.bendTag) continue;
      const maxB = f.maxBend ?? 6.5;
      for (const ent of world.doc.entities) {
        if (ent.visible === false || ent.tag !== f.bendTag) continue;
        const dx = ent.pos[0] - f.pos[0];
        const dy = ent.pos[1] - f.pos[1];
        const dz = ent.pos[2] - f.pos[2];
        const dist = Math.hypot(dx, dy, dz);
        if (dist >= f.radius) continue;
        const falloff = 1 - dist / Math.max(f.radius, 1e-4);
        const w = falloff * falloff * f.strength * 0.16;
        let bx = 0;
        let by = 0;
        if (f.kind === "directional") {
          const d = vec3Norm(f.dir ?? [1, 0, 0]);
          // Asset +X maps to world +X, asset +Y maps to world -Z
          bx = d[0] * w;
          by = -d[2] * w;
        } else if (f.kind === "vortex") {
          const h = Math.hypot(dx, dz) || 1;
          const wx = (dx / h) * 0.65 - (dz / h) * 0.55;
          const wz = (dz / h) * 0.65 + (dx / h) * 0.55;
          bx = wx * w;
          by = -wz * w;
        } else {
          const h = Math.hypot(dx, dz) || 1;
          bx = (dx / h) * w;
          by = -(dz / h) * w;
        }
        const cur = bendTargets.get(ent.id) ?? [0, 0];
        cur[0] += bx;
        cur[1] += by;
        const len = Math.hypot(cur[0], cur[1]);
        if (len > maxB) {
          cur[0] = (cur[0] / len) * maxB;
          cur[1] = (cur[1] / len) * maxB;
        }
        bendTargets.set(ent.id, cur);
      }
    }

    // Damped spring integration toward target bend (springs back to [0,0] smoothly when helicopter flies past!)
    const stiffness = 42;
    const damping = 8.5;
    for (const ent of world.doc.entities) {
      const target = bendTargets.get(ent.id);
      const cur = ent.bend;
      if (!target && !cur) continue;
      const cx = cur ? cur[0] : 0;
      const cy = cur ? cur[1] : 0;
      const tx = target ? target[0] : 0;
      const ty = target ? target[1] : 0;
      const vel = this.bendVelocities.get(ent.id) ?? [0, 0];
      vel[0] += ((tx - cx) * stiffness - vel[0] * damping) * dt;
      vel[1] += ((ty - cy) * stiffness - vel[1] * damping) * dt;
      const nx = cx + vel[0] * dt;
      const ny = cy + vel[1] * dt;
      if (!target && Math.hypot(nx, ny) < 0.02 && Math.hypot(vel[0], vel[1]) < 0.05) {
        delete ent.bend;
        this.bendVelocities.delete(ent.id);
      } else {
        ent.bend = [nx, ny];
        this.bendVelocities.set(ent.id, vel);
      }
    }
  }
}

export interface UnstackOptions {
  /** Number of horizontal hardware-instanced slabs to slice the entity into (default 8). */
  slices?: number;
  /** Outward radial burst impulse speed (default 7.5). */
  burstSpeed?: number;
  /** Upward pop velocity (default 9.0). */
  liftSpeed?: number;
  /** Angular tumble speed in rad/s (default 6.0). */
  spinSpeed?: number;
  /** Optional slab lifetime in seconds before fading and removing (default 3.5; omit/0 to persist). */
  lifetime?: number;
  /** Hide or remove the original intact entity (default "hide"). */
  originalAction?: "hide" | "remove" | "keep";
  /** Deterministic PRNG for seeded slab bursts. */
  rng?: SeededRng;
}

export interface UnstackResult {
  slabIds: string[];
  cleanup(): void;
}

/**
 * Signature AASprite "Sprite Un-Stacking" physical destruction!
 * Splits any sprite-stacked entity into `N` hardware-instanced dynamic slabs sharing ONE VolumeAsset
 * via `sliceClip: [i/N, (i+1)/N]` (1 single WebGL2 instanced draw call!) with seeded burst + tumble physics.
 */
export function unstackEntity(
  world: SceneWorld,
  physics: PhysicsWorld,
  entityId: string,
  opts: UnstackOptions = {},
): UnstackResult {
  const ent = world.getEntity(entityId);
  if (!ent) return { slabIds: [], cleanup() {} };
  const asset = world.getAsset(ent.assetId);
  if (!asset) return { slabIds: [], cleanup() {} };

  const count = Math.max(2, Math.min(32, Math.floor(opts.slices ?? 8)));
  const burst = opts.burstSpeed ?? 7.5;
  const lift = opts.liftSpeed ?? 9.0;
  const spin = opts.spinSpeed ?? 6.0;
  const lifetime = opts.lifetime === undefined ? 3.5 : opts.lifetime;
  const nextRand = opts.rng ? () => opts.rng!.next() : Math.random;

  const origPos: Vec3 = [ent.pos[0], ent.pos[1], ent.pos[2]];
  const origRot: Quat = [ent.rot[0], ent.rot[1], ent.rot[2], ent.rot[3]];

  if ((opts.originalAction ?? "hide") === "remove") {
    world.applyPatch([{ op: "remove", entityId }], false);
    physics.removeBody(entityId);
  } else if ((opts.originalAction ?? "hide") === "hide") {
    ent.visible = false;
  }

  const scX = typeof ent.scale === "number" ? ent.scale : ent.scale[0];
  const scY = typeof ent.scale === "number" ? ent.scale : ent.scale[1];
  const scZ = typeof ent.scale === "number" ? ent.scale : ent.scale[2];
  const slabRadius = Math.max(0.25, Math.min(asset.w * scX, asset.l * scZ) * 0.25 * asset.voxelScale);
  const slabHalfThick = Math.max(0.05, (asset.h / count) * asset.voxelScale * scY * 0.5);

  const slabIds: string[] = [];
  const spawnOps: Array<{ op: "spawn"; entity: EntityState }> = [];

  for (let i = 0; i < count; i++) {
    const sid = `${entityId}_slab_${i}_${Math.floor(world.doc.tick)}`;
    slabIds.push(sid);
    const z0 = i / count;
    const z1 = (i + 1) / count;
    const sliceMidLocal = (((z0 + z1) * 0.5 * asset.h) - asset.pivot[2]) * asset.voxelScale * scY;
    const comOff = quatRotateVec3(origRot, [0, sliceMidLocal, 0]);
    const comPos: Vec3 = [origPos[0] + comOff[0], origPos[1] + comOff[1], origPos[2] + comOff[2]];
    const angle = (i / count) * Math.PI * 2 + (nextRand() - 0.5) * 0.9;
    const speed = burst * (0.55 + nextRand() * 0.75);
    const up = lift * (0.45 + (i / count) * 0.75 + nextRand() * 0.25);

    spawnOps.push({
      op: "spawn",
      entity: {
        id: sid,
        assetId: ent.assetId,
        pos: [origPos[0], origPos[1], origPos[2]],
        rot: [...origRot],
        scale: Array.isArray(ent.scale) ? [...ent.scale] : ent.scale,
        aaMode: ent.aaMode,
        outline: ent.outline,
        castShadow: false,
        sliceClip: [z0, z1],
        tint: ent.tint ? [...ent.tint] : undefined,
        alpha: 1,
        tag: "unstack-slab",
        visible: true,
      },
    });

    physics.addBody({
      id: sid,
      entityId: sid,
      kind: "dynamic",
      shape: { type: "aabb", halfExtents: [slabRadius, slabHalfThick, slabRadius] },
      pos: comPos,
      vel: [Math.cos(angle) * speed, up, Math.sin(angle) * speed],
      angVel: [
        (nextRand() - 0.5) * spin * 2,
        (nextRand() - 0.5) * spin * 2,
        (nextRand() - 0.5) * spin * 2,
      ],
      rot: [...origRot],
      mass: 0.6,
      restitution: 0.36,
      friction: 0.72,
      layer: LAYER_DEBRIS,
      mask: LAYER_WORLD | LAYER_DEBRIS,
      lifetime: lifetime > 0 ? lifetime : undefined,
      sliceComOffsetY: sliceMidLocal,
      tag: "unstack-slab",
    });
  }

  world.applyPatch(spawnOps, false);

  return {
    slabIds,
    cleanup() {
      for (const sid of slabIds) {
        physics.removeBody(sid);
        world.applyPatch([{ op: "remove", entityId: sid }], false);
      }
    },
  };
}
