/**
 * First-class deterministic GamePilot contract and runner for @aastack/kernel/pilot
 * (100% pure zero-DOM ES2022). Enables headless soak tests, scripted AI verification,
 * milestone mark timelines, and bit-exact checksum reporting across Node and browsers.
 */

import type { SceneWorld } from "@aastack/core/sim";
import type { TweenManager } from "./anim.js";
import type { PhysicsWorld } from "./physics.js";
import type { EventBus, PrefabRegistry, SceneStack } from "./scene.js";
import type { DualRng, FixedLoop } from "./sim.js";

/** Minimal zero-DOM input surface satisfied structurally by InputManager. */
export interface PilotInputLike {
  injectAction(action: string, value: boolean | number): void;
  pressed(action: string): boolean;
  justPressed(action: string): boolean;
  justReleased(action: string): boolean;
  value?(action: string): number;
  vector2(left?: string, right?: string, up?: string, down?: string): [number, number];
}

/** Zero-DOM structural GameApp contract satisfied by GameApp without importing DOM types. */
export interface GamePilotApp {
  readonly world: SceneWorld;
  readonly loop: FixedLoop;
  readonly rng: DualRng;
  readonly events: EventBus;
  readonly scenes: SceneStack;
  readonly prefabs: PrefabRegistry;
  readonly physics: PhysicsWorld;
  readonly tweens: TweenManager;
  readonly input: PilotInputLike;
  stepTicks(count?: number): void;
  checksum(): number;
}

export interface GamePilotMark {
  tick: number;
  event: string;
}

export interface GamePilotCheck {
  name: string;
  pass: boolean;
  detail: string;
}

export interface GamePilotContext {
  mark(event: string): void;
  readonly tick: number;
}

export interface GamePilot<
  TState = Record<string, unknown>,
  TApp extends GamePilotApp = GamePilotApp,
> {
  name: string;
  /** Maximum simulation ticks before cutting the run (default 3600 = 60s @ 60Hz). */
  maxTicks?: number;
  init?(app: TApp): TState;
  step(app: TApp, ctx: GamePilotContext, state: TState): void;
  done?(app: TApp, ctx: GamePilotContext, state: TState): boolean;
  report(app: TApp, state: TState, cut: boolean): GamePilotCheck[];
}

export interface GamePilotResult {
  name: string;
  ok: boolean;
  ticks: number;
  cut: boolean;
  checksum: string;
  marks: GamePilotMark[];
  checks: GamePilotCheck[];
  durationMs: number;
}

/**
 * Execute a deterministic GamePilot against a GameApp instance synchronously.
 * Runs `pilot.init`, then loops `pilot.step` -> `app.stepTicks(1)` -> `pilot.done`
 * up to `pilot.maxTicks` (default 3600), and collects `pilot.report` checks and checksum.
 */
export function runGamePilot<
  TState = Record<string, unknown>,
  TApp extends GamePilotApp = GamePilotApp,
>(app: TApp, pilot: GamePilot<TState, TApp>): GamePilotResult {
  const startMs = Date.now();
  const maxTicks = Math.max(0, Math.floor(pilot.maxTicks ?? 3600));
  const state = (pilot.init ? pilot.init(app) : {}) as TState;
  const marks: GamePilotMark[] = [];

  const ctx: GamePilotContext = {
    get tick(): number {
      return app.loop.tick;
    },
    mark(event: string): void {
      marks.push({ tick: app.loop.tick, event });
    },
  };

  let ticks = 0;
  let finished = !pilot.done;

  if (maxTicks === 0 && pilot.done) {
    finished = Boolean(pilot.done(app, ctx, state));
  }

  for (let i = 0; i < maxTicks; i++) {
    pilot.step(app, ctx, state);
    app.stepTicks(1);
    ticks++;
    if (pilot.done && pilot.done(app, ctx, state)) {
      finished = true;
      break;
    }
  }

  const cut = Boolean(pilot.done && !finished);
  const checks = pilot.report(app, state, cut);
  const ok = checks.length > 0 ? checks.every((c) => c.pass) : !cut;
  const checksum = (app.checksum() >>> 0).toString(16).padStart(8, "0");
  const durationMs = Math.max(0, Date.now() - startMs);

  return {
    name: pilot.name,
    ok,
    ticks,
    cut,
    checksum,
    marks,
    checks,
    durationMs,
  };
}

/** Format a GamePilotResult as a concise timeline and PASS/FAIL assertion report. */
export function formatPilotReport(result: GamePilotResult): string {
  const lines: string[] = [];
  const status = result.ok ? "PASS" : "FAIL";
  const cutNote = result.cut ? " [CUT]" : "";
  lines.push(
    `[GamePilot] ${result.name}: ${status}${cutNote} (${result.ticks} ticks, ${result.durationMs}ms, checksum=0x${result.checksum})`,
  );
  for (const m of result.marks) {
    lines.push(`tick ${m.tick}: ${m.event}`);
  }
  for (const c of result.checks) {
    lines.push(`${c.pass ? "PASS" : "FAIL"} ${c.name}: ${c.detail}`);
  }
  return lines.join("\n");
}
