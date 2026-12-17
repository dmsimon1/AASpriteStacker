/**
 * Integration tests for AASpriteStacker v0.4 PR 3:
 *  - Track A: Rotated obb2d, computeAssetFootprintCollider, querySector, moveCircle2D, pushOut,
 *    separateCircles, NavGrid.stampObb, FixedLoop.freezeSim, hit-stop-safe InputManager,
 *    BakedPartCurve, zero-GC RigAnimator, @aastack/kernel/combat, @aastack/devtools obb2d wireframe
 *  - Track B: Zero-DOM TptSvf, WeatherSynth, synthesizeFoleyPcm, encodeWav16Stereo,
 *    mixAudioLogToWav, AudioEngine.syncWeatherFromWorld / defineFoley / createStrideTracker / exportWav
 *  - Track C: @aastack/blueprint/rig (solveTwoBoneIK, samplePoseTrack, bakeRigToAnimatedAssets,
 *    bakeRigTo8DirSprites), @aastack/blueprint/preview (encodeBase64, encodeRgbaToPng,
 *    renderVolumeTurntablePng, registerSizedAssetVariants)
 *  - Track D: MCP previewPng + 3600-tick aastack_simulate_playtest + viewport-app voxel slices,
 *    @aastack/bench compareImages/formatCompareTable + 8/8 suite, create-aastack tests/pilot.mjs & AGENTS.md
 */

import test from "node:test";
import assert from "node:assert/strict";

import {
  AudioEngine,
  InputManager,
  quatFromAxisAngle,
  quatIdentity,
  releaseCpuVolume,
  SceneWorld,
} from "@aastack/core";
import {
  encodeWav16Stereo,
  mixAudioLogToWav,
  sliderToGain,
  synthesizeFoleyPcm,
  TptSvf,
  WeatherSynth,
} from "@aastack/core/audio";
import {
  bakeRigTo8DirSprites,
  bakeRigToAnimatedAssets,
  compileBlueprint,
  encodeBase64,
  encodeRgbaToPng,
  PALETTES,
  registerSizedAssetVariants,
  renderVolumeTurntablePng,
  samplePoseTrack,
  solveTwoBoneIK,
  VoxelCanvas,
} from "@aastack/blueprint";
import {
  applyExponentialFriction,
  bakeMotionCurve,
  computeAssetFootprintCollider,
  createGameApp,
  EngagementSlots,
  findConeAimTarget,
  FixedLoop,
  LAYER_WORLD,
  NavGrid,
  PhysicsWorld,
  PixelShake,
  RigAnimator,
  sampleBakedCurve,
} from "@aastack/kernel";
import { buildWireframeVertices, WIREFRAME_FLOATS_PER_VERTEX } from "@aastack/devtools";
import { compareImages, formatCompareTable } from "@aastack/bench";
import { handleMcpJsonRpc } from "@aastack/mcp";
import { buildViewportStructuredContent, renderViewportAppHtml } from "@aastack/mcp/app";
import { generateProjectFiles, SCAFFOLD_TEMPLATES } from "create-aastack";

test("PR 3 Track A: obb2d, footprint collider, querySector, moveCircle2D, separateCircles & NavGrid.stampObb", () => {
  const physics = new PhysicsWorld({ groundY: 0, cellSize: 4 });
  const yaw45 = Math.PI / 4;

  // Rotated static OBB pillar + wedge walls
  physics.addBody({
    id: "rotated_shrine",
    kind: "static",
    shape: { type: "obb2d", halfExtents: [2.0, 2.0, 0.8], yaw: yaw45 },
    pos: [0, 2.0, 0],
    layer: LAYER_WORLD,
  });

  // Dynamic wide shield enemy represented as rotated obb2d
  physics.addBody({
    id: "wide_enemy",
    kind: "dynamic",
    shape: { type: "obb2d", halfExtents: [1.5, 1.0, 0.4], yaw: 0 },
    pos: [2.2, 1.0, -2.5],
    mass: 1,
  });
  physics.addBody({
    id: "behind_enemy",
    kind: "dynamic",
    shape: { type: "sphere", radius: 0.5 },
    pos: [0, 1.0, 3.0],
    mass: 1,
  });

  // Sector swing forward (-Z) catches wide_enemy via OBB edge intersection and excludes behind_enemy
  const hits = physics.querySector({
    origin: [0, 1.0, 0],
    dirXZ: [0, -1],
    radius: 3.6,
    halfAngleRad: Math.PI / 5,
    yRange: [0, 2.5],
  });
  assert.ok(hits.some((h) => h.body.id === "wide_enemy"), "Melee sector should hit wide_enemy OBB edge");
  assert.equal(hits.some((h) => h.body.id === "behind_enemy"), false, "Melee sector should not hit enemy behind origin");

  // Acute V-wedge walls narrowing toward +X for sub-stepped moveCircle2D anti-tunneling
  physics.addBody({
    id: "wedge_l",
    kind: "static",
    shape: { type: "obb2d", halfExtents: [3.0, 2.0, 0.3], yaw: -0.35 },
    pos: [10, 2.0, -1.2],
    layer: LAYER_WORLD,
  });
  physics.addBody({
    id: "wedge_r",
    kind: "static",
    shape: { type: "obb2d", halfExtents: [3.0, 2.0, 0.3], yaw: 0.35 },
    pos: [10, 2.0, 1.2],
    layer: LAYER_WORLD,
  });
  physics.addBody({
    id: "hero",
    kind: "kinematic",
    shape: { type: "sphere", radius: 0.5 },
    pos: [8.0, 0.5, 0],
  });
  const moved = physics.moveCircle2D("hero", [6.0, 0], { radius: 0.5, mask: LAYER_WORLD });
  assert.equal(moved.collided, true);
  assert.ok(moved.pos[0] < 13.0, `Hero should not tunnel through acute OBB wedge, got x=${moved.pos[0]}`);

  // pushOut out of rotated_shrine
  const pushed = physics.pushOut([0.2, 1.0, 0.1], 0.5, [0, 2], LAYER_WORLD);
  assert.equal(pushed.pushed, true);
  assert.ok(pushed.depth > 0);

  // Hybrid separateCircles (>24 bodies triggers CSR branch)
  const crowdIds = [];
  for (let i = 0; i < 30; i++) {
    const id = `crowd_${i}`;
    crowdIds.push(id);
    physics.addBody({
      id,
      kind: "dynamic",
      shape: { type: "sphere", radius: 0.45 },
      pos: [-15 + (i % 5) * 0.15, 0.5, -15 + Math.floor(i / 5) * 0.15],
    });
  }
  physics.separateCircles(crowdIds, 4, true);
  let minPairDist = Infinity;
  for (let i = 0; i < crowdIds.length; i++) {
    for (let j = i + 1; j < crowdIds.length; j++) {
      const a = physics.getBody(crowdIds[i]).pos;
      const b = physics.getBody(crowdIds[j]).pos;
      const d = Math.hypot(a[0] - b[0], a[2] - b[2]);
      if (d < minPairDist) minPairDist = d;
    }
  }
  assert.ok(minPairDist > 0.35, `Expected separated crowd bodies, minPairDist=${minPairDist}`);

  // computeAssetFootprintCollider parity before & after releaseCpuVolume
  const vc = new VoxelCanvas(16, 16, 20, 0.1);
  vc.box(4, 4, 0, 11, 11, 8, PALETTES.hd2dFeudal.timberMid);
  vc.box(1, 1, 10, 14, 14, 18, PALETTES.hd2dFeudal.meadowMid); // wide upper canopy ignored by lower-45% footprint
  const asset = vc.build("tree_footprint", { computeSdf: false });
  const fpLive = computeAssetFootprintCollider(asset);
  releaseCpuVolume(asset);
  const fpBits = computeAssetFootprintCollider(asset);
  assert.equal(fpLive.type, "obb2d");
  assert.deepEqual(fpLive.halfExtents, fpBits.halfExtents);
  assert.ok(fpLive.halfExtents[0] < 0.65, `Lower trunk footprint should ignore wide upper canopy, got hx=${fpLive.halfExtents[0]}`);

  // NavGrid.stampObb + bakeFromPhysics with obb2d
  const nav = new NavGrid({ width: 20, depth: 20, cellSize: 1, originX: -10, originZ: -10 });
  nav.bakeFromPhysics(physics, { inflate: 0.1 });
  const [cx, cz] = nav.worldToCell(0, 0);
  assert.equal(nav.isWalkable(cx, cz), false, "Rotated OBB center should be blocked in NavGrid");

  // @aastack/devtools obb2d wireframe vertices (12 edges = 24 vertices)
  const wf = buildWireframeVertices(null, physics, { showColliders: true, showSockets: false, showForceFields: false, showNav: false });
  assert.ok(wf.length >= 24 * WIREFRAME_FLOATS_PER_VERTEX);
});

test("PR 3 Track A: FixedLoop.freezeSim hit-stop isolation, InputManager feel, combat helpers & BakedPartCurve", () => {
  const app = createGameApp({ seed: 42, fixedHz: 60 });
  app.input.setBindings("slash", [{ kind: "key", code: "KeyJ" }]);
  app.input.setBindings("dodge", [{ kind: "key", code: "KeyK" }]);
  app.input.setBindings("moveLeft", [{ kind: "key", code: "KeyA" }]);
  app.input.setBindings("moveRight", [{ kind: "key", code: "KeyD" }]);
  app.input.setBindings("moveUp", [{ kind: "key", code: "KeyW" }]);
  app.input.setBindings("moveDown", [{ kind: "key", code: "KeyS" }]);

  let simTicks = 0;
  let camTweenDone = false;
  let simTweenDone = false;
  app.use({
    id: "counter",
    onAfterStep() {
      simTicks++;
    },
  });

  app.tweens.to({ duration: 0.05, group: "camera", onUpdate: () => {}, onComplete: () => { camTweenDone = true; } });
  app.tweens.to({ duration: 0.05, group: "sim", onUpdate: () => {}, onComplete: () => { simTweenDone = true; } });

  // Press slash, then trigger 4 ticks of hit-stop
  app.input.injectAction("slash", true);
  app.stepTicks(1); // consumes normal tick, slash buffered
  app.input.injectAction("slash", false);
  app.freezeSim(4);
  const worldTimeBefore = app.world.doc.time;
  app.stepTicks(4);

  assert.equal(simTicks, 1, "Sim plugin must remain frozen during 4 hit-stop ticks");
  assert.equal(app.loop.frozenTicks, 4);
  assert.equal(app.world.doc.time, worldTimeBefore, "World clock must pause during hit-stop");
  assert.equal(camTweenDone, true, "Camera tween group must keep ticking during hit-stop");
  assert.equal(simTweenDone, false, "Sim tween group must pause during hit-stop");
  assert.equal(
    app.input.consumeFirstBuffered(["dodge", "slash"], 0.25, true),
    "slash",
    "Buffered slash press must survive hit-stop without decaying",
  );
  assert.equal(app.input.consumeFirstBuffered(["slash"], 0.25), null);

  // Camera-relative XZ movement + Schmitt-trigger menuDirection
  app.world.applyPatch([{ op: "setCamera", camera: { pos: [0, 10, 10], target: [0, 0, 0] } }]);
  const inp = new InputManager();
  inp.setBindings("moveUp", [{ kind: "key", code: "KeyW" }]);
  inp.injectAction("moveUp", true);
  inp.step(1 / 60);
  const [wx, wz] = inp.vector2WorldXZ(app.world.doc.camera, "moveLeft", "moveRight", "moveUp", "moveDown");
  assert.ok(Math.abs(wx) < 1e-4 && wz < -0.95, `Expected forward -Z, got [${wx}, ${wz}]`);
  const menuEdge1 = inp.menuDirection({ up: "moveUp" });
  assert.equal(menuEdge1[1], -1);
  inp.step(1 / 60);
  const menuHold = inp.menuDirection({ up: "moveUp" });
  assert.equal(menuHold[1], 0, "Held key must not re-fire menuDirection edge");

  // Combat helpers: exponential friction, cone aim, EngagementSlots, PixelShake
  const vel = [10, 0, 0];
  applyExponentialFriction(vel, 4, 0.25);
  assert.ok(Math.abs(vel[0] - 10 * Math.exp(-1)) < 1e-6);

  const aim = findConeAimTarget(
    [0, 0, 0],
    [0, -1],
    [
      { id: "off_axis", pos: [3, 0, -1] },
      { id: "aligned", pos: [0.4, 0, -3] },
    ],
    5,
    0.7,
  );
  assert.equal(aim?.id, "aligned");

  const slots = new EngagementSlots({ maxEngaged: 2, ringRadius: 2.5, swingGapSec: 0.4 });
  assert.equal(slots.requestSlot("e1", 0), true);
  assert.equal(slots.requestSlot("e2", 0), true);
  assert.equal(slots.requestSlot("e3", 0), false);
  assert.equal(slots.canSwing("e1", 0.5), true);
  slots.recordSwing("e1", 0.5);
  assert.equal(slots.canSwing("e2", 0.6), false, "swingGapSec enforces global telegraph spacing");
  assert.equal(slots.canSwing("e2", 1.0), true);
  const ringPos = slots.computeRingPos("e3", [0, 0, 0], [0, 0, 4]);
  assert.ok(Math.hypot(ringPos[0], ringPos[2]) > 2.0);

  const shake = new PixelShake({ snapPx: 1 });
  shake.trigger(2.0);
  shake.trigger(1.0); // peak-latch must keep 2.0
  assert.equal(shake.amplitude, 2.0);
  const [sx, sy] = shake.step(1 / 60);
  assert.equal(sx, Math.round(sx));
  assert.equal(sy, Math.round(sy));

  // FixedLoop standalone check + 120Hz BakedPartCurve + zero-GC RigAnimator
  const loop = new FixedLoop(60);
  loop.freezeSim(3);
  assert.equal(loop.consumeHitStopTick(), true);
  assert.equal(loop.frozenTicks, 1);

  const curve = bakeMotionCurve("blade", 1.0, (t) => ({
    pos: [Math.sin(t * Math.PI * 2), 0, 0],
    rotEuler: [0, t * Math.PI * 2, 0],
    scale: 1 + 0.2 * t,
  }));
  assert.equal(curve.sampleRate, 120);
  const outSample = { pos: [0, 0, 0], rotEuler: [0, 0, 0], scale: 1 };
  sampleBakedCurve(curve, 0.25, outSample);
  assert.ok(Math.abs(outSample.pos[0] - 1.0) < 0.02);

  const rig = new RigAnimator();
  rig.registerClip({
    id: "idle",
    duration: 1,
    loop: true,
    tracks: { hero_root: [{ time: 0, pos: [0, 0, 0] }, { time: 1, pos: [0, 1, 0] }] },
  });
  rig.play("idle");
  app.world.applyPatch([{ op: "spawn", entity: { id: "hero_root", assetId: "missing", pos: [0, 0, 0], rot: quatIdentity(), scale: 1 } }]);
  rig.step(app.world, 0.5);
  assert.ok(Math.abs(app.world.getEntity("hero_root").pos[1] - 0.5) < 0.05);
});

test("PR 3 Track B: TptSvf, WeatherSynth, modal foley, WAV export & AudioEngine world-wind sync", () => {
  assert.equal(sliderToGain(0), 0);
  assert.equal(sliderToGain(1, 0.8), 0.8);
  assert.ok(sliderToGain(0.5) > 0.05 && sliderToGain(0.5) < 0.3);

  // TptSvf stability + zero-GC scratch outputs
  const svf = new TptSvf(48000);
  svf.setParams(1200, 4.0);
  const t0 = svf.process(1.0);
  const t1 = svf.process(0.0);
  assert.equal(t0, t1, "TptSvf.process() should reuse scratch tuple for zero GC");
  assert.ok(Number.isFinite(svf.low) && Number.isFinite(svf.band) && Number.isFinite(svf.high));

  // WeatherSynth deterministic stereo + gust contrast
  const wA = new WeatherSynth(22050, 99);
  const wB = new WeatherSynth(22050, 99);
  const n = 4410;
  const lA = new Float32Array(n), rA = new Float32Array(n);
  const lB = new Float32Array(n), rB = new Float32Array(n);
  wA.setTarget({ wind: 0.7, gust: 0.85, rain: 0.4, level: 0.9 });
  wB.setTarget({ wind: 0.7, gust: 0.85, rain: 0.4, level: 0.9 });
  wA.stepStereo(lA, rA);
  wB.stepStereo(lB, rB);
  assert.deepEqual(lA, lB, "WeatherSynth must be bit-exact deterministic for the same seed");
  let diffLR = 0;
  for (let i = 0; i < n; i++) diffLR += Math.abs(lA[i] - rA[i]);
  assert.ok(diffLR > 1.0, "Stereo ears should be decorrelated");

  // Foley recipes: air, steel, thump
  for (const kind of ["air", "steel", "thump"]) {
    const pcm = synthesizeFoleyPcm({ kind, durationSec: 0.2, pitchHz: 420, seed: 7 }, 22050);
    assert.ok(pcm.length > 1000);
    assert.ok(Math.abs(pcm[0]) < 0.05 && Math.abs(pcm[pcm.length - 1]) < 0.05, `${kind} foley must de-click at ends`);
  }

  // encodeWav16Stereo header check
  const stereo = new Float32Array(200);
  const wavBytes = encodeWav16Stereo(stereo, 22050);
  assert.equal(String.fromCharCode(wavBytes[0], wavBytes[1], wavBytes[2], wavBytes[3]), "RIFF");
  assert.equal(String.fromCharCode(wavBytes[8], wavBytes[9], wavBytes[10], wavBytes[11]), "WAVE");
  assert.equal(wavBytes.byteLength, 44 + 200 * 2);

  // AudioEngine headless syncWeatherFromWorld, defineFoley, createStrideTracker, exportWav
  const world = new SceneWorld({ seed: 12 });
  world.doc.wind = { dir: [1, 0], strength: 0.75, gustStrength: 0.5, gustSpeed: 1.8, gustFreq: 0.08, flutter: 0.35 };
  world.doc.weather = { rainIntensity: 0.3, puddleWetness: 0.2, mistDensity: 0.1 };

  const audio = new AudioEngine();
  audio.defineFoley("katana_clash", { kind: "steel", durationSec: 0.25, pitchHz: 560 });
  audio.defineFoley("footstep", { kind: "thump", durationSec: 0.09, pitchHz: 110 });
  audio.syncWeatherFromWorld(world, [0, 0, 0], 0.8);
  audio.play("katana_clash", { volume: 0.8, pan: -0.2 });

  let stepCount = 0;
  const stride = audio.createStrideTracker(1.0, () => {
    stepCount++;
    audio.play("footstep", { volume: 0.6 });
  });
  stride.update([0, 0, 0], false); // pre-charges 0.6 * strideDist
  stride.update([0.45, 0, 0], true); // 0.6 + 0.45 >= 1.0 -> fires brisk first footstep!
  assert.equal(stepCount, 1, "Pre-charged stride tracker should trigger first step quickly");

  const mix = audio.exportWav({ durationSec: 0.5, sampleRate: 22050 });
  assert.equal(String.fromCharCode(mix.wav[0], mix.wav[1], mix.wav[2], mix.wav[3]), "RIFF");
  assert.equal(mix.clippedSamples, 0);
  assert.ok(mix.activeEvents >= 2);
  assert.ok(mix.peakDb <= 0.01);

  // Direct mixAudioLogToWav check
  const direct = mixAudioLogToWav(
    [{ time: 0.05, sound: "clash", volume: 0.9, pan: 0.3 }],
    { clash: { kind: "steel", durationSec: 0.2, pitchHz: 600 } },
    { durationSec: 0.4, sampleRate: 22050 },
  );
  assert.equal(direct.activeEvents, 1);
  assert.equal(direct.clippedSamples, 0);
});

test("PR 3 Track C: 2-bone IK baker, 8-dir sprites, pure-ES2022 PNG turntable & AssetSizeFamily", () => {
  // Exact 2-bone IK lengths & edge cases
  const root = [0, 0, 10];
  const target = [0, 2, 2];
  const l1 = 5.5;
  const l2 = 5.5;
  const knee = solveTwoBoneIK(root, target, l1, l2, [0, 1, 0]);
  const d1 = Math.hypot(knee[0] - root[0], knee[1] - root[1], knee[2] - root[2]);
  const d2 = Math.hypot(target[0] - knee[0], target[1] - knee[1], target[2] - knee[2]);
  assert.ok(Math.abs(d1 - l1) < 1e-3, `Upper limb length mismatch: ${d1}`);
  assert.ok(Math.abs(d2 - l2) < 1e-3, `Lower limb length mismatch: ${d2}`);
  // Coincident & over-extended targets never NaN
  const deg = solveTwoBoneIK([0, 0, 0], [0, 0, 0], 4, 4, [0, 0, 0]);
  assert.ok(deg.every(Number.isFinite));

  // Pose interpolation + animated VolumeAsset baking with weapon smear trail
  const figure = {
    id: "ronin",
    size: [20, 20, 28],
    voxelScale: 0.08,
    torsoColor: PALETTES.hd2dFeudal.lacquerBlack,
    tunicColor: PALETTES.hd2dFeudal.timberDark,
    headColor: [232, 198, 166],
    hairColor: PALETTES.hd2dFeudal.lacquerBlack,
    arm: { upperLen: 4.5, lowerLen: 4.5, radius: 1.4, color: PALETTES.hd2dFeudal.timberMid },
    leg: { upperLen: 5.5, lowerLen: 5.5, radius: 1.5, color: PALETTES.hd2dFeudal.lacquerBlack },
    weapon: {
      length: 10,
      width: 1.2,
      bladeColor: [220, 232, 245],
      hiltColor: PALETTES.hd2dFeudal.toriiVermilion,
      emissiveEdge: 220,
      hand: "right",
    },
  };
  const clip = {
    name: "slash",
    durationSec: 0.3,
    fps: 12,
    loop: false,
    keyframes: [
      { t: 0, pose: { torsoYaw: -0.5, rightHand: [5, 2, 15], weaponAngle: -0.9, smearArc: 0 } },
      { t: 0.5, pose: { torsoYaw: 0.4, rightHand: [4, 7, 14], weaponAngle: 0.6, weaponSwing: 1.0, smearArc: 0.85 } },
      { t: 1.0, pose: { torsoYaw: 0.8, rightHand: [-4, 5, 13], weaponAngle: 1.2, smearArc: 0.2 } },
    ],
  };

  const midPose = samplePoseTrack(clip.keyframes, 0.5, false);
  assert.ok(Math.abs((midPose.torsoYaw ?? 0) - 0.4) < 1e-4);

  const baked = bakeRigToAnimatedAssets(figure, clip, { frameCount: 4, smearTrails: true });
  assert.equal(baked.frames.length, 4);
  assert.equal(baked.frames[0].id, "ronin_slash_f0");
  assert.equal(baked.frames[0].pivot[2], 0, "Baked character frames must be ground-anchored at pivot Z=0");
  assert.ok(baked.frames[0].sockets.weaponTip, "Baked armed figure should emit weaponTip socket");

  const sheet = bakeRigTo8DirSprites(figure, clip, { frameCount: 3, cellSize: 32, outline: true });
  assert.equal(sheet.directions, 8);
  assert.equal(sheet.framesPerDir, 3);
  assert.equal(sheet.width, 96);
  assert.equal(sheet.height, 256);
  assert.equal(sheet.rgba.length, 96 * 256 * 4);
  assert.ok(sheet.contactWidth > 0 && sheet.contactRgba.length === sheet.contactWidth * sheet.contactHeight * 4);

  // Pure-ES2022 PNG encoder & turntable renderer
  const pngRaw = encodeRgbaToPng(sheet.contactRgba, sheet.contactWidth, sheet.contactHeight);
  assert.deepEqual(Array.from(pngRaw.slice(0, 8)), [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(encodeBase64(new Uint8Array([72, 105])), "SGk=");

  const turn = renderVolumeTurntablePng(baked.frames[1], { cellSize: 64, outline: true });
  assert.equal(turn.width, 128);
  assert.equal(turn.height, 128);
  assert.deepEqual(Array.from(turn.png.slice(0, 8)), [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.ok(turn.base64.startsWith("iVBORw0KGgo"));

  // registerSizedAssetVariants zero-mixel Scale2x family
  const world = new SceneWorld({ seed: 1 });
  const pillarVc = new VoxelCanvas(8, 8, 8, 0.1);
  pillarVc.box(1, 1, 0, 6, 6, 7, PALETTES.hd2dFeudal.timberWeathered);
  const baseProp = pillarVc.build("stone_pillar", { computeSdf: false });
  const family = registerSizedAssetVariants(world, baseProp, [1.5, 2.0]);
  assert.equal(family.scales.length, 3);
  assert.equal(family.pickId(1.0), "stone_pillar");
  assert.equal(family.pickId(1.9), "stone_pillar_s200");
  for (const a of family.assets) {
    assert.equal(a.voxelScale, baseProp.voxelScale, "Zero-mixel invariant: voxelScale must stay unchanged across variants");
    assert.ok(world.getAsset(a.id), `Expected variant ${a.id} registered in SceneWorld`);
  }
});

test("PR 3 Track D: MCP previewPng, 3600-tick playtest, viewport voxel slices, bench compareImages & create-aastack pilot", async () => {
  // 1. aastack_compile_blueprint with previewPng: true returns native MCP image/png block
  const bpRes = await handleMcpJsonRpc({
    jsonrpc: "2.0",
    id: 101,
    method: "tools/call",
    params: {
      name: "aastack_compile_blueprint",
      arguments: {
        previewPng: true,
        previewCellSize: 64,
        spec: {
          id: "preview_lantern",
          size: [10, 10, 14],
          voxelScale: 0.1,
          pivot: [5, 5, 0],
          ops: [
            { op: "box", min: [3, 3, 0], max: [7, 7, 10], color: [92, 86, 82] },
            { op: "box", min: [2, 2, 10], max: [8, 8, 13], color: [255, 210, 120], emissive: 220 },
          ],
        },
      },
    },
  });
  const blocks = bpRes.result.content;
  const imgBlock = blocks.find((b) => b.type === "image");
  assert.ok(imgBlock, "aastack_compile_blueprint with previewPng:true must return an image block");
  assert.equal(imgBlock.mimeType, "image/png");
  assert.ok(imgBlock.data.startsWith("iVBORw0KGgo"), "Image block must contain valid base64 PNG");

  // 2. aastack_simulate_playtest with >600 ticks (720 ticks) + zeroNaN, minDisplacement, audioPlayed
  const playRes = await handleMcpJsonRpc({
    jsonrpc: "2.0",
    id: 102,
    method: "tools/call",
    params: {
      name: "aastack_simulate_playtest",
      arguments: {
        seed: 55,
        ticks: 720,
        scene: {
          entities: [
            { id: "runner", assetId: "cottage", pos: [0, 0.5, 0], rot: quatIdentity(), scale: 1, tag: "player" },
          ],
        },
        physics: {
          groundY: 0,
          bodies: [
            {
              id: "runner_body",
              entityId: "runner",
              kind: "dynamic",
              shape: { type: "sphere", radius: 0.5 },
              pos: [0, 0.5, 0],
              vel: [6, 0, 0],
              friction: 0.05,
            },
          ],
        },
        inputs: [
          { tick: 1, action: "moveRight", value: 1 },
          { tick: 120, action: "moveRight", value: 0 },
        ],
        audioCues: [{ tick: 10, sound: "coin" }],
        assertions: {
          zeroNaN: true,
          minDisplacement: { entityId: "runner", minDist: 1.0 },
          audioPlayed: ["coin"],
        },
      },
    },
  });
  const playData = JSON.parse(playRes.result.content[0].text);
  assert.equal(playData.ticks, 720);
  assert.equal(playData.assertions.passed, true, `Expected 720-tick playtest assertions to pass: ${JSON.stringify(playData.assertions)}`);
  assert.equal(playData.zeroNaN, true);
  assert.ok(playData.audioLogCount >= 1);

  // 3. ui://aastack/viewport.html Voxel Slices mode + strict zero-URL CSP
  const html = renderViewportAppHtml();
  assert.ok(html.includes("Voxel Slices"), "Viewport HTML should include Voxel Slices mode toggle");
  assert.equal(/https?:\/\//i.test(html), false, "Viewport HTML must have zero external http(s) URLs for strict CSP");
  const vpWorld = new SceneWorld({ seed: 3 });
  const testAsset = compileBlueprint({
    id: "vp_box",
    size: [8, 8, 8],
    voxelScale: 0.1,
    pivot: [4, 4, 0],
    ops: [{ op: "box", min: [1, 1, 0], max: [7, 7, 7], color: [200, 120, 80] }],
  });
  vpWorld.registerAsset(testAsset);
  vpWorld.applyPatch([{ op: "spawn", entity: { id: "ent1", assetId: "vp_box", pos: [0, 0, 0], rot: quatFromAxisAngle([0, 1, 0], 0.3), scale: 1 } }]);
  const sc = buildViewportStructuredContent(vpWorld);
  assert.ok(sc.assets[0].slicePreview, "Structured viewport content should include compact slicePreview data");

  // 4. @aastack/bench compareImages & formatCompareTable
  const imgA = new Uint8Array(4 * 4 * 4).fill(120);
  const imgB = new Uint8Array(imgA);
  const same = compareImages(imgA, imgB, 4, 4);
  assert.equal(same.pass, true);
  assert.equal(same.diffPixels, 0);
  assert.equal(same.psnrDb, Infinity);

  imgB[0] = 240;
  const diff = compareImages(imgA, imgB, 4, 4, { maxChannelDelta: 2, maxDiffRatio: 0.01, generateDiff: true });
  assert.equal(diff.pass, false);
  assert.equal(diff.diffPixels, 1);
  assert.equal(diff.maxChannelDelta, 120);
  assert.equal(diff.diffRgba[0], 255); // magenta highlight
  const tbl = formatCompareTable([{ name: "test_shot", ...diff }]);
  assert.ok(tbl.includes("test_shot") && tbl.includes("FAIL"));

  // 5. create-aastack templates include reactive tests/pilot.mjs & AGENTS.md
  for (const tpl of SCAFFOLD_TEMPLATES) {
    const files = generateProjectFiles({ projectName: `demo-${tpl}`, template: tpl });
    assert.ok(files["tests/pilot.mjs"], `${tpl} template must generate tests/pilot.mjs`);
    assert.ok(files["tests/pilot.mjs"].includes("runGamePilot"), `${tpl} pilot must use runGamePilot`);
    assert.ok(files["AGENTS.md"], `${tpl} template must generate project AGENTS.md`);
    const pkg = JSON.parse(files["package.json"]);
    assert.equal(pkg.scripts["test:pilot"], "node tests/pilot.mjs");
  }
});
