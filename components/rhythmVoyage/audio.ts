import { getAudioContext } from "@/lib/playNote";
import type { Lane, SoundId } from "@/lib/rhythmVoyage/rhythms";
import type { Backing } from "@/lib/rhythmVoyage/sounds";

// Rhythm Voyage's drums, all synthesised on the shared AudioContext
// (lib/playNote.ts: the iPhone silent-switch fix and recovery after
// interruptions). Everything is scheduled ahead on the audio clock, never
// with timers. Each take gets its own bus, so stopping silences at once.

let noise: AudioBuffer | null = null;
function noiseBuffer(c: AudioContext): AudioBuffer {
  if (noise && noise.sampleRate === c.sampleRate) return noise;
  const b = c.createBuffer(1, Math.floor(c.sampleRate * 0.6), c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  noise = b;
  return b;
}

export class VoyageBus {
  readonly ctx: AudioContext;
  private out: GainNode;
  private live = new Set<AudioScheduledSourceNode>();
  private drone: { nodes: AudioScheduledSourceNode[]; gain: GainNode } | null = null;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = 0.9;
    this.out.connect(ctx.destination);
  }

  private track(n: AudioScheduledSourceNode) {
    this.live.add(n);
    n.onended = () => this.live.delete(n);
  }

  // An oscillator with an envelope: freq (Hz, or [start, end] gliding over `glide` s).
  private tone(at: number, type: OscillatorType, freq: number | [number, number], peak: number, decay: number, glide = 0.08) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = type;
    if (Array.isArray(freq)) {
      o.frequency.setValueAtTime(freq[0], at);
      o.frequency.exponentialRampToValueAtTime(freq[1], at + glide);
    } else o.frequency.setValueAtTime(freq, at);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    o.connect(g);
    g.connect(this.out);
    o.start(at);
    o.stop(at + decay + 0.05);
    this.track(o);
  }

  // Filtered noise: a slap, a click, jingles.
  private hiss(at: number, type: BiquadFilterType, freq: number, q: number, peak: number, decay: number) {
    const c = this.ctx;
    const s = c.createBufferSource();
    s.buffer = noiseBuffer(c);
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    s.connect(f);
    f.connect(g);
    g.connect(this.out);
    s.start(at);
    s.stop(at + decay + 0.05);
    this.track(s);
  }

  // One stroke of an instrument. `soft` = a quieter (ghost) stroke.
  stroke(sound: SoundId, lane: Lane, at: number, soft = false) {
    const v = soft ? 0.5 : 1;
    const low = lane === "low";
    switch (sound) {
      case "darbuka":
        if (low) {
          this.tone(at, "sine", [150, 78], 0.75 * v, 0.42, 0.06);
          this.hiss(at, "lowpass", 400, 0.7, 0.18 * v, 0.06);
        } else {
          this.hiss(at, "bandpass", 3600, 1.2, 0.5 * v, 0.06);
          this.tone(at, "triangle", 1180, 0.16 * v, 0.07);
        }
        return;
      case "riq":
        if (low) this.tone(at, "sine", [230, 150], 0.5 * v, 0.22, 0.05);
        else this.tone(at, "triangle", 900, 0.12 * v, 0.05);
        this.hiss(at, "highpass", 6500, 0.6, (low ? 0.12 : 0.3) * v, 0.16);
        return;
      case "daff":
        if (low) {
          this.tone(at, "sine", [120, 70], 0.7 * v, 0.5, 0.08);
          this.hiss(at, "lowpass", 600, 0.6, 0.14 * v, 0.05);
        } else this.hiss(at, "bandpass", 2400, 1.4, 0.5 * v, 0.07);
        return;
      case "claves":
        this.tone(at, "sine", 2500, 0.5 * v, 0.09);
        this.tone(at, "sine", 3900, 0.12 * v, 0.04);
        return;
      case "paila":
        if (lane === "high") {
          this.hiss(at, "bandpass", 3000, 2, 0.4 * v, 0.05);
          return;
        }
        this.tone(at, "triangle", [420, 360], 0.42 * v, 0.28, 0.05);
        this.tone(at, "sine", [210, 180], 0.35 * v, 0.3, 0.05);
        this.hiss(at, "bandpass", 1800, 1.5, 0.12 * v, 0.05);
        return;
      case "bass":
        this.tone(at, "triangle", 82.4, 0.55 * v, 0.45);
        this.tone(at, "sine", 164.8, 0.2 * v, 0.25);
        return;
      case "kit":
        if (low) this.tone(at, "sine", [130, 48], 0.9 * v, 0.32, 0.09);
        else {
          this.hiss(at, "highpass", 1500, 0.7, 0.42 * v, 0.14);
          this.tone(at, "triangle", 190, 0.22 * v, 0.1);
        }
        return;
      case "surdo":
        this.tone(at, "sine", low ? [85, 52] : [115, 78], 0.85 * v, 0.6, 0.12);
        this.hiss(at, "lowpass", 300, 0.6, 0.15 * v, 0.05);
        return;
      case "taiko":
        if (lane === "high") {
          this.hiss(at, "bandpass", 2800, 1.5, 0.4 * v, 0.05);
          return;
        }
        this.tone(at, "sine", [105, 58], 0.9 * v, 0.75, 0.14);
        this.hiss(at, "lowpass", 250, 0.5, 0.22 * v, 0.08);
        return;
      case "bell":
        this.tone(at, "sine", 1320, 0.32 * v, 0.6);
        this.tone(at, "sine", 3480, 0.1 * v, 0.3);
        this.hiss(at, "highpass", 5000, 0.8, 0.06 * v, 0.02);
        return;
      case "tabla":
        // dha / dhin: the low drum's bending boom with the high ring; tin / ta: the ring alone
        if (low) this.tone(at, "sine", [95, 140], 0.55 * v, 0.5, 0.18);
        this.tone(at, "sine", 523, 0.32 * v, low ? 0.45 : 0.3);
        this.tone(at, "sine", 1046, 0.08 * v, 0.2);
        return;
    }
  }

  // The count-in / metronome: a soft woodblock tock (lower on the first beat).
  click(at: number, accent: boolean, loud = 1) {
    this.tone(at, "sine", accent ? 1250 : 980, (accent ? 0.26 : 0.16) * loud, 0.05);
  }

  // The optional backing drone, from `at` until stop().
  startDrone(b: Backing, at: number) {
    this.stopDrone(at);
    const c = this.ctx;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.06, at + 1.2);
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = b.colour === "bright" ? 1600 : b.colour === "hollow" ? 700 : 1000;
    f.connect(gain);
    gain.connect(this.out);
    const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
    const nodes: AudioScheduledSourceNode[] = [];
    for (const [m, type, det] of [
      [b.root, "sawtooth", -4],
      [b.root, "sawtooth", 4],
      [b.root + b.above, b.colour === "hollow" ? "square" : "triangle", 0],
      [b.root + 12, "sine", 0],
    ] as [number, OscillatorType, number][]) {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = hz(m);
      o.detune.value = det;
      const g = c.createGain();
      g.gain.value = type === "sine" ? 0.5 : 0.35;
      o.connect(g);
      g.connect(f);
      o.start(at);
      nodes.push(o);
    }
    this.drone = { nodes, gain };
  }

  stopDrone(at = this.ctx.currentTime) {
    if (!this.drone) return;
    const { nodes, gain } = this.drone;
    gain.gain.cancelScheduledValues(at);
    gain.gain.setValueAtTime(gain.gain.value || 0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
    nodes.forEach((n) => {
      try {
        n.stop(at + 0.35);
      } catch {
        // already stopped
      }
    });
    this.drone = null;
  }

  // Silences everything still waiting to play.
  cancel() {
    const now = this.ctx.currentTime;
    this.stopDrone(now);
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setValueAtTime(this.out.gain.value, now);
    this.out.gain.linearRampToValueAtTime(0, now + 0.03);
    for (const n of this.live) {
      try {
        n.stop(now + 0.04);
      } catch {
        // already stopped
      }
    }
    this.live.clear();
    const out = this.out;
    window.setTimeout(() => out.disconnect(), 300);
  }
}

// A tap's own sound, played at once (the drum the child chose).
export function playTap(sound: SoundId, lane: Lane) {
  const c = getAudioContext();
  if (!c) return;
  if (c.state !== "running") c.resume().catch(() => {});
  const bus = new VoyageBus(c);
  bus.stroke(sound, lane, c.currentTime + 0.003);
  window.setTimeout(() => bus.cancel(), 1500);
}
