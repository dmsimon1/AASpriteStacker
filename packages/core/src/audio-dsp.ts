/**
 * Pure ES2022, zero-DOM procedural audio DSP, weather synthesis, modal foley,
 * perceptual gain curves, stride footstep tracking, and offline RIFF/WAVE mixing.
 *
 * Runs bit-deterministically in Node.js, Workers, Deno, Bun, headless QA gates,
 * and browsers with zero DOM, WebAudio, or third-party dependencies.
 */

import type { Vec3 } from "./types.js";

const TWO_PI = Math.PI * 2;
const FLOOR_DB = -120;

const DEFAULT_STEEL_PARTIALS: readonly number[] = [
  1.0, 2.756, 5.404, 8.933, 13.344, 18.64,
];

const DEFAULT_CUSTOM_PARTIALS: readonly number[] = [
  1.0, 2.0, 3.0, 4.5, 6.2,
];

function clampNum(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return v < lo ? lo : v > hi ? hi : v;
}

function xorshift32(state: number): number {
  let x = state >>> 0;
  if (x === 0) x = 0x6d2b79f5;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  return x >>> 0;
}

function hashSeed(tag: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < tag.length; i++) {
    h ^= tag.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h === 0 ? 1337 : h;
}

function softLimitMix(x: number): number {
  if (!Number.isFinite(x)) return 0;
  const ax = Math.abs(x);
  if (ax <= 0.95) return x;
  const over = ax - 0.95;
  const limited = 0.95 + 0.045 * Math.tanh(over / 0.045);
  return x < 0 ? -limited : limited;
}

export interface SynthParams {
  /** Waveform shape ("sine" | "square" | "sawtooth" | "triangle" | "noise"). */
  wave?: "sine" | "square" | "sawtooth" | "triangle" | "noise";
  /** Base frequency in Hz (default 440). */
  freq?: number;
  /** Frequency slide in Hz/sec (default 0). */
  slide?: number;
  /** Frequency acceleration in Hz/sec^2 (default 0). */
  deltaSlide?: number;
  /** Envelope attack in seconds (default 0.005). */
  attack?: number;
  /** Envelope sustain in seconds (default 0.04). */
  sustain?: number;
  /** Envelope release in seconds (default 0.12). */
  release?: number;
  /** Vibrato modulation rate in Hz (default 0). */
  modRate?: number;
  /** Vibrato modulation depth in Hz (default 0). */
  modDepth?: number;
  /** Bit-crush / quantization steps (0 = off, e.g. 6 = crunchy 8-bit). */
  bitCrush?: number;
  /** Peak linear gain (default 0.45). */
  volume?: number;
}

/** Alias matching procedural synth sound preset dictionaries. */
export type SynthSoundParams = SynthParams;

export const SYNTH_PRESETS: Record<string, SynthParams> = {
  jump: { wave: "square", freq: 260, slide: 680, attack: 0.004, sustain: 0.04, release: 0.10, volume: 0.35 },
  laser: { wave: "sawtooth", freq: 880, slide: -1800, attack: 0.002, sustain: 0.03, release: 0.09, volume: 0.32 },
  hit: { wave: "noise", freq: 180, slide: -320, attack: 0.001, sustain: 0.02, release: 0.08, bitCrush: 6, volume: 0.45 },
  explosion: { wave: "noise", freq: 110, slide: -95, attack: 0.003, sustain: 0.09, release: 0.34, bitCrush: 5, volume: 0.55 },
  coin: { wave: "triangle", freq: 720, slide: 420, attack: 0.002, sustain: 0.05, release: 0.14, volume: 0.36 },
  powerup: { wave: "square", freq: 330, slide: 920, modRate: 24, modDepth: 35, attack: 0.005, sustain: 0.12, release: 0.18, volume: 0.35 },
  click: { wave: "sine", freq: 620, slide: -140, attack: 0.001, sustain: 0.012, release: 0.03, volume: 0.28 },
  step: { wave: "noise", freq: 240, slide: -200, attack: 0.001, sustain: 0.01, release: 0.035, bitCrush: 8, volume: 0.18 },
  unstack: { wave: "triangle", freq: 420, slide: -640, modRate: 36, modDepth: 50, attack: 0.002, sustain: 0.04, release: 0.14, volume: 0.40 },
};

/** Generate cached mono Float32 PCM waveform for ZzFX/FM procedural sound effects (pure math, works in Node!). */
export function synthesizePcm(params: SynthParams, sampleRate = 22050): Float32Array {
  const wave = params.wave ?? "square";
  const baseFreq = Math.max(20, params.freq ?? 440);
  const slide = params.slide ?? 0;
  const deltaSlide = params.deltaSlide ?? 0;
  const attack = Math.max(0.001, params.attack ?? 0.005);
  const sustain = Math.max(0, params.sustain ?? 0.04);
  const release = Math.max(0.005, params.release ?? 0.12);
  const modRate = params.modRate ?? 0;
  const modDepth = params.modDepth ?? 0;
  const bitCrush = Math.max(0, params.bitCrush ?? 0);
  const volume = Math.max(0, Math.min(1, params.volume ?? 0.45));

  const totalSec = Math.min(4.0, attack + sustain + release);
  const len = Math.max(16, Math.ceil(totalSec * sampleRate));
  const out = new Float32Array(len);
  const dt = 1 / sampleRate;

  let phase = 0;
  let noiseSeed = 0x1234567;
  let holdNoise = 0;
  let noiseCounter = 0;

  for (let i = 0; i < len; i++) {
    const t = i * dt;
    let env = 1;
    if (t < attack) env = t / attack;
    else if (t > attack + sustain) env = Math.max(0, 1 - (t - attack - sustain) / release);

    const vibrato = modRate > 0 ? Math.sin(t * modRate * TWO_PI) * modDepth : 0;
    const freq = Math.max(20, baseFreq + slide * t + 0.5 * deltaSlide * t * t + vibrato);
    phase += freq * dt;
    const frac = phase - Math.floor(phase);

    let sample = 0;
    if (wave === "sine") {
      sample = Math.sin(frac * TWO_PI);
    } else if (wave === "square") {
      sample = frac < 0.5 ? 1 : -1;
    } else if (wave === "sawtooth") {
      sample = frac * 2 - 1;
    } else if (wave === "triangle") {
      sample = 1 - 4 * Math.abs(frac - 0.5);
    } else {
      const period = Math.max(1, Math.floor(sampleRate / Math.max(40, freq * 8)));
      if (noiseCounter <= 0) {
        noiseSeed = (noiseSeed * 1664525 + 1013904223) >>> 0;
        holdNoise = (noiseSeed / 0xffffffff) * 2 - 1;
        noiseCounter = period;
      }
      noiseCounter--;
      sample = holdNoise;
    }

    if (bitCrush > 0) {
      const levels = Math.pow(2, Math.min(12, bitCrush));
      sample = Math.round(sample * levels) / levels;
    }

    out[i] = sample * env * volume;
  }
  return out;
}

/**
 * Perceptual cubic volume taper for UI sliders and gain controls.
 * Maps `v <= 0` to `0`, clamps `[0, 1]`, gives a natural ~-18 dB midpoint at `0.5`,
 * and reaches exact `ref` at `v = 1`.
 */
export function sliderToGain(v: number, ref = 1): number {
  if (!Number.isFinite(v) || v <= 0) return 0;
  if (!Number.isFinite(ref) || ref <= 0) return 0;
  const x = v >= 1 ? 1 : v;
  return x * x * x * ref;
}

/**
 * Zero-delay feedback Cytomic TPT State-Variable Filter.
 * Unconditionally stable across all cutoffs up to 0.45 * sampleRate and high Q,
 * exposing zero-GC public scratch outputs (`low`, `band`, `high`) and a reusable 3-tuple.
 */
export class TptSvf {
  public low = 0;
  public band = 0;
  public high = 0;

  private readonly sampleRate: number;
  private a1 = 0;
  private a2 = 0;
  private a3 = 0;
  private k = Math.SQRT2;
  private ic1eq = 0;
  private ic2eq = 0;
  private readonly out: [number, number, number] = [0, 0, 0];

  constructor(sampleRate = 48000) {
    this.sampleRate = Math.max(1000, Number.isFinite(sampleRate) ? sampleRate : 48000);
    this.setParams(1000, Math.SQRT1_2);
  }

  setParams(cutoffHz: number, q = Math.SQRT1_2): void {
    const fc = clampNum(cutoffHz, 10, this.sampleRate * 0.45);
    const safeQ = Math.max(0.5, Number.isFinite(q) ? q : Math.SQRT1_2);
    const g = Math.tan((Math.PI * fc) / this.sampleRate);
    const k = 1 / safeQ;
    this.a1 = 1 / (1 + g * (g + k));
    this.a2 = g * this.a1;
    this.a3 = g * this.a2;
    this.k = k;
  }

  step(x: number): void {
    const inp = Number.isFinite(x) ? x : 0;
    const v3 = inp - this.ic2eq;
    const v1 = this.a1 * this.ic1eq + this.a2 * v3;
    const v2 = this.ic2eq + this.a2 * this.ic1eq + this.a3 * v3;
    this.ic1eq = 2 * v1 - this.ic1eq;
    this.ic2eq = 2 * v2 - this.ic2eq;
    this.low = v2;
    this.band = v1;
    this.high = inp - this.k * v1 - v2;
  }

  process(x: number): [number, number, number] {
    this.step(x);
    this.out[0] = this.low;
    this.out[1] = this.band;
    this.out[2] = this.high;
    return this.out;
  }

  reset(): void {
    this.ic1eq = 0;
    this.ic2eq = 0;
    this.low = 0;
    this.band = 0;
    this.high = 0;
    this.out[0] = 0;
    this.out[1] = 0;
    this.out[2] = 0;
  }
}

export interface WeatherAudioTarget {
  wind: number;
  gust: number;
  rain: number;
  level?: number;
}

const RAINDROP_POOL_SIZE = 12;
const WEATHER_CONTROL_BLOCK = 128;

/**
 * Deterministic stereo procedural weather synthesizer driven by wind, gust, and rain dials.
 * Runs 2 decorrelated ears x 4 TPT SVF bands (`body`, `whistle`, `leaves`, `rain`),
 * a 12-voice Poisson raindrop resonant ping pool, per-sample exponential smoothing,
 * a PATIENCE watchdog that fades cleanly if the control feed stalls, and tanh soft-clipping.
 */
export class WeatherSynth {
  /** Frames without `setTarget()` or `touch()` before watchdog fades output to 0 (default 4s). */
  public silenceAfterFrames: number;

  private readonly sampleRate: number;
  private readonly initialSeed: number;
  private rngState: number;

  private readonly bodyL: TptSvf;
  private readonly bodyR: TptSvf;
  private readonly whistleL: TptSvf;
  private readonly whistleR: TptSvf;
  private readonly leavesL: TptSvf;
  private readonly leavesR: TptSvf;
  private readonly rainL: TptSvf;
  private readonly rainR: TptSvf;

  private readonly dropActive = new Uint8Array(RAINDROP_POOL_SIZE);
  private readonly dropPhase = new Float32Array(RAINDROP_POOL_SIZE);
  private readonly dropFreq = new Float32Array(RAINDROP_POOL_SIZE);
  private readonly dropChirp = new Float32Array(RAINDROP_POOL_SIZE);
  private readonly dropAmp = new Float32Array(RAINDROP_POOL_SIZE);
  private readonly dropDecay = new Float32Array(RAINDROP_POOL_SIZE);
  private readonly dropPanL = new Float32Array(RAINDROP_POOL_SIZE);
  private readonly dropPanR = new Float32Array(RAINDROP_POOL_SIZE);
  private activeDropCount = 0;

  private targetWind = 0;
  private targetGust = 0;
  private targetRain = 0;
  private targetLevel = 1;

  private curWind = 0;
  private curGust = 0;
  private curRain = 0;
  private curLevel = 0;

  private readonly dialAlpha: number;
  private readonly levelAlpha: number;
  private framesSinceTouch = 0;
  private blockCountdown = 0;

  constructor(sampleRate = 48000, seed = 1337) {
    this.sampleRate = Math.max(8000, Number.isFinite(sampleRate) ? Math.round(sampleRate) : 48000);
    this.initialSeed = (seed >>> 0) || 1337;
    this.rngState = this.initialSeed;
    this.silenceAfterFrames = Math.round(this.sampleRate * 4);

    this.dialAlpha = 1 - Math.exp(-1 / (0.035 * this.sampleRate));
    this.levelAlpha = 1 - Math.exp(-1 / (0.020 * this.sampleRate));

    this.bodyL = new TptSvf(this.sampleRate);
    this.bodyR = new TptSvf(this.sampleRate);
    this.whistleL = new TptSvf(this.sampleRate);
    this.whistleR = new TptSvf(this.sampleRate);
    this.leavesL = new TptSvf(this.sampleRate);
    this.leavesR = new TptSvf(this.sampleRate);
    this.rainL = new TptSvf(this.sampleRate);
    this.rainR = new TptSvf(this.sampleRate);

    this.updateFilterTunings(0, 0, 0);
  }

  private nextUnit(): number {
    this.rngState = xorshift32(this.rngState);
    return this.rngState / 4294967296;
  }

  private nextSigned(): number {
    this.rngState = xorshift32(this.rngState);
    return (this.rngState / 2147483648) - 1;
  }

  /** Reset PATIENCE watchdog timer (called automatically by `setTarget` and `setLevel`). */
  touch(): void {
    this.framesSinceTouch = 0;
  }

  /** Explicitly update overall weather gain level (e.g. smooth tab-hidden fade to 0). */
  setLevel(level: number): void {
    this.targetLevel = clampNum(level, 0, 2);
    this.framesSinceTouch = 0;
  }

  setTarget(target: Partial<WeatherAudioTarget>): void {
    if (target.wind !== undefined) this.targetWind = clampNum(target.wind, 0, 2);
    if (target.gust !== undefined) this.targetGust = clampNum(target.gust, 0, 2);
    if (target.rain !== undefined) this.targetRain = clampNum(target.rain, 0, 1.5);
    if (target.level !== undefined) this.targetLevel = clampNum(target.level, 0, 2);
    this.framesSinceTouch = 0;
  }

  private updateFilterTunings(wind: number, gust: number, rain: number): void {
    const wEff = clampNum(wind + gust * 0.85, 0, 2);
    this.bodyL.setParams(90 + wEff * 170, 0.72);
    this.bodyR.setParams(97 + wEff * 182, 0.72);

    const whistleDrive = clampNum((gust - 0.35) / 0.65, 0, 1.5);
    const whistleQ = 7.5 + whistleDrive * 5.0;
    this.whistleL.setParams(520 + gust * 680 + wind * 140, whistleQ);
    this.whistleR.setParams(558 + gust * 715 + wind * 150, whistleQ + 0.3);

    const foliageDrive = clampNum(wind + gust, 0, 2.2);
    this.leavesL.setParams(1780 + foliageDrive * 1050, 1.4);
    this.leavesR.setParams(1940 + foliageDrive * 1120, 1.45);

    const rainCut = clampNum(rain, 0, 1.2);
    this.rainL.setParams(2450 - rainCut * 620, 0.707);
    this.rainR.setParams(2620 - rainCut * 670, 0.707);
  }

  private spawnRaindrop(rain: number): void {
    let slot = -1;
    let quietestIdx = 0;
    let quietestAmp = this.dropAmp[0];
    for (let i = 0; i < RAINDROP_POOL_SIZE; i++) {
      if (this.dropActive[i] === 0) {
        slot = i;
        break;
      }
      if (this.dropAmp[i] < quietestAmp) {
        quietestAmp = this.dropAmp[i];
        quietestIdx = i;
      }
    }
    if (slot < 0) slot = quietestIdx;

    const baseFreq = 900 + this.nextUnit() * 2800;
    const tauSec = 0.009 + this.nextUnit() * 0.024;
    const amp = (0.04 + this.nextUnit() * 0.08) * (0.4 + 0.6 * clampNum(rain, 0, 1));
    const pan = this.nextSigned();
    const theta = (pan + 1) * 0.25 * Math.PI;

    if (this.dropActive[slot] === 0) {
      this.activeDropCount++;
    }
    this.dropActive[slot] = 1;
    this.dropPhase[slot] = 0;
    this.dropFreq[slot] = baseFreq;
    this.dropChirp[slot] = 1 + (0.28 + this.nextUnit() * 0.45) / (tauSec * this.sampleRate);
    this.dropAmp[slot] = amp;
    this.dropDecay[slot] = Math.exp(-1 / (tauSec * this.sampleRate));
    this.dropPanL[slot] = Math.cos(theta);
    this.dropPanR[slot] = Math.sin(theta);
  }

  stepStereo(outL: Float32Array, outR: Float32Array, frames?: number): void {
    const n = Math.min(
      frames !== undefined ? Math.max(0, Math.floor(frames)) : Math.min(outL.length, outR.length),
      outL.length,
      outR.length,
    );
    if (n <= 0) return;

    const invSr = 1 / this.sampleRate;
    const maxDropFreq = this.sampleRate * 0.4;
    const dialAlpha = this.dialAlpha;
    const levelAlpha = this.levelAlpha;
    const patience = this.silenceAfterFrames;

    let rng = this.rngState >>> 0;
    for (let i = 0; i < n; i++) {
      this.framesSinceTouch++;
      const stalled = patience > 0 && Number.isFinite(patience) && this.framesSinceTouch > patience;
      const effLevel = stalled ? 0 : this.targetLevel;

      this.curWind += (this.targetWind - this.curWind) * dialAlpha;
      this.curGust += (this.targetGust - this.curGust) * dialAlpha;
      this.curRain += (this.targetRain - this.curRain) * dialAlpha;
      this.curLevel += (effLevel - this.curLevel) * levelAlpha;

      const w = this.curWind;
      const g = this.curGust;
      const r = this.curRain;
      const lv = this.curLevel;

      if (this.blockCountdown <= 0) {
        this.updateFilterTunings(w, g, r);
        this.blockCountdown = WEATHER_CONTROL_BLOCK;
      }
      this.blockCountdown--;

      // Inlined xorshift32 matching nextSigned() bit-for-bit
      rng ^= rng << 13;
      rng ^= rng >>> 17;
      rng ^= rng << 5;
      const commonNoise = (rng >>> 0) * (2 / 0xffffffff) - 1;
      rng ^= rng << 13;
      rng ^= rng >>> 17;
      rng ^= rng << 5;
      const rawL = 0.78 * ((rng >>> 0) * (2 / 0xffffffff) - 1) + 0.22 * commonNoise;
      rng ^= rng << 13;
      rng ^= rng >>> 17;
      rng ^= rng << 5;
      const rawR = 0.78 * ((rng >>> 0) * (2 / 0xffffffff) - 1) + 0.22 * commonNoise;

      this.bodyL.step(rawL);
      this.bodyR.step(rawR);
      this.whistleL.step(rawL);
      this.whistleR.step(rawR);
      this.leavesL.step(rawL);
      this.leavesR.step(rawR);
      this.rainL.step(rawL);
      this.rainR.step(rawR);

      const wEff = w + g * 0.85;
      const wEffClamped = wEff > 1.5 ? 1.5 : wEff < 0 ? 0 : wEff;
      const bodyGain = (0.16 * w + 0.26 * g) * (0.65 + 0.35 * wEffClamped);

      const whistleDriveRaw = (g - 0.35) * (1 / 0.65);
      const whistleDrive = whistleDriveRaw <= 0 ? 0 : whistleDriveRaw > 1.5 ? 1.5 : whistleDriveRaw;
      const whistleGain =
        whistleDrive > 0 ? whistleDrive * whistleDrive * (0.16 / Math.sqrt(7.5 + whistleDrive * 5.0)) : 0;

      const leavesRaw = w * 0.55 + g * 0.95;
      const leavesGain = (leavesRaw <= 0 ? 0 : leavesRaw > 1.8 ? 1.8 : leavesRaw) * 0.14;
      const rainGain = r * 0.28;

      let mixL =
        this.bodyL.low * bodyGain +
        this.whistleL.band * whistleGain +
        this.leavesL.band * leavesGain +
        (this.rainL.high * 0.85 + this.rainL.band * 0.25) * rainGain;

      let mixR =
        this.bodyR.low * bodyGain +
        this.whistleR.band * whistleGain +
        this.leavesR.band * leavesGain +
        (this.rainR.high * 0.85 + this.rainR.band * 0.25) * rainGain;

      if (r > 0.02) {
        const dropRate = 8 + 85 * r * r;
        const pSpawn = Math.min(0.25, dropRate * invSr);
        rng ^= rng << 13;
        rng ^= rng >>> 17;
        rng ^= rng << 5;
        if ((rng >>> 0) * (1 / 0x100000000) < pSpawn) {
          this.rngState = rng >>> 0;
          this.spawnRaindrop(r);
          rng = this.rngState >>> 0;
        }
      }

      if (this.activeDropCount > 0) {
        for (let d = 0; d < RAINDROP_POOL_SIZE; d++) {
          if (this.dropActive[d] === 0) continue;
          const amp = this.dropAmp[d];
          const phase = this.dropPhase[d];
          const s = Math.sin(phase) * amp;
          mixL += s * this.dropPanL[d];
          mixR += s * this.dropPanR[d];

          let freq = this.dropFreq[d] * this.dropChirp[d];
          if (freq > maxDropFreq) freq = maxDropFreq;
          this.dropFreq[d] = freq;

          let nextPhase = phase + TWO_PI * freq * invSr;
          if (nextPhase >= TWO_PI) nextPhase -= TWO_PI;
          this.dropPhase[d] = nextPhase;

          const nextAmp = amp * this.dropDecay[d];
          if (nextAmp < 1e-4) {
            this.dropActive[d] = 0;
            this.dropAmp[d] = 0;
            this.activeDropCount--;
          } else {
            this.dropAmp[d] = nextAmp;
          }
        }
      }

      // Fast Pade [3/2] tanh soft-clipper (exact near 0, monotonic, <= 0.98 ceiling, zero exp() overhead)
      const xl = (mixL * lv) * (1 / 0.98);
      const xr = (mixR * lv) * (1 / 0.98);
      outL[i] =
        xl >= 3 ? 0.98 : xl <= -3 ? -0.98 : 0.98 * ((xl * (27 + xl * xl)) / (27 + 9 * xl * xl));
      outR[i] =
        xr >= 3 ? 0.98 : xr <= -3 ? -0.98 : 0.98 * ((xr * (27 + xr * xr)) / (27 + 9 * xr * xr));
    }
    this.rngState = rng >>> 0;
  }

  reset(): void {
    this.rngState = this.initialSeed;
    this.curWind = 0;
    this.curGust = 0;
    this.curRain = 0;
    this.curLevel = 0;
    this.framesSinceTouch = 0;
    this.blockCountdown = 0;

    this.bodyL.reset();
    this.bodyR.reset();
    this.whistleL.reset();
    this.whistleR.reset();
    this.leavesL.reset();
    this.leavesR.reset();
    this.rainL.reset();
    this.rainR.reset();

    this.dropActive.fill(0);
    this.dropPhase.fill(0);
    this.dropFreq.fill(0);
    this.dropChirp.fill(0);
    this.dropAmp.fill(0);
    this.dropDecay.fill(0);
    this.dropPanL.fill(0);
    this.dropPanR.fill(0);
    this.activeDropCount = 0;

    this.updateFilterTunings(0, 0, 0);
  }
}

export interface FoleyRecipe {
  kind: "air" | "steel" | "thump" | "custom";
  durationSec?: number;
  pitchHz?: number;
  gain?: number;
  seed?: number;
  brightness?: number;
  /** Normalized exponential decay rate over `durationSec` (higher = tighter decay). */
  decay?: number;
  partials?: readonly number[];
}

/**
 * Pure deterministic mono float PCM (`[-1, 1]`) procedural foley synthesizer with
 * 2 ms raised-cosine fade-in and 5 ms raised-cosine fade-out de-click envelope.
 */
export function synthesizeFoleyPcm(recipe: FoleyRecipe, sampleRate = 48000): Float32Array {
  const fs = Math.max(8000, Number.isFinite(sampleRate) ? Math.round(sampleRate) : 48000);
  const kind = recipe.kind;

  const defaultDur =
    kind === "air" ? 0.22 : kind === "steel" ? 0.38 : kind === "thump" ? 0.18 : 0.28;
  const defaultPitch =
    kind === "air" ? 950 : kind === "steel" ? 620 : kind === "thump" ? 110 : 440;
  const defaultDecay =
    kind === "steel" ? 4.5 : kind === "thump" ? 5.5 : 4.0;

  const durationSec = clampNum(recipe.durationSec ?? defaultDur, 0.015, 4.0);
  const pitchHz = clampNum(recipe.pitchHz ?? defaultPitch, 20, fs * 0.42);
  const gain = clampNum(recipe.gain ?? 0.85, 0, 2.0);
  const brightness = clampNum(recipe.brightness ?? 0.65, 0, 1.0);
  const decayRate = Math.max(0.25, Number.isFinite(recipe.decay) ? recipe.decay! : defaultDecay);

  const len = Math.max(32, Math.round(durationSec * fs));
  const out = new Float32Array(len);
  const invSr = 1 / fs;
  const invLen = len > 1 ? 1 / (len - 1) : 1;

  let rng = (recipe.seed !== undefined ? (recipe.seed >>> 0) : hashSeed(`foley:${kind}`)) || 1337;
  const nextSigned = (): number => {
    rng = xorshift32(rng);
    return (rng / 2147483648) - 1;
  };
  const nextUnit = (): number => {
    rng = xorshift32(rng);
    return rng / 4294967296;
  };

  if (kind === "air") {
    const svf = new TptSvf(fs);
    const q = 1.6 + brightness * 2.4;
    const invSqrtQ = 1 / Math.sqrt(q);
    const startHz = pitchHz * (0.55 + brightness * 1.15);
    const peakHz = pitchHz * (1.15 + brightness * 1.35);
    const endHz = pitchHz * 0.28;

    for (let i = 0; i < len; i++) {
      const u = i * invLen;
      if ((i & 7) === 0) {
        const fc =
          u < 0.25
            ? startHz + (peakHz - startHz) * (u / 0.25)
            : peakHz + (endHz - peakHz) * ((u - 0.25) / 0.75);
        svf.setParams(fc, q);
      }
      svf.process(nextSigned());
      const env = Math.pow(Math.sin(Math.PI * u), 1.35) * Math.exp(-0.65 * u);
      const sample = (svf.band * invSqrtQ * 0.88 + svf.low * 0.18) * env;
      out[i] = sample;
    }
  } else if (kind === "steel") {
    const partials =
      recipe.partials && recipe.partials.length > 0 ? recipe.partials : DEFAULT_STEEL_PARTIALS;
    const modeCount = partials.length;
    const freqs = new Float64Array(modeCount);
    const detuneFreqs = new Float64Array(modeCount);
    const phases = new Float64Array(modeCount);
    const detunePhases = new Float64Array(modeCount);
    const amps = new Float64Array(modeCount);

    let ampNorm = 0;
    const nyqSafe = fs * 0.46;
    for (let m = 0; m < modeCount; m++) {
      const f = pitchHz * Math.max(0.1, partials[m]);
      if (f >= nyqSafe) {
        freqs[m] = 0;
        amps[m] = 0;
        continue;
      }
      freqs[m] = f;
      detuneFreqs[m] = Math.min(nyqSafe, f * (1.0032 + m * 0.0007));
      phases[m] = nextUnit() * TWO_PI;
      detunePhases[m] = nextUnit() * TWO_PI;
      const a = Math.pow(0.62 + brightness * 0.30, m);
      amps[m] = a;
      ampNorm += a;
    }
    const normScale = ampNorm > 1e-6 ? 0.82 / ampNorm : 0;

    const clickSvf = new TptSvf(fs);
    clickSvf.setParams(clampNum(pitchHz * 3.8, 1200, fs * 0.42), 1.5);
    const clickGain = 0.45 + 0.55 * brightness;

    for (let i = 0; i < len; i++) {
      const t = i * invSr;
      const u = i * invLen;
      let modalSum = 0;

      for (let m = 0; m < modeCount; m++) {
        const f = freqs[m];
        if (f <= 0) continue;
        const env = Math.exp(-decayRate * (1 + m * 0.52) * u);
        const s1 = Math.sin(phases[m]);
        const s2 = m < 3 ? Math.sin(detunePhases[m]) * 0.45 : 0;
        modalSum += (s1 + s2) * amps[m] * env;
        phases[m] += TWO_PI * f * invSr;
        if (m < 3) detunePhases[m] += TWO_PI * detuneFreqs[m] * invSr;
      }

      clickSvf.process(nextSigned());
      const clickEnv = Math.exp(-t / 0.0035);
      const click = (clickSvf.band * 0.65 + clickSvf.high * 0.35) * clickEnv * clickGain;

      out[i] = modalSum * normScale + click;
    }
  } else if (kind === "thump") {
    const noiseSvf = new TptSvf(fs);
    noiseSvf.setParams(clampNum(pitchHz * (2.4 + brightness * 5.0), 160, fs * 0.4), 0.9);
    const burstTau = Math.max(0.008, durationSec * 0.18);
    const noiseMix = 0.35 + brightness * 0.35;
    let phase = 0;

    for (let i = 0; i < len; i++) {
      const t = i * invSr;
      const u = i * invLen;
      const instFreq = pitchHz * (0.45 + 1.75 * Math.exp(-8.0 * u));
      phase += TWO_PI * instFreq * invSr;
      const body = Math.sin(phase) * Math.exp(-decayRate * u);

      noiseSvf.process(nextSigned());
      const burst = noiseSvf.low * Math.exp(-t / burstTau);

      out[i] = body * 0.78 + burst * noiseMix;
    }
  } else {
    // "custom": partial bank + brightness-controlled filtered noise burst
    const partials =
      recipe.partials && recipe.partials.length > 0 ? recipe.partials : DEFAULT_CUSTOM_PARTIALS;
    const modeCount = partials.length;
    const freqs = new Float64Array(modeCount);
    const phases = new Float64Array(modeCount);
    const amps = new Float64Array(modeCount);
    const nyqSafe = fs * 0.46;
    let ampNorm = 0;

    for (let m = 0; m < modeCount; m++) {
      const f = pitchHz * Math.max(0.1, partials[m]);
      if (f >= nyqSafe) continue;
      freqs[m] = f;
      phases[m] = nextUnit() * TWO_PI;
      const a = Math.pow(0.55 + brightness * 0.38, m);
      amps[m] = a;
      ampNorm += a;
    }
    const normScale = ampNorm > 1e-6 ? 0.8 / ampNorm : 0;

    const noiseSvf = new TptSvf(fs);
    noiseSvf.setParams(clampNum(pitchHz * (1.2 + brightness * 3.2), 200, fs * 0.42), 1.35);
    const burstTau = Math.max(0.01, durationSec * 0.2);

    for (let i = 0; i < len; i++) {
      const t = i * invSr;
      const u = i * invLen;
      let sum = 0;
      for (let m = 0; m < modeCount; m++) {
        const f = freqs[m];
        if (f <= 0) continue;
        const env = Math.exp(-decayRate * (1 + m * 0.35) * u);
        sum += Math.sin(phases[m]) * amps[m] * env;
        phases[m] += TWO_PI * f * invSr;
      }
      noiseSvf.process(nextSigned());
      const noise = noiseSvf.band * Math.exp(-t / burstTau) * brightness * 0.35;
      out[i] = sum * normScale + noise;
    }
  }

  // Apply gain, soft-clip into [-0.98, 0.98], and 2 ms fade-in / 5 ms fade-out de-click ramps
  const fadeIn = Math.min(Math.floor(len * 0.25), Math.max(1, Math.round(fs * 0.002)));
  const fadeOut = Math.min(Math.floor(len * 0.4), Math.max(1, Math.round(fs * 0.005)));

  for (let i = 0; i < len; i++) {
    let s = 0.98 * Math.tanh((out[i] * gain) / 0.98);
    if (i < fadeIn) {
      const w = 0.5 - 0.5 * Math.cos((Math.PI * i) / fadeIn);
      s *= w;
    }
    const rem = len - 1 - i;
    if (rem < fadeOut) {
      const w = 0.5 - 0.5 * Math.cos((Math.PI * rem) / fadeOut);
      s *= w;
    }
    out[i] = s === 0 ? 0 : s;
  }

  return out;
}

/**
 * Encode interleaved stereo float PCM (`[L0, R0, L1, R1, ...]`) into a spec-compliant
 * 44-byte RIFF/WAVE PCM16 stereo byte buffer.
 */
export function encodeWav16Stereo(interleaved: Float32Array, sampleRate: number): Uint8Array {
  const sr = Math.max(1, Number.isFinite(sampleRate) ? Math.round(sampleRate) : 48000);
  const totalSamples = interleaved.length - (interleaved.length & 1);
  const dataBytes = totalSamples * 2;
  const out = new Uint8Array(44 + dataBytes);
  const view = new DataView(out.buffer, out.byteOffset, out.byteLength);

  // "RIFF"
  out[0] = 0x52;
  out[1] = 0x49;
  out[2] = 0x46;
  out[3] = 0x46;
  view.setUint32(4, 36 + dataBytes, true);
  // "WAVE"
  out[8] = 0x57;
  out[9] = 0x41;
  out[10] = 0x56;
  out[11] = 0x45;
  // "fmt "
  out[12] = 0x66;
  out[13] = 0x6d;
  out[14] = 0x74;
  out[15] = 0x20;
  view.setUint32(16, 16, true); // PCM subchunk size
  view.setUint16(20, 1, true); // PCM = 1
  view.setUint16(22, 2, true); // Stereo = 2 channels
  view.setUint32(24, sr, true); // Sample rate
  view.setUint32(28, sr * 4, true); // Byte rate = sr * channels * bytesPerSample
  view.setUint16(32, 4, true); // Block align = channels * bytesPerSample
  view.setUint16(34, 16, true); // Bits per sample
  // "data"
  out[36] = 0x64;
  out[37] = 0x61;
  out[38] = 0x74;
  out[39] = 0x61;
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < totalSamples; i++) {
    const raw = interleaved[i];
    const c = Number.isFinite(raw) ? (raw < -1 ? -1 : raw > 1 ? 1 : raw) : 0;
    const scaled = c < 0 ? Math.round(c * 32768) : Math.round(c * 32767);
    const clamped = scaled < -32768 ? -32768 : scaled > 32767 ? 32767 : scaled;
    view.setInt16(offset, clamped, true);
    offset += 2;
  }

  return out;
}

export interface WeatherSamplePoint {
  time: number;
  wind: number;
  gust: number;
  rain: number;
  level?: number;
}

export interface AudioMixWavResult {
  wav: Uint8Array;
  peakDb: number;
  rmsDb: number;
  clippedSamples: number;
  activeEvents: number;
  durationSec: number;
  sampleRate: number;
}

export interface AudioLogEventLike {
  time: number;
  sound: string;
  volume?: number;
  pan?: number;
  pitch?: number;
}

/** Accepts either canonical `AudioLogEventLike` entries or `AudioEngine.getLog()` entries. */
export type MixableAudioLogEvent =
  | AudioLogEventLike
  | {
      kind?: string;
      id: string;
      timeMs: number;
      time?: number;
      volume?: number;
      pan?: number;
      pitch?: number;
    };

function isFoleyRecipe(preset: FoleyRecipe | SynthSoundParams): preset is FoleyRecipe {
  return typeof (preset as FoleyRecipe).kind === "string";
}

function sampleWeatherTimeline(
  samples: readonly WeatherSamplePoint[],
  t: number,
  out: WeatherAudioTarget,
): void {
  const count = samples.length;
  if (count === 0) {
    out.wind = 0;
    out.gust = 0;
    out.rain = 0;
    out.level = 0;
    return;
  }
  if (count === 1 || t <= samples[0].time) {
    const s = samples[0];
    out.wind = s.wind;
    out.gust = s.gust;
    out.rain = s.rain;
    out.level = s.level ?? 1;
    return;
  }
  const last = samples[count - 1];
  if (t >= last.time) {
    out.wind = last.wind;
    out.gust = last.gust;
    out.rain = last.rain;
    out.level = last.level ?? 1;
    return;
  }

  let lo = 0;
  let hi = count - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >>> 1;
    if (samples[mid].time <= t) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  const span = b.time - a.time;
  const f = span > 1e-6 ? clampNum((t - a.time) / span, 0, 1) : 0;
  out.wind = a.wind + (b.wind - a.wind) * f;
  out.gust = a.gust + (b.gust - a.gust) * f;
  out.rain = a.rain + (b.rain - a.rain) * f;
  const lvA = a.level ?? 1;
  const lvB = b.level ?? 1;
  out.level = lvA + (lvB - lvA) * f;
}

/**
 * Deterministic offline stereo mixer that combines an optional weather timeline
 * (`WeatherSynth`) with logged foley & ZzFX/FM synth events, equal-power panning,
 * pitch resampling, soft limiting, metering, and RIFF/WAVE PCM16 encoding.
 */
export function mixAudioLogToWav(
  log: readonly MixableAudioLogEvent[],
  presetMap: Record<string, FoleyRecipe | SynthSoundParams>,
  opts?: {
    durationSec?: number;
    sampleRate?: number;
    weatherSamples?: readonly WeatherSamplePoint[];
    seed?: number;
  },
): AudioMixWavResult {
  const sampleRate = Math.max(8000, Number.isFinite(opts?.sampleRate) ? Math.round(opts!.sampleRate!) : 48000);

  // Normalize incoming log entries (supporting both AudioLogEventLike and AudioLogEntry)
  let baseTimeMs: number | null = null;
  for (let i = 0; i < log.length; i++) {
    const ev = log[i];
    if ("kind" in ev && ev.kind === "bus") continue;
    if (typeof ev.time !== "number" && "timeMs" in ev && Number.isFinite(ev.timeMs)) {
      if (baseTimeMs === null || ev.timeMs < baseTimeMs) baseTimeMs = ev.timeMs;
    }
  }

  const normalized: AudioLogEventLike[] = [];
  for (let i = 0; i < log.length; i++) {
    const ev = log[i];
    if ("kind" in ev && ev.kind === "bus") continue;
    const sound = "sound" in ev ? ev.sound : ev.id;
    if (!sound) continue;
    const time =
      typeof ev.time === "number" && Number.isFinite(ev.time)
        ? Math.max(0, ev.time)
        : "timeMs" in ev && Number.isFinite(ev.timeMs)
          ? Math.max(0, (ev.timeMs - (baseTimeMs ?? ev.timeMs)) / 1000)
          : 0;
    normalized.push({
      time,
      sound,
      volume: ev.volume,
      pan: ev.pan,
      pitch: ev.pitch,
    });
  }

  // Lazily bake mono PCM for referenced presets
  const pcmCache = new Map<string, Float32Array>();
  const getPresetPcm = (name: string): Float32Array | null => {
    const cached = pcmCache.get(name);
    if (cached) return cached;
    const preset = presetMap[name];
    if (!preset) return null;
    const pcm = isFoleyRecipe(preset)
      ? synthesizeFoleyPcm(preset, sampleRate)
      : synthesizePcm(preset, sampleRate);
    pcmCache.set(name, pcm);
    return pcm;
  };

  const sortedWeather =
    opts?.weatherSamples && opts.weatherSamples.length > 0
      ? [...opts.weatherSamples].sort((a, b) => a.time - b.time)
      : null;

  let durationSec = opts?.durationSec;
  if (durationSec === undefined || !Number.isFinite(durationSec)) {
    let maxEnd = 0.5;
    if (sortedWeather && sortedWeather.length > 0) {
      maxEnd = Math.max(maxEnd, sortedWeather[sortedWeather.length - 1].time + 0.1);
    }
    for (let i = 0; i < normalized.length; i++) {
      const ev = normalized[i];
      const pcm = getPresetPcm(ev.sound);
      if (!pcm) continue;
      const pitch = clampNum(ev.pitch ?? 1, 0.1, 8);
      const evEnd = ev.time + pcm.length / (sampleRate * pitch);
      if (evEnd > maxEnd) maxEnd = evEnd;
    }
    durationSec = maxEnd;
  } else {
    durationSec = Math.max(0.01, durationSec);
  }

  const totalFrames = Math.max(1, Math.round(durationSec * sampleRate));
  const mixL = new Float32Array(totalFrames);
  const mixR = new Float32Array(totalFrames);

  if (sortedWeather && sortedWeather.length > 0) {
    const weather = new WeatherSynth(sampleRate, opts?.seed ?? 1337);
    const blockSize = 256;
    const blockL = new Float32Array(blockSize);
    const blockR = new Float32Array(blockSize);
    const target: WeatherAudioTarget = { wind: 0, gust: 0, rain: 0, level: 1 };

    for (let frame = 0; frame < totalFrames; frame += blockSize) {
      const count = Math.min(blockSize, totalFrames - frame);
      const midTime = (frame + count * 0.5) / sampleRate;
      sampleWeatherTimeline(sortedWeather, midTime, target);
      weather.setTarget(target);
      weather.stepStereo(blockL, blockR, count);
      for (let k = 0; k < count; k++) {
        mixL[frame + k] = blockL[k];
        mixR[frame + k] = blockR[k];
      }
    }
  }

  let activeEvents = 0;
  for (let i = 0; i < normalized.length; i++) {
    const ev = normalized[i];
    const pcm = getPresetPcm(ev.sound);
    if (!pcm || pcm.length === 0) continue;

    const vol = Math.max(0, Number.isFinite(ev.volume) ? ev.volume! : 1);
    if (vol <= 1e-6) continue;

    const startFrame = Math.round(ev.time * sampleRate);
    if (startFrame >= totalFrames) continue;

    const pitch = clampNum(ev.pitch ?? 1, 0.1, 8);
    const pan = clampNum(ev.pan ?? 0, -1, 1);
    const theta = (pan + 1) * 0.25 * Math.PI;
    const gainL = Math.cos(theta) * vol;
    const gainR = Math.sin(theta) * vol;

    const outLen = Math.floor((pcm.length - 1) / pitch) + 1;
    const kStart = Math.max(0, -startFrame);
    const kEnd = Math.min(outLen, totalFrames - startFrame);
    if (kEnd <= kStart) continue;

    activeEvents++;

    if (Math.abs(pitch - 1) < 1e-6) {
      for (let k = kStart; k < kEnd; k++) {
        const s = pcm[k];
        const dst = startFrame + k;
        mixL[dst] += s * gainL;
        mixR[dst] += s * gainR;
      }
    } else {
      const lastIdx = pcm.length - 1;
      for (let k = kStart; k < kEnd; k++) {
        const srcPos = k * pitch;
        const idx0 = Math.floor(srcPos);
        if (idx0 > lastIdx) break;
        const frac = srcPos - idx0;
        const s0 = pcm[idx0];
        const s1 = idx0 < lastIdx ? pcm[idx0 + 1] : 0;
        const s = s0 + (s1 - s0) * frac;
        const dst = startFrame + k;
        mixL[dst] += s * gainL;
        mixR[dst] += s * gainR;
      }
    }
  }

  const interleaved = new Float32Array(totalFrames * 2);
  let peak = 0;
  let sumSq = 0;
  let clippedSamples = 0;

  for (let i = 0; i < totalFrames; i++) {
    const yL = softLimitMix(mixL[i]);
    const yR = softLimitMix(mixR[i]);

    const aL = Math.abs(yL);
    const aR = Math.abs(yR);
    if (aL > peak) peak = aL;
    if (aR > peak) peak = aR;
    if (aL >= 0.9999) clippedSamples++;
    if (aR >= 0.9999) clippedSamples++;

    sumSq += yL * yL + yR * yR;
    interleaved[i * 2] = yL;
    interleaved[i * 2 + 1] = yR;
  }

  const rms = Math.sqrt(sumSq / (totalFrames * 2));
  const peakDb = peak > 1e-6 ? 20 * Math.log10(peak) : FLOOR_DB;
  const rmsDb = rms > 1e-6 ? 20 * Math.log10(rms) : FLOOR_DB;
  const wav = encodeWav16Stereo(interleaved, sampleRate);

  return {
    wav,
    peakDb,
    rmsDb,
    clippedSamples,
    activeEvents,
    durationSec: totalFrames / sampleRate,
    sampleRate,
  };
}

export interface StrideTracker {
  update(pos: Vec3, moving: boolean): void;
  reset(): void;
}

/**
 * Horizontal XZ stride distance accumulator for crisp procedural footsteps.
 * Pre-charges to `0.6 * strideDist` when idle or transitioning from idle to moving
 * so the first step lands briskly instead of feeling delayed.
 */
export function createStrideTracker(
  strideDist: number,
  onStep: (pos: Vec3) => void,
): StrideTracker {
  const stride = Math.max(1e-4, Number.isFinite(strideDist) ? strideDist : 1.5);
  const precharge = stride * 0.6;
  let initialized = false;
  let lastX = 0;
  let lastZ = 0;
  let wasMoving = false;
  let acc = precharge;

  return {
    update(pos: Vec3, moving: boolean): void {
      const x = pos[0];
      const z = pos[2];
      if (!initialized) {
        initialized = true;
        lastX = x;
        lastZ = z;
        wasMoving = moving;
        acc = precharge;
        return;
      }

      if (!moving) {
        lastX = x;
        lastZ = z;
        wasMoving = false;
        acc = precharge;
        return;
      }

      if (!wasMoving) {
        acc = precharge;
        wasMoving = true;
      }

      const dist = Math.hypot(x - lastX, z - lastZ);
      lastX = x;
      lastZ = z;

      if (dist <= 0) return;
      acc += dist;

      let steps = 0;
      while (acc >= stride && steps < 4) {
        acc -= stride;
        steps++;
        onStep([pos[0], pos[1], pos[2]]);
      }
      if (acc >= stride) {
        acc = acc % stride;
      }
    },
    reset(): void {
      initialized = false;
      lastX = 0;
      lastZ = 0;
      wasMoving = false;
      acc = precharge;
    },
  };
}
