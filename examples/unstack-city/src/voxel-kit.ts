/**
 * Micro-Voxel Sculpting Kit & Muted Daylight Japanese Urban Palette for Tokyo Un-Stacking.
 * Grounded sun-washed color palette calibrated directly for miniature-daylight rendering
 * with per-voxel tonal variation (hash3), deep recessed windows with mullions & reflections,
 * corrugated gable roofs, rooftop HVAC chillers, and organic 5-tone stippled foliage clusters.
 */

import { createVolumeAsset, type RGB, type SocketDef, type VolumeAsset } from "@aastack/core";

export function hash3(x: number, y: number, z: number, seed = 17): number {
  let n = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 1597334677) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) & 255;
}

export function shadeRgb(c: RGB, delta: number): RGB {
  return [
    Math.max(0, Math.min(255, Math.round(c[0] + delta))),
    Math.max(0, Math.min(255, Math.round(c[1] + delta))),
    Math.max(0, Math.min(255, Math.round(c[2] + delta))),
  ];
}

export function mixRgb(a: RGB, b: RGB, t: number): RGB {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

/** Grounded, cohesive sun-washed Japanese miniature urban palette (zero Crayola primaries!). */
export const JP_PAL = {
  // Architecture: weathered concrete, ceramic tiles, clapboard siding
  tanTile: [161, 145, 126] as RGB,
  tanTileDark: [138, 123, 106] as RGB,
  tanTileHi: [181, 166, 147] as RGB,
  concHi: [198, 202, 208] as RGB,
  concMid: [173, 178, 186] as RGB,
  concDark: [134, 140, 150] as RGB,
  concBase: [106, 112, 122] as RGB,
  creamWall: [212, 209, 200] as RGB,
  creamShade: [186, 182, 173] as RGB,
  slateWall: [128, 139, 154] as RGB,
  slateWallHi: [148, 158, 172] as RGB,
  slateWallDark: [102, 112, 126] as RGB,
  cedarDark: [102, 78, 60] as RGB,
  cedarMid: [134, 104, 78] as RGB,

  // Roofs: Japanese slate-blue corrugated tin, muted terracotta clay, asphalt tar flat roof
  roofBlue: [66, 95, 136] as RGB,
  roofBlueHi: [88, 118, 158] as RGB,
  roofBlueDark: [48, 72, 108] as RGB,
  roofTerra: [142, 86, 72] as RGB,
  roofTerraHi: [164, 104, 88] as RGB,
  roofTerraDark: [112, 66, 54] as RGB,
  roofTar: [122, 127, 136] as RGB,
  roofTarDark: [96, 101, 110] as RGB,

  // Windows, glass & interior accents
  glassDark: [56, 68, 86] as RGB,
  glassMid: [76, 94, 116] as RGB,
  glassSpec: [130, 156, 182] as RGB,
  glassFrame: [52, 58, 68] as RGB,
  winWarmInt: [236, 214, 156] as RGB,
  winCoolInt: [198, 224, 232] as RGB,

  // Metal, street furniture & utility accents
  steelHi: [186, 194, 204] as RGB,
  steelMid: [124, 132, 144] as RGB,
  steelDark: [66, 72, 84] as RGB,
  ironBlack: [42, 46, 54] as RGB,
  rubberTire: [34, 37, 43] as RGB,
  postRed: [186, 62, 56] as RGB,
  postRedDark: [144, 44, 40] as RGB,
  konbiniGreen: [54, 142, 92] as RGB,
  konbiniOrange: [216, 122, 56] as RGB,
  konbiniBlue: [54, 112, 174] as RGB,
  vendCyan: [144, 192, 206] as RGB,
  vendWhite: [218, 224, 230] as RGB,
  awningTeal: [62, 122, 126] as RGB,
  signYellow: [222, 188, 78] as RGB,

  // Vehicles (authentic Japanese muted traffic palette)
  busCream: [208, 212, 204] as RGB,
  busGreen: [78, 120, 96] as RGB,
  truckWhite: [218, 221, 216] as RGB,
  sedanTeal: [68, 121, 135] as RGB,
  sedanTealHi: [92, 146, 160] as RGB,
  sedanSilver: [168, 176, 186] as RGB,
  sedanSlate: [92, 106, 126] as RGB,
  keiBed: [184, 164, 138] as RGB,
  boxCardboard: [176, 144, 104] as RGB,
  headlight: [248, 240, 202] as RGB,
  taillight: [212, 62, 54] as RGB,

  // 5-tone stippled park & street foliage (ZERO neon green!)
  leafDeep: [58, 94, 44] as RGB,
  leafShade: [78, 120, 56] as RGB,
  leafMid: [102, 148, 69] as RGB,
  leafSun: [128, 174, 84] as RGB,
  leafTip: [154, 196, 102] as RGB,
  barkDark: [84, 66, 52] as RGB,
  barkMid: [108, 86, 68] as RGB,

  // Player Industrial Saw-Blade Slicer Mech & Rescue Chopper
  mechYellow: [224, 172, 54] as RGB,
  mechYellowHi: [244, 202, 86] as RGB,
  mechYellowDark: [174, 124, 34] as RGB,
  sawSteel: [204, 214, 226] as RGB,
  sawTip: [244, 248, 254] as RGB,
  sawHub: [218, 162, 46] as RGB,
  heliRed: [198, 56, 50] as RGB,
  heliWhite: [228, 232, 236] as RGB,
  sparkGold: [255, 226, 106] as RGB,
};

export interface RecessedWindowSpec {
  face: "+y" | "-y" | "+x" | "-x";
  wallCoord: number;
  uCenter: number;
  zBot: number;
  halfW: number;
  height: number;
  frame?: RGB;
  sill?: RGB;
  depth?: number;
  lit?: boolean;
  warm?: boolean;
  mullionV?: boolean;
  mullionH?: boolean;
}

export class VoxelCanvas {
  public readonly rgba: Uint8Array;
  public readonly emis: Uint8Array;

  constructor(
    public readonly w: number,
    public readonly l: number,
    public readonly h: number,
  ) {
    this.rgba = new Uint8Array(w * l * h * 4);
    this.emis = new Uint8Array(w * l * h);
  }

  put(x: number, y: number, z: number, rgb: RGB, emissive = 0): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const iz = Math.round(z);
    if (ix < 0 || ix >= this.w || iy < 0 || iy >= this.l || iz < 0 || iz >= this.h) return;
    const idx = iz * this.l * this.w + iy * this.w + ix;
    const p = idx * 4;
    this.rgba[p] = rgb[0];
    this.rgba[p + 1] = rgb[1];
    this.rgba[p + 2] = rgb[2];
    this.rgba[p + 3] = 255;
    this.emis[idx] = emissive > 0 ? Math.max(0, Math.min(255, Math.round(emissive))) : 0;
  }

  clear(x: number, y: number, z: number): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const iz = Math.round(z);
    if (ix < 0 || ix >= this.w || iy < 0 || iy >= this.l || iz < 0 || iz >= this.h) return;
    const idx = iz * this.l * this.w + iy * this.w + ix;
    this.rgba[idx * 4 + 3] = 0;
    this.emis[idx] = 0;
  }

  box(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    rgb: RGB,
    emissive = 0,
    noiseAmp = 0,
    seed = 11,
  ): void {
    const ax0 = Math.max(0, Math.round(Math.min(x0, x1)));
    const ax1 = Math.min(this.w - 1, Math.round(Math.max(x0, x1)));
    const ay0 = Math.max(0, Math.round(Math.min(y0, y1)));
    const ay1 = Math.min(this.l - 1, Math.round(Math.max(y0, y1)));
    const az0 = Math.max(0, Math.round(Math.min(z0, z1)));
    const az1 = Math.min(this.h - 1, Math.round(Math.max(z0, z1)));
    for (let z = az0; z <= az1; z++) {
      for (let y = ay0; y <= ay1; y++) {
        for (let x = ax0; x <= ax1; x++) {
          const col = noiseAmp > 0 ? shadeRgb(rgb, ((hash3(x, y, z, seed) / 255) - 0.5) * 2 * noiseAmp) : rgb;
          this.put(x, y, z, col, emissive);
        }
      }
    }
  }

  clearBox(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): void {
    const ax0 = Math.max(0, Math.round(Math.min(x0, x1)));
    const ax1 = Math.min(this.w - 1, Math.round(Math.max(x0, x1)));
    const ay0 = Math.max(0, Math.round(Math.min(y0, y1)));
    const ay1 = Math.min(this.l - 1, Math.round(Math.max(y0, y1)));
    const az0 = Math.max(0, Math.round(Math.min(z0, z1)));
    const az1 = Math.min(this.h - 1, Math.round(Math.max(z0, z1)));
    for (let z = az0; z <= az1; z++) {
      for (let y = ay0; y <= ay1; y++) {
        for (let x = ax0; x <= ax1; x++) {
          this.clear(x, y, z);
        }
      }
    }
  }

  /**
   * Textured architectural masonry/panel shell with subtle mortar/tile seams,
   * vertical pilaster seams, and organic per-voxel weathering variation.
   */
  texturedShell(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    base: RGB,
    opts: {
      thick?: number;
      courseZ?: number;
      panelStep?: number;
      noise?: number;
      seed?: number;
      cornerCol?: RGB;
    } = {},
  ): void {
    const thick = opts.thick ?? 3;
    const courseZ = opts.courseZ ?? 3;
    const panelStep = opts.panelStep ?? 0;
    const noise = opts.noise ?? 10;
    const seed = opts.seed ?? 23;
    for (let z = z0; z <= z1; z++) {
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const onOuter = x === x0 || x === x1 || y === y0 || y === y1;
          const inWall =
            x < x0 + thick || x > x1 - thick || y < y0 + thick || y > y1 - thick || z === z0 || z === z1;
          if (!inWall) continue;
          const isCorner = (x <= x0 + 1 || x >= x1 - 1) && (y <= y0 + 1 || y >= y1 - 1);
          if (opts.cornerCol && isCorner && onOuter) {
            this.put(x, y, z, shadeRgb(opts.cornerCol, ((hash3(x, y, z, seed + 5) / 255) - 0.5) * 10));
            continue;
          }
          let d = ((hash3(x, y, z, seed) / 255) - 0.5) * 2 * noise;
          if (onOuter) {
            if (courseZ > 0 && (z - z0) % courseZ === 0) d -= 7;
            if (panelStep > 0) {
              const u = (x === x0 || x === x1) ? (y - y0) : (x - x0);
              if (u % panelStep === 0) d -= 8;
            }
            // Subtle bottom-of-wall weathering gradient
            if (z < z0 + 4) d -= (4 - (z - z0)) * 3.5;
          } else {
            d -= 16;
          }
          this.put(x, y, z, shadeRgb(base, d));
        }
      }
    }
  }

  /**
   * True 2-voxel recessed architectural window with crisp mullions, diagonal glass reflection,
   * dark interior backing (or warm subtle interior glow), and protruding stone/aluminum sill.
   */
  recessedWindow(spec: RecessedWindowSpec): void {
    const {
      face,
      wallCoord,
      uCenter,
      zBot,
      halfW,
      height,
      frame = JP_PAL.glassFrame,
      sill = JP_PAL.concHi,
      depth = 2,
      lit = false,
      warm = true,
      mullionV = true,
      mullionH = false,
    } = spec;
    const inward = face === "+y" || face === "+x" ? -1 : 1;
    const isY = face === "+y" || face === "-y";
    const place = (u: number, dOff: number, z: number, col: RGB, em = 0) => {
      if (isY) this.put(u, wallCoord + dOff, z, col, em);
      else this.put(wallCoord + dOff, u, z, col, em);
    };
    const carve = (u: number, dOff: number, z: number) => {
      if (isY) this.clear(u, wallCoord + dOff, z);
      else this.clear(wallCoord + dOff, u, z);
    };

    const uMin = Math.round(uCenter - halfW);
    const uMax = Math.round(uCenter + halfW);
    const zTop = zBot + height;

    // Carve recess opening & frame perimeter
    for (let z = zBot; z <= zTop; z++) {
      for (let u = uMin; u <= uMax; u++) {
        const onFrame = u === uMin || u === uMax || z === zBot || z === zTop;
        if (onFrame) {
          place(u, 0, z, frame);
          place(u, inward, z, shadeRgb(frame, -10));
        } else {
          for (let d = 0; d < depth; d++) carve(u, inward * d, z);
          // Back pane at depth
          const isMidV = mullionV && Math.abs(u - Math.round(uCenter)) === 0;
          const isMidH = mullionH && z === Math.round(zBot + height * 0.48);
          if (isMidV || isMidH) {
            place(u, inward * (depth - 1), z, frame);
          } else if (lit) {
            const grad = (z - zBot) / Math.max(1, height);
            const intCol = warm ? JP_PAL.winWarmInt : JP_PAL.winCoolInt;
            place(u, inward * depth, z, shadeRgb(intCol, (grad - 0.5) * 18), 65);
          } else {
            // Reflective tinted Japanese office/house glass with diagonal sky glint
            const diag = (u - uMin) + (zTop - z);
            const isGlint = diag === 2 || diag === 3 || (z === zTop - 1 && (u - uMin) <= 2);
            const gCol = isGlint
              ? JP_PAL.glassSpec
              : z > zBot + height * 0.55
                ? JP_PAL.glassMid
                : JP_PAL.glassDark;
            place(u, inward * depth, z, shadeRgb(gCol, ((hash3(u, z, wallCoord, 71) / 255) - 0.5) * 8));
          }
        }
      }
    }
    // Protruding exterior window sill
    for (let u = uMin - 1; u <= uMax + 1; u++) {
      place(u, -inward, zBot, sill);
    }
  }

  /** Detailed Japanese rooftop HVAC outdoor condenser chiller box with dark fan grille & pipes. */
  rooftopHvac(x0: number, y0: number, z0: number, sx = 7, sy = 5, sz = 5): void {
    this.box(x0, y0, z0, x0 + sx - 1, y0 + sy - 1, z0 + sz - 1, JP_PAL.concHi, 0, 6, 41);
    // Top metal service hatch
    this.box(x0 + 1, y0 + 1, z0 + sz - 1, x0 + sx - 2, y0 + sy - 2, z0 + sz - 1, JP_PAL.concMid);
    // Dark circular/square intake fan louver on front (+y)
    const fx0 = x0 + 1;
    const fx1 = x0 + Math.max(2, Math.floor(sx * 0.55));
    for (let z = z0 + 1; z <= z0 + sz - 2; z++) {
      for (let x = fx0; x <= fx1; x++) {
        this.put(x, y0 + sy - 1, z, (z - z0) % 2 === 0 ? JP_PAL.ironBlack : JP_PAL.steelDark);
      }
    }
    // Galvanized refrigerant conduit pipe running off one side
    this.box(x0 + sx, y0 + 1, z0, x0 + sx + 1, y0 + 2, z0 + 1, JP_PAL.steelMid);
  }

  /**
   * Organic bumpy stippled foliage cluster (5-tone sunlit-top / shaded-underbody pixel dither).
   * Eliminates smooth plastic toy spheres completely!
   */
  stippledFoliageBlob(
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number,
    seed = 53,
  ): void {
    const x0 = Math.max(0, Math.floor(cx - rx - 1));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + rx + 1));
    const y0 = Math.max(0, Math.floor(cy - ry - 1));
    const y1 = Math.min(this.l - 1, Math.ceil(cy + ry + 1));
    const z0 = Math.max(0, Math.floor(cz - rz - 1));
    const z1 = Math.min(this.h - 1, Math.ceil(cz + rz + 1));

    for (let z = z0; z <= z1; z++) {
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const dx = (x - cx) / Math.max(0.5, rx);
          const dy = (y - cy) / Math.max(0.5, ry);
          const dz = (z - cz) / Math.max(0.5, rz);
          const d2 = dx * dx + dy * dy + dz * dz;
          // Lobe breakup + crisp voxel-edge leaf notches
          const ang = Math.atan2(dy, dx);
          const bump =
            0.16 * Math.sin(ang * 5.0 + seed) +
            0.11 * Math.cos(dz * 4.5 - ang * 3.0 + seed * 0.7);
          const hv = hash3(x, y, z, seed);
          const rim = 1.0 + bump + ((hv / 255) - 0.5) * 0.24;
          if (d2 > rim * rim) continue;

          // Directional sunlight shading (sun from +X, +Z, -Y/top) + hash leaf-clump stippling
          const lightScore = dz * 0.58 + dx * 0.28 - dy * 0.22 + ((hv / 255) - 0.5) * 0.42;
          let col: RGB;
          if (lightScore > 0.46) col = JP_PAL.leafTip;
          else if (lightScore > 0.16) col = JP_PAL.leafSun;
          else if (lightScore > -0.16) col = JP_PAL.leafMid;
          else if (lightScore > -0.44) col = JP_PAL.leafShade;
          else col = JP_PAL.leafDeep;
          this.put(x, y, z, shadeRgb(col, ((hash3(x, y, z, seed + 19) / 255) - 0.5) * 12));
        }
      }
    }
  }

  toAsset(
    id: string,
    name: string,
    voxelScale: number,
    sockets: Record<string, SocketDef> = {},
    pivot?: [number, number, number],
  ): VolumeAsset {
    return createVolumeAsset({
      id,
      name,
      w: this.w,
      l: this.l,
      h: this.h,
      voxelScale,
      pivot: pivot ?? [this.w * 0.5, this.l * 0.5, 0],
      rgba: this.rgba,
      explicitEmissive: this.emis,
      sockets,
      computeSdf: false,
      provenance: { kind: "blueprint", source: "unstack-city-microvoxel" },
    });
  }
}
