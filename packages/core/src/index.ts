/**
 * @aastack/core - Zero-dependency, mobile-friendly, AI-first 6-DOF & 2.5D
 * Anti-Aliased Sprite-Stacking Engine SDK.
 */

export * from "./types.js";
export * from "./math.js";
export * from "./camera.js";
export * from "./volume.js";
export * from "./wind.js";
export * from "./atlas.js";
export * from "./gpu-lighting.js";
export * from "./gpu-foliage.js";
export * from "./gpu-billboards.js";
export * from "./loaders.js";
export * from "./animation.js";
export * from "./spatial.js";
export * from "./scene.js";
export {
  COMPOSITE_FS,
  ENTITY_OBB_FS,
  SHADOW_OBB_FS,
  buildEntityObbFs,
  buildShadowObbFs,
  type EntityShaderVariant,
} from "./shaders.js";
export * from "./renderer.js";
export * from "./mobile.js";
export * from "./viewport.js";
export * from "./assets.js";
export * from "./worker.js";
export * from "./input.js";
export * from "./audio.js";
export * from "./ui.js";
export * from "./save.js";
