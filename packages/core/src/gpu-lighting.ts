/**
 * Zero-dependency WebGL2 ES 3.00 lighting, shadow mapping, and Dual-Kawase bloom passes.
 * Uses strictly core WebGL2 features (ZERO extensions required: Apple Metal, SwiftShader,
 * Firefox, iOS Safari) and keeps all CPU tiling & sun-matrix math 100% pure/headless-testable.
 */

import {
  clamp,
  extractFrustumPlanes,
  mat4Mul,
  mat4Ortho,
  sphereInFrustum,
  vec3Cross,
  vec3Dot,
  vec3Norm,
} from "./math.js";
import type { AAQuality, PointLightState, QualityTier, Vec3 } from "./types.js";

const BLOOM_FULLSCREEN_VS = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID & 1) << 2, (gl_VertexID & 2) << 1) - 1.0;
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

/** Alias for point/spot light definitions accepted by tiled lighting helpers. */
export type PointLightDef = PointLightState;

/** Screen-space tile dimension in pixels for tiled point/spot lighting (32x32 px tiles). */
export const LIGHT_TILE_SIZE = 32;
/** Maximum active visible lights indexed in the 8-bit tile grid (255 = 0xFF sentinel). */
export const MAX_TILED_LIGHTS = 255;
/** Maximum point/spot lights evaluated per 32x32 screen tile (4 uint16 channels x 2 indices). */
export const MAX_LIGHTS_PER_TILE = 8;

const LIGHT_DATA_WIDTH = 256;
const LIGHT_DATA_HEIGHT = 3;
const EMPTY_TILE_CHANNEL = 0xffff;

const scratchFrustum = new Float32Array(24);
const scratchSunView = new Float32Array(16);
const scratchSunProj = new Float32Array(16);
let scratchTileCounts = new Uint8Array(0);

function srgbByteToLin(v: number): number {
  const c = clamp(v / 255, 0, 1);
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/**
 * Pure headless light-tiling helper (zero WebGL required).
 * Frustum-culls lights, packs up to 255 active lights into `dataBuf` (256x3 RGBA32F layout),
 * projects each light's 3D bounding sphere through `viewProj` into screen tile bounds, and
 * packs up to 8 uint8 light indices into 4 uint16 channels per 32x32 tile (`0xFFFF` = empty).
 */
export function binLightsToTiles(
  lights: readonly PointLightDef[],
  viewProj: Float32Array,
  width: number,
  height: number,
  tileBuf: Uint16Array,
  dataBuf: Float32Array,
): { activeCount: number; tilesX: number; tilesY: number } {
  const w = Math.max(1, Math.floor(width));
  const h = Math.max(1, Math.floor(height));
  const tilesX = Math.max(1, Math.ceil(w / LIGHT_TILE_SIZE));
  const tilesY = Math.max(1, Math.ceil(h / LIGHT_TILE_SIZE));
  const tileCount = tilesX * tilesY;

  tileBuf.fill(EMPTY_TILE_CHANNEL, 0, Math.min(tileBuf.length, tileCount * 4));
  if (lights.length === 0) {
    return { activeCount: 0, tilesX, tilesY };
  }

  if (scratchTileCounts.length < tileCount) {
    scratchTileCounts = new Uint8Array(tileCount);
  }
  scratchTileCounts.fill(0, 0, tileCount);

  extractFrustumPlanes(viewProj, scratchFrustum);

  // Extract rows of column-major viewProj for exact analytical sphere silhouette projection
  const r0x = viewProj[0], r0y = viewProj[4], r0z = viewProj[8], r0w = viewProj[12];
  const r1x = viewProj[1], r1y = viewProj[5], r1z = viewProj[9], r1w = viewProj[13];
  const r3x = viewProj[3], r3y = viewProj[7], r3z = viewProj[11], r3w = viewProj[15];

  const r0Len2 = r0x * r0x + r0y * r0y + r0z * r0z;
  const r1Len2 = r1x * r1x + r1y * r1y + r1z * r1z;
  const r3Len2 = r3x * r3x + r3y * r3y + r3z * r3z;
  const r3Len = Math.sqrt(r3Len2);
  const r0DotR3 = r0x * r3x + r0y * r3y + r0z * r3z;
  const r1DotR3 = r1x * r3x + r1y * r3y + r1z * r3z;

  let activeCount = 0;
  const row1Offset = LIGHT_DATA_WIDTH * 4;
  const row2Offset = LIGHT_DATA_WIDTH * 8;

  for (let i = 0; i < lights.length; i++) {
    if (activeCount >= MAX_TILED_LIGHTS) break;
    const l = lights[i];
    const radius = l.radius;
    const intensity = l.intensity ?? 1.0;
    if (!Number.isFinite(radius) || radius <= 0 || !Number.isFinite(intensity) || intensity <= 0) {
      continue;
    }

    const cx = l.pos[0];
    const cy = l.pos[1];
    const cz = l.pos[2];

    if (!sphereInFrustum(scratchFrustum, cx, cy, cz, radius)) {
      continue;
    }

    const xc = r0x * cx + r0y * cy + r0z * cz + r0w;
    const yc = r1x * cx + r1y * cy + r1z * cz + r1w;
    const wc = r3x * cx + r3y * cy + r3z * cz + r3w;

    let minNdcX: number;
    let maxNdcX: number;
    let minNdcY: number;
    let maxNdcY: number;

    const r2 = radius * radius;
    const A = wc * wc - r2 * r3Len2;
    if (wc <= radius * r3Len + 1e-4 || A <= 1e-6) {
      // Sphere intersects or encloses the camera eye/near plane: cover full screen cleanly
      minNdcX = -1;
      maxNdcX = 1;
      minNdcY = -1;
      maxNdcY = 1;
    } else {
      const invA = 1 / A;
      const bx = xc * wc - r2 * r0DotR3;
      const dx = xc * xc - r2 * r0Len2;
      const sx = Math.sqrt(Math.max(0, bx * bx - A * dx));
      minNdcX = (bx - sx) * invA;
      maxNdcX = (bx + sx) * invA;

      const by = yc * wc - r2 * r1DotR3;
      const dy = yc * yc - r2 * r1Len2;
      const sy = Math.sqrt(Math.max(0, by * by - A * dy));
      minNdcY = (by - sy) * invA;
      maxNdcY = (by + sy) * invA;
    }

    if (maxNdcX < -1 || minNdcX > 1 || maxNdcY < -1 || minNdcY > 1) {
      continue;
    }

    // Match WebGL2 gl_FragCoord.xy convention (y = 0 at bottom, ndcY = -1)
    const px0 = (Math.max(-1, minNdcX) * 0.5 + 0.5) * w;
    const px1 = (Math.min(1, maxNdcX) * 0.5 + 0.5) * w;
    const py0 = (Math.max(-1, minNdcY) * 0.5 + 0.5) * h;
    const py1 = (Math.min(1, maxNdcY) * 0.5 + 0.5) * h;

    const tx0 = clamp(Math.floor(px0 / LIGHT_TILE_SIZE), 0, tilesX - 1);
    const tx1 = clamp(Math.floor(Math.max(px0, px1 - 1e-4) / LIGHT_TILE_SIZE), tx0, tilesX - 1);
    const ty0 = clamp(Math.floor(py0 / LIGHT_TILE_SIZE), 0, tilesY - 1);
    const ty1 = clamp(Math.floor(Math.max(py0, py1 - 1e-4) / LIGHT_TILE_SIZE), ty0, tilesY - 1);

    const lightIdx = activeCount;
    const base = lightIdx * 4;
    if (row2Offset + base + 3 < dataBuf.length) {
      // Row 0: pos.xyz, radius
      dataBuf[base + 0] = cx;
      dataBuf[base + 1] = cy;
      dataBuf[base + 2] = cz;
      dataBuf[base + 3] = radius;

      // Row 1: linRGB * intensity, spotCos (or -1 for omnidirectional point light)
      const r1 = row1Offset + base;
      dataBuf[r1 + 0] = srgbByteToLin(l.color[0]) * intensity;
      dataBuf[r1 + 1] = srgbByteToLin(l.color[1]) * intensity;
      dataBuf[r1 + 2] = srgbByteToLin(l.color[2]) * intensity;

      // Row 2: normDir.xyz, spotSoft
      const r2Off = row2Offset + base;
      if (l.dir) {
        const dLen = Math.hypot(l.dir[0], l.dir[1], l.dir[2]);
        if (dLen > 1e-6) {
          dataBuf[r1 + 3] = l.spotCos ?? 0.80;
          dataBuf[r2Off + 0] = l.dir[0] / dLen;
          dataBuf[r2Off + 1] = l.dir[1] / dLen;
          dataBuf[r2Off + 2] = l.dir[2] / dLen;
          dataBuf[r2Off + 3] = l.spotSoft ?? 0.14;
        } else {
          dataBuf[r1 + 3] = -1.0;
          dataBuf[r2Off + 0] = 0;
          dataBuf[r2Off + 1] = -1;
          dataBuf[r2Off + 2] = 0;
          dataBuf[r2Off + 3] = 0.14;
        }
      } else {
        dataBuf[r1 + 3] = -1.0;
        dataBuf[r2Off + 0] = 0;
        dataBuf[r2Off + 1] = -1;
        dataBuf[r2Off + 2] = 0;
        dataBuf[r2Off + 3] = 0.14;
      }
    }

    for (let ty = ty0; ty <= ty1; ty++) {
      const rowStart = ty * tilesX;
      for (let tx = tx0; tx <= tx1; tx++) {
        const tileIdx = rowStart + tx;
        const count = scratchTileCounts[tileIdx];
        if (count >= MAX_LIGHTS_PER_TILE) continue;
        const slotOff = tileIdx * 4 + (count >> 1);
        if (slotOff < tileBuf.length) {
          if ((count & 1) === 0) {
            tileBuf[slotOff] = 0xff00 | lightIdx;
          } else {
            tileBuf[slotOff] = (tileBuf[slotOff] & 0x00ff) | (lightIdx << 8);
          }
        }
        scratchTileCounts[tileIdx] = count + 1;
      }
    }

    activeCount++;
  }

  return { activeCount, tilesX, tilesY };
}

/**
 * Pure headless helper: builds a right-handed orthographic sun ViewProj matrix centered at `target`,
 * texel-snapped in light space to `2 * extent / mapSize` so shadow edges never swim when panning.
 */
export function computeSunLightViewProj(
  target: Vec3,
  sunDir: Vec3,
  extent: number,
  mapSize: number,
  outViewProj: Float32Array = new Float32Array(16),
): Float32Array {
  const sLen = Math.hypot(sunDir[0], sunDir[1], sunDir[2]);
  const sd: Vec3 =
    sLen > 1e-6 ? [sunDir[0] / sLen, sunDir[1] / sLen, sunDir[2] / sLen] : vec3Norm([0.4, 0.8, 0.44]);

  const worldUp: Vec3 = Math.abs(sd[1]) > 0.98 ? [0, 0, -1] : [0, 1, 0];
  const right = vec3Norm(vec3Cross(worldUp, sd));
  const up = vec3Cross(sd, right);

  const safeExtent = Math.max(extent, 1e-3);
  const safeMapSize = Math.max(1, Math.floor(mapSize));
  const texelWorld = (2 * safeExtent) / safeMapSize;

  const lx = vec3Dot(target, right);
  const ly = vec3Dot(target, up);
  const lz = vec3Dot(target, sd);

  const snappedLx = Math.round(lx / texelWorld) * texelWorld;
  const snappedLy = Math.round(ly / texelWorld) * texelWorld;
  const snappedLz = Math.round(lz / texelWorld) * texelWorld;

  const depthHalf = Math.max(safeExtent * 2.5, 64);
  const eyeLx = snappedLx;
  const eyeLy = snappedLy;
  const eyeLz = snappedLz + depthHalf;

  const v = scratchSunView;
  v[0] = right[0]; v[1] = up[0]; v[2] = sd[0]; v[3] = 0;
  v[4] = right[1]; v[5] = up[1]; v[6] = sd[1]; v[7] = 0;
  v[8] = right[2]; v[9] = up[2]; v[10] = sd[2]; v[11] = 0;
  v[12] = -eyeLx;
  v[13] = -eyeLy;
  v[14] = -eyeLz;
  v[15] = 1;

  const p = mat4Ortho(safeExtent, 1.0, 0.0, depthHalf * 2.0, scratchSunProj);
  return mat4Mul(p, v, outViewProj);
}

/** Resolve shadow map dimension (512 | 1024 | 2048) from renderer quality tier. */
export function shadowMapSizeForQuality(quality: QualityTier | AAQuality): 512 | 1024 | 2048 {
  if (quality === "eco" || quality === "mobile") return 512;
  if (quality === "ultra") return 2048;
  return 1024;
}

/**
 * Reusable GLSL ES 3.00 snippet for tiled point & spot light evaluation (up to 255 lights, 8/tile).
 * Performs 1 texelFetch early-out on unlit tiles, squared-distance reject, spot cone falloff,
 * and physically grounded matte + GGX specular shading.
 */
export const TILED_LIGHTS_GLSL = `
uniform highp usampler2D uLightTileTex;
uniform highp sampler2D uLightDataTex;
uniform int uTiledLightCount;

vec3 evalSingleTiledLight(
  int idx, vec3 worldPos, vec3 worldN, vec3 viewDirW, float rough, float metal, vec3 baseLin
) {
  vec4 lp = texelFetch(uLightDataTex, ivec2(idx, 0), 0);
  vec3 toL = lp.xyz - worldPos;
  float distSq = dot(toL, toL);
  float r2 = lp.w * lp.w;
  if (distSq >= r2 || distSq < 1e-8) return vec3(0.0);

  vec4 lc = texelFetch(uLightDataTex, ivec2(idx, 1), 0);
  float dist = sqrt(distSq);
  vec3 L = toL / dist;
  float q = max(0.0, 1.0 - dist / max(lp.w, 1e-4));
  float atten = (q * q) / (1.0 + distSq * 0.016);

  if (lc.w > -0.5) {
    vec4 ld = texelFetch(uLightDataTex, ivec2(idx, 2), 0);
    float cosA = dot(-L, ld.xyz);
    atten *= smoothstep(lc.w - ld.w, lc.w + ld.w, cosA);
    if (atten <= 0.001) return vec3(0.0);
  }

  float ndl = max(0.0, dot(worldN, L));
  float wrapNdl = clamp((dot(worldN, L) + 0.22) / 1.22, 0.0, 1.0);
  vec3 diff = baseLin * (1.0 - metal * 0.62) * mix(ndl, wrapNdl, 0.36);

  vec3 specTerm = vec3(0.0);
  float specMask = max(metal, smoothstep(0.42, 0.08, rough));
  if (specMask > 0.01 && ndl > 0.0) {
    vec3 H = normalize(L + viewDirW);
    float ndh = max(0.0, dot(worldN, H));
    float ndv = max(0.05, dot(worldN, viewDirW));
    float a = max(0.06, rough * rough);
    float a2 = a * a;
    float denom = ndh * ndh * (a2 - 1.0) + 1.0;
    float D = a2 / max(3.14159265 * denom * denom, 1e-4);
    float k = (rough + 1.0) * (rough + 1.0) * 0.125;
    float G = (ndl / (ndl * (1.0 - k) + k)) * (ndv / (ndv * (1.0 - k) + k));
    vec3 F0 = mix(vec3(0.04), baseLin, metal);
    vec3 F = F0 + (1.0 - F0) * pow(1.0 - max(0.0, dot(H, viewDirW)), 5.0);
    specTerm = (D * G * F) / max(4.0 * ndv * ndl, 0.05) * ndl * specMask;
  }

  return lc.rgb * atten * (diff + specTerm);
}

vec3 evalTiledLights(vec3 worldPos, vec3 worldN, vec3 viewDirW, float rough, float metal, vec3 baseLin) {
  if (uTiledLightCount <= 0) return vec3(0.0);
  ivec2 tileDim = max(textureSize(uLightTileTex, 0), ivec2(1));
  ivec2 tileCoord = clamp(ivec2(gl_FragCoord.xy) >> 5, ivec2(0), tileDim - ivec2(1));
  uvec4 tile = texelFetch(uLightTileTex, tileCoord, 0);
  if (tile.x == 0xFFFFu) return vec3(0.0);

  vec3 total = vec3(0.0);
  for (int slot = 0; slot < 4; slot++) {
    uint ch = (slot == 0) ? tile.x : (slot == 1) ? tile.y : (slot == 2) ? tile.z : tile.w;
    if (ch == 0xFFFFu) break;
    uint lo = ch & 255u;
    if (lo < 255u && int(lo) < uTiledLightCount) {
      total += evalSingleTiledLight(int(lo), worldPos, worldN, viewDirW, rough, metal, baseLin);
    } else {
      break;
    }
    uint hi = ch >> 8u;
    if (hi < 255u && int(hi) < uTiledLightCount) {
      total += evalSingleTiledLight(int(hi), worldPos, worldN, viewDirW, rough, metal, baseLin);
    } else {
      break;
    }
  }
  return total;
}
`;

/**
 * Reusable GLSL ES 3.00 snippet for orthographic hardware PCF shadow sampling.
 * uShadowParams: x = enabled (>0.5), y = shadow strength (0..1), z = texelWorldSize * normalBias, w = invMapSize.
 * Returns sun visibility in [1.0 - uShadowParams.y, 1.0] (1.0 = fully lit or disabled).
 */
export const SHADOW_MAP_SAMPLE_GLSL = `
uniform highp sampler2DShadow uShadowMap;
uniform mat4 uLightViewProj;
uniform vec4 uShadowParams;

float sampleShadowPcf(vec3 worldPos, vec3 worldN) {
  if (uShadowParams.x < 0.5) return 1.0;
  vec3 biasedPos = worldPos + worldN * uShadowParams.z;
  vec4 lp = uLightViewProj * vec4(biasedPos, 1.0);
  vec3 proj = (lp.xyz / max(lp.w, 1e-6)) * 0.5 + 0.5;
  if (
    proj.x <= 0.0 || proj.x >= 1.0 ||
    proj.y <= 0.0 || proj.y >= 1.0 ||
    proj.z <= 0.0 || proj.z >= 1.0
  ) {
    return 1.0;
  }

  vec2 border = min(proj.xy, 1.0 - proj.xy);
  float edgeFade = smoothstep(0.0, 0.06, min(border.x, border.y));
  float refZ = proj.z - 0.0012;

  float ang = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
  float ca = cos(ang);
  float sa = sin(ang);
  mat2 rot = mat2(ca, sa, -sa, ca);
  float radius = uShadowParams.w * 1.65;

  const vec2 vogel[4] = vec2[4](
    vec2( 0.353553,  0.000000),
    vec2(-0.451535,  0.413610),
    vec2( 0.069103, -0.787544),
    vec2( 0.569100,  0.742386)
  );

  float vis = 0.0;
  vis += texture(uShadowMap, vec3(proj.xy + (rot * vogel[0]) * radius, refZ));
  vis += texture(uShadowMap, vec3(proj.xy + (rot * vogel[1]) * radius, refZ));
  vis += texture(uShadowMap, vec3(proj.xy + (rot * vogel[2]) * radius, refZ));
  vis += texture(uShadowMap, vec3(proj.xy + (rot * vogel[3]) * radius, refZ));
  vis *= 0.25;

  return mix(1.0, vis, uShadowParams.y * edgeFade);
}
`;

export const BLOOM_PREFILTER_FS = `#version 300 es
precision highp float;

uniform sampler2D uColorTex;
uniform sampler2D uAuxTex;
uniform vec2 uTexelSize;

in vec2 vUv;
out vec4 fragColor;

vec3 srgbToLin(vec3 c) {
  return mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, lessThanEqual(c, vec3(0.04045)));
}

void main() {
  // 4-tap bilinear box filter (exact 4x4 downscale from full-res -> 1/4 res) to suppress 1px firefly flicker
  vec2 d = uTexelSize;
  vec2 uvs[4] = vec2[4](
    vUv + vec2(-d.x, -d.y),
    vUv + vec2( d.x, -d.y),
    vUv + vec2(-d.x,  d.y),
    vUv + vec2( d.x,  d.y)
  );

  vec3 acc = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 uv = clamp(uvs[i], vec2(0.0), vec2(1.0));
    float e = texture(uAuxTex, uv).g;
    if (e > 0.03) {
      vec3 cLin = srgbToLin(clamp(texture(uColorTex, uv).rgb, 0.0, 1.0));
      acc += cLin * smoothstep(0.03, 0.96, e);
    }
  }
  fragColor = vec4(clamp(acc * 0.25 * 0.55, 0.0, 1.0), 1.0);
}`;

export const BLOOM_DOWN_FS = `#version 300 es
precision highp float;

uniform sampler2D uSrcTex;
uniform vec2 uTexelSize;

in vec2 vUv;
out vec4 fragColor;

void main() {
  vec2 hp = uTexelSize;
  vec3 sum = texture(uSrcTex, vUv).rgb * 4.0;
  sum += texture(uSrcTex, vUv - hp).rgb;
  sum += texture(uSrcTex, vUv + hp).rgb;
  sum += texture(uSrcTex, vUv + vec2(hp.x, -hp.y)).rgb;
  sum += texture(uSrcTex, vUv + vec2(-hp.x, hp.y)).rgb;
  fragColor = vec4(sum * 0.125, 1.0);
}`;

export const BLOOM_UP_FS = `#version 300 es
precision highp float;

uniform sampler2D uSrcTex;
uniform vec2 uTexelSize;
uniform float uWeight;

in vec2 vUv;
out vec4 fragColor;

void main() {
  vec2 o = uTexelSize;
  vec3 sum = texture(uSrcTex, vUv + vec2(-o.x * 2.0, 0.0)).rgb;
  sum += texture(uSrcTex, vUv + vec2(-o.x,  o.y)).rgb * 2.0;
  sum += texture(uSrcTex, vUv + vec2(0.0,   o.y * 2.0)).rgb;
  sum += texture(uSrcTex, vUv + vec2( o.x,  o.y)).rgb * 2.0;
  sum += texture(uSrcTex, vUv + vec2( o.x * 2.0, 0.0)).rgb;
  sum += texture(uSrcTex, vUv + vec2( o.x, -o.y)).rgb * 2.0;
  sum += texture(uSrcTex, vUv + vec2(0.0,  -o.y * 2.0)).rgb;
  sum += texture(uSrcTex, vUv + vec2(-o.x, -o.y)).rgb * 2.0;
  fragColor = vec4((sum / 12.0) * uWeight, 1.0);
}`;

interface BloomProgram {
  program: WebGLProgram;
  u: Record<string, WebGLUniformLocation | null>;
}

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

function linkProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string, label: string): BloomProgram {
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
 * WebGL2 core tiled lighting texture manager (`RGBA16UI` screen tile grid + `256x3 RGBA32F` light table).
 * Zero extensions required.
 */
export class GpuLightTileGrid {
  public tileTex: WebGLTexture | null = null;
  public dataTex: WebGLTexture | null = null;
  public tilesX = 0;
  public tilesY = 0;
  public activeCount = 0;

  private tileBuf = new Uint16Array(0);
  private dataBuf = new Float32Array(LIGHT_DATA_WIDTH * LIGHT_DATA_HEIGHT * 4);
  private clearedEmpty = false;

  public get vramBytes(): number {
    const tileBytes = this.tilesX * this.tilesY * 8; // RGBA16UI = 8 bytes/texel
    const dataBytes = this.dataTex ? LIGHT_DATA_WIDTH * LIGHT_DATA_HEIGHT * 16 : 0; // RGBA32F
    return tileBytes + dataBytes;
  }

  private ensureDataTex(gl: WebGL2RenderingContext): void {
    if (this.dataTex) return;
    const tex = gl.createTexture();
    if (!tex) throw new Error("GpuLightTileGrid: failed to create uLightDataTex.");
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA32F,
      LIGHT_DATA_WIDTH,
      LIGHT_DATA_HEIGHT,
      0,
      gl.RGBA,
      gl.FLOAT,
      this.dataBuf,
    );
    this.dataTex = tex;
  }

  private ensureTileTex(gl: WebGL2RenderingContext, tilesX: number, tilesY: number): boolean {
    const needsAlloc = !this.tileTex || this.tilesX !== tilesX || this.tilesY !== tilesY;
    if (!needsAlloc) return false;
    if (!this.tileTex) {
      const tex = gl.createTexture();
      if (!tex) throw new Error("GpuLightTileGrid: failed to create uLightTileTex.");
      this.tileTex = tex;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    this.tilesX = tilesX;
    this.tilesY = tilesY;
    const needed = tilesX * tilesY * 4;
    if (this.tileBuf.length < needed) {
      this.tileBuf = new Uint16Array(needed);
    }
    this.clearedEmpty = false;
    return true;
  }

  /** Bin lights into 32x32 screen tiles and upload tile + data textures to WebGL2. */
  public update(
    gl: WebGL2RenderingContext,
    lights: readonly PointLightDef[],
    viewProj: Float32Array,
    width: number,
    height: number,
  ): { activeCount: number; tilesX: number; tilesY: number } {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    const tilesX = Math.max(1, Math.ceil(w / LIGHT_TILE_SIZE));
    const tilesY = Math.max(1, Math.ceil(h / LIGHT_TILE_SIZE));

    this.ensureDataTex(gl);
    const reallocated = this.ensureTileTex(gl, tilesX, tilesY);

    if (lights.length === 0 && !reallocated && this.clearedEmpty) {
      this.activeCount = 0;
      return { activeCount: 0, tilesX, tilesY };
    }

    const res = binLightsToTiles(lights, viewProj, w, h, this.tileBuf, this.dataBuf);
    this.activeCount = res.activeCount;
    this.clearedEmpty = res.activeCount === 0;

    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.bindTexture(gl.TEXTURE_2D, this.tileTex);
    const tileView = this.tileBuf.subarray(0, tilesX * tilesY * 4);
    if (reallocated) {
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA16UI,
        tilesX,
        tilesY,
        0,
        gl.RGBA_INTEGER,
        gl.UNSIGNED_SHORT,
        tileView,
      );
    } else {
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        tilesX,
        tilesY,
        gl.RGBA_INTEGER,
        gl.UNSIGNED_SHORT,
        tileView,
      );
    }

    if (res.activeCount > 0) {
      gl.bindTexture(gl.TEXTURE_2D, this.dataTex);
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        LIGHT_DATA_WIDTH,
        LIGHT_DATA_HEIGHT,
        gl.RGBA,
        gl.FLOAT,
        this.dataBuf,
      );
    }

    return res;
  }

  /** Bind uLightTileTex and uLightDataTex to the specified WebGL2 texture units. */
  public bind(gl: WebGL2RenderingContext, tileUnit: number, dataUnit: number): void {
    if (!this.dataTex) {
      gl.activeTexture(gl.TEXTURE0 + dataUnit);
      this.ensureDataTex(gl);
    }
    if (!this.tileTex) {
      gl.activeTexture(gl.TEXTURE0 + tileUnit);
      const reallocated = this.ensureTileTex(gl, 1, 1);
      if (reallocated) {
        this.tileBuf.fill(EMPTY_TILE_CHANNEL, 0, 4);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.bindTexture(gl.TEXTURE_2D, this.tileTex);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA16UI,
          1,
          1,
          0,
          gl.RGBA_INTEGER,
          gl.UNSIGNED_SHORT,
          this.tileBuf.subarray(0, 4),
        );
        this.clearedEmpty = true;
      }
    }
    gl.activeTexture(gl.TEXTURE0 + tileUnit);
    gl.bindTexture(gl.TEXTURE_2D, this.tileTex);
    gl.activeTexture(gl.TEXTURE0 + dataUnit);
    gl.bindTexture(gl.TEXTURE_2D, this.dataTex);
  }

  public onContextRestored(_gl: WebGL2RenderingContext): void {
    this.tileTex = null;
    this.dataTex = null;
    this.tilesX = 0;
    this.tilesY = 0;
    this.activeCount = 0;
    this.clearedEmpty = false;
  }

  public dispose(gl: WebGL2RenderingContext): void {
    if (this.tileTex) gl.deleteTexture(this.tileTex);
    if (this.dataTex) gl.deleteTexture(this.dataTex);
    this.tileTex = null;
    this.dataTex = null;
    this.tilesX = 0;
    this.tilesY = 0;
    this.activeCount = 0;
    this.clearedEmpty = false;
  }
}

/**
 * 3-mip Dual-Kawase bloom pyramid (1/4 -> 1/8 -> 1/16 -> 1/8 -> 1/4) using core RGBA8 FBOs.
 * Requires zero floating-point FBO extensions and executes 0 draw calls when `!hasEmissive`.
 */
export class GpuBloomPyramid {
  private mips: Array<{ w: number; h: number; tex: WebGLTexture; fbo: WebGLFramebuffer }> = [];
  private srcW = 0;
  private srcH = 0;
  private prefilterProg: BloomProgram | null = null;
  private downProg: BloomProgram | null = null;
  private upProg: BloomProgram | null = null;

  public get vramBytes(): number {
    let bytes = 0;
    for (let i = 0; i < this.mips.length; i++) {
      bytes += this.mips[i].w * this.mips[i].h * 4;
    }
    return bytes;
  }

  private ensurePrograms(gl: WebGL2RenderingContext): void {
    if (this.prefilterProg && this.downProg && this.upProg) return;
    this.prefilterProg = linkProgram(gl, BLOOM_FULLSCREEN_VS, BLOOM_PREFILTER_FS, "GpuBloomPyramid/Prefilter");
    this.downProg = linkProgram(gl, BLOOM_FULLSCREEN_VS, BLOOM_DOWN_FS, "GpuBloomPyramid/Down");
    this.upProg = linkProgram(gl, BLOOM_FULLSCREEN_VS, BLOOM_UP_FS, "GpuBloomPyramid/Up");

    gl.useProgram(this.prefilterProg.program);
    gl.uniform1i(this.prefilterProg.u.uColorTex, 0);
    gl.uniform1i(this.prefilterProg.u.uAuxTex, 1);

    gl.useProgram(this.downProg.program);
    gl.uniform1i(this.downProg.u.uSrcTex, 0);

    gl.useProgram(this.upProg.program);
    gl.uniform1i(this.upProg.u.uSrcTex, 0);
    gl.useProgram(null);
  }

  private deleteMips(gl: WebGL2RenderingContext): void {
    for (let i = 0; i < this.mips.length; i++) {
      gl.deleteFramebuffer(this.mips[i].fbo);
      gl.deleteTexture(this.mips[i].tex);
    }
    this.mips.length = 0;
  }

  /** Allocate or resize the 3-level Dual-Kawase pyramid (1/4, 1/8, 1/16 of canvas dimensions). */
  public resize(gl: WebGL2RenderingContext, cw: number, ch: number): void {
    const safeW = Math.max(4, Math.floor(cw));
    const safeH = Math.max(4, Math.floor(ch));
    if (this.srcW === safeW && this.srcH === safeH && this.mips.length === 3) return;

    this.deleteMips(gl);
    this.srcW = safeW;
    this.srcH = safeH;

    const dims: Array<[number, number]> = [
      [Math.max(2, safeW >> 2), Math.max(2, safeH >> 2)],
      [Math.max(2, safeW >> 3), Math.max(2, safeH >> 3)],
      [Math.max(1, safeW >> 4), Math.max(1, safeH >> 4)],
    ];

    for (let i = 0; i < dims.length; i++) {
      const [mw, mh] = dims[i];
      const tex = gl.createTexture();
      const fbo = gl.createFramebuffer();
      if (!tex || !fbo) {
        if (tex) gl.deleteTexture(tex);
        if (fbo) gl.deleteFramebuffer(fbo);
        this.deleteMips(gl);
        throw new Error("GpuBloomPyramid: failed to allocate mip texture/FBO.");
      }
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, mw, mh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if (status !== gl.FRAMEBUFFER_COMPLETE) {
        gl.deleteFramebuffer(fbo);
        gl.deleteTexture(tex);
        this.deleteMips(gl);
        throw new Error(`GpuBloomPyramid: mip ${i} FBO incomplete (status 0x${status.toString(16)}).`);
      }
      this.mips.push({ w: mw, h: mh, tex, fbo });
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /**
   * Execute the 5-pass Dual-Kawase bloom pyramid (prefilter + 2 down + 2 additive up).
   * Returns `null` with 0 draw calls when `hasEmissive` is false.
   */
  public render(
    gl: WebGL2RenderingContext,
    colorTex: WebGLTexture,
    auxTex: WebGLTexture,
    emptyVao: WebGLVertexArrayObject | null,
    hasEmissive: boolean,
  ): WebGLTexture | null {
    if (!hasEmissive || this.mips.length < 3) return null;

    this.ensurePrograms(gl);
    const m0 = this.mips[0];
    const m1 = this.mips[1];
    const m2 = this.mips[2];

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.depthMask(false);
    gl.bindVertexArray(emptyVao);

    // Pass 1: Prefilter full-res color + aux.g emissive -> mip 0 (1/4 res)
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, m0.fbo);
    gl.viewport(0, 0, m0.w, m0.h);
    gl.useProgram(this.prefilterProg!.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, colorTex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, auxTex);
    gl.uniform2f(this.prefilterProg!.u.uTexelSize, 1 / this.srcW, 1 / this.srcH);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Pass 2: Dual-Kawase downsample mip 0 (1/4) -> mip 1 (1/8)
    gl.useProgram(this.downProg!.program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, m1.fbo);
    gl.viewport(0, 0, m1.w, m1.h);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, m0.tex);
    gl.uniform2f(this.downProg!.u.uTexelSize, 1 / m0.w, 1 / m0.h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Pass 3: Dual-Kawase downsample mip 1 (1/8) -> mip 2 (1/16)
    gl.bindFramebuffer(gl.FRAMEBUFFER, m2.fbo);
    gl.viewport(0, 0, m2.w, m2.h);
    gl.bindTexture(gl.TEXTURE_2D, m1.tex);
    gl.uniform2f(this.downProg!.u.uTexelSize, 1 / m1.w, 1 / m1.h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Pass 4: Dual-Kawase additive upsample mip 2 (1/16) -> mip 1 (1/8)
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(this.upProg!.program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, m1.fbo);
    gl.viewport(0, 0, m1.w, m1.h);
    gl.bindTexture(gl.TEXTURE_2D, m2.tex);
    gl.uniform2f(this.upProg!.u.uTexelSize, 1 / m2.w, 1 / m2.h);
    gl.uniform1f(this.upProg!.u.uWeight, 0.72);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Pass 5: Dual-Kawase additive upsample mip 1 (1/8) -> mip 0 (1/4)
    gl.bindFramebuffer(gl.FRAMEBUFFER, m0.fbo);
    gl.viewport(0, 0, m0.w, m0.h);
    gl.bindTexture(gl.TEXTURE_2D, m1.tex);
    gl.uniform2f(this.upProg!.u.uTexelSize, 1 / m1.w, 1 / m1.h);
    gl.uniform1f(this.upProg!.u.uWeight, 0.72);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return m0.tex;
  }

  public onContextRestored(_gl: WebGL2RenderingContext): void {
    this.mips.length = 0;
    this.srcW = 0;
    this.srcH = 0;
    this.prefilterProg = null;
    this.downProg = null;
    this.upProg = null;
  }

  public dispose(gl: WebGL2RenderingContext): void {
    this.deleteMips(gl);
    if (this.prefilterProg) gl.deleteProgram(this.prefilterProg.program);
    if (this.downProg) gl.deleteProgram(this.downProg.program);
    if (this.upProg) gl.deleteProgram(this.upProg.program);
    this.prefilterProg = null;
    this.downProg = null;
    this.upProg = null;
    this.srcW = 0;
    this.srcH = 0;
  }
}

/**
 * Core WebGL2 `DEPTH_COMPONENT16` hardware-PCF orthographic sun shadow map.
 * Supports 512 / 1024 / 2048 resolution by quality tier and texel-snapped frustums.
 */
export class GpuShadowMap {
  public readonly lightViewProj = new Float32Array(16);
  public texelWorldSize = 0.05;
  public mapSize = 0;

  private fbo: WebGLFramebuffer | null = null;
  private depthTex: WebGLTexture | null = null;
  private dummyTex: WebGLTexture | null = null;

  public get texture(): WebGLTexture | null {
    return this.depthTex;
  }

  public get vramBytes(): number {
    return this.mapSize * this.mapSize * 2; // DEPTH_COMPONENT16 = 2 bytes/texel
  }

  private ensureSize(gl: WebGL2RenderingContext, size: 512 | 1024 | 2048): void {
    if (this.fbo && this.depthTex && this.mapSize === size) return;
    if (this.fbo) gl.deleteFramebuffer(this.fbo);
    if (this.depthTex) gl.deleteTexture(this.depthTex);
    this.fbo = null;
    this.depthTex = null;
    this.mapSize = 0;

    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!tex || !fbo) {
      if (tex) gl.deleteTexture(tex);
      if (fbo) gl.deleteFramebuffer(fbo);
      throw new Error("GpuShadowMap: failed to allocate depth texture/FBO.");
    }

    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.DEPTH_COMPONENT16,
      size,
      size,
      0,
      gl.DEPTH_COMPONENT,
      gl.UNSIGNED_SHORT,
      null,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);

    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fbo);
      gl.deleteTexture(tex);
      throw new Error(`GpuShadowMap: FBO incomplete (status 0x${status.toString(16)}).`);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.fbo = fbo;
    this.depthTex = tex;
    this.mapSize = size;
  }

  private ensureDummyTex(gl: WebGL2RenderingContext): WebGLTexture {
    if (this.dummyTex) return this.dummyTex;
    const tex = gl.createTexture();
    if (!tex) throw new Error("GpuShadowMap: failed to create dummy shadow texture.");
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.DEPTH_COMPONENT16,
      1,
      1,
      0,
      gl.DEPTH_COMPONENT,
      gl.UNSIGNED_SHORT,
      new Uint16Array([0xffff]),
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.dummyTex = tex;
    return tex;
  }

  /**
   * Compute texel-snapped sun ViewProj, resize shadow FBO if quality changed, bind depth-only FBO,
   * and clear depth ready for caster rendering.
   */
  public beginPass(
    gl: WebGL2RenderingContext,
    target: Vec3,
    sunDir: Vec3,
    extent: number,
    quality: QualityTier | AAQuality = "balanced",
  ): void {
    const size = shadowMapSizeForQuality(quality);
    this.ensureSize(gl, size);

    const safeExtent = Math.max(extent, 1e-3);
    computeSunLightViewProj(target, sunDir, safeExtent, size, this.lightViewProj);
    this.texelWorldSize = (2 * safeExtent) / size;

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, size, size);
    gl.colorMask(false, false, false, false);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 2.0);
    gl.clearDepth(1.0);
    gl.clear(gl.DEPTH_BUFFER_BIT);
  }

  /** Restore color writes and unbind shadow map FBO. */
  public endPass(gl: WebGL2RenderingContext): void {
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.colorMask(true, true, true, true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** Bind the shadow depth texture (or a 1x1 unshadowed dummy) to `gl.TEXTURE0 + unit`. */
  public bind(gl: WebGL2RenderingContext, unit: number): void {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, this.depthTex ?? this.ensureDummyTex(gl));
  }

  public onContextRestored(_gl: WebGL2RenderingContext): void {
    this.fbo = null;
    this.depthTex = null;
    this.dummyTex = null;
    this.mapSize = 0;
  }

  public dispose(gl: WebGL2RenderingContext): void {
    if (this.fbo) gl.deleteFramebuffer(this.fbo);
    if (this.depthTex) gl.deleteTexture(this.depthTex);
    if (this.dummyTex) gl.deleteTexture(this.dummyTex);
    this.fbo = null;
    this.depthTex = null;
    this.dummyTex = null;
    this.mapSize = 0;
  }
}
