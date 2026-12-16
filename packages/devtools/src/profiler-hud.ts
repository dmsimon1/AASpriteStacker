/**
 * Lightweight F3 Profiler HUD overlay for @aastack/devtools.
 * Renders frame-time sparkline <canvas>, FPS, drawCalls, vramMB, gpuAssets, entity count,
 * physics bodies, audio active voices, GC spike indicator (>32ms), Wireframe toggle,
 * and Pause / Step / 10s binary SimSnapshot Time Scrubber slider.
 * Graceful no-op in headless Node environments.
 */

import type { GameApp } from "@aastack/kernel";
import type { TimeScrubber } from "./time-scrubber.js";
import type { WireframeWorldPass } from "./wireframe-pass.js";

export type ProfilerHudPosition = "top-left" | "top-right" | "bottom-left" | "bottom-right";

export interface ProfilerHudOptions {
  /** Initial visibility (default false; toggle via F3 or toggle()). */
  visible?: boolean;
  /** Keyboard key toggling the HUD (default "F3"). */
  toggleKey?: string;
  /** Screen corner anchor (default "top-left"). */
  position?: ProfilerHudPosition;
  /** Mount container (defaults to document.body). */
  container?: HTMLElement | null;
  /** Optional WireframeWorldPass bound to the HUD wireframe toggle button. */
  wireframe?: WireframeWorldPass | null;
  /** Optional TimeScrubber bound to Pause / Step / 10s slider controls. */
  scrubber?: TimeScrubber | null;
  /** Frame time threshold in ms considered a GC / hitch spike (default 32). */
  gcSpikeThresholdMs?: number;
  /** DOM text refresh interval in ms to minimize layout churn (default 100). */
  refreshIntervalMs?: number;
}

export interface ProfilerMetrics {
  fps: number;
  frameMs: number;
  gpuMs: number | null;
  drawCalls: number;
  vramMB: number;
  gpuAssets: number;
  entityCount: number;
  visibleEntities: number;
  physicsBodies: number;
  audioVoices: number;
  gcSpikeCount: number;
  lastGcSpikeMs: number;
  isGcSpike: boolean;
  paused: boolean;
  wireframeEnabled: boolean;
  tick: number;
  time: number;
}

const SPARKLINE_SAMPLES = 120;
const HUD_STYLE_ID = "aastack-devtools-hud-style";

function ensureHudStyles(): void {
  if (typeof document === "undefined" || document.getElementById(HUD_STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = HUD_STYLE_ID;
  style.textContent = `
.aastack-profiler-hud {
  position: fixed;
  z-index: 2147483000;
  width: 288px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid rgba(148, 163, 184, 0.28);
  background: rgba(10, 14, 22, 0.88);
  color: #e2e8f0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11px;
  line-height: 1.4;
  font-variant-numeric: tabular-nums;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.48);
  backdrop-filter: blur(6px);
  user-select: none;
  box-sizing: border-box;
}
.aastack-profiler-hud[hidden] {
  display: none;
}
.aastack-profiler-hud .aa-hud-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}
.aastack-profiler-hud .aa-hud-title {
  font-weight: 700;
  font-size: 11px;
  letter-spacing: 0.04em;
  color: #93c5fd;
}
.aastack-profiler-hud .aa-hud-gc {
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 700;
  background: rgba(71, 85, 105, 0.45);
  color: #94a3b8;
}
.aastack-profiler-hud .aa-hud-gc[data-spike="true"] {
  background: rgba(239, 68, 68, 0.85);
  color: #ffffff;
}
.aastack-profiler-hud canvas.aa-hud-spark {
  display: block;
  width: 100%;
  height: 46px;
  border-radius: 6px;
  background: rgba(2, 6, 14, 0.72);
  border: 1px solid rgba(148, 163, 184, 0.16);
  margin-bottom: 8px;
}
.aastack-profiler-hud .aa-hud-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 3px 10px;
  margin-bottom: 8px;
}
.aastack-profiler-hud .aa-hud-row {
  display: flex;
  justify-content: space-between;
  gap: 6px;
}
.aastack-profiler-hud .aa-hud-label {
  color: #94a3b8;
}
.aastack-profiler-hud .aa-hud-val {
  color: #f8fafc;
  font-weight: 600;
}
.aastack-profiler-hud .aa-hud-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-bottom: 7px;
}
.aastack-profiler-hud button {
  min-block-size: 26px;
  padding: 3px 8px;
  border-radius: 5px;
  border: 1px solid rgba(148, 163, 184, 0.3);
  background: rgba(30, 41, 59, 0.82);
  color: #e2e8f0;
  font: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}
.aastack-profiler-hud button[aria-pressed="true"] {
  background: rgba(37, 99, 235, 0.85);
  border-color: #60a5fa;
  color: #ffffff;
}
.aastack-profiler-hud .aa-hud-scrub {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.aastack-profiler-hud .aa-hud-scrub-meta {
  display: flex;
  justify-content: space-between;
  color: #94a3b8;
  font-size: 10px;
}
.aastack-profiler-hud input[type="range"] {
  width: 100%;
  margin: 0;
  accent-color: #38bdf8;
  cursor: pointer;
}
`;
  document.head.append(style);
}

function applyCornerPosition(el: HTMLElement, pos: ProfilerHudPosition): void {
  el.style.top = pos.startsWith("top") ? "12px" : "";
  el.style.bottom = pos.startsWith("bottom") ? "12px" : "";
  el.style.left = pos.endsWith("left") ? "12px" : "";
  el.style.right = pos.endsWith("right") ? "12px" : "";
}

/**
 * F3-toggled profiler HUD displaying live WebGL/kernel metrics, frame-time sparkline,
 * GC spike alert (>32ms), wireframe pass toggle, and 10s TimeScrubber controls.
 */
export class ProfilerHud {
  private readonly app: GameApp;
  private readonly toggleKey: string;
  private readonly position: ProfilerHudPosition;
  private readonly container: HTMLElement | null;
  private readonly wireframe: WireframeWorldPass | null;
  private readonly scrubber: TimeScrubber | null;
  private readonly gcSpikeThresholdMs: number;
  private readonly refreshIntervalMs: number;

  private visible: boolean;
  private disposed = false;

  private frameHistory = new Float32Array(SPARKLINE_SAMPLES);
  private frameHead = 0;
  private frameCount = 0;
  private lastSampleNow = 0;
  private lastDomFlushNow = 0;
  private lastFrameMs = 16.67;
  private gcSpikeCount = 0;
  private lastGcSpikeMs = 0;
  private lastGcSpikeAt = -Infinity;

  private rootEl: HTMLElement | null = null;
  private sparkCanvas: HTMLCanvasElement | null = null;
  private sparkCtx: CanvasRenderingContext2D | null = null;
  private gcBadgeEl: HTMLSpanElement | null = null;
  private vals: Record<string, HTMLSpanElement> = {};
  private wireframeBtn: HTMLButtonElement | null = null;
  private pauseBtn: HTMLButtonElement | null = null;
  private sliderEl: HTMLInputElement | null = null;
  private scrubMetaLeftEl: HTMLSpanElement | null = null;
  private scrubMetaRightEl: HTMLSpanElement | null = null;
  private keydownHandler: ((ev: KeyboardEvent) => void) | null = null;

  constructor(app: GameApp, opts: ProfilerHudOptions = {}) {
    this.app = app;
    this.toggleKey = opts.toggleKey ?? "F3";
    this.position = opts.position ?? "top-left";
    this.container = opts.container ?? (typeof document !== "undefined" ? document.body : null);
    this.wireframe = opts.wireframe ?? null;
    this.scrubber = opts.scrubber ?? null;
    this.gcSpikeThresholdMs = Math.max(1, opts.gcSpikeThresholdMs ?? 32);
    this.refreshIntervalMs = Math.max(16, opts.refreshIntervalMs ?? 100);
    this.visible = Boolean(opts.visible);

    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      this.keydownHandler = (ev: KeyboardEvent) => {
        if (ev.key === this.toggleKey) {
          ev.preventDefault();
          this.toggle();
        }
      };
      window.addEventListener("keydown", this.keydownHandler);
    }

    if (this.visible) {
      this.ensureDom();
      this.flushDom(true);
    }
  }

  private ensureDom(): void {
    if (this.rootEl || typeof document === "undefined" || !this.container) return;
    ensureHudStyles();

    const root = document.createElement("aside");
    root.className = "aastack-profiler-hud";
    root.setAttribute("aria-label", "AASprite Profiler HUD");
    root.hidden = !this.visible;
    applyCornerPosition(root, this.position);

    const header = document.createElement("div");
    header.className = "aa-hud-header";
    const title = document.createElement("span");
    title.className = "aa-hud-title";
    title.textContent = `AASTACK PROFILER [${this.toggleKey}]`;
    const gcBadge = document.createElement("span");
    gcBadge.className = "aa-hud-gc";
    gcBadge.textContent = "GC OK";
    header.append(title, gcBadge);

    const canvas = document.createElement("canvas");
    canvas.className = "aa-hud-spark";
    canvas.width = 264;
    canvas.height = 46;
    canvas.setAttribute("aria-label", "Frame time sparkline");

    const grid = document.createElement("div");
    grid.className = "aa-hud-grid";
    const metricsDef: Array<[string, string]> = [
      ["fps", "FPS"],
      ["frameMs", "Frame"],
      ["drawCalls", "Draws"],
      ["vramMB", "VRAM"],
      ["gpuAssets", "GPU Assets"],
      ["entities", "Entities"],
      ["bodies", "Bodies"],
      ["voices", "Audio"],
    ];
    for (const [key, label] of metricsDef) {
      const row = document.createElement("div");
      row.className = "aa-hud-row";
      const lbl = document.createElement("span");
      lbl.className = "aa-hud-label";
      lbl.textContent = label;
      const val = document.createElement("span");
      val.className = "aa-hud-val";
      val.textContent = "0";
      row.append(lbl, val);
      grid.append(row);
      this.vals[key] = val;
    }

    const controls = document.createElement("div");
    controls.className = "aa-hud-controls";

    const wfBtn = document.createElement("button");
    wfBtn.type = "button";
    wfBtn.textContent = "Wireframe";
    wfBtn.setAttribute("aria-pressed", String(Boolean(this.wireframe?.enabled)));
    wfBtn.disabled = !this.wireframe;
    wfBtn.addEventListener("click", () => {
      if (!this.wireframe) return;
      const next = !this.wireframe.enabled;
      this.wireframe.setEnabled(next);
      wfBtn.setAttribute("aria-pressed", String(next));
      if (this.app.loop.paused) this.app.renderFrame(1);
    });

    const pauseBtn = document.createElement("button");
    pauseBtn.type = "button";
    pauseBtn.textContent = "Pause";
    pauseBtn.setAttribute("aria-pressed", String(this.app.loop.paused));
    pauseBtn.addEventListener("click", () => {
      const nextPaused = !this.isPaused();
      if (this.scrubber) {
        this.scrubber.setPaused(nextPaused, this.app);
      } else if (nextPaused) {
        this.app.loop.pause();
      } else {
        this.app.loop.resume();
      }
      this.flushDom(true);
    });

    const stepBackBtn = document.createElement("button");
    stepBackBtn.type = "button";
    stepBackBtn.textContent = "-1f";
    stepBackBtn.setAttribute("aria-label", "Step back one frame");
    stepBackBtn.addEventListener("click", () => {
      if (!this.scrubber) return;
      this.scrubber.setPaused(true, this.app);
      this.scrubber.stepBack(this.app, 1);
      this.app.renderFrame(1);
      this.flushDom(true);
    });

    const stepFwdBtn = document.createElement("button");
    stepFwdBtn.type = "button";
    stepFwdBtn.textContent = "+1f";
    stepFwdBtn.setAttribute("aria-label", "Step forward one frame");
    stepFwdBtn.addEventListener("click", () => {
      if (this.scrubber) {
        this.scrubber.setPaused(true, this.app);
        const range = this.scrubber.getRange();
        if (range.count > 0 && range.current < range.max) {
          this.scrubber.stepForward(this.app, 1);
        } else {
          this.app.stepTicks(1);
          this.scrubber.record(this.app);
        }
      } else {
        this.app.loop.pause();
        this.app.stepTicks(1);
      }
      this.app.renderFrame(1);
      this.flushDom(true);
    });

    controls.append(wfBtn, pauseBtn, stepBackBtn, stepFwdBtn);

    const scrubWrap = document.createElement("div");
    scrubWrap.className = "aa-hud-scrub";

    const scrubMeta = document.createElement("div");
    scrubMeta.className = "aa-hud-scrub-meta";
    const metaL = document.createElement("span");
    metaL.textContent = "Time Scrubber (10s)";
    const metaR = document.createElement("span");
    metaR.textContent = "tick 0";
    scrubMeta.append(metaL, metaR);

    const slider = document.createElement("input");
    slider.type = "range";
    slider.min = "0";
    slider.max = "0";
    slider.value = "0";
    slider.disabled = !this.scrubber;
    slider.setAttribute("aria-label", "10-second simulation time scrubber");
    slider.addEventListener("input", () => {
      if (!this.scrubber) return;
      this.scrubber.setPaused(true, this.app);
      const idx = Number(slider.value);
      this.scrubber.scrubTo(idx, this.app);
      this.app.renderFrame(1);
      this.flushDom(true);
    });

    scrubWrap.append(scrubMeta, slider);
    root.append(header, canvas, grid, controls, scrubWrap);
    this.container.append(root);

    this.rootEl = root;
    this.sparkCanvas = canvas;
    this.sparkCtx = canvas.getContext("2d");
    this.gcBadgeEl = gcBadge;
    this.wireframeBtn = wfBtn;
    this.pauseBtn = pauseBtn;
    this.sliderEl = slider;
    this.scrubMetaLeftEl = metaL;
    this.scrubMetaRightEl = metaR;
  }

  private isPaused(): boolean {
    return this.scrubber ? this.scrubber.isPaused() || this.app.loop.paused : this.app.loop.paused;
  }

  /** Record a frame duration sample (in ms) and update the sparkline/HUD when visible. */
  sample(explicitFrameMs?: number): void {
    if (this.disposed) return;
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    let frameMs: number;
    if (typeof explicitFrameMs === "number" && Number.isFinite(explicitFrameMs)) {
      frameMs = Math.max(0, explicitFrameMs);
    } else if (this.lastSampleNow > 0) {
      frameMs = Math.max(0, now - this.lastSampleNow);
    } else {
      frameMs = this.app.renderer ? this.app.renderer.getStats().frameMs : 16.67;
    }
    this.lastSampleNow = now;
    this.lastFrameMs = frameMs;

    this.frameHistory[this.frameHead] = frameMs;
    this.frameHead = (this.frameHead + 1) % SPARKLINE_SAMPLES;
    if (this.frameCount < SPARKLINE_SAMPLES) this.frameCount++;

    if (frameMs > this.gcSpikeThresholdMs) {
      this.gcSpikeCount++;
      this.lastGcSpikeMs = Number(frameMs.toFixed(1));
      this.lastGcSpikeAt = now;
    }

    if (this.visible) {
      this.drawSparkline();
      if (now - this.lastDomFlushNow >= this.refreshIntervalMs) {
        this.flushDom(false, now);
      }
    }
  }

  /** Read structured profiler metrics (works in both browser and pure headless Node). */
  getSnapshot(): ProfilerMetrics {
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    const stats = this.app.renderer ? this.app.renderer.getStats() : null;
    const isGcSpike =
      this.lastFrameMs > this.gcSpikeThresholdMs || now - this.lastGcSpikeAt <= 1500;
    const fps =
      stats && stats.fps > 0
        ? stats.fps
        : this.lastFrameMs > 0.1
          ? Math.min(240, Math.round(1000 / this.lastFrameMs))
          : 0;
    return {
      fps,
      frameMs: Number(this.lastFrameMs.toFixed(2)),
      gpuMs: stats?.gpuMs ?? null,
      drawCalls: stats?.drawCalls ?? 0,
      vramMB: stats?.vramMB ?? 0,
      gpuAssets: stats?.gpuAssets ?? 0,
      entityCount: this.app.world.doc.entities.length,
      visibleEntities: stats?.visibleEntities ?? this.app.world.doc.entities.length,
      physicsBodies: this.app.physics.listBodies().length,
      audioVoices: this.app.audio.getActiveVoiceCount(),
      gcSpikeCount: this.gcSpikeCount,
      lastGcSpikeMs: this.lastGcSpikeMs,
      isGcSpike,
      paused: this.isPaused(),
      wireframeEnabled: Boolean(this.wireframe?.enabled),
      tick: this.app.loop.tick,
      time: Number(this.app.loop.time.toFixed(3)),
    };
  }

  private drawSparkline(): void {
    const ctx = this.sparkCtx;
    const canvas = this.sparkCanvas;
    if (!ctx || !canvas) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const maxMs = Math.max(40, this.gcSpikeThresholdMs * 1.4);
    const y60 = h - (16.67 / maxMs) * h;
    const yGc = h - (this.gcSpikeThresholdMs / maxMs) * h;

    // 60fps reference line (16.67ms)
    ctx.strokeStyle = "rgba(74, 222, 128, 0.35)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y60);
    ctx.lineTo(w, y60);
    ctx.stroke();

    // GC spike reference line (32ms)
    ctx.strokeStyle = "rgba(248, 113, 113, 0.5)";
    ctx.beginPath();
    ctx.moveTo(0, yGc);
    ctx.lineTo(w, yGc);
    ctx.stroke();

    const n = this.frameCount;
    if (n === 0) return;
    const barW = w / SPARKLINE_SAMPLES;
    const startIdx = (this.frameHead - n + SPARKLINE_SAMPLES) % SPARKLINE_SAMPLES;
    for (let i = 0; i < n; i++) {
      const ms = this.frameHistory[(startIdx + i) % SPARKLINE_SAMPLES];
      const clamped = Math.min(maxMs, Math.max(0, ms));
      const barH = Math.max(1, (clamped / maxMs) * h);
      const x = (SPARKLINE_SAMPLES - n + i) * barW;
      ctx.fillStyle =
        ms > this.gcSpikeThresholdMs
          ? "#ef4444"
          : ms > 16.8
            ? "#f59e0b"
            : "#38bdf8";
      ctx.fillRect(x, h - barH, Math.max(1, barW - 0.5), barH);
    }
  }

  private flushDom(force: boolean, nowMs?: number): void {
    if (!this.rootEl) return;
    const now = nowMs ?? (typeof performance !== "undefined" ? performance.now() : Date.now());
    if (!force && now - this.lastDomFlushNow < this.refreshIntervalMs) return;
    this.lastDomFlushNow = now;

    const m = this.getSnapshot();
    if (this.vals.fps) this.vals.fps.textContent = String(m.fps);
    if (this.vals.frameMs) {
      this.vals.frameMs.textContent =
        m.gpuMs !== null ? `${m.frameMs.toFixed(1)}ms (GPU ${m.gpuMs.toFixed(1)})` : `${m.frameMs.toFixed(1)}ms`;
    }
    if (this.vals.drawCalls) this.vals.drawCalls.textContent = String(m.drawCalls);
    if (this.vals.vramMB) this.vals.vramMB.textContent = `${m.vramMB.toFixed(2)} MB`;
    if (this.vals.gpuAssets) this.vals.gpuAssets.textContent = String(m.gpuAssets);
    if (this.vals.entities) this.vals.entities.textContent = `${m.visibleEntities}/${m.entityCount}`;
    if (this.vals.bodies) this.vals.bodies.textContent = String(m.physicsBodies);
    if (this.vals.voices) this.vals.voices.textContent = String(m.audioVoices);

    if (this.gcBadgeEl) {
      this.gcBadgeEl.setAttribute("data-spike", String(m.isGcSpike));
      this.gcBadgeEl.textContent = m.isGcSpike
        ? `GC SPIKE ${m.lastGcSpikeMs}ms (#${m.gcSpikeCount})`
        : m.gcSpikeCount > 0
          ? `GC ${m.gcSpikeCount}`
          : "GC OK";
    }

    if (this.wireframeBtn) {
      this.wireframeBtn.setAttribute("aria-pressed", String(m.wireframeEnabled));
      this.wireframeBtn.textContent = m.wireframeEnabled ? "Wireframe ON" : "Wireframe";
    }

    if (this.pauseBtn) {
      this.pauseBtn.setAttribute("aria-pressed", String(m.paused));
      this.pauseBtn.textContent = m.paused ? "Resume" : "Pause";
    }

    if (this.sliderEl && this.scrubber) {
      const range = this.scrubber.getRange();
      this.sliderEl.disabled = range.count === 0;
      this.sliderEl.min = String(range.min);
      this.sliderEl.max = String(range.max);
      this.sliderEl.value = String(Math.max(0, range.current));
      if (this.scrubMetaLeftEl) {
        const offsetFrames = range.count > 0 ? range.max - Math.max(0, range.current) : 0;
        const offsetSec = (offsetFrames * this.app.loop.fixedDt).toFixed(2);
        this.scrubMetaLeftEl.textContent =
          offsetFrames > 0 ? `Scrub -${offsetSec}s (${range.count}/${range.capacity})` : `Live (${range.count}/${range.capacity})`;
      }
      if (this.scrubMetaRightEl) {
        this.scrubMetaRightEl.textContent = `tick ${range.currentTick}`;
      }
    } else if (this.scrubMetaRightEl) {
      this.scrubMetaRightEl.textContent = `tick ${m.tick}`;
    }
  }

  show(): void {
    if (this.disposed) return;
    this.visible = true;
    this.ensureDom();
    if (this.rootEl) {
      this.rootEl.hidden = false;
      this.drawSparkline();
      this.flushDom(true);
    }
  }

  hide(): void {
    this.visible = false;
    if (this.rootEl) {
      this.rootEl.hidden = true;
    }
  }

  toggle(): boolean {
    if (this.visible) this.hide();
    else this.show();
    return this.visible;
  }

  isVisible(): boolean {
    return this.visible;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.keydownHandler && typeof window !== "undefined") {
      window.removeEventListener("keydown", this.keydownHandler);
      this.keydownHandler = null;
    }
    if (this.rootEl) {
      this.rootEl.remove();
      this.rootEl = null;
    }
    this.sparkCanvas = null;
    this.sparkCtx = null;
    this.visible = false;
  }
}
