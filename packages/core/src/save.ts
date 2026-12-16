/**
 * Zero-dependency versioned persistence system for @aastack/core/save.
 * Works identically in browsers (IndexedDB -> localStorage -> Memory cascade,
 * Safari private-mode safe, pagehide/visibilitychange auto-flush) and pure headless Node.js.
 */

const TEXT_ENCODER = typeof TextEncoder !== "undefined" ? new TextEncoder() : null;
const BASE64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const BASE64_LOOKUP = (() => {
  const table = new Int16Array(128).fill(-1);
  for (let i = 0; i < BASE64_ALPHABET.length; i++) {
    table[BASE64_ALPHABET.charCodeAt(i)] = i;
  }
  return table;
})();

function utf8Encode(input: string): Uint8Array {
  if (TEXT_ENCODER) return TEXT_ENCODER.encode(input);
  const out: number[] = [];
  for (let i = 0; i < input.length; i++) {
    let code = input.charCodeAt(i);
    if (code < 0x80) {
      out.push(code);
    } else if (code < 0x800) {
      out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < input.length) {
      const next = input.charCodeAt(++i);
      code = 0x10000 + (((code - 0xd800) << 10) | (next - 0xdc00));
      out.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      );
    } else {
      out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return new Uint8Array(out);
}

/** Deterministic 8-hex-char 32-bit FNV-1a checksum over UTF-8 string bytes. */
export function fnv1a32(input: string): string {
  const bytes = utf8Encode(input);
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** Pure ES2022 Uint8Array to base64 encoder (safe across browser and Node without Buffer or btoa). */
export function bytesToBase64(bytes: Uint8Array): string {
  const len = bytes.length;
  if (len === 0) return "";
  const chunks: string[] = [];
  let i = 0;
  for (; i + 2 < len; i += 3) {
    const tri = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    chunks.push(
      BASE64_ALPHABET[(tri >>> 18) & 63] +
        BASE64_ALPHABET[(tri >>> 12) & 63] +
        BASE64_ALPHABET[(tri >>> 6) & 63] +
        BASE64_ALPHABET[tri & 63],
    );
  }
  const rem = len - i;
  if (rem === 1) {
    const b0 = bytes[i];
    chunks.push(BASE64_ALPHABET[b0 >>> 2] + BASE64_ALPHABET[(b0 & 3) << 4] + "==");
  } else if (rem === 2) {
    const duo = (bytes[i] << 8) | bytes[i + 1];
    chunks.push(
      BASE64_ALPHABET[(duo >>> 10) & 63] +
        BASE64_ALPHABET[(duo >>> 4) & 63] +
        BASE64_ALPHABET[(duo & 15) << 2] +
        "=",
    );
  }
  return chunks.join("");
}

/** Pure ES2022 base64 to Uint8Array decoder (safe across browser and Node without Buffer or atob). */
export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/\s+/g, "");
  if (clean.length === 0) return new Uint8Array(0);
  if (clean.length % 4 !== 0) {
    throw new Error("Invalid base64 length.");
  }
  let pad = 0;
  if (clean.endsWith("==")) pad = 2;
  else if (clean.endsWith("=")) pad = 1;
  const outLen = (clean.length / 4) * 3 - pad;
  const out = new Uint8Array(outLen);
  let outPos = 0;

  for (let i = 0; i < clean.length; i += 4) {
    const c0 = clean.charCodeAt(i);
    const c1 = clean.charCodeAt(i + 1);
    const c2 = clean.charCodeAt(i + 2);
    const c3 = clean.charCodeAt(i + 3);
    const v0 = c0 < 128 ? BASE64_LOOKUP[c0] : -1;
    const v1 = c1 < 128 ? BASE64_LOOKUP[c1] : -1;
    const v2 = c2 === 61 ? 0 : c2 < 128 ? BASE64_LOOKUP[c2] : -1;
    const v3 = c3 === 61 ? 0 : c3 < 128 ? BASE64_LOOKUP[c3] : -1;
    if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) {
      throw new Error("Invalid base64 character.");
    }
    const tri = (v0 << 18) | (v1 << 12) | (v2 << 6) | v3;
    if (outPos < outLen) out[outPos++] = (tri >>> 16) & 0xff;
    if (outPos < outLen) out[outPos++] = (tri >>> 8) & 0xff;
    if (outPos < outLen) out[outPos++] = tri & 0xff;
  }
  return out;
}

export interface SaveBackend {
  readonly name?: string;
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
  keys(prefix?: string): Promise<string[]>;
}

interface StorageLike {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getSafeLocalStorage(): StorageLike | null {
  try {
    // Avoid invoking Node 22+/25+ globalThis.localStorage getter (emits --localstorage-file warning)
    if (typeof window === "undefined") {
      const desc = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
      if (!desc || !("value" in desc) || !desc.value) return null;
      return desc.value as StorageLike;
    }
    return (window as unknown as { localStorage?: StorageLike }).localStorage ?? null;
  } catch {
    return null;
  }
}

function getSafeIndexedDB(): IDBFactory | null {
  try {
    const g = globalThis as unknown as { indexedDB?: IDBFactory };
    return g.indexedDB ?? null;
  } catch {
    return null;
  }
}

/** In-memory SaveBackend (used in pure headless Node and as ultimate browser fallback). */
export class MemorySaveBackend implements SaveBackend {
  public readonly name = "memory";
  private store = new Map<string, string>();

  async getItem(key: string): Promise<string | null> {
    const val = this.store.get(key);
    return val === undefined ? null : val;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.store.set(key, value);
  }

  async removeItem(key: string): Promise<void> {
    this.store.delete(key);
  }

  async keys(prefix = ""): Promise<string[]> {
    const out: string[] = [];
    for (const k of this.store.keys()) {
      if (!prefix || k.startsWith(prefix)) out.push(k);
    }
    out.sort();
    return out;
  }

  clear(): void {
    this.store.clear();
  }

  get size(): number {
    return this.store.size;
  }
}

/** Browser localStorage SaveBackend with Safari private-mode and quota safety. */
export class LocalStorageSaveBackend implements SaveBackend {
  public readonly name = "localStorage";
  private readonly prefix: string;
  private readonly storageOverride: StorageLike | null;

  constructor(prefix = "", storage?: StorageLike) {
    this.prefix = prefix;
    this.storageOverride = storage ?? null;
  }

  static isAvailable(storage?: StorageLike): boolean {
    try {
      const target = storage ?? getSafeLocalStorage();
      if (!target) return false;
      const probeKey = "__aastack_save_probe__";
      target.setItem(probeKey, "1");
      const val = target.getItem(probeKey);
      target.removeItem(probeKey);
      return val === "1";
    } catch {
      return false;
    }
  }

  private getStorage(): StorageLike {
    const target = this.storageOverride ?? getSafeLocalStorage();
    if (!target) {
      throw new Error("localStorage is unavailable in this environment.");
    }
    return target;
  }

  getItem(key: string): Promise<string | null> {
    try {
      const target = this.storageOverride ?? getSafeLocalStorage();
      if (!target) return Promise.resolve(null);
      return Promise.resolve(target.getItem(this.prefix + key));
    } catch (err) {
      return Promise.reject(err);
    }
  }

  setItem(key: string, value: string): Promise<void> {
    try {
      // Execute synchronously before resolving so pagehide handlers commit cleanly
      this.getStorage().setItem(this.prefix + key, value);
      return Promise.resolve();
    } catch (err) {
      return Promise.reject(err);
    }
  }

  removeItem(key: string): Promise<void> {
    try {
      const target = this.storageOverride ?? getSafeLocalStorage();
      if (target) target.removeItem(this.prefix + key);
      return Promise.resolve();
    } catch (err) {
      return Promise.reject(err);
    }
  }

  keys(prefix = ""): Promise<string[]> {
    try {
      const target = this.storageOverride ?? getSafeLocalStorage();
      if (!target) return Promise.resolve([]);
      const fullPrefix = this.prefix + prefix;
      const out: string[] = [];
      for (let i = 0; i < target.length; i++) {
        const k = target.key(i);
        if (k !== null && k.startsWith(fullPrefix)) {
          out.push(this.prefix ? k.slice(this.prefix.length) : k);
        }
      }
      out.sort();
      return Promise.resolve(out);
    } catch (err) {
      return Promise.reject(err);
    }
  }
}

/** Browser IndexedDB SaveBackend with lazy open, error recovery, and Safari private-mode safety. */
export class IndexedDbSaveBackend implements SaveBackend {
  public readonly name = "indexedDB";
  private readonly dbName: string;
  private readonly storeName: string;
  private openPromise: Promise<IDBDatabase> | null = null;
  private dbInstance: IDBDatabase | null = null;

  constructor(dbName = "aastack_saves", storeName = "kv") {
    this.dbName = dbName;
    this.storeName = storeName;
  }

  static isAvailable(): boolean {
    const idb = getSafeIndexedDB();
    return Boolean(idb && typeof idb.open === "function");
  }

  private openDb(): Promise<IDBDatabase> {
    if (this.dbInstance) return Promise.resolve(this.dbInstance);
    if (this.openPromise) return this.openPromise;

    const idb = getSafeIndexedDB();
    if (!idb) {
      return Promise.reject(new Error("IndexedDB is unavailable in this environment."));
    }

    this.openPromise = new Promise<IDBDatabase>((resolve, reject) => {
      let req: IDBOpenDBRequest;
      try {
        req = idb.open(this.dbName, 1);
      } catch (err) {
        this.openPromise = null;
        reject(err);
        return;
      }

      req.onupgradeneeded = () => {
        try {
          const db = req.result;
          if (!db.objectStoreNames.contains(this.storeName)) {
            db.createObjectStore(this.storeName);
          }
        } catch (err) {
          this.openPromise = null;
          reject(err);
        }
      };

      req.onsuccess = () => {
        const db = req.result;
        this.dbInstance = db;
        db.onversionchange = () => {
          db.close();
          this.dbInstance = null;
          this.openPromise = null;
        };
        db.onclose = () => {
          this.dbInstance = null;
          this.openPromise = null;
        };
        resolve(db);
      };

      req.onerror = () => {
        this.openPromise = null;
        reject(req.error ?? new Error("IndexedDB open failed."));
      };

      req.onblocked = () => {
        this.openPromise = null;
        reject(new Error("IndexedDB open blocked."));
      };
    });

    return this.openPromise;
  }

  private runTx<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const execOnDb = (db: IDBDatabase): Promise<T> =>
      new Promise<T>((resolve, reject) => {
        try {
          const tx = db.transaction(this.storeName, mode);
          const store = tx.objectStore(this.storeName);
          const req = fn(store);
          let result: T;
          let hasResult = false;
          req.onsuccess = () => {
            result = req.result;
            hasResult = true;
          };
          req.onerror = () => {
            reject(req.error ?? new Error("IndexedDB request failed."));
          };
          tx.oncomplete = () => {
            resolve(hasResult ? result : (undefined as unknown as T));
          };
          tx.onerror = () => {
            reject(tx.error ?? new Error("IndexedDB transaction failed."));
          };
          tx.onabort = () => {
            reject(tx.error ?? new Error("IndexedDB transaction aborted."));
          };
        } catch (err) {
          this.dbInstance = null;
          this.openPromise = null;
          reject(err);
        }
      });

    // If DB is already open, initiate transaction synchronously in this turn (better pagehide durability)
    if (this.dbInstance) {
      return execOnDb(this.dbInstance);
    }
    return this.openDb().then(execOnDb);
  }

  async getItem(key: string): Promise<string | null> {
    const val = await this.runTx<unknown>("readonly", (store) => store.get(key));
    return typeof val === "string" ? val : null;
  }

  async setItem(key: string, value: string): Promise<void> {
    await this.runTx("readwrite", (store) => store.put(value, key));
  }

  async removeItem(key: string): Promise<void> {
    await this.runTx("readwrite", (store) => store.delete(key));
  }

  async keys(prefix = ""): Promise<string[]> {
    const raw = await this.runTx<IDBValidKey[]>("readonly", (store) => store.getAllKeys());
    const out: string[] = [];
    for (const k of raw) {
      if (typeof k === "string" && (!prefix || k.startsWith(prefix))) {
        out.push(k);
      }
    }
    out.sort();
    return out;
  }

  close(): void {
    if (this.dbInstance) {
      this.dbInstance.close();
      this.dbInstance = null;
    }
    this.openPromise = null;
  }
}

/**
 * Cascading SaveBackend: IndexedDB -> localStorage -> Memory.
 * Automatically demotes on Safari private-mode / SecurityError / QuotaExceededError
 * while keeping an in-memory mirror so active session writes are never lost.
 */
export class AutoSaveBackend implements SaveBackend {
  private readonly tiers: SaveBackend[];
  private activeIndex = 0;
  private readonly memoryMirror: MemorySaveBackend;

  constructor(gameId: string) {
    this.memoryMirror = new MemorySaveBackend();
    const tiers: SaveBackend[] = [];
    if (IndexedDbSaveBackend.isAvailable()) {
      tiers.push(new IndexedDbSaveBackend(`aastack_${gameId}`, "kv"));
    }
    if (LocalStorageSaveBackend.isAvailable()) {
      tiers.push(new LocalStorageSaveBackend(""));
    }
    tiers.push(this.memoryMirror);
    this.tiers = tiers;
  }

  get name(): string {
    return this.tiers[this.activeIndex]?.name ?? "memory";
  }

  private async demote(): Promise<boolean> {
    if (this.activeIndex >= this.tiers.length - 1) return false;
    this.activeIndex++;
    const nextTier = this.tiers[this.activeIndex];
    // Hydrate newly selected fallback tier with any session writes cached in memoryMirror
    if (nextTier !== this.memoryMirror) {
      try {
        const memKeys = await this.memoryMirror.keys();
        for (const k of memKeys) {
          const val = await this.memoryMirror.getItem(k);
          if (val !== null) {
            await nextTier.setItem(k, val);
          }
        }
      } catch {
        return this.demote();
      }
    }
    return true;
  }

  async getItem(key: string): Promise<string | null> {
    while (true) {
      const tier = this.tiers[this.activeIndex];
      try {
        const val = await tier.getItem(key);
        if (val !== null && tier !== this.memoryMirror) {
          await this.memoryMirror.setItem(key, val);
        }
        return val;
      } catch {
        const moved = await this.demote();
        if (!moved) return this.memoryMirror.getItem(key);
      }
    }
  }

  async setItem(key: string, value: string): Promise<void> {
    await this.memoryMirror.setItem(key, value);
    while (true) {
      const tier = this.tiers[this.activeIndex];
      if (tier === this.memoryMirror) return;
      try {
        await tier.setItem(key, value);
        return;
      } catch {
        const moved = await this.demote();
        if (!moved) return;
      }
    }
  }

  async removeItem(key: string): Promise<void> {
    await this.memoryMirror.removeItem(key);
    while (true) {
      const tier = this.tiers[this.activeIndex];
      if (tier === this.memoryMirror) return;
      try {
        await tier.removeItem(key);
        return;
      } catch {
        const moved = await this.demote();
        if (!moved) return;
      }
    }
  }

  async keys(prefix = ""): Promise<string[]> {
    while (true) {
      const tier = this.tiers[this.activeIndex];
      try {
        return await tier.keys(prefix);
      } catch {
        const moved = await this.demote();
        if (!moved) return this.memoryMirror.keys(prefix);
      }
    }
  }
}

/** Create an environment-aware SaveBackend cascading IndexedDB -> localStorage -> Memory. */
export function createAutoSaveBackend(gameId: string): SaveBackend {
  return new AutoSaveBackend(gameId);
}

export interface SaveEnvelope<TState = unknown> {
  gameId: string;
  slot: string;
  version: number;
  savedAt: number;
  checksum: string;
  data: TState;
}

export interface SaveSlotResult {
  ok: boolean;
  checksum: string;
  bytes: number;
}

export interface LoadSlotResult<TState> {
  ok: boolean;
  data: TState | null;
  migratedFrom?: number;
  recoveredFromBackup?: boolean;
  error?: string;
}

export interface HighScoreInput {
  name: string;
  score: number;
  meta?: Record<string, unknown>;
  achievedAt?: number;
}

export interface HighScoreEntry {
  name: string;
  score: number;
  achievedAt: number;
  meta?: Record<string, unknown>;
}

export interface SaveSystemOptions<TState> {
  gameId: string;
  /** Schema version integer (>= 1). */
  version: number;
  /**
   * Sequential schema migration functions keyed by target version `v` (e.g. `migrations[2]` upgrades v1 -> v2,
   * `migrations[3]` upgrades v2 -> v3) running sequentially up to `this.version`.
   */
  migrations?: Record<number, (oldData: unknown) => unknown>;
  /** Custom SaveBackend (defaults to createAutoSaveBackend(gameId)). */
  backend?: SaveBackend;
  /** Maximum number of high score entries retained (default 20). */
  maxHighScores?: number;
  /** Optional post-migration runtime state validator. */
  validate?: (data: unknown) => data is TState;
}

interface EnvelopePayload {
  gameId: string;
  slot: string;
  version: number;
  savedAt: number;
  data: unknown;
}

interface ReplayEnvelope {
  gameId: string;
  id: string;
  savedAt: number;
  bytes: number;
  checksum: string;
  data: string;
}

interface ExportBundle {
  format: "aastack-save-bundle";
  formatVersion: 1;
  gameId: string;
  exportedAt: number;
  checksum: string;
  entries: Record<string, string>;
}

const BACKUP_SUFFIX = ":__bak";

function computeEnvelopeChecksum(payload: EnvelopePayload): string {
  return fnv1a32(
    JSON.stringify({
      gameId: payload.gameId,
      slot: payload.slot,
      version: payload.version,
      savedAt: payload.savedAt,
      data: payload.data,
    }),
  );
}

function parseAndVerifyEnvelope(
  raw: string,
  expectedGameId: string,
  expectedSlot: string,
): { ok: true; envelope: SaveEnvelope } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: "Corrupted JSON in save envelope." };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: "Invalid save envelope structure." };
  }
  const env = parsed as Partial<SaveEnvelope>;
  if (
    typeof env.gameId !== "string" ||
    typeof env.slot !== "string" ||
    typeof env.version !== "number" ||
    !Number.isInteger(env.version) ||
    env.version < 1 ||
    typeof env.savedAt !== "number" ||
    typeof env.checksum !== "string" ||
    !("data" in env)
  ) {
    return { ok: false, error: "Missing required save envelope fields." };
  }
  if (env.gameId !== expectedGameId) {
    return { ok: false, error: `Save gameId mismatch (expected "${expectedGameId}", got "${env.gameId}").` };
  }
  if (env.slot !== expectedSlot) {
    return { ok: false, error: `Save slot mismatch (expected "${expectedSlot}", got "${env.slot}").` };
  }
  const expectedChecksum = computeEnvelopeChecksum({
    gameId: env.gameId,
    slot: env.slot,
    version: env.version,
    savedAt: env.savedAt,
    data: env.data,
  });
  if (env.checksum !== expectedChecksum) {
    return { ok: false, error: `Checksum mismatch (expected ${expectedChecksum}, got ${env.checksum}).` };
  }
  return { ok: true, envelope: env as SaveEnvelope };
}

/**
 * Versioned, checksum-verified, rotating-backup persistence system for games and tools.
 */
export class SaveSystem<TState = Record<string, unknown>> {
  public readonly gameId: string;
  public readonly version: number;
  public readonly backend: SaveBackend;
  private readonly migrations: Record<number, (oldData: unknown) => unknown>;
  private readonly maxHighScores: number;
  private readonly validate?: (data: unknown) => data is TState;
  private readonly keyPrefix: string;
  private readonly slotPrefix: string;
  private readonly settingsKey: string;
  private readonly highScoresKey: string;
  private readonly replayPrefix: string;

  constructor(opts: SaveSystemOptions<TState>) {
    if (!opts.gameId || typeof opts.gameId !== "string") {
      throw new Error("SaveSystem requires a non-empty string gameId.");
    }
    if (!Number.isInteger(opts.version) || opts.version < 1) {
      throw new Error("SaveSystem version must be an integer >= 1.");
    }
    this.gameId = opts.gameId;
    this.version = opts.version;
    this.migrations = opts.migrations ? { ...opts.migrations } : {};
    this.backend = opts.backend ?? createAutoSaveBackend(opts.gameId);
    this.maxHighScores = Math.max(1, Math.floor(opts.maxHighScores ?? 20));
    this.validate = opts.validate;
    this.keyPrefix = `aastack:${this.gameId}:`;
    this.slotPrefix = `${this.keyPrefix}slot:`;
    this.settingsKey = `${this.keyPrefix}settings`;
    this.highScoresKey = `${this.keyPrefix}highscores`;
    this.replayPrefix = `${this.keyPrefix}replay:`;
  }

  private slotKey(slot: string): string {
    return `${this.slotPrefix}${slot}`;
  }

  private backupKey(slot: string): string {
    return `${this.slotPrefix}${slot}${BACKUP_SUFFIX}`;
  }

  private replayKey(id: string): string {
    return `${this.replayPrefix}${id}`;
  }

  private migrateEnvelope(env: SaveEnvelope): { ok: true; data: TState; migratedFrom?: number } | { ok: false; error: string } {
    if (env.version > this.version) {
      return {
        ok: false,
        error: `Save version ${env.version} is newer than supported version ${this.version}.`,
      };
    }

    let current: unknown = env.data;
    let migratedFrom: number | undefined;

    if (env.version < this.version) {
      migratedFrom = env.version;
      // Primary convention: migrations[v] upgrades (v - 1) -> v for v = savedVersion + 1 .. this.version.
      // Also support source-keyed maps when key 1 is registered (version >= 1 so key 1 is never a target).
      const isSourceKeyed =
        typeof this.migrations[1] === "function" && typeof this.migrations[this.version] !== "function";
      try {
        if (isSourceKeyed) {
          for (let v = env.version; v < this.version; v++) {
            const fn = this.migrations[v];
            if (typeof fn === "function") current = fn(current);
          }
        } else {
          for (let v = env.version + 1; v <= this.version; v++) {
            const fn = this.migrations[v];
            if (typeof fn === "function") current = fn(current);
          }
        }
      } catch (err) {
        return {
          ok: false,
          error: `Migration from v${env.version} to v${this.version} failed: ${err instanceof Error ? err.message : String(err)}`,
        };
      }
    }

    if (this.validate && !this.validate(current)) {
      return { ok: false, error: "Loaded save data failed validation." };
    }
    return {
      ok: true,
      data: current as TState,
      ...(migratedFrom !== undefined ? { migratedFrom } : {}),
    };
  }

  /** Write a versioned, checksummed save envelope while maintaining a rotating `${slot}:__bak` backup. */
  async saveSlot(slot: string, data: TState): Promise<SaveSlotResult> {
    const cleanSlot = slot.trim();
    if (!cleanSlot || cleanSlot.endsWith(BACKUP_SUFFIX)) {
      return { ok: false, checksum: "", bytes: 0 };
    }
    const primaryKey = this.slotKey(cleanSlot);
    const bakKey = this.backupKey(cleanSlot);
    const payload: EnvelopePayload = {
      gameId: this.gameId,
      slot: cleanSlot,
      version: this.version,
      savedAt: Date.now(),
      data,
    };
    const checksum = computeEnvelopeChecksum(payload);
    const envelope: SaveEnvelope<TState> = {
      gameId: payload.gameId,
      slot: payload.slot,
      version: payload.version,
      savedAt: payload.savedAt,
      checksum,
      data,
    };
    const serialized = JSON.stringify(envelope);
    const bytes = utf8Encode(serialized).byteLength;

    try {
      const prevRaw = await this.backend.getItem(primaryKey);
      if (prevRaw !== null) {
        const prevCheck = parseAndVerifyEnvelope(prevRaw, this.gameId, cleanSlot);
        if (prevCheck.ok) {
          await this.backend.setItem(bakKey, prevRaw);
        }
      } else {
        const prevBak = await this.backend.getItem(bakKey);
        if (prevBak === null) {
          await this.backend.setItem(bakKey, serialized);
        }
      }
      await this.backend.setItem(primaryKey, serialized);
      return { ok: true, checksum, bytes };
    } catch {
      return { ok: false, checksum, bytes };
    }
  }

  /** Load and verify a save slot, automatically recovering from `${slot}:__bak` and migrating schema versions. */
  async loadSlot(slot: string): Promise<LoadSlotResult<TState>> {
    const cleanSlot = slot.trim();
    if (!cleanSlot) {
      return { ok: false, data: null, error: "Invalid slot name." };
    }
    const primaryKey = this.slotKey(cleanSlot);
    const bakKey = this.backupKey(cleanSlot);

    let primaryError: string | undefined;
    try {
      const primaryRaw = await this.backend.getItem(primaryKey);
      if (primaryRaw !== null) {
        const verified = parseAndVerifyEnvelope(primaryRaw, this.gameId, cleanSlot);
        if (verified.ok) {
          const migrated = this.migrateEnvelope(verified.envelope);
          if (migrated.ok) {
            return {
              ok: true,
              data: migrated.data,
              ...(migrated.migratedFrom !== undefined ? { migratedFrom: migrated.migratedFrom } : {}),
            };
          }
          // Future version should not silently downgrade to an older backup
          if (verified.envelope.version > this.version) {
            return { ok: false, data: null, error: migrated.error };
          }
          primaryError = migrated.error;
        } else {
          primaryError = verified.error;
        }
      }
    } catch (err) {
      primaryError = err instanceof Error ? err.message : String(err);
    }

    // Attempt automatic recovery from rotating backup `${slot}:__bak`
    try {
      const bakRaw = await this.backend.getItem(bakKey);
      if (bakRaw !== null) {
        const verifiedBak = parseAndVerifyEnvelope(bakRaw, this.gameId, cleanSlot);
        if (verifiedBak.ok) {
          const migratedBak = this.migrateEnvelope(verifiedBak.envelope);
          if (migratedBak.ok) {
            return {
              ok: true,
              data: migratedBak.data,
              recoveredFromBackup: true,
              ...(migratedBak.migratedFrom !== undefined ? { migratedFrom: migratedBak.migratedFrom } : {}),
            };
          }
          return { ok: false, data: null, error: migratedBak.error };
        }
        return { ok: false, data: null, error: primaryError ?? verifiedBak.error };
      }
    } catch (err) {
      return { ok: false, data: null, error: primaryError ?? (err instanceof Error ? err.message : String(err)) };
    }

    return { ok: false, data: null, error: primaryError ?? `Save slot "${cleanSlot}" not found.` };
  }

  /** Delete a save slot and its rotating backup. */
  async deleteSlot(slot: string): Promise<void> {
    const cleanSlot = slot.trim();
    if (!cleanSlot) return;
    await this.backend.removeItem(this.slotKey(cleanSlot));
    await this.backend.removeItem(this.backupKey(cleanSlot));
  }

  /** List all saved slot names (excluding internal rotating backups). */
  async listSlots(): Promise<string[]> {
    const allKeys = await this.backend.keys(this.slotPrefix);
    const slots = new Set<string>();
    for (const k of allKeys) {
      if (!k.startsWith(this.slotPrefix)) continue;
      const rel = k.slice(this.slotPrefix.length);
      if (!rel || rel.endsWith(BACKUP_SUFFIX)) continue;
      slots.add(rel);
    }
    return Array.from(slots).sort();
  }

  /** Persist user settings (audio volumes, quality preset, keybinds, accessibility). */
  async saveSettings(settings: Record<string, unknown>): Promise<void> {
    const body = JSON.stringify(settings);
    const wrapped = JSON.stringify({
      gameId: this.gameId,
      savedAt: Date.now(),
      checksum: fnv1a32(body),
      data: settings,
    });
    await this.backend.setItem(this.settingsKey, wrapped);
  }

  /** Load user settings merged over provided defaults (never throws on missing or corrupt data). */
  async loadSettings<T>(defaults: T): Promise<T> {
    const base =
      defaults && typeof defaults === "object" && !Array.isArray(defaults)
        ? { ...(defaults as Record<string, unknown>) }
        : defaults;
    try {
      const raw = await this.backend.getItem(this.settingsKey);
      if (raw === null) return base as T;
      const parsed = JSON.parse(raw) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return base as T;
      }
      const rec = parsed as Record<string, unknown>;
      let loaded: unknown = rec;
      if (
        typeof rec.checksum === "string" &&
        "data" in rec &&
        rec.data &&
        typeof rec.data === "object" &&
        !Array.isArray(rec.data)
      ) {
        const expected = fnv1a32(JSON.stringify(rec.data));
        if (rec.checksum !== expected) return base as T;
        loaded = rec.data;
      }
      if (base && typeof base === "object" && !Array.isArray(base)) {
        return { ...(base as Record<string, unknown>), ...(loaded as Record<string, unknown>) } as T;
      }
      return loaded as T;
    } catch {
      return base as T;
    }
  }

  /** Retrieve sorted high score leaderboard entries (highest score first). */
  async getHighScores(): Promise<HighScoreEntry[]> {
    try {
      const raw = await this.backend.getItem(this.highScoresKey);
      if (raw === null) return [];
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return [];
      const valid: HighScoreEntry[] = [];
      for (const item of parsed) {
        if (
          item &&
          typeof item === "object" &&
          typeof (item as HighScoreEntry).name === "string" &&
          typeof (item as HighScoreEntry).score === "number" &&
          Number.isFinite((item as HighScoreEntry).score)
        ) {
          const entry = item as HighScoreEntry;
          valid.push({
            name: entry.name,
            score: entry.score,
            achievedAt: typeof entry.achievedAt === "number" ? entry.achievedAt : 0,
            ...(entry.meta && typeof entry.meta === "object" ? { meta: entry.meta } : {}),
          });
        }
      }
      valid.sort((a, b) => b.score - a.score || a.achievedAt - b.achievedAt);
      return valid.slice(0, this.maxHighScores);
    } catch {
      return [];
    }
  }

  /** Insert a new high score, keep the top `maxHighScores` entries sorted descending, and persist. */
  async submitHighScore(entry: HighScoreInput): Promise<HighScoreEntry[]> {
    const existing = await this.getHighScores();
    const next: HighScoreEntry = {
      name: entry.name,
      score: entry.score,
      achievedAt: entry.achievedAt ?? Date.now(),
      ...(entry.meta !== undefined ? { meta: entry.meta } : {}),
    };
    existing.push(next);
    existing.sort((a, b) => b.score - a.score || a.achievedAt - b.achievedAt);
    const trimmed = existing.slice(0, this.maxHighScores);
    await this.backend.setItem(this.highScoresKey, JSON.stringify(trimmed));
    return trimmed;
  }

  /** Save binary replay bytes (base64-encoded safely across browser and Node without Buffer). */
  async saveReplay(id: string, bytes: Uint8Array): Promise<void> {
    const cleanId = id.trim();
    if (!cleanId) throw new Error("Replay id must be non-empty.");
    const encoded = bytesToBase64(bytes);
    const envelope: ReplayEnvelope = {
      gameId: this.gameId,
      id: cleanId,
      savedAt: Date.now(),
      bytes: bytes.byteLength,
      checksum: fnv1a32(encoded),
      data: encoded,
    };
    await this.backend.setItem(this.replayKey(cleanId), JSON.stringify(envelope));
  }

  /** Load and verify binary replay bytes (returns null if missing or corrupted). */
  async loadReplay(id: string): Promise<Uint8Array | null> {
    const cleanId = id.trim();
    if (!cleanId) return null;
    try {
      const raw = await this.backend.getItem(this.replayKey(cleanId));
      if (raw === null) return null;
      const env = JSON.parse(raw) as Partial<ReplayEnvelope>;
      if (!env || typeof env.data !== "string" || typeof env.checksum !== "string") {
        return null;
      }
      if (env.gameId !== undefined && env.gameId !== this.gameId) {
        return null;
      }
      if (fnv1a32(env.data) !== env.checksum) {
        return null;
      }
      const bytes = base64ToBytes(env.data);
      if (typeof env.bytes === "number" && bytes.byteLength !== env.bytes) {
        return null;
      }
      return bytes;
    } catch {
      return null;
    }
  }

  /** Delete a stored binary replay. */
  async deleteReplay(id: string): Promise<void> {
    const cleanId = id.trim();
    if (!cleanId) return;
    await this.backend.removeItem(this.replayKey(cleanId));
  }

  /** List stored binary replay IDs. */
  async listReplays(): Promise<string[]> {
    const allKeys = await this.backend.keys(this.replayPrefix);
    const ids: string[] = [];
    for (const k of allKeys) {
      if (k.startsWith(this.replayPrefix)) {
        ids.push(k.slice(this.replayPrefix.length));
      }
    }
    ids.sort();
    return ids;
  }

  /** Export all slots, settings, high scores, and replays for this gameId as a checksummed JSON bundle. */
  async exportJson(): Promise<string> {
    const allKeys = await this.backend.keys(this.keyPrefix);
    const filtered = allKeys.filter((k) => k.startsWith(this.keyPrefix)).sort();
    const entries: Record<string, string> = {};
    for (const k of filtered) {
      const val = await this.backend.getItem(k);
      if (val !== null) {
        entries[k.slice(this.keyPrefix.length)] = val;
      }
    }
    const bundle: ExportBundle = {
      format: "aastack-save-bundle",
      formatVersion: 1,
      gameId: this.gameId,
      exportedAt: Date.now(),
      checksum: fnv1a32(JSON.stringify(entries)),
      entries,
    };
    return JSON.stringify(bundle);
  }

  /** Import a JSON bundle exported via exportJson() into the active backend. */
  async importJson(json: string): Promise<{ imported: number }> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(json);
    } catch {
      throw new Error("Invalid save bundle JSON.");
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Save bundle must be a JSON object.");
    }
    const bundle = parsed as Partial<ExportBundle>;
    if (bundle.format !== "aastack-save-bundle" || !bundle.entries || typeof bundle.entries !== "object" || Array.isArray(bundle.entries)) {
      throw new Error("Unrecognized save bundle format.");
    }
    if (bundle.gameId !== undefined && bundle.gameId !== this.gameId) {
      throw new Error(`Save bundle gameId mismatch (expected "${this.gameId}", got "${bundle.gameId}").`);
    }
    if (typeof bundle.checksum === "string") {
      const actual = fnv1a32(JSON.stringify(bundle.entries));
      if (actual !== bundle.checksum) {
        throw new Error("Save bundle checksum verification failed.");
      }
    }
    let imported = 0;
    for (const [relKey, val] of Object.entries(bundle.entries)) {
      if (typeof relKey === "string" && relKey.length > 0 && typeof val === "string") {
        await this.backend.setItem(this.keyPrefix + relKey, val);
        imported++;
      }
    }
    return { imported };
  }

  /**
   * Bind browser `pagehide` and `visibilitychange` (hidden) listeners to automatically flush active game state.
   * Safe no-op returning an empty unbind function in headless Node.
   */
  bindAutoFlush(getSlotAndData: () => { slot: string; data: TState } | null): () => void {
    const hasWindow = typeof window !== "undefined" && typeof window.addEventListener === "function";
    const hasDocument = typeof document !== "undefined" && typeof document.addEventListener === "function";
    if (!hasWindow && !hasDocument) {
      return () => {};
    }

    const flush = () => {
      try {
        const res = getSlotAndData();
        if (res) {
          void this.saveSlot(res.slot, res.data);
        }
      } catch {
        // Never allow auto-flush callback errors to disrupt page unload
      }
    };

    const onPageHide = () => flush();
    const onVisibilityChange = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        flush();
      }
    };

    if (hasWindow) window.addEventListener("pagehide", onPageHide);
    if (hasDocument) document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      if (hasWindow) window.removeEventListener("pagehide", onPageHide);
      if (hasDocument) document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }
}

export function createSaveSystem<TState = Record<string, unknown>>(
  opts: SaveSystemOptions<TState>,
): SaveSystem<TState> {
  return new SaveSystem<TState>(opts);
}
