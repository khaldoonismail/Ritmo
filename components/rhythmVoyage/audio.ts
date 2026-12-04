import { hitSample, playSample, tunedSample, type SampleSetId } from "@/lib/instrumentSamples";
import { trackSource, untrackSource } from "@/lib/liveSounds";
import { getAudioContext } from "@/lib/playNote";
import type { BackingNote, BackingVoice } from "@/lib/rhythmVoyage/backing";
import type { Lane, SoundId } from "@/lib/rhythmVoyage/rhythms";

// Rhythm Voyage's drums and backing band, on the shared AudioContext
// (lib/playNote.ts: the iPhone silent-switch fix and recovery after
// interruptions). Every drum stroke and backing note is a real recording
// (lib/instrumentSamples.ts, credited in lib/rhythmVoyage/sounds.ts); a drum
// whose recording hasn't loaded yet is synthesised instead, so a stroke is
// never silent. Everything is scheduled ahead on the audio clock, never
// with timers. Each take gets its own bus, so stopping silences at once.

// How loud each backing voice is: about 10-12 dB under the drums (measured
// on the files: every recording shares one loudness).
const VOICE_GAIN: Record<BackingVoice, number> = { bass: 0.5, guitar: 0.35, psaltery: 0.6, sitar: 0.45, balafon: 0.55, koto: 0.55 };
// Each drum's recordings, evened out to one loudness, then this (peaks stay
// under 0.8 after the bus).
const DRUM_GAIN = 1.2;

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
  private band: GainNode;
  private alt = 0; // alternates between a drum's two recordings of one stroke

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = 0.9;
    this.out.connect(ctx.destination);
    this.band = ctx.createGain();
    this.band.gain.value = 1;
    this.band.connect(this.out);
  }

  private closed = false;

  private track(n: AudioScheduledSourceNode) {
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
  }

  // How many of this bus's sounds are still scheduled or playing.
  get pending(): number {
    return this.live.size;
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

  // One recorded hit; false if it hasn't loaded.
  private hit(set: SampleSetId, name: string, at: number, gain: number, rate = 1): boolean {
    const n = playSample(this.ctx, this.out, hitSample(set, name), at, { gain: gain * DRUM_GAIN, rate });
    if (n) this.track(n);
    return !!n;
  }

  // One stroke of an instrument, recorded. `soft` = a quieter (ghost) stroke.
  // Returns false if its recording isn't ready (the synth plays instead).
  private recorded(sound: SoundId, lane: Lane, at: number, v: number): boolean {
    const low = lane === "low";
    const two = (this.alt++ % 2) + 1;
    switch (sound) {
      case "darbuka":
        return this.hit("darbuka", low ? `dum${two}` : `tak${two}`, at, low ? v : 0.8 * v);
      case "riq":
        if (!low) return this.hit("riq", "tak", at, 0.75 * v);
        if (!hitSample("riq", "tak")) return false;
        this.hit("riq", "tak", at, 0.3 * v); // the jingles answer the skin
        return this.hit("riq", "dum", at, v);
      case "daff":
        return this.hit("daff", low ? "dum" : "tek", at, low ? v : 0.85 * v);
      case "claves":
        return this.hit("claves", `hit${two}`, at, 0.8 * v);
      case "paila":
        return this.hit("paila", lane === "high" ? "rim" : low ? "low" : "high", at, 0.85 * v);
      case "bass": {
        const s = tunedSample("bass", 40); // E2, as the synth played
        const n = playSample(this.ctx, this.out, s, at, { gain: 1.3 * v, rate: s?.rate, seconds: 0.6, release: 0.15 });
        if (n) this.track(n);
        return !!n;
      }
      case "kit":
        if (low) return this.hit("kit", "kick", at, v);
        if (!hitSample("kit", "hat")) return false;
        this.hit("kit", "hat", at, 0.35 * v);
        return this.hit("kit", "snare", at, 0.75 * v);
      case "surdo":
        // one recorded surdo, tuned a minor third higher for the answering drum
        return this.hit("surdo", "hit", at, v, lane === "high" ? Math.pow(2, 3 / 12) : 1);
      case "taiko":
        return this.hit("taiko", lane === "high" ? "ka" : "don", at, lane === "high" ? 0.7 * v : v);
      case "bell":
        return this.hit("bell", lane === "high" ? "high" : "low", at, 0.7 * v);
      case "tabla":
        // dha / dhin: the bayan's stroke with the dayan's ringing tun; tin / ta: na alone
        if (!low) return this.hit("tabla", "na", at, 0.85 * v);
        if (!hitSample("tabla", "ke")) return false;
        this.hit("tabla", "ke", at, 0.8 * v);
        return this.hit("tabla", "tun", at, v);
    }
    return false;
  }

  stroke(sound: SoundId, lane: Lane, at: number, soft = false) {
    const v = soft ? 0.5 : 1;
    if (this.recorded(sound, lane, at, v)) return;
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

  // One cycle of the optional backing band (lib/rhythmVoyage/backing.ts),
  // from `from` (context time), `step` seconds per step. A note whose
  // recording hasn't loaded yet is left out (the drums carry on).
  backing(notes: BackingNote[], from: number, step: number) {
    for (const n of notes) {
      const s = tunedSample(n.voice, n.midi);
      if (!s) continue;
      const at = from + n.step * step + (n.strum ?? 0) * 0.014;
      const src = playSample(this.ctx, this.band, s, at, { gain: n.gain * VOICE_GAIN[n.voice], rate: s.rate, seconds: Math.max(0.12, n.len * step), release: n.voice === "sitar" ? 0.4 : 0.12 });
      if (src) this.track(src);
    }
  }

  // Silences everything still waiting to play, fading over `fade` seconds
  // (a short fade for Stop; a longer one when a round ends, so the band's
  // last notes don't click off). Nothing scheduled is left on the clock.
  cancel(fade = 0.03) {
    if (this.closed) return;
    this.closed = true;
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setValueAtTime(this.out.gain.value, now);
    this.out.gain.linearRampToValueAtTime(0, now + fade);
    for (const n of this.live) {
      untrackSource(n);
      try {
        n.stop(now + fade + 0.01);
      } catch {
        // already stopped
      }
    }
    this.live.clear();
    const out = this.out;
    setTimeout(() => out.disconnect(), fade * 1000 + 270);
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
