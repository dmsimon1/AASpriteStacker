import test from "node:test";
import assert from "node:assert/strict";

import * as simCore from "../packages/core/dist/sim.js";
import { InputManager } from "../packages/core/dist/input.js";
import { AudioEngine, SYNTH_PRESETS, synthesizePcm } from "../packages/core/dist/audio.js";
import { I18nStore, UIManager, wrapTextLines } from "../packages/core/dist/ui.js";
import {
  captureSimSnapshot,
  computeWorldChecksum,
  createDualRng,
  decodeInputFrame,
  encodeInputFrame,
  FixedLoop,
  ReplayBuffer,
  restoreSimSnapshot,
} from "../packages/kernel/dist/sim.js";
import {
  CleanupScope,
  EntityPool,
  EventBus,
  PrefabRegistry,
  SceneStack,
} from "../packages/kernel/dist/scene.js";
import {
  LAYER_DEBRIS,
  LAYER_PLAYER,
  LAYER_PROJECTILE,
  LAYER_TRIGGER,
  LAYER_WORLD,
  PhysicsWorld,
  unstackEntity,
} from "../packages/kernel/dist/physics.js";
import {
  AnimFSM,
  cubicBezier,
  Ease,
  RigAnimator,
  Spring,
  SpringVec3,
  squashStretch,
  TweenManager,
} from "../packages/kernel/dist/anim.js";
import { createGameApp } from "../packages/kernel/dist/index.js";
import { compileBlueprint } from "../packages/blueprint/dist/index.js";

test("@aastack/kernel/sim: dual PRNG isolation, ReplayBuffer binary round-trip, FixedLoop drift-free time, and binary snapshot rollback", () => {
  const rngA = createDualRng(4242);
  const rngB = createDualRng(4242);
  // Hammer fx RNG on A; sim RNG must stay 100% identical to B!
  for (let i = 0; i < 200; i++) rngA.fx.next();
  for (let i = 0; i < 32; i++) {
    assert.equal(rngA.sim.nextUint32(), rngB.sim.nextUint32());
  }

  // Multi-slot InputFrame quantization & ReplayBuffer binary encode/decode
  const replay = new ReplayBuffer(99, 1 / 60);
  const f1 = { tick: 1, slots: [{ moveX: 0.75, moveY: -0.5, aimX: 1, aimY: 0, buttons: 0b10101 }] };
  const f2 = {
    tick: 2,
    slots: [
      { moveX: -1, moveY: 0.25, aimX: 0, aimY: -1, buttons: 3 },
      { moveX: 0.5, moveY: 0.5, aimX: 0, aimY: 0, buttons: 12 },
    ],
  };
  replay.record(f1);
  replay.record(f2);
  const decodedReplay = ReplayBuffer.decode(replay.encode());
  assert.equal(decodedReplay.seed, 99);
  assert.equal(decodedReplay.size, 2);
  const rf2 = decodedReplay.getFrame(2);
  assert.equal(rf2.slots.length, 2);
  assert.ok(Math.abs(rf2.slots[0].moveX + 1) < 1e-4);
  assert.equal(rf2.slots[1].buttons, 12);

  const single = decodeInputFrame(encodeInputFrame(f1));
  assert.equal(single.tick, 1);
  assert.equal(single.slots[0].buttons, 0b10101);

  // FixedLoop exact integer time (zero drift over 10,000 steps) + maxSubSteps spiral guard
  const loop = new FixedLoop({ fixedDt: 1 / 60, maxSubSteps: 4 });
  let ticks = 0;
  for (let i = 0; i < 10000; i++) loop.stepOnce(() => ticks++);
  assert.equal(ticks, 10000);
  assert.equal(loop.time, 10000 / 60);

  const spiralLoop = new FixedLoop({ fixedDt: 1 / 60, maxSubSteps: 3 });
  const adv = spiralLoop.advance(0.5, () => {});
  assert.equal(adv.steps, 3, "spiral-of-death guard clamps catch-up steps");
  assert.ok(adv.alpha >= 0 && adv.alpha <= 1);

  // Binary SimSnapshot < 0.2ms rollback & checksum restoration
  const world = new simCore.SceneWorld({ seed: 7 });
  world.applyPatch([
    { op: "spawn", entity: { id: "hero", assetId: "a", pos: [1.5, 2.5, -3.0], rot: [0, 0, 0, 1], scale: [1.2, 0.8, 1.0], bend: [2.0, -1.0] } },
  ], false);
  const snap = captureSimSnapshot(world, {
    tick: 45,
    rngState: rngA.sim.getState(),
    customState: new Uint8Array([7, 42, 99]),
  });
  const checkBefore = computeWorldChecksum(world, 45, rngA.sim.getState());

  // Mutate world & RNG
  world.getEntity("hero").pos = [99, 99, 99];
  rngA.sim.next();
  assert.notEqual(computeWorldChecksum(world, 46, rngA.sim.getState()), checkBefore);

  // Restore snapshot and confirm bit-exact match
  const restored = restoreSimSnapshot(world, snap);
  rngA.sim.setState(restored.rngState);
  assert.equal(restored.tick, 45);
  assert.deepEqual(Array.from(restored.customState), [7, 42, 99]);
  assert.equal(computeWorldChecksum(world, restored.tick, rngA.sim.getState()), checkBefore);
  assert.deepEqual(world.getEntity("hero").bend, [2.0, -1.0]);
});

test("@aastack/kernel/scene: SceneStack pause isolation, LIFO onCleanup, EventBus, Prefabs, and EntityPool", () => {
  const world = new simCore.SceneWorld();
  const events = new EventBus();
  const stack = new SceneStack(world, events);
  const trace = [];

  stack.push({
    id: "gameplay",
    onEnter(ctx) {
      trace.push("enter:gameplay");
      ctx.events.on("ping", () => trace.push("ping:gameplay"), ctx.scope);
      ctx.onCleanup(() => trace.push("cleanup:gameplay"));
    },
    onPause() { trace.push("pause:gameplay"); },
    onResume() { trace.push("resume:gameplay"); },
    onFixedUpdate(_dt, tick) { trace.push(`step:gameplay:${tick}`); },
    onRender() { trace.push("render:gameplay"); },
  });

  stack.step(1 / 60, 1);
  // Push transparent blocking pause overlay: gameplay pauses updates, still renders underneath!
  stack.push({
    id: "pause",
    transparent: true,
    blocksUpdate: true,
    onEnter(ctx) {
      trace.push("enter:pause");
      ctx.onCleanup(() => trace.push("cleanup:pause:1"));
      ctx.onCleanup(() => trace.push("cleanup:pause:2"));
    },
    onFixedUpdate(_dt, tick) { trace.push(`step:pause:${tick}`); },
    onRender() { trace.push("render:pause"); },
  });

  stack.step(1 / 60, 2);
  stack.render(0.5);
  stack.pop();
  events.emit("ping", undefined);
  stack.clear();
  // Emitting after clear must NOT fire disposed gameplay listener
  events.emit("ping", undefined);

  assert.deepEqual(trace, [
    "enter:gameplay",
    "step:gameplay:1",
    "pause:gameplay",
    "enter:pause",
    "step:pause:2",
    "render:gameplay",
    "render:pause",
    "cleanup:pause:2",
    "cleanup:pause:1",
    "resume:gameplay",
    "ping:gameplay",
    "cleanup:gameplay",
  ]);

  // Hierarchical PrefabRegistry + scoped auto-cleanup
  const prefabs = new PrefabRegistry();
  prefabs.register({
    id: "heli",
    assetId: "hull",
    tag: "player",
    children: [
      { suffix: "main_rotor", assetId: "rotor", parentSocket: "mainRotor" },
      { suffix: "tail_rotor", assetId: "tail", parentSocket: "tailRotor" },
    ],
  });
  const scope = new CleanupScope();
  const inst = prefabs.spawn("heli", world, { id: "chopper", pos: [0, 10, 0], scope });
  assert.equal(inst.entityIds.length, 3);
  assert.ok(world.getEntity("chopper_main_rotor")?.parentSocket === "mainRotor");
  scope.dispose();
  assert.equal(world.getEntity("chopper"), undefined);
  assert.equal(world.getEntity("chopper_main_rotor"), undefined);

  // Deterministic EntityPool with recycleOldest
  const pool = new EntityPool(world, { prefix: "bullet", assetId: "shot", capacity: 2, recycleOldest: true });
  const b0 = pool.acquire({ pos: [1, 0, 0] });
  const b1 = pool.acquire({ pos: [2, 0, 0] });
  assert.equal(b0.id, "bullet_0");
  assert.equal(b1.id, "bullet_1");
  assert.equal(pool.activeCount, 2);
  const b2 = pool.acquire({ pos: [3, 0, 0] });
  assert.equal(b2.id, "bullet_0", "full pool deterministically recycles oldest slot");
  pool.release("bullet_0");
  assert.equal(world.getEntity("bullet_0").visible, false);
  pool.dispose();
});

test("@aastack/kernel/physics: 32-bit layers, swept CCD anti-tunneling, moveAndSlide step-up, sorted triggers, unstackEntity, and ForceField bend", () => {
  const world = new simCore.SceneWorld({ terrain: { enabled: false } });
  const physics = new PhysicsWorld({ groundY: 0 });

  // Thin 0.4-unit wall at x = 10
  physics.addBody({
    id: "wall",
    kind: "static",
    shape: { type: "aabb", halfExtents: [0.2, 5, 5] },
    pos: [10, 5, 0],
    layer: LAYER_WORLD,
  });

  // High-speed CCD bullet flying at 400 units/sec (6.67 units per 1/60s tick -> would skip past 0.4 wall without CCD!)
  const bullet = physics.addBody({
    id: "bullet",
    kind: "dynamic",
    shape: { type: "sphere", radius: 0.2 },
    pos: [8, 3, 0],
    vel: [400, 0, 0],
    gravityScale: 0,
    layer: LAYER_PROJECTILE,
    mask: LAYER_WORLD,
    ccd: true,
    restitution: 0.5,
  });
  let hitCount = 0;
  physics.onContact((m) => { if (m.bodyA === "bullet" && m.bodyB === "wall") hitCount++; });
  physics.step(1 / 60, world);
  assert.equal(hitCount, 1, "CCD must catch high-speed impact against thin wall");
  assert.ok(bullet.pos[0] < 10, `bullet must not tunnel past wall x=10 (got ${bullet.pos[0]})`);
  assert.ok(bullet.vel[0] < 0, "bullet must rebound off wall");

  // moveAndSlide automatic stair / terrace step-up!
  physics.addBody({
    id: "step_block",
    kind: "static",
    shape: { type: "aabb", halfExtents: [2, 0.25, 2] },
    pos: [0, 0.25, -5],
    layer: LAYER_WORLD,
  });
  physics.addBody({
    id: "player",
    kind: "kinematic",
    shape: { type: "capsule", radius: 0.4, halfHeight: 0.6 },
    pos: [0, 1.0, -2.5],
    layer: LAYER_PLAYER,
    mask: LAYER_WORLD | LAYER_TRIGGER,
  });
  // First step grounds the player
  const g0 = physics.moveAndSlide("player", [0, -1, 0], 1 / 60, { world });
  assert.equal(g0.onFloor, true);
  // Walk straight into the 0.5-tall terrace step
  const s1 = physics.moveAndSlide("player", [0, 0, -10], 0.1, { stepHeight: 0.65, world });
  assert.equal(s1.steppedUp, true, "character controller must step smoothly onto 0.5-tall terrace");
  assert.ok(s1.pos[1] >= 1.5, `expected player elevated onto terrace, got y=${s1.pos[1]}`);

  // Deterministic sorted trigger enter -> stay -> exit
  const trigLog = [];
  physics.onTriggerEnter((e) => trigLog.push(`enter:${e.sensorId}:${e.otherId}`));
  physics.onTriggerStay((e) => trigLog.push(`stay:${e.sensorId}:${e.otherId}`));
  physics.onTriggerExit((e) => trigLog.push(`exit:${e.sensorId}:${e.otherId}`));
  physics.addBody({
    id: "zone_a",
    kind: "sensor",
    shape: { type: "sphere", radius: 2 },
    pos: [0, 1.5, -3.5],
    layer: LAYER_TRIGGER,
    mask: LAYER_PLAYER,
  });
  physics.step(1 / 60, world);
  physics.step(1 / 60, world);
  physics.getBody("player").pos = [50, 1, 50];
  physics.step(1 / 60, world);
  assert.deepEqual(trigLog, ["enter:zone_a:player", "stay:zone_a:player", "exit:zone_a:player"]);

  // Signature Sprite Un-Stacking (8 slabs sharing 1 assetId + non-overlapping sliceClip)
  const box = compileBlueprint({
    id: "crate",
    size: [8, 8, 8],
    voxelScale: 0.3,
    pivot: [4, 4, 0],
    ops: [{ op: "box", min: [0, 0, 0], max: [7, 7, 7], color: [210, 140, 80] }],
  });
  world.registerAsset(box);
  world.applyPatch([
    { op: "spawn", entity: { id: "crate_1", assetId: "crate", pos: [20, 0, 0], rot: [0, 0, 0, 1], scale: 1 } },
    { op: "spawn", entity: { id: "pine_1", assetId: "crate", pos: [24, 0, 0], rot: [0, 0, 0, 1], scale: 1, tag: "tree" } },
  ], false);

  const rng = createDualRng(77).sim;
  const unstacked = unstackEntity(world, physics, "crate_1", { slices: 8, rng });
  assert.equal(unstacked.slabIds.length, 8);
  assert.equal(world.getEntity("crate_1").visible, false);
  const slab0 = world.getEntity(unstacked.slabIds[0]);
  const slab7 = world.getEntity(unstacked.slabIds[7]);
  assert.equal(slab0.assetId, "crate");
  assert.deepEqual(slab0.sliceClip, [0, 0.125]);
  assert.deepEqual(slab7.sliceClip, [0.875, 1]);

  // Rotor downwash ForceField bends tagged foliage entity smoothly via EntityState.bend
  const removeField = physics.addForceField({
    id: "rotor_wash",
    kind: "radial",
    pos: [22, 4, 0],
    radius: 10,
    strength: 38,
    bendTag: "tree",
    mask: LAYER_DEBRIS,
  });
  for (let i = 0; i < 20; i++) physics.step(1 / 60, world);
  const pineBend = world.getEntity("pine_1").bend;
  assert.ok(pineBend && pineBend[0] > 0.5, `expected pine bent away (+X) from downwash, got ${JSON.stringify(pineBend)}`);
  // Remove force field -> spring recovers back cleanly
  removeField();
  for (let i = 0; i < 120; i++) physics.step(1 / 60, world);
  assert.equal(world.getEntity("pine_1").bend, undefined, "foliage bend springs back cleanly to rest");
  unstacked.cleanup();
});

test("@aastack/kernel/anim: Penner easings, TweenManager pause groups, analytical Spring stability, squashStretch, AnimFSM events, and RigAnimator", () => {
  // All 19 Penner easings + cubicBezier
  for (const [name, fn] of Object.entries(Ease)) {
    assert.ok(Math.abs(fn(0)) < 1e-4, `${name}(0) should be 0`);
    assert.ok(Math.abs(fn(1) - 1) < 1e-4, `${name}(1) should be 1`);
  }
  const bz = cubicBezier(0.25, 0.1, 0.25, 1.0);
  assert.ok(bz(0.5) > 0.7 && bz(0.5) < 0.9);

  // TweenManager pause group isolation
  const tm = new TweenManager();
  let simVal = 0;
  let uiVal = 0;
  tm.to({ group: "sim", duration: 1, ease: Ease.linear, onUpdate: (t) => { simVal = t; } });
  tm.to({ group: "ui", duration: 1, ease: Ease.linear, onUpdate: (t) => { uiVal = t; } });
  tm.step(0.5, "ui");
  assert.equal(simVal, 0, "sim tween must stay frozen while stepping ui group");
  assert.ok(Math.abs(uiVal - 0.5) < 1e-5);

  // Analytical Spring & SpringVec3 never explode even on huge dt=5.0 spike
  const sp = new Spring(0, 18, 0.65);
  sp.target = 10;
  const vAfterHugeDt = sp.step(5.0);
  assert.ok(Number.isFinite(vAfterHugeDt) && Math.abs(vAfterHugeDt - 10) < 0.01);
  const sv = new SpringVec3([0, 0, 0], 16, 1.0);
  sv.setTarget([1, 2, 3]);
  const outV = sv.step(3.0);
  assert.ok(Math.abs(outV[2] - 3) < 0.01);

  // Volume-preserving squash & stretch: sx * sy * sz === 1.0
  const sq = squashStretch(-0.35, "y");
  const st = squashStretch(0.4, "y");
  assert.ok(Math.abs(sq[0] * sq[1] * sq[2] - 1) < 1e-6);
  assert.ok(Math.abs(st[0] * st[1] * st[2] - 1) < 1e-6);
  assert.ok(sq[1] < 1 && sq[0] > 1 && st[1] > 1 && st[0] < 1);

  // AnimFSM frame events + serialization
  const world = new simCore.SceneWorld();
  const f0 = compileBlueprint({ id: "w0", size: [4, 4, 4], ops: [{ op: "box", min: [0, 0, 0], max: [3, 3, 3], color: [200, 50, 50] }] });
  const f1 = compileBlueprint({ id: "w1", size: [4, 4, 4], ops: [{ op: "box", min: [0, 0, 0], max: [3, 3, 3], color: [50, 200, 50] }] });
  const clip = simCore.createSpriteStackClip({ id: "walk", frames: [f0, f1], fps: 10, loop: true });
  world.applyPatch([{ op: "spawn", entity: { id: "npc", assetId: "w0", pos: [0, 0, 0], rot: [0, 0, 0, 1], scale: 1 } }], false);

  const fsm = new AnimFSM();
  fsm.registerClip(world, clip);
  fsm.defineState("walk", { clipId: "walk" });
  const firedFrames = [];
  fsm.onFrameEvent("walk", 1, (eid, f) => firedFrames.push(`${eid}:${f}`));
  fsm.setState(world, "npc", "walk");
  fsm.step(world, 0.05); // frame 0
  fsm.step(world, 0.07); // crosses into frame 1
  assert.deepEqual(firedFrames, ["npc:1"]);
  const snap = fsm.serialize();
  assert.equal(snap.states.npc.state, "walk");

  // RigAnimator crossfade + aim override
  world.applyPatch([{ op: "spawn", entity: { id: "turret", assetId: "w0", pos: [0, 0, 0], rot: [0, 0, 0, 1], scale: 1 } }], false);
  const rig = new RigAnimator();
  rig.registerClip({
    id: "idle",
    duration: 1,
    tracks: { turret: [{ time: 0, rot: simCore.quatIdentity() }, { time: 1, rot: simCore.quatIdentity() }] },
  });
  rig.registerClip({
    id: "scan",
    duration: 1,
    tracks: {
      turret: [
        { time: 0, rot: simCore.quatFromAxisAngle([0, 1, 0], Math.PI / 2) },
        { time: 1, rot: simCore.quatFromAxisAngle([0, 1, 0], Math.PI / 2) },
      ],
    },
  });
  rig.play("idle");
  rig.play("scan", 0.4);
  rig.step(world, 0.2); // halfway through 0.4s crossfade -> ~45 deg yaw
  const fwd = simCore.quatRotateVec3(world.getEntity("turret").rot, [0, 0, -1]);
  assert.ok(Math.abs(fwd[0] + Math.SQRT1_2) < 0.05, `expected crossfaded ~45deg yaw, got fwd=${fwd}`);
});

test("@aastack/core input, audio, ui, and headless GameApp bit-exact deterministic replay", () => {
  // InputManager edge latching, radial vector2 clamp, buffer & coyote
  const input = new InputManager({ headless: true });
  input.injectAction("right", true);
  input.injectAction("up", true);
  input.injectAction("jump", true);
  input.step(1 / 60);
  assert.equal(input.justPressed("jump"), true);
  assert.equal(input.pressed("jump"), true);
  const [vx, vy] = input.vector2();
  assert.ok(Math.abs(Math.hypot(vx, vy) - 1) < 1e-5, "diagonal vector2 must clamp to unit circle");
  input.markCoyote("ground", 0.12);

  // Release jump next tick -> buffer still active for 140ms, coyote still active
  input.injectAction("jump", false);
  input.step(0.05);
  assert.equal(input.justReleased("jump"), true);
  assert.equal(input.buffer("jump", 0.14), true);
  assert.equal(input.coyote("ground"), true);
  input.consumeBuffer("jump");
  assert.equal(input.buffer("jump", 0.14), false);
  input.dispose();

  // AudioEngine headless spy mode, spatial panning, cooldown, and PCM synth validity
  const audio = new AudioEngine({ headless: true });
  audio.setListener([0, 0, 0], [0, 0, -1]);
  audio.playSynth("explosion", { pos: [10, 0, 0], maxDist: 40, cooldownMs: 100 });
  audio.playSynth("explosion", { pos: [10, 0, 0], maxDist: 40, cooldownMs: 100 }); // throttled by cooldown!
  assert.equal(audio.getLog().length, 1);
  assert.ok(audio.getLog()[0].pan > 0.9, "sound to listener right must pan right");
  for (const p of Object.values(SYNTH_PRESETS)) {
    const pcm = synthesizePcm(p, 11025);
    assert.ok(pcm.length > 16);
    assert.ok(pcm.every((s) => Number.isFinite(s) && Math.abs(s) <= 1.05));
  }
  audio.dispose();

  // UIManager: i18n, CJK Intl.Segmenter wrapping, floating text, and keyboard/gamepad focus menu
  const i18n = new I18nStore("ja");
  i18n.addLocale("en", { greet: "Hello {name}" });
  i18n.addLocale("ja", { greet: "こんにちは{name}さん" });
  assert.equal(i18n.t("greet", { name: "太郎" }), "こんにちは太郎さん");

  const cjkLines = wrapTextLines("いらっしゃいませラーメンどうぞ", 48, (s) => s.length * 10, "ja");
  assert.ok(cjkLines.length >= 2, `expected CJK wrapping into >=2 lines, got ${JSON.stringify(cjkLines)}`);

  const ui = new UIManager(null);
  let volumeVal = 50;
  let toggled = false;
  let clicked = false;
  ui.pushMenu({
    id: "pause",
    title: "PAUSED",
    items: [
      { kind: "button", id: "resume", label: "Resume", onSelect: () => { clicked = true; } },
      { kind: "button", id: "locked", label: "Locked", disabled: true },
      { kind: "toggle", id: "mute", label: "Mute", value: false, onChange: (v) => { toggled = v; } },
      { kind: "slider", id: "vol", label: "Volume", value: 50, min: 0, max: 100, step: 10, onChange: (v) => { volumeVal = v; } },
    ],
  });
  const menuInput = new InputManager({ headless: true });
  menuInput.injectAction("confirm", true);
  menuInput.step(1 / 60);
  ui.handleMenuInput(menuInput);
  assert.equal(clicked, true);

  // Move down -> skips disabled item #1 directly to toggle #2!
  menuInput.injectAction("confirm", false);
  menuInput.injectAction("down", true);
  menuInput.step(1 / 60);
  ui.handleMenuInput(menuInput);
  assert.equal(ui.getMenuFocusIndex(), 2);
  menuInput.injectAction("down", false);
  menuInput.injectAction("right", true);
  menuInput.step(1 / 60);
  ui.handleMenuInput(menuInput);
  assert.equal(toggled, true);

  menuInput.injectAction("right", false);
  menuInput.injectAction("down", true);
  menuInput.step(1 / 60);
  ui.handleMenuInput(menuInput);
  menuInput.injectAction("down", false);
  menuInput.injectAction("right", true);
  menuInput.step(1 / 60);
  ui.handleMenuInput(menuInput);
  assert.equal(volumeVal, 60);
  menuInput.dispose();

  // Headless GameApp + use(plugin) bit-exact determinism across two independent runs!
  const runDeterministic = () => {
    const app = createGameApp({ seed: 777, headless: true });
    let pluginSteps = 0;
    app.use({
      id: "bench-plugin",
      onAfterStep() { pluginSteps++; },
    });
    const crate = compileBlueprint({
      id: "crate",
      size: [6, 6, 6],
      ops: [{ op: "box", min: [0, 0, 0], max: [5, 5, 5], color: [230, 180, 90] }],
    });
    app.world.registerAsset(crate);
    app.world.applyPatch([
      { op: "spawn", entity: { id: "box", assetId: "crate", pos: [0, 0, 0], rot: [0, 0, 0, 1], scale: 1 } },
    ], false);
    unstackEntity(app.world, app.physics, "box", { slices: 6, rng: app.rng.sim });
    app.stepTicks(120);
    const sum = app.checksum();
    const tick = app.loop.tick;
    app.dispose();
    return { sum, tick, pluginSteps };
  };

  const run1 = runDeterministic();
  const run2 = runDeterministic();
  assert.equal(run1.tick, 120);
  assert.equal(run1.pluginSteps, 120);
  assert.equal(run1.sum, run2.sum, "two independent 120-tick GameApp runs must yield bit-exact checksums");
});
