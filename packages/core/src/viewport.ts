/**
 * Responsive Viewport Manager for @aastack/core/viewport.
 * Handles aspect-ratio fitting ("expand" | "fit" | "integer" | "cover"),
 * ResizeObserver-cached CSS dimensions (zero per-frame layout thrash),
 * live iOS/Android safe-area insets, client->game coordinate mapping,
 * and composite WebGL + HUD screenshot/video capture.
 */

export type ViewportFitMode = "expand" | "fit" | "integer" | "cover";

export interface SafeAreaInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface ViewportState {
  /** Container CSS width in logical pixels. */
  containerWidth: number;
  /** Container CSS height in logical pixels. */
  containerHeight: number;
  /** Fitted canvas CSS width in logical pixels. */
  cssWidth: number;
  /** Fitted canvas CSS height in logical pixels. */
  cssHeight: number;
  /** Logical game coordinate space width. */
  logicalWidth: number;
  /** Logical game coordinate space height. */
  logicalHeight: number;
  /** Horizontal letterbox offset in CSS pixels within container. */
  offsetX: number;
  /** Vertical letterbox offset in CSS pixels within container. */
  offsetY: number;
  /** Active scale multiplier from logical game pixels to CSS pixels. */
  scale: number;
  /** Effective device pixel ratio clamped by maxDpr. */
  dpr: number;
  /** Current viewport aspect ratio (cssWidth / cssHeight). */
  aspect: number;
  /** Live notch / home-indicator safe-area insets in CSS pixels. */
  safeArea: SafeAreaInsets;
}

export interface ViewportManagerOptions {
  /** Scaling policy (default "expand"). */
  mode?: ViewportFitMode;
  /** Target design width for "fit", "integer", and "cover" modes (default 640). */
  designWidth?: number;
  /** Target design height for "fit", "integer", and "cover" modes (default 360). */
  designHeight?: number;
  /** Maximum device pixel ratio (default 2.0). */
  maxDpr?: number;
  /** Callback invoked whenever container size, orientation, or mode changes. */
  onResize?: (state: ViewportState) => void;
}

export interface CompositeStreamHandle {
  stream: MediaStream;
  /** Blit current WebGL canvas + optional UI overlay canvas into the recording buffer. */
  update(): void;
  /** Stop tracks and release the internal compositing canvas. */
  stop(): void;
}

export interface ViewportManager {
  getState(): ViewportState;
  resize(): ViewportState;
  setMode(mode: ViewportFitMode): ViewportState;
  /** Map pointer/touch clientX, clientY coordinates into logical game coordinates. */
  clientToGame(clientX: number, clientY: number): { x: number; y: number; inBounds: boolean };
  /** Flatten the WebGL canvas + optional HUD overlay canvas into a single crisp Data URL. */
  compositeCapture(uiCanvas?: HTMLCanvasElement | null, mimeType?: "image/png" | "image/webp"): string;
  /** Create a live MediaStream combining WebGL + optional UI canvas for MediaRecorder clips. */
  createCompositeStream(uiCanvas?: HTMLCanvasElement | null, fps?: number): CompositeStreamHandle;
  dispose(): void;
}

/** Pure math viewport solver (exported for deterministic headless testing). */
export function computeViewportLayout(
  containerW: number,
  containerH: number,
  mode: ViewportFitMode,
  designW: number,
  designH: number,
  dpr: number,
  safeArea: SafeAreaInsets = { top: 0, right: 0, bottom: 0, left: 0 },
): ViewportState {
  const cw = Math.max(1, containerW);
  const ch = Math.max(1, containerH);
  const dw = Math.max(1, designW);
  const dh = Math.max(1, designH);

  let cssWidth = cw;
  let cssHeight = ch;
  let logicalWidth = cw;
  let logicalHeight = ch;
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  if (mode === "fit") {
    scale = Math.min(cw / dw, ch / dh);
    cssWidth = Math.max(1, Math.round(dw * scale));
    cssHeight = Math.max(1, Math.round(dh * scale));
    logicalWidth = dw;
    logicalHeight = dh;
    offsetX = Math.floor((cw - cssWidth) * 0.5);
    offsetY = Math.floor((ch - cssHeight) * 0.5);
  } else if (mode === "integer") {
    const rawScale = Math.min(cw / dw, ch / dh);
    scale = rawScale >= 1 ? Math.floor(rawScale) : rawScale;
    cssWidth = Math.max(1, Math.round(dw * scale));
    cssHeight = Math.max(1, Math.round(dh * scale));
    logicalWidth = dw;
    logicalHeight = dh;
    offsetX = Math.floor((cw - cssWidth) * 0.5);
    offsetY = Math.floor((ch - cssHeight) * 0.5);
  } else if (mode === "cover") {
    scale = Math.max(cw / dw, ch / dh);
    cssWidth = cw;
    cssHeight = ch;
    logicalWidth = cw / scale;
    logicalHeight = ch / scale;
    offsetX = 0;
    offsetY = 0;
  }

  return {
    containerWidth: cw,
    containerHeight: ch,
    cssWidth,
    cssHeight,
    logicalWidth,
    logicalHeight,
    offsetX,
    offsetY,
    scale,
    dpr,
    aspect: cssWidth / Math.max(cssHeight, 1),
    safeArea: { ...safeArea },
  };
}

export function createViewportManager(
  container: HTMLElement,
  glCanvas: HTMLCanvasElement,
  opts: ViewportManagerOptions = {},
): ViewportManager {
  let mode: ViewportFitMode = opts.mode ?? "expand";
  const designW = opts.designWidth ?? 640;
  const designH = opts.designHeight ?? 360;
  const maxDpr = opts.maxDpr ?? 2.0;

  // Hidden safe-area probe element read only on resize/orientation events (zero per-frame layout reads)
  let probeEl: HTMLDivElement | null = null;
  if (typeof document !== "undefined" && document.body) {
    probeEl = document.createElement("div");
    probeEl.setAttribute("aria-hidden", "true");
    probeEl.style.cssText =
      "position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;" +
      "padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) " +
      "env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);";
    document.body.appendChild(probeEl);
  }

  const readSafeArea = (): SafeAreaInsets => {
    if (!probeEl || typeof window === "undefined") {
      return { top: 0, right: 0, bottom: 0, left: 0 };
    }
    const cs = window.getComputedStyle(probeEl);
    return {
      top: parseFloat(cs.paddingTop) || 0,
      right: parseFloat(cs.paddingRight) || 0,
      bottom: parseFloat(cs.paddingBottom) || 0,
      left: parseFloat(cs.paddingLeft) || 0,
    };
  };

  let state: ViewportState = computeViewportLayout(
    container.clientWidth || glCanvas.clientWidth || designW,
    container.clientHeight || glCanvas.clientHeight || designH,
    mode,
    designW,
    designH,
    Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, maxDpr),
    readSafeArea(),
  );

  let cachedRectLeft = 0;
  let cachedRectTop = 0;

  const applyLayout = (): ViewportState => {
    const rect = container.getBoundingClientRect();
    const cw = Math.max(1, rect.width || container.clientWidth || designW);
    const ch = Math.max(1, rect.height || container.clientHeight || designH);
    const rawDpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    const dpr = Math.min(rawDpr, maxDpr);
    state = computeViewportLayout(cw, ch, mode, designW, designH, dpr, readSafeArea());
    cachedRectLeft = rect.left + state.offsetX;
    cachedRectTop = rect.top + state.offsetY;

    glCanvas.style.width = `${state.cssWidth}px`;
    glCanvas.style.height = `${state.cssHeight}px`;
    if (mode === "fit" || mode === "integer") {
      glCanvas.style.position = "absolute";
      glCanvas.style.left = `${state.offsetX}px`;
      glCanvas.style.top = `${state.offsetY}px`;
    } else {
      glCanvas.style.left = "0px";
      glCanvas.style.top = "0px";
    }
    if (mode === "integer") {
      glCanvas.style.imageRendering = "pixelated";
    } else {
      glCanvas.style.imageRendering = "";
    }

    opts.onResize?.(state);
    return state;
  };

  let observer: ResizeObserver | null = null;
  if (typeof ResizeObserver !== "undefined") {
    observer = new ResizeObserver(() => {
      applyLayout();
    });
    observer.observe(container);
  }

  const onWindowResize = () => {
    applyLayout();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("resize", onWindowResize, { passive: true });
    window.addEventListener("orientationchange", onWindowResize, { passive: true });
  }

  applyLayout();

  return {
    getState: () => state,
    resize: () => applyLayout(),
    setMode(nextMode: ViewportFitMode) {
      mode = nextMode;
      return applyLayout();
    },
    clientToGame(clientX: number, clientY: number) {
      const localX = clientX - cachedRectLeft;
      const localY = clientY - cachedRectTop;
      const x = (localX / Math.max(state.cssWidth, 1)) * state.logicalWidth;
      const y = (localY / Math.max(state.cssHeight, 1)) * state.logicalHeight;
      const inBounds = localX >= 0 && localX <= state.cssWidth && localY >= 0 && localY <= state.cssHeight;
      return { x, y, inBounds };
    },
    compositeCapture(uiCanvas?: HTMLCanvasElement | null, mimeType: "image/png" | "image/webp" = "image/png"): string {
      if (!uiCanvas) return glCanvas.toDataURL(mimeType);
      const w = Math.max(1, glCanvas.width);
      const h = Math.max(1, glCanvas.height);
      const comp = document.createElement("canvas");
      comp.width = w;
      comp.height = h;
      const ctx = comp.getContext("2d");
      if (!ctx) return glCanvas.toDataURL(mimeType);
      ctx.drawImage(glCanvas, 0, 0, w, h);
      ctx.drawImage(uiCanvas, 0, 0, w, h);
      return comp.toDataURL(mimeType);
    },
    createCompositeStream(uiCanvas?: HTMLCanvasElement | null, fps = 30): CompositeStreamHandle {
      const comp = document.createElement("canvas");
      comp.width = Math.max(1, glCanvas.width);
      comp.height = Math.max(1, glCanvas.height);
      const ctx = comp.getContext("2d");
      const update = () => {
        if (!ctx) return;
        const w = Math.max(1, glCanvas.width);
        const h = Math.max(1, glCanvas.height);
        if (comp.width !== w || comp.height !== h) {
          comp.width = w;
          comp.height = h;
        }
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(glCanvas, 0, 0, w, h);
        if (uiCanvas) ctx.drawImage(uiCanvas, 0, 0, w, h);
      };
      update();
      const stream = comp.captureStream(fps);
      return {
        stream,
        update,
        stop() {
          for (const tr of stream.getTracks()) tr.stop();
        },
      };
    },
    dispose() {
      observer?.disconnect();
      observer = null;
      if (typeof window !== "undefined") {
        window.removeEventListener("resize", onWindowResize);
        window.removeEventListener("orientationchange", onWindowResize);
      }
      if (probeEl && probeEl.parentNode) {
        probeEl.parentNode.removeChild(probeEl);
        probeEl = null;
      }
    },
  };
}
