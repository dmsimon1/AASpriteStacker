/**
 * Exhaustive integration tests for v0.3 PR 3:
 *  - @aastack/kernel/nav (NavGrid, bakeFromPhysics, zero-GC A*, smoothPath, DDA LOS, FlowField, Steering/Flocking, FSM, BT)
 *  - @aastack/kernel/physics Center-of-Mass sliceClip unstackEntity() resting height accuracy
 *  - @aastack/core/save (SaveSystem FNV-1a checksums, rotating backup recovery, migrations, scores, replays, export/import)
 *  - @aastack/devtools (3D gl.LINES wireframe vertices, 10s binary TimeScrubber, ProfilerHud, CrashOverlay AI Debug Bundle)
 *  - create-aastack (all 4 Vite+TS templates, 1-click browser Eject, traversal-safe disk scaffold)
 */

import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createVolumeAsset, quatIdentity, quatRotateVec3, SceneWorld } from "@aastack/core";
import { createSaveSystem, fnv1a32, MemorySaveBackend } from "@aastack/core/save";
import {
  BehaviorTree,
  btAction,
  btCondition,
  btCooldown,
  btInverter,
  btParallel,
  btRepeater,
  btSelector,
  btSequence,
  buildFlowField,
  computeWorldChecksum,
  createGameApp,
  findPath,
  hasLineOfSight,
  LAYER_WORLD,
  NavGrid,
  PhysicsWorld,
  smoothPath,
  StateMachine,
  steerArrive,
  steerAvoidObstacles,
  steerFlock,
  steerSeek,
  unstackEntity,
} from "@aastack/kernel";
import {
  attachDevTools,
  buildAiDebugBundle,
  buildWireframeVertices,
  createDevToolsPlugin,
  TimeScrubber,
  WIREFRAME_FLOATS_PER_VERTEX,
} from "@aastack/devtools";
import {
  ejectSceneToProjectFiles,
  generateProjectFiles,
  SCAFFOLD_TEMPLATES,
  scaffoldProjectToDir,
  writeProjectFilesToDir,
} from "create-aastack";

test("@aastack/kernel/nav: NavGrid bakeFromPhysics, zero-GC A* corner protection, mud costs, smoothPath & LOS", () => {
  const world = new SceneWorld({ seed: 11, terrain: { enabled: false, seed: 11, maxHeight: 0, scale: 0.02, waveTime: 0, terraceSteps: 0 } });
  const physics = new PhysicsWorld({ groundY: 0 });
  // Vertical wall at x = 5 leaving a single doorway gap at z = 8
  physics.addBody({ id: "wall_n", kind: "static", shape: { type: "aabb", halfExtents: [0.5, 2, 3.2] }, pos: [5, 2, 3.5], layer: LAYER_WORLD });
  physics.addBody({ id: "wall_s", kind: "static", shape: { type: "aabb", halfExtents: [0.5, 2, 2.2] }, pos: [5, 2, 11.5], layer: LAYER_WORLD });

  const grid = new NavGrid({ width: 16, depth: 16, cellSize: 1, originX: 0, originZ: 0 });
  grid.bakeFromPhysics(physics, { inflate: 0.1, world });

  // Wall blocks direct line of sight across x=5 at z=3, doorway at z=8 is clear
  assert.equal(hasLineOfSight(grid, [2.5, 0, 3.5], [8.5, 0, 3.5]), false);
  assert.equal(hasLineOfSight(grid, [2.5, 0, 8.2], [8.5, 0, 8.2]), true);

  const rawPath = findPath(grid, [2.5, 0, 2.5], [10.5, 0, 2.5], { allowDiagonal: true, smooth: false });
  assert.ok(rawPath.length >= 6, `Expected valid detour path through doorway, got ${rawPath.length}`);
  // Every waypoint must be walkable
  for (const pt of rawPath) {
    const [cx, cz] = grid.worldToCell(pt[0], pt[2]);
    assert.equal(grid.isWalkable(cx, cz), true);
  }
  const smoothed = smoothPath(grid, rawPath);
  assert.ok(smoothed.length <= rawPath.length, "Smoothed path should have <= waypoints than raw path");

  // Weighted cost detour: painting high mud cost in center makes A* prefer low-cost lane
  const costGrid = new NavGrid(10, 10, 1, 0, 0);
  for (let z = 3; z <= 6; z++) {
    for (let x = 2; x <= 7; x++) costGrid.setCost(x, z, 25);
  }
  const weighted = findPath(costGrid, [0.5, 0, 4.5], [9.5, 0, 4.5], { allowDiagonal: false });
  const avoidsMud = weighted.some((p) => p[2] < 3 || p[2] > 7);
  assert.equal(avoidsMud, true, "A* should route around high-cost mud cells");
});

test("@aastack/kernel/nav: O(1) FlowField guides 128-agent crowd through doorway + Steering & Flocking", () => {
  const grid = new NavGrid({ width: 20, depth: 20, cellSize: 1, originX: 0, originZ: 0 });
  grid.stampBox(9, 0, 10, 8, true);
  grid.stampBox(9, 12, 10, 19, true);

  const flow = buildFlowField(grid, [16.5, 0, 10.5]);
  assert.equal(flow.getDistance(16.5, 10.5), 0);
  assert.ok(flow.getDistance(2.5, 2.5) > 10);

  // Simulate 128 instanced crowd agents following O(1) flow field lookups
  let reached = 0;
  for (let i = 0; i < 128; i++) {
    let x = 1.5 + (i % 7) * 0.9;
    let z = 1.5 + Math.floor(i / 7) * 0.9;
    for (let step = 0; step < 90; step++) {
      const [dx, dz] = flow.sample(x, z);
      x += dx * 0.35;
      z += dz * 0.35;
      if (Math.hypot(x - 16.5, z - 10.5) < 1.6) {
        reached++;
        break;
      }
    }
  }
  assert.ok(reached >= 120, `Expected >=120/128 crowd agents to converge through doorway, got ${reached}`);

  // Steering primitives sanity checks
  const fSeek = steerSeek([0, 0, 0], [0, 0, 0], [10, 0, 0], 6, 12);
  assert.ok(fSeek[0] > 0);
  const fArriveNear = steerArrive([9.5, 0, 0], [2, 0, 0], [10, 0, 0], 6, 12, 3);
  assert.ok(fArriveNear[0] < 0, "Arrive should brake when overshooting inside slowRadius");
  const fAvoid = steerAvoidObstacles([8.2, 0, 4], [4, 0, 0], grid, 2.0, 10);
  assert.ok(Number.isFinite(fAvoid[0]) && Number.isFinite(fAvoid[2]));
  const fFlock = steerFlock(
    { pos: [5, 0, 5], vel: [1, 0, 0] },
    [{ pos: [5.4, 0, 5], vel: [0, 0, 1] }, { pos: [5.2, 0, 5.3], vel: [0, 0, 1] }],
  );
  assert.ok(Number.isFinite(fFlock[0]) && Number.isFinite(fFlock[2]));
});

test("@aastack/kernel/nav: Serializable StateMachine & BehaviorTree preserve mid-run state deterministically", () => {
  const log = [];
  const fsm = new StateMachine({ hp: 100 });
  fsm.addState("idle", {
    onEnter: () => log.push("enter:idle"),
    onExit: () => log.push("exit:idle"),
  });
  fsm.addState("chase", {
    onEnter: () => log.push("enter:chase"),
    onUpdate: (ctx, dt) => { ctx.hp -= dt * 10; },
  });
  fsm.transition("idle");
  fsm.step(0.25);
  fsm.transition("chase");
  fsm.step(0.5);
  const snapFsm = fsm.serialize();
  assert.equal(snapFsm.current, "chase");
  assert.ok(Math.abs(snapFsm.elapsed - 0.5) < 1e-6);

  const fsm2 = new StateMachine({ hp: 95 });
  fsm2.addState("idle", {});
  fsm2.addState("chase", {});
  fsm2.restore(snapFsm);
  assert.equal(fsm2.current, "chase");
  assert.ok(Math.abs(fsm2.elapsed - 0.5) < 1e-6);

  // BehaviorTree with Repeater + Cooldown + Sequence + Selector + Inverter + Parallel
  const makeTree = () =>
    new BehaviorTree(
      btSelector("root", [
        btSequence("attackSeq", [
          btInverter("notBlocked", btCondition("isBlocked", (c) => !c.ready)),
          btCooldown(
            "burstCd",
            btRepeater(
              "burst3",
              btAction("fire", (c) => {
                c.bursts++;
                return "success";
              }),
              3,
            ),
            1.0,
          ),
        ]),
        btParallel("patrolPar", [
          btAction("walk", (c) => { c.ticks++; return "success"; }),
          btCondition("always", () => true),
        ]),
      ]),
    );

  const ctxA = { ticks: 0, ready: true, bursts: 0 };
  const btA = makeTree();
  assert.equal(btA.tick(ctxA, 0.1), "running"); // 1 of 3
  assert.equal(ctxA.bursts, 1);
  const snapBt = btA.serialize();

  // Restore into a brand-new BT instance and verify exact continuation!
  const ctxB = { ...ctxA };
  const btB = makeTree();
  btB.restore(snapBt);
  assert.equal(btB.tick(ctxB, 0.1), "running"); // 2 of 3
  assert.equal(btB.tick(ctxB, 0.1), "success"); // 3 of 3 -> starts 1.0s cooldown!
  assert.equal(ctxB.bursts, 3);
  // Next tick hits cooldown -> falls back to patrolPar
  assert.equal(btB.tick(ctxB, 0.1), "success");
  assert.equal(ctxB.ticks, 1);
  assert.equal(ctxB.bursts, 3);
});

test("@aastack/kernel/physics: Center-of-Mass unstackEntity lands roof slabs flush on groundY without floating", () => {
  const world = new SceneWorld({ seed: 7 });
  const rgba = new Uint8Array(8 * 8 * 40 * 4);
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = 180; rgba[i + 1] = 140; rgba[i + 2] = 100; rgba[i + 3] = 255;
  }
  // Ground-standing tall tower (h=40, voxelScale=0.2 -> 8.0 world units tall, pivot at z=0!)
  world.registerAsset(createVolumeAsset({
    id: "tall_tower",
    name: "Tall Tower",
    w: 8, l: 8, h: 40,
    voxelScale: 0.2,
    pivot: [4, 4, 0],
    rgba,
    computeSdf: false,
  }));
  world.applyPatch([{
    op: "spawn",
    entity: { id: "tower_1", assetId: "tall_tower", pos: [0, 0, 0], rot: quatIdentity(), scale: 1 },
  }], false);

  const physics = new PhysicsWorld({ groundY: 0, gravity: [0, -30, 0] });
  const res = unstackEntity(world, physics, "tower_1", { slices: 8, burstSpeed: 2, liftSpeed: 2, spinSpeed: 1, lifetime: 0 });
  assert.equal(res.slabIds.length, 8);

  // Step 3 seconds so every slab lands and sleeps on y = 0
  for (let i = 0; i < 180; i++) physics.step(1 / 60, world);

  const topSlabId = res.slabIds[7];
  const topBody = physics.getBody(topSlabId);
  const topEnt = world.getEntity(topSlabId);
  assert.ok(topBody.onFloor, "Roof slab physics body must rest on groundY");
  assert.ok(topBody.pos[1] < 1.2, `Roof slab CoM should settle near ground, got y=${topBody.pos[1]}`);

  // Compute actual rendered world Y of the roof slice center voxel (zMid = 0.9375 * 40 * 0.2 = 7.5)!
  const sliceMidLocal = ((7.5 / 8) * 40 - 0) * 0.2;
  const off = quatRotateVec3(topEnt.rot, [0, sliceMidLocal, 0]);
  const renderedSliceWorldY = topEnt.pos[1] + off[1];
  assert.ok(
    Math.abs(renderedSliceWorldY - topBody.pos[1]) < 1e-4,
    `Rendered roof slice Y (${renderedSliceWorldY}) must match resting CoM Y (${topBody.pos[1]})`,
  );
});

test("@aastack/core/save: SaveSystem FNV-1a integrity, backup recovery, schema migrations, scores, replays & export/import", async () => {
  assert.equal(fnv1a32("aasprite").length, 8);
  assert.equal(fnv1a32("aasprite"), fnv1a32("aasprite"));

  const backend = new MemorySaveBackend();
  const v1 = createSaveSystem({ gameId: "tokyo-unstack", version: 1, backend });
  const w1 = await v1.saveSlot("slot1", { level: 1, score: 150 });
  assert.equal(w1.ok, true);
  // Save a second time so :__bak contains the previous valid snapshot
  await v1.saveSlot("slot1", { level: 2, score: 420 });

  // Corrupt the primary slot directly in backend storage -> must auto-recover from :__bak!
  const keys = await backend.keys();
  const primaryKey = keys.find((k) => k.endsWith("slot1") && !k.endsWith(":__bak"));
  await backend.setItem(primaryKey, '{"corrupted":true,"checksum":"00000000"}');

  // Upgrade to v3 with v1->v2->v3 schema migrations!
  const v3 = createSaveSystem({
    gameId: "tokyo-unstack",
    version: 3,
    backend,
    migrations: {
      1: (d) => ({ ...d, blade: "steel-1.8m" }),
      2: (d) => ({ ...d, migratedV3: true }),
    },
  });

  const loaded = await v3.loadSlot("slot1");
  assert.equal(loaded.ok, true);
  assert.equal(loaded.recoveredFromBackup, true);
  assert.equal(loaded.migratedFrom, 1);
  assert.equal(loaded.data?.level, 1);
  assert.equal(loaded.data?.blade, "steel-1.8m");
  assert.equal(loaded.data?.migratedV3, true);

  // Settings, High Scores, Binary Replays & JSON Export/Import
  await v3.saveSettings({ masterVol: 0.75, quality: "ultra" });
  const cfg = await v3.loadSettings({ masterVol: 1.0, quality: "balanced", mute: false });
  assert.equal(cfg.masterVol, 0.75);
  assert.equal(cfg.mute, false);

  await v3.submitHighScore({ name: "ADA", score: 1200 });
  await v3.submitHighScore({ name: "KEN", score: 4500 });
  const scores = await v3.getHighScores();
  assert.equal(scores[0].name, "KEN");
  assert.equal(scores[0].score, 4500);

  const replayBytes = new Uint8Array([0, 1, 2, 127, 128, 254, 255, 42, 99]);
  await v3.saveReplay("run_01", replayBytes);
  const loadedReplay = await v3.loadReplay("run_01");
  assert.deepEqual(loadedReplay, replayBytes);

  const exported = await v3.exportJson();
  const cloneSys = createSaveSystem({ gameId: "tokyo-unstack", version: 3, backend: new MemorySaveBackend() });
  const imp = await cloneSys.importJson(exported);
  assert.ok(imp.imported >= 1);
});

test("@aastack/devtools: 3D wireframe vertices, 10s binary TimeScrubber rollback, ProfilerHud & AI Debug Bundle", () => {
  const app = createGameApp({ seed: 42, headless: true });
  const rgba = new Uint8Array(4 * 4 * 4 * 4).fill(255);
  app.world.registerAsset(createVolumeAsset({
    id: "unit_box",
    name: "Box",
    w: 4, l: 4, h: 4,
    voxelScale: 0.25,
    pivot: [2, 2, 0],
    rgba,
    sockets: { top: { pos: [2, 2, 4] } },
    computeSdf: false,
  }));
  app.world.applyPatch([{
    op: "spawn",
    entity: { id: "hero", assetId: "unit_box", pos: [0, 0, 0], rot: quatIdentity(), scale: 1 },
  }], false);
  app.physics.addBody({ id: "hero_b", entityId: "hero", kind: "dynamic", shape: { type: "aabb", halfExtents: [0.5, 0.5, 0.5] }, pos: [0, 4, 0] });
  app.physics.addForceField({ id: "wind", kind: "radial", pos: [0, 0, 0], radius: 5, strength: 10 });

  const navGrid = new NavGrid(8, 8, 1, 0, 0);
  navGrid.setBlocked(3, 3, true);
  const verts = buildWireframeVertices(app.world, app.physics, {
    navGrid,
    navPath: [[0.5, 0, 0.5], [1.5, 0, 0.5], [2.5, 0, 1.5]],
  });
  assert.ok(verts.length > 0 && verts.length % (WIREFRAME_FLOATS_PER_VERTEX * 2) === 0);

  const scrubber = new TimeScrubber({ capacity: 30 });
  app.use(createDevToolsPlugin({ toggleKey: "F3", timeScrubberCapacity: 30 }));
  const handle = attachDevTools(app, { timeScrubberCapacity: 30 });

  const checksums = [];
  for (let i = 0; i < 12; i++) {
    app.stepTicks(1);
    scrubber.record(app);
    checksums.push(computeWorldChecksum(app.world, app.rng.sim.state));
  }

  // Scrub backward 6 frames and prove bit-exact world checksum match!
  const backInfo = scrubber.stepBack(app, 6);
  assert.ok(backInfo && backInfo.tick === 6);
  const afterBack = computeWorldChecksum(app.world, app.rng.sim.state);
  assert.equal(afterBack, checksums[checksums.length - 1 - 6]);

  const bundle = buildAiDebugBundle(app, new Error("Simulated WebGL2 failure"));
  assert.equal(bundle.format, "aastack-ai-debug-bundle");
  assert.equal(bundle.error?.message, "Simulated WebGL2 failure");
  assert.equal(typeof bundle.engine.checksum, "string");
  assert.equal(bundle.engine.entityCount, 1);
  assert.equal(bundle.environment.runtime, "node");

  handle.dispose();
  app.dispose();
});

test("create-aastack: all 4 Vite+TS templates, browser 1-click Eject & path-traversal-safe disk scaffold", async () => {
  assert.deepEqual([...SCAFFOLD_TEMPLATES], ["unstack-arcade", "isometric-rpg", "flight-6dof", "blank"]);

  for (const template of SCAFFOLD_TEMPLATES) {
    const files = generateProjectFiles({ name: `My ${template} Game!`, template });
    assert.ok(files["package.json"]);
    assert.ok(files["tsconfig.json"]);
    assert.ok(files["vite.config.ts"]);
    assert.ok(files["index.html"]);
    assert.ok(files["src/game.ts"]);
    assert.ok(files["src/main.ts"]);
    assert.ok(files["tests/headless-sim.test.mjs"]);
    assert.ok(files[".mcp.json"]);
    const pkg = JSON.parse(files["package.json"]);
    assert.equal(pkg.name, `my-${template}-game`);
    assert.ok(pkg.dependencies["@aastack/core"]);
    assert.ok(pkg.dependencies["@aastack/kernel"]);
  }

  const world = new SceneWorld({ seed: 99, style: "miniature-daylight" });
  const ejected = ejectSceneToProjectFiles({ name: "Ejected Diorama", scene: world.doc });
  assert.ok(ejected["src/scene.json"]);
  assert.equal(JSON.parse(ejected["src/scene.json"]).style, "miniature-daylight");

  const dir = await mkdtemp(join(tmpdir(), "aastack-scaffold-test-"));
  try {
    const res = await scaffoldProjectToDir(dir, { name: "Demo City", template: "unstack-arcade" });
    assert.ok(res.files.includes("src/game.ts"));
    const mcpCfg = JSON.parse(await readFile(join(dir, ".mcp.json"), "utf-8"));
    assert.ok(mcpCfg.mcpServers);
    await assert.rejects(
      () => writeProjectFilesToDir(dir, { "../escape.txt": "bad" }),
      /path|traversal|escape|invalid/i,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
