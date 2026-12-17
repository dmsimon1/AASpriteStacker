/**
 * Core types & Patchable SceneIR schema for @aastack/core.
 * Designed to be flat, JSON-serializable, strict, and concise for both humans and frontier AI agents.
 */

import type {
  OccupancyMips3D,
  PackVolumeAtlasOptions,
  VolumeAtlas,
  VolumeAtlasSlot,
} from "./atlas.js";
import type {
  BillboardInstance,
  BillboardShape,
  BlinkRule,
  DitherLightingState,
  FocusCutoutState,
  FoliageFieldDef,
  FoliageTuft,
  ShadowMapOptions,
  WeatherState,
  WindPusher,
  WindState,
} from "./wind.js";

export type {
  BillboardInstance,
  BillboardShape,
  BlinkRule,
  DitherLightingState,
  FocusCutoutState,
  FoliageFieldDef,
  FoliageTuft,
  OccupancyMips3D,
  PackVolumeAtlasOptions,
  ShadowMapOptions,
  VolumeAtlas,
  VolumeAtlasSlot,
  WeatherState,
  WindPusher,
  WindState,
};

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];
export type Quat = [number, number, number, number]; // [x, y, z, w]
export type RGB = [number, number, number]; // 0..255

export type AAMode = "legacy" | "voxel-dda" | "smooth-sdf" | "bandlimited";
export type AAQuality = "eco" | "balanced" | "ultra";
export type BackgroundMode = "terrain" | "studio" | "solid" | "transparent";
export type RenderStyle = "arcade-8bit" | "hd-2d" | "smooth-toy" | "retro-raw" | "miniature-daylight";
export type ShadeStyle = "toon-aa" | "pbr-lite" | "unlit";
export type CameraMode = "overhead" | "chase" | "cockpit" | "ortho" | "oblique" | "free";
export type IsometricPreset = "dimetric-2to1" | "isometric" | "oblique-stack" | "topdown-3quarter";
export type QualityTier = "auto" | "mobile" | "desktop" | "eco" | "balanced" | "ultra";
export type DebugOverlay = "none" | "normals" | "depth" | "object-id" | "overdraw";

/**
 * Per-voxel material class encoded in uEmisTex.g (0..255) for continuous SDF & voxel shading.
 */
export const MATERIAL_ID = {
  matte: 0,
  stone: 32,
  wood: 64,
  foliage: 96,
  terracotta: 128,
  metal: 160,
  glass: 208,
  bioFluid: 240,
} as const;

export type MaterialKind = keyof typeof MATERIAL_ID;

export interface PointLightState {
  /** World-space position [X right, Y up, Z south]. */
  pos: Vec3;
  /** Light attenuation radius in world units. */
  radius: number;
  /** RGB light color (0..255). */
  color: RGB;
  /** Intensity multiplier (default 1.0). */
  intensity?: number;
  /** Optional normalized spotlight direction in world space (omit for omnidirectional point light). */
  dir?: Vec3;
  /** Optional spotlight cone cosine cutoff (e.g. 0.82 = ~35 deg half-angle). */
  spotCos?: number;
  /** Optional spotlight soft edge feather (default 0.12). */
  spotSoft?: number;
}

export interface OverdrawReport {
  writtenAvg: number;
  writtenMax: number;
  coveredAvg: number;
  coveredMax: number;
  drawCalls: number;
  visibleEntities: number;
  pixels: number;
  exact: boolean;
}

export interface SocketDef {
  /** Position in asset voxel coordinates [0..W, 0..L, 0..H]. */
  pos: Vec3;
  /** Optional local forward direction in asset voxel space. */
  dir?: Vec3;
  /** Optional local rotation quaternion applied to child entities attached to this socket. */
  rot?: Quat;
}

export interface AssetProvenance {
  kind: "blueprint" | "geofield" | "vox" | "slices" | "4view";
  source?: string;
}

export interface VolumeAsset {
  id: string;
  name: string;
  hash: string;
  /** Voxel grid dimensions: width (X), length (Y, nose=+Y), height (Z, up=+Z). */
  w: number;
  l: number;
  h: number;
  /** World-space scale per voxel (default 1.0). */
  voxelScale: number;
  /** Pivot in voxel coordinates (defaults to [w/2, l/2, h/2]). */
  pivot: Vec3;
  /** Packed SDF range in voxel units. */
  sdfRange: number;
  /** Edge-dilated RGBA8 volume data (length = w * l * h * 4, z-major: z*l*w + y*w + x). */
  rgba: Uint8Array;
  /** Continuous float32 3D Signed Distance Field (negative inside, positive outside). */
  sdfF32: Float32Array;
  /** Packed 8-bit SDF (128 = 0.0). */
  sdfU8: Uint8Array;
  /** Packed smooth SDF normals (RGB) + ambient occlusion (A). */
  normAo: Uint8Array;
  /** Graded continuous emissive mask (0..255). */
  emisU8: Uint8Array;
  /** Optional per-voxel material class (0..255, see MATERIAL_ID) uploaded in uEmisTex.g (RG8). */
  materialU8?: Uint8Array;
  /** Optional seam-free periodic wrapped surface UV volume (RGBA8: cos(2pi*u), sin(2pi*u), cos(2pi*v), sin(2pi*v)). */
  uvPhaseU8?: Uint8Array;
  /** Optional 1-bit packed voxel occupancy bitset retained after `releaseCpuVolume()` for CPU raycasting. */
  occupancyBits?: Uint32Array;
  /** True when sdfF32 holds an exact analytic/procedural continuous SDF (not a binary voxel EDT). */
  hasExactSdf?: boolean;
  /** Optional backing atlas asset ID when packed via `packVolumeAtlas()`. */
  atlasId?: string;
  /** Optional voxel origin [ox, oy, oz] inside the backing atlas texture. */
  atlasOrigin?: Vec3;
  /** Optional total voxel dimensions [atlasW, atlasL, atlasH] of the backing atlas texture. */
  atlasSize?: Vec3;
  /** True when 7-bit baked AO is packed into `rgba[a]` (128..255 solid + AO, 0 empty) via `packAoIntoAlpha()`. */
  aoInAlpha?: boolean;
  /** Named semantic attachment sockets (e.g. thrusterL, wingtipR, cockpitCam). */
  sockets: Record<string, SocketDef>;
  provenance: AssetProvenance;
}

export interface EntityState {
  id: string;
  assetId: string;
  /** World-space position [X right, Y up, Z south]. */
  pos: Vec3;
  /** 6-DOF orientation quaternion [x, y, z, w]. */
  rot: Quat;
  /** Uniform or per-axis scale multiplier. */
  scale: number | Vec3;
  /** Optional parent entity ID (inherits parent transform + optional parentSocket). */
  parentId?: string;
  parentSocket?: string;
  /** Optional per-entity AA mode override. */
  aaMode?: AAMode;
  /** Optional outline toggle (defaults to true). */
  outline?: boolean;
  /** Optional blend between crisp cube-face normals (0) and smooth SDF normals (1). Defaults to style preset (~0.24). */
  normalSmoothness?: number;
  /** Optional AA LOD priority ("hero" keeps full RGSS sample count; "auto" uses distance-based LOD). */
  aaPriority?: "hero" | "auto";
  /** Casts shadow onto ground/terrain plane. */
  castShadow?: boolean;
  /** Emissive intensity override (0..2). */
  emissiveBoost?: number;
  /** Optional normalized Z-slice clip range [zMin, zMax] in [0..1] for slice-by-slice build, dismantle, or interior wall cutaways. */
  sliceClip?: [number, number];
  /** Optional parabolic Z-shear bend [bendX, bendY] in asset voxels (0 at base z=0, max at top z=H) for wind/downwash trees and foliage. */
  bend?: [number, number];
  /** Optional per-instance color tint & hit-flash [r, g, b, hitFlash], where r,g,b in 0..255 multiply albedo and hitFlash in 0..1 mixes white. */
  tint?: [number, number, number, number];
  /** Optional per-instance alpha multiplier in [0..1] (defaults to 1.0). */
  alpha?: number;
  /** Hint that this entity does not move; indexed into SceneWorld's static XZ spatial grid for O(visible) culling & raycasts. */
  static?: boolean;
  /** Optional wind/foliage sway amplitude multiplier. */
  sway?: number;
  /** Optional ground-contact tread animation flag. */
  tread?: boolean;
  /** Optional per-entity toggle for local 3D self-shadowing (defaults to true when lighting.selfShadow is enabled). */
  receiveSelfShadow?: boolean;
  /** Optional flag exempting this entity from camera-to-focus cutout translucency. */
  cutoutExempt?: boolean;
  /** Custom user metadata tag (e.g. "player", "npc", "prop"). */
  tag?: string;
  visible?: boolean;
}

export interface CameraState {
  mode: CameraMode;
  pos: Vec3;
  target: Vec3;
  /** Camera up vector (enables full horizon roll in chase/cockpit!). */
  up: Vec3;
  /** Vertical field of view in degrees (perspective modes). */
  fovDeg: number;
  /** Half-height in world units (orthographic / oblique modes). */
  orthoSize: number;
  /** Vertical slice extrusion ratio for mode === "oblique" (1.0 = 1:1 sprite-stack height, 0.5 = cabinet). */
  obliqueSkew?: number;
  /** Horizontal yaw azimuth in degrees for mode === "oblique" (default 0). */
  obliqueYawDeg?: number;
  near: number;
  far: number;
}

export interface LightingState {
  /** Sun azimuth in degrees. */
  sunAzimuthDeg: number;
  /** Sun elevation in degrees (5..85). */
  sunElevationDeg: number;
  /** Time of day 0 = bright day, 0.5 = golden sunset, 1.0 = night. */
  timeOfDay: number;
  /** Atmospheric horizon fog density (0..1). */
  fogDensity: number;
  /** Global shading style. */
  shadeStyle: ShadeStyle;
  /** Outline thickness in art-scale pixels (0 disables). */
  outlineWidth: number;
  /** Enable 3D self-shadowing on hero objects. */
  selfShadow: boolean;
  /** Optional real-time 3D point and spot lights (up to 16) illuminating voxel & SDF surfaces. */
  pointLights?: PointLightState[];
  /** Optional procedural wrapped-UV / triplanar micro-relief strength (0..1, default 0 for legacy demos). */
  microRelief?: number;
  /** Optional continuous stylization dial (0 = crisp continuous SDF, 1 = stacked sprite). */
  styleDial?: number;
  /** Optional ordered-dither light-pool quantization (retro pixel-art light pools). */
  dither?: DitherLightingState;
}

export interface TerrainState {
  enabled: boolean;
  seed: number;
  /** Water level at Y = 0; max island elevation in world units. */
  maxHeight: number;
  /** Horizontal world scale of island noise. */
  scale: number;
  /** Animated water time in seconds. */
  waveTime: number;
  /** Quantized terrace steps for stylized pixel-art relief (0 = smooth). */
  terraceSteps: number;
}

export interface RibbonPoint {
  pos: Vec3;
  age: number; // 0 (newest) .. 1 (expired)
  width: number;
}

export interface RibbonState {
  id: string;
  points: RibbonPoint[];
  color: RGB;
  alpha: number;
  emissive?: boolean;
}

export interface SplitCompareState {
  enabled: boolean;
  /** Normalized split position 0..1 across screen X. */
  splitX: number;
  leftMode: AAMode;
  rightMode: AAMode;
}

/**
 * Full serializable Scene Intermediate Representation (SceneIR).
 * Both Studio UI and Frontier AI agents read, diff, and patch this document.
 */
export interface SceneDocument {
  version: 1;
  seed: number;
  time: number;
  tick: number;
  /** High-level look-dev softswitch ("arcade-8bit" | "hd-2d" | "smooth-toy" | "retro-raw" | "miniature-daylight"). */
  style: RenderStyle;
  aaMode: AAMode;
  samples: 1 | 2 | 4 | 8;
  camera: CameraState;
  lighting: LightingState;
  terrain: TerrainState;
  splitCompare: SplitCompareState;
  debugOverlay: DebugOverlay;
  entities: EntityState[];
  ribbons: RibbonState[];
  /** Optional global traveling wind & gust field. */
  wind?: WindState;
  /** Optional atmospheric rain, drifting ground mist, and wet puddle reflections. */
  weather?: WeatherState;
  /** Optional dynamic wind/foliage pushers (characters, vehicles, rotor downwash, up to 16). */
  pushers?: WindPusher[];
  /** Optional camera-to-focus occlusion cutout capsules keeping hero characters visible behind walls/trees. */
  focusCutouts?: FocusCutoutState[];
  /** Optional GPU-instanced stacked foliage tuft fields (grass, reeds, shrubs, banners). */
  foliageFields?: FoliageFieldDef[];
  /** Optional GPU-instanced solid & FX billboards (sparks, slashes, leaves, smoke, orbs, atlas sprites). */
  billboards?: BillboardInstance[];
  /** Optional shared emissive blink timing rules. */
  blinkTable?: BlinkRule[];
  /** Optional real-time directional shadow map configuration. */
  shadows?: ShadowMapOptions;
}

export type ScenePatchOp =
  | { op: "set"; path: string; value: unknown }
  | { op: "spawn"; entity: EntityState }
  | { op: "remove"; entityId: string; cascade?: boolean }
  | { op: "updateEntity"; entityId: string; patch: Partial<Omit<EntityState, "id">> };

export interface RaycastFilter {
  /** Entity IDs to skip during raycasting (e.g. shooter's own ID). */
  ignoreIds?: Iterable<string>;
  /** Restrict hits to entities matching this tag. */
  tag?: string;
}

export interface RendererErrorEvent {
  code:
    | "webgl2-unavailable"
    | "shader-compile"
    | "program-link"
    | "fbo-incomplete"
    | "context-lost"
    | "pass-error";
  message: string;
  cause?: unknown;
}

export interface EngineTelemetry {
  fps: number;
  frameMs: number;
  /** Asynchronous GPU execution time in ms (when EXT_disjoint_timer_query_webgl2 is supported). */
  gpuMs?: number;
  canvasWidth: number;
  canvasHeight: number;
  dpr: number;
  drsScale: number;
  drawCalls: number;
  visibleEntities: number;
  totalEntities: number;
  /** Approximate resident GPU texture + FBO memory in megabytes. */
  vramMB: number;
  /** Number of VolumeAssets currently uploaded to GPU 3D textures. */
  gpuAssets: number;
  isMobile: boolean;
  backend: "webgl2" | "none";
  /** Active runtime AA quality softswitch ("eco" | "balanced" | "ultra"). */
  quality: AAQuality;
  activeSamples: number;
  tick: number;
  time: number;
}

export interface SpatialHit {
  entityId: string;
  distance: number;
  point: Vec3;
  normal: Vec3;
  voxel: Vec3;
}

declare module "./animator-core.js" {
  interface AnimatedStripGridOptions {
    /** Skip 3-pass RGB edge dilation (defaults to true when computeSdf is false). */
    skipEdgeDilation?: boolean;
    /** Run automatic bright-voxel emissive detection when no explicit emissive mask is provided (default true). */
    autoEmissive?: boolean;
  }
}
