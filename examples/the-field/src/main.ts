/**
 * The Field - Browser Shell, Controls, A/B Split Curtain & WebGL2 Loop.
 * Connects pure-headless `createFieldSim()` + `FIELD_GROUND_FS` to `AASpriteRenderer`
 * with zero runtime dependencies and zero per-frame DOM layout thrashing.
 */

import {
  AASpriteRenderer,
  clamp,
  type AAQuality,
  type EngineTelemetry,
} from "@aastack/core";
import { FIELD_GROUND_FS } from "./field-ground-shader.js";
import {
  createFieldSim,
  type FieldHudSnapshot,
  type FieldSimController,
  type WeatherPreset,
} from "./field-sim.js";

const WEATHER_ORDER: readonly WeatherPreset[] = ["dusk", "moon", "rain"];
const QUALITY_ORDER: readonly AAQuality[] = ["ultra", "balanced", "eco"];

function parseQuality(raw: string | null): AAQuality {
  if (raw === "eco" || raw === "balanced" || raw === "ultra") return raw;
  return "ultra";
}

function parseWeather(raw: string | null): WeatherPreset | null {
  if (raw === "dusk" || raw === "moon" || raw === "rain") return raw;
  return null;
}

function parseFinite(raw: string | null): number | null {
  if (raw === null || raw.trim() === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function qualityLabel(q: AAQuality): string {
  if (q === "ultra") return "Ultra 8x";
  if (q === "balanced") return "Bal 4x";
  return "Eco 2x";
}

const params = new URLSearchParams(window.location.search);
const demoMode = params.get("demo") === "1";
const holdLoop = params.get("hold") === "1";
const noHud = params.get("nohud") === "1";
const autoStart = demoMode || holdLoop;
const splitInit = params.get("split") === "1";
const splitXInit = clamp(parseFinite(params.get("splitX")) ?? 0.5, 0.08, 0.92);
const weatherInit = parseWeather(params.get("weather"));
const seedInit = Math.trunc(parseFinite(params.get("seed")) ?? 2026);
const yawInit = parseFinite(params.get("yaw"));
const pitchInit = parseFinite(params.get("pitch"));
const distInit = parseFinite(params.get("dist"));

let currentQuality: AAQuality = parseQuality(params.get("quality"));

if (noHud) {
  document.body.classList.add("nohud");
}

const canvas = document.getElementById("c") as HTMLCanvasElement;
const titleOverlay = document.getElementById("titleOverlay") as HTMLElement;
const btnEnter = document.getElementById("btnEnter") as HTMLButtonElement;
const hpPipsEl = document.getElementById("hpPips") as HTMLElement;
const spiritBarEl = document.getElementById("spiritBar") as HTMLElement;
const statsLineEl = document.getElementById("statsLine") as HTMLElement;
const bannerMsgEl = document.getElementById("bannerMsg") as HTMLElement;
const gameOverOverlay = document.getElementById("gameOverOverlay") as HTMLElement;
const gameOverStatsEl = document.getElementById("gameOverStats") as HTMLElement;
const btnRestart = document.getElementById("btnRestart") as HTMLButtonElement;
const btnSplit = document.getElementById("btnSplit") as HTMLButtonElement;
const btnCamReset = document.getElementById("btnCamReset") as HTMLButtonElement;
const btnMute = document.getElementById("btnMute") as HTMLButtonElement;
const perfChip = document.getElementById("perfChip") as HTMLButtonElement;
const btnAbout = document.getElementById("btnAbout") as HTMLButtonElement;
const aboutModal = document.getElementById("aboutModal") as HTMLDialogElement;
const splitBar = document.getElementById("splitBar") as HTMLElement;
const splitHandle = document.getElementById("splitHandle") as HTMLElement;
const splitTags = document.getElementById("splitTags") as HTMLElement;
const touchPad = document.getElementById("touchPad") as HTMLElement;
const touchKnob = document.getElementById("touchKnob") as HTMLElement;
const btnTouchSlash = document.getElementById("btnTouchSlash") as HTMLButtonElement;
const btnTouchDash = document.getElementById("btnTouchDash") as HTMLButtonElement;
const btnTouchParry = document.getElementById("btnTouchParry") as HTMLButtonElement;
const btnTouchWhirl = document.getElementById("btnTouchWhirl") as HTMLButtonElement;
const a11yStatus = document.getElementById("a11yStatus") as HTMLElement;
const weatherButtons = Array.from(
  document.querySelectorAll<HTMLButtonElement>('#toolbar button[data-weather]'),
);
const spiritSegs = Array.from(spiritBarEl.querySelectorAll<HTMLElement>(".spirit-seg"));
const spiritFills = spiritSegs.map((seg) => seg.querySelector<HTMLElement>(".spirit-seg-fill")!);

function announce(msg: string): void {
  a11yStatus.textContent = msg;
}

// ---------------------------------------------------------------------------
// 1. Simulation & WebGL2 Renderer Bootstrap
// ---------------------------------------------------------------------------
const sim: FieldSimController = createFieldSim({
  seed: seedInit,
  autoStart,
});

const renderer = new AASpriteRenderer(canvas, {
  quality: currentQuality,
  background: "terrain",
  terrainShader: FIELD_GROUND_FS,
  instanceBatching: "aggressive",
  adaptiveDpr: !holdLoop,
  maxDpr: currentQuality === "ultra" ? 2.0 : 1.5,
  preserveDrawingBuffer: true,
});

renderer.setQuality(currentQuality, sim.app.world);
const unbindWorld = renderer.bindWorld(sim.app.world);
renderer.prewarmAssets(sim.app.world.listAssets());

// Support optional attach() helper if present on InputManager implementation
const inputWithOptionalAttach = sim.app.input as unknown as { attach?: (t: Window) => void };
if (typeof inputWithOptionalAttach.attach === "function") {
  inputWithOptionalAttach.attach(window);
}

if (weatherInit) {
  sim.setWeatherPreset(weatherInit);
}
if (splitInit) {
  sim.setSplitCompare(true, splitXInit);
}
if (yawInit !== null || pitchInit !== null || distInit !== null) {
  const initSnap = sim.getHudSnapshot();
  sim.setCameraOrbit(
    yawInit ?? initSnap.cameraYawDeg,
    pitchInit ?? initSnap.cameraPitchDeg,
    distInit ?? initSnap.cameraDistance,
  );
}

// ---------------------------------------------------------------------------
// 2. Zero-Thrash Cached HUD & Split Curtain Synchronization
// ---------------------------------------------------------------------------
let lastStarted: boolean | null = null;
let lastGameOver: boolean | null = null;
let lastHp = -1;
let lastMaxHp = -1;
let lastSpiritKey = "";
let lastStatsLine = "";
let lastWeather: WeatherPreset | null = null;
let lastSplitEnabled: boolean | null = null;
let lastSplitPct = "";
let lastMuted: boolean | null = null;
let lastBanner = "";
let lastPerfText = "";
let perfAccumSec = 0;

function applySplitDom(enabled: boolean, splitX: number): void {
  const clamped = clamp(splitX, 0.08, 0.92);
  const pct = `${(clamped * 100).toFixed(2)}%`;
  if (lastSplitEnabled !== enabled) {
    lastSplitEnabled = enabled;
    btnSplit.setAttribute("aria-pressed", enabled ? "true" : "false");
    splitBar.classList.toggle("active", enabled);
    splitTags.classList.toggle("active", enabled);
  }
  if (lastSplitPct !== pct) {
    lastSplitPct = pct;
    document.documentElement.style.setProperty("--split-x", pct);
    splitHandle.setAttribute("aria-valuenow", String(Math.round(clamped * 100)));
  }
}

function updatePerfChip(force = false): void {
  const stats = renderer.getStats();
  const fpsStr = stats.fps > 0 ? `${stats.fps} FPS | ` : "";
  const nextText = `${fpsStr}${qualityLabel(currentQuality)}`;
  if (force || nextText !== lastPerfText) {
    lastPerfText = nextText;
    perfChip.textContent = nextText;
  }
}

function syncHud(force = false): void {
  const snap = sim.getHudSnapshot();

  if (force || snap.started !== lastStarted) {
    lastStarted = snap.started;
    titleOverlay.classList.toggle("hidden", snap.started);
    titleOverlay.setAttribute("aria-hidden", snap.started ? "true" : "false");
    document.body.classList.toggle("playing", snap.started);
  }

  if (force || snap.gameOver !== lastGameOver) {
    lastGameOver = snap.gameOver;
    gameOverOverlay.classList.toggle("visible", snap.gameOver);
    document.body.classList.toggle("gameover", snap.gameOver);
    if (snap.gameOver) {
      gameOverStatsEl.textContent =
        `Wave ${snap.wave}  |  ${snap.kills} Defeated  |  ${snap.parries} Parries`;
      announce(`Fallen in the reeds. Wave ${snap.wave}, ${snap.kills} defeated.`);
    }
  }

  if (force || snap.hp !== lastHp || snap.maxHp !== lastMaxHp) {
    const maxHp = Math.max(1, Math.round(snap.maxHp));
    const curHp = clamp(Math.round(snap.hp), 0, maxHp);
    if (maxHp !== lastMaxHp) {
      hpPipsEl.replaceChildren();
      for (let i = 0; i < maxHp; i++) {
        const pip = document.createElement("span");
        pip.className = i < curHp ? "hp-pip filled" : "hp-pip";
        hpPipsEl.appendChild(pip);
      }
    } else {
      const children = hpPipsEl.children;
      for (let i = 0; i < children.length; i++) {
        children[i].classList.toggle("filled", i < curHp);
      }
    }
    lastHp = curHp;
    lastMaxHp = maxHp;
  }

  const maxSp = Math.max(1e-3, snap.maxSpirit);
  const spRatio = clamp(snap.spirit / maxSp, 0, 1);
  const segCount = spiritSegs.length;
  const spScaled = spRatio * segCount;
  const spKey = `${Math.round(spScaled * 100)}`;
  if (force || spKey !== lastSpiritKey) {
    lastSpiritKey = spKey;
    for (let i = 0; i < segCount; i++) {
      const segFill = clamp(spScaled - i, 0, 1);
      spiritFills[i].style.width = `${(segFill * 100).toFixed(1)}%`;
      spiritSegs[i].classList.toggle("full", segFill >= 0.999);
    }
  }

  const nextStatsLine = `Wave ${snap.wave} \u00b7 ${snap.kills} Defeated \u00b7 ${snap.parries} Parries`;
  if (force || nextStatsLine !== lastStatsLine) {
    lastStatsLine = nextStatsLine;
    statsLineEl.textContent = nextStatsLine;
  }

  if (force || snap.weather !== lastWeather) {
    lastWeather = snap.weather;
    for (const btn of weatherButtons) {
      btn.setAttribute("aria-pressed", btn.dataset.weather === snap.weather ? "true" : "false");
    }
  }

  applySplitDom(snap.splitEnabled, snap.splitX);

  if (force || snap.muted !== lastMuted) {
    lastMuted = snap.muted;
    btnMute.setAttribute("aria-pressed", snap.muted ? "true" : "false");
    btnMute.textContent = snap.muted ? "Muted" : "Sound On";
  }

  const banner = snap.bannerMessage || "";
  if (force || banner !== lastBanner) {
    lastBanner = banner;
    if (banner) {
      bannerMsgEl.textContent = banner;
      bannerMsgEl.classList.add("show");
      announce(banner);
    } else {
      bannerMsgEl.classList.remove("show");
    }
  }

  if (force) {
    updatePerfChip(true);
  }
}

function renderOnce(): void {
  renderer.render(sim.app.world);
  syncHud(true);
}

// ---------------------------------------------------------------------------
// 3. Actions: Enter Field, Quality Cycle, Weather, Split, Audio, About Modal
// ---------------------------------------------------------------------------
function enterField(): void {
  void sim.app.audio.unlock();
  if (!sim.getHudSnapshot().started) {
    sim.startGame();
  }
  syncHud(true);
  if (holdLoop) renderOnce();
  announce("Entered The Field. Combat started.");
}

function setQuality(q: AAQuality): void {
  currentQuality = q;
  renderer.setQuality(q, sim.app.world);
  updatePerfChip(true);
  if (holdLoop) renderOnce();
  announce(`Anti-aliasing quality set to ${qualityLabel(q)}`);
}

function toggleSplit(): void {
  const snap = sim.getHudSnapshot();
  const next = !snap.splitEnabled;
  const x = snap.splitX >= 0.08 && snap.splitX <= 0.92 ? snap.splitX : 0.5;
  sim.setSplitCompare(next, x);
  syncHud(true);
  if (holdLoop) renderOnce();
  announce(next ? "Retro 1x vs 8x RGSS AA split curtain enabled." : "Split curtain disabled.");
}

function cycleWeather(): void {
  const cur = sim.getHudSnapshot().weather;
  const idx = WEATHER_ORDER.indexOf(cur);
  const next = WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length];
  sim.setWeatherPreset(next);
  syncHud(true);
  if (holdLoop) renderOnce();
  announce(`Weather set to ${next}`);
}

function toggleMute(): void {
  const nextMuted = !sim.isMuted();
  sim.setMuted(nextMuted);
  if (!nextMuted) {
    void sim.app.audio.unlock();
  }
  syncHud(true);
  announce(nextMuted ? "Audio muted." : "Audio enabled.");
}

function openAboutModal(): void {
  sim.app.input.clearHeldDevices();
  if (!aboutModal.open) {
    aboutModal.showModal();
  }
}

btnEnter.addEventListener("click", enterField);

btnRestart.addEventListener("click", () => {
  void sim.app.audio.unlock();
  sim.restart();
  syncHud(true);
  if (holdLoop) renderOnce();
  announce("Restarted combat.");
});

btnSplit.addEventListener("click", toggleSplit);

for (const btn of weatherButtons) {
  btn.addEventListener("click", () => {
    const preset = parseWeather(btn.dataset.weather ?? null);
    if (!preset) return;
    sim.setWeatherPreset(preset);
    syncHud(true);
    if (holdLoop) renderOnce();
    announce(`Weather set to ${preset}`);
  });
}

btnCamReset.addEventListener("click", () => {
  sim.resetCamera();
  if (holdLoop) renderOnce();
  announce("Camera reset.");
});

btnMute.addEventListener("click", toggleMute);

perfChip.addEventListener("click", () => {
  const idx = QUALITY_ORDER.indexOf(currentQuality);
  const next = QUALITY_ORDER[(idx + 1) % QUALITY_ORDER.length];
  setQuality(next);
});

btnAbout.addEventListener("click", openAboutModal);

aboutModal.addEventListener("close", () => {
  aboutModal.returnValue = "";
  sim.app.input.clearHeldDevices();
});

// Fallback light-dismiss for browsers without native <dialog closedby="any"> (e.g. Safari)
if (!("closedBy" in HTMLDialogElement.prototype)) {
  const isOutsideDialog = (e: PointerEvent, dlg: HTMLDialogElement): boolean => {
    const r = dlg.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let pressedOutside = false;
  aboutModal.addEventListener("pointerdown", (e) => {
    pressedOutside = isOutsideDialog(e, aboutModal);
  });
  aboutModal.addEventListener("pointerup", (e) => {
    if (pressedOutside && isOutsideDialog(e, aboutModal)) {
      aboutModal.close();
    }
    pressedOutside = false;
  });
}

// ---------------------------------------------------------------------------
// 4. Draggable A/B Split Curtain
// ---------------------------------------------------------------------------
let draggingSplit = false;

function updateSplitFromClientX(clientX: number): void {
  const rect = canvas.getBoundingClientRect();
  const width = rect.width > 0 ? rect.width : Math.max(1, window.innerWidth);
  const x = clamp((clientX - rect.left) / width, 0.08, 0.92);
  sim.setSplitCompare(true, x);
  applySplitDom(true, x);
  if (holdLoop) renderOnce();
}

splitBar.addEventListener("pointerdown", (e) => {
  e.stopPropagation();
  draggingSplit = true;
  splitBar.setPointerCapture(e.pointerId);
  updateSplitFromClientX(e.clientX);
});

splitBar.addEventListener("pointermove", (e) => {
  if (!draggingSplit) return;
  e.stopPropagation();
  updateSplitFromClientX(e.clientX);
});

splitBar.addEventListener("pointerup", () => {
  draggingSplit = false;
});
splitBar.addEventListener("pointercancel", () => {
  draggingSplit = false;
});

splitHandle.addEventListener("keydown", (e) => {
  const snap = sim.getHudSnapshot();
  if (!snap.splitEnabled) return;
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    e.preventDefault();
    const delta = e.key === "ArrowLeft" ? -0.04 : 0.04;
    const x = clamp(snap.splitX + delta, 0.08, 0.92);
    sim.setSplitCompare(true, x);
    applySplitDom(true, x);
    if (holdLoop) renderOnce();
  }
});

// ---------------------------------------------------------------------------
// 5. Free 360-Degree Orbit / Tilt Camera & Pointer Combat
// ---------------------------------------------------------------------------
const activePointers = new Map<number, { x: number; y: number }>();
let primaryPointerId: number | null = null;
let downX = 0;
let downY = 0;
let lastX = 0;
let lastY = 0;
let downButton = 0;
let dragMoved = false;
let prevPinchDist = 0;
let prevPinchMidX = 0;
let prevPinchMidY = 0;

function computePinchMetrics(): { dist: number; midX: number; midY: number } | null {
  if (activePointers.size < 2) return null;
  const iter = activePointers.values();
  const a = iter.next().value;
  const b = iter.next().value;
  if (!a || !b) return null;
  return {
    dist: Math.hypot(b.x - a.x, b.y - a.y),
    midX: (a.x + b.x) * 0.5,
    midY: (a.y + b.y) * 0.5,
  };
}

canvas.addEventListener("contextmenu", (e) => {
  e.preventDefault();
});

canvas.addEventListener("pointerdown", (e) => {
  if (aboutModal.open) return;
  if (sim.getHudSnapshot().started) {
    void sim.app.audio.unlock();
  }
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch {
    // Ignore synthetic pointer events without active capture
  }

  if (activePointers.size === 1) {
    primaryPointerId = e.pointerId;
    downX = lastX = e.clientX;
    downY = lastY = e.clientY;
    downButton = e.button;
    dragMoved = e.altKey || e.button === 1;
    if (dragMoved) canvas.classList.add("orbiting");
  } else if (activePointers.size === 2) {
    dragMoved = true;
    canvas.classList.add("orbiting");
    const m = computePinchMetrics();
    if (m) {
      prevPinchDist = m.dist;
      prevPinchMidX = m.midX;
      prevPinchMidY = m.midY;
    }
  }
});

canvas.addEventListener("pointermove", (e) => {
  if (!activePointers.has(e.pointerId)) return;
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (activePointers.size >= 2) {
    const m = computePinchMetrics();
    if (m) {
      const dx = m.midX - prevPinchMidX;
      const dy = m.midY - prevPinchMidY;
      const dPinch = m.dist - prevPinchDist;
      prevPinchMidX = m.midX;
      prevPinchMidY = m.midY;
      prevPinchDist = m.dist;
      sim.nudgeCameraOrbit(-dx * 0.32, dy * 0.22, -dPinch * 0.05);
      if (holdLoop) renderOnce();
    }
    return;
  }

  if (e.pointerId !== primaryPointerId) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;

  if (!dragMoved && Math.hypot(e.clientX - downX, e.clientY - downY) > 6) {
    dragMoved = true;
    canvas.classList.add("orbiting");
  }
  if (dragMoved) {
    sim.nudgeCameraOrbit(-dx * 0.32, dy * 0.22, 0);
    if (holdLoop) renderOnce();
  }
});

function finishCanvasPointer(e: PointerEvent, triggerClick: boolean): void {
  const wasPrimary = e.pointerId === primaryPointerId;
  activePointers.delete(e.pointerId);
  if (activePointers.size === 0) {
    canvas.classList.remove("orbiting");
  }
  if (wasPrimary) {
    if (triggerClick && !dragMoved && !aboutModal.open) {
      const snap = sim.getHudSnapshot();
      if (snap.started && !snap.gameOver) {
        if (downButton === 0) {
          sim.triggerPointerAction("slash");
        } else if (downButton === 2) {
          sim.triggerPointerAction("dash");
        }
      }
    }
    primaryPointerId = null;
    dragMoved = false;
  }
}

canvas.addEventListener("pointerup", (e) => finishCanvasPointer(e, true));
canvas.addEventListener("pointercancel", (e) => finishCanvasPointer(e, false));

canvas.addEventListener(
  "wheel",
  (e) => {
    if (aboutModal.open) return;
    e.preventDefault();
    sim.nudgeCameraOrbit(0, 0, e.deltaY * 0.015);
    if (holdLoop) renderOnce();
  },
  { passive: false },
);

// ---------------------------------------------------------------------------
// 6. Keyboard Shortcuts & Modal Input Capture Guard
// ---------------------------------------------------------------------------
let orbitLeftHeld = false;
let orbitRightHeld = false;

// Capture-phase guard: prevent gameplay keys from reaching InputManager while About dialog is open
window.addEventListener(
  "keydown",
  (e) => {
    if (!aboutModal.open) return;
    if (e.code !== "Escape" && e.code !== "Tab" && e.code !== "Enter" && e.code !== "Space") {
      e.stopPropagation();
    }
  },
  { capture: true },
);

window.addEventListener("keydown", (e) => {
  if (aboutModal.open) return;
  const targetEl = e.target as HTMLElement | null;
  const tag = targetEl?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  const interactiveFocused =
    targetEl instanceof HTMLButtonElement ||
    targetEl instanceof HTMLAnchorElement ||
    targetEl?.getAttribute("role") === "slider";

  const snap = sim.getHudSnapshot();

  // Title click gate keyboard support (skip when another button/link is focused)
  if (!snap.started) {
    if (!interactiveFocused && (e.code === "Enter" || e.code === "Space")) {
      e.preventDefault();
      enterField();
      return;
    }
  }

  // Defeat screen restart shortcut
  if (snap.gameOver && !interactiveFocused && e.code === "Enter") {
    e.preventDefault();
    void sim.app.audio.unlock();
    sim.restart();
    syncHud(true);
    if (holdLoop) renderOnce();
    return;
  }

  if (e.code === "KeyZ") {
    orbitLeftHeld = true;
    if (holdLoop) {
      sim.nudgeCameraOrbit(-14, 0, 0);
      renderOnce();
    }
    return;
  }
  if (e.code === "KeyC") {
    orbitRightHeld = true;
    if (holdLoop) {
      sim.nudgeCameraOrbit(14, 0, 0);
      renderOnce();
    }
    return;
  }

  if (e.repeat) return;

  if (e.code === "KeyX") {
    toggleSplit();
  } else if (e.code === "KeyM") {
    toggleMute();
  } else if (e.code === "KeyR") {
    sim.resetCamera();
    if (holdLoop) renderOnce();
    announce("Camera reset.");
  } else if (e.code === "KeyT") {
    cycleWeather();
  } else if (e.code === "KeyH") {
    document.body.classList.toggle("nohud");
  }
});

window.addEventListener("keyup", (e) => {
  if (e.code === "KeyZ") orbitLeftHeld = false;
  if (e.code === "KeyC") orbitRightHeld = false;
});

window.addEventListener("blur", () => {
  orbitLeftHeld = false;
  orbitRightHeld = false;
});

// ---------------------------------------------------------------------------
// 7. Mobile Virtual Thumbpad & Combat Action Buttons
// ---------------------------------------------------------------------------
let padPointerId: number | null = null;
const PAD_MAX_RADIUS = 36;

function updateTouchPad(clientX: number, clientY: number): void {
  const rect = touchPad.getBoundingClientRect();
  const cx = rect.left + rect.width * 0.5;
  const cy = rect.top + rect.height * 0.5;
  let dx = clientX - cx;
  let dy = clientY - cy;
  const dist = Math.hypot(dx, dy);
  if (dist > PAD_MAX_RADIUS) {
    dx = (dx / dist) * PAD_MAX_RADIUS;
    dy = (dy / dist) * PAD_MAX_RADIUS;
  }
  touchKnob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
  sim.setTouchMove(dx / PAD_MAX_RADIUS, dy / PAD_MAX_RADIUS);
}

function resetTouchPad(): void {
  padPointerId = null;
  touchKnob.style.transform = "translate(0px, 0px)";
  sim.setTouchMove(0, 0);
}

touchPad.addEventListener("pointerdown", (e) => {
  e.stopPropagation();
  void sim.app.audio.unlock();
  padPointerId = e.pointerId;
  touchPad.setPointerCapture(e.pointerId);
  updateTouchPad(e.clientX, e.clientY);
});

touchPad.addEventListener("pointermove", (e) => {
  if (e.pointerId !== padPointerId) return;
  e.stopPropagation();
  updateTouchPad(e.clientX, e.clientY);
});

touchPad.addEventListener("pointerup", (e) => {
  if (e.pointerId !== padPointerId) return;
  resetTouchPad();
});

touchPad.addEventListener("pointercancel", (e) => {
  if (e.pointerId !== padPointerId) return;
  resetTouchPad();
});

function bindTouchAction(
  btn: HTMLButtonElement,
  kind: "slash" | "dash" | "parry" | "whirl",
): void {
  let lastTriggerMs = 0;
  const fire = (e: Event) => {
    e.stopPropagation();
    const now = performance.now();
    if (now - lastTriggerMs < 60) return;
    lastTriggerMs = now;
    void sim.app.audio.unlock();
    // Cast preserves compatibility whether triggerPointerAction narrows or widens action literals
    (sim.triggerPointerAction as (k: string) => void)(kind);
  };
  btn.addEventListener("pointerdown", fire);
  btn.addEventListener("click", fire);
}

bindTouchAction(btnTouchSlash, "slash");
bindTouchAction(btnTouchDash, "dash");
bindTouchAction(btnTouchParry, "parry");
bindTouchAction(btnTouchWhirl, "whirl");

// ---------------------------------------------------------------------------
// 8. Warmup, Deterministic Hold Mode & Main Animation Loop
// ---------------------------------------------------------------------------
const warmupTicks = holdLoop ? 12 : autoStart ? 4 : 2;
for (let i = 0; i < warmupTicks; i++) {
  sim.step(1 / 60);
}

renderer.render(sim.app.world);
syncHud(true);
document.body.classList.add("ready");

interface FieldDebugApi {
  sim: FieldSimController;
  renderer: AASpriteRenderer;
  getTelemetry: () => EngineTelemetry;
  getHud: () => FieldHudSnapshot;
  setQuality: (q: AAQuality) => void;
  renderOnce: () => void;
}

const win = window as unknown as {
  __FIELD_READY__?: boolean;
  __FIELD_DEBUG__?: FieldDebugApi;
};
win.__FIELD_READY__ = true;
win.__FIELD_DEBUG__ = {
  sim,
  renderer,
  getTelemetry: () => renderer.getStats(),
  getHud: () => sim.getHudSnapshot(),
  setQuality,
  renderOnce,
};

let rafId = 0;
let lastFrameMs = performance.now();

function frame(nowMs: number): void {
  const dt = clamp((nowMs - lastFrameMs) / 1000, 0.001, 0.05);
  lastFrameMs = nowMs;

  if (!aboutModal.open) {
    if (orbitLeftHeld) sim.nudgeCameraOrbit(-95 * dt, 0, 0);
    if (orbitRightHeld) sim.nudgeCameraOrbit(95 * dt, 0, 0);
  }

  sim.step(dt);
  renderer.render(sim.app.world);
  syncHud(false);

  perfAccumSec += dt;
  if (perfAccumSec >= 0.25) {
    perfAccumSec = 0;
    updatePerfChip(false);
  }

  rafId = requestAnimationFrame(frame);
}

if (!holdLoop) {
  rafId = requestAnimationFrame(frame);
}

window.addEventListener("beforeunload", () => {
  if (rafId) cancelAnimationFrame(rafId);
  unbindWorld();
  sim.dispose();
  renderer.dispose();
});
