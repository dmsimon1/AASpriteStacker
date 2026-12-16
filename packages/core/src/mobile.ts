/**
 * Genre-agnostic Mobile Multi-Touch Virtual Thumbstick & Action Buttons for @aastack/core apps.
 * Caches zone layout rects via ResizeObserver (zero getBoundingClientRect() layout thrash on pointermove),
 * clamps thumbstick origin inside safe-area margins, tracks independent pointerIds for simultaneous
 * steering + buttons, and resets cleanly on lostpointercapture, window blur, and visibilitychange.
 */

export interface VirtualStickState {
  /** Normalized 2D thumbstick axes in [-1, 1]. */
  steerX: number;
  steerY: number;
  /** True while player is actively dragging the thumbstick. */
  steering: boolean;
  /** Optional primary hold action state (e.g. boost, sprint, fire). */
  thrust: boolean;
  /** Named hold states for optional multi-touch action buttons. */
  buttons: Record<string, boolean>;
}

/** Backwards-compatible alias for VirtualStickState. */
export type VirtualControlState = VirtualStickState;

export interface TouchActionButtonDef {
  action: string;
  element: HTMLElement;
}

export interface TouchControllerOptions {
  /** Container covering the left steering zone (usually the full stage or left half). */
  steerZone: HTMLElement;
  /** Optional visual thumbstick base & knob elements. */
  stickBase?: HTMLElement | null;
  stickKnob?: HTMLElement | null;
  /** Maximum thumb travel radius in CSS pixels (default 46). */
  maxRadius?: number;
  /** Normalized radial deadzone in [0, 0.5] (default 0.08). */
  deadzone?: number;
  /** Minimum CSS pixel padding from steerZone edges to keep thumbstick visual inside safe area (default 16). */
  safeMargin?: number;
  /** Optional multi-touch action button elements tracked independently by pointerId. */
  buttons?: TouchActionButtonDef[];
}

export function createTouchController(opts: TouchControllerOptions): {
  state: VirtualControlState;
  reset: () => void;
  destroy: () => void;
} {
  const maxR = Math.max(8, opts.maxRadius ?? 46);
  const deadzone = Math.max(0, Math.min(0.5, opts.deadzone ?? 0.08));
  const safeMargin = Math.max(0, opts.safeMargin ?? 16);
  const buttons: Record<string, boolean> = {};
  if (opts.buttons) {
    for (const b of opts.buttons) buttons[b.action] = false;
  }
  const state: VirtualControlState = {
    steerX: 0,
    steerY: 0,
    steering: false,
    thrust: false,
    buttons,
  };

  let activePointerId: number | null = null;
  let originX = 0;
  let originY = 0;
  let rectLeft = 0;
  let rectTop = 0;
  let rectWidth = 1;
  let rectHeight = 1;

  const refreshRect = () => {
    const r = opts.steerZone.getBoundingClientRect();
    rectLeft = r.left;
    rectTop = r.top;
    rectWidth = Math.max(1, r.width);
    rectHeight = Math.max(1, r.height);
  };
  refreshRect();

  let resizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver !== "undefined") {
    resizeObserver = new ResizeObserver(refreshRect);
    resizeObserver.observe(opts.steerZone);
  }

  const showStick = (visible: boolean, x = 0, y = 0, dx = 0, dy = 0) => {
    if (opts.stickBase) {
      opts.stickBase.style.opacity = visible ? "1" : "0";
      if (visible) {
        opts.stickBase.style.left = `${x}px`;
        opts.stickBase.style.top = `${y}px`;
      }
    }
    if (opts.stickKnob) {
      opts.stickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    }
  };

  const buttonPointers = new Map<number, string>();

  const reset = () => {
    activePointerId = null;
    state.steering = false;
    state.steerX = 0;
    state.steerY = 0;
    state.thrust = false;
    buttonPointers.clear();
    for (const k of Object.keys(state.buttons)) state.buttons[k] = false;
    showStick(false);
  };

  const onDown = (e: PointerEvent) => {
    if (e.pointerType !== "touch" && e.pointerType !== "pen") return;
    if ((e.target as HTMLElement | null)?.closest("button, select, input, .hud-interactive")) return;
    if (activePointerId !== null) return;
    refreshRect();
    activePointerId = e.pointerId;
    try {
      opts.steerZone.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer capture support
    }
    const pad = Math.min(safeMargin + maxR * 0.35, Math.min(rectWidth, rectHeight) * 0.45);
    originX = Math.max(pad, Math.min(rectWidth - pad, e.clientX - rectLeft));
    originY = Math.max(pad, Math.min(rectHeight - pad, e.clientY - rectTop));
    state.steering = true;
    state.steerX = 0;
    state.steerY = 0;
    showStick(true, originX, originY, 0, 0);
  };

  const onMove = (e: PointerEvent) => {
    if (e.pointerId !== activePointerId) return;
    let dx = e.clientX - rectLeft - originX;
    let dy = e.clientY - rectTop - originY;
    const d = Math.hypot(dx, dy);
    if (d > maxR) {
      dx = (dx / d) * maxR;
      dy = (dy / d) * maxR;
    }
    const norm = d / maxR;
    if (norm <= deadzone) {
      state.steerX = 0;
      state.steerY = 0;
    } else {
      const scaled = Math.min(1, (norm - deadzone) / (1 - deadzone));
      const inv = d > 1e-6 ? scaled / d : 0;
      state.steerX = dx * inv;
      state.steerY = dy * inv;
    }
    showStick(true, originX, originY, dx, dy);
  };

  const onUp = (e: PointerEvent) => {
    if (e.pointerId !== activePointerId) return;
    activePointerId = null;
    state.steering = false;
    state.steerX = 0;
    state.steerY = 0;
    showStick(false);
  };

  const onVisibilityChange = () => {
    if (typeof document !== "undefined" && document.hidden) reset();
  };

  opts.steerZone.addEventListener("pointerdown", onDown);
  opts.steerZone.addEventListener("pointermove", onMove);
  opts.steerZone.addEventListener("pointerup", onUp);
  opts.steerZone.addEventListener("pointercancel", onUp);
  opts.steerZone.addEventListener("lostpointercapture", onUp);

  if (typeof window !== "undefined") {
    window.addEventListener("blur", reset);
    window.addEventListener("resize", refreshRect, { passive: true });
    window.addEventListener("orientationchange", refreshRect, { passive: true });
  }
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisibilityChange);
  }

  // Independent multi-touch action buttons
  const btnCleanups: Array<() => void> = [];
  if (opts.buttons) {
    for (const def of opts.buttons) {
      const down = (e: PointerEvent) => {
        if (e.pointerType !== "touch" && e.pointerType !== "pen") return;
        e.stopPropagation();
        try {
          def.element.setPointerCapture?.(e.pointerId);
        } catch {
          // Ignore synthetic pointer events
        }
        buttonPointers.set(e.pointerId, def.action);
        state.buttons[def.action] = true;
        if (def.action === "thrust") state.thrust = true;
      };
      const up = (e: PointerEvent) => {
        if (buttonPointers.get(e.pointerId) !== def.action) return;
        buttonPointers.delete(e.pointerId);
        let stillHeld = false;
        for (const act of buttonPointers.values()) {
          if (act === def.action) {
            stillHeld = true;
            break;
          }
        }
        state.buttons[def.action] = stillHeld;
        if (def.action === "thrust") state.thrust = stillHeld;
      };
      def.element.addEventListener("pointerdown", down);
      def.element.addEventListener("pointerup", up);
      def.element.addEventListener("pointercancel", up);
      def.element.addEventListener("lostpointercapture", up);
      btnCleanups.push(() => {
        def.element.removeEventListener("pointerdown", down);
        def.element.removeEventListener("pointerup", up);
        def.element.removeEventListener("pointercancel", up);
        def.element.removeEventListener("lostpointercapture", up);
      });
    }
  }

  return {
    state,
    reset,
    destroy() {
      reset();
      resizeObserver?.disconnect();
      opts.steerZone.removeEventListener("pointerdown", onDown);
      opts.steerZone.removeEventListener("pointermove", onMove);
      opts.steerZone.removeEventListener("pointerup", onUp);
      opts.steerZone.removeEventListener("pointercancel", onUp);
      opts.steerZone.removeEventListener("lostpointercapture", onUp);
      if (typeof window !== "undefined") {
        window.removeEventListener("blur", reset);
        window.removeEventListener("resize", refreshRect);
        window.removeEventListener("orientationchange", refreshRect);
      }
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibilityChange);
      }
      for (const fn of btnCleanups) fn();
    },
  };
}
