/**
 * Deterministic headless verification suite for AASpriteStacker v0.4 PR 4 ("The Field"):
 *  1. Zero-DOM Node boot, >= 34,000 interactive GPU foliage tufts, 16 tiled stone lanterns,
 *     obb2d colliders + explicit torii pillars, NavGrid bake & A* path through the torii archway.
 *  2. Deterministic GamePilot run (movement north through pampas reeds, Slash, Whirl, Gale, Guard)
 *     verifying zeroNaN, real displacement, combat engagement, and formatPilotReport.
 *  3. Dual-run bit-exact deterministic app.checksum() across 180 ticks.
 *  4. Offline stereo RIFF/WAVE export via sim.app.audio.exportWav() with clippedSamples === 0.
 *  5. Title idle gate ({ autoStart: false }) pausing bandit combat until sim.startGame(),
 *     plus weather presets, split compare, 360-deg camera orbit, and clean restart.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

import { findPath } from "@aastack/kernel/nav";
import { formatPilotReport, runGamePilot } from "@aastack/kernel/pilot";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

async function loadTsModule(relPath) {
  const absPath = resolve(ROOT, relPath);
  const res = await build({
    entryPoints: [absPath],
    bundle: true,
    write: false,
    format: "esm",
    target: "es2022",
    platform: "neutral",
    mainFields: ["module", "main"],
    plugins: [
      {
        name: "externalize-aastack-workspaces",
        setup(b) {
          b.onResolve({ filter: /^@aastack\// }, (args) => ({
            path: import.meta.resolve(args.path),
            external: true,
          }));
        },
      },
    ],
  });
  const code = res.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code, "utf8").toString("base64")}`;
  return import(dataUrl);
}

const fieldSimMod = await loadTsModule("examples/the-field/src/field-sim.ts");
const fieldLayoutMod = await loadTsModule("examples/the-field/src/field-layout.ts");

const { createFieldSim } = fieldSimMod;
const { PLAYER_SPAWN, SHRINE_YARD, TORII_POS } = fieldLayoutMod;

function verifyZeroNaN(world) {
  for (const e of world.doc.entities) {
    for (let i = 0; i < 3; i++) {
      if (!Number.isFinite(e.pos[i])) return false;
    }
    for (let i = 0; i < 4; i++) {
      if (!Number.isFinite(e.rot[i])) return false;
    }
  }
  for (let i = 0; i < 3; i++) {
    if (!Number.isFinite(world.doc.camera.pos[i])) return false;
    if (!Number.isFinite(world.doc.camera.target[i])) return false;
  }
  return true;
}

test("PR 4 The Field: zero-DOM Node boot, >=34k foliage tufts, 16 lanterns, obb2d & A* path through torii", () => {
  assert.equal(typeof globalThis.window, "undefined", "Test must run in pure headless Node without window");
  assert.equal(typeof globalThis.document, "undefined", "Test must run in pure headless Node without document");

  const sim = createFieldSim({ seed: 2026, autoStart: true });
  try {
    const hud = sim.getHudSnapshot();
    const doc = sim.app.world.doc;

    assert.equal(hud.started, true);
    assert.equal(hud.gameOver, false);
    assert.equal(hud.lanternCount, 16, "Expected 16 stone lanterns");
    assert.ok(doc.lighting.pointLights && doc.lighting.pointLights.length >= 16, "Expected >=16 point lights");
    assert.equal(doc.style, "hd-2d");
    assert.equal(doc.aaMode, "voxel-dda");
    assert.equal(doc.samples, 8);
    assert.equal(doc.shadows?.enabled, true);
    assert.ok(doc.blinkTable && doc.blinkTable.length === 4, "Expected 4 lantern flicker blink rules");

    // Verify >= 34,000 interactive GPU foliage tufts across field_grass + field_pampas
    assert.ok(Array.isArray(doc.foliageFields) && doc.foliageFields.length === 2);
    const grassField = doc.foliageFields.find((f) => f.id === "field_grass");
    const pampasField = doc.foliageFields.find((f) => f.id === "field_pampas");
    assert.ok(grassField && grassField.crossedFins === true && grassField.castShadow === true);
    assert.ok(pampasField && pampasField.crossedFins === true && pampasField.castShadow === true);
    const totalTufts = grassField.tufts.length + pampasField.tufts.length;
    assert.ok(totalTufts >= 34000, `Expected >= 34,000 foliage tufts, got ${totalTufts}`);
    assert.equal(hud.totalTufts, totalTufts);

    // Verify obb2d colliders including explicit left/right torii pillars & 4 border walls
    const bodies = sim.app.physics.listBodies();
    const obbCount = bodies.filter((b) => b.shape.type === "obb2d").length;
    assert.ok(obbCount >= 40, `Expected >= 40 static obb2d colliders, got ${obbCount}`);
    assert.ok(sim.app.physics.getBody("col_torii_pillar_l"), "Expected left torii pillar collider");
    assert.ok(sim.app.physics.getBody("col_torii_pillar_r"), "Expected right torii pillar collider");
    assert.ok(sim.app.physics.getBody("col_border_n"), "Expected north border wall collider");
    assert.ok(sim.app.physics.getBody("col_border_s"), "Expected south border wall collider");
    assert.ok(sim.app.physics.getBody("col_border_w"), "Expected west border wall collider");
    assert.ok(sim.app.physics.getBody("col_border_e"), "Expected east border wall collider");

    // Verify NavGrid dimensions and A* path from PLAYER_SPAWN through torii archway to SHRINE_YARD
    assert.equal(sim.nav.width, 64);
    assert.equal(sim.nav.depth, 64);
    const startPos = [PLAYER_SPAWN[0], 0, PLAYER_SPAWN[1]];
    const goalPos = [SHRINE_YARD[0], 0, SHRINE_YARD[1]];
    const path = findPath(sim.nav, startPos, goalPos, { smooth: true });
    assert.ok(path.length >= 2, `Expected valid A* path from PLAYER_SPAWN to SHRINE_YARD, got len=${path.length}`);

    // Verify path passes through the torii archway zone (near z = TORII_POS[1] = -4.5, |x| < 1.55)
    let minArchDistX = Infinity;
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i];
      const b = path[i + 1];
      if ((a[2] >= TORII_POS[1] && b[2] <= TORII_POS[1]) || (b[2] >= TORII_POS[1] && a[2] <= TORII_POS[1])) {
        const dz = b[2] - a[2];
        const t = Math.abs(dz) > 1e-6 ? (TORII_POS[1] - a[2]) / dz : 0;
        const crossX = a[0] + (b[0] - a[0]) * t;
        minArchDistX = Math.min(minArchDistX, Math.abs(crossX - TORII_POS[0]));
      }
    }
    assert.ok(
      minArchDistX < 1.45,
      `Expected A* path to pass cleanly between torii pillars (|x| < 1.45), got minArchDistX=${minArchDistX.toFixed(2)}`,
    );
  } finally {
    sim.dispose();
  }
});

test("PR 4 The Field: deterministic GamePilot combat soak (move, slash, whirl, gale, guard) & report", () => {
  const sim = createFieldSim({ seed: 2026, autoStart: true, enableFoliage: false });
  try {
    const pilot = {
      name: "the-field-ronin-combat-pilot",
      maxTicks: 480,
      init() {
        const hud0 = sim.getHudSnapshot();
        return {
          startPos: [...hud0.roninPos],
          maxDisp: 0,
          zeroNaN: true,
          slashed: false,
          whirled: false,
          galed: false,
          guarded: false,
          sawEnemyEngage: false,
          maxPusherCount: 0,
          spiritSpent: false,
          initialSpirit: hud0.spirit,
          initialAlive: hud0.aliveBandits,
        };
      },
      step(app, ctx, st) {
        const tick = ctx.tick;
        const roninEnt = app.world.getEntity("ronin");
        const enemies = app.world.getEntitiesByTag("enemy");

        // Find nearest enemy to steer into combat cleanly
        let nearest = null;
        let nearestDist = Infinity;
        if (roninEnt) {
          for (const e of enemies) {
            const d = Math.hypot(e.pos[0] - roninEnt.pos[0], e.pos[2] - roninEnt.pos[2]);
            if (d < nearestDist) {
              nearestDist = d;
              nearest = e;
            }
          }
        }

        // Clear one-shot action taps from previous tick
        app.input.injectAction("slash", false);
        app.input.injectAction("whirl", false);
        app.input.injectAction("gale", false);
        app.input.injectAction("guard", false);
        app.input.injectAction("dash", false);

        // Steer north toward torii / nearest bandit
        let moveLeft = false;
        let moveRight = false;
        let moveUp = true;
        let moveDown = false;
        if (roninEnt && nearest && tick >= 60) {
          const dx = nearest.pos[0] - roninEnt.pos[0];
          const dz = nearest.pos[2] - roninEnt.pos[2];
          moveLeft = dx < -0.6;
          moveRight = dx > 0.6;
          moveUp = dz < -0.6;
          moveDown = dz > 0.6;
          if (nearestDist < 4.5) st.sawEnemyEngage = true;
        }
        app.input.injectAction("left", moveLeft);
        app.input.injectAction("right", moveRight);
        app.input.injectAction("up", moveUp);
        app.input.injectAction("down", moveDown);

        // Scripted combat ability showcase: Gale -> Guard -> Whirl -> Slash cadence
        if (tick === 95) {
          app.input.injectAction("gale", true);
          st.galed = true;
          ctx.mark("cast-gale");
        } else if (tick === 155) {
          app.input.injectAction("guard", true);
          st.guarded = true;
          ctx.mark("raise-guard");
        } else if (tick === 225) {
          app.input.injectAction("whirl", true);
          st.whirled = true;
          ctx.mark("cast-whirl");
        } else if (tick >= 120 && tick % 40 === 0 && nearestDist < 5.0) {
          app.input.injectAction("slash", true);
          if (!st.slashed) {
            st.slashed = true;
            ctx.mark("first-slash");
          }
        } else if (tick === 280) {
          app.input.injectAction("slash", true);
          if (!st.slashed) {
            st.slashed = true;
            ctx.mark("first-slash");
          }
        }

        if (roninEnt) {
          const disp = Math.hypot(
            roninEnt.pos[0] - st.startPos[0],
            roninEnt.pos[2] - st.startPos[2],
          );
          if (disp > st.maxDisp) st.maxDisp = disp;
        }

        const hud = sim.getHudSnapshot();
        if (hud.spirit < st.initialSpirit - 0.5) st.spiritSpent = true;
        const pCount = app.world.doc.pushers?.length ?? 0;
        if (pCount > st.maxPusherCount) st.maxPusherCount = pCount;
        if (!verifyZeroNaN(app.world)) st.zeroNaN = false;
      },
      report(app, st) {
        const hud = sim.getHudSnapshot();
        const engagedOrScored =
          st.sawEnemyEngage || hud.kills > 0 || hud.parries > 0 || hud.hp < hud.maxHp;
        const audioCount = app.audio.getLog().length;
        return [
          {
            name: "zeroNaN",
            pass: st.zeroNaN && verifyZeroNaN(app.world),
            detail: "All entity transforms and camera coordinates remained finite",
          },
          {
            name: "displacement",
            pass: st.maxDisp >= 6.0,
            detail: `maxDisp=${st.maxDisp.toFixed(2)}u`,
          },
          {
            name: "combat_abilities",
            pass: st.slashed && st.whirled && st.galed && st.guarded && st.spiritSpent,
            detail: `slash=${st.slashed} whirl=${st.whirled} gale=${st.galed} guard=${st.guarded} spiritSpent=${st.spiritSpent}`,
          },
          {
            name: "combat_engagement",
            pass: engagedOrScored && st.maxPusherCount >= 3,
            detail: `engaged=${engagedOrScored} kills=${hud.kills} parries=${hud.parries} pushers=${st.maxPusherCount}`,
          },
          {
            name: "audio_events",
            pass: audioCount >= 6,
            detail: `loggedAudioEvents=${audioCount}`,
          },
        ];
      },
    };

    const result = runGamePilot(sim.app, pilot);
    const reportText = formatPilotReport(result);
    assert.ok(reportText.includes("[GamePilot] the-field-ronin-combat-pilot: PASS"), reportText);
    assert.equal(result.ok, true, reportText);
    assert.equal(result.marks.length >= 4, true, `Expected >=4 pilot timeline marks:\n${reportText}`);
    assert.equal(sim.app.world.doc.focusCutouts?.length, 1, "Focus cutout capsule must track ronin");
    assert.ok((sim.app.world.doc.billboards?.length ?? 0) >= 80, "Expected drifting petals + fireflies billboards");
  } finally {
    sim.dispose();
  }
});

test("PR 4 The Field: dual-run bit-exact deterministic app.checksum() across 180 ticks", () => {
  const runDeterministicPass = () => {
    const sim = createFieldSim({ seed: 2026, autoStart: true, enableFoliage: false });
    try {
      for (let t = 0; t < 180; t++) {
        sim.app.input.injectAction("up", t < 120);
        sim.app.input.injectAction("right", t >= 40 && t < 90);
        sim.app.input.injectAction("slash", t === 70 || t === 130);
        sim.app.input.injectAction("gale", t === 95);
        sim.app.input.injectAction("guard", t === 150);
        sim.stepTicks(1);
      }
      return {
        checksum: sim.app.checksum(),
        hud: sim.getHudSnapshot(),
      };
    } finally {
      sim.dispose();
    }
  };

  const runA = runDeterministicPass();
  const runB = runDeterministicPass();

  assert.equal(runA.checksum, runB.checksum, "Dual runs with identical seed and inputs must have identical checksums");
  assert.deepEqual(runA.hud.roninPos, runB.hud.roninPos, "Ronin final positions must be bit-identical");
  assert.equal(runA.hud.kills, runB.hud.kills);
  assert.equal(runA.hud.hp, runB.hud.hp);
});

test("PR 4 The Field: offline stereo RIFF/WAVE export has valid header and zero clipped samples", () => {
  const sim = createFieldSim({ seed: 2026, autoStart: true, enableFoliage: false });
  try {
    // Generate footsteps, weather gusts, slash, whirl, and wave audio over 0.6s (72 ticks at 120Hz)
    sim.app.input.injectAction("up", true);
    for (let t = 0; t < 72; t++) {
      sim.app.input.injectAction("slash", t === 16);
      sim.app.input.injectAction("gale", t === 42);
      sim.stepTicks(1);
    }

    const mix = sim.app.audio.exportWav({ durationSec: 0.6, sampleRate: 16000 });
    assert.ok(mix.wav instanceof Uint8Array);
    assert.equal(mix.wav.byteLength, 44 + Math.round(0.6 * 16000) * 4);
    assert.equal(String.fromCharCode(mix.wav[0], mix.wav[1], mix.wav[2], mix.wav[3]), "RIFF");
    assert.equal(String.fromCharCode(mix.wav[8], mix.wav[9], mix.wav[10], mix.wav[11]), "WAVE");
    assert.equal(mix.clippedSamples, 0, `Expected 0 clipped samples, got ${mix.clippedSamples}`);
    assert.ok(mix.activeEvents >= 2, `Expected >= 2 mixed foley events, got ${mix.activeEvents}`);
    assert.ok(mix.rmsDb > -60, `Expected audible stereo mix, got rmsDb=${mix.rmsDb}`);
  } finally {
    sim.dispose();
  }
});

test("PR 4 The Field: default autoStart=false pauses combat until startGame(), plus weather, split & camera controls", () => {
  const sim = createFieldSim({ seed: 2026, enableFoliage: false });
  try {
    const hudInit = sim.getHudSnapshot();
    assert.equal(hudInit.started, false, "Default autoStart must be false");
    assert.equal(hudInit.aliveBandits, 0, "No bandits should spawn during title idle mode");

    // Step 120 ticks (1s) in title idle mode: water & wind animate, combat stays paused, HP stays full
    const startPos = [...hudInit.roninPos];
    sim.app.input.injectAction("up", true);
    sim.stepTicks(120);
    const hudIdle = sim.getHudSnapshot();
    assert.equal(hudIdle.started, false);
    assert.equal(hudIdle.aliveBandits, 0, "Bandit combat must stay paused until startGame()");
    assert.equal(hudIdle.hp, hudIdle.maxHp, "HP must not drain during title idle mode");
    assert.deepEqual(hudIdle.roninPos, startPos, "Ronin must remain posed at spawn until startGame()");
    assert.ok(sim.app.world.doc.terrain.waveTime > 0.9, "Stream waveTime should animate in title mode");

    // Explicit startGame() activates Wave 1 bandits and combat
    sim.startGame();
    const hudStarted = sim.getHudSnapshot();
    assert.equal(hudStarted.started, true);
    assert.equal(hudStarted.wave, 1);
    assert.equal(hudStarted.aliveBandits, 3, "Wave 1 should spawn 3 bandits");

    // Weather presets ("moon", "rain", "dusk")
    sim.setWeatherPreset("moon");
    assert.equal(sim.getHudSnapshot().weather, "moon");
    assert.equal(sim.app.world.doc.lighting.timeOfDay, 0.88);
    assert.ok((sim.app.world.doc.lighting.pointLights?.[0]?.intensity ?? 0) > 1.8);

    sim.setWeatherPreset("rain");
    assert.equal(sim.getHudSnapshot().weather, "rain");
    assert.ok((sim.app.world.doc.weather?.rain ?? 0) > 0.7);
    assert.ok((sim.app.world.doc.weather?.wetness ?? 0) > 0.65);

    sim.setWeatherPreset("dusk");
    assert.equal(sim.getHudSnapshot().weather, "dusk");

    // Split compare, free 360-deg camera orbit/tilt, mute & restart
    sim.setSplitCompare(true, 0.35);
    assert.equal(sim.getHudSnapshot().splitEnabled, true);
    assert.equal(sim.getHudSnapshot().splitX, 0.35);

    sim.setCameraOrbit(135, 24, 16);
    assert.equal(sim.getHudSnapshot().cameraYawDeg, 135);
    assert.equal(sim.getHudSnapshot().cameraPitchDeg, 24);
    assert.equal(sim.getHudSnapshot().cameraDistance, 16);
    sim.nudgeCameraOrbit(50, 100, -100);
    assert.equal(sim.getHudSnapshot().cameraPitchDeg, 68, "Pitch should clamp to 68 deg");
    assert.equal(sim.getHudSnapshot().cameraDistance, 10, "Distance should clamp to 10");
    sim.resetCamera();
    assert.equal(sim.getHudSnapshot().cameraYawDeg, 0);
    assert.equal(sim.getHudSnapshot().cameraPitchDeg, 42);
    assert.equal(sim.getHudSnapshot().cameraDistance, 21);

    sim.setMuted(true);
    assert.equal(sim.isMuted(), true);
    assert.equal(sim.getHudSnapshot().muted, true);
    sim.setMuted(false);
    assert.equal(sim.isMuted(), false);

    sim.stepTicks(30);
    sim.restart();
    const hudRestarted = sim.getHudSnapshot();
    assert.equal(hudRestarted.started, true);
    assert.equal(hudRestarted.wave, 1);
    assert.equal(hudRestarted.kills, 0);
    assert.equal(hudRestarted.hp, hudRestarted.maxHp);
    assert.equal(hudRestarted.aliveBandits, 3);
  } finally {
    sim.dispose();
  }
});
