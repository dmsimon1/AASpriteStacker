/**
 * Infinite Edge-to-Edge Japanese Urban District Ground & Canal Fragment Shader.
 * Renders crisp slate asphalt avenues, zebra crosswalks, yellow tactile braille curb tiles,
 * gridded concrete sidewalks, lush multi-tone neighborhood park lawns with stone paths,
 * concrete waterfront seawall, animated steel-blue Japanese urban canal, and live sun-projected
 * drop shadows from uShadowCasters[28] (which vanish automatically as buildings are un-stacked!).
 */

export const CITY_GROUND_FS = `#version 300 es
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

float castShadowAt(vec3 worldPos) {
  float sh = 0.0;
  vec2 sunHoriz = uSunDir.xz / max(uSunDir.y, 0.34);
  for (int i = 0; i < 28; i++) {
    if (i >= uShadowCount) break;
    vec4 sc = uShadowCasters[i];
    if (sc.w <= 0.05) continue;
    float h = max(0.35, sc.y - worldPos.y);
    vec2 proj = sc.xz - sunHoriz * (h * 0.58);
    vec2 rel = worldPos.xz - proj;
    float bound = sc.w * 1.55;
    if (abs(rel.x) > bound || abs(rel.y) > bound) continue;
    // Soft rounded-box + elliptical footprint shadow for crisp architectural grounding
    vec2 q = abs(rel) - vec2(sc.w * 0.52);
    float dBox = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
    float dCirc = length(rel) - sc.w * 0.62;
    float d = mix(dBox, dCirc, 0.42);
    sh = max(sh, 1.0 - smoothstep(-0.18, sc.w * 0.42 + 0.35, d));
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

  float nightW = clamp((uTimeOfDay - 0.48) / 0.52, 0.0, 1.0);
  vec3 skyCol = mix(vec3(0.76, 0.83, 0.89), vec3(0.08, 0.12, 0.22), nightW);

  if (rd.y >= -0.0005) {
    outColor = vec4(skyCol, 1.0);
    outAux = vec4(0.0, 0.0, isLegacy ? 1.0 : 0.0, 0.0);
    gl_FragDepth = 0.99998;
    return;
  }

  float t = (0.0 - ro.y) / rd.y;
  if (t <= 0.0 || t > 900.0) {
    outColor = vec4(skyCol, 1.0);
    outAux = vec4(0.0, 0.0, isLegacy ? 1.0 : 0.0, 0.0);
    gl_FragDepth = 0.99998;
    return;
  }

  vec3 wp = ro + rd * t;
  vec2 xz = wp.xz;
  float nMed = vnoise(xz * 0.45);
  float nFine = vnoise(xz * 2.1);
  float pixGrain = (hash21(floor(xz * 4.5)) - 0.5) * 0.026;

  // -------------------------------------------------------------------------
  // 1. WATERFRONT JAPANESE CANAL (z >= 20.6) & CONCRETE SEAWALL PROMENADE
  // -------------------------------------------------------------------------
  vec3 col = vec3(0.56, 0.58, 0.62);
  float emis = 0.0;

  if (xz.y >= 20.6) {
    // Shimmering muted Japanese urban canal steel-blue water
    float dWall = xz.y - 20.6;
    vec3 wDeep = vec3(0.32, 0.50, 0.69);
    vec3 wMid  = vec3(0.38, 0.57, 0.75);
    vec3 wFoam = vec3(0.62, 0.77, 0.89);
    float wave1 = sin(xz.x * 0.75 + xz.y * 1.45 - uWaveTime * 1.4 + nMed * 2.2) * 0.5 + 0.5;
    float wave2 = sin(xz.x * 1.9 - xz.y * 0.85 + uWaveTime * 0.95) * 0.5 + 0.5;
    float ripple = smoothstep(0.62, 0.92, wave1 * 0.65 + wave2 * 0.35);
    col = mix(wDeep, wMid, clamp(0.35 + nMed * 0.45 + wave1 * 0.2, 0.0, 1.0));
    col = mix(col, wFoam, ripple * 0.24);

    // Seawall drop shadow & crisp shoreline highlight foam right along z = 20.6
    float wallSh = exp(-dWall * 1.15);
    col *= (1.0 - wallSh * 0.22);
    float edgeLine = smoothstep(0.58, 0.14, abs(dWall - 0.35));
    col = mix(col, wFoam, edgeLine * 0.38);
    // Crisp dark canal embankment water-line edge
    if (dWall < 0.22) col *= 0.66;
  } else if (xz.y >= 19.3) {
    // Concrete canal seawall coping slab with expansion joints & metal coping bar
    float seam = fract(xz.x * 0.32) < 0.05 ? -0.055 : 0.0;
    col = vec3(0.66, 0.69, 0.73) + seam + pixGrain;
    if (xz.y > 20.38) col = vec3(0.42, 0.46, 0.52);
    else if (xz.y < 19.48) col *= 0.86;
  } else {
    // -------------------------------------------------------------------------
    // 2. INFINITE JAPANESE URBAN GRID (Central Hero District + Seamless Outer Blocks)
    // -------------------------------------------------------------------------
    // Main avenues in central district:
    //   N-S Avenue: x in [-4.0, +4.0] (sidewalks [-6.0, -4.0] and [+4.0, +6.0])
    //   E-W Avenue: z in [-4.0, +4.0] (sidewalks [-6.0, -4.0] and [+4.0, +6.0])
    //   Waterfront Street: z in [13.8, 17.8] (sidewalk [17.8, 19.3])
    //   Outer tiling streets every 28 units in X and beyond z < -20.0
    float xTile = mod(xz.x + 14.0, 28.0) - 14.0;
    float zTile = xz.y < -6.0 ? (mod(xz.y + 14.0, 28.0) - 14.0) : xz.y;

    bool inRoadX = abs(xTile) <= 4.0;
    bool inSidewalkX = abs(xTile) > 4.0 && abs(xTile) <= 5.9;
    bool inRoadZ = abs(xz.y) <= 4.0 || (xz.y >= 13.8 && xz.y <= 17.8) || (xz.y <= -20.2 && abs(zTile) <= 4.0);
    bool inSidewalkZ = (abs(xz.y) > 4.0 && abs(xz.y) <= 5.9)
      || (xz.y > 17.8 && xz.y < 19.3)
      || (xz.y >= 12.2 && xz.y < 13.8)
      || (xz.y <= -20.2 && abs(zTile) > 4.0 && abs(zTile) <= 5.9);

    bool inRoad = inRoadX || inRoadZ;
    bool inSidewalk = !inRoad && (inSidewalkX || inSidewalkZ);

    if (inRoad) {
      // Muted slate-blue Japanese asphalt with subtle tire-track wear & fine mineral grit
      vec3 asphBase = vec3(0.37, 0.40, 0.45);
      float wear = (nMed - 0.5) * 0.045 + (nFine - 0.5) * 0.024 + pixGrain;
      col = asphBase + wear;

      // Subtle gutter darkening right alongside curbs
      float distCurbX = inRoadX ? (4.0 - abs(xTile)) : 9.0;
      float distCurbZ = abs(xz.y) <= 4.0
        ? (4.0 - abs(xz.y))
        : (xz.y >= 13.8 && xz.y <= 17.8 ? min(xz.y - 13.8, 17.8 - xz.y) : 9.0);
      float curbD = min(distCurbX, distCurbZ);
      if (curbD < 0.45 && !(inRoadX && inRoadZ)) {
        col *= mix(0.82, 1.0, curbD / 0.45);
      }

      // Crisp off-white painted Japanese road markings (center dashed lines, stop bars, zebra crosswalks!)
      vec3 paintCol = vec3(0.82, 0.84, 0.86) - (1.0 - nFine) * 0.04;
      bool inCrossBox = inRoadX && inRoadZ;

      // Center dashed lines along avenues (outside intersections)
      if (!inCrossBox) {
        if (inRoadX && abs(xTile) < 0.14 && fract(xz.y * 0.24) < 0.52) {
          col = mix(col, paintCol, 0.85);
        }
        if (abs(xz.y) <= 4.0 && abs(xz.y) < 0.14 && fract(xz.x * 0.24) < 0.52) {
          col = mix(col, paintCol, 0.85);
        }
        if (xz.y >= 13.8 && xz.y <= 17.8 && abs(xz.y - 15.8) < 0.12 && fract(xz.x * 0.25) < 0.5) {
          col = mix(col, paintCol, 0.82);
        }
      }

      // Zebra crosswalk stripes framing the main (0, 0) intersection & waterfront T-junction
      bool cwNorth = abs(xTile) <= 3.3 && xz.y >= -5.65 && xz.y <= -4.15;
      bool cwSouth = abs(xTile) <= 3.3 && xz.y >= 4.15 && xz.y <= 5.65;
      bool cwWest  = abs(xz.y) <= 3.3 && xTile >= -5.65 && xTile <= -4.15;
      bool cwEast  = abs(xz.y) <= 3.3 && xTile >= 4.15 && xTile <= 5.65;
      bool cwWater = abs(xTile) <= 3.3 && xz.y >= 12.35 && xz.y <= 13.65;

      if ((cwNorth || cwSouth || cwWater) && fract((xTile + 3.6) * 0.88) < 0.52) {
        col = mix(col, paintCol, 0.86);
      }
      if ((cwWest || cwEast) && fract((xz.y + 3.6) * 0.88) < 0.52) {
        col = mix(col, paintCol, 0.86);
      }

      // Painted white stop bars just behind crosswalks
      if (inRoadX && !inCrossBox && ((abs(xz.y + 6.15) < 0.16 && xTile > 0.25) || (abs(xz.y - 6.15) < 0.16 && xTile < -0.25))) {
        col = mix(col, paintCol, 0.82);
      }
      if (abs(xz.y) <= 4.0 && !inCrossBox && ((abs(xTile + 6.15) < 0.16 && xz.y < -0.25) || (abs(xTile - 6.15) < 0.16 && xz.y > 0.25))) {
        col = mix(col, paintCol, 0.82);
      }

      // Subtle circular cast-iron Tokyo manhole covers along street centerlines
      vec2 mhCell = floor((xz + vec2(3.5, 2.0)) / 11.0);
      vec2 mhLocal = fract((xz + vec2(3.5, 2.0)) / 11.0) * 11.0 - 5.5;
      if (length(mhLocal) < 0.48 && abs(xTile) < 2.2) {
        col = vec3(0.29, 0.32, 0.37) + (length(mhLocal) > 0.40 ? 0.06 : 0.0);
      }
    } else if (inSidewalk) {
      // Crisp gridded Japanese concrete paver sidewalks with raised granite curbstone rim
      vec2 pCell = floor(xz * 1.4);
      vec2 pFrac = fract(xz * 1.4);
      float tileVar = (hash21(pCell) - 0.5) * 0.045;
      bool joint = pFrac.x < 0.07 || pFrac.y < 0.07;
      col = vec3(0.59, 0.61, 0.65) + tileVar + (joint ? -0.055 : 0.0) + pixGrain * 0.6;

      // Light granite curbstone edge bordering asphalt roads
      bool nearCurb = (abs(xTile) > 4.0 && abs(xTile) < 4.34)
        || (abs(xz.y) > 4.0 && abs(xz.y) < 4.34)
        || (xz.y > 17.8 && xz.y < 18.14)
        || (xz.y > 13.46 && xz.y < 13.8);
      if (nearCurb) {
        col = vec3(0.70, 0.72, 0.76) + (fract((xz.x + xz.y) * 0.8) < 0.08 ? -0.08 : 0.0);
      }

      // Authentic Japanese yellow tactile braille paving strips right at intersection corners!
      bool nearCorner = (abs(abs(xTile) - 4.75) < 0.30 && abs(xz.y) > 4.4 && abs(xz.y) < 5.75)
        || (abs(abs(xz.y) - 4.75) < 0.30 && abs(xTile) > 4.4 && abs(xTile) < 5.75);
      if (nearCorner) {
        float bump = (fract(xz.x * 7.0) < 0.5 && fract(xz.y * 7.0) < 0.5) ? 0.04 : -0.03;
        col = vec3(0.84, 0.74, 0.30) + bump;
      }
    } else {
      // -------------------------------------------------------------------------
      // 3. CITY BLOCK INTERIORS: PARK LAWNS, STONE PLAZAS, & PAVED ALLEYS
      // -------------------------------------------------------------------------
      // Block B: Upper-Right Neighborhood Park (x in [5.9, 22.1], z in [-20.2, -5.9])
      bool inMainPark = xz.x >= 5.9 && xz.x <= 22.1 && xz.y >= -20.2 && xz.y <= -5.9;
      // Block D Pocket Park: Foreground-Left mini lawn (x in [-13.4, -5.9], z in [5.9, 12.2])
      bool inPocketPark = xz.x >= -13.4 && xz.x <= -5.9 && xz.y >= 5.9 && xz.y <= 12.2;
      // Repeating distant park quadrants so outer city has balanced green & concrete
      bool inOuterPark = (xz.x > 28.0 || xz.x < -28.0 || xz.y < -26.0)
        && hash21(floor((xz + 14.0) / 28.0)) > 0.62;

      if (inMainPark || inPocketPark || inOuterPark) {
        // Multi-tone desaturated Japanese park grass with gentle organic patches + pixel grain
        vec3 gDark = vec3(0.34, 0.52, 0.27);
        vec3 gMid  = vec3(0.42, 0.62, 0.34);
        vec3 gSun  = vec3(0.50, 0.70, 0.40);
        float tuft = vnoise(xz * 1.15);
        col = mix(gDark, mix(gMid, gSun, smoothstep(0.42, 0.82, nMed * 0.6 + tuft * 0.4)), clamp(0.28 + tuft * 0.72, 0.0, 1.0));
        col += (hash21(floor(xz * 3.8)) - 0.5) * 0.038;

        // Warm tan park gravel footpaths & central circular stone clearing in Main Park!
        if (inMainPark) {
          float dCenter = length(xz - vec2(13.8, -12.8));
          bool onPath = abs(xz.x - 13.8) < 1.15 || abs(xz.y + 12.8) < 1.15 || dCenter < 3.1;
          bool pathBorder = !onPath && (abs(xz.x - 13.8) < 1.42 || abs(xz.y + 12.8) < 1.42 || dCenter < 3.4);
          if (onPath) {
            col = vec3(0.68, 0.65, 0.59) + (nFine - 0.5) * 0.05 + pixGrain;
          } else if (pathBorder) {
            col = vec3(0.56, 0.57, 0.58);
          }
          // Stone perimeter wall curb bordering park edge
          if (xz.x < 6.35 || xz.x > 21.65 || xz.y > -6.35 || xz.y < -19.75) {
            col = vec3(0.64, 0.66, 0.69) + (fract((xz.x + xz.y) * 1.2) < 0.08 ? -0.07 : 0.0);
          }
        }
        if (inPocketPark) {
          if (xz.x < -13.0 || xz.x > -6.3 || xz.y < 6.3 || xz.y > 11.8) {
            col = vec3(0.64, 0.66, 0.69);
          }
        }
      } else {
        // Paved urban concrete lot / tiled courtyard / narrow Japanese back alley
        vec2 lotCell = floor(xz * 1.0);
        vec2 lotFrac = fract(xz * 1.0);
        float lotVar = (hash21(lotCell) - 0.5) * 0.036;
        bool seam = lotFrac.x < 0.055 || lotFrac.y < 0.055;
        col = vec3(0.54, 0.56, 0.60) + lotVar + (seam ? -0.045 : 0.0) + pixGrain;

        // Narrow dark-asphalt service alley between foreground residential houses (z ~ 9.8, x in [12, 22])
        if (xz.x >= 12.4 && xz.x <= 22.0 && abs(xz.y - 9.8) < 0.95) {
          col = vec3(0.42, 0.45, 0.50) + pixGrain;
        }
      }
    }
  }

  // Soft sunlit cool-slate shadows cast by live standing buildings, trees, vehicles, and patrol chopper
  if (uShadowCount > 0) {
    float sh = castShadowAt(wp);
    vec3 shTint = xz.y >= 20.6 ? vec3(0.68, 0.74, 0.84) : vec3(0.66, 0.70, 0.78);
    col = mix(col, col * shTint, sh * 0.54);
  }

  // Slight daylight-to-dusk ambient modulation
  col *= mix(vec3(1.0), vec3(0.32, 0.38, 0.55), nightW);

  float fogT = uFogDensity <= 0.001
    ? 0.0
    : clamp(1.0 - exp(-pow(max(0.0, t - 75.0) * 0.004 * uFogDensity, 1.45)), 0.0, 0.55);
  vec3 finalCol = mix(col, skyCol, fogT);

  vec4 clipPos = uViewProj * vec4(wp, 1.0);
  gl_FragDepth = clamp((clipPos.z / clipPos.w) * 0.5 + 0.5, 0.0, 0.99997);
  outColor = vec4(finalCol, 1.0);
  outAux = vec4(0.0, emis, isLegacy ? 1.0 : 0.0, 0.0);
}`;
