/**
 * Pure zero-DOM ES2022 world layout, analytical ground-shape math (1:1 twin of FIELD_GROUND_FS),
 * deterministic prop/lantern/grove placement, and 34,000+ interactive foliage tuft generator
 * for "The Field" (MIT-attributed port of Baylel Games' Susuki: The Field).
 */

import type { FoliageTuft, RGB } from "@aastack/core/sim";

export const FIELD_WORLD_HALF = 54;
export const FIELD_BORDER = 4.5;
export const SHRINE_YARD: readonly [number, number] = [0, -19.0];
export const SHRINE_YARD_R = 8.4;
export const TORII_POS: readonly [number, number] = [0, -4.5];
export const PLAYER_SPAWN: readonly [number, number] = [0, 17.5];
export const STREAM_BASE_Z = 11.5;
export const STREAM_SWING = 1.8;
export const STREAM_WAVELEN = 36.0;
export const STREAM_HALF_W = 1.65;

const TWO_PI = Math.PI * 2;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function fract(x: number): number {
  return x - Math.floor(x);
}

/** Sin-free Dave Hoskins 2D hash (bit-consistent across JS and WebGL2 GPUs, exact twin of GLSL hash21). */
function hash21(px: number, py: number): number {
  let x = fract(px * 0.1031);
  let y = fract(py * 0.1030);
  const d = x * (y + 33.33) + y * (x + 33.33);
  x += d;
  y += d;
  return fract((x + y) * x);
}

/** Smooth 2D value noise in [0, 1], exact 1:1 twin of GLSL vnoise(vec2(x, z) / scale). */
export function fieldNoise2D(x: number, z: number, scale: number): number {
  const inv = scale > 1e-6 ? 1 / scale : 1;
  const sx = x * inv;
  const sz = z * inv;
  const ix = Math.floor(sx);
  const iz = Math.floor(sz);
  const fx = sx - ix;
  const fz = sz - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash21(ix, iz);
  const b = hash21(ix + 1, iz);
  const c = hash21(ix, iz + 1);
  const d = hash21(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

/** Analytical centerline X coordinate of the shrine approach path at world Z. */
export function pathCenterX(z: number): number {
  if (z <= SHRINE_YARD[1]) return SHRINE_YARD[0];
  const south = z - SHRINE_YARD[1];
  const ramp = clamp01((south - 14.0) / 14.0);
  return SHRINE_YARD[0] + 5.8 * Math.sin((south * TWO_PI) / 56.0) * ramp;
}

/** Analytical centerline Z coordinate of the east-flowing crossing stream at world X. */
export function streamCenterZ(x: number): number {
  return STREAM_BASE_Z + STREAM_SWING * Math.sin((x * TWO_PI) / STREAM_WAVELEN);
}

/** Signed distance to the shrine path edge (< 0 on the packed ochre path). */
export function signedDistToPath(x: number, z: number): number {
  if (z < SHRINE_YARD[1]) {
    return Math.hypot(x - SHRINE_YARD[0], z - SHRINE_YARD[1]) - 2.0;
  }
  return Math.abs(x - pathCenterX(z)) - 1.95;
}

/** Signed distance to the circular raked-sand shrine courtyard (< 0 inside courtyard). */
export function signedDistToYard(x: number, z: number): number {
  return Math.hypot(x - SHRINE_YARD[0], z - SHRINE_YARD[1]) - SHRINE_YARD_R;
}

/** Signed distance to the crossing stream channel (< 0 in water). */
export function signedDistToStream(x: number, z: number): number {
  return Math.abs(z - streamCenterZ(x)) - STREAM_HALF_W;
}

/** Two-octave organic foliage drift density field in [0, 1] matching FIELD_GROUND_FS 1:1. */
export function driftDensityAt(x: number, z: number): number {
  return (
    fieldNoise2D(x + 31.1, z + 5.7, 9.5) * 0.68 +
    fieldNoise2D(x + 1.8, z + 23.4, 3.2) * 0.32
  );
}

export interface FieldPropPlacement {
  id: string;
  assetKind:
    | "shrine"
    | "torii"
    | "lantern"
    | "fence"
    | "banner_crimson"
    | "banner_gold"
    | "maple_crimson"
    | "maple_amber"
    | "pine"
    | "rock";
  pos: [number, number, number];
  yaw: number;
  scale: number;
  sway?: number;
  solid: boolean;
  colliderHalf?: [number, number, number];
}

export interface FieldLanternSpec {
  id: string;
  pos: [number, number, number];
  lightPos: [number, number, number];
  radius: number;
  color: [number, number, number];
  intensity: number;
  blinkRuleIndex: number;
}

export interface FieldWorldSpec {
  props: FieldPropPlacement[];
  lanterns: FieldLanternSpec[];
  grassTufts: FoliageTuft[];
  pampasTufts: FoliageTuft[];
  banditSpawns: Array<[number, number]>;
  mapleCanopyCenters: Array<[number, number, number]>;
}

function makeXorshift32(seed: number): () => number {
  let state = (seed | 0) || 0x6d2b79f5;
  if (state === 0) state = 0x6d2b79f5;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

function mixTint(a: RGB, b: RGB, t: number): RGB {
  const k = clamp01(t);
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

const GRASS_TINT_A: RGB = [185, 206, 142];
const GRASS_TINT_B: RGB = [214, 198, 134];
const GRASS_TINT_C: RGB = [148, 176, 122];

const PAMPAS_TINT_A: RGB = [246, 232, 198];
const PAMPAS_TINT_B: RGB = [232, 210, 162];
const PAMPAS_TINT_C: RGB = [255, 242, 214];

const LANTERN_COLOR_WARM: [number, number, number] = [255, 178, 86];
const LANTERN_COLOR_AMBER: [number, number, number] = [255, 162, 74];

/**
 * Generates the complete deterministic layout of "The Field":
 * shrine sanctuary, vermilion torii arch, curved cedar tamagaki enclosure, 16 warm stone lanterns,
 * 4 clan banners, autumn maple shrine grove + 54 scattered field trees + 36 perimeter woodland trees,
 * 18 mossy granite boulders, 12 tactical bandit spawns, and 34,000+ interactive foliage tufts.
 */
export function buildFieldLayout(seed = 2026): FieldWorldSpec {
  const rng = makeXorshift32(seed ^ 0x4f1bbcdc);
  const props: FieldPropPlacement[] = [];
  const lanterns: FieldLanternSpec[] = [];
  const mapleCanopyCenters: Array<[number, number, number]> = [];
  const placedTreeXZ: Array<[number, number]> = [];
  const placedSolidXZ: Array<[number, number, number]> = [];

  const recordSolid = (x: number, z: number, clearR: number) => {
    placedSolidXZ.push([x, z, clearR]);
  };

  // 1. Main Shrine Sanctuary & Vermilion Torii Arch
  props.push({
    id: "shrine_main",
    assetKind: "shrine",
    pos: [0, 0, -23.0],
    yaw: 0,
    scale: 1.0,
    solid: true,
    colliderHalf: [2.35, 2.24, 1.95],
  });
  recordSolid(0, -23.0, 3.6);

  props.push({
    id: "torii_gate",
    assetKind: "torii",
    pos: [TORII_POS[0], 0, TORII_POS[1]],
    yaw: 0,
    scale: 1.0,
    solid: false,
  });
  // Reserve torii pillar bases so grass/rocks/trees never clip into the pillars
  recordSolid(TORII_POS[0] - 1.26, TORII_POS[1], 1.15);
  recordSolid(TORII_POS[0] + 1.26, TORII_POS[1], 1.15);

  // 2. Curved Cedar Enclosure (Tamagaki) around SHRINE_YARD, wide open to the south path
  const fenceR = SHRINE_YARD_R + 0.6;
  const fenceCount = 14;
  const openHalfAngle = 0.48;
  const arcSpan = TWO_PI - openHalfAngle * 2;
  for (let i = 0; i < fenceCount; i++) {
    const frac = i / (fenceCount - 1);
    const angle = openHalfAngle + frac * arcSpan;
    const fx = SHRINE_YARD[0] + Math.sin(angle) * fenceR;
    const fz = SHRINE_YARD[1] + Math.cos(angle) * fenceR;
    props.push({
      id: `fence_${i}`,
      assetKind: "fence",
      pos: [fx, 0, fz],
      yaw: angle,
      scale: 1.16,
      solid: true,
      colliderHalf: [1.52, 0.78, 0.36],
    });
    recordSolid(fx, fz, 1.65);
  }

  // 3. Sixteen Warm Stone Lanterns (Toro) lining sanctuary, torii, curving path, and stream ford
  const pathX32 = pathCenterX(3.2);
  const pathX82 = pathCenterX(8.2);
  const pathX148 = pathCenterX(14.8);
  const pathX215 = pathCenterX(21.5);

  const lanternCoords: Array<[number, number]> = [
    // Flanking shrine steps
    [-3.2, -20.0],
    [3.2, -20.0],
    // Flanking courtyard south entrance
    [-3.8, -11.5],
    [3.8, -11.5],
    // Flanking torii gate
    [-3.1, -2.5],
    [3.1, -2.5],
    // Along curving path between torii & stream ford
    [pathX32 - 2.8, 3.2],
    [pathX32 + 2.8, 3.2],
    [pathX82 - 2.9, 8.2],
    [pathX82 + 2.9, 8.2],
    // Flanking stream ford & south approach
    [pathX148 - 2.8, 14.8],
    [pathX148 + 2.8, 14.8],
    [pathX215 - 3.2, 21.5],
    [pathX215 + 3.2, 21.5],
    // Flanking outer shrine grove
    [-7.2, -21.5],
    [7.2, -21.5],
  ];

  for (let i = 0; i < lanternCoords.length; i++) {
    const [lx, lz] = lanternCoords[i];
    const id = `lantern_${i}`;
    const facingYaw = lx < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    props.push({
      id,
      assetKind: "lantern",
      pos: [lx, 0, lz],
      yaw: facingYaw,
      scale: 1.0,
      solid: true,
      colliderHalf: [0.54, 1.21, 0.54],
    });
    lanterns.push({
      id,
      pos: [lx, 0, lz],
      lightPos: [lx, 1.95, lz],
      radius: 10.5,
      color: (i & 1) === 0 ? LANTERN_COLOR_WARM : LANTERN_COLOR_AMBER,
      intensity: 1.55,
      blinkRuleIndex: i % 4,
    });
    recordSolid(lx, lz, 1.15);
  }

  // 4. Four Clan Banners (Nobori) flanking Torii gate and shrine steps
  const bannerDefs: Array<{
    id: string;
    kind: "banner_crimson" | "banner_gold";
    x: number;
    z: number;
    yaw: number;
  }> = [
    { id: "banner_torii_w", kind: "banner_crimson", x: -4.4, z: -4.3, yaw: 0.12 },
    { id: "banner_torii_e", kind: "banner_gold", x: 4.4, z: -4.3, yaw: -0.12 },
    { id: "banner_shrine_w", kind: "banner_gold", x: -4.6, z: -21.2, yaw: 0.24 },
    { id: "banner_shrine_e", kind: "banner_crimson", x: 4.6, z: -21.2, yaw: -0.24 },
  ];
  for (const b of bannerDefs) {
    props.push({
      id: b.id,
      assetKind: b.kind,
      pos: [b.x, 0, b.z],
      yaw: b.yaw,
      scale: 1.0,
      sway: 0.28,
      solid: true,
      colliderHalf: [0.36, 1.4, 0.36],
    });
    recordSolid(b.x, b.z, 0.9);
  }

  // 5. Twelve Tactical Bandit Spawn Points (walkable, clear of water/props/player spawn)
  const banditSpawns: Array<[number, number]> = [
    [-1.4, -1.2],
    [1.8, 2.2],
    [-5.0, -6.8],
    [5.0, -6.8],
    [-5.0, -14.8],
    [5.0, -14.8],
    [-5.2, -19.2],
    [5.2, -19.2],
    [-13.5, 4.5],
    [13.5, 3.8],
    [-12.2, -9.8],
    [12.6, -10.4],
  ];

  // 6. Seven Lush Autumn Maples forming a curved grove behind the shrine (z = -28..-34)
  const groveSpec: Array<{ x: number; z: number; kind: "maple_crimson" | "maple_amber"; scale: number }> = [
    { x: -11.2, z: -28.2, kind: "maple_amber", scale: 1.28 },
    { x: -7.4, z: -30.8, kind: "maple_crimson", scale: 1.28 },
    { x: -3.2, z: -32.6, kind: "maple_crimson", scale: 1.0 },
    { x: 0.6, z: -33.4, kind: "maple_amber", scale: 1.28 },
    { x: 4.6, z: -32.2, kind: "maple_crimson", scale: 1.28 },
    { x: 8.6, z: -30.2, kind: "maple_amber", scale: 1.0 },
    { x: 11.8, z: -28.0, kind: "maple_crimson", scale: 1.28 },
  ];
  for (let i = 0; i < groveSpec.length; i++) {
    const g = groveSpec[i];
    const yaw = rng() * TWO_PI;
    const sway = 0.08 + rng() * 0.04;
    props.push({
      id: `grove_maple_${i}`,
      assetKind: g.kind,
      pos: [g.x, 0, g.z],
      yaw,
      scale: g.scale,
      sway,
      solid: true,
      colliderHalf: [0.58 * g.scale, 2.1 * g.scale, 0.58 * g.scale],
    });
    placedTreeXZ.push([g.x, g.z]);
    mapleCanopyCenters.push([g.x, 2.9 * g.scale, g.z]);
    recordSolid(g.x, g.z, 1.8 * g.scale);
  }

  // Helper to verify tree & boulder placement clearance
  const isClearOfSpawns = (x: number, z: number, minSpawnDist: number): boolean => {
    if (Math.hypot(x - PLAYER_SPAWN[0], z - PLAYER_SPAWN[1]) < 5.0) return false;
    for (let i = 0; i < banditSpawns.length; i++) {
      if (Math.hypot(x - banditSpawns[i][0], z - banditSpawns[i][1]) < minSpawnDist) return false;
    }
    return true;
  };

  const isClearOfSolids = (x: number, z: number, pad: number): boolean => {
    for (let i = 0; i < placedSolidXZ.length; i++) {
      const s = placedSolidXZ[i];
      if (Math.hypot(x - s[0], z - s[1]) < s[2] + pad) return false;
    }
    return true;
  };

  // 7. Fifty-Four Scattered Field Maples & Black Pines across the open meadow
  const fieldTreeTarget = 54;
  let fieldTreeCount = 0;
  for (let attempt = 0; attempt < 2400 && fieldTreeCount < fieldTreeTarget; attempt++) {
    const x = (rng() * 2 - 1) * 44.5;
    const z = (rng() * 2 - 1) * 44.5;
    if (signedDistToPath(x, z) < 4.8) continue;
    if (signedDistToStream(x, z) < 3.2) continue;
    if (signedDistToYard(x, z) < 3.4) continue;
    if (!isClearOfSpawns(x, z, 3.6)) continue;
    if (!isClearOfSolids(x, z, 2.2)) continue;

    let tooCloseTree = false;
    for (let i = 0; i < placedTreeXZ.length; i++) {
      if (Math.hypot(x - placedTreeXZ[i][0], z - placedTreeXZ[i][1]) < 5.2) {
        tooCloseTree = true;
        break;
      }
    }
    if (tooCloseTree) continue;

    const rKind = rng();
    // Richer autumn maples in the northern half, more stately black pines in the outer flanks
    const northBias = z < 4 ? 0.56 : 0.36;
    const assetKind: "maple_crimson" | "maple_amber" | "pine" =
      rKind < northBias * 0.56
        ? "maple_crimson"
        : rKind < northBias
          ? "maple_amber"
          : "pine";
    const scale = rng() < 0.45 ? 1.28 : 1.0;
    const yaw = rng() * TWO_PI;
    const sway = 0.08 + rng() * 0.04;

    props.push({
      id: `field_tree_${fieldTreeCount}`,
      assetKind,
      pos: [x, 0, z],
      yaw,
      scale,
      sway,
      solid: true,
      colliderHalf: [0.56 * scale, 2.1 * scale, 0.56 * scale],
    });
    placedTreeXZ.push([x, z]);
    recordSolid(x, z, 1.5 * scale);
    if (assetKind === "maple_crimson" || assetKind === "maple_amber") {
      mapleCanopyCenters.push([x, 2.9 * scale, z]);
    }
    fieldTreeCount++;
  }

  // 8. Thirty-Six Perimeter Woodland Trees ringing +/- 48..52 so the playable boundary is a natural forest
  const perimCount = 36;
  const perimStep = (4 * 98) / perimCount;
  for (let i = 0; i < perimCount; i++) {
    const d = (i + 0.35 + (rng() - 0.5) * 0.25) * perimStep;
    const radial = 48.0 + rng() * 3.8;
    let x = 0;
    let z = 0;
    if (d < 98) {
      x = -49 + d;
      z = -radial;
    } else if (d < 196) {
      x = radial;
      z = -49 + (d - 98);
    } else if (d < 294) {
      x = 49 - (d - 196);
      z = radial;
    } else {
      x = -radial;
      z = 49 - (d - 294);
    }

    // Keep slight breathing room right where the stream enters/exits east-west edges
    if (Math.abs(z - streamCenterZ(x)) < 2.8) {
      z += z >= streamCenterZ(x) ? 3.2 : -3.2;
    }
    // Keep southern path exit framed rather than blocked
    if (z > 44 && Math.abs(x - pathCenterX(z)) < 3.4) {
      x += x >= pathCenterX(z) ? 4.2 : -4.2;
    }

    const rKind = rng();
    const assetKind: "maple_crimson" | "maple_amber" | "pine" =
      rKind < 0.62 ? "pine" : rKind < 0.82 ? "maple_crimson" : "maple_amber";
    const scale = rng() < 0.55 ? 1.28 : 1.0;
    props.push({
      id: `perim_tree_${i}`,
      assetKind,
      pos: [x, 0, z],
      yaw: rng() * TWO_PI,
      scale,
      sway: 0.08 + rng() * 0.03,
      solid: true,
      colliderHalf: [0.62 * scale, 2.2 * scale, 0.62 * scale],
    });
    if (assetKind === "maple_crimson" || assetKind === "maple_amber") {
      mapleCanopyCenters.push([x, 2.9 * scale, z]);
    }
    recordSolid(x, z, 1.5 * scale);
  }

  // 9. Eighteen Mossy Granite Boulders placed near stream banks, tree roots, and meadow outcrops
  const rockTarget = 18;
  let rockCount = 0;
  for (let attempt = 0; attempt < 900 && rockCount < rockTarget; attempt++) {
    let x: number;
    let z: number;
    if (rockCount < 6) {
      // First 6 boulders accent the stream banks near the crossing
      x = (rng() * 2 - 1) * 36;
      const side = rng() < 0.5 ? -1 : 1;
      z = streamCenterZ(x) + side * (STREAM_HALF_W + 1.1 + rng() * 2.2);
    } else {
      x = (rng() * 2 - 1) * 43;
      z = (rng() * 2 - 1) * 43;
    }

    if (signedDistToPath(x, z) < 2.2) continue;
    if (signedDistToStream(x, z) < 0.85) continue;
    if (signedDistToYard(x, z) < 1.6) continue;
    if (!isClearOfSpawns(x, z, 3.0)) continue;
    if (!isClearOfSolids(x, z, 1.3)) continue;

    const scale = rng() < 0.45 ? 1.35 : 1.0;
    props.push({
      id: `rock_${rockCount}`,
      assetKind: "rock",
      pos: [x, 0, z],
      yaw: rng() * TWO_PI,
      scale,
      solid: true,
      colliderHalf: [0.68 * scale, 0.54 * scale, 0.68 * scale],
    });
    recordSolid(x, z, 1.2 * scale);
    rockCount++;
  }

  // 10. 34,000+ Interactive Foliage Tufts (~28,000 grass tufts + ~6,200 tall Susuki pampas reeds)
  const grassTufts: FoliageTuft[] = [];
  const pampasTufts: FoliageTuft[] = [];

  const grassMin = -48.0;
  const grassMax = 48.0;
  const grassStep = 0.51;

  const isClearOfPropBase = (x: number, z: number, margin: number): boolean => {
    for (let i = 0; i < placedSolidXZ.length; i++) {
      const s = placedSolidXZ[i];
      const dx = x - s[0];
      const dz = z - s[1];
      const r = s[2] * 0.78 + margin;
      if (dx * dx + dz * dz < r * r) return false;
    }
    return true;
  };

  for (let gz = grassMin; gz <= grassMax; gz += grassStep) {
    for (let gx = grassMin; gx <= grassMax; gx += grassStep) {
      const x = gx + (rng() - 0.5) * 0.44;
      const z = gz + (rng() - 0.5) * 0.44;

      if (signedDistToPath(x, z) <= 0.35) continue;
      if (signedDistToYard(x, z) <= 0.4) continue;
      if (signedDistToStream(x, z) <= 0.35) continue;
      if (!isClearOfPropBase(x, z, 0.05)) continue;

      const drift = driftDensityAt(x, z);
      if (drift <= 0.24) continue;

      // Patch-coherent dusk meadow color mixing across 3 organic tones
      const toneN = fieldNoise2D(x + 11.4, z - 19.2, 11.0);
      const fineN = fieldNoise2D(x - 7.3, z + 14.8, 3.8);
      const tBlend = clamp01(toneN * 0.72 + fineN * 0.28);
      const tint: RGB =
        tBlend < 0.5
          ? mixTint(GRASS_TINT_C, GRASS_TINT_A, tBlend * 2.0)
          : mixTint(GRASS_TINT_A, GRASS_TINT_B, (tBlend - 0.5) * 2.0);

      grassTufts.push({
        pos: [x, 0, z],
        scale: 0.85 + rng() * 0.45,
        yaw: rng() * TWO_PI,
        sway: -0.95,
        tint,
        phase: rng() * TWO_PI,
      });
    }
  }

  // Sweeping drifts of tall silvery-gold Susuki pampas reeds concentrated along path shoulders,
  // stream banks, and rolling windward meadow drifts
  const pampasMin = -47.0;
  const pampasMax = 47.0;
  const pampasStep = 0.74;

  for (let pz = pampasMin; pz <= pampasMax; pz += pampasStep) {
    for (let px = pampasMin; px <= pampasMax; px += pampasStep) {
      const x = px + (rng() - 0.5) * 0.78;
      const z = pz + (rng() - 0.5) * 0.78;

      const dPath = signedDistToPath(x, z);
      const dYard = signedDistToYard(x, z);
      const dStream = signedDistToStream(x, z);

      if (dPath <= 0.65 || dYard <= 0.75 || dStream <= 0.45) continue;
      if (!isClearOfPropBase(x, z, 0.25)) continue;

      const drift = driftDensityAt(x, z);
      const plumePatch = fieldNoise2D(x - 21.5, z + 13.7, 7.6);
      const nearPathShoulder = dPath > 1.8 && dPath < 11.0;
      const nearStreamBank = dStream > 1.5 && dStream < 7.0;

      let acceptProb = 0.0;
      if (nearPathShoulder && drift > 0.34) {
        acceptProb = 0.82;
      } else if (nearStreamBank && drift > 0.32) {
        acceptProb = 0.78;
      } else if (drift > 0.46 && plumePatch > 0.44) {
        acceptProb = 0.62;
      } else if (drift > 0.56) {
        acceptProb = 0.32;
      }
      if (acceptProb <= 0 || rng() > acceptProb) continue;

      const tintN = fieldNoise2D(x + 42.2, z - 8.1, 8.5);
      const tint: RGB =
        tintN < 0.48
          ? mixTint(PAMPAS_TINT_B, PAMPAS_TINT_A, tintN / 0.48)
          : mixTint(PAMPAS_TINT_A, PAMPAS_TINT_C, (tintN - 0.48) / 0.52);

      pampasTufts.push({
        pos: [x, 0, z],
        scale: 0.92 + rng() * 0.52,
        yaw: rng() * TWO_PI,
        sway: -1.12,
        tint,
        phase: rng() * TWO_PI,
      });
    }
  }

  return {
    props,
    lanterns,
    grassTufts,
    pampasTufts,
    banditSpawns,
    mapleCanopyCenters,
  };
}
