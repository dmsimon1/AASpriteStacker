/**
 * Sprite Un-Stacking Street - Live Playable Showcase of v0.3 PR 1 + PR 2 Engine Upgrades:
 *  - miniature-daylight look-dev + crisp charcoal outlines + grounded drop shadows
 *  - @aastack/blueprint sliceGrid layered buildings with real interiors
 *  - 1-draw-call unstackEntity() physical voxel-slab explosions (click any building/prop!)
 *  - Playable rescue helicopter Prefab + RigAnimator spinning rotors + vortex ForceField bending trees via GPU aSliceBend
 *  - Volume-preserving squashStretch bouncing mascot + CJK Intl.Segmenter speech bubble + 5x7 pixel HUD
 *  - Hybrid procedural Web Audio synth SFX + Keyboard/Gamepad focus-navigable Pause Modal
 */

import {
  clamp,
  computeCameraViewProj,
  createIsometricCamera,
  createTouchController,
  damp,
  dampAngle,
  mat4Invert,
  mat4TransformPoint,
  quatFromAxisAngle,
  quatFromYawPitchRoll,
  quatIdentity,
  vec3Norm,
  vec3Sub,
  type RenderStyle,
  type Vec3,
} from "@aastack/core";
import {
  createGameApp,
  Ease,
  LAYER_DEBRIS,
  RigAnimator,
  Spring,
  squashStretch,
  unstackEntity,
} from "@aastack/kernel";
import { buildStreetAssets } from "./assets.js";

const stage = document.getElementById("stage") as HTMLDivElement;
const glCanvas = document.getElementById("glCanvas") as HTMLCanvasElement;
const uiCanvas = document.getElementById("uiCanvas") as HTMLCanvasElement;
const stickBase = document.getElementById("stickBase") as HTMLDivElement;
const stickKnob = document.getElementById("stickKnob") as HTMLDivElement;

const btnBlast = document.getElementById("btnBlast") as HTMLButtonElement;
const btnRebuild = document.getElementById("btnRebuild") as HTMLButtonElement;
const btnOrbit = document.getElementById("btnOrbit") as HTMLButtonElement;
const btnAudio = document.getElementById("btnAudio") as HTMLButtonElement;
const btnPause = document.getElementById("btnPause") as HTMLButtonElement;
const btnUnstackAll = document.getElementById("btnUnstackAll") as HTMLButtonElement;
const cutawayRange = document.getElementById("cutawayRange") as HTMLInputElement;
const cutawayVal = document.getElementById("cutawayVal") as HTMLSpanElement;
const styleSel = document.getElementById("styleSel") as HTMLSelectElement;

const tFps = document.getElementById("tFps") as HTMLElement;
const tDc = document.getElementById("tDc") as HTMLElement;
const tEnt = document.getElementById("tEnt") as HTMLElement;
const tVram = document.getElementById("tVram") as HTMLElement;

let camYawDeg = 45;
let targetYawDeg = 45;
let camOrthoSize = 11.4;
let targetOrthoSize = 11.4;
let cutawayFrac = 1.0;
let hoveredId: string | null = null;
let sfxEnabled = true;

const touchCtrl = createTouchController({
  steerZone: stage,
  stickBase,
  stickKnob,
  maxRadius: 44,
});

const app = createGameApp({
  seed: 2026,
  canvas: glCanvas,
  uiCanvas,
  container: stage,
  locale: "ja",
  input: {
    target: glCanvas,
    touchState: touchCtrl.state,
  },
  world: {
    style: "miniature-daylight",
    aaMode: "voxel-dda",
    samples: 4,
    camera: createIsometricCamera({ preset: "dimetric-2to1", target: [0, 1.8, 0], orthoSize: camOrthoSize }),
    lighting: {
      sunAzimuthDeg: 38,
      sunElevationDeg: 52,
      timeOfDay: 0.0,
      fogDensity: 0.0,
      shadeStyle: "toon-aa",
      outlineWidth: 1.0,
      selfShadow: true,
    },
    terrain: { enabled: false },
  },
  renderer: {
    background: "studio",
    quality: "ultra",
    instanceBatching: "aggressive",
    adaptiveDpr: true,
    preserveDrawingBuffer: true,
  },
  physics: {
    groundY: 0,
    gravity: [0, -24, 0],
  },
});

const assets = buildStreetAssets();
for (const asset of Object.values(assets)) {
  app.world.registerAsset(asset);
}

// Articulated Rescue Helicopter Prefab with spinning main & tail rotors
app.prefabs.register({
  id: "rescue-heli",
  assetId: assets.heliHull.id,
  castShadow: true,
  tag: "player",
  children: [
    { suffix: "main", assetId: assets.heliMainRotor.id, parentSocket: "mainRotor", castShadow: false },
    { suffix: "tail", assetId: assets.heliTailRotor.id, parentSocket: "tailRotor", castShadow: false },
  ],
});

const rig = new RigAnimator();
rig.registerClip({
  id: "spin",
  duration: 0.16,
  tracks: {
    heli_main: [
      { time: 0.0, rot: quatFromAxisAngle([0, 1, 0], 0) },
      { time: 0.08, rot: quatFromAxisAngle([0, 1, 0], Math.PI) },
      { time: 0.16, rot: quatFromAxisAngle([0, 1, 0], Math.PI * 2) },
    ],
    heli_tail: [
      { time: 0.0, rot: quatFromAxisAngle([1, 0, 0], 0) },
      { time: 0.08, rot: quatFromAxisAngle([1, 0, 0], Math.PI) },
      { time: 0.16, rot: quatFromAxisAngle([1, 0, 0], Math.PI * 2) },
    ],
  },
});
rig.play("spin");

// Track destructible props & active unstacked slab cleanup handles
interface StreetPropDef {
  id: string;
  assetId: string;
  pos: Vec3;
  yawDeg: number;
  scale: number;
  slices: number;
  label: string;
}

const STREET_PROPS: StreetPropDef[] = [
  { id: "ramen_1", assetId: assets.ramenShop.id, pos: [-4.6, 0, -4.4], yawDeg: 0, scale: 1.05, slices: 10, label: "RAMEN SHOP" },
  { id: "konbini_1", assetId: assets.konbini.id, pos: [-4.6, 0, 4.4], yawDeg: -90, scale: 0.96, slices: 12, label: "KONBINI" },
  { id: "torii_1", assetId: assets.torii.id, pos: [6.4, 0, -4.6], yawDeg: 0, scale: 1.0, slices: 8, label: "TORII GATE" },
  { id: "vending_1", assetId: assets.vending.id, pos: [-1.4, 0, -2.5], yawDeg: -90, scale: 1.05, slices: 7, label: "VENDING" },
  { id: "postbox_1", assetId: assets.postbox.id, pos: [-1.4, 0, 2.3], yawDeg: -90, scale: 1.05, slices: 6, label: "POSTBOX" },
  { id: "kei_van", assetId: assets.keiVan.id, pos: [2.4, 0, 6.5], yawDeg: 0, scale: 1.0, slices: 8, label: "KEI VAN" },
];

const TREE_SPOTS: Array<{ id: string; sakura?: boolean; pos: Vec3; scale: number; tint?: [number, number, number, number] }> = [
  { id: "tree_1", pos: [-8.2, 0, -7.2], scale: 1.0 },
  { id: "tree_2", sakura: true, pos: [-8.4, 0, -1.6], scale: 1.02 },
  { id: "tree_3", pos: [-8.0, 0, 7.2], scale: 0.96, tint: [232, 248, 186, 0] },
  { id: "tree_4", sakura: true, pos: [6.2, 0, -7.8], scale: 1.05 },
  { id: "tree_5", pos: [8.4, 0, -2.0], scale: 0.98 },
  { id: "tree_6", pos: [7.6, 0, 3.6], scale: 1.0, tint: [255, 194, 118, 0] },
  { id: "tree_7", sakura: true, pos: [7.2, 0, 7.6], scale: 0.95 },
  { id: "tree_8", pos: [-1.8, 0, -8.2], scale: 0.94 },
  { id: "tree_9", pos: [-1.6, 0, 8.2], scale: 0.96, tint: [215, 246, 196, 0] },
];

const activeUnstacks: Array<{ cleanup(): void }> = [];
const intactIds = new Set<string>();
const camShake = new Spring(0, 32, 0.42);
const mascotBounce = new Spring(0, 14, 0.35);

// Helicopter flight state (starts over the right intersection bending nearby pine & sakura trees!)
const heliState = {
  pos: [4.6, 5.2, 1.8] as Vec3,
  vel: [0, 0, 0] as Vec3,
  yaw: 0.65,
  pitch: 0,
  roll: 0,
};

let vanZ = 6.5;
let vanDir = -1;

function populateStreet(): void {
  for (const u of activeUnstacks) u.cleanup();
  activeUnstacks.length = 0;
  intactIds.clear();
  hoveredId = null;

  // Keep player helicopter & trees, rebuild road + buildings cleanly
  app.world.doc.entities = [];

  app.world.applyPatch([
    {
      op: "spawn",
      entity: {
        id: "ground_tile",
        assetId: assets.roadTile.id,
        pos: [0, 0, 0],
        rot: quatIdentity(),
        scale: 1,
        outline: false,
        castShadow: false,
        tag: "ground",
      },
    },
    {
      op: "spawn",
      entity: {
        id: "mascot",
        assetId: assets.mascot.id,
        pos: [-2.0, 0, -5.2],
        rot: quatFromAxisAngle([0, 1, 0], 0.35),
        scale: 1,
        castShadow: true,
        tag: "mascot",
      },
    },
  ], false);

  for (const t of TREE_SPOTS) {
    app.world.applyPatch([
      {
        op: "spawn",
        entity: {
          id: t.id,
          assetId: t.sakura ? assets.sakuraTree.id : assets.pineTree.id,
          pos: [...t.pos],
          rot: quatFromAxisAngle([0, 1, 0], (t.pos[0] + t.pos[2]) * 0.7),
          scale: t.scale,
          tint: t.tint ? [...t.tint] : undefined,
          castShadow: true,
          tag: "tree",
        },
      },
    ], false);
  }

  for (const p of STREET_PROPS) {
    intactIds.add(p.id);
    app.world.applyPatch([
      {
        op: "spawn",
        entity: {
          id: p.id,
          assetId: p.assetId,
          pos: [...p.pos],
          rot: quatFromAxisAngle([0, 1, 0], (p.yawDeg * Math.PI) / 180),
          scale: 0.01,
          sliceClip: cutawayFrac < 0.999 ? [0, cutawayFrac] : undefined,
          castShadow: true,
          tag: "destructible",
        },
      },
    ], false);
    // Playful elastic pop-in animation using TweenManager ("sim" group)!
    app.tweens.to({
      group: "sim",
      duration: 0.42,
      ease: Ease.backOut,
      onUpdate: (t) => {
        const ent = app.world.getEntity(p.id);
        if (ent && intactIds.has(p.id)) {
          ent.scale = Math.max(0.05, p.scale * t);
        }
      },
    });
  }

  vanZ = 6.5;
  vanDir = -1;

  app.prefabs.spawn("rescue-heli", app.world, {
    id: "heli",
    pos: [...heliState.pos],
    rot: quatFromYawPitchRoll(heliState.yaw, heliState.pitch, heliState.roll),
  });
}

// Rotor downwash vortex ForceField coupled to the helicopter!
const downwashFieldId = "heli-downwash";
app.physics.addForceField({
  id: downwashFieldId,
  kind: "vortex",
  pos: [heliState.pos[0], 2.2, heliState.pos[2]],
  radius: 9.8,
  strength: 58,
  lift: 2.2,
  bendTag: "tree",
  maxBend: 6.4,
  mask: LAYER_DEBRIS,
});

function triggerUnstack(targetId: string): boolean {
  if (!intactIds.has(targetId)) return false;
  const ent = app.world.getEntity(targetId);
  const def = STREET_PROPS.find((p) => p.id === targetId);
  if (!ent || !def) return false;

  intactIds.delete(targetId);
  const res = unstackEntity(app.world, app.physics, targetId, {
    slices: def.slices,
    burstSpeed: 6.4,
    liftSpeed: 9.2,
    spinSpeed: 5.4,
    lifetime: 5.5,
    rng: app.rng.sim,
  });
  activeUnstacks.push(res);

  camShake.impulse(4.8);
  mascotBounce.impulse(-5.5);
  app.ui.addFloatingText([ent.pos[0], ent.pos[1] + 3.2, ent.pos[2]], `-UNSTACK ${def.label}!`, {
    color: "#ff5a4f",
    scale: 2,
    duration: 1.25,
    riseSpeed: 2.8,
  });
  if (sfxEnabled) {
    app.audio.playSynth("unstack", { pos: ent.pos, pitchJitter: 0.12 });
    app.audio.playSynth("hit", { pos: ent.pos, volume: 0.55, pitchJitter: 0.14 });
  }
  return true;
}

function blastNearestBuilding(): void {
  let bestId: string | null = null;
  let bestD = Infinity;
  for (const id of intactIds) {
    const e = app.world.getEntity(id);
    if (!e) continue;
    const d = Math.hypot(e.pos[0] - heliState.pos[0], e.pos[2] - heliState.pos[2]);
    if (d < bestD) {
      bestD = d;
      bestId = id;
    }
  }
  if (bestId) {
    triggerUnstack(bestId);
  } else {
    populateStreet();
    if (sfxEnabled) app.audio.playSynth("powerup");
  }
}

function openPauseMenu(): void {
  if (app.ui.getActiveMenu()) {
    app.ui.popMenu();
    return;
  }
  app.ui.pushMenu({
    id: "pause",
    title: "PAUSED",
    items: [
      { kind: "button", id: "resume", label: "Resume", onSelect: () => app.ui.popMenu() },
      {
        kind: "slider",
        id: "sfx",
        label: "SFX Volume",
        value: Math.round(app.audio.getBusVolume("sfx") * 100),
        min: 0,
        max: 100,
        step: 10,
        onChange: (v) => app.audio.setBusVolume("sfx", v / 100),
      },
      {
        kind: "slider",
        id: "cut",
        label: "Cutaway %",
        value: Math.round(cutawayFrac * 100),
        min: 20,
        max: 100,
        step: 10,
        onChange: (v) => setCutaway(v / 100),
      },
      {
        kind: "button",
        id: "rebuild",
        label: "Rebuild Street",
        onSelect: () => {
          populateStreet();
          app.ui.popMenu();
        },
      },
    ],
  });
}

function setCutaway(frac: number): void {
  cutawayFrac = clamp(frac, 0.15, 1.0);
  cutawayRange.value = String(Math.round(cutawayFrac * 100));
  cutawayVal.textContent = `${Math.round(cutawayFrac * 100)}%`;
  for (const id of intactIds) {
    const ent = app.world.getEntity(id);
    if (!ent) continue;
    if (cutawayFrac >= 0.995) delete ent.sliceClip;
    else ent.sliceClip = [0, cutawayFrac];
  }
}

function pickDestructibleAtClient(clientX: number, clientY: number): string | null {
  const vpState = app.viewport?.getState();
  if (!vpState) return null;
  const g = app.viewport!.clientToGame(clientX, clientY);
  if (!g.inBounds) return null;
  const vpMat = computeCameraViewProj(app.world.doc.camera, vpState.aspect);
  const invVp = mat4Invert(vpMat);
  const ndcX = (g.x / Math.max(vpState.logicalWidth, 1)) * 2 - 1;
  const ndcY = 1 - (g.y / Math.max(vpState.logicalHeight, 1)) * 2;
  const nearP = mat4TransformPoint(invVp, [ndcX, ndcY, -1]);
  const farP = mat4TransformPoint(invVp, [ndcX, ndcY, 1]);
  const dir = vec3Norm(vec3Sub(farP, nearP));
  const hit = app.world.raycastEntities(nearP, dir, 240, { tag: "destructible" });
  return hit ? hit.entityId : null;
}

// Mouse hover highlight + click-to-unstack + scroll zoom + Q/E/R shortcuts
glCanvas.addEventListener("pointermove", (e) => {
  if (e.pointerType !== "mouse") return;
  const picked = pickDestructibleAtClient(e.clientX, e.clientY);
  if (picked !== hoveredId) {
    if (hoveredId) {
      const prev = app.world.getEntity(hoveredId);
      if (prev) delete prev.tint;
    }
    hoveredId = picked;
    if (hoveredId) {
      const next = app.world.getEntity(hoveredId);
      if (next) next.tint = [255, 255, 255, 0.24];
      glCanvas.style.cursor = "pointer";
    } else {
      glCanvas.style.cursor = "crosshair";
    }
  }
});

glCanvas.addEventListener("pointerdown", (e) => {
  void app.audio.unlock();
  if (e.pointerType === "mouse" && e.button !== 0) return;
  if (app.ui.getActiveMenu()) return;
  const picked = pickDestructibleAtClient(e.clientX, e.clientY);
  if (picked) {
    triggerUnstack(picked);
  }
});

glCanvas.addEventListener("wheel", (e) => {
  targetOrthoSize = clamp(targetOrthoSize + e.deltaY * 0.008, 6.2, 17.5);
}, { passive: true });

window.addEventListener("keydown", (e) => {
  if (e.code === "KeyQ") targetYawDeg -= 90;
  else if (e.code === "KeyE") targetYawDeg += 90;
  else if (e.code === "KeyR") {
    populateStreet();
    if (sfxEnabled) app.audio.playSynth("coin");
  } else if (e.code === "BracketLeft") setCutaway(cutawayFrac - 0.1);
  else if (e.code === "BracketRight") setCutaway(cutawayFrac + 0.1);
});

// UI panel buttons
btnBlast.addEventListener("click", () => { void app.audio.unlock(); blastNearestBuilding(); });
btnRebuild.addEventListener("click", () => {
  void app.audio.unlock();
  populateStreet();
  if (sfxEnabled) app.audio.playSynth("coin");
});
btnOrbit.addEventListener("click", () => { targetYawDeg += 90; });
btnAudio.addEventListener("click", () => {
  void app.audio.unlock();
  sfxEnabled = !sfxEnabled;
  app.audio.muteBus("master", !sfxEnabled);
  btnAudio.textContent = sfxEnabled ? "SFX: ON" : "SFX: OFF";
  btnAudio.classList.toggle("active", sfxEnabled);
});
btnPause.addEventListener("click", () => openPauseMenu());
btnUnstackAll.addEventListener("click", () => {
  void app.audio.unlock();
  for (const id of Array.from(intactIds)) triggerUnstack(id);
});
cutawayRange.addEventListener("input", () => setCutaway(Number(cutawayRange.value) / 100));
styleSel.addEventListener("change", () => {
  app.world.doc.style = styleSel.value as RenderStyle;
});

// Main Gameplay Plugin driving helicopter flight, kei van traffic, mascot squash-bounce, camera & CJK HUD!
let hudTimer = 0;
app.use({
  id: "miniature-street-gameplay",
  onBeforeStep() {
    if (app.input.justPressed("pause")) {
      openPauseMenu();
    }
  },
  onAfterStep(dt) {
    // 1. Helicopter movement aligned with current isometric camera yaw!
    const [ix, iy] = app.input.vector2();
    const boost = app.input.pressed("dash") ? 1.55 : 1.0;
    const yawRad = (camYawDeg * Math.PI) / 180;
    const rightX = Math.cos(yawRad);
    const rightZ = -Math.sin(yawRad);
    const fwdX = -Math.sin(yawRad);
    const fwdZ = -Math.cos(yawRad);
    const moveX = (rightX * ix - fwdX * iy) * 11.5 * boost;
    const moveZ = (rightZ * ix - fwdZ * iy) * 11.5 * boost;

    heliState.vel[0] = damp(heliState.vel[0], moveX, 6.5, dt);
    heliState.vel[2] = damp(heliState.vel[2], moveZ, 6.5, dt);
    heliState.pos[0] = clamp(heliState.pos[0] + heliState.vel[0] * dt, -9.5, 9.5);
    heliState.pos[2] = clamp(heliState.pos[2] + heliState.vel[2] * dt, -9.5, 9.5);
    heliState.pos[1] = 5.0 + Math.sin(app.loop.time * 3.1) * 0.24;

    const speed = Math.hypot(heliState.vel[0], heliState.vel[2]);
    if (speed > 0.35) {
      // Forward nose faces -Z in local space -> atan2(-vx, -vz)
      const desiredYaw = Math.atan2(-heliState.vel[0], -heliState.vel[2]);
      heliState.yaw = dampAngle(heliState.yaw, desiredYaw, 7.5, dt);
    }
    heliState.pitch = damp(heliState.pitch, -clamp(speed * 0.025, 0, 0.26), 8, dt);
    heliState.roll = damp(heliState.roll, clamp(ix * 0.22, -0.25, 0.25), 8, dt);

    const heliEnt = app.world.getEntity("heli");
    if (heliEnt) {
      heliEnt.pos = [...heliState.pos];
      heliEnt.rot = quatFromYawPitchRoll(heliState.yaw, heliState.pitch, heliState.roll);
    }

    // Update vortex rotor downwash ForceField directly beneath helicopter
    const field = app.physics.getForceField(downwashFieldId);
    if (field) {
      field.pos = [heliState.pos[0], 2.0, heliState.pos[2]];
      field.strength = 54 + speed * 2.5;
    }
    app.audio.setListener(heliState.pos, [0, 0, -1]);

    // Space / jump blasts nearest building!
    if (app.input.justPressed("jump")) {
      blastNearestBuilding();
    }

    // 2. Spin helicopter rotors via RigAnimator
    rig.step(app.world, dt);

    // 3. Autonomous Kei Van cruising up & down the street (if still intact!)
    if (intactIds.has("kei_van")) {
      vanZ += vanDir * 3.2 * dt;
      if (vanZ < -7.5) vanDir = 1;
      else if (vanZ > 7.5) vanDir = -1;
      const vanEnt = app.world.getEntity("kei_van");
      if (vanEnt) {
        vanEnt.pos = [2.4, 0, vanZ];
        vanEnt.rot = quatFromAxisAngle([0, 1, 0], vanDir < 0 ? 0 : Math.PI);
      }
    }

    // 4. Bouncing mascot with volume-preserving squashStretch()
    const hopPhase = (app.loop.time * 2.4) % 1;
    const hopY = Math.sin(hopPhase * Math.PI) * 0.72;
    if (hopPhase < dt * 2.6) mascotBounce.impulse(-3.2);
    const sqVal = mascotBounce.step(dt);
    const mascotEnt = app.world.getEntity("mascot");
    if (mascotEnt) {
      mascotEnt.pos = [-2.0, hopY, -5.2];
      mascotEnt.scale = squashStretch(clamp(sqVal * 0.14 + (hopY > 0.35 ? 0.18 : -0.14), -0.38, 0.35), "y");
    }

    // 5. Smooth camera orbit, zoom & impact shake
    camYawDeg = damp(camYawDeg, targetYawDeg, 7.5, dt);
    camOrthoSize = damp(camOrthoSize, targetOrthoSize, 8.0, dt);
    const shake = camShake.step(dt) * 0.14;
    const shakeX = Math.sin(app.loop.time * 55) * shake;
    const shakeZ = Math.cos(app.loop.time * 47) * shake;
    app.world.doc.camera = createIsometricCamera({
      preset: "dimetric-2to1",
      target: [shakeX, 1.8, shakeZ],
      yawDeg: camYawDeg,
      orthoSize: camOrthoSize,
    });

    // Update compact DOM telemetry 6x/sec
    hudTimer += dt;
    if (hudTimer >= 0.16 && app.renderer) {
      hudTimer = 0;
      const st = app.renderer.getStats();
      tFps.textContent = String(st.fps);
      tDc.textContent = String(st.drawCalls);
      tEnt.textContent = `${st.visibleEntities}`;
      tVram.textContent = `${st.vramMB.toFixed(1)}MB`;
    }
  },
  onRender() {
    const vpState = app.viewport?.getState();
    if (!vpState) return;
    const vpMat = computeCameraViewProj(app.world.doc.camera, vpState.aspect);

    // Crisp CJK speech bubble above Ramen Shop (when intact!)
    if (intactIds.has("ramen_1")) {
      app.ui.drawSpeechBubble([-4.6, 4.7, -4.4], vpMat, "いらっしゃいませ！ラーメンどうぞ", {
        maxWidth: 152,
        fontSize: 13,
      });
    }

    // Rotor-downwash power bar over helicopter
    app.ui.drawWorldBar([heliState.pos[0], heliState.pos[1] + 2.3, heliState.pos[2]], vpMat, 1.0, {
      width: 48,
      height: 6,
      fillColor: "#e04f3e",
    });

    // Off-screen edge marker if helicopter ever nears edge or for intact count
    app.ui.drawText(`INTACT ${intactIds.size}/${STREET_PROPS.length}`, vpState.logicalWidth * 0.5, 14, {
      align: "center",
      scale: 2,
      color: "#faf7f0",
      outlineColor: "#1a1d24",
    });
  },
});

populateStreet();
app.start();

// Expose debug handle for automated WebGL2 smoke tests & inspection
(window as unknown as Record<string, unknown>).__AA_STREET__ = {
  app,
  triggerUnstack,
  populateStreet,
  setCutaway,
  openPauseMenu,
  intactCount: () => intactIds.size,
};
document.body.classList.add("ready");
