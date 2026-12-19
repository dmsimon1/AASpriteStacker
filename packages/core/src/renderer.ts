/**
 * Mobile-first, WebGL2 6-DOF & 2.5D Anti-Aliased Sprite-Stacking Renderer.
 * Built behind a clean RenderBackend contract (WebGPU drop-in ready) with:
 *  - Compact 96-byte GPU TRS instance stream (6 attribs) + zero-stall single-upload dynamic VBO
 *  - Immutable static chunk STATIC_DRAW VBO cache (0 B/frame upload & GPU VS frustum cull)
 *  - 2-level 4x4x4 occupancy mip DDA + piecewise-linear chord bent DDA + volume atlas + 7-bit AO
 *  - Pass 0.5 directional PCF shadow map + 255 tiled point/spot lights + Dual-Kawase bloom
 *  - GPU-instanced FoliageField + solid/FX billboards + focus cutouts + GPU blink table
 *  - Depth-discontinuity + Object-ID 2D JFA SDF outlines + optional weather & world-locked dither
 *  - Adaptive DPR & Dynamic Resolution Scaling (DRS) governor + getStats() & captureDataUrl()
 */

import { buildOccupancyMips3D } from "./atlas.js";
import { computeCameraViewProj } from "./camera.js";
import { GpuBillboardPass, type BillboardRenderContext } from "./gpu-billboards.js";
import { GpuFoliagePass } from "./gpu-foliage.js";
import { GpuBloomPyramid, GpuLightTileGrid, GpuShadowMap } from "./gpu-lighting.js";
import {
  clamp,
  extractFrustumPlanes,
  mat4Identity,
  mat4Invert,
  mat4TransformPoint,
  normalizeScale3,
  sphereInFrustum,
  vec3Cross,
  vec3Norm,
  vec3Sub,
} from "./math.js";
import type { SceneWorld } from "./scene.js";
import {
  COMPOSITE_FS,
  ENTITY_OBB_VS,
  FULLSCREEN_VS,
  JFA_INIT_FS,
  JFA_STEP_FS,
  OVERDRAW_HEAT_FS,
  RIBBON_FS,
  RIBBON_VS,
  SHADOW_OBB_VS,
  STUDIO_BG_FS,
  buildEntityObbFs,
  buildShadowObbFs,
  type EntityShaderVariant,
} from "./shaders.js";
import type {
  AAMode,
  AAQuality,
  BackgroundMode,
  DitherLightingState,
  EngineTelemetry,
  EntityState,
  OverdrawReport,
  QualityTier,
  RGB,
  RenderStyle,
  RendererErrorEvent,
  Vec3,
  VolumeAsset,
} from "./types.js";
import { float32ToFloat16Array } from "./volume.js";
import { MAX_WIND_PUSHERS, packWindUniforms } from "./wind.js";

export type InstanceBatchingMode = "auto" | "aggressive" | "off";

export type WorldPassStage = "beforeEntities" | "afterEntities" | "afterRibbons";

export interface WorldPassContext {
  gl: WebGL2RenderingContext;
  width: number;
  height: number;
  viewProj: Float32Array;
  invViewProj: Float32Array;
  world: SceneWorld;
  time: number;
  dt: number;
}

export interface WorldPass {
  id: string;
  stage: WorldPassStage;
  enabled?: boolean;
  render(ctx: WorldPassContext): void;
  onContextRestored?(gl: WebGL2RenderingContext): void;
  dispose?(gl: WebGL2RenderingContext): void;
}

export interface PostPassContext {
  gl: WebGL2RenderingContext;
  width: number;
  height: number;
  colorTex: WebGLTexture;
  auxTex: WebGLTexture;
  depthTex: WebGLTexture;
  time: number;
  dt: number;
  quadVao: WebGLVertexArrayObject;
  drawFullscreenQuad: () => void;
  viewProj: Float32Array;
  invViewProj: Float32Array;
  view: Float32Array;
  proj: Float32Array;
  world: SceneWorld;
  sunDir: Vec3;
  sceneColorTex: WebGLTexture | null;
}

export interface PostPass {
  id: string;
  enabled?: boolean;
  render(ctx: PostPassContext): void;
  onContextRestored?(gl: WebGL2RenderingContext): void;
  dispose?(gl: WebGL2RenderingContext): void;
}

export interface RendererOptions {
  quality?: QualityTier;
  /** Canvas background mode ("terrain" | "studio" | "solid" | "transparent"). Use "transparent" to overlay existing 2D games. */
  background?: BackgroundMode;
  /** Solid background RGB [0..255] used when background === "solid". */
  backgroundColor?: RGB;
  /**
   * Optional procedural terrain fragment shader (import `{ TERRAIN_FS } from "@aastack/core/terrain"`).
   * Keeping terrain opt-in lets 2D/isometric/studio apps tree-shake the ocean & island raymarcher out of their bundle.
   */
  terrainShader?: string;
  /**
   * WebGL2 hardware instancing strategy for entities sharing the same VolumeAsset:
   *  - `"auto"` (default): batches contiguous same-asset runs while preserving strict back-to-front painter's order.
   *  - `"aggressive"`: groups all visible instances by asset ID (1 draw call per unique asset), sorted back-to-front per asset.
   *  - `"off"`: 1 entity per draw call (useful for A/B profiling).
   */
  instanceBatching?: InstanceBatchingMode;
  adaptiveDpr?: boolean;
  maxDpr?: number;
  preserveDrawingBuffer?: boolean;
  /** WebGL2 GPU power hint (defaults to "default" so laptops stay cool; use "low-power" for embedded widgets). */
  powerPreference?: "default" | "low-power" | "high-performance";
}

interface CompiledProg {
  program: WebGLProgram;
  u: Record<string, WebGLUniformLocation | null>;
}

interface PendingProg {
  program: WebGLProgram;
  vs: WebGLShader;
  fs: WebGLShader;
  onLinked?: (gl: WebGL2RenderingContext, prog: CompiledProg) => void;
}

interface ProgSlot {
  pending: PendingProg | null;
  compiled: CompiledProg | null;
}

function createProgSlot(): ProgSlot {
  return { pending: null, compiled: null };
}

const VARIANT_KEYS: readonly EntityShaderVariant[] = ["voxel", "voxelBent", "sdf"];

export interface BatchShaderClass {
  variant: 0 | 1 | 2;
  splitSdfSide: 0 | 1 | 2;
  shadowVariant: 0 | 1 | 2;
}

/** Returns true when an entity uses tread cutting, wind sway, or manual bend deformation. */
export function entityNeedsBent(ent: EntityState): boolean {
  return (
    Boolean(ent.tread) ||
    (ent.sway !== undefined && Math.abs(ent.sway) > 1e-4) ||
    (ent.bend !== undefined && (Math.abs(ent.bend[0]) > 1e-4 || Math.abs(ent.bend[1]) > 1e-4))
  );
}

/**
 * Classify a batch into its minimal specialized entity and shadow shader variants:
 *  - `0` = `"voxel"` (unbent occ-mip DDA, zero SDF/bend code)
 *  - `1` = `"voxelBent"` (piecewise-linear chord DDA for swaying/bent entities)
 *  - `2` = `"sdf"` (continuous smooth-SDF raymarcher)
 * When `splitCompare` pairs `"smooth-sdf"` on one side with `"voxel-dda"`/`"legacy"` on the other,
 * `splitSdfSide` is `1` (SDF left) or `2` (SDF right) so the renderer issues two scissored draws.
 */
export function classifyEntityBatch(
  mA: number,
  mB: number,
  styleDialHigh: boolean,
  hasBent: boolean,
): BatchShaderClass {
  const nonSdfVariant: 0 | 1 = hasBent ? 1 : 0;
  if (styleDialHigh) {
    return { variant: nonSdfVariant, splitSdfSide: 0, shadowVariant: nonSdfVariant };
  }
  if (mA === 2 && mB === 2) {
    return { variant: 2, splitSdfSide: 0, shadowVariant: 2 };
  }
  if (mA !== 2 && mB !== 2) {
    return { variant: nonSdfVariant, splitSdfSide: 0, shadowVariant: nonSdfVariant };
  }
  return { variant: nonSdfVariant, splitSdfSide: mA === 2 ? 1 : 2, shadowVariant: 2 };
}

interface GpuAssetTex {
  hash: string;
  w: number;
  l: number;
  h: number;
  albedo: WebGLTexture;
  sdf: WebGLTexture | null;
  sdfIsFloat: boolean;
  norm: WebGLTexture | null;
  emis: WebGLTexture;
  emisHasMat: boolean;
  uv: WebGLTexture | null;
  hasOccMips: boolean;
  hasEmissiveVoxels: boolean;
  bytes: number;
}

interface VisibleSlot {
  ent: EntityState;
  asset: VolumeAsset;
  dist: number;
  sortKey: number;
  entityIndex: number;
  variant: 0 | 1 | 2;
  splitSdfSide: 0 | 1 | 2;
  shadowVariant: 0 | 1 | 2;
}

interface DynamicBatch {
  start: number;
  count: number;
  asset: VolumeAsset;
  needSdf: boolean;
  needNorm: boolean;
  variant: 0 | 1 | 2;
  splitSdfSide: 0 | 1 | 2;
  shadowVariant: 0 | 1 | 2;
}

interface StaticChunkBatch {
  start: number;
  count: number;
  cx: number;
  cy: number;
  cz: number;
  boundR: number;
  sortKey: number;
  asset: VolumeAsset;
  backingKey: string;
  needSdf: boolean;
  needNorm: boolean;
  hasOutlined: boolean;
  hasEmissiveBoost: boolean;
  variant: 0 | 1 | 2;
  splitSdfSide: 0 | 1 | 2;
  shadowVariant: 0 | 1 | 2;
}

interface BoundAssetState {
  gpuTex: GpuAssetTex | null;
  hadSdf: boolean;
  hadNorm: boolean;
  boundUniformProg: CompiledProg | null;
  boundUniformAssetId: string | null;
  boundUniformAssetHash: string | null;
}

function aaModeToInt(m: AAMode): number {
  if (m === "legacy") return 0;
  if (m === "smooth-sdf") return 2;
  if (m === "bandlimited") return 3;
  return 1; // voxel-dda
}

function styleToInt(s: RenderStyle): number {
  if (s === "hd-2d") return 1;
  if (s === "smooth-toy") return 2;
  if (s === "retro-raw") return 3;
  if (s === "miniature-daylight") return 4;
  return 0; // arcade-8bit
}

function ditherModeToInt(d?: DitherLightingState): number {
  if (!d || d.mode === "none") return 0;
  if (d.mode === "bayer2") return 1;
  if (d.mode === "bayer4") return 2;
  return 3; // noise
}

function entityMaxScale(scale: number | Vec3): number {
  if (typeof scale === "number") return Math.abs(scale);
  return Math.max(Math.abs(scale[0]), Math.abs(scale[1]), Math.abs(scale[2]));
}

function packTint21(tint?: [number, number, number, number]): number {
  if (!tint) return 2097151; // 127 | (127 << 7) | (127 << 14) -> exact white (1, 1, 1)
  const r7 = Math.round((clamp(tint[0], 0, 255) * 127) / 255);
  const g7 = Math.round((clamp(tint[1], 0, 255) * 127) / 255);
  const b7 = Math.round((clamp(tint[2], 0, 255) * 127) / 255);
  return r7 | (g7 << 7) | (b7 << 14);
}

function entityObjIdNorm(entityIndex: number): number {
  return (((entityIndex + 1) % 250) + 1) / 255.0;
}

function defaultEntityPhase(x: number, z: number): number {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return (s - Math.floor(s)) * Math.PI * 2;
}

function defaultAAModeForStyle(s: RenderStyle, fallback: AAMode): AAMode {
  if (s === "retro-raw") return "legacy";
  if (s === "smooth-toy") return "smooth-sdf";
  return fallback;
}

function shadeStyleToInt(s: string): number {
  if (s === "pbr-lite") return 1;
  if (s === "unlit") return 2;
  return 0;
}

function debugOverlayToInt(d: string): number {
  if (d === "normals") return 1;
  if (d === "depth") return 2;
  if (d === "object-id") return 3;
  return 0;
}

function scanEmissiveBytes(emisU8: Uint8Array): boolean {
  for (let i = 0; i < emisU8.length; i++) {
    if (emisU8[i] > 8) return true;
  }
  return false;
}

function mat3ToQuat(
  m00: number, m01: number, m02: number,
  m10: number, m11: number, m12: number,
  m20: number, m21: number, m22: number,
  out: Float32Array,
): void {
  const tr = m00 + m11 + m22;
  let qx: number;
  let qy: number;
  let qz: number;
  let qw: number;
  if (tr > 0) {
    const s = Math.sqrt(tr + 1.0) * 2.0;
    qx = (m21 - m12) / s;
    qy = (m02 - m20) / s;
    qz = (m10 - m01) / s;
    qw = 0.25 * s;
  } else if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1.0 + m00 - m11 - m22) * 2.0;
    qx = 0.25 * s;
    qy = (m01 + m10) / s;
    qz = (m02 + m20) / s;
    qw = (m21 - m12) / s;
  } else if (m11 > m22) {
    const s = Math.sqrt(1.0 + m11 - m00 - m22) * 2.0;
    qx = (m01 + m10) / s;
    qy = 0.25 * s;
    qz = (m12 + m21) / s;
    qw = (m02 - m20) / s;
  } else {
    const s = Math.sqrt(1.0 + m22 - m00 - m11) * 2.0;
    qx = (m02 + m20) / s;
    qy = (m12 + m21) / s;
    qz = 0.25 * s;
    qw = (m10 - m01) / s;
  }
  const inv = 1 / (Math.hypot(qx, qy, qz, qw) || 1);
  out[0] = qx * inv;
  out[1] = qy * inv;
  out[2] = qz * inv;
  out[3] = qw * inv;
}

const UNIT_CUBE_VERTS = new Float32Array([
  0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0,
  0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1,
]);
const UNIT_CUBE_INDICES = new Uint16Array([
  0, 2, 1, 0, 3, 2, // -Z
  4, 5, 6, 4, 6, 7, // +Z
  0, 4, 7, 0, 7, 3, // -X
  1, 2, 6, 1, 6, 5, // +X
  0, 1, 5, 0, 5, 4, // -Y
  3, 7, 6, 3, 6, 2, // +Y
]);

// Compact 24-float (96-byte, 6-attrib loc 1..6) GPU TRS instance record:
//   loc 1: aPosScaleX   (worldX, worldY, worldZ, scaleX)
//   loc 2: aRotQuat     (qx, qy, qz, qw)
//   loc 3: aScaleYZMeta (scaleY, scaleZ, objIdNorm, emisBoost)
//   loc 4: aFlags       (packedBits, packedTint21, hitFlash, alphaMul)
//   loc 5: aSliceSway   (sliceMin, sliceMax, signedSwayAmp, manualBendX)
//   loc 6: aExtra       (normSmooth, entSamples, phase, manualBendY)
const INSTANCE_FLOATS = 24;
const INSTANCE_STRIDE = INSTANCE_FLOATS * 4;
const STATIC_CHUNK_SIZE = 32;
const DEFAULT_TREAD_CUT_HEIGHT = 0.35;
const DRS_STEPS = [1.0, 0.88, 0.78, 0.68] as const;
const FRUSTUM_EDGES = [
  0, 1, 2, 3, 4, 5, 6, 7,
  0, 2, 1, 3, 4, 6, 5, 7,
  0, 4, 1, 5, 2, 6, 3, 7,
] as const;
const IDENTITY_MAT4 = new Float32Array([
  1, 0, 0, 0,
  0, 1, 0, 0,
  0, 0, 1, 0,
  0, 0, 0, 1,
]);

export class AASpriteRenderer {
  public readonly canvas: HTMLCanvasElement;
  public readonly isMobile: boolean;
  private gl: WebGL2RenderingContext | null = null;
  private ready = false;
  private quality: QualityTier;
  private aaQuality: AAQuality;
  private background: BackgroundMode;
  private backgroundColor: RGB;
  private terrainShaderSrc: string | null;
  private instanceBatching: InstanceBatchingMode;
  private jfaScale = 0.5;
  private adaptiveDpr: boolean;
  private maxDpr: number;
  private drsScale = 1.0;
  private drsStepIdx = 0;
  private drsHighFrames = 0;
  private drsLowFrames = 0;

  private worldPasses: WorldPass[] = [];
  private postPasses: PostPass[] = [];
  private contextListeners: Array<(ev: "lost" | "restored") => void> = [];
  private errorListeners: Array<(err: RendererErrorEvent) => void> = [];
  private fboBytes = 0;
  private assetBytes = 0;

  private parallelCompileExt: { COMPLETION_STATUS_KHR: number } | null = null;
  private entitySlots: Record<EntityShaderVariant, ProgSlot> = {
    voxel: createProgSlot(),
    voxelBent: createProgSlot(),
    sdf: createProgSlot(),
  };
  private shadowSlots: Record<EntityShaderVariant, ProgSlot> = {
    voxel: createProgSlot(),
    voxelBent: createProgSlot(),
    sdf: createProgSlot(),
  };
  private studioBgSlot: ProgSlot = createProgSlot();
  private terrainSlot: ProgSlot = createProgSlot();
  private overdrawHeatSlot: ProgSlot = createProgSlot();
  private ribbonSlot: ProgSlot = createProgSlot();
  private jfaInitSlot: ProgSlot = createProgSlot();
  private jfaStepSlot: ProgSlot = createProgSlot();
  private compSlot: ProgSlot = createProgSlot();
  private frustumStateBuf: [number, number, number] = [-1, -1, -1];
  private floatColorExt = false;
  private dummySdfTex: WebGLTexture | null = null;
  private dummyNormTex: WebGLTexture | null = null;
  private dummyUvTex: WebGLTexture | null = null;
  private dummyBlackTex: WebGLTexture | null = null;

  private emptyVao: WebGLVertexArrayObject | null = null;
  private cubeVao: WebGLVertexArrayObject | null = null;
  private cubeVbo: WebGLBuffer | null = null;
  private cubeEbo: WebGLBuffer | null = null;
  private instanceVbo: WebGLBuffer | null = null;
  private instanceCapacity = 256;
  private instanceBuf = new Float32Array(256 * INSTANCE_FLOATS);
  private staticVbo: WebGLBuffer | null = null;
  private staticVboBytes = 0;
  private staticPackBuf = new Float32Array(0);
  private staticBatches: StaticChunkBatch[] = [];
  private visibleStaticBatches: StaticChunkBatch[] = [];
  private staticTranslucentIndices: number[] = [];
  private staticCacheRevision = -1;
  private staticCacheEntitiesRef: EntityState[] | null = null;
  private staticCacheEntitiesLen = -1;
  private staticCacheStateKey = -1;

  private ribbonVao: WebGLVertexArrayObject | null = null;
  private ribbonVbo: WebGLBuffer | null = null;
  private ribbonBuf = new Float32Array(2048 * 5);

  // Core GPU subsystem passes (zero-dep WebGL2 ES 3.00)
  private shadowMap = new GpuShadowMap();
  private lightGrid = new GpuLightTileGrid();
  private bloomPyramid = new GpuBloomPyramid();
  private foliagePass = new GpuFoliagePass();
  private billboardPass = new GpuBillboardPass();

  // Reusable per-frame scratch buffers (zero heap allocations inside render loop!)
  private viewMat = mat4Identity(new Float32Array(16));
  private projMat = mat4Identity(new Float32Array(16));
  private viewProjMat = new Float32Array(16);
  private invViewProjMat = new Float32Array(16);
  private invLightViewProjMat = new Float32Array(16);
  private tmpParentMat = new Float32Array(16);
  private tmpScale3: Vec3 = [1, 1, 1];
  private tmpQuat4 = new Float32Array(4);
  private frustumPlanes = new Float32Array(24);
  private lightFrustumPlanes = new Float32Array(24);
  private frustumCorners = new Float32Array(24);
  private queryIndices = new Uint32Array(1024);
  private sunDirBuf = new Float32Array(3);
  private postSunDirTuple: Vec3 = [0, 1, 0];
  private camRightTuple: Vec3 = [1, 0, 0];
  private camUpTuple: Vec3 = [0, 1, 0];
  private camFwdTuple: Vec3 = [0, 0, -1];
  private visiblePool: VisibleSlot[] = [];
  private visibleActive: VisibleSlot[] = [];
  private dynamicBatchPool: DynamicBatch[] = [];
  private dynamicBatchCount = 0;
  private activePostPassesBuf: PostPass[] = [];
  private postPassCtx: PostPassContext | null = null;
  private drawFullscreenQuadBound: () => void;
  private boundAssetState: BoundAssetState = {
    gpuTex: null,
    hadSdf: false,
    hadNorm: false,
    boundUniformProg: null,
    boundUniformAssetId: null,
    boundUniformAssetHash: null,
  };

  // Wind, Focus Cutout, and Blink Table uniform scratch buffers
  private windDirStrTime = new Float32Array(4);
  private windGustParams = new Float32Array(4);
  private windPushersPos = new Float32Array(MAX_WIND_PUSHERS * 4);
  private windPushersMeta = new Float32Array(MAX_WIND_PUSHERS * 4);
  private focusScreenBuf = new Float32Array(8 * 4);
  private focusParamsBuf = new Float32Array(8 * 4);
  private blinkTableBuf = new Float32Array(16 * 4);
  private focusCountActive = 0;
  private blinkCountActive = 0;
  private windPusherCountActive = 0;

  private cachedCssW = 0;
  private cachedCssH = 0;
  private resizeObserver: ResizeObserver | null = null;

  private preserveDrawingBufferOpt = true;
  private powerPreferenceOpt: "default" | "low-power" | "high-performance" = "default";
  private onContextLostBound: ((e: Event) => void) | null = null;
  private onContextRestoredBound: (() => void) | null = null;

  private assetCache = new Map<string, GpuAssetTex>();
  private fbo = {
    w: 0, h: 0,
    jfaW: 0, jfaH: 0,
    scene: null as WebGLFramebuffer | null,
    color: null as WebGLTexture | null,
    aux: null as WebGLTexture | null,
    depth: null as WebGLTexture | null,
    jfaA: null as WebGLFramebuffer | null,
    jfaB: null as WebGLFramebuffer | null,
    seedA: null as WebGLTexture | null,
    seedB: null as WebGLTexture | null,
    overdrawFbo: null as WebGLFramebuffer | null,
    overdrawTex: null as WebGLTexture | null,
    postFboA: null as WebGLFramebuffer | null,
    postTexA: null as WebGLTexture | null,
    postFboB: null as WebGLFramebuffer | null,
    postTexB: null as WebGLTexture | null,
  };

  private timerExt: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null = null;
  private activeTimerQueries: WebGLQuery[] = [];
  private rollingMs = 2.0;
  private rollingGpuMs: number | undefined = undefined;
  private rollingCadenceMs = 16.67;
  private lastRenderStart = 0;
  private lastDrawCalls = 0;
  private lastVisible = 0;
  private lastTotal = 0;
  private lastDpr = 1;
  private lastSamples = 4;
  private lastTick = 0;
  private lastTime = 0;
  private shadowBuf = new Float32Array(28 * 4);
  private pointLightPosBuf = new Float32Array(16 * 4);
  private pointLightColBuf = new Float32Array(16 * 4);
  private pointLightDirBuf = new Float32Array(16 * 4);

  constructor(canvas: HTMLCanvasElement, opts: RendererOptions = {}) {
    this.canvas = canvas;
    this.quality = opts.quality ?? "auto";
    this.background = opts.background ?? "terrain";
    this.backgroundColor = opts.backgroundColor ?? [12, 18, 32];
    this.terrainShaderSrc = opts.terrainShader ?? null;
    this.instanceBatching = opts.instanceBatching ?? "auto";
    this.adaptiveDpr = opts.adaptiveDpr ?? true;
    const coarse = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;
    const narrow = typeof window !== "undefined" && Math.min(window.innerWidth, window.innerHeight) < 760;
    this.isMobile = this.quality === "mobile" || (this.quality === "auto" && Boolean(coarse || narrow));
    this.aaQuality =
      this.quality === "ultra"
        ? "ultra"
        : this.quality === "eco" || this.quality === "mobile"
          ? "eco"
          : "balanced";
    this.jfaScale = this.aaQuality === "ultra" ? 1.0 : 0.5;
    const defaultDpr =
      this.aaQuality === "ultra"
        ? 2.0
        : this.aaQuality === "eco"
          ? this.isMobile ? 1.15 : 1.25
          : this.isMobile ? 1.35 : 1.5;
    this.maxDpr = opts.maxDpr ?? defaultDpr;
    this.preserveDrawingBufferOpt = opts.preserveDrawingBuffer ?? true;
    this.powerPreferenceOpt = opts.powerPreference ?? "default";
    this.drawFullscreenQuadBound = () => {
      if (!this.gl) return;
      this.gl.bindVertexArray(this.emptyVao);
      this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
    };
    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        const w = entry.contentRect.width;
        const h = entry.contentRect.height;
        if (w > 0 && h > 0) {
          this.cachedCssW = w;
          this.cachedCssH = h;
        }
      });
      this.resizeObserver.observe(this.canvas);
    }
    this.onContextLostBound = (e: Event) => {
      e.preventDefault();
      this.ready = false;
      this.activeTimerQueries.length = 0;
      this.emitError({ code: "context-lost", message: "WebGL2 context lost." });
      for (const fn of this.contextListeners) fn("lost");
    };
    this.onContextRestoredBound = () => {
      this.assetCache.clear();
      this.assetBytes = 0;
      this.fboBytes = 0;
      this.staticVbo = null;
      this.staticVboBytes = 0;
      this.invalidateStaticCache();
      this.activeTimerQueries.length = 0;
      this.fbo.w = 0;
      this.fbo.h = 0;
      this.fbo.jfaW = 0;
      this.fbo.jfaH = 0;
      this.fbo.scene = null;
      this.fbo.color = null;
      this.fbo.aux = null;
      this.fbo.depth = null;
      this.fbo.jfaA = null;
      this.fbo.jfaB = null;
      this.fbo.seedA = null;
      this.fbo.seedB = null;
      this.fbo.overdrawFbo = null;
      this.fbo.overdrawTex = null;
      this.fbo.postFboA = null;
      this.fbo.postTexA = null;
      this.fbo.postFboB = null;
      this.fbo.postTexB = null;
      this.dummySdfTex = null;
      this.dummyNormTex = null;
      this.dummyUvTex = null;
      this.dummyBlackTex = null;
      this.parallelCompileExt = null;
      for (const slot of this.getAllProgSlots()) {
        slot.pending = null;
        slot.compiled = null;
      }
      this.initGL(this.preserveDrawingBufferOpt, this.powerPreferenceOpt);
      if (this.ready && this.gl) {
        this.shadowMap.onContextRestored(this.gl);
        this.lightGrid.onContextRestored(this.gl);
        this.bloomPyramid.onContextRestored(this.gl);
        this.foliagePass.onContextRestored(this.gl);
        this.billboardPass.onContextRestored(this.gl);
        for (const p of this.worldPasses) p.onContextRestored?.(this.gl);
        for (const p of this.postPasses) p.onContextRestored?.(this.gl);
        for (const fn of this.contextListeners) fn("restored");
      }
    };
    this.canvas.addEventListener("webglcontextlost", this.onContextLostBound);
    this.canvas.addEventListener("webglcontextrestored", this.onContextRestoredBound);
    this.initGL(this.preserveDrawingBufferOpt, this.powerPreferenceOpt);
  }

  /** Set or clear the optional 2D sprite atlas texture for `shape: "atlas"` billboards. */
  setBillboardAtlas(tex: WebGLTexture | null): void {
    this.billboardPass.setSpriteAtlas(tex);
  }

  /** Evict cached GPU VAO/VBO buffers for a removed foliage field. */
  evictFoliageField(fieldId: string): boolean {
    if (!this.gl) return false;
    return this.foliagePass.evictField(this.gl, fieldId);
  }

  private invalidateStaticCache(): void {
    this.staticCacheRevision = -1;
    this.staticCacheEntitiesRef = null;
    this.staticCacheEntitiesLen = -1;
    this.staticCacheStateKey = -1;
    this.staticBatches.length = 0;
    this.staticTranslucentIndices.length = 0;
  }

  /** Release all GPU textures, FBOs, buffers, VAOs, programs, and event listeners cleanly. */
  dispose(): void {
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    if (this.onContextLostBound) {
      this.canvas.removeEventListener("webglcontextlost", this.onContextLostBound);
      this.onContextLostBound = null;
    }
    if (this.onContextRestoredBound) {
      this.canvas.removeEventListener("webglcontextrestored", this.onContextRestoredBound);
      this.onContextRestoredBound = null;
    }
    const gl = this.gl;
    if (gl) {
      this.shadowMap.dispose(gl);
      this.lightGrid.dispose(gl);
      this.bloomPyramid.dispose(gl);
      this.foliagePass.dispose(gl);
      this.billboardPass.dispose(gl);
      for (const p of this.worldPasses) p.dispose?.(gl);
      for (const p of this.postPasses) p.dispose?.(gl);
      for (const q of this.activeTimerQueries) gl.deleteQuery(q);
      this.activeTimerQueries.length = 0;
      const f = this.fbo;
      for (const tex of [f.color, f.aux, f.depth, f.seedA, f.seedB, f.overdrawTex, f.postTexA, f.postTexB]) {
        if (tex) gl.deleteTexture(tex);
      }
      for (const fb of [f.scene, f.jfaA, f.jfaB, f.overdrawFbo, f.postFboA, f.postFboB]) {
        if (fb) gl.deleteFramebuffer(fb);
      }
      f.w = f.h = f.jfaW = f.jfaH = 0;
      f.color = f.aux = f.depth = f.seedA = f.seedB = f.overdrawTex = f.postTexA = f.postTexB = null;
      f.scene = f.jfaA = f.jfaB = f.overdrawFbo = f.postFboA = f.postFboB = null;
      this.fboBytes = 0;
      for (const entry of this.assetCache.values()) {
        gl.deleteTexture(entry.albedo);
        if (entry.sdf) gl.deleteTexture(entry.sdf);
        if (entry.norm) gl.deleteTexture(entry.norm);
        gl.deleteTexture(entry.emis);
        if (entry.uv) gl.deleteTexture(entry.uv);
      }
      this.assetCache.clear();
      this.assetBytes = 0;
      for (const tex of [this.dummySdfTex, this.dummyNormTex, this.dummyUvTex, this.dummyBlackTex]) {
        if (tex) gl.deleteTexture(tex);
      }
      this.dummySdfTex = this.dummyNormTex = this.dummyUvTex = this.dummyBlackTex = null;
      for (const vao of [this.emptyVao, this.cubeVao, this.ribbonVao]) if (vao) gl.deleteVertexArray(vao);
      for (const buf of [this.cubeVbo, this.cubeEbo, this.instanceVbo, this.staticVbo, this.ribbonVbo]) {
        if (buf) gl.deleteBuffer(buf);
      }
      this.emptyVao = this.cubeVao = this.ribbonVao = null;
      this.cubeVbo = this.cubeEbo = this.instanceVbo = this.staticVbo = this.ribbonVbo = null;
      this.staticVboBytes = 0;
      this.invalidateStaticCache();
      for (const slot of this.getAllProgSlots()) {
        this.disposeSlot(gl, slot);
      }
      this.parallelCompileExt = null;
    }
    this.ready = false;
    this.gl = null;
  }

  /** Free GPU 3D textures for a single asset without disposing the renderer (useful when streaming levels). */
  evictAsset(assetId: string): boolean {
    const entry = this.assetCache.get(assetId);
    if (!entry) return false;
    const gl = this.gl;
    if (gl) {
      gl.deleteTexture(entry.albedo);
      if (entry.sdf) gl.deleteTexture(entry.sdf);
      if (entry.norm) gl.deleteTexture(entry.norm);
      gl.deleteTexture(entry.emis);
      if (entry.uv) gl.deleteTexture(entry.uv);
    }
    this.assetBytes = Math.max(0, this.assetBytes - entry.bytes);
    this.assetCache.delete(assetId);
    this.invalidateStaticCache();
    return true;
  }

  /**
   * Bind a SceneWorld so unregistering assets on the world automatically releases their GPU 3D textures.
   * Returns an unsubscribe function.
   */
  bindWorld(world: SceneWorld): () => void {
    return world.onAssetRemove((assetId) => {
      this.evictAsset(assetId);
    });
  }

  /**
   * Eagerly upload GPU 3D textures for a batch of VolumeAssets during loading screens
   * to prevent first-frame upload hitches (pairs cleanly with `releaseCpuVolume()`).
   */
  prewarmAssets(assets: Iterable<VolumeAsset>): void {
    if (!this.ready || !this.gl) return;
    let anyExactSdf = false;
    for (const asset of assets) {
      if (asset.hasExactSdf) anyExactSdf = true;
      if (asset.atlasId) continue;
      const voxels = asset.w * asset.l * asset.h;
      const needSdf = Boolean(asset.hasExactSdf && asset.sdfF32.length >= voxels) ||
        asset.sdfU8.length >= voxels;
      const needNorm = asset.normAo.length >= voxels * 4;
      this.ensureAssetGPU(asset, needSdf, needNorm, asset.provenance?.source === "volume-atlas");
    }
    if (anyExactSdf) {
      this.beginEntityVariantLink(this.gl, "sdf");
    }
  }

  /**
   * Upload a dirty sub-box [min..max] (inclusive voxel coordinates) of an already-resident VolumeAsset
   * via WebGL2 `texSubImage3D` without reallocating or re-uploading the entire 3D texture.
   */
  updateAssetSubRegion(asset: VolumeAsset, min: Vec3, max: Vec3): boolean {
    const gl = this.gl;
    const entry = this.assetCache.get(asset.id);
    if (!gl || !this.ready || !entry || entry.w !== asset.w || entry.l !== asset.l || entry.h !== asset.h) {
      return false;
    }
    const x0 = clamp(Math.floor(min[0]), 0, asset.w - 1);
    const y0 = clamp(Math.floor(min[1]), 0, asset.l - 1);
    const z0 = clamp(Math.floor(min[2]), 0, asset.h - 1);
    const x1 = clamp(Math.floor(max[0]), x0, asset.w - 1);
    const y1 = clamp(Math.floor(max[1]), y0, asset.l - 1);
    const z1 = clamp(Math.floor(max[2]), z0, asset.h - 1);
    const subW = x1 - x0 + 1;
    const subL = y1 - y0 + 1;
    const subH = z1 - z0 + 1;

    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, asset.w);
    gl.pixelStorei(gl.UNPACK_IMAGE_HEIGHT, asset.l);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x0);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y0);
    gl.pixelStorei(gl.UNPACK_SKIP_IMAGES, z0);

    gl.bindTexture(gl.TEXTURE_3D, entry.albedo);
    gl.texSubImage3D(gl.TEXTURE_3D, 0, x0, y0, z0, subW, subL, subH, gl.RGBA, gl.UNSIGNED_BYTE, asset.rgba);

    if (entry.norm && asset.normAo.length >= asset.w * asset.l * asset.h * 4) {
      gl.bindTexture(gl.TEXTURE_3D, entry.norm);
      gl.texSubImage3D(gl.TEXTURE_3D, 0, x0, y0, z0, subW, subL, subH, gl.RGBA, gl.UNSIGNED_BYTE, asset.normAo);
    }
    if (entry.sdf) {
      const voxels = asset.w * asset.l * asset.h;
      if (entry.sdfIsFloat && asset.sdfF32.length >= voxels) {
        gl.bindTexture(gl.TEXTURE_3D, entry.sdf);
        const f16 = float32ToFloat16Array(asset.sdfF32);
        gl.texSubImage3D(gl.TEXTURE_3D, 0, x0, y0, z0, subW, subL, subH, gl.RED, gl.HALF_FLOAT, f16);
      } else if (!entry.sdfIsFloat && asset.sdfU8.length >= voxels) {
        gl.bindTexture(gl.TEXTURE_3D, entry.sdf);
        gl.texSubImage3D(gl.TEXTURE_3D, 0, x0, y0, z0, subW, subL, subH, gl.RED, gl.UNSIGNED_BYTE, asset.sdfU8);
      }
    }
    if (entry.emisHasMat && asset.materialU8) {
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
      gl.pixelStorei(gl.UNPACK_IMAGE_HEIGHT, 0);
      gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
      gl.pixelStorei(gl.UNPACK_SKIP_IMAGES, 0);
      const rg = new Uint8Array(subW * subL * subH * 2);
      const area = asset.w * asset.l;
      let dst = 0;
      for (let z = z0; z <= z1; z++) {
        for (let y = y0; y <= y1; y++) {
          const rowBase = z * area + y * asset.w + x0;
          for (let x = 0; x < subW; x++) {
            rg[dst++] = asset.emisU8[rowBase + x];
            rg[dst++] = asset.materialU8[rowBase + x];
          }
        }
      }
      gl.bindTexture(gl.TEXTURE_3D, entry.emis);
      gl.texSubImage3D(gl.TEXTURE_3D, 0, x0, y0, z0, subW, subL, subH, gl.RG, gl.UNSIGNED_BYTE, rg);
    } else {
      gl.bindTexture(gl.TEXTURE_3D, entry.emis);
      gl.texSubImage3D(gl.TEXTURE_3D, 0, x0, y0, z0, subW, subL, subH, gl.RED, gl.UNSIGNED_BYTE, asset.emisU8);
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
      gl.pixelStorei(gl.UNPACK_IMAGE_HEIGHT, 0);
      gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
      gl.pixelStorei(gl.UNPACK_SKIP_IMAGES, 0);
    }

    // Keep hierarchical occupancy mip levels 1 & 2 synchronized after voxel edits
    if (entry.hasOccMips && asset.rgba.length >= asset.w * asset.l * asset.h * 4) {
      const mips = buildOccupancyMips3D(asset.rgba, asset.w, asset.l, asset.h);
      gl.bindTexture(gl.TEXTURE_3D, entry.albedo);
      gl.texSubImage3D(
        gl.TEXTURE_3D, 1, 0, 0, 0,
        mips.mip1Dims[0], mips.mip1Dims[1], mips.mip1Dims[2],
        gl.RGBA, gl.UNSIGNED_BYTE, mips.mip1,
      );
      gl.texSubImage3D(
        gl.TEXTURE_3D, 2, 0, 0, 0,
        mips.mip2Dims[0], mips.mip2Dims[1], mips.mip2Dims[2],
        gl.RGBA, gl.UNSIGNED_BYTE, mips.mip2,
      );
    }
    entry.hasEmissiveVoxels = scanEmissiveBytes(asset.emisU8);
    entry.hash = asset.hash;
    return true;
  }

  /** Register a custom WebGL2 world-space pass (particles, water planes, selection decals, debug meshes). */
  registerWorldPass(pass: WorldPass): () => void {
    const idx = this.worldPasses.findIndex((p) => p.id === pass.id);
    if (idx >= 0) this.worldPasses[idx] = pass;
    else this.worldPasses.push(pass);
    return () => {
      this.unregisterWorldPass(pass.id);
    };
  }

  unregisterWorldPass(id: string): boolean {
    const idx = this.worldPasses.findIndex((p) => p.id === id);
    if (idx < 0) return false;
    const [removed] = this.worldPasses.splice(idx, 1);
    if (this.gl) removed.dispose?.(this.gl);
    return true;
  }

  /** Register a custom fullscreen post-processing pass with access to color, aux, and DEPTH_COMPONENT24 textures. */
  registerPostPass(pass: PostPass): () => void {
    const idx = this.postPasses.findIndex((p) => p.id === pass.id);
    if (idx >= 0) this.postPasses[idx] = pass;
    else this.postPasses.push(pass);
    return () => {
      this.unregisterPostPass(pass.id);
    };
  }

  unregisterPostPass(id: string): boolean {
    const idx = this.postPasses.findIndex((p) => p.id === id);
    if (idx < 0) return false;
    const [removed] = this.postPasses.splice(idx, 1);
    if (this.gl) removed.dispose?.(this.gl);
    return true;
  }

  /** Subscribe to WebGL2 context loss & restoration lifecycle events. */
  onContextEvent(listener: (event: "lost" | "restored") => void): () => void {
    this.contextListeners.push(listener);
    return () => {
      const i = this.contextListeners.indexOf(listener);
      if (i >= 0) this.contextListeners.splice(i, 1);
    };
  }

  /** Subscribe to structured renderer errors (missing WebGL2, shader/FBO failures, custom pass faults). */
  onError(listener: (err: RendererErrorEvent) => void): () => void {
    this.errorListeners.push(listener);
    return () => {
      const i = this.errorListeners.indexOf(listener);
      if (i >= 0) this.errorListeners.splice(i, 1);
    };
  }

  private emitError(err: RendererErrorEvent): void {
    for (const fn of this.errorListeners) {
      try {
        fn(err);
      } catch {
        // Never allow error handler exceptions to interrupt renderer teardown/recovery
      }
    }
  }

  /** Live runtime AA quality softswitch for developers and end-users ("eco" | "balanced" | "ultra"). */
  setQuality(preset: AAQuality, world?: SceneWorld): void {
    this.aaQuality = preset;
    this.drsStepIdx = 0;
    this.drsScale = DRS_STEPS[0];
    this.drsHighFrames = 0;
    this.drsLowFrames = 0;
    if (preset === "ultra") {
      this.maxDpr = 2.0;
      this.jfaScale = 1.0;
      if (world) world.doc.samples = 8;
    } else if (preset === "eco") {
      this.maxDpr = this.isMobile ? 1.15 : 1.25;
      this.jfaScale = 0.5;
      if (world) world.doc.samples = 2;
    } else {
      this.maxDpr = this.isMobile ? 1.35 : 1.5;
      this.jfaScale = 0.5;
      if (world) world.doc.samples = 4;
    }
  }

  getQuality(): AAQuality {
    return this.aaQuality;
  }

  /** Switch canvas background mode at runtime ("terrain" | "studio" | "solid" | "transparent"). */
  setBackground(mode: BackgroundMode, color?: RGB): void {
    this.background = mode;
    if (color) this.backgroundColor = color;
    if (this.gl && this.ready) {
      if (mode === "studio") {
        this.beginLink(this.gl, this.studioBgSlot, FULLSCREEN_VS, STUDIO_BG_FS, this.bindBgSamplers);
      } else if (mode === "terrain" && this.terrainShaderSrc) {
        this.beginLink(this.gl, this.terrainSlot, FULLSCREEN_VS, this.terrainShaderSrc, this.bindBgSamplers);
      }
    }
  }

  getBackground(): BackgroundMode {
    return this.background;
  }

  /** Register or replace the optional procedural terrain fragment shader (`@aastack/core/terrain`). */
  setTerrainShader(glsl: string | null): void {
    this.terrainShaderSrc = glsl;
    if (this.gl) {
      this.disposeSlot(this.gl, this.terrainSlot);
      if (glsl && this.ready && this.background === "terrain") {
        this.beginLink(this.gl, this.terrainSlot, FULLSCREEN_VS, glsl, this.bindBgSamplers);
      }
    }
  }

  /** Switch hardware instancing strategy at runtime ("auto" | "aggressive" | "off"). */
  setInstanceBatching(mode: InstanceBatchingMode): void {
    this.instanceBatching = mode;
  }

  getInstanceBatching(): InstanceBatchingMode {
    return this.instanceBatching;
  }

  get isReady(): boolean {
    return this.ready;
  }

  private getAllProgSlots(): ProgSlot[] {
    return [
      this.entitySlots.voxel,
      this.entitySlots.voxelBent,
      this.entitySlots.sdf,
      this.shadowSlots.voxel,
      this.shadowSlots.voxelBent,
      this.shadowSlots.sdf,
      this.studioBgSlot,
      this.terrainSlot,
      this.overdrawHeatSlot,
      this.ribbonSlot,
      this.jfaInitSlot,
      this.jfaStepSlot,
      this.compSlot,
    ];
  }

  private disposeSlot(gl: WebGL2RenderingContext, slot: ProgSlot): void {
    if (slot.pending) {
      const { program, vs, fs } = slot.pending;
      gl.detachShader(program, vs);
      gl.detachShader(program, fs);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteProgram(program);
      slot.pending = null;
    }
    if (slot.compiled) {
      gl.deleteProgram(slot.compiled.program);
      slot.compiled = null;
    }
  }

  private readonly bindEntitySamplers = (gl: WebGL2RenderingContext, prog: CompiledProg): void => {
    gl.useProgram(prog.program);
    if (prog.u.uAlbedoTex) gl.uniform1i(prog.u.uAlbedoTex, 0);
    if (prog.u.uSdfTex) gl.uniform1i(prog.u.uSdfTex, 1);
    if (prog.u.uNormalTex) gl.uniform1i(prog.u.uNormalTex, 2);
    if (prog.u.uEmisTex) gl.uniform1i(prog.u.uEmisTex, 3);
    if (prog.u.uUvTex) gl.uniform1i(prog.u.uUvTex, 4);
    if (prog.u.uShadowMap) gl.uniform1i(prog.u.uShadowMap, 5);
    if (prog.u.uLightTileTex) gl.uniform1i(prog.u.uLightTileTex, 6);
    if (prog.u.uLightDataTex) gl.uniform1i(prog.u.uLightDataTex, 7);
    gl.useProgram(null);
  };

  private readonly bindShadowSamplers = (gl: WebGL2RenderingContext, prog: CompiledProg): void => {
    gl.useProgram(prog.program);
    if (prog.u.uAlbedoTex) gl.uniform1i(prog.u.uAlbedoTex, 0);
    if (prog.u.uSdfTex) gl.uniform1i(prog.u.uSdfTex, 1);
    gl.useProgram(null);
  };

  private readonly bindBgSamplers = (gl: WebGL2RenderingContext, prog: CompiledProg): void => {
    gl.useProgram(prog.program);
    if (prog.u.uShadowMap) gl.uniform1i(prog.u.uShadowMap, 5);
    if (prog.u.uLightTileTex) gl.uniform1i(prog.u.uLightTileTex, 6);
    if (prog.u.uLightDataTex) gl.uniform1i(prog.u.uLightDataTex, 7);
    gl.useProgram(null);
  };

  private readonly bindOverdrawSamplers = (gl: WebGL2RenderingContext, prog: CompiledProg): void => {
    gl.useProgram(prog.program);
    if (prog.u.uCountTex) gl.uniform1i(prog.u.uCountTex, 0);
    gl.useProgram(null);
  };

  private readonly bindJfaInitSamplers = (gl: WebGL2RenderingContext, prog: CompiledProg): void => {
    gl.useProgram(prog.program);
    if (prog.u.uAuxTex) gl.uniform1i(prog.u.uAuxTex, 0);
    if (prog.u.uDepthTex) gl.uniform1i(prog.u.uDepthTex, 1);
    gl.useProgram(null);
  };

  private readonly bindJfaStepSamplers = (gl: WebGL2RenderingContext, prog: CompiledProg): void => {
    gl.useProgram(prog.program);
    if (prog.u.uSeedTex) gl.uniform1i(prog.u.uSeedTex, 0);
    gl.useProgram(null);
  };

  private readonly bindCompSamplers = (gl: WebGL2RenderingContext, prog: CompiledProg): void => {
    gl.useProgram(prog.program);
    if (prog.u.uColorTex) gl.uniform1i(prog.u.uColorTex, 0);
    if (prog.u.uAuxTex) gl.uniform1i(prog.u.uAuxTex, 1);
    if (prog.u.uSeedTex) gl.uniform1i(prog.u.uSeedTex, 2);
    if (prog.u.uBloomTex) gl.uniform1i(prog.u.uBloomTex, 3);
    if (prog.u.uDepthTex) gl.uniform1i(prog.u.uDepthTex, 4);
    gl.useProgram(null);
  };

  /**
   * Kick off non-blocking shader compile + link without any synchronous status queries so
   * ANGLE/D3D11/Metal/Vulkan can compile all shaders in parallel on worker threads.
   */
  private beginLink(
    gl: WebGL2RenderingContext,
    slot: ProgSlot,
    vsSrc: string,
    fsSrc: string,
    onLinked?: (gl: WebGL2RenderingContext, prog: CompiledProg) => void,
  ): void {
    if (slot.compiled || slot.pending) return;
    const vs = gl.createShader(gl.VERTEX_SHADER)!;
    gl.shaderSource(vs, vsSrc);
    gl.compileShader(vs);
    const fs = gl.createShader(gl.FRAGMENT_SHADER)!;
    gl.shaderSource(fs, fsSrc);
    gl.compileShader(fs);
    const program = gl.createProgram()!;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    slot.pending = { program, vs, fs, onLinked };
  }

  private finishLink(gl: WebGL2RenderingContext, slot: ProgSlot): CompiledProg {
    if (slot.compiled) return slot.compiled;
    const pend = slot.pending;
    if (!pend) {
      const err = new Error("Program link error: missing pending shader program.");
      this.emitError({ code: "program-link", message: err.message, cause: err });
      throw err;
    }
    slot.pending = null;
    const { program, vs, fs, onLinked } = pend;
    const linked = Boolean(gl.getProgramParameter(program, gl.LINK_STATUS));
    if (!linked) {
      let msg = `Program link error: ${gl.getProgramInfoLog(program) ?? "unknown"}`;
      let code: "shader-compile" | "program-link" = "program-link";
      if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
        msg = `Shader compile error (VS): ${gl.getShaderInfoLog(vs) ?? "unknown"}`;
        code = "shader-compile";
      } else if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
        msg = `Shader compile error (FS): ${gl.getShaderInfoLog(fs) ?? "unknown"}`;
        code = "shader-compile";
      }
      gl.detachShader(program, vs);
      gl.detachShader(program, fs);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteProgram(program);
      const err = new Error(msg);
      this.emitError({ code, message: msg, cause: err });
      throw err;
    }
    gl.detachShader(program, vs);
    gl.detachShader(program, fs);
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    const u: Record<string, WebGLUniformLocation | null> = {};
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(program, i);
      if (info) {
        const cleanName = info.name.replace(/\[0\]$/, "");
        u[cleanName] = gl.getUniformLocation(program, info.name);
      }
    }
    const compiled: CompiledProg = { program, u };
    if (onLinked) onLinked(gl, compiled);
    slot.compiled = compiled;
    return compiled;
  }

  private ensureSlot(
    gl: WebGL2RenderingContext,
    slot: ProgSlot,
    vsSrc: string,
    fsSrc: string,
    onLinked?: (gl: WebGL2RenderingContext, prog: CompiledProg) => void,
  ): CompiledProg {
    if (slot.compiled) return slot.compiled;
    if (!slot.pending) {
      this.beginLink(gl, slot, vsSrc, fsSrc, onLinked);
    }
    return this.finishLink(gl, slot);
  }

  private beginEntityVariantLink(gl: WebGL2RenderingContext, variant: EntityShaderVariant): void {
    const slot = this.entitySlots[variant];
    if (slot.compiled || slot.pending) return;
    this.beginLink(gl, slot, ENTITY_OBB_VS, buildEntityObbFs(variant), this.bindEntitySamplers);
  }

  private ensureEntityProg(gl: WebGL2RenderingContext, variant: EntityShaderVariant): CompiledProg {
    const slot = this.entitySlots[variant];
    if (slot.compiled) return slot.compiled;
    if (!slot.pending) {
      this.beginEntityVariantLink(gl, variant);
    }
    return this.finishLink(gl, slot);
  }

  private ensureShadowProg(gl: WebGL2RenderingContext, variant: EntityShaderVariant): CompiledProg {
    const slot = this.shadowSlots[variant];
    if (slot.compiled) return slot.compiled;
    if (!slot.pending) {
      this.beginLink(gl, slot, SHADOW_OBB_VS, buildShadowObbFs(variant), this.bindShadowSamplers);
    }
    return this.finishLink(gl, slot);
  }

  /**
   * Non-blocking shader warmup backed by `KHR_parallel_shader_compile` when available.
   * Starts parallel compilation of the requested entity variants (default `["voxel"]`) plus
   * startup post-processing shaders and polls `COMPLETION_STATUS_KHR` per animation frame
   * without blocking the main thread.
   */
  async warmupShaders(variants: readonly EntityShaderVariant[] = ["voxel"]): Promise<boolean> {
    const gl = this.gl;
    if (!this.ready || !gl) return false;

    const slots: ProgSlot[] = [
      this.ribbonSlot,
      this.jfaInitSlot,
      this.jfaStepSlot,
      this.compSlot,
    ];
    this.beginLink(gl, this.ribbonSlot, RIBBON_VS, RIBBON_FS);
    this.beginLink(gl, this.jfaInitSlot, FULLSCREEN_VS, JFA_INIT_FS, this.bindJfaInitSamplers);
    this.beginLink(gl, this.jfaStepSlot, FULLSCREEN_VS, JFA_STEP_FS, this.bindJfaStepSamplers);
    this.beginLink(gl, this.compSlot, FULLSCREEN_VS, COMPOSITE_FS, this.bindCompSamplers);

    if (this.background === "studio") {
      this.beginLink(gl, this.studioBgSlot, FULLSCREEN_VS, STUDIO_BG_FS, this.bindBgSamplers);
      slots.push(this.studioBgSlot);
    } else if (this.background === "terrain" && this.terrainShaderSrc) {
      this.beginLink(gl, this.terrainSlot, FULLSCREEN_VS, this.terrainShaderSrc, this.bindBgSamplers);
      slots.push(this.terrainSlot);
    }

    for (let i = 0; i < variants.length; i++) {
      const v = variants[i];
      this.beginEntityVariantLink(gl, v);
      slots.push(this.entitySlots[v]);
    }

    const nextFrame = (): Promise<void> =>
      typeof requestAnimationFrame === "function"
        ? new Promise((resolve) => requestAnimationFrame(() => resolve()))
        : new Promise((resolve) => setTimeout(resolve, 0));

    const ext = this.parallelCompileExt;
    if (ext) {
      while (true) {
        if (!this.ready || this.gl !== gl) return false;
        let allDone = true;
        for (let i = 0; i < slots.length; i++) {
          const s = slots[i];
          if (s.compiled || !s.pending) continue;
          const done = Boolean(gl.getProgramParameter(s.pending.program, ext.COMPLETION_STATUS_KHR));
          if (done) {
            try {
              this.finishLink(gl, s);
            } catch {
              return false;
            }
          } else {
            allDone = false;
          }
        }
        if (allDone) return true;
        await nextFrame();
      }
    }

    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      if (!s.compiled && s.pending) {
        try {
          this.finishLink(gl, s);
        } catch {
          return false;
        }
      }
    }
    return true;
  }

  private initGL(preserveDrawingBuffer: boolean, powerPreference: "default" | "low-power" | "high-performance"): void {
    const gl = this.canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      powerPreference,
      preserveDrawingBuffer,
    });
    if (!gl) {
      this.emitError({ code: "webgl2-unavailable", message: "WebGL2 context could not be created." });
      return;
    }
    this.gl = gl;
    this.timerExt = gl.getExtension("EXT_disjoint_timer_query_webgl2") as
      | { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }
      | null;
    this.floatColorExt = Boolean(gl.getExtension("EXT_color_buffer_float"));
    this.parallelCompileExt = gl.getExtension("KHR_parallel_shader_compile") as
      | { COMPLETION_STATUS_KHR: number }
      | null;

    // Kick off non-blocking parallel compilation for core startup shaders; voxelBent, sdf,
    // and shadow shaders compile lazily only when a scene actually draws them.
    this.beginEntityVariantLink(gl, "voxel");
    this.beginLink(gl, this.ribbonSlot, RIBBON_VS, RIBBON_FS);
    this.beginLink(gl, this.jfaInitSlot, FULLSCREEN_VS, JFA_INIT_FS, this.bindJfaInitSamplers);
    this.beginLink(gl, this.jfaStepSlot, FULLSCREEN_VS, JFA_STEP_FS, this.bindJfaStepSamplers);
    this.beginLink(gl, this.compSlot, FULLSCREEN_VS, COMPOSITE_FS, this.bindCompSamplers);
    if (this.background === "studio") {
      this.beginLink(gl, this.studioBgSlot, FULLSCREEN_VS, STUDIO_BG_FS, this.bindBgSamplers);
    } else if (this.background === "terrain" && this.terrainShaderSrc) {
      this.beginLink(gl, this.terrainSlot, FULLSCREEN_VS, this.terrainShaderSrc, this.bindBgSamplers);
    }

    // 1x1x1 dummy 3D SDF/Normal/UV textures + 1x1 black 2D dummy bloom texture
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    const dummy = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_3D, dummy);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, 1, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([128]));
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    this.dummySdfTex = dummy;

    const dummyNorm = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_3D, dummyNorm);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 255, 255]));
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    this.dummyNormTex = dummyNorm;

    const dummyUv = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_3D, dummyUv);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 128]));
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    this.dummyUvTex = dummyUv;

    const dummyBlack = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, dummyBlack);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.dummyBlackTex = dummyBlack;

    this.emptyVao = gl.createVertexArray();

    // Unit OBB cube VAO + compact 96-byte (6-attrib loc 1..6) instanced TRS stream
    this.cubeVao = gl.createVertexArray();
    gl.bindVertexArray(this.cubeVao);
    this.cubeVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cubeVbo);
    gl.bufferData(gl.ARRAY_BUFFER, UNIT_CUBE_VERTS, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    this.cubeEbo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.cubeEbo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, UNIT_CUBE_INDICES, gl.STATIC_DRAW);

    this.instanceVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.instanceBuf.byteLength, gl.STREAM_DRAW);
    for (let a = 0; a < 6; a++) {
      gl.enableVertexAttribArray(1 + a);
      gl.vertexAttribPointer(1 + a, 4, gl.FLOAT, false, INSTANCE_STRIDE, a * 16);
      gl.vertexAttribDivisor(1 + a, 1);
    }

    this.staticVbo = gl.createBuffer();

    // Dynamic 3D ribbon VAO
    this.ribbonVao = gl.createVertexArray();
    gl.bindVertexArray(this.ribbonVao);
    this.ribbonVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ribbonVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.ribbonBuf.byteLength, gl.STREAM_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);

    gl.bindVertexArray(null);
    this.ready = true;
  }

  private create2DTex(gl: WebGL2RenderingContext, w: number, h: number): WebGLTexture {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  private createDepthTex(gl: WebGL2RenderingContext, w: number, h: number): WebGLTexture {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  private recomputeFboBytes(): void {
    const f = this.fbo;
    if (f.w <= 0 || f.h <= 0) {
      this.fboBytes = 0;
      return;
    }
    const px = f.w * f.h;
    const jfaPx = f.jfaW * f.jfaH;
    let bytes = px * 12 + jfaPx * 8;
    if (f.overdrawTex) bytes += px * (this.floatColorExt ? 8 : 4);
    if (f.postTexA) bytes += px * 4;
    if (f.postTexB) bytes += px * 4;
    this.fboBytes = bytes;
  }

  private ensureFBOs(w: number, h: number): void {
    const gl = this.gl!;
    const f = this.fbo;
    const targetJfaW = this.jfaScale >= 0.75 ? w : Math.max(32, Math.ceil(w * 0.5));
    const targetJfaH = this.jfaScale >= 0.75 ? h : Math.max(32, Math.ceil(h * 0.5));
    if (f.w === w && f.h === h && f.jfaW === targetJfaW && f.jfaH === targetJfaH && f.scene) return;

    for (const tex of [f.color, f.aux, f.depth, f.seedA, f.seedB, f.overdrawTex, f.postTexA, f.postTexB]) {
      if (tex) gl.deleteTexture(tex);
    }
    for (const fb of [f.scene, f.jfaA, f.jfaB, f.overdrawFbo, f.postFboA, f.postFboB]) {
      if (fb) gl.deleteFramebuffer(fb);
    }
    f.overdrawTex = null;
    f.overdrawFbo = null;
    f.postTexA = null;
    f.postFboA = null;
    f.postTexB = null;
    f.postFboB = null;

    f.w = w; f.h = h;
    f.jfaW = targetJfaW;
    f.jfaH = targetJfaH;
    f.color = this.create2DTex(gl, w, h);
    f.aux = this.create2DTex(gl, w, h);
    f.depth = this.createDepthTex(gl, w, h);
    f.seedA = this.create2DTex(gl, f.jfaW, f.jfaH);
    f.seedB = this.create2DTex(gl, f.jfaW, f.jfaH);

    f.scene = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f.scene);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, f.color, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, f.aux, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, f.depth, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      this.emitError({ code: "fbo-incomplete", message: `Scene FBO incomplete (0x${status.toString(16)}).` });
    }

    f.jfaA = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f.jfaA);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, f.seedA, 0);

    f.jfaB = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f.jfaB);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, f.seedB, 0);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.bloomPyramid.resize(gl, w, h);
    this.recomputeFboBytes();
  }

  private ensurePostFbos(w: number, h: number, needTwo: boolean): void {
    const gl = this.gl!;
    const f = this.fbo;
    if (!f.postFboA || !f.postTexA) {
      f.postTexA = this.create2DTex(gl, w, h);
      f.postFboA = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f.postFboA);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, f.postTexA, 0);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    }
    if (needTwo && (!f.postFboB || !f.postTexB)) {
      f.postTexB = this.create2DTex(gl, w, h);
      f.postFboB = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f.postFboB);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, f.postTexB, 0);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.recomputeFboBytes();
  }

  private ensureOverdrawFbo(w: number, h: number): {
    fbo: WebGLFramebuffer;
    tex: WebGLTexture;
    unit: number;
    exact: boolean;
  } {
    const gl = this.gl!;
    const f = this.fbo;
    const exact = this.floatColorExt;
    const unit = exact ? 1.0 : 1.0 / 255.0;
    if (f.overdrawFbo && f.overdrawTex && f.w === w && f.h === h) {
      return { fbo: f.overdrawFbo, tex: f.overdrawTex, unit, exact };
    }
    if (f.overdrawTex) gl.deleteTexture(f.overdrawTex);
    if (f.overdrawFbo) gl.deleteFramebuffer(f.overdrawFbo);
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      exact ? gl.RGBA16F : gl.RGBA8,
      w,
      h,
      0,
      gl.RGBA,
      exact ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
      null,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, f.depth, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    f.overdrawTex = tex;
    f.overdrawFbo = fbo;
    this.recomputeFboBytes();
    return { fbo, tex, unit, exact };
  }

  private packInstanceRecord(
    world: SceneWorld,
    ent: EntityState,
    entityIndex: number,
    buf: Float32Array,
    base: number,
    mA: number,
    mB: number,
    selfShBit: number,
    entSamples: number,
  ): void {
    let wx: number;
    let wy: number;
    let wz: number;
    let sx: number;
    let sy: number;
    let sz: number;
    let qx: number;
    let qy: number;
    let qz: number;
    let qw: number;

    if (ent.parentId) {
      const wm = world.getEntityWorldMatrix(ent.id, 0, this.tmpParentMat);
      wx = wm[12];
      wy = wm[13];
      wz = wm[14];
      sx = Math.hypot(wm[0], wm[1], wm[2]) || 1e-5;
      sy = Math.hypot(wm[4], wm[5], wm[6]) || 1e-5;
      sz = Math.hypot(wm[8], wm[9], wm[10]) || 1e-5;
      let m00 = wm[0] / sx, m10 = wm[1] / sx, m20 = wm[2] / sx;
      const m01 = wm[4] / sy, m11 = wm[5] / sy, m21 = wm[6] / sy;
      const m02 = wm[8] / sz, m12 = wm[9] / sz, m22 = wm[10] / sz;
      const det = m00 * (m11 * m22 - m12 * m21) - m01 * (m10 * m22 - m12 * m20) + m02 * (m10 * m21 - m11 * m20);
      if (det < 0) {
        sx = -sx;
        m00 = -m00;
        m10 = -m10;
        m20 = -m20;
      }
      mat3ToQuat(m00, m01, m02, m10, m11, m12, m20, m21, m22, this.tmpQuat4);
      qx = this.tmpQuat4[0];
      qy = this.tmpQuat4[1];
      qz = this.tmpQuat4[2];
      qw = this.tmpQuat4[3];
    } else {
      wx = ent.pos[0];
      wy = ent.pos[1];
      wz = ent.pos[2];
      const sc = normalizeScale3(ent.scale, this.tmpScale3);
      sx = sc[0];
      sy = sc[1];
      sz = sc[2];
      qx = ent.rot[0];
      qy = ent.rot[1];
      qz = ent.rot[2];
      qw = ent.rot[3];
    }

    const outlineBit = ent.outline === false ? 0 : 2;
    const cutoutExemptBit = ent.cutoutExempt ? 64 : 0;
    const castShadowBit = ent.castShadow === false ? 0 : 128;
    const packedBits =
      selfShBit |
      outlineBit |
      ((mA & 3) << 2) |
      ((mB & 3) << 4) |
      cutoutExemptBit |
      castShadowBit;

    const sc = ent.sliceClip;
    const bend = ent.bend;
    const rawSway = ent.sway ?? 0.0;
    const signedSway = ent.tread ? -Math.abs(rawSway || 0.35) : rawSway;

    // loc 1: aPosScaleX
    buf[base + 0] = wx;
    buf[base + 1] = wy;
    buf[base + 2] = wz;
    buf[base + 3] = sx;
    // loc 2: aRotQuat
    buf[base + 4] = qx;
    buf[base + 5] = qy;
    buf[base + 6] = qz;
    buf[base + 7] = qw;
    // loc 3: aScaleYZMeta
    buf[base + 8] = sy;
    buf[base + 9] = sz;
    buf[base + 10] = entityObjIdNorm(entityIndex);
    buf[base + 11] = ent.emissiveBoost ?? 1.0;
    // loc 4: aFlags
    buf[base + 12] = packedBits;
    buf[base + 13] = packTint21(ent.tint);
    buf[base + 14] = ent.tint ? clamp(ent.tint[3], 0, 1) : 0.0;
    buf[base + 15] = ent.alpha !== undefined ? clamp(ent.alpha, 0, 1) : 1.0;
    // loc 5: aSliceSway
    buf[base + 16] = sc ? sc[0] : 0.0;
    buf[base + 17] = sc ? sc[1] : 1.0;
    buf[base + 18] = signedSway;
    buf[base + 19] = bend ? bend[0] : 0.0;
    // loc 6: aExtra
    buf[base + 20] = ent.normalSmoothness ?? -1.0;
    buf[base + 21] = entSamples;
    buf[base + 22] = defaultEntityPhase(wx, wz);
    buf[base + 23] = bend ? bend[1] : 0.0;
  }

  private ensureStaticChunkCache(
    world: SceneWorld,
    styleInt: number,
    effectiveMode: AAMode,
    splitEnabled: boolean,
    leftMode: AAMode,
    rightMode: AAMode,
    maxSamples: number,
  ): void {
    const gl = this.gl!;
    const doc = world.doc;
    const ents = doc.entities;
    const grid = world.getStaticGrid();

    if (this.instanceBatching === "off" || grid.items.length === 0) {
      if (this.staticBatches.length > 0) {
        this.staticBatches.length = 0;
        this.staticTranslucentIndices.length = 0;
      }
      return;
    }

    const styleDialHigh = (doc.lighting.styleDial ?? 0.0) >= 0.88 ? 1 : 0;
    const stateKey =
      (styleInt & 7) |
      (aaModeToInt(effectiveMode) << 3) |
      ((splitEnabled ? 1 : 0) << 5) |
      (aaModeToInt(leftMode) << 6) |
      (aaModeToInt(rightMode) << 8) |
      ((doc.lighting.selfShadow ? 1 : 0) << 10) |
      ((maxSamples & 15) << 11) |
      (styleDialHigh << 15);

    if (
      this.staticCacheRevision === grid.revision &&
      this.staticCacheEntitiesRef === ents &&
      this.staticCacheEntitiesLen === ents.length &&
      this.staticCacheStateKey === stateKey
    ) {
      return;
    }

    this.staticCacheRevision = grid.revision;
    this.staticCacheEntitiesRef = ents;
    this.staticCacheEntitiesLen = ents.length;
    this.staticCacheStateKey = stateKey;
    this.staticBatches.length = 0;
    this.staticTranslucentIndices.length = 0;

    interface TempGroup {
      indices: number[];
      asset: VolumeAsset;
      backingKey: string;
      minX: number; minY: number; minZ: number;
      maxX: number; maxY: number; maxZ: number;
      maxItemR: number;
      needSdf: boolean;
      needNorm: boolean;
      hasOutlined: boolean;
      hasEmissiveBoost: boolean;
      variant: 0 | 1 | 2;
      splitSdfSide: 0 | 1 | 2;
      shadowVariant: 0 | 1 | 2;
    }

    const groups = new Map<string, TempGroup>();
    const staticItems = grid.items;
    let totalStatic = 0;

    for (let si = 0; si < staticItems.length; si++) {
      const idx = staticItems[si];
      const ent = ents[idx];
      if (!ent || ent.visible === false) continue;
      if (ent.alpha !== undefined && ent.alpha < 0.999) {
        this.staticTranslucentIndices.push(idx);
        continue;
      }
      const asset = world.getAsset(ent.assetId);
      if (!asset) continue;

      const mA = aaModeToInt(splitEnabled ? leftMode : ent.aaMode ?? effectiveMode);
      const mB = aaModeToInt(splitEnabled ? rightMode : ent.aaMode ?? effectiveMode);
      const cls = classifyEntityBatch(mA, mB, styleDialHigh === 1, entityNeedsBent(ent));

      const cx = Math.floor(ent.pos[0] / STATIC_CHUNK_SIZE);
      const cz = Math.floor(ent.pos[2] / STATIC_CHUNK_SIZE);
      const key = `${cx},${cz}|${asset.id}|${asset.hash}|${cls.variant}|${cls.splitSdfSide}|${cls.shadowVariant}`;
      let grp = groups.get(key);
      if (!grp) {
        grp = {
          indices: [],
          asset,
          backingKey: asset.atlasId ?? asset.id,
          minX: Infinity, minY: Infinity, minZ: Infinity,
          maxX: -Infinity, maxY: -Infinity, maxZ: -Infinity,
          maxItemR: 0,
          needSdf: false,
          needNorm: !asset.hasExactSdf || styleDialHigh === 1,
          hasOutlined: false,
          hasEmissiveBoost: false,
          variant: cls.variant,
          splitSdfSide: cls.splitSdfSide,
          shadowVariant: cls.shadowVariant,
        };
        groups.set(key, grp);
      }

      grp.indices.push(idx);
      totalStatic++;
      const ex = ent.pos[0];
      const ey = ent.pos[1];
      const ez = ent.pos[2];
      if (ex < grp.minX) grp.minX = ex;
      if (ex > grp.maxX) grp.maxX = ex;
      if (ey < grp.minY) grp.minY = ey;
      if (ey > grp.maxY) grp.maxY = ey;
      if (ez < grp.minZ) grp.minZ = ez;
      if (ez > grp.maxZ) grp.maxZ = ez;

      const maxSc = entityMaxScale(ent.scale);
      const bendPad = (ent.bend ? Math.hypot(ent.bend[0], ent.bend[1]) : 0) + (ent.sway ? Math.abs(ent.sway) * asset.h * 0.6 : 0);
      const rx = Math.max(Math.abs(asset.pivot[0]), Math.abs(asset.w - asset.pivot[0])) + bendPad;
      const ry = Math.max(Math.abs(asset.pivot[1]), Math.abs(asset.l - asset.pivot[1])) + bendPad;
      const rz = Math.max(Math.abs(asset.pivot[2]), Math.abs(asset.h - asset.pivot[2]));
      const itemR = Math.hypot(rx, ry, rz) * asset.voxelScale * maxSc * 1.15;
      if (itemR > grp.maxItemR) grp.maxItemR = itemR;

      if (mA === 2 || mB === 2) grp.needSdf = true;
      if ((mA !== 2 || mB !== 2) && (!asset.aoInAlpha || (ent.normalSmoothness ?? -1) !== 0)) {
        grp.needNorm = true;
      }
      if (ent.outline !== false) grp.hasOutlined = true;
      if ((ent.emissiveBoost ?? 1.0) > 0.01) grp.hasEmissiveBoost = true;
    }

    if (totalStatic === 0) return;

    const groupList = Array.from(groups.values());
    groupList.sort((a, b) => {
      if (a.variant !== b.variant) return a.variant - b.variant;
      if (a.splitSdfSide !== b.splitSdfSide) return a.splitSdfSide - b.splitSdfSide;
      if (a.backingKey !== b.backingKey) return a.backingKey < b.backingKey ? -1 : 1;
      if (a.asset.id !== b.asset.id) return a.asset.id < b.asset.id ? -1 : 1;
      return 0;
    });

    const neededFloats = totalStatic * INSTANCE_FLOATS;
    if (this.staticPackBuf.length < neededFloats) {
      let cap = Math.max(1024 * INSTANCE_FLOATS, this.staticPackBuf.length);
      while (cap < neededFloats) cap *= 2;
      this.staticPackBuf = new Float32Array(cap);
    }

    const buf = this.staticPackBuf;
    let cursor = 0;

    for (let gi = 0; gi < groupList.length; gi++) {
      const grp = groupList[gi];
      const start = cursor;
      const idxs = grp.indices;
      for (let i = 0; i < idxs.length; i++) {
        const entityIdx = idxs[i];
        const ent = ents[entityIdx];
        const mA = aaModeToInt(splitEnabled ? leftMode : ent.aaMode ?? effectiveMode);
        const mB = aaModeToInt(splitEnabled ? rightMode : ent.aaMode ?? effectiveMode);
        const isHero = ent.aaPriority === "hero" || ent.tag === "player";
        // Negative entSamples enables live GPU distance-adaptive LOD in ENTITY_OBB_VS!
        const entSamples = isHero ? maxSamples : -maxSamples;
        const selfShBit = doc.lighting.selfShadow && ent.receiveSelfShadow !== false ? 1 : 0;
        this.packInstanceRecord(world, ent, entityIdx, buf, cursor * INSTANCE_FLOATS, mA, mB, selfShBit, entSamples);
        cursor++;
      }

      const midX = (grp.minX + grp.maxX) * 0.5;
      const midY = (grp.minY + grp.maxY) * 0.5;
      const midZ = (grp.minZ + grp.maxZ) * 0.5;
      const halfDiag = Math.hypot(grp.maxX - grp.minX, grp.maxY - grp.minY, grp.maxZ - grp.minZ) * 0.5;

      this.staticBatches.push({
        start,
        count: idxs.length,
        cx: midX,
        cy: midY,
        cz: midZ,
        boundR: halfDiag + grp.maxItemR,
        sortKey: 0,
        asset: grp.asset,
        backingKey: grp.backingKey,
        needSdf: grp.needSdf,
        needNorm: grp.needNorm,
        hasOutlined: grp.hasOutlined,
        hasEmissiveBoost: grp.hasEmissiveBoost,
        variant: grp.variant,
        splitSdfSide: grp.splitSdfSide,
        shadowVariant: grp.shadowVariant,
      });
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, this.staticVbo);
    gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW, 0, neededFloats);
    this.staticVboBytes = neededFloats * 4;
  }

  private tryAddVisibleEntity(
    world: SceneWorld,
    ent: EntityState,
    entityIndex: number,
    frustum: Float32Array,
    camX: number,
    camY: number,
    camZ: number,
    isParallel: boolean,
    fwdX: number,
    fwdY: number,
    fwdZ: number,
    slotIdx: number,
  ): number {
    if (ent.visible === false) return slotIdx;
    const asset = world.getAsset(ent.assetId);
    if (!asset) return slotIdx;

    let ex = ent.pos[0];
    let ey = ent.pos[1];
    let ez = ent.pos[2];
    let maxSc = entityMaxScale(ent.scale);
    if (ent.parentId) {
      const wm = world.getEntityWorldMatrix(ent.id, 0, this.tmpParentMat);
      ex = wm[12];
      ey = wm[13];
      ez = wm[14];
      maxSc = Math.max(
        Math.hypot(wm[0], wm[1], wm[2]),
        Math.hypot(wm[4], wm[5], wm[6]),
        Math.hypot(wm[8], wm[9], wm[10]),
      );
    }

    const bendPad = (ent.bend ? Math.hypot(ent.bend[0], ent.bend[1]) : 0) + (ent.sway ? Math.abs(ent.sway) * asset.h * 0.6 : 0);
    const rx = Math.max(Math.abs(asset.pivot[0]), Math.abs(asset.w - asset.pivot[0])) + bendPad;
    const ry = Math.max(Math.abs(asset.pivot[1]), Math.abs(asset.l - asset.pivot[1])) + bendPad;
    const rz = Math.max(Math.abs(asset.pivot[2]), Math.abs(asset.h - asset.pivot[2]));
    const boundR = Math.hypot(rx, ry, rz) * asset.voxelScale * maxSc * 1.15;
    if (!sphereInFrustum(frustum, ex, ey, ez, boundR)) return slotIdx;

    const dx = ex - camX;
    const dy = ey - camY;
    const dz = ez - camZ;
    const dist = Math.hypot(dx, dy, dz);
    const sortKey = isParallel ? (dx * fwdX + dy * fwdY + dz * fwdZ) : dist;

    let slot = this.visiblePool[slotIdx];
    if (!slot) {
      slot = { ent, asset, dist, sortKey, entityIndex, variant: 0, splitSdfSide: 0, shadowVariant: 0 };
      this.visiblePool[slotIdx] = slot;
    } else {
      slot.ent = ent;
      slot.asset = asset;
      slot.dist = dist;
      slot.sortKey = sortKey;
      slot.entityIndex = entityIndex;
      slot.variant = 0;
      slot.splitSdfSide = 0;
      slot.shadowVariant = 0;
    }
    this.visibleActive.push(slot);
    return slotIdx + 1;
  }

  private collectVisibleDynamicEntities(
    world: SceneWorld,
    frustum: Float32Array,
    invViewProj: Float32Array,
    isParallel: boolean,
    fwdX: number,
    fwdY: number,
    fwdZ: number,
    staticHandledByChunks: boolean,
    effectiveMode: AAMode,
    leftMode: AAMode,
    rightMode: AAMode,
  ): VisibleSlot[] {
    const doc = world.doc;
    const ents = doc.entities;
    const camX = doc.camera.pos[0];
    const camY = doc.camera.pos[1];
    const camZ = doc.camera.pos[2];
    const visibleList = this.visibleActive;
    visibleList.length = 0;
    let slotIdx = 0;

    const grid = world.getStaticGrid();
    if (staticHandledByChunks) {
      // Static opaque entities live in immutable STATIC_DRAW chunk VBOs -> only iterate movers + translucent statics!
      const movers = grid.movers;
      const mc = grid.moverCount;
      for (let mi = 0; mi < mc; mi++) {
        const idx = movers[mi];
        slotIdx = this.tryAddVisibleEntity(
          world, ents[idx], idx, frustum, camX, camY, camZ, isParallel, fwdX, fwdY, fwdZ, slotIdx,
        );
      }
      const trans = this.staticTranslucentIndices;
      for (let ti = 0; ti < trans.length; ti++) {
        const idx = trans[ti];
        slotIdx = this.tryAddVisibleEntity(
          world, ents[idx], idx, frustum, camX, camY, camZ, isParallel, fwdX, fwdY, fwdZ, slotIdx,
        );
      }
    } else if (grid.items.length > 0) {
      const pad = grid.maxBoundR;
      const yLo = grid.minY - pad;
      const yHi = grid.maxY + pad;
      const corners = this.frustumCorners;
      let validFrustum = true;
      let anyPoint = false;
      let fMinX = Infinity;
      let fMaxX = -Infinity;
      let fMinZ = Infinity;
      let fMaxZ = -Infinity;

      for (let ci = 0; ci < 8; ci++) {
        const nx = (ci & 1) ? 1 : -1;
        const ny = (ci & 2) ? 1 : -1;
        const nz = (ci & 4) ? 1 : -1;
        const w = invViewProj[3] * nx + invViewProj[7] * ny + invViewProj[11] * nz + invViewProj[15];
        if (Math.abs(w) < 1e-6) {
          validFrustum = false;
          break;
        }
        const invW = 1 / w;
        const wx = (invViewProj[0] * nx + invViewProj[4] * ny + invViewProj[8] * nz + invViewProj[12]) * invW;
        const wy = (invViewProj[1] * nx + invViewProj[5] * ny + invViewProj[9] * nz + invViewProj[13]) * invW;
        const wz = (invViewProj[2] * nx + invViewProj[6] * ny + invViewProj[10] * nz + invViewProj[14]) * invW;
        if (!Number.isFinite(wx) || !Number.isFinite(wy) || !Number.isFinite(wz)) {
          validFrustum = false;
          break;
        }
        corners[ci * 3 + 0] = wx;
        corners[ci * 3 + 1] = wy;
        corners[ci * 3 + 2] = wz;
        if (wy >= yLo && wy <= yHi) {
          if (wx < fMinX) fMinX = wx;
          if (wx > fMaxX) fMaxX = wx;
          if (wz < fMinZ) fMinZ = wz;
          if (wz > fMaxZ) fMaxZ = wz;
          anyPoint = true;
        }
      }

      if (validFrustum) {
        for (let ei = 0; ei < FRUSTUM_EDGES.length; ei += 2) {
          const a = FRUSTUM_EDGES[ei] * 3;
          const b = FRUSTUM_EDGES[ei + 1] * 3;
          const ax = corners[a];
          const ay = corners[a + 1];
          const az = corners[a + 2];
          const bx = corners[b];
          const by = corners[b + 1];
          const bz = corners[b + 2];
          const dy = by - ay;
          if (Math.abs(dy) > 1e-8) {
            if ((ay - yLo) * (by - yLo) <= 0) {
              const t = clamp((yLo - ay) / dy, 0, 1);
              const ix = ax + (bx - ax) * t;
              const iz = az + (bz - az) * t;
              if (ix < fMinX) fMinX = ix;
              if (ix > fMaxX) fMaxX = ix;
              if (iz < fMinZ) fMinZ = iz;
              if (iz > fMaxZ) fMaxZ = iz;
              anyPoint = true;
            }
            if ((ay - yHi) * (by - yHi) <= 0) {
              const t = clamp((yHi - ay) / dy, 0, 1);
              const ix = ax + (bx - ax) * t;
              const iz = az + (bz - az) * t;
              if (ix < fMinX) fMinX = ix;
              if (ix > fMaxX) fMaxX = ix;
              if (iz < fMinZ) fMinZ = iz;
              if (iz > fMaxZ) fMaxZ = iz;
              anyPoint = true;
            }
          }
        }

        if (anyPoint) {
          if (this.queryIndices.length < ents.length) {
            let cap = this.queryIndices.length;
            while (cap < ents.length) cap *= 2;
            this.queryIndices = new Uint32Array(cap);
          }
          const candCount = grid.queryAabb(
            fMinX - pad,
            fMinZ - pad,
            fMaxX + pad,
            fMaxZ + pad,
            this.queryIndices,
          );
          const q = this.queryIndices;
          for (let qi = 0; qi < candCount; qi++) {
            const idx = q[qi];
            slotIdx = this.tryAddVisibleEntity(
              world, ents[idx], idx, frustum, camX, camY, camZ, isParallel, fwdX, fwdY, fwdZ, slotIdx,
            );
          }
        } else {
          const movers = grid.movers;
          const mc = grid.moverCount;
          for (let mi = 0; mi < mc; mi++) {
            const idx = movers[mi];
            slotIdx = this.tryAddVisibleEntity(
              world, ents[idx], idx, frustum, camX, camY, camZ, isParallel, fwdX, fwdY, fwdZ, slotIdx,
            );
          }
        }
      } else {
        for (let i = 0; i < ents.length; i++) {
          slotIdx = this.tryAddVisibleEntity(
            world, ents[i], i, frustum, camX, camY, camZ, isParallel, fwdX, fwdY, fwdZ, slotIdx,
          );
        }
      }
    } else {
      for (let i = 0; i < ents.length; i++) {
        slotIdx = this.tryAddVisibleEntity(
          world, ents[i], i, frustum, camX, camY, camZ, isParallel, fwdX, fwdY, fwdZ, slotIdx,
        );
      }
    }

    const splitEnabled = doc.splitCompare.enabled;
    const styleDialHigh = (doc.lighting.styleDial ?? 0.0) >= 0.88;
    for (let i = 0; i < visibleList.length; i++) {
      const slot = visibleList[i];
      const ent = slot.ent;
      const mA = aaModeToInt(splitEnabled ? leftMode : ent.aaMode ?? effectiveMode);
      const mB = aaModeToInt(splitEnabled ? rightMode : ent.aaMode ?? effectiveMode);
      const cls = classifyEntityBatch(mA, mB, styleDialHigh, entityNeedsBent(ent));
      slot.variant = cls.variant;
      slot.splitSdfSide = cls.splitSdfSide;
      slot.shadowVariant = cls.shadowVariant;
    }

    if (this.instanceBatching === "aggressive") {
      visibleList.sort((a, b) => {
        if (a.variant !== b.variant) return a.variant - b.variant;
        if (a.splitSdfSide !== b.splitSdfSide) return a.splitSdfSide - b.splitSdfSide;
        if (a.asset.id !== b.asset.id) return a.asset.id < b.asset.id ? -1 : 1;
        return b.sortKey - a.sortKey;
      });
    } else {
      visibleList.sort((a, b) => b.sortKey - a.sortKey);
    }
    return visibleList;
  }

  private resolveBackingAssetGPU(
    world: SceneWorld,
    asset: VolumeAsset,
    needSdf: boolean,
    needNorm: boolean,
  ): {
    gpuTex: GpuAssetTex;
    isAtlasView: boolean;
    ox: number;
    oy: number;
    oz: number;
    aw: number;
    al: number;
    ah: number;
  } {
    if (asset.atlasId) {
      const backing = world.getAsset(asset.atlasId);
      if (backing) {
        const gpuTex = this.ensureAssetGPU(backing, needSdf, needNorm, true);
        const orig = asset.atlasOrigin;
        const size = asset.atlasSize;
        return {
          gpuTex,
          isAtlasView: true,
          ox: orig ? orig[0] | 0 : 0,
          oy: orig ? orig[1] | 0 : 0,
          oz: orig ? orig[2] | 0 : 0,
          aw: size ? size[0] : backing.w,
          al: size ? size[1] : backing.l,
          ah: size ? size[2] : backing.h,
        };
      }
    }
    const gpuTex = this.ensureAssetGPU(asset, needSdf, needNorm, false);
    return {
      gpuTex,
      isAtlasView: false,
      ox: 0,
      oy: 0,
      oz: 0,
      aw: asset.w,
      al: asset.l,
      ah: asset.h,
    };
  }

  private resetBoundAssetState(): void {
    const bs = this.boundAssetState;
    bs.gpuTex = null;
    bs.hadSdf = false;
    bs.hadNorm = false;
    bs.boundUniformProg = null;
    bs.boundUniformAssetId = null;
    bs.boundUniformAssetHash = null;
  }

  private bindAssetForEntityProg(
    gl: WebGL2RenderingContext,
    prog: CompiledProg,
    world: SceneWorld,
    asset: VolumeAsset,
    needSdf: boolean,
    needNorm: boolean,
    shadowOnly: boolean,
  ): GpuAssetTex {
    const resolved = this.resolveBackingAssetGPU(world, asset, needSdf, needNorm);
    const gpuTex = resolved.gpuTex;
    const bs = this.boundAssetState;
    const sameTex = bs.gpuTex === gpuTex;
    const texChanged =
      !sameTex ||
      (needSdf && !bs.hadSdf) ||
      (!shadowOnly && needNorm && !bs.hadNorm);
    if (texChanged) {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, gpuTex.albedo);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_3D, gpuTex.sdf ?? this.dummySdfTex);
      if (!shadowOnly) {
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_3D, gpuTex.norm ?? this.dummyNormTex);
        gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_3D, gpuTex.emis);
        gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_3D, gpuTex.uv ?? this.dummyUvTex);
      }
      bs.gpuTex = gpuTex;
      bs.hadSdf = needSdf || Boolean(gpuTex.sdf);
      bs.hadNorm = (!shadowOnly && needNorm) || Boolean(gpuTex.norm);
    }

    if (
      texChanged ||
      bs.boundUniformProg !== prog ||
      bs.boundUniformAssetId !== asset.id ||
      bs.boundUniformAssetHash !== asset.hash
    ) {
      if (prog.u.uVolSize) gl.uniform3f(prog.u.uVolSize, asset.w, asset.l, asset.h);
      if (prog.u.uAssetPivot) gl.uniform3f(prog.u.uAssetPivot, asset.pivot[0], asset.pivot[1], asset.pivot[2]);
      if (prog.u.uVoxelScale) gl.uniform1f(prog.u.uVoxelScale, asset.voxelScale);
      if (prog.u.uAtlasOrigin) gl.uniform3i(prog.u.uAtlasOrigin, resolved.ox, resolved.oy, resolved.oz);
      if (prog.u.uAtlasSize) gl.uniform3f(prog.u.uAtlasSize, resolved.aw, resolved.al, resolved.ah);
      if (prog.u.uHasOccMips) gl.uniform1i(prog.u.uHasOccMips, !resolved.isAtlasView && gpuTex.hasOccMips ? 1 : 0);
      if (prog.u.uSdfRange) gl.uniform1f(prog.u.uSdfRange, asset.sdfRange);
      if (prog.u.uSdfIsFloat) gl.uniform1f(prog.u.uSdfIsFloat, gpuTex.sdf && gpuTex.sdfIsFloat ? 1.0 : 0.0);
      if (!shadowOnly) {
        if (prog.u.uAoInAlpha) gl.uniform1i(prog.u.uAoInAlpha, asset.aoInAlpha ? 1 : 0);
        if (prog.u.uHasNormTex) gl.uniform1f(prog.u.uHasNormTex, gpuTex.norm ? 1.0 : 0.0);
        if (prog.u.uHasUvTex) gl.uniform1f(prog.u.uHasUvTex, gpuTex.uv ? 1.0 : 0.0);
      }
      bs.boundUniformProg = prog;
      bs.boundUniformAssetId = asset.id;
      bs.boundUniformAssetHash = asset.hash;
    }
    return gpuTex;
  }

  private setInstancePointers(gl: WebGL2RenderingContext, baseInstance: number): void {
    const byteOff = baseInstance * INSTANCE_STRIDE;
    for (let a = 0; a < 6; a++) {
      gl.vertexAttribPointer(1 + a, 4, gl.FLOAT, false, INSTANCE_STRIDE, byteOff + a * 16);
    }
  }

  private uploadWindUniformsToProg(gl: WebGL2RenderingContext, prog: CompiledProg): void {
    if (prog.u.uWindDirStrTime) gl.uniform4fv(prog.u.uWindDirStrTime, this.windDirStrTime);
    if (prog.u.uWindGustParams) gl.uniform4fv(prog.u.uWindGustParams, this.windGustParams);
    if (this.windPusherCountActive > 0) {
      if (prog.u.uPushersPos) gl.uniform4fv(prog.u.uPushersPos, this.windPushersPos);
      if (prog.u.uPushersMeta) gl.uniform4fv(prog.u.uPushersMeta, this.windPushersMeta);
    }
    if (prog.u.uTreadCutHeight) gl.uniform1f(prog.u.uTreadCutHeight, DEFAULT_TREAD_CUT_HEIGHT);
  }

  private uploadShadowUniformsToProg(
    gl: WebGL2RenderingContext,
    prog: CompiledProg,
    shadowOn: boolean,
    world: SceneWorld,
  ): void {
    if (!prog.u.uShadowParams) return;
    if (shadowOn && this.shadowMap.mapSize > 0) {
      const shOpts = world.doc.shadows!;
      gl.uniformMatrix4fv(prog.u.uLightViewProj, false, this.shadowMap.lightViewProj);
      gl.uniform4f(
        prog.u.uShadowParams,
        1.0,
        shOpts.strength ?? 0.55,
        this.shadowMap.texelWorldSize * (shOpts.bias ?? 1.5),
        1.0 / this.shadowMap.mapSize,
      );
    } else {
      if (prog.u.uLightViewProj) gl.uniformMatrix4fv(prog.u.uLightViewProj, false, IDENTITY_MAT4);
      gl.uniform4f(prog.u.uShadowParams, 0.0, 0.0, 0.0, 0.0);
    }
  }

  private uploadEntityFrameUniforms(
    gl: WebGL2RenderingContext,
    ep: CompiledProg,
    world: SceneWorld,
    cw: number,
    ch: number,
    viewProj: Float32Array,
    invViewProj: Float32Array,
    sunDir: Float32Array,
    isParallel: boolean,
    isTransparent: boolean,
    isSolid: boolean,
    styleInt: number,
    splitX: number,
    debugModeInt: number,
    overdrawUnit: number,
    shadowOn: boolean,
  ): void {
    const doc = world.doc;
    if (ep.u.uViewProj) gl.uniformMatrix4fv(ep.u.uViewProj, false, viewProj);
    if (ep.u.uInvViewProj) gl.uniformMatrix4fv(ep.u.uInvViewProj, false, invViewProj);
    if (ep.u.uResolution) gl.uniform2f(ep.u.uResolution, cw, ch);
    if (ep.u.uCamPos) gl.uniform3fv(ep.u.uCamPos, doc.camera.pos);
    if (ep.u.uSunDir) gl.uniform3fv(ep.u.uSunDir, sunDir);
    if (ep.u.uIsParallel) gl.uniform1f(ep.u.uIsParallel, isParallel ? 1.0 : 0.0);
    if (ep.u.uSplitX) gl.uniform1f(ep.u.uSplitX, splitX);
    if (ep.u.uStyle) gl.uniform1i(ep.u.uStyle, styleInt);
    if (ep.u.uShadeStyle) gl.uniform1i(ep.u.uShadeStyle, shadeStyleToInt(doc.lighting.shadeStyle));
    if (ep.u.uTimeOfDay) gl.uniform1f(ep.u.uTimeOfDay, doc.lighting.timeOfDay);
    if (ep.u.uFogDensity) gl.uniform1f(ep.u.uFogDensity, isTransparent || isSolid ? 0.0 : doc.lighting.fogDensity);
    if (ep.u.uMicroRelief) gl.uniform1f(ep.u.uMicroRelief, doc.lighting.microRelief ?? 0.0);
    if (ep.u.uStyleDial) gl.uniform1f(ep.u.uStyleDial, doc.lighting.styleDial ?? 0.0);
    if (ep.u.uDebugOverlay) gl.uniform1i(ep.u.uDebugOverlay, debugModeInt);
    if (ep.u.uOverdrawUnit) gl.uniform1f(ep.u.uOverdrawUnit, overdrawUnit);
    if (ep.u.uTime) gl.uniform1f(ep.u.uTime, doc.time);

    // Wind, shadows, 255 tiled lights, focus cutouts, GPU blink table
    this.uploadWindUniformsToProg(gl, ep);
    this.uploadShadowUniformsToProg(gl, ep, shadowOn, world);
    if (ep.u.uTiledLightCount) gl.uniform1i(ep.u.uTiledLightCount, this.lightGrid.activeCount);

    if (ep.u.uFocusCount) gl.uniform1i(ep.u.uFocusCount, this.focusCountActive);
    if (this.focusCountActive > 0) {
      if (ep.u.uFocusScreen) gl.uniform4fv(ep.u.uFocusScreen, this.focusScreenBuf);
      if (ep.u.uFocusParams) gl.uniform4fv(ep.u.uFocusParams, this.focusParamsBuf);
    }
    if (ep.u.uBlinkCount) gl.uniform1i(ep.u.uBlinkCount, this.blinkCountActive);
    if (this.blinkCountActive > 0 && ep.u.uBlinkTable) {
      gl.uniform4fv(ep.u.uBlinkTable, this.blinkTableBuf);
    }
  }

  private drawEntityBatches(
    world: SceneWorld,
    cw: number,
    ch: number,
    viewProj: Float32Array,
    invViewProj: Float32Array,
    frustum: Float32Array,
    sunDir: Float32Array,
    isParallel: boolean,
    fwdX: number,
    fwdY: number,
    fwdZ: number,
    isTransparent: boolean,
    isSolid: boolean,
    styleInt: number,
    effectiveMode: AAMode,
    splitX: number,
    leftMode: AAMode,
    rightMode: AAMode,
    debugModeInt: number,
    overdrawUnit: number,
    shadowOn: boolean,
    staticHandledByChunks: boolean,
  ): { drawCalls: number; hasOutlinedEntity: boolean; hasEmissive: boolean; visibleCount: number } {
    const gl = this.gl!;
    const doc = world.doc;
    gl.bindVertexArray(this.cubeVao);

    let activeProg: CompiledProg | null = null;
    let uploadedFrameMask = 0;
    const frustumState = this.frustumStateBuf;
    frustumState[0] = -1;
    frustumState[1] = -1;
    frustumState[2] = -1;

    const activateEntityProg = (vIdx: 0 | 1 | 2, useVsFrustum: boolean): CompiledProg => {
      const prog = this.ensureEntityProg(gl, VARIANT_KEYS[vIdx]);
      if (activeProg !== prog) {
        gl.useProgram(prog.program);
        activeProg = prog;
      }
      const bit = 1 << vIdx;
      if ((uploadedFrameMask & bit) === 0) {
        uploadedFrameMask |= bit;
        this.uploadEntityFrameUniforms(
          gl, prog, world, cw, ch, viewProj, invViewProj, sunDir, isParallel,
          isTransparent, isSolid, styleInt, splitX, debugModeInt, overdrawUnit, shadowOn,
        );
      }
      const wantFrust = useVsFrustum ? 1 : 0;
      if (frustumState[vIdx] !== wantFrust) {
        frustumState[vIdx] = wantFrust;
        if (prog.u.uUseVsFrustum) gl.uniform1f(prog.u.uUseVsFrustum, wantFrust);
        if (useVsFrustum && prog.u.uFrustumPlanes) gl.uniform4fv(prog.u.uFrustumPlanes, frustum);
      }
      return prog;
    };

    const splitPx = clamp(Math.ceil(splitX * cw - 0.5), 0, cw);

    const drawClassifiedBatch = (
      asset: VolumeAsset,
      needSdf: boolean,
      needNorm: boolean,
      start: number,
      count: number,
      variant: 0 | 1 | 2,
      splitSdfSide: 0 | 1 | 2,
      useVsFrustum: boolean,
    ): { gpuTex: GpuAssetTex | null; draws: number } => {
      this.setInstancePointers(gl, start);
      if (splitSdfSide === 0) {
        const ep = activateEntityProg(variant, useVsFrustum);
        const gpuTex = this.bindAssetForEntityProg(gl, ep, world, asset, needSdf, needNorm, false);
        gl.drawElementsInstanced(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0, count);
        return { gpuTex, draws: 1 };
      }
      const leftVariant: 0 | 1 | 2 = splitSdfSide === 1 ? 2 : variant;
      const rightVariant: 0 | 1 | 2 = splitSdfSide === 1 ? variant : 2;
      let gpuTex: GpuAssetTex | null = null;
      let draws = 0;
      gl.enable(gl.SCISSOR_TEST);
      if (splitPx > 0) {
        gl.scissor(0, 0, splitPx, ch);
        const lp = activateEntityProg(leftVariant, useVsFrustum);
        gpuTex = this.bindAssetForEntityProg(gl, lp, world, asset, needSdf, needNorm, false);
        gl.drawElementsInstanced(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0, count);
        draws++;
      }
      if (splitPx < cw) {
        gl.scissor(splitPx, 0, cw - splitPx, ch);
        const rp = activateEntityProg(rightVariant, useVsFrustum);
        gpuTex = this.bindAssetForEntityProg(gl, rp, world, asset, needSdf, needNorm, false);
        gl.drawElementsInstanced(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0, count);
        draws++;
      }
      gl.disable(gl.SCISSOR_TEST);
      return { gpuTex, draws };
    };

    const maxSamples = debugModeInt >= 4
      ? 1
      : this.isMobile && this.aaQuality !== "ultra"
        ? Math.min(doc.samples, 4)
        : doc.samples;
    if (debugModeInt < 4) this.lastSamples = maxSamples;

    let drawCalls = 0;
    let hasOutlinedEntity = false;
    let hasEmissive = false;
    let visibleCount = 0;
    this.resetBoundAssetState();

    // 1. Immutable Static Chunk STATIC_DRAW VBOs (0 B/frame uploaded, GPU VS frustum culled!)
    if (staticHandledByChunks && this.staticBatches.length > 0) {
      const camX = doc.camera.pos[0];
      const camY = doc.camera.pos[1];
      const camZ = doc.camera.pos[2];
      const visChunks = this.visibleStaticBatches;
      visChunks.length = 0;

      for (let i = 0; i < this.staticBatches.length; i++) {
        const b = this.staticBatches[i];
        if (!sphereInFrustum(frustum, b.cx, b.cy, b.cz, b.boundR)) continue;
        const dx = b.cx - camX;
        const dy = b.cy - camY;
        const dz = b.cz - camZ;
        b.sortKey = isParallel ? (dx * fwdX + dy * fwdY + dz * fwdZ) : Math.hypot(dx, dy, dz);
        visChunks.push(b);
      }

      if (visChunks.length > 0) {
        if (this.instanceBatching === "aggressive") {
          visChunks.sort((a, b) => {
            if (a.variant !== b.variant) return a.variant - b.variant;
            if (a.splitSdfSide !== b.splitSdfSide) return a.splitSdfSide - b.splitSdfSide;
            if (a.backingKey !== b.backingKey) return a.backingKey < b.backingKey ? -1 : 1;
            return b.sortKey - a.sortKey;
          });
        } else {
          visChunks.sort((a, b) => b.sortKey - a.sortKey);
        }

        gl.bindBuffer(gl.ARRAY_BUFFER, this.staticVbo);

        for (let i = 0; i < visChunks.length; i++) {
          const b = visChunks[i];
          const res = drawClassifiedBatch(
            b.asset, b.needSdf, b.needNorm, b.start, b.count, b.variant, b.splitSdfSide, true,
          );
          if (b.hasOutlined) hasOutlinedEntity = true;
          if (b.hasEmissiveBoost && res.gpuTex?.hasEmissiveVoxels) hasEmissive = true;
          drawCalls += res.draws;
          visibleCount += b.count;
        }
      }
    }

    // 2. Dynamic Entities: pack ALL batches sequentially -> ONE single STREAM_DRAW upload per frame!
    const visibleList = this.visibleActive;
    const dynCount = visibleList.length;
    if (dynCount > 0) {
      this.ensureInstanceCapacity(dynCount);
      const ib = this.instanceBuf;
      const styleDial = doc.lighting.styleDial ?? 0.0;
      let totalPacked = 0;
      this.dynamicBatchCount = 0;

      for (let vi = 0; vi < dynCount; ) {
        const leadSlot = visibleList[vi];
        const leadAsset = leadSlot.asset;
        let runEnd = vi + 1;
        if (this.instanceBatching !== "off") {
          while (
            runEnd < dynCount &&
            visibleList[runEnd].asset.id === leadAsset.id &&
            visibleList[runEnd].asset.hash === leadAsset.hash &&
            visibleList[runEnd].variant === leadSlot.variant &&
            visibleList[runEnd].splitSdfSide === leadSlot.splitSdfSide
          ) {
            runEnd++;
          }
        }

        const batchStart = totalPacked;
        let runNeedSdf = false;
        let runNeedNorm = !leadAsset.hasExactSdf || styleDial >= 0.88;

        for (let k = vi; k < runEnd; k++) {
          const { ent, dist, entityIndex } = visibleList[k];
          if (ent.outline !== false) hasOutlinedEntity = true;

          const mA = aaModeToInt(doc.splitCompare.enabled ? leftMode : ent.aaMode ?? effectiveMode);
          const mB = aaModeToInt(doc.splitCompare.enabled ? rightMode : ent.aaMode ?? effectiveMode);
          if (mA === 2 || mB === 2) runNeedSdf = true;
          if ((mA !== 2 || mB !== 2) && (!leadAsset.aoInAlpha || (ent.normalSmoothness ?? -1) !== 0)) {
            runNeedNorm = true;
          }

          const isHero = isParallel || ent.aaPriority === "hero" || ent.tag === "player" || dist < 44;
          const entSamples = debugModeInt >= 4 ? 1 : isHero ? maxSamples : dist < 96 ? Math.min(maxSamples, 2) : 1;
          const selfShBit = doc.lighting.selfShadow && ent.receiveSelfShadow !== false && isHero ? 1 : 0;

          this.packInstanceRecord(
            world, ent, entityIndex, ib, totalPacked * INSTANCE_FLOATS, mA, mB, selfShBit, entSamples,
          );
          totalPacked++;
        }

        const batchLen = totalPacked - batchStart;
        if (batchLen > 0) {
          let b = this.dynamicBatchPool[this.dynamicBatchCount];
          if (!b) {
            b = {
              start: batchStart,
              count: batchLen,
              asset: leadAsset,
              needSdf: runNeedSdf,
              needNorm: runNeedNorm,
              variant: leadSlot.variant,
              splitSdfSide: leadSlot.splitSdfSide,
              shadowVariant: leadSlot.shadowVariant,
            };
            this.dynamicBatchPool[this.dynamicBatchCount] = b;
          } else {
            b.start = batchStart;
            b.count = batchLen;
            b.asset = leadAsset;
            b.needSdf = runNeedSdf;
            b.needNorm = runNeedNorm;
            b.variant = leadSlot.variant;
            b.splitSdfSide = leadSlot.splitSdfSide;
            b.shadowVariant = leadSlot.shadowVariant;
          }
          this.dynamicBatchCount++;
        }
        vi = runEnd;
      }

      if (totalPacked > 0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceVbo);
        // Single orphan + upload for all dynamic batches -> zero pipeline stalls & zero .subarray() alloc!
        gl.bufferData(gl.ARRAY_BUFFER, ib, gl.STREAM_DRAW, 0, totalPacked * INSTANCE_FLOATS);

        for (let bi = 0; bi < this.dynamicBatchCount; bi++) {
          const b = this.dynamicBatchPool[bi];
          const res = drawClassifiedBatch(
            b.asset, b.needSdf, b.needNorm, b.start, b.count, b.variant, b.splitSdfSide, false,
          );
          if (res.gpuTex?.hasEmissiveVoxels) {
            for (let k = b.start; k < b.start + b.count; k++) {
              if (ib[k * INSTANCE_FLOATS + 11] > 0.01) {
                hasEmissive = true;
                break;
              }
            }
          }
          drawCalls += res.draws;
        }
        visibleCount += totalPacked;
      }
    }

    return { drawCalls, hasOutlinedEntity, hasEmissive, visibleCount };
  }

  private renderShadowMapPass(
    world: SceneWorld,
    effectiveMode: AAMode,
    staticHandledByChunks: boolean,
  ): number {
    const gl = this.gl!;
    const doc = world.doc;
    const shOpts = doc.shadows!;
    this.shadowMap.beginPass(
      gl,
      doc.camera.target,
      this.postSunDirTuple,
      shOpts.extent ?? 42,
      this.aaQuality,
    );

    const lightVp = this.shadowMap.lightViewProj;
    const invLightVp = mat4Invert(lightVp, this.invLightViewProjMat);
    const lightFrustum = extractFrustumPlanes(lightVp, this.lightFrustumPlanes);
    const mapSize = this.shadowMap.mapSize;
    const styleDialHigh = (doc.lighting.styleDial ?? 0.0) >= 0.88;

    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.FRONT);
    gl.bindVertexArray(this.cubeVao);

    let activeShadowProg: CompiledProg | null = null;
    let uploadedShadowMask = 0;
    const frustumState = this.frustumStateBuf;
    frustumState[0] = -1;
    frustumState[1] = -1;
    frustumState[2] = -1;

    const activateShadowProg = (vIdx: 0 | 1 | 2, useVsFrustum: boolean): CompiledProg => {
      const sp = this.ensureShadowProg(gl, VARIANT_KEYS[vIdx]);
      if (activeShadowProg !== sp) {
        gl.useProgram(sp.program);
        activeShadowProg = sp;
      }
      const bit = 1 << vIdx;
      if ((uploadedShadowMask & bit) === 0) {
        uploadedShadowMask |= bit;
        if (sp.u.uViewProj) gl.uniformMatrix4fv(sp.u.uViewProj, false, lightVp);
        if (sp.u.uInvViewProj) gl.uniformMatrix4fv(sp.u.uInvViewProj, false, invLightVp);
        if (sp.u.uResolution) gl.uniform2f(sp.u.uResolution, mapSize, mapSize);
        this.uploadWindUniformsToProg(gl, sp);
      }
      const wantFrust = useVsFrustum ? 1 : 0;
      if (frustumState[vIdx] !== wantFrust) {
        frustumState[vIdx] = wantFrust;
        if (sp.u.uUseVsFrustum) gl.uniform1f(sp.u.uUseVsFrustum, wantFrust);
        if (useVsFrustum && sp.u.uFrustumPlanes) gl.uniform4fv(sp.u.uFrustumPlanes, lightFrustum);
      }
      return sp;
    };

    let drawCalls = 0;
    this.resetBoundAssetState();

    // 1. Static shadow-casting chunks culled against light ortho frustum (0 B/frame upload!)
    if (staticHandledByChunks && this.staticBatches.length > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.staticVbo);

      for (let i = 0; i < this.staticBatches.length; i++) {
        const b = this.staticBatches[i];
        if (!sphereInFrustum(lightFrustum, b.cx, b.cy, b.cz, b.boundR)) continue;
        const sp = activateShadowProg(b.shadowVariant, true);
        this.bindAssetForEntityProg(gl, sp, world, b.asset, b.needSdf, false, true);
        this.setInstancePointers(gl, b.start);
        gl.drawElementsInstanced(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0, b.count);
        drawCalls++;
      }
    }

    // 2. Dynamic / mover shadow casters inside light ortho frustum
    const ents = doc.entities;
    const grid = world.getStaticGrid();
    const visibleList = this.visibleActive;
    visibleList.length = 0;
    let slotIdx = 0;
    const camPos = doc.camera.pos;

    if (staticHandledByChunks) {
      const movers = grid.movers;
      const mc = grid.moverCount;
      for (let mi = 0; mi < mc; mi++) {
        const idx = movers[mi];
        const ent = ents[idx];
        if (ent.castShadow === false) continue;
        slotIdx = this.tryAddVisibleEntity(
          world, ent, idx, lightFrustum, camPos[0], camPos[1], camPos[2], true, 0, -1, 0, slotIdx,
        );
      }
    } else {
      for (let i = 0; i < ents.length; i++) {
        const ent = ents[i];
        if (ent.castShadow === false) continue;
        slotIdx = this.tryAddVisibleEntity(
          world, ent, i, lightFrustum, camPos[0], camPos[1], camPos[2], true, 0, -1, 0, slotIdx,
        );
      }
    }

    if (visibleList.length > 0) {
      for (let i = 0; i < visibleList.length; i++) {
        const slot = visibleList[i];
        const m = aaModeToInt(slot.ent.aaMode ?? effectiveMode);
        const cls = classifyEntityBatch(m, m, styleDialHigh, entityNeedsBent(slot.ent));
        slot.shadowVariant = cls.shadowVariant;
      }
      visibleList.sort((a, b) => {
        if (a.shadowVariant !== b.shadowVariant) return a.shadowVariant - b.shadowVariant;
        return a.asset.id < b.asset.id ? -1 : a.asset.id > b.asset.id ? 1 : 0;
      });
      this.ensureInstanceCapacity(visibleList.length);
      const ib = this.instanceBuf;
      let totalPacked = 0;
      this.dynamicBatchCount = 0;

      for (let vi = 0; vi < visibleList.length; ) {
        const leadSlot = visibleList[vi];
        const leadAsset = leadSlot.asset;
        let runEnd = vi + 1;
        while (
          runEnd < visibleList.length &&
          visibleList[runEnd].asset.id === leadAsset.id &&
          visibleList[runEnd].asset.hash === leadAsset.hash &&
          visibleList[runEnd].shadowVariant === leadSlot.shadowVariant
        ) {
          runEnd++;
        }
        const batchStart = totalPacked;
        let runNeedSdf = leadSlot.shadowVariant === 2;
        for (let k = vi; k < runEnd; k++) {
          const { ent, entityIndex } = visibleList[k];
          const m = aaModeToInt(ent.aaMode ?? effectiveMode);
          if (m === 2) runNeedSdf = true;
          this.packInstanceRecord(world, ent, entityIndex, ib, totalPacked * INSTANCE_FLOATS, m, m, 0, 1);
          totalPacked++;
        }
        const batchLen = totalPacked - batchStart;
        if (batchLen > 0) {
          let b = this.dynamicBatchPool[this.dynamicBatchCount];
          if (!b) {
            b = {
              start: batchStart,
              count: batchLen,
              asset: leadAsset,
              needSdf: runNeedSdf,
              needNorm: false,
              variant: leadSlot.shadowVariant,
              splitSdfSide: 0,
              shadowVariant: leadSlot.shadowVariant,
            };
            this.dynamicBatchPool[this.dynamicBatchCount] = b;
          } else {
            b.start = batchStart;
            b.count = batchLen;
            b.asset = leadAsset;
            b.needSdf = runNeedSdf;
            b.needNorm = false;
            b.variant = leadSlot.shadowVariant;
            b.splitSdfSide = 0;
            b.shadowVariant = leadSlot.shadowVariant;
          }
          this.dynamicBatchCount++;
        }
        vi = runEnd;
      }

      if (totalPacked > 0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceVbo);
        gl.bufferData(gl.ARRAY_BUFFER, ib, gl.STREAM_DRAW, 0, totalPacked * INSTANCE_FLOATS);
        for (let bi = 0; bi < this.dynamicBatchCount; bi++) {
          const b = this.dynamicBatchPool[bi];
          const sp = activateShadowProg(b.shadowVariant, false);
          this.bindAssetForEntityProg(gl, sp, world, b.asset, b.needSdf, false, true);
          this.setInstancePointers(gl, b.start);
          gl.drawElementsInstanced(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0, b.count);
          drawCalls++;
        }
      }
    }

    // 3. Animated swaying foliage shadow silhouettes
    if (doc.foliageFields && doc.foliageFields.length > 0) {
      drawCalls += this.foliagePass.renderShadowDepth(gl, doc.foliageFields, {
        lightViewProj: lightVp,
        time: doc.time,
        wind: doc.wind,
        pushers: doc.pushers,
        treadCutHeight: DEFAULT_TREAD_CUT_HEIGHT,
        resolveAsset: (assetId) => {
          const a = world.getAsset(assetId);
          if (!a) return null;
          const res = this.resolveBackingAssetGPU(world, a, false, false);
          return { asset: a, albedoTex: res.gpuTex.albedo };
        },
      });
    }

    this.shadowMap.endPass(gl);
    return drawCalls;
  }

  private runOverdrawPass(
    world: SceneWorld,
    cw: number,
    ch: number,
    viewProj: Float32Array,
    invViewProj: Float32Array,
    frustum: Float32Array,
    sunDir: Float32Array,
    isParallel: boolean,
    fwdX: number,
    fwdY: number,
    fwdZ: number,
    isTransparent: boolean,
    isSolid: boolean,
    styleInt: number,
    effectiveMode: AAMode,
    splitX: number,
    leftMode: AAMode,
    rightMode: AAMode,
    staticHandledByChunks: boolean,
  ): { tex: WebGLTexture; fbo: WebGLFramebuffer; unit: number; exact: boolean; drawCalls: number; visibleCount: number } {
    const gl = this.gl!;
    const od = this.ensureOverdrawFbo(cw, ch);
    this.shadowMap.bind(gl, 5);
    this.lightGrid.bind(gl, 6, 7);
    gl.viewport(0, 0, cw, ch);
    gl.bindFramebuffer(gl.FRAMEBUFFER, od.fbo);
    gl.clearDepth(1.0);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.FRONT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);

    // Channel R: fragments written (passes voxel DDA hit + depth test)
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    const writtenRes = this.drawEntityBatches(
      world, cw, ch, viewProj, invViewProj, frustum, sunDir, isParallel, fwdX, fwdY, fwdZ,
      isTransparent, isSolid, styleInt, effectiveMode, splitX, leftMode, rightMode, 4, od.unit,
      false, staticHandledByChunks,
    );

    // Channel G: fragments covered (all rasterized OBB proxy fragments, depth test disabled)
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    this.drawEntityBatches(
      world, cw, ch, viewProj, invViewProj, frustum, sunDir, isParallel, fwdX, fwdY, fwdZ,
      isTransparent, isSolid, styleInt, effectiveMode, splitX, leftMode, rightMode, 5, od.unit,
      false, staticHandledByChunks,
    );
    gl.depthMask(true);

    return { ...od, drawCalls: writtenRes.drawCalls, visibleCount: writtenRes.visibleCount };
  }

  private make3DTex(
    gl: WebGL2RenderingContext,
    w: number,
    l: number,
    h: number,
    intFmt: number,
    fmt: number,
    data: Uint8Array,
    filter: number,
  ): WebGLTexture {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_3D, t);
    gl.texImage3D(gl.TEXTURE_3D, 0, intFmt, w, l, h, 0, fmt, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_BASE_LEVEL, 0);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAX_LEVEL, 0);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
    return t;
  }

  private make3DAlbedoTex(
    gl: WebGL2RenderingContext,
    w: number,
    l: number,
    h: number,
    rgbaData: Uint8Array,
    buildOccMips: boolean,
  ): { tex: WebGLTexture; hasOccMips: boolean; extraBytes: number } {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_3D, t);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, w, l, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, rgbaData);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);

    if (buildOccMips && w >= 4 && l >= 4 && h >= 4) {
      const mips = buildOccupancyMips3D(rgbaData, w, l, h);
      gl.texImage3D(
        gl.TEXTURE_3D, 1, gl.RGBA8,
        mips.mip1Dims[0], mips.mip1Dims[1], mips.mip1Dims[2],
        0, gl.RGBA, gl.UNSIGNED_BYTE, mips.mip1,
      );
      gl.texImage3D(
        gl.TEXTURE_3D, 2, gl.RGBA8,
        mips.mip2Dims[0], mips.mip2Dims[1], mips.mip2Dims[2],
        0, gl.RGBA, gl.UNSIGNED_BYTE, mips.mip2,
      );
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_BASE_LEVEL, 0);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAX_LEVEL, 2);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      return { tex: t, hasOccMips: true, extraBytes: mips.mip1.byteLength + mips.mip2.byteLength };
    }

    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_BASE_LEVEL, 0);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAX_LEVEL, 0);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return { tex: t, hasOccMips: false, extraBytes: 0 };
  }

  private make3DTexF16(
    gl: WebGL2RenderingContext,
    w: number,
    l: number,
    h: number,
    data: Float32Array,
  ): WebGLTexture {
    const f16 = float32ToFloat16Array(data);
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_3D, t);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.R16F, w, l, h, 0, gl.RED, gl.HALF_FLOAT, f16);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_BASE_LEVEL, 0);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAX_LEVEL, 0);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
    return t;
  }

  private uploadSdfTex(gl: WebGL2RenderingContext, asset: VolumeAsset): { tex: WebGLTexture; isFloat: boolean } | null {
    const voxels = asset.w * asset.l * asset.h;
    if (asset.hasExactSdf && asset.sdfF32.length >= voxels) {
      return { tex: this.make3DTexF16(gl, asset.w, asset.l, asset.h, asset.sdfF32), isFloat: true };
    }
    if (asset.sdfU8.length >= voxels) {
      return {
        tex: this.make3DTex(gl, asset.w, asset.l, asset.h, gl.R8, gl.RED, asset.sdfU8, gl.LINEAR),
        isFloat: false,
      };
    }
    return null;
  }

  private uploadEmisMatTex(gl: WebGL2RenderingContext, asset: VolumeAsset): WebGLTexture {
    const voxels = asset.w * asset.l * asset.h;
    const emisData = asset.emisU8.length >= voxels ? asset.emisU8 : new Uint8Array(voxels);
    if (asset.materialU8 && asset.materialU8.length === emisData.length) {
      const n = emisData.length;
      const rg = new Uint8Array(n * 2);
      for (let i = 0; i < n; i++) {
        rg[i * 2] = emisData[i];
        rg[i * 2 + 1] = asset.materialU8[i];
      }
      return this.make3DTex(gl, asset.w, asset.l, asset.h, gl.RG8, gl.RG, rg, gl.NEAREST);
    }
    return this.make3DTex(gl, asset.w, asset.l, asset.h, gl.R8, gl.RED, emisData, gl.NEAREST);
  }

  private packPointLights(world: SceneWorld): number {
    const pLights = world.doc.lighting.pointLights;
    const pCount = pLights ? Math.min(pLights.length, 16) : 0;
    if (pCount > 0 && pLights) {
      for (let i = 0; i < pCount; i++) {
        const l = pLights[i];
        const b = i * 4;
        const inten = l.intensity ?? 1.0;
        this.pointLightPosBuf[b + 0] = l.pos[0];
        this.pointLightPosBuf[b + 1] = l.pos[1];
        this.pointLightPosBuf[b + 2] = l.pos[2];
        this.pointLightPosBuf[b + 3] = Math.max(0.1, l.radius);
        this.pointLightColBuf[b + 0] = Math.pow(l.color[0] / 255, 2.2) * inten;
        this.pointLightColBuf[b + 1] = Math.pow(l.color[1] / 255, 2.2) * inten;
        this.pointLightColBuf[b + 2] = Math.pow(l.color[2] / 255, 2.2) * inten;
        this.pointLightColBuf[b + 3] = l.dir ? (l.spotCos ?? 0.80) : -1.0;
        if (l.dir) {
          const dLen = Math.hypot(l.dir[0], l.dir[1], l.dir[2]) || 1;
          this.pointLightDirBuf[b + 0] = l.dir[0] / dLen;
          this.pointLightDirBuf[b + 1] = l.dir[1] / dLen;
          this.pointLightDirBuf[b + 2] = l.dir[2] / dLen;
          this.pointLightDirBuf[b + 3] = l.spotSoft ?? 0.14;
        } else {
          this.pointLightDirBuf[b + 0] = 0;
          this.pointLightDirBuf[b + 1] = -1;
          this.pointLightDirBuf[b + 2] = 0;
          this.pointLightDirBuf[b + 3] = 0.14;
        }
      }
    }
    return pCount;
  }

  private uploadPointLightsUniforms(gl: WebGL2RenderingContext, prog: CompiledProg, pCount: number): void {
    if (!prog.u.uPointLightCount) return;
    gl.uniform1i(prog.u.uPointLightCount, pCount);
    if (pCount > 0) {
      if (prog.u.uPointLights) gl.uniform4fv(prog.u.uPointLights, this.pointLightPosBuf);
      if (prog.u.uPointLightCols) gl.uniform4fv(prog.u.uPointLightCols, this.pointLightColBuf);
      if (prog.u.uPointLightDirs) gl.uniform4fv(prog.u.uPointLightDirs, this.pointLightDirBuf);
    }
  }

  private packFocusCutouts(
    world: SceneWorld,
    viewProj: Float32Array,
    cw: number,
    ch: number,
  ): number {
    const cutouts = world.doc.focusCutouts;
    if (!cutouts || cutouts.length === 0) return 0;
    const count = Math.min(cutouts.length, 8);
    const rX = this.camRightTuple[0], rY = this.camRightTuple[1], rZ = this.camRightTuple[2];
    const uX = this.camUpTuple[0], uY = this.camUpTuple[1], uZ = this.camUpTuple[2];
    const ents = world.doc.entities;
    let active = 0;

    for (let i = 0; i < count; i++) {
      const fc = cutouts[i];
      const cx = fc.pos[0];
      const cy = fc.pos[1];
      const cz = fc.pos[2];
      const clipX = viewProj[0] * cx + viewProj[4] * cy + viewProj[8] * cz + viewProj[12];
      const clipY = viewProj[1] * cx + viewProj[5] * cy + viewProj[9] * cz + viewProj[13];
      const clipZ = viewProj[2] * cx + viewProj[6] * cy + viewProj[10] * cz + viewProj[14];
      const clipW = viewProj[3] * cx + viewProj[7] * cy + viewProj[11] * cz + viewProj[15];
      if (clipW <= 1e-4) continue;

      const invW = 1 / clipW;
      const ndcX = clipX * invW;
      const ndcY = clipY * invW;
      const ndcZ = clipZ * invW;
      const pxX = (ndcX * 0.5 + 0.5) * cw;
      const pxY = (ndcY * 0.5 + 0.5) * ch;
      const depth01 = clamp(ndcZ * 0.5 + 0.5, 0.0, 1.0);

      const rad = Math.max(fc.radius ?? 1.6, 0.05);
      const hh = Math.max(fc.halfHeight ?? 2.2, 0.05);

      const rxW = cx + rX * rad;
      const ryW = cy + rY * rad;
      const rzW = cz + rZ * rad;
      const rClipW = Math.max(viewProj[3] * rxW + viewProj[7] * ryW + viewProj[11] * rzW + viewProj[15], 1e-4);
      const rPxX = ((viewProj[0] * rxW + viewProj[4] * ryW + viewProj[8] * rzW + viewProj[12]) / rClipW * 0.5 + 0.5) * cw;
      const rPxY = ((viewProj[1] * rxW + viewProj[5] * ryW + viewProj[9] * rzW + viewProj[13]) / rClipW * 0.5 + 0.5) * ch;
      const rxPx = Math.max(Math.hypot(rPxX - pxX, rPxY - pxY), 6.0);

      const uxW = cx + uX * hh;
      const uyW = cy + uY * hh;
      const uzW = cz + uZ * hh;
      const uClipW = Math.max(viewProj[3] * uxW + viewProj[7] * uyW + viewProj[11] * uzW + viewProj[15], 1e-4);
      const uPxX = ((viewProj[0] * uxW + viewProj[4] * uyW + viewProj[8] * uzW + viewProj[12]) / uClipW * 0.5 + 0.5) * cw;
      const uPxY = ((viewProj[1] * uxW + viewProj[5] * uyW + viewProj[9] * uzW + viewProj[13]) / uClipW * 0.5 + 0.5) * ch;
      const ryPx = Math.max(Math.hypot(uPxX - pxX, uPxY - pxY), 6.0);

      let excludeObjId = -1.0;
      if (fc.excludeEntityId) {
        for (let ei = 0; ei < ents.length; ei++) {
          if (ents[ei].id === fc.excludeEntityId) {
            excludeObjId = entityObjIdNorm(ei);
            break;
          }
        }
      }

      const b = active * 4;
      this.focusScreenBuf[b + 0] = pxX;
      this.focusScreenBuf[b + 1] = pxY;
      this.focusScreenBuf[b + 2] = depth01;
      this.focusScreenBuf[b + 3] = rxPx;
      this.focusParamsBuf[b + 0] = ryPx;
      this.focusParamsBuf[b + 1] = clamp(fc.innerKeep ?? 0.25, 0.0, 1.0);
      this.focusParamsBuf[b + 2] = fc.mode === "smooth" ? 1.0 : 0.0;
      this.focusParamsBuf[b + 3] = excludeObjId;
      active++;
    }
    return active;
  }

  private packBlinkTable(world: SceneWorld): number {
    const table = world.doc.blinkTable;
    if (!table || table.length === 0) return 0;
    const count = Math.min(table.length, 16);
    for (let i = 0; i < count; i++) {
      const r = table[i];
      const b = i * 4;
      this.blinkTableBuf[b + 0] = Math.max(0.0, r.period);
      this.blinkTableBuf[b + 1] = r.phase ?? 0.0;
      this.blinkTableBuf[b + 2] = clamp(r.dutyCycle ?? 0.5, 0.0, 1.0);
      this.blinkTableBuf[b + 3] = clamp(r.offDim ?? 0.12, 0.0, 1.0);
    }
    return count;
  }

  private ensureAssetGPU(
    asset: VolumeAsset,
    needSdf: boolean,
    needNorm: boolean,
    isAtlasBacking = false,
  ): GpuAssetTex {
    const gl = this.gl!;
    const voxels = asset.w * asset.l * asset.h;
    const existing = this.assetCache.get(asset.id);
    if (existing && existing.hash === asset.hash) {
      if (needSdf && !existing.sdf) {
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        const up = this.uploadSdfTex(gl, asset);
        if (up) {
          existing.sdf = up.tex;
          existing.sdfIsFloat = up.isFloat;
          const addBytes = voxels * (up.isFloat ? 2 : 1);
          existing.bytes += addBytes;
          this.assetBytes += addBytes;
        }
      }
      if (needNorm && !existing.norm && asset.normAo.length >= voxels * 4) {
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        existing.norm = this.make3DTex(gl, asset.w, asset.l, asset.h, gl.RGBA8, gl.RGBA, asset.normAo, gl.LINEAR);
        const addBytes = voxels * 4;
        existing.bytes += addBytes;
        this.assetBytes += addBytes;
      }
      return existing;
    }
    if (existing) {
      gl.deleteTexture(existing.albedo);
      if (existing.sdf) gl.deleteTexture(existing.sdf);
      if (existing.norm) gl.deleteTexture(existing.norm);
      gl.deleteTexture(existing.emis);
      if (existing.uv) gl.deleteTexture(existing.uv);
      this.assetBytes = Math.max(0, this.assetBytes - existing.bytes);
    }

    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    const upSdf = needSdf ? this.uploadSdfTex(gl, asset) : null;
    const normTex = needNorm && asset.normAo.length >= voxels * 4
      ? this.make3DTex(gl, asset.w, asset.l, asset.h, gl.RGBA8, gl.RGBA, asset.normAo, gl.LINEAR)
      : null;
    const uvTex = asset.uvPhaseU8 && asset.uvPhaseU8.length === voxels * 4
      ? this.make3DTex(gl, asset.w, asset.l, asset.h, gl.RGBA8, gl.RGBA, asset.uvPhaseU8, gl.LINEAR)
      : null;
    const rgbaData = asset.rgba.length >= voxels * 4 ? asset.rgba : new Uint8Array(voxels * 4);
    const buildMips = !isAtlasBacking && !asset.atlasId && asset.provenance?.source !== "volume-atlas";
    const albedoRes = this.make3DAlbedoTex(gl, asset.w, asset.l, asset.h, rgbaData, buildMips);
    const emisHasMat = Boolean(asset.materialU8 && asset.materialU8.length === voxels && asset.emisU8.length === voxels);
    const hasEmissiveVoxels = scanEmissiveBytes(asset.emisU8);

    let bytes = voxels * 4 + albedoRes.extraBytes;
    bytes += voxels * (emisHasMat ? 2 : 1);
    if (upSdf) bytes += voxels * (upSdf.isFloat ? 2 : 1);
    if (normTex) bytes += voxels * 4;
    if (uvTex) bytes += voxels * 4;

    const entry: GpuAssetTex = {
      hash: asset.hash,
      w: asset.w,
      l: asset.l,
      h: asset.h,
      albedo: albedoRes.tex,
      sdf: upSdf ? upSdf.tex : null,
      sdfIsFloat: upSdf ? upSdf.isFloat : false,
      norm: normTex,
      emis: this.uploadEmisMatTex(gl, asset),
      emisHasMat,
      uv: uvTex,
      hasOccMips: albedoRes.hasOccMips,
      hasEmissiveVoxels,
      bytes,
    };
    this.assetCache.set(asset.id, entry);
    this.assetBytes += bytes;
    return entry;
  }

  private ensureInstanceCapacity(count: number): void {
    if (count <= this.instanceCapacity) return;
    let cap = this.instanceCapacity;
    while (cap < count) cap *= 2;
    this.instanceCapacity = cap;
    this.instanceBuf = new Float32Array(cap * INSTANCE_FLOATS);
  }

  private resolveCameraBasis(camMode: string, invViewProj: Float32Array): void {
    if (camMode !== "oblique") {
      const vm = this.viewMat;
      this.camRightTuple[0] = vm[0]; this.camRightTuple[1] = vm[4]; this.camRightTuple[2] = vm[8];
      this.camUpTuple[0] = vm[1];    this.camUpTuple[1] = vm[5];    this.camUpTuple[2] = vm[9];
      this.camFwdTuple[0] = -vm[2];  this.camFwdTuple[1] = -vm[6];  this.camFwdTuple[2] = -vm[10];
      return;
    }
    const nearC = mat4TransformPoint(invViewProj, [0, 0, -1]);
    const farC = mat4TransformPoint(invViewProj, [0, 0, 1]);
    const pL = mat4TransformPoint(invViewProj, [-1, 0, 0]);
    const pR = mat4TransformPoint(invViewProj, [1, 0, 0]);
    const pB = mat4TransformPoint(invViewProj, [0, -1, 0]);
    const pT = mat4TransformPoint(invViewProj, [0, 1, 0]);
    const r = vec3Norm(vec3Sub(pR, pL));
    const u = vec3Norm(vec3Sub(pT, pB));
    const f = vec3Norm(vec3Sub(farC, nearC));
    this.camRightTuple[0] = r[0]; this.camRightTuple[1] = r[1]; this.camRightTuple[2] = r[2];
    this.camUpTuple[0] = u[0];    this.camUpTuple[1] = u[1];    this.camUpTuple[2] = u[2];
    this.camFwdTuple[0] = f[0];   this.camFwdTuple[1] = f[1];   this.camFwdTuple[2] = f[2];
  }

  /** Resize canvas cleanly respecting container CSS size (cached via ResizeObserver), DPR cap, and adaptive mobile DRS. */
  resizeToDisplay(cssWidth?: number, cssHeight?: number): void {
    let cwCss: number;
    let chCss: number;
    if (cssWidth !== undefined && cssHeight !== undefined) {
      cwCss = Math.max(1, cssWidth);
      chCss = Math.max(1, cssHeight);
      this.cachedCssW = cwCss;
      this.cachedCssH = chCss;
    } else {
      if (this.cachedCssW <= 0 || this.cachedCssH <= 0 || !this.resizeObserver) {
        const rect = this.canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          this.cachedCssW = rect.width;
          this.cachedCssH = rect.height;
        }
      }
      cwCss = Math.max(1, cssWidth ?? (this.cachedCssW || this.canvas.clientWidth || this.canvas.width));
      chCss = Math.max(1, cssHeight ?? (this.cachedCssH || this.canvas.clientHeight || this.canvas.height));
    }
    const rawDpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    const effDpr = Math.min(rawDpr, this.maxDpr) * this.drsScale;
    this.lastDpr = effDpr;
    const w = Math.max(64, Math.round(cwCss * effDpr));
    const h = Math.max(64, Math.round(chCss * effDpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  render(world: SceneWorld): void {
    if (!this.ready || !this.gl) return;
    const t0 = performance.now();
    if (this.lastRenderStart > 0) {
      const gap = t0 - this.lastRenderStart;
      if (gap > 2 && gap < 250) {
        this.rollingCadenceMs = this.rollingCadenceMs * 0.85 + gap * 0.15;
      }
    }
    this.lastRenderStart = t0;
    const gl = this.gl;
    const doc = world.doc;

    if (this.timerExt && this.activeTimerQueries.length > 0) {
      const disjoint = gl.getParameter(this.timerExt.GPU_DISJOINT_EXT);
      while (this.activeTimerQueries.length > 0) {
        const q = this.activeTimerQueries[0];
        const available = gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE);
        if (!available) break;
        this.activeTimerQueries.shift();
        if (!disjoint) {
          const ns = gl.getQueryParameter(q, gl.QUERY_RESULT) as number;
          const ms = ns / 1e6;
          this.rollingGpuMs = this.rollingGpuMs === undefined ? ms : this.rollingGpuMs * 0.85 + ms * 0.15;
        }
        gl.deleteQuery(q);
      }
    }
    let curGpuQuery: WebGLQuery | null = null;
    if (this.timerExt && this.activeTimerQueries.length < 4) {
      curGpuQuery = gl.createQuery();
      if (curGpuQuery) gl.beginQuery(this.timerExt.TIME_ELAPSED_EXT, curGpuQuery);
    }

    this.resizeToDisplay();
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    this.ensureFBOs(cw, ch);

    const aspect = cw / Math.max(ch, 1);
    const cam = doc.camera;
    const isParallel = cam.mode === "ortho" || cam.mode === "oblique";
    const viewProj = computeCameraViewProj(cam, aspect, this.viewMat, this.projMat, this.viewProjMat);
    const invViewProj = mat4Invert(viewProj, this.invViewProjMat);
    const frustum = extractFrustumPlanes(viewProj, this.frustumPlanes);
    this.resolveCameraBasis(cam.mode, invViewProj);

    const fxRaw = cam.target[0] - cam.pos[0];
    const fyRaw = cam.target[1] - cam.pos[1];
    const fzRaw = cam.target[2] - cam.pos[2];
    const fInv = 1 / (Math.hypot(fxRaw, fyRaw, fzRaw) || 1);
    const fwdX = fxRaw * fInv;
    const fwdY = fyRaw * fInv;
    const fwdZ = fzRaw * fInv;

    const az = (doc.lighting.sunAzimuthDeg * Math.PI) / 180;
    const el = (doc.lighting.sunElevationDeg * Math.PI) / 180;
    const sunDir = this.sunDirBuf;
    sunDir[0] = Math.cos(az) * Math.cos(el);
    sunDir[1] = Math.sin(el);
    sunDir[2] = Math.sin(az) * Math.cos(el);
    this.postSunDirTuple[0] = sunDir[0];
    this.postSunDirTuple[1] = sunDir[1];
    this.postSunDirTuple[2] = sunDir[2];

    const styleInt = styleToInt(doc.style ?? "arcade-8bit");
    const effectiveMode = defaultAAModeForStyle(doc.style ?? "arcade-8bit", doc.aaMode);
    const splitX = doc.splitCompare.enabled ? doc.splitCompare.splitX : -1.0;
    const leftMode = doc.splitCompare.enabled ? doc.splitCompare.leftMode : effectiveMode;
    const rightMode = doc.splitCompare.enabled ? doc.splitCompare.rightMode : effectiveMode;

    const maxSamples = this.isMobile && this.aaQuality !== "ultra" ? Math.min(doc.samples, 4) : doc.samples;
    this.ensureStaticChunkCache(
      world, styleInt, effectiveMode, doc.splitCompare.enabled, leftMode, rightMode, maxSamples,
    );
    const staticHandledByChunks = this.instanceBatching !== "off" && this.staticBatches.length > 0;

    // Pack traveling wind, pushers, focus cutouts, blink rules, and 255 tiled lights once/frame
    this.windPusherCountActive = packWindUniforms(
      doc.wind,
      doc.time,
      doc.pushers,
      this.windDirStrTime,
      this.windGustParams,
      this.windPushersPos,
      this.windPushersMeta,
    );
    this.focusCountActive = this.packFocusCutouts(world, viewProj, cw, ch);
    this.blinkCountActive = this.packBlinkTable(world);

    const pLights = doc.lighting.pointLights;
    if (pLights && pLights.length > 0) {
      this.lightGrid.update(gl, pLights, viewProj, cw, ch);
    } else {
      this.lightGrid.activeCount = 0;
    }

    const isTransparent = this.background === "transparent";
    const isSolid = this.background === "solid";
    let drawCalls = 0;

    if (doc.debugOverlay === "overdraw") {
      this.collectVisibleDynamicEntities(
        world, frustum, invViewProj, isParallel, fwdX, fwdY, fwdZ, staticHandledByChunks,
        effectiveMode, leftMode, rightMode,
      );
      const od = this.runOverdrawPass(
        world, cw, ch, viewProj, invViewProj, frustum, sunDir, isParallel, fwdX, fwdY, fwdZ,
        isTransparent, isSolid, styleInt, effectiveMode, splitX, leftMode, rightMode, staticHandledByChunks,
      );
      const hp = this.ensureSlot(gl, this.overdrawHeatSlot, FULLSCREEN_VS, OVERDRAW_HEAT_FS, this.bindOverdrawSamplers);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, cw, ch);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.disable(gl.CULL_FACE);
      gl.useProgram(hp.program);
      gl.bindVertexArray(this.emptyVao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, od.tex);
      gl.uniform1i(hp.u.uChannel, 1);
      gl.uniform1f(hp.u.uUnit, od.unit);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      drawCalls = od.drawCalls * 2 + 1;

      if (curGpuQuery && this.timerExt) {
        gl.endQuery(this.timerExt.TIME_ELAPSED_EXT);
        this.activeTimerQueries.push(curGpuQuery);
      }
      const dtMs = performance.now() - t0;
      this.rollingMs = this.rollingMs * 0.88 + dtMs * 0.12;
      this.lastDrawCalls = drawCalls;
      this.lastVisible = od.visibleCount;
      this.lastTotal = doc.entities.length;
      this.lastTick = doc.tick;
      this.lastTime = doc.time;
      return;
    }

    // ------------------------------------------------------------
    // PASS 0.5: Optional Directional PCF Shadow Map (when world.doc.shadows?.enabled === true)
    // ------------------------------------------------------------
    const shadowOn = Boolean(doc.shadows?.enabled);
    if (shadowOn) {
      drawCalls += this.renderShadowMapPass(world, effectiveMode, staticHandledByChunks);
    }

    // Bind shadow map (or 1x1 dummy) on TEXTURE5 and tiled light textures on TEXTURE6 & TEXTURE7
    this.shadowMap.bind(gl, 5);
    this.lightGrid.bind(gl, 6, 7);

    // Collect legacy analytic shadow casters ONLY when directional shadow map is off
    let shCount = 0;
    if (!shadowOn) {
      for (const ent of doc.entities) {
        if (shCount >= 28) break;
        if (ent.visible === false || !ent.castShadow) continue;
        const asset = world.getAsset(ent.assetId);
        if (!asset) continue;
        let wx = ent.pos[0];
        let wy = ent.pos[1];
        let wz = ent.pos[2];
        let maxSc = entityMaxScale(ent.scale);
        if (ent.parentId) {
          const wm = world.getEntityWorldMatrix(ent.id, 0, this.tmpParentMat);
          wx = wm[12];
          wy = wm[13];
          wz = wm[14];
          maxSc = Math.max(
            Math.hypot(wm[0], wm[1], wm[2]),
            Math.hypot(wm[4], wm[5], wm[6]),
            Math.hypot(wm[8], wm[9], wm[10]),
          );
        }
        const radius = Math.max(asset.w, asset.l) * 0.52 * asset.voxelScale * maxSc;
        const centerLift = Math.max(0, asset.h * 0.5 - asset.pivot[2]) * asset.voxelScale * maxSc;
        this.shadowBuf[shCount * 4 + 0] = wx;
        this.shadowBuf[shCount * 4 + 1] = wy + centerLift;
        this.shadowBuf[shCount * 4 + 2] = wz;
        this.shadowBuf[shCount * 4 + 3] = radius;
        shCount++;
      }
    }

    gl.viewport(0, 0, cw, ch);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo.scene);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.clearDepth(1.0);
    if (isTransparent) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    } else if (isSolid) {
      gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
      gl.clearColor(
        this.backgroundColor[0] / 255,
        this.backgroundColor[1] / 255,
        this.backgroundColor[2] / 255,
        1.0,
      );
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.drawBuffers([gl.COLOR_ATTACHMENT1]);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    } else {
      gl.clear(gl.DEPTH_BUFFER_BIT);

      // ------------------------------------------------------------
      // PASS 0: Tree-shakeable Terrain/Ocean OR compact Studio Backdrop (lazily compiled)
      // ------------------------------------------------------------
      const useTerrain = this.background === "terrain" && doc.terrain.enabled && this.terrainShaderSrc !== null;
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.ALWAYS);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.disable(gl.CULL_FACE);

      if (useTerrain) {
        const tp = this.ensureSlot(gl, this.terrainSlot, FULLSCREEN_VS, this.terrainShaderSrc!, this.bindBgSamplers);
        gl.useProgram(tp.program);
        gl.bindVertexArray(this.emptyVao);
        gl.uniform2f(tp.u.uResolution, cw, ch);
        gl.uniformMatrix4fv(tp.u.uViewProj, false, viewProj);
        gl.uniformMatrix4fv(tp.u.uInvViewProj, false, invViewProj);
        gl.uniform3fv(tp.u.uCamPos, cam.pos);
        gl.uniform3fv(tp.u.uSunDir, sunDir);
        gl.uniform1f(tp.u.uTimeOfDay, doc.lighting.timeOfDay);
        gl.uniform1f(tp.u.uFogDensity, doc.lighting.fogDensity);
        gl.uniform1i(tp.u.uStyle, styleInt);
        gl.uniform1i(tp.u.uTerrainEnabled, 1);
        gl.uniform1f(tp.u.uSeed, doc.terrain.seed);
        gl.uniform1f(tp.u.uMaxHeight, doc.terrain.maxHeight);
        gl.uniform1f(tp.u.uTerrainScale, doc.terrain.scale);
        gl.uniform1f(tp.u.uWaveTime, doc.terrain.waveTime);
        gl.uniform1f(tp.u.uTerraceSteps, doc.terrain.terraceSteps);
        gl.uniform1f(tp.u.uStepFactor, this.isMobile ? 1.35 : 1.0);
        gl.uniform1f(tp.u.uSplitX, splitX);
        gl.uniform1i(tp.u.uLeftLegacy, leftMode === "legacy" ? 1 : 0);
        gl.uniform1i(tp.u.uRightLegacy, rightMode === "legacy" ? 1 : 0);
        gl.uniform1i(tp.u.uShadowCount, shCount);
        if (shCount > 0 && tp.u.uShadowCasters) gl.uniform4fv(tp.u.uShadowCasters, this.shadowBuf);
        this.uploadShadowUniformsToProg(gl, tp, shadowOn, world);
        if (tp.u.uTiledLightCount) gl.uniform1i(tp.u.uTiledLightCount, this.lightGrid.activeCount);
        // Preserve legacy 16-light uniform upload for custom Pass-0 ground shaders (CITY_GROUND_FS, GEOFIELD_GROUND_FS)
        if (tp.u.uPointLightCount) {
          const pCountBg = this.packPointLights(world);
          this.uploadPointLightsUniforms(gl, tp, pCountBg);
        }
      } else {
        const sp = this.ensureSlot(gl, this.studioBgSlot, FULLSCREEN_VS, STUDIO_BG_FS, this.bindBgSamplers);
        gl.useProgram(sp.program);
        gl.bindVertexArray(this.emptyVao);
        gl.uniform2f(sp.u.uResolution, cw, ch);
        gl.uniformMatrix4fv(sp.u.uInvViewProj, false, invViewProj);
        gl.uniform3fv(sp.u.uSunDir, sunDir);
        gl.uniform1f(sp.u.uTimeOfDay, doc.lighting.timeOfDay);
        gl.uniform1i(sp.u.uStyle, styleInt);
        gl.uniform1f(sp.u.uSplitX, splitX);
        gl.uniform1i(sp.u.uLeftLegacy, leftMode === "legacy" ? 1 : 0);
        gl.uniform1i(sp.u.uRightLegacy, rightMode === "legacy" ? 1 : 0);
        gl.uniform1i(sp.u.uShadowCount, shCount);
        if (shCount > 0) gl.uniform4fv(sp.u.uShadowCasters, this.shadowBuf);
        this.uploadShadowUniformsToProg(gl, sp, shadowOn, world);
        gl.uniform1i(sp.u.uTiledLightCount, this.lightGrid.activeCount);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      drawCalls++;
    }

    const passDt = Math.max(0, doc.time - this.lastTime);
    const runWorldPasses = (stage: WorldPassStage) => {
      if (this.worldPasses.length === 0) return;
      for (const pass of this.worldPasses) {
        if (pass.enabled === false || pass.stage !== stage) continue;
        try {
          pass.render({
            gl,
            width: cw,
            height: ch,
            viewProj,
            invViewProj,
            world,
            time: doc.time,
            dt: passDt,
          });
          drawCalls++;
        } catch (cause) {
          this.emitError({
            code: "pass-error",
            message: `WorldPass "${pass.id}" failed: ${cause instanceof Error ? cause.message : String(cause)}`,
            cause,
          });
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo.scene);
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
        gl.viewport(0, 0, cw, ch);
      }
      this.shadowMap.bind(gl, 5);
      this.lightGrid.bind(gl, 6, 7);
    };

    runWorldPasses("beforeEntities");

    // ------------------------------------------------------------
    // PASS 1: Compact 96B GPU TRS Entities (Static Chunks + Zero-Stall Dynamic VBO)
    // ------------------------------------------------------------
    this.collectVisibleDynamicEntities(
      world, frustum, invViewProj, isParallel, fwdX, fwdY, fwdZ, staticHandledByChunks,
      effectiveMode, leftMode, rightMode,
    );

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.FRONT);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const batchRes = this.drawEntityBatches(
      world, cw, ch, viewProj, invViewProj, frustum, sunDir, isParallel, fwdX, fwdY, fwdZ,
      isTransparent, isSolid, styleInt, effectiveMode, splitX, leftMode, rightMode,
      debugOverlayToInt(doc.debugOverlay), 1.0, shadowOn, staticHandledByChunks,
    );
    drawCalls += batchRes.drawCalls;
    let hasOutlinedEntity = batchRes.hasOutlinedEntity;
    let hasEmissive = batchRes.hasEmissive || this.worldPasses.length > 0;
    const shadeStyleInt = shadeStyleToInt(doc.lighting.shadeStyle);
    const fogDense = isTransparent || isSolid ? 0.0 : doc.lighting.fogDensity;

    // ------------------------------------------------------------
    // PASS 1.2: GPU-Instanced FoliageFields (0 B/frame CPU upload!)
    // ------------------------------------------------------------
    if (doc.foliageFields && doc.foliageFields.length > 0) {
      drawCalls += this.foliagePass.render(gl, doc.foliageFields, {
        viewProj,
        camPos: cam.pos,
        sunDir: this.postSunDirTuple,
        time: doc.time,
        timeOfDay: doc.lighting.timeOfDay,
        fogDensity: fogDense,
        style: styleInt,
        shadeStyle: shadeStyleInt,
        wind: doc.wind,
        pushers: doc.pushers,
        shadowMap: this.shadowMap,
        shadowEnabled: shadowOn,
        shadowStrength: doc.shadows?.strength,
        shadowBias: doc.shadows?.bias,
        lightGrid: this.lightGrid,
        treadCutHeight: DEFAULT_TREAD_CUT_HEIGHT,
        resolution: [cw, ch],
        splitX,
        leftLegacy: leftMode === "legacy",
        rightLegacy: rightMode === "legacy",
        resolveAsset: (assetId) => {
          const a = world.getAsset(assetId);
          if (!a) return null;
          const res = this.resolveBackingAssetGPU(world, a, false, false);
          return { asset: a, albedoTex: res.gpuTex.albedo };
        },
      });
    }

    // ------------------------------------------------------------
    // PASS 1.5: Solid GPU-Instanced Billboards (depth-write + JFA outlines + shadows + lights)
    // ------------------------------------------------------------
    let billboardCtx: BillboardRenderContext | null = null;
    if (doc.billboards && doc.billboards.length > 0) {
      for (let i = 0; i < doc.billboards.length; i++) {
        const b = doc.billboards[i];
        if (b.solid && b.outline !== false) hasOutlinedEntity = true;
        if ((b.glow ?? 0) > 0.001) hasEmissive = true;
      }
      billboardCtx = {
        viewProj,
        invViewProj,
        camPos: cam.pos,
        camRight: this.camRightTuple,
        camUp: this.camUpTuple,
        camForward: this.camFwdTuple,
        isParallel,
        sunDir: this.postSunDirTuple,
        timeOfDay: doc.lighting.timeOfDay,
        fogDensity: fogDense,
        style: styleInt,
        shadeStyle: shadeStyleInt,
        shadowMap: this.shadowMap,
        shadowEnabled: shadowOn,
        shadowStrength: doc.shadows?.strength,
        shadowBias: doc.shadows?.bias,
        lightGrid: this.lightGrid,
      };
      drawCalls += this.billboardPass.renderSolid(gl, doc.billboards, billboardCtx);
    }

    runWorldPasses("afterEntities");

    // ------------------------------------------------------------
    // PASS 2: Depth-Tested 3D Contrail Ribbons & Thruster Plumes
    // ------------------------------------------------------------
    if (doc.ribbons.length > 0) {
      gl.disable(gl.CULL_FACE);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      const rp = this.ensureSlot(gl, this.ribbonSlot, RIBBON_VS, RIBBON_FS);
      gl.useProgram(rp.program);
      gl.bindVertexArray(this.ribbonVao);
      gl.uniformMatrix4fv(rp.u.uViewProj, false, viewProj);

      for (const rib of doc.ribbons) {
        const pts = rib.points;
        if (pts.length < 2) continue;
        if (rib.emissive) hasEmissive = true;
        let vCount = 0;
        const maxPts = Math.min(pts.length, 900);
        for (let i = 0; i < maxPts; i++) {
          const p = pts[i];
          const prev = pts[Math.max(0, i - 1)].pos;
          const next = pts[Math.min(maxPts - 1, i + 1)].pos;
          const tang = vec3Norm(vec3Sub(next, prev));
          const toCam = vec3Norm(vec3Sub(cam.pos, p.pos));
          const side = vec3Norm(vec3Cross(tang, toCam));
          const hw = p.width * 0.5 * (1.0 - p.age * 0.55);

          const base = vCount * 5;
          this.ribbonBuf[base + 0] = p.pos[0] - side[0] * hw;
          this.ribbonBuf[base + 1] = p.pos[1] - side[1] * hw;
          this.ribbonBuf[base + 2] = p.pos[2] - side[2] * hw;
          this.ribbonBuf[base + 3] = p.age;
          this.ribbonBuf[base + 4] = -1.0;

          this.ribbonBuf[base + 5] = p.pos[0] + side[0] * hw;
          this.ribbonBuf[base + 6] = p.pos[1] + side[1] * hw;
          this.ribbonBuf[base + 7] = p.pos[2] + side[2] * hw;
          this.ribbonBuf[base + 8] = p.age;
          this.ribbonBuf[base + 9] = 1.0;
          vCount += 2;
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, this.ribbonVbo);
        gl.bufferData(gl.ARRAY_BUFFER, this.ribbonBuf, gl.STREAM_DRAW, 0, vCount * 5);
        gl.uniform3f(rp.u.uColor, rib.color[0] / 255, rib.color[1] / 255, rib.color[2] / 255);
        gl.uniform1f(rp.u.uAlpha, rib.alpha);
        gl.uniform1f(rp.u.uEmissive, rib.emissive ? 1.0 : 0.0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, vCount);
        drawCalls++;
      }
      gl.depthMask(true);
    }

    // ------------------------------------------------------------
    // PASS 2.5: Blended & Additive FX Billboards (1 draw call!)
    // ------------------------------------------------------------
    if (billboardCtx && doc.billboards && doc.billboards.length > 0) {
      drawCalls += this.billboardPass.renderFx(gl, doc.billboards, billboardCtx);
    }

    runWorldPasses("afterRibbons");

    // ------------------------------------------------------------
    // PASS 3: Depth-Discontinuity JFA Outlines + Dual-Kawase Bloom + Weather/Dither Composite
    // ------------------------------------------------------------
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(this.emptyVao);

    const rawOutlinePx = doc.lighting.outlineWidth * Math.max(1.2, Math.min(3.5, Math.min(cw, ch) / 260));
    const outlinePx = hasOutlinedEntity ? rawOutlinePx : 0.0;
    let finalSeed = this.fbo.seedA!;
    if (outlinePx > 0.15) {
      const jw = this.fbo.jfaW;
      const jh = this.fbo.jfaH;
      gl.viewport(0, 0, jw, jh);
      const ji = this.ensureSlot(gl, this.jfaInitSlot, FULLSCREEN_VS, JFA_INIT_FS, this.bindJfaInitSamplers);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo.jfaA);
      gl.useProgram(ji.program);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.fbo.aux);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.fbo.depth);
      gl.uniform2f(ji.u.uResolution, jw, jh);
      gl.uniform2f(ji.u.uSceneResolution, cw, ch);
      gl.uniform1f(ji.u.uJfaScale, this.jfaScale);
      gl.uniform4f(ji.u.uDepthParams, cam.near, cam.far, isParallel ? 1.0 : 0.0, 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      drawCalls++;

      let step = 1;
      const maxRad = Math.ceil(outlinePx * this.jfaScale) + 2;
      while (step * 2 < maxRad) step *= 2;
      const js = this.ensureSlot(gl, this.jfaStepSlot, FULLSCREEN_VS, JFA_STEP_FS, this.bindJfaStepSamplers);
      gl.useProgram(js.program);
      gl.uniform2f(js.u.uResolution, jw, jh);

      let readTex = this.fbo.seedA!;
      let writeFbo = this.fbo.jfaB!;
      let writeTex = this.fbo.seedB!;
      for (let s = step; s >= 1; s >>= 1) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, writeFbo);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, readTex);
        gl.uniform1f(js.u.uStep, s);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        drawCalls++;
        finalSeed = writeTex;
        if (writeFbo === this.fbo.jfaB) {
          readTex = this.fbo.seedB!; writeFbo = this.fbo.jfaA!; writeTex = this.fbo.seedA!;
        } else {
          readTex = this.fbo.seedA!; writeFbo = this.fbo.jfaB!; writeTex = this.fbo.seedB!;
        }
      }
      gl.viewport(0, 0, cw, ch);
    }

    const nightW = Math.max(0, (doc.lighting.timeOfDay - 0.48) / 0.52);
    const bloomStrength = styleInt === 4 ? (0.28 + nightW * 0.85) : (0.75 + nightW * 0.85);
    const bloomTex = this.bloomPyramid.render(
      gl,
      this.fbo.color!,
      this.fbo.aux!,
      this.emptyVao,
      hasEmissive && bloomStrength > 0.001,
    );
    if (bloomTex) drawCalls++;

    const activePostPasses = this.activePostPassesBuf;
    activePostPasses.length = 0;
    if (this.postPasses.length > 0) {
      for (let i = 0; i < this.postPasses.length; i++) {
        const p = this.postPasses[i];
        if (p.enabled !== false) activePostPasses.push(p);
      }
    }
    const hasPostPasses = activePostPasses.length > 0;
    if (hasPostPasses) {
      this.ensurePostFbos(cw, ch, activePostPasses.length > 1);
    }

    const cp = this.ensureSlot(gl, this.compSlot, FULLSCREEN_VS, COMPOSITE_FS, this.bindCompSamplers);
    gl.bindFramebuffer(gl.FRAMEBUFFER, hasPostPasses ? this.fbo.postFboA : null);
    gl.viewport(0, 0, cw, ch);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(this.emptyVao);
    gl.useProgram(cp.program);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.fbo.color);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.fbo.aux);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, finalSeed);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, bloomTex ?? this.dummyBlackTex);
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.fbo.depth);

    gl.uniform2f(cp.u.uResolution, cw, ch);
    gl.uniform1f(cp.u.uOutlinePx, outlinePx);
    if (styleInt === 4) {
      gl.uniform3f(cp.u.uOutlineSrgb, 0.11 * (1 - nightW * 0.45), 0.125 * (1 - nightW * 0.45), 0.155 * (1 - nightW * 0.35));
    } else {
      gl.uniform3f(cp.u.uOutlineSrgb, 0.08 * (1 - nightW * 0.6), 0.10 * (1 - nightW * 0.6), 0.14 * (1 - nightW * 0.4));
    }
    gl.uniform1f(cp.u.uBloomStrength, bloomStrength);
    gl.uniform1i(cp.u.uUseBloomPyramid, bloomTex ? 1 : 0);
    gl.uniform1i(cp.u.uStyle, styleInt);
    gl.uniform1i(cp.u.uTransparent, isTransparent ? 1 : 0);
    gl.uniform4f(cp.u.uDepthParams, cam.near, cam.far, isParallel ? 1.0 : 0.0, 0.0);
    gl.uniformMatrix4fv(cp.u.uViewProj, false, viewProj);
    gl.uniformMatrix4fv(cp.u.uInvViewProj, false, invViewProj);
    gl.uniform3fv(cp.u.uCamPos, cam.pos);

    const weather = doc.weather;
    gl.uniform4f(
      cp.u.uWeatherParams,
      weather ? clamp(weather.wetness, 0, 1) : 0.0,
      weather ? clamp(weather.rain, 0, 1) : 0.0,
      weather ? clamp(weather.mist, 0, 1) : 0.0,
      doc.time,
    );
    gl.uniform4f(
      cp.u.uWeatherHeights,
      weather?.groundY ?? 0.0,
      weather?.mistBaseY ?? 0.0,
      weather?.mistFalloff ?? 0.12,
      doc.lighting.timeOfDay,
    );
    gl.uniform4f(
      cp.u.uWeatherWind,
      this.windDirStrTime[0],
      this.windDirStrTime[1],
      this.windDirStrTime[2],
      this.windGustParams[1],
    );
    const dither = doc.lighting.dither;
    gl.uniform4f(
      cp.u.uDitherParams,
      ditherModeToInt(dither),
      dither?.steps ?? 6,
      dither?.melt ?? 0.85,
      dither?.applyToEntities ? 1.0 : 0.0,
    );

    gl.drawArrays(gl.TRIANGLES, 0, 3);
    drawCalls++;

    // Optional user-registered Post-Processing Ping-Pong Chain (0 overhead when empty!)
    if (hasPostPasses) {
      let readTex = this.fbo.postTexA!;
      let writeFbo = this.fbo.postFboB;
      let writeTex = this.fbo.postTexB;
      let ctx = this.postPassCtx;
      if (!ctx) {
        ctx = {
          gl,
          width: cw,
          height: ch,
          colorTex: readTex,
          auxTex: this.fbo.aux!,
          depthTex: this.fbo.depth!,
          time: doc.time,
          dt: passDt,
          quadVao: this.emptyVao!,
          drawFullscreenQuad: this.drawFullscreenQuadBound,
          viewProj,
          invViewProj,
          view: this.viewMat,
          proj: this.projMat,
          world,
          sunDir: this.postSunDirTuple,
          sceneColorTex: this.fbo.color,
        };
        this.postPassCtx = ctx;
      } else {
        ctx.gl = gl;
        ctx.width = cw;
        ctx.height = ch;
        ctx.auxTex = this.fbo.aux!;
        ctx.depthTex = this.fbo.depth!;
        ctx.time = doc.time;
        ctx.dt = passDt;
        ctx.quadVao = this.emptyVao!;
        ctx.viewProj = viewProj;
        ctx.invViewProj = invViewProj;
        ctx.view = this.viewMat;
        ctx.proj = this.projMat;
        ctx.world = world;
        ctx.sunDir = this.postSunDirTuple;
        ctx.sceneColorTex = this.fbo.color;
      }

      for (let i = 0; i < activePostPasses.length; i++) {
        const isLast = i === activePostPasses.length - 1;
        gl.bindFramebuffer(gl.FRAMEBUFFER, isLast ? null : writeFbo);
        gl.viewport(0, 0, cw, ch);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        gl.disable(gl.CULL_FACE);
        ctx.colorTex = readTex;
        const pass = activePostPasses[i];
        try {
          pass.render(ctx);
          drawCalls++;
        } catch (cause) {
          this.emitError({
            code: "pass-error",
            message: `PostPass "${pass.id}" failed: ${cause instanceof Error ? cause.message : String(cause)}`,
            cause,
          });
        }
        if (!isLast && writeTex) {
          const prevRead = readTex;
          readTex = writeTex;
          writeTex = prevRead;
          writeFbo = writeFbo === this.fbo.postFboB ? this.fbo.postFboA : this.fbo.postFboB;
        }
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    if (curGpuQuery && this.timerExt) {
      gl.endQuery(this.timerExt.TIME_ELAPSED_EXT);
      this.activeTimerQueries.push(curGpuQuery);
    }

    // Quantized Adaptive DRS Governor with Hysteresis
    const dtMs = performance.now() - t0;
    this.rollingMs = this.rollingMs * 0.88 + dtMs * 0.12;
    const workloadMs = Math.max(this.rollingMs, this.rollingGpuMs ?? 0);
    if (this.adaptiveDpr) {
      const hiBudget = this.isMobile ? 14.0 : 12.5;
      const loBudget = this.isMobile ? 7.5 : 6.0;
      const maxStepIdx = this.isMobile ? DRS_STEPS.length - 1 : DRS_STEPS.length - 2;
      if (workloadMs > hiBudget && this.drsStepIdx < maxStepIdx) {
        this.drsHighFrames++;
        this.drsLowFrames = 0;
        if (this.drsHighFrames >= 24) {
          this.drsStepIdx++;
          this.drsScale = DRS_STEPS[this.drsStepIdx];
          this.drsHighFrames = 0;
        }
      } else if (workloadMs < loBudget && this.drsStepIdx > 0) {
        this.drsLowFrames++;
        this.drsHighFrames = 0;
        if (this.drsLowFrames >= 90) {
          this.drsStepIdx--;
          this.drsScale = DRS_STEPS[this.drsStepIdx];
          this.drsLowFrames = 0;
        }
      } else {
        this.drsHighFrames = 0;
        this.drsLowFrames = 0;
      }
    }

    this.lastDrawCalls = drawCalls;
    this.lastVisible = batchRes.visibleCount;
    this.lastTotal = doc.entities.length;
    this.lastTick = doc.tick;
    this.lastTime = doc.time;
  }

  /** First-class introspection telemetry for profiler HUD & AI agents. */
  getStats(): EngineTelemetry {
    const totalBytes =
      this.assetBytes +
      this.fboBytes +
      this.staticVboBytes +
      this.shadowMap.vramBytes +
      this.lightGrid.vramBytes +
      this.bloomPyramid.vramBytes +
      this.foliagePass.vramBytes +
      this.billboardPass.vramBytes;
    const vramMB = totalBytes / (1024 * 1024);
    return {
      fps: Math.min(120, Math.round(1000 / Math.max(this.rollingCadenceMs, 4.0))),
      frameMs: Number(this.rollingMs.toFixed(2)),
      ...(this.rollingGpuMs !== undefined ? { gpuMs: Number(this.rollingGpuMs.toFixed(2)) } : {}),
      canvasWidth: this.canvas.width,
      canvasHeight: this.canvas.height,
      dpr: Number(this.lastDpr.toFixed(2)),
      drsScale: Number(this.drsScale.toFixed(2)),
      drawCalls: this.lastDrawCalls,
      visibleEntities: this.lastVisible,
      totalEntities: this.lastTotal,
      vramMB: Number(vramMB.toFixed(2)),
      gpuAssets: this.assetCache.size,
      isMobile: this.isMobile,
      backend: this.ready ? "webgl2" : "none",
      quality: this.aaQuality,
      activeSamples: this.lastSamples,
      tick: this.lastTick,
      time: Number(this.lastTime.toFixed(3)),
    };
  }

  /** Measure exact per-pixel written and covered overdraw via an additive GPU count pass. */
  measureOverdraw(world: SceneWorld): OverdrawReport {
    if (!this.ready || !this.gl) {
      return {
        writtenAvg: 0, writtenMax: 0, coveredAvg: 0, coveredMax: 0,
        drawCalls: 0, visibleEntities: 0, pixels: 0, exact: false,
      };
    }
    const gl = this.gl;
    const doc = world.doc;
    this.resizeToDisplay();
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    this.ensureFBOs(cw, ch);

    const aspect = cw / Math.max(ch, 1);
    const cam = doc.camera;
    const isParallel = cam.mode === "ortho" || cam.mode === "oblique";
    const viewProj = computeCameraViewProj(cam, aspect, this.viewMat, this.projMat, this.viewProjMat);
    const invViewProj = mat4Invert(viewProj, this.invViewProjMat);
    const frustum = extractFrustumPlanes(viewProj, this.frustumPlanes);

    const fxRaw = cam.target[0] - cam.pos[0];
    const fyRaw = cam.target[1] - cam.pos[1];
    const fzRaw = cam.target[2] - cam.pos[2];
    const fInv = 1 / (Math.hypot(fxRaw, fyRaw, fzRaw) || 1);
    const fwdX = fxRaw * fInv;
    const fwdY = fyRaw * fInv;
    const fwdZ = fzRaw * fInv;

    const az = (doc.lighting.sunAzimuthDeg * Math.PI) / 180;
    const el = (doc.lighting.sunElevationDeg * Math.PI) / 180;
    const sunDir = this.sunDirBuf;
    sunDir[0] = Math.cos(az) * Math.cos(el);
    sunDir[1] = Math.sin(el);
    sunDir[2] = Math.sin(az) * Math.cos(el);

    const styleInt = styleToInt(doc.style ?? "arcade-8bit");
    const effectiveMode = defaultAAModeForStyle(doc.style ?? "arcade-8bit", doc.aaMode);
    const splitX = doc.splitCompare.enabled ? doc.splitCompare.splitX : -1.0;
    const leftMode = doc.splitCompare.enabled ? doc.splitCompare.leftMode : effectiveMode;
    const rightMode = doc.splitCompare.enabled ? doc.splitCompare.rightMode : effectiveMode;

    const maxSamples = this.isMobile && this.aaQuality !== "ultra" ? Math.min(doc.samples, 4) : doc.samples;
    this.ensureStaticChunkCache(
      world, styleInt, effectiveMode, doc.splitCompare.enabled, leftMode, rightMode, maxSamples,
    );
    const staticHandledByChunks = this.instanceBatching !== "off" && this.staticBatches.length > 0;
    this.windPusherCountActive = packWindUniforms(
      doc.wind, doc.time, doc.pushers,
      this.windDirStrTime, this.windGustParams, this.windPushersPos, this.windPushersMeta,
    );

    this.collectVisibleDynamicEntities(
      world, frustum, invViewProj, isParallel, fwdX, fwdY, fwdZ, staticHandledByChunks,
      effectiveMode, leftMode, rightMode,
    );
    const od = this.runOverdrawPass(
      world, cw, ch, viewProj, invViewProj, frustum, sunDir, isParallel, fwdX, fwdY, fwdZ,
      this.background === "transparent", this.background === "solid",
      styleInt, effectiveMode, splitX, leftMode, rightMode, staticHandledByChunks,
    );

    const pixels = cw * ch;
    let wSum = 0;
    let wMax = 0;
    let cSum = 0;
    let cMax = 0;
    gl.bindFramebuffer(gl.FRAMEBUFFER, od.fbo);
    if (od.exact) {
      const buf = new Float32Array(pixels * 4);
      gl.readPixels(0, 0, cw, ch, gl.RGBA, gl.FLOAT, buf);
      for (let i = 0; i < buf.length; i += 4) {
        const wv = buf[i];
        const cv = buf[i + 1];
        wSum += wv;
        if (wv > wMax) wMax = wv;
        cSum += cv;
        if (cv > cMax) cMax = cv;
      }
    } else {
      const buf = new Uint8Array(pixels * 4);
      gl.readPixels(0, 0, cw, ch, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      for (let i = 0; i < buf.length; i += 4) {
        const wv = buf[i];
        const cv = buf[i + 1];
        wSum += wv;
        if (wv > wMax) wMax = wv;
        cSum += cv;
        if (cv > cMax) cMax = cv;
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    return {
      writtenAvg: Number((wSum / Math.max(pixels, 1)).toFixed(3)),
      writtenMax: Math.round(wMax),
      coveredAvg: Number((cSum / Math.max(pixels, 1)).toFixed(3)),
      coveredMax: Math.round(cMax),
      drawCalls: od.drawCalls,
      visibleEntities: od.visibleCount,
      pixels,
      exact: od.exact,
    };
  }

  /** Deterministic frame capture for closed-loop visual QA & MCP screenshots. */
  captureDataUrl(world: SceneWorld, mimeType: "image/png" | "image/webp" = "image/png"): string {
    this.render(world);
    return this.canvas.toDataURL(mimeType);
  }
}
