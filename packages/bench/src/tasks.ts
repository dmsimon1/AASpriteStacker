/**
 * Stage-1 Pure-Node Deterministic Benchmark Tasks for AASprite-Bench (`@aastack/bench`).
 * Zero DOM dependencies, deterministic seeded execution, and zero-GC typed-array hot paths.
 */

import { performance } from "node:perf_hooks";

import { createVolumeAsset, quatIdentity, quatRotateVec3, SceneWorld } from "@aastack/core";
import { createSaveSystem, fnv1a32, MemorySaveBackend } from "@aastack/core/save";
import { compileBlueprint, type BlueprintSpec } from "@aastack/blueprint";
import {
  ENGINE_TOOL_DEFINITIONS,
  executeEngineTool,
  lintVolumeAsset,
  toAnthropicTools,
  toGeminiFunctionDeclarations,
  toOpenAITools,
  validateBlueprintSpec,
  type EngineToolContext,
  type EngineToolResult,
} from "@aastack/bridge";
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
  LAYER_PLAYER,
  LAYER_PROJECTILE,
  LAYER_TRIGGER,
  LAYER_WORLD,
  NavGrid,
  PhysicsWorld,
  ReplayBuffer,
  smoothPath,
  unstackEntity,
  type InputFrame,
} from "@aastack/kernel";
import { TimeScrubber } from "@aastack/devtools";
import {
  ejectSceneToProjectFiles,
  generateProjectFiles,
  SCAFFOLD_TEMPLATES,
} from "create-aastack";

export interface BenchAssertion {
  name: string;
  passed: boolean;
  detail?: string;
}

export type BenchCategory =
  | "craft"
  | "physics"
  | "destruction"
  | "navigation"
  | "determinism"
  | "tooling";

export interface BenchTaskResult {
  id: string;
  name: string;
  category: BenchCategory;
  passed: boolean;
  score: number;
  maxScore: number;
  durationMs: number;
  simulatedSec: number;
  speedupX: number;
  checksum: string;
  metrics: Record<string, number | string | boolean>;
  assertions: BenchAssertion[];
}

export interface BenchTaskDef {
  id: string;
  name: string;
  category: BenchCategory;
  description: string;
  run: () => Promise<BenchTaskResult> | BenchTaskResult;
}

function roundNum(value: number, decimals = 3): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function finalizeTask(params: {
  id: string;
  name: string;
  category: BenchCategory;
  startMs: number;
  simulatedSec: number;
  checksumInput: string;
  metrics: Record<string, number | string | boolean>;
  assertions: BenchAssertion[];
}): BenchTaskResult {
  const durationMs = Math.max(0.001, performance.now() - params.startMs);
  const totalChecks = params.assertions.length;
  const passedChecks = params.assertions.reduce((acc, a) => acc + (a.passed ? 1 : 0), 0);
  const maxScore = 100;
  const score = totalChecks === 0 ? 0 : Math.round((passedChecks / totalChecks) * maxScore);
  const passed = totalChecks > 0 && passedChecks === totalChecks;
  const speedupX =
    params.simulatedSec > 0 ? roundNum(params.simulatedSec / (durationMs / 1000), 1) : 0;

  return {
    id: params.id,
    name: params.name,
    category: params.category,
    passed,
    score,
    maxScore,
    durationMs: roundNum(durationMs, 3),
    simulatedSec: roundNum(params.simulatedSec, 3),
    speedupX,
    checksum: fnv1a32(params.checksumInput),
    metrics: params.metrics,
    assertions: params.assertions,
  };
}

function createAssertionRecorder() {
  const assertions: BenchAssertion[] = [];
  const check = (name: string, condition: boolean, detail?: string): void => {
    assertions.push(detail !== undefined ? { name, passed: condition, detail } : { name, passed: condition });
  };
  return { assertions, check };
}

function buildJapaneseMachiyaBlueprint(): BlueprintSpec {
  const empty = "................";
  const stoneRow = "..SSSSSSSSSSSS..";
  const floorRow = "..PPPPPPPPPPPP..";
  const eaveFull = "RRRRRRRRRRRRRRRR";
  const roofTier = ".RRRRRRRRRRRRRR.";
  const ridgeRow = "EEEEEEEEEEEEEEEE";

  const makeRows = (fill: Record<number, string>, defaultRow = empty): string[] => {
    const rows: string[] = [];
    for (let y = 0; y < 14; y++) {
      rows.push(fill[y] ?? defaultRow);
    }
    return rows;
  };

  const foundationRows = makeRows({
    2: stoneRow,
    3: stoneRow,
    4: stoneRow,
    5: stoneRow,
    6: stoneRow,
    7: stoneRow,
    8: stoneRow,
    9: stoneRow,
    10: stoneRow,
    11: stoneRow,
  });

  const groundSillRows = makeRows({
    2: "..TPPPDDDDPPPT..",
    3: floorRow,
    4: floorRow,
    5: floorRow,
    6: floorRow,
    7: floorRow,
    8: floorRow,
    9: floorRow,
    10: floorRow,
    11: "..TPPPPPPPPPPT..",
  });

  const groundWindowBase: Record<number, string> = {
    2: "..TT..TDDT..TT..",
    3: "..PPWWPPPPWWPP..",
    4: floorRow,
    5: floorRow,
    6: "...WPPPPPPPPW...",
    7: "...WPPPPPPPPW...",
    8: floorRow,
    9: floorRow,
    10: floorRow,
    11: "..TPPPPPPPPPPT..",
  };
  const groundWindowZ3 = makeRows(groundWindowBase);
  const groundWindowZ4 = makeRows({
    ...groundWindowBase,
    1: "......L.........",
  });

  const lowerEaveRows = makeRows({
    1: ".RRRRRRRRRRRRRR.",
    2: ".RTTTTTTTTTTTTR.",
    3: ".RTPPPPPPPPPPTR.",
    4: ".RTPPPPPPPPPPTR.",
    5: ".RTPPPPPPPPPPTR.",
    6: ".RTPPPPPPPPPPTR.",
    7: ".RTPPPPPPPPPPTR.",
    8: ".RTPPPPPPPPPPTR.",
    9: ".RTPPPPPPPPPPTR.",
    10: ".RTPPPPPPPPPPTR.",
    11: ".RTTTTTTTTTTTTR.",
    12: ".RRRRRRRRRRRRRR.",
  });

  const upperFloorRows = makeRows({
    2: "..TTT......TTT..",
    3: "..PPPWWWWWWPPP..",
    4: floorRow,
    5: floorRow,
    6: floorRow,
    7: floorRow,
    8: floorRow,
    9: floorRow,
    10: floorRow,
    11: "..TPPPPPPPPPPT..",
  });

  const upperHeaderRows = makeRows({
    2: "..TTTTTTTTTTTT..",
    3: "..TPPPPPPPPPPT..",
    4: "..TPPPPPPPPPPT..",
    5: "..TPPPPPPPPPPT..",
    6: "..TPPPPPPPPPPT..",
    7: "..TPPPPPPPPPPT..",
    8: "..TPPPPPPPPPPT..",
    9: "..TPPPPPPPPPPT..",
    10: "..TPPPPPPPPPPT..",
    11: "..TTTTTTTTTTTT..",
  });

  const mainRoofBaseRows = makeRows({}, eaveFull);
  const roofStep1Rows = makeRows({
    2: roofTier,
    3: roofTier,
    4: roofTier,
    5: roofTier,
    6: roofTier,
    7: roofTier,
    8: roofTier,
    9: roofTier,
    10: roofTier,
    11: roofTier,
  });
  const roofStep2Rows = makeRows({
    3: roofTier,
    4: roofTier,
    5: roofTier,
    6: roofTier,
    7: roofTier,
    8: roofTier,
    9: roofTier,
    10: roofTier,
  });
  const roofStep3Rows = makeRows({
    5: roofTier,
    6: roofTier,
    7: roofTier,
    8: roofTier,
  });
  const ridgeRows = makeRows({
    6: ridgeRow,
    7: ridgeRow,
  });

  return {
    id: "machiya_house",
    name: "Miniature Japanese Machiya House",
    size: [16, 14, 14],
    voxelScale: 0.25,
    pivot: [8, 7, 0],
    smoothSdf: 0.14,
    ops: [
      {
        op: "sliceGrid",
        flipY: false,
        palette: {
          S: [110, 108, 104],
          P: [236, 228, 212],
          T: [92, 62, 42],
          D: [72, 46, 30],
          W: [255, 220, 140],
          L: [240, 72, 56],
          R: [54, 62, 74],
          E: [74, 84, 98],
        },
        emissiveKeys: ["W", "L"],
        slices: [
          { z: 0, repeat: 2, rows: foundationRows },
          { z: 2, repeat: 1, rows: groundSillRows },
          { z: 3, repeat: 1, rows: groundWindowZ3 },
          { z: 4, repeat: 1, rows: groundWindowZ4 },
          { z: 5, repeat: 1, rows: lowerEaveRows },
          { z: 6, repeat: 2, rows: upperFloorRows },
          { z: 8, repeat: 1, rows: upperHeaderRows },
          { z: 9, repeat: 1, rows: mainRoofBaseRows },
          { z: 10, repeat: 1, rows: roofStep1Rows },
          { z: 11, repeat: 1, rows: roofStep2Rows },
          { z: 12, repeat: 1, rows: roofStep3Rows },
          { z: 13, repeat: 1, rows: ridgeRows },
        ],
      },
    ],
    sockets: {
      entrance: { pos: [8, 2, 2], dir: [0, -1, 0] },
      lantern: { pos: [6.5, 1.5, 4.5], dir: [0, -1, 0] },
      roofPeak: { pos: [8, 7, 13.5], dir: [0, 0, 1] },
    },
  };
}

function runMicrovoxelSculptLint(): BenchTaskResult {
  const startMs = performance.now();
  const { assertions, check } = createAssertionRecorder();

  const spec = buildJapaneseMachiyaBlueprint();
  const schemaDiags = validateBlueprintSpec(spec);
  const schemaErrors = schemaDiags.filter((d) => d.severity === "error");
  check("blueprint_schema_valid", schemaErrors.length === 0, `errors=${schemaErrors.length}`);

  const asset = compileBlueprint(spec);
  const lint = lintVolumeAsset(asset);
  const lintErrors = lint.diagnostics.filter((d) => d.severity === "error");

  check("asset_dimensions_match", asset.w === 16 && asset.l === 14 && asset.h === 14, `${asset.w}x${asset.l}x${asset.h}`);
  check("lint_ok_zero_errors", lint.ok && lintErrors.length === 0, `diagnostics=${lint.diagnostics.length}`);
  check("lint_zero_warnings", lint.diagnostics.length === 0, `warnings=${lint.diagnostics.length}`);
  check("single_connected_component", lint.metrics.connectedComponents === 1, `components=${lint.metrics.connectedComponents}`);
  check("non_empty_voxel_density", lint.metrics.solidVoxels > 500 && lint.metrics.fillRatio >= 0.15, `solid=${lint.metrics.solidVoxels}, fill=${lint.metrics.fillRatio}`);
  check("emissive_shoji_and_lantern", lint.metrics.emissiveVoxels >= 16, `emissive=${lint.metrics.emissiveVoxels}`);

  // Verify recessed front window geometry: outer wall opening at (4, 2, 3) is air while recessed (4, 3, 3) is glowing shoji
  const area = asset.w * asset.l;
  const openIdx = 3 * area + 2 * asset.w + 4;
  const recessIdx = 3 * area + 3 * asset.w + 4;
  const windowRecessed = asset.rgba[openIdx * 4 + 3] === 0 && asset.rgba[recessIdx * 4 + 3] >= 128 && asset.emisU8[recessIdx] > 0;
  check("recessed_window_verified", windowRecessed, `openAlpha=${asset.rgba[openIdx * 4 + 3]}, recessEmis=${asset.emisU8[recessIdx]}`);

  const socketNames = Object.keys(asset.sockets).sort();
  const socketsValid =
    socketNames.length === 3 &&
    socketNames.includes("entrance") &&
    socketNames.includes("lantern") &&
    socketNames.includes("roofPeak") &&
    !lint.diagnostics.some((d) => d.code === "SOCKET_OUT_OF_BOUNDS" || d.code === "SOCKET_DETACHED");
  check("sockets_valid_and_attached", socketsValid, `sockets=${socketNames.join(",")}`);

  return finalizeTask({
    id: "microvoxel-sculpt-lint",
    name: "Micro-Voxel Sculpt & Lint",
    category: "craft",
    startMs,
    simulatedSec: 0,
    checksumInput: `${asset.hash}:${lint.metrics.solidVoxels}:${lint.metrics.emissiveVoxels}:${lint.metrics.connectedComponents}:${socketNames.join(",")}`,
    metrics: {
      dimensions: `${asset.w}x${asset.l}x${asset.h}`,
      solidVoxels: lint.metrics.solidVoxels,
      emissiveVoxels: lint.metrics.emissiveVoxels,
      fillRatio: lint.metrics.fillRatio,
      connectedComponents: lint.metrics.connectedComponents,
      gpuTextureKB: lint.metrics.gpuTextureKB,
      socketCount: socketNames.length,
    },
    assertions,
  });
}

function runPhysicsCcdStepup(): BenchTaskResult {
  const startMs = performance.now();
  const { assertions, check } = createAssertionRecorder();

  const app = createGameApp({
    seed: 2026,
    headless: true,
    world: {
      terrain: {
        enabled: false,
        seed: 2026,
        maxHeight: 0,
        scale: 0.02,
        waveTime: 0,
        terraceSteps: 0,
      },
    },
    physics: { groundY: 0 },
  });

  // Thin 0.30m wall at x = 12
  app.physics.addBody({
    id: "thin_wall",
    kind: "static",
    shape: { type: "aabb", halfExtents: [0.15, 4.0, 4.0] },
    pos: [12, 4.0, 0],
    layer: LAYER_WORLD,
  });

  // Low 0.45m stair terrace spanning z in [-7.5, -2.5], top at y = 0.45
  app.physics.addBody({
    id: "stair_terrace",
    kind: "static",
    shape: { type: "aabb", halfExtents: [2.5, 0.225, 2.5] },
    pos: [0, 0.225, -5.0],
    layer: LAYER_WORLD,
  });

  // High-speed swept-CCD projectile (480 m/s = 8.0m per 1/60s tick against 0.30m wall)
  const bolt = app.physics.addBody({
    id: "ccd_bolt",
    kind: "dynamic",
    shape: { type: "sphere", radius: 0.15 },
    pos: [9.5, 3.0, 0],
    vel: [480, 0, 0],
    gravityScale: 0,
    layer: LAYER_PROJECTILE,
    mask: LAYER_WORLD,
    ccd: true,
    restitution: 0.6,
  });

  let ccdContactCount = 0;
  let boltMaxX = bolt.pos[0];
  let boltRebounded = false;

  app.physics.onContact((m) => {
    if ((m.bodyA === "ccd_bolt" && m.bodyB === "thin_wall") || (m.bodyA === "thin_wall" && m.bodyB === "ccd_bolt")) {
      ccdContactCount++;
    }
  });

  // Kinematic capsule runner approaching the 0.45m stair terrace
  app.physics.addBody({
    id: "runner",
    kind: "kinematic",
    shape: { type: "capsule", radius: 0.35, halfHeight: 0.55 },
    pos: [0, 0.9, -1.8],
    layer: LAYER_PLAYER,
    mask: LAYER_WORLD | LAYER_TRIGGER,
  });

  // Register sensor zone_b before zone_a to prove deterministic lexicographical trigger sorting
  app.physics.addBody({
    id: "zone_b",
    kind: "sensor",
    shape: { type: "sphere", radius: 1.5 },
    pos: [0, 1.35, -5.0],
    layer: LAYER_TRIGGER,
    mask: LAYER_PLAYER,
  });
  app.physics.addBody({
    id: "zone_a",
    kind: "sensor",
    shape: { type: "sphere", radius: 1.5 },
    pos: [0, 1.35, -5.0],
    layer: LAYER_TRIGGER,
    mask: LAYER_PLAYER,
  });

  const enterLog: string[] = [];
  const stayLog: string[] = [];
  const exitLog: string[] = [];

  app.physics.onTriggerEnter((e) => enterLog.push(`${e.sensorId}:${e.otherId}`));
  app.physics.onTriggerStay((e) => stayLog.push(`${e.sensorId}:${e.otherId}`));
  app.physics.onTriggerExit((e) => exitLog.push(`${e.sensorId}:${e.otherId}`));

  // Initial ground contact before walking into the stair terrace
  const groundInit = app.physics.moveAndSlide("runner", [0, -1, 0], 1 / 60, { world: app.world });

  let steppedUpObserved = false;
  let maxRunnerY = groundInit.pos[1];
  const totalTicks = 120;

  app.use({
    id: "bench-physics-driver",
    onBeforeStep(dt) {
      const res = app.physics.moveAndSlide("runner", [0, -1.5, -5.0], dt, {
        stepHeight: 0.6,
        world: app.world,
      });
      if (res.steppedUp) steppedUpObserved = true;
      if (res.pos[1] > maxRunnerY) maxRunnerY = res.pos[1];
    },
    onAfterStep() {
      if (bolt.pos[0] > boltMaxX) boltMaxX = bolt.pos[0];
      if (bolt.vel[0] < 0) boltRebounded = true;
    },
  });

  app.stepTicks(totalTicks);

  check("initial_grounding", groundInit.onFloor, `onFloor=${groundInit.onFloor}`);
  check("ccd_impact_detected", ccdContactCount >= 1, `contacts=${ccdContactCount}`);
  check("ccd_zero_tunneling", boltMaxX < 12.0 && boltRebounded, `maxX=${roundNum(boltMaxX, 4)}, rebounded=${boltRebounded}`);
  check("stepped_up_terrace", steppedUpObserved, `steppedUp=${steppedUpObserved}`);
  check("runner_elevated_on_045m_terrace", maxRunnerY >= 1.34, `maxY=${roundNum(maxRunnerY, 4)}`);
  check(
    "sorted_trigger_enter",
    enterLog.length === 2 && enterLog[0] === "zone_a:runner" && enterLog[1] === "zone_b:runner",
    `enter=${enterLog.join(",")}`,
  );
  const stayOrderValid =
    stayLog.length >= 20 &&
    stayLog.length % 2 === 0 &&
    stayLog.every((entry, idx) => entry === (idx % 2 === 0 ? "zone_a:runner" : "zone_b:runner"));
  check("sorted_trigger_stay", stayOrderValid, `stayCount=${stayLog.length}`);
  check(
    "sorted_trigger_exit",
    exitLog.length === 2 && exitLog[0] === "zone_a:runner" && exitLog[1] === "zone_b:runner",
    `exit=${exitLog.join(",")}`,
  );
  check("ran_120_ticks", app.loop.tick === totalTicks, `tick=${app.loop.tick}`);

  const runnerBody = app.physics.getBody("runner");
  const checksumInput = [
    app.checksum(),
    ccdContactCount,
    roundNum(boltMaxX, 4),
    roundNum(maxRunnerY, 4),
    enterLog.join(","),
    stayLog.length,
    exitLog.join(","),
    runnerBody ? roundNum(runnerBody.pos[2], 3) : 0,
  ].join("|");

  app.dispose();

  return finalizeTask({
    id: "physics-ccd-stepup",
    name: "Swept-CCD, Step-Up & Sorted Triggers",
    category: "physics",
    startMs,
    simulatedSec: totalTicks / 60,
    checksumInput,
    metrics: {
      ticks: totalTicks,
      ccdContacts: ccdContactCount,
      boltMaxX: roundNum(boltMaxX, 4),
      maxRunnerY: roundNum(maxRunnerY, 4),
      triggerEnterCount: enterLog.length,
      triggerStayCount: stayLog.length,
      triggerExitCount: exitLog.length,
    },
    assertions,
  });
}

function runSpriteUnstackCom(): BenchTaskResult {
  const startMs = performance.now();
  const { assertions, check } = createAssertionRecorder();

  const app = createGameApp({
    seed: 303,
    headless: true,
    world: {
      terrain: {
        enabled: false,
        seed: 303,
        maxHeight: 0,
        scale: 0.02,
        waveTime: 0,
        terraceSteps: 0,
      },
    },
    physics: { groundY: 0, gravity: [0, -30, 0] },
  });

  const w = 8;
  const l = 8;
  const h = 40;
  const voxelScale = 0.2;
  const rgba = new Uint8Array(w * l * h * 4);
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = 190;
    rgba[i + 1] = 152;
    rgba[i + 2] = 112;
    rgba[i + 3] = 255;
  }

  const assetId = "tall_tower_40";
  app.world.registerAsset(
    createVolumeAsset({
      id: assetId,
      name: "Tall 40-Slice Tower",
      w,
      l,
      h,
      voxelScale,
      pivot: [4, 4, 0],
      rgba,
      computeSdf: false,
    }),
  );

  app.world.applyPatch(
    [
      {
        op: "spawn",
        entity: {
          id: "tower_main",
          assetId,
          pos: [0, 0, 0],
          rot: quatIdentity(),
          scale: 1,
        },
      },
    ],
    false,
  );

  const sliceCount = 16;
  const unstack = unstackEntity(app.world, app.physics, "tower_main", {
    slices: sliceCount,
    burstSpeed: 4.5,
    liftSpeed: 3.5,
    spinSpeed: 2.0,
    lifetime: 0,
    rng: app.rng.sim,
  });

  const totalTicks = 180;
  app.stepTicks(totalTicks);

  check("spawned_16_slabs", unstack.slabIds.length === sliceCount, `slabs=${unstack.slabIds.length}`);
  check("original_entity_hidden", app.world.getEntity("tower_main")?.visible === false);

  const uniqueAssets = new Set<string>();
  let onFloorCount = 0;
  let validClips = true;
  let maxComErrAll = 0;

  for (let i = 0; i < unstack.slabIds.length; i++) {
    const sid = unstack.slabIds[i];
    const ent = app.world.getEntity(sid);
    const body = app.physics.getBody(sid);
    if (!ent || !body) {
      validClips = false;
      continue;
    }
    uniqueAssets.add(ent.assetId);
    if (body.onFloor) onFloorCount++;

    const expectedZ0 = i / sliceCount;
    const expectedZ1 = (i + 1) / sliceCount;
    if (
      !ent.sliceClip ||
      Math.abs(ent.sliceClip[0] - expectedZ0) > 1e-6 ||
      Math.abs(ent.sliceClip[1] - expectedZ1) > 1e-6
    ) {
      validClips = false;
    }

    const sliceMidLocal = (((i + 0.5) / sliceCount) * h - 0) * voxelScale;
    const off = quatRotateVec3(ent.rot, [0, sliceMidLocal, 0]);
    const renderedY = ent.pos[1] + off[1];
    const err = Math.abs(renderedY - body.pos[1]);
    if (err > maxComErrAll) maxComErrAll = err;
  }

  const topId = unstack.slabIds[sliceCount - 1];
  const topEnt = app.world.getEntity(topId);
  const topBody = app.physics.getBody(topId);
  let topRenderedY = Number.NaN;
  let topComY = Number.NaN;
  let topComErr = Number.POSITIVE_INFINITY;

  if (topEnt && topBody) {
    const topSliceMidLocal = (((sliceCount - 0.5) / sliceCount) * h - 0) * voxelScale;
    const topOff = quatRotateVec3(topEnt.rot, [0, topSliceMidLocal, 0]);
    topRenderedY = topEnt.pos[1] + topOff[1];
    topComY = topBody.pos[1];
    topComErr = Math.abs(topRenderedY - topComY);
  }

  check("all_slabs_share_single_asset", uniqueAssets.size === 1 && uniqueAssets.has(assetId), `uniqueAssets=${uniqueAssets.size}`);
  check("contiguous_non_overlapping_slice_clips", validClips);
  check("all_16_slabs_settled_on_floor", onFloorCount === sliceCount, `onFloor=${onFloorCount}/${sliceCount}`);
  check("top_roof_slab_not_floating", Number.isFinite(topComY) && topComY < 1.5, `topComY=${roundNum(topComY, 4)}`);
  check("top_roof_slab_com_alignment", topComErr < 1e-3, `errY=${topComErr.toExponential(3)}`);
  check("all_slabs_com_alignment", maxComErrAll < 1e-3, `maxErrY=${maxComErrAll.toExponential(3)}`);

  const checksumInput = `${app.checksum()}|${onFloorCount}|${roundNum(topComY, 4)}|${roundNum(topRenderedY, 4)}`;
  unstack.cleanup();
  app.dispose();

  return finalizeTask({
    id: "sprite-unstack-com",
    name: "Sprite Un-Stacking & CoM Alignment",
    category: "destruction",
    startMs,
    simulatedSec: totalTicks / 60,
    checksumInput,
    metrics: {
      ticks: totalTicks,
      slabCount: sliceCount,
      sharedAssets: uniqueAssets.size,
      settledSlabs: onFloorCount,
      topRoofComY: roundNum(topComY, 4),
      topRoofErrorY: Number(topComErr.toExponential(2)),
      maxSlabErrorY: Number(maxComErrAll.toExponential(2)),
    },
    assertions,
  });
}

function runCrowdFlowfieldNav(): BenchTaskResult {
  const startMs = performance.now();
  const { assertions, check } = createAssertionRecorder();

  const world = new SceneWorld({
    seed: 404,
    terrain: {
      enabled: false,
      seed: 404,
      maxHeight: 0,
      scale: 0.02,
      waveTime: 0,
      terraceSteps: 0,
    },
  });
  const physics = new PhysicsWorld({ groundY: 0 });

  // Vertical bisecting wall at x = 12 leaving a narrow 2-cell doorway at z = 11..12
  physics.addBody({
    id: "wall_north",
    kind: "static",
    shape: { type: "aabb", halfExtents: [0.6, 2.0, 5.0] },
    pos: [12, 2.0, 5.2],
    layer: LAYER_WORLD,
  });
  physics.addBody({
    id: "wall_south",
    kind: "static",
    shape: { type: "aabb", halfExtents: [0.6, 2.0, 5.2] },
    pos: [12, 2.0, 18.7],
    layer: LAYER_WORLD,
  });

  const grid = new NavGrid({ width: 24, depth: 24, cellSize: 1, originX: 0, originZ: 0 });
  grid.bakeFromPhysics(physics, { inflate: 0.1, world });

  const losBlocked = hasLineOfSight(grid, [4.5, 0, 4.5], [19.5, 0, 4.5]);
  const losDoorway = hasLineOfSight(grid, [4.5, 0, 11.8], [19.5, 0, 11.8]);
  check("los_blocked_by_wall", losBlocked === false);
  check("los_clear_through_doorway", losDoorway === true);

  const rawPath = findPath(grid, [2.5, 0, 2.5], [20.5, 0, 20.5], { allowDiagonal: true, smooth: false });
  const allWaypointsWalkable =
    rawPath.length >= 8 &&
    rawPath.every((pt) => {
      const [cx, cz] = grid.worldToCell(pt[0], pt[2]);
      return grid.isWalkable(cx, cz);
    });
  const smoothed = smoothPath(grid, rawPath);
  check("astar_valid_detour_path", allWaypointsWalkable, `rawWaypoints=${rawPath.length}`);
  check("smooth_path_reduces_waypoints", smoothed.length >= 3 && smoothed.length < rawPath.length, `smoothed=${smoothed.length}`);

  const goalX = 20.5;
  const goalZ = 11.8;
  const flow = buildFlowField(grid, [goalX, 0, goalZ]);
  const distAtGoal = flow.getDistance(goalX, goalZ);
  const distFromFar = flow.getDistance(2.5, 2.5);
  check("flowfield_distances_valid", distAtGoal === 0 && distFromFar > 15, `goalDist=${distAtGoal}, farDist=${roundNum(distFromFar, 2)}`);

  // Zero-GC typed-array crowd simulation: 128 instanced agents over 95 steps
  const agentCount = 128;
  const steps = 95;
  const stepDist = 0.42;
  const stepDt = 1 / 20;
  const agentX = new Float32Array(agentCount);
  const agentZ = new Float32Array(agentCount);
  const agentDone = new Uint8Array(agentCount);

  for (let i = 0; i < agentCount; i++) {
    agentX[i] = 1.5 + (i % 8) * 0.95;
    agentZ[i] = 1.5 + Math.floor(i / 8) * 1.25;
  }

  let converged = 0;
  for (let s = 0; s < steps; s++) {
    for (let i = 0; i < agentCount; i++) {
      if (agentDone[i] === 1) continue;
      const [dx, dz] = flow.sample(agentX[i], agentZ[i]);
      agentX[i] += dx * stepDist;
      agentZ[i] += dz * stepDist;
      const remX = agentX[i] - goalX;
      const remZ = agentZ[i] - goalZ;
      if (remX * remX + remZ * remZ < 1.8 * 1.8) {
        agentDone[i] = 1;
        converged++;
      }
    }
  }

  const convergenceRate = converged / agentCount;
  check("crowd_convergence_gte_95pct", convergenceRate >= 0.95, `converged=${converged}/${agentCount} (${roundNum(convergenceRate * 100, 1)}%)`);

  // Serializable BehaviorTree mid-run snapshot & continuation verification
  interface AgentBtCtx {
    ready: boolean;
    bursts: number;
    patrols: number;
  }
  const makeBt = () =>
    new BehaviorTree<AgentBtCtx>(
      btSelector("root", [
        btSequence("engage", [
          btInverter("notBlocked", btCondition("isBlocked", (c) => !c.ready)),
          btCooldown(
            "burstCooldown",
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
        btParallel("patrol", [
          btAction("march", (c) => {
            c.patrols++;
            return "success";
          }),
          btCondition("always", () => true),
        ]),
      ]),
    );

  const ctxA: AgentBtCtx = { ready: true, bursts: 0, patrols: 0 };
  const btA = makeBt();
  const status1 = btA.tick(ctxA, 0.1);
  const btSnap = btA.serialize();

  const ctxB: AgentBtCtx = { ...ctxA };
  const btB = makeBt();
  btB.restore(btSnap);
  const status2 = btB.tick(ctxB, 0.1);
  const status3 = btB.tick(ctxB, 0.1);
  const status4 = btB.tick(ctxB, 0.1);

  const btContinuedCleanly =
    status1 === "running" &&
    status2 === "running" &&
    status3 === "success" &&
    status4 === "success" &&
    ctxB.bursts === 3 &&
    ctxB.patrols === 1;
  check(
    "behavior_tree_serialize_restore_continuation",
    btContinuedCleanly,
    `statuses=[${status1},${status2},${status3},${status4}], bursts=${ctxB.bursts}, patrols=${ctxB.patrols}`,
  );

  let posHashAcc = 0;
  for (let i = 0; i < agentCount; i++) {
    posHashAcc = (posHashAcc + Math.round(agentX[i] * 100) * 31 + Math.round(agentZ[i] * 100) * 17) | 0;
  }

  return finalizeTask({
    id: "crowd-flowfield-nav",
    name: "NavGrid, FlowField Crowd & BehaviorTree",
    category: "navigation",
    startMs,
    simulatedSec: steps * stepDt,
    checksumInput: `${rawPath.length}|${smoothed.length}|${converged}|${posHashAcc}|${ctxB.bursts}:${ctxB.patrols}`,
    metrics: {
      gridSize: "24x24",
      rawWaypoints: rawPath.length,
      smoothedWaypoints: smoothed.length,
      agentCount,
      steps,
      convergedAgents: converged,
      convergencePct: roundNum(convergenceRate * 100, 1),
    },
    assertions,
  });
}

async function runDeterministicReplaySave(): Promise<BenchTaskResult> {
  const startMs = performance.now();
  const { assertions, check } = createAssertionRecorder();

  const simSeed = 5050;
  const totalTicks = 3600;
  const unstackTriggerTick = 3540;

  // Build deterministic ReplayBuffer with quantized input keyframes across a full 60s (3600-tick) run
  const sourceReplay = new ReplayBuffer(simSeed, 1 / 60);
  for (let tick = 3; tick <= totalTicks; tick += 3) {
    const phase = tick * 0.04;
    const frame: InputFrame = {
      tick,
      slots: [
        {
          moveX: Math.sin(phase),
          moveY: Math.cos(phase * 0.5),
          aimX: Math.cos(phase),
          aimY: Math.sin(phase),
          buttons: tick === unstackTriggerTick ? 0b101 : tick % 90 === 0 ? 0b001 : 0,
        },
      ],
    };
    sourceReplay.record(frame);
  }

  // Test SaveSystem FNV-1a corruption recovery, schema migration v1 -> v2 -> v3, and binary replay round-trip
  const backend = new MemorySaveBackend();
  const saveV1 = createSaveSystem({ gameId: "aasprite-bench-save", version: 1, backend });
  const write1 = await saveV1.saveSlot("profile", { stage: 1, score: 1200 });
  const write2 = await saveV1.saveSlot("profile", { stage: 2, score: 3400 });
  check("save_slot_initial_writes_ok", write1.ok && write2.ok);

  const keys = await backend.keys();
  const primaryKey = keys.find((k) => k.endsWith("profile") && !k.endsWith(":__bak"));
  if (primaryKey) {
    await backend.setItem(primaryKey, '{"corrupted":true,"checksum":"deadbeef"}');
  }

  interface MigratedProfile {
    stage: number;
    score: number;
    tier?: string;
    migratedV3?: boolean;
  }

  const saveV3 = createSaveSystem<MigratedProfile>({
    gameId: "aasprite-bench-save",
    version: 3,
    backend,
    migrations: {
      1: (d) => ({ ...(d as Record<string, unknown>), tier: "gold" }),
      2: (d) => ({ ...(d as Record<string, unknown>), migratedV3: true }),
    },
  });

  const loaded = await saveV3.loadSlot("profile");
  check(
    "save_corruption_backup_recovery",
    loaded.ok && loaded.recoveredFromBackup === true,
    `ok=${loaded.ok}, recovered=${String(loaded.recoveredFromBackup)}`,
  );
  check(
    "save_schema_migration_v1_to_v3",
    loaded.migratedFrom === 1 && loaded.data?.stage === 1 && loaded.data?.tier === "gold" && loaded.data?.migratedV3 === true,
    `migratedFrom=${String(loaded.migratedFrom)}, stage=${String(loaded.data?.stage)}`,
  );

  const encodedReplay = sourceReplay.encode();
  await saveV3.saveReplay("bench_run_01", encodedReplay);
  const loadedReplayBytes = await saveV3.loadReplay("bench_run_01");
  const binaryRoundTripExact =
    loadedReplayBytes !== null &&
    loadedReplayBytes.byteLength === encodedReplay.byteLength &&
    loadedReplayBytes.every((b, idx) => b === encodedReplay[idx]);
  check("binary_replay_roundtrip_exact", binaryRoundTripExact, `bytes=${encodedReplay.byteLength}`);

  const decodedReplay = ReplayBuffer.decode(loadedReplayBytes ?? encodedReplay);

  const runDeterministicSim = (replay: ReplayBuffer, extraFxNoiseCalls: number, recordScrubber: boolean) => {
    const app = createGameApp({
      seed: simSeed,
      headless: true,
      world: {
        terrain: {
          enabled: false,
          seed: simSeed,
          maxHeight: 0,
          scale: 0.02,
          waveTime: 0,
          terraceSteps: 0,
        },
      },
      physics: { groundY: 0, gravity: [0, -28, 0] },
    });

    const boxRgba = new Uint8Array(6 * 6 * 6 * 4).fill(255);
    app.world.registerAsset(
      createVolumeAsset({
        id: "bench_crate",
        name: "Bench Crate",
        w: 6,
        l: 6,
        h: 6,
        voxelScale: 0.25,
        pivot: [3, 3, 0],
        rgba: boxRgba,
        computeSdf: false,
      }),
    );

    app.world.applyPatch(
      [
        { op: "spawn", entity: { id: "hero", assetId: "bench_crate", pos: [0, 0, 0], rot: quatIdentity(), scale: 1 } },
        { op: "spawn", entity: { id: "crate", assetId: "bench_crate", pos: [4, 0, 0], rot: quatIdentity(), scale: 1 } },
      ],
      false,
    );

    const scrubber = recordScrubber ? new TimeScrubber({ capacity: 40 }) : null;
    const recordedChecksums: Array<{ tick: number; checksum: number }> = [];
    let activeMoveX = 0;
    let activeMoveY = 0;
    let crateUnstacked = false;

    app.use({
      id: "replay-driver",
      onBeforeStep(dt, tick) {
        // Hammer cosmetic fx RNG differently between runs to prove dual-RNG isolation
        for (let n = 0; n < extraFxNoiseCalls; n++) app.rng.fx.next();

        const frame = replay.getFrame(tick);
        const slot = frame?.slots[0];
        if (slot) {
          activeMoveX = slot.moveX;
          activeMoveY = slot.moveY;
          if (!crateUnstacked && (slot.buttons & 0b100) !== 0) {
            crateUnstacked = true;
            unstackEntity(app.world, app.physics, "crate", {
              slices: 6,
              burstSpeed: 4,
              liftSpeed: 5,
              lifetime: 0,
              rng: app.rng.sim,
            });
          }
        }
        const hero = app.world.getEntity("hero");
        if (hero) {
          const jitter = (app.rng.sim.next() - 0.5) * 0.01;
          hero.pos[0] += (activeMoveX * 4.0 + jitter) * dt;
          hero.pos[2] += activeMoveY * 4.0 * dt;
        }
      },
      onAfterStep(_dt, tick) {
        if (scrubber && tick > totalTicks - 30) {
          scrubber.record(app);
          recordedChecksums.push({
            tick,
            checksum: computeWorldChecksum(app.world, app.loop.tick, app.rng.sim.getState()),
          });
        }
      },
    });

    app.stepTicks(totalTicks);
    const finalChecksum = computeWorldChecksum(app.world, app.loop.tick, app.rng.sim.getState());

    let rollbackMatched = false;
    let rollbackTick = -1;
    let rollbackChecksum = 0;

    if (scrubber && recordedChecksums.length >= 11) {
      const targetEntry = recordedChecksums[recordedChecksums.length - 1 - 10];
      const back = scrubber.stepBack(app, 10);
      rollbackTick = back?.tick ?? -1;
      rollbackChecksum = computeWorldChecksum(app.world, app.loop.tick, app.rng.sim.getState());
      rollbackMatched = back !== null && back.tick === targetEntry.tick && rollbackChecksum === targetEntry.checksum;
    }

    const entityCount = app.world.doc.entities.length;
    app.dispose();
    return { finalChecksum, rollbackMatched, rollbackTick, rollbackChecksum, crateUnstacked, entityCount };
  };

  const runA = runDeterministicSim(sourceReplay, 0, true);
  const runB = runDeterministicSim(decodedReplay, 5, false);

  check(
    "replay_triggered_unstack_both_runs",
    runA.crateUnstacked && runB.crateUnstacked && runA.entityCount === 8 && runB.entityCount === 8,
    `entitiesA=${runA.entityCount}, entitiesB=${runB.entityCount}`,
  );
  check(
    "bit_exact_world_checksum_match",
    runA.finalChecksum === runB.finalChecksum,
    `runA=0x${runA.finalChecksum.toString(16).padStart(8, "0")}, runB=0x${runB.finalChecksum.toString(16).padStart(8, "0")}`,
  );
  check(
    "time_scrubber_10_frame_rollback_exact",
    runA.rollbackMatched,
    `rollbackTick=${runA.rollbackTick}, checksum=0x${runA.rollbackChecksum.toString(16).padStart(8, "0")}`,
  );

  return finalizeTask({
    id: "deterministic-replay-save",
    name: "Deterministic Replay, Save Recovery & Rollback",
    category: "determinism",
    startMs,
    simulatedSec: (totalTicks * 2) / 60,
    checksumInput: `${runA.finalChecksum}|${runB.finalChecksum}|${runA.rollbackChecksum}|${encodedReplay.byteLength}|${loaded.data?.tier ?? ""}`,
    metrics: {
      ticksPerRun: totalTicks,
      totalSimTicks: totalTicks * 2,
      replayBytes: encodedReplay.byteLength,
      worldChecksum: `0x${runA.finalChecksum.toString(16).padStart(8, "0")}`,
      rollbackTick: runA.rollbackTick,
      recoveredFromBackup: loaded.recoveredFromBackup === true,
    },
    assertions,
  });
}

function createEngineToolDispatcher(ctx: EngineToolContext) {
  return {
    dispatch(tool: string, args: Record<string, unknown> = {}): Promise<EngineToolResult> {
      return executeEngineTool(ctx, tool, args);
    },
  };
}

async function runScaffoldAndToolDispatch(): Promise<BenchTaskResult> {
  const startMs = performance.now();
  const { assertions, check } = createAssertionRecorder();

  const world = new SceneWorld({ seed: 606 });
  const beaconAsset = compileBlueprint({
    id: "bench_beacon",
    size: [8, 8, 8],
    voxelScale: 0.5,
    pivot: [4, 4, 4],
    ops: [{ op: "box", min: [1, 1, 1], max: [6, 6, 6], color: [72, 224, 255], emissive: true }],
    sockets: { top: { pos: [4, 4, 7], dir: [0, 0, 1] } },
  });
  world.registerAsset(beaconAsset);
  world.applyPatch(
    [
      {
        op: "spawn",
        entity: { id: "beacon_1", assetId: beaconAsset.id, pos: [0, 10, 0], rot: quatIdentity(), scale: 1 },
      },
    ],
    false,
  );

  const initialStyle = world.doc.style;
  const dispatcher = createEngineToolDispatcher({ world });

  const patchRes = await dispatcher.dispatch("aastack_live_patch", {
    ops: [{ op: "set", path: "style", value: "miniature-daylight" }],
    label: "Switch style for bench",
  });
  check("live_patch_applied", patchRes.ok && world.doc.style === "miniature-daylight", `style=${world.doc.style}`);

  const socketQuery = await dispatcher.dispatch("aastack_live_query", {
    kind: "socket",
    entityId: "beacon_1",
    socket: "top",
  });
  const sockPos = socketQuery.data?.pos;
  check("live_query_socket_ok", socketQuery.ok && Array.isArray(sockPos) && sockPos.length === 3);

  const rayQuery = await dispatcher.dispatch("aastack_live_query", {
    kind: "raycast",
    ro: [0, 10, 15],
    rd: [0, 0, -1],
  });
  const hit = rayQuery.data?.hit as { entityId?: string } | null | undefined;
  check("live_query_raycast_hit", rayQuery.ok && hit?.entityId === "beacon_1", `hit=${hit?.entityId ?? "none"}`);

  const undoRes = await dispatcher.dispatch("aastack_live_undo", {});
  check("live_undo_restored_style", undoRes.ok && world.doc.style === initialStyle, `style=${world.doc.style}`);

  // Vendor-neutral LLM tool schema validation
  const openaiTools = toOpenAITools();
  const anthropicTools = toAnthropicTools();
  const geminiTools = toGeminiFunctionDeclarations();
  const expectedCount = ENGINE_TOOL_DEFINITIONS.length;

  const openaiClean =
    openaiTools.length === expectedCount &&
    openaiTools.every(
      (t) =>
        t.type === "function" &&
        typeof t.function.name === "string" &&
        t.function.name.length > 0 &&
        typeof t.function.description === "string" &&
        t.function.description.length > 0 &&
        t.function.parameters.type === "object",
    );
  const anthropicClean =
    anthropicTools.length === expectedCount &&
    anthropicTools.every(
      (t) =>
        typeof t.name === "string" &&
        t.name.length > 0 &&
        typeof t.description === "string" &&
        t.description.length > 0 &&
        t.input_schema.type === "object",
    );
  const geminiClean =
    geminiTools.length === expectedCount &&
    geminiTools.every(
      (t) =>
        typeof t.name === "string" &&
        t.name.length > 0 &&
        typeof t.description === "string" &&
        t.description.length > 0 &&
        t.parameters.type === "object",
    );

  let schemasSerializable = false;
  try {
    const serialized = JSON.stringify({ openaiTools, anthropicTools, geminiTools });
    schemasSerializable = serialized.length > 200 && !serialized.includes('"$ref"');
  } catch {
    schemasSerializable = false;
  }

  check("openai_tools_schema_clean", openaiClean, `count=${openaiTools.length}`);
  check("anthropic_tools_schema_clean", anthropicClean, `count=${anthropicTools.length}`);
  check("gemini_tools_schema_clean", geminiClean, `count=${geminiTools.length}`);
  check("tool_schemas_json_serializable", schemasSerializable);

  // Scaffolder templates & 1-click Eject verification
  let allTemplatesValid = true;
  let totalScaffoldFiles = 0;
  for (const template of SCAFFOLD_TEMPLATES) {
    const files = generateProjectFiles({ name: `Bench ${template} App`, template });
    totalScaffoldFiles += Object.keys(files).length;
    try {
      const pkg = JSON.parse(files["package.json"]) as { name?: string; dependencies?: Record<string, string> };
      const tsconfig = JSON.parse(files["tsconfig.json"]) as { compilerOptions?: unknown };
      const mcp = JSON.parse(files[".mcp.json"]) as { mcpServers?: unknown };
      const testFile = files["tests/headless-sim.test.mjs"] ?? "";
      if (
        !pkg.name ||
        !pkg.dependencies?.["@aastack/core"] ||
        !pkg.dependencies?.["@aastack/kernel"] ||
        !tsconfig.compilerOptions ||
        !mcp.mcpServers ||
        !testFile.includes("node:test")
      ) {
        allTemplatesValid = false;
      }
    } catch {
      allTemplatesValid = false;
    }
  }
  check("scaffold_all_templates_valid", allTemplatesValid, `templates=${SCAFFOLD_TEMPLATES.length}, files=${totalScaffoldFiles}`);

  const ejected = ejectSceneToProjectFiles({ name: "Bench Ejected Scene", scene: world.snapshot() });
  let ejectValid = false;
  let ejectedFileCount = 0;
  try {
    ejectedFileCount = Object.keys(ejected).length;
    const sceneJson = JSON.parse(ejected["src/scene.json"]) as { seed?: number; style?: string };
    const ejectPkg = JSON.parse(ejected["package.json"]) as { name?: string };
    const ejectTest = ejected["tests/headless-sim.test.mjs"] ?? "";
    ejectValid =
      sceneJson.seed === 606 &&
      sceneJson.style === initialStyle &&
      typeof ejectPkg.name === "string" &&
      ejectTest.includes("node:test");
  } catch {
    ejectValid = false;
  }
  check("eject_scene_scaffold_valid", ejectValid, `ejectedFiles=${ejectedFileCount}`);

  return finalizeTask({
    id: "scaffold-and-tool-dispatch",
    name: "Tool Dispatch, Schemas & Scaffolder",
    category: "tooling",
    startMs,
    simulatedSec: 0,
    checksumInput: `${expectedCount}|${hit?.entityId ?? ""}|${world.doc.style}|${totalScaffoldFiles}|${ejectedFileCount}`,
    metrics: {
      toolDefinitions: expectedCount,
      templatesVerified: SCAFFOLD_TEMPLATES.length,
      scaffoldFilesGenerated: totalScaffoldFiles,
      ejectedFilesGenerated: ejectedFileCount,
      raycastHit: hit?.entityId ?? "none",
    },
    assertions,
  });
}

export const BUILTIN_BENCH_TASKS: readonly BenchTaskDef[] = [
  {
    id: "microvoxel-sculpt-lint",
    name: "Micro-Voxel Sculpt & Lint",
    category: "craft",
    description:
      "Compiles a multi-layer sliceGrid miniature Japanese house blueprint with recessed windows and sockets, validating schema and 3D geometric lint.",
    run: runMicrovoxelSculptLint,
  },
  {
    id: "physics-ccd-stepup",
    name: "Swept-CCD, Step-Up & Sorted Triggers",
    category: "physics",
    description:
      "Runs headless GameApp with swept-CCD anti-tunneling, 0.45m stair terrace moveAndSlide step-up, and deterministic sorted trigger events over 120 ticks.",
    run: runPhysicsCcdStepup,
  },
  {
    id: "sprite-unstack-com",
    name: "Sprite Un-Stacking & CoM Alignment",
    category: "destruction",
    description:
      "Unstacks a ground-pivoted 40-slice tower into 16 single-asset slabs, simulates 180 ticks, and verifies floor settling and sub-millimeter CoM resting alignment.",
    run: runSpriteUnstackCom,
  },
  {
    id: "crowd-flowfield-nav",
    name: "NavGrid, FlowField Crowd & BehaviorTree",
    category: "navigation",
    description:
      "Bakes a 24x24 NavGrid from static walls, validates smoothed A* and LOS, guides 128 instanced agents via FlowField, and checks BehaviorTree snapshot continuation.",
    run: runCrowdFlowfieldNav,
  },
  {
    id: "deterministic-replay-save",
    name: "Deterministic Replay, Save Recovery & Rollback",
    category: "determinism",
    description:
      "Verifies bit-exact dual-run GameApp ReplayBuffer determinism, SaveSystem FNV-1a corruption recovery and v1-to-v3 migrations, and 10-frame TimeScrubber rollback.",
    run: runDeterministicReplaySave,
  },
  {
    id: "scaffold-and-tool-dispatch",
    name: "Tool Dispatch, Schemas & Scaffolder",
    category: "tooling",
    description:
      "Executes live patch/query/undo tool dispatch, validates OpenAI/Anthropic/Gemini schemas, and verifies create-aastack templates and scene ejection.",
    run: runScaffoldAndToolDispatch,
  },
];
