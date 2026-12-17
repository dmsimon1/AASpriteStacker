/**
 * Hybrid Production Web Audio Engine for @aastack/core/audio.
 * Combines:
 *  - 5 mixer buses (master, sfx, music, ui, voice) + visibility fade + brickwall DynamicsCompressor limiter
 *  - Polyphony voice stealing, per-SFX cooldown, pitch/gain jitter, and 2D/3D spatial panning
 *  - Cached-PCM ZzFX/FM procedural synth, modal foley presets, and ctx.currentTime lookahead sequencer
 *  - Gust-synced stereo procedural weather (AudioWorklet TPT SVF + raindrop pings, Biquad fallback, headless WeatherSynth)
 *  - Decoded .ogg/.mp3/.wav AudioBuffer playback + streaming <audio> BGM with equal-power crossfades
 *  - Automatic iOS Safari gesture unlock, "interrupted" state recovery, and visibilitychange gain ramps
 *  - Pure zero-DOM headless spy mode + deterministic offline stereo WAV export for Node tests & QA gates
 */

import {
  createStrideTracker,
  mixAudioLogToWav,
  SYNTH_PRESETS,
  synthesizeFoleyPcm,
  synthesizePcm,
  WeatherSynth,
  type AudioLogEventLike,
  type AudioMixWavResult,
  type FoleyRecipe,
  type StrideTracker,
  type SynthParams,
  type SynthSoundParams,
  type WeatherAudioTarget,
  type WeatherSamplePoint,
} from "./audio-dsp.js";
import type { SceneWorld } from "./scene.js";
import type { SceneDocument, Vec3 } from "./types.js";
import { sampleWindGust } from "./wind.js";

export * from "./audio-dsp.js";

export type AudioBusName = "master" | "sfx" | "music" | "ui" | "voice";

export interface PlaySoundOptions {
  bus?: Exclude<AudioBusName, "master">;
  volume?: number;
  pitch?: number;
  pitchJitter?: number;
  gainJitter?: number;
  loop?: boolean;
  cooldownMs?: number;
  priority?: number;
  /** Optional world-space sound origin for stereo panning and distance attenuation. */
  pos?: Vec3;
  refDist?: number;
  maxDist?: number;
  /** Optional Web Audio AudioContext timestamp (seconds) for sample-accurate scheduling. */
  startTime?: number;
}

export interface SoundHandle {
  readonly id: number;
  stop(fadeSec?: number): void;
}

export interface AudioLogEntry {
  kind: "play" | "synth" | "music" | "bus";
  id: string;
  bus: AudioBusName;
  timeMs: number;
  volume: number;
  pan: number;
  /** Optional playback pitch multiplier (default 1). */
  pitch?: number;
  /** Optional timeline timestamp in seconds (simulation time when synced with SceneWorld, else relative seconds). */
  time?: number;
}

export interface SequencerTrack {
  /** Synth/foley preset name or loaded sound ID. */
  sound: string;
  /** Step pattern: 0 or null = rest, >0 = MIDI note or relative pitch multiplier (if <= 12). */
  steps: Array<number | null>;
  bus?: Exclude<AudioBusName, "master">;
  volume?: number;
}

export interface SequencerHandle {
  start(): void;
  stop(): void;
  setBpm(bpm: number): void;
  isPlaying(): boolean;
}

export interface AudioEngineOptions {
  maxVoices?: number;
  sampleRate?: number;
  /** Run purely in headless spy mode without opening a browser AudioContext. */
  headless?: boolean;
  /** Deterministic RNG provider for pitch/gain jitter (defaults to Math.random). */
  rng?: () => number;
}

interface ActiveVoice {
  id: number;
  priority: number;
  startedAt: number;
  stop: (fadeSec?: number) => void;
}

interface WeatherFallbackGraph {
  source: AudioBufferSourceNode;
  bodyFilter: BiquadFilterNode;
  bodyGain: GainNode;
  whistleFilter: BiquadFilterNode;
  whistleGain: GainNode;
  rainFilter: BiquadFilterNode;
  rainGain: GainNode;
}

const WEATHER_WORKLET_NAME = "aastack-weather-processor";

const WEATHER_WORKLET_PROCESSOR_CODE = `
class AastackWeatherProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    const sr = (typeof sampleRate === "number" && sampleRate > 0) ? sampleRate : 48000;
    this.sr = sr;
    this.rng = 1337;
    this.alive = true;
    this.tWind = 0;
    this.tGust = 0;
    this.tRain = 0;
    this.tLevel = 0;
    this.cWind = 0;
    this.cGust = 0;
    this.cRain = 0;
    this.cLevel = 0;
    this.dialAlpha = 1 - Math.exp(-1 / (0.035 * sr));
    this.levelAlpha = 1 - Math.exp(-1 / (0.020 * sr));
    this.patience = Math.round(sr * 4);
    this.sinceTouch = 0;
    this.blockCountdown = 0;

    const mkSvf = () => ({ a1: 0, a2: 0, a3: 0, k: Math.SQRT2, ic1: 0, ic2: 0, low: 0, band: 0, high: 0 });
    this.bodyL = mkSvf();
    this.bodyR = mkSvf();
    this.whistleL = mkSvf();
    this.whistleR = mkSvf();
    this.leavesL = mkSvf();
    this.leavesR = mkSvf();
    this.rainL = mkSvf();
    this.rainR = mkSvf();

    this.dropCount = 12;
    this.dActive = new Uint8Array(12);
    this.dPhase = new Float32Array(12);
    this.dFreq = new Float32Array(12);
    this.dChirp = new Float32Array(12);
    this.dAmp = new Float32Array(12);
    this.dDecay = new Float32Array(12);
    this.dPanL = new Float32Array(12);
    this.dPanR = new Float32Array(12);

    this.tune(0, 0, 0);

    this.port.onmessage = (ev) => {
      const d = ev.data;
      if (!d) return;
      if (d.stop) {
        this.alive = false;
        return;
      }
      if (typeof d.wind === "number") this.tWind = Math.max(0, Math.min(2, d.wind));
      if (typeof d.gust === "number") this.tGust = Math.max(0, Math.min(2, d.gust));
      if (typeof d.rain === "number") this.tRain = Math.max(0, Math.min(1.5, d.rain));
      if (typeof d.level === "number") this.tLevel = Math.max(0, Math.min(2, d.level));
      this.sinceTouch = 0;
    };
  }

  nextU32() {
    let x = this.rng >>> 0;
    if (x === 0) x = 0x6d2b79f5;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rng = x >>> 0;
    return this.rng;
  }

  nextUnit() {
    return this.nextU32() / 4294967296;
  }

  nextSigned() {
    return (this.nextU32() / 2147483648) - 1;
  }

  setSvf(s, cutoff, q) {
    const fc = Math.max(10, Math.min(this.sr * 0.45, cutoff));
    const safeQ = Math.max(0.5, q);
    const g = Math.tan((Math.PI * fc) / this.sr);
    const k = 1 / safeQ;
    s.a1 = 1 / (1 + g * (g + k));
    s.a2 = g * s.a1;
    s.a3 = g * s.a2;
    s.k = k;
  }

  stepSvf(s, x) {
    const v3 = x - s.ic2;
    const v1 = s.a1 * s.ic1 + s.a2 * v3;
    const v2 = s.ic2 + s.a2 * s.ic1 + s.a3 * v3;
    s.ic1 = 2 * v1 - s.ic1;
    s.ic2 = 2 * v2 - s.ic2;
    s.low = v2;
    s.band = v1;
    s.high = x - s.k * v1 - v2;
  }

  tune(w, g, r) {
    const wEff = Math.max(0, Math.min(2, w + g * 0.85));
    this.setSvf(this.bodyL, 90 + wEff * 170, 0.72);
    this.setSvf(this.bodyR, 97 + wEff * 182, 0.72);
    const wDrive = Math.max(0, Math.min(1.5, (g - 0.35) / 0.65));
    const wQ = 7.5 + wDrive * 5.0;
    this.setSvf(this.whistleL, 520 + g * 680 + w * 140, wQ);
    this.setSvf(this.whistleR, 558 + g * 715 + w * 150, wQ + 0.3);
    const fDrive = Math.max(0, Math.min(2.2, w + g));
    this.setSvf(this.leavesL, 1780 + fDrive * 1050, 1.4);
    this.setSvf(this.leavesR, 1940 + fDrive * 1120, 1.45);
    const rCut = Math.max(0, Math.min(1.2, r));
    this.setSvf(this.rainL, 2450 - rCut * 620, 0.707);
    this.setSvf(this.rainR, 2620 - rCut * 670, 0.707);
  }

  spawnDrop(rain) {
    let slot = -1;
    let qIdx = 0;
    let qAmp = this.dAmp[0];
    for (let i = 0; i < this.dropCount; i++) {
      if (this.dActive[i] === 0) { slot = i; break; }
      if (this.dAmp[i] < qAmp) { qAmp = this.dAmp[i]; qIdx = i; }
    }
    if (slot < 0) slot = qIdx;
    const freq = 900 + this.nextUnit() * 2800;
    const tau = 0.009 + this.nextUnit() * 0.024;
    const amp = (0.04 + this.nextUnit() * 0.08) * (0.4 + 0.6 * Math.min(1, rain));
    const pan = this.nextSigned();
    const theta = (pan + 1) * 0.25 * Math.PI;
    this.dActive[slot] = 1;
    this.dPhase[slot] = 0;
    this.dFreq[slot] = freq;
    this.dChirp[slot] = 1 + (0.28 + this.nextUnit() * 0.45) / (tau * this.sr);
    this.dAmp[slot] = amp;
    this.dDecay[slot] = Math.exp(-1 / (tau * this.sr));
    this.dPanL[slot] = Math.cos(theta);
    this.dPanR[slot] = Math.sin(theta);
  }

  process(_inputs, outputs) {
    if (!this.alive) return false;
    const out = outputs[0];
    if (!out || out.length === 0) return true;
    const outL = out[0];
    const outR = out.length > 1 ? out[1] : null;
    const n = outL.length;
    const invSr = 1 / this.sr;
    const twoPi = Math.PI * 2;
    const maxDropFreq = this.sr * 0.4;

    for (let i = 0; i < n; i++) {
      this.sinceTouch++;
      const effLevel = this.sinceTouch > this.patience ? 0 : this.tLevel;
      this.cWind += (this.tWind - this.cWind) * this.dialAlpha;
      this.cGust += (this.tGust - this.cGust) * this.dialAlpha;
      this.cRain += (this.tRain - this.cRain) * this.dialAlpha;
      this.cLevel += (effLevel - this.cLevel) * this.levelAlpha;

      const w = this.cWind;
      const g = this.cGust;
      const r = this.cRain;
      const lv = this.cLevel;

      if (this.blockCountdown <= 0) {
        this.tune(w, g, r);
        this.blockCountdown = 32;
      }
      this.blockCountdown--;

      const common = this.nextSigned();
      const rawL = 0.78 * this.nextSigned() + 0.22 * common;
      const rawR = 0.78 * this.nextSigned() + 0.22 * common;

      this.stepSvf(this.bodyL, rawL);
      this.stepSvf(this.bodyR, rawR);
      this.stepSvf(this.whistleL, rawL);
      this.stepSvf(this.whistleR, rawR);
      this.stepSvf(this.leavesL, rawL);
      this.stepSvf(this.leavesR, rawR);
      this.stepSvf(this.rainL, rawL);
      this.stepSvf(this.rainR, rawR);

      const wEff = Math.max(0, Math.min(2, w + g * 0.85));
      const bodyG = (0.16 * w + 0.26 * g) * (0.65 + 0.35 * Math.min(1.5, wEff));
      const wDrive = Math.max(0, Math.min(1.5, (g - 0.35) / 0.65));
      const wQ = 7.5 + wDrive * 5.0;
      const whistleG = wDrive * wDrive * (0.16 / Math.sqrt(wQ));
      const leavesG = Math.max(0, Math.min(1.8, w * 0.55 + g * 0.95)) * 0.14;
      const rainG = r * 0.28;

      let mL =
        this.bodyL.low * bodyG +
        this.whistleL.band * whistleG +
        this.leavesL.band * leavesG +
        (this.rainL.high * 0.85 + this.rainL.band * 0.25) * rainG;
      let mR =
        this.bodyR.low * bodyG +
        this.whistleR.band * whistleG +
        this.leavesR.band * leavesG +
        (this.rainR.high * 0.85 + this.rainR.band * 0.25) * rainG;

      if (r > 0.02) {
        const pSpawn = Math.min(0.25, (8 + 85 * r * r) * invSr);
        if (this.nextUnit() < pSpawn) this.spawnDrop(r);
      }

      for (let d = 0; d < this.dropCount; d++) {
        if (this.dActive[d] === 0) continue;
        const amp = this.dAmp[d];
        const ph = this.dPhase[d];
        const s = Math.sin(ph) * amp;
        mL += s * this.dPanL[d];
        mR += s * this.dPanR[d];
        let f = this.dFreq[d] * this.dChirp[d];
        if (f > maxDropFreq) f = maxDropFreq;
        this.dFreq[d] = f;
        let np = ph + twoPi * f * invSr;
        if (np >= twoPi) np -= twoPi;
        this.dPhase[d] = np;
        const na = amp * this.dDecay[d];
        if (na < 1e-4) { this.dActive[d] = 0; this.dAmp[d] = 0; }
        else { this.dAmp[d] = na; }
      }

      const sL = 0.98 * Math.tanh((mL * lv) / 0.98);
      const sR = 0.98 * Math.tanh((mR * lv) / 0.98);
      if (outR) {
        outL[i] = sL;
        outR[i] = sR;
      } else {
        outL[i] = (sL + sR) * 0.5;
      }
    }
    return true;
  }
}
registerProcessor("${WEATHER_WORKLET_NAME}", AastackWeatherProcessor);
`;

function nowPerfMs(): number {
  return typeof performance !== "undefined" && typeof performance.now === "function"
    ? performance.now()
    : Date.now();
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private visibilityGain: GainNode | null = null;
  private busNodes: Partial<Record<AudioBusName, GainNode>> = {};
  private busVolumes: Record<AudioBusName, number> = {
    master: 0.9,
    sfx: 0.85,
    music: 0.65,
    ui: 0.8,
    voice: 0.9,
  };
  private busMuted: Record<AudioBusName, boolean> = {
    master: false,
    sfx: false,
    music: false,
    ui: false,
    voice: false,
  };

  private buffers = new Map<string, AudioBuffer>();
  private synthDefs = new Map<string, SynthParams>();
  private synthBufferCache = new Map<string, AudioBuffer>();
  private synthPcmCache = new Map<string, Float32Array>();
  private foleyRecipes = new Map<string, FoleyRecipe>();
  private foleyBufferCache = new Map<string, AudioBuffer>();
  private lastCustomSynthParams: SynthParams | null = null;

  private weatherSynth: WeatherSynth;
  private weatherTarget: WeatherAudioTarget = { wind: 0, gust: 0, rain: 0, level: 0 };
  private weatherLevelExplicit = false;
  private weatherHistory: WeatherSamplePoint[] = [];
  private maxWeatherHistory = 8192;
  private weatherGain: GainNode | null = null;
  private weatherWorkletNode: AudioWorkletNode | null = null;
  private weatherFallback: WeatherFallbackGraph | null = null;
  private weatherNodeState: "idle" | "loading" | "worklet" | "fallback" | "disposed" = "idle";
  private tabHidden = false;

  private activeVoices: ActiveVoice[] = [];
  private cooldowns = new Map<string, number>();
  private maxVoices: number;
  private synthSampleRate: number;
  private headless: boolean;
  private rng: () => number;

  private listenerPos: Vec3 = [0, 0, 0];
  private listenerRight: Vec3 = [1, 0, 0];

  private musicSlots: Array<{ el: HTMLAudioElement; src: MediaElementAudioSourceNode; gain: GainNode }> = [];
  private activeMusicSlot = 0;

  private log: AudioLogEntry[] = [];
  private maxLog = 2048;
  private nextVoiceId = 1;
  private cleanups: Array<() => void> = [];
  private activeSequencers = new Set<SequencerHandle>();
  private disposed = false;

  private hasSimClock = false;
  private simTimeSec = 0;
  private firstWallEventMs: number | null = null;

  constructor(opts: AudioEngineOptions = {}) {
    this.maxVoices = Math.max(4, opts.maxVoices ?? 24);
    this.synthSampleRate = opts.sampleRate ?? 22050;
    this.headless = Boolean(opts.headless) || typeof window === "undefined";
    this.rng = opts.rng ?? Math.random;
    this.weatherSynth = new WeatherSynth(opts.sampleRate ?? 48000);
    this.weatherSynth.setTarget(this.weatherTarget);

    for (const [name, p] of Object.entries(SYNTH_PRESETS)) {
      this.synthDefs.set(name, { ...p });
    }

    if (!this.headless) {
      this.tabHidden = typeof document !== "undefined" && Boolean(document.hidden);
      this.installGestureUnlock();
    }
  }

  private currentTimelineSec(): number {
    if (this.hasSimClock) return Math.max(0, this.simTimeSec);
    const now = Date.now();
    if (this.firstWallEventMs === null) this.firstWallEventMs = now;
    return Math.max(0, (now - this.firstWallEventMs) / 1000);
  }

  private installGestureUnlock(): void {
    const unlock = () => {
      void this.unlock();
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
    window.addEventListener("touchstart", unlock, { passive: true });

    const onVis = () => {
      if (typeof document === "undefined") return;
      const hidden = Boolean(document.hidden);
      this.tabHidden = hidden;
      if (hidden) {
        this.applyVisibilityFade(0, 0.12);
      } else {
        void this.unlock();
        this.applyVisibilityFade(1, 0.12);
      }
      this.pushWeatherToOutputs();
    };
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVis);
    }

    this.cleanups.push(() => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("touchstart", unlock);
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVis);
      }
    });
  }

  private applyVisibilityFade(targetGain: number, fadeSec: number): void {
    const ctx = this.ctx;
    const vg = this.visibilityGain;
    if (!ctx || !vg) return;
    const now = ctx.currentTime;
    const cur = vg.gain.value;
    vg.gain.cancelScheduledValues(now);
    vg.gain.setValueAtTime(cur, now);
    vg.gain.linearRampToValueAtTime(targetGain, now + Math.max(0.01, fadeSec));
  }

  private ensureContext(): AudioContext | null {
    if (this.headless || this.disposed) return null;
    if (this.ctx) return this.ctx;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -2;
    limiter.knee.value = 4;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.05;
    limiter.connect(ctx.destination);

    const visibilityGain = ctx.createGain();
    visibilityGain.gain.value = this.tabHidden ? 0 : 1;
    visibilityGain.connect(limiter);

    const master = ctx.createGain();
    master.gain.value = this.busMuted.master ? 0 : this.busVolumes.master;
    master.connect(visibilityGain);

    this.ctx = ctx;
    this.limiter = limiter;
    this.visibilityGain = visibilityGain;
    this.busNodes.master = master;

    for (const bus of ["sfx", "music", "ui", "voice"] as const) {
      const g = ctx.createGain();
      g.gain.value = this.busMuted[bus] ? 0 : this.busVolumes[bus];
      g.connect(master);
      this.busNodes[bus] = g;
    }

    // iOS Safari can transition AudioContext into "interrupted" after phone calls or backgrounding
    ctx.onstatechange = () => {
      const st = ctx.state as string;
      if (!this.tabHidden && (st === "interrupted" || st === "suspended")) {
        void ctx.resume().catch(() => {});
      }
    };

    return ctx;
  }

  /** Resume/unlock AudioContext (safe to call from any user gesture or app boot). */
  async unlock(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if ((ctx.state as string) !== "running") {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    const running = ctx.state === "running";
    if (running && this.hasActiveWeatherTarget()) {
      this.ensureWeatherGraph(ctx);
    }
    return running;
  }

  private hasActiveWeatherTarget(): boolean {
    return (
      this.weatherTarget.wind > 1e-4 ||
      this.weatherTarget.gust > 1e-4 ||
      this.weatherTarget.rain > 1e-4
    );
  }

  private ensureWeatherGraph(ctx: AudioContext): void {
    if (this.headless || this.disposed) return;
    if (this.weatherNodeState !== "idle") return;
    const dest = this.busNodes.sfx ?? this.busNodes.master;
    if (!dest) return;

    const weatherGain = ctx.createGain();
    weatherGain.gain.value = 1;
    weatherGain.connect(dest);
    this.weatherGain = weatherGain;

    const canTryWorklet =
      typeof Blob !== "undefined" &&
      typeof URL !== "undefined" &&
      typeof URL.createObjectURL === "function" &&
      typeof AudioWorkletNode !== "undefined" &&
      Boolean(ctx.audioWorklet) &&
      typeof ctx.audioWorklet.addModule === "function";

    if (!canTryWorklet) {
      this.initWeatherFallback(ctx, weatherGain);
      return;
    }

    this.weatherNodeState = "loading";
    let blobUrl = "";
    try {
      const blob = new Blob([WEATHER_WORKLET_PROCESSOR_CODE], {
        type: "application/javascript",
      });
      blobUrl = URL.createObjectURL(blob);
    } catch {
      this.initWeatherFallback(ctx, weatherGain);
      return;
    }

    void ctx.audioWorklet
      .addModule(blobUrl)
      .then(() => {
        if (blobUrl) URL.revokeObjectURL(blobUrl);
        if (this.disposed || this.ctx !== ctx || this.weatherNodeState !== "loading") return;
        try {
          const node = new AudioWorkletNode(ctx, WEATHER_WORKLET_NAME, {
            numberOfInputs: 0,
            numberOfOutputs: 1,
            outputChannelCount: [2],
          });
          node.connect(weatherGain);
          this.weatherWorkletNode = node;
          this.weatherNodeState = "worklet";
          this.pushWeatherToOutputs();
        } catch {
          this.initWeatherFallback(ctx, weatherGain);
        }
      })
      .catch(() => {
        if (blobUrl) URL.revokeObjectURL(blobUrl);
        if (this.disposed || this.ctx !== ctx || this.weatherNodeState !== "loading") return;
        this.initWeatherFallback(ctx, weatherGain);
      });
  }

  private initWeatherFallback(ctx: AudioContext, dest: GainNode): void {
    if (this.disposed || this.ctx !== ctx) return;
    try {
      const frames = Math.max(4096, Math.round(ctx.sampleRate * 2));
      const noiseBuf = ctx.createBuffer(2, frames, ctx.sampleRate);
      let state = 0x51a7c3d1;
      for (let ch = 0; ch < 2; ch++) {
        const data = noiseBuf.getChannelData(ch);
        for (let i = 0; i < frames; i++) {
          state ^= state << 13;
          state ^= state >>> 17;
          state ^= state << 5;
          data[i] = ((state >>> 0) / 2147483648) - 1;
        }
      }

      const source = ctx.createBufferSource();
      source.buffer = noiseBuf;
      source.loop = true;

      const bodyFilter = ctx.createBiquadFilter();
      bodyFilter.type = "lowpass";
      bodyFilter.frequency.value = 180;
      bodyFilter.Q.value = 0.72;
      const bodyGain = ctx.createGain();
      bodyGain.gain.value = 0;

      const whistleFilter = ctx.createBiquadFilter();
      whistleFilter.type = "bandpass";
      whistleFilter.frequency.value = 800;
      whistleFilter.Q.value = 8;
      const whistleGain = ctx.createGain();
      whistleGain.gain.value = 0;

      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = "highpass";
      rainFilter.frequency.value = 2200;
      rainFilter.Q.value = 0.707;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0;

      source.connect(bodyFilter);
      bodyFilter.connect(bodyGain);
      bodyGain.connect(dest);

      source.connect(whistleFilter);
      whistleFilter.connect(whistleGain);
      whistleGain.connect(dest);

      source.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(dest);

      source.start();

      this.weatherFallback = {
        source,
        bodyFilter,
        bodyGain,
        whistleFilter,
        whistleGain,
        rainFilter,
        rainGain,
      };
      this.weatherNodeState = "fallback";
      this.pushWeatherToOutputs();
    } catch {
      this.weatherNodeState = "idle";
    }
  }

  private pushWeatherToOutputs(): void {
    const effLevel = this.tabHidden ? 0 : (this.weatherTarget.level ?? 0);
    const payload = {
      wind: this.weatherTarget.wind,
      gust: this.weatherTarget.gust,
      rain: this.weatherTarget.rain,
      level: effLevel,
    };
    this.weatherSynth.setTarget(payload);

    if (this.weatherWorkletNode) {
      try {
        this.weatherWorkletNode.port.postMessage(payload);
      } catch {
        // Ignore closed message port during teardown
      }
    } else if (this.weatherFallback && this.ctx) {
      const now = this.ctx.currentTime;
      const fb = this.weatherFallback;
      const w = payload.wind;
      const g = payload.gust;
      const r = payload.rain;
      const lv = payload.level;

      const wEff = Math.max(0, Math.min(2, w + g * 0.85));
      const bodyVol = (0.14 * w + 0.22 * g) * lv;
      const wDrive = Math.max(0, Math.min(1.5, (g - 0.35) / 0.65));
      const whistleVol = wDrive * wDrive * 0.08 * lv;
      const rainVol = r * 0.22 * lv;

      fb.bodyFilter.frequency.setTargetAtTime(90 + wEff * 170, now, 0.04);
      fb.bodyGain.gain.setTargetAtTime(bodyVol, now, 0.04);
      fb.whistleFilter.frequency.setTargetAtTime(520 + g * 680 + w * 140, now, 0.04);
      fb.whistleGain.gain.setTargetAtTime(whistleVol, now, 0.04);
      fb.rainFilter.frequency.setTargetAtTime(Math.max(900, 2450 - r * 620), now, 0.04);
      fb.rainGain.gain.setTargetAtTime(rainVol, now, 0.04);
    }
  }

  /** Update procedural weather target (drives headless WeatherSynth, AudioWorklet/Biquad bed, and WAV history). */
  setWeather(target: Partial<WeatherAudioTarget>): void {
    const wind = target.wind !== undefined
      ? Math.max(0, Math.min(2, Number.isFinite(target.wind) ? target.wind : 0))
      : this.weatherTarget.wind;
    const gust = target.gust !== undefined
      ? Math.max(0, Math.min(2, Number.isFinite(target.gust) ? target.gust : 0))
      : this.weatherTarget.gust;
    const rain = target.rain !== undefined
      ? Math.max(0, Math.min(1.5, Number.isFinite(target.rain) ? target.rain : 0))
      : this.weatherTarget.rain;

    let level = this.weatherTarget.level ?? 0;
    if (target.level !== undefined) {
      level = Math.max(0, Math.min(2, Number.isFinite(target.level) ? target.level : 0));
      this.weatherLevelExplicit = true;
    } else if (!this.weatherLevelExplicit && level === 0 && (wind > 1e-4 || gust > 1e-4 || rain > 1e-4)) {
      level = 1;
    }

    this.weatherTarget = { wind, gust, rain, level };

    if (!this.headless && this.ctx && this.hasActiveWeatherTarget()) {
      this.ensureWeatherGraph(this.ctx);
    }
    this.pushWeatherToOutputs();

    const t = this.currentTimelineSec();
    const point: WeatherSamplePoint = { time: t, wind, gust, rain, level };
    const last = this.weatherHistory[this.weatherHistory.length - 1];
    if (last && Math.abs(last.time - t) < 1e-6) {
      this.weatherHistory[this.weatherHistory.length - 1] = point;
    } else {
      this.weatherHistory.push(point);
      if (this.weatherHistory.length > this.maxWeatherHistory) {
        this.weatherHistory.shift();
      }
    }
  }

  /**
   * Synchronize live procedural weather audio directly from a `SceneWorld` (or `SceneDocument`)
   * using the 1:1 CPU/GPU `sampleWindGust()` evaluation at `listenerPos ?? camera.target`.
   */
  syncWeatherFromWorld(
    world: SceneWorld | SceneDocument,
    listenerPos?: Vec3,
    level?: number,
  ): void {
    const doc: SceneDocument = "doc" in world ? world.doc : world;
    const pos: Vec3 = listenerPos ?? doc.camera.target;
    const windState = doc.wind;
    const weatherState = doc.weather;

    const windStrength = windState ? Math.max(0, windState.strength) : 0;
    const sampledGust =
      windState && windStrength > 1e-4
        ? sampleWindGust(pos[0], pos[2], doc.time, windState)
        : 0;

    const wind = Math.min(1.5, windStrength * 0.75);
    const gust = Math.min(1.5, sampledGust);
    const rain = weatherState ? Math.max(0, Math.min(1, weatherState.rain)) : 0;
    const resolvedLevel =
      level !== undefined
        ? Math.max(0, Math.min(2, level))
        : wind > 1e-4 || gust > 1e-4 || rain > 1e-4
          ? 1
          : 0;

    this.simTimeSec = doc.time;
    this.hasSimClock = true;
    this.setWeather({ wind, gust, rain, level: resolvedLevel });
  }

  getWeatherTarget(): Readonly<WeatherAudioTarget> {
    return this.weatherTarget;
  }

  getWeatherHistory(): readonly WeatherSamplePoint[] {
    return this.weatherHistory;
  }

  /** Pull deterministic stereo weather PCM directly from the engine's internal `WeatherSynth`. */
  stepWeatherStereo(outL: Float32Array, outR: Float32Array, frames?: number): void {
    this.weatherSynth.stepStereo(outL, outR, frames);
  }

  setBusVolume(bus: AudioBusName, volume: number): void {
    const v = Math.max(0, Math.min(1.5, volume));
    this.busVolumes[bus] = v;
    const node = this.busNodes[bus];
    if (node && this.ctx) {
      node.gain.setTargetAtTime(this.busMuted[bus] ? 0 : v, this.ctx.currentTime, 0.015);
    }
    this.pushLog({ kind: "bus", id: bus, bus, timeMs: Date.now(), volume: v, pan: 0 });
  }

  getBusVolume(bus: AudioBusName): number {
    return this.busVolumes[bus];
  }

  muteBus(bus: AudioBusName, muted: boolean): void {
    this.busMuted[bus] = muted;
    const node = this.busNodes[bus];
    if (node && this.ctx) {
      node.gain.setTargetAtTime(muted ? 0 : this.busVolumes[bus], this.ctx.currentTime, 0.01);
    }
  }

  isBusMuted(bus: AudioBusName): boolean {
    return this.busMuted[bus];
  }

  /** Update 3D spatial listener position & forward vector for stereo panning & distance rolloff. */
  setListener(pos: Vec3, forward: Vec3 = [0, 0, -1], up: Vec3 = [0, 1, 0]): void {
    this.listenerPos = [pos[0], pos[1], pos[2]];
    const rx = forward[1] * up[2] - forward[2] * up[1];
    const ry = forward[2] * up[0] - forward[0] * up[2];
    const rz = forward[0] * up[1] - forward[1] * up[0];
    const len = Math.hypot(rx, ry, rz);
    this.listenerRight = len > 1e-5 ? [rx / len, ry / len, rz / len] : [1, 0, 0];
  }

  private computeSpatial(opts: PlaySoundOptions): { gainMul: number; pan: number } {
    if (!opts.pos) return { gainMul: 1, pan: 0 };
    const dx = opts.pos[0] - this.listenerPos[0];
    const dy = opts.pos[1] - this.listenerPos[1];
    const dz = opts.pos[2] - this.listenerPos[2];
    const dist = Math.hypot(dx, dy, dz);
    const maxDist = Math.max(1, opts.maxDist ?? 80);
    const refDist = Math.max(0.5, opts.refDist ?? 8);
    if (dist >= maxDist) return { gainMul: 0, pan: 0 };
    const atten =
      dist <= refDist
        ? 1
        : Math.max(0, 1 - (dist - refDist) / Math.max(1e-4, maxDist - refDist));
    const gainMul = atten * atten;
    const dotR = dx * this.listenerRight[0] + dy * this.listenerRight[1] + dz * this.listenerRight[2];
    const pan = dist > 1e-4 ? Math.max(-1, Math.min(1, dotR / dist)) : 0;
    return { gainMul, pan };
  }

  /** Register a named procedural synth preset. */
  defineSynth(name: string, params: SynthParams): void {
    this.synthDefs.set(name, { ...params });
    this.synthBufferCache.delete(name);
    this.synthPcmCache.delete(name);
  }

  /**
   * Register a procedural modal/noise foley preset (`air`, `steel`, `thump`, `custom`).
   * Lazily bakes an AudioBuffer at `ctx.sampleRate` in browsers; plays and logs seamlessly in headless Node.
   */
  defineFoley(name: string, recipe: FoleyRecipe): void {
    this.foleyRecipes.set(name, {
      ...recipe,
      partials: recipe.partials ? [...recipe.partials] : undefined,
    });
    this.foleyBufferCache.delete(name);
  }

  /** Load and decode an `.ogg`/`.mp3`/`.wav` sound into a cached Web Audio AudioBuffer. */
  async loadSound(id: string, urlOrBuffer: string | ArrayBuffer): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    let raw: ArrayBuffer;
    if (typeof urlOrBuffer === "string") {
      const res = await fetch(urlOrBuffer);
      if (!res.ok) throw new Error(`Failed to fetch audio "${id}" (HTTP ${res.status}).`);
      raw = await res.arrayBuffer();
    } else {
      raw = urlOrBuffer.slice(0);
    }
    const decoded = await ctx.decodeAudioData(raw);
    this.buffers.set(id, decoded);
    return true;
  }

  private getOrBakeSynthBuffer(ctx: AudioContext, key: string, params: SynthParams): AudioBuffer {
    const cached = this.synthBufferCache.get(key);
    if (cached) return cached;
    let pcm = this.synthPcmCache.get(key);
    if (!pcm) {
      pcm = synthesizePcm(params, this.synthSampleRate);
      this.synthPcmCache.set(key, pcm);
    }
    const ab = ctx.createBuffer(1, pcm.length, this.synthSampleRate);
    ab.copyToChannel(pcm as Float32Array<ArrayBuffer>, 0);
    this.synthBufferCache.set(key, ab);
    return ab;
  }

  private getOrBakeFoleyBuffer(ctx: AudioContext, key: string, recipe: FoleyRecipe): AudioBuffer {
    const cached = this.foleyBufferCache.get(key);
    if (cached && cached.sampleRate === ctx.sampleRate) return cached;
    const pcm = synthesizeFoleyPcm(recipe, ctx.sampleRate);
    const ab = ctx.createBuffer(1, pcm.length, ctx.sampleRate);
    ab.copyToChannel(pcm as Float32Array<ArrayBuffer>, 0);
    this.foleyBufferCache.set(key, ab);
    return ab;
  }

  private checkCooldown(key: string, cooldownMs?: number): boolean {
    if (!cooldownMs || cooldownMs <= 0) return true;
    const now = nowPerfMs();
    const last = this.cooldowns.get(key);
    if (last !== undefined && now - last < cooldownMs) return false;
    this.cooldowns.set(key, now);
    return true;
  }

  private enforcePolyphony(priority: number): void {
    while (this.activeVoices.length >= this.maxVoices) {
      let stealIdx = -1;
      for (let i = 0; i < this.activeVoices.length; i++) {
        const v = this.activeVoices[i];
        if (stealIdx < 0 || v.priority < this.activeVoices[stealIdx].priority) {
          stealIdx = i;
        }
      }
      if (stealIdx < 0 || this.activeVoices[stealIdx].priority > priority) break;
      const [victim] = this.activeVoices.splice(stealIdx, 1);
      victim.stop(0.008);
    }
  }

  private playBufferInternal(
    idLabel: string,
    kind: "play" | "synth",
    buffer: AudioBuffer | null,
    opts: PlaySoundOptions,
  ): SoundHandle {
    const bus = opts.bus ?? "sfx";
    const spatial = this.computeSpatial(opts);
    const jitterG = opts.gainJitter ? 1 + (this.rng() * 2 - 1) * opts.gainJitter : 1;
    const finalVol = Math.max(0, (opts.volume ?? 1) * spatial.gainMul * jitterG);
    const jitterP = opts.pitchJitter ? 1 + (this.rng() * 2 - 1) * opts.pitchJitter : 1;
    const finalPitch = Math.max(0.1, (opts.pitch ?? 1) * jitterP);
    const voiceId = this.nextVoiceId++;

    this.pushLog({
      kind,
      id: idLabel,
      bus,
      timeMs: Date.now(),
      time: Number(this.currentTimelineSec().toFixed(6)),
      volume: Number(finalVol.toFixed(3)),
      pan: Number(spatial.pan.toFixed(3)),
      pitch: Number(finalPitch.toFixed(4)),
    });

    const ctx = this.ctx;
    if (!ctx || !buffer || finalVol <= 0.001) {
      return { id: voiceId, stop() {} };
    }

    const priority = opts.priority ?? 0;
    this.enforcePolyphony(priority);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = Boolean(opts.loop);
    src.playbackRate.value = finalPitch;

    const gain = ctx.createGain();
    gain.gain.value = finalVol;

    const busNode = this.busNodes[bus] ?? this.busNodes.master!;
    if (typeof ctx.createStereoPanner === "function" && Math.abs(spatial.pan) > 0.01) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = spatial.pan;
      src.connect(gain);
      gain.connect(panner);
      panner.connect(busNode);
    } else {
      src.connect(gain);
      gain.connect(busNode);
    }

    let stopped = false;
    const stop = (fadeSec = 0) => {
      if (stopped) return;
      stopped = true;
      const idx = this.activeVoices.findIndex((v) => v.id === voiceId);
      if (idx >= 0) this.activeVoices.splice(idx, 1);
      try {
        if (fadeSec > 0.002 && this.ctx) {
          const now = this.ctx.currentTime;
          gain.gain.cancelScheduledValues(now);
          gain.gain.setValueAtTime(gain.gain.value, now);
          gain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
          src.stop(now + fadeSec + 0.01);
        } else {
          src.stop();
        }
      } catch {
        // Ignore already-stopped source nodes
      }
    };

    const voice: ActiveVoice = { id: voiceId, priority, startedAt: nowPerfMs(), stop };
    this.activeVoices.push(voice);
    src.onended = () => {
      const idx = this.activeVoices.findIndex((v) => v.id === voiceId);
      if (idx >= 0) this.activeVoices.splice(idx, 1);
    };
    if (opts.startTime !== undefined && Number.isFinite(opts.startTime)) {
      src.start(Math.max(ctx.currentTime, opts.startTime));
    } else {
      src.start();
    }
    return { id: voiceId, stop };
  }

  /** Play a loaded decoded sound buffer (`loadSound`), registered foley recipe (`defineFoley`), or synth preset. */
  play(id: string, opts: PlaySoundOptions = {}): SoundHandle {
    if (!this.checkCooldown(`play:${id}`, opts.cooldownMs)) {
      return { id: 0, stop() {} };
    }
    const buf = this.buffers.get(id);
    if (buf) return this.playBufferInternal(id, "play", buf, opts);

    const foley = this.foleyRecipes.get(id);
    if (foley) {
      const ctx = this.ensureContext();
      const foleyBuf = ctx ? this.getOrBakeFoleyBuffer(ctx, id, foley) : null;
      return this.playBufferInternal(id, "play", foleyBuf, opts);
    }

    if (this.synthDefs.has(id)) return this.playSynth(id, opts);
    return this.playBufferInternal(id, "play", null, opts);
  }

  /** Play a cached-PCM procedural ZzFX/FM sound by preset name or inline SynthParams. */
  playSynth(presetOrParams: string | SynthParams, opts: PlaySoundOptions = {}): SoundHandle {
    const key = typeof presetOrParams === "string" ? presetOrParams : JSON.stringify(presetOrParams);
    if (!this.checkCooldown(`synth:${key}`, opts.cooldownMs)) {
      return { id: 0, stop() {} };
    }
    const params = typeof presetOrParams === "string" ? this.synthDefs.get(presetOrParams) : presetOrParams;
    if (!params) return { id: 0, stop() {} };
    if (typeof presetOrParams !== "string") {
      this.lastCustomSynthParams = { ...params };
    }

    const ctx = this.ensureContext();
    const buf = ctx ? this.getOrBakeSynthBuffer(ctx, key, params) : null;
    return this.playBufferInternal(typeof presetOrParams === "string" ? presetOrParams : "custom-synth", "synth", buf, opts);
  }

  /**
   * Stream background music via HTMLAudioElement (avoids 92MB iOS WebAudio decode OOM!)
   * with smooth equal-power crossfade between tracks.
   */
  playMusicStream(url: string, opts: { fadeSec?: number; loop?: boolean; volume?: number } = {}): void {
    const fadeSec = Math.max(0.05, opts.fadeSec ?? 0.8);
    const targetVol = Math.max(0, Math.min(1, opts.volume ?? 1));
    this.pushLog({
      kind: "music",
      id: url,
      bus: "music",
      timeMs: Date.now(),
      time: Number(this.currentTimelineSec().toFixed(6)),
      volume: targetVol,
      pan: 0,
    });

    if (this.headless || typeof Audio === "undefined") return;
    const ctx = this.ensureContext();
    if (!ctx || !this.busNodes.music) return;

    while (this.musicSlots.length < 2) {
      const el = new Audio();
      el.crossOrigin = "anonymous";
      const src = ctx.createMediaElementSource(el);
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(gain);
      gain.connect(this.busNodes.music);
      this.musicSlots.push({ el, src, gain });
    }

    const prevSlot = this.musicSlots[this.activeMusicSlot];
    this.activeMusicSlot = 1 - this.activeMusicSlot;
    const nextSlot = this.musicSlots[this.activeMusicSlot];

    nextSlot.el.src = url;
    nextSlot.el.loop = opts.loop !== false;
    void nextSlot.el.play().catch(() => {});

    const now = ctx.currentTime;
    const steps = 16;
    const fadeIn = new Float32Array(steps);
    const fadeOut = new Float32Array(steps);
    const prevStart = prevSlot.gain.gain.value;
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      fadeIn[i] = Math.sin(t * Math.PI * 0.5) * targetVol;
      fadeOut[i] = Math.cos(t * Math.PI * 0.5) * prevStart;
    }
    nextSlot.gain.gain.cancelScheduledValues(now);
    nextSlot.gain.gain.setValueCurveAtTime(fadeIn, now, fadeSec);
    prevSlot.gain.gain.cancelScheduledValues(now);
    prevSlot.gain.gain.setValueCurveAtTime(fadeOut, now, fadeSec);
    setTimeout(() => {
      if (this.musicSlots[this.activeMusicSlot] !== prevSlot) {
        prevSlot.el.pause();
      }
    }, fadeSec * 1000 + 60);
  }

  stopMusic(fadeSec = 0.4): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const slot of this.musicSlots) {
      slot.gain.gain.cancelScheduledValues(now);
      slot.gain.gain.setValueAtTime(slot.gain.gain.value, now);
      slot.gain.gain.linearRampToValueAtTime(0.0001, now + Math.max(0.02, fadeSec));
      setTimeout(() => slot.el.pause(), fadeSec * 1000 + 40);
    }
  }

  /**
   * Lookahead procedural step sequencer using `ctx.currentTime` scheduling in browsers
   * and drift-compensated `setTimeout` scheduling in headless mode.
   */
  createSequencer(tracks: SequencerTrack[], initialBpm = 128): SequencerHandle {
    let bpm = Math.max(30, initialBpm);
    let playing = false;
    let stepIndex = 0;
    let nextNoteTimeSec = 0;
    let timerId: ReturnType<typeof setTimeout> | null = null;

    const scheduleAheadSec = 0.1;
    const lookaheadMs = 25;

    const triggerStep = (idx: number, startTime?: number) => {
      for (const tr of tracks) {
        if (tr.steps.length === 0) continue;
        const note = tr.steps[idx % tr.steps.length];
        if (!note || note <= 0) continue;
        // Values > 12 are treated as MIDI note numbers relative to A4 (69); smaller values are direct pitch multipliers
        const pitch = note > 12 ? Math.pow(2, (note - 69) / 12) : note;
        this.play(tr.sound, {
          bus: tr.bus ?? "music",
          volume: tr.volume ?? 0.5,
          pitch,
          startTime,
        });
      }
    };

    const clearTimer = () => {
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
    };

    const pollLookahead = () => {
      if (!playing || this.disposed) return;
      const stepSec = 60 / bpm / 4; // 16th-note resolution
      const ctx = this.ctx;
      if (ctx) {
        // Recover cleanly if tab resumed after long pause
        if (nextNoteTimeSec < ctx.currentTime - stepSec * 4) {
          nextNoteTimeSec = ctx.currentTime + 0.005;
        }
        while (nextNoteTimeSec < ctx.currentTime + scheduleAheadSec) {
          triggerStep(stepIndex, nextNoteTimeSec);
          stepIndex++;
          nextNoteTimeSec += stepSec;
        }
        timerId = setTimeout(pollLookahead, lookaheadMs);
      } else {
        const nowSec = nowPerfMs() / 1000;
        let guard = 0;
        while (nextNoteTimeSec <= nowSec + 0.002 && guard < 4) {
          triggerStep(stepIndex);
          stepIndex++;
          nextNoteTimeSec += stepSec;
          guard++;
        }
        if (nextNoteTimeSec < nowSec) nextNoteTimeSec = nowSec + stepSec;
        const delayMs = Math.max(10, Math.round((nextNoteTimeSec - nowSec) * 1000));
        timerId = setTimeout(pollLookahead, delayMs);
      }
    };

    const handle: SequencerHandle = {
      start: () => {
        if (playing || this.disposed) return;
        playing = true;
        stepIndex = 0;
        this.activeSequencers.add(handle);
        const ctx = this.ctx;
        if (ctx) {
          nextNoteTimeSec = ctx.currentTime + 0.005;
          pollLookahead();
        } else {
          const stepSec = 60 / bpm / 4;
          triggerStep(stepIndex);
          stepIndex++;
          nextNoteTimeSec = nowPerfMs() / 1000 + stepSec;
          timerId = setTimeout(pollLookahead, Math.max(10, Math.round(stepSec * 1000)));
        }
      },
      stop: () => {
        playing = false;
        clearTimer();
        this.activeSequencers.delete(handle);
      },
      setBpm: (nextBpm: number) => {
        bpm = Math.max(30, nextBpm);
      },
      isPlaying: () => playing,
    };

    return handle;
  }

  /**
   * Create a horizontal XZ stride distance tracker that pre-charges to `0.6 * strideDist`
   * when idle or starting movement so the first footstep lands briskly.
   */
  createStrideTracker(strideDist: number, onStep: (pos: Vec3) => void): StrideTracker {
    return createStrideTracker(strideDist, onStep);
  }

  /**
   * Deterministically render all recorded audio events plus recorded weather timeline
   * into an offline stereo 16-bit RIFF/WAVE file with peak/RMS metering.
   */
  exportWav(opts?: {
    durationSec?: number;
    sampleRate?: number;
    weatherSamples?: readonly WeatherSamplePoint[];
    seed?: number;
  }): AudioMixWavResult {
    const combinedPresets: Record<string, FoleyRecipe | SynthSoundParams> = {};
    for (const [name, params] of this.synthDefs.entries()) {
      combinedPresets[name] = params;
    }
    if (this.lastCustomSynthParams) {
      combinedPresets["custom-synth"] = this.lastCustomSynthParams;
    }
    for (const [name, recipe] of this.foleyRecipes.entries()) {
      combinedPresets[name] = recipe;
    }

    let baseMs: number | null = null;
    for (const entry of this.log) {
      if (entry.kind === "bus") continue;
      if (entry.time === undefined && baseMs === null) {
        baseMs = entry.timeMs;
      }
    }

    const events: AudioLogEventLike[] = [];
    for (const entry of this.log) {
      if (entry.kind === "bus") continue;
      const t =
        entry.time !== undefined
          ? Math.max(0, entry.time)
          : Math.max(0, (entry.timeMs - (baseMs ?? entry.timeMs)) / 1000);
      events.push({
        time: t,
        sound: entry.id,
        volume: entry.volume,
        pan: entry.pan,
        pitch: entry.pitch ?? 1,
      });
    }

    const weatherSamples =
      opts?.weatherSamples ??
      (this.weatherHistory.length > 0 ? this.weatherHistory : undefined);

    return mixAudioLogToWav(events, combinedPresets, {
      durationSec: opts?.durationSec,
      sampleRate: opts?.sampleRate,
      weatherSamples,
      seed: opts?.seed,
    });
  }

  private pushLog(entry: AudioLogEntry): void {
    this.log.push(entry);
    if (this.log.length > this.maxLog) this.log.shift();
  }

  getActiveVoiceCount(): number {
    return this.activeVoices.length;
  }

  /** Current brickwall limiter gain reduction in dB (<= 0; useful for profiler telemetry). */
  getLimiterReductionDb(): number {
    return this.limiter ? Number(this.limiter.reduction.toFixed(2)) : 0;
  }

  /** Eval/test spy log of triggered sounds, synths, and music tracks (works in Node!). */
  getLog(): readonly AudioLogEntry[] {
    return this.log;
  }

  clearLog(): void {
    this.log.length = 0;
    this.weatherHistory.length = 0;
    this.hasSimClock = false;
    this.simTimeSec = 0;
    this.firstWallEventMs = null;
  }

  dispose(): void {
    this.disposed = true;
    this.weatherNodeState = "disposed";

    for (const seq of [...this.activeSequencers]) seq.stop();
    this.activeSequencers.clear();

    for (const v of [...this.activeVoices]) v.stop();
    this.activeVoices.length = 0;

    for (const s of this.musicSlots) s.el.pause();
    this.musicSlots.length = 0;

    if (this.weatherWorkletNode) {
      try {
        this.weatherWorkletNode.port.postMessage({ stop: true });
        this.weatherWorkletNode.disconnect();
      } catch {
        // Ignore teardown errors
      }
      this.weatherWorkletNode = null;
    }

    if (this.weatherFallback) {
      try {
        this.weatherFallback.source.stop();
        this.weatherFallback.source.disconnect();
        this.weatherFallback.bodyGain.disconnect();
        this.weatherFallback.whistleGain.disconnect();
        this.weatherFallback.rainGain.disconnect();
      } catch {
        // Ignore teardown errors
      }
      this.weatherFallback = null;
    }

    if (this.weatherGain) {
      try {
        this.weatherGain.disconnect();
      } catch {
        // Ignore teardown errors
      }
      this.weatherGain = null;
    }

    for (const fn of this.cleanups) fn();
    this.cleanups.length = 0;

    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.limiter = null;
    this.visibilityGain = null;
    this.busNodes = {};
  }
}

export function createAudioEngine(opts?: AudioEngineOptions): AudioEngine {
  return new AudioEngine(opts);
}
