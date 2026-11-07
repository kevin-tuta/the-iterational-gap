/**
 * Music and sound effects for the big screen, synthesized with Web Audio: no audio files to load and
 * nothing copyrighted. Four looping themes (lofi, classical, jazz, party) and a handful of effects for the
 * reveal. Browsers only allow sound after a click or key press on the page, so the first one unlocks it.
 * The choice of theme and the mute switch are remembered on the device.
 *
 * It also plays songs from the repo's music/ folder (see library.ts): pick a playlist instead of a theme, in
 * order or shuffled. They go through the same music volume, so muting and quieting for the reveal still work.
 */
import { playOrder, tracksOf, type Genre, type ListChoice, type Track } from "./library.js";

export const THEMES = ["lofi", "classical", "jazz", "party"] as const;
export type Theme = (typeof THEMES)[number];
export type Sfx = "roundStart" | "tick" | "tock" | "tickUrgent" | "pop" | "buzz" | "step" | "drawing" | "unmask" | "match" | "results" | "bell" | "ding";

interface Prefs {
  on: boolean;
  theme: Theme;
  /** A playlist from the music folder, played instead of the theme when it's there. */
  list: ListChoice | null;
  shuffle: boolean;
}

const KEY = "dtg:sound";
const midi = (n: number): number => 440 * 2 ** ((n - 69) / 12);

function loadPrefs(): Prefs {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Partial<Prefs> | null;
    if (raw && typeof raw.on === "boolean" && THEMES.includes(raw.theme as Theme)) {
      const l = raw.list;
      const list = l && typeof l.genre === "string" && (l.playlist === null || typeof l.playlist === "string") ? { genre: l.genre, playlist: l.playlist } : null;
      return { on: raw.on, theme: raw.theme as Theme, list, shuffle: raw.shuffle === true };
    }
  } catch {
    // Storage blocked or garbled: defaults.
  }
  return { on: true, theme: "lofi", list: null, shuffle: false };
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
  /** How much goes to the reverb (0–1). */
  verb?: number;
}

/* ------------------------------------------------------------------ the themes */

/** One beat's worth of notes; `beat` counts from the start of the loop, `t` is its audio time, `spb` seconds per beat. */
type BeatFn = (s: Synth, beat: number, t: number, spb: number) => void;

interface ThemeDef {
  bpm: number;
  beats: number;
  play: BeatFn;
  /** Low-pass on the whole theme, in Hz (a warm, worn-tape sound when low). */
  tone?: number;
  /** Vinyl crackle under the music. */
  crackle?: boolean;
}

/** A tiny seeded random, so a loop's "improvised" notes are the same every time round but differ per loop. */
const rand = (seed: number): number => {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

// Lofi: slow, swung boom-bap drums, soft Rhodes 7th/9th chords, a round bass, a lazy pentatonic melody,
// all through a dull low-pass with vinyl crackle. Fmaj7–Em7–Dm9–Cmaj9.
const LOFI = [
  { root: 41, chord: [57, 60, 64, 67] }, // Fmaj7 (A C E G over F)
  { root: 40, chord: [55, 59, 62, 67] }, // Em7
  { root: 38, chord: [57, 60, 64, 65] }, // Dm9
  { root: 36, chord: [55, 59, 62, 64] }, // Cmaj9
];
const LOFI_SCALE = [69, 72, 74, 76, 79, 81]; // A minor pentatonic, high
const lofi: ThemeDef = {
  bpm: 76,
  beats: 32,
  tone: 2600,
  crackle: true,
  play(s, beat, t, spb) {
    const bar = Math.floor(beat / 4);
    const { root, chord } = LOFI[bar % 4]!;
    const b = beat % 4;
    const swing = spb * 0.62; // the late "and"
    // Drums: kick on 1 and the swung and-of-3, snare on 2 and 4, soft swung hats.
    if (b === 0) s.kick(t, 0.32);
    if (b === 2) s.kick(t + swing, 0.22);
    if (b === 1 || b === 3) {
      s.noise(t, 0.16, 0.07, 1600);
      s.noise(t, 0.05, 0.03, 5200);
    }
    s.noise(t, 0.04, 0.018, 8000);
    s.noise(t + swing, 0.035, 0.012, 8000);
    // Rhodes: the chord on 1, a little late, softly rolled; a lighter push on the and-of-2.
    if (b === 0) chord.forEach((n, i) => s.note(midi(n), t + 0.02 + i * 0.018, spb * 2.6, { type: "sine", gain: 0.05, attack: 0.02, decay: 1.4, detune: (i % 2 ? 6 : -6), verb: 0.5 }));
    if (b === 1 && bar % 2 === 1) chord.slice(1).forEach((n) => s.note(midi(n), t + swing, spb * 0.9, { type: "triangle", gain: 0.025, attack: 0.02, decay: 0.6, verb: 0.5 }));
    // Bass: the root on 1, the fifth or octave pickup on 4.
    if (b === 0) s.note(midi(root), t, spb * 1.8, { type: "sine", gain: 0.2, attack: 0.01, decay: 0.5 });
    if (b === 3) s.note(midi(root + (bar % 2 ? 12 : 7)), t + swing, spb * 0.35, { type: "sine", gain: 0.13, attack: 0.01, decay: 0.3 });
    // Melody: a sparse, lazy line, different in each loop.
    const loop = Math.floor(beat / 32);
    const r = rand(beat * 7 + loop * 131);
    if (r < 0.42 && bar % 4 !== 3) {
      const n = LOFI_SCALE[Math.floor(rand(beat * 3 + loop) * LOFI_SCALE.length)]!;
      const at = t + (r < 0.2 ? swing : 0);
      s.note(midi(n), at, spb * 0.7, { type: "triangle", gain: 0.05, attack: 0.015, decay: 0.9, filter: 1800, verb: 0.6 });
    }
  },
};

// Classical: Alberti bass under a simple melody, I–vi–IV–V in C.
const CLASSICAL_CHORDS = [[48, 55, 52], [45, 52, 48], [41, 48, 45], [43, 50, 47], [48, 55, 52], [41, 48, 45], [43, 50, 53], [48, 55, 52]];
const CLASSICAL_MELODY = [
  [76, 74, 72, 76], [81, 79, 76, 72], [77, 76, 74, 77], [79, 77, 76, 74],
  [76, 74, 72, 76], [77, 81, 79, 77], [79, 77, 76, 74], [72, 0, 0, 0],
];
const classical: ThemeDef = {
  bpm: 92,
  tone: 6000,
  beats: 32,
  play(s, beat, t, spb) {
    const bar = Math.floor(beat / 4) % 8;
    const m = CLASSICAL_MELODY[bar]![beat % 4]!;
    if (m) s.note(midi(m), t, spb * 0.95, { type: "sine", gain: 0.13, attack: 0.01, decay: 0.6, verb: 0.45 });
    // Alberti bass (root, fifth, third, fifth in eighths), started every other beat: two cycles a bar.
    if (beat % 2 === 0) {
      const [root, fifth, third] = CLASSICAL_CHORDS[bar]!;
      [root, fifth, third, fifth].forEach((n, i) => s.note(midi(n!), t + (i * spb) / 2, spb * 0.45, { type: "triangle", gain: 0.09, attack: 0.005, decay: 0.35, verb: 0.3 }));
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
  tone: 7000,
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
      for (const n of bar.chord) s.note(midi(n), at, spb * 0.5, { type: "sine", gain: 0.035, attack: 0.01, decay: 0.4, detune: 4, verb: 0.35 });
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

const THEME_DEFS: Record<Theme, ThemeDef> = { lofi, classical, jazz, party };

/* ------------------------------------------------------------------ the synth */

class Synth {
  constructor(
    readonly ctx: AudioContext,
    readonly out: AudioNode,
    private readonly noiseBuf: AudioBuffer,
    private readonly verb: AudioNode | null = null,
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
    if (v.verb && this.verb) {
      const send = ctx.createGain();
      send.gain.value = v.verb;
      g.connect(send);
      send.connect(this.verb);
    }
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

  /** A few random dust clicks over one beat. */
  crackle(at: number, spb: number): void {
    const clicks = Math.floor(Math.random() * 4);
    for (let i = 0; i < clicks; i++) this.noise(at + Math.random() * spb, 0.006, 0.01 + Math.random() * 0.03, 3500);
  }

  kick(at: number, gain = 0.5): void {
    const { ctx } = this;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.frequency.setValueAtTime(150, at);
    osc.frequency.exponentialRampToValueAtTime(45, at + 0.12);
    g.gain.setValueAtTime(gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
    osc.connect(g);
    g.connect(this.out);
    osc.start(at);
    osc.stop(at + 0.32);
  }
}

/** A decaying-noise impulse response: a soft room reverb without loading a file. */
function impulse(ctx: AudioContext, seconds: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
  }
  return buf;
}

/* ------------------------------------------------------------------ the sound system */

export class SoundSystem {
  private ctx: AudioContext | null = null;
  private musicBus: GainNode | null = null;
  private tone: BiquadFilterNode | null = null;
  private sfxBus: GainNode | null = null;
  private music: Synth | null = null;
  private sfxSynth: Synth | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextBeatAt = 0;
  private beat = 0;
  private ducked = false;
  private prefs: Prefs = loadPrefs();
  private listeners = new Set<Listener>();
  private library: readonly Genre[] = [];
  // The playlist player: one audio element fed into the music volume.
  private audio: HTMLAudioElement | null = null;
  private tracks: readonly Track[] = [];
  private order: number[] = [];
  private pos = 0;
  private failures = 0;
  private playing = false;

  get on(): boolean {
    return this.prefs.on;
  }
  get theme(): Theme {
    return this.prefs.theme;
  }
  get songs(): readonly Genre[] {
    return this.library;
  }
  /** The playlist chosen, when it's in the music folder (otherwise the theme plays). */
  get list(): ListChoice | null {
    const l = this.prefs.list;
    return l && tracksOf(this.library, l) ? l : null;
  }
  get shuffle(): boolean {
    return this.prefs.shuffle;
  }
  /** The song playing (or paused) from a playlist. */
  get nowPlaying(): string | null {
    return this.list && this.tracks.length ? (this.tracks[this.order[this.pos] ?? 0]?.title ?? null) : null;
  }
  /** Sound is wanted but the browser hasn't allowed it yet (no click on the page so far). */
  get waitingForClick(): boolean {
    return this.prefs.on && (!this.ctx || this.ctx.state !== "running");
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Call from a click or key press: creates or resumes the audio and starts the music if it's on (a phone asks for effects only). */
  unlock(music = true): void {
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
      // Music: voices → tone (per-theme low-pass) → music bus; a reverb send joins after the tone.
      this.tone = ctx.createBiquadFilter();
      this.tone.type = "lowpass";
      this.tone.Q.value = 0.4;
      this.tone.frequency.value = 20000;
      this.tone.connect(this.musicBus);
      const verb = ctx.createConvolver();
      verb.buffer = impulse(ctx, 2.4);
      const verbOut = ctx.createGain();
      verbOut.gain.value = 0.5;
      verb.connect(verbOut);
      verbOut.connect(this.tone);
      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = 0.8;
      this.sfxBus.connect(master);
      const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.music = new Synth(ctx, this.tone, noise, verb);
      this.sfxSynth = new Synth(ctx, this.sfxBus, noise);
      this.ctx = ctx;
    }
    void this.ctx.resume().then(() => {
      if (music && this.prefs.on) this.startMusic();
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
    this.prefs = { ...this.prefs, theme, list: null };
    this.save();
    this.restart();
  }

  /** The songs the build found in the music folder. A playlist chosen earlier starts once it's known. */
  setLibrary(library: readonly Genre[]): void {
    const was = this.list;
    this.library = library;
    const now = this.list;
    if (JSON.stringify(was) !== JSON.stringify(now)) this.restart();
    else this.emit();
  }

  /** Play a playlist (or, with `playlist` null, every song in the genre). */
  setList(list: ListChoice): void {
    this.prefs = { ...this.prefs, list };
    this.save();
    this.restart();
  }

  setShuffle(shuffle: boolean): void {
    this.prefs = { ...this.prefs, shuffle };
    this.save();
    // Keep the song that's playing; reorder the rest.
    if (this.tracks.length) {
      this.order = playOrder(this.tracks.length, shuffle, this.order[this.pos] ?? 0);
      this.pos = 0;
    }
    this.emit();
  }

  /** Skip to the next song of the playlist. */
  next(): void {
    if (!this.list || !this.tracks.length) return;
    this.advance();
  }

  private restart(): void {
    const was = this.playing || this.timer !== null;
    this.stopMusic();
    this.tracks = [];
    if (was) this.startMusic();
    this.emit();
  }

  /** Quieter music while stories play, so the room can hear the effects (and each other). */
  duck(on: boolean): void {
    this.ducked = on;
    if (this.ctx && this.musicBus) this.musicBus.gain.setTargetAtTime(on ? 0.28 : 0.55, this.ctx.currentTime, 0.4);
  }

  /**
   * A countdown's ticks: once a second for the last ten seconds, twice a second for the last three. Every
   * timer on the page may call this as often as it likes; each moment of each deadline ticks once.
   */
  countdown(deadline: number, left: number, always = false): void {
    if (left <= 0 || left > 10_000) return;
    const urgent = left <= 3000;
    const n = urgent ? Math.ceil(left / 500) : Math.ceil(left / 1000);
    const slot = `${deadline}:${urgent ? "h" : "s"}${n}`;
    if (this.ticked.has(slot)) return;
    if (this.ticked.size > 200) this.ticked.clear();
    this.ticked.add(slot);
    this.play(urgent ? "tickUrgent" : n % 2 === 0 ? "tick" : "tock", always);
  }
  private ticked = new Set<string>();

  /** `always` plays whatever the mute switch says: for phones, which have no sound control of their own. */
  play(sfx: Sfx, always = false): void {
    const s = this.sfxSynth;
    if ((!this.prefs.on && !always) || !s || !this.ctx || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime + 0.02;
    const bell = (n: number, at: number, gain = 0.18, len = 0.25) => s.note(midi(n), at, len, { type: "sine", gain, attack: 0.005, decay: 0.8 });
    switch (sfx) {
      case "roundStart":
        bell(72, t);
        bell(79, t + 0.12);
        break;
      // A clock: "tick" and "tock" take turns over the last ten seconds, then a sharper, louder tick for the last three.
      case "tick":
        s.noise(t, 0.03, 0.22, 3800);
        s.note(midi(88), t, 0.04, { type: "triangle", gain: 0.2, attack: 0.001, decay: 0.06 });
        break;
      case "tock":
        s.noise(t, 0.03, 0.2, 2200);
        s.note(midi(81), t, 0.05, { type: "triangle", gain: 0.2, attack: 0.001, decay: 0.07 });
        break;
      case "tickUrgent":
        s.noise(t, 0.035, 0.3, 4200);
        s.note(midi(93), t, 0.06, { type: "square", gain: 0.12, attack: 0.001, decay: 0.08, filter: 5000 });
        break;
      case "pop":
        s.note(midi(79), t, 0.06, { type: "sine", gain: 0.16, attack: 0.002, decay: 0.12 });
        s.note(midi(86), t + 0.05, 0.08, { type: "sine", gain: 0.14, attack: 0.002, decay: 0.15 });
        break;
      case "buzz":
        s.note(midi(43), t, 0.32, { type: "sawtooth", gain: 0.1, attack: 0.005, decay: 0.35, filter: 900 });
        s.note(midi(42), t, 0.32, { type: "square", gain: 0.06, attack: 0.005, decay: 0.35, filter: 700 });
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
      case "bell":
        // A struck bell: a fundamental with the out-of-tune partials that make it ring, each dying away slower than the last is higher.
        [[1, 0.26, 2.6], [2, 0.12, 1.8], [2.76, 0.09, 1.3], [5.4, 0.04, 0.7]].forEach(([ratio, gain, decay]) =>
          s.note(midi(76) * ratio!, t, 0.5, { type: "sine", gain: gain!, attack: 0.002, decay: decay! }),
        );
        break;
      // Your turn: a doorbell's two notes, bright enough to hear across a room.
      case "ding":
        [[1, 0.24, 1.4], [2, 0.08, 0.9], [3, 0.03, 0.5]].forEach(([ratio, gain, decay]) => s.note(midi(83) * ratio!, t, 0.4, { type: "sine", gain: gain!, attack: 0.003, decay: decay! }));
        [[1, 0.24, 1.8], [2, 0.08, 1.1], [3, 0.03, 0.6]].forEach(([ratio, gain, decay]) => s.note(midi(79) * ratio!, t + 0.22, 0.5, { type: "sine", gain: gain!, attack: 0.003, decay: decay! }));
        break;
      case "results":
        [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => s.note(midi(n), t + i * 0.08, 0.3, { type: "triangle", gain: 0.15, attack: 0.005, decay: 0.6 }));
        [48, 55, 60].forEach((n) => s.note(midi(n), t + 0.56, 1.2, { type: "sawtooth", gain: 0.05, attack: 0.02, decay: 1, filter: 1200 }));
        break;
    }
  }

  private fadeIn(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    this.musicBus.gain.cancelScheduledValues(ctx.currentTime);
    this.musicBus.gain.setValueAtTime(0.0001, ctx.currentTime);
    this.musicBus.gain.linearRampToValueAtTime(this.ducked ? 0.28 : 0.55, ctx.currentTime + 1.2);
  }

  /** The playlist's audio element, made once and fed into the music volume. */
  private player(): HTMLAudioElement | null {
    if (this.audio) return this.audio;
    if (!this.ctx || !this.musicBus || typeof Audio === "undefined") return null;
    const a = new Audio();
    a.preload = "auto";
    a.addEventListener("ended", () => this.advance());
    a.addEventListener("playing", () => {
      this.failures = 0;
    });
    // A song that won't load or play is skipped; a playlist where none will stops trying.
    a.addEventListener("error", () => {
      this.failures++;
      if (this.failures < this.tracks.length) this.advance();
      else this.playing = false;
      this.emit();
    });
    this.ctx.createMediaElementSource(a).connect(this.musicBus);
    this.audio = a;
    return a;
  }

  private load(): void {
    const a = this.audio;
    const track = this.tracks[this.order[this.pos] ?? 0];
    if (!a || !track) return;
    a.src = track.url;
    if (this.playing) void a.play().catch(() => undefined);
    this.emit();
  }

  private advance(): void {
    this.pos++;
    if (this.pos >= this.order.length) {
      // Round again; a shuffle deals a new order (not starting on the song that just ended).
      const last = this.order[this.order.length - 1] ?? 0;
      this.order = playOrder(this.tracks.length, this.prefs.shuffle);
      if (this.prefs.shuffle && this.order.length > 1 && this.order[0] === last) this.order.push(this.order.shift()!);
      this.pos = 0;
    }
    this.load();
  }

  private startList(choice: ListChoice): void {
    const a = this.player();
    const tracks = tracksOf(this.library, choice);
    if (!a || !tracks) return;
    this.tone?.frequency.setValueAtTime(20000, this.ctx!.currentTime);
    this.playing = true;
    this.fadeIn();
    if (this.tracks !== tracks) {
      this.tracks = tracks;
      this.order = playOrder(tracks.length, this.prefs.shuffle);
      this.pos = 0;
      this.failures = 0;
      this.load();
    } else void a.play().catch(() => undefined);
  }

  private startMusic(): void {
    const ctx = this.ctx;
    const synth = this.music;
    const list = this.list;
    if (list) {
      if (!this.playing) this.startList(list);
      return;
    }
    if (!ctx || !synth || this.timer) return;
    const def = THEME_DEFS[this.prefs.theme];
    const spb = 60 / def.bpm;
    this.beat = 0;
    this.nextBeatAt = ctx.currentTime + 0.1;
    this.tone?.frequency.setValueAtTime(def.tone ?? 20000, ctx.currentTime);
    this.fadeIn();
    // Look-ahead scheduling: every 25 ms, queue the beats that start in the next 150 ms.
    this.timer = setInterval(() => {
      while (this.nextBeatAt < ctx.currentTime + 0.15) {
        // `beat` keeps counting across loops so themes can vary each time round; most only look at it modulo `beats`.
        def.play(synth, def === lofi ? this.beat : this.beat % def.beats, this.nextBeatAt, spb);
        if (def.crackle) synth.crackle(this.nextBeatAt, spb);
        this.beat++;
        this.nextBeatAt += spb;
      }
    }, 25);
  }

  private stopMusic(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.playing = false;
    this.audio?.pause();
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
