/**
 * Tokyo Un-Stacking: Micro-Voxel Japanese City Showcase (@aastack/core + @aastack/kernel).
 * Features:
 *  - Edge-to-edge micro-voxel Japanese city district (5-story tan office towers, blue & terracotta
 *    houses, corner Konbini with lit interior aisles, Koban police box, 3-story ramen/apartments,
 *    Tokyo subway kiosk, city transit bus, box truck, sedans, kei truck, stippled multi-tone trees,
 *    utility poles with snapping catenary powerlines, traffic lights, vending machines, canal boat)
 *  - Exact 2D OBB Footprint Collisions & Visceral Reactions:
 *      * Solid mech chassis depenetration + wall sliding (cannot clip through buildings or traffic)
 *      * Armored blade-recoil kickback, chassis pitch/roll rock, structural building shudder,
 *        contact-point metallic spark showers & world-projected "NEED LvX" warning callouts
 *      * 35ms arcade micro hit-stop on heavy structures & buses + chain-reaction debris knock-ons
 *      * Mech plowing & scattering settled architectural rubble sheets across the street
 *      * Reactive Japanese traffic that brakes with nose-dive pitch, flashes, honks at roadblocks,
 *        and skids sideways when rammed by the mech or falling debris!
 *  - True Center-of-Mass Thin-Sheet Sprite Un-Stacking (8 to 24 horizontal sliceClip slabs per
 *    destructible sharing ONE VolumeAsset -> 1 hardware-instanced WebGL2 draw call per asset!)
 *  - Overhead Japanese Rescue Helicopter casting live GPU ForceField rotor downwash bending trees
 */

import {
  clamp,
  computeCameraViewProj,
  dampAngle,
  lerp,
  projectWorldPoint,
  quatFromAxisAngle,
  quatFromYawPitchRoll,
  quatIdentity,
  quatMul,
  quatNorm,
  quatSlerp,
  type AAQuality,
  type EntityState,
  type Quat,
  type RibbonPoint,
  type RibbonState,
  type Vec3,
} from "@aastack/core";
import {
  createGameApp,
  LAYER_DEBRIS,
  Spring,
  type GameApp,
} from "@aastack/kernel";
import { createAllCityAssets } from "./assets.js";
import { CITY_GROUND_FS } from "./city-ground-shader.js";

export interface ObbHit {
  hit: boolean;
  nx: number;
  nz: number;
  pen: number;
  contactX: number;
  contactZ: number;
}

/**
 * Exact 2D Circle-vs-Oriented-Bounding-Box collision solver in XZ world space.
 * Asset local +X maps to world (+cos(yaw), -sin(yaw)) and asset +Y maps to world (-sin(yaw), -cos(yaw)).
 */
export function circleVsObb(
  cx: number,
  cz: number,
  radius: number,
  bx: number,
  bz: number,
  halfW: number,
  halfL: number,
  yaw: number,
): ObbHit {
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  // Local box orthonormal basis in XZ:
  //   axisX = (cosY, -sinY)
  //   axisY = (-sinY, -cosY)
  const dx = cx - bx;
  const dz = cz - bz;
  const lx = dx * cosY - dz * sinY;
  const ly = -dx * sinY - dz * cosY;

  const qx = clamp(lx, -halfW, halfW);
  const qy = clamp(ly, -halfL, halfL);

  const rx = lx - qx;
  const ry = ly - qy;
  const d2 = rx * rx + ry * ry;
  if (d2 >= radius * radius) {
    return { hit: false, nx: 0, nz: 0, pen: 0, contactX: bx, contactZ: bz };
  }

  let lnx = 0;
  let lny = 0;
  let pen = 0;
  let clx = qx;
  let cly = qy;

  if (d2 > 1e-8) {
    const d = Math.sqrt(d2);
    lnx = rx / d;
    lny = ry / d;
    pen = radius - d;
  } else {
    // Circle center is inside OBB: push cleanly along nearest face normal
    const px = halfW - Math.abs(lx);
    const py = halfL - Math.abs(ly);
    if (px <= py) {
      lnx = lx >= 0 ? 1 : -1;
      lny = 0;
      pen = px + radius;
      clx = lnx * halfW;
    } else {
      lnx = 0;
      lny = ly >= 0 ? 1 : -1;
      pen = py + radius;
      cly = lny * halfL;
    }
  }

  // Transform normal and contact point back to world XZ
  const nx = lnx * cosY - lny * sinY;
  const nz = -lnx * sinY - lny * cosY;
  const contactX = bx + clx * cosY - cly * sinY;
  const contactZ = bz - clx * sinY - cly * cosY;
  return { hit: true, nx, nz, pen, contactX, contactZ };
}

interface SliceableTarget {
  entityId: string;
  assetId: string;
  tier: 1 | 2 | 3 | 4;
  halfW: number;
  halfL: number;
  yaw: number;
  radius: number;
  exp: number;
  slices: number;
  label: string;
  origPos: Vec3;
  origRot: Quat;
  scale: number;
  castShadow: boolean;
  isTree: boolean;
  isVehicle: boolean;
  sliced: boolean;
  // Physical reaction state (shudder on blade bounce / vehicle skid impulse!)
  shudderTimer: number;
  shudderAmp: number;
  shudderDirX: number;
  shudderDirZ: number;
  shuntVx: number;
  shuntVz: number;
  shuntYawVel: number;
  rollAngle: number;
  rollVel: number;
}

interface UnstackSlab {
  entityId: string;
  assetId: string;
  tier: 1 | 2 | 3 | 4;
  pos: Vec3;
  vel: Vec3;
  rot: Quat;
  angVel: Vec3;
  sliceMidLocal: number;
  halfThick: number;
  slabRadius: number;
  delay: number;
  age: number;
  settled: boolean;
  restTilt: Quat;
  rubbleY: number;
  fading: boolean;
  fadeAge: number;
  plowCooldown: number;
}

interface SparkParticle {
  entityId: string;
  pos: Vec3;
  vel: Vec3;
  age: number;
  life: number;
}

interface TrafficActor {
  entityId: string;
  target: SliceableTarget;
  axis: "x" | "z";
  dir: 1 | -1;
  laneCoord: number;
  minC: number;
  maxC: number;
  baseSpeed: number;
  curSpeed: number;
  brakePitch: number;
  honkCooldown: number;
  stopped: boolean;
}

interface WorldCallout {
  text: string;
  worldPos: Vec3;
  age: number;
  life: number;
  color: string;
  el: HTMLDivElement;
}

interface BladeLevelDef {
  level: 1 | 2 | 3 | 4;
  bladeMeters: string;
  bladeScale: number;
  cutRadius: number;
  reqExp: number;
  nextLabel: string;
  unlockBanner: string;
}

const BLADE_LEVELS: BladeLevelDef[] = [
  {
    level: 1,
    bladeMeters: "1.8m",
    bladeScale: 0.72,
    cutRadius: 1.48,
    reqExp: 0,
    nextLabel: "Next: Sedans, Kei Trucks & Trees (3.2m)",
    unlockBanner: "Lv1: Street Props, Hedges & Utility Poles!",
  },
  {
    level: 2,
    bladeMeters: "3.2m",
    bladeScale: 1.02,
    cutRadius: 2.02,
    reqExp: 90,
    nextLabel: "Next: Houses, Buses & Subway (5.0m)",
    unlockBanner: "LEVEL UP! Cars, Signals & Trees Sliceable!",
  },
  {
    level: 3,
    bladeMeters: "5.0m",
    bladeScale: 1.38,
    cutRadius: 2.68,
    reqExp: 260,
    nextLabel: "Next: Konbini, Apartments & Towers (7.5m)",
    unlockBanner: "LEVEL UP! Houses, Koban & Buses Sliceable!",
  },
  {
    level: 4,
    bladeMeters: "7.5m",
    bladeScale: 1.78,
    cutRadius: 3.40,
    reqExp: 560,
    nextLabel: "MAX BLADE: Full Tokyo District Sliceable!",
    unlockBanner: "MAX LEVEL! 5-Story Towers & Whole District!",
  },
];

const MAX_RUBBLE_SLABS = 340;
const RUBBLE_FADE_SEC = 1.1;
const MECH_CHASSIS_RADIUS = 0.88;

function rotateVec3ByQuat(v: Vec3, q: Quat): Vec3 {
  const [qx, qy, qz, qw] = q;
  const [vx, vy, vz] = v;
  const tx = 2 * (qy * vz - qz * vy);
  const ty = 2 * (qz * vx - qx * vz);
  const tz = 2 * (qx * vy - qy * vx);
  return [
    vx + qw * tx + (qy * tz - qz * ty),
    vy + qw * ty + (qz * tx - qx * tz),
    vz + qw * tz + (qx * ty - qy * tx),
  ];
}

function yawQuat(rad: number): Quat {
  return quatFromAxisAngle([0, 1, 0], rad);
}

const params = new URLSearchParams(window.location.search);
const demoMode = params.get("demo") ?? "";
const noHud = params.get("nohud") === "1";
const holdLoop = params.get("hold") === "1";
const qualityParam = (params.get("quality") as AAQuality | null) ?? "ultra";
if (noHud) document.body.classList.add("nohud");

const canvas = document.getElementById("c") as HTMLCanvasElement;

const app: GameApp = createGameApp({
  seed: 2026,
  canvas,
  renderer: {
    background: "terrain",
    terrainShader: CITY_GROUND_FS,
    quality: qualityParam,
    instanceBatching: "aggressive",
    adaptiveDpr: !holdLoop,
    maxDpr: qualityParam === "ultra" ? 2.0 : 1.5,
    preserveDrawingBuffer: true,
  },
  world: {
    seed: 2026,
    style: "miniature-daylight",
    aaMode: "voxel-dda",
    samples: qualityParam === "eco" ? 2 : qualityParam === "balanced" ? 4 : 8,
    camera: {
      mode: "ortho",
      pos: [36, 40, 36],
      target: [2.0, 1.4, 3.0],
      up: [0, 1, 0],
      fovDeg: 35,
      orthoSize: 15.8,
      near: 0.5,
      far: 240,
    },
    lighting: {
      sunAzimuthDeg: 38,
      sunElevationDeg: 52,
      timeOfDay: 0.24,
      fogDensity: 0.08,
      shadeStyle: "pbr-lite",
      outlineWidth: 0.46,
      selfShadow: true,
    },
    terrain: {
      enabled: true,
      seed: 2026,
      maxHeight: 0,
      scale: 0.01,
      waveTime: 0,
      terraceSteps: 0,
    },
  },
  physics: {
    gravity: [0, -32, 0],
    groundY: 0,
  },
});

const world = app.world;
for (const asset of createAllCityAssets()) {
  world.registerAsset(asset);
}

// ---------------------------------------------------------------------------
// State Containers & Physical Reaction Dynamics
// ---------------------------------------------------------------------------
let targets: SliceableTarget[] = [];
let traffic: TrafficActor[] = [];
let rubbleSlabs: UnstackSlab[] = [];
let sparks: SparkParticle[] = [];
let powerlinePairs: Array<[SliceableTarget, SliceableTarget]> = [];
let worldCallouts: WorldCallout[] = [];
let nextEntityCounter = 1;

let exp = 0;
let bladeLevel: 1 | 2 | 3 | 4 = 1;
let sandboxMaxBlade = false;
let slicedCount = 0;
let totalSliceable = 0;
let sawSpinAngle = 0;
let sawSpeedBoost = 0;
let sawStallTimer = 0;
let hitStopTimer = 0;
let recoilCooldown = 0;
let calloutCooldown = 0;

// Collision telemetry counters for QA & debugging
let chassisCollisionCount = 0;
let bladeBounceCount = 0;
let chainKnockCount = 0;
let rubblePlowCount = 0;
let trafficBrakeCount = 0;

// Player Saw-Blade Slicer Mech state + recoil/pitch/roll springs!
const playerPos: Vec3 = [1.5, 0, 7.6];
const playerVel: Vec3 = [0, 0, 0];
const mechRecoilVel: Vec3 = [0, 0, 0];
let playerYaw = -0.85;
const mechPitchSpring = new Spring(0, 26, 0.42);
const mechRollSpring = new Spring(0, 26, 0.42);

// Camera smooth follow & dimetric orbit controls
let camYawOffset = 0;
let camOrthoZoom = 15.8;
const camTarget: Vec3 = [2.2, 1.4, 3.6];
const camShakeSpring = new Spring(0, 24, 0.48);
let cutawayFrac = 1.0;

// Overhead Rescue Helicopter patrol + GPU ForceField rotor downwash
let chopperEnabled = false;
let chopperAngle = 0.35;
let chopperRotorSpin = 0;
let chopperPos: Vec3 = [12.0, 9.5, -10.0];

// Scratch projection matrices for zero-GC world-projected collision callouts
const scratchView = new Float32Array(16);
const scratchProj = new Float32Array(16);
const scratchVp = new Float32Array(16);
const scratchScreen = {
  x: 0,
  y: 0,
  depth: 0,
  inFront: false,
  inView: false,
  edgeX: 0,
  edgeY: 0,
  edgeAngle: 0,
  scale: 1,
};

// Audio mute toggle (unlocked cleanly on first user gesture so headless boot has zero AudioContext warnings)
let audioMuted = false;
let userInteracted = false;
const unlockGesture = () => {
  userInteracted = true;
  app.audio.unlock();
};
window.addEventListener("pointerdown", unlockGesture, { once: true });
window.addEventListener("keydown", unlockGesture, { once: true });

// Pointer steering (hold left button & drag on canvas to guide mech; right-drag to orbit)
let pointerSteerActive = false;
let pointerOrbitActive = false;
let pointerWorldGoal: Vec3 | null = null;
let lastPointerX = 0;

// HUD DOM refs
const elLv = document.getElementById("hudLv")!;
const elBlade = document.getElementById("hudBlade")!;
const elSliced = document.getElementById("hudSliced")!;
const elExpFill = document.getElementById("hudExpFill") as HTMLElement;
const elNext = document.getElementById("hudNext")!;
const elToast = document.getElementById("levelToast")!;
const elToastTitle = document.getElementById("toastTitle")!;
const elToastSub = document.getElementById("toastSub")!;
const elStatsMini = document.getElementById("miniStats")!;
const elStatusLive = document.getElementById("a11yStatus")!;
const elCalloutLayer = document.getElementById("calloutLayer")!;

let toastTimer = 0;

function showLevelToast(title: string, sub: string): void {
  elToastTitle.textContent = title;
  elToastSub.textContent = sub;
  elToast.classList.add("show");
  toastTimer = 2.6;
  elStatusLive.textContent = `${title}. ${sub}`;
}

function spawnWorldCallout(text: string, worldPos: Vec3, color = "#fef08a", life = 0.95): void {
  if (noHud) return;
  const el = document.createElement("div");
  el.className = "world-callout";
  el.textContent = text;
  el.style.color = color;
  elCalloutLayer.appendChild(el);
  worldCallouts.push({
    text,
    worldPos: [worldPos[0], worldPos[1], worldPos[2]],
    age: 0,
    life,
    color,
    el,
  });
  while (worldCallouts.length > 8) {
    const old = worldCallouts.shift()!;
    old.el.remove();
  }
}

function updateWorldCallouts(dt: number): void {
  if (worldCallouts.length === 0) return;
  const rect = canvas.getBoundingClientRect();
  const w = rect.width || window.innerWidth || 1280;
  const h = rect.height || window.innerHeight || 800;
  const vp = computeCameraViewProj(world.doc.camera, w / Math.max(1, h), scratchView, scratchProj, scratchVp);

  for (let i = worldCallouts.length - 1; i >= 0; i--) {
    const c = worldCallouts[i];
    c.age += dt;
    c.worldPos[1] += dt * 1.45;
    if (c.age >= c.life) {
      c.el.remove();
      worldCallouts.splice(i, 1);
      continue;
    }
    projectWorldPoint(c.worldPos, vp, w, h, 16, scratchScreen);
    if (!scratchScreen.inFront) {
      c.el.style.opacity = "0";
      continue;
    }
    const alpha = clamp(1 - Math.max(0, (c.age - c.life * 0.55) / (c.life * 0.45)), 0, 1);
    c.el.style.opacity = alpha.toFixed(3);
    c.el.style.transform = `translate(${Math.round(scratchScreen.x)}px, ${Math.round(scratchScreen.y)}px) translate(-50%, -100%)`;
  }
}

function getEffectiveLevelDef(): BladeLevelDef {
  return BLADE_LEVELS[(sandboxMaxBlade ? 4 : bladeLevel) - 1];
}

function updateHud(): void {
  const def = getEffectiveLevelDef();
  const nextDef = BLADE_LEVELS[Math.min(3, def.level)];
  const curMin = def.reqExp;
  const nextReq = nextDef.reqExp;
  const pct = def.level >= 4 ? 100 : clamp(((exp - curMin) / Math.max(1, nextReq - curMin)) * 100, 0, 100);

  elLv.textContent = `SAW Lv${def.level}`;
  elBlade.textContent = `Blade ${def.bladeMeters}`;
  elSliced.textContent = `${slicedCount} / ${totalSliceable}`;
  elExpFill.style.width = `${pct.toFixed(1)}%`;
  elNext.textContent = def.nextLabel;
}

// ---------------------------------------------------------------------------
// Synthesized Web Audio SFX (@aastack/core AudioEngine)
// ---------------------------------------------------------------------------
function playSliceSfx(tier: 1 | 2 | 3 | 4): void {
  if (audioMuted || !userInteracted) return;
  const basePitch = tier === 1 ? 1.35 : tier === 2 ? 1.05 : tier === 3 ? 0.82 : 0.62;
  app.audio.playSynth(
    {
      wave: "sawtooth",
      freq: 290 * basePitch,
      slide: -420,
      attack: 0.002,
      sustain: 0.035 + tier * 0.015,
      release: 0.12 + tier * 0.03,
      bitCrush: 7,
      volume: 0.24 + tier * 0.04,
    },
    { bus: "sfx", pitchJitter: 0.09, cooldownMs: 38 },
  );
  app.audio.playSynth(
    {
      wave: "noise",
      freq: 175 * basePitch,
      slide: -130,
      attack: 0.002,
      sustain: 0.04 + tier * 0.025,
      release: 0.16 + tier * 0.05,
      bitCrush: 6,
      volume: 0.26 + tier * 0.05,
    },
    { bus: "sfx", pitchJitter: 0.12, cooldownMs: 42 },
  );
}

function playArmorClangSfx(): void {
  if (audioMuted || !userInteracted) return;
  app.audio.playSynth(
    {
      wave: "square",
      freq: 520,
      slide: -340,
      modRate: 48,
      modDepth: 65,
      attack: 0.001,
      sustain: 0.025,
      release: 0.09,
      bitCrush: 6,
      volume: 0.28,
    },
    { bus: "sfx", pitchJitter: 0.14, cooldownMs: 120 },
  );
}

function playRubblePlowSfx(): void {
  if (audioMuted || !userInteracted) return;
  app.audio.playSynth(
    {
      wave: "noise",
      freq: 220,
      slide: -160,
      attack: 0.001,
      sustain: 0.016,
      release: 0.055,
      bitCrush: 7,
      volume: 0.15,
    },
    { bus: "sfx", pitchJitter: 0.18, cooldownMs: 85 },
  );
}

function playHornSfx(): void {
  if (audioMuted || !userInteracted) return;
  app.audio.playSynth(
    { wave: "triangle", freq: 440, slide: 0, attack: 0.008, sustain: 0.09, release: 0.05, volume: 0.14 },
    { bus: "sfx", cooldownMs: 450 },
  );
  app.audio.playSynth(
    { wave: "triangle", freq: 554, slide: 0, attack: 0.008, sustain: 0.09, release: 0.05, volume: 0.12 },
    { bus: "sfx", cooldownMs: 450 },
  );
}

function playLevelUpSfx(): void {
  if (audioMuted || !userInteracted) return;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, idx) => {
    setTimeout(() => {
      if (audioMuted) return;
      app.audio.playSynth(
        { wave: "triangle", freq, slide: 45, attack: 0.004, sustain: 0.05, release: 0.16, volume: 0.28 },
        { bus: "ui" },
      );
    }, idx * 72);
  });
}

// ---------------------------------------------------------------------------
// Dense Edge-to-Edge Japanese City Builder (95+ micro-voxel entities)
// ---------------------------------------------------------------------------
function clearAllEntities(): void {
  const removeOps = world.doc.entities.map((e) => ({ op: "remove" as const, entityId: e.id }));
  if (removeOps.length > 0) world.applyPatch(removeOps, false);
  for (const c of worldCallouts) c.el.remove();
  worldCallouts = [];
  targets = [];
  traffic = [];
  rubbleSlabs = [];
  sparks = [];
  slicedCount = 0;
  exp = 0;
  bladeLevel = 1;
  hitStopTimer = 0;
  sawStallTimer = 0;
  mechRecoilVel[0] = 0;
  mechRecoilVel[1] = 0;
  mechRecoilVel[2] = 0;
}

function buildCityDistrict(): void {
  clearAllEntities();

  const spawnOps: Array<{ op: "spawn"; entity: EntityState }> = [];

  const addProp = (
    assetId: string,
    x: number,
    z: number,
    yawRad: number,
    tier: 1 | 2 | 3 | 4,
    radius: number,
    expVal: number,
    slices: number,
    label: string,
    opts: { castShadow?: boolean; isTree?: boolean; isVehicle?: boolean; scale?: number; id?: string } = {},
  ): SliceableTarget => {
    const id = opts.id ?? `${assetId}_${nextEntityCounter++}`;
    const pos: Vec3 = [x, 0, z];
    const rot = yawQuat(yawRad);
    const sc = opts.scale ?? 1.0;
    const isTree = Boolean(opts.isTree);
    const isVehicle = Boolean(opts.isVehicle);
    const castShadow = Boolean(opts.castShadow);

    const asset = world.getAsset(assetId);
    const halfW = asset ? Math.max(0.32, asset.w * asset.voxelScale * sc * 0.46) : radius * 0.75;
    const halfL = asset ? Math.max(0.32, asset.l * asset.voxelScale * sc * 0.46) : radius * 0.75;

    spawnOps.push({
      op: "spawn",
      entity: {
        id,
        assetId,
        pos: [...pos],
        rot: [...rot],
        scale: sc,
        outline: true,
        castShadow,
        tag: isTree ? "tree" : isVehicle ? "vehicle" : "city",
        visible: true,
      },
    });
    const target: SliceableTarget = {
      entityId: id,
      assetId,
      tier,
      halfW,
      halfL,
      yaw: yawRad,
      radius,
      exp: expVal,
      slices,
      label,
      origPos: pos,
      origRot: rot,
      scale: sc,
      castShadow,
      isTree,
      isVehicle,
      sliced: false,
      shudderTimer: 0,
      shudderAmp: 0,
      shudderDirX: 0,
      shudderDirZ: 0,
      shuntVx: 0,
      shuntVz: 0,
      shuntYawVel: 0,
      rollAngle: 0,
      rollVel: 0,
    };
    targets.push(target);
    return target;
  };

  // =========================================================================
  // BLOCK A: UPPER-LEFT BUSINESS DISTRICT (x in [-22, -6], z in [-20, -6])
  // =========================================================================
  addProp("jp_office_tower", -10.2, -9.8, Math.PI, 4, 3.1, 140, 24, "5-Story Office Tower", { castShadow: true });
  addProp("jp_office_tower", -17.6, -9.8, -Math.PI * 0.5, 4, 3.1, 140, 24, "Office Tower West", { castShadow: true });
  addProp("jp_shop_apt", -10.0, -16.8, -Math.PI * 0.5, 4, 2.7, 100, 20, "3-Story Shop & Apartments", { castShadow: true });
  addProp("jp_terra_house", -17.4, -16.8, Math.PI, 3, 2.3, 68, 18, "Terracotta House", { castShadow: true });
  addProp("jp_vending", -6.5, -7.2, -Math.PI * 0.5, 1, 0.9, 18, 8, "Vending Machine");
  addProp("jp_vending", -6.5, -8.8, -Math.PI * 0.5, 1, 0.9, 18, 8, "Vending Machine");
  const poleA1 = addProp("jp_utility_pole", -5.2, -6.4, -Math.PI * 0.5, 1, 0.75, 22, 12, "Utility Pole");
  const poleA2 = addProp("jp_utility_pole", -5.2, -15.4, -Math.PI * 0.5, 1, 0.75, 22, 12, "Utility Pole");
  addProp("jp_guardrail", -8.8, -5.0, 0, 1, 1.3, 14, 6, "Guardrail");
  addProp("jp_guardrail", -13.0, -5.0, 0, 1, 1.3, 14, 6, "Guardrail");
  addProp("jp_street_tree", -14.2, -6.6, 0.4, 2, 1.45, 34, 14, "Street Tree", { isTree: true, castShadow: true, scale: 1.06 });
  addProp("jp_traffic_signal", -4.7, -4.8, Math.PI, 2, 0.85, 26, 12, "Traffic Signal");

  // =========================================================================
  // BLOCK B: UPPER-RIGHT NEIGHBORHOOD PARK (x in [+6, +22], z in [-20, -6])
  // =========================================================================
  const parkTrees: Array<[number, number, number, number]> = [
    [8.2, -8.2, 0.3, 1.08],
    [10.2, -16.8, 1.2, 0.94],
    [17.6, -8.4, 2.1, 1.12],
    [19.2, -16.6, 0.8, 1.0],
    [15.4, -17.8, 2.7, 0.90],
    [8.0, -13.2, 1.6, 0.96],
    [19.6, -12.2, 0.5, 1.05],
    [12.2, -8.0, 2.2, 0.88],
  ];
  for (const [tx, tz, tr, ts] of parkTrees) {
    addProp("jp_street_tree", tx, tz, tr, 2, 1.5, 34, 14, "Park Tree", { isTree: true, castShadow: true, scale: ts });
  }
  const parkBushes: Array<[number, number, number]> = [
    [7.4, -10.5, 0.2],
    [9.8, -7.2, 1.1],
    [15.2, -7.2, 0.6],
    [18.8, -10.2, 1.9],
    [17.0, -14.8, 0.4],
    [10.4, -14.8, 2.4],
    [13.8, -18.5, 0.9],
    [7.4, -17.5, 1.4],
  ];
  for (const [bx, bz, br] of parkBushes) {
    addProp("jp_park_bush", bx, bz, br, 1, 1.0, 16, 8, "Park Hedge", { isTree: true });
  }
  addProp("jp_park_bench", 11.4, -11.4, Math.PI * 0.25, 1, 1.0, 16, 8, "Park Bench");
  addProp("jp_park_bench", 16.0, -14.0, -Math.PI * 0.75, 1, 1.0, 16, 8, "Park Bench");
  addProp("jp_park_bench", 16.2, -11.2, -Math.PI * 0.25, 1, 1.0, 16, 8, "Park Bench");
  addProp("jp_postbox", 6.4, -6.4, Math.PI, 1, 0.75, 18, 8, "Postbox");
  const poleB1 = addProp("jp_utility_pole", 5.2, -10.5, Math.PI * 0.5, 1, 0.75, 22, 12, "Utility Pole");
  const poleB2 = addProp("jp_utility_pole", 5.2, -18.2, Math.PI * 0.5, 1, 0.75, 22, 12, "Utility Pole");
  addProp("jp_guardrail", 9.6, -5.0, 0, 1, 1.3, 14, 6, "Guardrail");
  addProp("jp_guardrail", 14.0, -5.0, 0, 1, 1.3, 14, 6, "Guardrail");
  addProp("jp_traffic_signal", 4.8, -4.8, -Math.PI * 0.5, 2, 0.85, 26, 12, "Traffic Signal");

  // =========================================================================
  // BLOCK C: FOREGROUND-RIGHT ICONIC JAPANESE HOUSES, KOBAN & KONBINI (x in [6, 22], z in [6, 13])
  // =========================================================================
  addProp("jp_koban", 8.2, 8.6, Math.PI, 3, 1.9, 60, 16, "Koban Police Box", { castShadow: true });
  addProp("jp_blue_house", 13.4, 9.2, Math.PI, 3, 2.35, 72, 20, "Blue-Roofed House", { castShadow: true });
  addProp("jp_konbini", 19.2, 9.2, Math.PI, 4, 2.65, 105, 20, "Corner Konbini", { castShadow: true });
  addProp("jp_vending", 10.6, 6.8, Math.PI, 1, 0.9, 18, 8, "Vending Machine");
  addProp("jp_postbox", 6.3, 6.6, Math.PI, 1, 0.75, 18, 8, "Postbox");
  const poleC1 = addProp("jp_utility_pole", 5.2, 8.2, Math.PI * 0.5, 1, 0.75, 22, 12, "Utility Pole");
  const poleC2 = addProp("jp_utility_pole", 11.4, 12.6, Math.PI, 1, 0.75, 22, 12, "Utility Pole");
  const poleC3 = addProp("jp_utility_pole", 19.8, 12.6, Math.PI, 1, 0.75, 22, 12, "Utility Pole");
  addProp("jp_guardrail", 8.8, 4.9, 0, 1, 1.3, 14, 6, "Guardrail");
  addProp("jp_guardrail", 14.5, 4.9, 0, 1, 1.3, 14, 6, "Guardrail");
  addProp("jp_park_bush", 16.2, 6.8, 0.3, 1, 1.0, 16, 8, "Street Hedge", { isTree: true });
  addProp("jp_traffic_signal", 4.8, 4.9, 0, 2, 0.85, 26, 12, "Traffic Signal");

  // =========================================================================
  // BLOCK D: FOREGROUND-LEFT WATERFRONT SHOPS, SUBWAY & POCKET PARK (x in [-22, -6], z in [6, 13])
  // =========================================================================
  addProp("jp_subway_kiosk", -8.2, 8.6, Math.PI, 3, 2.0, 62, 16, "Tokyo Subway Entrance", { castShadow: true });
  addProp("jp_street_tree", -11.4, 7.6, 1.1, 2, 1.45, 34, 14, "Pocket Park Tree", { isTree: true, castShadow: true, scale: 0.92 });
  addProp("jp_street_tree", -11.6, 10.8, 2.3, 2, 1.45, 34, 14, "Pocket Park Tree", { isTree: true, castShadow: true, scale: 1.08 });
  addProp("jp_park_bush", -8.6, 11.4, 0.8, 1, 1.0, 16, 8, "Park Shrub", { isTree: true });
  addProp("jp_park_bench", -9.6, 9.8, -Math.PI * 0.5, 1, 1.0, 16, 8, "Park Bench");
  addProp("jp_shop_apt", -16.6, 9.0, Math.PI, 4, 2.65, 100, 20, "Waterfront Ramen & Apts", { castShadow: true });
  addProp("jp_blue_house", -22.2, 9.0, Math.PI, 3, 2.35, 72, 20, "Blue-Roofed House West", { castShadow: true });
  const poleD1 = addProp("jp_utility_pole", -5.2, 8.2, -Math.PI * 0.5, 1, 0.75, 22, 12, "Utility Pole");
  const poleD2 = addProp("jp_utility_pole", -13.8, 12.6, Math.PI, 1, 0.75, 22, 12, "Utility Pole");
  addProp("jp_vending", -13.4, 6.8, Math.PI, 1, 0.9, 18, 8, "Vending Machine");
  addProp("jp_postbox", -6.4, 11.8, Math.PI, 1, 0.75, 18, 8, "Postbox");
  addProp("jp_guardrail", -8.8, 4.9, 0, 1, 1.3, 14, 6, "Guardrail");
  addProp("jp_guardrail", -15.0, 18.4, 0, 1, 1.3, 14, 6, "Canal Rail");
  addProp("jp_guardrail", -9.0, 18.4, 0, 1, 1.3, 14, 6, "Canal Rail");
  addProp("jp_guardrail", 8.8, 18.4, 0, 1, 1.3, 14, 6, "Canal Rail");
  addProp("jp_guardrail", 15.2, 18.4, 0, 1, 1.3, 14, 6, "Canal Rail");

  // Moored Japanese Canal Work Boat floating gently beside the concrete seawall!
  spawnOps.push({
    op: "spawn",
    entity: {
      id: "canal_boat",
      assetId: "jp_canal_boat",
      pos: [-6.8, -0.04, 23.0],
      rot: yawQuat(-Math.PI * 0.5 + 0.05),
      scale: 1.0,
      outline: true,
      castShadow: false,
      tag: "boat",
      visible: true,
    },
  });

  powerlinePairs = [
    [poleA1, poleA2],
    [poleB1, poleB2],
    [poleC1, poleC2],
    [poleC2, poleC3],
    [poleD1, poleD2],
    [poleA1, poleD1],
    [poleB1, poleC1],
  ];

  // =========================================================================
  // OUTER PERIMETER BLOCKS (strictly inside outer blocks, zero street overlap!)
  // =========================================================================
  addProp("jp_office_tower", -10.2, -36.0, Math.PI, 4, 3.1, 140, 22, "North Office Tower", { castShadow: false });
  addProp("jp_shop_apt", 10.0, -36.0, Math.PI, 4, 2.7, 100, 18, "North Apartments", { castShadow: false });
  addProp("jp_blue_house", 17.0, -35.6, Math.PI, 3, 2.35, 72, 18, "North Blue House", { castShadow: false });
  addProp("jp_office_tower", 36.2, -10.5, -Math.PI * 0.5, 4, 3.1, 140, 22, "East Office Tower", { castShadow: false });
  addProp("jp_terra_house", 36.0, 9.2, Math.PI, 3, 2.3, 68, 18, "East Terracotta House", { castShadow: false });
  addProp("jp_konbini", -36.2, -10.2, -Math.PI * 0.5, 4, 2.65, 105, 18, "West Konbini", { castShadow: false });
  addProp("jp_street_tree", 22.8, -6.8, 0.9, 2, 1.45, 34, 14, "Avenue Tree", { isTree: true });
  addProp("jp_street_tree", 22.8, 6.8, 2.1, 2, 1.45, 34, 14, "Avenue Tree", { isTree: true });
  addProp("jp_street_tree", -22.8, -6.8, 1.4, 2, 1.45, 34, 14, "Avenue Tree", { isTree: true });
  addProp("jp_street_tree", 6.8, -22.4, 0.5, 2, 1.45, 34, 14, "North Tree", { isTree: true });
  addProp("jp_street_tree", -6.8, -22.4, 1.8, 2, 1.45, 34, 14, "North Tree", { isTree: true });

  // =========================================================================
  // REACTIVE JAPANESE CITY TRAFFIC (brakes for obstacles/rubble, honks, skids on impact!)
  // =========================================================================
  const addTraffic = (
    assetId: string,
    axis: "x" | "z",
    dir: 1 | -1,
    laneCoord: number,
    startC: number,
    minC: number,
    maxC: number,
    speed: number,
    tier: 1 | 2 | 3 | 4,
    radius: number,
    expVal: number,
    slices: number,
    label: string,
  ) => {
    const x = axis === "x" ? startC : laneCoord;
    const z = axis === "z" ? startC : laneCoord;
    const yaw = axis === "z" ? (dir > 0 ? Math.PI : 0) : (dir > 0 ? -Math.PI * 0.5 : Math.PI * 0.5);
    const target = addProp(assetId, x, z, yaw, tier, radius, expVal, slices, label, {
      castShadow: true,
      isVehicle: true,
    });
    traffic.push({
      entityId: target.entityId,
      target,
      axis,
      dir,
      laneCoord,
      minC,
      maxC,
      baseSpeed: speed,
      curSpeed: speed,
      brakePitch: 0,
      honkCooldown: 0,
      stopped: false,
    });
  };

  addTraffic("jp_city_bus", "z", -1, 1.85, -10.8, -24.0, 12.0, 1.35, 3, 2.3, 68, 16, "City Transit Bus");
  addTraffic("jp_box_truck", "z", 1, -1.85, -12.6, -24.0, 12.0, 1.65, 3, 2.0, 56, 14, "Box Delivery Truck");
  addTraffic("jp_sedan_teal", "x", 1, 1.85, 11.2, -23.0, 24.0, 2.1, 2, 1.65, 38, 12, "Teal Sedan");
  addTraffic("jp_sedan_silver", "x", -1, -1.85, -10.5, -23.0, 24.0, 2.3, 2, 1.65, 38, 12, "Silver Sedan");
  addTraffic("jp_sedan_teal", "z", 1, -1.85, 8.2, -22.0, 14.0, 1.75, 2, 1.65, 38, 12, "Teal Sedan");
  addTraffic("jp_kei_truck", "x", 1, 15.8, -7.8, -22.0, 24.0, 1.85, 2, 1.5, 36, 12, "Kei Flatbed Truck");
  addTraffic("jp_sedan_silver", "x", -1, 15.8, 15.0, -22.0, 24.0, 1.7, 2, 1.65, 38, 12, "Waterfront Sedan");

  // =========================================================================
  // HERO ARTICULATED SAW-BLADE SLICER MECH + SPINNING SAW DISC
  // =========================================================================
  playerPos[0] = 1.6;
  playerPos[1] = 0;
  playerPos[2] = 7.4;
  playerVel[0] = 0;
  playerVel[1] = 0;
  playerVel[2] = 0;
  playerYaw = -0.85;

  spawnOps.push(
    {
      op: "spawn",
      entity: {
        id: "hero_mech",
        assetId: "jp_saw_mech",
        pos: [...playerPos],
        rot: yawQuat(playerYaw),
        scale: 1.0,
        outline: true,
        castShadow: true,
        tag: "player",
        visible: true,
      },
    },
    {
      op: "spawn",
      entity: {
        id: "hero_blade",
        assetId: "jp_saw_blade",
        parentId: "hero_mech",
        parentSocket: "blade",
        pos: [0, 0, 0],
        rot: quatIdentity(),
        scale: BLADE_LEVELS[0].bladeScale,
        outline: true,
        castShadow: false,
        tag: "player-blade",
        visible: true,
      },
    },
  );

  // =========================================================================
  // OVERHEAD RESCUE HELICOPTER (toggled on via 'H' or toolbar button for GPU downwash)
  // =========================================================================
  spawnOps.push(
    {
      op: "spawn",
      entity: {
        id: "rescue_heli",
        assetId: "jp_rescue_heli",
        pos: [...chopperPos],
        rot: quatIdentity(),
        scale: 1.05,
        outline: true,
        castShadow: true,
        tag: "chopper",
        visible: chopperEnabled,
      },
    },
    {
      op: "spawn",
      entity: {
        id: "rescue_heli_main_rotor",
        assetId: "jp_heli_main_rotor",
        parentId: "rescue_heli",
        parentSocket: "mainRotor",
        pos: [0, 0, 0],
        rot: quatIdentity(),
        scale: 1.0,
        outline: false,
        castShadow: false,
        tag: "chopper",
        visible: chopperEnabled,
      },
    },
    {
      op: "spawn",
      entity: {
        id: "rescue_heli_tail_rotor",
        assetId: "jp_heli_tail_rotor",
        parentId: "rescue_heli",
        parentSocket: "tailRotor",
        pos: [0, 0, 0],
        rot: quatIdentity(),
        scale: 1.0,
        outline: false,
        castShadow: false,
        tag: "chopper",
        visible: chopperEnabled,
      },
    },
  );

  world.applyPatch(spawnOps, false);
  rebuildPowerlines();
  totalSliceable = targets.length;
  updateHud();
}

function rebuildPowerlines(): void {
  const ribbons: RibbonState[] = [];
  for (let i = 0; i < powerlinePairs.length; i++) {
    const [a, b] = powerlinePairs[i];
    if (a.sliced || b.sliced) continue;
    for (const strand of [-0.36, 0.36]) {
      const pts: RibbonPoint[] = [];
      const segs = 7;
      for (let k = 0; k <= segs; k++) {
        const u = k / segs;
        const sag = Math.sin(u * Math.PI) * 0.42;
        pts.push({
          pos: [
            lerp(a.origPos[0], b.origPos[0], u) + strand * 0.35,
            5.55 - sag,
            lerp(a.origPos[2], b.origPos[2], u) + strand * 0.35,
          ],
          width: 0.055,
          age: 0,
        });
      }
      ribbons.push({
        id: `wire_${i}_${strand > 0 ? "a" : "b"}`,
        color: [32, 36, 44],
        alpha: 0.78,
        emissive: false,
        points: pts,
      });
    }
  }
  world.doc.ribbons = ribbons;
}

app.physics.addForceField({
  id: "chopper_downwash",
  kind: "vortex",
  pos: [chopperPos[0], 2.0, chopperPos[2]],
  radius: 11.5,
  strength: 38.0,
  lift: 6.5,
  bendTag: "tree",
  maxBend: 7.5,
  mask: LAYER_DEBRIS,
  enabled: chopperEnabled,
});

// ---------------------------------------------------------------------------
// Sparks & TRUE Center-of-Mass Thin-Sheet Sprite Un-Stacking + Chain Reactions
// ---------------------------------------------------------------------------
function spawnSparks(origin: Vec3, dirX: number, dirZ: number, count: number): void {
  const spawnOps: Array<{ op: "spawn"; entity: EntityState }> = [];
  for (let i = 0; i < count; i++) {
    const id = `spark_${nextEntityCounter++}`;
    const ang = Math.atan2(dirZ, dirX) + (app.rng.fx.next() - 0.5) * 1.95;
    const spd = 4.8 + app.rng.fx.next() * 8.2;
    const pos: Vec3 = [
      origin[0] + (app.rng.fx.next() - 0.5) * 0.55,
      Math.max(0.4, origin[1] + (app.rng.fx.next() - 0.5) * 0.9),
      origin[2] + (app.rng.fx.next() - 0.5) * 0.55,
    ];
    spawnOps.push({
      op: "spawn",
      entity: {
        id,
        assetId: "jp_spark",
        pos: [...pos],
        rot: quatIdentity(),
        scale: 0.78 + app.rng.fx.next() * 0.72,
        outline: false,
        castShadow: false,
        tag: "spark",
        visible: true,
      },
    });
    sparks.push({
      entityId: id,
      pos,
      vel: [Math.cos(ang) * spd, 4.4 + app.rng.fx.next() * 6.8, Math.sin(ang) * spd],
      age: 0,
      life: 0.24 + app.rng.fx.next() * 0.24,
    });
  }
  if (spawnOps.length > 0) world.applyPatch(spawnOps, false);
}

function unstackTarget(
  target: SliceableTarget,
  impactPoint: Vec3,
  moveDirX: number,
  moveDirZ: number,
  allowChain = true,
): void {
  if (target.sliced) return;
  const ent = world.getEntity(target.entityId);
  if (!ent) return;
  const asset = world.getAsset(target.assetId);
  if (!asset) return;

  target.sliced = true;
  slicedCount++;
  exp += target.exp;

  const prevLv = bladeLevel;
  for (let i = BLADE_LEVELS.length - 1; i >= 0; i--) {
    if (exp >= BLADE_LEVELS[i].reqExp) {
      bladeLevel = BLADE_LEVELS[i].level;
      break;
    }
  }
  if (bladeLevel > prevLv && !sandboxMaxBlade) {
    const def = BLADE_LEVELS[bladeLevel - 1];
    showLevelToast(`LEVEL UP! SAW Lv${def.level}`, def.unlockBanner);
    playLevelUpSfx();
  }

  const curPos: Vec3 = [...ent.pos];
  const curRot: Quat = [...ent.rot];
  const sc = target.scale;

  ent.visible = false;
  ent.castShadow = false;

  // Tangential + outward shear direction away from the spinning saw teeth
  let pushX = curPos[0] - impactPoint[0];
  let pushZ = curPos[2] - impactPoint[2];
  const pLen = Math.hypot(pushX, pushZ);
  if (pLen > 0.05) {
    pushX = (pushX / pLen) * 0.58 + moveDirX * 0.42;
    pushZ = (pushZ / pLen) * 0.58 + moveDirZ * 0.42;
  } else {
    pushX = moveDirX || 0.7;
    pushZ = moveDirZ || 0.7;
  }
  const nLen = Math.hypot(pushX, pushZ) || 1;
  pushX /= nLen;
  pushZ /= nLen;

  spawnSparks(impactPoint, pushX, pushZ, Math.min(16, 6 + target.tier * 2));

  // Arcade micro hit-stop & mech chassis kick on big structures!
  if (allowChain && target.tier >= 3 && !demoMode) {
    hitStopTimer = Math.max(hitStopTimer, target.tier === 4 ? 0.042 : 0.028);
  }
  if (allowChain && target.tier >= 2) {
    mechPitchSpring.impulse(-2.2 - target.tier * 0.9);
  }

  const count = target.slices;
  const slabHalfThick = Math.max(0.05, (asset.h / count) * asset.voxelScale * sc * 0.5);
  const slabRadius = Math.max(0.35, Math.min(target.halfW, target.halfL));
  const spawnOps: Array<{ op: "spawn"; entity: EntityState }> = [];

  for (let i = 0; i < count; i++) {
    const z0 = i / count;
    const z1 = (i + 1) / count;
    const sliceMidVox = (z0 + z1) * 0.5 * asset.h;
    const sliceMidLocal = (sliceMidVox - asset.pivot[2]) * asset.voxelScale * sc;

    const off = rotateVec3ByQuat([0, sliceMidLocal, 0], curRot);
    const comPos: Vec3 = [curPos[0] + off[0], curPos[1] + off[1], curPos[2] + off[2]];
    const sid = `slab_${nextEntityCounter++}`;

    const heightFrac = i / Math.max(1, count - 1);
    const fanAng = Math.atan2(pushZ, pushX) + (app.rng.sim.next() - 0.5) * (1.28 + heightFrac * 0.92);
    const burstSpd = (3.6 + target.tier * 1.25) * (0.48 + app.rng.sim.next() * 0.85) * (1.14 - heightFrac * 0.30);
    const liftSpd = (3.2 + target.tier * 1.0) * (0.38 + heightFrac * 0.72 + app.rng.sim.next() * 0.35);
    const spinAmp = 2.7 + target.tier * 0.8;

    const restYaw = app.rng.sim.next() * Math.PI * 2;
    const restPitch = (app.rng.sim.next() - 0.5) * 0.34;
    const restRoll = (app.rng.sim.next() - 0.5) * 0.34;
    const restTilt = quatFromYawPitchRoll(restYaw, restPitch, restRoll);

    spawnOps.push({
      op: "spawn",
      entity: {
        id: sid,
        assetId: target.assetId,
        pos: [...curPos],
        rot: [...curRot],
        scale: sc,
        outline: true,
        castShadow: false,
        sliceClip: [z0, z1],
        tint: i < 4 ? [255, 255, 255, 0.58] : undefined,
        alpha: 1,
        tag: "rubble-slab",
        visible: true,
      },
    });

    rubbleSlabs.push({
      entityId: sid,
      assetId: target.assetId,
      tier: target.tier,
      pos: comPos,
      vel: [Math.cos(fanAng) * burstSpd, liftSpd, Math.sin(fanAng) * burstSpd],
      rot: [...curRot],
      angVel: [
        (app.rng.sim.next() - 0.5) * spinAmp * 2,
        (app.rng.sim.next() - 0.5) * spinAmp * 2.2,
        (app.rng.sim.next() - 0.5) * spinAmp * 2,
      ],
      sliceMidLocal,
      halfThick: slabHalfThick,
      slabRadius,
      delay: heightFrac * (target.tier >= 3 ? 0.14 : 0.06),
      age: 0,
      settled: false,
      restTilt,
      rubbleY: slabHalfThick + (i % 5) * 0.035 + app.rng.sim.next() * 0.04,
      fading: false,
      fadeAge: 0,
      plowCooldown: 0.25,
    });
  }

  world.applyPatch(spawnOps, false);

  // Chain-reaction shockwave: collapsing tier 3/4 structures knock adjacent street props & shunt cars!
  if (allowChain && target.tier >= 3) {
    const blastRad = target.tier === 4 ? 4.8 : 3.9;
    for (const other of targets) {
      if (other.sliced || other === target) continue;
      const oEnt = world.getEntity(other.entityId);
      if (!oEnt || !oEnt.visible) continue;
      const dx = oEnt.pos[0] - curPos[0];
      const dz = oEnt.pos[2] - curPos[2];
      const d = Math.hypot(dx, dz);
      if (d > blastRad) continue;
      const nx = d > 1e-4 ? dx / d : pushX;
      const nz = d > 1e-4 ? dz / d : pushZ;
      if (other.tier === 1) {
        chainKnockCount++;
        unstackTarget(other, [curPos[0], 0.8, curPos[2]], nx, nz, false);
      } else if (other.isVehicle) {
        // Shunt nearby vehicles sideways with a chassis roll & impact flash!
        other.shuntVx += nx * 6.5;
        other.shuntVz += nz * 6.5;
        other.shuntYawVel += (app.rng.sim.next() - 0.5) * 4.5;
        other.rollVel += (nx >= 0 ? 1 : -1) * 5.2;
        oEnt.tint = [255, 255, 255, 0.65];
        chainKnockCount++;
      } else {
        // Adjacent larger building shudders visibly from the collapse tremor!
        other.shudderTimer = 0.22;
        other.shudderAmp = 0.14;
        other.shudderDirX = nx;
        other.shudderDirZ = nz;
      }
    }
  }

  if (rubbleSlabs.length > MAX_RUBBLE_SLABS) {
    let excess = rubbleSlabs.length - MAX_RUBBLE_SLABS;
    for (let i = 0; i < rubbleSlabs.length && excess > 0; i++) {
      if (!rubbleSlabs[i].fading) {
        rubbleSlabs[i].fading = true;
        excess--;
      }
    }
  }

  if (target.assetId === "jp_utility_pole") rebuildPowerlines();
  camShakeSpring.impulse(0.5 + target.tier * 0.4);
  sawSpeedBoost = Math.min(1.0, sawSpeedBoost + 0.48);
  playSliceSfx(target.tier);
  updateHud();
}

function stepRubbleSlabs(dt: number, bladeCenter: Vec3, mechSpeed: number): void {
  const removeOps: Array<{ op: "remove"; entityId: string }> = [];
  const gravity = -30.0;

  for (let i = rubbleSlabs.length - 1; i >= 0; i--) {
    const s = rubbleSlabs[i];
    const ent = world.getEntity(s.entityId);
    if (!ent) {
      rubbleSlabs.splice(i, 1);
      continue;
    }

    if (s.fading) {
      s.fadeAge += dt;
      ent.alpha = clamp(1 - s.fadeAge / RUBBLE_FADE_SEC, 0, 1);
      if (s.fadeAge >= RUBBLE_FADE_SEC) {
        removeOps.push({ op: "remove", entityId: s.entityId });
        rubbleSlabs.splice(i, 1);
        continue;
      }
    }

    if (ent.tint && ent.tint[3] > 0) {
      const nextF = Math.max(0, ent.tint[3] - dt * 4.5);
      ent.tint = nextF > 0.01 ? [255, 255, 255, nextF] : undefined;
    }

    s.age += dt;
    s.plowCooldown = Math.max(0, s.plowCooldown - dt);
    if (s.age < s.delay) continue;

    // 1. Mech plowing & spinning saw scattering settled rubble sheets!
    if (s.plowCooldown <= 0 && (mechSpeed > 0.6 || s.settled)) {
      const dxM = s.pos[0] - playerPos[0];
      const dzM = s.pos[2] - playerPos[2];
      const dM = Math.hypot(dxM, dzM);
      const dxB = s.pos[0] - bladeCenter[0];
      const dzB = s.pos[2] - bladeCenter[2];
      const dB = Math.hypot(dxB, dzB);
      const hitMech = dM < MECH_CHASSIS_RADIUS + s.slabRadius * 0.55 && mechSpeed > 0.8;
      const hitBlade = dB < getEffectiveLevelDef().cutRadius * 0.72 + s.slabRadius * 0.4 && mechSpeed > 0.4;
      if ((hitMech || hitBlade) && s.pos[1] < 1.35) {
        const refDx = hitBlade ? dxB : dxM;
        const refDz = hitBlade ? dzB : dzM;
        const refD = Math.hypot(refDx, refDz) || 1;
        // Kick slab tangentially + outward with upward flip!
        const kick = hitBlade ? 5.8 + mechSpeed * 0.35 : 3.8 + mechSpeed * 0.45;
        const nx = refDx / refD;
        const nz = refDz / refD;
        s.vel[0] += (nx * 0.75 - nz * 0.45) * kick;
        s.vel[2] += (nz * 0.75 + nx * 0.45) * kick;
        s.vel[1] = Math.max(s.vel[1], 2.2 + app.rng.fx.next() * 2.4);
        s.angVel[0] += (app.rng.fx.next() - 0.5) * 7.5;
        s.angVel[1] += (app.rng.fx.next() - 0.5) * 9.0;
        s.angVel[2] += (app.rng.fx.next() - 0.5) * 7.5;
        s.settled = false;
        s.plowCooldown = 0.28;
        rubblePlowCount++;
        playRubblePlowSfx();
      }
    }

    // 2. Flying heavy building slabs knocking down adjacent Tier-1 street clutter!
    if (!s.settled && s.tier >= 3 && s.pos[1] < 2.4) {
      const spd2 = s.vel[0] * s.vel[0] + s.vel[2] * s.vel[2];
      if (spd2 > 4.0) {
        for (const t of targets) {
          if (t.sliced || t.tier !== 1) continue;
          const tEnt = world.getEntity(t.entityId);
          if (!tEnt || !tEnt.visible) continue;
          if (Math.hypot(tEnt.pos[0] - s.pos[0], tEnt.pos[2] - s.pos[2]) < s.slabRadius + t.radius * 0.6) {
            chainKnockCount++;
            unstackTarget(t, [s.pos[0], 0.7, s.pos[2]], s.vel[0], s.vel[2], false);
          }
        }
      }
    }

    // 3. Helicopter rotor downwash kicks nearby loose slices!
    if (chopperEnabled) {
      const dx = s.pos[0] - chopperPos[0];
      const dz = s.pos[2] - chopperPos[2];
      const d = Math.hypot(dx, dz);
      if (d < 8.5 && d > 0.1) {
        const w = (1 - d / 8.5) * 14.0 * dt;
        const tx = -dz / d;
        const tz = dx / d;
        s.vel[0] += ((dx / d) * 0.6 + tx * 0.6) * w;
        s.vel[2] += ((dz / d) * 0.6 + tz * 0.6) * w;
        s.vel[1] += w * 0.35;
        s.settled = false;
      }
    }

    if (!s.settled) {
      s.vel[1] += gravity * dt;
      s.pos[0] += s.vel[0] * dt;
      s.pos[1] += s.vel[1] * dt;
      s.pos[2] += s.vel[2] * dt;

      const angSpeed = Math.hypot(s.angVel[0], s.angVel[1], s.angVel[2]);
      if (angSpeed > 1e-4) {
        const dq = quatFromAxisAngle(
          [s.angVel[0] / angSpeed, s.angVel[1] / angSpeed, s.angVel[2] / angSpeed],
          angSpeed * dt,
        );
        s.rot = quatNorm(quatMul(dq, s.rot));
      }

      const floorY = s.pos[2] > 20.6 ? -0.15 : s.rubbleY;
      if (s.pos[1] <= floorY) {
        s.pos[1] = floorY;
        if (s.vel[1] < -1.1) {
          s.vel[1] = -s.vel[1] * 0.24;
        } else {
          s.vel[1] = 0;
        }
        const drag = Math.max(0, 1 - 6.8 * dt);
        s.vel[0] *= drag;
        s.vel[2] *= drag;
        s.angVel[0] *= drag;
        s.angVel[1] *= drag;
        s.angVel[2] *= drag;

        s.rot = quatSlerp(s.rot, s.restTilt, Math.min(1, dt * 8.5));

        if (Math.hypot(s.vel[0], s.vel[1], s.vel[2]) < 0.09 && angSpeed < 0.14) {
          s.settled = true;
          s.vel[0] = 0;
          s.vel[1] = 0;
          s.vel[2] = 0;
          s.angVel[0] = 0;
          s.angVel[1] = 0;
          s.angVel[2] = 0;
        }
      }
    }

    const off = rotateVec3ByQuat([0, s.sliceMidLocal, 0], s.rot);
    ent.pos = [s.pos[0] - off[0], s.pos[1] - off[1], s.pos[2] - off[2]];
    ent.rot = [...s.rot];
  }

  if (removeOps.length > 0) world.applyPatch(removeOps, false);
}

function stepSparks(dt: number): void {
  const removeOps: Array<{ op: "remove"; entityId: string }> = [];
  for (let i = sparks.length - 1; i >= 0; i--) {
    const p = sparks[i];
    p.age += dt;
    if (p.age >= p.life) {
      removeOps.push({ op: "remove", entityId: p.entityId });
      sparks.splice(i, 1);
      continue;
    }
    p.vel[1] -= 24 * dt;
    p.pos[0] += p.vel[0] * dt;
    p.pos[1] = Math.max(0.05, p.pos[1] + p.vel[1] * dt);
    p.pos[2] += p.vel[2] * dt;
    const ent = world.getEntity(p.entityId);
    if (ent) {
      ent.pos = [...p.pos];
      ent.scale = Math.max(0.15, (1 - p.age / p.life) * 1.18);
    }
  }
  if (removeOps.length > 0) world.applyPatch(removeOps, false);
}

function screenToGround(clientX: number, clientY: number): Vec3 | null {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
  const ny = 1 - ((clientY - rect.top) / rect.height) * 2;

  const cam = world.doc.camera;
  const aspect = rect.width / rect.height;
  const fx = cam.target[0] - cam.pos[0];
  const fy = cam.target[1] - cam.pos[1];
  const fz = cam.target[2] - cam.pos[2];
  const fl = Math.hypot(fx, fy, fz) || 1;
  const fwd: Vec3 = [fx / fl, fy / fl, fz / fl];
  const rx = -fwd[2];
  const rz = fwd[0];
  const rl = Math.hypot(rx, rz) || 1;
  const right: Vec3 = [rx / rl, 0, rz / rl];
  const up: Vec3 = [
    right[1] * fwd[2] - right[2] * fwd[1],
    right[2] * fwd[0] - right[0] * fwd[2],
    right[0] * fwd[1] - right[1] * fwd[0],
  ];

  const halfH = cam.orthoSize;
  const halfW = halfH * aspect;
  const ro: Vec3 = [
    cam.pos[0] + right[0] * (nx * halfW) + up[0] * (ny * halfH),
    cam.pos[1] + right[1] * (nx * halfW) + up[1] * (ny * halfH),
    cam.pos[2] + right[2] * (nx * halfW) + up[2] * (ny * halfH),
  ];
  if (Math.abs(fwd[1]) < 1e-4) return null;
  const t = -ro[1] / fwd[1];
  if (t < 0) return null;
  return [ro[0] + fwd[0] * t, 0, ro[2] + fwd[2] * t];
}

// ---------------------------------------------------------------------------
// Main Simulation Plugin Registered on @aastack/kernel GameApp
// ---------------------------------------------------------------------------
app.use({
  id: "tokyo-unstack-sim",
  onAfterStep(dt) {
    // Micro hit-stop: hold gameplay motion for ~2 frames on heavy building cuts while camera shake & sparks breathe!
    if (hitStopTimer > 0) {
      hitStopTimer = Math.max(0, hitStopTimer - dt);
      camShakeSpring.step(dt);
      stepSparks(dt * 0.35);
      updateWorldCallouts(dt);
      return;
    }

    // 1. Read camera-aligned movement from keyboard / gamepad / pointer drag
    const axis = app.input.vector2("left", "right", "up", "down");
    const boosting = app.input.pressed("dash");

    const baseAngle = Math.PI * 0.25 + camYawOffset;
    const camDirX = Math.cos(baseAngle);
    const camDirZ = Math.sin(baseAngle);
    let moveX = axis[0] * camDirZ - axis[1] * camDirX;
    let moveZ = -axis[0] * camDirX - axis[1] * camDirZ;

    if (Math.hypot(moveX, moveZ) < 0.05 && pointerWorldGoal) {
      const dx = pointerWorldGoal[0] - playerPos[0];
      const dz = pointerWorldGoal[2] - playerPos[2];
      const dist = Math.hypot(dx, dz);
      if (dist > 0.45) {
        moveX = dx / dist;
        moveZ = dz / dist;
      } else if (!pointerSteerActive) {
        pointerWorldGoal = null;
      }
    } else if (Math.hypot(moveX, moveZ) > 0.1) {
      pointerWorldGoal = null;
    }

    const mLen = Math.hypot(moveX, moveZ);
    if (mLen > 1) {
      moveX /= mLen;
      moveZ /= mLen;
    }

    const lvDef = getEffectiveLevelDef();
    const maxSpeed = (boosting ? 13.5 : 8.8) + (lvDef.level - 1) * 0.7;
    const accel = Math.min(1, dt * 11.5);
    playerVel[0] = lerp(playerVel[0], moveX * maxSpeed, accel);
    playerVel[2] = lerp(playerVel[2], moveZ * maxSpeed, accel);

    // Decay mechanical recoil kickback smoothly
    const recoilDrag = Math.max(0, 1 - 10.5 * dt);
    mechRecoilVel[0] *= recoilDrag;
    mechRecoilVel[2] *= recoilDrag;

    const totalVx = playerVel[0] + mechRecoilVel[0];
    const totalVz = playerVel[2] + mechRecoilVel[2];
    playerPos[0] = clamp(playerPos[0] + totalVx * dt, -26.5, 26.5);
    playerPos[2] = clamp(playerPos[2] + totalVz * dt, -24.5, 19.1);

    const driveSpeed = Math.hypot(playerVel[0], playerVel[2]);
    if (driveSpeed > 0.35) {
      const wantYaw = Math.atan2(-playerVel[0], -playerVel[2]);
      playerYaw = dampAngle(playerYaw, wantYaw, 14.0, dt);
    }

    // 2. Reactive City Traffic: obstacle lookahead braking, nose-dive pitch, honking & shunting!
    for (const tr of traffic) {
      if (tr.target.sliced) continue;
      const ent = world.getEntity(tr.entityId);
      if (!ent) continue;

      tr.honkCooldown = Math.max(0, tr.honkCooldown - dt);

      // Apply external shunt/skid velocity if bumped by mech or collapsing building
      if (Math.hypot(tr.target.shuntVx, tr.target.shuntVz) > 0.08 || Math.abs(tr.target.shuntYawVel) > 0.05) {
        ent.pos[0] = clamp(ent.pos[0] + tr.target.shuntVx * dt, -25, 25);
        ent.pos[2] = clamp(ent.pos[2] + tr.target.shuntVz * dt, -23, 18.8);
        tr.target.yaw += tr.target.shuntYawVel * dt;
        const sDrag = Math.max(0, 1 - 5.2 * dt);
        tr.target.shuntVx *= sDrag;
        tr.target.shuntVz *= sDrag;
        tr.target.shuntYawVel *= sDrag;
      }

      // Forward obstacle sensor (checks player mech, other traffic, AND fallen rubble piles on road!)
      const fwdAxisX = tr.axis === "x" ? tr.dir : 0;
      const fwdAxisZ = tr.axis === "z" ? tr.dir : 0;
      const probeDist = tr.target.halfL + 2.6;
      const probeX = ent.pos[0] + fwdAxisX * probeDist;
      const probeZ = ent.pos[2] + fwdAxisZ * probeDist;

      let blocked = false;
      // Check mech ahead
      if (Math.hypot(playerPos[0] - probeX, playerPos[2] - probeZ) < 2.55) {
        blocked = true;
      }
      // Check rubble slabs blocking lane
      if (!blocked) {
        for (let ri = 0; ri < rubbleSlabs.length; ri++) {
          const rs = rubbleSlabs[ri];
          if (rs.pos[1] < 1.8 && Math.hypot(rs.pos[0] - probeX, rs.pos[2] - probeZ) < 2.15) {
            blocked = true;
            break;
          }
        }
      }
      // Check other vehicles ahead
      if (!blocked) {
        for (const other of traffic) {
          if (other === tr || other.target.sliced) continue;
          const oEnt = world.getEntity(other.entityId);
          if (!oEnt) continue;
          if (Math.hypot(oEnt.pos[0] - probeX, oEnt.pos[2] - probeZ) < other.target.halfL + 1.4) {
            blocked = true;
            break;
          }
        }
      }

      const targetSpd = blocked ? 0 : tr.baseSpeed;
      const prevStopped = tr.stopped;
      tr.curSpeed = lerp(tr.curSpeed, targetSpd, Math.min(1, dt * (blocked ? 11.0 : 3.2)));
      tr.stopped = blocked && tr.curSpeed < 0.25;

      // Visceral nose-dive pitch under hard braking + Japanese dual-tone honk (without tinting white vehicle bodies pink!)
      const brakingHard = blocked && tr.curSpeed > 0.22;
      tr.brakePitch = lerp(tr.brakePitch, brakingHard ? 0.11 : 0, Math.min(1, dt * 12.0));
      if (blocked && !prevStopped && tr.honkCooldown <= 0) {
        trafficBrakeCount++;
        tr.honkCooldown = 2.4;
        playHornSfx();
      }

      // Advance along lane if not heavily shunted off-lane
      const idx = tr.axis === "x" ? 0 : 2;
      let nextC = ent.pos[idx] + tr.dir * tr.curSpeed * dt;
      if (nextC > tr.maxC) nextC = tr.minC;
      else if (nextC < tr.minC) nextC = tr.maxC;
      ent.pos[idx] = nextC;
      tr.target.origPos[0] = ent.pos[0];
      tr.target.origPos[2] = ent.pos[2];

      // Spring-damp vehicle body roll from impacts
      tr.target.rollVel += (-tr.target.rollAngle * 36 - tr.target.rollVel * 6.5) * dt;
      tr.target.rollAngle += tr.target.rollVel * dt;
      ent.rot = quatFromYawPitchRoll(tr.target.yaw, tr.brakePitch, tr.target.rollAngle);
    }

    // 3. Exact OBB Collision Detection: Blade Cutting Zone + Armored Recoil + Solid Chassis Depenetration!
    const fwdX = -Math.sin(playerYaw);
    const fwdZ = -Math.cos(playerYaw);
    const bladeCenter: Vec3 = [
      playerPos[0] + fwdX * (1.22 + lvDef.bladeScale * 0.62),
      0.7,
      playerPos[2] + fwdZ * (1.22 + lvDef.bladeScale * 0.62),
    ];

    recoilCooldown = Math.max(0, recoilCooldown - dt);
    calloutCooldown = Math.max(0, calloutCooldown - dt);
    sawStallTimer = Math.max(0, sawStallTimer - dt);

    for (const t of targets) {
      if (t.sliced) continue;
      const ent = world.getEntity(t.entityId);
      if (!ent || !ent.visible) continue;

      const bx = t.origPos[0];
      const bz = t.origPos[2];

      // A. Spinning front saw-blade circle vs exact target OBB footprint!
      const bladeHit = circleVsObb(
        bladeCenter[0],
        bladeCenter[2],
        lvDef.cutRadius,
        bx,
        bz,
        t.halfW,
        t.halfL,
        t.yaw,
      );

      if (bladeHit.hit) {
        if (t.tier <= lvDef.level) {
          unstackTarget(t, [bladeHit.contactX, 0.75, bladeHit.contactZ], fwdX, fwdZ, true);
          continue;
        } else {
          // ARMORED STRUCTURE REACTION: mechanical kickback recoil + wall sparks + building shudder + "NEED LvX"!
          const penPush = Math.min(0.45, bladeHit.pen * 0.65);
          playerPos[0] += bladeHit.nx * penPush;
          playerPos[2] += bladeHit.nz * penPush;
          const vn = playerVel[0] * bladeHit.nx + playerVel[2] * bladeHit.nz;
          if (vn < 0) {
            playerVel[0] -= bladeHit.nx * vn;
            playerVel[2] -= bladeHit.nz * vn;
          }

          if (recoilCooldown <= 0) {
            bladeBounceCount++;
            recoilCooldown = 0.18;
            sawStallTimer = 0.15;
            mechRecoilVel[0] += bladeHit.nx * 7.6;
            mechRecoilVel[2] += bladeHit.nz * 7.6;
            mechPitchSpring.impulse(-6.2);
            mechRollSpring.impulse((bladeHit.nx * fwdZ - bladeHit.nz * fwdX) * 5.5);
            camShakeSpring.impulse(0.68);

            // Structural building shudder + bright metallic flash + wall-face spark shower!
            t.shudderTimer = 0.28;
            t.shudderAmp = 0.22;
            t.shudderDirX = -bladeHit.nx;
            t.shudderDirZ = -bladeHit.nz;
            ent.tint = [255, 255, 255, 0.72];

            // If bouncing off an armored vehicle (e.g. City Bus at Lv1), shunt it visibly!
            if (t.isVehicle) {
              t.shuntVx -= bladeHit.nx * 4.2;
              t.shuntVz -= bladeHit.nz * 4.2;
              t.rollVel += (bladeHit.nx >= 0 ? -1 : 1) * 4.5;
            }

            spawnSparks([bladeHit.contactX, 0.85, bladeHit.contactZ], bladeHit.nx, bladeHit.nz, 10);
            playArmorClangSfx();

            if (calloutCooldown <= 0) {
              const reqDef = BLADE_LEVELS[t.tier - 1];
              spawnWorldCallout(`NEED Lv${t.tier} (${reqDef.bladeMeters})`, [bladeHit.contactX, 2.5, bladeHit.contactZ], "#fde047", 1.05);
              calloutCooldown = 0.65;
            }
          }
        }
      }

      // B. Solid Mech Armored Chassis vs exact target OBB (prevents clipping into buildings/vehicles!)
      const chassisHit = circleVsObb(
        playerPos[0],
        playerPos[2],
        MECH_CHASSIS_RADIUS,
        bx,
        bz,
        t.halfW,
        t.halfL,
        t.yaw,
      );
      if (chassisHit.hit) {
        if (t.tier <= lvDef.level) {
          // Even brushing a sliceable prop with the chassis + side blade shatters it cleanly
          unstackTarget(t, [chassisHit.contactX, 0.6, chassisHit.contactZ], fwdX, fwdZ, true);
          continue;
        }
        chassisCollisionCount++;
        playerPos[0] += chassisHit.nx * (chassisHit.pen + 0.01);
        playerPos[2] += chassisHit.nz * (chassisHit.pen + 0.01);
        const vn = playerVel[0] * chassisHit.nx + playerVel[2] * chassisHit.nz;
        if (vn < 0) {
          playerVel[0] -= chassisHit.nx * vn;
          playerVel[2] -= chassisHit.nz * vn;
          if (vn < -1.8) {
            mechRollSpring.impulse((chassisHit.nx * fwdZ - chassisHit.nz * fwdX) * 4.2);
            if (t.isVehicle) {
              t.shuntVx -= chassisHit.nx * Math.abs(vn) * 0.7;
              t.shuntVz -= chassisHit.nz * Math.abs(vn) * 0.7;
              t.rollVel += 4.2;
              ent.tint = [255, 255, 255, 0.52];
            }
          }
        }
      }

      // C. Step building structural shudder tremor & white impact flash decay!
      if (t.shudderTimer > 0) {
        t.shudderTimer = Math.max(0, t.shudderTimer - dt);
        const decay = t.shudderTimer / 0.28;
        const osc = Math.sin(t.shudderTimer * 88.0) * t.shudderAmp * decay;
        ent.pos[0] = t.origPos[0] + t.shudderDirX * osc;
        ent.pos[2] = t.origPos[2] + t.shudderDirZ * osc;
        if (t.shudderTimer <= 0) {
          ent.pos[0] = t.origPos[0];
          ent.pos[2] = t.origPos[2];
        }
      }
      if (ent.tint && ent.tint[3] > 0) {
        const nextF = Math.max(0, ent.tint[3] - dt * 5.2);
        ent.tint = nextF > 0.01 ? [ent.tint[0], ent.tint[1], ent.tint[2], nextF] : undefined;
      }

      // Apply live architectural cutaway slider to intact buildings!
      if (!t.isTree && !t.isVehicle && t.tier >= 3) {
        ent.sliceClip = cutawayFrac < 0.995 ? [0, cutawayFrac] : undefined;
      }
    }

    // 4. Update Saw-Blade Mech chassis pitch/roll recoil + spinning circular saw disc!
    mechPitchSpring.step(dt);
    mechRollSpring.step(dt);
    sawSpeedBoost = Math.max(0, sawSpeedBoost - dt * 1.8);
    const spinMul = sawStallTimer > 0 ? 0.18 : 1.0;
    sawSpinAngle += dt * (18.0 + driveSpeed * 1.4 + sawSpeedBoost * 24.0) * spinMul;

    const mechEnt = world.getEntity("hero_mech");
    const bladeEnt = world.getEntity("hero_blade");
    if (mechEnt) {
      mechEnt.pos = [playerPos[0], 0, playerPos[2]];
      mechEnt.rot = quatFromYawPitchRoll(
        playerYaw,
        clamp(mechPitchSpring.value * 0.09, -0.28, 0.24),
        clamp(mechRollSpring.value * 0.09, -0.26, 0.26),
      );
    }
    if (bladeEnt) {
      bladeEnt.rot = quatFromAxisAngle([0, 1, 0], sawSpinAngle);
      const curSc = typeof bladeEnt.scale === "number" ? bladeEnt.scale : 1;
      bladeEnt.scale = lerp(curSc, lvDef.bladeScale, Math.min(1, dt * 7.5));
    }

    // 5. Step thin-sheet cascading rubble slabs (with mech plowing & chain knocks!), sparks & canal boat!
    stepRubbleSlabs(dt, bladeCenter, Math.hypot(totalVx, totalVz));
    stepSparks(dt);
    const boatEnt = world.getEntity("canal_boat");
    if (boatEnt) {
      boatEnt.pos[1] = -0.04 + Math.sin(world.doc.time * 1.8) * 0.045;
      boatEnt.rot = quatFromYawPitchRoll(
        -Math.PI * 0.5 + 0.05,
        Math.sin(world.doc.time * 1.4) * 0.03,
        Math.cos(world.doc.time * 1.9) * 0.035,
      );
    }

    // 6. Step Overhead Rescue Helicopter patrol + GPU ForceField downwash!
    const heliEnt = world.getEntity("rescue_heli");
    const mainR = world.getEntity("rescue_heli_main_rotor");
    const tailR = world.getEntity("rescue_heli_tail_rotor");
    const field = app.physics.getForceField("chopper_downwash");

    if (chopperEnabled) {
      chopperAngle += dt * 0.48;
      chopperRotorSpin += dt * 36.0;
      const hx = 12.6 + Math.cos(chopperAngle) * 7.8;
      const hz = -11.4 + Math.sin(chopperAngle) * 6.2;
      const hy = 8.4 + Math.sin(chopperAngle * 2.3) * 0.45;
      const vx = -Math.sin(chopperAngle) * 7.8 * 0.48;
      const vz = Math.cos(chopperAngle) * 6.2 * 0.48;
      chopperPos = [hx, hy, hz];
      const hYaw = Math.atan2(-vx, -vz);

      if (heliEnt) {
        heliEnt.visible = true;
        heliEnt.pos = [...chopperPos];
        heliEnt.rot = quatFromYawPitchRoll(hYaw, -0.14, 0.16);
      }
      if (mainR) {
        mainR.visible = true;
        mainR.rot = quatFromAxisAngle([0, 1, 0], chopperRotorSpin);
      }
      if (tailR) {
        tailR.visible = true;
        tailR.rot = quatFromAxisAngle([1, 0, 0], chopperRotorSpin * 2.1);
      }
      if (field) {
        field.enabled = true;
        field.pos = [hx, 2.0, hz];
      }
    } else {
      if (heliEnt) heliEnt.visible = false;
      if (mainR) mainR.visible = false;
      if (tailR) tailR.visible = false;
      if (field) field.enabled = false;
    }

    // 7. Smooth dimetric follow camera + impact shake spring!
    camShakeSpring.step(dt);
    const desiredX = clamp(playerPos[0] * 0.72, -16, 16);
    const desiredZ = clamp(playerPos[2] * 0.72, -14, 14);
    if (!demoMode) {
      camTarget[0] = lerp(camTarget[0], desiredX, Math.min(1, dt * 4.5));
      camTarget[2] = lerp(camTarget[2], desiredZ, Math.min(1, dt * 4.5));
    }

    const shakeMag = Math.abs(camShakeSpring.value) * 0.32;
    const sx = Math.sin(world.doc.time * 47.0) * shakeMag;
    const sz = Math.cos(world.doc.time * 53.0) * shakeMag;

    const camDist = 52;
    const camElev = 42;
    world.doc.camera.target = [camTarget[0] + sx, 1.4, camTarget[2] + sz];
    world.doc.camera.pos = [
      camTarget[0] + Math.cos(baseAngle) * camDist,
      camElev,
      camTarget[2] + Math.sin(baseAngle) * camDist,
    ];
    world.doc.camera.orthoSize = camOrthoZoom;

    // 8. World-projected callouts & toast fade
    updateWorldCallouts(dt);
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) elToast.classList.remove("show");
    }
  },
  onRender() {
    if (app.renderer && (world.doc.tick === 0 || world.doc.tick % 10 === 0 || holdLoop)) {
      const m = app.renderer.getStats();
      if (m.drawCalls > 0) {
        elStatsMini.textContent = `${m.drawCalls} draws | ${rubbleSlabs.length} slabs | ${m.vramMB.toFixed(1)} MB VRAM`;
      }
    }
  },
});

// ---------------------------------------------------------------------------
// Interactive Controls & Accessible Toolbar (Modern Web Guidance compliant)
// ---------------------------------------------------------------------------
buildCityDistrict();

// Pre-staged deterministic screenshot modes for Metal WebGL2 visual QA
if (demoMode === "action") {
  sandboxMaxBlade = true;
  bladeLevel = 4;
  exp = 620;
  playerPos[0] = 10.6;
  playerPos[2] = 6.2;
  playerYaw = -2.35;
  camTarget[0] = 9.0;
  camTarget[2] = 6.6;
  camOrthoZoom = 12.6;
  const toSlice = targets.filter((t) => {
    const d = Math.hypot(t.origPos[0] - 11.4, t.origPos[2] - 8.8);
    return d < 5.6;
  });
  for (const t of toSlice) {
    unstackTarget(t, [10.6, 0.7, 6.2], 0.58, 0.82, true);
  }
  app.stepTicks(35);
  spawnSparks([12.1, 0.8, 8.2], 0.5, 0.85, 16);
  showLevelToast("LEVEL UP! SAW Lv3", "Houses, Koban & Buses Sliceable!");
  updateHud();
} else if (demoMode === "recoil") {
  // Stage Lv1 mech grinding into the 5-Story Tan Office Tower -> shows blade recoil, shudder, sparks & NEED Lv4!
  bladeLevel = 1;
  sandboxMaxBlade = false;
  playerPos[0] = -8.2;
  playerPos[2] = -5.6;
  playerYaw = 0.25;
  camTarget[0] = -8.5;
  camTarget[2] = -7.2;
  camOrthoZoom = 10.2;
  app.input.injectAction("up", 1);
  app.stepTicks(16);
  app.input.injectAction("up", 0);
  updateHud();
} else if (demoMode === "closeup") {
  camTarget[0] = 6.0;
  camTarget[2] = 3.5;
  camOrthoZoom = 8.8;
  app.stepTicks(4);
} else if (demoMode === "downwash") {
  chopperEnabled = true;
  chopperAngle = 0.8;
  camTarget[0] = 11.2;
  camTarget[2] = -9.8;
  camOrthoZoom = 11.2;
  app.stepTicks(42);
}

canvas.addEventListener("pointerdown", (e) => {
  if (e.button === 2 || e.shiftKey) {
    pointerOrbitActive = true;
    lastPointerX = e.clientX;
  } else if (e.button === 0) {
    pointerSteerActive = true;
    pointerWorldGoal = screenToGround(e.clientX, e.clientY);
  }
});
window.addEventListener("pointermove", (e) => {
  if (pointerOrbitActive) {
    const dx = e.clientX - lastPointerX;
    lastPointerX = e.clientX;
    camYawOffset += dx * 0.0065;
  } else if (pointerSteerActive) {
    pointerWorldGoal = screenToGround(e.clientX, e.clientY);
  }
});
window.addEventListener("pointerup", () => {
  pointerSteerActive = false;
  pointerOrbitActive = false;
});
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    camOrthoZoom = clamp(camOrthoZoom + e.deltaY * 0.012, 7.5, 25.0);
  },
  { passive: false },
);

const btnMaxBlade = document.getElementById("btnMaxBlade") as HTMLButtonElement;
const btnChopper = document.getElementById("btnChopper") as HTMLButtonElement;
const btnCutaway = document.getElementById("btnCutaway") as HTMLButtonElement;
const btnAudio = document.getElementById("btnAudio") as HTMLButtonElement;
const btnReset = document.getElementById("btnReset") as HTMLButtonElement;

function toggleMaxBlade(): void {
  sandboxMaxBlade = !sandboxMaxBlade;
  btnMaxBlade.setAttribute("aria-pressed", String(sandboxMaxBlade));
  if (sandboxMaxBlade) showLevelToast("SANDBOX MAX BLADE (Lv4)", "Slice 5-Story Towers Immediately!");
  updateHud();
}

function toggleChopper(): void {
  chopperEnabled = !chopperEnabled;
  btnChopper.setAttribute("aria-pressed", String(chopperEnabled));
  elStatusLive.textContent = chopperEnabled ? "Rescue Helicopter Downwash On" : "Rescue Helicopter Downwash Off";
}

function cycleCutaway(): void {
  cutawayFrac = cutawayFrac > 0.9 ? 0.52 : cutawayFrac > 0.4 ? 0.25 : 1.0;
  btnCutaway.setAttribute("aria-pressed", String(cutawayFrac < 0.99));
  btnCutaway.textContent = cutawayFrac < 0.99 ? `Cutaway ${Math.round(cutawayFrac * 100)}%` : "Cutaway";
  elStatusLive.textContent = `Building cutaway ${Math.round(cutawayFrac * 100)} percent`;
}

function toggleAudio(): void {
  audioMuted = !audioMuted;
  btnAudio.setAttribute("aria-pressed", String(!audioMuted));
  btnAudio.textContent = audioMuted ? "Sound Off" : "Sound On";
}

function resetDistrict(): void {
  sandboxMaxBlade = false;
  cutawayFrac = 1.0;
  btnMaxBlade.setAttribute("aria-pressed", "false");
  btnCutaway.setAttribute("aria-pressed", "false");
  btnCutaway.textContent = "Cutaway";
  buildCityDistrict();
  showLevelToast("CITY REBUILT", "Slice props to grow your circular saw!");
}

btnMaxBlade.addEventListener("click", toggleMaxBlade);
btnChopper.addEventListener("click", toggleChopper);
btnCutaway.addEventListener("click", cycleCutaway);
btnAudio.addEventListener("click", toggleAudio);
btnReset.addEventListener("click", resetDistrict);

window.addEventListener("keydown", (e) => {
  if (e.code === "KeyH") toggleChopper();
  else if (e.code === "KeyM") toggleMaxBlade();
  else if (e.code === "KeyC") cycleCutaway();
  else if (e.code === "KeyR") resetDistrict();
  else if (e.code === "KeyQ") camYawOffset -= 0.35;
  else if (e.code === "KeyE") camYawOffset += 0.35;
});

// Accessible roving-tabindex fallback when native HTML `focusgroup` is unsupported
const toolbar = document.querySelector('[role="toolbar"]') as HTMLElement | null;
if (toolbar && !("focusGroup" in HTMLElement.prototype)) {
  const items = Array.from(toolbar.querySelectorAll<HTMLButtonElement>("button"));
  items.forEach((b, i) => {
    b.tabIndex = i === 0 ? 0 : -1;
  });
  toolbar.addEventListener("focusin", (ev) => {
    const target = ev.target as HTMLButtonElement;
    if (items.includes(target)) {
      items.forEach((b) => {
        b.tabIndex = b === target ? 0 : -1;
      });
    }
  });
  toolbar.addEventListener("keydown", (ev) => {
    const idx = items.indexOf(document.activeElement as HTMLButtonElement);
    if (idx < 0) return;
    let next = -1;
    if (ev.key === "ArrowRight") next = (idx + 1) % items.length;
    else if (ev.key === "ArrowLeft") next = (idx - 1 + items.length) % items.length;
    else if (ev.key === "Home") next = 0;
    else if (ev.key === "End") next = items.length - 1;
    if (next >= 0) {
      ev.preventDefault();
      items[next].focus();
    }
  });
}

(window as unknown as Record<string, unknown>).__UNSTACK_CITY__ = {
  getStats: () => {
    const m = app.renderer?.getStats();
    return {
      slicedCount,
      totalSliceable,
      bladeLevel: getEffectiveLevelDef().level,
      activeRubbleSlabs: rubbleSlabs.length,
      drawCalls: m?.drawCalls ?? 0,
      vramMB: m?.vramMB ?? 0,
      gpuAssets: m?.gpuAssets ?? 0,
      entityCount: world.doc.entities.length,
      collisions: {
        chassisCollisionCount,
        bladeBounceCount,
        chainKnockCount,
        rubblePlowCount,
        trafficBrakeCount,
      },
    };
  },
};

app.renderFrame(0);
updateWorldCallouts(0);
if (app.renderer) {
  const m = app.renderer.getStats();
  elStatsMini.textContent = `${m.drawCalls} draws | ${rubbleSlabs.length} slabs | ${m.vramMB.toFixed(1)} MB VRAM`;
}
document.body.classList.add("ready");
if (!holdLoop) {
  app.start();
}
