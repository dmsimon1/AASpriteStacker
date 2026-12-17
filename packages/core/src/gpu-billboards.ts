/**
 * Zero-dependency WebGL2 ES 3.00 GPU-Instanced Billboard Pass (`GpuBillboardPass`).
 * Batches solid HD-2D sprites (Pass 1.5: depth-write, JFA outlines, directional shadows, tiled lights)
 * and blended/additive VFX particles (Pass 2.5: premultiplied alpha + pure additive in 1 draw call,
 * preserving JFA object IDs while additively injecting glow into the Dual-Kawase bloom pyramid).
 * Includes both optional 2D texture atlas support and 5 built-in procedural analytic SDF shapes.
 */

import {
  SHADOW_MAP_SAMPLE_GLSL,
  TILED_LIGHTS_GLSL,
  type GpuLightTileGrid,
  type GpuShadowMap,
} from "./gpu-lighting.js";
import { clamp, mat4TransformPoint, vec3Norm, vec3Sub } from "./math.js";
import type { BillboardInstance, BillboardShape, Vec3 } from "./types.js";

/** Maximum billboard instances streamed per pass (64 bytes/instance = 512 KB max). */
export const MAX_BILLBOARDS = 8192;

const BILLBOARD_FLOATS = 16; // 64 bytes/instance: 4 vec4 attributes
const BILLBOARD_STRIDE = BILLBOARD_FLOATS * 4;

const QUAD_VERTS = new Float32Array([
  -0.5, -0.5,
   0.5, -0.5,
   0.5,  0.5,
  -0.5,  0.5,
]);
const QUAD_INDICES = new Uint16Array([0, 1, 2, 0, 2, 3]);

export interface BillboardRenderContext {
  viewProj: Float32Array;
  /** Optional inverse ViewProj used to derive camera basis when camRight/camUp/camForward are omitted. */
  invViewProj?: Float32Array;
  camPos: Vec3;
  camRight?: Vec3;
  camUp?: Vec3;
  camForward?: Vec3;
  /** True for orthographic or oblique parallel cameras. */
  isParallel?: boolean;
  sunDir: Vec3;
  timeOfDay: number;
  fogDensity: number;
  /** Style int matching AASpriteRenderer (0=arcade-8bit, 1=hd-2d, 2=smooth-toy, 3=retro-raw, 4=miniature-daylight). */
  style: number;
  /** Shade style int (0=toon-aa, 1=pbr-lite, 2=unlit). */
  shadeStyle: number;
  shadowMap?: GpuShadowMap | null;
  shadowEnabled?: boolean;
  shadowStrength?: number;
  shadowBias?: number;
  lightGrid?: GpuLightTileGrid | null;
  /** Starting JFA object-ID offset for solid outlined billboards (default 180). */
  objIdBase?: number;
}

interface CompiledBillboardProg {
  program: WebGLProgram;
  u: Record<string, WebGLUniformLocation | null>;
}

/** Map a `BillboardShape` name to its numeric GPU shader ID (`0..5`). */
export function billboardShapeToId(shape?: BillboardShape, hasUvRect = false): number {
  if (shape === "atlas") return 0;
  if (shape === "orb") return 1;
  if (shape === "spark") return 2;
  if (shape === "slash") return 3;
  if (shape === "leaf") return 4;
  if (shape === "smoke") return 5;
  return hasUvRect ? 0 : 1;
}

/**
 * Pure headless helper: packs either solid (`solidOnly = true`) or FX (`solidOnly = false`)
 * billboards into the 64-byte/instance streaming buffer layout (`16 floats/instance`).
 * Returns the number of packed instances (`<= MAX_BILLBOARDS`).
 */
export function packBillboards(
  billboards: readonly BillboardInstance[],
  solidOnly: boolean,
  outBuf: Float32Array,
  objIdBase = 180,
): number {
  const maxCap = Math.min(MAX_BILLBOARDS, Math.floor(outBuf.length / BILLBOARD_FLOATS));
  let count = 0;

  for (let i = 0; i < billboards.length; i++) {
    if (count >= maxCap) break;
    const b = billboards[i];
    const isSolid = Boolean(b.solid);
    if (isSolid !== solidOnly) continue;

    const alpha = b.alpha !== undefined ? clamp(b.alpha, 0, 1) : 1.0;
    if (alpha <= 0.004 || b.scale <= 1e-5) continue;

    const hasUvRect = b.uvRect !== undefined;
    const shapeId = billboardShapeToId(b.shape, hasUvRect);
    const uprightBit = b.upright ? 1 : 0;
    const additiveBit = !isSolid && b.additive ? 1 : 0;
    const litBit = (b.lit !== undefined ? b.lit : isSolid) ? 1 : 0;
    const outlineBit = isSolid && b.outline !== false ? 1 : 0;
    const objIdByte = isSolid ? (((objIdBase + count) % 250) + 1) & 0xff : 0;
    const hitFlashByte = b.hitFlash ? Math.round(clamp(b.hitFlash, 0, 1) * 255) & 0xff : 0;

    // 23-bit integer bitmask fits losslessly in IEEE-754 float32 (24-bit significand)
    const packedFlags =
      (shapeId & 7) |
      (uprightBit << 3) |
      (additiveBit << 4) |
      (litBit << 5) |
      (outlineBit << 6) |
      (objIdByte << 7) |
      (hitFlashByte << 15);

    const depthBias = b.depthBias !== undefined ? b.depthBias : isSolid ? 0.0 : 0.35;
    const glowGain = b.glow !== undefined ? Math.max(0, b.glow) : 0.0;
    const col = b.color;
    const uv = b.uvRect;

    const off = count * BILLBOARD_FLOATS;
    // loc 1: aPosScale
    outBuf[off + 0] = b.pos[0];
    outBuf[off + 1] = b.pos[1];
    outBuf[off + 2] = b.pos[2];
    outBuf[off + 3] = b.scale;
    // loc 2: aSpinBiasFlags
    outBuf[off + 4] = b.spin ?? 0.0;
    outBuf[off + 5] = depthBias;
    outBuf[off + 6] = packedFlags;
    outBuf[off + 7] = glowGain;
    // loc 3: aColorAlpha
    outBuf[off + 8] = col ? clamp(col[0] / 255, 0, 1) : 1.0;
    outBuf[off + 9] = col ? clamp(col[1] / 255, 0, 1) : 1.0;
    outBuf[off + 10] = col ? clamp(col[2] / 255, 0, 1) : 1.0;
    outBuf[off + 11] = alpha;
    // loc 4: aUvRect
    outBuf[off + 12] = uv ? uv[0] : 0.0;
    outBuf[off + 13] = uv ? uv[1] : 0.0;
    outBuf[off + 14] = uv ? uv[2] : 1.0;
    outBuf[off + 15] = uv ? uv[3] : 1.0;

    count++;
  }

  return count;
}

export const BILLBOARD_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec2 aQuadCorner;    // [-0.5..+0.5]^2
layout(location = 1) in vec4 aPosScale;      // (wx, wy, wz, scale)
layout(location = 2) in vec4 aSpinBiasFlags; // (spinRad, depthBias, packedFlags, glowGain)
layout(location = 3) in vec4 aColorAlpha;    // (r01, g01, b01, alpha)
layout(location = 4) in vec4 aUvRect;        // (u0, v0, uW, vH)

uniform mat4 uViewProj;
uniform vec3 uCamPos;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec3 uCamForward;
uniform float uIsParallel;

out vec2 vLocalPos;
out vec2 vAtlasUv;
out vec3 vWorldPos;
out vec4 vColorAlpha;
flat out vec2 vFlagsGlow;
flat out vec3 vAxisRight;
flat out vec3 vAxisUp;
flat out vec3 vToCam;

void main() {
  vec3 basePos = aPosScale.xyz;
  float scale = aPosScale.w;
  float spin = aSpinBiasFlags.x;
  float depthBias = aSpinBiasFlags.y;
  int flags = int(aSpinBiasFlags.z + 0.5);
  bool isUpright = ((flags >> 3) & 1) != 0;

  vec3 rawToCam = uCamPos - basePos;
  float tcLen = length(rawToCam);
  vec3 toCam = (uIsParallel > 0.5 || tcLen < 1e-4) ? -uCamForward : (rawToCam / tcLen);

  vec3 axisRight;
  vec3 axisUp;
  if (isUpright) {
    axisUp = vec3(0.0, 1.0, 0.0);
    vec3 rRaw = cross(uCamForward, axisUp);
    axisRight = length(rRaw) > 1e-4 ? normalize(rRaw) : uCamRight;
  } else {
    axisRight = uCamRight;
    axisUp = uCamUp;
  }

  float cs = cos(spin);
  float sn = sin(spin);
  vec2 rotCorner = vec2(
    aQuadCorner.x * cs - aQuadCorner.y * sn,
    aQuadCorner.x * sn + aQuadCorner.y * cs
  );

  // Shift quad center along -viewDir (toward camera) by depthBias to avoid Z-clipping chest sparks
  vec3 worldPos = basePos + toCam * depthBias + (axisRight * rotCorner.x + axisUp * rotCorner.y) * scale;
  gl_Position = uViewProj * vec4(worldPos, 1.0);

  vLocalPos = aQuadCorner * 2.0;
  vAtlasUv = aUvRect.xy + vec2(aQuadCorner.x + 0.5, 0.5 - aQuadCorner.y) * aUvRect.zw;
  vWorldPos = worldPos;
  vColorAlpha = aColorAlpha;
  vFlagsGlow = vec2(aSpinBiasFlags.z, aSpinBiasFlags.w);
  vAxisRight = axisRight;
  vAxisUp = axisUp;
  vToCam = toCam;
}`;

const BILLBOARD_SHAPES_AND_LIGHTING_GLSL = `
uniform sampler2D uSpriteAtlas;
uniform float uHasAtlas;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform float uTimeOfDay;
uniform float uFogDensity;
uniform int uStyle;
uniform int uShadeStyle;

${SHADOW_MAP_SAMPLE_GLSL}
${TILED_LIGHTS_GLSL}

in vec2 vLocalPos;
in vec2 vAtlasUv;
in vec3 vWorldPos;
in vec4 vColorAlpha;
flat in vec2 vFlagsGlow;
flat in vec3 vAxisRight;
flat in vec3 vAxisUp;
flat in vec3 vToCam;

layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outAux;

vec3 srgbToLin(vec3 c) {
  return mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, lessThanEqual(c, vec3(0.04045)));
}

vec3 linToSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, c * 12.92, lessThanEqual(c, vec3(0.0031308)));
}

float sminQuad(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / max(k, 1e-4), 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

// Evaluates atlas sample OR one of 5 procedural analytic SDF shapes (orb, spark, slash, leaf, smoke).
// Returns vec4(albedoSrgbMul, shapeAlpha) and writes billboard-space surface normal to outLocalN.
vec4 evalBillboardShape(int shapeId, vec2 p, bool solidPass, out vec3 outLocalN) {
  outLocalN = vec3(0.0, 0.0, 1.0);

  if (shapeId == 0 && uHasAtlas > 0.5) {
    vec4 tex = texture(uSpriteAtlas, vAtlasUv);
    outLocalN = normalize(vec3(p * 0.25, 1.0));
    return tex;
  }

  float pxW = max(max(fwidth(p.x), fwidth(p.y)), 0.015);

  if (shapeId == 2) {
    // 2: spark - crisp 4-point anisotropic hit spark / star glint
    vec2 ap = abs(p);
    float dH = length(vec2(ap.x * 0.98, ap.y * 5.2));
    float dV = length(vec2(ap.x * 5.2, ap.y * 0.98));
    float dDiag = length(vec2((ap.x + ap.y) * 1.45, abs(ap.x - ap.y) * 2.8));
    float d = min(min(dH, dV), min(dDiag * 1.15, length(p) * 1.75)) - 0.88;
    float a = solidPass
      ? smoothstep(pxW, -pxW, d)
      : clamp(smoothstep(0.16 + pxW, -0.22, d) + exp(-dot(p, p) * 7.0) * 0.65, 0.0, 1.0) * smoothstep(1.02, 0.82, max(ap.x, ap.y));
    float coreHot = exp(-dot(p, p) * 8.5);
    vec3 colMul = mix(vec3(1.0), vec3(1.45, 1.40, 1.32), coreHot * 0.6);
    outLocalN = normalize(vec3(p * 0.4, 1.0));
    return vec4(colMul, a);
  }

  if (shapeId == 3) {
    // 3: slash - dynamic crescent blade arc with razor leading edge
    float dOuter = length(p - vec2(0.0, -0.18)) - 0.86;
    float dInner = length(p - vec2(0.0, -0.44)) - 0.78;
    float dCrescent = max(dOuter, -dInner);
    float tipFade = smoothstep(-0.34, 0.08, p.y);
    float a = solidPass
      ? smoothstep(pxW, -pxW, dCrescent) * step(-0.22, p.y)
      : smoothstep(0.06 + pxW, -0.05 - pxW, dCrescent) * tipFade;
    float edgeHighlight = smoothstep(-0.14, 0.02, dOuter) * (1.0 - smoothstep(0.0, 0.06, dOuter));
    vec3 colMul = mix(vec3(0.95), vec3(1.38, 1.36, 1.32), edgeHighlight);
    outLocalN = normalize(vec3(p.x * 0.5, 0.35, 0.85));
    return vec4(colMul, a);
  }

  if (shapeId == 4) {
    // 4: leaf - curved pointed organic leaf / petal with midrib shading
    vec2 q = vec2((p.x + 0.14 * p.y * p.y) * 1.08, p.y * 1.12);
    float rLeaf = 1.04;
    float off = 0.62;
    float dLeaf = max(length(q - vec2(off, 0.0)) - rLeaf, length(q + vec2(off, 0.0)) - rLeaf);
    float a = smoothstep(pxW, -pxW, dLeaf);
    float vein = smoothstep(0.08, 0.0, abs(q.x)) * 0.14;
    float fold = clamp(q.x * 0.85, -0.5, 0.5);
    outLocalN = normalize(vec3(fold, 0.25 - q.y * 0.2, 0.92));
    return vec4(vec3(1.0 + vein - abs(q.x) * 0.16), a);
  }

  if (shapeId == 5) {
    // 5: smoke - soft 3-lobe volumetric puff cloud
    float d0 = length(p - vec2(0.0, 0.08)) - 0.54;
    float d1 = length(p - vec2(-0.34, -0.10)) - 0.40;
    float d2 = length(p - vec2(0.34, -0.08)) - 0.38;
    float d = sminQuad(d0, sminQuad(d1, d2, 0.22), 0.22);
    float a = solidPass
      ? smoothstep(pxW, -pxW, d)
      : smoothstep(0.24 + pxW, -0.30, d) * smoothstep(1.0, 0.72, length(p));
    float puffShade = clamp(0.84 + p.y * 0.24 - max(0.0, d) * 0.25, 0.68, 1.12);
    outLocalN = normalize(vec3(p.x * 0.65, p.y * 0.65 + 0.2, sqrt(max(0.15, 1.0 - dot(p, p) * 0.5))));
    return vec4(vec3(puffShade), a);
  }

  // 1: orb (and atlas fallback when no sprite atlas is bound)
  float r = length(p);
  float a = solidPass
    ? smoothstep(0.88 + pxW, 0.88 - pxW, r)
    : clamp(pow(clamp(1.0 - r, 0.0, 1.0), 1.65) + exp(-r * r * 6.0) * 0.55, 0.0, 1.0);
  float core = exp(-r * r * 5.2);
  vec3 colMul = solidPass ? vec3(1.0) : mix(vec3(1.0), vec3(1.35, 1.32, 1.25), core * 0.55);
  outLocalN = normalize(vec3(p * 0.85, sqrt(max(0.08, 1.0 - dot(p, p) * 0.72))));
  return vec4(colMul, a);
}

vec3 shadeBillboardLit(vec3 baseLin, vec3 worldN, vec3 viewDirW) {
  if (uShadeStyle == 2) return baseLin;
  float sunsetW = max(0.0, 1.0 - abs(uTimeOfDay - 0.5) * 2.4);
  float nightW = max(0.0, (uTimeOfDay - 0.48) / 0.52);
  bool arcade = (uStyle == 0 || uStyle == 3);
  bool miniDay = (uStyle == 4);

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
  float litVal = mix(min(ndotl, -0.25), ndotl, sunVis);

  vec3 tint;
  if (miniDay) {
    tint = mix(shMul, litMul, smoothstep(-0.62, 0.88, litVal));
  } else if (uShadeStyle == 0) {
    float bw = arcade ? 0.08 : 0.16;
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

  vec3 shaded = baseLin * srgbToLin(clamp(tint, 0.0, 2.2));
  shaded += evalTiledLights(vWorldPos, worldN, viewDirW, 0.72, 0.0, baseLin);
  return shaded;
}

vec3 applyBillboardFog(vec3 srgbCol, float glowAmt) {
  if (uFogDensity <= 0.001) return srgbCol;
  bool arcade = (uStyle == 0 || uStyle == 3);
  bool miniDay = (uStyle == 4);
  float sunsetW = max(0.0, 1.0 - abs(uTimeOfDay - 0.5) * 2.4);
  float nightW = max(0.0, (uTimeOfDay - 0.48) / 0.52);
  vec3 dayHor = miniDay ? vec3(0.89, 0.89, 0.88) : (arcade ? vec3(0.66, 0.86, 0.99) : vec3(0.76, 0.89, 0.98));
  vec3 horCol = mix(mix(dayHor, vec3(0.99, 0.56, 0.34), sunsetW), vec3(0.08, 0.13, 0.26), nightW);
  float worldDist = length(vWorldPos - uCamPos);
  float fogStart = arcade || miniDay ? 115.0 : 45.0;
  float fogT = clamp(
    1.0 - exp(-pow(max(0.0, worldDist - fogStart) * (arcade ? 0.0040 : 0.0046) * uFogDensity, 1.6)),
    0.0,
    0.92
  );
  return mix(srgbCol, horCol, fogT * (1.0 - clamp(glowAmt, 0.0, 1.0) * 0.75));
}
`;

export const BILLBOARD_SOLID_FS = `#version 300 es
precision highp float;

${BILLBOARD_SHAPES_AND_LIGHTING_GLSL}

void main() {
  int flags = int(vFlagsGlow.x + 0.5);
  int shapeId = flags & 7;
  bool isLit = ((flags >> 5) & 1) != 0;
  bool outlineOn = ((flags >> 6) & 1) != 0;
  float objIdNorm = float((flags >> 7) & 255) / 255.0;
  float hitFlash = float((flags >> 15) & 255) / 255.0;
  float glowGain = vFlagsGlow.y;

  vec3 localN;
  vec4 shapeSample = evalBillboardShape(shapeId, vLocalPos, true, localN);
  float a = clamp(shapeSample.a * vColorAlpha.a, 0.0, 1.0);
  if (a < 0.5) discard;

  vec3 rawSrgb = clamp(shapeSample.rgb * vColorAlpha.rgb, 0.0, 1.0);
  vec3 finalSrgb;
  if (isLit) {
    vec3 worldN = normalize(vAxisRight * localN.x + vAxisUp * localN.y + vToCam * localN.z);
    vec3 shadedLin = shadeBillboardLit(srgbToLin(rawSrgb), worldN, vToCam);
    finalSrgb = linToSrgb(shadedLin);
  } else {
    finalSrgb = rawSrgb;
  }

  finalSrgb = applyBillboardFog(finalSrgb, glowGain);
  if (hitFlash > 0.002) {
    finalSrgb = mix(finalSrgb, vec3(1.0), hitFlash);
  }

  outColor = vec4(finalSrgb, 1.0);
  outAux = vec4(outlineOn ? objIdNorm : 0.0, glowGain > 0.001 ? clamp(glowGain, 0.0, 1.0) : 0.0, 0.0, 1.0);
}`;

export const BILLBOARD_FX_FS = `#version 300 es
precision highp float;

${BILLBOARD_SHAPES_AND_LIGHTING_GLSL}

void main() {
  int flags = int(vFlagsGlow.x + 0.5);
  int shapeId = flags & 7;
  bool isAdditive = ((flags >> 4) & 1) != 0;
  bool isLit = ((flags >> 5) & 1) != 0;
  float hitFlash = float((flags >> 15) & 255) / 255.0;
  float glowGain = vFlagsGlow.y;
  bool isGlow = glowGain > 0.001;

  vec3 localN;
  vec4 shapeSample = evalBillboardShape(shapeId, vLocalPos, false, localN);
  float a = clamp(shapeSample.a * vColorAlpha.a, 0.0, 1.0);
  if (a < 0.004) discard;

  vec3 rawSrgb = clamp(shapeSample.rgb * vColorAlpha.rgb, 0.0, 1.5);
  vec3 finalSrgb;
  if (isLit) {
    vec3 worldN = normalize(vAxisRight * localN.x + vAxisUp * localN.y + vToCam * localN.z);
    vec3 shadedLin = shadeBillboardLit(srgbToLin(clamp(rawSrgb, 0.0, 1.0)), worldN, vToCam);
    finalSrgb = linToSrgb(shadedLin);
  } else {
    finalSrgb = clamp(rawSrgb, 0.0, 1.0);
  }

  if (!isAdditive) {
    finalSrgb = applyBillboardFog(finalSrgb, glowGain);
  }
  if (hitFlash > 0.002) {
    finalSrgb = mix(finalSrgb, vec3(1.0), hitFlash);
  }

  // Batches premultiplied alpha (a) AND pure additive (0.0) in 1 draw call via ONE / ONE_MINUS_SRC_ALPHA.
  // outAux.a = 0.0 preserves JFA object IDs underneath while additively injecting glow into outAux.g!
  outColor = vec4(finalSrgb * a, isAdditive ? 0.0 : a);
  outAux = vec4(0.0, isGlow ? clamp(glowGain * a, 0.0, 1.0) : 0.0, 0.0, 0.0);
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

function linkProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string, label: string): CompiledBillboardProg {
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

function resolveCameraBasis(ctx: BillboardRenderContext): { right: Vec3; up: Vec3; forward: Vec3 } {
  if (ctx.camRight && ctx.camUp && ctx.camForward) {
    return { right: ctx.camRight, up: ctx.camUp, forward: ctx.camForward };
  }
  if (ctx.invViewProj) {
    const inv = ctx.invViewProj;
    const nearC = mat4TransformPoint(inv, [0, 0, -1]);
    const farC = mat4TransformPoint(inv, [0, 0, 1]);
    const pL = mat4TransformPoint(inv, [-1, 0, 0]);
    const pR = mat4TransformPoint(inv, [1, 0, 0]);
    const pB = mat4TransformPoint(inv, [0, -1, 0]);
    const pT = mat4TransformPoint(inv, [0, 1, 0]);
    return {
      right: ctx.camRight ?? vec3Norm(vec3Sub(pR, pL)),
      up: ctx.camUp ?? vec3Norm(vec3Sub(pT, pB)),
      forward: ctx.camForward ?? vec3Norm(vec3Sub(farC, nearC)),
    };
  }
  return {
    right: ctx.camRight ?? [1, 0, 0],
    up: ctx.camUp ?? [0, 1, 0],
    forward: ctx.camForward ?? [0, 0, -1],
  };
}

/**
 * GPU-Instanced Solid & FX Billboard Pass (up to 8,192 billboards streamed per pass with zero stalls).
 */
export class GpuBillboardPass {
  private solidProg: CompiledBillboardProg | null = null;
  private fxProg: CompiledBillboardProg | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private quadVbo: WebGLBuffer | null = null;
  private quadEbo: WebGLBuffer | null = null;
  private instanceVbo: WebGLBuffer | null = null;
  private instanceCapacity = 256;
  private instanceBuf = new Float32Array(256 * BILLBOARD_FLOATS);
  private vboCapacityBytes = 256 * BILLBOARD_STRIDE;

  private spriteAtlasTex: WebGLTexture | null = null;
  private dummyAtlasTex: WebGLTexture | null = null;
  private dummyShadowTex: WebGLTexture | null = null;
  private dummyLightTileTex: WebGLTexture | null = null;
  private dummyLightDataTex: WebGLTexture | null = null;
  private readonly identityMat4 = new Float32Array([
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 1, 0,
    0, 0, 0, 1,
  ]);

  public get vramBytes(): number {
    return this.instanceVbo ? this.vboCapacityBytes + QUAD_VERTS.byteLength + QUAD_INDICES.byteLength : 0;
  }

  /** Set or clear the optional 2D sprite sheet atlas texture (`shape: "atlas"`). */
  public setSpriteAtlas(tex: WebGLTexture | null): void {
    this.spriteAtlasTex = tex;
  }

  private ensureGeometry(gl: WebGL2RenderingContext): void {
    if (this.vao && this.instanceVbo) return;
    const vao = gl.createVertexArray();
    const quadVbo = gl.createBuffer();
    const quadEbo = gl.createBuffer();
    const instVbo = gl.createBuffer();
    if (!vao || !quadVbo || !quadEbo || !instVbo) {
      if (vao) gl.deleteVertexArray(vao);
      if (quadVbo) gl.deleteBuffer(quadVbo);
      if (quadEbo) gl.deleteBuffer(quadEbo);
      if (instVbo) gl.deleteBuffer(instVbo);
      throw new Error("GpuBillboardPass: failed to allocate VAO/VBO buffers.");
    }

    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
    gl.bufferData(gl.ARRAY_BUFFER, QUAD_VERTS, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    gl.vertexAttribDivisor(0, 0);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, quadEbo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, QUAD_INDICES, gl.STATIC_DRAW);

    gl.bindBuffer(gl.ARRAY_BUFFER, instVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.vboCapacityBytes, gl.DYNAMIC_DRAW);
    for (let attr = 0; attr < 4; attr++) {
      gl.enableVertexAttribArray(1 + attr);
      gl.vertexAttribPointer(1 + attr, 4, gl.FLOAT, false, BILLBOARD_STRIDE, attr * 16);
      gl.vertexAttribDivisor(1 + attr, 1);
    }

    gl.bindVertexArray(null);
    this.vao = vao;
    this.quadVbo = quadVbo;
    this.quadEbo = quadEbo;
    this.instanceVbo = instVbo;
  }

  private ensureCapacity(count: number): void {
    const target = Math.min(MAX_BILLBOARDS, count);
    if (target <= this.instanceCapacity) return;
    let cap = this.instanceCapacity;
    while (cap < target) cap = Math.min(MAX_BILLBOARDS, cap * 2);
    this.instanceCapacity = cap;
    this.instanceBuf = new Float32Array(cap * BILLBOARD_FLOATS);
    this.vboCapacityBytes = cap * BILLBOARD_STRIDE;
  }

  private ensureProgram(gl: WebGL2RenderingContext, solid: boolean): CompiledBillboardProg {
    if (solid) {
      if (this.solidProg) return this.solidProg;
      const prog = linkProgram(gl, BILLBOARD_VS, BILLBOARD_SOLID_FS, "GpuBillboardPass/Solid");
      this.bindSamplersOnce(gl, prog);
      this.solidProg = prog;
      return prog;
    }
    if (this.fxProg) return this.fxProg;
    const prog = linkProgram(gl, BILLBOARD_VS, BILLBOARD_FX_FS, "GpuBillboardPass/Fx");
    this.bindSamplersOnce(gl, prog);
    this.fxProg = prog;
    return prog;
  }

  private bindSamplersOnce(gl: WebGL2RenderingContext, prog: CompiledBillboardProg): void {
    gl.useProgram(prog.program);
    gl.uniform1i(prog.u.uSpriteAtlas, 0);
    gl.uniform1i(prog.u.uShadowMap, 5);
    gl.uniform1i(prog.u.uLightTileTex, 6);
    gl.uniform1i(prog.u.uLightDataTex, 7);
    gl.useProgram(null);
  }

  private ensureDummies(gl: WebGL2RenderingContext): void {
    if (this.dummyAtlasTex && this.dummyShadowTex && this.dummyLightTileTex && this.dummyLightDataTex) return;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

    if (!this.dummyAtlasTex) {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(
        gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0,
        gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]),
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.dummyAtlasTex = t;
    }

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

  private bindSharedUniforms(
    gl: WebGL2RenderingContext,
    prog: CompiledBillboardProg,
    ctx: BillboardRenderContext,
  ): void {
    const basis = resolveCameraBasis(ctx);
    gl.useProgram(prog.program);
    gl.uniformMatrix4fv(prog.u.uViewProj, false, ctx.viewProj);
    gl.uniform3f(prog.u.uCamPos, ctx.camPos[0], ctx.camPos[1], ctx.camPos[2]);
    gl.uniform3f(prog.u.uCamRight, basis.right[0], basis.right[1], basis.right[2]);
    gl.uniform3f(prog.u.uCamUp, basis.up[0], basis.up[1], basis.up[2]);
    gl.uniform3f(prog.u.uCamForward, basis.forward[0], basis.forward[1], basis.forward[2]);
    gl.uniform1f(prog.u.uIsParallel, ctx.isParallel ? 1.0 : 0.0);
    gl.uniform3f(prog.u.uSunDir, ctx.sunDir[0], ctx.sunDir[1], ctx.sunDir[2]);
    gl.uniform1f(prog.u.uTimeOfDay, ctx.timeOfDay);
    gl.uniform1f(prog.u.uFogDensity, ctx.fogDensity);
    gl.uniform1i(prog.u.uStyle, ctx.style);
    gl.uniform1i(prog.u.uShadeStyle, ctx.shadeStyle);
    gl.uniform1f(prog.u.uHasAtlas, this.spriteAtlasTex ? 1.0 : 0.0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.spriteAtlasTex ?? this.dummyAtlasTex);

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
  }

  private streamAndDraw(gl: WebGL2RenderingContext, count: number): void {
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceVbo);
    // Orphan VBO storage then upload active slice -> zero GPU/CPU pipeline stalls!
    gl.bufferData(gl.ARRAY_BUFFER, this.vboCapacityBytes, gl.DYNAMIC_DRAW);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.instanceBuf.subarray(0, count * BILLBOARD_FLOATS));
    gl.drawElementsInstanced(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0, count);
    gl.bindVertexArray(null);
  }

  /**
   * Pass 1.5: Render solid alpha-cutout billboards (`solid === true`) with depth writes ON,
   * directional shadows, tiled point lights, and JFA object IDs written to `outAux.r`.
   * Returns 1 if drawn, or 0 if no solid billboards were active.
   */
  public renderSolid(
    gl: WebGL2RenderingContext,
    billboards: readonly BillboardInstance[],
    ctx: BillboardRenderContext,
  ): number {
    if (billboards.length === 0) return 0;

    let matching = 0;
    for (let i = 0; i < billboards.length; i++) {
      if (billboards[i].solid) matching++;
    }
    if (matching === 0) return 0;

    this.ensureCapacity(matching);
    const count = packBillboards(billboards, true, this.instanceBuf, ctx.objIdBase ?? 180);
    if (count === 0) return 0;

    this.ensureGeometry(gl);
    this.ensureDummies(gl);
    const prog = this.ensureProgram(gl, true);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);

    this.bindSharedUniforms(gl, prog, ctx);
    this.streamAndDraw(gl, count);
    return 1;
  }

  /**
   * Pass 2.5: Render translucent and additive FX billboards (`!solid`) in 1 single draw call.
   * Uses `ONE / ONE_MINUS_SRC_ALPHA` to mix premultiplied alpha and pure additive VFX together
   * while preserving JFA object IDs (`outAux.a = 0`) and additively injecting bloom (`outAux.g`).
   * Returns 1 if drawn, or 0 if no FX billboards were active.
   */
  public renderFx(
    gl: WebGL2RenderingContext,
    billboards: readonly BillboardInstance[],
    ctx: BillboardRenderContext,
  ): number {
    if (billboards.length === 0) return 0;

    let matching = 0;
    for (let i = 0; i < billboards.length; i++) {
      if (!billboards[i].solid) matching++;
    }
    if (matching === 0) return 0;

    this.ensureCapacity(matching);
    const count = packBillboards(billboards, false, this.instanceBuf, ctx.objIdBase ?? 180);
    if (count === 0) return 0;

    this.ensureGeometry(gl);
    this.ensureDummies(gl);
    const prog = this.ensureProgram(gl, false);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    this.bindSharedUniforms(gl, prog, ctx);
    this.streamAndDraw(gl, count);
    gl.depthMask(true);
    return 1;
  }

  public onContextRestored(_gl: WebGL2RenderingContext): void {
    this.solidProg = null;
    this.fxProg = null;
    this.vao = null;
    this.quadVbo = null;
    this.quadEbo = null;
    this.instanceVbo = null;
    this.dummyAtlasTex = null;
    this.dummyShadowTex = null;
    this.dummyLightTileTex = null;
    this.dummyLightDataTex = null;
  }

  public dispose(gl: WebGL2RenderingContext): void {
    if (this.solidProg) gl.deleteProgram(this.solidProg.program);
    if (this.fxProg) gl.deleteProgram(this.fxProg.program);
    if (this.vao) gl.deleteVertexArray(this.vao);
    if (this.quadVbo) gl.deleteBuffer(this.quadVbo);
    if (this.quadEbo) gl.deleteBuffer(this.quadEbo);
    if (this.instanceVbo) gl.deleteBuffer(this.instanceVbo);
    if (this.dummyAtlasTex) gl.deleteTexture(this.dummyAtlasTex);
    if (this.dummyShadowTex) gl.deleteTexture(this.dummyShadowTex);
    if (this.dummyLightTileTex) gl.deleteTexture(this.dummyLightTileTex);
    if (this.dummyLightDataTex) gl.deleteTexture(this.dummyLightDataTex);

    this.solidProg = null;
    this.fxProg = null;
    this.vao = null;
    this.quadVbo = null;
    this.quadEbo = null;
    this.instanceVbo = null;
    this.spriteAtlasTex = null;
    this.dummyAtlasTex = null;
    this.dummyShadowTex = null;
    this.dummyLightTileTex = null;
    this.dummyLightDataTex = null;
  }
}
