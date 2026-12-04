import { hitSample, playSample, tunedSample, type SampleSetId } from "@/lib/instrumentSamples";
import { trackSource, untrackSource } from "@/lib/liveSounds";
import { schedulePianoTone } from "@/lib/playNote";
import type { InstrumentId, PartId, RhythmLane } from "@/lib/rainbowStage/music";

// Rainbow Stage's sounds, on the shared AudioContext (lib/playNote.ts: the
// iPhone silent-switch fix, recovery after interruptions). Every part is a
// real recording (lib/instrumentSamples.ts, credited on the Credits page):
//   * the melody on the chosen instrument: recorder, xylophone,
//     glockenspiel, hand chimes for the handbells, a soft-mallet marimba
//     standing in for the Boomwhackers (no free recording of them exists
//     yet), the piano for the piano and body percussion;
//   * the bass on a plucked double bass, an octave below the written part;
//   * the chords as a nylon-guitar pattern (see chordStrums in music.ts);
//   * body percussion: real stomps, claps, snaps and a drum.
// Until a recording loads, the note plays on the piano (or the synthesised
// hit), so nothing is ever silent. Pitch never depends on tempo. Each
// play-through has its own bus: one gain per part (so a part mutes at
// once), plus the clicks. A new play-through (pause, a jump to another
// phrase) fades the old bus out.

// The recordings each instrument's notes play, and how far above the
// written note they sound (a soprano recorder and a xylophone sound an
// octave higher than written, a glockenspiel two).
export const VOICE: Record<InstrumentId, { set: SampleSetId | null; shift: number }> = {
  recorder: { set: "recorder", shift: 12 },
  xylophone: { set: "xylophone", shift: 12 },
  glockenspiel: { set: "glockenspiel", shift: 24 },
  handbells: { set: "handbells", shift: 0 },
  boomwhackers: { set: "marimba", shift: 0 },
  piano: { set: null, shift: 0 },
  body: { set: null, shift: 0 },
};
// The sets a play-through needs (preloaded when the instrument is chosen).
export const stageSets = (inst: InstrumentId): SampleSetId[] => [...(VOICE[inst].set ? [VOICE[inst].set!] : []), "bass", "guitar", "body"];

// Levels of the recordings against the piano. The files share one loudness
// (RMS over a note's first 0.3 s, measured: the same as the piano's files),
// and the piano plays at 2.4 (lib/playNote.ts), so 2.4 matches it; the
// xylophone and glockenspiel have sharp attacks (peaks twice the others'),
// so they play lower to stay clear of clipping.
const MELODY_LEVEL: Partial<Record<SampleSetId, number>> = { recorder: 2.4, handbells: 2.2, marimba: 2.2, xylophone: 1.2, glockenspiel: 1.3 };
const BASS_LEVEL = 2.4;
const GUITAR_LEVEL = 2.2;
const BODY_LEVEL = 1;

let noise: AudioBuffer | null = null;
function noiseBuffer(c: AudioContext): AudioBuffer {
  if (noise && noise.sampleRate === c.sampleRate) return noise;
  const b = c.createBuffer(1, Math.floor(c.sampleRate * 0.6), c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  noise = b;
  return b;
}

// How loud each part is (melody = 1). The chords play three notes at once.
const PART_GAIN: Record<PartId, number> = { melody: 1, bass: 0.8, chords: 0.38, rhythm: 0.9 };

export class StageBus {
  readonly ctx: AudioContext;
  private out: GainNode;
  private parts: Record<PartId, GainNode>;
  private clicks: GainNode;
  private live = new Set<AudioScheduledSourceNode>();
  private closed = false;

  readonly voice: InstrumentId;
  private alt = 0;

  constructor(ctx: AudioContext, muted: Record<PartId, boolean>, melodyGain = 1, voice: InstrumentId = "piano") {
    this.ctx = ctx;
    this.voice = voice;
    this.out = ctx.createGain();
    this.out.connect(ctx.destination);
    const mk = (p: PartId) => {
      const g = ctx.createGain();
      g.gain.value = muted[p] ? 0 : PART_GAIN[p] * (p === "melody" ? melodyGain : 1);
      g.connect(this.out);
      return g;
    };
    this.parts = { melody: mk("melody"), bass: mk("bass"), chords: mk("chords"), rhythm: mk("rhythm") };
    this.clicks = ctx.createGain();
    this.clicks.gain.value = 1;
    this.clicks.connect(this.out);
  }

  // (a method bound once, so it can be passed to schedulePianoTone)
  private track = (n: AudioScheduledSourceNode) => {
    if (this.closed) {
      try {
        n.stop();
      } catch {
        // not started
      }
      return;
    }
    this.live.add(n);
    trackSource(n, () => this.live.delete(n));
  };

  // How many of this bus's sounds are still scheduled or playing.
  get pending(): number {
    return this.live.size;
  }

  setMuted(part: PartId, muted: boolean, melodyGain = 1) {
    const g = this.parts[part].gain;
    const t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(muted ? 0 : PART_GAIN[part] * (part === "melody" ? melodyGain : 1), t + 0.04);
  }

  note(part: PartId, midi: number, at: number, seconds: number) {
    if (this.closed) return;
    // a little gap so repeated notes are heard as two
    const len = Math.max(0.12, seconds * 0.92);
    if (part === "melody") {
      const v = VOICE[this.voice];
      if (v.set) {
        const s = tunedSample(v.set, midi + v.shift);
        const n = playSample(this.ctx, this.parts.melody, s, at, { gain: MELODY_LEVEL[v.set] ?? 1, rate: s?.rate, seconds: len, release: 0.1 });
        if (n) return this.track(n);
      }
    } else if (part === "bass") {
      const s = tunedSample("bass", midi - 12);
      const n = playSample(this.ctx, this.parts.bass, s, at, { gain: BASS_LEVEL, rate: s?.rate, seconds: len, release: 0.12 });
      if (n) return this.track(n);
    }
    schedulePianoTone(this.ctx, this.parts[part], midi, at, len, 1, part === "melody" ? 4 : 2, this.track);
  }

  // One chord tone, strummed: `order` is its place low to high (a strum
  // takes a few milliseconds from the lowest string to the highest).
  strum(midi: number, at: number, seconds: number, accent: boolean, order: number) {
    if (this.closed) return;
    const s = tunedSample("guitar", midi);
    const t = at + order * 0.012;
    const n = playSample(this.ctx, this.parts.chords, s, t, { gain: GUITAR_LEVEL * (accent ? 1 : 0.75), rate: s?.rate, seconds: Math.max(0.15, seconds), release: 0.1 });
    if (n) return this.track(n);
    schedulePianoTone(this.ctx, this.parts.chords, midi, t, Math.max(0.15, seconds), accent ? 1 : 0.75, 2, this.track);
  }

  hit(lane: RhythmLane, at: number) {
    if (this.closed) return;
    const n = playBodyHit(this.ctx, this.parts.rhythm, lane, at, this.alt++);
    if (n) return this.track(n);
    playHit(this.ctx, this.parts.rhythm, lane, at, (x) => this.track(x));
  }

  // A wooden "tock": higher and louder on beat 1 (and the count-in's 1).
  click(at: number, accent: boolean) {
    if (this.closed) return;
    const c = this.ctx;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(accent ? 1760 : 1175, at);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(accent ? 0.32 : 0.2, at + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.06);
    o.connect(g);
    g.connect(this.clicks);
    o.start(at);
    o.stop(at + 0.08);
    this.track(o);
  }

  // Fade out over `fade` seconds and let go (stop, pause, a jump, leaving,
  // the end of the song): every sound still waiting is stopped, so nothing
  // scheduled is left on the clock.
  cancel(fade = 0.05) {
    if (this.closed) return;
    this.closed = true;
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(this.out.gain.value, t);
    this.out.gain.linearRampToValueAtTime(0, t + fade);
    for (const n of this.live) {
      untrackSource(n);
      try {
        n.stop(t + fade + 0.01);
      } catch {
        // already stopped
      }
    }
    this.live.clear();
    const out = this.out;
    setTimeout(() => out.disconnect(), fade * 1000 + 350);
  }
}

// A recorded body-percussion hit (two claps and two snaps alternate), or
// null if not loaded.
export function playBodyHit(c: AudioContext, dest: AudioNode, lane: RhythmLane, at: number, alt = 0): AudioBufferSourceNode | null {
  const name = lane === "clap" ? `clap${(alt % 2) + 1}` : lane === "snap" ? `snap${(alt % 2) + 1}` : lane;
  return playSample(c, dest, hitSample("body", name), at, { gain: BODY_LEVEL * (lane === "snap" ? 0.8 : 1) });
}

// A tap on a lane, played at once: the instrument's own sound (or a body
// hit), falling back to the piano / synthesised hit.
export function playTapSound(c: AudioContext, inst: InstrumentId, key: string, at: number) {
  if (key.startsWith("r:")) {
    const lane = key.slice(2) as RhythmLane;
    if (!playBodyHit(c, c.destination, lane, at)) playHit(c, c.destination, lane, at);
    return;
  }
  const midi = Number(key.slice(1));
  const v = VOICE[inst];
  if (v.set) {
    const s = tunedSample(v.set, midi + v.shift);
    if (playSample(c, c.destination, s, at, { gain: (MELODY_LEVEL[v.set] ?? 1) * 0.9, rate: s?.rate, seconds: 0.6, release: 0.15 })) return;
  }
  schedulePianoTone(c, c.destination, midi, at, 0.5);
}

// Body percussion, synthesised (until the recordings load): stomp (a low
// thump), clap (a bright noise burst), snap (a short, high click) and drum (a tom).
export function playHit(c: AudioContext, dest: AudioNode, lane: RhythmLane, at: number, track?: (n: AudioScheduledSourceNode) => void) {
  if (lane === "stomp" || lane === "drum") {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "sine";
    const [f0, f1, len, peak] = lane === "stomp" ? [110, 45, 0.22, 0.7] : [220, 120, 0.25, 0.5];
    o.frequency.setValueAtTime(f0, at);
    o.frequency.exponentialRampToValueAtTime(f1, at + len * 0.8);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g);
    g.connect(dest);
    o.start(at);
    o.stop(at + len + 0.02);
    track?.(o);
    return;
  }
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c);
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.setValueAtTime(lane === "clap" ? 1400 : 3200, at);
  f.Q.setValueAtTime(lane === "clap" ? 0.9 : 2.5, at);
  const g = c.createGain();
  const len = lane === "clap" ? 0.14 : 0.05;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(lane === "clap" ? 0.8 : 0.6, at + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  src.connect(f);
  f.connect(g);
  g.connect(dest);
  src.start(at, Math.random() * 0.3);
  src.stop(at + len + 0.02);
  track?.(src);
}
