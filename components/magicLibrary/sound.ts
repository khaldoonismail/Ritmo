import { playSample, tunedSample } from "@/lib/instrumentSamples";
import { trackSource, untrackSource } from "@/lib/liveSounds";
import { schedulePianoTone } from "@/lib/playNote";
import type { HearExample } from "@/lib/magicLibrary/hearIt";

// Magic Library's Hear It sounds, on the shared AudioContext (lib/playNote.ts:
// the iPhone silent-switch fix, recovery after interruptions). Each example
// plays on its real recording (marimba or recorder, credited on the Credits
// page); until a file has loaded, that note plays on the piano so nothing is
// silent. One bus per play: a new play, Pause, Exit, another question or
// leaving the page cancels it, and every sound stops at once.

// The recordings share one loudness; 2.2 matches the piano's level
// (as in Rainbow Stage).
const LEVEL = 2.2;

export class HearBus {
  readonly ctx: AudioContext;
  private out: GainNode;
  private live = new Set<AudioScheduledSourceNode>();
  private closed = false;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.connect(ctx.destination);
  }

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

  // Schedules the whole example from `start` (context time).
  play(ex: HearExample, start = this.ctx.currentTime + 0.08): number {
    if (this.closed) return 0;
    let end = start;
    for (const n of ex.notes) {
      const at = start + n.at;
      const s = tunedSample(ex.set, n.midi);
      const src = s ? playSample(this.ctx, this.out, s, at, { gain: LEVEL * n.gain, rate: s.rate, seconds: n.dur, release: Math.min(0.06, n.dur / 3) }) : null;
      if (src) this.track(src);
      else schedulePianoTone(this.ctx, this.out, n.midi, at, n.dur, n.gain, 4, this.track);
      end = Math.max(end, at + n.dur);
    }
    return end;
  }

  get liveCount(): number {
    return this.live.size;
  }

  // Stops everything at once (a 30 ms fade so it doesn't click).
  cancel(fade = 0.03): void {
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
    setTimeout(() => out.disconnect(), fade * 1000 + 300);
  }
}
