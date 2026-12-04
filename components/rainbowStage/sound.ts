import { schedulePianoTone } from "@/lib/playNote";
import type { PartId, RhythmLane } from "@/lib/rainbowStage/music";

// Rainbow Stage's sounds, on the shared AudioContext (lib/playNote.ts: the
// iPhone silent-switch fix, recovery after interruptions). Every note is
// the recorded piano (synthesised at exact pitch until the samples load),
// so a slower tempo never changes the pitch. Each play-through has its own
// bus: one gain per part (so a part mutes at once), plus the clicks. A new
// play-through (pause, a jump to another phrase) fades the old bus out.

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

  constructor(ctx: AudioContext, muted: Record<PartId, boolean>, melodyGain = 1) {
    this.ctx = ctx;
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

  private track(n: AudioScheduledSourceNode) {
    this.live.add(n);
    n.onended = () => this.live.delete(n);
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
    schedulePianoTone(this.ctx, this.parts[part], midi, at, Math.max(0.12, seconds * 0.92), 1, part === "melody" ? 4 : 2);
  }

  hit(lane: RhythmLane, at: number) {
    if (!this.closed) playHit(this.ctx, this.parts.rhythm, lane, at, (n) => this.track(n));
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

  // Fade out and let go (pause, a jump, leaving).
  cancel() {
    if (this.closed) return;
    this.closed = true;
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(this.out.gain.value, t);
    this.out.gain.linearRampToValueAtTime(0, t + 0.05);
    for (const n of this.live) {
      try {
        n.stop(t + 0.06);
      } catch {
        // already stopped
      }
    }
    window.setTimeout(() => this.out.disconnect(), 400);
  }
}

// Body percussion, synthesised: stomp (a low thump), clap (a bright noise
// burst), snap (a short, high click) and drum (a tom).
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
