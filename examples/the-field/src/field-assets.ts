/**
 * Pure zero-DOM ES2022 micro-voxel asset builder and 2-bone IK fighter baker
 * for "The Field" (MIT-attributed port of Baylel Games' Susuki: The Field).
 *
 * Every grounded asset explicitly sets ground-anchored `pivot: [W/2, L/2, 0]` and
 * `computeSdf: false` for fast startup baking and crisp `voxel-dda` silhouettes.
 */

import type { RGB, SceneWorld, Vec3, VolumeAsset } from "@aastack/core/sim";
import {
  PALETTES,
  VoxelCanvas,
  bakeRigToAnimatedAssets,
  hash3,
  mixRgb,
  registerSizedAssetVariants,
  shadeRgb,
  type AssetSizeFamily,
  type FigureDef,
  type RigClipDef,
} from "@aastack/blueprint";

const P = PALETTES.hd2dFeudal;

export interface FieldAssetPack {
  shrineId: string;
  toriiId: string;
  lanternId: string;
  fenceId: string;
  bannerCrimsonId: string;
  bannerGoldId: string;
  grassId: string;
  pampasId: string;
  mapleCrimson: AssetSizeFamily;
  mapleAmber: AssetSizeFamily;
  pine: AssetSizeFamily;
  rock: AssetSizeFamily;
  roninClips: Record<"idle" | "run" | "slash" | "whirl" | "guard" | "dash" | "hurt", string[]>;
  banditClips: Record<"idle" | "run" | "windup" | "slash" | "stun" | "down", string[]>;
}

/**
 * Removes tiny disconnected floating outer flecks (6-connected BFS) so stippled
 * organic foliage crowns and rocks always compile with 1 clean connected component.
 */
function keepLargestComponent(v: VoxelCanvas): void {
  const { w, l, h, rgba } = v;
  const area = w * l;
  const total = area * h;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  const compIds = new Int32Array(total);
  compIds.fill(-1);

  let bestComp = -1;
  let bestCount = 0;
  let compNum = 0;

  for (let start = 0; start < total; start++) {
    if (visited[start] || rgba[start * 4 + 3] < 128) continue;
    visited[start] = 1;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    compIds[start] = compNum;

    while (head < tail) {
      const idx = queue[head++];
      const z = Math.floor(idx / area);
      const rem = idx - z * area;
      const y = Math.floor(rem / w);
      const x = rem - y * w;

      if (x > 0) {
        const n = idx - 1;
        if (!visited[n] && rgba[n * 4 + 3] >= 128) {
          visited[n] = 1;
          compIds[n] = compNum;
          queue[tail++] = n;
        }
      }
      if (x + 1 < w) {
        const n = idx + 1;
        if (!visited[n] && rgba[n * 4 + 3] >= 128) {
          visited[n] = 1;
          compIds[n] = compNum;
          queue[tail++] = n;
        }
      }
      if (y > 0) {
        const n = idx - w;
        if (!visited[n] && rgba[n * 4 + 3] >= 128) {
          visited[n] = 1;
          compIds[n] = compNum;
          queue[tail++] = n;
        }
      }
      if (y + 1 < l) {
        const n = idx + w;
        if (!visited[n] && rgba[n * 4 + 3] >= 128) {
          visited[n] = 1;
          compIds[n] = compNum;
          queue[tail++] = n;
        }
      }
      if (z > 0) {
        const n = idx - area;
        if (!visited[n] && rgba[n * 4 + 3] >= 128) {
          visited[n] = 1;
          compIds[n] = compNum;
          queue[tail++] = n;
        }
      }
      if (z + 1 < h) {
        const n = idx + area;
        if (!visited[n] && rgba[n * 4 + 3] >= 128) {
          visited[n] = 1;
          compIds[n] = compNum;
          queue[tail++] = n;
        }
      }
    }

    if (tail > bestCount) {
      bestCount = tail;
      bestComp = compNum;
    }
    compNum++;
  }

  if (compNum <= 1) return;
  for (let i = 0; i < total; i++) {
    if (compIds[i] !== -1 && compIds[i] !== bestComp) {
      rgba[i * 4 + 3] = 0;
      v.emis[i] = 0;
    }
  }
}

/** Paints a smooth tapered 3D bark segment from `a` to `b` for gnarled tree trunks & limbs. */
function paintBarkBranch(
  v: VoxelCanvas,
  a: Vec3,
  b: Vec3,
  rA: number,
  rB: number,
  colDark: RGB,
  colLight: RGB,
  seed: number,
): void {
  const rMax = Math.max(rA, rB) + 0.5;
  const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0]) - rMax));
  const x1 = Math.min(v.w - 1, Math.ceil(Math.max(a[0], b[0]) + rMax));
  const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1]) - rMax));
  const y1 = Math.min(v.l - 1, Math.ceil(Math.max(a[1], b[1]) + rMax));
  const z0 = Math.max(0, Math.floor(Math.min(a[2], b[2]) - rMax));
  const z1 = Math.min(v.h - 1, Math.ceil(Math.max(a[2], b[2]) + rMax));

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
          ab2 > 1e-6
            ? Math.max(0, Math.min(1, ((px - a[0]) * abx + (py - a[1]) * aby + (pz - a[2]) * abz) / ab2))
            : 0;
        const cx = a[0] + abx * t;
        const cy = a[1] + aby * t;
        const cz = a[2] + abz * t;
        const rad = rA + (rB - rA) * t;
        const dx = px - cx;
        const dy = py - cy;
        const dz = pz - cz;
        if (dx * dx + dy * dy + dz * dz <= rad * rad) {
          const grain = (hash3(x, y, z, seed) / 255 - 0.5) * 16;
          const barkCol = mixRgb(colDark, colLight, Math.max(0, Math.min(1, 0.35 + (dx / Math.max(0.5, rad)) * 0.35 + t * 0.25)));
          v.set(x, y, z, shadeRgb(barkCol, grain));
        }
      }
    }
  }
}

/**
 * 1. FEUDAL SHINTO SHRINE SANCTUARY (34x28x32, voxelScale 0.14, pivot [17, 14, 0])
 * Front entrance faces -Y (world +Z south toward the Torii gate and player approach).
 */
function createShrineAsset(): VolumeAsset {
  const W = 34;
  const L = 28;
  const H = 32;
  const v = new VoxelCanvas(W, L, H, 0.14);

  // Multi-tiered mossy granite stone plinth (z = 0..5)
  for (let z = 0; z <= 2; z++) {
    v.chamferRect(z, 2, 5, 31, 25, 2, (x, y) => {
      const h = hash3(x, y, z, 11) / 255;
      const isMoss = z <= 1 && (x <= 4 || x >= 29 || y >= 23) && h > 0.58;
      const base = isMoss ? P.stoneMoss : z === 0 ? P.stoneDark : P.stoneMid;
      const seam = ((x % 4 === 0 || y % 4 === 0) && z > 0) ? -12 : 0;
      return shadeRgb(base, (h - 0.5) * 18 + seam);
    });
  }
  for (let z = 3; z <= 5; z++) {
    v.chamferRect(z, 3, 6, 30, 24, 1, (x, y) => {
      const h = hash3(x, y, z, 17) / 255;
      const base = z === 5 ? P.stoneLight : P.stoneMid;
      const seam = x % 5 === 0 ? -10 : 0;
      return shadeRgb(base, (h - 0.5) * 14 + seam);
    });
  }

  // Ceremonial front stone stairs on the south (-y) side (y = 0..5, x = 12..21)
  for (let step = 0; step <= 5; step++) {
    const yStart = step;
    v.box(12, yStart, step, 21, 5, step, (x, y, z) => {
      const h = hash3(x, y, z, 23) / 255;
      const isEdge = y === yStart;
      return shadeRgb(isEdge ? P.stoneLight : P.stoneMid, (h - 0.5) * 14);
    });
    // Flanking stepped stone cheek-walls
    const railTop = Math.min(6, step + 1);
    v.box(11, yStart, step, 11, 5, railTop, P.stoneDark, 0, 8, 29);
    v.box(22, yStart, step, 22, 5, railTop, P.stoneDark, 0, 8, 31);
  }

  // Dark weathered cedar veranda deck (z = 5)
  v.box(4, 6, 5, 29, 23, 5, (x, y, z) => {
    const plank = x % 2 === 0 ? 6 : -6;
    const h = (hash3(x, y, z, 37) / 255 - 0.5) * 10;
    return shadeRgb(P.timberMid, plank + h);
  });

  // Vermilion veranda railings along front left/right and sides (z = 6..8)
  for (const x of [4, 7, 10, 23, 26, 29]) {
    v.box(x, 6, 6, x, 6, 8, P.toriiVermilion, 0, 6, 41);
    v.set(x, 6, 9, P.goldLeaf);
  }
  v.box(4, 6, 6, 10, 6, 6, P.toriiDark, 0, 5, 42);
  v.box(4, 6, 8, 10, 6, 8, P.toriiHi, 0, 5, 43);
  v.box(23, 6, 6, 29, 6, 6, P.toriiDark, 0, 5, 44);
  v.box(23, 6, 8, 29, 6, 8, P.toriiHi, 0, 5, 45);
  for (const sx of [4, 29]) {
    v.box(sx, 6, 6, sx, 22, 6, P.toriiDark, 0, 5, 46);
    v.box(sx, 6, 8, sx, 22, 8, P.toriiVermilion, 0, 5, 47);
    for (const py of [10, 14, 18, 22]) {
      v.box(sx, py, 6, sx, py, 8, P.toriiVermilion);
    }
  }

  // Sanctuary timber walls (x = 6..27, y = 10..22, z = 6..18)
  v.texturedShell(6, 10, 6, 27, 22, 18, P.timberDark, {
    thick: 2,
    courseZ: 4,
    panelStep: 4,
    noise: 9,
    seed: 53,
    cornerCol: P.toriiVermilion,
  });

  // White plaster upper frieze band beneath eaves (classic Shinto wall contrast)
  for (let z = 15; z <= 17; z++) {
    v.blockSlice(z, 6, 10, 27, 22, (_side, t, _len, x, y) => {
      if (t % 4 === 0) return P.timberDark;
      return shadeRgb(P.shideWhite, (hash3(x, y, z, 59) / 255 - 0.5) * 12);
    }, P.toriiVermilion);
  }

  // Vermilion front porch columns & corner columns (z = 6..18)
  const frontPillars = [6, 12, 20, 26];
  for (const px of frontPillars) {
    v.box(px, 7, 6, px + 1, 8, 6, P.lacquerBlack, 0, 4, 61);
    v.box(px, 7, 7, px + 1, 8, 17, P.toriiVermilion, 0, 7, 63);
    v.box(px, 7, 17, px + 1, 8, 17, P.goldLeaf);
    v.box(px, 7, 18, px + 1, 8, 18, P.toriiDark);
  }
  // Connect porch top tie beam back to main sanctuary walls
  v.box(5, 7, 17, 28, 8, 18, P.toriiVermilion, 0, 6, 67);
  v.box(6, 8, 17, 7, 10, 18, P.toriiDark);
  v.box(26, 8, 17, 27, 10, 18, P.toriiDark);
  v.box(12, 8, 17, 13, 10, 18, P.toriiDark);
  v.box(20, 8, 17, 21, 10, 18, P.toriiDark);

  // Recessed warm glowing shoji lattice windows on East (+x) and West (-x) walls
  v.recessedWindow({
    face: "-x",
    wallCoord: 6,
    uCenter: 16,
    zBot: 9,
    halfW: 3,
    height: 6,
    frame: P.timberDark,
    sill: P.toriiVermilion,
    depth: 2,
    lit: true,
    warm: true,
    mullionV: true,
    mullionH: true,
    litColor: P.shojiGlow,
    litEmissive: 155,
  });
  v.recessedWindow({
    face: "+x",
    wallCoord: 27,
    uCenter: 16,
    zBot: 9,
    halfW: 3,
    height: 6,
    frame: P.timberDark,
    sill: P.toriiVermilion,
    depth: 2,
    lit: true,
    warm: true,
    mullionV: true,
    mullionH: true,
    litColor: P.shojiGlow,
    litEmissive: 155,
  });

  // Open recessed front sanctuary doorway (-y at y = 10..11) + glowing golden interior altar
  v.clearBox(14, 10, 6, 19, 12, 14);
  // Dark interior floor & rear backdrop inside sanctum
  v.box(12, 12, 6, 21, 19, 6, P.lacquerBlack);
  v.box(12, 18, 7, 21, 19, 15, P.timberDark, 0, 6, 71);
  // Vermilion door jambs & gilded transom lintel
  v.box(13, 10, 6, 13, 11, 15, P.toriiVermilion);
  v.box(20, 10, 6, 20, 11, 15, P.toriiVermilion);
  v.box(13, 10, 15, 20, 11, 15, P.goldLeaf);
  // Glowing golden interior altar table & sacred lantern/mirror core (emissive 225)
  v.box(14, 15, 7, 19, 17, 8, P.lacquerBlack);
  v.box(15, 15, 9, 18, 17, 9, P.goldLeaf, 60);
  v.box(15, 15, 10, 18, 17, 13, P.lanternGlow, 225);
  v.box(16, 15, 11, 17, 16, 12, P.lanternCore, 245);

  // Wooden slatted offering box (saisen-bako) on front veranda (x = 14..19, y = 7..9, z = 6..8)
  v.box(14, 7, 6, 19, 9, 8, (x, y, z) => {
    if (z === 8 && y === 8 && x >= 15 && x <= 18) {
      return x % 2 === 0 ? P.timberDark : P.timberWeathered;
    }
    return shadeRgb(P.timberWeathered, (hash3(x, y, z, 73) / 255 - 0.5) * 14);
  });

  // Braided shimenawa sacred rope + 4 face-connected white shide strips under front porch beam
  v.box(12, 7, 16, 21, 7, 16, (x, _y, _z) => (x % 2 === 0 ? P.thatchLight : P.thatchDark));
  v.box(14, 7, 15, 19, 7, 15, (x, _y, _z) => (x % 2 === 0 ? P.thatchLight : P.thatchDark));
  for (const sx of [13, 15, 18, 20]) {
    v.set(sx, 7, 15, P.shideWhite);
    v.set(sx, 7, 14, P.shideWhite);
    v.set(sx, 7, 13, shadeRgb(P.shideWhite, -12));
  }

  // Corbel bracket belt (z = 18..19) supporting sweeping curved irimoya roof
  v.box(4, 5, 18, 29, 24, 18, P.timberDark, 0, 5, 79);
  for (let x = 4; x <= 29; x += 3) {
    v.box(x, 4, 18, x + 1, 25, 19, P.toriiDark);
  }

  // Sweeping curved charcoal-slate irimoya tile roof (z = 19..30, ridge along X so grand slope faces south)
  const roofBaseZ = 19;
  const roofLayers = 11;
  for (let dz = 0; dz < roofLayers; dz++) {
    const z = roofBaseZ + dz;
    const t = dz / (roofLayers - 1);
    // Concave Japanese roof flare: broad sweeping lower skirt narrowing sharply toward upper ridge
    const curve = Math.pow(t, 0.78);
    const halfY = Math.max(1.0, 12.6 * (1 - curve));
    // Hip taper on lower skirt, straightening into triangular gable ends on upper half
    const hipT = Math.min(1, t * 1.45);
    const halfX = Math.max(11.0, 16.4 - 4.2 * hipT);
    const lx0 = Math.max(0, Math.round(16.5 - halfX));
    const lx1 = Math.min(W - 1, Math.round(16.5 + halfX));
    const ly0 = Math.max(1, Math.round(14.5 - halfY));
    const ly1 = Math.min(L - 2, Math.round(14.5 + halfY));

    for (let y = ly0; y <= ly1; y++) {
      for (let x = lx0; x <= lx1; x++) {
        const onXEdge = x === lx0 || x === lx1;
        const onYEdge = y === ly0 || y === ly1;
        const isUpperGable = dz >= 5 && onXEdge && !onYEdge && dz < roofLayers - 1;
        const rib = (x & 1) === 0 ? 11 : -9;
        const noise = (hash3(x, y, z, 83) / 255 - 0.5) * 12;

        let col: RGB;
        if (dz === roofLayers - 1) {
          col = (x === lx0 || x === lx1) ? P.goldLeaf : P.kawaraDark;
        } else if (dz === 0 && (onXEdge || onYEdge)) {
          col = P.kawaraHi;
        } else if (isUpperGable) {
          col = P.shideWhite;
        } else {
          const base = dz < 3 ? P.kawaraDark : dz < 7 ? P.kawaraMid : P.kawaraHi;
          col = shadeRgb(base, rib + noise);
        }
        v.set(x, y, z, col);
      }
    }
  }

  // Upturned curved eave corners (face-connected to z = 19..20 skirt, zero floating tips)
  const cornerEaves: Array<[number, number]> = [
    [0, 2],
    [32, 2],
    [0, 25],
    [32, 25],
  ];
  for (const [cx, cy] of cornerEaves) {
    v.box(cx, cy, 20, cx + 1, cy + 1, 20, P.kawaraHi);
    const tipX = cx === 0 ? 0 : 33;
    const tipY = cy === 2 ? 1 : 26;
    v.set(tipX, tipY, 21, P.kawaraHi);
    v.set(cx === 0 ? 1 : 32, cy === 2 ? 2 : 25, 21, P.kawaraMid);
  }

  // Gilded ridge beam + raised onigawara/chigi end ornaments crowning z = 30..31
  v.box(4, 14, 30, 29, 15, 30, (x, _y, _z) => (x % 3 === 0 ? P.goldLeaf : P.kawaraDark));
  v.box(3, 14, 30, 5, 15, 31, P.goldLeaf);
  v.box(28, 14, 30, 30, 15, 31, P.goldLeaf);
  v.box(15, 14, 31, 18, 15, 31, P.goldLeaf);

  v.socket("altar", [17, 15, 11]);
  v.socket("steps", [17, 2, 1]);
  keepLargestComponent(v);

  return v.build("field_shrine", {
    name: "Field Shinto Shrine",
    pivot: [W * 0.5, L * 0.5, 0],
    voxelScale: 0.14,
    computeSdf: false,
  });
}

/**
 * 2. VERMILION TORII GATE (36x12x34, voxelScale 0.14, pivot [18, 6, 0])
 * Wide central archway clear between pillars x=7..10 and x=25..28 (~2.0 world units wide).
 */
function createToriiAsset(): VolumeAsset {
  const W = 36;
  const L = 12;
  const H = 34;
  const v = new VoxelCanvas(W, L, H, 0.14);

  const pillarsX = [8.5, 26.5];
  const cy = 5.5;

  for (const cx of pillarsX) {
    // Dark granite stone pillar boots (nemaki, z = 0..4)
    v.cylinder(cx, cy, 0, 4, 2.25, (x, y, z) => {
      const h = hash3(x, y, z, 101) / 255;
      if (z === 0 && h > 0.62) return P.stoneMoss;
      return shadeRgb(z >= 3 ? P.lacquerBlack : P.stoneDark, (h - 0.5) * 14);
    }, { rTop: 1.95 });

    // Sturdy vermilion cylindrical columns (hashira, z = 5..28)
    v.cylinder(cx, cy, 5, 28, 1.85, (x, y, z) => {
      const sideShade = (x - cx) * 6;
      const noise = (hash3(x, y, z, 107) / 255 - 0.5) * 12;
      const base = z < 8 ? P.toriiDark : P.toriiVermilion;
      return shadeRgb(base, sideShade + noise);
    }, { rTop: 1.55 });

    // Dark lacquer column collar ring (daiwa) right under shimaki
    v.cylinder(cx, cy, 26, 27, 1.9, P.lacquerBlack);
  }

  // Lower penetrating tie beam (nuki, z = 22..24) with black lacquer end caps & wedges
  v.box(3, 5, 22, 32, 6, 24, (x, y, z) => {
    if (x === 3 || x === 32) return P.lacquerBlack;
    const isTop = z === 24;
    return shadeRgb(isTop ? P.toriiHi : P.toriiVermilion, (hash3(x, y, z, 113) / 255 - 0.5) * 10);
  });
  // Wedges (kusabi) bracing the tie beam against both pillars
  for (const cx of pillarsX) {
    v.box(Math.round(cx - 2), 4, 22, Math.round(cx + 2), 7, 23, P.lacquerBlack);
  }

  // Central gold-framed black plaque (gakuzuka, x = 15..20, y = 4..7, z = 24..27)
  v.box(15, 4, 24, 20, 7, 27, (x, y, z) => {
    const onRim = x === 15 || x === 20 || z === 24 || z === 27;
    if (onRim) return P.goldLeaf;
    // Vertical gold calligraphy marks on front (-y) and rear (+y) faces
    if ((y === 4 || y === 7) && (x === 17 || x === 18) && (z === 25 || z === 26)) {
      return P.goldLeaf;
    }
    return P.lacquerBlack;
  });

  // Vermilion upper lintel (shimaki, z = 28..29) curving up at ends
  for (let x = 1; x <= 34; x++) {
    const distCenter = Math.abs(x - 17.5);
    const lift = distCenter > 13.5 ? 1 : 0;
    v.box(x, 4, 28 + lift, x, 7, 29 + lift, (_xx, _yy, z) => {
      return shadeRgb(z === 29 + lift ? P.toriiHi : P.toriiVermilion, (hash3(x, 5, z, 127) / 255 - 0.5) * 10);
    });
  }

  // Flared upturned charcoal-black cap beam (kasagi, z = 30..33)
  for (let x = 0; x <= 35; x++) {
    const distCenter = Math.abs(x - 17.5);
    const lift = distCenter > 15.0 ? 2 : distCenter > 11.5 ? 1 : 0;
    const zBot = 30 + Math.max(0, lift - 1);
    const zTop = 31 + lift;
    v.box(x, 3, zBot, x, 8, zTop, (_xx, y, z) => {
      if (z === zTop && (y === 5 || y === 6)) return P.kawaraHi;
      if (z === zTop && (x === 0 || x === 35)) return P.goldLeaf;
      return shadeRgb(P.lacquerBlack, (z - zBot) * 8 + (hash3(x, y, z, 131) / 255 - 0.5) * 8);
    });
  }

  // Braided shimenawa rope slung beneath nuki (x = 10..25) + 4 white shide paper strips
  for (let x = 10; x <= 25; x++) {
    const sag = Math.abs(x - 17.5) < 4.5 ? 1 : 0;
    const zRope = 21 - sag;
    const col = (x & 1) === 0 ? P.thatchLight : P.thatchDark;
    v.set(x, 5, zRope, col);
    v.set(x, 6, zRope, shadeRgb(col, -10));
    if (sag === 1) {
      // Connect smoothly to upper rope curve
      v.set(x, 5, 21, P.thatchDark);
    }
  }
  for (const sx of [13, 16, 19, 22]) {
    const sag = Math.abs(sx - 17.5) < 4.5 ? 1 : 0;
    const topZ = 20 - sag;
    v.set(sx, 5, topZ, P.shideWhite);
    v.set(sx, 5, topZ - 1, P.shideWhite);
    v.set(sx, 5, topZ - 2, shadeRgb(P.shideWhite, -14));
  }

  v.socket("archCenter", [18, 6, 12]);
  v.socket("plaque", [18, 4, 26]);
  keepLargestComponent(v);

  return v.build("field_torii", {
    name: "Vermilion Torii Gate",
    pivot: [W * 0.5, L * 0.5, 0],
    voxelScale: 0.14,
    computeSdf: false,
  });
}

/**
 * 3. WARM STONE SHRINE LANTERN (12x12x22, voxelScale 0.11, pivot [6, 6, 0])
 */
function createLanternAsset(): VolumeAsset {
  const W = 12;
  const L = 12;
  const H = 22;
  const v = new VoxelCanvas(W, L, H, 0.11);

  // Mossy stepped granite pedestal (z = 0..3)
  v.chamferRect(0, 1, 1, 10, 10, 2, (x, y) => {
    const h = hash3(x, y, 0, 149) / 255;
    return shadeRgb(h > 0.56 ? P.stoneMoss : P.stoneDark, (h - 0.5) * 16);
  });
  v.chamferRect(1, 2, 2, 9, 9, 2, (x, y) => {
    const h = hash3(x, y, 1, 151) / 255;
    return shadeRgb(h > 0.72 ? P.stoneMoss : P.stoneMid, (h - 0.5) * 14);
  });
  v.chamferRect(2, 3, 3, 8, 8, 1, P.stoneMid);
  v.chamferRect(3, 3, 3, 8, 8, 2, P.stoneLight);

  // Slender carved hexagonal granite shaft (sao, z = 4..10)
  for (let z = 4; z <= 10; z++) {
    v.chamferRect(z, 4, 4, 7, 7, 1, (x, y) => {
      const ring = z === 7 ? 10 : 0;
      return shadeRgb(P.stoneMid, ring + (hash3(x, y, z, 157) / 255 - 0.5) * 14);
    });
  }

  // Flared fire-box platform (chudai, z = 11..12)
  v.chamferRect(11, 3, 3, 8, 8, 1, P.stoneDark);
  v.chamferRect(12, 2, 2, 9, 9, 2, P.stoneLight);

  // Carved fire-box chamber (hibukuro, z = 13..16) with 4 stone corner posts & open glowing amber core
  const glowAmber: RGB = [255, 198, 92];
  for (let z = 13; z <= 16; z++) {
    // 4 corner stone mullions
    for (const cx of [3, 8]) {
      for (const cy of [3, 8]) {
        v.set(cx, cy, z, shadeRgb(P.stoneDark, (z - 13) * 5));
      }
    }
    // Glowing flame core filling the open window bays
    for (let y = 4; y <= 7; y++) {
      for (let x = 4; x <= 7; x++) {
        const inner = x >= 5 && x <= 6 && y >= 5 && y <= 6 && z >= 14 && z <= 15;
        v.set(x, y, z, inner ? P.lanternCore : glowAmber, inner ? 255 : 245);
      }
    }
  }

  // Overhanging stone pagoda umbrella roof (kasa, z = 17..19) with upturned corners
  v.chamferRect(17, 1, 1, 10, 10, 2, (x, y) => {
    const h = hash3(x, y, 17, 163) / 255;
    return shadeRgb(h > 0.78 ? P.stoneMoss : P.stoneMid, (h - 0.5) * 14);
  });
  v.chamferRect(18, 2, 2, 9, 9, 2, (x, y) => {
    const h = hash3(x, y, 18, 167) / 255;
    return shadeRgb(h > 0.7 ? P.stoneMoss : P.stoneLight, (h - 0.5) * 14);
  });
  // Subtle upturned eave corner tips connected face-adjacently to z = 17..18
  for (const [cx, cy] of [[1, 2], [10, 2], [1, 9], [10, 9]] as const) {
    v.set(cx, cy, 18, P.stoneLight);
  }
  v.chamferRect(19, 3, 3, 8, 8, 2, P.stoneMid);

  // Carved lotus jewel finial (hoju, z = 20..21)
  v.box(4, 4, 20, 7, 7, 20, P.stoneDark);
  v.box(5, 5, 21, 6, 6, 21, P.stoneLight);

  v.socket("flame", [6, 6, 15]);
  keepLargestComponent(v);

  return v.build("field_lantern", {
    name: "Stone Shrine Lantern",
    pivot: [W * 0.5, L * 0.5, 0],
    voxelScale: 0.11,
    computeSdf: false,
  });
}

/**
 * 4. CEDAR SHRINE ENCLOSURE FENCE (24x6x14, voxelScale 0.11, pivot [12, 3, 0])
 */
function createFenceAsset(): VolumeAsset {
  const W = 24;
  const L = 6;
  const H = 14;
  const v = new VoxelCanvas(W, L, H, 0.11);

  // Mossy granite footing sill (z = 0..2)
  v.box(0, 1, 0, 23, 4, 2, (x, y, z) => {
    const h = hash3(x, y, z, 173) / 255;
    if (z === 0 && h > 0.65) return P.stoneMoss;
    const seam = x % 6 === 0 ? -14 : 0;
    return shadeRgb(z === 2 ? P.stoneLight : P.stoneMid, seam + (h - 0.5) * 14);
  });

  // Heavy end posts & central dividing pillar (z = 3..12)
  for (const [px0, px1] of [[0, 2], [11, 12], [21, 23]] as const) {
    v.box(px0, 1, 3, px1, 4, 12, P.timberDark, 0, 8, 179);
  }

  // Horizontal cedar stringer rails (z = 4 and z = 10)
  v.box(0, 2, 4, 23, 3, 4, P.timberMid, 0, 6, 181);
  v.box(0, 2, 10, 23, 3, 10, P.timberMid, 0, 6, 183);

  // Vertical cedar palings with crisp 1-voxel gaps (z = 3..11)
  for (const x of [4, 6, 8, 10, 13, 15, 17, 19]) {
    v.box(x, 2, 3, x, 3, 11, (xx, yy, zz) =>
      shadeRgb(P.timberWeathered, (hash3(xx, yy, zz, 191) / 255 - 0.5) * 16),
    );
  }

  // Dark charcoal-slate overhanging cap beam (z = 12..13)
  v.box(0, 1, 12, 23, 4, 12, P.kawaraDark, 0, 6, 193);
  v.box(0, 1, 13, 23, 4, 13, (x, y, z) =>
    shadeRgb((x & 1) === 0 ? P.kawaraMid : P.kawaraHi, (hash3(x, y, z, 197) / 255 - 0.5) * 10),
  );

  keepLargestComponent(v);
  return v.build("field_fence", {
    name: "Cedar Shrine Tamagaki Fence",
    pivot: [W * 0.5, L * 0.5, 0],
    voxelScale: 0.11,
    computeSdf: false,
  });
}

/**
 * 5. FEUDAL CLAN NOBORI BANNERS (10x6x28, voxelScale 0.10, pivot [5, 3, 0])
 */
function createBannerAsset(
  id: string,
  clothBase: RGB,
  clothShade: RGB,
  crestCol: RGB,
): VolumeAsset {
  const W = 10;
  const L = 6;
  const H = 28;
  const v = new VoxelCanvas(W, L, H, 0.1);

  // Carved stone pole socket footing (z = 0..2)
  v.box(1, 2, 0, 4, 3, 2, P.stoneDark, 0, 8, 211);
  v.box(2, 1, 0, 3, 4, 1, P.stoneMid, 0, 6, 213);

  // Dark lacquer upright staff + top cross-bar + gold finial
  v.box(2, 2, 0, 2, 3, 26, P.lacquerBlack, 0, 5, 223);
  v.box(2, 2, 27, 2, 3, 27, P.goldLeaf);
  v.box(2, 2, 25, 8, 3, 25, P.lacquerBlack, 0, 4, 227);
  v.set(9, 2, 25, P.goldLeaf);
  v.set(9, 3, 25, P.goldLeaf);

  // Side attachment ties linking staff cleanly to cloth
  for (const tz of [22, 17, 12, 8]) {
    v.set(3, 2, tz, P.shideWhite);
    v.set(3, 3, tz, P.shideWhite);
  }

  // Rippling vertical cloth pennant (x = 3..8, z = 6..24) with diamond clan crest & swallowtail notch
  for (let z = 6; z <= 24; z++) {
    const wave = Math.sin(z * 0.36);
    const yCenter = wave > 0.2 ? 3 : 2;
    for (let x = 3; x <= 8; x++) {
      // Swallowtail V-notch at bottom edge
      if (z === 6 && (x === 5 || x === 6)) continue;
      if (z === 7 && x === 5) continue;

      const onBorder = x === 3 || x === 8 || z === 24;
      // Diamond crest emblem centered around (5.5, 17.5)
      const crestDist = Math.abs(x - 5.5) + Math.abs(z - 17.5) * 0.72;
      const isCrest = crestDist < 2.15 && crestDist > 0.65;
      const isCenterDot = crestDist <= 0.65;

      let col: RGB;
      if (isCrest || isCenterDot) {
        col = crestCol;
      } else if (onBorder) {
        col = mixRgb(clothShade, crestCol, 0.38);
      } else {
        const foldT = 0.5 + 0.5 * Math.sin(z * 0.45 + x * 0.3);
        col = shadeRgb(mixRgb(clothShade, clothBase, foldT), (hash3(x, yCenter, z, 229) / 255 - 0.5) * 12);
      }
      // Write 2 voxels thick in Y so gentle wave ripples stay 100% 6-connected
      v.set(x, yCenter, z, col);
      v.set(x, yCenter === 2 ? 3 : 2, z, shadeRgb(col, -12));
    }
  }

  keepLargestComponent(v);
  return v.build(id, {
    name: id,
    pivot: [W * 0.5, L * 0.5, 0],
    voxelScale: 0.1,
    computeSdf: false,
  });
}

/**
 * 6. AUTUMN JAPANESE MAPLE (24x24x30, voxelScale 0.14, pivot [12, 12, 0])
 */
function createMapleAsset(id: string, variant: "crimson" | "amber"): VolumeAsset {
  const W = 24;
  const L = 24;
  const H = 30;
  const v = new VoxelCanvas(W, L, H, 0.14);

  const barkDark = P.timberDark;
  const barkLight = P.timberMid;
  const seedBase = variant === "crimson" ? 307 : 409;

  // Flared roots anchoring firmly into z = 0..2
  paintBarkBranch(v, [12, 12, 0.5], [9.2, 10.5, 0.6], 1.4, 0.75, barkDark, P.stoneMoss, seedBase + 1);
  paintBarkBranch(v, [12, 12, 0.5], [14.8, 11.2, 0.6], 1.4, 0.75, barkDark, barkLight, seedBase + 2);
  paintBarkBranch(v, [12, 12, 0.5], [11.6, 15.0, 0.6], 1.4, 0.75, barkDark, P.stoneMoss, seedBase + 3);
  paintBarkBranch(v, [12, 12, 0.5], [12.4, 9.0, 0.6], 1.3, 0.75, barkDark, barkLight, seedBase + 4);

  // Organically bending trunk rising to fork at z = 14
  const bendX = variant === "crimson" ? -1.1 : 1.1;
  paintBarkBranch(v, [12, 12, 0.5], [12 + bendX * 0.5, 11.7, 7.5], 2.1, 1.65, barkDark, barkLight, seedBase + 5);
  paintBarkBranch(v, [12 + bendX * 0.5, 11.7, 7.2], [12 + bendX, 12.1, 14.5], 1.65, 1.3, barkDark, barkLight, seedBase + 6);

  // Three sturdy limbs reaching deep inside each layered foliage dome
  const d1: Vec3 = [8.2, 11.2, 18.2];
  const d2: Vec3 = [15.8, 13.0, 19.6];
  const d3: Vec3 = [12.0, 11.4, 23.6];
  const fork: Vec3 = [12 + bendX, 12.1, 13.8];

  paintBarkBranch(v, fork, d1, 1.15, 0.8, barkDark, barkLight, seedBase + 7);
  paintBarkBranch(v, fork, d2, 1.15, 0.8, barkDark, barkLight, seedBase + 8);
  paintBarkBranch(v, fork, d3, 1.2, 0.85, barkDark, barkLight, seedBase + 9);

  // 5-tone autumn foliage ramp
  const foliagePalette: readonly RGB[] =
    variant === "crimson"
      ? [
          P.mapleDeep,
          shadeRgb(P.mapleCrimson, -20),
          P.mapleCrimson,
          P.mapleScarlet,
          mixRgb(P.mapleScarlet, P.mapleGold, 0.34),
        ]
      : [
          P.mapleDeep,
          [162, 66, 36],
          P.mapleAmber,
          mixRgb(P.mapleAmber, P.mapleGold, 0.52),
          P.mapleGold,
        ];

  // Three overlapping layered autumn foliage domes with airy dappled silhouettes
  v.stippledFoliageBlob(d1[0], d1[1], d1[2], 6.4, 5.8, 4.1, {
    seed: seedBase + 21,
    palette: foliagePalette,
    noiseAmp: 14,
    bump: 1.05,
  });
  v.stippledFoliageBlob(d2[0], d2[1], d2[2], 6.1, 5.6, 4.1, {
    seed: seedBase + 33,
    palette: foliagePalette,
    noiseAmp: 14,
    bump: 1.05,
  });
  v.stippledFoliageBlob(d3[0], d3[1], d3[2], 6.8, 6.2, 4.3, {
    seed: seedBase + 45,
    palette: foliagePalette,
    noiseAmp: 14,
    bump: 1.0,
  });

  keepLargestComponent(v);
  return v.build(id, {
    name: id,
    pivot: [W * 0.5, L * 0.5, 0],
    voxelScale: 0.14,
    computeSdf: false,
  });
}

/**
 * 7. JAPANESE BLACK PINE / KUROMATSU (22x22x32, voxelScale 0.14, pivot [11, 11, 0])
 */
function createPineAsset(): VolumeAsset {
  const W = 22;
  const L = 22;
  const H = 32;
  const v = new VoxelCanvas(W, L, H, 0.14);

  const barkDark: RGB = [68, 46, 38];
  const barkLight: RGB = [104, 72, 54];
  const pinePalette: readonly RGB[] = [
    [22, 40, 36],
    P.pineDeep,
    P.pineMid,
    P.pineTip,
    [94, 128, 90],
  ];

  // Root buttresses
  paintBarkBranch(v, [11, 11, 0.5], [8.5, 10.2, 0.6], 1.35, 0.75, barkDark, P.stoneMoss, 501);
  paintBarkBranch(v, [11, 11, 0.5], [13.5, 11.8, 0.6], 1.35, 0.75, barkDark, barkLight, 502);
  paintBarkBranch(v, [11, 11, 0.5], [10.6, 13.8, 0.6], 1.3, 0.75, barkDark, barkLight, 503);

  // S-curved reddish-brown pine trunk rising from z = 0..26
  paintBarkBranch(v, [11, 11, 0.5], [10.1, 10.6, 10.0], 2.0, 1.55, barkDark, barkLight, 504);
  paintBarkBranch(v, [10.1, 10.6, 9.8], [11.6, 11.4, 19.0], 1.55, 1.2, barkDark, barkLight, 505);
  paintBarkBranch(v, [11.6, 11.4, 18.8], [10.9, 10.8, 26.8], 1.2, 0.85, barkDark, barkLight, 506);

  // Four asymmetrical tiered horizontal cloud-pruned needle pads
  const pads: Array<{ branchFrom: Vec3; center: Vec3; rx: number; ry: number; rz: number; seed: number }> = [
    { branchFrom: [10.5, 10.9, 12.8], center: [7.6, 10.2, 13.8], rx: 5.8, ry: 5.4, rz: 2.7, seed: 511 },
    { branchFrom: [11.4, 11.3, 17.5], center: [14.2, 12.2, 18.4], rx: 5.6, ry: 5.2, rz: 2.7, seed: 517 },
    { branchFrom: [11.2, 11.0, 22.4], center: [9.0, 11.8, 23.2], rx: 5.4, ry: 5.0, rz: 2.6, seed: 523 },
    { branchFrom: [10.9, 10.8, 26.4], center: [11.2, 10.8, 27.6], rx: 5.6, ry: 5.2, rz: 3.0, seed: 529 },
  ];

  for (const pad of pads) {
    paintBarkBranch(v, pad.branchFrom, pad.center, 0.95, 0.72, barkDark, barkLight, pad.seed);
    v.stippledFoliageBlob(pad.center[0], pad.center[1], pad.center[2], pad.rx, pad.ry, pad.rz, {
      seed: pad.seed + 7,
      palette: pinePalette,
      noiseAmp: 12,
      bump: 0.95,
    });
  }

  keepLargestComponent(v);
  return v.build("field_pine", {
    name: "Japanese Black Pine",
    pivot: [W * 0.5, L * 0.5, 0],
    voxelScale: 0.14,
    computeSdf: false,
  });
}

/**
 * 8. MOSSY GRANITE FIELD BOULDER (12x12x9, voxelScale 0.12, pivot [6, 6, 0])
 */
function createRockAsset(): VolumeAsset {
  const W = 12;
  const L = 12;
  const H = 9;
  const v = new VoxelCanvas(W, L, H, 0.12);

  for (let z = 0; z < H; z++) {
    for (let y = 0; y < L; y++) {
      for (let x = 0; x < W; x++) {
        // Two fused irregular boulder lobes
        const dx1 = (x - 5.4) / 4.8;
        const dy1 = (y - 5.6) / 4.4;
        const dz1 = (z - 2.6) / 4.8;
        const d1 = dx1 * dx1 + dy1 * dy1 + dz1 * dz1;

        const dx2 = (x - 7.3) / 3.4;
        const dy2 = (y - 6.8) / 3.2;
        const dz2 = (z - 2.0) / 3.6;
        const d2 = dx2 * dx2 + dy2 * dy2 + dz2 * dz2;

        const crag = (hash3(x, y, z, 601) / 255 - 0.5) * 0.24;
        if (Math.min(d1, d2) > 1.0 + crag) continue;

        const h = hash3(x, y, z, 607) / 255;
        const isCrevice = d1 > 0.72 && d2 > 0.72 && z <= 3;
        let col: RGB;
        if (z >= 5 && h > 0.34) {
          col = shadeRgb(h > 0.68 ? P.meadowMid : P.stoneMoss, (h - 0.5) * 18);
        } else if (isCrevice || z === 0) {
          col = shadeRgb(P.stoneDark, (h - 0.5) * 14);
        } else {
          col = shadeRgb(z >= 4 ? P.stoneLight : P.stoneMid, (h - 0.5) * 20);
        }
        v.set(x, y, z, col);
      }
    }
  }

  keepLargestComponent(v);
  return v.build("field_rock", {
    name: "Mossy Granite Boulder",
    pivot: [W * 0.5, L * 0.5, 0],
    voxelScale: 0.12,
    computeSdf: false,
  });
}

/**
 * 9. DELICATE MULTI-BLADE MEADOW GRASS TUFT (10x10x10, voxelScale 0.10, pivot [5, 5, 0])
 * Bright natural sage-olive base so GpuFoliagePass per-tuft tints read rich & painterly at dusk.
 */
function createGrassTuftAsset(): VolumeAsset {
  const W = 10;
  const L = 10;
  const H = 10;
  const v = new VoxelCanvas(W, L, H, 0.1);

  const rootCol: RGB = [112, 134, 88];
  const midCol: RGB = [164, 192, 124];
  const tipCol: RGB = [218, 232, 174];

  // Organic cross-shaped basal root cluster (no square pedestal tile) uniting all blades at z = 0..1
  v.box(4, 4, 0, 5, 5, 1, (x, y, z) => shadeRgb(rootCol, (hash3(x, y, z, 701) / 255 - 0.5) * 14));
  v.set(3, 4, 0, shadeRgb(rootCol, -8));
  v.set(6, 5, 0, shadeRgb(rootCol, -6));
  v.set(4, 3, 0, shadeRgb(rootCol, -10));
  v.set(5, 6, 0, shadeRgb(rootCol, -6));

  // 7 arching individual meadow blades fanning outward with generous negative space
  const blades: Array<{ sx: number; sy: number; dx: number; dy: number; maxZ: number }> = [
    { sx: 4.5, sy: 4.5, dx: -3.2, dy: -2.2, maxZ: 8 },
    { sx: 5.2, sy: 4.3, dx: 3.3, dy: -1.8, maxZ: 9 },
    { sx: 4.3, sy: 5.3, dx: -2.8, dy: 2.9, maxZ: 7 },
    { sx: 5.4, sy: 5.2, dx: 2.7, dy: 3.1, maxZ: 8 },
    { sx: 4.8, sy: 4.1, dx: 0.2, dy: -3.4, maxZ: 9 },
    { sx: 4.9, sy: 5.5, dx: -0.4, dy: 3.4, maxZ: 8 },
    { sx: 4.8, sy: 4.8, dx: 1.4, dy: 0.4, maxZ: 9 },
  ];

  for (let bi = 0; bi < blades.length; bi++) {
    const b = blades[bi];
    let prevX = Math.round(b.sx);
    let prevY = Math.round(b.sy);
    for (let z = 1; z <= b.maxZ; z++) {
      const frac = z / b.maxZ;
      const arch = frac * frac;
      const gx = Math.max(0, Math.min(W - 1, Math.round(b.sx + b.dx * arch)));
      const gy = Math.max(0, Math.min(L - 1, Math.round(b.sy + b.dy * arch)));
      const base = frac < 0.5 ? mixRgb(rootCol, midCol, frac * 2) : mixRgb(midCol, tipCol, (frac - 0.5) * 2);
      const col = shadeRgb(base, (hash3(gx, gy, z, 709 + bi) / 255 - 0.5) * 14);
      v.set(gx, gy, z, col);
      // Keep vertical 6-connectivity on steep outward bends
      if (gx !== prevX || gy !== prevY) {
        v.set(prevX, prevY, z, shadeRgb(col, -8));
      }
      prevX = gx;
      prevY = gy;
    }
  }

  keepLargestComponent(v);
  return v.build("field_grass_tuft", {
    name: "Meadow Grass Tuft",
    pivot: [W * 0.5, L * 0.5, 0],
    voxelScale: 0.1,
    computeSdf: false,
  });
}

/**
 * 10. ICONIC SUSUKI PAMPAS REED (10x10x18, voxelScale 0.10, pivot [5, 5, 0])
 * Slender olive-gold reed stalks (z=0..9) fanning into luminous silvery-gold feathery plumes (z=10..17).
 */
function createPampasReedAsset(): VolumeAsset {
  const W = 10;
  const L = 10;
  const H = 18;
  const v = new VoxelCanvas(W, L, H, 0.1);

  const stalkBase: RGB = [132, 122, 74];
  const stalkMid: RGB = [184, 166, 108];
  const plumeMid: RGB = [226, 212, 170];
  const plumeTip: RGB = [254, 248, 226];

  // Organic cross-shaped root crown (no square pedestal) uniting all 5 stalks at z = 0..1
  v.box(4, 4, 0, 5, 5, 1, (x, y, z) => shadeRgb(stalkBase, (hash3(x, y, z, 751) / 255 - 0.5) * 14));
  v.set(3, 5, 0, shadeRgb(stalkBase, -10));
  v.set(6, 4, 0, shadeRgb(stalkBase, -8));
  v.set(4, 3, 0, shadeRgb(stalkBase, -10));
  v.set(5, 6, 0, shadeRgb(stalkBase, -8));

  // 5 graceful tall arching Susuki stalks with feathery plumes across slices 10..17
  const stalks: Array<{ sx: number; sy: number; dx: number; dy: number; maxZ: number }> = [
    { sx: 4.5, sy: 4.5, dx: -3.2, dy: -2.6, maxZ: 16 },
    { sx: 5.2, sy: 4.4, dx: 3.3, dy: -2.0, maxZ: 17 },
    { sx: 4.4, sy: 5.2, dx: -2.9, dy: 3.1, maxZ: 15 },
    { sx: 5.3, sy: 5.2, dx: 2.8, dy: 3.0, maxZ: 16 },
    { sx: 4.8, sy: 4.8, dx: 0.7, dy: -0.9, maxZ: 17 },
  ];

  for (let si = 0; si < stalks.length; si++) {
    const s = stalks[si];
    let prevX = Math.round(s.sx);
    let prevY = Math.round(s.sy);
    for (let z = 1; z <= s.maxZ; z++) {
      const frac = z / s.maxZ;
      const arch = frac * frac * 0.92;
      const gx = Math.max(0, Math.min(W - 1, Math.round(s.sx + s.dx * arch)));
      const gy = Math.max(0, Math.min(L - 1, Math.round(s.sy + s.dy * arch)));

      let col: RGB;
      if (z <= 9) {
        const stT = z / 9;
        col = shadeRgb(mixRgb(stalkBase, stalkMid, stT), (hash3(gx, gy, z, 757 + si) / 255 - 0.5) * 12);
      } else {
        const plT = (z - 10) / Math.max(1, s.maxZ - 10);
        col = shadeRgb(mixRgb(plumeMid, plumeTip, plT), (hash3(gx, gy, z, 761 + si) / 255 - 0.5) * 10);
      }

      v.set(gx, gy, z, col);
      if (gx !== prevX || gy !== prevY) {
        v.set(prevX, prevY, z, shadeRgb(col, -8));
      }

      // Feathery plume fullness on upper reed slices (z = 11..maxZ-1)
      if (z >= 11 && z <= s.maxZ - 1) {
        const flx = gx + (s.dx >= 0 ? 1 : -1);
        const fly = gy + (s.dy >= 0 ? 1 : -1);
        const plumeSoft = shadeRgb(mixRgb(plumeMid, plumeTip, 0.65), (hash3(flx, gy, z, 769) / 255 - 0.5) * 10);
        if (flx >= 0 && flx < W) v.set(flx, gy, z, plumeSoft);
        if (z <= s.maxZ - 2 && fly >= 0 && fly < L) v.set(gx, fly, z, shadeRgb(plumeSoft, -6));
      }

      prevX = gx;
      prevY = gy;
    }
  }

  keepLargestComponent(v);
  return v.build("field_pampas_reed", {
    name: "Susuki Pampas Reed",
    pivot: [W * 0.5, L * 0.5, 0],
    voxelScale: 0.1,
    computeSdf: false,
  });
}

/**
 * Post-decorates a baked 2-bone IK fighter frame with crisp samurai headgear
 * (wide-brimmed conical kasa hat for the Ronin; crimson hachimaki headband for Bandits)
 * while preserving sockets, ground pivot, and 100% consistent normals/hashes.
 */
function decorateFighterFrame(
  src: VolumeAsset,
  kind: "ronin" | "bandit",
): VolumeAsset {
  const v = new VoxelCanvas(src.w, src.l, src.h, src.voxelScale);
  const total = src.w * src.l * src.h;
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    if (src.rgba[p + 3] >= 128) {
      v.rgba[p] = src.rgba[p];
      v.rgba[p + 1] = src.rgba[p + 1];
      v.rgba[p + 2] = src.rgba[p + 2];
      v.rgba[p + 3] = 255;
      v.emis[i] = src.emisU8[i];
    }
  }

  const headSock = src.sockets.head?.pos;
  if (headSock) {
    const hx = headSock[0];
    const hy = headSock[1];
    const hz = headSock[2];

    if (kind === "ronin") {
      // Iconic wide-brimmed woven lacquer/straw ronin kasa hat centered above head socket
      const hatBaseZ = Math.min(src.h - 4, Math.round(hz + 1.0));
      const brimColor: RGB = [38, 34, 42];
      const strawMid: RGB = [166, 134, 82];
      const strawHi: RGB = [208, 178, 118];

      for (let dz = 0; dz <= 3; dz++) {
        const z = hatBaseZ + dz;
        if (z < 0 || z >= src.h) continue;
        const rad = 4.35 - dz * 1.15;
        const innerR = Math.max(0, rad - 1.55);
        const x0 = Math.max(0, Math.floor(hx - rad));
        const x1 = Math.min(src.w - 1, Math.ceil(hx + rad));
        const y0 = Math.max(0, Math.floor(hy - rad));
        const y1 = Math.min(src.l - 1, Math.ceil(hy + rad));

        for (let y = y0; y <= y1; y++) {
          const dy = y + 0.5 - hy;
          for (let x = x0; x <= x1; x++) {
            const dx = x + 0.5 - hx;
            const d = Math.hypot(dx, dy);
            if (d > rad) continue;
            if (dz === 0 && d < innerR) continue;
            const isRim = dz === 0 && d > rad - 1.05;
            const spoke = (Math.floor((Math.atan2(dy, dx) + Math.PI) * 3.8) & 1) === 0 ? 10 : -8;
            const col = isRim
              ? brimColor
              : shadeRgb(dz >= 2 ? strawHi : strawMid, spoke + (hash3(x, y, z, 809) / 255 - 0.5) * 10);
            v.set(x, y, z, col);
          }
        }
      }
      // Subtle ivory haori collar highlight around chest socket for crisp silhouette contrast
      const chest = src.sockets.chest?.pos;
      if (chest) {
        const cx = Math.round(chest[0]);
        const cy = Math.round(chest[1] + 1.5);
        const cz = Math.round(chest[2] + 1.0);
        if (v.inBounds(cx, cy, cz)) {
          v.set(cx, cy, cz, [238, 232, 214]);
        }
      }
    } else {
      // Bandit vivid crimson hachimaki headband + shoulder plates
      const bandZ = Math.max(1, Math.min(src.h - 2, Math.round(hz + 0.5)));
      const bandCol: RGB = [204, 44, 42];
      const bandHi: RGB = [232, 68, 54];
      const rad = 2.45;
      for (let y = Math.max(0, Math.floor(hy - rad)); y <= Math.min(src.l - 1, Math.ceil(hy + rad)); y++) {
        const dy = y + 0.5 - hy;
        for (let x = Math.max(0, Math.floor(hx - rad)); x <= Math.min(src.w - 1, Math.ceil(hx + rad)); x++) {
          const dx = x + 0.5 - hx;
          const d = Math.hypot(dx, dy);
          if (d >= 1.45 && d <= rad) {
            v.set(x, y, bandZ, dy > 0 ? bandHi : bandCol);
          }
        }
      }
      // Trailing crimson headband tails behind head (-Y), strictly face-connected
      const tx = Math.round(hx);
      const ty = Math.round(hy - 2.0);
      let prevZ = bandZ;
      for (let k = 0; k < 3; k++) {
        const tz = bandZ - Math.floor(k * 0.5);
        const yPos = ty - k;
        if (tz !== prevZ && v.inBounds(tx, yPos, prevZ)) {
          v.set(tx, yPos, prevZ, bandCol);
        }
        if (v.inBounds(tx, yPos, tz)) {
          v.set(tx, yPos, tz, k === 0 ? bandHi : bandCol);
        }
        prevZ = tz;
      }
    }
  }

  // Ensure zero stray 1-2 voxel disconnected flecks on fighter silhouette
  keepLargestComponent(v);

  return v.build(src.id, {
    name: src.name,
    pivot: [src.pivot[0], src.pivot[1], 0],
    voxelScale: src.voxelScale,
    computeSdf: false,
    sockets: src.sockets,
  });
}

function buildRoninFigure(): FigureDef {
  return {
    id: "ronin",
    size: [20, 20, 26],
    voxelScale: 0.088,
    pivot: [10, 10, 0],
    pelvisHeight: 7.4,
    hipWidth: 3.4,
    shoulderWidth: 5.8,
    torsoSize: [5.0, 3.6, 6.2],
    headRadius: 2.25,
    torsoColor: [38, 52, 86], // Deep navy-indigo haori
    tunicColor: [232, 224, 204], // Bright ivory obi sash & under-robe
    headColor: [232, 198, 168],
    hairColor: [32, 34, 44],
    arm: {
      upperLen: 3.6,
      lowerLen: 3.6,
      radius: 1.15,
      color: [46, 64, 104],
      accentColor: [228, 220, 198],
    },
    leg: {
      upperLen: 4.0,
      lowerLen: 4.0,
      radius: 1.3,
      color: [34, 40, 58],
      accentColor: [216, 208, 188],
    },
    weapon: {
      length: 6.2,
      width: 1.48,
      bladeColor: [188, 236, 252],
      hiltColor: [206, 170, 78],
      emissiveEdge: 225,
      hand: "right",
    },
  };
}

function buildBanditFigure(): FigureDef {
  return {
    id: "bandit",
    size: [20, 20, 26],
    voxelScale: 0.088,
    pivot: [10, 10, 0],
    pelvisHeight: 7.3,
    hipWidth: 3.6,
    shoulderWidth: 6.0,
    torsoSize: [5.2, 3.8, 6.2],
    headRadius: 2.25,
    torsoColor: [162, 116, 62], // Weathered bronze/ochre armor plates
    tunicColor: [84, 52, 38],
    headColor: [216, 174, 138],
    hairColor: [36, 30, 32],
    arm: {
      upperLen: 3.6,
      lowerLen: 3.6,
      radius: 1.18,
      color: [148, 98, 52],
      accentColor: [188, 48, 42], // Crimson vambrace/pauldron trim
    },
    leg: {
      upperLen: 4.0,
      lowerLen: 4.0,
      radius: 1.3,
      color: [68, 52, 42],
      accentColor: [132, 96, 56],
    },
    weapon: {
      length: 6.0,
      width: 1.52,
      bladeColor: [246, 152, 72],
      hiltColor: [168, 42, 36],
      emissiveEdge: 195,
      hand: "right",
    },
  };
}

/** Cleans any tiny 1-2 voxel Scale2x resampling flecks on upscaled AssetSizeFamily variants. */
function cleanSizedFamily(world: SceneWorld, family: AssetSizeFamily): AssetSizeFamily {
  for (let i = 0; i < family.assets.length; i++) {
    if (family.scales[i] === 1) continue;
    const src = family.assets[i];
    const v = new VoxelCanvas(src.w, src.l, src.h, src.voxelScale);
    const total = src.w * src.l * src.h;
    for (let k = 0; k < total; k++) {
      const p = k * 4;
      if (src.rgba[p + 3] >= 128) {
        v.rgba[p] = src.rgba[p];
        v.rgba[p + 1] = src.rgba[p + 1];
        v.rgba[p + 2] = src.rgba[p + 2];
        v.rgba[p + 3] = 255;
        v.emis[k] = src.emisU8[k];
      }
    }
    keepLargestComponent(v);
    const cleaned = v.build(src.id, {
      name: src.name,
      pivot: [src.pivot[0], src.pivot[1], 0],
      voxelScale: src.voxelScale,
      computeSdf: false,
      sockets: src.sockets,
    });
    family.assets[i] = cleaned;
    world.registerAsset(cleaned);
  }
  return family;
}

function bakeClipsForFighter(
  world: SceneWorld,
  figure: FigureDef,
  kind: "ronin" | "bandit",
  specs: Array<{ key: string; clip: RigClipDef; frameCount: number; smearTrails: boolean }>,
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const s of specs) {
    const baked = bakeRigToAnimatedAssets(figure, s.clip, {
      frameCount: s.frameCount,
      computeSdf: false,
      smearTrails: s.smearTrails,
    });
    const ids: string[] = [];
    for (const rawFrame of baked.frames) {
      const decorated = decorateFighterFrame(rawFrame, kind);
      world.registerAsset(decorated);
      ids.push(decorated.id);
    }
    out[s.key] = ids;
  }
  return out;
}

/**
 * Builds and registers all micro-voxel architecture, foliage, zero-mixel Scale2x size families,
 * and 2-bone IK animated fighter clips onto `world`.
 */
export function buildFieldAssets(world: SceneWorld): FieldAssetPack {
  const shrine = createShrineAsset();
  const torii = createToriiAsset();
  const lantern = createLanternAsset();
  const fence = createFenceAsset();
  const bannerCrimson = createBannerAsset("field_banner_crimson", [182, 42, 38], [134, 28, 28], P.goldLeaf);
  const bannerGold = createBannerAsset("field_banner_gold", [220, 174, 68], [172, 128, 44], P.toriiVermilion);
  const grass = createGrassTuftAsset();
  const pampas = createPampasReedAsset();

  world.registerAsset(shrine);
  world.registerAsset(torii);
  world.registerAsset(lantern);
  world.registerAsset(fence);
  world.registerAsset(bannerCrimson);
  world.registerAsset(bannerGold);
  world.registerAsset(grass);
  world.registerAsset(pampas);

  const mapleCrimson = cleanSizedFamily(
    world,
    registerSizedAssetVariants(world, createMapleAsset("field_maple_crimson", "crimson"), [1.28]),
  );
  const mapleAmber = cleanSizedFamily(
    world,
    registerSizedAssetVariants(world, createMapleAsset("field_maple_amber", "amber"), [1.28]),
  );
  const pine = cleanSizedFamily(
    world,
    registerSizedAssetVariants(world, createPineAsset(), [1.28]),
  );
  const rock = cleanSizedFamily(
    world,
    registerSizedAssetVariants(world, createRockAsset(), [1.35]),
  );

  // Articulated 2-Bone IK Ronin clips
  const roninFig = buildRoninFigure();
  const roninBaked = bakeClipsForFighter(world, roninFig, "ronin", [
    {
      key: "idle",
      frameCount: 3,
      smearTrails: false,
      clip: {
        name: "idle",
        durationSec: 0.9,
        fps: 6,
        loop: true,
        keyframes: [
          {
            t: 0,
            pose: {
              pelvisOffset: [0, 0, 0],
              torsoYaw: -0.14,
              torsoPitch: 0.06,
              leftFoot: [-0.4, 0.8, 0],
              rightFoot: [0.5, -0.7, 0],
              leftHand: [0.8, 1.2, 1.2],
              rightHand: [-0.6, 1.0, 1.2],
              weaponAngle: 0.25,
            },
          },
          {
            t: 0.5,
            pose: {
              pelvisOffset: [0, 0, -0.35],
              torsoYaw: -0.08,
              torsoPitch: 0.1,
              leftFoot: [-0.4, 0.8, 0],
              rightFoot: [0.5, -0.7, 0],
              leftHand: [0.8, 1.3, 1.4],
              rightHand: [-0.6, 1.1, 1.4],
              weaponAngle: 0.2,
            },
          },
          {
            t: 1.0,
            pose: {
              pelvisOffset: [0, 0, 0],
              torsoYaw: -0.14,
              torsoPitch: 0.06,
              leftFoot: [-0.4, 0.8, 0],
              rightFoot: [0.5, -0.7, 0],
              leftHand: [0.8, 1.2, 1.2],
              rightHand: [-0.6, 1.0, 1.2],
              weaponAngle: 0.25,
            },
          },
        ],
      },
    },
    {
      key: "run",
      frameCount: 5,
      smearTrails: false,
      clip: {
        name: "run",
        durationSec: 0.45,
        fps: 12,
        loop: true,
        keyframes: [
          {
            t: 0.0,
            pose: {
              pelvisOffset: [0, 0, -0.4],
              torsoYaw: 0.18,
              torsoPitch: 0.26,
              leftFoot: [-0.2, 2.2, 0.4],
              rightFoot: [0.2, -2.1, 0.8],
              leftHand: [-0.4, 1.6, 1.2],
              rightHand: [0.4, -1.6, 0.4],
              weaponAngle: 0.85,
            },
          },
          {
            t: 0.25,
            pose: {
              pelvisOffset: [0, 0, 0.25],
              torsoYaw: 0.0,
              torsoPitch: 0.22,
              leftFoot: [-0.2, 0.2, 0.0],
              rightFoot: [0.2, 0.2, 1.3],
              leftHand: [0.0, 0.4, 0.9],
              rightHand: [0.6, -1.2, 0.5],
              weaponAngle: 0.92,
            },
          },
          {
            t: 0.5,
            pose: {
              pelvisOffset: [0, 0, -0.4],
              torsoYaw: -0.18,
              torsoPitch: 0.26,
              leftFoot: [-0.2, -2.1, 0.8],
              rightFoot: [0.2, 2.2, 0.4],
              leftHand: [0.2, -1.2, 0.8],
              rightHand: [0.2, -1.8, 0.6],
              weaponAngle: 0.82,
            },
          },
          {
            t: 0.75,
            pose: {
              pelvisOffset: [0, 0, 0.25],
              torsoYaw: 0.0,
              torsoPitch: 0.22,
              leftFoot: [-0.2, 0.2, 1.3],
              rightFoot: [0.2, 0.2, 0.0],
              leftHand: [0.0, 0.5, 1.0],
              rightHand: [0.5, -1.3, 0.5],
              weaponAngle: 0.9,
            },
          },
          {
            t: 1.0,
            pose: {
              pelvisOffset: [0, 0, -0.4],
              torsoYaw: 0.18,
              torsoPitch: 0.26,
              leftFoot: [-0.2, 2.2, 0.4],
              rightFoot: [0.2, -2.1, 0.8],
              leftHand: [-0.4, 1.6, 1.2],
              rightHand: [0.4, -1.6, 0.4],
              weaponAngle: 0.85,
            },
          },
        ],
      },
    },
    {
      key: "slash",
      frameCount: 5,
      smearTrails: true,
      clip: {
        name: "slash",
        durationSec: 0.34,
        fps: 15,
        loop: false,
        keyframes: [
          {
            t: 0.0,
            pose: {
              pelvisOffset: [0, -0.4, -0.5],
              torsoYaw: -0.65,
              torsoPitch: 0.12,
              leftFoot: [-0.5, 1.2, 0],
              rightFoot: [0.6, -1.2, 0],
              leftHand: [1.4, 1.2, 2.8],
              rightHand: [-0.4, 0.6, 3.8],
              weaponAngle: -0.55,
              weaponSwing: 0,
              smearArc: 0,
            },
          },
          {
            t: 0.42,
            pose: {
              pelvisOffset: [0, 0.5, -0.7],
              torsoYaw: 0.32,
              torsoPitch: 0.24,
              leftFoot: [-0.6, 1.8, 0],
              rightFoot: [0.6, -1.2, 0],
              leftHand: [1.0, 1.6, 1.8],
              rightHand: [-1.4, 1.4, 2.0],
              weaponAngle: 0.38,
              weaponSwing: 1.15,
              smearArc: 1.35,
            },
          },
          {
            t: 0.72,
            pose: {
              pelvisOffset: [0, 0.7, -0.6],
              torsoYaw: 0.82,
              torsoPitch: 0.2,
              leftFoot: [-0.6, 1.8, 0],
              rightFoot: [0.7, -1.0, 0],
              leftHand: [-0.2, 0.8, 1.2],
              rightHand: [-2.4, 0.8, 0.8],
              weaponAngle: 0.72,
              weaponSwing: 0.75,
              smearArc: 0.95,
            },
          },
          {
            t: 1.0,
            pose: {
              pelvisOffset: [0, 0.2, -0.2],
              torsoYaw: 0.35,
              torsoPitch: 0.1,
              leftFoot: [-0.4, 1.0, 0],
              rightFoot: [0.5, -0.8, 0],
              leftHand: [0.5, 1.0, 1.2],
              rightHand: [-1.2, 0.8, 1.0],
              weaponAngle: 0.45,
              weaponSwing: 0,
              smearArc: 0,
            },
          },
        ],
      },
    },
    {
      key: "whirl",
      frameCount: 6,
      smearTrails: true,
      clip: {
        name: "whirl",
        durationSec: 0.42,
        fps: 15,
        loop: false,
        keyframes: [
          {
            t: 0.0,
            pose: {
              pelvisOffset: [0, 0, -0.8],
              torsoYaw: 0.0,
              torsoPitch: 0.18,
              leftFoot: [-0.8, 0.9, 0],
              rightFoot: [0.8, -0.9, 0],
              leftHand: [0.4, 1.2, 1.8],
              rightHand: [-0.8, 1.0, 1.8],
              weaponAngle: 0.45,
              weaponSwing: 1.2,
              smearArc: 1.5,
            },
          },
          {
            t: 0.33,
            pose: {
              pelvisOffset: [0, 0, -0.9],
              torsoYaw: Math.PI * 0.68,
              torsoPitch: 0.22,
              leftFoot: [-0.6, -0.6, 0.2],
              rightFoot: [0.6, 0.6, 0.2],
              leftHand: [0.2, 0.8, 1.8],
              rightHand: [-0.8, 0.8, 1.8],
              weaponAngle: 0.48,
              weaponSwing: 1.35,
              smearArc: 1.65,
            },
          },
          {
            t: 0.66,
            pose: {
              pelvisOffset: [0, 0, -0.8],
              torsoYaw: Math.PI * 1.35,
              torsoPitch: 0.2,
              leftFoot: [0.4, -0.8, 0.2],
              rightFoot: [-0.4, 0.8, 0.2],
              leftHand: [0.2, 0.8, 1.8],
              rightHand: [-0.8, 0.8, 1.8],
              weaponAngle: 0.48,
              weaponSwing: 1.35,
              smearArc: 1.65,
            },
          },
          {
            t: 1.0,
            pose: {
              pelvisOffset: [0, 0, -0.4],
              torsoYaw: Math.PI * 2.0,
              torsoPitch: 0.12,
              leftFoot: [-0.5, 0.8, 0],
              rightFoot: [0.5, -0.8, 0],
              leftHand: [0.6, 1.0, 1.4],
              rightHand: [-0.8, 0.9, 1.4],
              weaponAngle: 0.36,
              weaponSwing: 0.65,
              smearArc: 0.8,
            },
          },
        ],
      },
    },
    {
      key: "guard",
      frameCount: 2,
      smearTrails: false,
      clip: {
        name: "guard",
        durationSec: 0.25,
        fps: 8,
        loop: true,
        keyframes: [
          {
            t: 0.0,
            pose: {
              pelvisOffset: [0, -0.3, -0.9],
              torsoYaw: -0.28,
              torsoPitch: 0.08,
              leftFoot: [-0.7, 1.2, 0],
              rightFoot: [0.8, -1.1, 0],
              leftHand: [1.4, 1.6, 3.0],
              rightHand: [-1.4, 1.6, 3.4],
              weaponAngle: -0.68,
            },
          },
          {
            t: 1.0,
            pose: {
              pelvisOffset: [0, -0.3, -1.05],
              torsoYaw: -0.24,
              torsoPitch: 0.1,
              leftFoot: [-0.7, 1.2, 0],
              rightFoot: [0.8, -1.1, 0],
              leftHand: [1.5, 1.7, 3.2],
              rightHand: [-1.3, 1.7, 3.5],
              weaponAngle: -0.64,
            },
          },
        ],
      },
    },
    {
      key: "dash",
      frameCount: 2,
      smearTrails: false,
      clip: {
        name: "dash",
        durationSec: 0.2,
        fps: 10,
        loop: false,
        keyframes: [
          {
            t: 0.0,
            pose: {
              pelvisOffset: [0, 0.5, -1.7],
              torsoYaw: 0.22,
              torsoPitch: 0.48,
              leftFoot: [-0.5, 2.0, 0],
              rightFoot: [0.6, -2.2, 0.3],
              leftHand: [0.4, 1.4, 0.8],
              rightHand: [0.6, -1.8, 0.6],
              weaponAngle: 0.92,
            },
          },
          {
            t: 1.0,
            pose: {
              pelvisOffset: [0, 0.8, -1.9],
              torsoYaw: 0.28,
              torsoPitch: 0.54,
              leftFoot: [-0.5, 2.2, 0],
              rightFoot: [0.6, -2.4, 0.5],
              leftHand: [0.2, 1.6, 0.6],
              rightHand: [0.8, -2.0, 0.4],
              weaponAngle: 0.98,
            },
          },
        ],
      },
    },
    {
      key: "hurt",
      frameCount: 2,
      smearTrails: false,
      clip: {
        name: "hurt",
        durationSec: 0.22,
        fps: 10,
        loop: false,
        keyframes: [
          {
            t: 0.0,
            pose: {
              pelvisOffset: [0, -0.7, -0.6],
              torsoYaw: -0.35,
              torsoPitch: -0.32,
              leftFoot: [-0.6, 0.8, 0],
              rightFoot: [0.6, -1.0, 0],
              leftHand: [-1.2, 0.4, 2.2],
              rightHand: [1.2, -0.4, 1.8],
              weaponAngle: 0.35,
            },
          },
          {
            t: 1.0,
            pose: {
              pelvisOffset: [0, -0.9, -0.8],
              torsoYaw: -0.45,
              torsoPitch: -0.38,
              leftFoot: [-0.6, 0.6, 0],
              rightFoot: [0.7, -1.2, 0],
              leftHand: [-1.4, 0.2, 2.4],
              rightHand: [1.4, -0.6, 1.5],
              weaponAngle: 0.48,
            },
          },
        ],
      },
    },
  ]);

  // Articulated 2-Bone IK Bandit clips
  const banditFig = buildBanditFigure();
  const banditBaked = bakeClipsForFighter(world, banditFig, "bandit", [
    {
      key: "idle",
      frameCount: 3,
      smearTrails: false,
      clip: {
        name: "idle",
        durationSec: 0.9,
        fps: 6,
        loop: true,
        keyframes: [
          {
            t: 0.0,
            pose: {
              pelvisOffset: [0, 0, -0.5],
              torsoYaw: -0.18,
              torsoPitch: 0.14,
              leftFoot: [-0.7, 0.8, 0],
              rightFoot: [0.7, -0.8, 0],
              leftHand: [-0.3, 1.0, 1.0],
              rightHand: [0.3, 0.6, 0.8],
              weaponAngle: 0.52,
            },
          },
          {
            t: 0.5,
            pose: {
              pelvisOffset: [0, 0, -0.85],
              torsoYaw: -0.1,
              torsoPitch: 0.18,
              leftFoot: [-0.7, 0.8, 0],
              rightFoot: [0.7, -0.8, 0],
              leftHand: [-0.2, 1.1, 1.2],
              rightHand: [0.2, 0.8, 1.0],
              weaponAngle: 0.46,
            },
          },
          {
            t: 1.0,
            pose: {
              pelvisOffset: [0, 0, -0.5],
              torsoYaw: -0.18,
              torsoPitch: 0.14,
              leftFoot: [-0.7, 0.8, 0],
              rightFoot: [0.7, -0.8, 0],
              leftHand: [-0.3, 1.0, 1.0],
              rightHand: [0.3, 0.6, 0.8],
              weaponAngle: 0.52,
            },
          },
        ],
      },
    },
    {
      key: "run",
      frameCount: 5,
      smearTrails: false,
      clip: {
        name: "run",
        durationSec: 0.48,
        fps: 12,
        loop: true,
        keyframes: [
          {
            t: 0.0,
            pose: {
              pelvisOffset: [0, 0, -0.6],
              torsoYaw: 0.22,
              torsoPitch: 0.3,
              leftFoot: [-0.3, 2.0, 0.4],
              rightFoot: [0.3, -1.9, 0.7],
              leftHand: [-0.4, 1.4, 1.4],
              rightHand: [0.6, -1.0, 1.2],
              weaponAngle: 0.78,
            },
          },
          {
            t: 0.25,
            pose: {
              pelvisOffset: [0, 0, 0.1],
              torsoYaw: 0.0,
              torsoPitch: 0.26,
              leftFoot: [-0.3, 0.2, 0],
              rightFoot: [0.3, 0.2, 1.2],
              leftHand: [0.0, 0.5, 1.1],
              rightHand: [0.5, -0.8, 1.1],
              weaponAngle: 0.82,
            },
          },
          {
            t: 0.5,
            pose: {
              pelvisOffset: [0, 0, -0.6],
              torsoYaw: -0.22,
              torsoPitch: 0.3,
              leftFoot: [-0.3, -1.9, 0.7],
              rightFoot: [0.3, 2.0, 0.4],
              leftHand: [0.3, -1.0, 0.9],
              rightHand: [0.2, -1.2, 1.3],
              weaponAngle: 0.75,
            },
          },
          {
            t: 0.75,
            pose: {
              pelvisOffset: [0, 0, 0.1],
              torsoYaw: 0.0,
              torsoPitch: 0.26,
              leftFoot: [-0.3, 0.2, 1.2],
              rightFoot: [0.3, 0.2, 0],
              leftHand: [0.0, 0.5, 1.1],
              rightHand: [0.4, -0.8, 1.1],
              weaponAngle: 0.8,
            },
          },
          {
            t: 1.0,
            pose: {
              pelvisOffset: [0, 0, -0.6],
              torsoYaw: 0.22,
              torsoPitch: 0.3,
              leftFoot: [-0.3, 2.0, 0.4],
              rightFoot: [0.3, -1.9, 0.7],
              leftHand: [-0.4, 1.4, 1.4],
              rightHand: [0.6, -1.0, 1.2],
              weaponAngle: 0.78,
            },
          },
        ],
      },
    },
    {
      key: "windup",
      frameCount: 2,
      smearTrails: false,
      clip: {
        name: "windup",
        durationSec: 0.35,
        fps: 8,
        loop: false,
        keyframes: [
          {
            t: 0.0,
            pose: {
              pelvisOffset: [0, -0.4, -0.7],
              torsoYaw: -0.58,
              torsoPitch: -0.14,
              leftFoot: [-0.7, 1.1, 0],
              rightFoot: [0.7, -1.2, 0],
              leftHand: [1.0, 0.6, 3.8],
              rightHand: [-0.6, -0.4, 4.6],
              weaponAngle: -0.78,
            },
          },
          {
            t: 1.0,
            pose: {
              pelvisOffset: [0, -0.6, -0.9],
              torsoYaw: -0.76,
              torsoPitch: -0.22,
              leftFoot: [-0.7, 1.2, 0],
              rightFoot: [0.8, -1.3, 0],
              leftHand: [1.2, 0.4, 4.2],
              rightHand: [-0.8, -0.6, 5.0],
              weaponAngle: -0.92,
            },
          },
        ],
      },
    },
    {
      key: "slash",
      frameCount: 4,
      smearTrails: true,
      clip: {
        name: "slash",
        durationSec: 0.32,
        fps: 14,
        loop: false,
        keyframes: [
          {
            t: 0.0,
            pose: {
              pelvisOffset: [0, -0.2, -0.7],
              torsoYaw: -0.5,
              torsoPitch: 0.0,
              leftFoot: [-0.7, 1.2, 0],
              rightFoot: [0.7, -1.1, 0],
              leftHand: [1.0, 0.8, 3.6],
              rightHand: [-0.6, 0.2, 4.2],
              weaponAngle: -0.62,
              weaponSwing: 0,
              smearArc: 0,
            },
          },
          {
            t: 0.45,
            pose: {
              pelvisOffset: [0, 0.6, -0.9],
              torsoYaw: 0.42,
              torsoPitch: 0.32,
              leftFoot: [-0.6, 1.8, 0],
              rightFoot: [0.7, -1.2, 0],
              leftHand: [0.6, 1.2, 1.8],
              rightHand: [-1.4, 1.4, 1.6],
              weaponAngle: 0.44,
              weaponSwing: 1.2,
              smearArc: 1.35,
            },
          },
          {
            t: 1.0,
            pose: {
              pelvisOffset: [0, 0.8, -1.0],
              torsoYaw: 0.78,
              torsoPitch: 0.34,
              leftFoot: [-0.6, 1.8, 0],
              rightFoot: [0.7, -1.1, 0],
              leftHand: [-0.2, 0.8, 1.0],
              rightHand: [-2.2, 0.8, 0.6],
              weaponAngle: 0.78,
              weaponSwing: 0.6,
              smearArc: 0.75,
            },
          },
        ],
      },
    },
    {
      key: "stun",
      frameCount: 2,
      smearTrails: false,
      clip: {
        name: "stun",
        durationSec: 0.3,
        fps: 8,
        loop: true,
        keyframes: [
          {
            t: 0.0,
            pose: {
              pelvisOffset: [0, -0.8, -0.5],
              torsoYaw: 0.48,
              torsoPitch: -0.34,
              leftFoot: [-0.7, 0.7, 0],
              rightFoot: [0.8, -1.1, 0],
              leftHand: [-1.4, -0.2, 2.6],
              rightHand: [1.6, -0.8, 2.4],
              weaponAngle: -0.15,
            },
          },
          {
            t: 1.0,
            pose: {
              pelvisOffset: [0, -1.0, -0.7],
              torsoYaw: 0.32,
              torsoPitch: -0.4,
              leftFoot: [-0.7, 0.6, 0],
              rightFoot: [0.8, -1.2, 0],
              leftHand: [-1.6, -0.4, 2.2],
              rightHand: [1.8, -1.0, 2.0],
              weaponAngle: 0.05,
            },
          },
        ],
      },
    },
    {
      key: "down",
      frameCount: 2,
      smearTrails: false,
      clip: {
        name: "down",
        durationSec: 0.35,
        fps: 6,
        loop: false,
        keyframes: [
          {
            t: 0.0,
            pose: {
              pelvisOffset: [0, -0.5, -2.8],
              torsoYaw: 0.25,
              torsoPitch: 0.56,
              leftFoot: [-0.9, -1.4, 0.0],
              rightFoot: [0.9, -1.2, 0.0],
              leftHand: [-0.8, 0.8, -0.4],
              rightHand: [0.6, 0.4, -0.4],
              weaponAngle: 0.45,
            },
          },
          {
            t: 1.0,
            pose: {
              pelvisOffset: [0, -0.8, -3.5],
              torsoYaw: 0.35,
              torsoPitch: 0.72,
              leftFoot: [-1.1, -1.7, 0.0],
              rightFoot: [1.1, -1.5, 0.0],
              leftHand: [-1.0, 0.9, -0.5],
              rightHand: [0.6, 0.5, -0.3],
              weaponAngle: 0.48,
            },
          },
        ],
      },
    },
  ]);

  return {
    shrineId: shrine.id,
    toriiId: torii.id,
    lanternId: lantern.id,
    fenceId: fence.id,
    bannerCrimsonId: bannerCrimson.id,
    bannerGoldId: bannerGold.id,
    grassId: grass.id,
    pampasId: pampas.id,
    mapleCrimson,
    mapleAmber,
    pine,
    rock,
    roninClips: {
      idle: roninBaked.idle,
      run: roninBaked.run,
      slash: roninBaked.slash,
      whirl: roninBaked.whirl,
      guard: roninBaked.guard,
      dash: roninBaked.dash,
      hurt: roninBaked.hurt,
    },
    banditClips: {
      idle: banditBaked.idle,
      run: banditBaked.run,
      windup: banditBaked.windup,
      slash: banditBaked.slash,
      stun: banditBaked.stun,
      down: banditBaked.down,
    },
  };
}
