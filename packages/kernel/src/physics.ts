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
import type { EntityState, Quat, SceneWorld, Vec3, VolumeAsset } from "@aastack/core/sim";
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
  | { type: "obb2d"; halfExtents: Vec3; yaw?: number; cosYaw?: number; sinYaw?: number }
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

export interface SectorQuery {
  origin: Vec3;
  dirXZ: [number, number];
  radius: number;
  halfAngleRad: number;
  yRange?: [number, number];
  mask?: number;
  ignoreId?: string;
  includeStatic?: boolean;
}

export interface SectorHit {
  body: PhysicsBody;
  distance: number;
  angleRad: number;
  closestPoint: Vec3;
}

export interface MoveCircle2DOptions {
  radius?: number;
  mask?: number;
  maxSlideIters?: number;
  stepSize?: number;
  clampY?: boolean;
}

export interface MoveCircle2DResult {
  pos: Vec3;
  collided: boolean;
  hits: PhysicsBody[];
}

export interface PushOutResult {
  pos: Vec3;
  pushed: boolean;
  depth: number;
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

const _obbAxesA: [number, number] = [1, 0];
const _obbAxesB: [number, number] = [1, 0];
const _obbAxesTmp: [number, number] = [1, 0];

/**
 * Resolve unit `(cosYaw, sinYaw)` for an `"obb2d"` collider shape.
 * Prefers explicit `cosYaw`/`sinYaw`, else `shape.yaw`, else yaw extracted from `bodyRot` (right-handed Y-up).
 */
export function resolveObb2DYaw(
  shape: Extract<ColliderShape, { type: "obb2d" }>,
  bodyRot?: Quat,
  out: [number, number] = [1, 0],
): [number, number] {
  if (shape.cosYaw !== undefined && shape.sinYaw !== undefined) {
    const len = Math.hypot(shape.cosYaw, shape.sinYaw);
    if (len > 1e-6) {
      out[0] = shape.cosYaw / len;
      out[1] = shape.sinYaw / len;
      return out;
    }
  }
  if (shape.yaw !== undefined) {
    out[0] = Math.cos(shape.yaw);
    out[1] = Math.sin(shape.yaw);
    return out;
  }
  if (bodyRot) {
    const [qx, qy, qz, qw] = bodyRot;
    // Rotated local +X = (cosYaw, _, -sinYaw) in right-handed Y-up
    const rx = 1 - 2 * (qy * qy + qz * qz);
    const rz = 2 * (qx * qz - qw * qy);
    const rLen = Math.hypot(rx, rz);
    if (rLen > 1e-6) {
      out[0] = rx / rLen;
      out[1] = -rz / rLen;
      return out;
    }
    // Fallback to rotated local +Z = (sinYaw, _, cosYaw)
    const vx = 2 * (qx * qz + qw * qy);
    const vz = 1 - 2 * (qx * qx + qy * qy);
    const vLen = Math.hypot(vx, vz);
    if (vLen > 1e-6) {
      out[0] = vz / vLen;
      out[1] = vx / vLen;
      return out;
    }
  }
  out[0] = 1;
  out[1] = 0;
  return out;
}

/**
 * Compute a tight ground-footprint `"obb2d"` collider by scanning occupied voxels of a VolumeAsset
 * within `sliceRange` (defaults to the lower 45% of Z slices so canopies/eaves do not bloat trunk/wall footprints).
 * Supports both live `asset.rgba` and CPU-released `asset.occupancyBits`.
 */
export function computeAssetFootprintCollider(
  asset: VolumeAsset,
  sliceRange?: [number, number],
): { type: "obb2d"; halfExtents: Vec3 } {
  const w = asset.w;
  const l = asset.l;
  const h = asset.h;
  const s = asset.voxelScale;
  const area = w * l;
  const total = area * h;
  const hasRgba = asset.rgba && asset.rgba.length >= total * 4;
  const bits = asset.occupancyBits;
  const hasBits = !hasRgba && Boolean(bits && bits.length > 0);

  const scanRange = (zLo: number, zHi: number): [number, number, number] | null => {
    let minX = w;
    let maxX = -1;
    let minY = l;
    let maxY = -1;
    let minZ = h;
    let maxZ = -1;

    for (let z = zLo; z <= zHi; z++) {
      const zBase = z * area;
      for (let y = 0; y < l; y++) {
        const rowBase = zBase + y * w;
        for (let x = 0; x < w; x++) {
          const idx = rowBase + x;
          const solid = hasRgba
            ? asset.rgba[idx * 4 + 3] >= 128
            : hasBits
              ? (((bits![idx >>> 5] >>> (idx & 31)) & 1) !== 0)
              : false;
          if (!solid) continue;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          if (z < minZ) minZ = z;
          if (z > maxZ) maxZ = z;
        }
      }
    }

    if (maxX < minX) return null;
    // Voxel X -> world X, voxel Z -> world Y, voxel Y -> world Z
    return [
      Math.max(1e-4, (maxX - minX + 1) * 0.5 * s),
      Math.max(1e-4, (maxZ - minZ + 1) * 0.5 * s),
      Math.max(1e-4, (maxY - minY + 1) * 0.5 * s),
    ];
  };

  if (w > 0 && l > 0 && h > 0 && (hasRgba || hasBits)) {
    const maxZIdx = h - 1;
    const zLo = sliceRange ? clamp(Math.floor(sliceRange[0]), 0, maxZIdx) : 0;
    const zHi = sliceRange
      ? clamp(Math.floor(sliceRange[1]), zLo, maxZIdx)
      : Math.min(maxZIdx, Math.max(0, Math.floor(h * 0.45)));
    const found = scanRange(zLo, zHi) ?? (zLo > 0 || zHi < maxZIdx ? scanRange(0, maxZIdx) : null);
    if (found) {
      return { type: "obb2d", halfExtents: found };
    }
  }

  return {
    type: "obb2d",
    halfExtents: [
      Math.max(1e-4, w * 0.5 * s),
      Math.max(1e-4, h * 0.5 * s),
      Math.max(1e-4, l * 0.5 * s),
    ],
  };
}

function shapeHalfX(shape: ColliderShape, rot?: Quat): number {
  if (shape.type === "aabb") return shape.halfExtents[0];
  if (shape.type === "obb2d") {
    const axes = resolveObb2DYaw(shape, rot, _obbAxesTmp);
    return Math.abs(axes[0]) * shape.halfExtents[0] + Math.abs(axes[1]) * shape.halfExtents[2];
  }
  return shape.radius;
}

function shapeHalfY(shape: ColliderShape): number {
  return shape.type === "aabb" || shape.type === "obb2d"
    ? shape.halfExtents[1]
    : shape.type === "sphere"
      ? shape.radius
      : shape.halfHeight + shape.radius;
}

function shapeHalfZ(shape: ColliderShape, rot?: Quat): number {
  if (shape.type === "aabb") return shape.halfExtents[2];
  if (shape.type === "obb2d") {
    const axes = resolveObb2DYaw(shape, rot, _obbAxesTmp);
    return Math.abs(axes[1]) * shape.halfExtents[0] + Math.abs(axes[0]) * shape.halfExtents[2];
  }
  return shape.radius;
}

function bodyCircleRadiusXZ(shape: ColliderShape): number {
  if (shape.type === "sphere" || shape.type === "capsule") return shape.radius;
  return (shape.halfExtents[0] + shape.halfExtents[2]) * 0.5;
}

function cloneShape(shape: ColliderShape): ColliderShape {
  if (shape.type === "aabb") {
    return {
      type: "aabb",
      halfExtents: [shape.halfExtents[0], shape.halfExtents[1], shape.halfExtents[2]],
    };
  }
  if (shape.type === "obb2d") {
    return {
      type: "obb2d",
      halfExtents: [shape.halfExtents[0], shape.halfExtents[1], shape.halfExtents[2]],
      yaw: shape.yaw,
      cosYaw: shape.cosYaw,
      sinYaw: shape.sinYaw,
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

  // Sphere or Capsule vs OBB2D
  const testSphereObb2D = (
    spPos: Vec3,
    r: number,
    boxPos: Vec3,
    he: Vec3,
    cosY: number,
    sinY: number,
  ): { normal: Vec3; penetration: number; point: Vec3 } | null => {
    const dx = spPos[0] - boxPos[0];
    const dy = spPos[1] - boxPos[1];
    const dz = spPos[2] - boxPos[2];
    const lx = dx * cosY - dz * sinY;
    const lz = dx * sinY + dz * cosY;
    const clx = clamp(lx, -he[0], he[0]);
    const cly = clamp(dy, -he[1], he[1]);
    const clz = clamp(lz, -he[2], he[2]);
    const dlx = lx - clx;
    const dly = dy - cly;
    const dlz = lz - clz;
    const d2 = dlx * dlx + dly * dly + dlz * dlz;
    if (d2 >= r * r) return null;
    const px = boxPos[0] + clx * cosY + clz * sinY;
    const py = boxPos[1] + cly;
    const pz = boxPos[2] - clx * sinY + clz * cosY;
    if (d2 > 1e-10) {
      const d = Math.sqrt(d2);
      const nlx = dlx / d;
      const nly = dly / d;
      const nlz = dlz / d;
      return {
        normal: [nlx * cosY + nlz * sinY, nly, -nlx * sinY + nlz * cosY],
        penetration: r - d,
        point: [px, py, pz],
      };
    }
    const penX = he[0] - Math.abs(lx);
    const penY = he[1] - Math.abs(dy);
    const penZ = he[2] - Math.abs(lz);
    if (penY <= penX && penY <= penZ) {
      const sy = dy >= 0 ? 1 : -1;
      return { normal: [0, sy, 0], penetration: penY + r, point: [px, boxPos[1] + sy * he[1], pz] };
    }
    if (penX <= penZ) {
      const sx = lx >= 0 ? 1 : -1;
      const fx = sx * he[0];
      return {
        normal: [sx * cosY, 0, -sx * sinY],
        penetration: penX + r,
        point: [boxPos[0] + fx * cosY + clz * sinY, py, boxPos[2] - fx * sinY + clz * cosY],
      };
    }
    const sz = lz >= 0 ? 1 : -1;
    const fz = sz * he[2];
    return {
      normal: [sz * sinY, 0, sz * cosY],
      penetration: penZ + r,
      point: [boxPos[0] + clx * cosY + fz * sinY, py, boxPos[2] - clx * sinY + fz * cosY],
    };
  };

  // OBB2D vs OBB2D (and OBB2D vs AABB) via 4-axis 2D SAT + Y-interval overlap
  const testObb2DObb2D = (
    posA: Vec3,
    heA: Vec3,
    cA: number,
    sA: number,
    posB: Vec3,
    heB: Vec3,
    cB: number,
    sB: number,
  ): { normal: Vec3; penetration: number; point: Vec3 } | null => {
    const dy = posA[1] - posB[1];
    const oy = heA[1] + heB[1] - Math.abs(dy);
    if (oy <= 0) return null;

    const dx = posA[0] - posB[0];
    const dz = posA[2] - posB[2];

    const dotUU = Math.abs(cA * cB + sA * sB);
    const dotUV = Math.abs(cA * sB - sA * cB);

    let bestPen = Infinity;
    let bestNx = 1;
    let bestNz = 0;
    let bestRb = 0;

    // Axis 0: A local +X = (cA, -sA)
    {
      const dist = dx * cA - dz * sA;
      const rA = heA[0];
      const rB = dotUU * heB[0] + dotUV * heB[2];
      const ov = rA + rB - Math.abs(dist);
      if (ov <= 0) return null;
      if (ov < bestPen) {
        const sign = dist >= 0 ? 1 : -1;
        bestPen = ov;
        bestNx = cA * sign;
        bestNz = -sA * sign;
        bestRb = rB;
      }
    }

    // Axis 1: A local +Z = (sA, cA)
    {
      const dist = dx * sA + dz * cA;
      const rA = heA[2];
      const rB = dotUV * heB[0] + dotUU * heB[2];
      const ov = rA + rB - Math.abs(dist);
      if (ov <= 0) return null;
      if (ov < bestPen) {
        const sign = dist >= 0 ? 1 : -1;
        bestPen = ov;
        bestNx = sA * sign;
        bestNz = cA * sign;
        bestRb = rB;
      }
    }

    // Axis 2: B local +X = (cB, -sB)
    {
      const dist = dx * cB - dz * sB;
      const rA = dotUU * heA[0] + dotUV * heA[2];
      const rB = heB[0];
      const ov = rA + rB - Math.abs(dist);
      if (ov <= 0) return null;
      if (ov < bestPen) {
        const sign = dist >= 0 ? 1 : -1;
        bestPen = ov;
        bestNx = cB * sign;
        bestNz = -sB * sign;
        bestRb = rB;
      }
    }

    // Axis 3: B local +Z = (sB, cB)
    {
      const dist = dx * sB + dz * cB;
      const rA = dotUV * heA[0] + dotUU * heA[2];
      const rB = heB[2];
      const ov = rA + rB - Math.abs(dist);
      if (ov <= 0) return null;
      if (ov < bestPen) {
        const sign = dist >= 0 ? 1 : -1;
        bestPen = ov;
        bestNx = sB * sign;
        bestNz = cB * sign;
        bestRb = rB;
      }
    }

    if (oy <= bestPen) {
      const sy = dy >= 0 ? 1 : -1;
      return {
        normal: [0, sy, 0],
        penetration: oy,
        point: [posA[0], posB[1] + sy * heB[1], posA[2]],
      };
    }

    const cy = clamp(posA[1], posB[1] - heB[1], posB[1] + heB[1]);
    return {
      normal: [bestNx, 0, bestNz],
      penetration: bestPen,
      point: [posB[0] + bestNx * bestRb, cy, posB[2] + bestNz * bestRb],
    };
  };

  if ((sa.type === "obb2d" || sa.type === "aabb") && (sb.type === "obb2d" || sb.type === "aabb")) {
    const axesA = sa.type === "obb2d" ? resolveObb2DYaw(sa, a.rot, _obbAxesA) : ((_obbAxesA[0] = 1), (_obbAxesA[1] = 0), _obbAxesA);
    const axesB = sb.type === "obb2d" ? resolveObb2DYaw(sb, b.rot, _obbAxesB) : ((_obbAxesB[0] = 1), (_obbAxesB[1] = 0), _obbAxesB);
    return testObb2DObb2D(a.pos, sa.halfExtents, axesA[0], axesA[1], b.pos, sb.halfExtents, axesB[0], axesB[1]);
  }

  if ((sa.type === "sphere" || sa.type === "capsule") && sb.type === "obb2d") {
    const axesB = resolveObb2DYaw(sb, b.rot, _obbAxesB);
    const sy =
      sa.type === "capsule"
        ? capsuleClosestY(a.pos, sa.halfHeight, b.pos[1] - sb.halfExtents[1], b.pos[1] + sb.halfExtents[1])
        : a.pos[1];
    return testSphereObb2D([a.pos[0], sy, a.pos[2]], sa.radius, b.pos, sb.halfExtents, axesB[0], axesB[1]);
  }
  if (sa.type === "obb2d" && (sb.type === "sphere" || sb.type === "capsule")) {
    const axesA = resolveObb2DYaw(sa, a.rot, _obbAxesA);
    const sy =
      sb.type === "capsule"
        ? capsuleClosestY(b.pos, sb.halfHeight, a.pos[1] - sa.halfExtents[1], a.pos[1] + sa.halfExtents[1])
        : b.pos[1];
    const hit = testSphereObb2D([b.pos[0], sy, b.pos[2]], sb.radius, a.pos, sa.halfExtents, axesA[0], axesA[1]);
    if (!hit) return null;
    return { normal: [-hit.normal[0], -hit.normal[1], -hit.normal[2]], penetration: hit.penetration, point: hit.point };
  }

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
  const rSum =
    (sa.type === "sphere" || sa.type === "capsule" ? sa.radius : 0) +
    (sb.type === "sphere" || sb.type === "capsule" ? sb.radius : 0);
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

/** Exact analytical ray-vs-rotated-OBB2D slab intersection returning t in [0, maxT], or -1 on miss. */
function intersectRayObb2DScalar(
  rox: number,
  roy: number,
  roz: number,
  rdx: number,
  rdy: number,
  rdz: number,
  cx: number,
  cy: number,
  cz: number,
  hx: number,
  hy: number,
  hz: number,
  cosY: number,
  sinY: number,
  maxT: number,
  allowInside: boolean,
): number {
  const dx = rox - cx;
  const dz = roz - cz;
  const lrox = dx * cosY - dz * sinY;
  const lroy = roy - cy;
  const lroz = dx * sinY + dz * cosY;
  const lrdx = rdx * cosY - rdz * sinY;
  const lrdz = rdx * sinY + rdz * cosY;
  const t = intersectRayAabbScalar(
    lrox, lroy, lroz,
    lrdx, rdy, lrdz,
    -hx, -hy, -hz,
    hx, hy, hz,
    maxT,
    allowInside,
  );
  if (t < 0) return -1;
  const wx = _hitNx * cosY + _hitNz * sinY;
  const wz = -_hitNx * sinY + _hitNz * cosY;
  _hitNx = wx;
  _hitNz = wz;
  return t;
}

/** Exact 2D ray-vs-rotated-OBB slab intersection in XZ returning t in [0, maxT], or -1 on miss. */
function intersectRay2DObbScalar(
  ox: number,
  oz: number,
  rx: number,
  rz: number,
  cx: number,
  cz: number,
  hx: number,
  hz: number,
  cosY: number,
  sinY: number,
  maxT: number,
): number {
  const dx = ox - cx;
  const dz = oz - cz;
  const lox = dx * cosY - dz * sinY;
  const loz = dx * sinY + dz * cosY;
  const lrx = rx * cosY - rz * sinY;
  const lrz = rx * sinY + rz * cosY;

  let tMin = 0;
  let tMax = maxT;
  if (Math.abs(lrx) < 1e-8) {
    if (lox < -hx || lox > hx) return -1;
  } else {
    const inv = 1 / lrx;
    let t1 = (-hx - lox) * inv;
    let t2 = (hx - lox) * inv;
    if (t1 > t2) {
      const tmp = t1; t1 = t2; t2 = tmp;
    }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return -1;
  }
  if (Math.abs(lrz) < 1e-8) {
    if (loz < -hz || loz > hz) return -1;
  } else {
    const inv = 1 / lrz;
    let t1 = (-hz - loz) * inv;
    let t2 = (hz - loz) * inv;
    if (t1 > t2) {
      const tmp = t1; t1 = t2; t2 = tmp;
    }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return -1;
  }
  return tMin;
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
  if (s.type === "obb2d") {
    const axes = resolveObb2DYaw(s, b.rot, _obbAxesTmp);
    return intersectRayObb2DScalar(
      rox, roy, roz,
      ux, uy, uz,
      b.pos[0], b.pos[1], b.pos[2],
      s.halfExtents[0], s.halfExtents[1], s.halfExtents[2],
      axes[0], axes[1],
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
  if (s.type === "obb2d") {
    const axes = resolveObb2DYaw(s, b.rot, _obbAxesTmp);
    const he = s.halfExtents;
    const dx0 = cx - b.pos[0];
    const dz0 = cz - b.pos[2];
    const lx = dx0 * axes[0] - dz0 * axes[1];
    const ly = cy - b.pos[1];
    const lz = dx0 * axes[1] + dz0 * axes[0];
    const dlx = lx - clamp(lx, -he[0], he[0]);
    const dly = ly - clamp(ly, -he[1], he[1]);
    const dlz = lz - clamp(lz, -he[2], he[2]);
    return dlx * dlx + dly * dly + dlz * dlz <= radius * radius;
  }
  const qy = clamp(cy, b.pos[1] - s.halfHeight, b.pos[1] + s.halfHeight);
  const dx = cx - b.pos[0];
  const dy = cy - qy;
  const dz = cz - b.pos[2];
  const rSum = radius + s.radius;
  return dx * dx + dy * dy + dz * dz <= rSum * rSum;
}

// Module-level scratch for zero-GC 2D XZ circle-vs-body depenetration
let _c2dNx = 0;
let _c2dNz = 0;
let _c2dPen = 0;

/** Exact 2D XZ circle-vs-body depenetration MTV (normal points from body -> circle). */
function testCircle2DBodyScalar(cx: number, cz: number, radius: number, b: PhysicsBody): boolean {
  const s = b.shape;
  if (s.type === "sphere" || s.type === "capsule") {
    const dx = cx - b.pos[0];
    const dz = cz - b.pos[2];
    const rSum = radius + s.radius;
    const d2 = dx * dx + dz * dz;
    if (d2 >= rSum * rSum) return false;
    if (d2 > 1e-10) {
      const d = Math.sqrt(d2);
      _c2dNx = dx / d;
      _c2dNz = dz / d;
      _c2dPen = rSum - d;
    } else {
      _c2dNx = 1;
      _c2dNz = 0;
      _c2dPen = rSum;
    }
    return true;
  }
  if (s.type === "aabb") {
    const hx = s.halfExtents[0];
    const hz = s.halfExtents[2];
    const qx = clamp(cx, b.pos[0] - hx, b.pos[0] + hx);
    const qz = clamp(cz, b.pos[2] - hz, b.pos[2] + hz);
    const dx = cx - qx;
    const dz = cz - qz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= radius * radius) return false;
    if (d2 > 1e-10) {
      const d = Math.sqrt(d2);
      _c2dNx = dx / d;
      _c2dNz = dz / d;
      _c2dPen = radius - d;
    } else {
      const px = hx - Math.abs(cx - b.pos[0]);
      const pz = hz - Math.abs(cz - b.pos[2]);
      if (px <= pz) {
        _c2dNx = cx >= b.pos[0] ? 1 : -1;
        _c2dNz = 0;
        _c2dPen = px + radius;
      } else {
        _c2dNx = 0;
        _c2dNz = cz >= b.pos[2] ? 1 : -1;
        _c2dPen = pz + radius;
      }
    }
    return true;
  }
  // obb2d
  const axes = resolveObb2DYaw(s, b.rot, _obbAxesTmp);
  const c = axes[0];
  const sn = axes[1];
  const hx = s.halfExtents[0];
  const hz = s.halfExtents[2];
  const dx = cx - b.pos[0];
  const dz = cz - b.pos[2];
  const lx = dx * c - dz * sn;
  const lz = dx * sn + dz * c;
  const clx = clamp(lx, -hx, hx);
  const clz = clamp(lz, -hz, hz);
  const dlx = lx - clx;
  const dlz = lz - clz;
  const d2 = dlx * dlx + dlz * dlz;
  if (d2 >= radius * radius) return false;
  if (d2 > 1e-10) {
    const d = Math.sqrt(d2);
    const nlx = dlx / d;
    const nlz = dlz / d;
    _c2dNx = nlx * c + nlz * sn;
    _c2dNz = -nlx * sn + nlz * c;
    _c2dPen = radius - d;
  } else {
    const px = hx - Math.abs(lx);
    const pz = hz - Math.abs(lz);
    if (px <= pz) {
      const sx = lx >= 0 ? 1 : -1;
      _c2dNx = sx * c;
      _c2dNz = -sx * sn;
      _c2dPen = px + radius;
    } else {
      const sz = lz >= 0 ? 1 : -1;
      _c2dNx = sz * sn;
      _c2dNz = sz * c;
      _c2dPen = pz + radius;
    }
  }
  return true;
}

/** Exact 2D sector-vs-circle test in XZ. */
function testSectorCircle2D(
  ox: number,
  oz: number,
  fx: number,
  fz: number,
  radius: number,
  halfAngle: number,
  cosHalf: number,
  r1x: number,
  r1z: number,
  r2x: number,
  r2z: number,
  cx: number,
  cz: number,
  r: number,
  hitY: number,
): { distance: number; angleRad: number; closestPoint: Vec3 } | null {
  const dx = cx - ox;
  const dz = cz - oz;
  const d2 = dx * dx + dz * dz;
  const maxR = radius + r;
  if (d2 > maxR * maxR + 1e-9) return null;

  const d = Math.sqrt(d2);
  if (d <= r + 1e-8) {
    return { distance: 0, angleRad: 0, closestPoint: [ox, hitY, oz] };
  }

  const invD = 1 / d;
  const cosC = clamp((dx * fx + dz * fz) * invD, -1, 1);
  if (halfAngle >= Math.PI - 1e-6 || cosC >= cosHalf - 1e-7) {
    const dist = Math.max(0, d - r);
    return {
      distance: dist,
      angleRad: Math.acos(cosC),
      closestPoint: [ox + dx * invD * dist, hitY, oz + dz * invD * dist],
    };
  }

  // Circle center is outside angular cone: test intersection with both sector boundary segments [0, radius]
  let bestT = Infinity;
  let bestRx = 0;
  let bestRz = 0;

  for (let side = 0; side < 2; side++) {
    const rx = side === 0 ? r1x : r2x;
    const rz = side === 0 ? r1z : r2z;
    const proj = clamp(dx * rx + dz * rz, 0, radius);
    const ex = dx - rx * proj;
    const ez = dz - rz * proj;
    if (ex * ex + ez * ez <= r * r + 1e-7) {
      const b = dx * rx + dz * rz;
      const c = d2 - r * r;
      const disc = Math.max(0, b * b - c);
      const tHit = clamp(b - Math.sqrt(disc), 0, radius);
      if (tHit < bestT) {
        bestT = tHit;
        bestRx = rx;
        bestRz = rz;
      }
    }
  }

  if (bestT <= radius + 1e-6) {
    return {
      distance: bestT,
      angleRad: halfAngle,
      closestPoint: [ox + bestRx * bestT, hitY, oz + bestRz * bestT],
    };
  }
  return null;
}

/** Exact 2D sector-vs-rotated-OBB test in XZ (closest point, boundary rays, corners, and edge-arc crossings). */
function testSectorObb2D(
  ox: number,
  oz: number,
  fx: number,
  fz: number,
  radius: number,
  halfAngle: number,
  cosHalf: number,
  r1x: number,
  r1z: number,
  r2x: number,
  r2z: number,
  cx: number,
  cz: number,
  hx: number,
  hz: number,
  cosY: number,
  sinY: number,
  hitY: number,
): { distance: number; angleRad: number; closestPoint: Vec3 } | null {
  // 1. Closest point on OBB to sector origin
  const dox = ox - cx;
  const doz = oz - cz;
  const lox = dox * cosY - doz * sinY;
  const loz = dox * sinY + doz * cosY;
  const clx = clamp(lox, -hx, hx);
  const clz = clamp(loz, -hz, hz);
  const px = cx + clx * cosY + clz * sinY;
  const pz = cz - clx * sinY + clz * cosY;
  const dpx = px - ox;
  const dpz = pz - oz;
  const minD2 = dpx * dpx + dpz * dpz;
  const r2 = radius * radius;
  if (minD2 > r2 + 1e-9) return null;
  if (minD2 <= 1e-10) {
    return { distance: 0, angleRad: 0, closestPoint: [ox, hitY, oz] };
  }

  const minD = Math.sqrt(minD2);
  const cosP = clamp((dpx * fx + dpz * fz) / minD, -1, 1);
  if (halfAngle >= Math.PI - 1e-6 || cosP >= cosHalf - 1e-7) {
    return {
      distance: minD,
      angleRad: Math.acos(cosP),
      closestPoint: [px, hitY, pz],
    };
  }

  // 2. Closest point lies outside angular cone: check boundary ray intersections, corners, and edge/arc crossings
  let bestDist = Infinity;
  let bestX = 0;
  let bestZ = 0;
  let bestAngle = 0;

  const considerPoint = (qx: number, qz: number): void => {
    const dx = qx - ox;
    const dz = qz - oz;
    const d2 = dx * dx + dz * dz;
    if (d2 > r2 + 1e-6) return;
    const d = Math.sqrt(d2);
    const cosA = d > 1e-8 ? clamp((dx * fx + dz * fz) / d, -1, 1) : 1;
    if (cosA < cosHalf - 1e-6) return;
    if (d < bestDist) {
      bestDist = d;
      bestX = qx;
      bestZ = qz;
      bestAngle = d > 1e-8 ? Math.acos(cosA) : 0;
    }
  };

  // Sector boundary rays vs OBB
  const t1 = intersectRay2DObbScalar(ox, oz, r1x, r1z, cx, cz, hx, hz, cosY, sinY, radius);
  if (t1 >= 0 && t1 <= radius + 1e-6 && t1 < bestDist) {
    bestDist = t1;
    bestX = ox + r1x * t1;
    bestZ = oz + r1z * t1;
    bestAngle = halfAngle;
  }
  const t2 = intersectRay2DObbScalar(ox, oz, r2x, r2z, cx, cz, hx, hz, cosY, sinY, radius);
  if (t2 >= 0 && t2 <= radius + 1e-6 && t2 < bestDist) {
    bestDist = t2;
    bestX = ox + r2x * t2;
    bestZ = oz + r2z * t2;
    bestAngle = halfAngle;
  }

  // 4 OBB corners & 4 edges vs sector cone + outer arc
  const ux = cosY * hx;
  const uz = -sinY * hx;
  const vx = sinY * hz;
  const vz = cosY * hz;

  const c0x = cx - ux - vx;
  const c0z = cz - uz - vz;
  const c1x = cx + ux - vx;
  const c1z = cz + uz - vz;
  const c2x = cx + ux + vx;
  const c2z = cz + uz + vz;
  const c3x = cx - ux + vx;
  const c3z = cz - uz + vz;

  considerPoint(c0x, c0z);
  considerPoint(c1x, c1z);
  considerPoint(c2x, c2z);
  considerPoint(c3x, c3z);

  const testEdge = (ax: number, az: number, bx: number, bz: number): void => {
    const sax = ax - ox;
    const saz = az - oz;
    const ex = bx - ax;
    const ez = bz - az;
    const ea = ex * ex + ez * ez;
    if (ea < 1e-12) return;
    const eb = sax * ex + saz * ez;
    const tc = clamp(-eb / ea, 0, 1);
    considerPoint(ax + ex * tc, az + ez * tc);
    const ec = sax * sax + saz * saz - r2;
    const disc = eb * eb - ea * ec;
    if (disc >= 0) {
      const sq = Math.sqrt(disc);
      const tA = (-eb - sq) / ea;
      if (tA >= 0 && tA <= 1) considerPoint(ax + ex * tA, az + ez * tA);
      const tB = (-eb + sq) / ea;
      if (tB >= 0 && tB <= 1) considerPoint(ax + ex * tB, az + ez * tB);
    }
  };

  testEdge(c0x, c0z, c1x, c1z);
  testEdge(c1x, c1z, c2x, c2z);
  testEdge(c2x, c2z, c3x, c3z);
  testEdge(c3x, c3z, c0x, c0z);

  if (bestDist <= radius + 1e-6) {
    return {
      distance: bestDist,
      angleRad: bestAngle,
      closestPoint: [bestX, hitY, bestZ],
    };
  }
  return null;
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

  // Reusable scratch CSR grid & buffers for large-crowd separateCircles (N > 24)
  private crowdGrid = new CsrAabbGridXZ();
  private crowdMinX = new Float32Array(32);
  private crowdMinZ = new Float32Array(32);
  private crowdMaxX = new Float32Array(32);
  private crowdMaxZ = new Float32Array(32);
  private candCrowd = new Int32Array(32);
  private candCrowdCount = 0;
  private crowdQueryMinIdx = -1;

  private readonly onCrowdCand = (idx: number): void => {
    if (idx <= this.crowdQueryMinIdx) return;
    if (this.candCrowdCount >= this.candCrowd.length) {
      const next = new Int32Array(this.candCrowd.length * 2);
      next.set(this.candCrowd);
      this.candCrowd = next;
    }
    this.candCrowd[this.candCrowdCount++] = idx;
  };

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
      const hx = shapeHalfX(b.shape, b.rot);
      const hz = shapeHalfZ(b.shape, b.rot);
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
      const hx = shapeHalfX(b.shape, b.rot);
      const hz = shapeHalfZ(b.shape, b.rot);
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
    rot?: Quat,
  ): SweepHit | null {
    this.ensureStaticGrid();
    this.ensureDynamicGrid();

    const rox = pos[0];
    const roy = pos[1];
    const roz = pos[2];
    const rdx = delta[0];
    const rdy = delta[1];
    const rdz = delta[2];
    const hx = shapeHalfX(shape, rot);
    const hy = shapeHalfY(shape);
    const hz = shapeHalfZ(shape, rot);

    let shapeCos = 1;
    let shapeSin = 0;
    if (shape.type === "obb2d") {
      const ax = resolveObb2DYaw(shape, rot, _obbAxesA);
      shapeCos = ax[0];
      shapeSin = ax[1];
    }

    let bestBody: PhysicsBody | null = null;
    let bestT = 2;
    let bestNx = 0;
    let bestNy = 1;
    let bestNz = 0;

    const testCandidate = (other: PhysicsBody): void => {
      if (other.id === ignoreId || other.kind === "sensor") return;
      if ((other.layer & mask) === 0) return;

      let t: number;
      if (other.shape.type === "obb2d") {
        const oAxes = resolveObb2DYaw(other.shape, other.rot, _obbAxesB);
        const oc = oAxes[0];
        const os = oAxes[1];
        let expX: number;
        let expZ: number;
        if (shape.type === "sphere" || shape.type === "capsule") {
          expX = shape.radius;
          expZ = shape.radius;
        } else if (shape.type === "aabb") {
          expX = Math.abs(oc) * shape.halfExtents[0] + Math.abs(os) * shape.halfExtents[2];
          expZ = Math.abs(os) * shape.halfExtents[0] + Math.abs(oc) * shape.halfExtents[2];
        } else {
          const dUU = Math.abs(oc * shapeCos + os * shapeSin);
          const dUV = Math.abs(oc * shapeSin - os * shapeCos);
          expX = dUU * shape.halfExtents[0] + dUV * shape.halfExtents[2];
          expZ = dUV * shape.halfExtents[0] + dUU * shape.halfExtents[2];
        }
        t = intersectRayObb2DScalar(
          rox, roy, roz,
          rdx, rdy, rdz,
          other.pos[0], other.pos[1], other.pos[2],
          other.shape.halfExtents[0] + expX,
          other.shape.halfExtents[1] + hy,
          other.shape.halfExtents[2] + expZ,
          oc, os,
          1,
          false,
        );
      } else {
        const ohx = shapeHalfX(other.shape, other.rot) + hx;
        const ohy = shapeHalfY(other.shape) + hy;
        const ohz = shapeHalfZ(other.shape, other.rot) + hz;
        t = intersectRayAabbScalar(
          rox, roy, roz,
          rdx, rdy, rdz,
          other.pos[0] - ohx, other.pos[1] - ohy, other.pos[2] - ohz,
          other.pos[0] + ohx, other.pos[1] + ohy, other.pos[2] + ohz,
          1,
          false,
        );
      }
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

  /**
   * CSR-accelerated melee/cone sector query in XZ with exact sector-vs-circle and sector-vs-rotated-OBB testing.
   * Returns hits sorted by `distance` ascending (deterministic tie-break by `body.id`).
   */
  querySector(query: SectorQuery): SectorHit[] {
    if (query.radius <= 0 || query.halfAngleRad < 0) return [];
    const includeStatic = query.includeStatic !== false;
    if (includeStatic) this.ensureStaticGrid();
    this.ensureDynamicGrid();

    const ox = query.origin[0];
    const oy = query.origin[1];
    const oz = query.origin[2];
    const dirLen = Math.hypot(query.dirXZ[0], query.dirXZ[1]);
    const fx = dirLen > 1e-8 ? query.dirXZ[0] / dirLen : 0;
    const fz = dirLen > 1e-8 ? query.dirXZ[1] / dirLen : -1;
    const radius = query.radius;
    const halfAngle = clamp(query.halfAngleRad, 0, Math.PI);
    const cosHalf = Math.cos(halfAngle);
    const sinHalf = Math.sin(halfAngle);
    const r1x = fx * cosHalf - fz * sinHalf;
    const r1z = fx * sinHalf + fz * cosHalf;
    const r2x = fx * cosHalf + fz * sinHalf;
    const r2z = -fx * sinHalf + fz * cosHalf;

    const mask = query.mask ?? LAYER_ALL;
    const ignoreId = query.ignoreId;
    const hasY = query.yRange !== undefined;
    const yMin = hasY ? Math.min(query.yRange![0], query.yRange![1]) : -Infinity;
    const yMax = hasY ? Math.max(query.yRange![0], query.yRange![1]) : Infinity;

    const hits: SectorHit[] = [];

    const testCandidate = (other: PhysicsBody): void => {
      if (other.id === ignoreId || other.kind === "sensor") return;
      if ((other.layer & mask) === 0) return;

      const bHy = shapeHalfY(other.shape);
      const bMinY = other.pos[1] - bHy;
      const bMaxY = other.pos[1] + bHy;
      if (hasY && (bMaxY < yMin || bMinY > yMax)) return;
      const hitY = clamp(oy, bMinY, bMaxY);

      const s = other.shape;
      let res: { distance: number; angleRad: number; closestPoint: Vec3 } | null;
      if (s.type === "sphere" || s.type === "capsule") {
        res = testSectorCircle2D(
          ox, oz, fx, fz, radius, halfAngle, cosHalf,
          r1x, r1z, r2x, r2z,
          other.pos[0], other.pos[2], s.radius, hitY,
        );
      } else if (s.type === "aabb") {
        res = testSectorObb2D(
          ox, oz, fx, fz, radius, halfAngle, cosHalf,
          r1x, r1z, r2x, r2z,
          other.pos[0], other.pos[2], s.halfExtents[0], s.halfExtents[2],
          1, 0, hitY,
        );
      } else {
        const axes = resolveObb2DYaw(s, other.rot, _obbAxesTmp);
        res = testSectorObb2D(
          ox, oz, fx, fz, radius, halfAngle, cosHalf,
          r1x, r1z, r2x, r2z,
          other.pos[0], other.pos[2], s.halfExtents[0], s.halfExtents[2],
          axes[0], axes[1], hitY,
        );
      }

      if (res) {
        hits.push({
          body: other,
          distance: res.distance,
          angleRad: res.angleRad,
          closestPoint: res.closestPoint,
        });
      }
    };

    const pad = radius + 1e-4;
    if (includeStatic && this.staticBodies.length > 0) {
      this.staticGrid.forEachInAabb(ox - pad, oz - pad, ox + pad, oz + pad, (idx) => {
        testCandidate(this.staticBodies[idx]);
      });
    }
    if (this.dynamicBodies.length > 0) {
      this.dynamicGrid.forEachInAabb(ox - pad, oz - pad, ox + pad, oz + pad, (idx) => {
        testCandidate(this.dynamicBodies[idx]);
      });
    }

    if (hits.length > 1) {
      hits.sort((a, b) => {
        if (a.distance !== b.distance) return a.distance - b.distance;
        return a.body.id < b.body.id ? -1 : a.body.id > b.body.id ? 1 : 0;
      });
    }
    return hits;
  }

  private pushOutInternal(
    pos: Vec3,
    radius: number,
    yRange: [number, number] | undefined,
    mask: number,
    ignoreId: string | undefined,
    staticOnly: boolean,
  ): PushOutResult {
    const safeR = Math.max(1e-4, radius);
    this.ensureStaticGrid();
    if (!staticOnly) this.ensureDynamicGrid();

    const hasY = yRange !== undefined;
    const yMin = hasY ? Math.min(yRange![0], yRange![1]) : -Infinity;
    const yMax = hasY ? Math.max(yRange![0], yRange![1]) : Infinity;

    let cx = pos[0];
    const cy = pos[1];
    let cz = pos[2];
    let pushed = false;
    let maxPen = 0;

    for (let iter = 0; iter < 6; iter++) {
      let iterMaxPen = 0;
      const pad = safeR + 1e-3;

      if (this.staticBodies.length > 0) {
        this.candMoveStaticCount = 0;
        this.staticGrid.forEachInAabb(cx - pad, cz - pad, cx + pad, cz + pad, this.onMoveStaticCand);
        const sCount = sortAndDedupInt32(this.candMoveStatic, this.candMoveStaticCount);
        for (let k = 0; k < sCount; k++) {
          const other = this.staticBodies[this.candMoveStatic[k]];
          if (other.id === ignoreId || other.kind === "sensor" || (other.layer & mask) === 0) continue;
          if (hasY) {
            const oHy = shapeHalfY(other.shape);
            if (other.pos[1] + oHy < yMin || other.pos[1] - oHy > yMax) continue;
          }
          if (testCircle2DBodyScalar(cx, cz, safeR, other) && _c2dPen > 1e-6) {
            cx += _c2dNx * _c2dPen;
            cz += _c2dNz * _c2dPen;
            pushed = true;
            if (_c2dPen > iterMaxPen) iterMaxPen = _c2dPen;
            if (_c2dPen > maxPen) maxPen = _c2dPen;
          }
        }
      }

      if (!staticOnly && this.dynamicBodies.length > 0) {
        this.candMoveDynCount = 0;
        this.dynamicGrid.forEachInAabb(cx - pad, cz - pad, cx + pad, cz + pad, this.onMoveDynCand);
        const dCount = sortAndDedupInt32(this.candMoveDyn, this.candMoveDynCount);
        for (let k = 0; k < dCount; k++) {
          const other = this.dynamicBodies[this.candMoveDyn[k]];
          if (other.id === ignoreId || other.kind === "sensor" || (other.layer & mask) === 0) continue;
          if (hasY) {
            const oHy = shapeHalfY(other.shape);
            if (other.pos[1] + oHy < yMin || other.pos[1] - oHy > yMax) continue;
          }
          if (testCircle2DBodyScalar(cx, cz, safeR, other) && _c2dPen > 1e-6) {
            cx += _c2dNx * _c2dPen;
            cz += _c2dNz * _c2dPen;
            pushed = true;
            if (_c2dPen > iterMaxPen) iterMaxPen = _c2dPen;
            if (_c2dPen > maxPen) maxPen = _c2dPen;
          }
        }
      }

      if (iterMaxPen <= 1e-5) break;
    }

    const netDisp = Math.hypot(cx - pos[0], cz - pos[2]);
    return {
      pos: [cx, cy, cz],
      pushed,
      depth: pushed ? Math.max(netDisp, maxPen) : 0,
    };
  }

  /** Iteratively depenetrate a 2D XZ circle at `pos` out of overlapping solid colliders via CSR grids. */
  pushOut(
    pos: Vec3,
    radius: number,
    yRange?: [number, number],
    mask = LAYER_ALL,
    ignoreId?: string,
  ): PushOutResult {
    return this.pushOutInternal(pos, radius, yRange, mask, ignoreId, false);
  }

  /**
   * Wedge-safe sub-stepped 2D XZ character circle movement with iterative wall projection.
   * Sub-steps long moves (<= radius * 0.45) and prevents tunneling through acute wall wedges.
   */
  moveCircle2D(
    bodyId: string,
    deltaXZ: [number, number],
    opts: MoveCircle2DOptions = {},
  ): MoveCircle2DResult {
    const body = this.bodies.get(bodyId);
    if (!body) {
      return { pos: [0, 0, 0], collided: false, hits: [] };
    }

    this.ensureStaticGrid();
    this.ensureDynamicGrid();

    const radius = Math.max(
      1e-3,
      opts.radius ??
        (body.shape.type === "sphere" || body.shape.type === "capsule"
          ? body.shape.radius
          : Math.min(body.shape.halfExtents[0], body.shape.halfExtents[2])),
    );
    const mask = opts.mask ?? body.mask;
    const maxSlideIters = Math.max(1, Math.floor(opts.maxSlideIters ?? 4));
    const maxStep = Math.max(1e-3, opts.stepSize ?? radius * 0.45);
    const filterY = opts.clampY !== false;
    const hy = shapeHalfY(body.shape);
    const yMin = body.pos[1] - hy;
    const yMax = body.pos[1] + hy;

    const measureMaxPen = (px: number, pz: number): number => {
      let worst = 0;
      const pad = radius + 1e-3;
      if (this.staticBodies.length > 0) {
        this.candMoveStaticCount = 0;
        this.staticGrid.forEachInAabb(px - pad, pz - pad, px + pad, pz + pad, this.onMoveStaticCand);
        const sCount = sortAndDedupInt32(this.candMoveStatic, this.candMoveStaticCount);
        for (let k = 0; k < sCount; k++) {
          const other = this.staticBodies[this.candMoveStatic[k]];
          if (other.id === bodyId || other.kind === "sensor" || (other.layer & mask) === 0) continue;
          if (filterY) {
            const oHy = shapeHalfY(other.shape);
            if (other.pos[1] + oHy < yMin || other.pos[1] - oHy > yMax) continue;
          }
          if (testCircle2DBodyScalar(px, pz, radius, other) && _c2dPen > worst) worst = _c2dPen;
        }
      }
      if (this.dynamicBodies.length > 1) {
        this.candMoveDynCount = 0;
        this.dynamicGrid.forEachInAabb(px - pad, pz - pad, px + pad, pz + pad, this.onMoveDynCand);
        const dCount = sortAndDedupInt32(this.candMoveDyn, this.candMoveDynCount);
        for (let k = 0; k < dCount; k++) {
          const other = this.dynamicBodies[this.candMoveDyn[k]];
          if (other.id === bodyId || other.kind === "sensor" || (other.layer & mask) === 0) continue;
          if (filterY) {
            const oHy = shapeHalfY(other.shape);
            if (other.pos[1] + oHy < yMin || other.pos[1] - oHy > yMax) continue;
          }
          if (testCircle2DBodyScalar(px, pz, radius, other) && _c2dPen > worst) worst = _c2dPen;
        }
      }
      return worst;
    };

    let curX = body.pos[0];
    let curZ = body.pos[2];
    const totalDx = deltaXZ[0];
    const totalDz = deltaXZ[1];
    const totalDist = Math.hypot(totalDx, totalDz);
    const subSteps = totalDist > 1e-7 ? Math.max(1, Math.ceil(totalDist / maxStep)) : 1;
    const stepDx = totalDx / subSteps;
    const stepDz = totalDz / subSteps;

    let collided = false;
    const hitMap = new Map<string, PhysicsBody>();

    for (let s = 0; s < subSteps; s++) {
      const prevX = curX;
      const prevZ = curZ;
      const prevPen = measureMaxPen(prevX, prevZ);

      curX += stepDx;
      curZ += stepDz;

      for (let iter = 0; iter < maxSlideIters; iter++) {
        let iterMaxPen = 0;
        const pad = radius + 1e-3;

        if (this.staticBodies.length > 0) {
          this.candMoveStaticCount = 0;
          this.staticGrid.forEachInAabb(curX - pad, curZ - pad, curX + pad, curZ + pad, this.onMoveStaticCand);
          const sCount = sortAndDedupInt32(this.candMoveStatic, this.candMoveStaticCount);
          for (let k = 0; k < sCount; k++) {
            const other = this.staticBodies[this.candMoveStatic[k]];
            if (other.id === bodyId || other.kind === "sensor" || (other.layer & mask) === 0) continue;
            if (filterY) {
              const oHy = shapeHalfY(other.shape);
              if (other.pos[1] + oHy < yMin || other.pos[1] - oHy > yMax) continue;
            }
            if (testCircle2DBodyScalar(curX, curZ, radius, other) && _c2dPen > 1e-6) {
              curX += _c2dNx * _c2dPen;
              curZ += _c2dNz * _c2dPen;
              collided = true;
              if (!hitMap.has(other.id)) hitMap.set(other.id, other);
              if (_c2dPen > iterMaxPen) iterMaxPen = _c2dPen;
            }
          }
        }

        if (this.dynamicBodies.length > 1) {
          this.candMoveDynCount = 0;
          this.dynamicGrid.forEachInAabb(curX - pad, curZ - pad, curX + pad, curZ + pad, this.onMoveDynCand);
          const dCount = sortAndDedupInt32(this.candMoveDyn, this.candMoveDynCount);
          for (let k = 0; k < dCount; k++) {
            const other = this.dynamicBodies[this.candMoveDyn[k]];
            if (other.id === bodyId || other.kind === "sensor" || (other.layer & mask) === 0) continue;
            if (filterY) {
              const oHy = shapeHalfY(other.shape);
              if (other.pos[1] + oHy < yMin || other.pos[1] - oHy > yMax) continue;
            }
            if (testCircle2DBodyScalar(curX, curZ, radius, other) && _c2dPen > 1e-6) {
              curX += _c2dNx * _c2dPen;
              curZ += _c2dNz * _c2dPen;
              collided = true;
              if (!hitMap.has(other.id)) hitMap.set(other.id, other);
              if (_c2dPen > iterMaxPen) iterMaxPen = _c2dPen;
            }
          }
        }

        if (iterMaxPen <= 1e-5) break;
      }

      // Acute-wedge anti-tunneling guard: if residual penetration worsens into a too-narrow corner, hold last clean pos
      const endPen = measureMaxPen(curX, curZ);
      if (endPen > Math.max(1e-3, prevPen + 1e-4)) {
        curX = prevX;
        curZ = prevZ;
        break;
      }
    }

    body.pos[0] = curX;
    body.pos[2] = curZ;
    if (body.kind === "static") {
      this.staticDirty = true;
    } else {
      this.dynamicGridDirty = true;
    }

    return {
      pos: [body.pos[0], body.pos[1], body.pos[2]],
      collided,
      hits: Array.from(hitMap.values()),
    };
  }

  /**
   * Hybrid crowd circle separation:
   *  - Direct O(N^2) loop for N <= 24
   *  - CSR spatial grid broadphase for N > 24
   * Optionally projects separated actors back out of static walls via pushOut so crowds never shove into geometry.
   */
  separateCircles(
    bodyIds: readonly string[],
    iterations = 2,
    projectWalls = true,
  ): void {
    const active: PhysicsBody[] = [];
    const radii: number[] = [];
    for (let i = 0; i < bodyIds.length; i++) {
      const b = this.bodies.get(bodyIds[i]);
      if (!b) continue;
      active.push(b);
      radii.push(Math.max(1e-3, bodyCircleRadiusXZ(b.shape)));
    }
    const n = active.length;
    if (n === 0) return;

    const iters = Math.max(1, Math.floor(iterations));

    const separatePair = (i: number, j: number): void => {
      const a = active[i];
      const b = active[j];
      if (a.kind === "static" && b.kind === "static") return;
      const dx = b.pos[0] - a.pos[0];
      const dz = b.pos[2] - a.pos[2];
      const minDist = radii[i] + radii[j];
      const d2 = dx * dx + dz * dz;
      if (d2 >= minDist * minDist) return;

      let nx: number;
      let nz: number;
      let overlap: number;
      if (d2 > 1e-10) {
        const d = Math.sqrt(d2);
        nx = dx / d;
        nz = dz / d;
        overlap = minDist - d;
      } else {
        nx = a.id < b.id ? 1 : -1;
        nz = 0;
        overlap = minDist;
      }

      if (a.kind === "static") {
        b.pos[0] += nx * overlap;
        b.pos[2] += nz * overlap;
      } else if (b.kind === "static") {
        a.pos[0] -= nx * overlap;
        a.pos[2] -= nz * overlap;
      } else {
        const half = overlap * 0.5;
        a.pos[0] -= nx * half;
        a.pos[2] -= nz * half;
        b.pos[0] += nx * half;
        b.pos[2] += nz * half;
      }
    };

    if (n > 24 && this.crowdMinX.length < n) {
      let cap = this.crowdMinX.length;
      while (cap < n) cap *= 2;
      this.crowdMinX = new Float32Array(cap);
      this.crowdMinZ = new Float32Array(cap);
      this.crowdMaxX = new Float32Array(cap);
      this.crowdMaxZ = new Float32Array(cap);
    }

    for (let iter = 0; iter < iters; iter++) {
      if (n <= 24) {
        for (let i = 0; i < n; i++) {
          for (let j = i + 1; j < n; j++) {
            separatePair(i, j);
          }
        }
      } else {
        const minX = this.crowdMinX;
        const minZ = this.crowdMinZ;
        const maxX = this.crowdMaxX;
        const maxZ = this.crowdMaxZ;
        let maxR = 0.5;
        for (let i = 0; i < n; i++) {
          const b = active[i];
          const r = radii[i];
          if (r > maxR) maxR = r;
          minX[i] = b.pos[0] - r;
          minZ[i] = b.pos[2] - r;
          maxX[i] = b.pos[0] + r;
          maxZ[i] = b.pos[2] + r;
        }
        this.crowdGrid.rebuild(minX, minZ, maxX, maxZ, n, Math.max(1, maxR * 3));
        for (let i = 0; i < n; i++) {
          this.candCrowdCount = 0;
          this.crowdQueryMinIdx = i;
          this.crowdGrid.forEachInAabb(minX[i], minZ[i], maxX[i], maxZ[i], this.onCrowdCand);
          const cCount = sortAndDedupInt32(this.candCrowd, this.candCrowdCount);
          for (let k = 0; k < cCount; k++) {
            separatePair(i, this.candCrowd[k]);
          }
        }
      }

      if (projectWalls && this.staticBodies.length > 0) {
        for (let i = 0; i < n; i++) {
          const b = active[i];
          if (b.kind === "static") continue;
          const hy = shapeHalfY(b.shape);
          const res = this.pushOutInternal(
            b.pos,
            radii[i],
            [b.pos[1] - hy, b.pos[1] + hy],
            b.mask,
            b.id,
            true,
          );
          if (res.pushed) {
            b.pos[0] = res.pos[0];
            b.pos[2] = res.pos[2];
          }
        }
      }
    }

    this.dynamicGridDirty = true;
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
    const hx = shapeHalfX(body.shape, body.rot);
    const hy = shapeHalfY(body.shape);
    const hz = shapeHalfZ(body.shape, body.rot);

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
      const hit = this.sweepShape(body.pos, [remX, remY, remZ], body.shape, body.mask, body.id, body.rot);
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
          const clearStep = this.sweepShape(testPos, [remX, 0, remZ], body.shape, body.mask, body.id, body.rot);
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
        const hit = this.sweepShape(b.pos, [dx, dy, dz], b.shape, b.mask, b.id, b.rot);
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
      const hx = shapeHalfX(a.shape, a.rot);
      const hz = shapeHalfZ(a.shape, a.rot);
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
