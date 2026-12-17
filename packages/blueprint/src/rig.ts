/**
 * @aastack/blueprint/rig - Pure ES2022 Analytical 2-Bone IK Solver, Pose Track Sampler,
 * Articulated Voxel Character Baker, and 8-Direction Cel-Shaded Sprite-Sheet Exporter.
 *
 * 100% pure zero-DOM ES2022 (safe under tsconfig.headless.json) with zero external dependencies.
 */

import { clamp } from "@aastack/core";
import type { RGB, Vec3, VolumeAsset } from "@aastack/core";
import { hash3, mixRgb, shadeRgb, VoxelCanvas } from "./canvas.js";
import {
  computeUniformOrthoScale,
  computeVolumeOccupiedBounds,
  renderVolumeOrthoCell,
} from "./preview.js";
import type { VolumeOccupiedBounds } from "./preview.js";

export interface PoseFrame {
  pelvisOffset?: Vec3;
  torsoYaw?: number;
  torsoPitch?: number;
  headYaw?: number;
  leftFoot?: Vec3;
  rightFoot?: Vec3;
  leftHand?: Vec3;
  rightHand?: Vec3;
  weaponAngle?: number;
  weaponSwing?: number;
  smearArc?: number;
}

export interface PoseKeyframe {
  t: number;
  pose: PoseFrame;
}

export interface RigLimbSpec {
  upperLen: number;
  lowerLen: number;
  radius: number;
  color: RGB;
  accentColor?: RGB;
}

export interface FigureDef {
  id: string;
  size?: [number, number, number];
  voxelScale?: number;
  pivot?: Vec3;
  pelvisHeight?: number;
  shoulderWidth?: number;
  hipWidth?: number;
  torsoSize?: [number, number, number];
  headRadius?: number;
  torsoColor: RGB;
  tunicColor?: RGB;
  headColor: RGB;
  hairColor?: RGB;
  arm: RigLimbSpec;
  leg: RigLimbSpec;
  weapon?: {
    length: number;
    width?: number;
    bladeColor: RGB;
    hiltColor: RGB;
    emissiveEdge?: number;
    hand?: "left" | "right";
  };
}

export interface RigClipDef {
  name: string;
  durationSec: number;
  fps?: number;
  loop?: boolean;
  keyframes: readonly PoseKeyframe[];
}

export interface BakeRigOptions {
  frameCount?: number;
  computeSdf?: boolean;
  renderMode?: "voxel-dda" | "sdf";
  smearTrails?: boolean;
}

export interface BakeRigResult {
  frames: VolumeAsset[];
  frameCount: number;
  fps: number;
  warnings: string[];
}

export interface Bake8DirResult {
  width: number;
  height: number;
  rgba: Uint8Array;
  contactWidth: number;
  contactHeight: number;
  contactRgba: Uint8Array;
  directions: 8;
  framesPerDir: number;
}

interface CompletePoseFrame {
  pelvisOffset: Vec3;
  torsoYaw: number;
  torsoPitch: number;
  headYaw: number;
  leftFoot: Vec3;
  rightFoot: Vec3;
  leftHand: Vec3;
  rightHand: Vec3;
  weaponAngle: number;
  weaponSwing: number;
  smearArc: number;
}

interface ClipTracker {
  oobCount: number;
  axes: number; // bitmask: 1=-X, 2=+X, 4=-Y, 8=+Y, 16=-Z, 32=+Z
}

function defaultCompletePose(): CompletePoseFrame {
  return {
    pelvisOffset: [0, 0, 0],
    torsoYaw: 0,
    torsoPitch: 0,
    headYaw: 0,
    leftFoot: [0, 0, 0],
    rightFoot: [0, 0, 0],
    leftHand: [0, 0, 0],
    rightHand: [0, 0, 0],
    weaponAngle: 0,
    weaponSwing: 0,
    smearArc: 0,
  };
}

function fillPoseDefaults(pose: PoseFrame | undefined): CompletePoseFrame {
  const d = defaultCompletePose();
  if (!pose) return d;
  return {
    pelvisOffset: pose.pelvisOffset
      ? [pose.pelvisOffset[0], pose.pelvisOffset[1], pose.pelvisOffset[2]]
      : d.pelvisOffset,
    torsoYaw: pose.torsoYaw ?? 0,
    torsoPitch: pose.torsoPitch ?? 0,
    headYaw: pose.headYaw ?? 0,
    leftFoot: pose.leftFoot ? [pose.leftFoot[0], pose.leftFoot[1], pose.leftFoot[2]] : d.leftFoot,
    rightFoot: pose.rightFoot ? [pose.rightFoot[0], pose.rightFoot[1], pose.rightFoot[2]] : d.rightFoot,
    leftHand: pose.leftHand ? [pose.leftHand[0], pose.leftHand[1], pose.leftHand[2]] : d.leftHand,
    rightHand: pose.rightHand ? [pose.rightHand[0], pose.rightHand[1], pose.rightHand[2]] : d.rightHand,
    weaponAngle: pose.weaponAngle ?? 0,
    weaponSwing: pose.weaponSwing ?? 0,
    smearArc: pose.smearArc ?? 0,
  };
}

function lerpScalar(a: number, b: number, s: number): number {
  return a + (b - a) * s;
}

function lerpVec3(a: Vec3, b: Vec3, s: number): Vec3 {
  return [
    a[0] + (b[0] - a[0]) * s,
    a[1] + (b[1] - a[1]) * s,
    a[2] + (b[2] - a[2]) * s,
  ];
}

function crossVec3(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function formatClipAxes(mask: number): string {
  const labels: string[] = [];
  if (mask & 1) labels.push("-X");
  if (mask & 2) labels.push("+X");
  if (mask & 4) labels.push("-Y");
  if (mask & 8) labels.push("+Y");
  if (mask & 16) labels.push("-Z");
  if (mask & 32) labels.push("+Z");
  return labels.join(",");
}

/**
 * Analytical law-of-cosines 2-bone IK solver returning the exact mid-joint (knee/elbow)
 * position in the same coordinate space as `root` and `target`.
 *
 * Safely handles full extension (`dist >= l1 + l2 - 1e-4`), minimum reach
 * (`dist <= |l1 - l2| + 1e-4`), coincident root/target, and degenerate or collinear
 * pole vectors without ever returning NaN.
 */
export function solveTwoBoneIK(
  root: Vec3,
  target: Vec3,
  l1: number,
  l2: number,
  pole: Vec3,
): Vec3 {
  const a = Math.max(1e-5, Math.abs(l1));
  const b = Math.max(1e-5, Math.abs(l2));

  const tx = target[0] - root[0];
  const ty = target[1] - root[1];
  const tz = target[2] - root[2];
  const dist = Math.hypot(tx, ty, tz);

  // Unit direction from root toward target (safe fallback if coincident)
  let dx = 0;
  let dy = 0;
  let dz = -1;
  if (dist > 1e-6) {
    dx = tx / dist;
    dy = ty / dist;
    dz = tz / dist;
  } else {
    const pLen = Math.hypot(pole[0], pole[1], pole[2]);
    if (pLen > 1e-6) {
      dx = pole[0] / pLen;
      dy = pole[1] / pLen;
      dz = pole[2] / pLen;
    }
  }

  // Orthogonal bend direction projected from pole vector onto plane perpendicular to dir
  const dotP = pole[0] * dx + pole[1] * dy + pole[2] * dz;
  let bx = pole[0] - dx * dotP;
  let by = pole[1] - dy * dotP;
  let bz = pole[2] - dz * dotP;
  let bLen = Math.hypot(bx, by, bz);

  if (bLen <= 1e-6) {
    // Deterministic fallback orthogonal axis for collinear or zero pole vectors
    const ref: Vec3 = Math.abs(dy) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const fb = crossVec3([dx, dy, dz], ref);
    bLen = Math.hypot(fb[0], fb[1], fb[2]);
    if (bLen > 1e-6) {
      bx = fb[0] / bLen;
      by = fb[1] / bLen;
      bz = fb[2] / bLen;
    } else {
      bx = 1;
      by = 0;
      bz = 0;
    }
  } else {
    bx /= bLen;
    by /= bLen;
    bz /= bLen;
  }

  // Full extension clamp
  if (dist >= a + b - 1e-4) {
    return [root[0] + dx * a, root[1] + dy * a, root[2] + dz * a];
  }

  // Minimum reach clamp
  const minReach = Math.abs(a - b);
  if (dist <= minReach + 1e-4) {
    if (minReach < 1e-5) {
      // Equal lengths with target at root: fold cleanly toward pole
      return [root[0] + bx * a, root[1] + by * a, root[2] + bz * a];
    }
    const sign = a >= b ? 1 : -1;
    return [root[0] + dx * a * sign, root[1] + dy * a * sign, root[2] + dz * a * sign];
  }

  // Exact law of cosines for angle at root between upper bone (a) and target ray (dist)
  const cosA = clamp((a * a + dist * dist - b * b) / (2 * a * dist), -1, 1);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const along = a * cosA;
  const perp = a * sinA;

  return [
    root[0] + dx * along + bx * perp,
    root[1] + dy * along + by * perp,
    root[2] + dz * along + bz * perp,
  ];
}

/**
 * Smoothstep-interpolates a `PoseFrame` across `keys` at normalized or time-domain `t`.
 * Returns a complete `PoseFrame` populated with safe zero defaults for omitted channels.
 */
export function samplePoseTrack(
  keys: readonly PoseKeyframe[],
  t: number,
  loop = false,
): PoseFrame {
  if (keys.length === 0) return defaultCompletePose();
  if (keys.length === 1) return fillPoseDefaults(keys[0].pose);

  const sorted = keys.slice().sort((a, b) => a.t - b.t);
  const tStart = sorted[0].t;
  const tEnd = sorted[sorted.length - 1].t;
  const span = tEnd - tStart;
  if (span <= 1e-8) return fillPoseDefaults(sorted[0].pose);

  let qt: number;
  if (loop) {
    const rel = (((t - tStart) % span) + span) % span;
    qt = tStart + rel;
  } else {
    qt = clamp(t, tStart, tEnd);
  }

  let seg = 0;
  for (let i = 0; i < sorted.length - 1; i++) {
    if (qt <= sorted[i + 1].t || i === sorted.length - 2) {
      seg = i;
      break;
    }
  }

  const k0 = sorted[seg];
  const k1 = sorted[seg + 1];
  const segSpan = k1.t - k0.t;
  const u = segSpan > 1e-8 ? clamp((qt - k0.t) / segSpan, 0, 1) : 0;
  const s = u * u * (3 - 2 * u);

  const p0 = fillPoseDefaults(k0.pose);
  const p1 = fillPoseDefaults(k1.pose);

  return {
    pelvisOffset: lerpVec3(p0.pelvisOffset, p1.pelvisOffset, s),
    torsoYaw: lerpScalar(p0.torsoYaw, p1.torsoYaw, s),
    torsoPitch: lerpScalar(p0.torsoPitch, p1.torsoPitch, s),
    headYaw: lerpScalar(p0.headYaw, p1.headYaw, s),
    leftFoot: lerpVec3(p0.leftFoot, p1.leftFoot, s),
    rightFoot: lerpVec3(p0.rightFoot, p1.rightFoot, s),
    leftHand: lerpVec3(p0.leftHand, p1.leftHand, s),
    rightHand: lerpVec3(p0.rightHand, p1.rightHand, s),
    weaponAngle: lerpScalar(p0.weaponAngle, p1.weaponAngle, s),
    weaponSwing: lerpScalar(p0.weaponSwing, p1.weaponSwing, s),
    smearArc: lerpScalar(p0.smearArc, p1.smearArc, s),
  };
}

function paintTrackedVoxel(
  canvas: VoxelCanvas,
  tracker: ClipTracker,
  ix: number,
  iy: number,
  iz: number,
  col: RGB,
  emissive = 0,
): void {
  let oob = false;
  if (ix < 0) {
    tracker.axes |= 1;
    oob = true;
  } else if (ix >= canvas.w) {
    tracker.axes |= 2;
    oob = true;
  }
  if (iy < 0) {
    tracker.axes |= 4;
    oob = true;
  } else if (iy >= canvas.l) {
    tracker.axes |= 8;
    oob = true;
  }
  if (iz < 0) {
    tracker.axes |= 16;
    oob = true;
  } else if (iz >= canvas.h) {
    tracker.axes |= 32;
    oob = true;
  }
  if (oob) {
    tracker.oobCount++;
    return;
  }
  canvas.set(ix, iy, iz, col, emissive);
}

function paintTaperedCapsule(
  canvas: VoxelCanvas,
  tracker: ClipTracker,
  a: Vec3,
  b: Vec3,
  rA: number,
  rB: number,
  colA: RGB,
  colB: RGB,
  emissive = 0,
  seed = 17,
): void {
  const rMax = Math.max(rA, rB);
  const x0 = Math.floor(Math.min(a[0], b[0]) - rMax);
  const x1 = Math.ceil(Math.max(a[0], b[0]) + rMax);
  const y0 = Math.floor(Math.min(a[1], b[1]) - rMax);
  const y1 = Math.ceil(Math.max(a[1], b[1]) + rMax);
  const z0 = Math.floor(Math.min(a[2], b[2]) - rMax);
  const z1 = Math.ceil(Math.max(a[2], b[2]) + rMax);

  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const abz = b[2] - a[2];
  const ab2 = abx * abx + aby * aby + abz * abz;

  for (let z = z0; z <= z1; z++) {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        const pz = z + 0.5;
        const t =
          ab2 > 1e-8
            ? clamp(((px - a[0]) * abx + (py - a[1]) * aby + (pz - a[2]) * abz) / ab2, 0, 1)
            : 0;
        const dx = px - (a[0] + abx * t);
        const dy = py - (a[1] + aby * t);
        const dz = pz - (a[2] + abz * t);
        const rad = rA + (rB - rA) * t;
        if (dx * dx + dy * dy + dz * dz <= rad * rad) {
          const base = mixRgb(colA, colB, t);
          const jitter = ((hash3(x, y, z, seed) / 255) - 0.5) * 10;
          const shaded = shadeRgb(base, jitter + (dz / Math.max(0.5, rad)) * 6);
          paintTrackedVoxel(canvas, tracker, x, y, z, shaded, emissive);
        }
      }
    }
  }
}

function paintTrackedEllipsoid(
  canvas: VoxelCanvas,
  tracker: ClipTracker,
  center: Vec3,
  radii: Vec3,
  colFn: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => RGB | null,
  emissive = 0,
): void {
  const irx = Math.max(0.35, radii[0]);
  const iry = Math.max(0.35, radii[1]);
  const irz = Math.max(0.35, radii[2]);
  const x0 = Math.floor(center[0] - irx);
  const x1 = Math.ceil(center[0] + irx);
  const y0 = Math.floor(center[1] - iry);
  const y1 = Math.ceil(center[1] + iry);
  const z0 = Math.floor(center[2] - irz);
  const z1 = Math.ceil(center[2] + irz);

  for (let z = z0; z <= z1; z++) {
    const nz = (z + 0.5 - center[2]) / irz;
    const nz2 = nz * nz;
    for (let y = y0; y <= y1; y++) {
      const ny = (y + 0.5 - center[1]) / iry;
      const ny2 = ny * ny;
      for (let x = x0; x <= x1; x++) {
        const nx = (x + 0.5 - center[0]) / irx;
        if (nx * nx + ny2 + nz2 > 1.0) continue;
        const c = colFn(x, y, z, nx, ny, nz);
        if (c) paintTrackedVoxel(canvas, tracker, x, y, z, c, emissive);
      }
    }
  }
}

function transformLocal(
  origin: Vec3,
  lx: number,
  ly: number,
  lz: number,
  yaw: number,
  pitch: number,
): Vec3 {
  // Pitch tilts +Z forward toward +Y
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const py = ly * cp + lz * sp;
  const pz = -ly * sp + lz * cp;
  // Yaw rotates around +Z (right-handed)
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const rx = lx * cy - py * sy;
  const ry = lx * sy + py * cy;
  return [origin[0] + rx, origin[1] + ry, origin[2] + pz];
}

function countSolidVoxels(canvas: VoxelCanvas): number {
  const rgba = canvas.rgba;
  let count = 0;
  for (let p = 3; p < rgba.length; p += 4) {
    if (rgba[p] >= 128) count++;
  }
  return count;
}

/**
 * Bakes an articulated `FigureDef` across a `RigClipDef` animation track into deterministic
 * `@aastack/core` `VolumeAsset` frames using analytical 2-bone IK for both legs and arms,
 * sculpted tunic/torso/head/hair/weapon geometry, optional emissive weapon smear trails,
 * ground-anchored pivots (`[W/2, L/2, 0]`), and per-frame validation warnings.
 */
export function bakeRigToAnimatedAssets(
  figure: FigureDef,
  clip: RigClipDef,
  opts: BakeRigOptions = {},
): BakeRigResult {
  const [w, l, h] = figure.size ?? [24, 24, 32];
  const voxelScale = figure.voxelScale ?? 1.0;
  const pivot: Vec3 = figure.pivot
    ? [figure.pivot[0], figure.pivot[1], figure.pivot[2]]
    : [w * 0.5, l * 0.5, 0];

  const fps = Math.max(1, Math.round(clip.fps ?? 12));
  const frameCount = Math.max(
    1,
    Math.round(opts.frameCount ?? Math.max(1, Math.round(clip.durationSec * fps))),
  );
  const computeSdf = opts.computeSdf ?? opts.renderMode === "sdf";
  const smearTrails = opts.smearTrails !== false;
  const loop = clip.loop ?? true;

  // Determine keyframe time span so both [0..1] normalized and time-domain tracks bake cleanly
  let keyMinT = 0;
  let keyMaxT = Math.max(1e-4, clip.durationSec);
  if (clip.keyframes.length >= 2) {
    keyMinT = clip.keyframes[0].t;
    keyMaxT = clip.keyframes[0].t;
    for (let i = 1; i < clip.keyframes.length; i++) {
      if (clip.keyframes[i].t < keyMinT) keyMinT = clip.keyframes[i].t;
      if (clip.keyframes[i].t > keyMaxT) keyMaxT = clip.keyframes[i].t;
    }
  }
  const keySpan = Math.max(0, keyMaxT - keyMinT);

  const cx = w * 0.5;
  const cy = l * 0.5;
  const legTotal = figure.leg.upperLen + figure.leg.lowerLen;
  const armTotal = figure.arm.upperLen + figure.arm.lowerLen;
  const pelvisHeight = figure.pelvisHeight ?? Math.max(3, Math.min(h * 0.42, legTotal * 0.92));
  const hipWidth = figure.hipWidth ?? Math.max(2.6, Math.min(w * 0.24, 5.2));
  const shoulderWidth = figure.shoulderWidth ?? Math.max(4.4, Math.min(w * 0.38, 8.8));
  const torsoSize: [number, number, number] = figure.torsoSize ?? [
    Math.max(3.6, shoulderWidth * 0.85),
    Math.max(2.8, Math.min(l * 0.22, 5.0)),
    Math.max(4.5, Math.min(h * 0.26, 8.2)),
  ];
  const headRadius = figure.headRadius ?? Math.max(2.0, Math.min(w, h) * 0.14);

  const tunicCol = figure.tunicColor ?? shadeRgb(figure.torsoColor, -20);
  const beltCol = shadeRgb(tunicCol, -36);
  const hairCol = figure.hairColor ?? shadeRgb(figure.headColor, -95);
  const legAccent = figure.leg.accentColor ?? shadeRgb(figure.leg.color, -18);
  const bootCol = shadeRgb(legAccent, -26);
  const armAccent = figure.arm.accentColor ?? shadeRgb(figure.arm.color, -16);
  const pauldronCol = figure.arm.accentColor ?? shadeRgb(figure.torsoColor, 16);
  const eyeCol: RGB = [26, 28, 38];

  const frames: VolumeAsset[] = [];
  const warnings: string[] = [];

  for (let i = 0; i < frameCount; i++) {
    const uNorm =
      frameCount === 1
        ? 0
        : loop
          ? i / frameCount
          : i / (frameCount - 1);
    const sampleT = keyMinT + uNorm * keySpan;
    const pose = fillPoseDefaults(samplePoseTrack(clip.keyframes, sampleT, loop));

    const canvas = new VoxelCanvas(w, l, h, voxelScale);
    const tracker: ClipTracker = { oobCount: 0, axes: 0 };

    const yaw = pose.torsoYaw;
    const pitch = pose.torsoPitch;
    const hipYaw = yaw * 0.4;
    const torsoW = torsoSize[0];
    const torsoD = torsoSize[1];
    const torsoH = torsoSize[2];

    const pelvisPos: Vec3 = [
      cx + pose.pelvisOffset[0],
      cy + pose.pelvisOffset[1],
      pelvisHeight + pose.pelvisOffset[2],
    ];

    const leftHip = transformLocal(pelvisPos, -hipWidth * 0.5, 0, -0.3, hipYaw, 0);
    const rightHip = transformLocal(pelvisPos, hipWidth * 0.5, 0, -0.3, hipYaw, 0);
    const leftShoulder = transformLocal(pelvisPos, -shoulderWidth * 0.5, 0, torsoH * 0.88, yaw, pitch);
    const rightShoulder = transformLocal(pelvisPos, shoulderWidth * 0.5, 0, torsoH * 0.88, yaw, pitch);
    const chestMid = transformLocal(pelvisPos, 0, 0, torsoH * 0.52, yaw, pitch);
    const neckPos = transformLocal(pelvisPos, 0, 0, torsoH, yaw, pitch);
    const headCenter = transformLocal(pelvisPos, 0, 0, torsoH + headRadius * 0.92, yaw, pitch);

    // Neutral stance feet anchored cleanly on z = 0
    const footBaseZ = Math.max(0.75, figure.leg.radius * 0.72);
    const leftFootTarget: Vec3 = [
      cx - hipWidth * 0.5 + pose.leftFoot[0],
      cy + pose.leftFoot[1],
      footBaseZ + pose.leftFoot[2],
    ];
    const rightFootTarget: Vec3 = [
      cx + hipWidth * 0.5 + pose.rightFoot[0],
      cy + pose.rightFoot[1],
      footBaseZ + pose.rightFoot[2],
    ];

    // Forward-pointing knee poles rotated slightly with hips
    const cosHY = Math.cos(hipYaw);
    const sinHY = Math.sin(hipYaw);
    const kneePoleL: Vec3 = [-0.2 * cosHY - sinHY, -0.2 * sinHY + cosHY, 0.15];
    const kneePoleR: Vec3 = [0.2 * cosHY - sinHY, 0.2 * sinHY + cosHY, 0.15];

    const leftKnee = solveTwoBoneIK(
      leftHip,
      leftFootTarget,
      figure.leg.upperLen,
      figure.leg.lowerLen,
      kneePoleL,
    );
    const rightKnee = solveTwoBoneIK(
      rightHip,
      rightFootTarget,
      figure.leg.upperLen,
      figure.leg.lowerLen,
      kneePoleR,
    );

    // Natural arm hang + pose hand targets
    const armDrop = Math.min(armTotal * 0.78, torsoH * 0.92);
    const leftHandRest = transformLocal(
      pelvisPos,
      -shoulderWidth * 0.5 - figure.arm.radius * 0.65,
      1.0,
      torsoH * 0.88 - armDrop,
      yaw,
      pitch * 0.6,
    );
    const rightHandRest = transformLocal(
      pelvisPos,
      shoulderWidth * 0.5 + figure.arm.radius * 0.65,
      1.0,
      torsoH * 0.88 - armDrop,
      yaw,
      pitch * 0.6,
    );
    const leftHandTarget: Vec3 = [
      leftHandRest[0] + pose.leftHand[0],
      leftHandRest[1] + pose.leftHand[1],
      leftHandRest[2] + pose.leftHand[2],
    ];
    const rightHandTarget: Vec3 = [
      rightHandRest[0] + pose.rightHand[0],
      rightHandRest[1] + pose.rightHand[1],
      rightHandRest[2] + pose.rightHand[2],
    ];

    // Backward + outward elbow poles
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const elbowPoleL: Vec3 = [-0.65 * cosY + 0.75 * sinY, -0.65 * sinY - 0.75 * cosY, -0.15];
    const elbowPoleR: Vec3 = [0.65 * cosY + 0.75 * sinY, 0.65 * sinY - 0.75 * cosY, -0.15];

    const leftElbow = solveTwoBoneIK(
      leftShoulder,
      leftHandTarget,
      figure.arm.upperLen,
      figure.arm.lowerLen,
      elbowPoleL,
    );
    const rightElbow = solveTwoBoneIK(
      rightShoulder,
      rightHandTarget,
      figure.arm.upperLen,
      figure.arm.lowerLen,
      elbowPoleR,
    );

    // 1. Legs & grounded boots
    const legR = Math.max(0.65, figure.leg.radius);
    paintTaperedCapsule(canvas, tracker, leftHip, leftKnee, legR, legR * 0.88, figure.leg.color, legAccent, 0, 11);
    paintTaperedCapsule(canvas, tracker, leftKnee, leftFootTarget, legR * 0.86, legR * 0.74, legAccent, bootCol, 0, 13);
    paintTaperedCapsule(canvas, tracker, rightHip, rightKnee, legR, legR * 0.88, figure.leg.color, legAccent, 0, 17);
    paintTaperedCapsule(canvas, tracker, rightKnee, rightFootTarget, legR * 0.86, legR * 0.74, legAccent, bootCol, 0, 19);

    const toeFwdX = -sinHY * (legR * 0.75);
    const toeFwdY = cosHY * (legR * 0.75);
    paintTaperedCapsule(
      canvas,
      tracker,
      leftFootTarget,
      [leftFootTarget[0] + toeFwdX, leftFootTarget[1] + toeFwdY, leftFootTarget[2] - legR * 0.12],
      legR * 0.72,
      legR * 0.56,
      bootCol,
      shadeRgb(bootCol, 10),
      0,
      23,
    );
    paintTaperedCapsule(
      canvas,
      tracker,
      rightFootTarget,
      [rightFootTarget[0] + toeFwdX, rightFootTarget[1] + toeFwdY, rightFootTarget[2] - legR * 0.12],
      legR * 0.72,
      legR * 0.56,
      bootCol,
      shadeRgb(bootCol, 10),
      0,
      29,
    );

    // 2. Pelvis / tunic skirt + belt
    paintTrackedEllipsoid(
      canvas,
      tracker,
      [pelvisPos[0], pelvisPos[1], pelvisPos[2] - 0.4],
      [torsoW * 0.54, torsoD * 0.56, Math.max(1.8, torsoH * 0.28)],
      (x, y, z, _nx, _ny, nz) => {
        const isBelt = nz > 0.35 && nz < 0.75;
        const base = isBelt ? beltCol : tunicCol;
        return shadeRgb(base, ((hash3(x, y, z, 31) / 255) - 0.5) * 10);
      },
    );

    // 3. Sculpted oriented torso (chest + waist taper + front tabard accent)
    const torsoSteps = Math.max(5, Math.ceil(torsoH * 1.5));
    for (let s = 0; s <= torsoSteps; s++) {
      const frac = s / torsoSteps;
      const sliceCenter = transformLocal(pelvisPos, 0, 0, frac * torsoH, yaw, pitch);
      const widthScale = 0.84 + 0.26 * Math.sin(frac * Math.PI * 0.85);
      const rx = torsoW * 0.5 * widthScale;
      const ry = torsoD * 0.5 * (0.88 + 0.16 * frac);
      const rz = Math.max(0.85, (torsoH / torsoSteps) * 1.05);
      paintTrackedEllipsoid(
        canvas,
        tracker,
        sliceCenter,
        [rx, ry, rz],
        (x, y, z, nx, ny, _nz) => {
          const isTrim = frac < 0.18 || (Math.abs(nx) < 0.28 && ny > 0.35);
          const base = isTrim ? tunicCol : figure.torsoColor;
          const grad = (frac - 0.4) * 14 + ((hash3(x, y, z, 37) / 255) - 0.5) * 8;
          return shadeRgb(base, grad);
        },
      );
    }

    // 4. Shoulder pauldrons & articulated arms
    const armR = Math.max(0.55, figure.arm.radius);
    paintTrackedEllipsoid(
      canvas,
      tracker,
      leftShoulder,
      [armR * 1.25, armR * 1.2, armR * 1.15],
      (x, y, z) => shadeRgb(pauldronCol, ((hash3(x, y, z, 41) / 255) - 0.5) * 10),
    );
    paintTrackedEllipsoid(
      canvas,
      tracker,
      rightShoulder,
      [armR * 1.25, armR * 1.2, armR * 1.15],
      (x, y, z) => shadeRgb(pauldronCol, ((hash3(x, y, z, 43) / 255) - 0.5) * 10),
    );

    paintTaperedCapsule(canvas, tracker, leftShoulder, leftElbow, armR, armR * 0.88, figure.arm.color, armAccent, 0, 47);
    paintTaperedCapsule(canvas, tracker, leftElbow, leftHandTarget, armR * 0.86, armR * 0.72, armAccent, figure.headColor, 0, 53);
    paintTaperedCapsule(canvas, tracker, rightShoulder, rightElbow, armR, armR * 0.88, figure.arm.color, armAccent, 0, 59);
    paintTaperedCapsule(canvas, tracker, rightElbow, rightHandTarget, armR * 0.86, armR * 0.72, armAccent, figure.headColor, 0, 61);

    // 5. Head, directional eyes, and sculpted hair/crest
    const headYawTotal = yaw + pose.headYaw;
    const hCos = Math.cos(headYawTotal);
    const hSin = Math.sin(headYawTotal);
    paintTrackedEllipsoid(
      canvas,
      tracker,
      headCenter,
      [headRadius, headRadius * 0.96, headRadius * 1.04],
      (x, y, z, nx, ny, nz) => {
        // Rotate unit normal into head-local space to place hair cap and forward eyes cleanly
        const lx = nx * hCos + ny * hSin;
        const ly = -nx * hSin + ny * hCos;
        const isHair = nz > 0.42 || (ly < -0.12 && nz > -0.32);
        if (isHair) {
          return shadeRgb(hairCol, nz * 14 + ((hash3(x, y, z, 67) / 255) - 0.5) * 10);
        }
        const isEye = ly > 0.7 && Math.abs(nz - 0.02) < 0.15 && Math.abs(Math.abs(lx) - 0.36) < 0.14;
        if (isEye) return eyeCol;
        return shadeRgb(figure.headColor, nz * 10 + ((hash3(x, y, z, 71) / 255) - 0.5) * 6);
      },
    );

    // Subtle crest/hair tuft on crown for strong top-down silhouette readability
    const crestBack = transformLocal(headCenter, 0, -headRadius * 0.55, headRadius * 0.72, headYawTotal, 0);
    const crestTop = transformLocal(headCenter, 0, headRadius * 0.25, headRadius * 0.96, headYawTotal, 0);
    paintTaperedCapsule(
      canvas,
      tracker,
      crestTop,
      crestBack,
      headRadius * 0.34,
      headRadius * 0.44,
      shadeRgb(hairCol, 14),
      shadeRgb(hairCol, -10),
      0,
      73,
    );

    // 6. Optional weapon (hilt, crossguard, tapered blade, emissive edge & smear trail arc)
    let weaponTip: Vec3 | undefined;
    if (figure.weapon) {
      const wep = figure.weapon;
      const handPos = wep.hand === "left" ? leftHandTarget : rightHandTarget;
      const bladeW = Math.max(0.55, wep.width ?? 1.05);
      const bladeYaw = yaw + pose.weaponSwing * 0.9;
      const bladePitch = 0.52 - pose.weaponAngle;
      const cosBP = Math.cos(bladePitch);
      const sinBP = Math.sin(bladePitch);
      const bladeDir: Vec3 = [-Math.sin(bladeYaw) * cosBP, Math.cos(bladeYaw) * cosBP, sinBP];
      const bladeSide: Vec3 = [Math.cos(bladeYaw), Math.sin(bladeYaw), 0];

      const pommelLen = Math.max(1.2, wep.length * 0.18);
      const guardOff = Math.max(0.8, wep.length * 0.12);
      const pommelPos: Vec3 = [
        handPos[0] - bladeDir[0] * pommelLen,
        handPos[1] - bladeDir[1] * pommelLen,
        handPos[2] - bladeDir[2] * pommelLen,
      ];
      const guardPos: Vec3 = [
        handPos[0] + bladeDir[0] * guardOff,
        handPos[1] + bladeDir[1] * guardOff,
        handPos[2] + bladeDir[2] * guardOff,
      ];
      weaponTip = [
        handPos[0] + bladeDir[0] * wep.length,
        handPos[1] + bladeDir[1] * wep.length,
        handPos[2] + bladeDir[2] * wep.length,
      ];

      // Hilt & crossguard
      paintTaperedCapsule(
        canvas,
        tracker,
        pommelPos,
        guardPos,
        bladeW * 0.62,
        bladeW * 0.68,
        shadeRgb(wep.hiltColor, -10),
        wep.hiltColor,
        0,
        79,
      );
      const guardHalf = bladeW * 1.45;
      paintTaperedCapsule(
        canvas,
        tracker,
        [guardPos[0] - bladeSide[0] * guardHalf, guardPos[1] - bladeSide[1] * guardHalf, guardPos[2]],
        [guardPos[0] + bladeSide[0] * guardHalf, guardPos[1] + bladeSide[1] * guardHalf, guardPos[2]],
        bladeW * 0.52,
        bladeW * 0.52,
        wep.hiltColor,
        shadeRgb(wep.hiltColor, 18),
        0,
        83,
      );

      // Tapered blade with optional emissive cutting edge
      const edgeEmis = wep.emissiveEdge !== undefined ? clamp(Math.round(wep.emissiveEdge), 0, 255) : 0;
      paintTaperedCapsule(
        canvas,
        tracker,
        guardPos,
        weaponTip,
        bladeW * 0.72,
        bladeW * 0.28,
        shadeRgb(wep.bladeColor, -12),
        shadeRgb(wep.bladeColor, 24),
        edgeEmis > 0 ? Math.round(edgeEmis * 0.45) : 0,
        89,
      );
      if (edgeEmis > 0) {
        const edgeStart: Vec3 = [
          guardPos[0] + bladeDir[0] * (wep.length * 0.25),
          guardPos[1] + bladeDir[1] * (wep.length * 0.25),
          guardPos[2] + bladeDir[2] * (wep.length * 0.25) + 0.35,
        ];
        paintTaperedCapsule(
          canvas,
          tracker,
          edgeStart,
          weaponTip,
          bladeW * 0.36,
          bladeW * 0.24,
          mixRgb(wep.bladeColor, [255, 252, 232], 0.55),
          [255, 252, 236],
          edgeEmis,
          97,
        );
      }

      // Optional glowing emissive smear trail arc during active swings (continuous connected crescent)
      const swingMag = Math.abs(pose.weaponSwing);
      const arcRad = Math.max(pose.smearArc, swingMag * 0.95);
      if (smearTrails && (swingMag > 0.05 || pose.smearArc > 0.05)) {
        const swingSign = pose.weaponSwing < -1e-4 ? -1 : 1;
        const steps = clamp(Math.ceil(arcRad * 10), 6, 16);
        let prevOuter: Vec3 = weaponTip;
        let prevMid: Vec3 = [
          handPos[0] + bladeDir[0] * (wep.length * 0.55),
          handPos[1] + bladeDir[1] * (wep.length * 0.55),
          handPos[2] + bladeDir[2] * (wep.length * 0.55),
        ];
        for (let k = 1; k <= steps; k++) {
          const frac = k / steps;
          const tYaw = bladeYaw - swingSign * arcRad * frac;
          const tPitch = bladePitch + 0.22 * arcRad * frac;
          const tDir: Vec3 = [
            -Math.sin(tYaw) * Math.cos(tPitch),
            Math.cos(tYaw) * Math.cos(tPitch),
            Math.sin(tPitch),
          ];
          const midR = wep.length * (0.55 + 0.22 * frac);
          const outerR = wep.length * (1.0 - 0.08 * frac);
          const curMid: Vec3 = [
            handPos[0] + tDir[0] * midR,
            handPos[1] + tDir[1] * midR,
            handPos[2] + tDir[2] * midR,
          ];
          const curOuter: Vec3 = [
            handPos[0] + tDir[0] * outerR,
            handPos[1] + tDir[1] * outerR,
            handPos[2] + tDir[2] * outerR,
          ];
          const smearCol = mixRgb(wep.bladeColor, [255, 248, 220], 0.72 * (1 - frac * 0.45));
          const smearEmis = clamp(Math.round(235 * (1 - frac * 0.55)), 75, 255);
          const arcR = Math.max(0.78, bladeW * 0.62 * (1 - 0.3 * frac));
          // Connect consecutively along outer crescent and mid ribbon so zero floating voxels form
          paintTaperedCapsule(canvas, tracker, prevOuter, curOuter, arcR, Math.max(0.76, arcR * 0.94), smearCol, shadeRgb(smearCol, 14), smearEmis, 101 + k);
          if (frac < 0.72) {
            paintTaperedCapsule(canvas, tracker, prevMid, curMid, Math.max(0.76, arcR * 0.85), Math.max(0.76, arcR * 0.78), smearCol, shadeRgb(smearCol, -8), Math.round(smearEmis * 0.8), 131 + k);
          }
          prevOuter = curOuter;
          prevMid = curMid;
        }
      }
    }

    // Register semantic sockets
    canvas
      .socket("pelvis", pelvisPos)
      .socket("chest", chestMid)
      .socket("neck", neckPos)
      .socket("head", headCenter)
      .socket("leftHand", leftHandTarget)
      .socket("rightHand", rightHandTarget)
      .socket("leftFoot", leftFootTarget)
      .socket("rightFoot", rightFootTarget);
    if (weaponTip) {
      canvas.socket("weaponTip", weaponTip);
    }

    const assetId = `${figure.id}_${clip.name}_f${i}`;
    const solidCount = countSolidVoxels(canvas);
    if (solidCount === 0) {
      warnings.push(`Frame ${i} (${assetId}) has 0 solid voxels (empty frame)`);
    }
    if (tracker.oobCount > 0) {
      warnings.push(
        `Frame ${i} (${assetId}) clipped volume boundary (${tracker.oobCount} out-of-bounds voxels on ${formatClipAxes(tracker.axes)})`,
      );
    }

    const asset = canvas.build(assetId, {
      pivot,
      voxelScale,
      computeSdf,
    });
    frames.push(asset);
  }

  return { frames, frameCount, fps, warnings };
}

/**
 * Bakes a `FigureDef` clip and renders all 8 compass directions (0, 45, 90, 135, 180, 225,
 * 270, 315 deg) into a crisp cel-shaded orthographic sprite sheet with 1px dark outlines,
 * plus a 4-frame horizontal contact strip (`contactRgba`) for rapid visual inspection.
 */
export function bakeRigTo8DirSprites(
  figure: FigureDef,
  clip: RigClipDef,
  opts: BakeRigOptions & { cellSize?: number; outline?: boolean } = {},
): Bake8DirResult {
  const baked = bakeRigToAnimatedAssets(figure, clip, opts);
  const frames = baked.frames;
  const framesPerDir = frames.length;
  const cellSize = Math.max(8, Math.round(opts.cellSize ?? 48));
  const outline = opts.outline ?? true;
  const elevDeg = 28;
  const directions = 8 as const;
  const compassAngles = [0, 45, 90, 135, 180, 225, 270, 315] as const;

  const width = cellSize * framesPerDir;
  const height = cellSize * directions;
  const rgba = new Uint8Array(width * height * 4);

  // Compute per-frame bounds and a unified clip bounding box for jitter-free framing
  const frameBounds: VolumeOccupiedBounds[] = new Array(framesPerDir);
  let unionEmpty = true;
  let uMinX = 1e9;
  let uMinY = 1e9;
  let uMinZ = 1e9;
  let uMaxX = -1e9;
  let uMaxY = -1e9;
  let uMaxZ = -1e9;

  for (let f = 0; f < framesPerDir; f++) {
    const b = computeVolumeOccupiedBounds(frames[f]);
    frameBounds[f] = b;
    if (!b.empty) {
      unionEmpty = false;
      if (b.minX < uMinX) uMinX = b.minX;
      if (b.minY < uMinY) uMinY = b.minY;
      if (b.minZ < uMinZ) uMinZ = b.minZ;
      if (b.maxX > uMaxX) uMaxX = b.maxX;
      if (b.maxY > uMaxY) uMaxY = b.maxY;
      if (b.maxZ > uMaxZ) uMaxZ = b.maxZ;
    }
  }

  const unionBounds: VolumeOccupiedBounds = unionEmpty
    ? { minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0, empty: true }
    : { minX: uMinX, minY: uMinY, minZ: uMinZ, maxX: uMaxX, maxY: uMaxY, maxZ: uMaxZ, empty: false };

  const refAsset = frames[0];
  const center: Vec3 = unionEmpty
    ? [refAsset.w * 0.5, refAsset.l * 0.5, refAsset.h * 0.5]
    : [
        refAsset.w * 0.5,
        refAsset.l * 0.5,
        0.5 * (unionBounds.minZ + unionBounds.maxZ + 1),
      ];
  const voxelsPerPixel = computeUniformOrthoScale(unionBounds, compassAngles, elevDeg, cellSize, 0.84);

  const depthBuf = new Float32Array(cellSize * cellSize);
  const hitMask = new Uint8Array(cellSize * cellSize);

  for (let d = 0; d < directions; d++) {
    const yawDeg = compassAngles[d];
    const dstY = d * cellSize;
    for (let f = 0; f < framesPerDir; f++) {
      renderVolumeOrthoCell({
        asset: frames[f],
        bounds: frameBounds[f],
        dstRgba: rgba,
        dstWidth: width,
        dstX: f * cellSize,
        dstY,
        cellSize,
        yawDeg,
        elevDeg,
        center,
        voxelsPerPixel,
        outline,
        celShaded: true,
        background: null,
        depthBuf,
        hitMask,
      });
    }
  }

  // Build 4x horizontal contact strip of key frames from the hero 45-deg 3/4 view (row 1)
  const contactWidth = cellSize * 4;
  const contactHeight = cellSize;
  const contactRgba = new Uint8Array(contactWidth * contactHeight * 4);
  const bgR = 26;
  const bgG = 30;
  const bgB = 40;

  for (let p = 0; p < contactRgba.length; p += 4) {
    contactRgba[p] = bgR;
    contactRgba[p + 1] = bgG;
    contactRgba[p + 2] = bgB;
    contactRgba[p + 3] = 255;
  }

  const heroRowY = 1 * cellSize; // 45 deg front-right 3/4 view
  for (let slot = 0; slot < 4; slot++) {
    const fIdx =
      framesPerDir <= 1
        ? 0
        : Math.min(framesPerDir - 1, Math.round((slot * (framesPerDir - 1)) / 3));
    const srcX0 = fIdx * cellSize;
    const dstX0 = slot * cellSize;

    for (let py = 0; py < cellSize; py++) {
      const srcRow = ((heroRowY + py) * width + srcX0) * 4;
      const dstRow = (py * contactWidth + dstX0) * 4;
      for (let px = 0; px < cellSize; px++) {
        const sp = srcRow + px * 4;
        const sa = rgba[sp + 3];
        if (sa >= 128) {
          const dp = dstRow + px * 4;
          contactRgba[dp] = rgba[sp];
          contactRgba[dp + 1] = rgba[sp + 1];
          contactRgba[dp + 2] = rgba[sp + 2];
          contactRgba[dp + 3] = 255;
        }
      }
    }

    if (slot > 0) {
      for (let py = 0; py < cellSize; py++) {
        const dp = (py * contactWidth + dstX0) * 4;
        contactRgba[dp] = 18;
        contactRgba[dp + 1] = 20;
        contactRgba[dp + 2] = 28;
        contactRgba[dp + 3] = 255;
      }
    }
  }

  return {
    width,
    height,
    rgba,
    contactWidth,
    contactHeight,
    contactRgba,
    directions,
    framesPerDir,
  };
}
