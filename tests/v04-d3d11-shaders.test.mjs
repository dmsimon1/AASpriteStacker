/**
 * Regression & static GLSL FXC-invariant suite for GitHub Issue #21:
 * ANGLE/D3D11 HLSL FXC shader-variant splitting, loop flattening, zero implicit-gradient 3D
 * texture() lookups, zero dynamic-indexed const arrays, batch classification, and non-blocking
 * KHR_parallel_shader_compile warmup in @aastack/core.
 */

import test from "node:test";
import assert from "node:assert/strict";

import {
  AASpriteRenderer,
  COMPOSITE_FS,
  ENTITY_OBB_FS,
  SHADOW_OBB_FS,
  buildEntityObbFs,
  buildShadowObbFs,
  classifyEntityBatch,
  entityNeedsBent,
} from "@aastack/core";

const VARIANTS = ["voxel", "voxelBent", "sdf"];

function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
}

/**
 * Parse lexical brace depth around every `for (` statement in GLSL source
 * and return the maximum nested `for` depth (1 = flat single-level loops only).
 */
function measureMaxForNestingDepth(src) {
  const clean = stripComments(src);
  let braceDepth = 0;
  const forBraceStack = [];
  let maxDepth = 0;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (
      ch === "f" &&
      clean[i + 1] === "o" &&
      clean[i + 2] === "r" &&
      (i === 0 || !/[A-Za-z0-9_]/.test(clean[i - 1]))
    ) {
      let j = i + 3;
      while (j < clean.length && /\s/.test(clean[j])) j++;
      if (clean[j] === "(") {
        let paren = 1;
        j++;
        while (j < clean.length && paren > 0) {
          if (clean[j] === "(") paren++;
          else if (clean[j] === ")") paren--;
          j++;
        }
        while (j < clean.length && /\s/.test(clean[j])) j++;
        if (clean[j] === "{") {
          forBraceStack.push(braceDepth + 1);
          if (forBraceStack.length > maxDepth) maxDepth = forBraceStack.length;
        } else {
          if (forBraceStack.length + 1 > maxDepth) maxDepth = forBraceStack.length + 1;
        }
      }
    }

    if (ch === "{") {
      braceDepth++;
    } else if (ch === "}") {
      if (forBraceStack.length > 0 && forBraceStack[forBraceStack.length - 1] === braceDepth) {
        forBraceStack.pop();
      }
      braceDepth--;
    }
  }
  assert.equal(braceDepth, 0, "GLSL source must have balanced braces");
  return maxDepth;
}

function extractForLoopBody(src, headerPattern) {
  const clean = stripComments(src);
  const m = headerPattern.exec(clean);
  assert.ok(m, `Expected loop matching ${headerPattern}`);
  const openIdx = clean.indexOf("{", m.index + m[0].length);
  assert.ok(openIdx >= 0, "Expected opening brace for loop");
  let depth = 1;
  let i = openIdx + 1;
  while (i < clean.length && depth > 0) {
    if (clean[i] === "{") depth++;
    else if (clean[i] === "}") depth--;
    i++;
  }
  return clean.slice(openIdx, i);
}

test("Issue #21: backward-compatible exports and balanced GLSL ES 3.00 headers across all 6 variants", () => {
  assert.equal(ENTITY_OBB_FS, buildEntityObbFs("voxel"));
  assert.equal(SHADOW_OBB_FS, buildShadowObbFs("voxel"));

  for (const v of VARIANTS) {
    const entFs = buildEntityObbFs(v);
    const shFs = buildShadowObbFs(v);
    assert.ok(entFs.startsWith("#version 300 es\n"), `entity ${v} must start with #version 300 es`);
    assert.ok(shFs.startsWith("#version 300 es\n"), `shadow ${v} must start with #version 300 es`);
    assert.equal(measureMaxForNestingDepth(entFs), 1, `entity ${v} must have zero lexically nested for loops (eliminating depth-3 nests)`);
    assert.equal(measureMaxForNestingDepth(shFs), 1, `shadow ${v} must have zero lexically nested for loops`);
    assert.match(entFs, /for\s*\(\s*int\s+s\s*=\s*0\s*;\s*s\s*<\s*spp\s*;/, `entity ${v} must use dynamic-bound RGSS loop (prevents FXC 8x static unrolling)`);
  }

  assert.equal(measureMaxForNestingDepth(COMPOSITE_FS), 1, "COMPOSITE_FS must have zero nested for loops");
});

test("Issue #21: zero implicit-gradient 3D texture() lookups and explicit textureLod in SSR loop", () => {
  const forbidden3dTextureRe = /\btexture\s*\(\s*u(SdfTex|NormalTex|UvTex|AlbedoTex|EmisTex)\b/;

  for (const v of VARIANTS) {
    const entFs = stripComments(buildEntityObbFs(v));
    const shFs = stripComments(buildShadowObbFs(v));
    assert.doesNotMatch(entFs, forbidden3dTextureRe, `entity ${v} must not use implicit-gradient 3D texture()`);
    assert.doesNotMatch(shFs, forbidden3dTextureRe, `shadow ${v} must not use implicit-gradient 3D texture()`);
  }

  const sdfEnt = stripComments(buildEntityObbFs("sdf"));
  assert.match(sdfEnt, /\btextureLod\s*\(\s*uSdfTex\b/, "entity sdf must use textureLod(uSdfTex, ..., 0.0)");
  assert.match(sdfEnt, /\btextureLod\s*\(\s*uUvTex\b/, "entity sdf must use textureLod(uUvTex, ..., 0.0)");
  assert.match(sdfEnt, /\btextureLod\s*\(\s*uNormalTex\b/, "entity sdf must use textureLod(uNormalTex, ..., 0.0)");

  const sdfSh = stripComments(buildShadowObbFs("sdf"));
  assert.match(sdfSh, /\btextureLod\s*\(\s*uSdfTex\b/, "shadow sdf must use textureLod(uSdfTex, ..., 0.0)");

  const comp = stripComments(COMPOSITE_FS);
  assert.match(comp, /textureLod\s*\(\s*uDepthTex\s*,\s*pUv\s*,\s*0\.0\s*\)/, "COMPOSITE_FS SSR must use textureLod for depth");
  assert.match(comp, /textureLod\s*\(\s*uColorTex\s*,\s*pUv\s*,\s*0\.0\s*\)/, "COMPOSITE_FS SSR must use textureLod for color");
  assert.doesNotMatch(comp, /\btexture\s*\(\s*uDepthTex\s*,\s*pUv\s*\)/);
  assert.doesNotMatch(comp, /\btexture\s*\(\s*uColorTex\s*,\s*pUv\s*\)/);
});

test("Issue #21: zero dynamic-indexed const lookup arrays (dcl_indexableTemp FXC hazard)", () => {
  const forbiddenArrays = ["r4[", "r8[", "bayer4[", "m2[", "m4[", "steps["];
  for (const v of VARIANTS) {
    const entFs = stripComments(buildEntityObbFs(v));
    for (const token of forbiddenArrays) {
      assert.equal(entFs.includes(token), false, `entity ${v} must not contain dynamic const array ${token}`);
    }
  }
  const comp = stripComments(COMPOSITE_FS);
  for (const token of forbiddenArrays) {
    assert.equal(comp.includes(token), false, `COMPOSITE_FS must not contain dynamic const array ${token}`);
  }
});

test("Issue #21: traceLocalShadow moved strictly outside voxel/voxelBent RGSS loops", () => {
  for (const v of ["voxel", "voxelBent"]) {
    const src = buildEntityObbFs(v);
    const loopBody = extractForLoopBody(src, /for\s*\(\s*int\s+s\s*=\s*0\s*;\s*s\s*<\s*spp\s*;/);
    assert.equal(
      loopBody.includes("traceLocalShadow("),
      false,
      `entity ${v} must never call traceLocalShadow inside the RGSS loop`,
    );
    const postLoopIdx = stripComments(src).indexOf(loopBody) + loopBody.length;
    const postLoop = stripComments(src).slice(postLoopIdx);
    assert.equal(
      postLoop.includes("traceLocalShadow("),
      true,
      `entity ${v} must invoke traceLocalShadow once post-loop`,
    );
  }
});

test("Issue #21: dead-code stripping, single shadeSmoothSdfHit call site, and <55% voxel shader size", () => {
  const OLD_UBER_CHARS = 54196;

  const voxelEnt = stripComments(buildEntityObbFs("voxel"));
  for (const sym of [
    "uSdfTex",
    "uUvTex",
    "applyMaterialRelief",
    "sampleSdf",
    "unbendPos",
    "intersectSmoothSdfRay",
    "shadeSmoothSdfHit",
    "hash31",
    "vnoise3",
    "computeSdfAo",
    "traceSoftSdfShadow",
    "traceVoxelDdaHit",
  ]) {
    assert.equal(voxelEnt.includes(sym), false, `entity voxel must strip ${sym}`);
  }
  const rawVoxelEnt = buildEntityObbFs("voxel");
  assert.ok(
    rawVoxelEnt.length < OLD_UBER_CHARS * 0.55,
    `entity voxel (${rawVoxelEnt.length} chars) must be < 55% of old uber-shader (${OLD_UBER_CHARS} chars)`,
  );

  const bentEnt = stripComments(buildEntityObbFs("voxelBent"));
  for (const sym of [
    "uSdfTex",
    "uUvTex",
    "applyMaterialRelief",
    "sampleSdf",
    "intersectSmoothSdfRay",
    "shadeSmoothSdfHit",
    "hash31",
    "vnoise3",
    "computeSdfAo",
    "traceSoftSdfShadow",
    "traceVoxelDdaHit",
  ]) {
    assert.equal(bentEnt.includes(sym), false, `entity voxelBent must strip ${sym}`);
  }
  assert.equal(bentEnt.includes("unbendPos("), true, "entity voxelBent must retain unbendPos");

  const sdfEnt = stripComments(buildEntityObbFs("sdf"));
  for (const sym of ["traceVoxelDdaHit", "traceLocalShadow", "uHasOccMips", "uSplitX"]) {
    assert.equal(sdfEnt.includes(sym), false, `entity sdf must strip ${sym}`);
  }
  const allSdfShadeMatches = sdfEnt.match(/\bshadeSmoothSdfHit\s*\(/g) ?? [];
  const defMatches = sdfEnt.match(/\bvoid\s+shadeSmoothSdfHit\s*\(/g) ?? [];
  assert.equal(defMatches.length, 1, "entity sdf must define shadeSmoothSdfHit once");
  assert.equal(
    allSdfShadeMatches.length - defMatches.length,
    1,
    `entity sdf must have EXACTLY 1 call site of shadeSmoothSdfHit(), found ${allSdfShadeMatches.length - defMatches.length}`,
  );

  const voxelSh = stripComments(buildShadowObbFs("voxel"));
  for (const sym of ["uSdfTex", "sampleShadowSdf", "unbendPos"]) {
    assert.equal(voxelSh.includes(sym), false, `shadow voxel must strip ${sym}`);
  }

  const bentSh = stripComments(buildShadowObbFs("voxelBent"));
  for (const sym of ["uSdfTex", "sampleShadowSdf"]) {
    assert.equal(bentSh.includes(sym), false, `shadow voxelBent must strip ${sym}`);
  }
  assert.equal(bentSh.includes("unbendPos("), true, "shadow voxelBent must retain unbendPos");

  const sdfSh = stripComments(buildShadowObbFs("sdf"));
  for (const sym of ["uAlbedoTex", "uHasOccMips", "traceShadowDda"]) {
    assert.equal(sdfSh.includes(sym), false, `shadow sdf must strip ${sym}`);
  }
});

test("Issue #21: bit-reversal Bayer 2x2 and 4x4 formulas match reference matrices bit-exactly", () => {
  const expectedB2 = [0, 2, 3, 1];
  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < 2; x++) {
      const val = (((x ^ y) & 1) << 1) | (y & 1);
      assert.equal(val, expectedB2[y * 2 + x], `Bayer 2x2 mismatch at (${x},${y})`);
    }
  }

  const expectedB4 = [
    0, 8, 2, 10,
    12, 4, 14, 6,
    3, 11, 1, 9,
    15, 7, 13, 5,
  ];
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const b0 = (((x ^ y) & 1) << 1) | (y & 1);
      const b1 = ((((x >> 1) ^ (y >> 1)) & 1) << 1) | ((y >> 1) & 1);
      const val = (b0 << 2) | b1;
      assert.equal(val, expectedB4[y * 4 + x], `Bayer 4x4 mismatch at (${x},${y})`);
    }
  }
});

test("Issue #21: entityNeedsBent and classifyEntityBatch route voxel, voxelBent, sdf, and split-compare cleanly", () => {
  const baseEnt = {
    id: "e0",
    assetId: "a0",
    pos: [0, 0, 0],
    rot: [0, 0, 0, 1],
    scale: 1,
  };
  assert.equal(entityNeedsBent(baseEnt), false);
  assert.equal(entityNeedsBent({ ...baseEnt, sway: 0 }), false);
  assert.equal(entityNeedsBent({ ...baseEnt, sway: 0.25 }), true);
  assert.equal(entityNeedsBent({ ...baseEnt, tread: true }), true);
  assert.equal(entityNeedsBent({ ...baseEnt, bend: [0, 0] }), false);
  assert.equal(entityNeedsBent({ ...baseEnt, bend: [0.4, 0] }), true);
  assert.equal(entityNeedsBent({ ...baseEnt, bend: [0, -0.15] }), true);

  // Pure voxel / legacy / bandlimited -> variant 0 (unbent) or 1 (bent), no scissor split
  assert.deepEqual(classifyEntityBatch(1, 1, false, false), { variant: 0, splitSdfSide: 0, shadowVariant: 0 });
  assert.deepEqual(classifyEntityBatch(0, 1, false, false), { variant: 0, splitSdfSide: 0, shadowVariant: 0 });
  assert.deepEqual(classifyEntityBatch(1, 3, false, true), { variant: 1, splitSdfSide: 0, shadowVariant: 1 });

  // Pure smooth-sdf -> variant 2
  assert.deepEqual(classifyEntityBatch(2, 2, false, false), { variant: 2, splitSdfSide: 0, shadowVariant: 2 });
  assert.deepEqual(classifyEntityBatch(2, 2, false, true), { variant: 2, splitSdfSide: 0, shadowVariant: 2 });

  // styleDial >= 0.88 forces voxel path even for smooth-sdf mode
  assert.deepEqual(classifyEntityBatch(2, 2, true, false), { variant: 0, splitSdfSide: 0, shadowVariant: 0 });
  assert.deepEqual(classifyEntityBatch(2, 2, true, true), { variant: 1, splitSdfSide: 0, shadowVariant: 1 });

  // Mixed smooth-sdf split-compare -> scissor split (1 = SDF left, 2 = SDF right)
  assert.deepEqual(classifyEntityBatch(2, 1, false, false), { variant: 0, splitSdfSide: 1, shadowVariant: 2 });
  assert.deepEqual(classifyEntityBatch(2, 0, false, true), { variant: 1, splitSdfSide: 1, shadowVariant: 2 });
  assert.deepEqual(classifyEntityBatch(0, 2, false, false), { variant: 0, splitSdfSide: 2, shadowVariant: 2 });
  assert.deepEqual(classifyEntityBatch(1, 2, false, true), { variant: 1, splitSdfSide: 2, shadowVariant: 2 });
});

test("Issue #21: AASpriteRenderer uses non-blocking parallel compile at init, lazy variants, warmupShaders, and clean dispose", async () => {
  const COMPLETION_STATUS_KHR = 0x91b1;
  const LINK_STATUS = 0x8b82;
  const ACTIVE_UNIFORMS = 0x8b86;
  const COMPILE_STATUS = 0x8b81;

  let nextId = 1;
  const liveShaders = new Set();
  const livePrograms = new Set();
  const linkedSources = [];
  let syncParamQueries = 0;
  let completionPolls = 0;

  const mockGl = {
    VERTEX_SHADER: 0x8b31,
    FRAGMENT_SHADER: 0x8b30,
    LINK_STATUS,
    ACTIVE_UNIFORMS,
    COMPILE_STATUS,
    UNPACK_ALIGNMENT: 0x0cf5,
    TEXTURE_3D: 0x806f,
    TEXTURE_2D: 0x0de1,
    R8: 0x8229,
    RED: 0x1903,
    RGBA8: 0x8058,
    RGBA: 0x1908,
    UNSIGNED_BYTE: 0x1401,
    TEXTURE_MIN_FILTER: 0x2801,
    TEXTURE_MAG_FILTER: 0x2800,
    TEXTURE_WRAP_S: 0x2802,
    TEXTURE_WRAP_T: 0x2803,
    NEAREST: 0x2600,
    LINEAR: 0x2601,
    CLAMP_TO_EDGE: 0x812f,
    ARRAY_BUFFER: 0x8892,
    ELEMENT_ARRAY_BUFFER: 0x8893,
    STATIC_DRAW: 0x88e4,
    STREAM_DRAW: 0x88e0,
    FLOAT: 0x1406,

    getExtension(name) {
      if (name === "KHR_parallel_shader_compile") return { COMPLETION_STATUS_KHR };
      return null;
    },
    createShader(type) {
      const sh = { id: nextId++, type, src: "" };
      liveShaders.add(sh);
      return sh;
    },
    shaderSource(sh, src) {
      sh.src = src;
    },
    compileShader() {},
    getShaderParameter(_sh, pname) {
      syncParamQueries++;
      return pname === COMPILE_STATUS;
    },
    getShaderInfoLog() {
      return "";
    },
    createProgram() {
      const p = { id: nextId++, shaders: [], polls: 0 };
      livePrograms.add(p);
      return p;
    },
    attachShader(p, sh) {
      p.shaders.push(sh);
    },
    detachShader(p, sh) {
      p.shaders = p.shaders.filter((s) => s !== sh);
    },
    linkProgram(p) {
      const fs = p.shaders.find((s) => s.type === 0x8b30);
      linkedSources.push(fs ? fs.src : "");
    },
    getProgramParameter(p, pname) {
      if (pname === COMPLETION_STATUS_KHR) {
        completionPolls++;
        p.polls++;
        return p.polls >= 2;
      }
      syncParamQueries++;
      if (pname === LINK_STATUS) return true;
      if (pname === ACTIVE_UNIFORMS) return 0;
      return 0;
    },
    getProgramInfoLog() {
      return "";
    },
    getActiveUniform() {
      return null;
    },
    getUniformLocation() {
      return null;
    },
    useProgram() {},
    uniform1i() {},
    deleteShader(sh) {
      liveShaders.delete(sh);
    },
    deleteProgram(p) {
      livePrograms.delete(p);
    },
    pixelStorei() {},
    createTexture() {
      return { id: nextId++ };
    },
    bindTexture() {},
    texImage3D() {},
    texImage2D() {},
    texParameteri() {},
    deleteTexture() {},
    createVertexArray() {
      return { id: nextId++ };
    },
    bindVertexArray() {},
    deleteVertexArray() {},
    createBuffer() {
      return { id: nextId++ };
    },
    bindBuffer() {},
    bufferData() {},
    deleteBuffer() {},
    enableVertexAttribArray() {},
    vertexAttribPointer() {},
    vertexAttribDivisor() {},
  };

  const mockCanvas = {
    width: 640,
    height: 360,
    clientWidth: 640,
    clientHeight: 360,
    addEventListener() {},
    removeEventListener() {},
    getBoundingClientRect() {
      return { width: 640, height: 360 };
    },
    getContext(kind) {
      return kind === "webgl2" ? mockGl : null;
    },
  };

  const renderer = new AASpriteRenderer(mockCanvas, { background: "solid" });
  assert.equal(renderer.isReady, true);

  // Zero synchronous getShaderParameter / getProgramParameter stalls during constructor/initGL!
  assert.equal(syncParamQueries, 0, `initGL must perform 0 synchronous GL parameter queries, got ${syncParamQueries}`);

  // Only startup programs (voxel entity + ribbon + jfaInit + jfaStep + comp = 5) started;
  // voxelBent, sdf, and shadow programs remain strictly lazy.
  assert.equal(linkedSources.length, 5, `Expected 5 startup programs for solid bg, got ${linkedSources.length}`);
  assert.equal(linkedSources.includes(buildEntityObbFs("voxel")), true, "voxel entity shader must prelink at init");
  assert.equal(linkedSources.includes(buildEntityObbFs("voxelBent")), false, "voxelBent must be lazy");
  assert.equal(linkedSources.includes(buildEntityObbFs("sdf")), false, "sdf must be lazy");
  assert.equal(linkedSources.includes(buildShadowObbFs("voxel")), false, "shadow voxel must be lazy");

  // warmupShaders() polls COMPLETION_STATUS_KHR asynchronously and links requested variants
  const ok = await renderer.warmupShaders(["voxel"]);
  assert.equal(ok, true);
  assert.ok(completionPolls >= 5, `Expected async COMPLETION_STATUS_KHR polling, got ${completionPolls} polls`);
  assert.equal(liveShaders.size, 0, "All shaders must be detached and deleted after finishLink");

  // Starting an additional lazy variant (sdf) and disposing before link finishes must not leak handles
  const prewarmCountBefore = linkedSources.length;
  renderer.prewarmAssets([
    {
      id: "geo_test",
      hash: "h1",
      w: 2,
      l: 2,
      h: 2,
      voxelScale: 0.1,
      pivot: [1, 1, 0],
      rgba: new Uint8Array(2 * 2 * 2 * 4),
      sdfU8: new Uint8Array(0),
      sdfF32: new Float32Array(2 * 2 * 2),
      sdfRange: 4,
      hasExactSdf: true,
      normAo: new Uint8Array(2 * 2 * 2 * 4),
      emisU8: new Uint8Array(2 * 2 * 2),
    },
  ]);
  assert.equal(linkedSources.length, prewarmCountBefore + 1, "prewarmAssets with hasExactSdf should beginLink sdf");
  assert.equal(linkedSources[linkedSources.length - 1], buildEntityObbFs("sdf"));

  renderer.dispose();
  assert.equal(livePrograms.size, 0, "dispose() must delete all compiled AND pending programs");
  assert.equal(liveShaders.size, 0, "dispose() must delete all pending shaders");
});
