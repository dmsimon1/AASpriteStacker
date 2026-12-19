/**
 * WebGL2 ES 3.00 Ground & Dusk Sky Fragment Shader (`FIELD_GROUND_FS`) for "The Field".
 *
 * Mathematically 1:1 with `field-layout.ts` (SHRINE_YARD, pathCenterX, streamCenterZ,
 * fieldNoise2D, driftDensityAt). Integrates real Pass 0.5 PCF shadows (`sampleShadowPcf`)
 * and 255 tiled point/spot lights (`evalTiledLights`) with shimmering water specular.
 */

import { SHADOW_MAP_SAMPLE_GLSL, TILED_LIGHTS_GLSL } from "@aastack/core";

export const FIELD_GROUND_FS = `#version 300 es
precision highp float;
precision highp int;

uniform vec2 uResolution;
uniform mat4 uViewProj;
uniform mat4 uInvViewProj;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform float uTimeOfDay;
uniform float uFogDensity;
uniform int uStyle;
uniform float uWaveTime;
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

const vec2 SHRINE_YARD = vec2(0.0, -19.0);
const float SHRINE_YARD_R = 8.4;
const float STREAM_BASE_Z = 11.5;
const float STREAM_SWING = 1.8;
const float STREAM_WAVELEN = 36.0;
const float STREAM_HALF_W = 1.65;
const float TWO_PI = 6.28318530718;

vec3 srgbToLin(vec3 c) {
  return mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, lessThanEqual(c, vec3(0.04045)));
}

vec3 linToSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, c * 12.92, lessThanEqual(c, vec3(0.0031308)));
}

// Sin-free Dave Hoskins 2D hash (bit-consistent 1:1 twin of field-layout.ts hash21)
float hash21(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fieldNoise2D(vec2 xz, float scale) {
  return vnoise(xz / max(scale, 1e-4));
}

float pathCenterX(float z) {
  if (z <= SHRINE_YARD.y) return SHRINE_YARD.x;
  float south = z - SHRINE_YARD.y;
  float ramp = clamp((south - 14.0) / 14.0, 0.0, 1.0);
  return SHRINE_YARD.x + 5.8 * sin((south * TWO_PI) / 56.0) * ramp;
}

float streamCenterZ(float x) {
  return STREAM_BASE_Z + STREAM_SWING * sin((x * TWO_PI) / STREAM_WAVELEN);
}

float signedDistToPath(vec2 xz) {
  if (xz.y < SHRINE_YARD.y) return length(xz - SHRINE_YARD) - 2.0;
  return abs(xz.x - pathCenterX(xz.y)) - 1.95;
}

float signedDistToYard(vec2 xz) {
  return length(xz - SHRINE_YARD) - SHRINE_YARD_R;
}

float signedDistToStream(vec2 xz) {
  return abs(xz.y - streamCenterZ(xz.x)) - STREAM_HALF_W;
}

float driftDensityAt(vec2 xz) {
  return fieldNoise2D(xz + vec2(31.1, 5.7), 9.5) * 0.68
       + fieldNoise2D(xz + vec2(1.8, 23.4), 3.2) * 0.32;
}

float castShadowFallback(vec3 worldPos) {
  float sh = 0.0;
  vec2 sunHoriz = uSunDir.xz / max(uSunDir.y, 0.28);
  for (int i = 0; i < 28; i++) {
    if (i >= uShadowCount) break;
    vec4 sc = uShadowCasters[i];
    if (sc.w <= 0.05) continue;
    float h = max(0.35, sc.y - worldPos.y);
    vec2 proj = sc.xz - sunHoriz * (h * 0.65);
    vec2 rel = worldPos.xz - proj;
    float bound = sc.w * 1.5;
    if (abs(rel.x) > bound || abs(rel.y) > bound) continue;
    float d = length(rel);
    sh = max(sh, 1.0 - smoothstep(sc.w * 0.48, sc.w * 1.05, d));
  }
  return sh;
}

vec3 evalSky(vec3 rd, float duskW, float nightW, float squallW) {
  float h = clamp(rd.y * 1.85, 0.0, 1.0);
  // Bright pastoral morning -> warm amber-violet Susuki dusk -> deep indigo moonlit sky
  vec3 dayTop = vec3(0.30, 0.56, 0.84);
  vec3 dayHor = vec3(0.76, 0.86, 0.92);
  vec3 duskTop = vec3(0.18, 0.17, 0.36);
  vec3 duskMid = vec3(0.46, 0.28, 0.42);
  vec3 duskHor = vec3(0.95, 0.56, 0.32);
  vec3 ngtTop = vec3(0.03, 0.05, 0.14);
  vec3 ngtHor = vec3(0.08, 0.13, 0.26);

  vec3 duskGrad = mix(duskHor, mix(duskMid, duskTop, smoothstep(0.22, 0.82, h)), pow(h, 0.52));
  vec3 dayGrad = mix(dayHor, dayTop, pow(h, 0.55));
  vec3 ngtGrad = mix(ngtHor, ngtTop, pow(h, 0.58));

  vec3 col = mix(mix(dayGrad, duskGrad, duskW), ngtGrad, nightW);

  // Brooding slate-violet storm shift when atmospheric fog/rain density rises
  vec3 squallTop = mix(vec3(0.14, 0.18, 0.25), vec3(0.05, 0.07, 0.12), nightW);
  vec3 squallHor = mix(vec3(0.26, 0.30, 0.37), vec3(0.09, 0.12, 0.19), nightW);
  vec3 squallGrad = mix(squallHor, squallTop, pow(h, 0.6));
  col = mix(col, squallGrad, squallW * 0.72);

  // Subtle drifting twilight cloud ribbons near the upper horizon
  if (rd.y > 0.01) {
    vec2 cloudUv = rd.xz / (rd.y + 0.18) * 1.6 + vec2(uWaveTime * 0.018, 0.0);
    float c1 = vnoise(cloudUv);
    float c2 = vnoise(cloudUv * 2.3 + vec2(4.1, 7.3));
    float cloud = smoothstep(0.50, 0.84, c1 * 0.65 + c2 * 0.35) * smoothstep(0.01, 0.18, rd.y) * (1.0 - smoothstep(0.45, 0.92, rd.y));
    vec3 cloudTint = mix(mix(vec3(0.94, 0.92, 0.88), vec3(0.98, 0.66, 0.44), duskW), vec3(0.16, 0.22, 0.36), nightW);
    cloudTint = mix(cloudTint, vec3(0.22, 0.25, 0.32), squallW * 0.7);
    col = mix(col, cloudTint, cloud * 0.36);
  }

  // Sun / moon glow disc
  float sunDot = max(dot(rd, uSunDir), 0.0);
  vec3 discCol = mix(mix(vec3(1.0, 0.94, 0.78), vec3(1.0, 0.58, 0.28), duskW), vec3(0.72, 0.82, 1.0), nightW);
  float glowStrength = (1.0 - squallW * 0.65) * mix(0.60, 0.36, nightW);
  col += discCol * pow(sunDot, mix(28.0, 56.0, nightW)) * glowStrength;
  return col;
}

void main() {
  bool isLegacy = (uSplitX >= 0.0 && (gl_FragCoord.x / max(uResolution.x, 1.0)) < uSplitX)
    ? (uLeftLegacy == 1)
    : (uRightLegacy == 1);
  vec2 fragPx = gl_FragCoord.xy;
  if (isLegacy) {
    float blk = max(3.0, floor(min(uResolution.x, uResolution.y) / 145.0));
    fragPx = (floor(fragPx / blk) + 0.5) * blk;
  }

  vec2 ndc = (fragPx / max(uResolution, vec2(1.0))) * 2.0 - 1.0;
  vec4 nearP = uInvViewProj * vec4(ndc, -1.0, 1.0);
  nearP /= nearP.w;
  vec4 farP = uInvViewProj * vec4(ndc, 1.0, 1.0);
  farP /= farP.w;
  vec3 ro = nearP.xyz;
  vec3 rd = normalize(farP.xyz - nearP.xyz);

  // Dusk peaks warmly around uTimeOfDay ~ 0.56, night deepens toward 0.88..1.0
  float duskW = clamp(1.0 - abs(uTimeOfDay - 0.54) * 2.15, 0.0, 1.0);
  float nightW = clamp((uTimeOfDay - 0.52) / 0.44, 0.0, 1.0);
  float squallW = smoothstep(0.52, 0.88, uFogDensity);

  vec3 skyCol = evalSky(rd, duskW, nightW, squallW);
  if (rd.y >= -0.0005) {
    outColor = vec4(clamp(skyCol, 0.0, 1.0), 1.0);
    outAux = vec4(0.0, 0.0, isLegacy ? 1.0 : 0.0, 0.0);
    gl_FragDepth = 0.99999;
    return;
  }

  float t = (0.0 - ro.y) / rd.y;
  if (t <= 0.0 || t > 900.0) {
    outColor = vec4(clamp(skyCol, 0.0, 1.0), 1.0);
    outAux = vec4(0.0, 0.0, isLegacy ? 1.0 : 0.0, 0.0);
    gl_FragDepth = 0.99999;
    return;
  }

  vec3 worldPos = ro + rd * t;
  vec2 xz = worldPos.xz;

  // Multi-scale organic noise & crisp art-pixel soil grain
  float drift = driftDensityAt(xz);
  float nBroad = fieldNoise2D(xz + vec2(11.4, -19.2), 11.0);
  float nMed = vnoise(xz * 0.48);
  float nFine = vnoise(xz * 2.15);
  float pixGrain = (hash21(floor(xz * 4.5)) - 0.5) * 0.032;

  float dPath = signedDistToPath(xz);
  float dYard = signedDistToYard(xz);
  float dStream = signedDistToStream(xz);

  // ---------------------------------------------------------------------------
  // 1. LUSH DAPPLED SUSUKI MEADOW & ORGANIC BARE-EARTH DRIFTS
  // ---------------------------------------------------------------------------
  vec3 mossDeep = vec3(0.20, 0.27, 0.17);
  vec3 meadowOlive = vec3(0.32, 0.39, 0.22);
  vec3 meadowAmber = vec3(0.45, 0.42, 0.24);
  vec3 loamEarth = vec3(0.27, 0.22, 0.16);

  vec3 meadowCol = mix(mossDeep, meadowOlive, smoothstep(0.25, 0.72, nBroad * 0.7 + nMed * 0.3));
  meadowCol = mix(meadowCol, meadowAmber, smoothstep(0.52, 0.85, drift * 0.65 + nBroad * 0.35) * 0.62);
  // Reveal damp bare-earth loam wherever grass tuft density thins out (drift <= 0.28)
  float bareMask = 1.0 - smoothstep(0.18, 0.32, drift);
  vec3 albedo = mix(meadowCol, loamEarth, bareMask * 0.72) + (nFine - 0.5) * 0.04 + pixGrain;

  vec3 groundN = vec3(0.0, 1.0, 0.0);
  float rough = 0.86;
  bool isWater = false;

  // ---------------------------------------------------------------------------
  // 2. WARM OCHRE-EARTH RAGGED-EDGED SHRINE PATH
  // ---------------------------------------------------------------------------
  float pathEdgeNoise = (nMed - 0.5) * 0.62 + (nFine - 0.5) * 0.24;
  float pathSoft = 1.0 - smoothstep(-0.22, 0.42, dPath + pathEdgeNoise);
  if (pathSoft > 0.005) {
    vec3 pathCore = vec3(0.56, 0.45, 0.31);
    vec3 pathEdge = vec3(0.39, 0.31, 0.21);
    float centerWear = smoothstep(1.9, 0.35, abs(xz.x - pathCenterX(xz.y)));
    vec3 pCol = mix(pathEdge, pathCore, centerWear * 0.82 + 0.18);
    // Scattered warm pale pebbles along the worn shrine trail
    float pebble = step(0.87, hash21(floor(xz * 3.2))) * 0.07;
    pCol += vec3(pebble) + (nFine - 0.5) * 0.055 + pixGrain;
    albedo = mix(albedo, pCol, pathSoft);
    rough = mix(rough, 0.82, pathSoft);
  }

  // ---------------------------------------------------------------------------
  // 3. RAKED PALE-SAND SHRINE COURTYARD CIRCLE & GRANITE FLAGSTONE APPROACH
  // ---------------------------------------------------------------------------
  float yardMask = 1.0 - smoothstep(-0.22, 0.28, dYard + (nFine - 0.5) * 0.16);
  if (yardMask > 0.005) {
    float distCenter = length(xz - SHRINE_YARD);
    // Concentric Zen raked pale sand grooves
    float rake = sin(distCenter * 10.5) * 0.032 + sin(xz.x * 7.0) * 0.008;
    vec3 sandBase = vec3(0.66, 0.60, 0.49) + rake + (nFine - 0.5) * 0.035 + pixGrain * 0.7;
    albedo = mix(albedo, sandBase, yardMask);
    rough = mix(rough, 0.80, yardMask);
  }
  // Carved granite perimeter stone curb edging the shrine courtyard (open on south entrance)
  float curbAngle = atan(xz.x - SHRINE_YARD.x, xz.y - SHRINE_YARD.y);
  if (abs(dYard) < 0.34 && abs(curbAngle) > 0.46) {
    float blockSeam = fract(curbAngle * 14.0) < 0.08 ? -0.07 : 0.0;
    vec3 curbCol = vec3(0.45, 0.46, 0.44) + blockSeam + pixGrain;
    float curbMask = 1.0 - smoothstep(0.18, 0.34, abs(dYard));
    albedo = mix(albedo, curbCol, curbMask);
  }

  // Hand-laid granite flagstone pavers around shrine steps [0, -21..-11] and beneath Torii gate [0, -6.5..-2.5]
  bool inShrineWalk = abs(xz.x) < 2.25 && xz.y >= -21.5 && xz.y <= -10.8;
  bool inToriiWalk = abs(xz.x) < 2.45 && xz.y >= -6.6 && xz.y <= -2.4;
  if (inShrineWalk || inToriiWalk) {
    vec2 stoneCell = floor(xz * vec2(0.85, 1.05));
    vec2 stoneFrac = fract(xz * vec2(0.85, 1.05));
    float stoneRand = hash21(stoneCell);
    bool inMortar = stoneFrac.x < 0.11 || stoneFrac.x > 0.89 || stoneFrac.y < 0.12 || stoneFrac.y > 0.88;
    if (!inMortar) {
      vec3 flagCol = mix(vec3(0.42, 0.44, 0.43), vec3(0.55, 0.55, 0.51), stoneRand) + pixGrain;
      float edgeFade = inShrineWalk
        ? (1.0 - smoothstep(1.65, 2.25, abs(xz.x)))
        : (1.0 - smoothstep(1.85, 2.45, abs(xz.x)));
      albedo = mix(albedo, flagCol, edgeFade * 0.92);
      rough = mix(rough, 0.72, edgeFade * 0.92);
    } else {
      albedo = mix(albedo, vec3(0.24, 0.30, 0.19), 0.55);
    }
  }

  // ---------------------------------------------------------------------------
  // 4. ANIMATED EAST-FLOWING CROSSING STREAM & SHALLOW PEBBLED FORD
  // ---------------------------------------------------------------------------
  float bankJitter = (nMed - 0.5) * 0.45 + (nFine - 0.5) * 0.14;
  float streamSigned = dStream + bankJitter;
  float fordMask = 1.0 - smoothstep(-0.35, 0.75, dPath);

  // Damp mossy riverbank pebbles bordering the water
  if (streamSigned >= 0.0 && streamSigned < 0.85) {
    float bankT = 1.0 - smoothstep(0.0, 0.85, streamSigned);
    float cobble = hash21(floor(xz * 3.4));
    vec3 bankCol = mix(vec3(0.24, 0.23, 0.19), vec3(0.36, 0.34, 0.28), cobble) + pixGrain;
    albedo = mix(albedo, bankCol, bankT * 0.78);
    rough = mix(rough, 0.44, bankT * 0.75);
  }

  // Flowing stream channel (water flows eastward along +X -> sample x - uWaveTime)
  if (streamSigned < 0.08) {
    isWater = true;
    float depthFrac = clamp(-streamSigned / max(STREAM_HALF_W, 0.5), 0.0, 1.0);

    // Dual-speed eastward-scrolling crisp riffle bands (Susuki-inspired pixel-art water glints)
    vec2 flowUv1 = vec2(xz.x * 1.35 - uWaveTime * 1.75, xz.y * 2.85 + sin(xz.x * 0.55) * 0.4);
    vec2 flowUv2 = vec2(xz.x * 2.65 - uWaveTime * 1.12, xz.y * 4.45 - uWaveTime * 0.22);
    float r1 = vnoise(flowUv1);
    float r2 = vnoise(flowUv2);
    float ripple = r1 * 0.58 + r2 * 0.42;

    // Crisp horizontal current streaks & animated sunlight/moonlight sparkles
    vec2 glintCell = floor(vec2((xz.x - uWaveTime * 1.9) * 2.6, xz.y * 4.8));
    float glintSpark = step(0.91, hash21(glintCell)) * smoothstep(0.52, 0.78, r2);
    float streakBand = smoothstep(0.60, 0.74, sin(xz.y * 5.2 + r1 * 4.2 + xz.x * 0.35 - uWaveTime * 1.6) * 0.5 + 0.5);

    // Perturbed water surface normal so dusk sun/moon and stone lanterns shimmer across the stream!
    float rdx = vnoise(flowUv1 + vec2(0.18, 0.0)) - r1;
    float rdz = vnoise(flowUv2 + vec2(0.0, 0.18)) - r2;
    groundN = normalize(vec3(rdx * 0.95, 1.0, rdz * 0.95));

    vec3 waterDeep = mix(mix(vec3(0.09, 0.23, 0.34), vec3(0.12, 0.20, 0.32), duskW), vec3(0.04, 0.09, 0.18), nightW);
    vec3 waterShallow = mix(mix(vec3(0.20, 0.38, 0.44), vec3(0.28, 0.33, 0.38), duskW), vec3(0.09, 0.17, 0.28), nightW);
    vec3 foamCol = mix(mix(vec3(0.84, 0.90, 0.92), vec3(0.96, 0.80, 0.66), duskW), vec3(0.42, 0.54, 0.72), nightW);

    vec3 wCol = mix(waterShallow, waterDeep, smoothstep(0.05, 0.72, depthFrac));

    // Shallow pebbled ford & stepping stones where the shrine trail crosses the stream
    if (fordMask > 0.02) {
      float gravel = hash21(floor(xz * 4.4));
      vec3 fordBed = mix(vec3(0.46, 0.39, 0.29), vec3(0.60, 0.52, 0.38), gravel);
      vec2 stepCell = floor(xz * 1.15);
      vec2 stepFrac = fract(xz * 1.15) - 0.5;
      float stoneDist = length(stepFrac);
      float hasStepStone = step(0.42, hash21(stepCell + vec2(7.1, 3.3))) * (1.0 - smoothstep(0.24, 0.34, stoneDist));
      fordBed = mix(fordBed, vec3(0.58, 0.58, 0.54), hasStepStone * 0.78);
      wCol = mix(wCol, fordBed, fordMask * (0.50 + hasStepStone * 0.30));
    }

    // Animated current highlights, sparkling glints & shoreline foam
    float crest = smoothstep(0.62, 0.82, ripple);
    float shoreWave = 0.15 + 0.05 * sin(xz.x * 2.1 - uWaveTime * 2.5);
    float shoreFoam = 1.0 - smoothstep(0.0, shoreWave, -streamSigned);
    float fordFoam = fordMask * smoothstep(0.55, 0.78, ripple) * 0.42;
    wCol = mix(wCol, foamCol, clamp(shoreFoam * 0.62 + crest * 0.20 + streakBand * 0.14 + fordFoam + glintSpark * 0.55, 0.0, 0.88));

    // Soft sky reflection tint on water
    vec3 reflSky = evalSky(reflect(rd, groundN), duskW, nightW, squallW);
    float fresnel = pow(1.0 - max(dot(-rd, groundN), 0.0), 3.0);
    wCol = mix(wCol, reflSky, clamp(0.14 + fresnel * 0.38, 0.0, 0.56));

    float edgeBlend = 1.0 - smoothstep(-0.08, 0.08, streamSigned);
    albedo = mix(albedo, wCol, edgeBlend);
    rough = mix(rough, 0.16, edgeBlend);
  }

  // ---------------------------------------------------------------------------
  // 5. DIRECTIONAL DUSK/MOON LIGHTING, PASS 0.5 PCF SHADOWS, & 255 TILED LIGHTS
  // ---------------------------------------------------------------------------
  vec3 baseLin = srgbToLin(clamp(albedo, 0.0, 1.0));

  float sunVis = 1.0;
  if (uShadowParams.x > 0.5) {
    sunVis = sampleShadowPcf(worldPos, vec3(0.0, 1.0, 0.0));
  } else if (uShadowCount > 0) {
    sunVis = 1.0 - castShadowFallback(worldPos) * 0.55;
  }

  // Match FOLIAGE_FS / ENTITY_OBB_FS dusk & moonlight color grading so tufts root seamlessly
  vec3 dayLit = vec3(1.06, 1.03, 0.96);
  vec3 daySh = vec3(0.62, 0.69, 0.82);
  vec3 duskLit = vec3(1.22, 0.96, 0.74);
  vec3 duskSh = vec3(0.46, 0.44, 0.64);
  vec3 ngtLit = vec3(0.46, 0.55, 0.76);
  vec3 ngtSh = vec3(0.18, 0.23, 0.38);

  vec3 litTint = mix(mix(dayLit, duskLit, duskW), ngtLit, nightW);
  vec3 shTint = mix(mix(daySh, duskSh, duskW), ngtSh, nightW);
  // Subtle squall overcast flattening
  litTint = mix(litTint, mix(vec3(0.68, 0.73, 0.80), vec3(0.28, 0.34, 0.48), nightW), squallW * 0.55);

  float ndotl = max(0.0, dot(groundN, uSunDir));
  float directFactor = clamp(smoothstep(0.0, 0.72, ndotl) * sunVis, 0.0, 1.0);
  vec3 envTintLin = srgbToLin(clamp(mix(shTint, litTint, directFactor), 0.0, 2.0));
  vec3 shadedLin = baseLin * envTintLin;

  // Sparkling directional sun/moon specular glint across flowing stream ripples
  vec3 viewDir = normalize(uCamPos - worldPos);
  if (isWater) {
    vec3 halfVec = normalize(uSunDir + viewDir);
    float spec = pow(max(dot(groundN, halfVec), 0.0), 64.0) * sunVis * (1.0 - squallW * 0.65);
    vec3 glintCol = mix(mix(vec3(1.0, 0.95, 0.82), vec3(1.0, 0.68, 0.38), duskW), vec3(0.62, 0.76, 1.0), nightW);
    shadedLin += srgbToLin(glintCol) * spec * 0.85;
  }

  // Real 255 tiled point lights (warm golden stone lantern pools + shimmering stream reflections!)
  if (uTiledLightCount > 0) {
    shadedLin += evalTiledLights(worldPos, groundN, viewDir, rough, 0.0, baseLin);
  }

  // Atmospheric horizon distance fog matching FOLIAGE_FS
  vec3 horCol = evalSky(normalize(vec3(rd.x, 0.025, rd.z)), duskW, nightW, squallW);
  float fogStart = 42.0;
  float fogT = uFogDensity <= 0.001
    ? 0.0
    : clamp(1.0 - exp(-pow(max(0.0, t - fogStart) * 0.0052 * uFogDensity, 1.55)), 0.0, 0.94);

  vec3 finalSrgb = mix(linToSrgb(shadedLin), horCol, fogT);

  vec4 clipP = uViewProj * vec4(worldPos, 1.0);
  gl_FragDepth = clamp((clipP.z / clipP.w) * 0.5 + 0.5, 0.0, 0.99999);
  outColor = vec4(clamp(finalSrgb, 0.0, 1.0), 1.0);
  outAux = vec4(0.0, 0.0, isLegacy ? 1.0 : 0.0, 0.0);
}`;
