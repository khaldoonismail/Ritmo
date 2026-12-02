import { getAudioContext, schedulePianoTone } from "@/lib/playNote";

// Beat Bakery's sounds, all on the shared AudioContext (lib/playNote.ts:
// iPhone silent-switch fix, recovery after interruptions). A bake is
// scheduled ahead on the audio clock, never with timers, so the rhythm is
// steady: the click count-in, then each note as a woodblock "tok" with a
// soft tone held for the note's length (so a half note sounds longer than
// a quarter). Each bake gets its own bus, so Pause silences it at once.

export class BakeBus {
  readonly ctx: AudioContext;
  private bus: GainNode;
  private live = new Set<AudioScheduledSourceNode>();

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.bus = ctx.createGain();
    this.bus.gain.value = 1;
    this.bus.connect(ctx.destination);
  }

  private track(n: AudioScheduledSourceNode) {
    this.live.add(n);
    n.onended = () => this.live.delete(n);
  }

  private blip(at: number, freq: number, peak: number, length: number, type: OscillatorType = "sine", endFreq?: number) {
    const c = this.ctx;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    g.connect(this.bus);
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, at + length * 0.8);
    o.connect(g);
    o.start(at);
    o.stop(at + length + 0.03);
    this.track(o);
  }

  // Count-in click: a light tick, a low drum on the first beat of a bar.
  click(at: number, accent: boolean) {
    if (accent) {
      this.blip(at, 190, 0.3, 0.16, "sine", 95);
      this.blip(at, 1500, 0.1, 0.04);
    } else this.blip(at, 1700, 0.16, 0.05);
  }

  // One note of the rhythm: a woodblock tok, plus a soft held tone.
  note(at: number, seconds: number) {
    this.blip(at, 820, 0.3, 0.06, "triangle", 700);
    this.blip(at, 1640, 0.09, 0.03);
    schedulePianoTone(this.ctx, this.bus, 67, at, Math.max(0.12, seconds * 0.9), 0.55, 3);
  }

  cancel() {
    const now = this.ctx.currentTime;
    this.bus.gain.cancelScheduledValues(now);
    this.bus.gain.setValueAtTime(this.bus.gain.value, now);
    this.bus.gain.linearRampToValueAtTime(0, now + 0.03);
    for (const n of this.live) {
      try {
        n.stop(now + 0.04);
      } catch {
        // already stopped
      }
    }
    this.live.clear();
    const bus = this.bus;
    window.setTimeout(() => bus.disconnect(), 200);
  }
}

// Quick feedback, played the moment the child taps:
//   pop     a piece lands on the tray
//   bounce  a soft "boing" (it doesn't fit)
//   ding    a right answer
export function playTap(kind: "pop" | "bounce" | "ding"): void {
  const c = getAudioContext();
  if (!c) return;
  if (c.state !== "running") c.resume().catch(() => {});
  const at = c.currentTime + 0.005;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = "sine";
  if (kind === "bounce") {
    o.frequency.setValueAtTime(260, at);
    o.frequency.linearRampToValueAtTime(190, at + 0.12);
    o.frequency.linearRampToValueAtTime(240, at + 0.24);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.12, at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
  } else if (kind === "pop") {
    o.frequency.setValueAtTime(420, at);
    o.frequency.exponentialRampToValueAtTime(900, at + 0.05);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.13, at + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.11);
  } else {
    o.frequency.setValueAtTime(1318.5, at);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.1, at + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.25);
  }
  o.connect(g);
  g.connect(c.destination);
  o.start(at);
  o.stop(at + 0.34);
}
