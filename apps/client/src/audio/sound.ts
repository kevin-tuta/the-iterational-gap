/**
 * Music and sound effects for the big screen, synthesized with Web Audio: no audio files to load and
 * nothing copyrighted. Three looping themes (classical, jazz, party) and a handful of effects for the
 * reveal. Browsers only allow sound after a click or key press on the page, so the first one unlocks it.
 * The choice of theme and the mute switch are remembered on the device.
 */

export const THEMES = ["classical", "jazz", "party"] as const;
export type Theme = (typeof THEMES)[number];
export type Sfx = "roundStart" | "tick" | "step" | "drawing" | "unmask" | "match" | "results";

interface Prefs {
  on: boolean;
  theme: Theme;
}

const KEY = "dtg:sound";
const midi = (n: number): number => 440 * 2 ** ((n - 69) / 12);

function loadPrefs(): Prefs {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Partial<Prefs> | null;
    if (raw && typeof raw.on === "boolean" && THEMES.includes(raw.theme as Theme)) return { on: raw.on, theme: raw.theme as Theme };
  } catch {
    // Storage blocked or garbled: defaults.
  }
  return { on: true, theme: "party" };
}

type Listener = () => void;

interface Voice {
  type: OscillatorType;
  gain: number;
  attack: number;
  decay: number;
  dest?: AudioNode;
  detune?: number;
  filter?: number;
}

/* ------------------------------------------------------------------ the themes */

/** One beat's worth of notes; `beat` counts from the start of the loop, `t` is its audio time, `spb` seconds per beat. */
type BeatFn = (s: Synth, beat: number, t: number, spb: number) => void;

interface ThemeDef {
  bpm: number;
  beats: number;
  play: BeatFn;
}

// Classical: Alberti bass under a simple melody, I–vi–IV–V in C.
const CLASSICAL_CHORDS = [[48, 55, 52], [45, 52, 48], [41, 48, 45], [43, 50, 47], [48, 55, 52], [41, 48, 45], [43, 50, 53], [48, 55, 52]];
const CLASSICAL_MELODY = [
  [76, 74, 72, 76], [81, 79, 76, 72], [77, 76, 74, 77], [79, 77, 76, 74],
  [76, 74, 72, 76], [77, 81, 79, 77], [79, 77, 76, 74], [72, 0, 0, 0],
];
const classical: ThemeDef = {
  bpm: 92,
  beats: 32,
  play(s, beat, t, spb) {
    const bar = Math.floor(beat / 4) % 8;
    const m = CLASSICAL_MELODY[bar]![beat % 4]!;
    if (m) s.note(midi(m), t, spb * 0.95, { type: "sine", gain: 0.13, attack: 0.01, decay: 0.6 });
    // Alberti bass (root, fifth, third, fifth in eighths), started every other beat: two cycles a bar.
    if (beat % 2 === 0) {
      const [root, fifth, third] = CLASSICAL_CHORDS[bar]!;
      [root, fifth, third, fifth].forEach((n, i) => s.note(midi(n!), t + (i * spb) / 2, spb * 0.45, { type: "triangle", gain: 0.09, attack: 0.005, decay: 0.35 }));
    }
  },
};

// Jazz: walking bass, swung ride, Rhodes-ish comping over ii–V–I.
const JAZZ = [
  { bass: [50, 53, 57, 55], chord: [62, 65, 69, 72] }, // Dm7
  { bass: [43, 47, 50, 49], chord: [59, 62, 65, 69] }, // G7
  { bass: [48, 52, 55, 57], chord: [60, 64, 67, 71] }, // Cmaj7
  { bass: [48, 47, 45, 43], chord: [60, 64, 67, 71] }, // Cmaj7
  { bass: [52, 55, 59, 57], chord: [64, 67, 71, 74] }, // Em7
  { bass: [45, 49, 52, 51], chord: [61, 64, 67, 69] }, // A7
  { bass: [50, 53, 57, 55], chord: [62, 65, 69, 72] }, // Dm7
  { bass: [43, 47, 50, 44], chord: [59, 62, 65, 69] }, // G7
];
const jazz: ThemeDef = {
  bpm: 132,
  beats: 32,
  play(s, beat, t, spb) {
    const bar = JAZZ[Math.floor(beat / 4) % 8]!;
    const b = beat % 4;
    s.note(midi(bar.bass[b]! - 12), t, spb * 0.9, { type: "triangle", gain: 0.22, attack: 0.004, decay: 0.5, filter: 700 });
    // Ride: every beat, plus the swung "and" of 2 and 4.
    s.noise(t, 0.12, 0.035, 7000);
    if (b === 1 || b === 3) {
      s.noise(t + spb * (2 / 3), 0.08, 0.025, 7000);
      s.noise(t, 0.09, 0.03, 2500); // brush on 2 and 4
    }
    // Comping: a short chord on the "and" of 2 and on 4.
    if (b === 1 || b === 3) {
      const at = b === 1 ? t + spb * (2 / 3) : t;
      for (const n of bar.chord) s.note(midi(n), at, spb * 0.5, { type: "sine", gain: 0.035, attack: 0.01, decay: 0.4, detune: 4 });
    }
  },
};

// Party: four on the floor, claps, offbeat hats, a bouncing bass and stabs over Am–F–C–G.
const PARTY = [57, 53, 48, 55];
const party: ThemeDef = {
  bpm: 124,
  beats: 16,
  play(s, beat, t, spb) {
    const root = PARTY[Math.floor(beat / 4) % 4]!;
    const b = beat % 4;
    s.kick(t);
    if (b === 1 || b === 3) s.noise(t, 0.14, 0.12, 1800);
    s.noise(t + spb / 2, 0.06, 0.05, 9000);
    s.note(midi(root - 24), t, spb * 0.4, { type: "sawtooth", gain: 0.09, attack: 0.005, decay: 0.2, filter: 500 });
    s.note(midi(root - 12), t + spb / 2, spb * 0.4, { type: "sawtooth", gain: 0.08, attack: 0.005, decay: 0.2, filter: 600 });
    if (b === 0 || b === 2) {
      const third = root + (root === 57 ? 3 : 4);
      for (const n of [root, third, root + 7]) s.note(midi(n), t + spb * 0.75, spb * 0.25, { type: "square", gain: 0.025, attack: 0.002, decay: 0.15, filter: 2500 });
    }
  },
};

const THEME_DEFS: Record<Theme, ThemeDef> = { classical, jazz, party };

/* ------------------------------------------------------------------ the synth */

class Synth {
  constructor(
    readonly ctx: AudioContext,
    readonly out: AudioNode,
    private readonly noiseBuf: AudioBuffer,
  ) {}

  note(freq: number, at: number, length: number, v: Voice): void {
    const { ctx } = this;
    const osc = ctx.createOscillator();
    osc.type = v.type;
    osc.frequency.value = freq;
    if (v.detune) osc.detune.value = v.detune;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(v.gain, at + v.attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(length, v.attack + 0.02) + v.decay * 0.3);
    let node: AudioNode = osc;
    if (v.filter) {
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = v.filter;
      osc.connect(f);
      node = f;
    }
    node.connect(g);
    g.connect(v.dest ?? this.out);
    osc.start(at);
    osc.stop(at + length + v.decay + 0.05);
  }

  noise(at: number, length: number, gain: number, freq: number): void {
    const { ctx } = this;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = freq > 4000 ? "highpass" : "bandpass";
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    src.connect(f);
    f.connect(g);
    g.connect(this.out);
    src.start(at, Math.random() * 0.5);
    src.stop(at + length + 0.02);
  }

  kick(at: number): void {
    const { ctx } = this;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.frequency.setValueAtTime(150, at);
    osc.frequency.exponentialRampToValueAtTime(45, at + 0.12);
    g.gain.setValueAtTime(0.5, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
    osc.connect(g);
    g.connect(this.out);
    osc.start(at);
    osc.stop(at + 0.32);
  }
}

/* ------------------------------------------------------------------ the sound system */

export class SoundSystem {
  private ctx: AudioContext | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private music: Synth | null = null;
  private sfxSynth: Synth | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextBeatAt = 0;
  private beat = 0;
  private ducked = false;
  private prefs: Prefs = loadPrefs();
  private listeners = new Set<Listener>();

  get on(): boolean {
    return this.prefs.on;
  }
  get theme(): Theme {
    return this.prefs.theme;
  }
  /** Sound is wanted but the browser hasn't allowed it yet (no click on the page so far). */
  get waitingForClick(): boolean {
    return this.prefs.on && (!this.ctx || this.ctx.state !== "running");
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Call from a click or key press: creates or resumes the audio and starts the music if it's on. */
  unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const master = ctx.createGain();
      master.gain.value = 0.9;
      master.connect(ctx.destination);
      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = 0.55;
      this.musicBus.connect(master);
      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = 0.8;
      this.sfxBus.connect(master);
      const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.music = new Synth(ctx, this.musicBus, noise);
      this.sfxSynth = new Synth(ctx, this.sfxBus, noise);
      this.ctx = ctx;
    }
    void this.ctx.resume().then(() => {
      if (this.prefs.on) this.startMusic();
      this.emit();
    });
  }

  setOn(on: boolean): void {
    this.prefs = { ...this.prefs, on };
    this.save();
    if (on) this.unlock();
    else this.stopMusic();
    this.emit();
  }

  setTheme(theme: Theme): void {
    this.prefs = { ...this.prefs, theme };
    this.save();
    if (this.timer) {
      this.stopMusic();
      this.startMusic();
    }
    this.emit();
  }

  /** Quieter music while stories play, so the room can hear the effects (and each other). */
  duck(on: boolean): void {
    this.ducked = on;
    if (this.ctx && this.musicBus) this.musicBus.gain.setTargetAtTime(on ? 0.28 : 0.55, this.ctx.currentTime, 0.4);
  }

  play(sfx: Sfx): void {
    const s = this.sfxSynth;
    if (!this.prefs.on || !s || !this.ctx || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime + 0.02;
    const bell = (n: number, at: number, gain = 0.18, len = 0.25) => s.note(midi(n), at, len, { type: "sine", gain, attack: 0.005, decay: 0.8 });
    switch (sfx) {
      case "roundStart":
        bell(72, t);
        bell(79, t + 0.12);
        break;
      case "tick":
        s.note(midi(96), t, 0.03, { type: "square", gain: 0.05, attack: 0.001, decay: 0.05, filter: 4000 });
        break;
      case "step":
        s.noise(t, 0.25, 0.08, 1200);
        bell(84, t + 0.12, 0.1, 0.2);
        break;
      case "drawing":
        [84, 88, 91, 96].forEach((n, i) => bell(n, t + i * 0.06, 0.08, 0.15));
        break;
      case "unmask":
        [60, 64, 67, 72].forEach((n, i) => s.note(midi(n), t + i * 0.09, 0.2, { type: "triangle", gain: 0.16, attack: 0.005, decay: 0.5 }));
        break;
      case "match":
        bell(79, t, 0.2);
        bell(84, t + 0.1, 0.2, 0.4);
        break;
      case "results":
        [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => s.note(midi(n), t + i * 0.08, 0.3, { type: "triangle", gain: 0.15, attack: 0.005, decay: 0.6 }));
        [48, 55, 60].forEach((n) => s.note(midi(n), t + 0.56, 1.2, { type: "sawtooth", gain: 0.05, attack: 0.02, decay: 1, filter: 1200 }));
        break;
    }
  }

  private startMusic(): void {
    const ctx = this.ctx;
    const synth = this.music;
    if (!ctx || !synth || this.timer) return;
    const def = THEME_DEFS[this.prefs.theme];
    const spb = 60 / def.bpm;
    this.beat = 0;
    this.nextBeatAt = ctx.currentTime + 0.1;
    if (this.musicBus) {
      this.musicBus.gain.cancelScheduledValues(ctx.currentTime);
      this.musicBus.gain.setValueAtTime(0.0001, ctx.currentTime);
      this.musicBus.gain.linearRampToValueAtTime(this.ducked ? 0.28 : 0.55, ctx.currentTime + 1.2);
    }
    // Look-ahead scheduling: every 25 ms, queue the beats that start in the next 150 ms.
    this.timer = setInterval(() => {
      while (this.nextBeatAt < ctx.currentTime + 0.15) {
        def.play(synth, this.beat % def.beats, this.nextBeatAt, spb);
        this.beat++;
        this.nextBeatAt += spb;
      }
    }, 25);
  }

  private stopMusic(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.ctx && this.musicBus) {
      this.musicBus.gain.cancelScheduledValues(this.ctx.currentTime);
      this.musicBus.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
    }
  }

  private save(): void {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(this.prefs));
    } catch {
      // Not remembered this time.
    }
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }
}

/** One sound system per page. */
export const sound = new SoundSystem();
