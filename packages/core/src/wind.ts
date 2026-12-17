/**
 * Pure ES2022, zero-DOM traveling wind, gust, pusher, weather, foliage, billboard,
 * cutout, dither, blink, and shadow-map contracts + 1:1 CPU/GPU wind evaluation.
 */

import { clamp } from "./math.js";
import type { RGB, Vec2, Vec3 } from "./types.js";

export const MAX_WIND_PUSHERS = 16;

const TWO_PI = Math.PI * 2;

export interface WindPusher {
  pos: Vec3;
  radius: number;
  strength: number;
  /** Vertical gating half-height (default 6.0; large values allow rotor downwash from above). */
  verticalSpan?: number;
  /** Cut height in world units for trodden grass (default 0.35). */
  treadCutHeight?: number;
}

export interface WindState {
  /** Normalized XZ wind direction [dirX, dirZ] (default [0.85, 0.52]). */
  dir: Vec2;
  /** Overall wind strength 0..2 (default 0.0 when disabled). */
  strength: number;
  /** Gust wavelength in world units (default 28). */
  gustLen: number;
  /** Gust travel speed in world units/sec (default 10). */
  gustSpeed: number;
  /** Spatial micro-flutter frequency rad/s (default 5.3). */
  flutterFreq?: number;
}

export interface WeatherState {
  /** Rain intensity 0..1 (default 0). */
  rain: number;
  /** Height-layered drifting ground mist 0..1 (default 0). */
  mist: number;
  /** Base altitude for ground mist (default 0). */
  mistBaseY?: number;
  /** Exponential vertical falloff for ground mist (default 0.12). */
  mistFalloff?: number;
  /** Wet puddle / SSR-Lite reflection wetness 0..1 (default 0). */
  wetness: number;
  /** Ground Y altitude for wet puddles and rain splash ripples (default 0). */
  groundY?: number;
}

export interface FocusCutoutState {
  /** World-space center of the focus character/object to keep visible. */
  pos: Vec3;
  /** World-space capsule horizontal radius (default 1.6). */
  radius?: number;
  /** World-space capsule vertical half-height (default 2.2). */
  halfHeight?: number;
  /** Minimum kept pixel ratio in inner core (0..1, default 0.25). */
  innerKeep?: number;
  /** Cutout mode: "bayer" (order-independent art-pixel dither, default) or "smooth". */
  mode?: "bayer" | "smooth";
  /** Optional entity ID to exclude from being cut out (e.g. player entity). */
  excludeEntityId?: string;
}

export interface DitherLightingState {
  mode: "none" | "bayer2" | "bayer4" | "noise";
  /** Quantization steps for light pools (2..16, default 6). */
  steps?: number;
  /** Blend factor between smooth and quantized (0..1, default 0.85). */
  melt?: number;
  /** Apply ordered dither on entities too (default false = ground/pools only). */
  applyToEntities?: boolean;
}

export interface BlinkRule {
  period: number;
  phase?: number;
  dutyCycle?: number;
  offDim?: number;
}

export interface FoliageTuft {
  pos: Vec3;
  scale?: number;
  yaw?: number;
  /** Signed sway amplitude: negative = walk-through trodden grass/reeds, positive = tall swaying shrub/banner. */
  sway: number;
  tint?: RGB;
  phase?: number;
}

export interface FoliageFieldDef {
  id: string;
  assetId: string;
  tufts: FoliageTuft[];
  /** Add 2 crossed vertical AA fins for 6-DOF low-pitch cameras (default false). */
  crossedFins?: boolean;
  /** Cast animated foliage silhouettes into directional shadow map (default true). */
  castShadow?: boolean;
  /** Increment to trigger GPU STATIC_DRAW VBO re-upload. */
  revision?: number;
}

export type BillboardShape = "atlas" | "orb" | "spark" | "slash" | "leaf" | "smoke";

export interface BillboardInstance {
  pos: Vec3;
  scale: number;
  /** Rotation in radians in screen plane (default 0). */
  spin?: number;
  /** Camera-facing depth bias in world units to avoid Z-clipping chest sparks (default 0.35). */
  depthBias?: number;
  /** Solid (Pass 1.5 depth-write + JFA outline + shadows) vs FX (Pass 2.5 blended/additive). */
  solid?: boolean;
  additive?: boolean;
  glow?: number;
  upright?: boolean;
  outline?: boolean;
  lit?: boolean;
  color?: RGB;
  alpha?: number;
  hitFlash?: number;
  shape?: BillboardShape;
  /** Optional UV rect [u0, v0, uW, vH] in [0..1] when shape === "atlas". */
  uvRect?: [number, number, number, number];
}

export interface ShadowMapOptions {
  enabled: boolean;
  /** Half-extent of shadow ortho frustum around camera target in world units (default 42). */
  extent?: number;
  /** Shadow darkness 0..1 (default 0.55). */
  strength?: number;
  /** Normal-offset bias multiplier (default 1.5). */
  bias?: number;
}

export function createDefaultWind(): WindState {
  return {
    dir: [0.85, 0.52],
    strength: 0.0,
    gustLen: 28,
    gustSpeed: 10,
    flutterFreq: 5.3,
  };
}

export function createDefaultWeather(): WeatherState {
  return {
    rain: 0,
    mist: 0,
    mistBaseY: 0,
    mistFalloff: 0.12,
    wetness: 0,
    groundY: 0,
  };
}

function normalizeWindDir(dir: Vec2): [number, number] {
  const x = dir[0];
  const z = dir[1];
  const len = Math.hypot(x, z);
  if (len > 1e-5) return [x / len, z / len];
  return [1.0, 0.0];
}

/**
 * Dual bowed non-harmonic traveling wind gust + high-frequency micro-flutter.
 * 1:1 CPU twin of `sampleWindGust` in `WIND_EVAL_GLSL`.
 */
export function sampleWindGust(x: number, z: number, time: number, wind: WindState): number {
  const [dx, dz] = normalizeWindDir(wind.dir);
  const gustLen = Math.max(wind.gustLen, 1.0);
  const gustSpeed = wind.gustSpeed;
  const flutterFreq = wind.flutterFreq ?? 5.3;
  const along = x * dx + z * dz;
  const across = -x * dz + z * dx;
  const u = (along - time * gustSpeed) / gustLen;
  const v = across / gustLen;
  const gust =
    0.5 +
    0.3 * Math.sin(TWO_PI * (u + 0.12 * Math.sin(3.7 * v))) +
    0.2 * Math.sin(TWO_PI * (2.3 * u + 0.6 * v) + 1.7);
  const flutter = 0.1 * Math.sin(time * flutterFreq + (x * 0.37 + z * 0.61));
  return clamp(gust + flutter, 0.0, 1.35) * wind.strength;
}

/**
 * Evaluates combined traveling ambient wind and up to 16 radial/downwash pushers at `worldPos`.
 * Returns `[leanX, leanZ, press, tread]` matching `evalWindAndPushers(worldPos)` in `WIND_EVAL_GLSL` 1:1.
 */
export function sampleWindAndPushers(
  worldPos: Vec3,
  time: number,
  wind: WindState,
  pushers?: readonly WindPusher[],
  out: [number, number, number, number] = [0, 0, 0, 0],
): [number, number, number, number] {
  const [dx, dz] = normalizeWindDir(wind.dir);
  const g = sampleWindGust(worldPos[0], worldPos[2], time, wind);
  let leanX = dx * g;
  let leanZ = dz * g;
  let press = 0.0;
  let tread = 0.0;

  if (pushers && pushers.length > 0) {
    const count = Math.min(pushers.length, MAX_WIND_PUSHERS);
    for (let i = 0; i < count; i++) {
      const p = pushers[i];
      const rad = p.radius;
      const str = p.strength;
      if (rad <= 1e-4 || str <= 1e-4) continue;
      const rx = worldPos[0] - p.pos[0];
      const rz = worldPos[2] - p.pos[2];
      const distSq = rx * rx + rz * rz;
      if (distSq >= rad * rad) continue;
      const vSpan = p.verticalSpan !== undefined && p.verticalSpan > 1e-4 ? p.verticalSpan : 6.0;
      const dy = Math.abs(worldPos[1] - p.pos[1]);
      if (dy >= vSpan) continue;
      const vT = clamp(1.0 - dy / vSpan, 0.0, 1.0);
      const vFade = vT * vT * (3.0 - 2.0 * vT);
      const dist = Math.sqrt(distSq);
      const q = 1.0 - dist / rad;
      const weight = q * q * vFade * str;
      const coreR = Math.max(rad * 0.15, 1e-4);
      const rT = clamp(dist / coreR, 0.0, 1.0);
      const radialScale = rT * rT * (3.0 - 2.0 * rT);
      const pushX = dist > 1e-4 ? rx / dist : dx;
      const pushZ = dist > 1e-4 ? rz / dist : dz;
      leanX += pushX * (radialScale * weight);
      leanZ += pushZ * (radialScale * weight);
      press += weight;

      const treadCut = p.treadCutHeight ?? 0.35;
      if (treadCut > 1e-4) {
        const treadSpan = Math.min(vSpan, 2.5);
        const tv = clamp(1.0 - dy / Math.max(treadSpan, 1e-4), 0.0, 1.0);
        const treadVFade = tv * tv * (3.0 - 2.0 * tv);
        const treadRad = clamp(q * 1.35, 0.0, 1.0);
        const treadAmt = treadRad * treadRad * treadVFade * clamp(str, 0.0, 1.5) * treadCut;
        if (treadAmt > tread) tread = treadAmt;
      }
    }
  }

  out[0] = leanX;
  out[1] = leanZ;
  out[2] = clamp(press, 0.0, 1.0);
  out[3] = tread;
  return out;
}

/**
 * Packs `WindState`, time, and up to 16 `WindPusher`s into pre-allocated GPU uniform buffers
 * matching `WIND_EVAL_GLSL` (`uWindDirStrTime`, `uWindGustParams`, `uPushersPos[16]`, `uPushersMeta[16]`).
 * Returns the active pusher count (`0..16`).
 */
export function packWindUniforms(
  wind: WindState | undefined,
  time: number,
  pushers: readonly WindPusher[] | undefined,
  outDirStrTime: Float32Array,
  outGustParams: Float32Array,
  outPushersPos: Float32Array,
  outPushersMeta: Float32Array,
): number {
  const w = wind ?? createDefaultWind();
  const [dx, dz] = normalizeWindDir(w.dir);
  const count = pushers ? Math.min(pushers.length, MAX_WIND_PUSHERS) : 0;

  outDirStrTime[0] = dx;
  outDirStrTime[1] = dz;
  outDirStrTime[2] = w.strength;
  outDirStrTime[3] = time;

  outGustParams[0] = Math.max(w.gustLen, 1.0);
  outGustParams[1] = w.gustSpeed;
  outGustParams[2] = w.flutterFreq ?? 5.3;
  outGustParams[3] = count;

  if (count > 0 && pushers) {
    for (let i = 0; i < count; i++) {
      const p = pushers[i];
      const b = i * 4;
      outPushersPos[b + 0] = p.pos[0];
      outPushersPos[b + 1] = p.pos[1];
      outPushersPos[b + 2] = p.pos[2];
      outPushersPos[b + 3] = Math.max(0.0, p.radius);

      outPushersMeta[b + 0] = Math.max(0.0, p.strength);
      outPushersMeta[b + 1] = p.verticalSpan !== undefined && p.verticalSpan > 1e-4 ? p.verticalSpan : 6.0;
      outPushersMeta[b + 2] = Math.max(0.0, p.treadCutHeight ?? 0.35);
      outPushersMeta[b + 3] = 0.0;
    }
  }
  for (let i = count; i < MAX_WIND_PUSHERS; i++) {
    const b = i * 4;
    outPushersPos[b + 3] = 0.0;
    outPushersMeta[b + 0] = 0.0;
    outPushersMeta[b + 2] = 0.0;
  }
  return count;
}

/**
 * Shared GLSL ES 3.00 snippet for GPU foliage, entities, and weather shaders.
 * Declares `uWindDirStrTime`, `uWindGustParams`, `uPushersPos[16]`, `uPushersMeta[16]`,
 * `sampleWindGust(vec2 xz)`, and `vec4 evalWindAndPushers(vec3 worldPos)` (1:1 GPU twin of CPU).
 *
 * Uniform packing:
 * - `uWindDirStrTime` : `vec4(dirX, dirZ, strength, timeSec)`
 * - `uWindGustParams` : `vec4(gustLen, gustSpeed, flutterFreq, pusherCount)` (pass `-1.0` in `.w` to scan all 16 slots by radius)
 * - `uPushersPos[16]` : `vec4(posX, posY, posZ, radius)`
 * - `uPushersMeta[16]`: `vec4(strength, verticalSpan, treadCutHeight, 0.0)`
 */
export const WIND_EVAL_GLSL = `
uniform vec4 uWindDirStrTime;
uniform vec4 uWindGustParams;
uniform vec4 uPushersPos[16];
uniform vec4 uPushersMeta[16];

float sampleWindGust(vec2 xz) {
  vec2 wDir = uWindDirStrTime.xy;
  float wLen = length(wDir);
  wDir = wLen > 1e-5 ? (wDir / wLen) : vec2(1.0, 0.0);
  float gustLen = max(uWindGustParams.x, 1.0);
  float gustSpeed = uWindGustParams.y;
  float flutterFreq = uWindGustParams.z;
  float t = uWindDirStrTime.w;
  float along = xz.x * wDir.x + xz.y * wDir.y;
  float across = -xz.x * wDir.y + xz.y * wDir.x;
  float u = (along - t * gustSpeed) / gustLen;
  float v = across / gustLen;
  float gust = 0.5
    + 0.3 * sin(6.2831853 * (u + 0.12 * sin(3.7 * v)))
    + 0.2 * sin(6.2831853 * (2.3 * u + 0.6 * v) + 1.7);
  float flutter = 0.1 * sin(t * flutterFreq + (xz.x * 0.37 + xz.y * 0.61));
  return clamp(gust + flutter, 0.0, 1.35) * uWindDirStrTime.z;
}

vec4 evalWindAndPushers(vec3 worldPos) {
  vec2 wDir = uWindDirStrTime.xy;
  float wLen = length(wDir);
  wDir = wLen > 1e-5 ? (wDir / wLen) : vec2(1.0, 0.0);
  float g = sampleWindGust(worldPos.xz);
  vec2 lean = wDir * g;
  float press = 0.0;
  float tread = 0.0;
  int pCount = uWindGustParams.w < -0.5 ? 16 : int(uWindGustParams.w + 0.5);

  for (int i = 0; i < 16; i++) {
    if (i >= pCount) break;
    vec4 pPos = uPushersPos[i];
    vec4 pMeta = uPushersMeta[i];
    float rad = pPos.w;
    float str = pMeta.x;
    if (rad <= 1e-4 || str <= 1e-4) continue;
    vec2 rel = worldPos.xz - pPos.xz;
    float distSq = dot(rel, rel);
    if (distSq >= rad * rad) continue;
    float vSpan = pMeta.y > 1e-4 ? pMeta.y : 6.0;
    float dy = abs(worldPos.y - pPos.y);
    if (dy >= vSpan) continue;
    float vT = clamp(1.0 - dy / vSpan, 0.0, 1.0);
    float vFade = vT * vT * (3.0 - 2.0 * vT);
    float dist = sqrt(distSq);
    float q = 1.0 - dist / rad;
    float weight = q * q * vFade * str;
    float coreR = max(rad * 0.15, 1e-4);
    float rT = clamp(dist / coreR, 0.0, 1.0);
    float radialScale = rT * rT * (3.0 - 2.0 * rT);
    vec2 pushDir = dist > 1e-4 ? (rel / dist) : wDir;
    lean += pushDir * (radialScale * weight);
    press += weight;
    float treadCut = pMeta.z;
    if (treadCut > 1e-4) {
      float treadSpan = min(vSpan, 2.5);
      float tv = clamp(1.0 - dy / max(treadSpan, 1e-4), 0.0, 1.0);
      float treadVFade = tv * tv * (3.0 - 2.0 * tv);
      float treadRad = clamp(q * 1.35, 0.0, 1.0);
      float treadAmt = treadRad * treadRad * treadVFade * clamp(str, 0.0, 1.5) * treadCut;
      tread = max(tread, treadAmt);
    }
  }
  return vec4(lean.x, lean.y, clamp(press, 0.0, 1.0), tread);
}
`;
