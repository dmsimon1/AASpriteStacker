/**
 * Zero-dependency WebGL2 ES 3.00 GPU-Instanced Foliage Pass (`GpuFoliagePass`).
 * Renders 20,000+ wind-swaying, tread-interactive stacked voxel tufts in 1 instanced draw call
 * per field with 0 B/frame CPU uploads, hardware Early-Z top-to-bottom slice ordering,
 * optional crossed vertical AA fins, directional shadow casting/receiving, and tiled point lights.
 */

import {
  SHADOW_MAP_SAMPLE_GLSL,
  TILED_LIGHTS_GLSL,
  type GpuLightTileGrid,
  type GpuShadowMap,
} from "./gpu-lighting.js";
import { clamp } from "./math.js";
import type { FoliageFieldDef, FoliageTuft, RGB, Vec3, VolumeAsset, WindPusher, WindState } from "./types.js";
import { MAX_WIND_PUSHERS, WIND_EVAL_GLSL, packWindUniforms } from "./wind.js";

const TUFT_FLOATS = 8; // 32 bytes/tuft: vec4(x, y, z, scale) + vec4(yaw, signedSway, tint21, phase)
const TUFT_STRIDE = TUFT_FLOATS * 4;
const DEFAULT_TREAD_CUT_HEIGHT = 0.35;

export interface FoliageAssetBinding {
  asset: VolumeAsset;
  albedoTex: WebGLTexture;
}

export interface FoliageRenderContext {
  viewProj: Float32Array;
  camPos: Vec3;
  sunDir: Vec3;
  time: number;
  timeOfDay: number;
  fogDensity: number;
  /** Style int matching AASpriteRenderer (0=arcade-8bit, 1=hd-2d, 2=smooth-toy, 3=retro-raw, 4=miniature-daylight). */
  style: number;
  /** Shade style int (0=toon-aa, 1=pbr-lite, 2=unlit). */
  shadeStyle: number;
  wind?: WindState;
  pushers?: readonly WindPusher[];
  shadowMap?: GpuShadowMap | null;
  shadowEnabled?: boolean;
  shadowStrength?: number;
  shadowBias?: number;
  lightGrid?: GpuLightTileGrid | null;
  treadCutHeight?: number;
  resolution?: [number, number];
  splitX?: number;
  leftLegacy?: boolean;
  rightLegacy?: boolean;
  resolveAsset: (assetId: string) => FoliageAssetBinding | null;
}

export interface FoliageShadowContext {
  lightViewProj: Float32Array;
  time: number;
  wind?: WindState;
  pushers?: readonly WindPusher[];
  treadCutHeight?: number;
  resolveAsset: (assetId: string) => FoliageAssetBinding | null;
}

interface CompiledFoliageProg {
  program: WebGLProgram;
  u: Record<string, WebGLUniformLocation | null>;
}

interface SharedSliceMesh {
  vbo: WebGLBuffer;
  ebo: WebGLBuffer;
  indexCount: number;
  bytes: number;
}

interface FieldGpuCache {
  vao: WebGLVertexArrayObject;
  vbo: WebGLBuffer;
  count: number;
  revision: number;
  meshKey: string;
  bytes: number;
}

function packTint21(tint?: RGB): number {
  if (!tint) return 2097151; // 127 | (127 << 7) | (127 << 14) -> exact white (1, 1, 1)
  const r7 = Math.round((clamp(tint[0], 0, 255) * 127) / 255);
  const g7 = Math.round((clamp(tint[1], 0, 255) * 127) / 255);
  const b7 = Math.round((clamp(tint[2], 0, 255) * 127) / 255);
  return r7 | (g7 << 7) | (b7 << 14);
}

function defaultTuftPhase(x: number, z: number): number {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return (s - Math.floor(s)) * Math.PI * 2;
}

/**
 * Build static per-slice quad vertices & indices for slice count `H`.
 * Horizontal slices are ordered top-to-bottom (`H - 1 .. 0`) for hardware Early-Z rejection.
 * When `crossedFins` is true, appends 2 diagonal vertical AA fins (`sliceIdx = -1, -2`).
 * Each vertex packs `aSliceLocal = vec4(u01, v01, sliceIdx, sliceNormZ)`.
 */
export function buildFoliageSliceMeshData(
  sliceCount: number,
  crossedFins: boolean,
): { verts: Float32Array; indices: Uint16Array } {
  const H = Math.max(1, Math.floor(sliceCount));
  const quadCount = H + (crossedFins ? 2 : 0);
  const verts = new Float32Array(quadCount * 4 * 4);
  const indices = new Uint16Array(quadCount * 6);
  const denom = Math.max(H - 1, 1);

  let vOff = 0;
  let iOff = 0;
  let baseVert = 0;

  // Horizontal slices ordered strictly top-to-bottom (H - 1 down to 0) for Early-Z
  for (let z = H - 1; z >= 0; z--) {
    const normZ = H > 1 ? z / denom : 1.0;
    // 4 quad corners in asset XY [0..1] x [0..1]
    verts[vOff++] = 0; verts[vOff++] = 0; verts[vOff++] = z; verts[vOff++] = normZ;
    verts[vOff++] = 1; verts[vOff++] = 0; verts[vOff++] = z; verts[vOff++] = normZ;
    verts[vOff++] = 1; verts[vOff++] = 1; verts[vOff++] = z; verts[vOff++] = normZ;
    verts[vOff++] = 0; verts[vOff++] = 1; verts[vOff++] = z; verts[vOff++] = normZ;

    indices[iOff++] = baseVert + 0;
    indices[iOff++] = baseVert + 1;
    indices[iOff++] = baseVert + 2;
    indices[iOff++] = baseVert + 0;
    indices[iOff++] = baseVert + 2;
    indices[iOff++] = baseVert + 3;
    baseVert += 4;
  }

  if (crossedFins) {
    // Fin 1: diagonal (0, 0) -> (1, 1), vertical sliceNormZ in [0..1], sliceIdx = -1
    verts[vOff++] = 0; verts[vOff++] = 0; verts[vOff++] = -1; verts[vOff++] = 0;
    verts[vOff++] = 1; verts[vOff++] = 1; verts[vOff++] = -1; verts[vOff++] = 0;
    verts[vOff++] = 1; verts[vOff++] = 1; verts[vOff++] = -1; verts[vOff++] = 1;
    verts[vOff++] = 0; verts[vOff++] = 0; verts[vOff++] = -1; verts[vOff++] = 1;
    indices[iOff++] = baseVert + 0;
    indices[iOff++] = baseVert + 1;
    indices[iOff++] = baseVert + 2;
    indices[iOff++] = baseVert + 0;
    indices[iOff++] = baseVert + 2;
    indices[iOff++] = baseVert + 3;
    baseVert += 4;

    // Fin 2: perpendicular diagonal (0, 1) -> (1, 0), vertical sliceNormZ in [0..1], sliceIdx = -2
    verts[vOff++] = 0; verts[vOff++] = 1; verts[vOff++] = -2; verts[vOff++] = 0;
    verts[vOff++] = 1; verts[vOff++] = 0; verts[vOff++] = -2; verts[vOff++] = 0;
    verts[vOff++] = 1; verts[vOff++] = 0; verts[vOff++] = -2; verts[vOff++] = 1;
    verts[vOff++] = 0; verts[vOff++] = 1; verts[vOff++] = -2; verts[vOff++] = 1;
    indices[iOff++] = baseVert + 0;
    indices[iOff++] = baseVert + 1;
    indices[iOff++] = baseVert + 2;
    indices[iOff++] = baseVert + 0;
    indices[iOff++] = baseVert + 2;
    indices[iOff++] = baseVert + 3;
  }

  return { verts, indices };
}

/**
 * Pack tuft instances into the 32-byte/tuft static VBO format (`8 floats/tuft`).
 * Pure headless helper usable in Node tests without WebGL.
 */
export function packFoliageTufts(
  tufts: readonly FoliageTuft[],
  out: Float32Array = new Float32Array(tufts.length * TUFT_FLOATS),
): Float32Array {
  for (let i = 0; i < tufts.length; i++) {
    const t = tufts[i];
    const b = i * TUFT_FLOATS;
    out[b + 0] = t.pos[0];
    out[b + 1] = t.pos[1];
    out[b + 2] = t.pos[2];
    out[b + 3] = t.scale ?? 1.0;
    out[b + 4] = t.yaw ?? 0.0;
    out[b + 5] = t.sway;
    out[b + 6] = packTint21(t.tint);
    out[b + 7] = t.phase ?? defaultTuftPhase(t.pos[0], t.pos[2]);
  }
  return out;
}

const FOLIAGE_DEFORM_GLSL = `
layout(location = 0) in vec4 aSliceLocal;    // (u01, v01, sliceIdx, sliceNormZ)
layout(location = 1) in vec4 aWorldPosScale; // (x, y, z, scale)
layout(location = 2) in vec4 aRotSwayTint;   // (yawRad, signedSwayAmp, packedTint21, phase)

uniform mat4 uViewProj;
uniform vec3 uVolSize;
uniform vec3 uPivot;
uniform float uVoxelScale;
uniform float uTreadCutHeight;
uniform vec3 uAtlasOrigin;
uniform vec3 uAtlasSize;
uniform float uAoInAlpha;

${WIND_EVAL_GLSL}
`;

export const FOLIAGE_VS = `#version 300 es
precision highp float;

${FOLIAGE_DEFORM_GLSL}

out vec3 vTexUv;
out vec3 vWorldPos;
out vec3 vNormal;
out vec3 vTintLin;
out vec4 vMeta; // x = heightFrac, y = treadShade, z = isFin, w = aoInAlpha

vec3 srgbToLin(vec3 c) {
  return mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, lessThanEqual(c, vec3(0.04045)));
}

void main() {
  vec3 basePos = aWorldPosScale.xyz;
  float instScale = max(aWorldPosScale.w, 1e-4);
  float yaw = aRotSwayTint.x;
  float signedSway = aRotSwayTint.y;
  float swayAmp = abs(signedSway);
  bool isTreadGrass = signedSway < 0.0;
  float phase = aRotSwayTint.w;

  vec4 wp = evalWindAndPushers(basePos);
  float flutter = 0.08 * uWindDirStrTime.z * sin(uWindDirStrTime.w * uWindGustParams.z + phase);
  vec2 lean = wp.xy + uWindDirStrTime.xy * flutter;

  bool isFin = aSliceLocal.z < -0.5;
  float sliceNormZ = aSliceLocal.w;
  float voxelUnit = uVoxelScale * instScale;
  float totalWorldH = max(uVolSize.z * voxelUnit, 1e-4);
  float cutH = max(uTreadCutHeight, 0.05);
  float treadFactor = clamp(wp.w / cutH, 0.0, 1.5);

  float sliceVoxZ = isFin ? (sliceNormZ * uVolSize.z) : (aSliceLocal.z + 0.5);
  float sliceWorldH = sliceVoxZ * voxelUnit;

  // Tread culling for walk-through grass: cull upper slices in VS -> 0 fragments!
  if (isTreadGrass) {
    if (!isFin && sliceWorldH * treadFactor > cutH) {
      gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
      return;
    }
    if (isFin && treadFactor > 0.01) {
      float maxFinH = cutH / treadFactor;
      if (maxFinH < voxelUnit * 0.5) {
        gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
        return;
      }
      if (sliceWorldH > maxFinH) {
        sliceWorldH = maxFinH;
        sliceVoxZ = clamp(sliceWorldH / max(voxelUnit, 1e-5), 0.0, uVolSize.z);
        sliceNormZ = clamp(sliceVoxZ / max(uVolSize.z, 1.0), 0.0, 1.0);
      }
    }
  }

  float lx = (aSliceLocal.x * uVolSize.x - uPivot.x) * voxelUnit;
  float lz = -(aSliceLocal.y * uVolSize.y - uPivot.y) * voxelUnit;
  float ly = (sliceVoxZ - uPivot.z) * voxelUnit;

  float cy = cos(yaw);
  float sy = sin(yaw);
  float rx = cy * lx + sy * lz;
  float rz = -sy * lx + cy * lz;

  // 3D arc-conserving parabolic bend in world XZ + vertical dip
  float hFrac = clamp(sliceNormZ, 0.0, 1.0);
  float bendQuad = hFrac * hFrac;
  vec2 dispXZ = lean * (swayAmp * totalWorldH * bendQuad);
  float maxDisp = max(sliceWorldH, 0.05) * 0.88;
  float dLen = length(dispXZ);
  if (dLen > maxDisp && dLen > 1e-5) {
    dispXZ *= maxDisp / dLen;
    dLen = maxDisp;
  }
  float L = max(sliceWorldH, 1e-4);
  float arcDip = L - sqrt(max(L * L - dLen * dLen, 0.0));
  float pressDip = wp.z * max(ly, 0.0) * 0.25;
  float totalDip = min(arcDip + pressDip, max(ly, 0.0) * 0.85);

  vec3 worldPos = basePos + vec3(rx + dispXZ.x, ly - totalDip, rz + dispXZ.y);
  gl_Position = uViewProj * vec4(worldPos, 1.0);

  vec3 atlasVox = uAtlasOrigin + vec3(
    aSliceLocal.x * uVolSize.x,
    aSliceLocal.y * uVolSize.y,
    clamp(sliceVoxZ, 0.5, max(uVolSize.z - 0.5, 0.5))
  );
  vTexUv = atlasVox / max(uAtlasSize, vec3(1.0));
  vWorldPos = worldPos;

  if (isFin) {
    // Diagonal fin perpendicular normal rotated into world space
    vec2 fnLoc = aSliceLocal.z > -1.5 ? vec2(0.70710678, 0.70710678) : vec2(-0.70710678, 0.70710678);
    vec3 fnW = vec3(cy * fnLoc.x + sy * fnLoc.y, 0.35, -sy * fnLoc.x + cy * fnLoc.y);
    vNormal = normalize(fnW);
  } else {
    vec2 crownFlare = vec2(rx, rz) * 0.45 + dispXZ * 0.65;
    vNormal = normalize(vec3(crownFlare.x, max(totalWorldH * 0.65, 0.25), crownFlare.y));
  }

  int tintPacked = int(aRotSwayTint.z + 0.5);
  vec3 tintSrgb = vec3(
    float(tintPacked & 127),
    float((tintPacked >> 7) & 127),
    float((tintPacked >> 14) & 127)
  ) / 127.0;
  vTintLin = srgbToLin(tintSrgb);
  vMeta = vec4(hFrac, isTreadGrass ? clamp(treadFactor, 0.0, 1.0) : 0.0, isFin ? 1.0 : 0.0, uAoInAlpha);
}`;

export const FOLIAGE_FS = `#version 300 es
precision highp float;
precision highp sampler3D;

uniform sampler3D uAlbedoTex;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform float uTimeOfDay;
uniform float uFogDensity;
uniform int uStyle;
uniform int uShadeStyle;
uniform vec2 uResolution;
uniform float uSplitX;
uniform int uLeftLegacy;
uniform int uRightLegacy;

${SHADOW_MAP_SAMPLE_GLSL}
${TILED_LIGHTS_GLSL}

in vec3 vTexUv;
in vec3 vWorldPos;
in vec3 vNormal;
in vec3 vTintLin;
in vec4 vMeta;

layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outAux;

const float TREAD_SHADE = 0.55;

vec3 srgbToLin(vec3 c) {
  return mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, lessThanEqual(c, vec3(0.04045)));
}

vec3 linToSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, c * 12.92, lessThanEqual(c, vec3(0.0031308)));
}

void main() {
  bool isLegacy = (uSplitX >= 0.0 && (gl_FragCoord.x / max(uResolution.x, 1.0)) < uSplitX)
    ? (uLeftLegacy == 1)
    : (uRightLegacy == 1);
  vec3 sampleUv = vTexUv;
  if (isLegacy) {
    vec3 texDim = vec3(textureSize(uAlbedoTex, 0));
    sampleUv = (floor(vTexUv * texDim) + 0.5) / max(texDim, vec3(1.0));
  }
  vec4 tex = textureLod(uAlbedoTex, sampleUv, 0.0);
  float rawA = tex.a;
  float aaAlpha;
  if (isLegacy) {
    if (rawA < 0.5) discard;
    aaAlpha = 1.0;
  } else {
    // Derivative-based analytical edge AA + Early-Z cutout discard (no gl_FragDepth write!)
    float fw = max(fwidth(rawA), 0.001);
    aaAlpha = smoothstep(0.5 - fw * 0.75, 0.5 + fw * 0.75, rawA);
    if (aaAlpha < 0.45) discard;
  }

  vec3 baseLin = srgbToLin(clamp(tex.rgb, 0.0, 1.0)) * vTintLin;
  // Apply 55% TREAD_SHADE to trodden walk-through grass
  baseLin *= mix(1.0, TREAD_SHADE, vMeta.y);

  vec3 worldN = normalize(vNormal);
  if (vMeta.z > 0.5 && !gl_FrontFacing) {
    worldN = -worldN;
  }

  float rootAo = mix(0.66, 1.0, vMeta.x);
  float ao = vMeta.w > 0.5 ? rootAo * clamp((rawA - 0.5) * 2.0, 0.35, 1.0) : rootAo;

  vec3 shadedLin = baseLin;
  float sunsetW = max(0.0, 1.0 - abs(uTimeOfDay - 0.5) * 2.4);
  float nightW = max(0.0, (uTimeOfDay - 0.48) / 0.52);
  bool arcade = (uStyle == 0 || uStyle == 3);
  bool miniDay = (uStyle == 4);

  if (uShadeStyle != 2) {
    vec3 shMul = miniDay
      ? mix(mix(vec3(0.74, 0.77, 0.83), vec3(0.62, 0.58, 0.72), sunsetW), vec3(0.24, 0.28, 0.42), nightW)
      : arcade
        ? mix(mix(vec3(0.50, 0.60, 0.84), vec3(0.44, 0.40, 0.68), sunsetW), vec3(0.18, 0.24, 0.44), nightW)
        : mix(mix(vec3(0.62, 0.69, 0.84), vec3(0.52, 0.48, 0.70), sunsetW), vec3(0.20, 0.25, 0.42), nightW);
    vec3 midMul = miniDay
      ? mix(mix(vec3(0.95, 0.95, 0.94), vec3(1.00, 0.88, 0.80), sunsetW), vec3(0.40, 0.46, 0.62), nightW)
      : mix(mix(vec3(0.98, 0.98, 1.02), vec3(1.02, 0.86, 0.78), sunsetW), vec3(0.36, 0.44, 0.64), nightW);
    vec3 litMul = miniDay
      ? mix(mix(vec3(1.08, 1.06, 1.01), vec3(1.18, 1.00, 0.82), sunsetW), vec3(0.56, 0.64, 0.84), nightW)
      : arcade
        ? mix(mix(vec3(1.18, 1.13, 1.02), vec3(1.32, 1.04, 0.78), sunsetW), vec3(0.60, 0.70, 0.94), nightW)
        : mix(mix(vec3(1.13, 1.10, 1.02), vec3(1.26, 1.02, 0.80), sunsetW), vec3(0.56, 0.66, 0.88), nightW);

    float sunVis = sampleShadowPcf(vWorldPos, worldN);
    float ndotl = dot(worldN, uSunDir);
    float litVal = mix(min(ndotl, -0.28), ndotl, sunVis);

    vec3 tint;
    if (miniDay) {
      tint = mix(shMul, litMul, smoothstep(-0.62, 0.88, litVal));
    } else if (uShadeStyle == 0) {
      float bw = arcade ? 0.08 : 0.18;
      float tSh = smoothstep(-0.12 - bw, -0.12 + bw, litVal);
      float tLit = smoothstep(0.34 - bw, 0.34 + bw, litVal);
      tint = mix(mix(shMul, midMul, tSh), litMul, tLit);
    } else {
      tint = mix(shMul, litMul, smoothstep(-0.72, 0.95, litVal));
    }

    float hemi = worldN.y * 0.5 + 0.5;
    vec3 skyBounce = miniDay
      ? mix(vec3(1.02, 0.99, 0.94), vec3(0.98, 1.00, 1.03), hemi)
      : mix(vec3(1.03, 0.96, 0.88), vec3(0.96, 1.01, 1.06), hemi);
    tint *= mix(vec3(1.0), skyBounce, miniDay ? 0.25 : 0.35);

    // Subtle sunlit leaf translucency at tips
    float tipTrans = vMeta.x * max(0.0, sunVis) * (1.0 - nightW * 0.75) * 0.10;
    shadedLin = baseLin * (srgbToLin(clamp(tint, 0.0, 2.2)) + vec3(0.18, 0.22, 0.06) * tipTrans) * ao;

    vec3 viewDirW = normalize(uCamPos - vWorldPos);
    shadedLin += evalTiledLights(vWorldPos, worldN, viewDirW, 0.78, 0.0, baseLin) * mix(0.65, 1.0, ao);
  }

  vec3 dayHor = miniDay ? vec3(0.89, 0.89, 0.88) : (arcade ? vec3(0.66, 0.86, 0.99) : vec3(0.76, 0.89, 0.98));
  vec3 horCol = mix(mix(dayHor, vec3(0.99, 0.56, 0.34), sunsetW), vec3(0.08, 0.13, 0.26), nightW);
  float worldDist = length(vWorldPos - uCamPos);
  float fogStart = arcade || miniDay ? 115.0 : 45.0;
  float fogT = uFogDensity <= 0.001
    ? 0.0
    : clamp(1.0 - exp(-pow(max(0.0, worldDist - fogStart) * (arcade ? 0.0040 : 0.0046) * uFogDensity, 1.6)), 0.0, 0.92);

  vec3 finalSrgb = mix(linToSrgb(shadedLin), horCol, fogT);
  // Subtle analytical edge softening at cutout boundary without corrupting MRT outAux object IDs
  finalSrgb *= mix(0.88, 1.0, aaAlpha);
  outColor = vec4(finalSrgb, 1.0);
  outAux = vec4(0.0, 0.0, isLegacy ? 1.0 : 0.0, 1.0);
}`;

export const FOLIAGE_SHADOW_VS = `#version 300 es
precision highp float;

${FOLIAGE_DEFORM_GLSL}

out vec3 vTexUv;

void main() {
  vec3 basePos = aWorldPosScale.xyz;
  float instScale = max(aWorldPosScale.w, 1e-4);
  float yaw = aRotSwayTint.x;
  float signedSway = aRotSwayTint.y;
  float swayAmp = abs(signedSway);
  bool isTreadGrass = signedSway < 0.0;
  float phase = aRotSwayTint.w;

  vec4 wp = evalWindAndPushers(basePos);
  float flutter = 0.08 * uWindDirStrTime.z * sin(uWindDirStrTime.w * uWindGustParams.z + phase);
  vec2 lean = wp.xy + uWindDirStrTime.xy * flutter;

  bool isFin = aSliceLocal.z < -0.5;
  float sliceNormZ = aSliceLocal.w;
  float voxelUnit = uVoxelScale * instScale;
  float totalWorldH = max(uVolSize.z * voxelUnit, 1e-4);
  float cutH = max(uTreadCutHeight, 0.05);
  float treadFactor = clamp(wp.w / cutH, 0.0, 1.5);

  float sliceVoxZ = isFin ? (sliceNormZ * uVolSize.z) : (aSliceLocal.z + 0.5);
  float sliceWorldH = sliceVoxZ * voxelUnit;

  if (isTreadGrass) {
    if (!isFin && sliceWorldH * treadFactor > cutH) {
      gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
      return;
    }
    if (isFin && treadFactor > 0.01) {
      float maxFinH = cutH / treadFactor;
      if (maxFinH < voxelUnit * 0.5) {
        gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
        return;
      }
      if (sliceWorldH > maxFinH) {
        sliceWorldH = maxFinH;
        sliceVoxZ = clamp(sliceWorldH / max(voxelUnit, 1e-5), 0.0, uVolSize.z);
        sliceNormZ = clamp(sliceVoxZ / max(uVolSize.z, 1.0), 0.0, 1.0);
      }
    }
  }

  float lx = (aSliceLocal.x * uVolSize.x - uPivot.x) * voxelUnit;
  float lz = -(aSliceLocal.y * uVolSize.y - uPivot.y) * voxelUnit;
  float ly = (sliceVoxZ - uPivot.z) * voxelUnit;

  float cy = cos(yaw);
  float sy = sin(yaw);
  float rx = cy * lx + sy * lz;
  float rz = -sy * lx + cy * lz;

  float hFrac = clamp(sliceNormZ, 0.0, 1.0);
  float bendQuad = hFrac * hFrac;
  vec2 dispXZ = lean * (swayAmp * totalWorldH * bendQuad);
  float maxDisp = max(sliceWorldH, 0.05) * 0.88;
  float dLen = length(dispXZ);
  if (dLen > maxDisp && dLen > 1e-5) {
    dispXZ *= maxDisp / dLen;
    dLen = maxDisp;
  }
  float L = max(sliceWorldH, 1e-4);
  float arcDip = L - sqrt(max(L * L - dLen * dLen, 0.0));
  float pressDip = wp.z * max(ly, 0.0) * 0.25;
  float totalDip = min(arcDip + pressDip, max(ly, 0.0) * 0.85);

  vec3 worldPos = basePos + vec3(rx + dispXZ.x, ly - totalDip, rz + dispXZ.y);
  gl_Position = uViewProj * vec4(worldPos, 1.0);

  vec3 atlasVox = uAtlasOrigin + vec3(
    aSliceLocal.x * uVolSize.x,
    aSliceLocal.y * uVolSize.y,
    clamp(sliceVoxZ, 0.5, max(uVolSize.z - 0.5, 0.5))
  );
  vTexUv = atlasVox / max(uAtlasSize, vec3(1.0));
}`;

export const FOLIAGE_SHADOW_FS = `#version 300 es
precision highp float;
precision highp sampler3D;

uniform sampler3D uAlbedoTex;
in vec3 vTexUv;

void main() {
  float a = textureLod(uAlbedoTex, vTexUv, 0.0).a;
  if (a < 0.35) discard;
}`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string, label: string): WebGLShader {
  const sh = gl.createShader(type);
  if (!sh) throw new Error(`${label}: failed to allocate WebGLShader.`);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh) ?? "unknown error";
    gl.deleteShader(sh);
    throw new Error(`${label} shader compile error: ${log}`);
  }
  return sh;
}

function linkProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string, label: string): CompiledFoliageProg {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc, `${label} VS`);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc, `${label} FS`);
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    throw new Error(`${label}: failed to allocate WebGLProgram.`);
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.detachShader(program, vs);
  gl.detachShader(program, fs);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program) ?? "unknown error";
    gl.deleteProgram(program);
    throw new Error(`${label} program link error: ${log}`);
  }
  const u: Record<string, WebGLUniformLocation | null> = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(program, i);
    if (info) {
      u[info.name.replace(/\[0\]$/, "")] = gl.getUniformLocation(program, info.name);
    }
  }
  return { program, u };
}

/**
 * GPU-Instanced Foliage Pass supporting 20,000+ interactive grass/reed/shrub tufts
 * in 1 instanced draw call per field with 0 B/frame CPU upload when static.
 */
export class GpuFoliagePass {
  private mainProg: CompiledFoliageProg | null = null;
  private shadowProg: CompiledFoliageProg | null = null;
  private sliceMeshes = new Map<string, SharedSliceMesh>();
  private fieldCaches = new Map<string, FieldGpuCache>();
  private dummyShadowTex: WebGLTexture | null = null;
  private dummyLightTileTex: WebGLTexture | null = null;
  private dummyLightDataTex: WebGLTexture | null = null;
  private packScratch = new Float32Array(0);

  private readonly windDirStrTime = new Float32Array(4);
  private readonly windGustParams = new Float32Array(4);
  private readonly pushersPos = new Float32Array(MAX_WIND_PUSHERS * 4);
  private readonly pushersMeta = new Float32Array(MAX_WIND_PUSHERS * 4);
  private readonly identityMat4 = new Float32Array([
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 1, 0,
    0, 0, 0, 1,
  ]);

  public get vramBytes(): number {
    let bytes = 0;
    for (const m of this.sliceMeshes.values()) bytes += m.bytes;
    for (const f of this.fieldCaches.values()) bytes += f.bytes;
    return bytes;
  }

  private ensureMainProgram(gl: WebGL2RenderingContext): CompiledFoliageProg {
    if (this.mainProg) return this.mainProg;
    const prog = linkProgram(gl, FOLIAGE_VS, FOLIAGE_FS, "GpuFoliagePass/Main");
    gl.useProgram(prog.program);
    gl.uniform1i(prog.u.uAlbedoTex, 0);
    gl.uniform1i(prog.u.uShadowMap, 5);
    gl.uniform1i(prog.u.uLightTileTex, 6);
    gl.uniform1i(prog.u.uLightDataTex, 7);
    gl.useProgram(null);
    this.mainProg = prog;
    return prog;
  }

  private ensureShadowProgram(gl: WebGL2RenderingContext): CompiledFoliageProg {
    if (this.shadowProg) return this.shadowProg;
    const prog = linkProgram(gl, FOLIAGE_SHADOW_VS, FOLIAGE_SHADOW_FS, "GpuFoliagePass/Shadow");
    gl.useProgram(prog.program);
    gl.uniform1i(prog.u.uAlbedoTex, 0);
    gl.useProgram(null);
    this.shadowProg = prog;
    return prog;
  }

  private ensureDummies(gl: WebGL2RenderingContext): void {
    if (this.dummyShadowTex && this.dummyLightTileTex && this.dummyLightDataTex) return;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

    if (!this.dummyShadowTex) {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(
        gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT16, 1, 1, 0,
        gl.DEPTH_COMPONENT, gl.UNSIGNED_SHORT, new Uint16Array([0xffff]),
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
      this.dummyShadowTex = t;
    }

    if (!this.dummyLightTileTex) {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(
        gl.TEXTURE_2D, 0, gl.RGBA16UI, 1, 1, 0,
        gl.RGBA_INTEGER, gl.UNSIGNED_SHORT, new Uint16Array([0xffff, 0xffff, 0xffff, 0xffff]),
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.dummyLightTileTex = t;
    }

    if (!this.dummyLightDataTex) {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(
        gl.TEXTURE_2D, 0, gl.RGBA32F, 1, 3, 0,
        gl.RGBA, gl.FLOAT, new Float32Array(12),
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.dummyLightDataTex = t;
    }
  }

  private getOrCreateSliceMesh(
    gl: WebGL2RenderingContext,
    sliceCount: number,
    crossedFins: boolean,
  ): { key: string; mesh: SharedSliceMesh } {
    const H = Math.max(1, Math.floor(sliceCount));
    const key = `${H}:${crossedFins ? 1 : 0}`;
    const existing = this.sliceMeshes.get(key);
    if (existing) return { key, mesh: existing };

    const { verts, indices } = buildFoliageSliceMeshData(H, crossedFins);
    const vbo = gl.createBuffer();
    const ebo = gl.createBuffer();
    if (!vbo || !ebo) {
      if (vbo) gl.deleteBuffer(vbo);
      if (ebo) gl.deleteBuffer(ebo);
      throw new Error("GpuFoliagePass: failed to allocate shared slice mesh buffers.");
    }

    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

    const mesh: SharedSliceMesh = {
      vbo,
      ebo,
      indexCount: indices.length,
      bytes: verts.byteLength + indices.byteLength,
    };
    this.sliceMeshes.set(key, mesh);
    return { key, mesh };
  }

  private ensureFieldCache(
    gl: WebGL2RenderingContext,
    field: FoliageFieldDef,
    meshKey: string,
    mesh: SharedSliceMesh,
  ): FieldGpuCache {
    const rev = field.revision ?? 0;
    const count = field.tufts.length;
    let cache = this.fieldCaches.get(field.id);

    const bindMeshToVao = (vao: WebGLVertexArrayObject) => {
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vbo);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0);
      gl.vertexAttribDivisor(0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.ebo);
    };

    if (!cache) {
      const vao = gl.createVertexArray();
      const vbo = gl.createBuffer();
      if (!vao || !vbo) {
        if (vao) gl.deleteVertexArray(vao);
        if (vbo) gl.deleteBuffer(vbo);
        throw new Error(`GpuFoliagePass: failed to allocate VAO/VBO for field "${field.id}".`);
      }

      bindMeshToVao(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 4, gl.FLOAT, false, TUFT_STRIDE, 0);
      gl.vertexAttribDivisor(1, 1);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 4, gl.FLOAT, false, TUFT_STRIDE, 16);
      gl.vertexAttribDivisor(2, 1);
      gl.bindVertexArray(null);

      cache = { vao, vbo, count: -1, revision: Number.NaN, meshKey, bytes: 0 };
      this.fieldCaches.set(field.id, cache);
    } else if (cache.meshKey !== meshKey) {
      bindMeshToVao(cache.vao);
      gl.bindVertexArray(null);
      cache.meshKey = meshKey;
    }

    // Upload STATIC_DRAW VBO ONLY when revision or tuft count changes -> 0 B/frame CPU upload!
    if (cache.revision !== rev || cache.count !== count) {
      const neededFloats = count * TUFT_FLOATS;
      if (this.packScratch.length < neededFloats) {
        let cap = Math.max(1024, this.packScratch.length);
        while (cap < neededFloats) cap *= 2;
        this.packScratch = new Float32Array(cap);
      }
      packFoliageTufts(field.tufts, this.packScratch);
      const view = this.packScratch.subarray(0, neededFloats);
      gl.bindBuffer(gl.ARRAY_BUFFER, cache.vbo);
      gl.bufferData(gl.ARRAY_BUFFER, view, gl.STATIC_DRAW);
      cache.count = count;
      cache.revision = rev;
      cache.bytes = view.byteLength;
    }

    return cache;
  }

  private uploadWindUniforms(
    gl: WebGL2RenderingContext,
    prog: CompiledFoliageProg,
    wind: WindState | undefined,
    time: number,
    pushers: readonly WindPusher[] | undefined,
  ): void {
    const pCount = packWindUniforms(
      wind,
      time,
      pushers,
      this.windDirStrTime,
      this.windGustParams,
      this.pushersPos,
      this.pushersMeta,
    );
    gl.uniform4fv(prog.u.uWindDirStrTime, this.windDirStrTime);
    gl.uniform4fv(prog.u.uWindGustParams, this.windGustParams);
    if (pCount > 0) {
      if (prog.u.uPushersPos) gl.uniform4fv(prog.u.uPushersPos, this.pushersPos);
      if (prog.u.uPushersMeta) gl.uniform4fv(prog.u.uPushersMeta, this.pushersMeta);
    }
  }

  /**
   * Render all foliage fields into the currently bound scene MRT FBO (`outColor` + `outAux`).
   * Executes 1 instanced draw call per non-empty field with hardware Early-Z top-to-bottom slices.
   * Returns the number of draw calls submitted.
   */
  public render(
    gl: WebGL2RenderingContext,
    fields: readonly FoliageFieldDef[],
    ctx: FoliageRenderContext,
  ): number {
    if (fields.length === 0) return 0;

    const prog = this.ensureMainProgram(gl);
    this.ensureDummies(gl);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);

    gl.useProgram(prog.program);
    gl.uniformMatrix4fv(prog.u.uViewProj, false, ctx.viewProj);
    gl.uniform3f(prog.u.uCamPos, ctx.camPos[0], ctx.camPos[1], ctx.camPos[2]);
    gl.uniform3f(prog.u.uSunDir, ctx.sunDir[0], ctx.sunDir[1], ctx.sunDir[2]);
    gl.uniform1f(prog.u.uTimeOfDay, ctx.timeOfDay);
    gl.uniform1f(prog.u.uFogDensity, ctx.fogDensity);
    gl.uniform1i(prog.u.uStyle, ctx.style);
    gl.uniform1i(prog.u.uShadeStyle, ctx.shadeStyle);
    if (prog.u.uResolution) {
      const rw = ctx.resolution ? ctx.resolution[0] : 1;
      const rh = ctx.resolution ? ctx.resolution[1] : 1;
      gl.uniform2f(prog.u.uResolution, rw, rh);
    }
    if (prog.u.uSplitX) gl.uniform1f(prog.u.uSplitX, ctx.splitX ?? -1.0);
    if (prog.u.uLeftLegacy) gl.uniform1i(prog.u.uLeftLegacy, ctx.leftLegacy ? 1 : 0);
    if (prog.u.uRightLegacy) gl.uniform1i(prog.u.uRightLegacy, ctx.rightLegacy ? 1 : 0);
    gl.uniform1f(prog.u.uTreadCutHeight, ctx.treadCutHeight ?? DEFAULT_TREAD_CUT_HEIGHT);

    this.uploadWindUniforms(gl, prog, ctx.wind, ctx.time, ctx.pushers);

    // Shadow map bindings (TEXTURE5)
    const sh = ctx.shadowMap;
    const shOn = Boolean(ctx.shadowEnabled && sh && sh.mapSize > 0);
    if (shOn && sh) {
      sh.bind(gl, 5);
      gl.uniformMatrix4fv(prog.u.uLightViewProj, false, sh.lightViewProj);
      gl.uniform4f(
        prog.u.uShadowParams,
        1.0,
        ctx.shadowStrength ?? 0.55,
        sh.texelWorldSize * (ctx.shadowBias ?? 1.5),
        1.0 / sh.mapSize,
      );
    } else {
      gl.activeTexture(gl.TEXTURE5);
      gl.bindTexture(gl.TEXTURE_2D, this.dummyShadowTex);
      gl.uniformMatrix4fv(prog.u.uLightViewProj, false, this.identityMat4);
      gl.uniform4f(prog.u.uShadowParams, 0.0, 0.0, 0.0, 0.0);
    }

    // Tiled point/spot lighting bindings (TEXTURE6 & TEXTURE7)
    const lg = ctx.lightGrid;
    if (lg && lg.activeCount > 0) {
      lg.bind(gl, 6, 7);
      gl.uniform1i(prog.u.uTiledLightCount, lg.activeCount);
    } else {
      gl.activeTexture(gl.TEXTURE6);
      gl.bindTexture(gl.TEXTURE_2D, this.dummyLightTileTex);
      gl.activeTexture(gl.TEXTURE7);
      gl.bindTexture(gl.TEXTURE_2D, this.dummyLightDataTex);
      gl.uniform1i(prog.u.uTiledLightCount, 0);
    }

    let drawCalls = 0;
    for (let i = 0; i < fields.length; i++) {
      const field = fields[i];
      if (field.tufts.length === 0) continue;
      const binding = ctx.resolveAsset(field.assetId);
      if (!binding) continue;

      const { asset, albedoTex } = binding;
      const { key, mesh } = this.getOrCreateSliceMesh(gl, asset.h, Boolean(field.crossedFins));
      const cache = this.ensureFieldCache(gl, field, key, mesh);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_3D, albedoTex);
      gl.uniform3f(prog.u.uVolSize, asset.w, asset.l, asset.h);
      gl.uniform3f(prog.u.uPivot, asset.pivot[0], asset.pivot[1], asset.pivot[2]);
      gl.uniform1f(prog.u.uVoxelScale, asset.voxelScale);
      if (prog.u.uAoInAlpha) gl.uniform1f(prog.u.uAoInAlpha, asset.aoInAlpha ? 1.0 : 0.0);

      if (asset.atlasOrigin && asset.atlasSize) {
        gl.uniform3f(prog.u.uAtlasOrigin, asset.atlasOrigin[0], asset.atlasOrigin[1], asset.atlasOrigin[2]);
        gl.uniform3f(prog.u.uAtlasSize, asset.atlasSize[0], asset.atlasSize[1], asset.atlasSize[2]);
      } else {
        gl.uniform3f(prog.u.uAtlasOrigin, 0, 0, 0);
        gl.uniform3f(prog.u.uAtlasSize, asset.w, asset.l, asset.h);
      }

      gl.bindVertexArray(cache.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_SHORT, 0, cache.count);
      drawCalls++;
    }

    gl.bindVertexArray(null);
    return drawCalls;
  }

  /**
   * Render animated swaying foliage silhouettes into the currently bound `GpuShadowMap` FBO.
   * Skips fields with `castShadow === false`. Returns the number of shadow draw calls submitted.
   */
  public renderShadowDepth(
    gl: WebGL2RenderingContext,
    fields: readonly FoliageFieldDef[],
    ctx: FoliageShadowContext,
  ): number {
    if (fields.length === 0) return 0;

    let anyCaster = false;
    for (let i = 0; i < fields.length; i++) {
      if (fields[i].castShadow !== false && fields[i].tufts.length > 0) {
        anyCaster = true;
        break;
      }
    }
    if (!anyCaster) return 0;

    const prog = this.ensureShadowProgram(gl);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(prog.program);
    gl.uniformMatrix4fv(prog.u.uViewProj, false, ctx.lightViewProj);
    gl.uniform1f(prog.u.uTreadCutHeight, ctx.treadCutHeight ?? DEFAULT_TREAD_CUT_HEIGHT);
    this.uploadWindUniforms(gl, prog, ctx.wind, ctx.time, ctx.pushers);

    let drawCalls = 0;
    for (let i = 0; i < fields.length; i++) {
      const field = fields[i];
      if (field.castShadow === false || field.tufts.length === 0) continue;
      const binding = ctx.resolveAsset(field.assetId);
      if (!binding) continue;

      const { asset, albedoTex } = binding;
      const { key, mesh } = this.getOrCreateSliceMesh(gl, asset.h, Boolean(field.crossedFins));
      const cache = this.ensureFieldCache(gl, field, key, mesh);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_3D, albedoTex);
      gl.uniform3f(prog.u.uVolSize, asset.w, asset.l, asset.h);
      gl.uniform3f(prog.u.uPivot, asset.pivot[0], asset.pivot[1], asset.pivot[2]);
      gl.uniform1f(prog.u.uVoxelScale, asset.voxelScale);

      if (asset.atlasOrigin && asset.atlasSize) {
        gl.uniform3f(prog.u.uAtlasOrigin, asset.atlasOrigin[0], asset.atlasOrigin[1], asset.atlasOrigin[2]);
        gl.uniform3f(prog.u.uAtlasSize, asset.atlasSize[0], asset.atlasSize[1], asset.atlasSize[2]);
      } else {
        gl.uniform3f(prog.u.uAtlasOrigin, 0, 0, 0);
        gl.uniform3f(prog.u.uAtlasSize, asset.w, asset.l, asset.h);
      }

      gl.bindVertexArray(cache.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_SHORT, 0, cache.count);
      drawCalls++;
    }

    gl.bindVertexArray(null);
    return drawCalls;
  }

  /** Release cached GPU VAO/VBO resources for a removed foliage field. */
  public evictField(gl: WebGL2RenderingContext, fieldId: string): boolean {
    const cache = this.fieldCaches.get(fieldId);
    if (!cache) return false;
    gl.deleteVertexArray(cache.vao);
    gl.deleteBuffer(cache.vbo);
    this.fieldCaches.delete(fieldId);
    return true;
  }

  /** Reset stale GL handles after a WebGL2 context loss/restore so resources rebuild lazily. */
  public onContextRestored(_gl: WebGL2RenderingContext): void {
    this.mainProg = null;
    this.shadowProg = null;
    this.sliceMeshes.clear();
    this.fieldCaches.clear();
    this.dummyShadowTex = null;
    this.dummyLightTileTex = null;
    this.dummyLightDataTex = null;
  }

  public dispose(gl: WebGL2RenderingContext): void {
    if (this.mainProg) gl.deleteProgram(this.mainProg.program);
    if (this.shadowProg) gl.deleteProgram(this.shadowProg.program);
    for (const m of this.sliceMeshes.values()) {
      gl.deleteBuffer(m.vbo);
      gl.deleteBuffer(m.ebo);
    }
    for (const f of this.fieldCaches.values()) {
      gl.deleteVertexArray(f.vao);
      gl.deleteBuffer(f.vbo);
    }
    if (this.dummyShadowTex) gl.deleteTexture(this.dummyShadowTex);
    if (this.dummyLightTileTex) gl.deleteTexture(this.dummyLightTileTex);
    if (this.dummyLightDataTex) gl.deleteTexture(this.dummyLightDataTex);

    this.mainProg = null;
    this.shadowProg = null;
    this.sliceMeshes.clear();
    this.fieldCaches.clear();
    this.dummyShadowTex = null;
    this.dummyLightTileTex = null;
    this.dummyLightDataTex = null;
  }
}
