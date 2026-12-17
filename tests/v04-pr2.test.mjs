import test from "node:test";
import assert from "node:assert/strict";

import {
  SceneWorld,
  quatIdentity,
  computeCameraViewProj,
  createIsometricCamera,
  sampleWindGust,
  sampleWindAndPushers,
  createDefaultWind,
  packVolumeAtlas,
  buildOccupancyMips3D,
  packAoIntoAlpha,
} from "../packages/core/dist/sim.js";
import {
  binLightsToTiles,
  computeSunLightViewProj,
  LIGHT_TILE_SIZE,
  MAX_TILED_LIGHTS,
} from "../packages/core/dist/gpu-lighting.js";
import {
  buildFoliageSliceMeshData,
  packFoliageTufts,
} from "../packages/core/dist/gpu-foliage.js";
import {
  packBillboards,
  billboardShapeToId,
} from "../packages/core/dist/gpu-billboards.js";
import { VoxelCanvas, PALETTES } from "../packages/blueprint/dist/index.js";

test("PR 2: Wind gust math, 3D verticalSpan pushers & ground tread parity", () => {
  const wind = { ...createDefaultWind(), strength: 1.0, gustLen: 28, gustSpeed: 10 };
  const g0 = sampleWindGust(0, 0, 0, wind);
  const g1 = sampleWindGust(12, 4, 1.5, wind);
  assert.ok(g0 >= 0 && g0 <= 1.35 && g1 >= 0 && g1 <= 1.35);

  const out = [0, 0, 0, 0];
  // Ground fighter pusher triggers radial lean AND tread near center
  sampleWindAndPushers([1, 0, 0], 0, wind, [{ pos: [0, 0, 0], radius: 3, strength: 1.2, verticalSpan: 3 }], out);
  assert.ok(out[0] > 0.1, `expected +X radial push away from origin, got ${out[0]}`);
  assert.ok(out[3] > 0.25, `expected strong ground tread (scaled by treadCutHeight=0.35), got ${out[3]}`);

  // High helicopter pusher with small verticalSpan does NOT crush ground grass; large verticalSpan DOES
  const noDownwash = [0, 0, 0, 0];
  sampleWindAndPushers([1, 0, 0], 0, { ...wind, strength: 0 }, [{ pos: [0, 12, 0], radius: 6, strength: 1.5, verticalSpan: 4 }], noDownwash);
  assert.equal(noDownwash[2], 0, "verticalSpan gating should ignore high actor outside verticalSpan");

  const withDownwash = [0, 0, 0, 0];
  sampleWindAndPushers([1, 0, 0], 0, { ...wind, strength: 0 }, [{ pos: [0, 12, 0], radius: 6, strength: 1.5, verticalSpan: 20 }], withDownwash);
  assert.ok(withDownwash[2] > 0.3, `rotor downwash with large verticalSpan should press ground foliage, got ${withDownwash[2]}`);
});

test("PR 2: packVolumeAtlas, buildOccupancyMips3D (odd dims) & packAoIntoAlpha", () => {
  const a1 = new VoxelCanvas(7, 5, 3, 0.5).box(0, 0, 0, 6, 4, 2, PALETTES.hd2dFeudal.toriiVermilion).build("a1");
  const a2 = new VoxelCanvas(6, 6, 6, 0.5).box(1, 1, 0, 4, 4, 5, PALETTES.hd2dFeudal.mapleCrimson).build("a2");

  // Occupancy mips handle odd 7x5x3 dimensions without dropping edge voxels
  const mips = buildOccupancyMips3D(a1.rgba, a1.w, a1.l, a1.h);
  assert.deepEqual(mips.mip1Dims, [3, 2, 1]);
  assert.deepEqual(mips.mip2Dims, [1, 1, 1]);
  assert.equal(mips.mip2[3], 255, "odd-dimension solid volume must remain solid in mip2");

  // 7-bit AO packing in alpha is idempotent
  const aoPacked = packAoIntoAlpha(a2);
  assert.equal(aoPacked.aoInAlpha, true);
  const hash1 = aoPacked.hash;
  packAoIntoAlpha(aoPacked);
  assert.equal(aoPacked.hash, hash1, "packAoIntoAlpha must be idempotent");

  // 3D Volume Atlas packing + SceneWorld raycast parity
  const atlas = packVolumeAtlas([a1, a2], { id: "prop_atlas", maxDim: 64, gutter: 1 });
  assert.equal(atlas.views.length, 2);
  assert.equal(atlas.views[0].atlasId, "prop_atlas");
  assert.notDeepEqual(atlas.views[0].atlasOrigin, atlas.views[1].atlasOrigin, "atlas slots must have distinct origins");
  const world = new SceneWorld({ seed: 1 });
  world.registerAsset(atlas.atlasAsset);
  for (const v of atlas.views) world.registerAsset(v);
  world.applyPatch([
    { op: "spawn", entity: { id: "e2", assetId: "a2", pos: [0, 0, -8], rot: quatIdentity(), scale: 1, static: true } },
  ]);
  const hit = world.raycastEntities([0, 1.5, 0], [0, 0, -1], 30);
  assert.ok(hit && hit.entityId === "e2", "raycastEntities works cleanly on atlas-backed views");
});

test("PR 2: binLightsToTiles (255 lights / 8 per tile) & texel-snapped computeSunLightViewProj", () => {
  const cam = createIsometricCamera({ preset: "dimetric-2to1", target: [0, 0, 0], orthoSize: 16 });
  const viewProj = computeCameraViewProj(cam, 1280 / 720);
  const w = 1280;
  const h = 720;
  const tilesX = Math.ceil(w / LIGHT_TILE_SIZE);
  const tilesY = Math.ceil(h / LIGHT_TILE_SIZE);
  const tileBuf = new Uint16Array(tilesX * tilesY * 4);
  const dataBuf = new Float32Array(256 * 3 * 4);

  const lights = [];
  for (let i = 0; i < 64; i++) {
    lights.push({
      pos: [(i % 8 - 3.5) * 4, 2, (Math.floor(i / 8) - 3.5) * 4],
      color: [255, 180, 90],
      intensity: 1.5,
      radius: 8,
    });
  }
  const res = binLightsToTiles(lights, viewProj, w, h, tileBuf, dataBuf);
  assert.ok(res.activeCount > 0 && res.activeCount <= MAX_TILED_LIGHTS);
  assert.equal(res.tilesX, tilesX);
  assert.equal(res.tilesY, tilesY);
  let litTiles = 0;
  for (let i = 0; i < tilesX * tilesY; i++) {
    if (tileBuf[i * 4] !== 0xffff) litTiles++;
  }
  assert.ok(litTiles > 20, `expected >20 lit screen tiles, got ${litTiles}`);

  // Texel-snapped sun ortho matrix stability
  const sunDir = [0.5, 0.75, 0.4];
  const m1 = computeSunLightViewProj([0, 0, 0], sunDir, 32, 1024);
  const m2 = computeSunLightViewProj([0.005, 0, 0.005], sunDir, 32, 1024);
  let maxDiff = 0;
  for (let i = 0; i < 16; i++) maxDiff = Math.max(maxDiff, Math.abs(m1[i] - m2[i]));
  assert.ok(maxDiff < 1e-4, `sub-texel target nudge should snap cleanly, got maxDiff=${maxDiff}`);
});

test("PR 2: FoliageField Early-Z slice mesh, 32B tuft packing & Billboard packing", () => {
  const mesh = buildFoliageSliceMeshData(8, true);
  // 8 horizontal slices + 2 crossed fins = 10 quads = 40 verts, 60 indices
  assert.equal(mesh.indices.length, 60);
  // First horizontal quad must be top slice (sliceIdx = 7) for Early-Z!
  assert.equal(mesh.verts[2], 7, "horizontal slices must be ordered top-to-bottom for Early-Z");

  const tufts = packFoliageTufts([
    { pos: [1, 0, 2], scale: 1.2, yaw: 0.5, sway: -0.9, tint: [180, 220, 120], phase: 0.4 },
    { pos: [3, 0, 4], sway: 0.6 },
  ]);
  assert.equal(tufts.byteLength, 2 * 32, "FoliageTuft packs into exactly 32 bytes/tuft");

  const solidBuf = new Float32Array(64);
  const fxBuf = new Float32Array(64);
  const nSolid = packBillboards(
    [
      { pos: [0, 1, 0], scale: 2, solid: true, shape: "leaf" },
      { pos: [1, 2, 0], scale: 1.5, additive: true, glow: 0.9, shape: "slash" },
    ],
    true,
    solidBuf,
  );
  const nFx = packBillboards(
    [
      { pos: [0, 1, 0], scale: 2, solid: true, shape: "leaf" },
      { pos: [1, 2, 0], scale: 1.5, additive: true, glow: 0.9, shape: "slash" },
    ],
    false,
    fxBuf,
  );
  assert.equal(nSolid, 1);
  assert.equal(nFx, 1);
  assert.ok(billboardShapeToId("slash", false) > 0);
});
