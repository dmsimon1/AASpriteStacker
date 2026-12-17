/**
 * @aastack/kernel - Zero-dependency deterministic game engine runtime for AASpriteStacker.
 * Orchestrates SceneWorld, AASpriteRenderer, ViewportManager, FixedLoop, DualRng, SceneStack,
 * PrefabRegistry, PhysicsWorld (+ unstack & GPU forceFields), TweenManager, InputManager,
 * AudioEngine, UIManager, and the `app.use(plugin)` extension lifecycle across Browser & Headless Node.
 */

export * from "./sim.js";
export * from "./scene.js";
export * from "./physics.js";
export * from "./anim.js";
export * from "./nav.js";
export * from "./combat.js";
export * from "./pilot.js";

import {
  AASpriteRenderer,
  AudioEngine,
  computeCameraViewProj,
  createViewportManager,
  InputManager,
  SceneWorld,
  UIManager,
  type AudioEngineOptions,
  type InputManagerOptions,
  type RendererOptions,
  type ViewportManager,
  type ViewportManagerOptions,
} from "@aastack/core";
import { TweenManager } from "./anim.js";
import { PhysicsWorld, type PhysicsWorldOptions } from "./physics.js";
import { EventBus, PrefabRegistry, SceneStack } from "./scene.js";
import {
  captureSimSnapshot,
  computeWorldChecksum,
  createDualRng,
  FixedLoop,
  restoreSimSnapshot,
  type DualRng,
  type FixedLoopOptions,
} from "./sim.js";

export interface KernelPlugin {
  id: string;
  /** Opt into receiving onBeforeStep/onAfterStep hooks during hit-stop freeze frames (default false). */
  runDuringHitStop?: boolean;
  install?(app: GameApp): void;
  onBeforeStep?(dt: number, tick: number, app: GameApp): void;
  onAfterStep?(dt: number, tick: number, app: GameApp): void;
  onHitStopStep?(dt: number, tick: number, app: GameApp): void;
  onRender?(alpha: number, app: GameApp): void;
  dispose?(app: GameApp): void;
}

export interface GameAppOptions {
  seed?: number;
  world?: ConstructorParameters<typeof SceneWorld>[0];
  loop?: FixedLoopOptions;
  physics?: PhysicsWorldOptions;
  input?: InputManagerOptions;
  audio?: AudioEngineOptions;
  locale?: string;
  /** WebGL2 canvas (omit for headless Node.js / deterministic eval execution). */
  canvas?: HTMLCanvasElement | null;
  /** Optional 2D HUD overlay canvas synchronized with the WebGL2 canvas. */
  uiCanvas?: HTMLCanvasElement | null;
  /** Optional container element for responsive ViewportManager scaling. */
  container?: HTMLElement | null;
  renderer?: RendererOptions;
  viewport?: ViewportManagerOptions;
  /** Force headless mode even when running in a browser environment. */
  headless?: boolean;
}

export class GameApp {
  public readonly world: SceneWorld;
  public readonly loop: FixedLoop;
  public readonly rng: DualRng;
  public readonly events: EventBus;
  public readonly scenes: SceneStack;
  public readonly prefabs: PrefabRegistry;
  public readonly physics: PhysicsWorld;
  public readonly tweens: TweenManager;
  public readonly input: InputManager;
  public readonly audio: AudioEngine;
  public readonly ui: UIManager;
  public readonly renderer: AASpriteRenderer | null;
  public readonly viewport: ViewportManager | null;

  private plugins: KernelPlugin[] = [];
  private unbindRendererWorld: (() => void) | null = null;
  private rafId: number | null = null;
  private lastRafMs = 0;
  private running = false;
  private scratchView = new Float32Array(16);
  private scratchProj = new Float32Array(16);
  private scratchVp = new Float32Array(16);

  constructor(opts: GameAppOptions = {}) {
    const seed = opts.seed ?? opts.world?.seed ?? 7;
    const isHeadless = Boolean(opts.headless) || !opts.canvas;

    this.world = new SceneWorld({ seed, ...opts.world });
    this.loop = new FixedLoop(opts.loop);
    this.rng = createDualRng(seed);
    this.events = new EventBus();
    this.scenes = new SceneStack(this.world, this.events);
    this.prefabs = new PrefabRegistry();
    this.physics = new PhysicsWorld(opts.physics);
    this.tweens = new TweenManager();

    this.input = new InputManager({
      headless: isHeadless,
      target: opts.canvas ?? undefined,
      ...opts.input,
    });
    this.audio = new AudioEngine({
      headless: isHeadless,
      rng: () => this.rng.fx.next(),
      ...opts.audio,
    });
    this.ui = new UIManager(isHeadless ? null : opts.uiCanvas ?? null, { locale: opts.locale });

    if (!isHeadless && opts.canvas) {
      this.renderer = new AASpriteRenderer(opts.canvas, opts.renderer);
      this.unbindRendererWorld = this.renderer.bindWorld(this.world);
      if (opts.container) {
        this.viewport = createViewportManager(opts.container, opts.canvas, {
          ...opts.viewport,
          onResize: (st) => {
            this.ui.resize(st.logicalWidth, st.logicalHeight, st.dpr);
            opts.viewport?.onResize?.(st);
          },
        });
        const initSt = this.viewport.getState();
        this.ui.resize(initSt.logicalWidth, initSt.logicalHeight, initSt.dpr);
      } else {
        this.viewport = null;
        this.ui.resize(opts.canvas.clientWidth || opts.canvas.width || 640, opts.canvas.clientHeight || opts.canvas.height || 360, 1);
      }
    } else {
      this.renderer = null;
      this.viewport = null;
    }
  }

  /** Register an engine plugin (replaces any existing plugin with the same id). */
  use(plugin: KernelPlugin): this {
    const idx = this.plugins.findIndex((p) => p.id === plugin.id);
    if (idx >= 0) {
      this.plugins[idx].dispose?.(this);
      this.plugins[idx] = plugin;
    } else {
      this.plugins.push(plugin);
    }
    plugin.install?.(this);
    return this;
  }

  /** Trigger deterministic hit-stop freeze frames (freezes sim/physics/scenes while preserving input latching, camera & UI tweens). */
  freezeSim(ticks: number): void {
    this.loop.freezeSim(ticks);
  }

  /** Execute one exact deterministic simulation tick (used by both browser fixed-loop and headless Node). */
  stepFixed(dt: number, tick: number): void {
    if (this.loop.consumeHitStopTick()) {
      this.input.step(dt, { decayBuffers: false });
      this.ui.handleMenuInput(this.input);

      for (const p of this.plugins) {
        if (p.runDuringHitStop) p.onBeforeStep?.(dt, tick, this);
        p.onHitStopStep?.(dt, tick, this);
      }

      this.tweens.step(dt, "ui");
      this.tweens.step(dt, "camera");
      this.ui.stepFloatingTexts(dt);

      for (const p of this.plugins) {
        if (p.runDuringHitStop) p.onAfterStep?.(dt, tick, this);
      }
      return;
    }

    this.input.step(dt);
    const menuActive = this.ui.handleMenuInput(this.input);

    for (const p of this.plugins) p.onBeforeStep?.(dt, tick, this);

    if (!menuActive) {
      this.tweens.step(dt, "sim");
      this.scenes.step(dt, tick);
      this.physics.step(dt, this.world);
      this.world.stepClock(dt);
      // Lock world.doc.time to exact integer active sim tick * fixedDt (zero floating-point drift)
      const simTick = Math.max(0, tick - this.loop.frozenTicks);
      this.world.doc.tick = simTick;
      this.world.doc.time = simTick * this.loop.fixedDt;
    }

    this.tweens.step(dt, "ui");
    this.tweens.step(dt, "camera");
    this.ui.stepFloatingTexts(dt);

    for (const p of this.plugins) p.onAfterStep?.(dt, tick, this);
  }

  /** Deterministically step `count` exact fixed ticks synchronously (for Node tests & AASprite-Bench). */
  stepTicks(count = 1): void {
    for (let i = 0; i < count; i++) {
      this.loop.stepOnce((dt, tick) => this.stepFixed(dt, tick));
    }
  }

  /** Render one frame (WebGL2 scene + 2D HUD overlay + plugin render hooks). */
  renderFrame(alpha = this.loop.alpha): void {
    this.scenes.render(alpha);
    if (this.renderer && this.renderer.isReady) {
      this.renderer.render(this.world);
    }
    if (this.ui.canvas) {
      const vpState = this.viewport?.getState();
      const w = vpState?.logicalWidth ?? (this.renderer?.canvas.clientWidth || 640);
      const h = vpState?.logicalHeight ?? (this.renderer?.canvas.clientHeight || 360);
      const vp = computeCameraViewProj(
        this.world.doc.camera,
        w / Math.max(h, 1),
        this.scratchView,
        this.scratchProj,
        this.scratchVp,
      );
      this.ui.beginFrame();
      this.ui.drawFloatingTexts(vp);
    }
    for (const p of this.plugins) p.onRender?.(alpha, this);
    if (this.ui.canvas) {
      this.ui.drawActiveMenu();
    }
  }

  /** Start the browser requestAnimationFrame fixed-timestep game loop. */
  start(): void {
    if (this.running || typeof requestAnimationFrame === "undefined") return;
    this.running = true;
    this.lastRafMs = performance.now();
    const tickFrame = (nowMs: number) => {
      if (!this.running) return;
      const frameDt = Math.max(0, (nowMs - this.lastRafMs) / 1000);
      this.lastRafMs = nowMs;
      const { alpha } = this.loop.advance(frameDt, (dt, tick) => this.stepFixed(dt, tick));
      if (this.loop.paused) {
        // UI & camera tweens continue running smoothly while simulation is paused
        this.tweens.step(Math.min(frameDt, 0.05), "ui");
        this.tweens.step(Math.min(frameDt, 0.05), "camera");
      }
      this.renderFrame(alpha);
      this.rafId = requestAnimationFrame(tickFrame);
    };
    this.rafId = requestAnimationFrame(tickFrame);
  }

  stop(): void {
    this.running = false;
    if (this.rafId !== null && typeof cancelAnimationFrame !== "undefined") {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  /** Fast (<0.2ms) binary snapshot of tick, sim RNG state, and all entity transforms. */
  snapshotBinary(customState?: Uint8Array): Uint8Array {
    return captureSimSnapshot(this.world, {
      tick: this.loop.tick,
      rngState: this.rng.sim.getState(),
      customState,
    });
  }

  /** Restore binary snapshot cleanly into loop, RNG, and SceneWorld. */
  restoreBinary(bytes: Uint8Array): Uint8Array {
    const res = restoreSimSnapshot(this.world, bytes);
    this.loop.reset(res.tick);
    this.rng.sim.setState(res.rngState);
    return res.customState;
  }

  /** Deterministic 32-bit FNV-1a checksum of current tick, sim RNG state, and all entities. */
  checksum(): number {
    return computeWorldChecksum(this.world, this.loop.tick, this.rng.sim.getState());
  }

  /** Tear down loop, scenes, plugins, audio, input, viewport, and GPU resources cleanly. */
  dispose(): void {
    this.stop();
    this.scenes.clear();
    for (let i = this.plugins.length - 1; i >= 0; i--) {
      this.plugins[i].dispose?.(this);
    }
    this.plugins.length = 0;
    this.tweens.clear();
    this.events.clear();
    this.input.dispose();
    this.audio.dispose();
    this.viewport?.dispose();
    this.unbindRendererWorld?.();
    this.renderer?.dispose();
  }
}

export function createGameApp(opts?: GameAppOptions): GameApp {
  return new GameApp(opts);
}
