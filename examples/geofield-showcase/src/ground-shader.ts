/**
 * Dual-Atmosphere Water & Caustic Lagoon Shader for AA-GeoField:
 *  - uSeed < 50  -> World A: Bioluminescent Sunken Roman Sea Cave (teal Voronoi caustics + live spotlight)
 *  - uSeed >= 50 -> World B: Sunlit Mediterranean Cove (crystalline turquoise sandbars + surf foam + lantern reflections)
 */

export const GEOFIELD_GROUND_FS = `#version 300 es
precision highp float;

uniform vec2 uResolution;
uniform mat4 uViewProj;
uniform mat4 uInvViewProj;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform float uTimeOfDay;
uniform float uFogDensity;
uniform int uStyle;
uniform int uTerrainEnabled;
uniform float uSeed;
uniform float uMaxHeight;
uniform float uTerrainScale;
uniform float uWaveTime;
uniform float uTerraceSteps;
uniform float uStepFactor;
uniform float uSplitX;
uniform int uLeftLegacy;
uniform int uRightLegacy;
uniform int uShadowCount;
uniform vec4 uShadowCasters[28];
uniform int uPointLightCount;
uniform vec4 uPointLights[16];
uniform vec4 uPointLightCols[16];
uniform vec4 uPointLightDirs[16];

in vec2 vUv;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outAux;

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

// Animated underwater Voronoi caustic web for crystalline lagoon & cove floors
float caustic(vec2 p, float t) {
  vec2 ip = floor(p);
  vec2 fp = fract(p);
  float d1 = 8.0;
  float d2 = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      float h = hash21(ip + g);
      vec2 o = 0.5 + 0.42 * sin(t * 0.85 + 6.2831 * vec2(h, fract(h * 17.3)));
      float d = length(g + o - fp);
      if (d < d1) { d2 = d1; d1 = d; }
      else if (d < d2) { d2 = d; }
    }
  }
  return smoothstep(0.18, 0.01, d2 - d1);
}

// Unified real-time 3D Point & Spot Lights on water ripples (uses uPointLights directly!)
vec3 evalWaterPointLights(
  vec3 wp, vec3 N, vec3 viewDir, float rippleMod, out float outEmis
) {
  vec3 total = vec3(0.0);
  outEmis = 0.0;
  for (int i = 0; i < 16; i++) {
    if (i >= uPointLightCount) break;
    vec4 lp = uPointLights[i];
    vec4 lc = uPointLightCols[i];
    vec3 toL = lp.xyz - wp;
    float dist = length(toL);
    if (dist >= lp.w || dist < 1e-4) continue;
    vec3 L = toL / dist;
    float q = 1.0 - dist / lp.w;
    float atten = (q * q) / (1.0 + dist * dist * 0.012);
    float spotMask = 1.0;
    if (lc.w > -0.5) {
      vec4 ld = uPointLightDirs[i];
      float cosA = dot(-L, ld.xyz);
      spotMask = smoothstep(lc.w - ld.w, lc.w + ld.w, cosA);
      if (spotMask <= 0.001) continue;
    }
    vec3 lightCol = pow(clamp(lc.rgb, 0.0, 2.8), vec3(0.4545));
    float ndl = max(0.0, dot(N, L));
    vec3 H = normalize(L + viewDir);
    float spec = pow(max(0.0, dot(N, H)), 24.0) * (0.45 + 0.55 * rippleMod);
    float isSpot = lc.w > -0.5 ? 1.0 : 0.0;
    float poolW = mix(0.42, 1.35, isSpot) * (0.76 + 0.24 * rippleMod);
    float hDist = length(wp.xz - lp.xz);
    float elevRefl = (1.0 - isSpot) * smoothstep(4.0, 9.0, lp.y)
      * exp(-(hDist * hDist) / max(lp.w * lp.w * 0.12, 12.0))
      * (0.35 + 0.65 * rippleMod) * 0.26;
    vec3 contrib = lightCol * spotMask * (atten * (poolW * (0.35 + 0.65 * ndl) + spec * 0.95) + elevRefl * (0.45 + spec * 1.4));
    total += contrib;
    outEmis = max(outEmis, max(contrib.r, max(contrib.g, contrib.b)) * 0.36);
  }
  return total;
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

  bool isCove = uSeed >= 50.0;
  float sunsetW = max(0.0, 1.0 - abs(uTimeOfDay - 0.5) * 2.6);
  float nightW  = clamp((uTimeOfDay - 0.46) / 0.54, 0.0, 1.0);
  vec3 sunD = normalize(uSunDir);

  vec3 skyZen, skyHor;
  if (!isCove) {
    skyZen = mix(vec3(0.024, 0.055, 0.115), vec3(0.012, 0.025, 0.058), nightW);
    skyHor = mix(vec3(0.068, 0.155, 0.215), vec3(0.032, 0.088, 0.135), nightW);
  } else {
    vec3 dayZen = vec3(0.24, 0.54, 0.86);
    vec3 dayHor = vec3(0.76, 0.88, 0.96);
    vec3 sunZen = vec3(0.22, 0.31, 0.56);
    vec3 sunHor = vec3(0.96, 0.64, 0.40);
    vec3 nitZen = vec3(0.035, 0.062, 0.145);
    vec3 nitHor = vec3(0.11, 0.16, 0.28);
    skyZen = mix(mix(dayZen, sunZen, sunsetW), nitZen, nightW);
    skyHor = mix(mix(dayHor, sunHor, sunsetW), nitHor, nightW);
  }

  float upT = pow(clamp(rd.y * 1.45, 0.0, 1.0), 0.72);
  vec3 skyCol = mix(skyHor, skyZen, upT);
  if (isCove) {
    float sunAmt = max(0.0, dot(rd, sunD));
    vec3 sunGlowCol = mix(vec3(1.0, 0.94, 0.82), vec3(1.0, 0.62, 0.34), sunsetW);
    skyCol += sunGlowCol * pow(sunAmt, 14.0) * (1.0 - nightW * 0.85) * 0.52;
  }

  if (rd.y >= -0.001) {
    outColor = vec4(skyCol, 1.0);
    outAux = vec4(0.0, 0.0, isLegacy ? 1.0 : 0.0, 0.0);
    gl_FragDepth = 0.99998;
    return;
  }

  float t = (0.0 - ro.y) / rd.y;
  if (t <= 0.0 || t > 620.0) {
    outColor = vec4(skyCol, 1.0);
    outAux = vec4(0.0, 0.0, isLegacy ? 1.0 : 0.0, 0.0);
    gl_FragDepth = 0.99998;
    return;
  }

  vec3 wp = ro + rd * t;
  vec2 xz = wp.xz;
  float n1 = vnoise(xz * 0.16 + vec2(uWaveTime * 0.18, -uWaveTime * 0.12));
  float n2 = vnoise(xz * 0.52 - vec2(uWaveTime * 0.25, uWaveTime * 0.16));
  vec3 waterN = normalize(vec3((n1 - 0.5) * 0.14 + (n2 - 0.5) * 0.09, 1.0, (n2 - 0.5) * 0.14 - (n1 - 0.5) * 0.08));
  float fres = pow(1.0 - max(0.0, dot(-rd, waterN)), 3.5);
  vec3 reflDir = reflect(rd, waterN);
  vec3 reflCol = mix(skyHor, skyZen, clamp(reflDir.y * 1.4, 0.0, 1.0));

  vec3 col;
  float emis = 0.0;

  if (!isCove) {
    float rRot = length(xz - vec2(0.0, -2.0));
    float shallow = smoothstep(26.0, 4.0, rRot);
    float caust = caustic(xz * 0.30, uWaveTime) * 0.65 + caustic(xz * 0.55 + 4.2, -uWaveTime * 0.7) * 0.35;
    vec3 deepCol = vec3(0.015, 0.055, 0.095);
    vec3 shalCol = vec3(0.045, 0.195, 0.245);
    col = mix(deepCol, shalCol, shallow * 0.85);
    if (rRot < 15.0) {
      float tile = (fract(xz.x * 0.5) < 0.07 || fract(xz.y * 0.5) < 0.07) ? 0.86 : 1.04;
      col *= mix(1.0, tile, smoothstep(15.0, 9.0, rRot));
    }
    col += vec3(0.10, 0.52, 0.58) * caust * (0.28 + shallow * 0.55);
    col += vec3(0.26, 0.72, 0.66) * exp(-rRot * rRot * 0.0085) * 0.62;
    col += vec3(0.85, 0.55, 0.18) * exp(-rRot * rRot * 0.035) * 0.45;
    float ringFoam = smoothstep(0.9, 0.0, abs(rRot - 12.2 + (n2 - 0.5) * 1.1));
    col = mix(col, vec3(0.35, 0.78, 0.82), ringFoam * 0.38);
    col = mix(col, reflCol, fres * 0.48);

    if (uPointLightCount > 0) {
      float pEmis = 0.0;
      col += evalWaterPointLights(wp, waterN, -rd, n2, pEmis);
      emis = max(emis, pEmis);
    }
  } else {
    float dWestCliff = length(xz - vec2(-18.0, -4.0));
    float dEastCliff = length(xz - vec2(20.0, -6.0));
    float shallow = clamp(
      smoothstep(22.0, 9.0, dWestCliff) +
      smoothstep(22.0, 9.0, dEastCliff) +
      smoothstep(18.0, 5.0, abs(xz.y + 8.0)) * 0.35,
      0.0, 1.0
    );
    float caust = caustic(xz * 0.34, uWaveTime * 0.9);
    vec3 deepSea = mix(mix(vec3(0.06, 0.30, 0.48), vec3(0.08, 0.22, 0.40), sunsetW), vec3(0.025, 0.075, 0.155), nightW);
    vec3 shalSea = mix(mix(vec3(0.18, 0.66, 0.68), vec3(0.24, 0.52, 0.56), sunsetW), vec3(0.055, 0.18, 0.26), nightW);
    vec3 sandBed = mix(mix(vec3(0.76, 0.70, 0.52), vec3(0.72, 0.54, 0.38), sunsetW), vec3(0.14, 0.15, 0.22), nightW);

    col = mix(deepSea, shalSea, shallow * 0.82);
    col = mix(col, sandBed, smoothstep(0.68, 1.0, shallow) * 0.42);
    col += vec3(0.28, 0.52, 0.50) * caust * shallow * (1.0 - nightW * 0.72) * 0.38;

    float shoreBand = smoothstep(0.66, 0.82, shallow + (n1 - 0.5) * 0.22) * (1.0 - smoothstep(0.84, 0.98, shallow));
    float foamWave = sin(shallow * 28.0 - uWaveTime * 2.4 + n1 * 5.5) * 0.5 + 0.5;
    float foam = shoreBand * smoothstep(0.45, 0.85, foamWave) * 0.42;
    col = mix(col, mix(vec3(0.92, 0.96, 0.99), vec3(0.96, 0.84, 0.70), sunsetW), foam * (1.0 - nightW * 0.65));

    vec3 H = normalize(sunD - rd);
    float sunGlint = pow(max(0.0, dot(waterN, H)), 64.0) * (1.0 - nightW * 0.85);
    col += mix(vec3(1.0, 0.96, 0.84), vec3(1.0, 0.68, 0.36), sunsetW) * sunGlint * 1.15;
    col = mix(col, reflCol, fres * 0.44);

    if (abs(xz.x) < 15.0 && abs(xz.y + 0.5) < 4.5) {
      float sh = (1.0 - smoothstep(11.0, 15.0, abs(xz.x))) * (1.0 - smoothstep(1.8, 4.5, abs(xz.y + 0.5)));
      col *= (1.0 - sh * 0.34);
    }

    if (uPointLightCount > 0) {
      float pEmis = 0.0;
      col += evalWaterPointLights(wp, waterN, -rd, n2, pEmis);
      emis = max(emis, pEmis);
    }
  }

  float fogT = uFogDensity <= 0.001
    ? 0.0
    : clamp(1.0 - exp(-pow(max(0.0, t - 55.0) * 0.0055 * uFogDensity, 1.5)), 0.0, 0.95);
  vec3 finalCol = mix(col, skyHor, fogT);

  vec4 clipPos = uViewProj * vec4(wp, 1.0);
  gl_FragDepth = clamp((clipPos.z / clipPos.w) * 0.5 + 0.5, 0.0, 0.99997);
  outColor = vec4(finalCol, 1.0);
  outAux = vec4(0.0, emis, isLegacy ? 1.0 : 0.0, 0.0);
}`;
