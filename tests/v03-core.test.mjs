import test from "node:test";
import assert from "node:assert/strict";

import * as sim from "../packages/core/dist/sim.js";
import { computeViewportLayout } from "../packages/core/dist/viewport.js";
import { AssetManager, normalizeTilemap } from "../packages/core/dist/assets.js";
import { collectVolumeTransferables, createVolumeWorkerPool } from "../packages/core/dist/worker.js";
import { compileBlueprint } from "../packages/blueprint/dist/index.js";
import { lintVolumeAsset, validateBlueprintSpec, validateScenePatchOps } from "../packages/bridge/dist/index.js";

test("@aastack/core/sim loads cleanly in pure Node with zero DOM globals and provides math helpers", () => {
  assert.equal(typeof sim.SceneWorld, "function");
  assert.equal(typeof sim.quatSlerp, "function");
  assert.equal(typeof sim.projectWorldPoint, "function");
  assert.equal(typeof sim.parseVox, "function");
  assert.equal(typeof sim.SpriteStackAnimator, "function");

  // quatFromLookRotation aligns local -Z forward to target direction
  const qLeft = sim.quatFromLookRotation([-1, 0, 0]);
  const rotated = sim.quatRotateVec3(qLeft, [0, 0, -1]);
  assert.ok(Math.abs(rotated[0] + 1) < 1e-5 && Math.abs(rotated[1]) < 1e-5 && Math.abs(rotated[2]) < 1e-5);

  // quatConjugate inverts rotation
  const inv = sim.quatMul(qLeft, sim.quatConjugate(qLeft));
  assert.ok(Math.abs(inv[3] - 1) < 1e-5 && Math.hypot(inv[0], inv[1], inv[2]) < 1e-5);

  // quatSlerp midpoint between 0 and 90 deg yaw is 45 deg yaw
  const q0 = sim.quatIdentity();
  const q90 = sim.quatFromAxisAngle([0, 1, 0], Math.PI / 2);
  const q45 = sim.quatSlerp(q0, q90, 0.5);
  const midFwd = sim.quatRotateVec3(q45, [0, 0, -1]);
  assert.ok(Math.abs(midFwd[0] + Math.SQRT1_2) < 1e-5 && Math.abs(midFwd[2] + Math.SQRT1_2) < 1e-5);

  // damp and dampAngle handle wrap-around cleanly
  assert.ok(sim.damp(0, 10, 5, 0.1) > 3 && sim.damp(0, 10, 5, 0.1) < 5);
  const ang = sim.dampAngle(Math.PI - 0.1, -Math.PI + 0.1, 10, 0.1);
  assert.ok(ang > Math.PI - 0.1, "dampAngle takes shortest arc across +/-PI seam");

  // vec3ClampLen and normalizeScale3
  const clamped = sim.vec3ClampLen([3, 4, 0], 2.5);
  assert.ok(Math.abs(sim.vec3Len(clamped) - 2.5) < 1e-5);
  assert.deepEqual(sim.normalizeScale3(2), [2, 2, 2]);
  assert.deepEqual(sim.normalizeScale3([1, 2, 3]), [1, 2, 3]);
});

test("Behind-camera perspective projection returns visible=false and projectWorldPoint clamps cleanly", () => {
  const cam = {
    mode: "free",
    pos: [0, 5, 20],
    target: [0, 5, 0],
    up: [0, 1, 0],
    fovDeg: 60,
    orthoSize: 10,
    near: 0.5,
    far: 200,
  };
  const W = 800, H = 600;
  const inFront = sim.projectWorldToScreen([0, 5, 0], cam, W, H);
  assert.equal(inFront.visible, true);
  assert.ok(Math.abs(inFront.x - 400) < 1 && Math.abs(inFront.y - 300) < 1);

  // Point strictly behind camera (+Z > 20 while looking toward -Z) MUST NOT mirror as visible
  const behind = sim.projectWorldToScreen([0, 5, 40], cam, W, H);
  assert.equal(behind.visible, false);

  // Zero-alloc projectWorldPoint reuse + edge clamping for off-screen and behind-camera targets
  const vp = sim.computeCameraViewProj(cam, W / H);
  const out = sim.projectWorldPoint([0, 5, 0], vp, W, H, 24);
  assert.equal(out.inFront, true);
  assert.equal(out.inView, true);

  // Far right off-screen point clamps to right edge (W - 24)
  const sameRef = sim.projectWorldPoint([60, 5, 0], vp, W, H, 24, out);
  assert.equal(sameRef, out);
  assert.equal(out.inFront, true);
  assert.equal(out.inView, false);
  assert.ok(Math.abs(out.edgeX - (W - 24)) < 1e-3);

  // Behind camera & to the right (+X, behind +Z) should clamp to right/bottom edge, not mirror left
  sim.projectWorldPoint([12, 5, 35], vp, W, H, 24, out);
  assert.equal(out.inFront, false);
  assert.equal(out.inView, false);
  assert.ok(out.edgeX > W * 0.5, `expected behind-right target edgeX > center, got ${out.edgeX}`);
});

test("SceneWorld O(1) index, SocketDef.rot, non-uniform scale normals, sliceClip raycast, and safe parent removal", () => {
  const world = new sim.SceneWorld({ seed: 11 });
  const cube = compileBlueprint({
    id: "unit-cube",
    size: [10, 10, 10],
    voxelScale: 1,
    pivot: [5, 5, 0],
    ops: [{ op: "box", min: [0, 0, 0], max: [9, 9, 9], color: [200, 100, 80] }],
    sockets: {
      turret: {
        pos: [5, 5, 10],
        rot: sim.quatFromAxisAngle([0, 1, 0], Math.PI / 2),
      },
    },
  });
  world.registerAsset(cube);

  // Spawn parent with non-uniform scale + child on rotated socket
  world.applyPatch([
    {
      op: "spawn",
      entity: {
        id: "parent",
        assetId: "unit-cube",
        pos: [10, 0, 0],
        rot: sim.quatIdentity(),
        scale: [2, 1, 1],
        tag: "vehicle",
      },
    },
    {
      op: "spawn",
      entity: {
        id: "child",
        assetId: "unit-cube",
        pos: [0, 0, -4],
        rot: sim.quatIdentity(),
        scale: 1,
        parentId: "parent",
        parentSocket: "turret",
        tag: "weapon",
      },
    },
  ]);

  // Direct array push coherence check on O(1) entityIndex
  world.doc.entities.push({
    id: "direct_push",
    assetId: "unit-cube",
    pos: [50, 0, 0],
    rot: sim.quatIdentity(),
    scale: 1,
    tag: "prop",
  });
  assert.equal(world.getEntity("direct_push")?.id, "direct_push");
  assert.equal(world.getEntitiesByTag("vehicle").length, 1);

  // SocketDef.rot (+90 deg around Y) maps child local [0,0,-4] into parent local [-4, 0, 0] -> world X = 10 + (-4)*2 = 2
  const childM = world.getEntityWorldMatrix("child");
  assert.ok(Math.abs(childM[12] - 2) < 1e-4, `expected child world X=2, got ${childM[12]}`);
  assert.ok(Math.abs(childM[13] - 10) < 1e-4, `expected child world Y=10, got ${childM[13]}`);

  // Raycast honors sliceClip: hide top half (z in [0..0.4]), ray at y=7 should MISS parent
  world.applyPatch([{ op: "updateEntity", entityId: "parent", patch: { sliceClip: [0, 0.4] } }], false);
  const missTop = world.raycastEntities([10, 7.5, 25], [0, 0, -1], 100, { ignoreIds: ["child"] });
  assert.equal(missTop, null, "clipped top slices must not be hit by raycast");

  const hitBot = world.raycastEntities([10, 2.0, 25], [0, 0, -1], 100, { tag: "vehicle" });
  assert.ok(hitBot && hitBot.entityId === "parent");
  assert.ok(hitBot.normal[2] > 0.99, `expected +Z front face normal, got ${hitBot.normal}`);

  // Non-cascade remove detaches child cleanly at its world position instead of teleporting to [0,0,0]
  world.applyPatch([{ op: "remove", entityId: "parent" }]);
  assert.equal(world.getEntity("parent"), undefined);
  const detached = world.getEntity("child");
  assert.ok(detached);
  assert.equal(detached.parentId, undefined);
  assert.ok(Math.abs(detached.pos[0] - 2) < 1e-4 && Math.abs(detached.pos[1] - 10) < 1e-4);

  // Cascade remove deletes parent and grandchildren together
  world.applyPatch([
    { op: "spawn", entity: { id: "root", assetId: "unit-cube", pos: [0, 0, 0], rot: sim.quatIdentity(), scale: 1 } },
    { op: "spawn", entity: { id: "branch", assetId: "unit-cube", pos: [0, 2, 0], rot: sim.quatIdentity(), scale: 1, parentId: "root" } },
    { op: "spawn", entity: { id: "leaf", assetId: "unit-cube", pos: [0, 2, 0], rot: sim.quatIdentity(), scale: 1, parentId: "branch" } },
  ]);
  world.applyPatch([{ op: "remove", entityId: "root", cascade: true }]);
  assert.equal(world.getEntity("root"), undefined);
  assert.equal(world.getEntity("branch"), undefined);
  assert.equal(world.getEntity("leaf"), undefined);

  // unregisterAsset fires onAssetRemove callback
  const removedIds = [];
  const off = world.onAssetRemove((id) => removedIds.push(id));
  assert.equal(world.unregisterAsset("unit-cube"), true);
  assert.deepEqual(removedIds, ["unit-cube"]);
  off();

  // sampleTerrainNormal returns unit vector pointing upward (+Y > 0)
  const n = world.sampleTerrainNormal(12, -8);
  assert.ok(Math.abs(sim.vec3Len(n) - 1) < 1e-5 && n[1] > 0);
});

test("ViewportManager computeViewportLayout covers expand, fit, integer, and cover modes", () => {
  const safe = { top: 44, right: 0, bottom: 34, left: 0 };
  const fit = computeViewportLayout(1280, 900, "fit", 640, 360, 2, safe);
  assert.equal(fit.cssWidth, 1280);
  assert.equal(fit.cssHeight, 720);
  assert.equal(fit.offsetY, 90);
  assert.equal(fit.safeArea.top, 44);

  const integer = computeViewportLayout(1500, 900, "integer", 640, 360, 1);
  assert.equal(integer.scale, 2);
  assert.equal(integer.cssWidth, 1280);
  assert.equal(integer.cssHeight, 720);
  assert.equal(integer.offsetX, 110);

  const cover = computeViewportLayout(1280, 900, "cover", 640, 360, 1);
  assert.equal(cover.scale, 2.5);
  assert.equal(cover.cssWidth, 1280);
  assert.equal(cover.cssHeight, 900);
});

test("AssetManager loads manifests, deduplicates in-flight, tracks ref-counted scopes, and normalizes Tiled & LDtk", async () => {
  const world = new sim.SceneWorld();
  const evicted = [];
  const mockRenderer = { evictAsset: (id) => { evicted.push(id); return true; } };
  let fetchCalls = 0;

  const sampleTiled = {
    width: 3,
    height: 2,
    tilewidth: 16,
    tileheight: 16,
    layers: [
      { type: "tilelayer", name: "ground", width: 3, height: 2, data: [1, 2, 0x80000003, 0, 4, 5], opacity: 1, visible: true },
      {
        type: "objectgroup",
        name: "spawns",
        objects: [{ id: 7, name: "hero", type: "player", x: 16, y: 16, width: 16, height: 16, properties: [{ name: "hp", value: 100 }] }],
      },
    ],
  };

  const sampleLdtk = {
    defaultGridSize: 16,
    levels: [
      {
        pxWid: 48,
        pxHei: 32,
        layerInstances: [
          {
            __identifier: "Tiles",
            __type: "Tiles",
            __gridSize: 16,
            __cWid: 3,
            __cHei: 2,
            gridTiles: [{ px: [16, 0], t: 4 }, { px: [32, 16], t: 9 }],
          },
          {
            __identifier: "Entities",
            __type: "Entities",
            __gridSize: 16,
            __cWid: 3,
            __cHei: 2,
            entityInstances: [
              { iid: "e1", __identifier: "Chest", px: [16, 16], width: 16, height: 16, fieldInstances: [{ __identifier: "gold", __value: 50 }] },
            ],
          },
        ],
      },
    ],
  };

  const manager = new AssetManager({
    world,
    renderer: mockRenderer,
    fetcher: async (url) => {
      fetchCalls++;
      const s = String(url);
      if (s.endsWith("map.tmj")) return new Response(JSON.stringify(sampleTiled), { status: 200 });
      if (s.endsWith("world.ldtk")) return new Response(JSON.stringify(sampleLdtk), { status: 200 });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    },
  });

  manager.acquireScope("level-1");
  const progressEvents = [];
  const entries = [
    {
      id: "kiosk",
      kind: "blueprint",
      spec: {
        id: "kiosk",
        size: [6, 6, 6],
        ops: [{ op: "box", min: [1, 1, 0], max: [4, 4, 4], color: [230, 210, 180] }],
      },
      compiler: (s) => compileBlueprint(s),
    },
    { id: "tiled-map", kind: "tilemap", url: "https://example.test/map.tmj" },
    { id: "ldtk-map", kind: "tilemap", url: "https://example.test/world.ldtk" },
    { id: "config", kind: "json", url: "https://example.test/cfg.json" },
  ];

  // Fire two overlapping manifest loads to verify in-flight deduplication
  const [r1, r2] = await Promise.all([
    manager.loadManifest(entries, { scope: "level-1", concurrency: 2, onProgress: (p) => progressEvents.push(p) }),
    manager.loadManifest(entries, { scope: "level-1", concurrency: 2 }),
  ]);

  assert.equal(fetchCalls, 3, "in-flight deduplication ensures each URL is fetched exactly once");
  assert.equal(progressEvents.length, 4);
  assert.equal(progressEvents[3].fraction, 1);
  assert.ok(world.getAsset("kiosk"));
  assert.equal(r1.get("kiosk"), r2.get("kiosk"));

  const tiled = manager.get("tiled-map");
  assert.equal(tiled.sourceFormat, "tiled");
  assert.equal(tiled.layers[0].tiles[2], 3, "Tiled flip bits stripped to clean tile GID");
  assert.equal(tiled.objects[0].properties.hp, 100);

  const ldtk = normalizeTilemap(sampleLdtk);
  assert.equal(ldtk.sourceFormat, "ldtk");
  assert.equal(ldtk.layers[0].tiles[1], 5);
  assert.equal(ldtk.layers[0].tiles[5], 10);
  assert.equal(ldtk.objects[0].properties.gold, 50);

  // Releasing level-1 unregisters volume assets & evicts from renderer
  const evictedCount = manager.releaseScope("level-1");
  assert.equal(evictedCount, 4);
  assert.equal(world.getAsset("kiosk"), undefined);
  assert.deepEqual(evicted, ["kiosk"]);
  manager.dispose();
});

test("VolumeWorkerPool runs transparently in Node sync mode and deduplicates transferables", async () => {
  const pool = createVolumeWorkerPool({ maxWorkers: 2 });
  assert.equal(pool.mode, "sync");

  const w = 4, l = 4, h = 2;
  const strip = new Uint8Array(w * h * l * 4);
  for (let i = 0; i < strip.length; i += 4) {
    strip[i] = 220; strip[i + 1] = 80; strip[i + 2] = 60; strip[i + 3] = 255;
  }
  const asset = await pool.compileSliceStrip(strip, w * h, l, { id: "worker-strip", slices: h });
  assert.equal(asset.w, 4);
  assert.equal(asset.l, 4);
  assert.equal(asset.h, 2);

  const xfer = collectVolumeTransferables(asset);
  assert.ok(xfer.length >= 4);
  assert.equal(new Set(xfer).size, xfer.length, "transferable buffers must be deduplicated");
  pool.dispose();
});

test("@aastack/blueprint sliceGrid compiles layered ASCII miniature sprites and passes validator & linter", () => {
  const spec = {
    id: "mini-ramen-stall",
    name: "Miniature Ramen Stall",
    size: [10, 10, 10],
    voxelScale: 0.25,
    pivot: [5, 5, 0],
    ops: [
      {
        op: "sliceGrid",
        palette: {
          W: [242, 236, 224],
          C: [180, 118, 72],
          R: [204, 68, 56],
          L: [255, 214, 102],
          T: [68, 74, 86],
        },
        emissiveKeys: ["L"],
        offset: [2, 2, 0],
        slices: [
          {
            z: 0,
            repeat: 3,
            rows: [
              "WWWWWW",
              "WCCCCW",
              "W....W",
              "W....W",
              "WCCCCW",
              "WW..WW",
            ],
          },
          {
            repeat: 2,
            rows: [
              "RRRRRR",
              "RRRRRR",
              "WWLLWW",
              "WWWWWW",
              "WWWWWW",
              "RRRRRR",
            ],
          },
          {
            repeat: 2,
            rows: [
              "TTTTTT",
              "TTTTTT",
              "TTTTTT",
              "TTTTTT",
              "TTTTTT",
              "TTTTTT",
            ],
          },
        ],
      },
    ],
    sockets: {
      lantern: { pos: [5, 5, 4] },
    },
  };

  const valDiags = validateBlueprintSpec(spec);
  assert.equal(valDiags.filter((d) => d.severity === "error").length, 0, JSON.stringify(valDiags));

  const asset = compileBlueprint(spec);
  assert.equal(asset.w, 10);
  assert.equal(asset.h, 10);

  // Check emissive lantern voxels at z=3..4
  let emisCount = 0;
  for (let i = 0; i < asset.emisU8.length; i++) if (asset.emisU8[i] >= 200) emisCount++;
  assert.ok(emisCount >= 4, `expected glowing lantern voxels, got ${emisCount}`);

  // Check doorway gap at z=0, row 5 (flipY=true -> y=offsetY+0=2), cols 2..3 (x=4..5) is open air!
  const doorIdx = 0 * (10 * 10) + 2 * 10 + 4;
  assert.ok(asset.rgba[doorIdx * 4 + 3] < 128, "doorway cells '.' must remain open air");

  // 3D Geometric Linter must report ok=true and 0 errors (single connected building, valid socket)
  const lint = lintVolumeAsset(asset);
  assert.equal(lint.ok, true, JSON.stringify(lint.diagnostics));
  assert.equal(lint.diagnostics.filter((d) => d.severity === "error").length, 0, JSON.stringify(lint.diagnostics));

  // Scene patch validator accepts miniature-daylight + non-uniform scale
  const patchDiags = validateScenePatchOps([
    { op: "set", path: "style", value: "miniature-daylight" },
    {
      op: "spawn",
      entity: {
        id: "stall_1",
        assetId: "mini-ramen-stall",
        pos: [0, 0, 0],
        rot: [0, 0, 0, 1],
        scale: [1.2, 1.0, 1.0],
        bend: [0.5, 0],
        tint: [255, 240, 230, 0],
      },
    },
  ]);
  assert.equal(patchDiags.length, 0, JSON.stringify(patchDiags));
});
