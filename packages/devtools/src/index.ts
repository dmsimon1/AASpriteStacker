/**
 * @aastack/devtools - 100% opt-in developer tooling for AASpriteStacker (0 KB in prod when not imported).
 * Provides:
 *  - Single-draw-call WebGL2 gl.LINES 3D wireframe WorldPass (colliders, sockets, ForceFields, NavGrid)
 *  - 10-second binary SimSnapshot circular ring buffer TimeScrubber
 *  - F3 Profiler HUD with frame-time sparkline, VRAM/drawCalls/entities/bodies/audio, GC spike alert, and slider
 *  - Crash Recovery Overlay with Copy AI Debug Bundle
 *  - 1-line `app.use(createDevToolsPlugin())` and `attachDevTools(app)` integration
 */

export * from "./wireframe-pass.js";
export * from "./time-scrubber.js";
export * from "./profiler-hud.js";
export * from "./crash-overlay.js";

import type { GameApp, KernelPlugin } from "@aastack/kernel";
import {
  buildAiDebugBundle,
  CrashOverlay,
  type AiDebugBundle,
  type CrashOverlayOptions,
} from "./crash-overlay.js";
import {
  ProfilerHud,
  type ProfilerHudPosition,
} from "./profiler-hud.js";
import { TimeScrubber, type TimeScrubberOptions } from "./time-scrubber.js";
import {
  createWireframeWorldPass,
  type NavGridDebugLike,
  type NavPathDebugLike,
  type WireframeWorldPass,
  type WireframeWorldPassOptions,
} from "./wireframe-pass.js";

export interface DevToolsOptions {
  /** KernelPlugin ID (default "aastack-devtools"). */
  id?: string;
  /** Start with the F3 Profiler HUD open (default false; press F3 to toggle). */
  hudVisible?: boolean;
  /** Keyboard key to toggle Profiler HUD (default "F3"). */
  toggleKey?: string;
  /** Corner position for Profiler HUD (default "top-left"). */
  hudPosition?: ProfilerHudPosition;
  /** Optional DOM mount container for HUD and CrashOverlay (defaults to document.body). */
  container?: HTMLElement | null;
  /** Enable 3D wireframe WorldPass immediately (default false). */
  wireframeEnabled?: boolean;
  /** Additional wireframe pass options (colliders, sockets, forceFields, nav). */
  wireframe?: WireframeWorldPassOptions;
  /** 10-second binary SimSnapshot ring buffer capacity in frames (default 600). */
  scrubberCapacity?: number;
  /** Additional TimeScrubber options (custom state hooks, physics sync). */
  scrubber?: TimeScrubberOptions;
  /** Enable Crash Recovery Overlay hooks (default true; pass object to configure). */
  crashOverlay?: boolean | CrashOverlayOptions;
  /** Frame time threshold in ms flagged as a GC spike (default 32). */
  gcSpikeThresholdMs?: number;
}

export interface DevToolsHandle {
  readonly plugin: DevToolsPlugin;
  readonly wireframe: WireframeWorldPass;
  readonly scrubber: TimeScrubber;
  readonly hud: ProfilerHud | null;
  readonly crashOverlay: CrashOverlay | null;
  setWireframeEnabled(enabled: boolean): void;
  setNavDebug(grid: NavGridDebugLike | null, path?: NavPathDebugLike | null): void;
  toggleHud(): boolean;
  buildDebugBundle(error?: unknown): AiDebugBundle;
  dispose(): void;
}

export interface DevToolsPlugin extends KernelPlugin {
  readonly wireframe: WireframeWorldPass;
  readonly scrubber: TimeScrubber;
  hud: ProfilerHud | null;
  crashOverlay: CrashOverlay | null;
  setWireframeEnabled(enabled: boolean): void;
  setNavDebug(grid: NavGridDebugLike | null, path?: NavPathDebugLike | null): void;
  toggleHud(): boolean;
  buildDebugBundle(error?: unknown): AiDebugBundle | null;
}

/**
 * Create a 1-line `app.use(createDevToolsPlugin())` KernelPlugin installing the wireframe WorldPass,
 * 10s binary TimeScrubber, F3 ProfilerHud, and CrashOverlay.
 */
export function createDevToolsPlugin(opts: DevToolsOptions = {}): DevToolsPlugin {
  const id = opts.id ?? "aastack-devtools";
  const wireframe = createWireframeWorldPass({
    ...opts.wireframe,
    enabled: opts.wireframeEnabled ?? opts.wireframe?.enabled ?? false,
  });
  const scrubber = new TimeScrubber({
    ...opts.scrubber,
    capacity: opts.scrubberCapacity ?? opts.scrubber?.capacity ?? 600,
  });

  let installedApp: GameApp | null = null;
  let unregisterWireframe: (() => void) | null = null;
  let lastRenderNow = 0;

  const plugin: DevToolsPlugin = {
    id,
    wireframe,
    scrubber,
    hud: null,
    crashOverlay: null,

    install(app: GameApp): void {
      installedApp = app;
      wireframe.setPhysics(app.physics);
      if (app.renderer) {
        unregisterWireframe = app.renderer.registerWorldPass(wireframe);
      }

      scrubber.attach(app);
      scrubber.record(app);

      plugin.hud = new ProfilerHud(app, {
        visible: opts.hudVisible ?? false,
        toggleKey: opts.toggleKey ?? "F3",
        position: opts.hudPosition ?? "top-left",
        container: opts.container,
        wireframe,
        scrubber,
        gcSpikeThresholdMs: opts.gcSpikeThresholdMs ?? 32,
      });

      if (opts.crashOverlay !== false) {
        const crashOpts = typeof opts.crashOverlay === "object" ? opts.crashOverlay : {};
        plugin.crashOverlay = new CrashOverlay(app, {
          container: opts.container,
          ...crashOpts,
        });
      }
      lastRenderNow = 0;
    },

    onAfterStep(_dt: number, _tick: number, app: GameApp): void {
      if (!scrubber.isPaused()) {
        scrubber.record(app);
      }
    },

    onRender(_alpha: number, _app: GameApp): void {
      const now = typeof performance !== "undefined" ? performance.now() : Date.now();
      const frameMs = lastRenderNow > 0 ? Math.max(0, now - lastRenderNow) : undefined;
      lastRenderNow = now;
      plugin.hud?.sample(frameMs);
    },

    setWireframeEnabled(enabled: boolean): void {
      wireframe.setEnabled(enabled);
    },

    setNavDebug(grid: NavGridDebugLike | null, path?: NavPathDebugLike | null): void {
      wireframe.setNavDebug(grid, path);
    },

    toggleHud(): boolean {
      return plugin.hud ? plugin.hud.toggle() : false;
    },

    buildDebugBundle(error?: unknown): AiDebugBundle | null {
      if (!installedApp) return null;
      const recent = plugin.crashOverlay ? plugin.crashOverlay.getRecentErrors() : [];
      return buildAiDebugBundle(installedApp, error, recent);
    },

    dispose(_app: GameApp): void {
      unregisterWireframe?.();
      unregisterWireframe = null;
      plugin.hud?.dispose();
      plugin.hud = null;
      plugin.crashOverlay?.dispose();
      plugin.crashOverlay = null;
      scrubber.attach(null);
      scrubber.clear();
      installedApp = null;
      lastRenderNow = 0;
    },
  };

  return plugin;
}

/**
 * Convenience helper attaching @aastack/devtools to a GameApp in one call and returning a typed control handle.
 */
export function attachDevTools(app: GameApp, opts: DevToolsOptions = {}): DevToolsHandle {
  const plugin = createDevToolsPlugin(opts);
  app.use(plugin);
  return {
    plugin,
    wireframe: plugin.wireframe,
    scrubber: plugin.scrubber,
    get hud() {
      return plugin.hud;
    },
    get crashOverlay() {
      return plugin.crashOverlay;
    },
    setWireframeEnabled(enabled: boolean): void {
      plugin.setWireframeEnabled(enabled);
    },
    setNavDebug(grid: NavGridDebugLike | null, path?: NavPathDebugLike | null): void {
      plugin.setNavDebug(grid, path);
    },
    toggleHud(): boolean {
      return plugin.toggleHud();
    },
    buildDebugBundle(error?: unknown): AiDebugBundle {
      return plugin.buildDebugBundle(error) ?? buildAiDebugBundle(app, error);
    },
    dispose(): void {
      plugin.dispose?.(app);
    },
  };
}
