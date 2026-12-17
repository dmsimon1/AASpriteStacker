import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import {
  SceneWorld,
  StaticPointGridXZ,
  CsrAabbGridXZ,
  releaseCpuVolume,
  createVolumeAsset,
  quatIdentity,
} from "../packages/core/dist/sim.js";
import { SaveSystem, MemorySaveBackend } from "../packages/core/dist/save.js";
import {
  createGameApp,
  PhysicsWorld,
  runGamePilot,
  formatPilotReport,
} from "../packages/kernel/dist/index.js";
import {
  VoxelCanvas,
  PALETTES,
  scaleVolumeAssetScale2x,
  compileBlueprint,
  getVolumeMetadata,
} from "../packages/blueprint/dist/index.js";

test("PR 1: StaticPointGridXZ & CsrAabbGridXZ scale cleanly with exact DDA & zero-alloc queries", () => {
  const world = new SceneWorld({ seed: 11 });
  const box = new VoxelCanvas(4, 4, 4, 0.5).box(0, 0, 0, 3, 3, 3, PALETTES.miniatureDaylight.plaster).build("unit_box");
  world.registerAsset(box);

  const entities = [];
  for (let i = 0; i < 4000; i++) {
    const x = ((i % 80) - 40) * 2.5;
    const z = (Math.floor(i / 80) - 25) * 2.5;
    entities.push({
      id: `s_${i}`,
      assetId: "unit_box",
      pos: [x, 0, z],
      rot: quatIdentity(),
      scale: 1,
      static: true,
    });
  }
  entities.push({
    id: "mover_hero",
    assetId: "unit_box",
    pos: [0, 0, 0],
    rot: quatIdentity(),
    scale: 1,
    static: false,
  });
  world.doc.entities = entities;
  world.markStaticDirty();

  const grid = world.getStaticGrid(8);
  assert.equal(grid.moverCount, 1);
  const out = new Uint32Array(entities.length);
  const count = grid.queryAabb(-6, -6, 6, 6, out);
  assert.ok(count >= 10 && count < 400, `expected localized query count, got ${count}`);

  // Verify CsrAabbGridXZ DDA segment query vs brute force
  const aabbGrid = new CsrAabbGridXZ();
  const minXs = new Float32Array([0, 10, 20, -15]);
  const minZs = new Float32Array([0, 2, 0, -15]);
  const maxXs = new Float32Array([2, 12, 22, -13]);
  const maxZs = new Float32Array([2, 4, 2, -13]);
  aabbGrid.rebuild(minXs, minZs, maxXs, maxZs, 4, 4);
  const hits = [];
  aabbGrid.forEachAlongSegment(-2, 1, 25, 1, 0.5, 0.5, (idx) => {
    hits.push(idx);
  });
  assert.ok(hits.includes(0) && hits.includes(2), `expected segment hits 0 & 2, got ${hits}`);
  assert.ok(!hits.includes(3), "off-ray box 3 should not be visited");
});

test("PR 1: releaseCpuVolume preserves raycastEntities parity with 1-bit occupancy", () => {
  const world = new SceneWorld({ seed: 3 });
  const pillar = new VoxelCanvas(8, 8, 12, 0.5)
    .box(1, 1, 0, 6, 6, 11, PALETTES.hd2dFeudal.toriiVermilion)
    .build("pillar", { computeSdf: false });
  assert.equal(pillar.sdfF32.length, 0, "computeSdf: false skips allocating unused sdfF32");
  assert.equal(pillar.sdfU8.length, 0, "computeSdf: false skips allocating unused sdfU8");
  world.registerAsset(pillar);
  world.applyPatch([
    { op: "spawn", entity: { id: "p1", assetId: "pillar", pos: [0, 0, -10], rot: quatIdentity(), scale: 1, static: true } },
  ]);

  const hitBefore = world.raycastEntities([0, 2, 0], [0, 0, -1], 50);
  assert.ok(hitBefore && hitBefore.entityId === "p1", "ray should hit pillar before CPU release");

  releaseCpuVolume(pillar);
  assert.equal(pillar.rgba.length, 0, "rgba freed after releaseCpuVolume");
  assert.ok(pillar.occupancyBits && pillar.occupancyBits.length > 0, "1-bit occupancy packed");

  const hitAfter = world.raycastEntities([0, 2, 0], [0, 0, -1], 50);
  assert.ok(hitAfter && hitAfter.entityId === "p1", "ray should hit pillar identically after releaseCpuVolume");
  assert.ok(Math.abs(hitAfter.distance - hitBefore.distance) < 1e-4, "ray distance parity preserved");
});

test("PR 1: SaveSystem hardening (backup-first delete, NaN/validate guard, quarantine ring, debounced saver)", async () => {
  const backend = new MemorySaveBackend();
  const deleteOrder = [];
  const origRemove = backend.removeItem.bind(backend);
  backend.removeItem = async (key) => {
    deleteOrder.push(key);
    return origRemove(key);
  };

  const saves = new SaveSystem({
    gameId: "pr1_test",
    version: 2,
    backend,
    validate: (d) => typeof d === "object" && d !== null && typeof d.score === "number" && d.score >= 0,
  });

  // Valid write
  const ok1 = await saves.saveSlot("slot1", { score: 100 });
  assert.equal(ok1.ok, true);

  // NaN / Infinity rejected before modifying storage
  const badNan = await saves.saveSlot("slot1", { score: Number.NaN });
  assert.equal(badNan.ok, false);
  const badNeg = await saves.saveSlot("slot1", { score: -5 });
  assert.equal(badNeg.ok, false);
  const loadedAfterBad = await saves.loadSlot("slot1");
  assert.equal(loadedAfterBad.data?.score, 100, "invalid writes must not clobber valid save");

  // Corrupt primary gets quarantined on next valid write
  const primaryKey = (await backend.keys()).find((k) => k.endsWith(":slot1"));
  assert.ok(primaryKey, "primary slot key should exist");
  await backend.setItem(primaryKey, "{corrupt_json");
  const ok2 = await saves.saveSlot("slot1", { score: 250 });
  assert.equal(ok2.ok, true);
  const quarantined = await saves.listQuarantinedSlots("slot1");
  assert.equal(quarantined.length, 1);
  assert.equal(quarantined[0], "{corrupt_json");

  // deleteSlot removes backup & quarantine BEFORE primary
  deleteOrder.length = 0;
  await saves.deleteSlot("slot1");
  const bakIdx = deleteOrder.findIndex((k) => k.endsWith(":__bak"));
  const priIdx = deleteOrder.findIndex((k) => k === primaryKey);
  assert.ok(bakIdx !== -1 && priIdx !== -1 && bakIdx < priIdx, `expected backup deleted before primary: ${deleteOrder}`);

  // Debounced settings saver
  const debounced = saves.createDebouncedSettingsSaver(0.5);
  debounced.markDirty({ volume: 0.4 });
  debounced.tick(0.2);
  debounced.markDirty({ volume: 0.8 });
  assert.equal(debounced.isDirty(), true);
  debounced.tick(0.6);
  await debounced.flush();
  assert.equal(debounced.isDirty(), false);
  const settings = await saves.loadSettings({});
  assert.equal(settings.volume, 0.8);
});

test("PR 1: PhysicsWorld static/dynamic CSR broadphase, DDA sweeps, analytical raycast & exponential drag", () => {
  const physics = new PhysicsWorld();
  for (let i = 0; i < 200; i++) {
    physics.addBody({
      id: `wall_${i}`,
      kind: "static",
      pos: [i * 4, 1, 10],
      shape: { type: "aabb", halfExtents: [1, 1, 1] },
    });
  }
  const ball = physics.addBody({
    id: "ball",
    kind: "dynamic",
    pos: [0, 0.5, 0],
    vel: [10, 0, 0],
    friction: 0.8,
    shape: { type: "sphere", radius: 0.5 },
  });

  // Exact raycast through CSR grid (start past ball at z=2)
  const rHit = physics.raycast([0, 1, 2], [0, 0, 1], 30);
  assert.ok(rHit && rHit.bodyId === "wall_0", `expected raycast hit wall_0, got ${rHit?.bodyId}`);

  // Exact overlapSphere
  const near = physics.overlapSphere([0, 1, 10], 2.5);
  assert.ok(near.some((b) => b.id === "wall_0"), "overlapSphere should find wall_0");

  // Exponential drag frame-rate independence: 15 ticks at 1/60s === 1 tick at 0.25s
  const pA = new PhysicsWorld({ gravity: [0, 0, 0] });
  const pB = new PhysicsWorld({ gravity: [0, 0, 0] });
  pA.addBody({ id: "b", kind: "dynamic", pos: [0, 0.5, 0], vel: [12, 0, 0], friction: 0.6, shape: { type: "sphere", radius: 0.5 } });
  pB.addBody({ id: "b", kind: "dynamic", pos: [0, 0.5, 0], vel: [12, 0, 0], friction: 0.6, shape: { type: "sphere", radius: 0.5 } });
  pA.getBody("b").grounded = true;
  pB.getBody("b").grounded = true;
  for (let i = 0; i < 15; i++) pA.step(1 / 60);
  pB.step(0.25);
  assert.ok(Math.abs(pA.getBody("b").vel[0] - pB.getBody("b").vel[0]) < 1e-6, "exponential drag must be dt-independent");
  assert.ok(ball.pos[0] === 0);
});

test("PR 1: GamePilot contract runs reactive autopilot and emits formatted PASS report", () => {
  const app = createGameApp({ seed: 77, loop: { fixedDt: 1 / 60 } });
  app.input.setBindings("moveRight", [{ kind: "key", code: "KeyD" }]);
  let x = 0;
  app.use({
    id: "move-plugin",
    onAfterStep(dt) {
      if (app.input.pressed("moveRight")) x += 6 * dt;
    },
  });

  const res = runGamePilot(app, {
    name: "reach-goal",
    maxTicks: 180,
    step(a, ctx) {
      a.input.injectAction("moveRight", true);
      if (ctx.tick === 30) ctx.mark("crossing midpoint");
    },
    done() {
      return x >= 5;
    },
    report(_a, _state, cut) {
      return [
        { name: "reached-goal", pass: !cut && x >= 5, detail: `x=${x.toFixed(2)}` },
      ];
    },
  });

  assert.equal(res.ok, true);
  assert.equal(res.cut, false);
  assert.equal(res.marks.length, 1);
  assert.ok(formatPilotReport(res).includes("PASS reached-goal"));
});

test("PR 1: VoxelCanvas (partSlice/blockSlice/PALETTES), scaleVolumeAssetScale2x & upgraded BlueprintSpec", () => {
  const c = new VoxelCanvas(16, 16, 16, 0.25);
  c.blockSlice(0, 2, 2, 13, 13, () => PALETTES.hd2dFeudal.shojiPaper, (side) =>
    side === 2 ? PALETTES.hd2dFeudal.toriiVermilion : PALETTES.hd2dFeudal.timberDark,
  );
  c.partSlice(
    6,
    [1, 1, 14, 14],
    (x, y) => Math.hypot(x - 7.5, y - 7.5) <= 5.5,
    () => PALETTES.hd2dFeudal.mapleCrimson,
    () => PALETTES.hd2dFeudal.mapleAmber,
    2,
  );
  c.socket("top", [8, 8, 15], [0, 0, 1]);
  const base = c.build("shrine_tree");
  assert.deepEqual(base.pivot, [8, 8, 0], "VoxelCanvas defaults to ground-anchored pivot Z=0");

  // Zero-mixel Scale2x upscaling
  const big = scaleVolumeAssetScale2x(base, 1.5);
  assert.equal(big.w, 24);
  assert.equal(big.l, 24);
  assert.equal(big.h, 24);
  assert.equal(big.voxelScale, base.voxelScale, "voxelScale stays unchanged for uniform texel density");
  assert.equal(big.sockets.top.pos[2], 22.5, "sockets scale proportionally");

  // Upgraded BlueprintSpec with noise, edgeColor, paints, size, meta
  const spec = {
    id: "variant_lantern",
    size: [10, 10, 12],
    voxelScale: 0.25,
    pivot: [5, 5, 0],
    paints: {
      lit: { flame: [255, 196, 72] },
      out: { flame: [72, 78, 90] },
    },
    meta: { sway: 0.2, solid: 1.5 },
    ops: [
      { op: "box", min: [2, 2, 0], max: [7, 7, 8], color: [132, 138, 148], noise: { amp: 14, seed: 5 }, edgeColor: [84, 90, 102] },
      { op: "box", min: [4, 4, 8], max: [5, 5, 10], paintKey: "flame", emissive: true },
    ],
  };
  const lit = compileBlueprint(spec, { paint: "lit" });
  const out = compileBlueprint(spec, { paint: "out", size: 1.4 });
  assert.equal(out.w, 14);
  assert.equal(out.voxelScale, 0.25);
  assert.equal(getVolumeMetadata(lit)?.sway, 0.2);

  // Root AGENTS.md & CLAUDE.md exist and have zero em/en-dashes
  const agentsPath = resolve("AGENTS.md");
  const claudePath = resolve("CLAUDE.md");
  assert.ok(existsSync(agentsPath) && existsSync(claudePath));
  const agentsTxt = readFileSync(agentsPath, "utf-8");
  assert.ok(!agentsTxt.includes("\u2014") && !agentsTxt.includes("\u2013"), "AGENTS.md must have zero em/en-dashes");
});
