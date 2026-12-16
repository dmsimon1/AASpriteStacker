/**
 * Crash Recovery Overlay and AI Debug Bundle generator for @aastack/devtools.
 * Hooks renderer.onError, renderer.onContextEvent, and window error/unhandledrejection events,
 * builds a structured JSON debug snapshot, and presents a native modal <dialog> with a
 * "Copy AI Debug Bundle" action in browser environments (graceful headless support in Node).
 */

import type { EngineTelemetry, RendererErrorEvent } from "@aastack/core";
import type { GameApp } from "@aastack/kernel";

export type CrashSource = "renderer" | "context" | "window" | "unhandledrejection" | "manual";

export interface RecordedError {
  source: CrashSource;
  code?: string;
  message: string;
  stack?: string;
  timestamp: number;
}

export interface GpuEnvironmentInfo {
  vendor: string | null;
  renderer: string | null;
  version: string | null;
  shadingLanguageVersion: string | null;
}

export interface AiDebugBundle {
  format: "aastack-ai-debug-bundle";
  formatVersion: 1;
  capturedAt: string;
  error: RecordedError | null;
  recentErrors: RecordedError[];
  engine: {
    tick: number;
    time: number;
    paused: boolean;
    checksum: string;
    entityCount: number;
    assetCount: number;
    physicsBodyCount: number;
    audioActiveVoices: number;
    vramMB: number;
    gpuAssets: number;
    stats: EngineTelemetry | null;
  };
  environment: {
    runtime: "browser" | "node";
    userAgent: string;
    platform: string;
    dpr: number;
    viewport: { width: number; height: number } | null;
    gpu: GpuEnvironmentInfo | null;
  };
}

export interface CrashOverlayOptions {
  /** Mount container for the recovery dialog (defaults to document.body). */
  container?: HTMLElement | null;
  /** Hook window error & unhandledrejection events (default true in browsers). */
  captureWindowErrors?: boolean;
  /** Maximum recent errors retained in bundle history (default 20). */
  maxRecentErrors?: number;
  /** Optional callback invoked whenever a crash or context loss is captured. */
  onCrash?: (bundle: AiDebugBundle) => void;
}

function normalizeError(err: unknown, source: CrashSource): RecordedError {
  const timestamp = Date.now();
  if (err && typeof err === "object") {
    const rec = err as Partial<RecordedError & RendererErrorEvent & Error>;
    if (typeof rec.source === "string" && typeof rec.message === "string" && typeof rec.timestamp === "number") {
      return {
        source: rec.source as CrashSource,
        ...(rec.code ? { code: String(rec.code) } : {}),
        message: rec.message,
        ...(rec.stack ? { stack: String(rec.stack) } : {}),
        timestamp: rec.timestamp,
      };
    }
    if (err instanceof Error) {
      return {
        source,
        code: err.name || "Error",
        message: err.message || String(err),
        ...(err.stack ? { stack: err.stack } : {}),
        timestamp,
      };
    }
    if (typeof rec.message === "string") {
      return {
        source,
        ...(rec.code ? { code: String(rec.code) } : {}),
        message: rec.message,
        ...(rec.cause instanceof Error && rec.cause.stack ? { stack: rec.cause.stack } : {}),
        timestamp,
      };
    }
  }
  return {
    source,
    message: typeof err === "string" ? err : String(err ?? "Unknown error"),
    timestamp,
  };
}

function readGpuInfo(app: GameApp): GpuEnvironmentInfo | null {
  if (!app.renderer || typeof window === "undefined") return null;
  try {
    const gl = app.renderer.canvas.getContext("webgl2");
    if (!gl || gl.isContextLost()) return null;
    const dbg = gl.getExtension("WEBGL_debug_renderer_info") as
      | { UNMASKED_VENDOR_WEBGL: number; UNMASKED_RENDERER_WEBGL: number }
      | null;
    const vendor = dbg
      ? (gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) as string | null)
      : (gl.getParameter(gl.VENDOR) as string | null);
    const renderer = dbg
      ? (gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) as string | null)
      : (gl.getParameter(gl.RENDERER) as string | null);
    const version = gl.getParameter(gl.VERSION) as string | null;
    const shadingLanguageVersion = gl.getParameter(gl.SHADING_LANGUAGE_VERSION) as string | null;
    return {
      vendor: vendor ?? null,
      renderer: renderer ?? null,
      version: version ?? null,
      shadingLanguageVersion: shadingLanguageVersion ?? null,
    };
  } catch {
    return null;
  }
}

/**
 * Build a structured, AI-agent-ready JSON debug snapshot containing engine telemetry, VRAM,
 * entity/physics/audio counts, deterministic checksum, recent errors, and userAgent/GPU info.
 */
export function buildAiDebugBundle(
  app: GameApp,
  error?: unknown,
  recentErrors: readonly RecordedError[] = [],
): AiDebugBundle {
  const isBrowser = typeof window !== "undefined" && typeof document !== "undefined";
  let stats: EngineTelemetry | null = null;
  try {
    stats = app.renderer ? app.renderer.getStats() : null;
  } catch {
    stats = null;
  }

  let checksumHex = "00000000";
  try {
    checksumHex = (app.checksum() >>> 0).toString(16).padStart(8, "0");
  } catch {
    checksumHex = "error";
  }

  let entityCount = 0;
  let assetCount = 0;
  try {
    entityCount = app.world.doc.entities.length;
    assetCount = app.world.listAssets().length;
  } catch {
    entityCount = 0;
  }

  let physicsBodyCount = 0;
  try {
    physicsBodyCount = app.physics.listBodies().length;
  } catch {
    physicsBodyCount = 0;
  }

  let audioActiveVoices = 0;
  try {
    audioActiveVoices = app.audio.getActiveVoiceCount();
  } catch {
    audioActiveVoices = 0;
  }

  const normalizedErr = error !== undefined && error !== null ? normalizeError(error, "manual") : null;
  const gProc = (globalThis as unknown as { process?: { version?: string; platform?: string } }).process;
  const userAgent =
    typeof navigator !== "undefined" && typeof navigator.userAgent === "string"
      ? navigator.userAgent
      : gProc?.version
        ? `Node.js ${gProc.version}`
        : "unknown";
  const platform =
    typeof navigator !== "undefined" && typeof navigator.platform === "string"
      ? navigator.platform
      : gProc?.platform ?? "unknown";

  const dpr = isBrowser ? window.devicePixelRatio || 1 : 1;
  const viewport = isBrowser
    ? { width: window.innerWidth || 0, height: window.innerHeight || 0 }
    : null;

  return {
    format: "aastack-ai-debug-bundle",
    formatVersion: 1,
    capturedAt: new Date().toISOString(),
    error: normalizedErr,
    recentErrors: recentErrors.map((e) => ({ ...e })),
    engine: {
      tick: app.loop.tick,
      time: Number(app.loop.time.toFixed(3)),
      paused: app.loop.paused,
      checksum: checksumHex,
      entityCount,
      assetCount,
      physicsBodyCount,
      audioActiveVoices,
      vramMB: stats?.vramMB ?? 0,
      gpuAssets: stats?.gpuAssets ?? 0,
      stats,
    },
    environment: {
      runtime: isBrowser ? "browser" : "node",
      userAgent,
      platform,
      dpr,
      viewport,
      gpu: readGpuInfo(app),
    },
  };
}

function legacyCopyText(text: string): boolean {
  if (typeof document === "undefined" || !document.body) return false;
  const previousFocus = document.activeElement as HTMLElement | null;
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.cssText = "position:fixed;inset-block-start:0;inset-inline-start:0;opacity:0;pointer-events:none;";
  document.body.append(field);
  field.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    field.remove();
    previousFocus?.focus?.({ preventScroll: true });
  }
}

const CRASH_STYLE_ID = "aastack-devtools-crash-style";

function ensureCrashStyles(): void {
  if (typeof document === "undefined" || document.getElementById(CRASH_STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = CRASH_STYLE_ID;
  style.textContent = `
dialog.aastack-crash-dialog {
  max-width: min(680px, 92vw);
  width: 100%;
  padding: 20px 22px;
  border-radius: 12px;
  border: 1px solid rgba(255, 92, 92, 0.55);
  background: rgba(12, 16, 24, 0.96);
  color: #eef2f8;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 13px;
  line-height: 1.45;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.65);
}
dialog.aastack-crash-dialog:modal {
  overscroll-behavior: contain;
}
dialog.aastack-crash-dialog::backdrop {
  overflow: hidden;
  overscroll-behavior: contain;
  background: rgba(4, 8, 16, 0.78);
  backdrop-filter: blur(4px);
}
dialog.aastack-crash-dialog h1 {
  margin: 0 0 8px 0;
  font-size: 16px;
  font-weight: 700;
  color: #ff7b7b;
}
dialog.aastack-crash-dialog .aastack-crash-msg {
  margin: 0 0 12px 0;
  color: #f8fafc;
  word-break: break-word;
}
dialog.aastack-crash-dialog pre {
  margin: 0 0 14px 0;
  padding: 10px 12px;
  max-height: 240px;
  overflow: auto;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.12);
  font-size: 11px;
  color: #cbd5e1;
}
dialog.aastack-crash-dialog .aastack-crash-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
dialog.aastack-crash-dialog button {
  min-inline-size: 36px;
  min-block-size: 34px;
  padding: 6px 12px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: rgba(255, 255, 255, 0.08);
  color: #f8fafc;
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
dialog.aastack-crash-dialog button.aastack-crash-primary {
  background: #2563eb;
  border-color: #3b82f6;
}
dialog.aastack-crash-dialog .aastack-copy-status {
  font-size: 12px;
  color: #4ade80;
  opacity: 0;
  transition: opacity 0.15s ease;
}
dialog.aastack-crash-dialog .aastack-copy-status[data-visible="true"] {
  opacity: 1;
}
dialog.aastack-crash-dialog .aastack-copy-status[data-failed="true"] {
  color: #f87171;
}
`;
  document.head.append(style);
}

let crashDialogSeq = 0;

/**
 * Fatal error and WebGL2 context-loss recovery overlay with one-click "Copy AI Debug Bundle".
 */
export class CrashOverlay {
  private readonly app: GameApp;
  private readonly container: HTMLElement | null;
  private readonly maxRecentErrors: number;
  private readonly onCrash?: (bundle: AiDebugBundle) => void;

  private recentErrors: RecordedError[] = [];
  private lastBundle: AiDebugBundle | null = null;
  private visible = false;
  private contextLostActive = false;
  private cleanups: Array<() => void> = [];

  private dialogEl: HTMLDialogElement | null = null;
  private titleEl: HTMLHeadingElement | null = null;
  private msgEl: HTMLParagraphElement | null = null;
  private codeEl: HTMLElement | null = null;
  private statusEl: HTMLSpanElement | null = null;
  private copyBtnEl: HTMLButtonElement | null = null;
  private statusTimer: ReturnType<typeof setTimeout> | null = null;
  private lastStatusMessage = "";
  private disposed = false;

  constructor(app: GameApp, opts: CrashOverlayOptions = {}) {
    this.app = app;
    this.container = opts.container ?? (typeof document !== "undefined" ? document.body : null);
    this.maxRecentErrors = Math.max(1, Math.floor(opts.maxRecentErrors ?? 20));
    this.onCrash = opts.onCrash;

    if (app.renderer) {
      this.cleanups.push(
        app.renderer.onError((err) => {
          this.reportError(err, "renderer");
        }),
      );
      this.cleanups.push(
        app.renderer.onContextEvent((ev) => {
          if (ev === "lost") {
            this.contextLostActive = true;
            this.reportError(
              { code: "context-lost", message: "WebGL2 graphics context lost. Waiting for GPU recovery." },
              "context",
            );
          } else if (ev === "restored") {
            this.contextLostActive = false;
            if (this.visible) this.hide();
          }
        }),
      );
    }

    const captureWindow = opts.captureWindowErrors !== false;
    if (captureWindow && typeof window !== "undefined" && typeof window.addEventListener === "function") {
      const onError = (ev: ErrorEvent) => {
        this.reportError(ev.error ?? ev.message ?? "Uncaught window error", "window");
      };
      const onRejection = (ev: PromiseRejectionEvent) => {
        this.reportError(ev.reason ?? "Unhandled promise rejection", "unhandledrejection");
      };
      window.addEventListener("error", onError);
      window.addEventListener("unhandledrejection", onRejection);
      this.cleanups.push(() => {
        window.removeEventListener("error", onError);
        window.removeEventListener("unhandledrejection", onRejection);
      });
    }
  }

  private pushError(rec: RecordedError): void {
    this.recentErrors.push(rec);
    if (this.recentErrors.length > this.maxRecentErrors) {
      this.recentErrors.shift();
    }
  }

  private ensureDom(): void {
    if (this.dialogEl || typeof document === "undefined" || !this.container) return;
    ensureCrashStyles();

    const seq = ++crashDialogSeq;
    const titleId = `aastack-crash-title-${seq}`;

    const dialog = document.createElement("dialog");
    dialog.className = "aastack-crash-dialog";
    dialog.setAttribute("aria-labelledby", titleId);

    const h1 = document.createElement("h1");
    h1.id = titleId;
    h1.textContent = "Engine Recovery Overlay";

    const msg = document.createElement("p");
    msg.className = "aastack-crash-msg";

    const pre = document.createElement("pre");
    pre.tabIndex = 0;
    const code = document.createElement("code");
    pre.append(code);

    const actions = document.createElement("div");
    actions.className = "aastack-crash-actions";

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "aastack-crash-primary";
    copyBtn.textContent = "Copy AI Debug Bundle";
    copyBtn.autofocus = true;

    const status = document.createElement("span");
    status.className = "aastack-copy-status";
    status.setAttribute("role", "status");

    const reloadBtn = document.createElement("button");
    reloadBtn.type = "button";
    reloadBtn.textContent = "Reload Page";
    reloadBtn.addEventListener("click", () => {
      if (typeof window !== "undefined" && window.location) {
        window.location.reload();
      }
    });

    const dismissBtn = document.createElement("button");
    dismissBtn.type = "button";
    dismissBtn.textContent = "Dismiss";
    dismissBtn.addEventListener("click", () => {
      this.hide();
    });

    copyBtn.addEventListener("click", () => {
      void this.copyBundleToClipboard();
    });

    dialog.addEventListener("close", () => {
      this.visible = false;
      dialog.returnValue = "";
    });

    actions.append(copyBtn, reloadBtn, dismissBtn, status);
    dialog.append(h1, msg, pre, actions);
    this.container.append(dialog);

    this.dialogEl = dialog;
    this.titleEl = h1;
    this.msgEl = msg;
    this.codeEl = code;
    this.statusEl = status;
    this.copyBtnEl = copyBtn;
  }

  private announceCopyStatus(ok: boolean): void {
    const status = this.statusEl;
    const btn = this.copyBtnEl;
    if (!status || !btn) return;
    if (this.statusTimer !== null) clearTimeout(this.statusTimer);
    btn.removeAttribute("data-copied");
    btn.removeAttribute("data-failed");
    status.removeAttribute("data-failed");
    status.setAttribute("data-visible", "true");

    let text = ok ? "Copied" : "Copy failed";
    if (text === this.lastStatusMessage) text += "\u00A0";
    this.lastStatusMessage = text;

    status.textContent = "";
    btn.setAttribute(ok ? "data-copied" : "data-failed", "");
    if (!ok) status.setAttribute("data-failed", "true");

    const setMsg = () => {
      status.textContent = text;
    };
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(setMsg);
    else setMsg();

    this.statusTimer = setTimeout(() => {
      btn.removeAttribute("data-copied");
      btn.removeAttribute("data-failed");
      status.removeAttribute("data-visible");
      status.removeAttribute("data-failed");
      status.textContent = "";
      this.statusTimer = null;
    }, 2200);
  }

  /** Copy the latest AI Debug Bundle JSON to clipboard (Async Clipboard API with textarea fallback). */
  async copyBundleToClipboard(): Promise<boolean> {
    const bundle = this.lastBundle ?? buildAiDebugBundle(this.app, null, this.recentErrors);
    const json = JSON.stringify(bundle, null, 2);
    let ok = false;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(json);
        ok = true;
      } else {
        ok = legacyCopyText(json);
      }
    } catch {
      ok = legacyCopyText(json);
    }
    this.announceCopyStatus(ok);
    return ok;
  }

  /** Record an error, generate an AI Debug Bundle, and display the recovery overlay in browsers. */
  reportError(err: unknown, source: CrashSource = "manual"): AiDebugBundle {
    if (this.disposed) {
      return buildAiDebugBundle(this.app, err, this.recentErrors);
    }
    const rec = normalizeError(err, source);
    this.pushError(rec);
    const bundle = buildAiDebugBundle(this.app, rec, this.recentErrors);
    this.lastBundle = bundle;
    this.visible = true;

    this.ensureDom();
    if (this.dialogEl && this.titleEl && this.msgEl && this.codeEl) {
      this.titleEl.textContent =
        this.contextLostActive || rec.code === "context-lost"
          ? "WebGL2 Context Lost"
          : "Engine Recovery Overlay";
      this.msgEl.textContent = rec.code ? `[${rec.code}] ${rec.message}` : rec.message;
      this.codeEl.textContent = JSON.stringify(bundle, null, 2);
      if (!this.dialogEl.open) {
        if (typeof this.dialogEl.showModal === "function") {
          try {
            this.dialogEl.showModal();
          } catch {
            this.dialogEl.setAttribute("open", "");
          }
        } else {
          this.dialogEl.setAttribute("open", "");
        }
      }
    }

    try {
      this.onCrash?.(bundle);
    } catch {
      // Never cascade exceptions inside crash callback
    }
    return bundle;
  }

  show(error?: unknown): AiDebugBundle {
    return this.reportError(error ?? "Manual debug snapshot requested.", "manual");
  }

  hide(): void {
    this.visible = false;
    if (this.dialogEl && this.dialogEl.open) {
      if (typeof this.dialogEl.close === "function") {
        this.dialogEl.close();
      } else {
        this.dialogEl.removeAttribute("open");
      }
    }
  }

  isVisible(): boolean {
    return this.visible;
  }

  getRecentErrors(): readonly RecordedError[] {
    return this.recentErrors;
  }

  getLastBundle(): AiDebugBundle | null {
    return this.lastBundle;
  }

  clearErrors(): void {
    this.recentErrors.length = 0;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const fn of this.cleanups) fn();
    this.cleanups.length = 0;
    if (this.statusTimer !== null) {
      clearTimeout(this.statusTimer);
      this.statusTimer = null;
    }
    if (this.dialogEl) {
      if (this.dialogEl.open && typeof this.dialogEl.close === "function") {
        this.dialogEl.close();
      }
      this.dialogEl.remove();
      this.dialogEl = null;
    }
    this.visible = false;
  }
}
