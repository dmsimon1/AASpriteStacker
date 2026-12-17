/**
 * Action-Mapped Input Manager for @aastack/core/input.
 * Supports keyboard, mouse, Xbox/PS/Switch Standard Gamepad normalization with radial deadzones & rumble,
 * safe multi-touch virtual sticks/buttons, fixed-step edge latching (never drops 120Hz taps),
 * input buffering, coyote-time timers, live rebinding, macOS Meta & window-blur stuck-key protection,
 * and zero-DOM programmatic injection for headless Node tests & deterministic replays.
 */

import type { VirtualStickState } from "./mobile.js";
import type { CameraState } from "./types.js";

export type InputBinding =
  | { kind: "key"; code: string }
  | { kind: "mouse"; button: number }
  | { kind: "gamepadButton"; index: number; pad?: number }
  | { kind: "gamepadAxis"; index: number; sign: 1 | -1; deadzone?: number; pad?: number }
  | { kind: "touchButton"; action: string }
  | { kind: "touchAxis"; axis: "x" | "y"; sign: 1 | -1 };

export type ActionMap = Record<string, InputBinding[]>;

export const DEFAULT_ACTION_MAP: ActionMap = {
  left: [
    { kind: "key", code: "KeyA" },
    { kind: "key", code: "ArrowLeft" },
    { kind: "gamepadButton", index: 14 },
    { kind: "gamepadAxis", index: 0, sign: -1 },
    { kind: "touchAxis", axis: "x", sign: -1 },
  ],
  right: [
    { kind: "key", code: "KeyD" },
    { kind: "key", code: "ArrowRight" },
    { kind: "gamepadButton", index: 15 },
    { kind: "gamepadAxis", index: 0, sign: 1 },
    { kind: "touchAxis", axis: "x", sign: 1 },
  ],
  up: [
    { kind: "key", code: "KeyW" },
    { kind: "key", code: "ArrowUp" },
    { kind: "gamepadButton", index: 12 },
    { kind: "gamepadAxis", index: 1, sign: -1 },
    { kind: "touchAxis", axis: "y", sign: -1 },
  ],
  down: [
    { kind: "key", code: "KeyS" },
    { kind: "key", code: "ArrowDown" },
    { kind: "gamepadButton", index: 13 },
    { kind: "gamepadAxis", index: 1, sign: 1 },
    { kind: "touchAxis", axis: "y", sign: 1 },
  ],
  jump: [
    { kind: "key", code: "Space" },
    { kind: "gamepadButton", index: 0 },
    { kind: "touchButton", action: "jump" },
  ],
  fire: [
    { kind: "mouse", button: 0 },
    { kind: "key", code: "KeyJ" },
    { kind: "key", code: "KeyZ" },
    { kind: "gamepadButton", index: 2 },
    { kind: "gamepadButton", index: 7 },
    { kind: "touchButton", action: "fire" },
  ],
  dash: [
    { kind: "key", code: "ShiftLeft" },
    { kind: "key", code: "ShiftRight" },
    { kind: "key", code: "KeyK" },
    { kind: "gamepadButton", index: 1 },
    { kind: "touchButton", action: "dash" },
  ],
  interact: [
    { kind: "key", code: "KeyE" },
    { kind: "gamepadButton", index: 3 },
    { kind: "touchButton", action: "interact" },
  ],
  confirm: [
    { kind: "key", code: "Enter" },
    { kind: "key", code: "Space" },
    { kind: "gamepadButton", index: 0 },
  ],
  cancel: [
    { kind: "key", code: "Escape" },
    { kind: "key", code: "Backspace" },
    { kind: "gamepadButton", index: 1 },
  ],
  pause: [
    { kind: "key", code: "Escape" },
    { kind: "key", code: "KeyP" },
    { kind: "gamepadButton", index: 9 },
  ],
};

export interface InputManagerOptions {
  /** Custom action bindings (merged over DEFAULT_ACTION_MAP when mergeDefaults !== false). */
  actions?: ActionMap;
  mergeDefaults?: boolean;
  /** Target element for mouse/pointer listeners (defaults to window when in browser). */
  target?: EventTarget | null;
  /** Optional mobile virtual touch controller state to feed into touch bindings. */
  touchState?: VirtualStickState | null;
  /** Default gamepad radial stick deadzone in [0, 0.5] (default 0.16). */
  gamepadDeadzone?: number;
  /** Prevent default browser scrolling on bound gameplay keys (default true for Space/Arrows). */
  preventDefaultKeys?: boolean;
  /** Disable DOM event binding (useful for pure headless/replay tests). */
  headless?: boolean;
}

export interface PointerSnapshot {
  x: number;
  y: number;
  deltaX: number;
  deltaY: number;
  wheelDelta: number;
  buttons: number;
}

export interface InputStepOptions {
  /** Decay active input buffer timers this step (set false during hit-stop to preserve buffered presses). */
  decayBuffers?: boolean;
}

export interface MenuDirectionOptions {
  /** Analog activation threshold in (0, 1] (default 0.6). */
  activate?: number;
  /** Analog hysteresis release threshold in [0, activate] (default 0.3). */
  release?: number;
  left?: string;
  right?: string;
  up?: string;
  down?: string;
}

interface MenuNavAxisState {
  sx: -1 | 0 | 1;
  sy: -1 | 0 | 1;
  lastSeq: number;
  outX: -1 | 0 | 1;
  outY: -1 | 0 | 1;
}

export class InputManager {
  private bindings = new Map<string, InputBinding[]>();
  private cachedBindingKeys: string[] = [];
  private bindingKeysDirty = true;
  private keysDown = new Set<string>();
  private mouseButtonsDown = new Set<number>();
  private injectedValues = new Map<string, number>();
  private touchState: VirtualStickState | null = null;
  private defaultDeadzone: number;

  // Fixed-step latched action states
  private curValues = new Map<string, number>();
  private prevHeld = new Set<string>();
  private curHeld = new Set<string>();
  private latchedPress = new Set<string>();
  private bufferRemaining = new Map<string, number>();
  private coyoteRemaining = new Map<string, number>();
  private scratchPads: Gamepad[] = [];
  private stepSeq = 0;
  private menuNavStates = new Map<string, MenuNavAxisState>();

  private pointer: PointerSnapshot = { x: 0, y: 0, deltaX: 0, deltaY: 0, wheelDelta: 0, buttons: 0 };
  private pendingDeltaX = 0;
  private pendingDeltaY = 0;
  private pendingWheel = 0;

  private rebindWaiter:
    | {
        action: string;
        replace: boolean;
        resolve: (b: InputBinding) => void;
        reject: (err: Error) => void;
      }
    | null = null;

  private cleanups: Array<() => void> = [];
  private disposed = false;

  constructor(opts: InputManagerOptions = {}) {
    this.defaultDeadzone = Math.max(0, Math.min(0.5, opts.gamepadDeadzone ?? 0.16));
    this.touchState = opts.touchState ?? null;

    if (opts.mergeDefaults !== false) {
      for (const [k, list] of Object.entries(DEFAULT_ACTION_MAP)) {
        this.bindings.set(k, list.map((b) => ({ ...b })));
      }
    }
    if (opts.actions) {
      for (const [k, list] of Object.entries(opts.actions)) {
        this.bindings.set(k, list.map((b) => ({ ...b })));
      }
    }

    if (!opts.headless && typeof window !== "undefined") {
      this.attachDom(opts.target ?? window, opts.preventDefaultKeys !== false);
    }
  }

  private attachDom(target: EventTarget, preventDefaultKeys: boolean): void {
    const scrollCodes = new Set(["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);

    const onKeyDown = (ev: Event) => {
      const e = ev as KeyboardEvent;
      if (this.rebindWaiter) {
        if (e.code === "Escape") {
          const w = this.rebindWaiter;
          this.rebindWaiter = null;
          w.reject(new Error("Rebind cancelled by Escape."));
          return;
        }
        e.preventDefault();
        this.finishRebind({ kind: "key", code: e.code });
        return;
      }
      if (preventDefaultKeys && scrollCodes.has(e.code)) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") {
          e.preventDefault();
        }
      }
      if (!this.keysDown.has(e.code)) {
        this.keysDown.add(e.code);
        this.latchMatchingActions("key", e.code);
      }
    };

    const onKeyUp = (ev: Event) => {
      const e = ev as KeyboardEvent;
      // macOS swallows keyup for keys held when Command (Meta) is released -> clear all held keys cleanly!
      if (e.code === "MetaLeft" || e.code === "MetaRight") {
        this.keysDown.clear();
        return;
      }
      this.keysDown.delete(e.code);
    };

    const onPointerDown = (ev: Event) => {
      const e = ev as PointerEvent;
      if (this.rebindWaiter && e.pointerType === "mouse") {
        this.finishRebind({ kind: "mouse", button: e.button });
        return;
      }
      if (e.pointerType === "mouse") {
        if (!this.mouseButtonsDown.has(e.button)) {
          this.mouseButtonsDown.add(e.button);
          this.latchMatchingActions("mouse", e.button);
        }
        this.pointer.buttons = e.buttons;
      }
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY;
    };

    const onPointerUp = (ev: Event) => {
      const e = ev as PointerEvent;
      if (e.pointerType === "mouse") {
        this.mouseButtonsDown.delete(e.button);
        this.pointer.buttons = e.buttons;
      }
    };

    const onPointerMove = (ev: Event) => {
      const e = ev as PointerEvent;
      const dx = typeof e.movementX === "number" && e.movementX !== 0 ? e.movementX : e.clientX - this.pointer.x;
      const dy = typeof e.movementY === "number" && e.movementY !== 0 ? e.movementY : e.clientY - this.pointer.y;
      this.pendingDeltaX += dx;
      this.pendingDeltaY += dy;
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY;
      this.pointer.buttons = e.buttons;
    };

    const onWheel = (ev: Event) => {
      const e = ev as WheelEvent;
      this.pendingWheel += e.deltaY;
    };

    const onBlur = () => {
      this.clearHeldDevices();
    };

    const onVisibility = () => {
      if (typeof document !== "undefined" && document.hidden) {
        this.clearHeldDevices();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    target.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointerup", onPointerUp);
    target.addEventListener("pointermove", onPointerMove);
    target.addEventListener("wheel", onWheel, { passive: true });
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVisibility);
    }

    this.cleanups.push(() => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      target.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      target.removeEventListener("pointermove", onPointerMove);
      target.removeEventListener("wheel", onWheel);
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibility);
      }
    });
  }

  private latchMatchingActions(kind: "key" | "mouse", codeOrBtn: string | number): void {
    for (const [action, list] of this.bindings.entries()) {
      for (const b of list) {
        if (kind === "key" && b.kind === "key" && b.code === codeOrBtn) {
          this.latchedPress.add(action);
          break;
        }
        if (kind === "mouse" && b.kind === "mouse" && b.button === codeOrBtn) {
          this.latchedPress.add(action);
          break;
        }
      }
    }
  }

  private finishRebind(binding: InputBinding): void {
    const w = this.rebindWaiter;
    if (!w) return;
    this.rebindWaiter = null;
    if (w.replace) {
      this.bindings.set(w.action, [binding]);
    } else {
      const existing = this.bindings.get(w.action) ?? [];
      existing.push(binding);
      this.bindings.set(w.action, existing);
    }
    this.bindingKeysDirty = true;
    w.resolve(binding);
  }

  /** Clear physical keyboard/mouse holds (called on window blur, macOS Meta release, or scene lock). */
  clearHeldDevices(): void {
    this.keysDown.clear();
    this.mouseButtonsDown.clear();
    this.pointer.buttons = 0;
  }

  /** Attach or replace a mobile virtual touch controller state. */
  setTouchState(state: VirtualStickState | null): void {
    this.touchState = state;
  }

  /** Replace or define bindings for an action. */
  setBindings(action: string, bindings: InputBinding[]): void {
    this.bindings.set(action, bindings.map((b) => ({ ...b })));
    this.bindingKeysDirty = true;
  }

  /** Remove bindings for a single action, or clear all bindings when action is omitted. */
  clearBindings(action?: string): void {
    if (action === undefined) {
      this.bindings.clear();
    } else {
      this.bindings.delete(action);
    }
    this.bindingKeysDirty = true;
  }

  getBindings(action: string): InputBinding[] {
    return (this.bindings.get(action) ?? []).map((b) => ({ ...b }));
  }

  /** Export serializable ActionMap for saving player control preferences. */
  exportBindings(): ActionMap {
    const out: ActionMap = {};
    for (const [k, v] of this.bindings.entries()) out[k] = v.map((b) => ({ ...b }));
    return out;
  }

  /** Wait for the next keyboard key, mouse button, or gamepad button and bind it to `action`. */
  rebindNext(action: string, opts: { replace?: boolean; signal?: AbortSignal } = {}): Promise<InputBinding> {
    if (this.rebindWaiter) {
      this.rebindWaiter.reject(new Error("Superseded by a new rebindNext() request."));
      this.rebindWaiter = null;
    }
    return new Promise<InputBinding>((resolve, reject) => {
      if (opts.signal?.aborted) {
        reject(new Error("Rebind aborted."));
        return;
      }
      const onAbort = () => {
        if (this.rebindWaiter) {
          this.rebindWaiter = null;
          reject(new Error("Rebind aborted."));
        }
      };
      opts.signal?.addEventListener("abort", onAbort, { once: true });
      this.rebindWaiter = {
        action,
        replace: opts.replace ?? true,
        resolve: (b) => {
          opts.signal?.removeEventListener("abort", onAbort);
          resolve(b);
        },
        reject: (err) => {
          opts.signal?.removeEventListener("abort", onAbort);
          reject(err);
        },
      };
    });
  }

  /** Programmatically inject an action state (headless Node tests, AI bots, deterministic replays). */
  injectAction(action: string, value: boolean | number): void {
    const num = typeof value === "boolean" ? (value ? 1 : 0) : Math.max(0, Math.min(1, value));
    const prev = this.injectedValues.get(action) ?? 0;
    if (num >= 0.5 && prev < 0.5) {
      this.latchedPress.add(action);
    }
    if (num <= 0) this.injectedValues.delete(action);
    else this.injectedValues.set(action, num);
  }

  clearInjected(): void {
    this.injectedValues.clear();
  }

  private pollGamepads(): Gamepad[] {
    const active = this.scratchPads;
    active.length = 0;
    if (typeof navigator === "undefined" || typeof navigator.getGamepads !== "function") return active;
    const raw = navigator.getGamepads();
    for (let i = 0; i < raw.length; i++) {
      const gp = raw[i];
      if (gp && gp.connected) active.push(gp);
    }
    return active;
  }

  private readGamepadAxisRadial(gp: Gamepad, axisIdx: number, deadzone: number): number {
    const pairStart = axisIdx - (axisIdx % 2);
    const ax = gp.axes[pairStart] ?? 0;
    const ay = gp.axes[pairStart + 1] ?? 0;
    const mag = Math.hypot(ax, ay);
    if (mag <= deadzone) return 0;
    const scaled = Math.min(1, (mag - deadzone) / Math.max(1e-4, 1 - deadzone));
    const comp = axisIdx === pairStart ? ax : ay;
    return (comp / mag) * scaled;
  }

  private ensureBindingKeys(): string[] {
    if (this.bindingKeysDirty) {
      this.cachedBindingKeys.length = 0;
      for (const k of this.bindings.keys()) {
        this.cachedBindingKeys.push(k);
      }
      this.bindingKeysDirty = false;
    }
    return this.cachedBindingKeys;
  }

  private evaluateAction(action: string, pads: readonly Gamepad[]): void {
    let maxVal = this.injectedValues.get(action) ?? 0;
    const list = this.bindings.get(action);
    if (list) {
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        if (b.kind === "key") {
          if (this.keysDown.has(b.code)) maxVal = Math.max(maxVal, 1);
        } else if (b.kind === "mouse") {
          if (this.mouseButtonsDown.has(b.button)) maxVal = Math.max(maxVal, 1);
        } else if (b.kind === "touchButton") {
          if (this.touchState?.buttons?.[b.action]) maxVal = Math.max(maxVal, 1);
          if (b.action === "thrust" && this.touchState?.thrust) maxVal = Math.max(maxVal, 1);
        } else if (b.kind === "touchAxis" && this.touchState) {
          const raw = b.axis === "x" ? this.touchState.steerX : this.touchState.steerY;
          const v = raw * b.sign;
          if (v > 0) maxVal = Math.max(maxVal, Math.min(1, v));
        } else if (b.kind === "gamepadButton") {
          for (let p = 0; p < pads.length; p++) {
            const gp = pads[p];
            if (b.pad !== undefined && gp.index !== b.pad) continue;
            const btn = gp.buttons[b.index];
            if (btn) maxVal = Math.max(maxVal, btn.pressed ? Math.max(1, btn.value) : btn.value);
          }
        } else if (b.kind === "gamepadAxis") {
          const dz = b.deadzone ?? this.defaultDeadzone;
          for (let p = 0; p < pads.length; p++) {
            const gp = pads[p];
            if (b.pad !== undefined && gp.index !== b.pad) continue;
            const v = this.readGamepadAxisRadial(gp, b.index, dz) * b.sign;
            if (v > 0) maxVal = Math.max(maxVal, Math.min(1, v));
          }
        }
      }
    }

    if (this.latchedPress.has(action) && maxVal < 0.5) {
      maxVal = 1;
    }
    this.curValues.set(action, maxVal);
    if (maxVal >= 0.5) {
      this.curHeld.add(action);
    }
  }

  /**
   * Advance one fixed simulation step: polls gamepads, latches 120Hz tap edges,
   * and updates input buffer & coyote timers (with zero per-tick Set allocations).
   */
  step(dt: number, opts?: InputStepOptions): void {
    const safeDt = Math.max(0, dt);
    const decayBuffers = opts?.decayBuffers !== false;
    this.stepSeq += 1;
    const pads = this.pollGamepads();

    // Check gamepad rebind if waiting
    if (this.rebindWaiter && pads.length > 0) {
      for (let p = 0; p < pads.length; p++) {
        const gp = pads[p];
        for (let bi = 0; bi < gp.buttons.length; bi++) {
          if (gp.buttons[bi]?.pressed) {
            this.finishRebind({ kind: "gamepadButton", index: bi, pad: gp.index });
            break;
          }
        }
        if (!this.rebindWaiter) break;
      }
    }

    // Decay active buffers (frozen when decayBuffers === false, e.g. hit-stop) & coyote timers
    if (decayBuffers) {
      for (const [k, rem] of this.bufferRemaining.entries()) {
        const next = rem - safeDt;
        if (next <= 0) this.bufferRemaining.delete(k);
        else this.bufferRemaining.set(k, next);
      }
    }
    for (const [k, rem] of this.coyoteRemaining.entries()) {
      const next = rem - safeDt;
      if (next <= 0) this.coyoteRemaining.delete(k);
      else this.coyoteRemaining.set(k, next);
    }

    this.prevHeld.clear();
    for (const a of this.curHeld) this.prevHeld.add(a);
    this.curHeld.clear();
    this.curValues.clear();

    const keys = this.ensureBindingKeys();
    for (let i = 0; i < keys.length; i++) {
      this.evaluateAction(keys[i], pads);
    }
    if (this.injectedValues.size > 0) {
      for (const a of this.injectedValues.keys()) {
        if (!this.bindings.has(a)) this.evaluateAction(a, pads);
      }
    }
    if (this.latchedPress.size > 0) {
      for (const a of this.latchedPress) {
        if (!this.bindings.has(a) && !this.injectedValues.has(a)) this.evaluateAction(a, pads);
      }
    }

    // Record default press timestamps into buffer store (max window 0.5s retained automatically)
    for (const a of this.curHeld) {
      if (!this.prevHeld.has(a) || this.latchedPress.has(a)) {
        this.bufferRemaining.set(a, 0.5);
      }
    }

    this.latchedPress.clear();

    this.pointer.deltaX = this.pendingDeltaX;
    this.pointer.deltaY = this.pendingDeltaY;
    this.pointer.wheelDelta = this.pendingWheel;
    this.pendingDeltaX = 0;
    this.pendingDeltaY = 0;
    this.pendingWheel = 0;
  }

  /** Analog strength in [0, 1] for an action. */
  value(action: string): number {
    return this.curValues.get(action) ?? 0;
  }

  /** True while action is held on the current fixed step. */
  pressed(action: string): boolean {
    return this.curHeld.has(action);
  }

  /** True strictly on the fixed step the action transitioned from up -> down. */
  justPressed(action: string): boolean {
    return this.curHeld.has(action) && !this.prevHeld.has(action);
  }

  /** True strictly on the fixed step the action transitioned from down -> up. */
  justReleased(action: string): boolean {
    return !this.curHeld.has(action) && this.prevHeld.has(action);
  }

  /** Signed 1D axis in [-1, 1] combining a negative and positive action. */
  axis(negAction: string, posAction: string): number {
    return this.value(posAction) - this.value(negAction);
  }

  /** Radial-clamped 2D movement vector in unit disk (prevents sqrt(2) diagonal speed boost). */
  vector2(left = "left", right = "right", up = "up", down = "down"): [number, number] {
    let x = this.axis(left, right);
    let y = this.axis(up, down);
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return [x, y];
  }

  /**
   * Project radial-clamped 2D movement input onto the horizontal world XZ ground plane
   * relative to the camera view (right-handed Y-up: +X right, +Y up, -Z forward).
   */
  vector2WorldXZ(
    cam: CameraState,
    left = "left",
    right = "right",
    up = "up",
    down = "down",
  ): [number, number] {
    const [ix, iy] = this.vector2(left, right, up, down);
    if (ix === 0 && iy === 0) return [0, 0];

    let fx = cam.target[0] - cam.pos[0];
    let fz = cam.target[2] - cam.pos[2];
    const fLen = Math.hypot(fx, fz);
    if (fLen > 1e-6) {
      fx /= fLen;
      fz /= fLen;
    } else if (cam.mode === "oblique" && cam.obliqueYawDeg !== undefined) {
      const yawRad = (cam.obliqueYawDeg * Math.PI) / 180;
      fx = -Math.sin(yawRad);
      fz = -Math.cos(yawRad);
    } else {
      fx = 0;
      fz = -1;
    }

    // Horizontal right = forward x up([0,1,0]) = [-fz, fx]
    const rx = -fz;
    const rz = fx;
    // vector2 y is (down - up), so pressing up (-1) moves along +forward
    const fwdIn = -iy;
    let wx = rx * ix + fx * fwdIn;
    let wz = rz * ix + fz * fwdIn;
    const len = Math.hypot(wx, wz);
    if (len > 1) {
      wx /= len;
      wz /= len;
    }
    return [wx === 0 ? 0 : wx, wz === 0 ? 0 : wz];
  }

  /**
   * Discrete [-1|0|1, -1|0|1] menu navigation helper with analog-stick Schmitt-trigger hysteresis.
   * Fires cleanly on digital key/dpad edges and analog threshold crossings; waits until magnitude
   * drops <= release before re-arming the same direction.
   */
  menuDirection(opts: MenuDirectionOptions = {}): [number, number] {
    const activate = Math.max(0.05, Math.min(1, opts.activate ?? 0.6));
    const release = Math.max(0, Math.min(activate, opts.release ?? 0.3));
    const left = opts.left ?? "left";
    const right = opts.right ?? "right";
    const up = opts.up ?? "up";
    const down = opts.down ?? "down";
    const key = `${left}|${right}|${up}|${down}`;

    let st = this.menuNavStates.get(key);
    if (!st) {
      st = { sx: 0, sy: 0, lastSeq: -1, outX: 0, outY: 0 };
      this.menuNavStates.set(key, st);
    }
    if (st.lastSeq === this.stepSeq) {
      return [st.outX, st.outY];
    }

    const ax = this.axis(left, right);
    const ay = this.axis(up, down);

    let outX: -1 | 0 | 1 = 0;
    if (st.sx === 0) {
      if (ax >= activate) {
        st.sx = 1;
        outX = 1;
      } else if (ax <= -activate) {
        st.sx = -1;
        outX = -1;
      }
    } else if (st.sx === 1) {
      if (ax <= -activate) {
        st.sx = -1;
        outX = -1;
      } else if (ax <= release) {
        st.sx = 0;
      }
    } else {
      if (ax >= activate) {
        st.sx = 1;
        outX = 1;
      } else if (ax >= -release) {
        st.sx = 0;
      }
    }

    let outY: -1 | 0 | 1 = 0;
    if (st.sy === 0) {
      if (ay >= activate) {
        st.sy = 1;
        outY = 1;
      } else if (ay <= -activate) {
        st.sy = -1;
        outY = -1;
      }
    } else if (st.sy === 1) {
      if (ay <= -activate) {
        st.sy = -1;
        outY = -1;
      } else if (ay <= release) {
        st.sy = 0;
      }
    } else {
      if (ay >= activate) {
        st.sy = 1;
        outY = 1;
      } else if (ay >= -release) {
        st.sy = 0;
      }
    }

    st.outX = outX;
    st.outY = outY;
    st.lastSeq = this.stepSeq;
    return [outX, outY];
  }

  /**
   * Input buffer query: returns true if `action` was pressed within the last `windowSec` seconds
   * (up to 0.5s). Call `consumeBuffer(action)` once the buffered move executes (e.g. jump on landing).
   */
  buffer(action: string, windowSec = 0.14): boolean {
    const rem = this.bufferRemaining.get(action);
    if (rem === undefined || rem <= 0) return false;
    const elapsed = 0.5 - rem;
    return elapsed <= windowSec + 1e-6;
  }

  consumeBuffer(action: string): void {
    this.bufferRemaining.delete(action);
  }

  /** Clear active input buffers for all listed actions. */
  consumeBuffers(actions: readonly string[]): void {
    for (let i = 0; i < actions.length; i++) {
      this.bufferRemaining.delete(actions[i]);
    }
  }

  /**
   * Check `actions` in priority order; returns the first action currently buffered
   * (within `windowSec` if provided, or any active buffer timer > 0) and consumes it.
   * When `clearGroup !== false`, also clears all other listed actions to prevent misfires.
   */
  consumeFirstBuffered(
    actions: readonly string[],
    windowSec?: number,
    clearGroup = true,
  ): string | null {
    for (let i = 0; i < actions.length; i++) {
      const action = actions[i];
      const rem = this.bufferRemaining.get(action);
      if (rem === undefined || rem <= 0) continue;
      if (windowSec !== undefined && 0.5 - rem > windowSec + 1e-6) continue;
      if (clearGroup !== false) {
        this.consumeBuffers(actions);
      } else {
        this.bufferRemaining.delete(action);
      }
      return action;
    }
    return null;
  }

  /** Refresh a named coyote-time window (e.g. call each step while player is grounded). */
  markCoyote(key: string, windowSec = 0.12): void {
    this.coyoteRemaining.set(key, Math.max(0, windowSec));
  }

  /** True while the named coyote-time grace window is still active. */
  coyote(key: string): boolean {
    return (this.coyoteRemaining.get(key) ?? 0) > 0;
  }

  consumeCoyote(key: string): void {
    this.coyoteRemaining.delete(key);
  }

  getPointer(): Readonly<PointerSnapshot> {
    return this.pointer;
  }

  /** Trigger dual-motor controller haptic rumble when supported by the connected gamepad. */
  rumble(strongMagnitude: number, weakMagnitude = strongMagnitude, durationMs = 120, padIndex?: number): boolean {
    const pads = this.pollGamepads();
    let triggered = false;
    for (const gp of pads) {
      if (padIndex !== undefined && gp.index !== padIndex) continue;
      const actuator = (gp as Gamepad & {
        vibrationActuator?: { playEffect?: (type: string, params: Record<string, number>) => Promise<unknown> };
      }).vibrationActuator;
      if (actuator && typeof actuator.playEffect === "function") {
        try {
          void actuator.playEffect("dual-rumble", {
            startDelay: 0,
            duration: Math.max(10, durationMs),
            strongMagnitude: Math.max(0, Math.min(1, strongMagnitude)),
            weakMagnitude: Math.max(0, Math.min(1, weakMagnitude)),
          });
          triggered = true;
        } catch {
          // Ignore unsupported browser rumble actuator states
        }
      }
    }
    return triggered;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const fn of this.cleanups) fn();
    this.cleanups.length = 0;
    this.clearHeldDevices();
    if (this.rebindWaiter) {
      this.rebindWaiter.reject(new Error("InputManager disposed."));
      this.rebindWaiter = null;
    }
  }
}

export function createInputManager(opts?: InputManagerOptions): InputManager {
  return new InputManager(opts);
}
