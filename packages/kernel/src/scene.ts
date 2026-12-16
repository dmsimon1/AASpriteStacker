/**
 * Multi-Scene Stack with Pause Isolation & Transitions, Scoped onCleanup Teardown,
 * Typed EventBus, Hierarchical Socket Prefabs, and Deterministic EntityPool
 * for @aastack/kernel/scene (100% zero-DOM pure ES2022).
 */

import { quatIdentity } from "@aastack/core/sim";
import type { AAMode, EntityState, Quat, SceneWorld, Vec3 } from "@aastack/core/sim";

/** Zero-dependency typed pub/sub event bus with optional scope cleanup integration. */
export class EventBus<Events extends Record<string, unknown> = Record<string, unknown>> {
  private listeners = new Map<keyof Events, Set<(payload: unknown) => void>>();

  on<K extends keyof Events>(
    event: K,
    listener: (payload: Events[K]) => void,
    scope?: CleanupScope,
  ): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    const fn = listener as (payload: unknown) => void;
    set.add(fn);
    const unsub = () => {
      this.off(event, listener);
    };
    scope?.onCleanup(unsub);
    return unsub;
  }

  once<K extends keyof Events>(
    event: K,
    listener: (payload: Events[K]) => void,
    scope?: CleanupScope,
  ): () => void {
    const wrapped = (payload: Events[K]) => {
      this.off(event, wrapped);
      listener(payload);
    };
    return this.on(event, wrapped, scope);
  }

  off<K extends keyof Events>(event: K, listener: (payload: Events[K]) => void): void {
    const set = this.listeners.get(event);
    if (!set) return;
    set.delete(listener as (payload: unknown) => void);
    if (set.size === 0) this.listeners.delete(event);
  }

  emit<K extends keyof Events>(event: K, payload: Events[K]): void {
    const set = this.listeners.get(event);
    if (!set || set.size === 0) return;
    // Copy to protect against listeners unsubscribing mid-dispatch
    for (const fn of Array.from(set)) {
      fn(payload);
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}

/** LIFO teardown tracker guaranteeing zero leaked listeners, timers, or spawned entities on scene exit. */
export class CleanupScope {
  private cleanups: Array<() => void> = [];
  private disposed = false;

  onCleanup(fn: () => void): () => void {
    if (this.disposed) {
      fn();
      return () => {};
    }
    this.cleanups.push(fn);
    return () => {
      const idx = this.cleanups.indexOf(fn);
      if (idx >= 0) this.cleanups.splice(idx, 1);
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (let i = this.cleanups.length - 1; i >= 0; i--) {
      this.cleanups[i]();
    }
    this.cleanups.length = 0;
  }

  get isDisposed(): boolean {
    return this.disposed;
  }
}

export interface SceneTransition {
  kind: "fade" | "wipe";
  duration: number;
  elapsed: number;
  color?: string;
  direction?: "in" | "out";
}

export interface SceneContext<Events extends Record<string, unknown> = Record<string, unknown>> {
  world: SceneWorld;
  events: EventBus<Events>;
  scope: CleanupScope;
  stack: SceneStack<Events>;
  onCleanup: (fn: () => void) => () => void;
}

export interface GameScene<Events extends Record<string, unknown> = Record<string, unknown>> {
  id: string;
  /** When true, scenes underneath remain visible during render (e.g. pause overlay, HUD, dialog). */
  transparent?: boolean;
  /** When true (default), pauses fixed updates of scenes beneath this one. Set false for non-blocking HUDs. */
  blocksUpdate?: boolean;
  onEnter?(ctx: SceneContext<Events>): void;
  onExit?(ctx: SceneContext<Events>): void;
  onPause?(ctx: SceneContext<Events>): void;
  onResume?(ctx: SceneContext<Events>): void;
  onFixedUpdate?(dt: number, tick: number, ctx: SceneContext<Events>): void;
  onRender?(alpha: number, ctx: SceneContext<Events>): void;
}

interface ActiveSceneEntry<Events extends Record<string, unknown>> {
  scene: GameScene<Events>;
  ctx: SceneContext<Events>;
  paused: boolean;
}

/** Multi-scene stack with pause isolation, transitions, and automatic LIFO cleanup on pop/replace. */
export class SceneStack<Events extends Record<string, unknown> = Record<string, unknown>> {
  private entries: Array<ActiveSceneEntry<Events>> = [];
  private world: SceneWorld;
  private events: EventBus<Events>;
  private activeTransition: SceneTransition | null = null;

  constructor(world: SceneWorld, events: EventBus<Events> = new EventBus<Events>()) {
    this.world = world;
    this.events = events;
  }

  private createContext(scope: CleanupScope): SceneContext<Events> {
    return {
      world: this.world,
      events: this.events,
      scope,
      stack: this,
      onCleanup: (fn) => scope.onCleanup(fn),
    };
  }

  private startTransition(transition?: { kind?: "fade" | "wipe"; duration?: number; color?: string }): void {
    if (!transition || !transition.duration || transition.duration <= 0) {
      this.activeTransition = null;
      return;
    }
    this.activeTransition = {
      kind: transition.kind ?? "fade",
      duration: transition.duration,
      elapsed: 0,
      color: transition.color ?? "#1a1d24",
      direction: "in",
    };
  }

  push(scene: GameScene<Events>, transition?: { kind?: "fade" | "wipe"; duration?: number; color?: string }): void {
    const blocks = scene.blocksUpdate !== false;
    if (blocks && this.entries.length > 0) {
      const prev = this.entries[this.entries.length - 1];
      if (!prev.paused) {
        prev.paused = true;
        prev.scene.onPause?.(prev.ctx);
      }
    }
    const scope = new CleanupScope();
    const ctx = this.createContext(scope);
    this.entries.push({ scene, ctx, paused: false });
    scene.onEnter?.(ctx);
    this.startTransition(transition);
  }

  pop(transition?: { kind?: "fade" | "wipe"; duration?: number; color?: string }): GameScene<Events> | undefined {
    const top = this.entries.pop();
    if (!top) return undefined;
    top.scene.onExit?.(top.ctx);
    top.ctx.scope.dispose();

    if (this.entries.length > 0) {
      const nextTop = this.entries[this.entries.length - 1];
      if (nextTop.paused) {
        nextTop.paused = false;
        nextTop.scene.onResume?.(nextTop.ctx);
      }
    }
    this.startTransition(transition);
    return top.scene;
  }

  replace(scene: GameScene<Events>, transition?: { kind?: "fade" | "wipe"; duration?: number; color?: string }): void {
    const top = this.entries.pop();
    if (top) {
      top.scene.onExit?.(top.ctx);
      top.ctx.scope.dispose();
    }
    this.push(scene, transition);
  }

  clear(): void {
    while (this.entries.length > 0) {
      const top = this.entries.pop()!;
      top.scene.onExit?.(top.ctx);
      top.ctx.scope.dispose();
    }
    this.activeTransition = null;
  }

  top(): GameScene<Events> | undefined {
    return this.entries.length > 0 ? this.entries[this.entries.length - 1].scene : undefined;
  }

  list(): GameScene<Events>[] {
    return this.entries.map((e) => e.scene);
  }

  getTransition(): Readonly<SceneTransition> | null {
    return this.activeTransition;
  }

  /** Step active (unblocked) scenes from bottom to top. */
  step(dt: number, tick: number): void {
    if (this.activeTransition) {
      this.activeTransition.elapsed += dt;
      if (this.activeTransition.elapsed >= this.activeTransition.duration) {
        this.activeTransition = null;
      }
    }
    if (this.entries.length === 0) return;

    // Find lowest scene index that is NOT blocked by a higher blocking scene
    let startIdx = this.entries.length - 1;
    while (startIdx > 0 && this.entries[startIdx].scene.blocksUpdate === false) {
      startIdx--;
    }
    for (let i = startIdx; i < this.entries.length; i++) {
      const entry = this.entries[i];
      entry.scene.onFixedUpdate?.(dt, tick, entry.ctx);
    }
  }

  /** Render visible scenes from the topmost opaque scene upward. */
  render(alpha: number): void {
    if (this.entries.length === 0) return;
    let startIdx = this.entries.length - 1;
    while (startIdx > 0 && this.entries[startIdx].scene.transparent === true) {
      startIdx--;
    }
    for (let i = startIdx; i < this.entries.length; i++) {
      const entry = this.entries[i];
      entry.scene.onRender?.(alpha, entry.ctx);
    }
  }
}

export interface PrefabChildDef {
  suffix: string;
  assetId: string;
  parentSocket?: string;
  pos?: Vec3;
  rot?: Quat;
  scale?: number | Vec3;
  outline?: boolean;
  castShadow?: boolean;
  emissiveBoost?: number;
  tag?: string;
}

export interface PrefabDef {
  id: string;
  assetId: string;
  scale?: number | Vec3;
  aaMode?: AAMode;
  outline?: boolean;
  castShadow?: boolean;
  emissiveBoost?: number;
  tag?: string;
  children?: PrefabChildDef[];
}

export interface PrefabInstance {
  prefabId: string;
  rootId: string;
  entityIds: string[];
  destroy(): void;
}

/** Declarative hierarchical prefab spawner with automatic socket attachment & scoped teardown. */
export class PrefabRegistry {
  private defs = new Map<string, PrefabDef>();
  private counter = 0;

  register(def: PrefabDef): void {
    this.defs.set(def.id, def);
  }

  get(id: string): PrefabDef | undefined {
    return this.defs.get(id);
  }

  spawn(
    prefabId: string,
    world: SceneWorld,
    opts: {
      id?: string;
      pos: Vec3;
      rot?: Quat;
      scale?: number | Vec3;
      tag?: string;
      scope?: CleanupScope;
    },
  ): PrefabInstance {
    const def = this.defs.get(prefabId);
    if (!def) throw new Error(`Unknown prefab "${prefabId}".`);

    const rootId = opts.id ?? `${prefabId}_${++this.counter}`;
    const entityIds: string[] = [rootId];
    const rootEnt: EntityState = {
      id: rootId,
      assetId: def.assetId,
      pos: [opts.pos[0], opts.pos[1], opts.pos[2]],
      rot: opts.rot ? [...opts.rot] : quatIdentity(),
      scale: opts.scale ?? def.scale ?? 1,
      aaMode: def.aaMode,
      outline: def.outline,
      castShadow: def.castShadow,
      emissiveBoost: def.emissiveBoost,
      tag: opts.tag ?? def.tag,
      visible: true,
    };

    const ops: Array<{ op: "spawn"; entity: EntityState }> = [{ op: "spawn", entity: rootEnt }];
    if (def.children) {
      for (const ch of def.children) {
        const cid = `${rootId}_${ch.suffix}`;
        entityIds.push(cid);
        ops.push({
          op: "spawn",
          entity: {
            id: cid,
            assetId: ch.assetId,
            pos: ch.pos ? [ch.pos[0], ch.pos[1], ch.pos[2]] : [0, 0, 0],
            rot: ch.rot ? [...ch.rot] : quatIdentity(),
            scale: ch.scale ?? 1,
            parentId: rootId,
            parentSocket: ch.parentSocket,
            outline: ch.outline ?? def.outline,
            castShadow: ch.castShadow ?? false,
            emissiveBoost: ch.emissiveBoost,
            tag: ch.tag ?? opts.tag ?? def.tag,
            visible: true,
          },
        });
      }
    }
    world.applyPatch(ops, false);

    let destroyed = false;
    const destroy = () => {
      if (destroyed) return;
      destroyed = true;
      world.applyPatch([{ op: "remove", entityId: rootId, cascade: true }], false);
    };
    opts.scope?.onCleanup(destroy);
    return { prefabId, rootId, entityIds, destroy };
  }
}

export interface EntityPoolOptions {
  prefix: string;
  assetId: string;
  capacity: number;
  tag?: string;
  outline?: boolean;
  castShadow?: boolean;
  /** When true, acquiring from a full pool deterministically recycles the oldest active entity. */
  recycleOldest?: boolean;
}

/** Deterministic zero-GC pre-allocated entity pool for projectiles, sparks, and debris slabs. */
export class EntityPool {
  public readonly prefix: string;
  public readonly capacity: number;
  private world: SceneWorld;
  private recycleOldest: boolean;
  private freeQueue: string[] = [];
  private activeQueue: string[] = [];
  private activeSet = new Set<string>();

  constructor(world: SceneWorld, opts: EntityPoolOptions) {
    this.world = world;
    this.prefix = opts.prefix;
    this.capacity = Math.max(1, opts.capacity);
    this.recycleOldest = opts.recycleOldest !== false;

    const ops: Array<{ op: "spawn"; entity: EntityState }> = [];
    for (let i = 0; i < this.capacity; i++) {
      const id = `${this.prefix}_${i}`;
      this.freeQueue.push(id);
      ops.push({
        op: "spawn",
        entity: {
          id,
          assetId: opts.assetId,
          pos: [0, -9999, 0],
          rot: quatIdentity(),
          scale: 1,
          outline: opts.outline,
          castShadow: opts.castShadow ?? false,
          tag: opts.tag,
          visible: false,
        },
      });
    }
    world.applyPatch(ops, false);
  }

  acquire(init: Partial<Omit<EntityState, "id">> = {}): EntityState | null {
    let id = this.freeQueue.shift();
    if (!id) {
      if (!this.recycleOldest || this.activeQueue.length === 0) return null;
      id = this.activeQueue.shift()!;
      this.activeSet.delete(id);
    }
    this.activeQueue.push(id);
    this.activeSet.add(id);

    const ent = this.world.getEntity(id);
    if (!ent) return null;
    ent.pos = init.pos ? [init.pos[0], init.pos[1], init.pos[2]] : [0, 0, 0];
    ent.rot = init.rot ? [...init.rot] : quatIdentity();
    ent.scale = init.scale ?? 1;
    if (init.assetId !== undefined) ent.assetId = init.assetId;
    if (init.sliceClip !== undefined) ent.sliceClip = [...init.sliceClip];
    else delete ent.sliceClip;
    if (init.bend !== undefined) ent.bend = [...init.bend];
    else delete ent.bend;
    if (init.tint !== undefined) ent.tint = [...init.tint];
    else delete ent.tint;
    ent.alpha = init.alpha ?? 1;
    ent.visible = init.visible !== false;
    return ent;
  }

  release(id: string): boolean {
    if (!this.activeSet.has(id)) return false;
    this.activeSet.delete(id);
    const idx = this.activeQueue.indexOf(id);
    if (idx >= 0) this.activeQueue.splice(idx, 1);
    this.freeQueue.push(id);
    const ent = this.world.getEntity(id);
    if (ent) {
      ent.visible = false;
      ent.pos = [0, -9999, 0];
      delete ent.bend;
      delete ent.tint;
      delete ent.sliceClip;
    }
    return true;
  }

  releaseAll(): void {
    for (const id of [...this.activeQueue]) this.release(id);
  }

  get activeCount(): number {
    return this.activeQueue.length;
  }

  get freeCount(): number {
    return this.freeQueue.length;
  }

  dispose(): void {
    const ops: Array<{ op: "remove"; entityId: string }> = [];
    for (let i = 0; i < this.capacity; i++) {
      ops.push({ op: "remove", entityId: `${this.prefix}_${i}` });
    }
    this.world.applyPatch(ops, false);
    this.freeQueue.length = 0;
    this.activeQueue.length = 0;
    this.activeSet.clear();
  }
}
