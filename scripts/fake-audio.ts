// A fake Web Audio clock for the automated checks (no sound, no browser).
//
// It keeps every source node a game starts (recordings, oscillators,
// noise) with its start and stop times, so a check can move the clock on
// and ask what is still waiting to play or still playing: after a stop,
// that must be nothing. Also fakes fetch + decoding, so the recorded
// instruments (lib/instrumentSamples.ts) "load" and their code path is the
// one that runs.
//
// Import this first: it sets globalThis.window.

/* eslint-disable @typescript-eslint/no-explicit-any */

class FakeParam {
  value: number;
  constructor(v = 1) {
    this.value = v;
  }
  setValueAtTime(v: number) {
    this.value = v;
    return this;
  }
  linearRampToValueAtTime() {
    return this;
  }
  exponentialRampToValueAtTime() {
    return this;
  }
  setTargetAtTime() {
    return this;
  }
  cancelScheduledValues() {
    return this;
  }
}

class FakeNode {
  connect(n: unknown) {
    return n;
  }
  disconnect() {}
}

export class FakeBuffer {
  readonly sampleRate: number;
  readonly length: number;
  readonly numberOfChannels = 1;
  private data: Float32Array;
  constructor(length: number, sampleRate: number) {
    this.sampleRate = sampleRate;
    this.length = length;
    this.data = new Float32Array(length);
  }
  get duration() {
    return this.length / this.sampleRate;
  }
  getChannelData() {
    return this.data;
  }
}

export class FakeSource extends FakeNode {
  startAt: number | null = null;
  offset = 0;
  stopAt = Infinity;
  ended = false;
  buffer: FakeBuffer | null = null;
  playbackRate = new FakeParam(1);
  frequency = new FakeParam(440);
  detune = new FakeParam(0);
  type = "sine";
  onended: (() => void) | null = null;
  private listeners: (() => void)[] = [];
  constructor(private ctx: FakeAudioContext) {
    super();
  }
  start(at = 0, offset = 0) {
    if (this.startAt !== null) throw new Error("InvalidStateError: started twice");
    this.startAt = Math.max(at, this.ctx.currentTime);
    this.offset = offset;
    this.ctx.sources.push(this);
  }
  stop(at = 0) {
    if (this.startAt === null) throw new Error("InvalidStateError: stop before start");
    // as in Web Audio, a later call replaces the stop time
    this.stopAt = Math.max(at, this.ctx.currentTime);
  }
  addEventListener(type: string, f: () => void) {
    if (type === "ended") this.listeners.push(f);
  }
  // when it falls silent: its stop time, or the end of its recording
  get endAt(): number {
    const natural = this.buffer && this.startAt !== null ? this.startAt + (this.buffer.duration - this.offset) / (this.playbackRate.value || 1) : Infinity;
    // stopped before it starts: it never plays, and ends at the stop time
    if (this.startAt !== null && this.stopAt <= this.startAt) return this.stopAt;
    return Math.min(this.stopAt, natural);
  }
  fireEnded() {
    if (this.ended) return;
    this.ended = true;
    this.onended?.();
    for (const f of this.listeners) f();
  }
}

export class FakeAudioContext {
  currentTime = 0;
  readonly sampleRate = 44100;
  state = "running";
  readonly destination = new FakeNode();
  sources: FakeSource[] = [];
  createGain() {
    return Object.assign(new FakeNode(), { gain: new FakeParam(1) });
  }
  createBiquadFilter() {
    return Object.assign(new FakeNode(), { type: "lowpass", frequency: new FakeParam(350), Q: new FakeParam(1), gain: new FakeParam(0) });
  }
  createOscillator() {
    return new FakeSource(this);
  }
  createBufferSource() {
    return new FakeSource(this);
  }
  createBuffer(_ch: number, length: number, sampleRate: number) {
    return new FakeBuffer(length, sampleRate);
  }
  resume() {
    return Promise.resolve();
  }
  // Moves the clock to `t`; sources that have finished by then end.
  advance(t: number) {
    this.currentTime = Math.max(this.currentTime, t);
    for (const s of this.sources) if (!s.ended && s.endAt <= this.currentTime + 1e-6) s.fireEnded();
  }
  // Sources started and not yet finished (waiting to play, or playing).
  unfinished(): FakeSource[] {
    return this.sources.filter((s) => !s.ended);
  }
}

// ---- fake loading: every recording "decodes" to 1.5 s of sound ---------------------------------
const g = globalThis as any;
g.window = g;
g.addEventListener ??= () => {};
g.removeEventListener ??= () => {};
g.document ??= { addEventListener() {}, removeEventListener() {}, visibilityState: "visible" };
g.OfflineAudioContext = class {
  decodeAudioData(_b: ArrayBuffer, ok: (b: FakeBuffer) => void) {
    const b = new FakeBuffer(12000, 8000);
    b.getChannelData()[0] = 0.5;
    ok(b);
  }
};
g.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });

// Lets pending promise callbacks (the fake loads) run.
export const settle = () => new Promise((r) => setTimeout(r, 0));

export function asContext(c: FakeAudioContext): AudioContext {
  return c as unknown as AudioContext;
}
