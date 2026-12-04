import { INSTRUMENT_SAMPLE_DIR, SAMPLE_SETS as SETS, type HitSet, type SampleSetId, type TunedSet } from "@/lib/sampleSets";

const SAMPLE_SETS: Record<SampleSetId, TunedSet | HitSet> = SETS;

// Recorded instruments for the games (drums, recorder, xylophone, bass,
// guitar…), from CC0 and MIT sources; see public/sounds/instruments/CREDITS.md.
// The files are short mono MP3s, made by scripts/instrument-samples/build.py,
// which also measured each tuned note's pitch (lib/sampleSets.ts).
//
// Like the piano (lib/pianoSamples.ts): a game loads only the sets it needs
// (preloadSampleSets), decoding on an OfflineAudioContext so nothing wakes
// the shared AudioContext before a tap. Until a sample is ready, or if it
// fails, the caller gets null and plays its synthesised sound instead.
//
// MP3 decoders differ in how much silence they leave at the start (the
// encoder's delay; some browsers remove it, some don't). For a rhythm game
// that matters, so every buffer's real start is found once, after decoding
// (the first sample above -40 dB of its peak, less 2 ms), and playback
// begins there.

export type { SampleSetId } from "@/lib/sampleSets";

export interface LoadedSample {
  buffer: AudioBuffer;
  offset: number; // seconds into the buffer where the sound starts
}

type Entry = { buffer: AudioBuffer | null; offset: number; failed: boolean };
const entries = new Map<string, Entry>();
let decoder: BaseAudioContext | null = null;

function getDecoder(): BaseAudioContext | null {
  if (decoder) return decoder;
  const w = window as unknown as { OfflineAudioContext?: typeof OfflineAudioContext; webkitOfflineAudioContext?: typeof OfflineAudioContext };
  const Ctor = w.OfflineAudioContext || w.webkitOfflineAudioContext;
  if (!Ctor) return null;
  try {
    decoder = new Ctor(1, 1, 44100);
  } catch {
    decoder = null;
  }
  return decoder;
}

// Callback form: older Safari has no promise-returning decodeAudioData.
function decode(c: BaseAudioContext, bytes: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise((resolve, reject) => {
    try {
      const p = c.decodeAudioData(bytes, resolve, reject) as Promise<AudioBuffer> | undefined;
      p?.catch?.(reject);
    } catch (e) {
      reject(e);
    }
  });
}

// Where the sound really starts (see the note at the top).
export function soundStart(data: Float32Array, sampleRate: number): number {
  let peak = 0;
  for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  if (peak === 0) return 0;
  const thr = peak * 0.01; // -40 dB
  for (let i = 0; i < data.length; i++) if (Math.abs(data[i]) > thr) return Math.max(0, i / sampleRate - 0.002);
  return 0;
}

function load(file: string): Entry {
  let e = entries.get(file);
  if (e) return e;
  e = { buffer: null, offset: 0, failed: false };
  entries.set(file, e);
  const entry = e;
  fetch(`${INSTRUMENT_SAMPLE_DIR}/${file}`)
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .then((b) => {
      const c = getDecoder();
      if (!b || !c) throw new Error("no sample");
      return decode(c, b);
    })
    .then((buffer) => {
      entry.offset = soundStart(buffer.getChannelData(0), buffer.sampleRate);
      entry.buffer = buffer;
    })
    .catch(() => {
      entry.failed = true;
    });
  return entry;
}

export function filesOf(id: SampleSetId): string[] {
  const s = SAMPLE_SETS[id];
  return s.kind === "tuned" ? s.notes.map((n) => n.file) : Object.values(s.hits);
}

// Starts loading these sets (call when a game page opens, or when the
// child picks an instrument). Each file is fetched once per visit.
export function preloadSampleSets(ids: SampleSetId[]): void {
  if (typeof window === "undefined" || typeof fetch === "undefined") return;
  for (const id of ids) for (const f of filesOf(id)) load(f);
}

// The recording for `midi` in a tuned set: the nearest note, and the rate
// that plays it at exactly `midi` (its measured tuning corrected).
export function nearestTuned(id: SampleSetId, midi: number): { file: string; sampleMidi: number; rate: number } {
  const s = SAMPLE_SETS[id];
  if (s.kind !== "tuned") throw new Error(`${id} is not a tuned set`);
  let best = s.notes[0];
  for (const n of s.notes) if (Math.abs(n.midi - midi) < Math.abs(best.midi - midi)) best = n;
  const cents = 100 * (midi - best.midi) - best.cents;
  return { file: best.file, sampleMidi: best.midi, rate: Math.pow(2, cents / 1200) };
}

export function tunedSample(id: SampleSetId, midi: number): (LoadedSample & { rate: number }) | null {
  const n = nearestTuned(id, midi);
  const e = entries.get(n.file);
  return e?.buffer ? { buffer: e.buffer, offset: e.offset, rate: n.rate } : null;
}

export function hitSample(id: SampleSetId, name: string): LoadedSample | null {
  const s = SAMPLE_SETS[id];
  if (s.kind !== "perc") throw new Error(`${id} is not a percussion set`);
  const file = s.hits[name];
  if (!file) throw new Error(`${id} has no hit ${name}`);
  const e = entries.get(file);
  return e?.buffer ? { buffer: e.buffer, offset: e.offset } : null;
}

export function setReady(id: SampleSetId): boolean {
  return filesOf(id).every((f) => !!entries.get(f)?.buffer);
}

// Plays a loaded sample at `at` (context time) on `dest`: `gain`, playback
// `rate`, and optionally cut after `seconds` with a short release. Returns
// the source node (so a game can stop it), or null with no sample.
export function playSample(
  c: BaseAudioContext,
  dest: AudioNode,
  s: LoadedSample | null,
  at: number,
  opts: { gain?: number; rate?: number; seconds?: number; release?: number } = {}
): AudioBufferSourceNode | null {
  if (!s) return null;
  const rate = opts.rate ?? 1;
  const src = c.createBufferSource();
  src.buffer = s.buffer;
  // Set directly (not automated): older Safari is unreliable with playbackRate automation.
  src.playbackRate.value = rate;
  const g = c.createGain();
  const peak = opts.gain ?? 1;
  const natural = (s.buffer.duration - s.offset) / rate;
  const len = opts.seconds !== undefined ? Math.min(Math.max(0.05, opts.seconds), natural) : natural;
  const rel = Math.min(opts.release ?? 0.08, len / 2);
  g.gain.setValueAtTime(peak, at);
  g.gain.setValueAtTime(peak, at + len - rel);
  g.gain.linearRampToValueAtTime(0, at + len);
  src.connect(g);
  g.connect(dest);
  src.start(at, s.offset);
  src.stop(at + len + 0.02);
  src.onended = () => {
    src.disconnect();
    g.disconnect();
  };
  return src;
}

// For the automated checks only.
export function samplesReadyCount(): number {
  let n = 0;
  for (const e of entries.values()) if (e.buffer) n++;
  return n;
}
export function resetSamplesForTest(): void {
  entries.clear();
  decoder = null;
}
