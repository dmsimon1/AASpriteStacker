/**
 * Core WebGL2 ES 3.00 Shaders for @aastack/core:
 *  - Compact studio cyclorama backdrop with optional PCF shadow map & 255-light tiled shading
 *  - Compact 96-byte GPU TRS hardware-instanced OBB Entity Raycaster (loc 0..6, 14 flat varyings,
 *    VS frustum cull, VS wind/pusher bend + tread, VS focus cutout broadphase,
 *    2-level 4x4x4 occupancy mip DDA, piecewise-linear chord bent DDA, volume atlas, 7-bit AO,
 *    hardware PCF shadow map, 255 tiled lights, focus cutouts, GPU blink table)
 *  - Depth-only 1-ray Shadow Map OBB caster shader (Pass 0.5)
 *  - Depth-tested 3D Ribbon shader
 *  - Depth-discontinuity + Object-ID 16-bit RGBA8 Jump Flooding Algorithm (JFA) SDF outlines
 *  - Dual-Kawase bloom + C1 Reinhard highlight shoulder + optional weather & world-locked dither composite
 */

import { SHADOW_MAP_SAMPLE_GLSL, TILED_LIGHTS_GLSL } from "./gpu-lighting.js";
import { WIND_EVAL_GLSL } from "./wind.js";

export const FULLSCREEN_VS = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID & 1) << 2, (gl_VertexID & 2) << 1) - 1.0;
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

export const STUDIO_BG_FS = `#version 300 es
precision highp float;
precision highp int;

uniform vec2 uResolution;
uniform mat4 uInvViewProj;
uniform vec3 uSunDir;
uniform float uTimeOfDay;
uniform int uStyle;
uniform float uSplitX;
uniform int uLeftLegacy;
uniform int uRightLegacy;
uniform int uShadowCount;
uniform vec4 uShadowCasters[28];

${SHADOW_MAP_SAMPLE_GLSL}
${TILED_LIGHTS_GLSL}

in vec2 vUv;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outAux;

vec3 srgbToLin(vec3 c) {
  return mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, lessThanEqual(c, vec3(0.04045)));
}
vec3 linToSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, c * 12.92, lessThanEqual(c, vec3(0.0031308)));
}

float castShadowAt(vec3 worldPos) {
  float sh = 0.0;
  vec2 sunHoriz = uSunDir.xz / max(uSunDir.y, 0.24);
  for (int i = 0; i < 28; i++) {
    if (i >= uShadowCount) break;
    vec4 sc = uShadowCasters[i];
    if (sc.y <= worldPos.y + 0.5) continue;
    vec2 proj = sc.xz - sunHoriz * (sc.y - worldPos.y);
    vec2 rel = worldPos.xz - proj;
    float bound = sc.w * 1.48;
    if (abs(rel.x) > bound || abs(rel.y) > bound) continue;
    float d0 = length(rel);
    float d1 = length(rel - vec2(sc.w * 0.42, sc.w * 0.16));
    float d2 = length(rel + vec2(sc.w * 0.36, -sc.w * 0.22));
    float d = min(d0, min(d1 * 1.18, d2 * 1.22));
    sh = max(sh, 1.0 - smoothstep(sc.w * 0.58, sc.w * 1.06, d));
  }
  return sh;
}

void main() {
  bool isLegacy = (uSplitX >= 0.0 && (gl_FragCoord.x / uResolution.x) < uSplitX) ? (uLeftLegacy == 1) : (uRightLegacy == 1);
  vec2 fragPx = gl_FragCoord.xy;
  if (isLegacy) {
    float blk = max(3.0, floor(min(uResolution.x, uResolution.y) / 145.0));
    fragPx = (floor(fragPx / blk) + 0.5) * blk;
  }
  vec2 ndc = (fragPx / uResolution) * 2.0 - 1.0;
  vec4 nearP = uInvViewProj * vec4(ndc, -1.0, 1.0); nearP /= nearP.w;
  vec4 farP  = uInvViewProj * vec4(ndc,  1.0, 1.0); farP  /= farP.w;
  vec3 ro = nearP.xyz;
  vec3 rd = normalize(farP.xyz - nearP.xyz);

  float nightW = max(0.0, (uTimeOfDay - 0.48) / 0.52);
  bool miniDay = (uStyle == 4);
  vec3 dayBot = miniDay ? vec3(0.92, 0.90, 0.86) : vec3(0.95, 0.97, 0.99);
  vec3 dayTop = miniDay ? vec3(0.84, 0.86, 0.88) : vec3(0.84, 0.89, 0.96);
  vec3 stBot = mix(dayBot, vec3(0.10, 0.14, 0.23), nightW);
  vec3 stTop = mix(dayTop, vec3(0.05, 0.08, 0.14), nightW);
  float vy = clamp(gl_FragCoord.y / max(uResolution.y, 1.0), 0.0, 1.0);
  vec3 stCol = mix(stBot, stTop, pow(vy, 0.85));
  if (rd.y < -0.002 && (uShadowCount > 0 || uShadowParams.x > 0.5 || uTiledLightCount > 0)) {
    float tFloor = (0.0 - ro.y) / rd.y;
    if (tFloor > 0.0 && tFloor < 220.0) {
      vec3 fp = ro + rd * tFloor;
      vec3 shTint = miniDay ? vec3(0.68, 0.70, 0.74) : vec3(0.76, 0.81, 0.89);
      if (uShadowParams.x > 0.5) {
        float sunVis = sampleShadowPcf(fp, vec3(0.0, 1.0, 0.0));
        stCol = mix(stCol, stCol * shTint, 1.0 - sunVis);
      } else if (uShadowCount > 0) {
        float sh = castShadowAt(fp);
        stCol = mix(stCol, stCol * shTint, sh * (miniDay ? 0.52 : 0.45));
      }
      if (uTiledLightCount > 0) {
        vec3 baseLin = srgbToLin(clamp(stCol, 0.0, 1.0));
        baseLin += evalTiledLights(fp, vec3(0.0, 1.0, 0.0), -rd, 0.86, 0.0, baseLin);
        stCol = linToSrgb(baseLin);
      }
    }
  }
  outColor = vec4(stCol, 1.0);
  outAux = vec4(0.0, 0.0, isLegacy ? 1.0 : 0.0, 0.0);
  gl_FragDepth = 0.99999;
}`;

const TRS_HELPERS_GLSL = `
mat3 mat3FromQuat(vec4 qIn) {
  float qLen = length(qIn);
  vec4 q = qLen > 1e-6 ? (qIn / qLen) : vec4(0.0, 0.0, 0.0, 1.0);
  float x = q.x, y = q.y, z = q.z, w = q.w;
  float x2 = x + x, y2 = y + y, z2 = z + z;
  float xx = x * x2, xy = x * y2, xz = x * z2;
  float yy = y * y2, yz = y * z2, zz = z * z2;
  float wx = w * x2, wy = w * y2, wz = w * z2;
  return mat3(
    vec3(1.0 - (yy + zz), xy + wz, xz - wy),
    vec3(xy - wz, 1.0 - (xx + zz), yz + wx),
    vec3(xz + wy, yz - wx, 1.0 - (xx + yy))
  );
}

float safeScaleComp(float s) {
  if (abs(s) < 1e-5) return s < 0.0 ? -1e-5 : 1e-5;
  return s;
}
`;

export const ENTITY_OBB_VS = `#version 300 es
precision highp float;
precision highp int;

layout(location = 0) in vec3 aUnitPos;
layout(location = 1) in vec4 aPosScaleX;   // worldX, worldY, worldZ, scaleX
layout(location = 2) in vec4 aRotQuat;     // qx, qy, qz, qw
layout(location = 3) in vec4 aScaleYZMeta; // scaleY, scaleZ, objIdNorm, emisBoost
layout(location = 4) in vec4 aFlags;       // packedBits, packedTint21, hitFlash, alphaMul
layout(location = 5) in vec4 aSliceSway;   // sliceMin, sliceMax, signedSwayAmp, manualBendX
layout(location = 6) in vec4 aExtra;       // normSmooth, entSamples, phase, manualBendY

uniform mat4 uViewProj;
uniform mat4 uInvViewProj;
uniform vec2 uResolution;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uVolSize;
uniform vec3 uAssetPivot;
uniform float uVoxelScale;
uniform float uIsParallel;
uniform float uTreadCutHeight;
uniform vec4 uFrustumPlanes[6];
uniform float uUseVsFrustum;
uniform int uFocusCount;
uniform vec4 uFocusScreen[8];
uniform vec4 uFocusParams[8];

${WIND_EVAL_GLSL}
${TRS_HELPERS_GLSL}

flat out vec4 vVoxToClipZ;
flat out vec4 vVoxToClipW;
flat out vec4 vClipCol0;
flat out vec4 vClipCol1;
flat out vec4 vClipCol2;
flat out vec4 vClipCol3;
flat out vec4 vNorm0;       // xyz = normMat[0], w = treadShade
flat out vec3 vNorm1;
flat out vec3 vNorm2;
flat out vec4 vSunAndScale;
flat out vec4 vMeta;
flat out vec4 vFlags;
flat out vec4 vSliceBend;
flat out int vCutoutMask;

void main() {
  if (aFlags.w <= 0.004) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }

  vec3 worldPosEnt = aPosScaleX.xyz;
  vec3 sc = vec3(
    safeScaleComp(aPosScaleX.w),
    safeScaleComp(aScaleYZMeta.x),
    safeScaleComp(aScaleYZMeta.y)
  );
  vec3 absSc = abs(sc);
  float vs = max(uVoxelScale, 1e-5);
  mat3 R = mat3FromQuat(aRotQuat);

  // Analytical v2w = T(pos) * R * diag(sc) * AxisSwap * vs, and exact inverse w2v (zero inverse(mat4)!)
  mat3 M = mat3(
    R[0] * (sc.x * vs),
    -R[2] * (sc.z * vs),
    R[1] * (sc.y * vs)
  );
  vec3 M_t = worldPosEnt - M * uAssetPivot;

  vec3 invS = vec3(1.0 / (sc.x * vs), 1.0 / (sc.y * vs), 1.0 / (sc.z * vs));
  vec3 wr0 = R[0] * invS.x;
  vec3 wr1 = -R[2] * invS.z;
  vec3 wr2 = R[1] * invS.y;
  mat3 W = transpose(mat3(wr0, wr1, wr2));
  vec3 W_t = uAssetPivot - W * worldPosEnt;

  // Evaluate traveling wind, radial pushers, and walk-through tread in VS
  vec2 bend = vec2(aSliceSway.w, aExtra.w);
  float zMinFrac = clamp(aSliceSway.x, 0.0, 1.0);
  float zMaxFrac = clamp(aSliceSway.y, 0.0, 1.0);
  float treadShade = 0.0;
  float signedSway = aSliceSway.z;
  if (abs(signedSway) > 1e-4) {
    float swayAmp = abs(signedSway);
    vec4 wp = evalWindAndPushers(worldPosEnt);
    float flutter = 0.08 * uWindDirStrTime.z * sin(uWindDirStrTime.w * uWindGustParams.z + aExtra.z);
    vec2 leanXZ = wp.xy + uWindDirStrTime.xy * flutter;
    float totalWorldH = max(uVolSize.z * vs * absSc.y, 1e-4);
    vec2 dispWorldXZ = leanXZ * (swayAmp * totalWorldH);
    float maxWorldDisp = totalWorldH * 0.85;
    float dLen = length(dispWorldXZ);
    if (dLen > maxWorldDisp && dLen > 1e-5) {
      dispWorldXZ *= maxWorldDisp / dLen;
    }
    vec3 localDisp = W * vec3(dispWorldXZ.x, 0.0, dispWorldXZ.y);
    bend += localDisp.xy;

    if (signedSway < 0.0 && wp.w > 1e-4) {
      float cutH = max(uTreadCutHeight, 0.05);
      float treadFactor = clamp(wp.w / cutH, 0.0, 1.5);
      if (treadFactor > 0.01) {
        float maxWorldH = cutH / treadFactor;
        zMaxFrac = min(zMaxFrac, clamp(maxWorldH / totalWorldH, 0.0, 1.0));
      }
      treadShade = clamp(treadFactor, 0.0, 1.0);
    }
  }

  float zMin = zMinFrac * uVolSize.z;
  float zMax = zMaxFrac * uVolSize.z;
  if (zMax <= zMin + 1e-4) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }

  // GPU Vertex-Shader Frustum Culling for static chunk STATIC_DRAW VBOs
  if (uUseVsFrustum > 0.5) {
    float maxSc = max(absSc.x, max(absSc.y, absSc.z));
    float bendPad = length(bend);
    vec3 rAxis = max(abs(uAssetPivot), abs(uVolSize - uAssetPivot)) + vec3(bendPad, bendPad, 0.0);
    float boundR = length(rAxis) * vs * maxSc * 1.15;
    for (int pi = 0; pi < 6; pi++) {
      vec4 pl = uFrustumPlanes[pi];
      if (dot(pl.xyz, worldPosEnt) + pl.w < -boundR) {
        gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
        return;
      }
    }
  }

  mat4 v2w = mat4(
    vec4(M[0], 0.0),
    vec4(M[1], 0.0),
    vec4(M[2], 0.0),
    vec4(M_t, 1.0)
  );
  mat4 w2v = mat4(
    vec4(W[0], 0.0),
    vec4(W[1], 0.0),
    vec4(W[2], 0.0),
    vec4(W_t, 1.0)
  );
  mat4 voxToClip = uViewProj * v2w;
  mat4 clipToVox = w2v * uInvViewProj;

  vec3 pad = vec3(0.45);
  vec2 bMinXY = min(vec2(0.0), bend) - pad.xy;
  vec2 bMaxXY = uVolSize.xy + max(vec2(0.0), bend) + pad.xy;
  vec3 bMin = vec3(bMinXY, zMin - pad.z);
  vec3 bMax = vec3(bMaxXY, zMax + pad.z);
  vec3 voxPos = mix(bMin, bMax, aUnitPos);
  gl_Position = voxToClip * vec4(voxPos, 1.0);

  // Inverse-transpose normal matrix (uniformly scaled to preserve exact non-uniform scale ratios)
  float nInv = 1.0 / max(length(wr0), max(length(wr1), max(length(wr2), 1e-8)));
  vec3 n0 = wr0 * nInv;
  vec3 n1 = wr1 * nInv;
  vec3 n2 = wr2 * nInv;

  vec3 sunL = W * uSunDir;
  float slLen = length(sunL);
  sunL = slLen > 1e-6 ? (sunL / slLen) : vec3(0.0, 0.0, 1.0);
  float voxWorldScale = min(absSc.x, min(absSc.y, absSc.z)) * vs;

  // Live GPU distance-adaptive RGSS LOD for static props (negative entSamples encodes auto-LOD max)
  float effSamples = aExtra.y;
  float packedBitsF = aFlags.x;
  int packedBits = int(packedBitsF + 0.5);
  if (effSamples < 0.0) {
    float maxSpp = -effSamples;
    if (uIsParallel > 0.5) {
      effSamples = maxSpp;
    } else {
      float dCam = length(worldPosEnt - uCamPos);
      effSamples = dCam < 44.0 ? maxSpp : (dCam < 96.0 ? min(maxSpp, 2.0) : 1.0);
      if (dCam >= 44.0) {
        packedBits = packedBits & (~1);
        packedBitsF = float(packedBits);
      }
    }
  }

  // VS Focus Cutout broadphase -> flat out int vCutoutMask (0 cost in FS for non-occluding props!)
  int cutoutMask = 0;
  bool cutoutExempt = ((packedBits >> 6) & 1) != 0;
  if (uFocusCount > 0 && !cutoutExempt) {
    vec4 c0 = voxToClip * vec4(bMin, 1.0);
    vec3 span = bMax - bMin;
    vec4 dx = voxToClip[0] * span.x;
    vec4 dy = voxToClip[1] * span.y;
    vec4 dz = voxToClip[2] * span.z;
    vec2 sMin = vec2(1e20);
    vec2 sMax = vec2(-1e20);
    float dMin = 1e20;
    for (int ci = 0; ci < 8; ci++) {
      vec4 cc = c0
        + ((ci & 1) != 0 ? dx : vec4(0.0))
        + ((ci & 2) != 0 ? dy : vec4(0.0))
        + ((ci & 4) != 0 ? dz : vec4(0.0));
      if (cc.w > 1e-4) {
        vec3 ndcC = cc.xyz / cc.w;
        vec2 pxC = (ndcC.xy * 0.5 + 0.5) * uResolution;
        sMin = min(sMin, pxC);
        sMax = max(sMax, pxC);
        dMin = min(dMin, ndcC.z * 0.5 + 0.5);
      } else {
        sMin = vec2(-1e5);
        sMax = vec2(1e5);
        dMin = 0.0;
      }
    }
    float objId = aScaleYZMeta.z;
    for (int fi = 0; fi < 8; fi++) {
      if (fi >= uFocusCount) break;
      vec4 fScr = uFocusScreen[fi];
      vec4 fPar = uFocusParams[fi];
      if (fPar.w > 0.0 && abs(objId - fPar.w) < 0.0019) continue;
      if (dMin >= fScr.z - 0.0005) continue;
      float padX = fScr.w * 1.25;
      float padY = fPar.x * 1.25;
      if (sMax.x >= fScr.x - padX && sMin.x <= fScr.x + padX &&
          sMax.y >= fScr.y - padY && sMin.y <= fScr.y + padY) {
        cutoutMask |= (1 << fi);
      }
    }
  }

  vVoxToClipZ = vec4(voxToClip[0].z, voxToClip[1].z, voxToClip[2].z, voxToClip[3].z);
  vVoxToClipW = vec4(voxToClip[0].w, voxToClip[1].w, voxToClip[2].w, voxToClip[3].w);
  vClipCol0 = clipToVox[0];
  vClipCol1 = clipToVox[1];
  vClipCol2 = clipToVox[2];
  vClipCol3 = clipToVox[3];
  vNorm0 = vec4(n0, treadShade);
  vNorm1 = n1;
  vNorm2 = n2;
  vSunAndScale = vec4(sunL, voxWorldScale);
  vMeta = vec4(aScaleYZMeta.z, aScaleYZMeta.w, aExtra.x, effSamples);
  vFlags = vec4(packedBitsF, aFlags.y, aFlags.z, aFlags.w);
  vSliceBend = vec4(zMin, zMax, bend);
  vCutoutMask = cutoutMask;
}`;

export type EntityShaderVariant = "voxel" | "voxelBent" | "sdf";

const ENTITY_COMMON_HELPERS_GLSL = `
const float TREAD_SHADE = 0.55;

vec3 srgbToLin(vec3 c) {
  return mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, lessThanEqual(c, vec3(0.04045)));
}
vec3 linToSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, c * 12.92, lessThanEqual(c, vec3(0.0031308)));
}

float evalBlinkEmissive(float ef, int matId, inout vec3 baseLin) {
  if (uBlinkCount <= 0 || ef <= 0.01) return ef;
  int slot = (matId >= 1 && matId <= 16) ? (matId - 1) : ((matId & 15) - 1);
  if (slot < 0 || slot >= uBlinkCount) return ef;
  vec4 rule = uBlinkTable[slot];
  if (rule.x <= 1e-4) return ef;
  float cyc = fract((uTime + rule.y) / rule.x);
  float on = cyc < rule.z ? 1.0 : rule.w;
  if (on < 0.99) {
    baseLin *= mix(1.0, max(on, 0.25), smoothstep(0.2, 0.6, ef));
  }
  return ef * on;
}

vec2 getRgssOffset(int idx, int count) {
  if (count <= 1) return vec2(0.0);
  if (count == 2) {
    return idx == 0 ? vec2(-0.25, -0.25) : vec2(0.25, 0.25);
  }
  if (count == 4) {
    return idx == 0 ? vec2(-0.375, -0.125)
      : idx == 1 ? vec2( 0.125, -0.375)
      : idx == 2 ? vec2( 0.375,  0.125)
      : vec2(-0.125,  0.375);
  }
  vec2 p = idx == 0 ? vec2( 1.0, -3.0)
    : idx == 1 ? vec2(-1.0,  3.0)
    : idx == 2 ? vec2( 5.0,  1.0)
    : idx == 3 ? vec2(-3.0, -5.0)
    : idx == 4 ? vec2(-5.0,  5.0)
    : idx == 5 ? vec2(-7.0, -1.0)
    : idx == 6 ? vec2( 3.0,  7.0)
    : vec2( 7.0, -7.0);
  return p * 0.0625;
}

vec3 shadeVoxel(
  vec3 baseLin, vec3 worldN, float ao, float emisFlag, float selfSh, float mapVis, bool hardToon, float emisBoost
) {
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

  float ndotl = dot(worldN, uSunDir);
  float sunShadow = max(selfSh * (miniDay ? 0.62 : 0.85), 1.0 - mapVis);
  float litVal = mix(ndotl, min(ndotl, -0.28), sunShadow);

  vec3 tint;
  if (hardToon) {
    if (litVal > 0.34) tint = litMul;
    else if (litVal > -0.12) tint = midMul;
    else tint = shMul;
  } else if (miniDay) {
    float diff = smoothstep(-0.62, 0.88, litVal);
    tint = mix(shMul, litMul, diff);
  } else if (uShadeStyle == 0) {
    float bw = arcade ? 0.06 : 0.16;
    float tSh = smoothstep(-0.12 - bw, -0.12 + bw, litVal);
    float tLit = smoothstep(0.34 - bw, 0.34 + bw, litVal);
    tint = mix(mix(shMul, midMul, tSh), litMul, tLit);
  } else {
    float diff = smoothstep(-0.72, 0.95, litVal);
    tint = mix(shMul, litMul, diff);
  }
  float hemi = worldN.y * 0.5 + 0.5;
  vec3 skyBounce = miniDay
    ? mix(vec3(1.02, 0.99, 0.94), vec3(0.98, 1.00, 1.03), hemi)
    : mix(vec3(1.03, 0.96, 0.88), vec3(0.96, 1.01, 1.06), hemi);
  float bounceBack = max(0.0, -ndotl) * (1.0 - nightW * 0.7) * (miniDay ? 0.06 : 0.10);
  tint = tint * mix(vec3(1.0), skyBounce, miniDay ? 0.25 : 0.35) + vec3(0.14, 0.10, 0.06) * bounceBack;
  float effAo = miniDay ? mix(1.0, ao, 0.72) : ao;
  vec3 shadedLin = baseLin * srgbToLin(clamp(tint, 0.0, 2.2)) * effAo;

  if (emisFlag > 0.01) {
    float selfLit = smoothstep(0.02, 0.45, emisFlag);
    float hot = max(0.0, (emisFlag - 0.55) / 0.45);
    float boost = mix(0.92, 1.0 + (0.42 + nightW * 0.85) * emisBoost, hot);
    vec3 glowLin = baseLin * boost + vec3(0.10, 0.06, 0.015) * emisBoost * hot;
    return mix(shadedLin, glowLin, selfLit);
  }
  return shadedLin;
}

vec3 computeViewDirW(vec2 baseNdc) {
  vec4 nearW = uInvViewProj * vec4(baseNdc, -1.0, 1.0); nearW /= nearW.w;
  vec4 farW  = uInvViewProj * vec4(baseNdc,  1.0, 1.0); farW  /= farW.w;
  return normalize(nearW.xyz - farW.xyz);
}
`;

const ENTITY_UNBEND_GLSL = `
vec3 unbendPos(vec3 p) {
  vec2 b = vSliceBend.zw;
  if (dot(b, b) <= 1e-5) return p;
  float zn = clamp(p.z / max(uVolSize.z, 1.0), 0.0, 1.0);
  return vec3(p.xy - b * (zn * zn), p.z);
}
`;

const ENTITY_LOCAL_SHADOW_GLSL = `
bool traceLocalShadow(vec3 ro, vec3 rd) {
  vec3 invD = vec3(
    abs(rd.x) > 1e-6 ? 1.0 / rd.x : 1e20,
    abs(rd.y) > 1e-6 ? 1.0 / rd.y : 1e20,
    abs(rd.z) > 1e-6 ? 1.0 / rd.z : 1e20
  );
  vec3 t0 = (vec3(0.0) - ro) * invD;
  vec3 t1 = (uVolSize - ro) * invD;
  float tEnter = max(max(min(t0.x, t1.x), min(t0.y, t1.y)), max(min(t0.z, t1.z), 0.0));
  float tExit = min(min(max(t0.x, t1.x), max(t0.y, t1.y)), max(t0.z, t1.z));
  if (tExit <= tEnter + 1e-4) return false;

  ivec3 volI = ivec3(uVolSize);
  ivec3 cMax = volI - 1;
  ivec3 mip2Max = max(volI >> 2, ivec3(1)) - 1;
  ivec3 lastOccMacro = ivec3(-1);

  vec3 pos = ro + rd * (tEnter + 0.02);
  ivec3 cell = clamp(ivec3(floor(pos)), ivec3(0), cMax);
  ivec3 stepDir = ivec3(
    abs(rd.x) > 1e-6 ? (rd.x > 0.0 ? 1 : -1) : 0,
    abs(rd.y) > 1e-6 ? (rd.y > 0.0 ? 1 : -1) : 0,
    abs(rd.z) > 1e-6 ? (rd.z > 0.0 ? 1 : -1) : 0
  );
  vec3 tDelta = abs(invD);
  vec3 nextB = vec3(cell) + max(vec3(stepDir), vec3(0.0));
  vec3 tMax = (nextB - pos) * invD;
  if (stepDir.x == 0) tMax.x = 1e20;
  if (stepDir.y == 0) tMax.y = 1e20;
  if (stepDir.z == 0) tMax.z = 1e20;

  for (int i = 0; i < 64; i++) {
    if (uHasOccMips > 0) {
      ivec3 macro = min(cell >> 2, mip2Max);
      if (macro != lastOccMacro) {
        if (texelFetch(uAlbedoTex, macro, 2).a < 0.5) {
          ivec3 b0 = macro << 2;
          ivec3 b1 = ivec3(
            macro.x == mip2Max.x ? volI.x : (macro.x + 1) << 2,
            macro.y == mip2Max.y ? volI.y : (macro.y + 1) << 2,
            macro.z == mip2Max.z ? volI.z : (macro.z + 1) << 2
          );
          vec3 mExitB = vec3(
            stepDir.x > 0 ? float(b1.x) : float(b0.x),
            stepDir.y > 0 ? float(b1.y) : float(b0.y),
            stepDir.z > 0 ? float(b1.z) : float(b0.z)
          );
          vec3 tMacro = (mExitB - pos) * invD;
          if (stepDir.x == 0) tMacro.x = 1e20;
          if (stepDir.y == 0) tMacro.y = 1e20;
          if (stepDir.z == 0) tMacro.z = 1e20;
          if (tMacro.x <= tMacro.y && tMacro.x <= tMacro.z) {
            vec3 np = pos + rd * tMacro.x;
            cell = ivec3(
              stepDir.x > 0 ? b1.x : b0.x - 1,
              clamp(int(floor(np.y)), b0.y, b1.y - 1),
              clamp(int(floor(np.z)), b0.z, b1.z - 1)
            );
          } else if (tMacro.y <= tMacro.z) {
            vec3 np = pos + rd * tMacro.y;
            cell = ivec3(
              clamp(int(floor(np.x)), b0.x, b1.x - 1),
              stepDir.y > 0 ? b1.y : b0.y - 1,
              clamp(int(floor(np.z)), b0.z, b1.z - 1)
            );
          } else {
            vec3 np = pos + rd * tMacro.z;
            cell = ivec3(
              clamp(int(floor(np.x)), b0.x, b1.x - 1),
              clamp(int(floor(np.y)), b0.y, b1.y - 1),
              stepDir.z > 0 ? b1.z : b0.z - 1
            );
          }
          if (any(lessThan(cell, ivec3(0))) || any(greaterThan(cell, cMax))) break;
          vec3 nb = vec3(cell) + max(vec3(stepDir), vec3(0.0));
          tMax = (nb - pos) * invD;
          if (stepDir.x == 0) tMax.x = 1e20;
          if (stepDir.y == 0) tMax.y = 1e20;
          if (stepDir.z == 0) tMax.z = 1e20;
          continue;
        }
        lastOccMacro = macro;
      }
    }
    if (texelFetch(uAlbedoTex, cell + uAtlasOrigin, 0).a >= 0.5) return true;
    if (tMax.x <= tMax.y && tMax.x <= tMax.z) { cell.x += stepDir.x; tMax.x += tDelta.x; }
    else if (tMax.y <= tMax.z) { cell.y += stepDir.y; tMax.y += tDelta.y; }
    else { cell.z += stepDir.z; tMax.z += tDelta.z; }
    if (any(lessThan(cell, ivec3(0))) || any(greaterThan(cell, cMax))) break;
  }
  return false;
}
`;

const ENTITY_SDF_HELPERS_GLSL = `
vec3 volToAtlasUv(vec3 q) {
  vec3 clamped = clamp(q, vec3(0.5), uVolSize - vec3(0.5));
  return (vec3(uAtlasOrigin) + clamped) / max(uAtlasSize, vec3(1.0));
}

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

float vnoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(hash31(i + vec3(0, 0, 0)), hash31(i + vec3(1, 0, 0)), f.x),
      mix(hash31(i + vec3(0, 1, 0)), hash31(i + vec3(1, 1, 0)), f.x),
      f.y
    ),
    mix(
      mix(hash31(i + vec3(0, 0, 1)), hash31(i + vec3(1, 0, 1)), f.x),
      mix(hash31(i + vec3(0, 1, 1)), hash31(i + vec3(1, 1, 1)), f.x),
      f.y
    ),
    f.z
  );
}

float sampleSdf(vec3 p) {
  vec3 q = unbendPos(p);
  vec3 bMin = vec3(0.0, 0.0, vSliceBend.x);
  vec3 bMax = vec3(uVolSize.x, uVolSize.y, vSliceBend.y);
  vec3 dBoxV = max(bMin - q, q - bMax);
  float dBox = max(max(dBoxV.x, dBoxV.y), dBoxV.z);
  vec3 uv = volToAtlasUv(q);
  float raw = textureLod(uSdfTex, uv, 0.0).r;
  float d = (uSdfIsFloat > 0.5)
    ? raw
    : (raw - 128.0 / 255.0) * (255.0 / 127.0) * uSdfRange;
  return max(d, dBox);
}

vec3 computeSdfNormal(vec3 hp) {
  const float e = 0.085;
  return normalize(
    vec3( 1, -1, -1) * sampleSdf(hp + vec3( e, -e, -e)) +
    vec3(-1, -1,  1) * sampleSdf(hp + vec3(-e, -e,  e)) +
    vec3(-1,  1, -1) * sampleSdf(hp + vec3(-e,  e, -e)) +
    vec3( 1,  1,  1) * sampleSdf(hp + vec3( e,  e,  e))
  );
}

float computeSdfAo(vec3 hp, vec3 nLoc) {
  float occ = 0.0;
  float sca = 1.0;
  for (int i = 1; i <= 5; i++) {
    float h = 0.28 + 0.22 * float(i) * float(i);
    float d = sampleSdf(hp + nLoc * h);
    occ += clamp((h - d) / h, 0.0, 1.0) * sca;
    sca *= 0.62;
  }
  return clamp(1.0 - 0.58 * occ, 0.32, 1.0);
}

float traceSoftSdfShadow(vec3 ro, vec3 rd) {
  float res = 1.0;
  float t = 0.65;
  for (int i = 0; i < 24; i++) {
    vec3 p = ro + rd * t;
    if (any(lessThan(p, vec3(0.0))) || any(greaterThan(p, uVolSize))) break;
    float h = sampleSdf(p);
    if (h < 0.015) return 0.0;
    res = min(res, 5.2 * h / t);
    t += clamp(h, 0.30, 3.2);
    if (t > 48.0) break;
  }
  return clamp(res, 0.0, 1.0);
}

void applyMaterialRelief(
  vec3 hp, vec3 uvVol, ivec3 ic, float pxVox, inout vec3 nLoc, inout vec3 albedo, int matId, float strength,
  out float rough, out float metal, out float sss, out float fresnelAmt
) {
  rough = 0.84;
  metal = 0.0;
  sss = 0.0;
  fresnelAmt = 0.04;

  float reliefFade = 1.0 - smoothstep(1.8, 5.4, pxVox);
  float effStr = strength * reliefFade;
  float aaW = clamp(pxVox * 0.055, 0.0, 0.14);

  vec3 upRef = abs(nLoc.z) < 0.992 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
  vec3 tangU = normalize(cross(upRef, nLoc));
  vec3 tangV = normalize(cross(nLoc, tangU));

  bool hasWrappedUv = false;
  float uTile = 0.0;
  float vTile = 0.0;
  if (uHasUvTex > 0.5) {
    vec4 uvSc = textureLod(uUvTex, uvVol, 0.0) * 2.0 - 1.0;
    if (length(uvSc.xy) <= 0.28 || length(uvSc.zw) <= 0.28) {
      uvSc = texelFetch(uUvTex, ic + uAtlasOrigin, 0) * 2.0 - 1.0;
    }
    if (length(uvSc.xy) > 0.28 && length(uvSc.zw) > 0.28) {
      hasWrappedUv = true;
      uTile = fract(atan(uvSc.y, uvSc.x) * 0.15915494);
      vTile = fract(atan(uvSc.w, uvSc.z) * 0.15915494);

      if (effStr > 0.01) {
        vec3 baseU = tangU;
        vec3 baseV = tangV;
        vec4 uvDx = textureLod(uUvTex, volToAtlasUv(hp + baseU * 0.45), 0.0) * 2.0 - 1.0;
        vec4 uvDy = textureLod(uUvTex, volToAtlasUv(hp + baseV * 0.45), 0.0) * 2.0 - 1.0;
        if (length(uvDx.xy) > 0.35 && length(uvDy.xy) > 0.35) {
          float duDx = uvDx.y * uvSc.x - uvDx.x * uvSc.y;
          float duDy = uvDy.y * uvSc.x - uvDy.x * uvSc.y;
          vec2 gU = vec2(duDx, duDy);
          if (dot(gU, gU) > 1e-5) {
            tangU = normalize(baseU * gU.x + baseV * gU.y);
          }
        }
        if (length(uvDx.zw) > 0.35 && length(uvDy.zw) > 0.35) {
          float dvDx = uvDx.w * uvSc.z - uvDx.z * uvSc.w;
          float dvDy = uvDy.w * uvSc.z - uvDy.z * uvSc.w;
          vec2 gV = vec2(dvDx, dvDy);
          if (dot(gV, gV) > 1e-5) {
            tangV = normalize(baseU * gV.x + baseV * gV.y);
          }
        }
      }
    }
  }

  vec3 an = abs(nLoc);
  vec3 wTri = pow(an, vec3(4.0));
  wTri /= max(wTri.x + wTri.y + wTri.z, 1e-4);

  if (matId >= 24 && matId <= 48) {
    rough = 0.86;
    if (effStr > 0.01) {
      float uStag, vInRow, blkHash;
      if (hasWrappedUv) {
        float rowHalf = step(0.5, vTile);
        vInRow = fract(vTile * 2.0);
        float uShift = fract(uTile + rowHalf * 0.25);
        uStag = fract(uShift * 2.0);
        vec3 blkCenter = hp + tangU * ((0.5 - uStag) * 1.15) + tangV * ((0.5 - vInRow) * 0.75);
        float colIdx = floor(uShift * 2.0);
        blkHash = fract(vnoise3(blkCenter * 0.34) * 0.65 + hash31(vec3(colIdx * 3.1, rowHalf * 5.7, floor(blkCenter.z * 0.25) * 2.3)) * 0.55);
      } else {
        vec3 sp = hp * 0.72;
        float rowZ = floor(sp.z);
        float stag = mod(rowZ, 2.0) * 0.5;
        uStag = mix(fract(sp.x * 0.55 + stag), fract(sp.y * 0.55 + stag), step(an.y, an.x));
        vInRow = mix(fract(sp.z), fract(sp.y * 0.55), wTri.z);
        blkHash = hash31(vec3(floor(sp.x * 0.55 + stag), floor(sp.y * 0.55 + stag), rowZ));
      }
      float eU = min(uStag, 1.0 - uStag);
      float eV = min(vInRow, 1.0 - vInRow);
      float mortar = smoothstep(0.032, 0.078 + aaW, eU) * smoothstep(0.048, 0.115 + aaW, eV);
      float bevelLip = (smoothstep(0.84, 0.94, vInRow) - smoothstep(0.16, 0.06, vInRow)) * mortar;
      float bevelSide = (smoothstep(0.88, 0.96, uStag) - smoothstep(0.12, 0.04, uStag)) * mortar;
      float blkVar = (blkHash - 0.5) * 0.13;
      float grit = (vnoise3(hp * 2.15) - 0.5) * 0.08;
      albedo *= (1.0 + (blkVar + grit) * effStr) * mix(0.80, 1.03, mix(1.0, mortar, effStr));
      vec3 bump = tangU * (bevelSide * 0.34) + tangV * (bevelLip * 0.38);
      vec3 microG = vec3(
        vnoise3(hp * 2.0 + vec3(0.2, 0, 0)) - vnoise3(hp * 2.0 - vec3(0.2, 0, 0)),
        vnoise3(hp * 2.0 + vec3(0, 0.2, 0)) - vnoise3(hp * 2.0 - vec3(0, 0.2, 0)),
        vnoise3(hp * 2.0 + vec3(0, 0, 0.2)) - vnoise3(hp * 2.0 - vec3(0, 0, 0.2))
      ) * 0.14;
      nLoc = normalize(nLoc + (bump + microG) * effStr);
    }
  } else if (matId >= 56 && matId <= 80) {
    rough = 0.76;
    if (effStr > 0.01) {
      float uW = hasWrappedUv ? uTile * 2.0 : hp.x * 0.4;
      float vW = hasWrappedUv ? fract(vTile * 2.0) : fract(hp.z * 0.45);
      float grain = sin(uW * 12.0 + vnoise3(hp * 0.85) * 4.5) * 0.5 + 0.5;
      float seam = smoothstep(0.03, 0.09 + aaW, min(vW, 1.0 - vW));
      albedo *= mix(0.84, 1.06, mix(0.5, grain * seam, effStr));
      nLoc = normalize(nLoc + tangV * ((seam - 0.5) * 0.26 + (grain - 0.5) * 0.12) * effStr);
    }
  } else if (matId >= 88 && matId <= 112) {
    rough = 0.72;
    sss = 0.52;
    if (effStr > 0.01) {
      float fl = vnoise3(hp * 2.1);
      float fl2 = vnoise3(hp * 4.2 + 11.3);
      float cluster = smoothstep(0.28, 0.72, fl * 0.65 + fl2 * 0.35);
      albedo *= mix(0.82, 1.15, mix(0.5, cluster, effStr));
      vec3 leafG = vec3(fl - 0.5, fl2 - 0.5, (cluster - 0.5)) * (0.36 * effStr);
      nLoc = normalize(nLoc + leafG);
    }
  } else if (matId >= 120 && matId <= 144) {
    rough = 0.44;
    fresnelAmt = 0.12;
    if (effStr > 0.01) {
      float uR = hasWrappedUv ? fract(uTile * 2.0) : fract((hp.x + hp.y) * 0.42);
      float vR = hasWrappedUv ? fract(vTile * 2.0) : fract(hp.z * 0.65);
      float barrel = sin(uR * 3.14159265);
      float barrelSlope = cos(uR * 3.14159265);
      float lip = smoothstep(0.05, 0.14 + aaW, vR);
      vec3 tileCenter = hp + tangU * ((0.5 - uR) * 1.15) + tangV * ((0.5 - vR) * 1.15);
      float tVar = (vnoise3(tileCenter * 0.38) - 0.5) * 0.13;
      albedo *= (1.0 + tVar * effStr) * mix(0.82, 1.08, mix(0.5, (0.45 + 0.55 * barrel) * lip, effStr));
      vec3 tileN = tangU * (barrelSlope * 0.36) + tangV * ((vR < 0.14 ? -0.35 : 0.08));
      nLoc = normalize(nLoc + tileN * effStr);
    }
  } else if (matId >= 152 && matId <= 184) {
    rough = 0.24;
    metal = 0.88;
    fresnelAmt = 0.38;
    if (effStr > 0.01) {
      float brush = (vnoise3(hp * vec3(1.4, 1.4, 5.0)) - 0.5) * 0.10;
      float rivet = hasWrappedUv
        ? smoothstep(0.14 + aaW, 0.05, length(vec2(fract(uTile * 2.0) - 0.5, fract(vTile * 2.0) - 0.5)))
        : 0.0;
      albedo *= (1.0 + (brush + rivet * 0.14) * effStr);
    }
  } else if (matId >= 196 && matId <= 224) {
    rough = 0.08;
    metal = 0.16;
    fresnelAmt = 0.68;
    sss = 0.30;
  } else if (matId >= 232) {
    rough = 0.16;
    fresnelAmt = 0.48;
    sss = 0.85;
  } else if (effStr > 0.01) {
    float strata = sin(hp.z * 0.85 + vnoise3(hp * 0.25) * 3.5) * 0.5 + 0.5;
    float grit = (vnoise3(hp * 2.2) - 0.5) * 0.11;
    albedo *= (1.0 + grit * effStr) * mix(0.92, 1.06, mix(0.5, strata, effStr * 0.7));
    nLoc = normalize(nLoc + tangV * ((strata - 0.5) * 0.22 * effStr));
  }
}

void shadeSmoothSdfHit(
  vec3 hp, vec3 nLocIn, float pxVox, vec2 baseNdc, vec3 viewDirW, mat3 normalMat, vec3 sunLocal,
  bool doSelfShadow, float emisBoost, vec3 instTintLin, float treadShade,
  out vec3 outLin, out vec3 outWorldN, out float outEmis
) {
  vec3 nLoc = nLocIn;

  float curv = (uSdfIsFloat > 0.5)
    ? clamp((sampleSdf(hp + nLoc * 0.38) + sampleSdf(hp - nLoc * 0.38)) * 2.8, -1.0, 1.0)
    : 0.0;

  vec3 hpSample = clamp(unbendPos(hp - nLoc * 0.25), vec3(0.5), uVolSize - 0.5);
  vec3 uv = volToAtlasUv(hpSample);
  ivec3 ic = clamp(ivec3(floor(hpSample)), ivec3(0), ivec3(uVolSize) - 1);
  vec2 emMat = texelFetch(uEmisTex, ic + uAtlasOrigin, 0).rg;
  float ef = emMat.r;
  int matId = int(floor(emMat.g * 255.0 + 0.5));
  vec3 albedoLin = textureLod(uAlbedoTex, uv, 0.0).rgb;
  vec3 albedoNear = texelFetch(uAlbedoTex, ic + uAtlasOrigin, 0).rgb;
  float linMix = (matId == 0 || matId >= 232) ? 0.62 : 0.14;
  vec3 albedo = mix(albedoNear, albedoLin, linMix);

  float reliefWeight = uMicroRelief * clamp(1.0 - uStyleDial * 1.15, 0.0, 1.0);
  float rough, metal, sss, fresnelAmt;
  applyMaterialRelief(hpSample, uv, ic, pxVox, nLoc, albedo, matId, reliefWeight, rough, metal, sss, fresnelAmt);

  if (ef < 0.25) {
    albedo *= (1.0 + max(0.0, curv) * 0.10);
  }

  if (uStyleDial > 0.25) {
    vec3 an = abs(nLoc);
    vec3 snapN = (an.x >= an.y && an.x >= an.z) ? vec3(sign(nLoc.x), 0.0, 0.0)
      : (an.y >= an.z) ? vec3(0.0, sign(nLoc.y), 0.0)
      : vec3(0.0, 0.0, sign(nLoc.z));
    float snapT = smoothstep(0.25, 0.85, uStyleDial) * 0.72;
    nLoc = normalize(mix(nLoc, snapN, snapT));
  }

  vec3 worldN = normalize(normalMat * nLoc);
  float ao = (uSdfIsFloat > 0.5)
    ? computeSdfAo(hp, nLoc)
    : (uAoInAlpha > 0 ? clamp((textureLod(uAlbedoTex, uv, 0.0).a - 0.5) * 2.0, 0.0, 1.0) : textureLod(uNormalTex, uv, 0.0).a);
  ao = clamp(ao * (1.0 - max(0.0, -curv) * 0.24), 0.28, 1.0);

  vec3 worldPos = vec3(0.0);
  bool needWorldPos = (uShadowParams.x > 0.5 || uTiledLightCount > 0);
  if (needWorldPos) {
    float clipZ = dot(vVoxToClipZ, vec4(hp, 1.0));
    float clipW = dot(vVoxToClipW, vec4(hp, 1.0));
    vec4 wp4 = uInvViewProj * vec4(baseNdc, clipZ / clipW, 1.0);
    worldPos = wp4.xyz / wp4.w;
  }

  float mapVis = (uShadowParams.x > 0.5 && ef < 0.5 && uShadeStyle != 2)
    ? sampleShadowPcf(worldPos, worldN)
    : 1.0;

  float selfSh = 0.0;
  if (doSelfShadow && ef < 0.5 && uShadeStyle != 2 && dot(worldN, uSunDir) > -0.25) {
    float litSoft = traceSoftSdfShadow(hp + nLoc * 0.35, sunLocal);
    selfSh = 1.0 - litSoft;
  }

  vec3 baseLin = srgbToLin(clamp(albedo, 0.0, 1.0)) * instTintLin * mix(1.0, TREAD_SHADE, treadShade);
  ef = evalBlinkEmissive(ef, matId, baseLin);
  float nightW = max(0.0, (uTimeOfDay - 0.48) / 0.52);
  vec3 shaded = shadeVoxel(baseLin, worldN, ao, ef, selfSh, mapVis, false, emisBoost);

  float specMask = max(metal, smoothstep(0.36, 0.08, rough));
  if (specMask > 0.01) {
    float ndotl = max(0.0, dot(worldN, uSunDir));
    vec3 Hsun = normalize(uSunDir + viewDirW);
    float shin = mix(28.0, 110.0, 1.0 - rough);
    float sunVis = min(1.0 - selfSh * 0.85, mapVis);
    float sunSpec = pow(max(0.0, dot(worldN, Hsun)), shin) * sunVis * ndotl;
    vec3 specCol = mix(vec3(1.0, 0.98, 0.92), baseLin * 1.45, metal);
    shaded += specCol * sunSpec * specMask * 0.85 * (1.0 - nightW * 0.55);

    float fres = pow(1.0 - max(0.0, dot(worldN, viewDirW)), 3.6) * fresnelAmt * specMask;
    vec3 skyRim = mix(vec3(0.55, 0.78, 1.0), vec3(0.16, 0.36, 0.62), nightW);
    shaded += skyRim * fres * ao * 0.50;
  }

  if (uTiledLightCount > 0) {
    shaded += evalTiledLights(worldPos, worldN, viewDirW, rough, metal, baseLin) * mix(0.65, 1.0, ao);
  }

  outLin = shaded;
  outWorldN = worldN;
  outEmis = ef;
}
`;

const ENTITY_FOCUS_CUTOUT_GLSL = `
  bool inCutoutRim = false;
  if (vCutoutMask != 0 && uDebugOverlay == 0) {
    float cutoutKeep = 1.0;
    bool useSmoothCut = false;
    for (int fi = 0; fi < 8; fi++) {
      if ((vCutoutMask & (1 << fi)) == 0) continue;
      vec4 fScr = uFocusScreen[fi];
      if (fragDepth >= fScr.z - 0.0005) continue;
      vec4 fPar = uFocusParams[fi];
      vec2 rel = (gl_FragCoord.xy - fScr.xy) / max(vec2(fScr.w, fPar.x), vec2(1.0));
      float d = length(rel);
      if (d < 1.15) {
        inCutoutRim = true;
        float t = smoothstep(0.45, 1.08, d);
        float k = mix(fPar.y, 1.0, t);
        if (k < cutoutKeep) {
          cutoutKeep = k;
          useSmoothCut = fPar.z > 0.5;
        }
      }
    }
    if (cutoutKeep < 0.999) {
      if (useSmoothCut) {
        cov *= cutoutKeep;
        if (cov <= 0.004) discard;
      } else {
        float artPx = max(1.0, floor(min(uResolution.x, uResolution.y) / 360.0));
        ivec2 bp = ivec2(floor(gl_FragCoord.xy / artPx)) & 3;
        int b0 = (((bp.x ^ bp.y) & 1) << 1) | (bp.y & 1);
        int b1 = ((((bp.x >> 1) ^ (bp.y >> 1)) & 1) << 1) | ((bp.y >> 1) & 1);
        if (cutoutKeep <= float((b0 << 2) | b1) * 0.0625) discard;
      }
    }
  }
`;

function entityHeaderGlsl(variant: EntityShaderVariant): string {
  const isSdf = variant === "sdf";
  return `#version 300 es
precision highp float;
precision highp int;
precision highp sampler3D;

uniform sampler3D uAlbedoTex;
${isSdf ? "uniform sampler3D uSdfTex;\n" : ""}uniform sampler3D uNormalTex;
uniform sampler3D uEmisTex;
${isSdf ? "uniform sampler3D uUvTex;\n" : ""}
${SHADOW_MAP_SAMPLE_GLSL}
${TILED_LIGHTS_GLSL}

uniform vec2 uResolution;
uniform vec3 uVolSize;
uniform ivec3 uAtlasOrigin;
uniform vec3 uAtlasSize;
${isSdf ? "" : "uniform int uHasOccMips;\n"}uniform int uAoInAlpha;
uniform float uHasNormTex;
${isSdf ? "uniform float uSdfRange;\nuniform float uSdfIsFloat;\nuniform float uHasUvTex;\n" : ""}uniform mat4 uInvViewProj;
uniform vec3 uCamPos;

uniform int uStyle;           // 0=arcade-8bit, 1=hd-2d, 2=smooth-toy, 3=retro-raw, 4=miniature-daylight
${isSdf ? "" : "uniform float uSplitX;\n"}uniform int uShadeStyle;
uniform vec3 uSunDir;
uniform float uTimeOfDay;
uniform float uFogDensity;
${isSdf ? "uniform float uMicroRelief;\nuniform float uStyleDial;\n" : ""}uniform int uDebugOverlay;
uniform float uOverdrawUnit;

uniform int uFocusCount;
uniform vec4 uFocusScreen[8];
uniform vec4 uFocusParams[8];
uniform int uBlinkCount;
uniform vec4 uBlinkTable[16];
uniform float uTime;

flat in vec4 vVoxToClipZ;
flat in vec4 vVoxToClipW;
flat in vec4 vClipCol0;
flat in vec4 vClipCol1;
flat in vec4 vClipCol2;
flat in vec4 vClipCol3;
flat in vec4 vNorm0;
flat in vec3 vNorm1;
flat in vec3 vNorm2;
flat in vec4 vSunAndScale;
flat in vec4 vMeta;
flat in vec4 vFlags;
flat in vec4 vSliceBend;
flat in int vCutoutMask;

layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outAux;
`;
}

function buildVoxelEntityFs(isBent: boolean): string {
  const variant: EntityShaderVariant = isBent ? "voxelBent" : "voxel";
  const loopBody = isBent
    ? `
  vec2 bend = vSliceBend.zw;
  bool hasBend = dot(bend, bend) > 1e-5;
  int K = hasBend ? clamp(int(ceil(sqrt(2.0 * length(bend)))), 2, 6) : 1;
  float invK = 1.0 / float(K);
  int maxChordSteps = hasBend ? 160 : 512;
  vec3 bMin = vec3(min(vec2(0.0), bend), vSliceBend.x);
  vec3 bMax = vec3(uVolSize.xy + max(vec2(0.0), bend), vSliceBend.y);
  if (bMax.z <= bMin.z + 1e-4) discard;
  vec3 ubMin = vec3(0.0, 0.0, bMin.z);
  vec3 ubMax = vec3(uVolSize.x, uVolSize.y, bMax.z);
  ivec3 volI = ivec3(uVolSize);
  ivec3 cMin = ivec3(0, 0, clamp(int(floor(bMin.z + 1e-4)), 0, volI.z - 1));
  ivec3 cMax = ivec3(volI.x - 1, volI.y - 1, clamp(int(ceil(bMax.z - 1e-4)) - 1, 0, volI.z - 1));
  ivec3 mip2Max = max(volI >> 2, ivec3(1)) - 1;

  int sampleIdx = 0;
  bool rayActive = false;
  bool chordActive = false;
  int seg = 0;
  int chordSteps = 0;
  vec3 roV = vec3(0.0);
  vec3 rdV = vec3(0.0, 0.0, 1.0);
  float tEnter = 0.0;
  float tExit = 0.0;
  vec3 outerTmin = vec3(0.0);
  float tA = 0.0;
  float tB = 0.0;
  vec3 dq = vec3(0.0, 0.0, 1.0);
  vec3 invDq = vec3(1e20);
  vec3 pos = vec3(0.0);
  float ue = 0.0;
  float uCur = 0.0;
  float uSpan = 0.0;
  ivec3 cell = ivec3(0);
  ivec3 stepDir = ivec3(0);
  vec3 uDelta = vec3(0.0);
  vec3 uMax = vec3(1e20);
  vec3 faceN = vec3(0.0, 0.0, 1.0);
  ivec3 lastOccMacro = ivec3(-1);

  for (int iter = 0; iter < 4152; iter++) {
    if (!rayActive) {
      if (sampleIdx >= spp) break;
      vec2 off = getRgssOffset(sampleIdx, spp);
      sampleIdx++;
      vec4 delta = dVoxDx * off.x + dVoxDy * off.y;
      vec4 nearV = nearBase + delta; nearV /= nearV.w;
      vec4 farV  = farBase  + delta; farV  /= farV.w;
      roV = nearV.xyz;
      rdV = normalize(farV.xyz - roV);
      vec3 invD = vec3(
        abs(rdV.x) > 1e-6 ? 1.0 / rdV.x : 1e20,
        abs(rdV.y) > 1e-6 ? 1.0 / rdV.y : 1e20,
        abs(rdV.z) > 1e-6 ? 1.0 / rdV.z : 1e20
      );
      vec3 t0 = (bMin - roV) * invD;
      vec3 t1 = (bMax - roV) * invD;
      outerTmin = min(t0, t1);
      vec3 outerTmax = max(t0, t1);
      tEnter = max(max(outerTmin.x, outerTmin.y), max(outerTmin.z, 0.0));
      tExit = min(min(outerTmax.x, outerTmax.y), outerTmax.z);
      if (tExit <= tEnter + 1e-4) continue;
      seg = 0;
      rayActive = true;
      chordActive = false;
    }

    if (!chordActive) {
      if (seg >= K) {
        rayActive = false;
        if (sampleIdx >= spp) break;
        continue;
      }
      int curSeg = seg;
      seg++;
      tA = mix(tEnter, tExit, float(curSeg) * invK);
      tB = mix(tEnter, tExit, float(curSeg + 1) * invK);
      vec3 q0 = unbendPos(roV + rdV * tA);
      vec3 q1 = unbendPos(roV + rdV * tB);
      dq = q1 - q0;
      if (dot(dq, dq) < 1e-10) continue;

      invDq = vec3(
        abs(dq.x) > 1e-6 ? 1.0 / dq.x : 1e20,
        abs(dq.y) > 1e-6 ? 1.0 / dq.y : 1e20,
        abs(dq.z) > 1e-6 ? 1.0 / dq.z : 1e20
      );
      vec3 u0 = (ubMin - q0) * invDq;
      vec3 u1 = (ubMax - q0) * invDq;
      vec3 umin = min(u0, u1);
      vec3 umax = max(u0, u1);
      float uEnter = max(max(umin.x, umin.y), max(umin.z, 0.0));
      float uExit = min(min(umax.x, umax.y), min(umax.z, 1.0));
      if (uExit <= uEnter + 1e-5) continue;

      ue = uEnter + 1e-5;
      pos = q0 + dq * ue;
      cell = clamp(ivec3(floor(pos)), cMin, cMax);
      stepDir = ivec3(
        abs(dq.x) > 1e-6 ? (dq.x > 0.0 ? 1 : -1) : 0,
        abs(dq.y) > 1e-6 ? (dq.y > 0.0 ? 1 : -1) : 0,
        abs(dq.z) > 1e-6 ? (dq.z > 0.0 ? 1 : -1) : 0
      );
      uDelta = abs(invDq);
      vec3 nextB = vec3(cell) + max(vec3(stepDir), vec3(0.0));
      uMax = (nextB - pos) * invDq;
      if (stepDir.x == 0) uMax.x = 1e20;
      if (stepDir.y == 0) uMax.y = 1e20;
      if (stepDir.z == 0) uMax.z = 1e20;

      if (uEnter > 1e-5) {
        if (umin.x >= umin.y && umin.x >= umin.z) faceN = vec3(-float(stepDir.x), 0.0, 0.0);
        else if (umin.y >= umin.x && umin.y >= umin.z) faceN = vec3(0.0, -float(stepDir.y), 0.0);
        else faceN = vec3(0.0, 0.0, -float(stepDir.z));
      } else if (curSeg == 0 && tEnter > 1e-4) {
        if (outerTmin.x >= outerTmin.y && outerTmin.x >= outerTmin.z) faceN = vec3(-float(stepDir.x), 0.0, 0.0);
        else if (outerTmin.y >= outerTmin.x && outerTmin.y >= outerTmin.z) faceN = vec3(0.0, -float(stepDir.y), 0.0);
        else faceN = vec3(0.0, 0.0, -float(stepDir.z));
      } else {
        vec3 adq = abs(dq);
        if (adq.x >= adq.y && adq.x >= adq.z) faceN = vec3(-float(stepDir.x), 0.0, 0.0);
        else if (adq.y >= adq.z) faceN = vec3(0.0, -float(stepDir.y), 0.0);
        else faceN = vec3(0.0, 0.0, -float(stepDir.z));
      }

      uCur = 0.0;
      uSpan = uExit - ue;
      lastOccMacro = ivec3(-1);
      chordSteps = 0;
      chordActive = true;
    }

    if (uHasOccMips > 0) {
      ivec3 macro = min(cell >> 2, mip2Max);
      if (macro != lastOccMacro) {
        if (texelFetch(uAlbedoTex, macro, 2).a < 0.5) {
          ivec3 mb0 = macro << 2;
          ivec3 mb1 = ivec3(
            macro.x == mip2Max.x ? volI.x : (macro.x + 1) << 2,
            macro.y == mip2Max.y ? volI.y : (macro.y + 1) << 2,
            macro.z == mip2Max.z ? volI.z : (macro.z + 1) << 2
          );
          vec3 mExitB = vec3(
            stepDir.x > 0 ? float(mb1.x) : float(mb0.x),
            stepDir.y > 0 ? float(mb1.y) : float(mb0.y),
            stepDir.z > 0 ? float(mb1.z) : float(mb0.z)
          );
          vec3 uMacro = (mExitB - pos) * invDq;
          if (stepDir.x == 0) uMacro.x = 1e20;
          if (stepDir.y == 0) uMacro.y = 1e20;
          if (stepDir.z == 0) uMacro.z = 1e20;
          float uSkip;
          if (uMacro.x <= uMacro.y && uMacro.x <= uMacro.z) {
            uSkip = uMacro.x;
            faceN = vec3(-float(stepDir.x), 0.0, 0.0);
            vec3 np = pos + dq * uSkip;
            cell = ivec3(
              stepDir.x > 0 ? mb1.x : mb0.x - 1,
              clamp(int(floor(np.y)), max(mb0.y, cMin.y), min(mb1.y - 1, cMax.y)),
              clamp(int(floor(np.z)), max(mb0.z, cMin.z), min(mb1.z - 1, cMax.z))
            );
          } else if (uMacro.y <= uMacro.z) {
            uSkip = uMacro.y;
            faceN = vec3(0.0, -float(stepDir.y), 0.0);
            vec3 np = pos + dq * uSkip;
            cell = ivec3(
              clamp(int(floor(np.x)), max(mb0.x, cMin.x), min(mb1.x - 1, cMax.x)),
              stepDir.y > 0 ? mb1.y : mb0.y - 1,
              clamp(int(floor(np.z)), max(mb0.z, cMin.z), min(mb1.z - 1, cMax.z))
            );
          } else {
            uSkip = uMacro.z;
            faceN = vec3(0.0, 0.0, -float(stepDir.z));
            vec3 np = pos + dq * uSkip;
            cell = ivec3(
              clamp(int(floor(np.x)), max(mb0.x, cMin.x), min(mb1.x - 1, cMax.x)),
              clamp(int(floor(np.y)), max(mb0.y, cMin.y), min(mb1.y - 1, cMax.y)),
              stepDir.z > 0 ? mb1.z : mb0.z - 1
            );
          }
          chordSteps++;
          uCur = max(uCur, uSkip);
          if (chordSteps >= maxChordSteps || uCur > uSpan || any(lessThan(cell, cMin)) || any(greaterThan(cell, cMax))) {
            chordActive = false;
            if (seg >= K) {
              rayActive = false;
              if (sampleIdx >= spp) break;
            }
          } else {
            vec3 nb = vec3(cell) + max(vec3(stepDir), vec3(0.0));
            uMax = (nb - pos) * invDq;
            if (stepDir.x == 0) uMax.x = 1e20;
            if (stepDir.y == 0) uMax.y = 1e20;
            if (stepDir.z == 0) uMax.z = 1e20;
          }
          continue;
        }
        lastOccMacro = macro;
      }
    }

    vec4 tex = texelFetch(uAlbedoTex, cell + uAtlasOrigin, 0);
    if (tex.a >= 0.5) {
      float uHit = clamp(ue + uCur, 0.0, 1.0);
      float tHit = mix(tA, tB, uHit);
      vec3 hitPos = roV + rdV * tHit;
      vec3 hitFaceN = faceN;
      if (hasBend) {
        float zn = clamp(hitPos.z / max(uVolSize.z, 1.0), 0.0, 1.0);
        float dzSlope = 2.0 * zn / max(uVolSize.z, 1.0);
        hitFaceN = normalize(vec3(faceN.xy, faceN.z - dot(bend, faceN.xy) * dzSlope));
      }
      bool sameCell = (cell == cCell && all(equal(hitFaceN, cFace)));
      if (!sameCell) {
        ivec3 atlasCell = cell + uAtlasOrigin;
        vec2 emMat = texelFetch(uEmisTex, atlasCell, 0).rg;
        cEmis = emMat.r;
        int matId = int(floor(emMat.g * 255.0 + 0.5));
        if (fastAlphaAo) {
          cWorldN = normalize(normalMat * hitFaceN);
          cAo = clamp((tex.a - 0.5) * 2.0, 0.0, 1.0);
        } else {
          vec4 na = texelFetch(uNormalTex, atlasCell, 0);
          vec3 smoothN = normalize(na.xyz * 2.0 - 1.0);
          vec3 nLoc = normalize(mix(hitFaceN, smoothN, uHasNormTex > 0.5 ? nBlend : 0.0));
          cWorldN = normalize(normalMat * nLoc);
          cAo = (uAoInAlpha > 0) ? clamp((tex.a - 0.5) * 2.0, 0.0, 1.0) : na.a;
        }
        cBaseLin = srgbToLin(tex.rgb) * instTintLin * mix(1.0, TREAD_SHADE, treadShade);
        cEmis = evalBlinkEmissive(cEmis, matId, cBaseLin);
        cShadedLin = shadeVoxel(cBaseLin, cWorldN, cAo, cEmis, 0.0, 1.0, isLegacy, emisBoost);
        cCell = cell;
        cFace = hitFaceN;
      }
      accLin += cShadedLin;
      accNorm += cWorldN;
      accEmis += cEmis;
      accBaseLin += cBaseLin;
      accAo += cAo;
      hits += 1.0;
      if (tHit < minT) {
        minT = tHit;
        bestVoxHit = hitPos;
        bestFaceN = hitFaceN;
      }
      rayActive = false;
      chordActive = false;
      if (sampleIdx >= spp) break;
      continue;
    }

    if (uMax.x <= uMax.y && uMax.x <= uMax.z) {
      uCur = uMax.x; cell.x += stepDir.x; uMax.x += uDelta.x;
      faceN = vec3(-float(stepDir.x), 0.0, 0.0);
    } else if (uMax.y <= uMax.z) {
      uCur = uMax.y; cell.y += stepDir.y; uMax.y += uDelta.y;
      faceN = vec3(0.0, -float(stepDir.y), 0.0);
    } else {
      uCur = uMax.z; cell.z += stepDir.z; uMax.z += uDelta.z;
      faceN = vec3(0.0, 0.0, -float(stepDir.z));
    }
    chordSteps++;
    if (chordSteps >= maxChordSteps || uCur > uSpan || any(lessThan(cell, cMin)) || any(greaterThan(cell, cMax))) {
      chordActive = false;
      if (seg >= K) {
        rayActive = false;
        if (sampleIdx >= spp) break;
      }
    }
  }
`
    : `
  vec3 bMin = vec3(0.0, 0.0, vSliceBend.x);
  vec3 bMax = vec3(uVolSize.xy, vSliceBend.y);
  if (bMax.z <= bMin.z + 1e-4) discard;
  ivec3 volI = ivec3(uVolSize);
  ivec3 cMin = ivec3(0, 0, clamp(int(floor(bMin.z + 1e-4)), 0, volI.z - 1));
  ivec3 cMax = ivec3(volI.x - 1, volI.y - 1, clamp(int(ceil(bMax.z - 1e-4)) - 1, 0, volI.z - 1));
  ivec3 mip2Max = max(volI >> 2, ivec3(1)) - 1;

  int sampleIdx = 0;
  bool rayActive = false;
  int raySteps = 0;
  vec3 rdV = vec3(0.0, 0.0, 1.0);
  vec3 invD = vec3(1e20);
  vec3 pos = vec3(0.0);
  float te = 0.0;
  float tCur = 0.0;
  ivec3 cell = ivec3(0);
  ivec3 stepDir = ivec3(0);
  vec3 tDelta = vec3(0.0);
  vec3 tMax = vec3(1e20);
  vec3 faceN = vec3(0.0, 0.0, 1.0);
  ivec3 lastOccMacro = ivec3(-1);

  for (int iter = 0; iter < 4104; iter++) {
    if (!rayActive) {
      if (sampleIdx >= spp) break;
      vec2 off = getRgssOffset(sampleIdx, spp);
      sampleIdx++;
      vec4 delta = dVoxDx * off.x + dVoxDy * off.y;
      vec4 nearV = nearBase + delta; nearV /= nearV.w;
      vec4 farV  = farBase  + delta; farV  /= farV.w;
      vec3 roV = nearV.xyz;
      rdV = normalize(farV.xyz - roV);
      invD = vec3(
        abs(rdV.x) > 1e-6 ? 1.0 / rdV.x : 1e20,
        abs(rdV.y) > 1e-6 ? 1.0 / rdV.y : 1e20,
        abs(rdV.z) > 1e-6 ? 1.0 / rdV.z : 1e20
      );
      vec3 t0 = (bMin - roV) * invD;
      vec3 t1 = (bMax - roV) * invD;
      vec3 tmin = min(t0, t1);
      vec3 tmax = max(t0, t1);
      float tEnter = max(max(tmin.x, tmin.y), max(tmin.z, 0.0));
      float tExit = min(min(tmax.x, tmax.y), tmax.z);
      if (tExit <= tEnter + 1e-4) continue;

      te = tEnter + 1e-4;
      pos = roV + rdV * te;
      cell = clamp(ivec3(floor(pos)), cMin, cMax);
      stepDir = ivec3(
        abs(rdV.x) > 1e-6 ? (rdV.x > 0.0 ? 1 : -1) : 0,
        abs(rdV.y) > 1e-6 ? (rdV.y > 0.0 ? 1 : -1) : 0,
        abs(rdV.z) > 1e-6 ? (rdV.z > 0.0 ? 1 : -1) : 0
      );
      tDelta = abs(invD);
      vec3 nextB = vec3(cell) + max(vec3(stepDir), vec3(0.0));
      tMax = (nextB - pos) * invD;
      if (stepDir.x == 0) tMax.x = 1e20;
      if (stepDir.y == 0) tMax.y = 1e20;
      if (stepDir.z == 0) tMax.z = 1e20;

      if (tmin.x >= tmin.y && tmin.x >= tmin.z) faceN = vec3(-float(stepDir.x), 0.0, 0.0);
      else if (tmin.y >= tmin.x && tmin.y >= tmin.z) faceN = vec3(0.0, -float(stepDir.y), 0.0);
      else faceN = vec3(0.0, 0.0, -float(stepDir.z));

      tCur = 0.0;
      lastOccMacro = ivec3(-1);
      raySteps = 0;
      rayActive = true;
    }

    if (uHasOccMips > 0) {
      ivec3 macro = min(cell >> 2, mip2Max);
      if (macro != lastOccMacro) {
        if (texelFetch(uAlbedoTex, macro, 2).a < 0.5) {
          ivec3 mb0 = macro << 2;
          ivec3 mb1 = ivec3(
            macro.x == mip2Max.x ? volI.x : (macro.x + 1) << 2,
            macro.y == mip2Max.y ? volI.y : (macro.y + 1) << 2,
            macro.z == mip2Max.z ? volI.z : (macro.z + 1) << 2
          );
          vec3 mExitB = vec3(
            stepDir.x > 0 ? float(mb1.x) : float(mb0.x),
            stepDir.y > 0 ? float(mb1.y) : float(mb0.y),
            stepDir.z > 0 ? float(mb1.z) : float(mb0.z)
          );
          vec3 tMacro = (mExitB - pos) * invD;
          if (stepDir.x == 0) tMacro.x = 1e20;
          if (stepDir.y == 0) tMacro.y = 1e20;
          if (stepDir.z == 0) tMacro.z = 1e20;
          float tSkip;
          if (tMacro.x <= tMacro.y && tMacro.x <= tMacro.z) {
            tSkip = tMacro.x;
            faceN = vec3(-float(stepDir.x), 0.0, 0.0);
            vec3 np = pos + rdV * tSkip;
            cell = ivec3(
              stepDir.x > 0 ? mb1.x : mb0.x - 1,
              clamp(int(floor(np.y)), max(mb0.y, cMin.y), min(mb1.y - 1, cMax.y)),
              clamp(int(floor(np.z)), max(mb0.z, cMin.z), min(mb1.z - 1, cMax.z))
            );
          } else if (tMacro.y <= tMacro.z) {
            tSkip = tMacro.y;
            faceN = vec3(0.0, -float(stepDir.y), 0.0);
            vec3 np = pos + rdV * tSkip;
            cell = ivec3(
              clamp(int(floor(np.x)), max(mb0.x, cMin.x), min(mb1.x - 1, cMax.x)),
              stepDir.y > 0 ? mb1.y : mb0.y - 1,
              clamp(int(floor(np.z)), max(mb0.z, cMin.z), min(mb1.z - 1, cMax.z))
            );
          } else {
            tSkip = tMacro.z;
            faceN = vec3(0.0, 0.0, -float(stepDir.z));
            vec3 np = pos + rdV * tSkip;
            cell = ivec3(
              clamp(int(floor(np.x)), max(mb0.x, cMin.x), min(mb1.x - 1, cMax.x)),
              clamp(int(floor(np.y)), max(mb0.y, cMin.y), min(mb1.y - 1, cMax.y)),
              stepDir.z > 0 ? mb1.z : mb0.z - 1
            );
          }
          raySteps++;
          if (raySteps >= 512 || any(lessThan(cell, cMin)) || any(greaterThan(cell, cMax))) {
            rayActive = false;
            if (sampleIdx >= spp) break;
          } else {
            tCur = max(tCur, tSkip);
            vec3 nb = vec3(cell) + max(vec3(stepDir), vec3(0.0));
            tMax = (nb - pos) * invD;
            if (stepDir.x == 0) tMax.x = 1e20;
            if (stepDir.y == 0) tMax.y = 1e20;
            if (stepDir.z == 0) tMax.z = 1e20;
          }
          continue;
        }
        lastOccMacro = macro;
      }
    }

    vec4 tex = texelFetch(uAlbedoTex, cell + uAtlasOrigin, 0);
    if (tex.a >= 0.5) {
      float tHit = te + tCur;
      vec3 hitPos = pos + rdV * tCur;
      bool sameCell = (cell == cCell && all(equal(faceN, cFace)));
      if (!sameCell) {
        ivec3 atlasCell = cell + uAtlasOrigin;
        vec2 emMat = texelFetch(uEmisTex, atlasCell, 0).rg;
        cEmis = emMat.r;
        int matId = int(floor(emMat.g * 255.0 + 0.5));
        if (fastAlphaAo) {
          cWorldN = normalize(normalMat * faceN);
          cAo = clamp((tex.a - 0.5) * 2.0, 0.0, 1.0);
        } else {
          vec4 na = texelFetch(uNormalTex, atlasCell, 0);
          vec3 smoothN = normalize(na.xyz * 2.0 - 1.0);
          vec3 nLoc = normalize(mix(faceN, smoothN, uHasNormTex > 0.5 ? nBlend : 0.0));
          cWorldN = normalize(normalMat * nLoc);
          cAo = (uAoInAlpha > 0) ? clamp((tex.a - 0.5) * 2.0, 0.0, 1.0) : na.a;
        }
        cBaseLin = srgbToLin(tex.rgb) * instTintLin * mix(1.0, TREAD_SHADE, treadShade);
        cEmis = evalBlinkEmissive(cEmis, matId, cBaseLin);
        cShadedLin = shadeVoxel(cBaseLin, cWorldN, cAo, cEmis, 0.0, 1.0, isLegacy, emisBoost);
        cCell = cell;
        cFace = faceN;
      }
      accLin += cShadedLin;
      accNorm += cWorldN;
      accEmis += cEmis;
      accBaseLin += cBaseLin;
      accAo += cAo;
      hits += 1.0;
      if (tHit < minT) {
        minT = tHit;
        bestVoxHit = hitPos;
        bestFaceN = faceN;
      }
      rayActive = false;
      if (sampleIdx >= spp) break;
      continue;
    }

    if (tMax.x <= tMax.y && tMax.x <= tMax.z) {
      tCur = tMax.x; cell.x += stepDir.x; tMax.x += tDelta.x;
      faceN = vec3(-float(stepDir.x), 0.0, 0.0);
    } else if (tMax.y <= tMax.z) {
      tCur = tMax.y; cell.y += stepDir.y; tMax.y += tDelta.y;
      faceN = vec3(0.0, -float(stepDir.y), 0.0);
    } else {
      tCur = tMax.z; cell.z += stepDir.z; tMax.z += tDelta.z;
      faceN = vec3(0.0, 0.0, -float(stepDir.z));
    }
    raySteps++;
    if (raySteps >= 512 || any(lessThan(cell, cMin)) || any(greaterThan(cell, cMax))) {
      rayActive = false;
      if (sampleIdx >= spp) break;
    }
  }
`;

  return `${entityHeaderGlsl(variant)}
${ENTITY_COMMON_HELPERS_GLSL}
${isBent ? ENTITY_UNBEND_GLSL : ""}
${ENTITY_LOCAL_SHADOW_GLSL}

void main() {
  if (uDebugOverlay == 5) {
    outColor = vec4(0.0, uOverdrawUnit, 0.0, 1.0);
    outAux = vec4(0.0);
    return;
  }
  int flagsBits = int(vFlags.x + 0.5);
  bool doSelfShadow = (flagsBits & 1) != 0;
  bool outlineOn = (flagsBits & 2) != 0;
  int iModeA = (flagsBits >> 2) & 3;
  int iModeB = (flagsBits >> 4) & 3;
  int tintPacked = int(vFlags.y + 0.5);
  vec3 instTintSrgb = vec3(
    float(tintPacked & 127),
    float((tintPacked >> 7) & 127),
    float((tintPacked >> 14) & 127)
  ) / 127.0;
  vec3 instTintLin = srgbToLin(instTintSrgb);
  float hitFlash = clamp(vFlags.z, 0.0, 1.0);
  float instAlpha = clamp(vFlags.w, 0.0, 1.0);
  if (instAlpha <= 0.004) discard;

  int mode = (uSplitX >= 0.0 && (gl_FragCoord.x / uResolution.x) < uSplitX) ? iModeA : iModeB;
  bool isLegacy = (mode == 0);
  int spp = (isLegacy || uDebugOverlay >= 4) ? 1 : int(vMeta.w + 0.5);
  float objIdNorm = vMeta.x;
  float emisBoost = vMeta.y;
  float normSmooth = vMeta.z;
  float treadShade = vNorm0.w;
  vec3 sunLocal = vSunAndScale.xyz;
  float voxWorldScale = vSunAndScale.w;
  mat3 normalMat = mat3(vNorm0.xyz, vNorm1, vNorm2);

  vec2 basePx = gl_FragCoord.xy;
  if (isLegacy) {
    float blk = max(3.0, floor(min(uResolution.x, uResolution.y) / 145.0));
    basePx = (floor(basePx / blk) + 0.5) * blk;
  }

  vec2 baseNdc = (basePx / uResolution) * 2.0 - 1.0;
  vec4 xyBase = vClipCol0 * baseNdc.x + vClipCol1 * baseNdc.y + vClipCol3;
  vec4 nearBase = xyBase - vClipCol2;
  vec4 farBase  = xyBase + vClipCol2;
  vec4 dVoxDx   = vClipCol0 * (2.0 / uResolution.x);
  vec4 dVoxDy   = vClipCol1 * (2.0 / uResolution.y);

  vec3 accLin = vec3(0.0);
  vec3 accNorm = vec3(0.0);
  vec3 accBaseLin = vec3(0.0);
  float accAo = 0.0;
  float accEmis = 0.0;
  float hits = 0.0;
  float minT = 1e20;
  vec3 bestVoxHit = vec3(0.0);
  vec3 bestFaceN = vec3(0.0, 0.0, 1.0);

  ivec3 cCell = ivec3(-1);
  vec3 cFace = vec3(0.0);
  vec3 cBaseLin = vec3(0.0);
  vec3 cWorldN = vec3(0.0, 1.0, 0.0);
  float cAo = 1.0;
  float cEmis = 0.0;
  vec3 cShadedLin = vec3(0.0);
  float nBlend = (normSmooth >= 0.0) ? clamp(normSmooth, 0.0, 1.0) : ((uStyle == 0 || uStyle == 3 || uStyle == 4 || isLegacy) ? 0.24 : 0.45);
  bool fastAlphaAo = (uAoInAlpha > 0 && (nBlend <= 0.001 || uHasNormTex < 0.5));
${loopBody}
  if (hits < 0.5) discard;

  float cov = (hits / float(spp)) * instAlpha;
  vec3 avgLin = accLin / hits;
  vec3 avgN = normalize(accNorm / hits);
  float avgEm = accEmis / hits;
  float worldDist = minT * voxWorldScale;

  vec4 bvh = vec4(bestVoxHit, 1.0);
  float bestNdcZ = dot(vVoxToClipZ, bvh) / dot(vVoxToClipW, bvh);
  float fragDepth = clamp(bestNdcZ * 0.5 + 0.5, 0.0, 0.99997);

  // Focus cutout translucency / art-pixel Bayer 4x4 dissolve (0 cost when vCutoutMask == 0!)
${ENTITY_FOCUS_CUTOUT_GLSL}
  bool arcade = (uStyle == 0 || uStyle == 3);
  bool miniDay = (uStyle == 4);

  if (!isLegacy) {
    float selfSh = 0.0;
    if (doSelfShadow && minT < 1e19 && avgEm < 0.5 && uShadeStyle != 2 && dot(avgN, uSunDir) > -0.28) {
      vec3 shOrig = ${isBent ? "unbendPos(bestVoxHit)" : "bestVoxHit"} + bestFaceN * 0.08;
      selfSh = traceLocalShadow(shOrig, sunLocal) ? 1.0 : 0.0;
    }

    vec3 worldPos = vec3(0.0);
    if (uShadowParams.x > 0.5 || uTiledLightCount > 0) {
      vec4 wp4 = uInvViewProj * vec4(baseNdc, bestNdcZ, 1.0);
      worldPos = wp4.xyz / wp4.w;
    }

    float mapVis = (uShadowParams.x > 0.5 && avgEm < 0.5 && uShadeStyle != 2)
      ? sampleShadowPcf(worldPos, avgN)
      : 1.0;

    if (avgEm < 0.5 && uShadeStyle != 2) {
      float sunShadow = max(selfSh * (miniDay ? 0.62 : 0.85), 1.0 - mapVis);
      if (sunShadow > 0.001) {
        float sunFacing = smoothstep(-0.24, 0.25, dot(avgN, uSunDir));
        float shAmt = sunShadow * sunFacing * (1.0 - avgEm * 0.9);
        vec3 shTintSrgb = miniDay ? vec3(0.68, 0.72, 0.82) : vec3(0.56, 0.63, 0.78);
        avgLin = mix(avgLin, avgLin * srgbToLin(shTintSrgb), shAmt);
      }
    }

    if (uTiledLightCount > 0) {
      vec3 viewDirW = computeViewDirW(baseNdc);
      avgLin += evalTiledLights(worldPos, avgN, viewDirW, 0.78, 0.0, accBaseLin / hits) * mix(0.65, 1.0, accAo / hits);
    }
  }

  float sunsetW = max(0.0, 1.0 - abs(uTimeOfDay - 0.5) * 2.4);
  float nightW = max(0.0, (uTimeOfDay - 0.48) / 0.52);
  vec3 dayHor = miniDay ? vec3(0.89, 0.89, 0.88) : (arcade ? vec3(0.66, 0.86, 0.99) : vec3(0.76, 0.89, 0.98));
  vec3 horCol = mix(mix(dayHor, vec3(0.99, 0.56, 0.34), sunsetW), vec3(0.08, 0.13, 0.26), nightW);
  float fogStart = arcade || miniDay ? 115.0 : 45.0;
  float fogT = uFogDensity <= 0.001
    ? 0.0
    : clamp(1.0 - exp(-pow(max(0.0, worldDist - fogStart) * (arcade ? 0.0040 : 0.0046) * uFogDensity, 1.6)), 0.0, 0.92);
  vec3 finalSrgb = mix(linToSrgb(avgLin), horCol, fogT * (1.0 - avgEm * 0.7));
  if (hitFlash > 0.001) {
    finalSrgb = mix(finalSrgb, vec3(1.0), hitFlash);
  }

  if (uDebugOverlay == 1) finalSrgb = avgN * 0.5 + 0.5;
  else if (uDebugOverlay == 2) finalSrgb = vec3(clamp(1.0 - worldDist / 220.0, 0.0, 1.0));
  else if (uDebugOverlay == 3) finalSrgb = vec3(fract(objIdNorm * 7.3), fract(objIdNorm * 13.7), fract(objIdNorm * 23.1));

  gl_FragDepth = fragDepth;

  if (uDebugOverlay == 4) {
    outColor = vec4(uOverdrawUnit, 0.0, 0.0, 1.0);
    outAux = vec4(0.0);
    return;
  }

  outColor = vec4(finalSrgb, cov);
  float bloomSignal = clamp((avgEm - 0.34) * 1.52, 0.0, 1.0);
  outAux = vec4((outlineOn && !inCutoutRim) ? objIdNorm : 0.0, bloomSignal, isLegacy ? 1.0 : 0.0, cov);
}`;
}

function buildSdfEntityFs(): string {
  return `${entityHeaderGlsl("sdf")}
${ENTITY_COMMON_HELPERS_GLSL}
${ENTITY_UNBEND_GLSL}
${ENTITY_SDF_HELPERS_GLSL}

void main() {
  if (uDebugOverlay == 5) {
    outColor = vec4(0.0, uOverdrawUnit, 0.0, 1.0);
    outAux = vec4(0.0);
    return;
  }
  int flagsBits = int(vFlags.x + 0.5);
  bool doSelfShadow = (flagsBits & 1) != 0;
  bool outlineOn = (flagsBits & 2) != 0;
  int tintPacked = int(vFlags.y + 0.5);
  vec3 instTintSrgb = vec3(
    float(tintPacked & 127),
    float((tintPacked >> 7) & 127),
    float((tintPacked >> 14) & 127)
  ) / 127.0;
  vec3 instTintLin = srgbToLin(instTintSrgb);
  float hitFlash = clamp(vFlags.z, 0.0, 1.0);
  float instAlpha = clamp(vFlags.w, 0.0, 1.0);
  if (instAlpha <= 0.004) discard;

  int spp = (uDebugOverlay >= 4) ? 1 : int(vMeta.w + 0.5);
  float objIdNorm = vMeta.x;
  float emisBoost = vMeta.y;
  float treadShade = vNorm0.w;
  vec3 sunLocal = vSunAndScale.xyz;
  float voxWorldScale = vSunAndScale.w;
  mat3 normalMat = mat3(vNorm0.xyz, vNorm1, vNorm2);

  vec2 baseNdc = (gl_FragCoord.xy / uResolution) * 2.0 - 1.0;
  vec4 xyBase = vClipCol0 * baseNdc.x + vClipCol1 * baseNdc.y + vClipCol3;
  vec4 nearBase = xyBase - vClipCol2;
  vec4 farBase  = xyBase + vClipCol2;
  vec4 dVoxDx   = vClipCol0 * (2.0 / uResolution.x);
  vec4 dVoxDy   = vClipCol1 * (2.0 / uResolution.y);

  vec2 bend = vSliceBend.zw;
  vec3 sdfBMin = vec3(min(vec2(0.0), bend) - 0.35, vSliceBend.x - 0.25);
  vec3 sdfBMax = vec3(uVolSize.xy + max(vec2(0.0), bend) + 0.35, vSliceBend.y + 0.25);
  if (sdfBMax.z <= sdfBMin.z + 1e-4) discard;
  float sdfStepMul = 0.78 / (1.0 + length(bend) * 2.0 / max(uVolSize.z, 1.0));

  vec3 ro0 = nearBase.xyz / nearBase.w;
  vec3 far0 = farBase.xyz / farBase.w;
  vec3 rd0 = normalize(far0 - ro0);

  vec4 nX = nearBase + dVoxDx; nX /= nX.w;
  vec4 fX = farBase  + dVoxDx; fX /= fX.w;
  vec3 rdX = normalize(fX.xyz - nX.xyz);
  vec4 nY = nearBase + dVoxDy; nY /= nY.w;
  vec4 fY = farBase  + dVoxDy; fY /= fY.w;
  vec3 rdY = normalize(fY.xyz - nY.xyz);

  float tEst = max(1.0, dot(uVolSize * 0.5 - ro0, rd0));
  float pxVoxEst = max(
    length((nX.xyz + rdX * tEst) - (ro0 + rd0 * tEst)),
    length((nY.xyz + rdY * tEst) - (ro0 + rd0 * tEst))
  );

  float hits = 0.0;
  float minT = 1e20;
  float maxT = -1.0;
  vec3 bestVoxHit = vec3(0.0);
  vec3 farHp = vec3(0.0);

  bool hit0 = false;
  float t0 = 1e20;
  vec3 hp0 = vec3(0.0);
  float minD0 = 1e9;
  bool nearMiss0 = false;
  vec3 nLoc0 = vec3(0.0, 0.0, 1.0);
  bool hasNLoc0 = false;
  float pxBest = pxVoxEst;
  bool usedFastCenter = false;

  int sampleIdx = -1;
  bool rayActive = false;
  int bisectLeft = 0;
  float bLo = 0.0;
  float bHi = 0.0;
  vec3 rRo = ro0;
  vec3 rRd = rd0;
  float rNearThresh = 0.0;
  float rS = 0.0;
  float rSPrev = 0.0;
  float rDPrev = 1e9;
  float rExit = 0.0;
  int rSteps = 0;

  for (int iter = 0; iter < 900; iter++) {
    if (bisectLeft > 0) {
      float mid = 0.5 * (bLo + bHi);
      if (sampleSdf(rRo + rRd * mid) <= 0.0) bHi = mid;
      else bLo = mid;
      bisectLeft--;
      if (bisectLeft > 0) continue;

      vec3 hpHit = rRo + rRd * bHi;
      if (sampleIdx < 0) {
        hit0 = true;
        t0 = bHi;
        hp0 = hpHit;
        if (spp <= 1) {
          hits = 1.0;
          minT = t0;
          bestVoxHit = hp0;
          break;
        }
        vec3 dxAtT = (nX.xyz + rdX * t0) - hp0;
        vec3 dyAtT = (nY.xyz + rdY * t0) - hp0;
        pxBest = max(length(dxAtT), length(dyAtT));
        nLoc0 = computeSdfNormal(hp0);
        hasNLoc0 = true;
        bool needSub = nearMiss0;
        float ndr = dot(rd0, nLoc0);
        if (abs(ndr) < 0.36) {
          needSub = true;
        } else if (!needSub) {
          vec3 tStepX = (dxAtT - rd0 * (dot(dxAtT, nLoc0) / ndr)) * 0.62;
          vec3 tStepY = (dyAtT - rd0 * (dot(dyAtT, nLoc0) / ndr)) * 0.62;
          float edgeLim = pxBest * 0.14 + 0.08;
          if (
            abs(sampleSdf(hp0 + tStepX)) > edgeLim ||
            abs(sampleSdf(hp0 - tStepX)) > edgeLim ||
            abs(sampleSdf(hp0 + tStepY)) > edgeLim ||
            abs(sampleSdf(hp0 - tStepY)) > edgeLim
          ) {
            needSub = true;
          }
        }
        if (!needSub) {
          hits = float(spp);
          minT = t0;
          bestVoxHit = hp0;
          usedFastCenter = true;
          break;
        }
        sampleIdx = 0;
        rayActive = false;
        continue;
      } else {
        hits += 1.0;
        if (bHi < minT) {
          minT = bHi;
          bestVoxHit = hpHit;
        }
        if (bHi > maxT) {
          maxT = bHi;
          farHp = hpHit;
        }
        sampleIdx++;
        rayActive = false;
        if (sampleIdx >= spp) break;
        continue;
      }
    }

    if (!rayActive) {
      if (sampleIdx >= spp) break;
      if (sampleIdx < 0) {
        rRo = ro0;
        rRd = rd0;
        rNearThresh = pxVoxEst * 2.1 + 0.55;
      } else {
        vec2 off = getRgssOffset(sampleIdx, spp);
        vec4 delta = dVoxDx * off.x + dVoxDy * off.y;
        vec4 nearV = nearBase + delta; nearV /= nearV.w;
        vec4 farV  = farBase  + delta; farV  /= farV.w;
        rRo = nearV.xyz;
        rRd = normalize(farV.xyz - rRo);
        rNearThresh = 0.0;
      }
      vec3 invD = 1.0 / mix(rRd, vec3(1e-6), lessThan(abs(rRd), vec3(1e-6)));
      vec3 t0v = (sdfBMin - rRo) * invD;
      vec3 t1v = (sdfBMax - rRo) * invD;
      float tEnter = max(max(min(t0v.x, t1v.x), min(t0v.y, t1v.y)), max(min(t0v.z, t1v.z), 0.0));
      rExit = min(min(max(t0v.x, t1v.x), max(t0v.y, t1v.y)), max(t0v.z, t1v.z));
      if (rExit <= tEnter + 1e-4) {
        if (sampleIdx < 0) break;
        sampleIdx++;
        if (sampleIdx >= spp) break;
        continue;
      }
      rS = tEnter;
      rSPrev = tEnter;
      rDPrev = 1e9;
      rSteps = 0;
      rayActive = true;
    }

    float d = sampleSdf(rRo + rRd * rS);
    if (sampleIdx < 0) {
      minD0 = min(minD0, d);
      if (d > rDPrev + 0.025 && rDPrev < rNearThresh) {
        nearMiss0 = true;
      }
    }
    if (d <= 0.015) {
      bLo = rSPrev;
      bHi = rS;
      bisectLeft = 4;
      continue;
    }
    rDPrev = d;
    rSPrev = rS;
    rS += max(d * sdfStepMul, 0.08);
    rSteps++;
    if (rSteps >= 96 || rS > rExit) {
      if (sampleIdx < 0) {
        if (spp <= 1 || minD0 >= pxVoxEst * 2.2 + 0.65) break;
        sampleIdx = 0;
        rayActive = false;
      } else {
        sampleIdx++;
        rayActive = false;
        if (sampleIdx >= spp) break;
      }
    }
  }

  if (hits < 0.5) discard;

  vec3 viewDirW = computeViewDirW(baseNdc);
  if (!usedFastCenter) {
    vec3 dxBest = (nX.xyz + rdX * minT) - bestVoxHit;
    vec3 dyBest = (nY.xyz + rdY * minT) - bestVoxHit;
    pxBest = max(length(dxBest), length(dyBest));
  }
  bool doFar = (!usedFastCenter && spp > 1 && hits > 1.5 && (maxT - minT) > pxBest * 2.5);

  vec3 cNear = vec3(0.0); vec3 wNear = vec3(0.0, 1.0, 0.0); float eNear = 0.0;
  vec3 cFar = vec3(0.0);  vec3 wFar = vec3(0.0, 1.0, 0.0);  float eFar = 0.0;

  for (int sp = 0; sp < 2; sp++) {
    if (sp == 1 && !doFar) break;
    vec3 shHp = (sp == 0) ? bestVoxHit : farHp;
    vec3 shN = (sp == 0 && hasNLoc0 && length(bestVoxHit - hp0) < 0.05)
      ? nLoc0
      : computeSdfNormal(shHp);
    vec3 shLin; vec3 shWN; float shEm;
    shadeSmoothSdfHit(
      shHp, shN, pxBest, baseNdc, viewDirW, normalMat, sunLocal,
      doSelfShadow, emisBoost, instTintLin, treadShade,
      shLin, shWN, shEm
    );
    if (sp == 0) {
      cNear = shLin; wNear = shWN; eNear = shEm;
    } else {
      cFar = shLin; wFar = shWN; eFar = shEm;
    }
  }

  vec3 avgLin;
  vec3 avgN;
  float avgEm;
  if (doFar) {
    float fgW = (hit0 && abs(t0 - minT) < abs(t0 - maxT)) ? 0.62 : 0.38;
    avgLin = mix(cFar, cNear, fgW);
    avgN = normalize(mix(wFar, wNear, fgW));
    avgEm = mix(eFar, eNear, fgW);
  } else {
    avgLin = cNear;
    avgN = wNear;
    avgEm = eNear;
  }

  float cov = (hits / float(spp)) * instAlpha;
  float worldDist = minT * voxWorldScale;

  vec4 bvh = vec4(bestVoxHit, 1.0);
  float bestNdcZ = dot(vVoxToClipZ, bvh) / dot(vVoxToClipW, bvh);
  float fragDepth = clamp(bestNdcZ * 0.5 + 0.5, 0.0, 0.99997);

  // Focus cutout translucency / art-pixel Bayer 4x4 dissolve (0 cost when vCutoutMask == 0!)
${ENTITY_FOCUS_CUTOUT_GLSL}
  bool arcade = (uStyle == 0 || uStyle == 3);
  bool miniDay = (uStyle == 4);
  float sunsetW = max(0.0, 1.0 - abs(uTimeOfDay - 0.5) * 2.4);
  float nightW = max(0.0, (uTimeOfDay - 0.48) / 0.52);
  vec3 dayHor = miniDay ? vec3(0.89, 0.89, 0.88) : (arcade ? vec3(0.66, 0.86, 0.99) : vec3(0.76, 0.89, 0.98));
  vec3 horCol = mix(mix(dayHor, vec3(0.99, 0.56, 0.34), sunsetW), vec3(0.08, 0.13, 0.26), nightW);
  float fogStart = arcade || miniDay ? 115.0 : 45.0;
  float fogT = uFogDensity <= 0.001
    ? 0.0
    : clamp(1.0 - exp(-pow(max(0.0, worldDist - fogStart) * (arcade ? 0.0040 : 0.0046) * uFogDensity, 1.6)), 0.0, 0.92);
  vec3 finalSrgb = mix(linToSrgb(avgLin), horCol, fogT * (1.0 - avgEm * 0.7));
  if (hitFlash > 0.001) {
    finalSrgb = mix(finalSrgb, vec3(1.0), hitFlash);
  }

  if (uDebugOverlay == 1) finalSrgb = avgN * 0.5 + 0.5;
  else if (uDebugOverlay == 2) finalSrgb = vec3(clamp(1.0 - worldDist / 220.0, 0.0, 1.0));
  else if (uDebugOverlay == 3) finalSrgb = vec3(fract(objIdNorm * 7.3), fract(objIdNorm * 13.7), fract(objIdNorm * 23.1));

  gl_FragDepth = fragDepth;

  if (uDebugOverlay == 4) {
    outColor = vec4(uOverdrawUnit, 0.0, 0.0, 1.0);
    outAux = vec4(0.0);
    return;
  }

  outColor = vec4(finalSrgb, cov);
  float bloomSignal = clamp((avgEm - 0.34) * 1.52, 0.0, 1.0);
  outAux = vec4((outlineOn && !inCutoutRim) ? objIdNorm : 0.0, bloomSignal, 0.0, cov);
}`;
}

export function buildEntityObbFs(variant: EntityShaderVariant): string {
  if (variant === "sdf") return buildSdfEntityFs();
  return buildVoxelEntityFs(variant === "voxelBent");
}

export const ENTITY_OBB_FS: string = buildEntityObbFs("voxel");

export const SHADOW_OBB_VS = `#version 300 es
precision highp float;
precision highp int;

layout(location = 0) in vec3 aUnitPos;
layout(location = 1) in vec4 aPosScaleX;
layout(location = 2) in vec4 aRotQuat;
layout(location = 3) in vec4 aScaleYZMeta;
layout(location = 4) in vec4 aFlags;
layout(location = 5) in vec4 aSliceSway;
layout(location = 6) in vec4 aExtra;

uniform mat4 uViewProj;
uniform mat4 uInvViewProj;
uniform vec3 uVolSize;
uniform vec3 uAssetPivot;
uniform float uVoxelScale;
uniform float uTreadCutHeight;
uniform vec4 uFrustumPlanes[6];
uniform float uUseVsFrustum;

${WIND_EVAL_GLSL}
${TRS_HELPERS_GLSL}

flat out vec4 vVoxToClipZ;
flat out vec4 vVoxToClipW;
flat out vec4 vClipCol0;
flat out vec4 vClipCol1;
flat out vec4 vClipCol2;
flat out vec4 vClipCol3;
flat out vec4 vSliceBend;
flat out int vShadowMode;

void main() {
  int packedBits = int(aFlags.x + 0.5);
  bool castShadow = ((packedBits >> 7) & 1) != 0;
  if (!castShadow || aFlags.w < 0.25) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }

  vec3 worldPosEnt = aPosScaleX.xyz;
  vec3 sc = vec3(
    safeScaleComp(aPosScaleX.w),
    safeScaleComp(aScaleYZMeta.x),
    safeScaleComp(aScaleYZMeta.y)
  );
  vec3 absSc = abs(sc);
  float vs = max(uVoxelScale, 1e-5);
  mat3 R = mat3FromQuat(aRotQuat);

  mat3 M = mat3(
    R[0] * (sc.x * vs),
    -R[2] * (sc.z * vs),
    R[1] * (sc.y * vs)
  );
  vec3 M_t = worldPosEnt - M * uAssetPivot;

  vec3 invS = vec3(1.0 / (sc.x * vs), 1.0 / (sc.y * vs), 1.0 / (sc.z * vs));
  mat3 W = transpose(mat3(R[0] * invS.x, -R[2] * invS.z, R[1] * invS.y));
  vec3 W_t = uAssetPivot - W * worldPosEnt;

  vec2 bend = vec2(aSliceSway.w, aExtra.w);
  float zMinFrac = clamp(aSliceSway.x, 0.0, 1.0);
  float zMaxFrac = clamp(aSliceSway.y, 0.0, 1.0);
  float signedSway = aSliceSway.z;
  if (abs(signedSway) > 1e-4) {
    float swayAmp = abs(signedSway);
    vec4 wp = evalWindAndPushers(worldPosEnt);
    float flutter = 0.08 * uWindDirStrTime.z * sin(uWindDirStrTime.w * uWindGustParams.z + aExtra.z);
    vec2 leanXZ = wp.xy + uWindDirStrTime.xy * flutter;
    float totalWorldH = max(uVolSize.z * vs * absSc.y, 1e-4);
    vec2 dispWorldXZ = leanXZ * (swayAmp * totalWorldH);
    float maxWorldDisp = totalWorldH * 0.85;
    float dLen = length(dispWorldXZ);
    if (dLen > maxWorldDisp && dLen > 1e-5) {
      dispWorldXZ *= maxWorldDisp / dLen;
    }
    bend += (W * vec3(dispWorldXZ.x, 0.0, dispWorldXZ.y)).xy;

    if (signedSway < 0.0 && wp.w > 1e-4) {
      float cutH = max(uTreadCutHeight, 0.05);
      float treadFactor = clamp(wp.w / cutH, 0.0, 1.5);
      if (treadFactor > 0.01) {
        zMaxFrac = min(zMaxFrac, clamp((cutH / treadFactor) / totalWorldH, 0.0, 1.0));
      }
    }
  }

  float zMin = zMinFrac * uVolSize.z;
  float zMax = zMaxFrac * uVolSize.z;
  if (zMax <= zMin + 1e-4) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }

  if (uUseVsFrustum > 0.5) {
    float maxSc = max(absSc.x, max(absSc.y, absSc.z));
    float bendPad = length(bend);
    vec3 rAxis = max(abs(uAssetPivot), abs(uVolSize - uAssetPivot)) + vec3(bendPad, bendPad, 0.0);
    float boundR = length(rAxis) * vs * maxSc * 1.15;
    for (int pi = 0; pi < 6; pi++) {
      vec4 pl = uFrustumPlanes[pi];
      if (dot(pl.xyz, worldPosEnt) + pl.w < -boundR) {
        gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
        return;
      }
    }
  }

  mat4 v2w = mat4(vec4(M[0], 0.0), vec4(M[1], 0.0), vec4(M[2], 0.0), vec4(M_t, 1.0));
  mat4 w2v = mat4(vec4(W[0], 0.0), vec4(W[1], 0.0), vec4(W[2], 0.0), vec4(W_t, 1.0));
  mat4 voxToClip = uViewProj * v2w;
  mat4 clipToVox = w2v * uInvViewProj;

  vec3 pad = vec3(0.45);
  vec3 bMin = vec3(min(vec2(0.0), bend) - pad.xy, zMin - pad.z);
  vec3 bMax = vec3(uVolSize.xy + max(vec2(0.0), bend) + pad.xy, zMax + pad.z);
  gl_Position = voxToClip * vec4(mix(bMin, bMax, aUnitPos), 1.0);

  vVoxToClipZ = vec4(voxToClip[0].z, voxToClip[1].z, voxToClip[2].z, voxToClip[3].z);
  vVoxToClipW = vec4(voxToClip[0].w, voxToClip[1].w, voxToClip[2].w, voxToClip[3].w);
  vClipCol0 = clipToVox[0];
  vClipCol1 = clipToVox[1];
  vClipCol2 = clipToVox[2];
  vClipCol3 = clipToVox[3];
  vSliceBend = vec4(zMin, zMax, bend);
  vShadowMode = (packedBits >> 4) & 3;
}`;

export function buildShadowObbFs(variant: EntityShaderVariant): string {
  if (variant === "sdf") {
    return `#version 300 es
precision highp float;
precision highp int;
precision highp sampler3D;

uniform sampler3D uSdfTex;
uniform vec2 uResolution;
uniform vec3 uVolSize;
uniform ivec3 uAtlasOrigin;
uniform vec3 uAtlasSize;
uniform float uSdfRange;
uniform float uSdfIsFloat;

flat in vec4 vVoxToClipZ;
flat in vec4 vVoxToClipW;
flat in vec4 vClipCol0;
flat in vec4 vClipCol1;
flat in vec4 vClipCol2;
flat in vec4 vClipCol3;
flat in vec4 vSliceBend;
flat in int vShadowMode;

vec3 volToAtlasUv(vec3 q) {
  vec3 clamped = clamp(q, vec3(0.5), uVolSize - vec3(0.5));
  return (vec3(uAtlasOrigin) + clamped) / max(uAtlasSize, vec3(1.0));
}

vec3 unbendPos(vec3 p) {
  vec2 b = vSliceBend.zw;
  if (dot(b, b) <= 1e-5) return p;
  float zn = clamp(p.z / max(uVolSize.z, 1.0), 0.0, 1.0);
  return vec3(p.xy - b * (zn * zn), p.z);
}

float sampleShadowSdf(vec3 p) {
  vec3 q = unbendPos(p);
  vec3 bMin = vec3(0.0, 0.0, vSliceBend.x);
  vec3 bMax = vec3(uVolSize.x, uVolSize.y, vSliceBend.y);
  vec3 dBoxV = max(bMin - q, q - bMax);
  float dBox = max(max(dBoxV.x, dBoxV.y), dBoxV.z);
  float raw = textureLod(uSdfTex, volToAtlasUv(q), 0.0).r;
  float d = (uSdfIsFloat > 0.5) ? raw : (raw - 128.0 / 255.0) * (255.0 / 127.0) * uSdfRange;
  return max(d, dBox);
}

void main() {
  vec2 ndc = (gl_FragCoord.xy / uResolution) * 2.0 - 1.0;
  vec4 xyBase = vClipCol0 * ndc.x + vClipCol1 * ndc.y + vClipCol3;
  vec4 nearV = xyBase - vClipCol2; nearV /= nearV.w;
  vec4 farV  = xyBase + vClipCol2; farV  /= farV.w;
  vec3 roV = nearV.xyz;
  vec3 rdV = normalize(farV.xyz - roV);

  vec3 invD = 1.0 / mix(rdV, vec3(1e-6), lessThan(abs(rdV), vec3(1e-6)));
  vec2 bend = vSliceBend.zw;
  vec3 bMin = vec3(min(vec2(0.0), bend) - 0.35, vSliceBend.x - 0.25);
  vec3 bMax = vec3(uVolSize.xy + max(vec2(0.0), bend) + 0.35, vSliceBend.y + 0.25);
  if (bMax.z <= bMin.z + 1e-4) discard;
  vec3 t0 = (bMin - roV) * invD;
  vec3 t1 = (bMax - roV) * invD;
  float tEnter = max(max(min(t0.x, t1.x), min(t0.y, t1.y)), max(min(t0.z, t1.z), 0.0));
  float tExit = min(min(max(t0.x, t1.x), max(t0.y, t1.y)), max(t0.z, t1.z));
  if (tExit <= tEnter + 1e-4) discard;

  float stepMul = 0.78 / (1.0 + length(bend) * 2.0 / max(uVolSize.z, 1.0));
  float s = tEnter;
  vec3 hitPos = vec3(0.0);
  bool hit = false;
  for (int i = 0; i < 64; i++) {
    float d = sampleShadowSdf(roV + rdV * s);
    if (d <= 0.025) {
      hitPos = roV + rdV * s;
      hit = true;
      break;
    }
    s += max(d * stepMul, 0.14);
    if (s > tExit) break;
  }

  if (!hit) discard;
  vec4 bvh = vec4(hitPos, 1.0);
  float ndcZ = dot(vVoxToClipZ, bvh) / dot(vVoxToClipW, bvh);
  gl_FragDepth = clamp(ndcZ * 0.5 + 0.5, 0.0, 0.99997);
}`;
  }

  if (variant === "voxelBent") {
    return `#version 300 es
precision highp float;
precision highp int;
precision highp sampler3D;

uniform sampler3D uAlbedoTex;
uniform vec2 uResolution;
uniform vec3 uVolSize;
uniform ivec3 uAtlasOrigin;
uniform int uHasOccMips;

flat in vec4 vVoxToClipZ;
flat in vec4 vVoxToClipW;
flat in vec4 vClipCol0;
flat in vec4 vClipCol1;
flat in vec4 vClipCol2;
flat in vec4 vClipCol3;
flat in vec4 vSliceBend;
flat in int vShadowMode;

vec3 unbendPos(vec3 p) {
  vec2 b = vSliceBend.zw;
  if (dot(b, b) <= 1e-5) return p;
  float zn = clamp(p.z / max(uVolSize.z, 1.0), 0.0, 1.0);
  return vec3(p.xy - b * (zn * zn), p.z);
}

void main() {
  vec2 ndc = (gl_FragCoord.xy / uResolution) * 2.0 - 1.0;
  vec4 xyBase = vClipCol0 * ndc.x + vClipCol1 * ndc.y + vClipCol3;
  vec4 nearV = xyBase - vClipCol2; nearV /= nearV.w;
  vec4 farV  = xyBase + vClipCol2; farV  /= farV.w;
  vec3 roV = nearV.xyz;
  vec3 rdV = normalize(farV.xyz - roV);

  vec3 invD = vec3(
    abs(rdV.x) > 1e-6 ? 1.0 / rdV.x : 1e20,
    abs(rdV.y) > 1e-6 ? 1.0 / rdV.y : 1e20,
    abs(rdV.z) > 1e-6 ? 1.0 / rdV.z : 1e20
  );
  vec2 bend = vSliceBend.zw;
  bool hasBend = dot(bend, bend) > 1e-5;
  vec3 bMin = vec3(min(vec2(0.0), bend), vSliceBend.x);
  vec3 bMax = vec3(uVolSize.xy + max(vec2(0.0), bend), vSliceBend.y);
  if (bMax.z <= bMin.z + 1e-4) discard;
  vec3 t0 = (bMin - roV) * invD;
  vec3 t1 = (bMax - roV) * invD;
  float tEnter = max(max(min(t0.x, t1.x), min(t0.y, t1.y)), max(min(t0.z, t1.z), 0.0));
  float tExit = min(min(max(t0.x, t1.x), max(t0.y, t1.y)), max(t0.z, t1.z));
  if (tExit <= tEnter + 1e-4) discard;

  ivec3 volI = ivec3(uVolSize);
  ivec3 cMin = ivec3(0, 0, clamp(int(floor(bMin.z + 1e-4)), 0, volI.z - 1));
  ivec3 cMax = ivec3(volI.x - 1, volI.y - 1, clamp(int(ceil(bMax.z - 1e-4)) - 1, 0, volI.z - 1));
  ivec3 mip2Max = max(volI >> 2, ivec3(1)) - 1;

  int K = hasBend ? clamp(int(ceil(sqrt(2.0 * length(bend)))), 2, 6) : 1;
  float invK = 1.0 / float(K);
  int maxChordSteps = hasBend ? 128 : 384;
  vec3 ubMin = vec3(0.0, 0.0, bMin.z);
  vec3 ubMax = vec3(uVolSize.x, uVolSize.y, bMax.z);

  int seg = 0;
  bool chordActive = false;
  int chordSteps = 0;
  float tA = 0.0;
  float tB = 0.0;
  vec3 dq = vec3(0.0, 0.0, 1.0);
  vec3 invDq = vec3(1e20);
  vec3 pos = vec3(0.0);
  float ue = 0.0;
  float uCur = 0.0;
  float uSpan = 0.0;
  ivec3 cell = ivec3(0);
  ivec3 stepDir = ivec3(0);
  vec3 uDelta = vec3(0.0);
  vec3 uMax = vec3(1e20);
  ivec3 lastOccMacro = ivec3(-1);

  vec3 hitPos = vec3(0.0);
  bool hit = false;

  for (int iter = 0; iter < 512; iter++) {
    if (!chordActive) {
      if (seg >= K) break;
      int curSeg = seg;
      seg++;
      tA = mix(tEnter, tExit, float(curSeg) * invK);
      tB = mix(tEnter, tExit, float(curSeg + 1) * invK);
      vec3 q0 = unbendPos(roV + rdV * tA);
      vec3 q1 = unbendPos(roV + rdV * tB);
      dq = q1 - q0;
      if (dot(dq, dq) < 1e-10) continue;
      invDq = vec3(
        abs(dq.x) > 1e-6 ? 1.0 / dq.x : 1e20,
        abs(dq.y) > 1e-6 ? 1.0 / dq.y : 1e20,
        abs(dq.z) > 1e-6 ? 1.0 / dq.z : 1e20
      );
      vec3 u0 = (ubMin - q0) * invDq;
      vec3 u1 = (ubMax - q0) * invDq;
      float uEnter = max(max(min(u0.x, u1.x), min(u0.y, u1.y)), max(min(u0.z, u1.z), 0.0));
      float uExit = min(min(max(u0.x, u1.x), max(u0.y, u1.y)), min(max(u0.z, u1.z), 1.0));
      if (uExit <= uEnter + 1e-5) continue;
      ue = uEnter + 1e-5;
      pos = q0 + dq * ue;
      cell = clamp(ivec3(floor(pos)), cMin, cMax);
      stepDir = ivec3(
        abs(dq.x) > 1e-6 ? (dq.x > 0.0 ? 1 : -1) : 0,
        abs(dq.y) > 1e-6 ? (dq.y > 0.0 ? 1 : -1) : 0,
        abs(dq.z) > 1e-6 ? (dq.z > 0.0 ? 1 : -1) : 0
      );
      uDelta = abs(invDq);
      uMax = (vec3(cell) + max(vec3(stepDir), vec3(0.0)) - pos) * invDq;
      if (stepDir.x == 0) uMax.x = 1e20;
      if (stepDir.y == 0) uMax.y = 1e20;
      if (stepDir.z == 0) uMax.z = 1e20;
      uCur = 0.0;
      uSpan = uExit - ue;
      lastOccMacro = ivec3(-1);
      chordSteps = 0;
      chordActive = true;
    }

    if (uHasOccMips > 0) {
      ivec3 macro = min(cell >> 2, mip2Max);
      if (macro != lastOccMacro) {
        if (texelFetch(uAlbedoTex, macro, 2).a < 0.5) {
          ivec3 mb0 = macro << 2;
          ivec3 mb1 = ivec3(
            macro.x == mip2Max.x ? volI.x : (macro.x + 1) << 2,
            macro.y == mip2Max.y ? volI.y : (macro.y + 1) << 2,
            macro.z == mip2Max.z ? volI.z : (macro.z + 1) << 2
          );
          vec3 mExitB = vec3(
            stepDir.x > 0 ? float(mb1.x) : float(mb0.x),
            stepDir.y > 0 ? float(mb1.y) : float(mb0.y),
            stepDir.z > 0 ? float(mb1.z) : float(mb0.z)
          );
          vec3 uMacro = (mExitB - pos) * invDq;
          if (stepDir.x == 0) uMacro.x = 1e20;
          if (stepDir.y == 0) uMacro.y = 1e20;
          if (stepDir.z == 0) uMacro.z = 1e20;
          float uSkip;
          if (uMacro.x <= uMacro.y && uMacro.x <= uMacro.z) {
            uSkip = uMacro.x;
            vec3 np = pos + dq * uSkip;
            cell = ivec3(
              stepDir.x > 0 ? mb1.x : mb0.x - 1,
              clamp(int(floor(np.y)), max(mb0.y, cMin.y), min(mb1.y - 1, cMax.y)),
              clamp(int(floor(np.z)), max(mb0.z, cMin.z), min(mb1.z - 1, cMax.z))
            );
          } else if (uMacro.y <= uMacro.z) {
            uSkip = uMacro.y;
            vec3 np = pos + dq * uSkip;
            cell = ivec3(
              clamp(int(floor(np.x)), max(mb0.x, cMin.x), min(mb1.x - 1, cMax.x)),
              stepDir.y > 0 ? mb1.y : mb0.y - 1,
              clamp(int(floor(np.z)), max(mb0.z, cMin.z), min(mb1.z - 1, cMax.z))
            );
          } else {
            uSkip = uMacro.z;
            vec3 np = pos + dq * uSkip;
            cell = ivec3(
              clamp(int(floor(np.x)), max(mb0.x, cMin.x), min(mb1.x - 1, cMax.x)),
              clamp(int(floor(np.y)), max(mb0.y, cMin.y), min(mb1.y - 1, cMax.y)),
              stepDir.z > 0 ? mb1.z : mb0.z - 1
            );
          }
          chordSteps++;
          uCur = max(uCur, uSkip);
          if (chordSteps >= maxChordSteps || uCur > uSpan || any(lessThan(cell, cMin)) || any(greaterThan(cell, cMax))) {
            chordActive = false;
            if (seg >= K) break;
          } else {
            uMax = (vec3(cell) + max(vec3(stepDir), vec3(0.0)) - pos) * invDq;
            if (stepDir.x == 0) uMax.x = 1e20;
            if (stepDir.y == 0) uMax.y = 1e20;
            if (stepDir.z == 0) uMax.z = 1e20;
          }
          continue;
        }
        lastOccMacro = macro;
      }
    }

    if (texelFetch(uAlbedoTex, cell + uAtlasOrigin, 0).a >= 0.5) {
      hitPos = roV + rdV * mix(tA, tB, clamp(ue + uCur, 0.0, 1.0));
      hit = true;
      break;
    }
    if (uMax.x <= uMax.y && uMax.x <= uMax.z) { uCur = uMax.x; cell.x += stepDir.x; uMax.x += uDelta.x; }
    else if (uMax.y <= uMax.z) { uCur = uMax.y; cell.y += stepDir.y; uMax.y += uDelta.y; }
    else { uCur = uMax.z; cell.z += stepDir.z; uMax.z += uDelta.z; }
    chordSteps++;
    if (chordSteps >= maxChordSteps || uCur > uSpan || any(lessThan(cell, cMin)) || any(greaterThan(cell, cMax))) {
      chordActive = false;
      if (seg >= K) break;
    }
  }

  if (!hit) discard;
  vec4 bvh = vec4(hitPos, 1.0);
  float ndcZ = dot(vVoxToClipZ, bvh) / dot(vVoxToClipW, bvh);
  gl_FragDepth = clamp(ndcZ * 0.5 + 0.5, 0.0, 0.99997);
}`;
  }

  return `#version 300 es
precision highp float;
precision highp int;
precision highp sampler3D;

uniform sampler3D uAlbedoTex;
uniform vec2 uResolution;
uniform vec3 uVolSize;
uniform ivec3 uAtlasOrigin;
uniform int uHasOccMips;

flat in vec4 vVoxToClipZ;
flat in vec4 vVoxToClipW;
flat in vec4 vClipCol0;
flat in vec4 vClipCol1;
flat in vec4 vClipCol2;
flat in vec4 vClipCol3;
flat in vec4 vSliceBend;
flat in int vShadowMode;

void main() {
  vec2 ndc = (gl_FragCoord.xy / uResolution) * 2.0 - 1.0;
  vec4 xyBase = vClipCol0 * ndc.x + vClipCol1 * ndc.y + vClipCol3;
  vec4 nearV = xyBase - vClipCol2; nearV /= nearV.w;
  vec4 farV  = xyBase + vClipCol2; farV  /= farV.w;
  vec3 roV = nearV.xyz;
  vec3 rdV = normalize(farV.xyz - roV);

  vec3 invD = vec3(
    abs(rdV.x) > 1e-6 ? 1.0 / rdV.x : 1e20,
    abs(rdV.y) > 1e-6 ? 1.0 / rdV.y : 1e20,
    abs(rdV.z) > 1e-6 ? 1.0 / rdV.z : 1e20
  );
  vec3 bMin = vec3(0.0, 0.0, vSliceBend.x);
  vec3 bMax = vec3(uVolSize.xy, vSliceBend.y);
  if (bMax.z <= bMin.z + 1e-4) discard;
  vec3 t0 = (bMin - roV) * invD;
  vec3 t1 = (bMax - roV) * invD;
  float tEnter = max(max(min(t0.x, t1.x), min(t0.y, t1.y)), max(min(t0.z, t1.z), 0.0));
  float tExit = min(min(max(t0.x, t1.x), max(t0.y, t1.y)), max(t0.z, t1.z));
  if (tExit <= tEnter + 1e-4) discard;

  ivec3 volI = ivec3(uVolSize);
  ivec3 cMin = ivec3(0, 0, clamp(int(floor(bMin.z + 1e-4)), 0, volI.z - 1));
  ivec3 cMax = ivec3(volI.x - 1, volI.y - 1, clamp(int(ceil(bMax.z - 1e-4)) - 1, 0, volI.z - 1));
  ivec3 mip2Max = max(volI >> 2, ivec3(1)) - 1;

  float te = tEnter + 1e-4;
  vec3 pos = roV + rdV * te;
  ivec3 cell = clamp(ivec3(floor(pos)), cMin, cMax);
  ivec3 stepDir = ivec3(
    abs(rdV.x) > 1e-6 ? (rdV.x > 0.0 ? 1 : -1) : 0,
    abs(rdV.y) > 1e-6 ? (rdV.y > 0.0 ? 1 : -1) : 0,
    abs(rdV.z) > 1e-6 ? (rdV.z > 0.0 ? 1 : -1) : 0
  );
  vec3 tDelta = abs(invD);
  vec3 tMax = (vec3(cell) + max(vec3(stepDir), vec3(0.0)) - pos) * invD;
  if (stepDir.x == 0) tMax.x = 1e20;
  if (stepDir.y == 0) tMax.y = 1e20;
  if (stepDir.z == 0) tMax.z = 1e20;

  float tCur = 0.0;
  ivec3 lastOccMacro = ivec3(-1);
  vec3 hitPos = vec3(0.0);
  bool hit = false;

  for (int i = 0; i < 384; i++) {
    if (uHasOccMips > 0) {
      ivec3 macro = min(cell >> 2, mip2Max);
      if (macro != lastOccMacro) {
        if (texelFetch(uAlbedoTex, macro, 2).a < 0.5) {
          ivec3 mb0 = macro << 2;
          ivec3 mb1 = ivec3(
            macro.x == mip2Max.x ? volI.x : (macro.x + 1) << 2,
            macro.y == mip2Max.y ? volI.y : (macro.y + 1) << 2,
            macro.z == mip2Max.z ? volI.z : (macro.z + 1) << 2
          );
          vec3 mExitB = vec3(
            stepDir.x > 0 ? float(mb1.x) : float(mb0.x),
            stepDir.y > 0 ? float(mb1.y) : float(mb0.y),
            stepDir.z > 0 ? float(mb1.z) : float(mb0.z)
          );
          vec3 tMacro = (mExitB - pos) * invD;
          if (stepDir.x == 0) tMacro.x = 1e20;
          if (stepDir.y == 0) tMacro.y = 1e20;
          if (stepDir.z == 0) tMacro.z = 1e20;
          float tSkip;
          if (tMacro.x <= tMacro.y && tMacro.x <= tMacro.z) {
            tSkip = tMacro.x;
            vec3 np = pos + rdV * tSkip;
            cell = ivec3(
              stepDir.x > 0 ? mb1.x : mb0.x - 1,
              clamp(int(floor(np.y)), max(mb0.y, cMin.y), min(mb1.y - 1, cMax.y)),
              clamp(int(floor(np.z)), max(mb0.z, cMin.z), min(mb1.z - 1, cMax.z))
            );
          } else if (tMacro.y <= tMacro.z) {
            tSkip = tMacro.y;
            vec3 np = pos + rdV * tSkip;
            cell = ivec3(
              clamp(int(floor(np.x)), max(mb0.x, cMin.x), min(mb1.x - 1, cMax.x)),
              stepDir.y > 0 ? mb1.y : mb0.y - 1,
              clamp(int(floor(np.z)), max(mb0.z, cMin.z), min(mb1.z - 1, cMax.z))
            );
          } else {
            tSkip = tMacro.z;
            vec3 np = pos + rdV * tSkip;
            cell = ivec3(
              clamp(int(floor(np.x)), max(mb0.x, cMin.x), min(mb1.x - 1, cMax.x)),
              clamp(int(floor(np.y)), max(mb0.y, cMin.y), min(mb1.y - 1, cMax.y)),
              stepDir.z > 0 ? mb1.z : mb0.z - 1
            );
          }
          if (any(lessThan(cell, cMin)) || any(greaterThan(cell, cMax))) break;
          tCur = max(tCur, tSkip);
          tMax = (vec3(cell) + max(vec3(stepDir), vec3(0.0)) - pos) * invD;
          if (stepDir.x == 0) tMax.x = 1e20;
          if (stepDir.y == 0) tMax.y = 1e20;
          if (stepDir.z == 0) tMax.z = 1e20;
          continue;
        }
        lastOccMacro = macro;
      }
    }
    if (texelFetch(uAlbedoTex, cell + uAtlasOrigin, 0).a >= 0.5) {
      hitPos = pos + rdV * tCur;
      hit = true;
      break;
    }
    if (tMax.x <= tMax.y && tMax.x <= tMax.z) { tCur = tMax.x; cell.x += stepDir.x; tMax.x += tDelta.x; }
    else if (tMax.y <= tMax.z) { tCur = tMax.y; cell.y += stepDir.y; tMax.y += tDelta.y; }
    else { tCur = tMax.z; cell.z += stepDir.z; tMax.z += tDelta.z; }
    if (any(lessThan(cell, cMin)) || any(greaterThan(cell, cMax))) break;
  }

  if (!hit) discard;
  vec4 bvh = vec4(hitPos, 1.0);
  float ndcZ = dot(vVoxToClipZ, bvh) / dot(vVoxToClipW, bvh);
  gl_FragDepth = clamp(ndcZ * 0.5 + 0.5, 0.0, 0.99997);
}`;
}

export const SHADOW_OBB_FS: string = buildShadowObbFs("voxel");

export const RIBBON_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aMeta;

uniform mat4 uViewProj;
out vec2 vMeta;

void main() {
  vMeta = aMeta;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

export const RIBBON_FS = `#version 300 es
precision highp float;
uniform vec3 uColor;
uniform float uAlpha;
uniform float uEmissive;

in vec2 vMeta;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outAux;

void main() {
  float edge = 1.0 - smoothstep(uEmissive > 0.5 ? 0.62 : 0.45, 1.0, abs(vMeta.y));
  float fade = uEmissive > 0.5 ? (1.0 - vMeta.x * 0.78) : (1.0 - vMeta.x) * (1.0 - vMeta.x);
  float a = edge * fade * uAlpha;
  if (a < 0.01) discard;
  outColor = vec4(uColor, a);
  outAux = vec4(0.0, uEmissive * a, 0.0, 0.0);
}`;

export const JFA_INIT_FS = `#version 300 es
precision highp float;
uniform sampler2D uAuxTex;
uniform sampler2D uDepthTex;
uniform vec2 uResolution;
uniform vec2 uSceneResolution;
uniform float uJfaScale;
uniform vec4 uDepthParams; // near, far, isParallel, 0
in vec2 vUv;
out vec4 outSeed;

float linearizeDepth(float depth01) {
  if (uDepthParams.z > 0.5) {
    return mix(uDepthParams.x, uDepthParams.y, depth01);
  }
  float zNdc = depth01 * 2.0 - 1.0;
  float n = uDepthParams.x;
  float f = uDepthParams.y;
  return (2.0 * n * f) / max(f + n - zNdc * (f - n), 1e-4);
}

vec4 encodeSeed(vec2 uv) {
  vec2 q = clamp(floor(uv * 65535.0 + 0.5), 0.0, 65535.0);
  vec2 hi = floor(q / 256.0) / 255.0;
  vec2 lo = mod(q, 256.0) / 255.0;
  return vec4(hi.x, lo.x, hi.y, lo.y);
}

bool isOutlineEdgePixel(vec2 uv, vec2 fullPx, out float outLinD) {
  vec4 auxC = texture(uAuxTex, uv);
  outLinD = 1e20;
  if (auxC.r <= 0.002 || auxC.a <= 0.20) return false;
  float dC = linearizeDepth(texture(uDepthTex, uv).r);
  outLinD = dC;
  vec2 nOff[4] = vec2[4](
    vec2( fullPx.x, 0.0),
    vec2(-fullPx.x, 0.0),
    vec2(0.0,  fullPx.y),
    vec2(0.0, -fullPx.y)
  );
  for (int k = 0; k < 4; k++) {
    vec2 nuv = clamp(uv + nOff[k], vec2(0.0), vec2(1.0));
    vec4 auxN = texture(uAuxTex, nuv);
    float dN = linearizeDepth(texture(uDepthTex, nuv).r);
    if (auxN.r <= 0.002) {
      // Treat true background (auxN.a <= 0.20) or deeper un-outlined surfaces as silhouette edges,
      // while avoiding artificial outline rings at same-surface focus-cutout rim transitions!
      if (auxN.a <= 0.20 || (dN - dC) / max(dC, 0.5) > 0.06) return true;
      continue;
    }
    if ((dN - dC) / max(dC, 0.5) > 0.06) return true;
    if (abs(auxC.r - auxN.r) > 0.002 && dC + 0.015 < dN) return true;
  }
  return false;
}

void main() {
  vec2 fullPx = 1.0 / max(uSceneResolution, vec2(1.0));
  if (uJfaScale >= 0.75) {
    float linD;
    if (isOutlineEdgePixel(vUv, fullPx, linD)) {
      outSeed = encodeSeed(vUv);
      return;
    }
    outSeed = vec4(0.0);
    return;
  }
  vec2 hp = 0.25 / max(uResolution, vec2(1.0));
  vec2 offs[4] = vec2[4](vec2(-hp.x, -hp.y), vec2(hp.x, -hp.y), vec2(-hp.x, hp.y), vec2(hp.x, hp.y));
  bool found = false;
  float bestD = 1e20;
  vec2 bestUv = vUv;
  for (int i = 0; i < 4; i++) {
    vec2 suv = clamp(vUv + offs[i], vec2(0.0), vec2(1.0));
    float linD;
    if (isOutlineEdgePixel(suv, fullPx, linD) && linD < bestD) {
      bestD = linD;
      bestUv = suv;
      found = true;
    }
  }
  outSeed = found ? encodeSeed(bestUv) : vec4(0.0);
}`;

export const JFA_STEP_FS = `#version 300 es
precision highp float;
uniform sampler2D uSeedTex;
uniform vec2 uResolution;
uniform float uStep;
in vec2 vUv;
out vec4 outSeed;

vec2 decodeSeed(vec4 s) {
  vec2 hi = floor(s.xz * 255.0 + 0.5);
  vec2 lo = floor(s.yw * 255.0 + 0.5);
  return (hi * 256.0 + lo) / 65535.0;
}

void main() {
  vec2 px = 1.0 / uResolution;
  vec2 myPx = vUv * uResolution;
  vec4 bestSeed = vec4(0.0);
  float bestD2 = 1e20;

  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      vec2 suv = vUv + vec2(float(dx), float(dy)) * uStep * px;
      if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) continue;
      vec4 s = texture(uSeedTex, suv);
      if (dot(s, vec4(1.0)) <= 0.0001) continue;
      vec2 sp = decodeSeed(s) * uResolution;
      vec2 diff = sp - myPx;
      float d2 = dot(diff, diff);
      if (d2 < bestD2) {
        bestD2 = d2;
        bestSeed = s;
      }
    }
  }
  outSeed = bestSeed;
}`;

export const COMPOSITE_FS = `#version 300 es
precision highp float;
precision highp int;

uniform sampler2D uColorTex;
uniform sampler2D uAuxTex;
uniform sampler2D uSeedTex;
uniform sampler2D uBloomTex;
uniform sampler2D uDepthTex;

uniform vec2 uResolution;
uniform float uOutlinePx;
uniform vec3 uOutlineSrgb;
uniform float uBloomStrength;
uniform int uUseBloomPyramid;
uniform int uStyle;
uniform int uTransparent;

uniform vec4 uDepthParams;    // near, far, isParallel, 0
uniform mat4 uViewProj;
uniform mat4 uInvViewProj;
uniform vec3 uCamPos;
uniform vec4 uWeatherParams;  // wetness, rain, mist, time
uniform vec4 uWeatherHeights; // groundY, mistBaseY, mistFalloff, timeOfDay
uniform vec4 uWeatherWind;    // windDirX, windDirZ, windStrength, gustSpeed
uniform vec4 uDitherParams;   // modeInt (0..3), steps, melt, applyToEntities

in vec2 vUv;
out vec4 fragColor;

vec3 srgbToLin(vec3 c) {
  return mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, lessThanEqual(c, vec3(0.04045)));
}
vec3 linToSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, c * 12.92, lessThanEqual(c, vec3(0.0031308)));
}
vec3 reinhardShoulder(vec3 c) {
  const float T = 0.94;
  const float L = 0.06;
  vec3 over = max(c - vec3(T), vec3(0.0));
  return min(c, vec3(T)) + (over * L) / (vec3(L) + over);
}
vec2 decodeSeed(vec4 s) {
  vec2 hi = floor(s.xz * 255.0 + 0.5);
  vec2 lo = floor(s.yw * 255.0 + 0.5);
  return (hi * 256.0 + lo) / 65535.0;
}
float linearizeDepth(float depth01) {
  if (uDepthParams.z > 0.5) {
    return mix(uDepthParams.x, uDepthParams.y, depth01);
  }
  float zNdc = depth01 * 2.0 - 1.0;
  float n = uDepthParams.x;
  float f = uDepthParams.y;
  return (2.0 * n * f) / max(f + n - zNdc * (f - n), 1e-4);
}
float hash21c(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}
float vnoise2c(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21c(i), hash21c(i + vec2(1.0, 0.0)), u.x),
    mix(hash21c(i + vec2(0.0, 1.0)), hash21c(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

void main() {
  vec4 aux = texture(uAuxTex, vUv);
  vec2 px = 1.0 / uResolution;
  bool isLegacy = aux.b > 0.5;
  vec2 sampleUv = vUv;
  if (isLegacy) {
    float blk = max(3.0, floor(min(uResolution.x, uResolution.y) / 145.0));
    sampleUv = (floor(gl_FragCoord.xy / blk) + 0.5) * blk * px;
    aux = texture(uAuxTex, sampleUv);
  }
  vec4 sceneCol = texture(uColorTex, sampleUv);

  float olAlpha = 0.0;
  if (uOutlinePx > 0.1) {
    if (isLegacy) {
      if (aux.r <= 0.002) {
        float blk = max(3.0, floor(min(uResolution.x, uResolution.y) / 145.0));
        float n1 = texture(uAuxTex, vUv + vec2( blk, 0.0) * px).r;
        float n2 = texture(uAuxTex, vUv + vec2(-blk, 0.0) * px).r;
        float n3 = texture(uAuxTex, vUv + vec2(0.0,  blk) * px).r;
        float n4 = texture(uAuxTex, vUv + vec2(0.0, -blk) * px).r;
        olAlpha = max(max(n1, n2), max(n3, n4)) > 0.002 ? 1.0 : 0.0;
      }
    } else {
      vec4 seed = texture(uSeedTex, vUv);
      if (dot(seed, vec4(1.0)) > 0.0001) {
        vec2 seedUv = decodeSeed(seed);
        float distPx = length((seedUv - vUv) * uResolution);
        if (aux.r <= 0.002) {
          // Only draw exterior outline on ground/sky (aux.a <= 0.20) or un-outlined surfaces BEHIND the seed
          // (never paint a background entity's outline onto foreground foliage blades!)
          if (aux.a <= 0.20) {
            olAlpha = 1.0 - smoothstep(uOutlinePx - 0.65, uOutlinePx + 0.65, distPx);
          } else {
            float myD = linearizeDepth(texture(uDepthTex, vUv).r);
            float sdD = linearizeDepth(texture(uDepthTex, seedUv).r);
            if (myD >= sdD - 0.04) {
              olAlpha = 1.0 - smoothstep(uOutlinePx - 0.65, uOutlinePx + 0.65, distPx);
            }
          }
        } else if (distPx < uOutlinePx + 0.75) {
          float myD = linearizeDepth(texture(uDepthTex, vUv).r);
          float sdD = linearizeDepth(texture(uDepthTex, seedUv).r);
          vec4 seedAux = texture(uAuxTex, seedUv);
          if ((myD - sdD) / max(sdD, 0.5) > 0.06 || (abs(aux.r - seedAux.r) > 0.002 && myD > sdD + 0.015)) {
            olAlpha = 1.0 - smoothstep(uOutlinePx - 0.65, uOutlinePx + 0.65, distPx);
          }
        }
      }
    }
  }

  // Dual-Kawase Bloom (1 bilinear fetch when emissive active, 0 fetches when !hasEmissive!)
  vec3 bloomLin = vec3(0.0);
  if (uBloomStrength > 0.02 && uUseBloomPyramid > 0) {
    bloomLin = texture(uBloomTex, vUv).rgb * uBloomStrength * 0.62;
  }

  vec3 olLin = srgbToLin(uOutlineSrgb);

  if (uTransparent == 1) {
    float fgA = clamp(sceneCol.a, 0.0, 1.0);
    vec3 fgStraightSrgb = fgA > 1e-4 ? clamp(sceneCol.rgb / fgA, 0.0, 1.0) : vec3(0.0);
    vec3 fgLin = srgbToLin(fgStraightSrgb);
    float olA = clamp(olAlpha * 0.94, 0.0, 1.0);
    float outA = clamp(fgA + olA * (1.0 - fgA), 0.0, 1.0);
    vec3 premulLin = fgLin * fgA + olLin * (olA * (1.0 - fgA));
    vec3 straightLin = outA > 1e-4 ? premulLin / outA : vec3(0.0);
    float bloomA = clamp(max(bloomLin.r, max(bloomLin.g, bloomLin.b)) * 0.72, 0.0, 1.0);
    float finalA = clamp(outA + bloomA * (1.0 - outA), 0.0, 1.0);
    if (finalA < 1e-4) {
      fragColor = vec4(0.0);
      return;
    }
    vec3 srgb = linToSrgb(reinhardShoulder(straightLin + bloomLin / max(finalA, 0.15)));
    if (uStyle == 0 || uStyle == 3) {
      float luma = dot(srgb, vec3(0.299, 0.587, 0.114));
      srgb = mix(vec3(luma), srgb, 1.16);
      srgb = clamp((srgb - 0.5) * 1.06 + 0.5, 0.0, 1.0);
    }
    fragColor = vec4(srgb * finalA, finalA);
    return;
  }

  vec3 baseLin = srgbToLin(sceneCol.rgb);
  vec3 finalLin = mix(baseLin, olLin, olAlpha * 0.94);

  // Optional Weather Atmosphere (wetness SSR-Lite puddles, wind-advected mist, 3D depth-tested rain)
  float wetness = uWeatherParams.x;
  float rain = uWeatherParams.y;
  float mist = uWeatherParams.z;
  bool hasWeather = (wetness > 0.001 || rain > 0.001 || mist > 0.001);
  int ditherMode = int(uDitherParams.x + 0.5);
  bool needWorldPos = hasWeather || (ditherMode > 0);
  float fragDepth01 = 1.0;
  vec3 worldPos = vec3(0.0);
  vec3 rayDir = vec3(0.0, -1.0, 0.0);
  float linDepth = 1e6;

  if (needWorldPos) {
    fragDepth01 = texture(uDepthTex, vUv).r;
    linDepth = linearizeDepth(fragDepth01);
    vec2 ndc = vUv * 2.0 - 1.0;
    vec4 wp4 = uInvViewProj * vec4(ndc, fragDepth01 * 2.0 - 1.0, 1.0);
    worldPos = wp4.xyz / max(abs(wp4.w), 1e-6) * (wp4.w < 0.0 ? -1.0 : 1.0);
    if (hasWeather) {
      vec4 nearP = uInvViewProj * vec4(ndc, -1.0, 1.0); nearP /= nearP.w;
      vec4 farP  = uInvViewProj * vec4(ndc,  1.0, 1.0); farP  /= farP.w;
      rayDir = normalize(farP.xyz - nearP.xyz);
    }
  }

  if (hasWeather) {
    float tSec = uWeatherParams.w;
    float groundY = uWeatherHeights.x;
    float mistBaseY = uWeatherHeights.y;
    float mistFalloff = max(uWeatherHeights.z, 0.01);
    float tod = uWeatherHeights.w;
    float sunsetW = max(0.0, 1.0 - abs(tod - 0.5) * 2.4);
    float nightW = max(0.0, (tod - 0.48) / 0.52);

    bool onGround = (fragDepth01 < 0.9999 && aux.r <= 0.002 && abs(worldPos.y - groundY) < 0.45);

    // 1. SSR-Lite 6-step wet puddle reflections + damp darkening
    if (wetness > 0.001 && onGround) {
      float pN = vnoise2c(worldPos.xz * 0.22) * 0.65 + vnoise2c(worldPos.xz * 0.65) * 0.35;
      float puddleMask = smoothstep(1.0 - wetness * 0.95, 1.0 - wetness * 0.32, pN) * wetness;
      finalLin *= mix(1.0, 0.70, wetness * 0.55 + puddleMask * 0.25);
      if (puddleMask > 0.02) {
        vec3 reflN = vec3(0.0, 1.0, 0.0);
        if (rain > 0.01) {
          vec2 ripCell = floor(worldPos.xz * 1.35);
          vec2 ripLocal = fract(worldPos.xz * 1.35) - 0.5;
          float rSeed = hash21c(ripCell);
          float rPhase = fract(tSec * (1.2 + rSeed * 0.9) + rSeed * 7.13);
          float rDist = length(ripLocal);
          float ring = sin((rDist - rPhase * 0.48) * 34.0) * exp(-abs(rDist - rPhase * 0.48) * 14.0) * (1.0 - rPhase);
          reflN = normalize(vec3(ripLocal.x * ring * rain * 0.35, 1.0, ripLocal.y * ring * rain * 0.35));
        }
        vec3 refDir = reflect(rayDir, reflN);
        vec3 reflCol = vec3(0.0);
        float reflHit = 0.0;
        for (int si = 0; si < 6; si++) {
          float sDist = si == 0 ? 0.9 : si == 1 ? 2.0 : si == 2 ? 3.6 : si == 3 ? 5.8 : si == 4 ? 8.8 : 12.8;
          vec3 probe = worldPos + refDir * sDist;
          vec4 pc = uViewProj * vec4(probe, 1.0);
          if (pc.w <= 1e-4) continue;
          vec3 pNdc = pc.xyz / pc.w;
          vec2 pUv = pNdc.xy * 0.5 + 0.5;
          float pD = pNdc.z * 0.5 + 0.5;
          if (pUv.x < 0.01 || pUv.x > 0.99 || pUv.y < 0.01 || pUv.y > 0.99 || pD <= 0.0 || pD >= 1.0) continue;
          float sceneD = textureLod(uDepthTex, pUv, 0.0).r;
          if (sceneD < 0.9999 && pD >= sceneD - 0.002 && pD < sceneD + 0.05) {
            reflCol = srgbToLin(textureLod(uColorTex, pUv, 0.0).rgb);
            reflHit = 1.0 - float(si) * 0.12;
            break;
          }
        }
        if (reflHit > 0.01) {
          float fres = pow(1.0 - max(0.0, dot(-rayDir, vec3(0.0, 1.0, 0.0))), 3.0);
          finalLin = mix(finalLin, reflCol, clamp(puddleMask * (0.28 + 0.48 * fres) * reflHit, 0.0, 0.72));
        }
      }
    }

    // 2. Wind-advected height-layered ground mist
    if (mist > 0.001) {
      vec2 wDrift = uWeatherWind.xy * (tSec * max(uWeatherWind.w * 0.14, 0.55));
      vec2 mistXz = fragDepth01 < 0.9999 ? worldPos.xz : (uCamPos.xz + rayDir.xz * 75.0);
      float mNoise = vnoise2c(mistXz * 0.065 - wDrift) * 0.65 + vnoise2c(mistXz * 0.16 - wDrift * 1.45) * 0.35;
      float effY = fragDepth01 < 0.9999 ? worldPos.y : max(mistBaseY, uCamPos.y + rayDir.y * 55.0);
      float heightFactor = exp(-max(0.0, effY - mistBaseY) * mistFalloff);
      float distFactor = 1.0 - exp(-min(linDepth, 160.0) * 0.018 * mist);
      float mistAmt = clamp(heightFactor * distFactor * (0.55 + 0.65 * mNoise) * mist, 0.0, 0.82);
      vec3 mistSrgb = mix(mix(vec3(0.84, 0.89, 0.94), vec3(0.94, 0.72, 0.56), sunsetW), vec3(0.11, 0.16, 0.28), nightW);
      finalLin = mix(finalLin, srgbToLin(mistSrgb), mistAmt);
    }

    // 3. 3D depth-tested slanted rain streaks + ground splash ripples
    if (rain > 0.001) {
      float slant = clamp(uWeatherWind.x * uWeatherWind.z * 0.18 + 0.06, -0.35, 0.35);
      vec3 rainColLin = srgbToLin(mix(vec3(0.76, 0.84, 0.94), vec3(0.42, 0.54, 0.72), nightW));
      float streakAcc = 0.0;
      for (int layer = 0; layer < 2; layer++) {
        float layerDepth = layer == 0 ? 12.0 : 28.0;
        if (linDepth < layerDepth) continue;
        float scX = layer == 0 ? 48.0 : 86.0;
        float scY = layer == 0 ? 7.5 : 13.0;
        float speed = layer == 0 ? 3.8 : 2.6;
        vec2 rUv = vec2((vUv.x + vUv.y * slant) * scX + float(layer) * 17.3, vUv.y * scY + tSec * speed);
        vec2 cell = floor(rUv);
        vec2 f = fract(rUv);
        float rnd = hash21c(cell + float(layer) * 31.7);
        float activeDrop = step(1.0 - rain * 0.42, rnd);
        float xLine = smoothstep(0.09, 0.015, abs(f.x - (0.2 + 0.6 * fract(rnd * 13.7))));
        float yTail = smoothstep(0.0, 0.35, f.y) * smoothstep(1.0, 0.55, f.y);
        streakAcc += activeDrop * xLine * yTail * (layer == 0 ? 0.38 : 0.24);
      }
      if (onGround) {
        vec2 spCell = floor(worldPos.xz * 1.6);
        vec2 spF = fract(worldPos.xz * 1.6) - 0.5;
        float spSeed = hash21c(spCell + 9.3);
        float spT = fract(tSec * (1.8 + spSeed) + spSeed * 11.1);
        float ring = smoothstep(0.06, 0.0, abs(length(spF) - spT * 0.34)) * (1.0 - spT);
        streakAcc += ring * rain * 0.22;
      }
      finalLin += rainColLin * min(streakAcc, 0.65);
    }
  }

  finalLin += bloomLin;
  vec3 srgb = linToSrgb(reinhardShoulder(finalLin));

  // Optional world-locked ordered dither quantization (0 cost when ditherMode == 0!)
  if (ditherMode > 0) {
    bool applyEnt = uDitherParams.w > 0.5;
    if (applyEnt || aux.r <= 0.002) {
      float steps = clamp(uDitherParams.y, 2.0, 16.0);
      float melt = clamp(uDitherParams.z, 0.0, 1.0);
      ivec2 cell;
      if (fragDepth01 < 0.9999) {
        cell = ivec2(floor(worldPos.xz * 4.0 + vec2(worldPos.y * 2.0)));
      } else {
        float artPx = max(1.0, floor(min(uResolution.x, uResolution.y) / 360.0));
        cell = ivec2(floor(gl_FragCoord.xy / artPx));
      }
      float th = 0.5;
      if (ditherMode == 1) {
        ivec2 b2 = cell & 1;
        th = float((((b2.x ^ b2.y) & 1) << 1) | (b2.y & 1)) * 0.25;
      } else if (ditherMode == 2) {
        ivec2 b4 = cell & 3;
        int b0 = (((b4.x ^ b4.y) & 1) << 1) | (b4.y & 1);
        int b1 = ((((b4.x >> 1) ^ (b4.y >> 1)) & 1) << 1) | ((b4.y >> 1) & 1);
        th = float((b0 << 2) | b1) * 0.0625;
      } else {
        th = hash21c(vec2(cell));
      }
      vec3 quant = floor(srgb * steps + th) / steps;
      srgb = mix(srgb, clamp(quant, 0.0, 1.0), melt);
    }
  }

  if (uStyle == 0 || uStyle == 3) {
    float luma = dot(srgb, vec3(0.299, 0.587, 0.114));
    srgb = mix(vec3(luma), srgb, 1.16);
    srgb = clamp((srgb - 0.5) * 1.06 + 0.5, 0.0, 1.0);
  }
  fragColor = vec4(srgb, 1.0);
}`;

/** Overdraw heat map shader (black 0, blue 1, green 4, yellow 16, red 64, white 256). */
export const OVERDRAW_HEAT_FS = `#version 300 es
precision highp float;
uniform sampler2D uCountTex;
uniform int uChannel;
uniform float uUnit;
in vec2 vUv;
out vec4 fragColor;
void main() {
  vec4 c = texture(uCountTex, vUv);
  float v = (uChannel == 0 ? c.r : c.g) / max(uUnit, 1e-6);
  if (v < 0.05) { fragColor = vec4(0.04, 0.05, 0.08, 1.0); return; }
  float t = clamp(log2(v + 1.0) / 8.0, 0.0, 1.0);
  vec3 col = t < 0.25 ? mix(vec3(0.05, 0.22, 0.72), vec3(0.06, 0.75, 0.38), t * 4.0)
    : t < 0.50 ? mix(vec3(0.06, 0.75, 0.38), vec3(0.95, 0.88, 0.14), (t - 0.25) * 4.0)
    : t < 0.75 ? mix(vec3(0.95, 0.88, 0.14), vec3(0.96, 0.18, 0.12), (t - 0.50) * 4.0)
    : mix(vec3(0.96, 0.18, 0.12), vec3(1.0, 1.0, 1.0), (t - 0.75) * 4.0);
  fragColor = vec4(col, 1.0);
}`;
