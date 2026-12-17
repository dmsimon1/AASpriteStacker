/**
 * @aastack/blueprint/canvas - Micro-Voxel Sculpting Canvas, Curated Multi-Genre Palettes,
 * Susuki-Grade Organic Slice Primitives, and Pure ES2022 EPX/Scale2x Volume Upscaler.
 *
 * 100% pure zero-DOM ES2022 (safe under tsconfig.headless.json) with zero external runtime dependencies.
 */

import { clamp, createVolumeAsset, MATERIAL_ID } from "@aastack/core";
import type { MaterialKind, Quat, RGB, SocketDef, Vec3, VolumeAsset } from "@aastack/core";

export interface VoxelMetaBlink {
  color: RGB;
  period: number;
  phase?: number;
}

export interface VoxelMetadataBase {
  sway?: number;
  solid?: number | [number, number];
  blink?: VoxelMetaBlink[];
}

export interface VoxelMetadata extends VoxelMetadataBase {
  [key: string]: unknown;
}

export type VoxelMetadataInput = VoxelMetadataBase | VoxelMetadata;

export interface VoxelPaintResult {
  color: RGB;
  emissive?: number | boolean;
  material?: MaterialKind | number;
}

export type VoxelColorInput = RGB | VoxelPaintResult | null;

export type SliceBounds =
  | { x0: number; y0: number; x1: number; y1: number }
  | readonly [number, number, number, number];

/** Rectangular wall face index: 0=back (-Y), 1=right (+X), 2=front (+Y), 3=left (-X). */
export type BlockWallSide = 0 | 1 | 2 | 3;

export type BlockWallFn = (
  side: BlockWallSide,
  t: number,
  len: number,
  x: number,
  y: number,
) => VoxelColorInput;

export type SlicePixelFn = (x: number, y: number) => VoxelColorInput;

export interface CylinderOptions {
  rTop?: number;
  emissive?: number | boolean;
  noiseAmp?: number;
  seed?: number;
  hollow?: number;
}

export interface EllipsoidOptions {
  emissive?: number | boolean;
  noiseAmp?: number;
  seed?: number;
}

export interface PitchedRoofOptions {
  /** Ridge orientation axis: "y" slopes along X (default), "x" slopes along Y. */
  axis?: "x" | "y";
  /** Roof profile: "gable" (default) or 4-slope "hip". */
  style?: "gable" | "hip";
  /** Eave overhang in voxels (default 0). */
  overhang?: number;
  /** Optional ridge beam / cap tile color. */
  ridgeCol?: RGB;
  /** Optional lower eave fascia / trim color. */
  trimCol?: RGB;
  /** Optional gable wall infill color under the roof triangle. */
  gableCol?: RGB;
  /** Subtle corrugation / shingle course shading delta (default 10). */
  corrugation?: number;
  /** Per-voxel noise amplitude (default 6). */
  noiseAmp?: number;
  /** Deterministic noise seed (default 37). */
  seed?: number;
}

export interface FoliageBlobOptions {
  seed?: number;
  /** Ordered tones from deep shadow (index 0) to sunlit crown tip (last index). */
  palette?: readonly RGB[];
  noiseAmp?: number;
  bump?: number;
}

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
  glassDark?: RGB;
  glassMid?: RGB;
  glassSpec?: RGB;
  litColor?: RGB;
  litEmissive?: number;
}

export interface TexturedShellOptions {
  thick?: number;
  courseZ?: number;
  panelStep?: number;
  noise?: number;
  seed?: number;
  cornerCol?: RGB;
}

export interface RooftopHvacOptions {
  bodyHi?: RGB;
  bodyMid?: RGB;
  louverDark?: RGB;
  louverMid?: RGB;
  pipeCol?: RGB;
  seed?: number;
}

export interface VoxelCanvasBuildOptions {
  name?: string;
  pivot?: Vec3;
  voxelScale?: number;
  computeSdf?: boolean;
  skipEdgeDilation?: boolean;
  autoEmissive?: boolean;
  sockets?: Record<string, SocketDef>;
}

export interface Scale2xOptions {
  id?: string;
  computeSdf?: boolean;
}

/** Fast deterministic 3D integer hash returning 0..255. */
export function hash3(x: number, y: number, z: number, seed = 17): number {
  let n = ((x | 0) * 374761393 + (y | 0) * 668265263 + (z | 0) * 2147483647 + (seed | 0) * 1597334677) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) & 255;
}

/**
 * Deterministic 3D value noise in [-1, 1].
 * When clump <= 1, returns crisp per-voxel stipple noise; when clump > 1,
 * returns smooth trilinearly interpolated organic tonal patches of size `clump` voxels.
 */
export function valueNoise3D(x: number, y: number, z: number, seed = 17, clump = 1): number {
  if (clump <= 1) {
    return (hash3(Math.floor(x), Math.floor(y), Math.floor(z), seed) / 255) * 2 - 1;
  }
  const sx = x / clump;
  const sy = y / clump;
  const sz = z / clump;
  const ix = Math.floor(sx);
  const iy = Math.floor(sy);
  const iz = Math.floor(sz);
  const fx = sx - ix;
  const fy = sy - iy;
  const fz = sz - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const c000 = hash3(ix, iy, iz, seed) / 255;
  const c100 = hash3(ix + 1, iy, iz, seed) / 255;
  const c010 = hash3(ix, iy + 1, iz, seed) / 255;
  const c110 = hash3(ix + 1, iy + 1, iz, seed) / 255;
  const c001 = hash3(ix, iy, iz + 1, seed) / 255;
  const c101 = hash3(ix + 1, iy, iz + 1, seed) / 255;
  const c011 = hash3(ix, iy + 1, iz + 1, seed) / 255;
  const c111 = hash3(ix + 1, iy + 1, iz + 1, seed) / 255;

  const x00 = c000 + (c100 - c000) * ux;
  const x10 = c010 + (c110 - c010) * ux;
  const x01 = c001 + (c101 - c001) * ux;
  const x11 = c011 + (c111 - c011) * ux;
  const y0 = x00 + (x10 - x00) * uy;
  const y1 = x01 + (x11 - x01) * uy;
  const v = y0 + (y1 - y0) * uz;
  return v * 2 - 1;
}

/** Shifts an RGB triplet uniformly by `delta`, clamped to 0..255 integers. */
export function shadeRgb(c: RGB, delta: number): RGB {
  return [
    Math.max(0, Math.min(255, Math.round(c[0] + delta))),
    Math.max(0, Math.min(255, Math.round(c[1] + delta))),
    Math.max(0, Math.min(255, Math.round(c[2] + delta))),
  ];
}

/** Linearly mixes two RGB colors by t in [0, 1]. */
export function mixRgb(a: RGB, b: RGB, t: number): RGB {
  const k = clamp(t, 0, 1);
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

/** Curated, cohesive multi-genre RGB palettes (zero harsh Crayola primaries). */
export const PALETTES = {
  /** Sunlit Japanese miniature diorama: weathered plaster, concrete, slate, foliage, and ink. */
  miniatureDaylight: {
    plaster: [224, 219, 206] as RGB,
    plasterShade: [194, 189, 176] as RGB,
    creamWall: [212, 209, 200] as RGB,
    creamShade: [186, 182, 173] as RGB,
    tanTile: [161, 145, 126] as RGB,
    tanTileDark: [138, 123, 106] as RGB,
    tanTileHi: [181, 166, 147] as RGB,
    concHi: [198, 202, 208] as RGB,
    concMid: [173, 178, 186] as RGB,
    concDark: [134, 140, 150] as RGB,
    concBase: [106, 112, 122] as RGB,
    slateWall: [128, 139, 154] as RGB,
    slateWallHi: [148, 158, 172] as RGB,
    slateWallDark: [102, 112, 126] as RGB,
    cedarDark: [102, 78, 60] as RGB,
    cedarMid: [134, 104, 78] as RGB,
    roofBlue: [66, 95, 136] as RGB,
    roofBlueHi: [88, 118, 158] as RGB,
    roofBlueDark: [48, 72, 108] as RGB,
    roofTerra: [142, 86, 72] as RGB,
    roofTerraHi: [164, 104, 88] as RGB,
    roofTerraDark: [112, 66, 54] as RGB,
    roofTar: [122, 127, 136] as RGB,
    roofTarDark: [96, 101, 110] as RGB,
    glassDark: [56, 68, 86] as RGB,
    glassMid: [76, 94, 116] as RGB,
    glassSpec: [130, 156, 182] as RGB,
    glassFrame: [52, 58, 68] as RGB,
    winWarmInt: [236, 214, 156] as RGB,
    winCoolInt: [198, 224, 232] as RGB,
    steelHi: [186, 194, 204] as RGB,
    steelMid: [124, 132, 144] as RGB,
    steelDark: [66, 72, 84] as RGB,
    ink: [36, 40, 48] as RGB,
    ironBlack: [42, 46, 54] as RGB,
    postRed: [186, 62, 56] as RGB,
    awningTeal: [62, 122, 126] as RGB,
    signYellow: [222, 188, 78] as RGB,
    leafDeep: [58, 94, 44] as RGB,
    leafShade: [78, 120, 56] as RGB,
    leafMid: [102, 148, 69] as RGB,
    leafSun: [128, 174, 84] as RGB,
    leafTip: [154, 196, 102] as RGB,
    barkDark: [84, 66, 52] as RGB,
    barkMid: [108, 86, 68] as RGB,
  },

  /** Dusk pampas/susuki meadow, vermilion torii, aged timber, crimson/amber maple, warm stone lantern. */
  hd2dFeudal: {
    pampasDeep: [116, 96, 58] as RGB,
    pampasGold: [182, 152, 88] as RGB,
    pampasPlume: [224, 206, 156] as RGB,
    pampasTip: [242, 232, 198] as RGB,
    meadowDark: [44, 58, 42] as RGB,
    meadowMid: [68, 86, 54] as RGB,
    meadowOlive: [98, 108, 64] as RGB,
    earthDark: [62, 48, 38] as RGB,
    earthPath: [112, 92, 72] as RGB,
    toriiVermilion: [198, 56, 42] as RGB,
    toriiHi: [224, 78, 56] as RGB,
    toriiDark: [142, 36, 28] as RGB,
    lacquerBlack: [34, 32, 38] as RGB,
    goldLeaf: [226, 184, 78] as RGB,
    shideWhite: [236, 232, 222] as RGB,
    timberDark: [56, 42, 34] as RGB,
    timberMid: [88, 66, 50] as RGB,
    timberWeathered: [118, 96, 76] as RGB,
    kawaraDark: [46, 50, 62] as RGB,
    kawaraMid: [68, 74, 88] as RGB,
    kawaraHi: [96, 104, 120] as RGB,
    thatchDark: [114, 96, 66] as RGB,
    thatchLight: [158, 136, 94] as RGB,
    shojiPaper: [232, 222, 196] as RGB,
    shojiGlow: [248, 198, 108] as RGB,
    mapleDeep: [108, 28, 30] as RGB,
    mapleCrimson: [176, 44, 40] as RGB,
    mapleScarlet: [214, 74, 48] as RGB,
    mapleAmber: [218, 128, 46] as RGB,
    mapleGold: [238, 178, 68] as RGB,
    pineDeep: [30, 52, 44] as RGB,
    pineMid: [46, 76, 58] as RGB,
    pineTip: [68, 102, 74] as RGB,
    stoneDark: [78, 80, 84] as RGB,
    stoneMid: [116, 118, 116] as RGB,
    stoneLight: [158, 158, 150] as RGB,
    stoneMoss: [86, 108, 70] as RGB,
    lanternGlow: [252, 206, 112] as RGB,
    lanternCore: [255, 240, 188] as RGB,
    duskWater: [44, 58, 78] as RGB,
    inkOutline: [28, 26, 34] as RGB,
  },

  /** Rain-slick nocturnal cyber harbor: wet slate, dark steel, cyan/magenta/amber neon, asphalt. */
  cyberHarbor: {
    asphaltWet: [32, 36, 46] as RGB,
    asphaltSheen: [52, 62, 78] as RGB,
    asphaltLine: [152, 146, 122] as RGB,
    slateWet: [48, 56, 72] as RGB,
    slateDark: [36, 42, 54] as RGB,
    steelDark: [44, 50, 62] as RGB,
    steelMid: [74, 84, 100] as RGB,
    steelHi: [118, 132, 152] as RGB,
    concreteDamp: [82, 90, 102] as RGB,
    hullRust: [118, 62, 48] as RGB,
    containerNavy: [42, 66, 98] as RGB,
    containerTeal: [38, 94, 98] as RGB,
    containerCrimson: [134, 44, 54] as RGB,
    neonCyan: [54, 236, 248] as RGB,
    neonCyanSoft: [118, 224, 238] as RGB,
    neonMagenta: [242, 68, 188] as RGB,
    neonPink: [248, 118, 196] as RGB,
    neonAmber: [252, 176, 54] as RGB,
    neonOrange: [246, 112, 48] as RGB,
    neonLime: [122, 238, 92] as RGB,
    holoWhite: [228, 246, 254] as RGB,
    glassTint: [34, 48, 68] as RGB,
    glassReflect: [82, 126, 156] as RGB,
    harborDeep: [18, 28, 44] as RGB,
    harborMid: [28, 48, 72] as RGB,
    harborFoam: [94, 146, 168] as RGB,
    hazardYellow: [224, 182, 52] as RGB,
    inkShadow: [18, 20, 28] as RGB,
  },

  /** Sun-drenched Mediterranean coast: limestone, terracotta, olive groves, azure sea. */
  mediterraneanCoast: {
    whitewash: [240, 236, 226] as RGB,
    limestoneHi: [228, 218, 198] as RGB,
    limestone: [204, 192, 168] as RGB,
    limestoneWarm: [186, 168, 140] as RGB,
    limestoneShade: [152, 140, 122] as RGB,
    stoneCobble: [132, 126, 116] as RGB,
    terracottaHi: [196, 108, 74] as RGB,
    terracotta: [168, 84, 56] as RGB,
    terracottaDark: [128, 60, 42] as RGB,
    ochrePlaster: [212, 162, 96] as RGB,
    shutterBlue: [64, 118, 168] as RGB,
    shutterTeal: [62, 134, 136] as RGB,
    timberSun: [148, 108, 72] as RGB,
    timberDark: [96, 68, 46] as RGB,
    ironRailing: [46, 52, 60] as RGB,
    oliveDeep: [62, 78, 46] as RGB,
    oliveMid: [92, 112, 68] as RGB,
    oliveSilver: [132, 148, 108] as RGB,
    oliveSun: [158, 172, 124] as RGB,
    cypressDark: [38, 66, 48] as RGB,
    cypressMid: [54, 88, 60] as RGB,
    bougainvillea: [198, 54, 116] as RGB,
    lemonYellow: [236, 204, 74] as RGB,
    barkWarm: [112, 92, 72] as RGB,
    azureDeep: [26, 92, 152] as RGB,
    azureMid: [44, 134, 192] as RGB,
    azureShallow: [78, 176, 206] as RGB,
    seaFoam: [224, 240, 244] as RGB,
    sandWarm: [218, 198, 156] as RGB,
    sandWet: [176, 154, 116] as RGB,
    inkSlate: [42, 48, 58] as RGB,
  },
} as const;

export type PaletteGenre = keyof typeof PALETTES;

/** Clones and attaches optional semantic metadata onto a VolumeAsset. */
export function attachVolumeMetadata(asset: VolumeAsset, meta: VoxelMetadataInput | undefined): void {
  if (!meta || Object.keys(meta).length === 0) return;
  const copy: VoxelMetadata = { ...meta };
  if (meta.blink) {
    copy.blink = meta.blink.map((b) => ({
      color: [b.color[0], b.color[1], b.color[2]] as RGB,
      period: b.period,
      ...(b.phase !== undefined ? { phase: b.phase } : {}),
    }));
  }
  if (Array.isArray(meta.solid)) {
    copy.solid = [meta.solid[0], meta.solid[1]];
  }
  (asset as unknown as { meta?: VoxelMetadata }).meta = copy;
}

/** Reads optional semantic metadata previously attached to a VolumeAsset. */
export function getVolumeMetadata(asset: VolumeAsset): VoxelMetadata | undefined {
  return (asset as unknown as { meta?: VoxelMetadata }).meta;
}

function isRgbTuple(v: VoxelColorInput): v is RGB {
  return Array.isArray(v);
}

function normalizeEmissive(emissive: number | boolean | undefined): number {
  if (typeof emissive === "boolean") return emissive ? 255 : 0;
  if (typeof emissive === "number" && emissive > 0) {
    return clamp(Math.round(emissive), 0, 255);
  }
  return 0;
}

function normalizeMaterial(material: MaterialKind | number): number {
  return typeof material === "number" ? clamp(Math.round(material), 0, 255) : MATERIAL_ID[material];
}

function normalizeSliceBounds(bounds: SliceBounds): [number, number, number, number] {
  if (Array.isArray(bounds)) {
    return [bounds[0], bounds[1], bounds[2], bounds[3]];
  }
  const b = bounds as { x0: number; y0: number; x1: number; y1: number };
  return [b.x0, b.y0, b.x1, b.y1];
}

function buildRimOffsets(edgeThickness: number): Array<[number, number]> {
  if (edgeThickness <= 0) return [];
  const r = Math.ceil(edgeThickness);
  const r2 = edgeThickness * edgeThickness + 1e-6;
  const offs: Array<[number, number]> = [];
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const d2 = dx * dx + dy * dy;
      if (d2 > 0 && d2 <= r2) {
        offs.push([dx, dy]);
      }
    }
  }
  // Check nearest cardinal neighbors first for fastest early-exit on outer rim pixels
  offs.sort((a, b) => (a[0] * a[0] + a[1] * a[1]) - (b[0] * b[0] + b[1] * b[1]));
  return offs;
}

/**
 * Pure ES2022 Micro-Voxel Sculpting Canvas.
 * Builds grounded architecture, organic foliage, vehicles, and Susuki-grade sliced props
 * directly into RGBA8 + emissive + optional material buffers and compiles to @aastack/core VolumeAsset.
 */
export class VoxelCanvas {
  public readonly w: number;
  public readonly l: number;
  public readonly h: number;
  public readonly voxelScale: number;
  public readonly rgba: Uint8Array;
  public readonly emis: Uint8Array;

  private mat: Uint8Array | null = null;
  private socketsMap: Record<string, SocketDef> = {};
  private metadata: VoxelMetadata | undefined = undefined;

  constructor(w: number, l: number, h: number, voxelScale = 1.0) {
    const iw = Math.floor(w);
    const il = Math.floor(l);
    const ih = Math.floor(h);
    if (iw < 1 || il < 1 || ih < 1 || iw * il * ih > 512 * 512 * 256) {
      throw new RangeError(`Invalid VoxelCanvas dimensions [${w}, ${l}, ${h}]`);
    }
    this.w = iw;
    this.l = il;
    this.h = ih;
    this.voxelScale = voxelScale > 0 ? voxelScale : 1.0;
    const total = iw * il * ih;
    this.rgba = new Uint8Array(total * 4);
    this.emis = new Uint8Array(total);
  }

  /** Returns true when rounded voxel coordinates lie inside [0..w-1, 0..l-1, 0..h-1]. */
  inBounds(x: number, y: number, z: number): boolean {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const iz = Math.round(z);
    return ix >= 0 && ix < this.w && iy >= 0 && iy < this.l && iz >= 0 && iz < this.h;
  }

  /** Paints a solid voxel at (x, y, z) with optional emissive (0..255 or boolean) and material class. */
  set(
    x: number,
    y: number,
    z: number,
    col: RGB,
    emissive: number | boolean = 0,
    material?: MaterialKind | number,
  ): this {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const iz = Math.round(z);
    if (ix < 0 || ix >= this.w || iy < 0 || iy >= this.l || iz < 0 || iz >= this.h) return this;
    const idx = iz * this.l * this.w + iy * this.w + ix;
    const p = idx * 4;
    this.rgba[p] = clamp(Math.round(col[0]), 0, 255);
    this.rgba[p + 1] = clamp(Math.round(col[1]), 0, 255);
    this.rgba[p + 2] = clamp(Math.round(col[2]), 0, 255);
    this.rgba[p + 3] = 255;
    this.emis[idx] = normalizeEmissive(emissive);
    if (material !== undefined) {
      if (!this.mat) this.mat = new Uint8Array(this.w * this.l * this.h);
      this.mat[idx] = normalizeMaterial(material);
    }
    return this;
  }

  /** Alias for `set()` for concise migration from legacy voxel-kit scripts. */
  put(
    x: number,
    y: number,
    z: number,
    col: RGB,
    emissive: number | boolean = 0,
    material?: MaterialKind | number,
  ): this {
    return this.set(x, y, z, col, emissive, material);
  }

  /** Erases a voxel back to transparent air. */
  clear(x: number, y: number, z: number): this {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const iz = Math.round(z);
    if (ix < 0 || ix >= this.w || iy < 0 || iy >= this.l || iz < 0 || iz >= this.h) return this;
    const idx = iz * this.l * this.w + iy * this.w + ix;
    this.rgba[idx * 4 + 3] = 0;
    this.emis[idx] = 0;
    if (this.mat) this.mat[idx] = 0;
    return this;
  }

  /** Reads the RGB color at (x, y, z), or null if out of bounds or empty air. */
  get(x: number, y: number, z: number): RGB | null {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const iz = Math.round(z);
    if (ix < 0 || ix >= this.w || iy < 0 || iy >= this.l || iz < 0 || iz >= this.h) return null;
    const p = (iz * this.l * this.w + iy * this.w + ix) * 4;
    if (this.rgba[p + 3] < 128) return null;
    return [this.rgba[p], this.rgba[p + 1], this.rgba[p + 2]];
  }

  /** Returns true when (x, y, z) is in bounds and occupied by a solid voxel. */
  has(x: number, y: number, z: number): boolean {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const iz = Math.round(z);
    if (ix < 0 || ix >= this.w || iy < 0 || iy >= this.l || iz < 0 || iz >= this.h) return false;
    return this.rgba[(iz * this.l * this.w + iy * this.w + ix) * 4 + 3] >= 128;
  }

  /** Reads the emissive value (0..255) at (x, y, z), or 0 if empty/out of bounds. */
  getEmissive(x: number, y: number, z: number): number {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const iz = Math.round(z);
    if (ix < 0 || ix >= this.w || iy < 0 || iy >= this.l || iz < 0 || iz >= this.h) return 0;
    const idx = iz * this.l * this.w + iy * this.w + ix;
    return this.rgba[idx * 4 + 3] >= 128 ? this.emis[idx] : 0;
  }

  private paintResult(x: number, y: number, z: number, res: VoxelColorInput, defaultEmis: number | boolean = 0): void {
    if (!res) return;
    if (isRgbTuple(res)) {
      this.set(x, y, z, res, defaultEmis);
    } else {
      this.set(x, y, z, res.color, res.emissive ?? defaultEmis, res.material);
    }
  }

  /** Fills an axis-aligned box [x0..x1, y0..y1, z0..z1] with optional per-voxel tonal noise. */
  box(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    col: RGB | ((x: number, y: number, z: number) => VoxelColorInput),
    emissive: number | boolean = 0,
    noiseAmp = 0,
    seed = 11,
  ): this {
    const ax0 = Math.max(0, Math.round(Math.min(x0, x1)));
    const ax1 = Math.min(this.w - 1, Math.round(Math.max(x0, x1)));
    const ay0 = Math.max(0, Math.round(Math.min(y0, y1)));
    const ay1 = Math.min(this.l - 1, Math.round(Math.max(y0, y1)));
    const az0 = Math.max(0, Math.round(Math.min(z0, z1)));
    const az1 = Math.min(this.h - 1, Math.round(Math.max(z0, z1)));
    const isFn = typeof col === "function";
    for (let z = az0; z <= az1; z++) {
      for (let y = ay0; y <= ay1; y++) {
        for (let x = ax0; x <= ax1; x++) {
          if (isFn) {
            const res = col(x, y, z);
            if (!res) continue;
            if (isRgbTuple(res)) {
              const finalCol = noiseAmp > 0 ? shadeRgb(res, ((hash3(x, y, z, seed) / 255) - 0.5) * 2 * noiseAmp) : res;
              this.set(x, y, z, finalCol, emissive);
            } else {
              const finalCol = noiseAmp > 0 ? shadeRgb(res.color, ((hash3(x, y, z, seed) / 255) - 0.5) * 2 * noiseAmp) : res.color;
              this.set(x, y, z, finalCol, res.emissive ?? emissive, res.material);
            }
          } else {
            const finalCol = noiseAmp > 0 ? shadeRgb(col, ((hash3(x, y, z, seed) / 255) - 0.5) * 2 * noiseAmp) : col;
            this.set(x, y, z, finalCol, emissive);
          }
        }
      }
    }
    return this;
  }

  /** Carves an axis-aligned box back to empty air. */
  clearBox(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): this {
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
    return this;
  }

  /** Draws a vertical (+Z) cylinder or tapered frustum with optional hollow wall thickness. */
  cylinder(
    cx: number,
    cy: number,
    z0: number,
    z1: number,
    r: number,
    col: RGB | ((x: number, y: number, z: number) => VoxelColorInput),
    emissiveOrOpts?: number | boolean | CylinderOptions,
  ): this {
    const opts: CylinderOptions =
      typeof emissiveOrOpts === "object" && emissiveOrOpts !== null
        ? emissiveOrOpts
        : { emissive: emissiveOrOpts ?? 0 };
    const rTop = opts.rTop ?? r;
    const emissive = opts.emissive ?? 0;
    const noiseAmp = opts.noiseAmp ?? 0;
    const seed = opts.seed ?? 19;
    const hollow = opts.hollow ?? 0;

    const az0 = Math.max(0, Math.round(Math.min(z0, z1)));
    const az1 = Math.min(this.h - 1, Math.round(Math.max(z0, z1)));
    const span = Math.max(1, az1 - az0);
    const isFn = typeof col === "function";

    for (let z = az0; z <= az1; z++) {
      const t = az1 > az0 ? (z - az0) / span : 0;
      const rad = Math.max(0, r + (rTop - r) * t);
      const rad2 = rad * rad;
      const innerRad = hollow > 0 ? Math.max(0, rad - hollow) : -1;
      const inner2 = innerRad >= 0 ? innerRad * innerRad : -1;
      const x0 = Math.max(0, Math.floor(cx - rad));
      const x1 = Math.min(this.w - 1, Math.ceil(cx + rad));
      const y0 = Math.max(0, Math.floor(cy - rad));
      const y1 = Math.min(this.l - 1, Math.ceil(cy + rad));
      for (let y = y0; y <= y1; y++) {
        const dy = y - cy;
        for (let x = x0; x <= x1; x++) {
          const dx = x - cx;
          const d2 = dx * dx + dy * dy;
          if (d2 > rad2 || (inner2 >= 0 && d2 < inner2)) continue;
          const raw = isFn ? col(x, y, z) : col;
          if (!raw) continue;
          if (isRgbTuple(raw)) {
            const c = noiseAmp > 0 ? shadeRgb(raw, ((hash3(x, y, z, seed) / 255) - 0.5) * 2 * noiseAmp) : raw;
            this.set(x, y, z, c, emissive);
          } else {
            const c = noiseAmp > 0 ? shadeRgb(raw.color, ((hash3(x, y, z, seed) / 255) - 0.5) * 2 * noiseAmp) : raw.color;
            this.set(x, y, z, c, raw.emissive ?? emissive, raw.material);
          }
        }
      }
    }
    return this;
  }

  /** Draws a 3D ellipsoid centered at (cx, cy, cz) with radii (rx, ry, rz). */
  ellipsoid(
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number,
    col: RGB | ((x: number, y: number, z: number) => VoxelColorInput),
    emissiveOrOpts?: number | boolean | EllipsoidOptions,
  ): this {
    const opts: EllipsoidOptions =
      typeof emissiveOrOpts === "object" && emissiveOrOpts !== null
        ? emissiveOrOpts
        : { emissive: emissiveOrOpts ?? 0 };
    const emissive = opts.emissive ?? 0;
    const noiseAmp = opts.noiseAmp ?? 0;
    const seed = opts.seed ?? 29;
    const irx = Math.max(0.25, rx);
    const iry = Math.max(0.25, ry);
    const irz = Math.max(0.25, rz);

    const x0 = Math.max(0, Math.floor(cx - irx));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + irx));
    const y0 = Math.max(0, Math.floor(cy - iry));
    const y1 = Math.min(this.l - 1, Math.ceil(cy + iry));
    const z0 = Math.max(0, Math.floor(cz - irz));
    const z1 = Math.min(this.h - 1, Math.ceil(cz + irz));
    const isFn = typeof col === "function";

    for (let z = z0; z <= z1; z++) {
      const dz = (z - cz) / irz;
      const dz2 = dz * dz;
      for (let y = y0; y <= y1; y++) {
        const dy = (y - cy) / iry;
        const dy2 = dy * dy;
        for (let x = x0; x <= x1; x++) {
          const dx = (x - cx) / irx;
          if (dx * dx + dy2 + dz2 > 1.0) continue;
          const raw = isFn ? col(x, y, z) : col;
          if (!raw) continue;
          if (isRgbTuple(raw)) {
            const c = noiseAmp > 0 ? shadeRgb(raw, ((hash3(x, y, z, seed) / 255) - 0.5) * 2 * noiseAmp) : raw;
            this.set(x, y, z, c, emissive);
          } else {
            const c = noiseAmp > 0 ? shadeRgb(raw.color, ((hash3(x, y, z, seed) / 255) - 0.5) * 2 * noiseAmp) : raw.color;
            this.set(x, y, z, c, raw.emissive ?? emissive, raw.material);
          }
        }
      }
    }
    return this;
  }

  /** Draws a 45-degree corner-chamfered rectangle on slice `z` with corner bevel radius `r`. */
  chamferRect(
    z: number,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    r: number,
    col: RGB | SlicePixelFn,
    emissive: number | boolean = 0,
  ): this {
    const iz = Math.round(z);
    if (iz < 0 || iz >= this.h) return this;
    const ax0 = Math.round(Math.min(x0, x1));
    const ax1 = Math.round(Math.max(x0, x1));
    const ay0 = Math.round(Math.min(y0, y1));
    const ay1 = Math.round(Math.max(y0, y1));
    const cr = Math.max(0, r);
    const sx0 = Math.max(0, ax0);
    const sx1 = Math.min(this.w - 1, ax1);
    const sy0 = Math.max(0, ay0);
    const sy1 = Math.min(this.l - 1, ay1);
    const isFn = typeof col === "function";

    for (let y = sy0; y <= sy1; y++) {
      const dy = Math.min(y - ay0, ay1 - y);
      for (let x = sx0; x <= sx1; x++) {
        const dx = Math.min(x - ax0, ax1 - x);
        if (dx + dy < cr) continue;
        const res = isFn ? col(x, y) : col;
        this.paintResult(x, y, iz, res, emissive);
      }
    }
    return this;
  }

  /** Draws a filled circular disc on slice `z`, invoking `colFn(x, y, distNorm)` for each pixel inside radius `r`. */
  disc(
    z: number,
    cx: number,
    cy: number,
    r: number,
    colFn: RGB | ((x: number, y: number, distNorm: number) => VoxelColorInput),
    emissive: number | boolean = 0,
  ): this {
    const iz = Math.round(z);
    if (iz < 0 || iz >= this.h || r < 0) return this;
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const y1 = Math.min(this.l - 1, Math.ceil(cy + r));
    const r2 = r * r;
    const invR = r > 1e-6 ? 1 / r : 0;
    const isFn = typeof colFn === "function";

    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        const d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;
        const res = isFn ? colFn(x, y, Math.sqrt(d2) * invR) : colFn;
        this.paintResult(x, y, iz, res, emissive);
      }
    }
    return this;
  }

  /**
   * Sculpted pitched gable or hip roof with optional overhang, ridge cap, eave trim,
   * gable wall infill, and subtle shingle/corrugation course variation.
   */
  pitchedRoof(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    zBase: number,
    height: number,
    col: RGB,
    opts: PitchedRoofOptions = {},
  ): this {
    const axis = opts.axis ?? "y";
    const style = opts.style ?? "gable";
    const overhang = Math.max(0, Math.round(opts.overhang ?? 0));
    const corrugation = opts.corrugation ?? 10;
    const noiseAmp = opts.noiseAmp ?? 6;
    const seed = opts.seed ?? 37;
    const layers = Math.max(1, Math.round(height));

    const ax0 = Math.round(Math.min(x0, x1)) - overhang;
    const ax1 = Math.round(Math.max(x0, x1)) + overhang;
    const ay0 = Math.round(Math.min(y0, y1)) - overhang;
    const ay1 = Math.round(Math.max(y0, y1)) + overhang;
    const midX = (ax0 + ax1) * 0.5;
    const midY = (ay0 + ay1) * 0.5;
    const halfX = Math.max(0.5, (ax1 - ax0) * 0.5);
    const halfY = Math.max(0.5, (ay1 - ay0) * 0.5);
    const zb = Math.round(zBase);

    for (let dz = 0; dz < layers; dz++) {
      const z = zb + dz;
      if (z < 0 || z >= this.h) continue;
      const t = layers > 1 ? dz / (layers - 1) : 1;

      let curHalfX = halfX;
      let curHalfY = halfY;
      if (axis === "y") {
        curHalfX = Math.max(0.5, halfX * (1 - t));
        if (style === "hip") {
          const hipRatio = Math.min(1, halfX / halfY);
          curHalfY = Math.max(0.5, halfY * (1 - t * hipRatio));
        }
      } else {
        curHalfY = Math.max(0.5, halfY * (1 - t));
        if (style === "hip") {
          const hipRatio = Math.min(1, halfY / halfX);
          curHalfX = Math.max(0.5, halfX * (1 - t * hipRatio));
        }
      }

      const lx0 = Math.max(0, Math.round(midX - curHalfX));
      const lx1 = Math.min(this.w - 1, Math.round(midX + curHalfX));
      const ly0 = Math.max(0, Math.round(midY - curHalfY));
      const ly1 = Math.min(this.l - 1, Math.round(midY + curHalfY));
      const isRidge = dz === layers - 1;

      for (let y = ly0; y <= ly1; y++) {
        for (let x = lx0; x <= lx1; x++) {
          const onXEdge = x === lx0 || x === lx1;
          const onYEdge = y === ly0 || y === ly1;
          const isOuterSlope = axis === "y" ? onXEdge : onYEdge;
          const isGableEnd = style === "gable" && (axis === "y" ? onYEdge : onXEdge);

          let base = col;
          let delta = ((hash3(x, y, z, seed) / 255) - 0.5) * 2 * noiseAmp;

          if (isRidge && opts.ridgeCol) {
            base = opts.ridgeCol;
          } else if (dz === 0 && (onXEdge || onYEdge) && opts.trimCol) {
            base = opts.trimCol;
          } else if (isGableEnd && !isOuterSlope && !isRidge && opts.gableCol) {
            base = opts.gableCol;
          } else {
            const ribCoord = axis === "y" ? y : x;
            if (corrugation > 0) {
              delta += ((ribCoord & 1) === 0 ? 0.5 : -0.5) * corrugation;
              if ((dz & 1) === 0) delta -= corrugation * 0.35;
            }
          }
          this.set(x, y, z, shadeRgb(base, delta));
        }
      }
    }
    return this;
  }

  /**
   * Textured architectural masonry/panel shell with subtle mortar/tile seams,
   * vertical pilaster seams, corner quoins, and organic per-voxel weathering.
   */
  texturedShell(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    base: RGB,
    opts: TexturedShellOptions = {},
  ): this {
    const ax0 = Math.round(Math.min(x0, x1));
    const ax1 = Math.round(Math.max(x0, x1));
    const ay0 = Math.round(Math.min(y0, y1));
    const ay1 = Math.round(Math.max(y0, y1));
    const az0 = Math.round(Math.min(z0, z1));
    const az1 = Math.round(Math.max(z0, z1));
    const thick = opts.thick ?? 3;
    const courseZ = opts.courseZ ?? 3;
    const panelStep = opts.panelStep ?? 0;
    const noise = opts.noise ?? 10;
    const seed = opts.seed ?? 23;

    for (let z = az0; z <= az1; z++) {
      for (let y = ay0; y <= ay1; y++) {
        for (let x = ax0; x <= ax1; x++) {
          const onOuter = x === ax0 || x === ax1 || y === ay0 || y === ay1;
          const inWall =
            x < ax0 + thick ||
            x > ax1 - thick ||
            y < ay0 + thick ||
            y > ay1 - thick ||
            z === az0 ||
            z === az1;
          if (!inWall) continue;
          const isCorner = (x <= ax0 + 1 || x >= ax1 - 1) && (y <= ay0 + 1 || y >= ay1 - 1);
          if (opts.cornerCol && isCorner && onOuter) {
            this.set(x, y, z, shadeRgb(opts.cornerCol, ((hash3(x, y, z, seed + 5) / 255) - 0.5) * 10));
            continue;
          }
          let d = ((hash3(x, y, z, seed) / 255) - 0.5) * 2 * noise;
          if (onOuter) {
            if (courseZ > 0 && (z - az0) % courseZ === 0) d -= 7;
            if (panelStep > 0) {
              const u = x === ax0 || x === ax1 ? y - ay0 : x - ax0;
              if (u % panelStep === 0) d -= 8;
            }
            if (z < az0 + 4) d -= (4 - (z - az0)) * 3.5;
          } else {
            d -= 16;
          }
          this.set(x, y, z, shadeRgb(base, d));
        }
      }
    }
    return this;
  }

  /**
   * True 2-voxel recessed architectural window with crisp mullions, diagonal glass glint,
   * dark or warm glowing interior backing, and protruding exterior sill.
   */
  recessedWindow(spec: RecessedWindowSpec): this {
    const pal = PALETTES.miniatureDaylight;
    const {
      face,
      wallCoord,
      uCenter,
      zBot,
      halfW,
      height,
      frame = pal.glassFrame,
      sill = pal.concHi,
      depth = 2,
      lit = false,
      warm = true,
      mullionV = true,
      mullionH = false,
      glassDark = pal.glassDark,
      glassMid = pal.glassMid,
      glassSpec = pal.glassSpec,
      litColor,
      litEmissive = 65,
    } = spec;
    const inward = face === "+y" || face === "+x" ? -1 : 1;
    const isY = face === "+y" || face === "-y";
    const place = (u: number, dOff: number, z: number, col: RGB, em = 0) => {
      if (isY) this.set(u, wallCoord + dOff, z, col, em);
      else this.set(wallCoord + dOff, u, z, col, em);
    };
    const carve = (u: number, dOff: number, z: number) => {
      if (isY) this.clear(u, wallCoord + dOff, z);
      else this.clear(wallCoord + dOff, u, z);
    };

    const uMin = Math.round(uCenter - halfW);
    const uMax = Math.round(uCenter + halfW);
    const zTop = zBot + height;

    for (let z = zBot; z <= zTop; z++) {
      for (let u = uMin; u <= uMax; u++) {
        const onFrame = u === uMin || u === uMax || z === zBot || z === zTop;
        if (onFrame) {
          place(u, 0, z, frame);
          place(u, inward, z, shadeRgb(frame, -10));
        } else {
          for (let d = 0; d < depth; d++) carve(u, inward * d, z);
          const isMidV = mullionV && Math.abs(u - Math.round(uCenter)) === 0;
          const isMidH = mullionH && z === Math.round(zBot + height * 0.48);
          if (isMidV || isMidH) {
            place(u, inward * (depth - 1), z, frame);
          } else if (lit) {
            const grad = (z - zBot) / Math.max(1, height);
            const intCol = litColor ?? (warm ? pal.winWarmInt : pal.winCoolInt);
            place(u, inward * depth, z, shadeRgb(intCol, (grad - 0.5) * 18), litEmissive);
          } else {
            const diag = (u - uMin) + (zTop - z);
            const isGlint = diag === 2 || diag === 3 || (z === zTop - 1 && (u - uMin) <= 2);
            const gCol = isGlint
              ? glassSpec
              : z > zBot + height * 0.55
                ? glassMid
                : glassDark;
            place(u, inward * depth, z, shadeRgb(gCol, ((hash3(u, z, wallCoord, 71) / 255) - 0.5) * 8));
          }
        }
      }
    }
    for (let u = uMin - 1; u <= uMax + 1; u++) {
      place(u, -inward, zBot, sill);
    }
    return this;
  }

  /** Detailed rooftop HVAC outdoor condenser unit with fan louver grille and conduit pipe. */
  rooftopHvac(
    x0: number,
    y0: number,
    z0: number,
    sx = 7,
    sy = 5,
    sz = 5,
    opts: RooftopHvacOptions = {},
  ): this {
    const pal = PALETTES.miniatureDaylight;
    const bodyHi = opts.bodyHi ?? pal.concHi;
    const bodyMid = opts.bodyMid ?? pal.concMid;
    const louverDark = opts.louverDark ?? pal.ironBlack;
    const louverMid = opts.louverMid ?? pal.steelDark;
    const pipeCol = opts.pipeCol ?? pal.steelMid;
    const seed = opts.seed ?? 41;

    this.box(x0, y0, z0, x0 + sx - 1, y0 + sy - 1, z0 + sz - 1, bodyHi, 0, 6, seed);
    if (sx >= 3 && sy >= 3) {
      this.box(x0 + 1, y0 + 1, z0 + sz - 1, x0 + sx - 2, y0 + sy - 2, z0 + sz - 1, bodyMid);
    }
    const fx0 = x0 + 1;
    const fx1 = x0 + Math.max(2, Math.floor(sx * 0.55));
    for (let z = z0 + 1; z <= z0 + sz - 2; z++) {
      for (let x = fx0; x <= fx1; x++) {
        this.set(x, y0 + sy - 1, z, (z - z0) % 2 === 0 ? louverDark : louverMid);
      }
    }
    this.box(x0 + sx, y0 + 1, z0, x0 + sx + 1, y0 + 2, z0 + 1, pipeCol);
    return this;
  }

  /**
   * Organic bumpy stippled foliage cluster (multi-tone sunlit-top / shaded-underbody pixel dither).
   * Supports any custom ordered tone ramp (dark shadow -> sunlit tip) or defaults to 5-tone daylight foliage.
   */
  stippledFoliageBlob(
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number,
    seedOrOpts: number | FoliageBlobOptions = 53,
  ): this {
    const opts: FoliageBlobOptions = typeof seedOrOpts === "number" ? { seed: seedOrOpts } : seedOrOpts;
    const seed = opts.seed ?? 53;
    const pal = PALETTES.miniatureDaylight;
    const tones: readonly RGB[] = opts.palette && opts.palette.length > 0
      ? opts.palette
      : [pal.leafDeep, pal.leafShade, pal.leafMid, pal.leafSun, pal.leafTip];
    const noiseAmp = opts.noiseAmp ?? 12;
    const bumpScale = opts.bump ?? 1.0;

    const x0 = Math.max(0, Math.floor(cx - rx - 1));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + rx + 1));
    const y0 = Math.max(0, Math.floor(cy - ry - 1));
    const y1 = Math.min(this.l - 1, Math.ceil(cy + ry + 1));
    const z0 = Math.max(0, Math.floor(cz - rz - 1));
    const z1 = Math.min(this.h - 1, Math.ceil(cz + rz + 1));
    const invRx = 1 / Math.max(0.5, rx);
    const invRy = 1 / Math.max(0.5, ry);
    const invRz = 1 / Math.max(0.5, rz);

    for (let z = z0; z <= z1; z++) {
      const dz = (z - cz) * invRz;
      for (let y = y0; y <= y1; y++) {
        const dy = (y - cy) * invRy;
        for (let x = x0; x <= x1; x++) {
          const dx = (x - cx) * invRx;
          const d2 = dx * dx + dy * dy + dz * dz;
          const ang = Math.atan2(dy, dx);
          const bump = bumpScale * (
            0.16 * Math.sin(ang * 5.0 + seed) +
            0.11 * Math.cos(dz * 4.5 - ang * 3.0 + seed * 0.7)
          );
          const hv = hash3(x, y, z, seed);
          const rim = 1.0 + bump + ((hv / 255) - 0.5) * 0.24;
          if (d2 > rim * rim) continue;

          const lightScore = dz * 0.58 + dx * 0.28 - dy * 0.22 + ((hv / 255) - 0.5) * 0.42;
          const norm = clamp((lightScore + 0.75) / 1.5, 0, 1);
          const toneIdx = Math.min(tones.length - 1, Math.floor(norm * tones.length));
          const col = tones[toneIdx];
          this.set(x, y, z, shadeRgb(col, ((hash3(x, y, z, seed + 19) / 255) - 0.5) * noiseAmp));
        }
      }
    }
    return this;
  }

  /**
   * Susuki-grade organic slice sculpting primitive.
   * Evaluates `insideFn(x, y)` over `bounds` on slice `z`, automatically separates the
   * perimeter rim (`edgeThickness` voxels thick, default 2) from the interior, and dispatches
   * `edgeFn(x, y)` on rim pixels and `fillFn(x, y)` on interior pixels.
   */
  partSlice(
    z: number,
    bounds: SliceBounds,
    insideFn: (x: number, y: number) => boolean,
    fillFn: RGB | SlicePixelFn,
    edgeFn: RGB | SlicePixelFn,
    edgeThickness = 2,
  ): this {
    const iz = Math.round(z);
    if (iz < 0 || iz >= this.h) return this;
    const [rawX0, rawY0, rawX1, rawY1] = normalizeSliceBounds(bounds);
    const bx0 = Math.max(0, Math.floor(Math.min(rawX0, rawX1)));
    const bx1 = Math.min(this.w - 1, Math.ceil(Math.max(rawX0, rawX1)));
    const by0 = Math.max(0, Math.floor(Math.min(rawY0, rawY1)));
    const by1 = Math.min(this.l - 1, Math.ceil(Math.max(rawY0, rawY1)));
    if (bx1 < bx0 || by1 < by0) return this;

    const bw = bx1 - bx0 + 1;
    const bh = by1 - by0 + 1;
    const mask = new Uint8Array(bw * bh);

    for (let ly = 0; ly < bh; ly++) {
      const y = by0 + ly;
      const row = ly * bw;
      for (let lx = 0; lx < bw; lx++) {
        if (insideFn(bx0 + lx, y)) {
          mask[row + lx] = 1;
        }
      }
    }

    const offsets = buildRimOffsets(edgeThickness);
    const hasEdgeCheck = offsets.length > 0;
    const fillIsFn = typeof fillFn === "function";
    const edgeIsFn = typeof edgeFn === "function";

    for (let ly = 0; ly < bh; ly++) {
      const y = by0 + ly;
      const row = ly * bw;
      for (let lx = 0; lx < bw; lx++) {
        if (!mask[row + lx]) continue;
        let isEdge = false;
        if (hasEdgeCheck) {
          for (let k = 0; k < offsets.length; k++) {
            const nx = lx + offsets[k][0];
            const ny = ly + offsets[k][1];
            if (nx < 0 || nx >= bw || ny < 0 || ny >= bh || !mask[ny * bw + nx]) {
              isEdge = true;
              break;
            }
          }
        }
        const x = bx0 + lx;
        const res = isEdge
          ? (edgeIsFn ? edgeFn(x, y) : edgeFn)
          : (fillIsFn ? fillFn(x, y) : fillFn);
        this.paintResult(x, y, iz, res);
      }
    }
    return this;
  }

  /**
   * 4-face indexed rectangular perimeter builder with 2px corner-safe walls.
   * Side index: 0=back (-Y), 1=right (+X), 2=front (+Y), 3=left (-X), with `t` in `0..len-1`.
   * Writes a 2-voxel wall thickness (outer face + inward backing within [1..len-2]) so corners
   * never leak diagonally, and optionally finishes all four 2x2 corner posts via `edgeFn`.
   */
  blockSlice(
    z: number,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    wallFn: RGB | BlockWallFn,
    edgeFn?: RGB | SlicePixelFn,
  ): this {
    const iz = Math.round(z);
    if (iz < 0 || iz >= this.h) return this;
    const ax0 = Math.round(Math.min(x0, x1));
    const ax1 = Math.round(Math.max(x0, x1));
    const ay0 = Math.round(Math.min(y0, y1));
    const ay1 = Math.round(Math.max(y0, y1));
    const width = ax1 - ax0 + 1;
    const depth = ay1 - ay0 + 1;
    if (width < 1 || depth < 1) return this;

    const wallIsFn = typeof wallFn === "function";
    const evalWall = (side: BlockWallSide, t: number, len: number, x: number, y: number): VoxelColorInput =>
      wallIsFn ? wallFn(side, t, len, x, y) : wallFn;

    // Side 0: back (-Y, y = ay0, inward +Y)
    for (let t = 0; t < width; t++) {
      const x = ax0 + t;
      const res = evalWall(0, t, width, x, ay0);
      this.paintResult(x, ay0, iz, res);
      if (depth >= 2 && t >= 1 && t <= width - 2) {
        this.paintResult(x, ay0 + 1, iz, res);
      }
    }

    // Side 1: right (+X, x = ax1, inward -X)
    for (let t = 0; t < depth; t++) {
      const y = ay0 + t;
      const res = evalWall(1, t, depth, ax1, y);
      this.paintResult(ax1, y, iz, res);
      if (width >= 2 && t >= 1 && t <= depth - 2) {
        this.paintResult(ax1 - 1, y, iz, res);
      }
    }

    // Side 2: front (+Y, y = ay1, inward -Y)
    if (depth >= 2) {
      for (let t = 0; t < width; t++) {
        const x = ax0 + t;
        const res = evalWall(2, t, width, x, ay1);
        this.paintResult(x, ay1, iz, res);
        if (depth >= 3 && t >= 1 && t <= width - 2) {
          this.paintResult(x, ay1 - 1, iz, res);
        }
      }
    }

    // Side 3: left (-X, x = ax0, inward +X)
    if (width >= 2) {
      for (let t = 0; t < depth; t++) {
        const y = ay0 + t;
        const res = evalWall(3, t, depth, ax0, y);
        this.paintResult(ax0, y, iz, res);
        if (width >= 3 && t >= 1 && t <= depth - 2) {
          this.paintResult(ax0 + 1, y, iz, res);
        }
      }
    }

    // Optional 2x2 corner-safe corner posts
    if (edgeFn !== undefined) {
      const edgeIsFn = typeof edgeFn === "function";
      const cxMin = Math.max(0, ax0);
      const cxMax = Math.min(this.w - 1, ax1);
      const cyMin = Math.max(0, ay0);
      const cyMax = Math.min(this.l - 1, ay1);
      for (let y = cyMin; y <= cyMax; y++) {
        const nearYCorner = y <= ay0 + 1 || y >= ay1 - 1;
        if (!nearYCorner) continue;
        for (let x = cxMin; x <= cxMax; x++) {
          const nearXCorner = x <= ax0 + 1 || x >= ax1 - 1;
          if (!nearXCorner) continue;
          const res = edgeIsFn ? edgeFn(x, y) : edgeFn;
          this.paintResult(x, y, iz, res);
        }
      }
    }

    return this;
  }

  /** Registers a named semantic attachment socket in voxel space [0..W, 0..L, 0..H]. */
  socket(name: string, pos: Vec3, dir?: Vec3): this {
    this.socketsMap[name] = dir
      ? { pos: [pos[0], pos[1], pos[2]], dir: [dir[0], dir[1], dir[2]] }
      : { pos: [pos[0], pos[1], pos[2]] };
    return this;
  }

  /** Attaches or merges semantic metadata (sway, collision solid, blink cycles) onto the built asset. */
  meta(metadata: VoxelMetadataInput): this {
    this.metadata = { ...(this.metadata ?? {}), ...metadata };
    return this;
  }

  /**
   * Compiles this VoxelCanvas into an @aastack/core VolumeAsset.
   * Defaults pivot to [w * 0.5, l * 0.5, 0] so grounded buildings and props sit flush on Y = 0,
   * and computeSdf to false for fast crisp voxel-dda architecture.
   */
  build(id: string, opts: VoxelCanvasBuildOptions = {}): VolumeAsset {
    const mergedSockets: Record<string, SocketDef> = {};
    for (const [k, s] of Object.entries(this.socketsMap)) {
      mergedSockets[k] = {
        pos: [s.pos[0], s.pos[1], s.pos[2]],
        ...(s.dir ? { dir: [s.dir[0], s.dir[1], s.dir[2]] as Vec3 } : {}),
        ...(s.rot ? { rot: [s.rot[0], s.rot[1], s.rot[2], s.rot[3]] as Quat } : {}),
      };
    }
    if (opts.sockets) {
      for (const [k, s] of Object.entries(opts.sockets)) {
        mergedSockets[k] = {
          pos: [s.pos[0], s.pos[1], s.pos[2]],
          ...(s.dir ? { dir: [s.dir[0], s.dir[1], s.dir[2]] as Vec3 } : {}),
          ...(s.rot ? { rot: [s.rot[0], s.rot[1], s.rot[2], s.rot[3]] as Quat } : {}),
        };
      }
    }

    const useAutoEmissive = opts.autoEmissive === true;
    const asset = createVolumeAsset({
      id,
      name: opts.name ?? id,
      w: this.w,
      l: this.l,
      h: this.h,
      voxelScale: opts.voxelScale ?? this.voxelScale,
      pivot: opts.pivot ?? [this.w * 0.5, this.l * 0.5, 0],
      rgba: this.rgba,
      computeSdf: opts.computeSdf ?? false,
      skipEdgeDilation: opts.skipEdgeDilation,
      autoEmissive: useAutoEmissive,
      explicitEmissive: useAutoEmissive ? undefined : this.emis,
      explicitMaterial: this.mat ?? undefined,
      sockets: mergedSockets,
      provenance: { kind: "blueprint", source: `voxel-canvas:${id}` },
    });

    if (useAutoEmissive) {
      for (let i = 0; i < this.emis.length; i++) {
        if (this.emis[i] > asset.emisU8[i]) {
          asset.emisU8[i] = this.emis[i];
        }
      }
    }

    attachVolumeMetadata(asset, this.metadata);
    return asset;
  }
}

interface Slice2D {
  w: number;
  l: number;
  rgba: Uint8Array;
  emis: Uint8Array;
  mat: Uint8Array | null;
}

function packSolidKey(rgba: Uint8Array, idx: number): number {
  const p = idx * 4;
  if (rgba[p + 3] < 128) return 0;
  return 0x01000000 | (rgba[p] << 16) | (rgba[p + 1] << 8) | rgba[p + 2];
}

function copyPixel2D(
  src: Slice2D,
  srcIdx: number,
  dst: Slice2D,
  dstIdx: number,
): void {
  const sp = srcIdx * 4;
  const dp = dstIdx * 4;
  if (src.rgba[sp + 3] >= 128) {
    dst.rgba[dp] = src.rgba[sp];
    dst.rgba[dp + 1] = src.rgba[sp + 1];
    dst.rgba[dp + 2] = src.rgba[sp + 2];
    dst.rgba[dp + 3] = 255;
    dst.emis[dstIdx] = src.emis[srcIdx];
    if (dst.mat && src.mat) {
      dst.mat[dstIdx] = src.mat[srcIdx];
    }
  } else {
    dst.rgba[dp] = 0;
    dst.rgba[dp + 1] = 0;
    dst.rgba[dp + 2] = 0;
    dst.rgba[dp + 3] = 0;
    dst.emis[dstIdx] = 0;
    if (dst.mat) {
      dst.mat[dstIdx] = 0;
    }
  }
}

/** Single 2x EPX / Scale2x pass on a 2D voxel slice, propagating RGBA, emissive, and material identically. */
function scale2xSliceOnce(src: Slice2D): Slice2D {
  const sw = src.w;
  const sl = src.l;
  const dw = sw * 2;
  const dl = sl * 2;
  const dst: Slice2D = {
    w: dw,
    l: dl,
    rgba: new Uint8Array(dw * dl * 4),
    emis: new Uint8Array(dw * dl),
    mat: src.mat ? new Uint8Array(dw * dl) : null,
  };

  const keys = new Int32Array(sw * sl);
  for (let i = 0; i < sw * sl; i++) {
    keys[i] = packSolidKey(src.rgba, i);
  }

  for (let y = 0; y < sl; y++) {
    const yUp = y > 0 ? y - 1 : 0;
    const yDn = y + 1 < sl ? y + 1 : sl - 1;
    const row = y * sw;
    const rowUp = yUp * sw;
    const rowDn = yDn * sw;
    const dstRow0 = (y * 2) * dw;
    const dstRow1 = (y * 2 + 1) * dw;

    for (let x = 0; x < sw; x++) {
      const xLt = x > 0 ? x - 1 : 0;
      const xRt = x + 1 < sw ? x + 1 : sw - 1;

      const idxP = row + x;
      const idxA = rowUp + x;
      const idxB = row + xRt;
      const idxC = row + xLt;
      const idxD = rowDn + x;

      const kA = keys[idxA];
      const kB = keys[idxB];
      const kC = keys[idxC];
      const kD = keys[idxD];

      let p0 = idxP;
      let p1 = idxP;
      let p2 = idxP;
      let p3 = idxP;

      if (kC !== kB && kA !== kD) {
        if (kC === kA) p0 = idxA;
        if (kA === kB) p1 = idxB;
        if (kD === kC) p2 = idxC;
        if (kB === kD) p3 = idxD;
      }

      const dx = x * 2;
      copyPixel2D(src, p0, dst, dstRow0 + dx);
      copyPixel2D(src, p1, dst, dstRow0 + dx + 1);
      copyPixel2D(src, p2, dst, dstRow1 + dx);
      copyPixel2D(src, p3, dst, dstRow1 + dx + 1);
    }
  }

  return dst;
}

function extractSourceSlice(asset: VolumeAsset, z: number): Slice2D {
  const { w, l } = asset;
  const area = w * l;
  const rgba = new Uint8Array(area * 4);
  const emis = new Uint8Array(area);
  const mat = asset.materialU8 ? new Uint8Array(area) : null;
  const srcBase = z * area;

  for (let i = 0; i < area; i++) {
    const srcIdx = srcBase + i;
    const sp = srcIdx * 4;
    if (asset.rgba[sp + 3] >= 128) {
      const dp = i * 4;
      rgba[dp] = asset.rgba[sp];
      rgba[dp + 1] = asset.rgba[sp + 1];
      rgba[dp + 2] = asset.rgba[sp + 2];
      rgba[dp + 3] = 255;
      emis[i] = asset.emisU8[srcIdx];
      if (mat && asset.materialU8) {
        mat[i] = asset.materialU8[srcIdx];
      }
    }
  }
  return { w, l, rgba, emis, mat };
}

function assetHasComputedSdf(asset: VolumeAsset): boolean {
  if (asset.hasExactSdf) return true;
  const sdf = asset.sdfF32;
  if (sdf.length === 0) return false;
  for (let i = 0; i < sdf.length; i++) {
    const v = sdf[i];
    if (v !== 0.5 && v !== -0.5) return true;
  }
  return false;
}

/**
 * Pure ES2022 EPX / Scale2x per-slice volume upscaler & crisp point resampler.
 *
 * Iteratively applies 2x EPX per XY slice until dimensions reach >= targetSize, then crisp
 * point-resamples to `round(w*factor) x round(l*factor) x round(h*factor)`.
 * Propagates `emisU8` and `materialU8` identically, scales `pivot` and `sockets[k].pos` by `factor`,
 * and preserves `voxelScale` UNCHANGED so all scaled props share uniform screen-space texel density (zero mixels).
 */
export function scaleVolumeAssetScale2x(
  asset: VolumeAsset,
  factor: number,
  opts: Scale2xOptions = {},
): VolumeAsset {
  if (!Number.isFinite(factor) || factor <= 0) {
    throw new RangeError(`Invalid Scale2x factor: ${factor}`);
  }

  const targetW = Math.max(1, Math.round(asset.w * factor));
  const targetL = Math.max(1, Math.round(asset.l * factor));
  const targetH = Math.max(1, Math.round(asset.h * factor));
  if (targetW * targetL * targetH > 512 * 512 * 256) {
    throw new RangeError(
      `Scaled volume [${targetW}, ${targetL}, ${targetH}] exceeds maximum allowed voxel budget`,
    );
  }

  let epxPasses = 0;
  let upW = asset.w;
  let upL = asset.l;
  while (upW < targetW || upL < targetL) {
    upW *= 2;
    upL *= 2;
    epxPasses++;
  }

  const dstArea = targetW * targetL;
  const dstTotal = dstArea * targetH;
  const outRgba = new Uint8Array(dstTotal * 4);
  const outEmis = new Uint8Array(dstTotal);
  const outMat = asset.materialU8 ? new Uint8Array(dstTotal) : undefined;

  const xMap = new Int32Array(targetW);
  for (let dx = 0; dx < targetW; dx++) {
    xMap[dx] = Math.min(upW - 1, Math.floor(((dx + 0.5) * upW) / targetW));
  }
  const yMap = new Int32Array(targetL);
  for (let dy = 0; dy < targetL; dy++) {
    yMap[dy] = Math.min(upL - 1, Math.floor(((dy + 0.5) * upL) / targetL));
  }

  let cachedSz = -1;
  let cachedSlice: Slice2D | null = null;

  for (let dz = 0; dz < targetH; dz++) {
    const sz = Math.min(asset.h - 1, Math.floor(((dz + 0.5) * asset.h) / targetH));
    if (sz !== cachedSz || !cachedSlice) {
      let sl = extractSourceSlice(asset, sz);
      for (let p = 0; p < epxPasses; p++) {
        sl = scale2xSliceOnce(sl);
      }
      cachedSlice = sl;
      cachedSz = sz;
    }

    const src = cachedSlice;
    const dstZBase = dz * dstArea;
    for (let dy = 0; dy < targetL; dy++) {
      const srcRow = yMap[dy] * src.w;
      const dstRow = dstZBase + dy * targetW;
      for (let dx = 0; dx < targetW; dx++) {
        const srcIdx = srcRow + xMap[dx];
        const sp = srcIdx * 4;
        if (src.rgba[sp + 3] < 128) continue;
        const dstIdx = dstRow + dx;
        const dp = dstIdx * 4;
        outRgba[dp] = src.rgba[sp];
        outRgba[dp + 1] = src.rgba[sp + 1];
        outRgba[dp + 2] = src.rgba[sp + 2];
        outRgba[dp + 3] = 255;
        outEmis[dstIdx] = src.emis[srcIdx];
        if (outMat && src.mat) {
          outMat[dstIdx] = src.mat[srcIdx];
        }
      }
    }
  }

  const scaledSockets: Record<string, SocketDef> = {};
  for (const [k, s] of Object.entries(asset.sockets)) {
    scaledSockets[k] = {
      pos: [s.pos[0] * factor, s.pos[1] * factor, s.pos[2] * factor],
      ...(s.dir ? { dir: [s.dir[0], s.dir[1], s.dir[2]] as Vec3 } : {}),
      ...(s.rot ? { rot: [s.rot[0], s.rot[1], s.rot[2], s.rot[3]] as Quat } : {}),
    };
  }

  const scaledPivot: Vec3 = [
    asset.pivot[0] * factor,
    asset.pivot[1] * factor,
    asset.pivot[2] * factor,
  ];

  const computeSdf = opts.computeSdf ?? assetHasComputedSdf(asset);
  const scaledAsset = createVolumeAsset({
    id: opts.id ?? asset.id,
    name: asset.name,
    w: targetW,
    l: targetL,
    h: targetH,
    voxelScale: asset.voxelScale,
    pivot: scaledPivot,
    sdfRange: asset.sdfRange,
    rgba: outRgba,
    computeSdf,
    explicitEmissive: outEmis,
    explicitMaterial: outMat,
    sockets: scaledSockets,
    provenance: { ...asset.provenance },
  });

  attachVolumeMetadata(scaledAsset, getVolumeMetadata(asset));
  return scaledAsset;
}
