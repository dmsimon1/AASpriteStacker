/**
 * Hybrid Production Web Audio Engine for @aastack/core/audio.
 * Combines:
 *  - 5 mixer buses (master, sfx, music, ui, voice) + brickwall DynamicsCompressor limiter
 *  - Polyphony voice stealing, per-SFX cooldown, pitch/gain jitter, and 2D/3D spatial panning
 *  - Cached-PCM ZzFX/FM procedural synth + lookahead step sequencer
 *  - Decoded .ogg/.mp3/.wav AudioBuffer playback + streaming <audio> BGM with equal-power crossfades
 *  - Automatic iOS Safari gesture unlock & "interrupted" state recovery
 *  - Pure zero-DOM headless spy mode for Node tests & AASprite-Bench audio assertions
 */

import type { Vec3 } from "./types.js";

export type AudioBusName = "master" | "sfx" | "music" | "ui" | "voice";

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
}

export interface SequencerTrack {
  /** Synth preset name or loaded sound ID. */
  sound: string;
  /** Step pattern: 0 or null = rest, >0 = MIDI note or relative pitch multiplier (if <= 4). */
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
    // Envelope
    let env = 1;
    if (t < attack) env = t / attack;
    else if (t > attack + sustain) env = Math.max(0, 1 - (t - attack - sustain) / release);

    const vibrato = modRate > 0 ? Math.sin(t * modRate * Math.PI * 2) * modDepth : 0;
    const freq = Math.max(20, baseFreq + slide * t + 0.5 * deltaSlide * t * t + vibrato);
    phase += freq * dt;
    const frac = phase - Math.floor(phase);

    let sample = 0;
    if (wave === "sine") {
      sample = Math.sin(frac * Math.PI * 2);
    } else if (wave === "square") {
      sample = frac < 0.5 ? 1 : -1;
    } else if (wave === "sawtooth") {
      sample = frac * 2 - 1;
    } else if (wave === "triangle") {
      sample = 1 - 4 * Math.abs(frac - 0.5);
    } else {
      // Frequency-gated deterministic LFSR noise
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

interface ActiveVoice {
  id: number;
  priority: number;
  startedAt: number;
  stop: (fadeSec?: number) => void;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private limiter: DynamicsCompressorNode | null = null;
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
  private maxLog = 256;
  private nextVoiceId = 1;
  private cleanups: Array<() => void> = [];

  constructor(opts: AudioEngineOptions = {}) {
    this.maxVoices = Math.max(4, opts.maxVoices ?? 24);
    this.synthSampleRate = opts.sampleRate ?? 22050;
    this.headless = Boolean(opts.headless) || typeof window === "undefined";
    this.rng = opts.rng ?? Math.random;

    for (const [name, p] of Object.entries(SYNTH_PRESETS)) {
      this.synthDefs.set(name, { ...p });
    }

    if (!this.headless) {
      this.installGestureUnlock();
    }
  }

  private installGestureUnlock(): void {
    const unlock = () => {
      void this.unlock();
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
    window.addEventListener("touchstart", unlock, { passive: true });
    const onVis = () => {
      if (typeof document !== "undefined" && !document.hidden) {
        void this.unlock();
      }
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

  private ensureContext(): AudioContext | null {
    if (this.headless) return null;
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

    const master = ctx.createGain();
    master.gain.value = this.busMuted.master ? 0 : this.busVolumes.master;
    master.connect(limiter);

    this.ctx = ctx;
    this.limiter = limiter;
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
      if (st === "interrupted" || st === "suspended") {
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
    return ctx.state === "running";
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
    // Right = normalize(cross(forward, up))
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

  private checkCooldown(key: string, cooldownMs?: number): boolean {
    if (!cooldownMs || cooldownMs <= 0) return true;
    const now = performance.now();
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
    const voiceId = this.nextVoiceId++;

    this.pushLog({ kind, id: idLabel, bus, timeMs: Date.now(), volume: Number(finalVol.toFixed(3)), pan: Number(spatial.pan.toFixed(3)) });

    const ctx = this.ctx;
    if (!ctx || !buffer || finalVol <= 0.001) {
      return { id: voiceId, stop() {} };
    }

    const priority = opts.priority ?? 0;
    this.enforcePolyphony(priority);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = Boolean(opts.loop);
    const jitterP = opts.pitchJitter ? 1 + (this.rng() * 2 - 1) * opts.pitchJitter : 1;
    src.playbackRate.value = Math.max(0.1, (opts.pitch ?? 1) * jitterP);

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

    const voice: ActiveVoice = { id: voiceId, priority, startedAt: performance.now(), stop };
    this.activeVoices.push(voice);
    src.onended = () => {
      const idx = this.activeVoices.findIndex((v) => v.id === voiceId);
      if (idx >= 0) this.activeVoices.splice(idx, 1);
    };
    src.start();
    return { id: voiceId, stop };
  }

  /** Play a previously loaded decoded sound buffer (`loadSound`) or fall back to matching synth preset. */
  play(id: string, opts: PlaySoundOptions = {}): SoundHandle {
    if (!this.checkCooldown(`play:${id}`, opts.cooldownMs)) {
      return { id: 0, stop() {} };
    }
    const buf = this.buffers.get(id);
    if (buf) return this.playBufferInternal(id, "play", buf, opts);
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
    this.pushLog({ kind: "music", id: url, bus: "music", timeMs: Date.now(), volume: targetVol, pan: 0 });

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

    // Equal-power crossfade curves (16-point cosine/sine table)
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

  /** Lightweight procedural step sequencer for retro chiptune / rhythmic loops (zero audio files!). */
  createSequencer(tracks: SequencerTrack[], initialBpm = 128): SequencerHandle {
    let bpm = Math.max(30, initialBpm);
    let playing = false;
    let stepIndex = 0;
    let timerId: ReturnType<typeof setInterval> | null = null;

    const tick = () => {
      if (!playing) return;
      for (const tr of tracks) {
        if (tr.steps.length === 0) continue;
        const note = tr.steps[stepIndex % tr.steps.length];
        if (!note || note <= 0) continue;
        // Values > 12 are treated as MIDI note numbers relative to A4 (69); smaller values are direct pitch multipliers
        const pitch = note > 12 ? Math.pow(2, (note - 69) / 12) : note;
        this.play(tr.sound, { bus: tr.bus ?? "music", volume: tr.volume ?? 0.5, pitch });
      }
      stepIndex++;
    };

    const restartInterval = () => {
      if (timerId !== null) clearInterval(timerId);
      const stepMs = (60 / bpm / 4) * 1000; // 16th-note resolution
      timerId = setInterval(tick, Math.max(20, stepMs));
    };

    return {
      start() {
        if (playing) return;
        playing = true;
        stepIndex = 0;
        tick();
        restartInterval();
      },
      stop() {
        playing = false;
        if (timerId !== null) {
          clearInterval(timerId);
          timerId = null;
        }
      },
      setBpm(nextBpm: number) {
        bpm = Math.max(30, nextBpm);
        if (playing) restartInterval();
      },
      isPlaying: () => playing,
    };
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
  }

  dispose(): void {
    for (const v of [...this.activeVoices]) v.stop();
    this.activeVoices.length = 0;
    for (const s of this.musicSlots) s.el.pause();
    this.musicSlots.length = 0;
    for (const fn of this.cleanups) fn();
    this.cleanups.length = 0;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.limiter = null;
    this.busNodes = {};
  }
}

export function createAudioEngine(opts?: AudioEngineOptions): AudioEngine {
  return new AudioEngine(opts);
}
