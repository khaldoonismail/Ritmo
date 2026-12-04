import { getAudioContext, schedulePianoTone } from "@/lib/playNote";
import type { NoteEvent } from "@/lib/rhythmCircus/music";

// Rhythm Circus's sounds, on the shared AudioContext (lib/playNote.ts:
// iPhone silent-switch fix, recovery after interruptions). A piece is
// scheduled all at once on the audio clock through one "bus" (a gain), so
// it is steady even when the page is busy and stops at once on pause.

let noise: AudioBuffer | null = null;
function noiseBuffer(c: AudioContext): AudioBuffer {
  if (noise && noise.sampleRate === c.sampleRate) return noise;
  const b = c.createBuffer(1, Math.floor(c.sampleRate * 1.2), c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  noise = b;
  return b;
}

export class CircusBus {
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

  // The piece's notes (lib/rhythmCircus/music.ts `arrange`), from `a0`.
  // Accompaniment uses the lighter synth fallback when samples are missing.
  notes(events: NoteEvent[], a0: number, from = 0, to = Infinity) {
    for (const e of events) {
      if (e.at < from - 1e-6 || e.at >= to - 1e-6) continue;
      schedulePianoTone(this.ctx, this.bus, e.midi, a0 + e.at - from, e.dur, e.gain, e.part === "melody" ? 4 : 2);
    }
  }

  // The big drum on beat 1 (a low "boom" with a little click on top), and
  // a soft cymbal shimmer with it.
  drum(at: number, loud = 1) {
    const c = this.ctx;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.5 * loud, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.28);
    g.connect(this.bus);
    const o = c.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(150, at);
    o.frequency.exponentialRampToValueAtTime(58, at + 0.2);
    o.connect(g);
    o.start(at);
    o.stop(at + 0.3);
    this.track(o);
    const t = c.createOscillator();
    const tg = c.createGain();
    t.frequency.setValueAtTime(1400, at);
    tg.gain.setValueAtTime(0.0001, at);
    tg.gain.exponentialRampToValueAtTime(0.08 * loud, at + 0.002);
    tg.gain.exponentialRampToValueAtTime(0.0001, at + 0.035);
    t.connect(tg);
    tg.connect(this.bus);
    t.start(at);
    t.stop(at + 0.05);
    this.track(t);
    this.cymbal(at, 0.5 * loud);
  }

  cymbal(at: number, loud = 1) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer(c);
    const f = c.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = 6000;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.12 * loud, at + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
    src.connect(f);
    f.connect(g);
    g.connect(this.bus);
    src.start(at);
    src.stop(at + 0.55);
    this.track(src);
  }

  // The crowd cheering: a swell of filtered noise with a flutter.
  cheer(at: number, seconds = 1.6) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer(c);
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 1300;
    f.Q.value = 0.6;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.16, at + 0.25);
    g.gain.setValueAtTime(0.16, at + seconds * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    const lfo = c.createOscillator();
    const lg = c.createGain();
    lfo.frequency.value = 7;
    lg.gain.value = 0.05;
    lfo.connect(lg);
    lg.connect(g.gain);
    src.connect(f);
    f.connect(g);
    g.connect(this.bus);
    src.start(at);
    src.stop(at + seconds + 0.05);
    lfo.start(at);
    lfo.stop(at + seconds + 0.05);
    this.track(src);
    this.track(lfo);
  }

  // A comic stumble: a falling slide whistle and a bump.
  stumble(at: number) {
    const c = this.ctx;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(900, at);
    o.frequency.exponentialRampToValueAtTime(220, at + 0.55);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.12, at + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.6);
    o.connect(g);
    g.connect(this.bus);
    o.start(at);
    o.stop(at + 0.62);
    this.track(o);
    this.drum(at + 0.6, 0.6);
  }

  // Silences everything this bus still has to play.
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

// A tap on the big drum (Find Beat 1), played the moment the child taps.
export function playDrumTap(kind: "perfect" | "good" | "off"): void {
  const c = getAudioContext();
  if (!c) return;
  if (c.state !== "running") c.resume().catch(() => {});
  const at = c.currentTime + 0.005;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = "sine";
  if (kind === "off") {
    o.frequency.setValueAtTime(320, at);
    o.frequency.exponentialRampToValueAtTime(260, at + 0.1);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.12, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.12);
  } else {
    o.frequency.setValueAtTime(kind === "perfect" ? 170 : 150, at);
    o.frequency.exponentialRampToValueAtTime(60, at + 0.2);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.45, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.26);
  }
  o.connect(g);
  g.connect(c.destination);
  o.start(at);
  o.stop(at + 0.3);
}
