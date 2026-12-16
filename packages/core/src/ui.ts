/**
 * Crisp 2D Game UI, Embedded 5x7 Pixel Font, CJK/UTF-8 Outlined Text (Intl.Segmenter),
 * World-Space Floating Text / Health Bars / Speech Bubbles / Edge Markers,
 * Keyboard+Gamepad Focus Menus, and Lightweight i18n for @aastack/core/ui.
 */

import { projectWorldPoint, type WorldPointProjection } from "./camera.js";
import type { InputManager } from "./input.js";
import type { Vec3 } from "./types.js";

/** Compact 5x7 uppercase + digit + symbol pixel bitmap font (each char = 7 rows of 5-bit masks). */
const FONT_5X7: Record<string, readonly number[]> = {
  " ": [0, 0, 0, 0, 0, 0, 0],
  "!": [4, 4, 4, 4, 4, 0, 4],
  "\"": [10, 10, 0, 0, 0, 0, 0],
  "#": [10, 31, 10, 10, 31, 10, 0],
  "$": [4, 15, 20, 14, 5, 30, 4],
  "%": [25, 25, 2, 4, 8, 19, 19],
  "&": [12, 18, 20, 8, 21, 18, 13],
  "'": [4, 4, 0, 0, 0, 0, 0],
  "(": [2, 4, 8, 8, 8, 4, 2],
  ")": [8, 4, 2, 2, 2, 4, 8],
  "*": [0, 4, 21, 14, 21, 4, 0],
  "+": [0, 4, 4, 31, 4, 4, 0],
  ",": [0, 0, 0, 0, 0, 4, 8],
  "-": [0, 0, 0, 31, 0, 0, 0],
  ".": [0, 0, 0, 0, 0, 0, 4],
  "/": [1, 1, 2, 4, 8, 16, 16],
  "0": [14, 17, 19, 21, 25, 17, 14],
  "1": [4, 12, 4, 4, 4, 4, 14],
  "2": [14, 17, 1, 6, 8, 16, 31],
  "3": [30, 1, 1, 14, 1, 1, 30],
  "4": [2, 6, 10, 18, 31, 2, 2],
  "5": [31, 16, 30, 1, 1, 17, 14],
  "6": [14, 16, 30, 17, 17, 17, 14],
  "7": [31, 1, 2, 4, 8, 8, 8],
  "8": [14, 17, 17, 14, 17, 17, 14],
  "9": [14, 17, 17, 15, 1, 2, 12],
  ":": [0, 4, 0, 0, 0, 4, 0],
  ";": [0, 4, 0, 0, 4, 4, 8],
  "<": [2, 4, 8, 16, 8, 4, 2],
  "=": [0, 0, 31, 0, 31, 0, 0],
  ">": [8, 4, 2, 1, 2, 4, 8],
  "?": [14, 17, 1, 6, 4, 0, 4],
  "@": [14, 17, 23, 21, 23, 16, 14],
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 14],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 18, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 27, 17],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
  "[": [14, 8, 8, 8, 8, 8, 14],
  "]": [14, 2, 2, 2, 2, 2, 14],
  "^": [4, 10, 17, 0, 0, 0, 0],
  "_": [0, 0, 0, 0, 0, 0, 31],
  "|": [4, 4, 4, 4, 4, 4, 4],
};

function isPureAscii(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) > 126) return false;
  }
  return true;
}

/**
 * Locale-aware word/grapheme line wrapper supporting Latin, CJK (Japanese/Chinese/Korean), and emoji
 * via built-in Intl.Segmenter with zero dependencies.
 */
export function wrapTextLines(
  text: string,
  maxWidth: number,
  measureWidth: (s: string) => number,
  locale = "en",
): string[] {
  const paragraphs = text.split("\n");
  const lines: string[] = [];
  const hasSegmenter = typeof Intl !== "undefined" && typeof Intl.Segmenter === "function";
  const segmenter = hasSegmenter ? new Intl.Segmenter(locale, { granularity: "word" }) : null;

  for (const para of paragraphs) {
    if (!para) {
      lines.push("");
      continue;
    }
    const tokens: string[] = [];
    if (segmenter) {
      for (const seg of segmenter.segment(para)) tokens.push(seg.segment);
    } else {
      tokens.push(...para.split(/(\s+)/).filter(Boolean));
    }
    let cur = "";
    for (const tok of tokens) {
      const candidate = cur ? cur + tok : tok.trimStart();
      if (measureWidth(candidate) <= maxWidth || !cur) {
        cur = candidate;
      } else {
        lines.push(cur.trimEnd());
        cur = tok.trimStart();
      }
    }
    if (cur) lines.push(cur.trimEnd());
  }
  return lines;
}

/** Lightweight zero-dep i18n dictionary with {param} interpolation and fallback locale. */
export class I18nStore {
  private locale = "en";
  private fallback = "en";
  private tables = new Map<string, Record<string, string>>();

  constructor(defaultLocale = "en") {
    this.locale = defaultLocale;
    this.fallback = defaultLocale;
  }

  addLocale(lang: string, entries: Record<string, string>): void {
    const existing = this.tables.get(lang) ?? {};
    this.tables.set(lang, { ...existing, ...entries });
  }

  setLocale(lang: string): void {
    this.locale = lang;
  }

  getLocale(): string {
    return this.locale;
  }

  t(key: string, params?: Record<string, string | number>): string {
    const template =
      this.tables.get(this.locale)?.[key] ??
      this.tables.get(this.fallback)?.[key] ??
      key;
    if (!params) return template;
    return template.replace(/\{(\w+)\}/g, (_, k: string) =>
      params[k] !== undefined ? String(params[k]) : `{${k}}`,
    );
  }
}

export interface TextDrawOptions {
  color?: string;
  outlineColor?: string;
  outlineWidth?: number;
  scale?: number;
  fontSize?: number;
  fontFamily?: string;
  align?: "left" | "center" | "right";
  pixelFont?: boolean;
}

export interface FloatingTextItem {
  id: number;
  worldPos: Vec3;
  text: string;
  age: number;
  duration: number;
  riseSpeed: number;
  color: string;
  outlineColor: string;
  scale: number;
  pixelFont: boolean;
}

export interface WorldBarOptions {
  width?: number;
  height?: number;
  offsetY?: number;
  fillColor?: string;
  bgColor?: string;
  borderColor?: string;
}

export interface SpeechBubbleOptions {
  maxWidth?: number;
  offsetY?: number;
  bgColor?: string;
  borderColor?: string;
  textColor?: string;
  fontSize?: number;
}

export interface EdgeMarkerOptions {
  color?: string;
  outlineColor?: string;
  size?: number;
  marginPx?: number;
  label?: string;
}

export type MenuItem =
  | { kind: "button"; id: string; label: string; disabled?: boolean; onSelect?: () => void }
  | { kind: "toggle"; id: string; label: string; value: boolean; disabled?: boolean; onChange?: (v: boolean) => void }
  | {
      kind: "slider";
      id: string;
      label: string;
      value: number;
      min: number;
      max: number;
      step: number;
      disabled?: boolean;
      onChange?: (v: number) => void;
    }
  | {
      kind: "select";
      id: string;
      label: string;
      options: string[];
      index: number;
      disabled?: boolean;
      onChange?: (index: number, option: string) => void;
    };

export interface MenuSpec {
  id: string;
  title: string;
  items: MenuItem[];
  onCancel?: () => void;
}

interface MenuStackEntry {
  spec: MenuSpec;
  focusIndex: number;
}

export class UIManager {
  public readonly canvas: HTMLCanvasElement | null;
  public readonly i18n: I18nStore;
  private ctx: CanvasRenderingContext2D | null;
  private width = 640;
  private height = 360;
  private dpr = 1;
  private floatingTexts: FloatingTextItem[] = [];
  private nextFloatId = 1;
  private menuStack: MenuStackEntry[] = [];
  private scratchProj: WorldPointProjection = {
    x: 0,
    y: 0,
    depth: 0,
    inFront: false,
    inView: false,
    edgeX: 0,
    edgeY: 0,
    edgeAngle: 0,
    scale: 1,
  };

  constructor(canvas?: HTMLCanvasElement | null, opts: { locale?: string } = {}) {
    this.canvas = canvas ?? null;
    this.ctx = canvas ? canvas.getContext("2d") : null;
    this.i18n = new I18nStore(opts.locale ?? "en");
  }

  /** Sync overlay canvas backing dimensions with logical viewport CSS size & DPR. */
  resize(logicalWidth: number, logicalHeight: number, dpr = 1): void {
    this.width = Math.max(1, logicalWidth);
    this.height = Math.max(1, logicalHeight);
    this.dpr = Math.max(1, dpr);
    if (this.canvas) {
      const bw = Math.round(this.width * this.dpr);
      const bh = Math.round(this.height * this.dpr);
      if (this.canvas.width !== bw || this.canvas.height !== bh) {
        this.canvas.width = bw;
        this.canvas.height = bh;
      }
    }
  }

  /** Clear UI canvas at start of frame and apply DPR transform. */
  beginFrame(): void {
    const ctx = this.ctx;
    if (!ctx || !this.canvas) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }

  /** Render crisp 5x7 ASCII pixel text (auto-falls back to DPR-snapped CJK/UTF-8 outline text for non-ASCII). */
  drawText(text: string, x: number, y: number, opts: TextDrawOptions = {}): void {
    const ctx = this.ctx;
    if (!ctx || !text) return;
    const color = opts.color ?? "#ffffff";
    const outlineColor = opts.outlineColor ?? "#1a1d24";
    const align = opts.align ?? "left";
    const usePixel = opts.pixelFont !== false && isPureAscii(text);

    if (usePixel) {
      const s = Math.max(1, Math.round(opts.scale ?? 2));
      const upper = text.toUpperCase();
      const charAdv = 6 * s;
      const totalW = upper.length * charAdv - s;
      const startX = Math.round(align === "center" ? x - totalW * 0.5 : align === "right" ? x - totalW : x);
      const startY = Math.round(y);
      const drawGlyphs = (ox: number, oy: number, fill: string) => {
        ctx.fillStyle = fill;
        for (let ci = 0; ci < upper.length; ci++) {
          const rows = FONT_5X7[upper[ci]] ?? FONT_5X7["?"];
          const gx = startX + ci * charAdv + ox;
          for (let r = 0; r < 7; r++) {
            const mask = rows[r];
            if (!mask) continue;
            for (let c = 0; c < 5; c++) {
              if (mask & (16 >> c)) {
                ctx.fillRect(gx + c * s, startY + r * s + oy, s, s);
              }
            }
          }
        }
      };
      const ow = opts.outlineWidth ?? 1;
      if (ow > 0) {
        drawGlyphs(-ow, 0, outlineColor);
        drawGlyphs(ow, 0, outlineColor);
        drawGlyphs(0, -ow, outlineColor);
        drawGlyphs(0, ow, outlineColor);
        drawGlyphs(ow, ow, outlineColor);
      }
      drawGlyphs(0, 0, color);
      return;
    }

    // DPR-snapped UTF-8 / CJK crisp outlined rendering
    const fontSize = Math.round(opts.fontSize ?? (opts.scale ? opts.scale * 7 : 15));
    const family = opts.fontFamily ?? "system-ui, -apple-system, 'Hiragino Sans', 'Noto Sans CJK JP', sans-serif";
    ctx.save();
    ctx.font = `700 ${fontSize}px ${family}`;
    ctx.textAlign = align;
    ctx.textBaseline = "top";
    const rx = Math.round(x);
    const ry = Math.round(y);
    const ow = opts.outlineWidth ?? 3;
    if (ow > 0) {
      ctx.lineJoin = "round";
      ctx.lineWidth = ow;
      ctx.strokeStyle = outlineColor;
      ctx.strokeText(text, rx, ry);
    }
    ctx.fillStyle = color;
    ctx.fillText(text, rx, ry);
    ctx.restore();
  }

  /** Spawn a rising, fading world-anchored floating combat/reward text label. */
  addFloatingText(
    worldPos: Vec3,
    text: string,
    opts: { duration?: number; riseSpeed?: number; color?: string; outlineColor?: string; scale?: number; pixelFont?: boolean } = {},
  ): number {
    const id = this.nextFloatId++;
    this.floatingTexts.push({
      id,
      worldPos: [worldPos[0], worldPos[1], worldPos[2]],
      text,
      age: 0,
      duration: Math.max(0.1, opts.duration ?? 0.9),
      riseSpeed: opts.riseSpeed ?? 2.4,
      color: opts.color ?? "#fff4b8",
      outlineColor: opts.outlineColor ?? "#1a1d24",
      scale: opts.scale ?? 2,
      pixelFont: opts.pixelFont ?? true,
    });
    return id;
  }

  /** Advance floating text timers & rise motion (call inside simulation or render step). */
  stepFloatingTexts(dt: number): void {
    const safeDt = Math.max(0, dt);
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const f = this.floatingTexts[i];
      f.age += safeDt;
      f.worldPos[1] += f.riseSpeed * safeDt;
      if (f.age >= f.duration) this.floatingTexts.splice(i, 1);
    }
  }

  getFloatingTextCount(): number {
    return this.floatingTexts.length;
  }

  /** Render all active floating texts using a precomputed ViewProj matrix (zero allocs). */
  drawFloatingTexts(viewProj: Float32Array): void {
    const ctx = this.ctx;
    if (!ctx || this.floatingTexts.length === 0) return;
    for (const f of this.floatingTexts) {
      const p = projectWorldPoint(f.worldPos, viewProj, this.width, this.height, 16, this.scratchProj);
      if (!p.inFront || !p.inView) continue;
      const t = Math.min(1, f.age / f.duration);
      const alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      this.drawText(f.text, p.x, p.y, {
        align: "center",
        color: f.color,
        outlineColor: f.outlineColor,
        scale: f.scale,
        pixelFont: f.pixelFont,
      });
      ctx.restore();
    }
  }

  /** Render a crisp world-anchored health/progress bar (hidden automatically when behind camera). */
  drawWorldBar(worldPos: Vec3, viewProj: Float32Array, ratio: number, opts: WorldBarOptions = {}): boolean {
    const ctx = this.ctx;
    const p = projectWorldPoint(worldPos, viewProj, this.width, this.height, 8, this.scratchProj);
    if (!p.inFront || !p.inView) return false;
    if (!ctx) return true;
    const w = opts.width ?? 44;
    const h = opts.height ?? 6;
    const x = Math.round(p.x - w * 0.5);
    const y = Math.round(p.y + (opts.offsetY ?? -22));
    const clamped = Math.max(0, Math.min(1, ratio));
    ctx.fillStyle = opts.borderColor ?? "#1a1d24";
    ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.fillStyle = opts.bgColor ?? "#3a3f4b";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = opts.fillColor ?? (clamped > 0.35 ? "#52d178" : "#ef5350");
    ctx.fillRect(x, y, Math.round(w * clamped), h);
    return true;
  }

  /** Render an auto-wrapped UTF-8/CJK speech bubble anchored to a 3D world position. */
  drawSpeechBubble(worldPos: Vec3, viewProj: Float32Array, text: string, opts: SpeechBubbleOptions = {}): boolean {
    const ctx = this.ctx;
    const p = projectWorldPoint(worldPos, viewProj, this.width, this.height, 12, this.scratchProj);
    if (!p.inFront || !p.inView) return false;
    if (!ctx) return true;

    const fontSize = opts.fontSize ?? 13;
    const maxW = opts.maxWidth ?? 180;
    ctx.save();
    ctx.font = `700 ${fontSize}px system-ui, -apple-system, 'Hiragino Sans', 'Noto Sans CJK JP', sans-serif`;
    const lines = wrapTextLines(text, maxW, (s) => ctx.measureText(s).width, this.i18n.getLocale());
    let contentW = 24;
    for (const ln of lines) contentW = Math.max(contentW, ctx.measureText(ln).width);
    const padX = 10;
    const padY = 6;
    const lineH = Math.round(fontSize * 1.35);
    const bw = Math.round(contentW + padX * 2);
    const bh = Math.round(lines.length * lineH + padY * 2);
    const bx = Math.round(Math.max(8, Math.min(this.width - bw - 8, p.x - bw * 0.5)));
    const by = Math.round(p.y + (opts.offsetY ?? -bh - 18));

    ctx.fillStyle = opts.bgColor ?? "#faf7f0";
    ctx.strokeStyle = opts.borderColor ?? "#1a1d24";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect?.(bx, by, bw, bh, 6) ?? ctx.rect(bx, by, bw, bh);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = opts.textColor ?? "#1a1d24";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], bx + padX, by + padY + i * lineH);
    }
    ctx.restore();
    return true;
  }

  /** Render an off-screen directional edge arrow whenever a world target moves outside the viewport or behind camera. */
  drawEdgeMarker(worldPos: Vec3, viewProj: Float32Array, opts: EdgeMarkerOptions = {}): boolean {
    const p = projectWorldPoint(worldPos, viewProj, this.width, this.height, opts.marginPx ?? 26, this.scratchProj);
    if (p.inFront && p.inView) return false;
    const ctx = this.ctx;
    if (!ctx) return true;
    const sz = opts.size ?? 10;
    ctx.save();
    ctx.translate(p.edgeX, p.edgeY);
    ctx.rotate(p.edgeAngle);
    ctx.beginPath();
    ctx.moveTo(sz, 0);
    ctx.lineTo(-sz * 0.75, -sz * 0.65);
    ctx.lineTo(-sz * 0.75, sz * 0.65);
    ctx.closePath();
    ctx.fillStyle = opts.color ?? "#ff5a4f";
    ctx.strokeStyle = opts.outlineColor ?? "#1a1d24";
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    if (opts.label) {
      this.drawText(opts.label, p.edgeX, p.edgeY + sz + 4, { align: "center", scale: 1, color: opts.color ?? "#ffffff" });
    }
    return true;
  }

  // ---- Anchored Modal Menus with Keyboard + Gamepad Focus Navigation ----

  pushMenu(spec: MenuSpec): void {
    const firstEnabled = Math.max(0, spec.items.findIndex((it) => !it.disabled));
    this.menuStack.push({ spec, focusIndex: firstEnabled });
  }

  popMenu(): MenuSpec | undefined {
    return this.menuStack.pop()?.spec;
  }

  getActiveMenu(): MenuSpec | undefined {
    return this.menuStack.length > 0 ? this.menuStack[this.menuStack.length - 1].spec : undefined;
  }

  getMenuFocusIndex(): number {
    return this.menuStack.length > 0 ? this.menuStack[this.menuStack.length - 1].focusIndex : -1;
  }

  /** Process up/down/left/right/confirm/cancel actions for the top modal menu. Returns true if consumed. */
  handleMenuInput(input: InputManager): boolean {
    if (this.menuStack.length === 0) return false;
    const top = this.menuStack[this.menuStack.length - 1];
    const items = top.spec.items;
    if (items.length === 0) return true;

    const moveFocus = (dir: 1 | -1) => {
      for (let step = 1; step <= items.length; step++) {
        const next = (top.focusIndex + dir * step + items.length) % items.length;
        if (!items[next].disabled) {
          top.focusIndex = next;
          break;
        }
      }
    };

    if (input.justPressed("down")) moveFocus(1);
    else if (input.justPressed("up")) moveFocus(-1);

    const cur = items[top.focusIndex];
    if (cur && !cur.disabled) {
      if (input.justPressed("left") || input.justPressed("right")) {
        const dir = input.justPressed("right") ? 1 : -1;
        if (cur.kind === "slider") {
          cur.value = Math.max(cur.min, Math.min(cur.max, Number((cur.value + dir * cur.step).toFixed(4))));
          cur.onChange?.(cur.value);
        } else if (cur.kind === "toggle") {
          cur.value = !cur.value;
          cur.onChange?.(cur.value);
        } else if (cur.kind === "select" && cur.options.length > 0) {
          cur.index = (cur.index + dir + cur.options.length) % cur.options.length;
          cur.onChange?.(cur.index, cur.options[cur.index]);
        }
      }
      if (input.justPressed("confirm")) {
        if (cur.kind === "button") cur.onSelect?.();
        else if (cur.kind === "toggle") {
          cur.value = !cur.value;
          cur.onChange?.(cur.value);
        } else if (cur.kind === "select" && cur.options.length > 0) {
          cur.index = (cur.index + 1) % cur.options.length;
          cur.onChange?.(cur.index, cur.options[cur.index]);
        }
      }
    }

    if (input.justPressed("cancel")) {
      const cancelled = this.popMenu();
      cancelled?.onCancel?.();
    }
    return true;
  }

  /** Draw the active modal menu centered on screen with clear focus highlight. */
  drawActiveMenu(): void {
    const ctx = this.ctx;
    if (!ctx || this.menuStack.length === 0) return;
    const top = this.menuStack[this.menuStack.length - 1];
    const items = top.spec.items;

    const panelW = Math.min(360, this.width - 32);
    const rowH = 34;
    const panelH = 54 + items.length * rowH + 16;
    const px = Math.round((this.width - panelW) * 0.5);
    const py = Math.round((this.height - panelH) * 0.5);

    ctx.save();
    ctx.fillStyle = "rgba(18, 22, 30, 0.58)";
    ctx.fillRect(0, 0, this.width, this.height);

    ctx.fillStyle = "#faf7f0";
    ctx.strokeStyle = "#1a1d24";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect?.(px, py, panelW, panelH, 10) ?? ctx.rect(px, py, panelW, panelH);
    ctx.fill();
    ctx.stroke();

    this.drawText(top.spec.title, px + panelW * 0.5, py + 16, {
      align: "center",
      color: "#1a1d24",
      outlineWidth: 0,
      scale: 2,
      fontSize: 18,
    });

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const ry = py + 52 + i * rowH;
      const focused = i === top.focusIndex;
      if (focused) {
        ctx.fillStyle = "#1a1d24";
        ctx.fillRect(px + 14, ry - 4, panelW - 28, rowH - 4);
      }
      let valueLabel = "";
      if (it.kind === "toggle") valueLabel = it.value ? "[ON]" : "[OFF]";
      else if (it.kind === "slider") valueLabel = `${it.value}`;
      else if (it.kind === "select") valueLabel = `< ${it.options[it.index] ?? ""} >`;

      const textCol = it.disabled ? "#9aa0ab" : focused ? "#faf7f0" : "#1a1d24";
      this.drawText(focused ? `> ${it.label}` : `  ${it.label}`, px + 22, ry + 4, {
        color: textCol,
        outlineWidth: 0,
        scale: 2,
        fontSize: 14,
      });
      if (valueLabel) {
        this.drawText(valueLabel, px + panelW - 22, ry + 4, {
          align: "right",
          color: focused ? "#ffd466" : "#4e5666",
          outlineWidth: 0,
          scale: 2,
          fontSize: 14,
        });
      }
    }
    ctx.restore();
  }
}

export function createUIManager(canvas?: HTMLCanvasElement | null, opts?: { locale?: string }): UIManager {
  return new UIManager(canvas, opts);
}
