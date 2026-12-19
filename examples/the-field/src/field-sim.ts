/**
 * Pure zero-DOM ES2022 120 Hz Action-Combat Simulation, Weather & Procedural Audio Engine
 * for "The Field" (AASpriteStacker v0.4.0 flagship showcase).
 *
 * Runs bit-deterministically in both headless Node.js (GamePilot / WAV export / checksum tests)
 * and WebGL2 browsers with zero DOM globals and zero third-party runtime dependencies.
 */

import {
  clamp,
  damp,
  dampAngle,
  quatFromAxisAngle,
  sampleWindGust,
  type BillboardInstance,
  type BlinkRule,
  type EntityState,
  type PointLightState,
  type Quat,
  type RGB,
  type Vec3,
  type WeatherState,
  type WindPusher,
  type WindState,
} from "@aastack/core";
import {
  applyExponentialFriction,
  computeAssetFootprintCollider,
  createGameApp,
  EngagementSlots,
  findConeAimTarget,
  findPath,
  hasLineOfSight,
  LAYER_ENEMY,
  LAYER_PLAYER,
  LAYER_WORLD,
  NavGrid,
  PixelShake,
  type GameApp,
} from "@aastack/kernel";
import {
  buildFieldAssets,
  type FieldAssetPack,
} from "./field-assets.js";
import {
  buildFieldLayout,
  FIELD_BORDER,
  FIELD_WORLD_HALF,
  PLAYER_SPAWN,
  SHRINE_YARD,
  signedDistToStream,
  streamCenterZ,
  TORII_POS,
  type FieldWorldSpec,
} from "./field-layout.js";

export type WeatherPreset = "dusk" | "moon" | "rain";

export interface FieldHudSnapshot {
  started: boolean;
  gameOver: boolean;
  hp: number;
  maxHp: number;
  spirit: number;
  maxSpirit: number;
  wave: number;
  kills: number;
  parries: number;
  aliveBandits: number;
  totalTufts: number;
  lanternCount: number;
  weather: WeatherPreset;
  splitEnabled: boolean;
  splitX: number;
  cameraYawDeg: number;
  cameraPitchDeg: number;
  cameraDistance: number;
  windGust: number;
  bannerMessage: string | null;
  muted: boolean;
  roninPos: [number, number, number];
}

export interface CreateFieldSimOptions {
  seed?: number;
  autoStart?: boolean;
  enableFoliage?: boolean;
}

export type FieldPointerActionKind = "slash" | "dash" | "whirl" | "gale" | "guard";

export interface FieldSimController {
  app: GameApp;
  nav: NavGrid;
  layout: FieldWorldSpec;
  assets: FieldAssetPack;
  startGame(): void;
  restart(): void;
  setWeatherPreset(preset: WeatherPreset): void;
  setSplitCompare(enabled: boolean, splitX?: number): void;
  setCameraOrbit(yawDeg: number, pitchDeg: number, distance: number): void;
  nudgeCameraOrbit(dYawDeg: number, dPitchDeg: number, dDist: number): void;
  resetCamera(): void;
  triggerPointerAction(kind: FieldPointerActionKind, targetDirXZ?: [number, number]): void;
  setTouchMove(ix: number, iy: number): void;
  setMuted(muted: boolean): void;
  isMuted(): boolean;
  getHudSnapshot(): FieldHudSnapshot;
  step(dtSec: number): void;
  stepTicks(n: number): void;
  dispose(): void;
}

const FIXED_HZ = 120;
const FIXED_DT = 1 / FIXED_HZ;
const TWO_PI = Math.PI * 2;
const DEG_TO_RAD = Math.PI / 180;

const DEFAULT_CAM_YAW_DEG = 0;
const DEFAULT_CAM_PITCH_DEG = 42;
const DEFAULT_CAM_DISTANCE = 21;
const MIN_CAM_PITCH_DEG = 16;
const MAX_CAM_PITCH_DEG = 68;
const MIN_CAM_DISTANCE = 10;
const MAX_CAM_DISTANCE = 40;

const RONIN_RADIUS = 0.46;
const BANDIT_RADIUS = 0.44;
const RONIN_MOVE_SPEED = 9.2;
const RONIN_DASH_SPEED = 20.0;
const BANDIT_MOVE_SPEED = 4.6;
const KNOCKBACK_FRICTION = 8.0;

const MAX_COMBAT_FLASH_LIGHTS = 6;
const MAX_WIND_PUSHERS = 16;
const PETAL_COUNT = 84;
const FIREFLY_COUNT = 24;
const MAX_VFX_BILLBOARDS = 96;

const ACTION_PRIORITY: readonly FieldPointerActionKind[] = [
  "guard",
  "dash",
  "whirl",
  "gale",
  "slash",
];

const LANTERN_BLINK_TABLE: BlinkRule[] = [
  { period: 2.3, phase: 0.0, dutyCycle: 0.92, offDim: 0.86 },
  { period: 2.75, phase: 0.65, dutyCycle: 0.92, offDim: 0.86 },
  { period: 3.2, phase: 1.4, dutyCycle: 0.92, offDim: 0.86 },
  { period: 3.7, phase: 2.25, dutyCycle: 0.92, offDim: 0.86 },
];

interface WeatherPresetConfig {
  timeOfDay: number;
  sunAzimuthDeg: number;
  sunElevationDeg: number;
  fogDensity: number;
  wind: WindState;
  weather: WeatherState;
  lanternIntensityScale: number;
  lanternIntensityOverride: number | null;
  fireflyBoost: number;
}

const WEATHER_PRESETS: Record<WeatherPreset, WeatherPresetConfig> = {
  dusk: {
    timeOfDay: 0.56,
    sunAzimuthDeg: 224,
    sunElevationDeg: 23,
    fogDensity: 0.28,
    wind: { dir: [0.86, 0.51], strength: 0.85, gustLen: 26, gustSpeed: 9.5, flutterFreq: 5.8 },
    weather: { rain: 0.0, mist: 0.16, mistBaseY: 0.0, mistFalloff: 0.18, wetness: 0.12, groundY: 0.0 },
    lanternIntensityScale: 1.0,
    lanternIntensityOverride: null,
    fireflyBoost: 1.0,
  },
  moon: {
    timeOfDay: 0.88,
    sunAzimuthDeg: 145,
    sunElevationDeg: 34,
    fogDensity: 0.42,
    wind: { dir: [0.86, 0.51], strength: 0.65, gustLen: 26, gustSpeed: 8.2, flutterFreq: 5.2 },
    weather: { rain: 0.0, mist: 0.42, mistBaseY: 0.0, mistFalloff: 0.14, wetness: 0.18, groundY: 0.0 },
    lanternIntensityScale: 1.0,
    lanternIntensityOverride: 2.15,
    fireflyBoost: 1.35,
  },
  rain: {
    timeOfDay: 0.68,
    sunAzimuthDeg: 210,
    sunElevationDeg: 18,
    fogDensity: 0.48,
    wind: { dir: [0.86, 0.51], strength: 1.35, gustLen: 24, gustSpeed: 14.5, flutterFreq: 7.0 },
    weather: { rain: 0.78, mist: 0.34, mistBaseY: 0.0, mistFalloff: 0.15, wetness: 0.72, groundY: 0.0 },
    lanternIntensityScale: 1.15,
    lanternIntensityOverride: null,
    fireflyBoost: 0.45,
  },
};

type RoninStateKind = "idle" | "run" | "slash" | "dash" | "whirl" | "guard" | "hurt" | "dead";
type BanditStateKind = "idle" | "run" | "windup" | "slash" | "stun" | "down";

interface RoninActor {
  pos: Vec3;
  yaw: number;
  hp: number;
  maxHp: number;
  spirit: number;
  maxSpirit: number;
  state: RoninStateKind;
  stateElapsed: number;
  stateDuration: number;
  animTime: number;
  hitCount: number;
  comboStep: number;
  dashDirX: number;
  dashDirZ: number;
  dashSmokeAcc: number;
  dashCooldown: number;
  invulnTimer: number;
  guardParryTimer: number;
  hitFlashTimer: number;
  knockVel: Vec3;
}

interface BanditActor {
  id: string;
  pos: Vec3;
  yaw: number;
  hp: number;
  maxHp: number;
  state: BanditStateKind;
  stateElapsed: number;
  stateDuration: number;
  animTime: number;
  hitFired: boolean;
  attackCooldown: number;
  hitFlashTimer: number;
  knockVel: Vec3;
  path: Vec3[];
  pathIndex: number;
  pathTimer: number;
  telegraphPulse: number;
}

interface GaleProjectile {
  pos: Vec3;
  dirX: number;
  dirZ: number;
  speed: number;
  traveled: number;
  maxRange: number;
  hitIds: Set<string>;
  vfxAcc: number;
}

interface WhirlShockwave {
  pos: Vec3;
  age: number;
  duration: number;
  startRadius: number;
  endRadius: number;
}

interface DynamicFlashLight {
  pos: Vec3;
  color: RGB;
  radius: number;
  intensity: number;
  age: number;
  duration: number;
}

interface CombatBillboardParticle {
  pos: Vec3;
  vel: Vec3;
  gravity: number;
  drag: number;
  scaleStart: number;
  scaleEnd: number;
  spin: number;
  spinVel: number;
  color: RGB;
  alphaStart: number;
  alphaEnd: number;
  shape: BillboardInstance["shape"];
  additive: boolean;
  glow: number;
  lit: boolean;
  depthBias: number;
  age: number;
  life: number;
}

interface AmbientPetal {
  pos: Vec3;
  vy: number;
  phase: number;
  spin: number;
  spinSpeed: number;
  scale: number;
  color: RGB;
}

interface AmbientFirefly {
  baseX: number;
  baseY: number;
  baseZ: number;
  orbitR: number;
  speed: number;
  phase: number;
  scale: number;
}

interface PendingPointerAction {
  kind: FieldPointerActionKind;
  dirXZ: [number, number] | null;
  ttl: number;
}

function yawToForwardXZ(yaw: number): [number, number] {
  return [-Math.sin(yaw), -Math.cos(yaw)];
}

function dirToYaw(dx: number, dz: number): number {
  return Math.atan2(-dx, -dz);
}

function yawQuat(yaw: number): Quat {
  return quatFromAxisAngle([0, 1, 0], yaw);
}

function wrapDeg(deg: number): number {
  let d = deg % 360;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d === 0 ? 0 : d;
}

function pickClipFrame(
  frames: readonly string[],
  elapsed: number,
  duration: number,
  loop: boolean,
  fps: number,
): string {
  const n = frames.length;
  if (n <= 1) return frames[0] ?? "";
  if (loop) {
    const idx = Math.floor(Math.max(0, elapsed) * fps) % n;
    return frames[idx];
  }
  const frac = duration > 1e-5 ? clamp(elapsed / duration, 0, 0.9999) : 0;
  const idx = Math.min(n - 1, Math.floor(frac * n));
  return frames[idx];
}

function resolvePropAsset(
  kind: string,
  scale: number,
  assets: FieldAssetPack,
): { assetId: string; entityScale: number; isTree: boolean } {
  switch (kind) {
    case "shrine":
      return { assetId: assets.shrineId, entityScale: scale, isTree: false };
    case "torii":
      return { assetId: assets.toriiId, entityScale: scale, isTree: false };
    case "lantern":
      return { assetId: assets.lanternId, entityScale: scale, isTree: false };
    case "fence":
      return { assetId: assets.fenceId, entityScale: scale, isTree: false };
    case "banner_crimson":
    case "bannerCrimson":
      return { assetId: assets.bannerCrimsonId, entityScale: scale, isTree: false };
    case "banner_gold":
    case "bannerGold":
      return { assetId: assets.bannerGoldId, entityScale: scale, isTree: false };
    case "maple_crimson":
    case "mapleCrimson":
      return { assetId: assets.mapleCrimson.pickId(scale), entityScale: 1.0, isTree: true };
    case "maple_amber":
    case "mapleAmber":
      return { assetId: assets.mapleAmber.pickId(scale), entityScale: 1.0, isTree: true };
    case "pine":
      return { assetId: assets.pine.pickId(scale), entityScale: 1.0, isTree: true };
    case "rock":
      return { assetId: assets.rock.pickId(scale), entityScale: 1.0, isTree: false };
    default:
      return { assetId: assets.rock.pickId(scale), entityScale: 1.0, isTree: false };
  }
}

function configureInputBindings(app: GameApp): void {
  app.input.setBindings("left", [
    { kind: "key", code: "KeyA" },
    { kind: "key", code: "ArrowLeft" },
    { kind: "gamepadButton", index: 14 },
    { kind: "gamepadAxis", index: 0, sign: -1 },
    { kind: "touchAxis", axis: "x", sign: -1 },
  ]);
  app.input.setBindings("right", [
    { kind: "key", code: "KeyD" },
    { kind: "key", code: "ArrowRight" },
    { kind: "gamepadButton", index: 15 },
    { kind: "gamepadAxis", index: 0, sign: 1 },
    { kind: "touchAxis", axis: "x", sign: 1 },
  ]);
  app.input.setBindings("up", [
    { kind: "key", code: "KeyW" },
    { kind: "key", code: "ArrowUp" },
    { kind: "gamepadButton", index: 12 },
    { kind: "gamepadAxis", index: 1, sign: -1 },
    { kind: "touchAxis", axis: "y", sign: -1 },
  ]);
  app.input.setBindings("down", [
    { kind: "key", code: "KeyS" },
    { kind: "key", code: "ArrowDown" },
    { kind: "gamepadButton", index: 13 },
    { kind: "gamepadAxis", index: 1, sign: 1 },
    { kind: "touchAxis", axis: "y", sign: 1 },
  ]);
  app.input.setBindings("slash", [
    { kind: "key", code: "KeyJ" },
    { kind: "key", code: "Space" },
    { kind: "gamepadButton", index: 2 },
    { kind: "touchButton", action: "slash" },
  ]);
  app.input.setBindings("dash", [
    { kind: "key", code: "KeyK" },
    { kind: "key", code: "ShiftLeft" },
    { kind: "key", code: "ShiftRight" },
    { kind: "gamepadButton", index: 1 },
    { kind: "touchButton", action: "dash" },
  ]);
  app.input.setBindings("whirl", [
    { kind: "key", code: "Digit1" },
    { kind: "key", code: "KeyQ" },
    { kind: "gamepadButton", index: 3 },
    { kind: "touchButton", action: "whirl" },
  ]);
  app.input.setBindings("gale", [
    { kind: "key", code: "Digit2" },
    { kind: "key", code: "KeyE" },
    { kind: "gamepadButton", index: 5 },
    { kind: "touchButton", action: "gale" },
  ]);
  app.input.setBindings("guard", [
    { kind: "key", code: "Digit3" },
    { kind: "key", code: "KeyF" },
    { kind: "gamepadButton", index: 4 },
    { kind: "touchButton", action: "guard" },
  ]);
}

function registerProceduralFoley(app: GameApp): void {
  app.audio.defineFoley("swing", {
    kind: "air",
    durationSec: 0.16,
    pitchHz: 860,
    gain: 0.65,
    brightness: 0.75,
    seed: 11,
  });
  app.audio.defineFoley("swing_foe", {
    kind: "air",
    durationSec: 0.18,
    pitchHz: 620,
    gain: 0.55,
    brightness: 0.6,
    seed: 12,
  });
  app.audio.defineFoley("hit", {
    kind: "thump",
    durationSec: 0.16,
    pitchHz: 125,
    gain: 0.82,
    brightness: 0.62,
    seed: 13,
  });
  app.audio.defineFoley("kill", {
    kind: "steel",
    durationSec: 0.36,
    pitchHz: 520,
    gain: 0.85,
    brightness: 0.8,
    decay: 3.8,
    seed: 14,
  });
  app.audio.defineFoley("hurt", {
    kind: "thump",
    durationSec: 0.2,
    pitchHz: 92,
    gain: 0.8,
    brightness: 0.4,
    seed: 15,
  });
  app.audio.defineFoley("parry", {
    kind: "steel",
    durationSec: 0.42,
    pitchHz: 940,
    gain: 0.92,
    brightness: 0.95,
    decay: 3.2,
    seed: 16,
  });
  app.audio.defineFoley("dash", {
    kind: "air",
    durationSec: 0.14,
    pitchHz: 1120,
    gain: 0.55,
    brightness: 0.82,
    seed: 17,
  });
  app.audio.defineFoley("whirl", {
    kind: "air",
    durationSec: 0.34,
    pitchHz: 760,
    gain: 0.78,
    brightness: 0.85,
    seed: 18,
  });
  app.audio.defineFoley("gale", {
    kind: "air",
    durationSec: 0.32,
    pitchHz: 1280,
    gain: 0.75,
    brightness: 0.9,
    seed: 19,
  });
  app.audio.defineFoley("guard", {
    kind: "steel",
    durationSec: 0.14,
    pitchHz: 780,
    gain: 0.5,
    brightness: 0.7,
    decay: 8.5,
    seed: 20,
  });
  app.audio.defineFoley("step", {
    kind: "thump",
    durationSec: 0.07,
    pitchHz: 98,
    gain: 0.32,
    brightness: 0.3,
    seed: 21,
  });
  app.audio.defineFoley("wave", {
    kind: "steel",
    durationSec: 0.5,
    pitchHz: 440,
    gain: 0.7,
    brightness: 0.85,
    decay: 2.6,
    seed: 22,
  });
}

function evalBlinkMul(rule: BlinkRule, timeSec: number): number {
  const period = Math.max(0.1, rule.period);
  const phase = rule.phase ?? 0;
  const duty = clamp(rule.dutyCycle ?? 0.92, 0.05, 1);
  const offDim = clamp(rule.offDim ?? 0.86, 0, 1);
  const cyc = ((timeSec + phase) % period + period) % period;
  const frac = cyc / period;
  const smoothWave = 0.96 + 0.04 * Math.sin((timeSec + phase) * 7.3);
  return (frac <= duty ? 1.0 : offDim) * smoothWave;
}

export function createFieldSim(opts: CreateFieldSimOptions = {}): FieldSimController {
  const seed = opts.seed ?? 2026;
  const enableFoliage = opts.enableFoliage !== false;

  const app = createGameApp({
    seed,
    loop: { fixedDt: FIXED_DT, maxSubSteps: 8 },
    physics: { groundY: 0, cellSize: 4 },
    input: { headless: false, mergeDefaults: false },
    audio: { headless: false },
  });

  const initialSimRngState = app.rng.sim.getState();
  const initialFxRngState = app.rng.fx.getState();

  configureInputBindings(app);
  registerProceduralFoley(app);

  // Build assets and deterministic world layout
  const assets = buildFieldAssets(app.world);
  const layout = buildFieldLayout(seed);

  // Configure core SceneDocument visuals
  const doc = app.world.doc;
  doc.style = "hd-2d";
  doc.aaMode = "voxel-dda";
  doc.samples = 8;
  doc.terrain = {
    enabled: true,
    seed,
    maxHeight: 0,
    scale: 1,
    waveTime: 0,
    terraceSteps: 0,
  };
  doc.shadows = {
    enabled: true,
    extent: 40,
    strength: 0.56,
    bias: 1.5,
  };
  doc.blinkTable = LANTERN_BLINK_TABLE.map((r) => ({ ...r }));
  doc.splitCompare = {
    enabled: false,
    splitX: 0.5,
    leftMode: "legacy",
    rightMode: "voxel-dda",
  };
  doc.lighting.shadeStyle = "toon-aa";
  doc.lighting.outlineWidth = 1.25;
  doc.lighting.selfShadow = true;

  // Cache asset footprint colliders by assetId + tree flag
  const footprintCache = new Map<string, [number, number, number]>();
  const getFootprintHalfExtents = (assetId: string, isTree: boolean): [number, number, number] => {
    const key = `${assetId}:${isTree ? "T" : "S"}`;
    const cached = footprintCache.get(key);
    if (cached) return cached;
    const asset = app.world.getAsset(assetId);
    if (!asset) {
      const fallback: [number, number, number] = [0.5, 1.0, 0.5];
      footprintCache.set(key, fallback);
      return fallback;
    }
    const sliceRange: [number, number] | undefined = isTree
      ? [0, Math.max(1, Math.floor(asset.h * 0.28))]
      : undefined;
    const fp = computeAssetFootprintCollider(asset, sliceRange);
    const out: [number, number, number] = [
      fp.halfExtents[0],
      fp.halfExtents[1],
      fp.halfExtents[2],
    ];
    footprintCache.set(key, out);
    return out;
  };

  // 1. Spawn all static props from layout.props and register obb2d colliders
  const spawnedIds = new Set<string>();
  const spawnOps: Array<{ op: "spawn"; entity: EntityState }> = [];

  for (let i = 0; i < layout.props.length; i++) {
    const p = layout.props[i];
    const resolved = resolvePropAsset(p.assetKind, p.scale, assets);
    const rot = yawQuat(p.yaw);
    const ent: EntityState = {
      id: p.id,
      assetId: resolved.assetId,
      pos: [p.pos[0], p.pos[1], p.pos[2]],
      rot,
      scale: resolved.entityScale,
      static: true,
      castShadow: true,
      outline: true,
      tag: p.assetKind,
    };
    if (p.sway !== undefined && p.sway !== 0) {
      ent.sway = p.sway;
    }
    spawnOps.push({ op: "spawn", entity: ent });
    spawnedIds.add(p.id);

    // Register solid obb2d collider (skip torii; torii gets two explicit pillar colliders below)
    if (p.solid && p.assetKind !== "torii") {
      const baseHalf = getFootprintHalfExtents(resolved.assetId, resolved.isTree);
      let hx = baseHalf[0] * resolved.entityScale;
      let hy = Math.max(1.0, baseHalf[1] * resolved.entityScale);
      let hz = baseHalf[2] * resolved.entityScale;
      if (resolved.isTree && p.colliderHalf) {
        hx = Math.min(hx, p.colliderHalf[0]);
        hz = Math.min(hz, p.colliderHalf[2]);
      }
      app.physics.addBody({
        id: `col_${p.id}`,
        entityId: p.id,
        kind: "static",
        shape: { type: "obb2d", halfExtents: [hx, hy, hz], yaw: p.yaw },
        pos: [p.pos[0], p.pos[1] + hy, p.pos[2]],
        rot,
        layer: LAYER_WORLD,
        tag: p.assetKind,
      });
    }
  }

  // Ensure every lantern in layout.lanterns has a spawned mesh & collider if not already in layout.props
  for (let i = 0; i < layout.lanterns.length; i++) {
    const lan = layout.lanterns[i];
    if (spawnedIds.has(lan.id)) continue;
    const facingYaw = lan.pos[0] < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    const rot = yawQuat(facingYaw);
    spawnOps.push({
      op: "spawn",
      entity: {
        id: lan.id,
        assetId: assets.lanternId,
        pos: [lan.pos[0], lan.pos[1], lan.pos[2]],
        rot,
        scale: 1.0,
        static: true,
        castShadow: true,
        outline: true,
        tag: "lantern",
      },
    });
    spawnedIds.add(lan.id);

    const baseHalf = getFootprintHalfExtents(assets.lanternId, false);
    const hy = Math.max(1.0, baseHalf[1]);
    app.physics.addBody({
      id: `col_${lan.id}`,
      entityId: lan.id,
      kind: "static",
      shape: { type: "obb2d", halfExtents: [baseHalf[0], hy, baseHalf[2]], yaw: facingYaw },
      pos: [lan.pos[0], lan.pos[1] + hy, lan.pos[2]],
      rot,
      layer: LAYER_WORLD,
      tag: "lantern",
    });
  }

  // Two explicit separate torii pillar obb2d colliders so fighters pass cleanly under the archway
  app.physics.addBody({
    id: "col_torii_pillar_l",
    kind: "static",
    shape: { type: "obb2d", halfExtents: [0.38, 2.2, 0.38], yaw: 0 },
    pos: [TORII_POS[0] - 1.55, 1.8, TORII_POS[1]],
    layer: LAYER_WORLD,
    tag: "torii_pillar",
  });
  app.physics.addBody({
    id: "col_torii_pillar_r",
    kind: "static",
    shape: { type: "obb2d", halfExtents: [0.38, 2.2, 0.38], yaw: 0 },
    pos: [TORII_POS[0] + 1.55, 1.8, TORII_POS[1]],
    layer: LAYER_WORLD,
    tag: "torii_pillar",
  });

  // Four border walls at +/-(FIELD_WORLD_HALF - FIELD_BORDER)
  const arenaBound = FIELD_WORLD_HALF - FIELD_BORDER;
  const wallHalfThick = 1.5;
  const wallHalfHeight = 4.0;
  const wallHalfSpan = FIELD_WORLD_HALF + 2.0;
  app.physics.addBody({
    id: "col_border_n",
    kind: "static",
    shape: { type: "obb2d", halfExtents: [wallHalfSpan, wallHalfHeight, wallHalfThick], yaw: 0 },
    pos: [0, wallHalfHeight, -(arenaBound + wallHalfThick)],
    layer: LAYER_WORLD,
    tag: "border",
  });
  app.physics.addBody({
    id: "col_border_s",
    kind: "static",
    shape: { type: "obb2d", halfExtents: [wallHalfSpan, wallHalfHeight, wallHalfThick], yaw: 0 },
    pos: [0, wallHalfHeight, arenaBound + wallHalfThick],
    layer: LAYER_WORLD,
    tag: "border",
  });
  app.physics.addBody({
    id: "col_border_w",
    kind: "static",
    shape: { type: "obb2d", halfExtents: [wallHalfThick, wallHalfHeight, wallHalfSpan], yaw: 0 },
    pos: [-(arenaBound + wallHalfThick), wallHalfHeight, 0],
    layer: LAYER_WORLD,
    tag: "border",
  });
  app.physics.addBody({
    id: "col_border_e",
    kind: "static",
    shape: { type: "obb2d", halfExtents: [wallHalfThick, wallHalfHeight, wallHalfSpan], yaw: 0 },
    pos: [arenaBound + wallHalfThick, wallHalfHeight, 0],
    layer: LAYER_WORLD,
    tag: "border",
  });

  // Spawn Ronin hero entity
  const ronin: RoninActor = {
    pos: [PLAYER_SPAWN[0], 0, PLAYER_SPAWN[1]],
    yaw: 0,
    hp: 6,
    maxHp: 6,
    spirit: 2.0,
    maxSpirit: 3.0,
    state: "idle",
    stateElapsed: 0,
    stateDuration: 0,
    animTime: 0,
    hitCount: 0,
    comboStep: 0,
    dashDirX: 0,
    dashDirZ: -1,
    dashSmokeAcc: 0,
    dashCooldown: 0,
    invulnTimer: 0,
    guardParryTimer: 0,
    hitFlashTimer: 0,
    knockVel: [0, 0, 0],
  };

  spawnOps.push({
    op: "spawn",
    entity: {
      id: "ronin",
      assetId: assets.roninClips.idle[0],
      pos: [ronin.pos[0], 0, ronin.pos[2]],
      rot: yawQuat(ronin.yaw),
      scale: 1.0,
      aaPriority: "hero",
      castShadow: true,
      outline: true,
      cutoutExempt: true,
      tag: "player",
    },
  });

  app.world.applyPatch(spawnOps, false);

  app.physics.addBody({
    id: "ronin",
    entityId: "ronin",
    kind: "kinematic",
    shape: { type: "capsule", radius: RONIN_RADIUS, halfHeight: 0.44 },
    pos: [ronin.pos[0], 0.9, ronin.pos[2]],
    layer: LAYER_PLAYER,
    mask: LAYER_WORLD | LAYER_ENEMY,
    tag: "player",
  });

  // 2. Bake NavGrid from static physics colliders
  const nav = new NavGrid({
    width: 64,
    depth: 64,
    cellSize: 1.7,
    originX: -54.4,
    originZ: -54.4,
  });
  nav.bakeFromPhysics(app.physics, { inflate: 0.35 });
  // Keep central archway passage walkable across the 2.34u gap between the two torii pillars
  nav.stampBox(TORII_POS[0] - 0.9, TORII_POS[1] - 0.9, TORII_POS[0] + 0.9, TORII_POS[1] + 0.9, false);
  const [spawnCx, spawnCz] = nav.worldToCell(PLAYER_SPAWN[0], PLAYER_SPAWN[1]);
  nav.setBlocked(spawnCx, spawnCz, false);
  const [yardCx, yardCz] = nav.worldToCell(SHRINE_YARD[0], SHRINE_YARD[1]);
  nav.setBlocked(yardCx, yardCz, false);

  // 3. Attach GPU FoliageFields
  const totalTufts = enableFoliage
    ? layout.grassTufts.length + layout.pampasTufts.length
    : 0;
  if (enableFoliage) {
    doc.foliageFields = [
      {
        id: "field_grass",
        assetId: assets.grassId,
        tufts: layout.grassTufts,
        crossedFins: true,
        castShadow: true,
        revision: 1,
      },
      {
        id: "field_pampas",
        assetId: assets.pampasId,
        tufts: layout.pampasTufts,
        crossedFins: true,
        castShadow: true,
        revision: 1,
      },
    ];
  } else {
    doc.foliageFields = [];
  }

  // Combat, wave, camera, audio & VFX runtime state
  let started = false;
  let gameOver = false;
  let wave = 0;
  let kills = 0;
  let parries = 0;
  let nextBanditSeq = 1;
  let waveClearTimer = 0;
  let weatherPreset: WeatherPreset = "dusk";
  let muted = false;

  let bannerMessage: string | null = null;
  let bannerTimer = 0;

  let camYawDeg = DEFAULT_CAM_YAW_DEG;
  let camPitchDeg = DEFAULT_CAM_PITCH_DEG;
  let camDistance = DEFAULT_CAM_DISTANCE;
  const camTargetCur: Vec3 = [0, 1.3, 6.5];
  const pixelShake = new PixelShake({ decay: 16, snapPx: 0.03 });
  const shakeScratch: [number, number] = [0, 0];

  let touchMoveX = 0;
  let touchMoveY = 0;
  let pendingPointerAction: PendingPointerAction | null = null;

  const engagementSlots = new EngagementSlots({
    maxEngaged: 2,
    ringRadius: 4.5,
    swingGapSec: 0.55,
  });

  const bandits: BanditActor[] = [];
  const galeWaves: GaleProjectile[] = [];
  const whirlWaves: WhirlShockwave[] = [];
  const flashLights: DynamicFlashLight[] = [];
  const vfxParticles: CombatBillboardParticle[] = [];

  // Initialize persistent ambient crimson maple petals & golden stream/lantern fireflies (using rng.fx)
  const petals: AmbientPetal[] = [];
  const petalColors: readonly RGB[] = [
    [214, 56, 46],
    [232, 82, 52],
    [242, 134, 56],
    [194, 42, 40],
  ];
  const spawnPetal = (p: AmbientPetal, randomHeight: boolean): void => {
    const centers = layout.mapleCanopyCenters;
    if (centers.length > 0) {
      const c = centers[app.rng.fx.int(0, centers.length - 1)];
      const a = app.rng.fx.range(0, TWO_PI);
      const r = app.rng.fx.range(0.4, 3.4);
      p.pos[0] = c[0] + Math.cos(a) * r;
      p.pos[1] = randomHeight ? app.rng.fx.range(0.5, c[1] + 2.2) : c[1] + app.rng.fx.range(0.2, 2.4);
      p.pos[2] = c[2] + Math.sin(a) * r;
    } else {
      p.pos[0] = app.rng.fx.range(-32, 32);
      p.pos[1] = randomHeight ? app.rng.fx.range(0.6, 5.5) : app.rng.fx.range(3.5, 6.2);
      p.pos[2] = app.rng.fx.range(-32, 26);
    }
    p.vy = app.rng.fx.range(0.42, 0.88);
    p.phase = app.rng.fx.range(0, TWO_PI);
    p.spin = app.rng.fx.range(0, TWO_PI);
    p.spinSpeed = app.rng.fx.range(-3.2, 3.2);
    p.scale = app.rng.fx.range(0.32, 0.54);
    p.color = petalColors[app.rng.fx.int(0, petalColors.length - 1)];
  };

  for (let i = 0; i < PETAL_COUNT; i++) {
    const p: AmbientPetal = {
      pos: [0, 2, 0],
      vy: 0.6,
      phase: 0,
      spin: 0,
      spinSpeed: 1,
      scale: 0.4,
      color: petalColors[0],
    };
    spawnPetal(p, true);
    petals.push(p);
  }

  const fireflies: AmbientFirefly[] = [];
  for (let i = 0; i < FIREFLY_COUNT; i++) {
    if (i < layout.lanterns.length && i < 14) {
      const lan = layout.lanterns[i];
      fireflies.push({
        baseX: lan.pos[0] + app.rng.fx.range(-2.2, 2.2),
        baseY: app.rng.fx.range(0.75, 2.25),
        baseZ: lan.pos[2] + app.rng.fx.range(-2.2, 2.2),
        orbitR: app.rng.fx.range(0.55, 1.5),
        speed: app.rng.fx.range(0.7, 1.45),
        phase: app.rng.fx.range(0, TWO_PI),
        scale: app.rng.fx.range(0.24, 0.38),
      });
    } else {
      const fx = app.rng.fx.range(-26, 26);
      const fz = streamCenterZ(fx) + app.rng.fx.range(-2.4, 2.4);
      fireflies.push({
        baseX: fx,
        baseY: app.rng.fx.range(0.65, 1.85),
        baseZ: fz,
        orbitR: app.rng.fx.range(0.7, 1.9),
        speed: app.rng.fx.range(0.65, 1.35),
        phase: app.rng.fx.range(0, TWO_PI),
        scale: app.rng.fx.range(0.24, 0.38),
      });
    }
  }

  // Stride footstep tracker for ronin
  const strideTracker = app.audio.createStrideTracker(1.6, (pos) => {
    const inStream = signedDistToStream(pos[0], pos[2]) < 0;
    app.audio.play("step", {
      volume: inStream ? 0.38 : 0.3,
      pitch: inStream ? 1.28 : 1.0,
      pitchJitter: 0.08,
      gainJitter: 0.08,
      pos,
    });
  });

  // Helper: banner messaging
  const showBanner = (msg: string, durationSec = 2.0): void => {
    bannerMessage = msg;
    bannerTimer = durationSec;
  };

  // Helper: dynamic combat flash lights (capped at 6)
  const addFlashLight = (
    pos: Vec3,
    color: RGB,
    radius: number,
    intensity: number,
    duration: number,
  ): void => {
    if (flashLights.length >= MAX_COMBAT_FLASH_LIGHTS) {
      flashLights.shift();
    }
    flashLights.push({
      pos: [pos[0], pos[1], pos[2]],
      color: [color[0], color[1], color[2]],
      radius,
      intensity,
      age: 0,
      duration: Math.max(0.04, duration),
    });
  };

  // Helper: combat VFX billboard particles
  const addVfx = (p: Omit<CombatBillboardParticle, "age">): void => {
    if (vfxParticles.length >= MAX_VFX_BILLBOARDS) {
      vfxParticles.shift();
    }
    vfxParticles.push({ ...p, age: 0 });
  };

  const spawnSparkBurst = (origin: Vec3, count: number, color: RGB, speedMin = 4, speedMax = 10): void => {
    for (let i = 0; i < count; i++) {
      const ang = app.rng.fx.range(0, TWO_PI);
      const spd = app.rng.fx.range(speedMin, speedMax);
      const vy = app.rng.fx.range(2.2, 6.2);
      addVfx({
        pos: [
          origin[0] + app.rng.fx.range(-0.18, 0.18),
          origin[1] + app.rng.fx.range(-0.15, 0.2),
          origin[2] + app.rng.fx.range(-0.18, 0.18),
        ],
        vel: [Math.cos(ang) * spd, vy, Math.sin(ang) * spd],
        gravity: -18,
        drag: 3.5,
        scaleStart: app.rng.fx.range(0.45, 0.8),
        scaleEnd: 0.06,
        spin: app.rng.fx.range(0, TWO_PI),
        spinVel: app.rng.fx.range(-6, 6),
        color,
        alphaStart: 1.0,
        alphaEnd: 0.0,
        shape: "spark",
        additive: true,
        glow: 1.0,
        lit: false,
        depthBias: 0.45,
        life: app.rng.fx.range(0.18, 0.34),
      });
    }
  };

  const spawnSmokePuff = (origin: Vec3, color: RGB = [212, 200, 178]): void => {
    addVfx({
      pos: [
        origin[0] + app.rng.fx.range(-0.22, 0.22),
        origin[1] + app.rng.fx.range(0.12, 0.32),
        origin[2] + app.rng.fx.range(-0.22, 0.22),
      ],
      vel: [app.rng.fx.range(-0.9, 0.9), app.rng.fx.range(0.6, 1.4), app.rng.fx.range(-0.9, 0.9)],
      gravity: 0.5,
      drag: 4.0,
      scaleStart: 0.55,
      scaleEnd: 1.25,
      spin: app.rng.fx.range(0, TWO_PI),
      spinVel: app.rng.fx.range(-1.5, 1.5),
      color,
      alphaStart: 0.58,
      alphaEnd: 0.0,
      shape: "smoke",
      additive: false,
      glow: 0.0,
      lit: true,
      depthBias: 0.25,
      life: app.rng.fx.range(0.28, 0.45),
    });
  };

  const spawnSlashArc = (
    origin: Vec3,
    yaw: number,
    scale: number,
    color: RGB,
    spinOffset = 0,
    life = 0.16,
  ): void => {
    const [fx, fz] = yawToForwardXZ(yaw);
    addVfx({
      pos: [origin[0] + fx * 1.15, origin[1] + 1.05, origin[2] + fz * 1.15],
      vel: [fx * 1.8, 0.2, fz * 1.8],
      gravity: 0,
      drag: 6.0,
      scaleStart: scale,
      scaleEnd: scale * 1.22,
      spin: spinOffset,
      spinVel: spinOffset >= 0 ? 4.5 : -4.5,
      color,
      alphaStart: 0.98,
      alphaEnd: 0.0,
      shape: "slash",
      additive: true,
      glow: 0.95,
      lit: false,
      depthBias: 0.55,
      life,
    });
  };

  // Weather preset application
  const syncPointLights = (timeSec: number): void => {
    const cfg = WEATHER_PRESETS[weatherPreset];
    const lights: PointLightState[] = [];
    for (let i = 0; i < layout.lanterns.length; i++) {
      const lan = layout.lanterns[i];
      const rule = LANTERN_BLINK_TABLE[lan.blinkRuleIndex % LANTERN_BLINK_TABLE.length];
      const baseInt =
        cfg.lanternIntensityOverride !== null
          ? cfg.lanternIntensityOverride
          : lan.intensity * cfg.lanternIntensityScale;
      const flicker = evalBlinkMul(rule, timeSec + i * 0.17);
      lights.push({
        pos: [lan.lightPos[0], lan.lightPos[1], lan.lightPos[2]],
        radius: lan.radius,
        color: [lan.color[0], lan.color[1], lan.color[2]],
        intensity: Number((baseInt * flicker).toFixed(3)),
      });
    }
    for (let i = 0; i < flashLights.length; i++) {
      const fl = flashLights[i];
      const fade = clamp(1 - fl.age / fl.duration, 0, 1);
      const ease = fade * fade;
      if (ease <= 0.01) continue;
      lights.push({
        pos: [fl.pos[0], fl.pos[1], fl.pos[2]],
        radius: fl.radius,
        color: fl.color,
        intensity: fl.intensity * ease,
      });
    }
    doc.lighting.pointLights = lights;
  };

  const applyWeatherPreset = (preset: WeatherPreset): void => {
    weatherPreset = preset;
    const cfg = WEATHER_PRESETS[preset];
    doc.lighting.timeOfDay = cfg.timeOfDay;
    doc.lighting.sunAzimuthDeg = cfg.sunAzimuthDeg;
    doc.lighting.sunElevationDeg = cfg.sunElevationDeg;
    doc.lighting.fogDensity = cfg.fogDensity;
    doc.wind = {
      dir: [cfg.wind.dir[0], cfg.wind.dir[1]],
      strength: cfg.wind.strength,
      gustLen: cfg.wind.gustLen,
      gustSpeed: cfg.wind.gustSpeed,
      flutterFreq: cfg.wind.flutterFreq,
    };
    doc.weather = {
      rain: cfg.weather.rain,
      mist: cfg.weather.mist,
      mistBaseY: cfg.weather.mistBaseY,
      mistFalloff: cfg.weather.mistFalloff,
      wetness: cfg.weather.wetness,
      groundY: cfg.weather.groundY,
    };
    syncPointLights(doc.time);
    app.audio.syncWeatherFromWorld(app.world, ronin.pos, started ? 0.78 : 0.48);
  };

  // Camera positioning helper
  const updateCameraTransform = (dt: number, immediate = false): void => {
    const time = doc.time;
    let desiredX: number;
    let desiredY: number;
    let desiredZ: number;
    let effectiveYawDeg = camYawDeg;

    if (!started) {
      // Serene title vista framing the torii archway, lanterns, ronin, and crimson maple shrine
      desiredX = Math.sin(time * 0.22) * 1.6;
      desiredY = 1.35;
      desiredZ = 5.5 + Math.cos(time * 0.18) * 1.1;
      effectiveYawDeg = camYawDeg + Math.sin(time * 0.16) * 6.5;
    } else {
      const [fx, fz] = yawToForwardXZ(ronin.yaw);
      desiredX = ronin.pos[0] + fx * 0.65;
      desiredY = 1.2;
      desiredZ = ronin.pos[2] + fz * 0.65;
    }

    if (immediate) {
      camTargetCur[0] = desiredX;
      camTargetCur[1] = desiredY;
      camTargetCur[2] = desiredZ;
    } else {
      const lambda = started ? 8.5 : 3.2;
      camTargetCur[0] = damp(camTargetCur[0], desiredX, lambda, dt);
      camTargetCur[1] = damp(camTargetCur[1], desiredY, lambda, dt);
      camTargetCur[2] = damp(camTargetCur[2], desiredZ, lambda, dt);
    }

    const [sx, sy] = pixelShake.step(dt, shakeScratch);
    const yawRad = effectiveYawDeg * DEG_TO_RAD;
    const pitchRad = camPitchDeg * DEG_TO_RAD;
    const horiz = Math.cos(pitchRad) * camDistance;

    // Camera horizontal right vector for shake projection
    const rightX = Math.cos(yawRad);
    const rightZ = -Math.sin(yawRad);

    const tx = camTargetCur[0] + rightX * sx;
    const ty = camTargetCur[1] + sy * 0.65;
    const tz = camTargetCur[2] + rightZ * sx;

    doc.camera.mode = "free";
    doc.camera.fovDeg = 38;
    doc.camera.near = 0.5;
    doc.camera.far = 260;
    doc.camera.up = [0, 1, 0];
    doc.camera.target = [tx, ty, tz];
    doc.camera.pos = [
      tx + Math.sin(yawRad) * horiz,
      ty + Math.sin(pitchRad) * camDistance,
      tz + Math.cos(yawRad) * horiz,
    ];

    const camFwdX = -Math.sin(yawRad);
    const camFwdZ = -Math.cos(yawRad);
    app.audio.setListener(ronin.pos, [camFwdX, 0, camFwdZ], [0, 1, 0]);
  };

  // Wave & bandit spawning
  const removeBanditAt = (idx: number): void => {
    const b = bandits[idx];
    engagementSlots.releaseSlot(b.id);
    app.physics.removeBody(b.id);
    app.world.applyPatch([{ op: "remove", entityId: b.id }], false);
    bandits.splice(idx, 1);
  };

  const clearAllBandits = (): void => {
    while (bandits.length > 0) {
      removeBanditAt(bandits.length - 1);
    }
    engagementSlots.clear();
  };

  const countAliveBandits = (): number => {
    let n = 0;
    for (let i = 0; i < bandits.length; i++) {
      if (bandits[i].state !== "down") n++;
    }
    return n;
  };

  const spawnWave = (waveNum: number): void => {
    wave = waveNum;
    const targetAlive = Math.min(6, 2 + waveNum);
    const curAlive = countAliveBandits();
    const toSpawn = Math.max(0, targetAlive - curAlive);
    if (toSpawn === 0) return;

    // Score spawn points preferring 10..20 units from ronin along the torii & flanking lanes
    const candidates = layout.banditSpawns.map((pt, idx) => {
      const dist = Math.hypot(pt[0] - ronin.pos[0], pt[1] - ronin.pos[2]);
      const inBand = dist >= 9.5 && dist <= 20.5;
      const distPenalty = inBand ? Math.abs(dist - 14.5) : Math.abs(dist - 14.5) + 18;
      const jitter = app.rng.sim.range(0, 3.2);
      return { pt, idx, score: distPenalty + jitter };
    });
    candidates.sort((a, b) => (a.score !== b.score ? a.score - b.score : a.idx - b.idx));

    const ops: Array<{ op: "spawn"; entity: EntityState }> = [];
    const maxHp = waveNum <= 1 ? 2 : 3;

    for (let k = 0; k < toSpawn; k++) {
      const pick = candidates[k % candidates.length];
      let sx = pick.pt[0] + app.rng.sim.range(-0.6, 0.6);
      let sz = pick.pt[1] + app.rng.sim.range(-0.6, 0.6);
      const pushed = app.physics.pushOut([sx, 0.9, sz], BANDIT_RADIUS + 0.12, [0, 1.8], LAYER_WORLD);
      sx = pushed.pos[0];
      sz = pushed.pos[2];

      const id = `bandit_${nextBanditSeq++}`;
      const yaw = dirToYaw(ronin.pos[0] - sx, ronin.pos[2] - sz);

      const actor: BanditActor = {
        id,
        pos: [sx, 0, sz],
        yaw,
        hp: maxHp,
        maxHp,
        state: "run",
        stateElapsed: 0,
        stateDuration: 0,
        animTime: app.rng.sim.range(0, 1.5),
        hitFired: false,
        attackCooldown: app.rng.sim.range(0.2, 0.65),
        hitFlashTimer: 0,
        knockVel: [0, 0, 0],
        path: [],
        pathIndex: 0,
        pathTimer: 0,
        telegraphPulse: 0,
      };
      bandits.push(actor);

      ops.push({
        op: "spawn",
        entity: {
          id,
          assetId: assets.banditClips.idle[0],
          pos: [sx, 0, sz],
          rot: yawQuat(yaw),
          scale: 1.0,
          castShadow: true,
          outline: true,
          tag: "enemy",
        },
      });

      app.physics.addBody({
        id,
        entityId: id,
        kind: "kinematic",
        shape: { type: "capsule", radius: BANDIT_RADIUS, halfHeight: 0.44 },
        pos: [sx, 0.9, sz],
        layer: LAYER_ENEMY,
        mask: LAYER_WORLD | LAYER_PLAYER,
        tag: "enemy",
      });
    }

    if (ops.length > 0) {
      app.world.applyPatch(ops, false);
    }

    showBanner(waveNum === 1 ? "WAVE 1 · DEFEND THE SHRINE" : `WAVE ${waveNum}`, 1.75);
    app.audio.play("wave", { volume: 0.62, pos: ronin.pos });
  };

  // Damage & hit resolution
  const applyBanditDamage = (
    b: BanditActor,
    baseDamage: number,
    knockOrigin: Vec3,
    knockStrength: number,
    hitStopHit: number,
    hitStopKill: number,
    grantSpirit: number,
    shakeHit: number,
  ): boolean => {
    if (b.state === "down") return false;
    const dmg = b.state === "stun" ? Math.max(baseDamage, 2) : baseDamage;
    b.hp = Math.max(0, b.hp - dmg);
    b.hitFlashTimer = 0.14;

    const dx = b.pos[0] - knockOrigin[0];
    const dz = b.pos[2] - knockOrigin[2];
    const dLen = Math.hypot(dx, dz);
    const kx = dLen > 1e-4 ? dx / dLen : -Math.sin(ronin.yaw);
    const kz = dLen > 1e-4 ? dz / dLen : -Math.cos(ronin.yaw);
    b.knockVel[0] = kx * knockStrength;
    b.knockVel[2] = kz * knockStrength;

    if (grantSpirit > 0) {
      ronin.spirit = Math.min(ronin.maxSpirit, ronin.spirit + grantSpirit);
    }

    const hitPos: Vec3 = [b.pos[0], 1.05, b.pos[2]];

    if (b.hp <= 0) {
      b.state = "down";
      b.stateElapsed = 0;
      b.stateDuration = 1.85;
      kills += 1;
      engagementSlots.releaseSlot(b.id);
      app.physics.removeBody(b.id);
      app.freezeSim(hitStopKill);
      pixelShake.trigger(shakeHit + 0.18);
      app.audio.play("kill", { volume: 0.8, pitchJitter: 0.06, pos: b.pos });
      spawnSparkBurst(hitPos, 10, [255, 206, 112], 5.0, 12.0);
      addFlashLight(hitPos, [255, 190, 96], 6.5, 2.2, 0.2);
      return true;
    }

    // Interrupt windup on heavy stun or stagger briefly
    if (b.state === "windup") {
      b.state = "run";
      b.stateElapsed = 0;
      b.attackCooldown = Math.max(b.attackCooldown, 0.55);
    }
    app.freezeSim(hitStopHit);
    pixelShake.trigger(shakeHit);
    app.audio.play("hit", { volume: 0.78, pitchJitter: 0.08, pos: b.pos });
    spawnSparkBurst(hitPos, 6, [255, 224, 148], 4.0, 9.5);
    addFlashLight(hitPos, [255, 188, 108], 5.2, 1.5, 0.14);
    return false;
  };

  const applyBanditAttackOnRonin = (attacker: BanditActor): void => {
    if (ronin.state === "dead") return;

    // Guard & Timed Parry check
    if (ronin.state === "guard") {
      const hitPos: Vec3 = [
        (ronin.pos[0] + attacker.pos[0]) * 0.5,
        1.15,
        (ronin.pos[2] + attacker.pos[2]) * 0.5,
      ];
      if (ronin.guardParryTimer > 0) {
        // PERFECT TIMED PARRY!
        parries += 1;
        ronin.spirit = Math.min(ronin.maxSpirit, ronin.spirit + 1.0);
        ronin.guardParryTimer = 0;
        ronin.stateElapsed = Math.max(ronin.stateElapsed, 0.24);
        ronin.invulnTimer = Math.max(ronin.invulnTimer, 0.35);

        attacker.state = "stun";
        attacker.stateElapsed = 0;
        attacker.stateDuration = 1.1;
        attacker.hitFired = true;
        attacker.hitFlashTimer = 0.22;
        engagementSlots.releaseSlot(attacker.id);

        const dx = attacker.pos[0] - ronin.pos[0];
        const dz = attacker.pos[2] - ronin.pos[2];
        const len = Math.hypot(dx, dz) || 1;
        attacker.knockVel[0] = (dx / len) * 8.5;
        attacker.knockVel[2] = (dz / len) * 8.5;

        app.freezeSim(10);
        pixelShake.trigger(0.55);
        app.audio.play("parry", { volume: 0.9, pitchJitter: 0.04, pos: hitPos });
        spawnSparkBurst(hitPos, 12, [255, 232, 120], 5.5, 13.0);
        addVfx({
          pos: hitPos,
          vel: [0, 0.2, 0],
          gravity: 0,
          drag: 2,
          scaleStart: 0.8,
          scaleEnd: 3.1,
          spin: 0,
          spinVel: 0,
          color: [255, 224, 126],
          alphaStart: 0.95,
          alphaEnd: 0.0,
          shape: "orb",
          additive: true,
          glow: 1.0,
          lit: false,
          depthBias: 0.6,
          life: 0.24,
        });
        addFlashLight(hitPos, [255, 232, 138], 8.5, 2.8, 0.24);
        showBanner("PERFECT PARRY!", 1.2);
      } else {
        // Regular block: 0 damage, light pushback
        const dx = ronin.pos[0] - attacker.pos[0];
        const dz = ronin.pos[2] - attacker.pos[2];
        const len = Math.hypot(dx, dz) || 1;
        ronin.knockVel[0] = (dx / len) * 4.5;
        ronin.knockVel[2] = (dz / len) * 4.5;
        app.audio.play("guard", { volume: 0.65, pos: hitPos });
        spawnSparkBurst(hitPos, 5, [220, 234, 255], 3.0, 7.0);
        addFlashLight(hitPos, [210, 228, 255], 4.5, 1.2, 0.12);
      }
      return;
    }

    if (ronin.invulnTimer > 0) return;

    // Ronin takes a clean hit
    ronin.hp = Math.max(0, ronin.hp - 1);
    ronin.hitFlashTimer = 0.18;
    ronin.invulnTimer = 0.65;
    const dx = ronin.pos[0] - attacker.pos[0];
    const dz = ronin.pos[2] - attacker.pos[2];
    const len = Math.hypot(dx, dz) || 1;
    ronin.knockVel[0] = (dx / len) * 9.0;
    ronin.knockVel[2] = (dz / len) * 9.0;

    app.freezeSim(6);
    pixelShake.trigger(0.45);
    app.audio.play("hurt", { volume: 0.82, pos: ronin.pos });
    spawnSparkBurst([ronin.pos[0], 1.0, ronin.pos[2]], 7, [255, 92, 76], 4.0, 9.0);
    addFlashLight([ronin.pos[0], 1.1, ronin.pos[2]], [255, 84, 68], 5.5, 1.8, 0.18);

    if (ronin.hp <= 0) {
      ronin.state = "dead";
      ronin.stateElapsed = 0;
      ronin.stateDuration = 1.0;
      gameOver = true;
      showBanner("FALLEN IN THE REEDS", 10.0);
    } else {
      ronin.state = "hurt";
      ronin.stateElapsed = 0;
      ronin.stateDuration = 0.22;
    }
  };

  // Helper: read combined keyboard + touch world-space movement direction
  const sampleMoveWorldXZ = (): [number, number] => {
    const [kx, kz] = app.input.vector2WorldXZ(doc.camera, "left", "right", "up", "down");
    let wx = kx;
    let wz = kz;

    if (Math.abs(touchMoveX) > 1e-4 || Math.abs(touchMoveY) > 1e-4) {
      const cam = doc.camera;
      let fx = cam.target[0] - cam.pos[0];
      let fz = cam.target[2] - cam.pos[2];
      const fLen = Math.hypot(fx, fz);
      if (fLen > 1e-6) {
        fx /= fLen;
        fz /= fLen;
      } else {
        fx = 0;
        fz = -1;
      }
      const rx = -fz;
      const rz = fx;
      const fwdIn = -touchMoveY;
      wx += rx * touchMoveX + fx * fwdIn;
      wz += rz * touchMoveX + fz * fwdIn;
    }

    const len = Math.hypot(wx, wz);
    if (len > 1) {
      wx /= len;
      wz /= len;
    }
    return [wx, wz];
  };

  const getAliveAimTargets = (): Array<{ id: string; pos: Vec3; radius: number }> => {
    const out: Array<{ id: string; pos: Vec3; radius: number }> = [];
    for (let i = 0; i < bandits.length; i++) {
      const b = bandits[i];
      if (b.state !== "down") {
        out.push({ id: b.id, pos: b.pos, radius: BANDIT_RADIUS });
      }
    }
    return out;
  };

  // Start ronin combat actions
  const tryExecuteAction = (
    kind: FieldPointerActionKind,
    moveXZ: [number, number],
    overrideDirXZ: [number, number] | null,
  ): boolean => {
    const hasMove = Math.hypot(moveXZ[0], moveXZ[1]) > 0.15;
    const [curFx, curFz] = yawToForwardXZ(ronin.yaw);
    const aimDir: [number, number] = overrideDirXZ
      ? overrideDirXZ
      : hasMove
        ? moveXZ
        : [curFx, curFz];

    if (kind === "guard") {
      ronin.state = "guard";
      ronin.stateElapsed = 0;
      ronin.stateDuration = 0.4;
      ronin.guardParryTimer = 0.24;
      ronin.hitCount = 0;
      if (overrideDirXZ) {
        ronin.yaw = dirToYaw(overrideDirXZ[0], overrideDirXZ[1]);
      } else {
        const nearest = findConeAimTarget(ronin.pos, aimDir, getAliveAimTargets(), 6.0, -0.4);
        if (nearest) {
          ronin.yaw = dirToYaw(nearest.pos[0] - ronin.pos[0], nearest.pos[2] - ronin.pos[2]);
        }
      }
      app.audio.play("guard", { volume: 0.52, pos: ronin.pos });
      const [fx, fz] = yawToForwardXZ(ronin.yaw);
      addVfx({
        pos: [ronin.pos[0] + fx * 0.7, 1.05, ronin.pos[2] + fz * 0.7],
        vel: [0, 0.1, 0],
        gravity: 0,
        drag: 5,
        scaleStart: 0.7,
        scaleEnd: 0.95,
        spin: 0,
        spinVel: 2,
        color: [216, 232, 255],
        alphaStart: 0.8,
        alphaEnd: 0.0,
        shape: "spark",
        additive: true,
        glow: 0.85,
        lit: false,
        depthBias: 0.45,
        life: 0.16,
      });
      return true;
    }

    if (kind === "dash") {
      if (ronin.dashCooldown > 0) return false;
      const dLen = Math.hypot(aimDir[0], aimDir[1]);
      const dx = dLen > 1e-4 ? aimDir[0] / dLen : curFx;
      const dz = dLen > 1e-4 ? aimDir[1] / dLen : curFz;
      ronin.state = "dash";
      ronin.stateElapsed = 0;
      ronin.stateDuration = 0.16;
      ronin.dashDirX = dx;
      ronin.dashDirZ = dz;
      ronin.dashSmokeAcc = 0;
      ronin.dashCooldown = 0.45;
      ronin.invulnTimer = Math.max(ronin.invulnTimer, 0.2);
      ronin.yaw = dirToYaw(dx, dz);
      app.audio.play("dash", { volume: 0.62, pitchJitter: 0.06, pos: ronin.pos });
      spawnSmokePuff(ronin.pos);
      return true;
    }

    if (kind === "whirl") {
      if (ronin.spirit < 1.0) return false;
      ronin.spirit = Math.max(0, ronin.spirit - 1.0);
      ronin.state = "whirl";
      ronin.stateElapsed = 0;
      ronin.stateDuration = 0.48;
      ronin.hitCount = 0;
      app.audio.play("whirl", { volume: 0.76, pos: ronin.pos });
      whirlWaves.push({
        pos: [ronin.pos[0], 0.4, ronin.pos[2]],
        age: 0,
        duration: 0.48,
        startRadius: 1.3,
        endRadius: 5.8,
      });
      addFlashLight([ronin.pos[0], 1.2, ronin.pos[2]], [255, 168, 86], 8.2, 2.2, 0.36);
      return true;
    }

    if (kind === "gale") {
      if (ronin.spirit < 1.0) return false;
      ronin.spirit = Math.max(0, ronin.spirit - 1.0);
      const aimTarget = findConeAimTarget(ronin.pos, aimDir, getAliveAimTargets(), 14.0, 0.35);
      let gx = aimDir[0];
      let gz = aimDir[1];
      if (aimTarget) {
        gx = aimTarget.pos[0] - ronin.pos[0];
        gz = aimTarget.pos[2] - ronin.pos[2];
      }
      const gLen = Math.hypot(gx, gz);
      if (gLen > 1e-4) {
        gx /= gLen;
        gz /= gLen;
      } else {
        gx = curFx;
        gz = curFz;
      }
      ronin.yaw = dirToYaw(gx, gz);
      ronin.state = "slash";
      ronin.stateElapsed = 0;
      ronin.stateDuration = 0.22;
      ronin.hitCount = 1; // Do not double-fire melee hit on gale cast
      galeWaves.push({
        pos: [ronin.pos[0] + gx * 1.0, 0.75, ronin.pos[2] + gz * 1.0],
        dirX: gx,
        dirZ: gz,
        speed: 19.0,
        traveled: 0,
        maxRange: 16.0,
        hitIds: new Set<string>(),
        vfxAcc: 0,
      });
      app.audio.play("gale", { volume: 0.76, pos: ronin.pos });
      spawnSlashArc(ronin.pos, ronin.yaw, 2.2, [142, 246, 206], 0.25, 0.22);
      addFlashLight(
        [ronin.pos[0] + gx * 1.5, 1.1, ronin.pos[2] + gz * 1.5],
        [136, 242, 204],
        7.5,
        2.0,
        0.24,
      );
      return true;
    }

    // Default: "slash"
    const aimTarget = findConeAimTarget(ronin.pos, aimDir, getAliveAimTargets(), 4.8, 0.35);
    if (aimTarget) {
      ronin.yaw = dirToYaw(aimTarget.pos[0] - ronin.pos[0], aimTarget.pos[2] - ronin.pos[2]);
    } else if (Math.hypot(aimDir[0], aimDir[1]) > 0.15) {
      ronin.yaw = dirToYaw(aimDir[0], aimDir[1]);
    }
    ronin.state = "slash";
    ronin.stateElapsed = 0;
    ronin.stateDuration = 0.28;
    ronin.hitCount = 0;
    ronin.comboStep = (ronin.comboStep + 1) & 1;
    return true;
  };

  // Per-tick ronin simulation
  const stepRonin = (dt: number): void => {
    ronin.animTime += dt;
    if (ronin.dashCooldown > 0) ronin.dashCooldown = Math.max(0, ronin.dashCooldown - dt);
    if (ronin.invulnTimer > 0) ronin.invulnTimer = Math.max(0, ronin.invulnTimer - dt);
    if (ronin.guardParryTimer > 0) ronin.guardParryTimer = Math.max(0, ronin.guardParryTimer - dt);
    if (ronin.hitFlashTimer > 0) ronin.hitFlashTimer = Math.max(0, ronin.hitFlashTimer - dt);

    if (pendingPointerAction) {
      pendingPointerAction.ttl -= dt;
      if (pendingPointerAction.ttl <= 0) pendingPointerAction = null;
    }

    applyExponentialFriction(ronin.knockVel, KNOCKBACK_FRICTION, dt);

    if (!started || ronin.state === "dead") {
      strideTracker.update(ronin.pos, false);
      syncRoninEntity();
      return;
    }

    // Gentle passive spirit recovery during active combat
    if (ronin.spirit < ronin.maxSpirit) {
      ronin.spirit = Math.min(ronin.maxSpirit, ronin.spirit + 0.05 * dt);
    }

    const moveXZ = sampleMoveWorldXZ();
    const moveMag = Math.hypot(moveXZ[0], moveXZ[1]);

    // Determine whether ronin can accept a buffered or pointer action right now
    const canAct =
      ronin.state === "idle" ||
      ronin.state === "run" ||
      (ronin.state === "slash" && ronin.stateElapsed >= ronin.stateDuration * 0.65) ||
      (ronin.state === "guard" && ronin.stateElapsed >= 0.18);

    if (canAct) {
      if (pendingPointerAction) {
        const pa = pendingPointerAction;
        if (tryExecuteAction(pa.kind, moveXZ, pa.dirXZ)) {
          pendingPointerAction = null;
          app.input.consumeBuffers(ACTION_PRIORITY);
        }
      } else {
        const buffered = app.input.consumeFirstBuffered(ACTION_PRIORITY, 0.15, true) as FieldPointerActionKind | null;
        if (buffered) {
          tryExecuteAction(buffered, moveXZ, null);
        }
      }
    }

    let stepDx = ronin.knockVel[0] * dt;
    let stepDz = ronin.knockVel[2] * dt;
    let isRunning = false;

    if (ronin.state === "idle" || ronin.state === "run") {
      if (moveMag > 0.08) {
        stepDx += moveXZ[0] * RONIN_MOVE_SPEED * dt;
        stepDz += moveXZ[1] * RONIN_MOVE_SPEED * dt;
        const targetYaw = dirToYaw(moveXZ[0], moveXZ[1]);
        ronin.yaw = dampAngle(ronin.yaw, targetYaw, 18.0, dt);
        ronin.state = "run";
        isRunning = true;
      } else {
        ronin.state = "idle";
      }
    } else if (ronin.state === "dash") {
      ronin.stateElapsed += dt;
      stepDx += ronin.dashDirX * RONIN_DASH_SPEED * dt;
      stepDz += ronin.dashDirZ * RONIN_DASH_SPEED * dt;
      ronin.dashSmokeAcc += dt;
      if (ronin.dashSmokeAcc >= 0.036) {
        ronin.dashSmokeAcc -= 0.036;
        spawnSmokePuff(ronin.pos);
      }
      if (ronin.stateElapsed >= ronin.stateDuration) {
        ronin.state = moveMag > 0.08 ? "run" : "idle";
        ronin.stateElapsed = 0;
      }
    } else if (ronin.state === "slash") {
      ronin.stateElapsed += dt;
      const [fx, fz] = yawToForwardXZ(ronin.yaw);
      // Forward lunge during early slash frames
      if (ronin.stateElapsed < 0.11) {
        stepDx += fx * 5.8 * dt;
        stepDz += fz * 5.8 * dt;
      }
      if (ronin.hitCount === 0 && ronin.stateElapsed >= 0.08) {
        ronin.hitCount = 1;
        app.audio.play("swing", { volume: 0.68, pitchJitter: 0.07, pos: ronin.pos });
        const spinSign = ronin.comboStep === 0 ? 0.55 : -0.55;
        spawnSlashArc(ronin.pos, ronin.yaw, 2.15, [255, 240, 206], spinSign, 0.16);
        addFlashLight(
          [ronin.pos[0] + fx * 1.4, 1.15, ronin.pos[2] + fz * 1.4],
          [255, 214, 142],
          5.8,
          1.45,
          0.14,
        );

        const hits = app.physics.querySector({
          origin: [ronin.pos[0], 0.9, ronin.pos[2]],
          dirXZ: [fx, fz],
          radius: 3.0,
          halfAngleRad: 1.15,
          yRange: [0, 2.2],
          mask: LAYER_ENEMY,
          ignoreId: "ronin",
          includeStatic: false,
        });
        for (let i = 0; i < hits.length; i++) {
          const hitId = hits[i].body.id;
          const b = bandits.find((cand) => cand.id === hitId);
          if (b && b.state !== "down") {
            applyBanditDamage(b, 1, ronin.pos, 11.0, 8, 16, 0.25, 0.35);
          }
        }
      }
      if (ronin.stateElapsed >= ronin.stateDuration) {
        ronin.state = moveMag > 0.08 ? "run" : "idle";
        ronin.stateElapsed = 0;
      }
    } else if (ronin.state === "whirl") {
      ronin.stateElapsed += dt;
      // Slight steering allowed during whirl spin
      if (moveMag > 0.1) {
        stepDx += moveXZ[0] * (RONIN_MOVE_SPEED * 0.45) * dt;
        stepDz += moveXZ[1] * (RONIN_MOVE_SPEED * 0.45) * dt;
      }
      ronin.yaw += TWO_PI * 2.1 * dt;

      const shouldCut1 = ronin.hitCount === 0 && ronin.stateElapsed >= 0.1;
      const shouldCut2 = ronin.hitCount === 1 && ronin.stateElapsed >= 0.28;
      if (shouldCut1 || shouldCut2) {
        ronin.hitCount += 1;
        for (let k = 0; k < 4; k++) {
          const ang = ronin.yaw + (k * Math.PI) * 0.5;
          spawnSlashArc(ronin.pos, ang, 2.35, [255, 206, 118], k % 2 === 0 ? 0.8 : -0.8, 0.18);
        }
        const [fx, fz] = yawToForwardXZ(ronin.yaw);
        const hits = app.physics.querySector({
          origin: [ronin.pos[0], 0.9, ronin.pos[2]],
          dirXZ: [fx, fz],
          radius: 3.3,
          halfAngleRad: Math.PI,
          yRange: [0, 2.2],
          mask: LAYER_ENEMY,
          ignoreId: "ronin",
          includeStatic: false,
        });
        for (let i = 0; i < hits.length; i++) {
          const hitId = hits[i].body.id;
          const b = bandits.find((cand) => cand.id === hitId);
          if (b && b.state !== "down") {
            applyBanditDamage(b, 1, ronin.pos, 12.0, 6, 14, 0, 0.42);
          }
        }
      }
      if (ronin.stateElapsed >= ronin.stateDuration) {
        ronin.state = moveMag > 0.08 ? "run" : "idle";
        ronin.stateElapsed = 0;
      }
    } else if (ronin.state === "guard") {
      ronin.stateElapsed += dt;
      if (ronin.stateElapsed >= ronin.stateDuration) {
        ronin.state = moveMag > 0.08 ? "run" : "idle";
        ronin.stateElapsed = 0;
      }
    } else if (ronin.state === "hurt") {
      ronin.stateElapsed += dt;
      if (ronin.stateElapsed >= ronin.stateDuration) {
        ronin.state = "idle";
        ronin.stateElapsed = 0;
      }
    }

    if (Math.abs(stepDx) > 1e-6 || Math.abs(stepDz) > 1e-6) {
      const moved = app.physics.moveCircle2D("ronin", [stepDx, stepDz], {
        radius: RONIN_RADIUS,
        mask: LAYER_WORLD,
      });
      ronin.pos[0] = moved.pos[0];
      ronin.pos[2] = moved.pos[2];
    }

    strideTracker.update(ronin.pos, isRunning);
  };

  // Update Gale wind projectiles & Whirl shockwaves
  const stepProjectiles = (dt: number): void => {
    for (let i = galeWaves.length - 1; i >= 0; i--) {
      const g = galeWaves[i];
      const stepDist = g.speed * dt;
      g.pos[0] += g.dirX * stepDist;
      g.pos[2] += g.dirZ * stepDist;
      g.traveled += stepDist;

      g.vfxAcc += dt;
      if (g.vfxAcc >= 0.025) {
        g.vfxAcc -= 0.025;
        addVfx({
          pos: [g.pos[0], 0.95, g.pos[2]],
          vel: [g.dirX * 2.0, 0.15, g.dirZ * 2.0],
          gravity: 0,
          drag: 5,
          scaleStart: 2.0,
          scaleEnd: 2.5,
          spin: dirToYaw(g.dirX, g.dirZ) * 0.25,
          spinVel: 3.0,
          color: [148, 250, 212],
          alphaStart: 0.92,
          alphaEnd: 0.0,
          shape: "slash",
          additive: true,
          glow: 0.95,
          lit: false,
          depthBias: 0.5,
          life: 0.12,
        });
        spawnSmokePuff([g.pos[0], 0.2, g.pos[2]], [204, 232, 220]);
      }

      // Hit every bandit in lane (piercing)
      const hitRad = 1.65 + BANDIT_RADIUS;
      for (let j = 0; j < bandits.length; j++) {
        const b = bandits[j];
        if (b.state === "down" || g.hitIds.has(b.id)) continue;
        const dist = Math.hypot(b.pos[0] - g.pos[0], b.pos[2] - g.pos[2]);
        if (dist <= hitRad) {
          g.hitIds.add(b.id);
          applyBanditDamage(b, 2, [g.pos[0] - g.dirX, 0, g.pos[2] - g.dirZ], 10.5, 6, 12, 0, 0.35);
        }
      }

      const outArena =
        Math.abs(g.pos[0]) > arenaBound ||
        Math.abs(g.pos[2]) > arenaBound ||
        g.traveled >= g.maxRange;
      if (outArena) {
        galeWaves.splice(i, 1);
      }
    }

    for (let i = whirlWaves.length - 1; i >= 0; i--) {
      const w = whirlWaves[i];
      w.age += dt;
      w.pos[0] = ronin.pos[0];
      w.pos[2] = ronin.pos[2];
      if (w.age >= w.duration) {
        whirlWaves.splice(i, 1);
      }
    }
  };

  // Per-tick Bandit AI simulation
  const stepBandits = (dt: number): void => {
    if (!started) return;

    const simTime = doc.time;
    const aliveIds: string[] = [];
    if (ronin.state !== "dead") aliveIds.push("ronin");

    for (let i = bandits.length - 1; i >= 0; i--) {
      const b = bandits[i];
      b.animTime += dt;
      if (b.attackCooldown > 0) b.attackCooldown = Math.max(0, b.attackCooldown - dt);
      if (b.hitFlashTimer > 0) b.hitFlashTimer = Math.max(0, b.hitFlashTimer - dt);
      if (b.pathTimer > 0) b.pathTimer = Math.max(0, b.pathTimer - dt);
      applyExponentialFriction(b.knockVel, KNOCKBACK_FRICTION, dt);

      if (b.state === "down") {
        b.stateElapsed += dt;
        const ent = app.world.getEntity(b.id);
        if (ent) {
          ent.assetId = pickClipFrame(assets.banditClips.down, b.stateElapsed, 0.45, false, 8);
          const fadeStart = b.stateDuration - 0.7;
          ent.alpha = b.stateElapsed > fadeStart
            ? clamp(1 - (b.stateElapsed - fadeStart) / 0.7, 0, 1)
            : 1.0;
          ent.tint = [165, 160, 170, 0];
        }
        if (b.stateElapsed >= b.stateDuration) {
          removeBanditAt(i);
        }
        continue;
      }

      aliveIds.push(b.id);

      let moveDx = b.knockVel[0] * dt;
      let moveDz = b.knockVel[2] * dt;

      const toRoninX = ronin.pos[0] - b.pos[0];
      const toRoninZ = ronin.pos[2] - b.pos[2];
      const distToRonin = Math.hypot(toRoninX, toRoninZ);

      if (b.state === "stun") {
        b.stateElapsed += dt;
        if (b.stateElapsed >= b.stateDuration) {
          b.state = "run";
          b.stateElapsed = 0;
          b.attackCooldown = 0.5;
        }
      } else if (b.state === "windup") {
        b.stateElapsed += dt;
        b.telegraphPulse += dt;
        b.yaw = dampAngle(b.yaw, dirToYaw(toRoninX, toRoninZ), 14.0, dt);
        // Spawn bright amber warning spark glint above blade during windup
        if (b.telegraphPulse >= 0.09) {
          b.telegraphPulse = 0;
          const [bfx, bfz] = yawToForwardXZ(b.yaw);
          addVfx({
            pos: [b.pos[0] + bfx * 0.45, 2.05, b.pos[2] + bfz * 0.45],
            vel: [0, 0.35, 0],
            gravity: 0,
            drag: 4,
            scaleStart: 0.78,
            scaleEnd: 0.18,
            spin: b.stateElapsed * 8,
            spinVel: 4,
            color: [255, 198, 72],
            alphaStart: 1.0,
            alphaEnd: 0.0,
            shape: "spark",
            additive: true,
            glow: 1.0,
            lit: false,
            depthBias: 0.55,
            life: 0.14,
          });
        }
        if (b.stateElapsed >= b.stateDuration) {
          b.state = "slash";
          b.stateElapsed = 0;
          b.stateDuration = 0.22;
          b.hitFired = false;
          app.audio.play("swing_foe", { volume: 0.54, pitchJitter: 0.08, pos: b.pos });
          spawnSlashArc(b.pos, b.yaw, 1.85, [255, 134, 96], -0.45, 0.15);
        }
      } else if (b.state === "slash") {
        b.stateElapsed += dt;
        const [bfx, bfz] = yawToForwardXZ(b.yaw);
        if (b.stateElapsed < 0.09) {
          moveDx += bfx * 5.2 * dt;
          moveDz += bfz * 5.2 * dt;
        }
        if (!b.hitFired && b.stateElapsed >= 0.06) {
          b.hitFired = true;
          if (distToRonin <= 2.55) {
            const dot = distToRonin > 1e-4 ? (toRoninX * bfx + toRoninZ * bfz) / distToRonin : 1;
            if (dot >= 0.22) {
              applyBanditAttackOnRonin(b);
            }
          }
        }
        if (b.state === "slash" && b.stateElapsed >= b.stateDuration) {
          b.state = "run";
          b.stateElapsed = 0;
          b.attackCooldown = 0.68 + app.rng.sim.range(0, 0.36);
          engagementSlots.releaseSlot(b.id);
        }
      } else if (!gameOver) {
        // Seek engagement slot or flank around target ring
        if (distToRonin <= 16.0 || engagementSlots.count < engagementSlots.maxEngaged) {
          engagementSlots.requestSlot(b.id, simTime);
        }

        const engaged = engagementSlots.hasSlot(b.id);
        let goalPos: Vec3;
        if (engaged) {
          goalPos = ronin.pos;
        } else {
          goalPos = engagementSlots.computeRingPos(b.id, ronin.pos, b.pos);
        }

        // Check if ready to telegraph an attack
        if (
          engaged &&
          distToRonin <= 2.4 &&
          b.attackCooldown <= 0 &&
          engagementSlots.canSwing(b.id, simTime)
        ) {
          engagementSlots.recordSwing(b.id, simTime);
          b.state = "windup";
          b.stateElapsed = 0;
          b.stateDuration = 0.38;
          b.telegraphPulse = 0.09; // Immediately emit telegraph spark
          b.yaw = dirToYaw(toRoninX, toRoninZ);
        } else {
          // Determine steering waypoint via LOS or cached A* path
          let steerX = goalPos[0];
          let steerZ = goalPos[2];
          if (!hasLineOfSight(nav, b.pos, goalPos)) {
            if (b.pathTimer <= 0 || b.path.length === 0) {
              b.path = findPath(nav, b.pos, goalPos, { smooth: true });
              b.pathIndex = b.path.length > 1 ? 1 : 0;
              b.pathTimer = 0.42;
            }
            if (b.pathIndex < b.path.length) {
              const wp = b.path[b.pathIndex];
              if (Math.hypot(wp[0] - b.pos[0], wp[2] - b.pos[2]) < 1.1 && b.pathIndex + 1 < b.path.length) {
                b.pathIndex += 1;
              }
              steerX = b.path[b.pathIndex][0];
              steerZ = b.path[b.pathIndex][2];
            }
          } else {
            b.path.length = 0;
          }

          const sdx = steerX - b.pos[0];
          const sdz = steerZ - b.pos[2];
          const sDist = Math.hypot(sdx, sdz);
          const stopDist = engaged ? 1.95 : 0.75;

          if (sDist > stopDist) {
            const spd = engaged ? BANDIT_MOVE_SPEED : BANDIT_MOVE_SPEED * 0.85;
            moveDx += (sdx / sDist) * spd * dt;
            moveDz += (sdz / sDist) * spd * dt;
            b.yaw = dampAngle(b.yaw, dirToYaw(sdx, sdz), 11.0, dt);
            b.state = "run";
          } else {
            b.yaw = dampAngle(b.yaw, dirToYaw(toRoninX, toRoninZ), 10.0, dt);
            b.state = "idle";
          }
        }
      } else {
        b.state = "idle";
      }

      if (Math.abs(moveDx) > 1e-6 || Math.abs(moveDz) > 1e-6) {
        const moved = app.physics.moveCircle2D(b.id, [moveDx, moveDz], {
          radius: BANDIT_RADIUS,
          mask: LAYER_WORLD,
        });
        b.pos[0] = moved.pos[0];
        b.pos[2] = moved.pos[2];
      }
    }

    // Separate all active fighters and project them cleanly out of walls/trees/pillars
    if (aliveIds.length > 1) {
      app.physics.separateCircles(aliveIds, 2, true);
      const rBody = app.physics.getBody("ronin");
      if (rBody) {
        ronin.pos[0] = rBody.pos[0];
        ronin.pos[2] = rBody.pos[2];
      }
      for (let i = 0; i < bandits.length; i++) {
        const b = bandits[i];
        if (b.state === "down") continue;
        const body = app.physics.getBody(b.id);
        if (body) {
          b.pos[0] = body.pos[0];
          b.pos[2] = body.pos[2];
        }
      }
    }

    // Sync bandit entity visuals
    for (let i = 0; i < bandits.length; i++) {
      const b = bandits[i];
      if (b.state === "down") continue;
      const ent = app.world.getEntity(b.id);
      if (!ent) continue;
      ent.pos[0] = b.pos[0];
      ent.pos[1] = 0;
      ent.pos[2] = b.pos[2];
      ent.rot = yawQuat(b.yaw);

      if (b.state === "windup") {
        ent.assetId = pickClipFrame(assets.banditClips.windup, b.stateElapsed, b.stateDuration, false, 8);
      } else if (b.state === "slash") {
        ent.assetId = pickClipFrame(assets.banditClips.slash, b.stateElapsed, b.stateDuration, false, 14);
      } else if (b.state === "stun") {
        ent.assetId = pickClipFrame(assets.banditClips.stun, b.animTime, 1, true, 6);
      } else if (b.state === "run") {
        ent.assetId = pickClipFrame(assets.banditClips.run, b.animTime, 1, true, 11);
      } else {
        ent.assetId = pickClipFrame(assets.banditClips.idle, b.animTime, 1, true, 5);
      }

      if (b.hitFlashTimer > 0) {
        ent.tint = [255, 255, 255, clamp(b.hitFlashTimer / 0.14, 0, 1) * 0.85];
      } else if (b.state === "windup" && b.stateElapsed > b.stateDuration * 0.55) {
        ent.tint = [255, 220, 155, 0.2];
      } else if (b.state === "stun") {
        ent.tint = [255, 232, 138, 0.18];
      } else {
        delete ent.tint;
      }
    }

    // Wave progression check
    if (!gameOver && countAliveBandits() === 0) {
      waveClearTimer += dt;
      if (waveClearTimer >= 1.35) {
        waveClearTimer = 0;
        if (ronin.hp < ronin.maxHp) {
          ronin.hp = Math.min(ronin.maxHp, ronin.hp + 1);
        }
        spawnWave(wave + 1);
      }
    } else {
      waveClearTimer = 0;
    }
  };

  // Sync Ronin entity transform & sprite animation frame
  const syncRoninEntity = (): void => {
    const ent = app.world.getEntity("ronin");
    if (!ent) return;
    ent.pos[0] = ronin.pos[0];
    ent.pos[1] = 0;
    ent.pos[2] = ronin.pos[2];
    ent.rot = yawQuat(ronin.yaw);

    if (ronin.state === "slash") {
      ent.assetId = pickClipFrame(assets.roninClips.slash, ronin.stateElapsed, ronin.stateDuration, false, 14);
    } else if (ronin.state === "whirl") {
      ent.assetId = pickClipFrame(assets.roninClips.whirl, ronin.stateElapsed, ronin.stateDuration, false, 14);
    } else if (ronin.state === "guard") {
      ent.assetId = pickClipFrame(assets.roninClips.guard, ronin.stateElapsed, ronin.stateDuration, false, 10);
    } else if (ronin.state === "dash") {
      ent.assetId = pickClipFrame(assets.roninClips.dash, ronin.stateElapsed, ronin.stateDuration, false, 12);
    } else if (ronin.state === "hurt" || ronin.state === "dead") {
      ent.assetId = pickClipFrame(assets.roninClips.hurt, ronin.stateElapsed, Math.max(0.22, ronin.stateDuration), false, 8);
    } else if (ronin.state === "run") {
      ent.assetId = pickClipFrame(assets.roninClips.run, ronin.animTime, 1, true, 12);
    } else {
      ent.assetId = pickClipFrame(assets.roninClips.idle, ronin.animTime, 1, true, 5);
    }

    if (ronin.hitFlashTimer > 0) {
      ent.tint = [255, 255, 255, clamp(ronin.hitFlashTimer / 0.18, 0, 1) * 0.85];
    } else if (ronin.state === "guard" && ronin.guardParryTimer > 0) {
      ent.tint = [232, 244, 255, 0.22];
    } else {
      delete ent.tint;
    }
  };

  // Update GPU pushers, focus cutouts, dynamic lights, ambient petals/fireflies & combat billboards
  const updateGpuEffects = (dt: number): void => {
    const time = doc.time;
    const wind = doc.wind!;

    // 1. Dynamic flash light decay
    for (let i = flashLights.length - 1; i >= 0; i--) {
      flashLights[i].age += dt;
      if (flashLights[i].age >= flashLights[i].duration) {
        flashLights.splice(i, 1);
      }
    }
    syncPointLights(time);

    // 2. WindPushers (up to 16): Ronin + Whirl shockwaves + Gale waves + alive bandits
    const pushers: WindPusher[] = [];
    pushers.push({
      pos: [ronin.pos[0], 0.4, ronin.pos[2]],
      radius: ronin.state === "dash" ? 2.8 : 2.1,
      strength: ronin.state === "dash" ? 1.55 : 1.15,
      verticalSpan: 3.5,
      treadCutHeight: 0.38,
    });

    for (let i = 0; i < whirlWaves.length && pushers.length < MAX_WIND_PUSHERS; i++) {
      const w = whirlWaves[i];
      const frac = clamp(w.age / w.duration, 0, 1);
      pushers.push({
        pos: [w.pos[0], 0.4, w.pos[2]],
        radius: w.startRadius + (w.endRadius - w.startRadius) * frac,
        strength: 2.0 * (1 - frac * 0.45),
        verticalSpan: 4.5,
        treadCutHeight: 0.42,
      });
    }

    for (let i = 0; i < galeWaves.length && pushers.length < MAX_WIND_PUSHERS; i++) {
      const g = galeWaves[i];
      pushers.push({
        pos: [g.pos[0], 0.4, g.pos[2]],
        radius: 3.0,
        strength: 1.8,
        verticalSpan: 4.5,
        treadCutHeight: 0.4,
      });
    }

    for (let i = 0; i < bandits.length && pushers.length < MAX_WIND_PUSHERS; i++) {
      const b = bandits[i];
      if (b.state === "down") continue;
      pushers.push({
        pos: [b.pos[0], 0.4, b.pos[2]],
        radius: 1.75,
        strength: 0.95,
        verticalSpan: 3.5,
        treadCutHeight: 0.34,
      });
    }
    doc.pushers = pushers;

    // 3. Focus cutout capsule keeping ronin visible behind overhanging maple canopies & torii
    doc.focusCutouts = [
      {
        pos: [ronin.pos[0], 1.1, ronin.pos[2]],
        radius: 1.8,
        halfHeight: 2.0,
        innerKeep: 0.22,
        mode: "bayer",
        excludeEntityId: "ronin",
      },
    ];

    // 4. Billboards: drifting autumn maple petals + golden fireflies + combat VFX
    const billboards: BillboardInstance[] = [];
    const wLen = Math.hypot(wind.dir[0], wind.dir[1]) || 1;
    const wdx = wind.dir[0] / wLen;
    const wdz = wind.dir[1] / wLen;

    for (let i = 0; i < petals.length; i++) {
      const p = petals[i];
      const gust = sampleWindGust(p.pos[0], p.pos[2], time, wind);
      const driftSpeed = 1.1 + gust * 2.8;
      const sway = Math.sin(time * 2.4 + p.phase) * 0.65;
      p.pos[0] += (wdx * driftSpeed - wdz * sway) * dt;
      p.pos[2] += (wdz * driftSpeed + wdx * sway) * dt;
      p.pos[1] -= p.vy * (0.7 + 0.3 * Math.cos(time * 3.1 + p.phase)) * dt;
      p.spin += p.spinSpeed * dt;

      if (
        p.pos[1] < 0.08 ||
        Math.abs(p.pos[0]) > arenaBound + 3 ||
        Math.abs(p.pos[2]) > arenaBound + 3
      ) {
        spawnPetal(p, false);
      }

      billboards.push({
        pos: [p.pos[0], p.pos[1], p.pos[2]],
        scale: p.scale,
        spin: p.spin,
        shape: "leaf",
        color: p.color,
        alpha: 0.92,
        lit: true,
        solid: false,
        additive: false,
        glow: 0,
        depthBias: 0.12,
      });
    }

    const fireflyMul = WEATHER_PRESETS[weatherPreset].fireflyBoost;
    for (let i = 0; i < fireflies.length; i++) {
      const f = fireflies[i];
      const ang = time * f.speed + f.phase;
      const fx = f.baseX + Math.cos(ang) * f.orbitR;
      const fy = f.baseY + Math.sin(ang * 1.7 + f.phase) * 0.35;
      const fz = f.baseZ + Math.sin(ang * 0.9) * f.orbitR;
      const pulse = 0.45 + 0.55 * Math.sin(time * 3.2 + f.phase * 2.1);
      billboards.push({
        pos: [fx, fy, fz],
        scale: f.scale * (0.85 + 0.25 * pulse),
        shape: "orb",
        color: [255, 224, 126],
        alpha: clamp(pulse * 0.85 * fireflyMul, 0.08, 1.0),
        additive: true,
        glow: 1.0,
        lit: false,
        solid: false,
        depthBias: 0.3,
      });
    }

    for (let i = vfxParticles.length - 1; i >= 0; i--) {
      const v = vfxParticles[i];
      v.age += dt;
      if (v.age >= v.life) {
        vfxParticles.splice(i, 1);
        continue;
      }
      const dampMul = Math.exp(-v.drag * dt);
      v.vel[0] *= dampMul;
      v.vel[1] = v.vel[1] * dampMul + v.gravity * dt;
      v.vel[2] *= dampMul;
      v.pos[0] += v.vel[0] * dt;
      v.pos[1] = Math.max(0.05, v.pos[1] + v.vel[1] * dt);
      v.pos[2] += v.vel[2] * dt;
      v.spin += v.spinVel * dt;

      const t = clamp(v.age / v.life, 0, 1);
      const scale = v.scaleStart + (v.scaleEnd - v.scaleStart) * t;
      const alpha = v.alphaStart + (v.alphaEnd - v.alphaStart) * t;
      billboards.push({
        pos: [v.pos[0], v.pos[1], v.pos[2]],
        scale,
        spin: v.spin,
        shape: v.shape,
        color: v.color,
        alpha,
        additive: v.additive,
        glow: v.glow,
        lit: v.lit,
        solid: false,
        depthBias: v.depthBias,
      });
    }

    doc.billboards = billboards;
  };

  // Register deterministic 120 Hz simulation plugin on GameApp
  app.use({
    id: "the-field-sim",
    onAfterStep(dt: number, tick: number) {
      // Lock water waveTime cleanly to drift-free deterministic clock
      doc.terrain.waveTime = doc.time;

      if (bannerTimer > 0) {
        bannerTimer = Math.max(0, bannerTimer - dt);
        if (bannerTimer === 0 && !gameOver) {
          bannerMessage = null;
        }
      }

      stepRonin(dt);
      stepProjectiles(dt);
      stepBandits(dt);
      syncRoninEntity();
      updateGpuEffects(dt);
      updateCameraTransform(dt, false);

      if ((tick & 3) === 0) {
        app.audio.syncWeatherFromWorld(app.world, ronin.pos, started ? 0.78 : 0.48);
      }
    },
    onHitStopStep(dt: number) {
      // Keep camera shake snappy during impact freeze frames while gameplay stays frozen
      updateCameraTransform(dt, false);
    },
  });

  // Apply initial weather preset, camera, GPU state, and optional autoStart
  applyWeatherPreset("dusk");
  updateGpuEffects(0);
  updateCameraTransform(0, true);

  const resetToStart = (beginCombat: boolean): void => {
    clearAllBandits();
    galeWaves.length = 0;
    whirlWaves.length = 0;
    flashLights.length = 0;
    vfxParticles.length = 0;
    pendingPointerAction = null;

    app.loop.reset(0);
    doc.tick = 0;
    doc.time = 0;
    doc.terrain.waveTime = 0;
    app.rng.sim.setState(initialSimRngState);
    app.rng.fx.setState(initialFxRngState);
    app.input.clearInjected();
    pixelShake.reset();
    strideTracker.reset();

    ronin.pos[0] = PLAYER_SPAWN[0];
    ronin.pos[1] = 0;
    ronin.pos[2] = PLAYER_SPAWN[1];
    ronin.yaw = 0;
    ronin.hp = ronin.maxHp;
    ronin.spirit = 2.0;
    ronin.state = "idle";
    ronin.stateElapsed = 0;
    ronin.stateDuration = 0;
    ronin.animTime = 0;
    ronin.hitCount = 0;
    ronin.comboStep = 0;
    ronin.dashCooldown = 0;
    ronin.invulnTimer = 0;
    ronin.guardParryTimer = 0;
    ronin.hitFlashTimer = 0;
    ronin.knockVel[0] = 0;
    ronin.knockVel[1] = 0;
    ronin.knockVel[2] = 0;

    app.physics.addBody({
      id: "ronin",
      entityId: "ronin",
      kind: "kinematic",
      shape: { type: "capsule", radius: RONIN_RADIUS, halfHeight: 0.44 },
      pos: [PLAYER_SPAWN[0], 0.9, PLAYER_SPAWN[1]],
      layer: LAYER_PLAYER,
      mask: LAYER_WORLD | LAYER_ENEMY,
      tag: "player",
    });

    kills = 0;
    parries = 0;
    wave = 0;
    waveClearTimer = 0;
    nextBanditSeq = 1;
    gameOver = false;
    started = beginCombat;
    bannerMessage = null;
    bannerTimer = 0;

    syncRoninEntity();
    if (beginCombat) {
      spawnWave(1);
    }
    updateGpuEffects(0);
    updateCameraTransform(0, true);
    app.audio.syncWeatherFromWorld(app.world, ronin.pos, started ? 0.78 : 0.48);
  };

  const startGame = (): void => {
    if (gameOver) {
      resetToStart(true);
      return;
    }
    if (started) return;
    started = true;
    wave = 0;
    waveClearTimer = 0;
    pendingPointerAction = null;
    app.input.consumeBuffers(ACTION_PRIORITY);
    spawnWave(1);
    app.audio.syncWeatherFromWorld(app.world, ronin.pos, 0.78);
  };

  if (opts.autoStart) {
    startGame();
    updateCameraTransform(0, true);
    updateGpuEffects(0);
  }

  return {
    app,
    nav,
    layout,
    assets,

    startGame,

    restart(): void {
      resetToStart(true);
    },

    setWeatherPreset(preset: WeatherPreset): void {
      applyWeatherPreset(preset);
    },

    setSplitCompare(enabled: boolean, splitX?: number): void {
      doc.splitCompare.enabled = Boolean(enabled);
      if (splitX !== undefined && Number.isFinite(splitX)) {
        doc.splitCompare.splitX = clamp(splitX, 0.05, 0.95);
      }
    },

    setCameraOrbit(yawDeg: number, pitchDeg: number, distance: number): void {
      if (Number.isFinite(yawDeg)) camYawDeg = wrapDeg(yawDeg);
      if (Number.isFinite(pitchDeg)) camPitchDeg = clamp(pitchDeg, MIN_CAM_PITCH_DEG, MAX_CAM_PITCH_DEG);
      if (Number.isFinite(distance)) camDistance = clamp(distance, MIN_CAM_DISTANCE, MAX_CAM_DISTANCE);
      updateCameraTransform(0, false);
    },

    nudgeCameraOrbit(dYawDeg: number, dPitchDeg: number, dDist: number): void {
      if (Number.isFinite(dYawDeg)) camYawDeg = wrapDeg(camYawDeg + dYawDeg);
      if (Number.isFinite(dPitchDeg)) {
        camPitchDeg = clamp(camPitchDeg + dPitchDeg, MIN_CAM_PITCH_DEG, MAX_CAM_PITCH_DEG);
      }
      if (Number.isFinite(dDist)) {
        camDistance = clamp(camDistance + dDist, MIN_CAM_DISTANCE, MAX_CAM_DISTANCE);
      }
      updateCameraTransform(0, false);
    },

    resetCamera(): void {
      camYawDeg = DEFAULT_CAM_YAW_DEG;
      camPitchDeg = DEFAULT_CAM_PITCH_DEG;
      camDistance = DEFAULT_CAM_DISTANCE;
      updateCameraTransform(0, false);
    },

    triggerPointerAction(kind: FieldPointerActionKind, targetDirXZ?: [number, number]): void {
      if (!started || gameOver) return;
      const normalizedKind: FieldPointerActionKind =
        (kind as string) === "parry" ? "guard" : kind;
      let dir: [number, number] | null = null;
      if (targetDirXZ) {
        const len = Math.hypot(targetDirXZ[0], targetDirXZ[1]);
        if (len > 1e-4) {
          dir = [targetDirXZ[0] / len, targetDirXZ[1] / len];
        }
      }
      pendingPointerAction = { kind: normalizedKind, dirXZ: dir, ttl: 0.16 };
    },

    setTouchMove(ix: number, iy: number): void {
      let x = Number.isFinite(ix) ? clamp(ix, -1, 1) : 0;
      let y = Number.isFinite(iy) ? clamp(iy, -1, 1) : 0;
      const len = Math.hypot(x, y);
      if (len > 1) {
        x /= len;
        y /= len;
      }
      touchMoveX = x;
      touchMoveY = y;
    },

    setMuted(nextMuted: boolean): void {
      muted = Boolean(nextMuted);
      app.audio.muteBus("master", muted);
    },

    isMuted(): boolean {
      return muted;
    },

    getHudSnapshot(): FieldHudSnapshot {
      const gust = doc.wind
        ? sampleWindGust(ronin.pos[0], ronin.pos[2], doc.time, doc.wind)
        : 0;
      return {
        started,
        gameOver,
        hp: ronin.hp,
        maxHp: ronin.maxHp,
        spirit: Number(ronin.spirit.toFixed(2)),
        maxSpirit: ronin.maxSpirit,
        wave,
        kills,
        parries,
        aliveBandits: countAliveBandits(),
        totalTufts,
        lanternCount: layout.lanterns.length,
        weather: weatherPreset,
        splitEnabled: doc.splitCompare.enabled,
        splitX: doc.splitCompare.splitX,
        cameraYawDeg: Number(camYawDeg.toFixed(1)),
        cameraPitchDeg: Number(camPitchDeg.toFixed(1)),
        cameraDistance: Number(camDistance.toFixed(2)),
        windGust: Number(gust.toFixed(3)),
        bannerMessage,
        muted,
        roninPos: [ronin.pos[0], ronin.pos[1], ronin.pos[2]],
      };
    },

    step(dtSec: number): void {
      if (!Number.isFinite(dtSec) || dtSec <= 0) return;
      app.loop.advance(dtSec, (dt, tick) => app.stepFixed(dt, tick));
    },

    stepTicks(n: number): void {
      app.stepTicks(n);
    },

    dispose(): void {
      app.dispose();
    },
  };
}
