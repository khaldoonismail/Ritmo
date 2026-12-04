import type { Rhythm, StopId } from "./rhythms";

// Rhythm Voyage's optional backing: a small band, played on recorded
// instruments (lib/instrumentSamples.ts), that follows the rhythm cycle by
// cycle. Composed for Ritmo; each region gets a part in its own musical
// language, not Western chords everywhere:
//
//   * Arab world and Turkey: no chords. A double bass on the Dum strokes and
//     a short repeating melodic figure (a lazma) on a plucked psaltery (the
//     closest free recording to a qanun), in a maqam with no quarter tones:
//     Hijaz (Egypt, Turkey's Hicaz), Kurd (the Gulf), Nahawand (Syria).
//   * India: a tanpura-style drone, plucked Pa, Sa, Sa, low Sa, round and
//     round (on a sitar's strings, the nearest free recording), no chords.
//   * West Africa: an interlocking balafon ostinato (pentatonic).
//   * Japan: a koto ostinato in hirajoshi, the koto's standard tuning.
//   * Cuba, Brazil, Argentina, Jamaica and the USA: bass and a guitar chord
//     pattern in the style of the rhythm (tresillo, samba, tango marcato,
//     reggae skank, rock eighths).
//
// Everything is in steps of the rhythm (fractions allowed), so it stays in
// time at any tempo. Pure data, checked by npm run check:rhythm-voyage.

export type BackingVoice = "bass" | "guitar" | "psaltery" | "sitar" | "balafon" | "koto";

export interface BackingNote {
  voice: BackingVoice;
  midi: number;
  step: number; // when, in the rhythm's steps from the cycle's start
  len: number; // how long, in steps
  gain: number; // 0..1, before the voice's own level
  strum?: number; // 0, 1, 2… : this note's place in a strummed chord (low to high)
}

export type BackingKind = "lazma" | "tanpura" | "ostinato" | "chords";

// Scales (semitones from the tonic). None has a quarter tone.
export const MAQAM = {
  hijaz: [0, 1, 4, 5, 7, 8, 10, 12],
  kurd: [0, 1, 3, 5, 7, 8, 10, 12],
  nahawand: [0, 2, 3, 5, 7, 8, 11, 12],
} as const;
export const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16];
// The koto's standard tuning, hirajoshi (miyako-bushi scale): D E♭ G A B♭.
export const HIRAJOSHI = [0, 1, 5, 7, 8, 12, 13, 17];

type Chord = { root: number; quality: "maj" | "min" | "dom7" };
const CHORD_TONES: Record<Chord["quality"], number[]> = { maj: [0, 4, 7], min: [0, 3, 7], dom7: [0, 4, 7, 10] };

export interface StopBacking {
  kind: BackingKind;
  tonic: number; // MIDI of the home note (the bass's octave is chosen per style)
  describe: string; // for the Credits page and the settings
  maqam?: keyof typeof MAQAM;
  progression?: Chord[]; // one chord per cycle, round and round
}

const I = (r: number): Chord => ({ root: r, quality: "maj" });
const m = (r: number): Chord => ({ root: r, quality: "min" });
const V7 = (r: number): Chord => ({ root: r, quality: "dom7" });

export const STOP_BACKINGS: Record<StopId, StopBacking> = {
  egypt: { kind: "lazma", tonic: 62, maqam: "hijaz", describe: "Double bass on the Dums and a psaltery lazma in maqam Hijaz on D" },
  gulf: { kind: "lazma", tonic: 60, maqam: "kurd", describe: "Double bass on the Dums and a psaltery lazma in maqam Kurd on C" },
  syria: { kind: "lazma", tonic: 62, maqam: "nahawand", describe: "Double bass on the Dums and a psaltery lazma in maqam Nahawand on D" },
  turkey: { kind: "lazma", tonic: 64, maqam: "hijaz", describe: "Double bass on the Düms and a psaltery lazma in makam Hicaz on E" },
  india: { kind: "tanpura", tonic: 61, describe: "A tanpura-style drone: Pa, Sa, Sa, low Sa (Sa = C♯), plucked on sitar strings" },
  westafrica: { kind: "ostinato", tonic: 72, describe: "An interlocking balafon ostinato (pentatonic, on C)" },
  japan: { kind: "ostinato", tonic: 62, describe: "A koto ostinato in hirajoshi (the koto's standard tuning) on D" },
  cuba: { kind: "chords", tonic: 60, progression: [I(0), I(5), V7(7), I(0)], describe: "Bass and a tresillo guitar pattern: C, F, G7, C" },
  usa: { kind: "chords", tonic: 57, progression: [I(0), I(5), I(0), I(7)], describe: "Rock bass and guitar eighths: A, D, A, E" },
  brazil: { kind: "chords", tonic: 62, progression: [I(0), V7(7), V7(7), I(0)], describe: "Samba bass (root and fifth) and a syncopated guitar: D, A7, A7, D" },
  argentina: { kind: "chords", tonic: 57, progression: [m(0), m(5), V7(7), m(0)], describe: "Tango marcato chords on every beat (the bass is the rhythm): Am, Dm, E7, Am" },
  jamaica: { kind: "chords", tonic: 59, progression: [m(0), I(10), m(0), I(10)], describe: "Reggae bass and a guitar skank on the off-beats: Bm, A" },
};

// The rhythm's counted beats, as step positions.
function beatSteps(r: Rhythm): number[] {
  const out: number[] = [];
  let s = 0;
  for (const g of r.groups) {
    out.push(s);
    s += g;
  }
  return out;
}

// An eighth-note grid over the cycle (in steps).
function eighthGrid(r: Rhythm): number[] {
  const steps = r.pattern.length;
  const perEighth = r.unit === 16 ? 2 : r.unit === 8 ? 1 : 0.5;
  const out: number[] = [];
  for (let s = 0; s < steps - 1e-9; s += perEighth) out.push(s);
  return out;
}

// A guitar voicing: each chord tone once, between G3 and F♯4, low to high.
export function voicing(tonic: number, c: Chord): number[] {
  return CHORD_TONES[c.quality]
    .map((t) => {
      const pc = (((tonic + c.root + t) % 12) + 12) % 12;
      let v = 55 + ((pc - 55 % 12 + 12) % 12);
      if (v > 66) v -= 12;
      return v;
    })
    .sort((a, b) => a - b);
}
// The bass note: the chord's root, from E2 to E♭3 (a double bass's home).
export const bassOf = (tonic: number, root: number) => 40 + ((((tonic + root - 40) % 12) + 12) % 12);

// The lazma: two cycles, call and answer, as scale degrees (null = a breath).
const LAZMA: (number | null)[][] = [
  [4, 3, 2, 3, 2, 1, 0, null],
  [0, 1, 2, 3, 4, 3, 2, 1],
];

export function backingFor(r: Rhythm, cycle: number): BackingNote[] {
  const b = STOP_BACKINGS[r.stop];
  const steps = r.pattern.length;
  const beats = beatSteps(r);
  const beatLen = steps / beats.length;
  const out: BackingNote[] = [];

  if (b.kind === "lazma") {
    const scale = MAQAM[b.maqam!];
    // the bass: tonic on each Dum, the fifth below on a Dum in the second half
    const dums = [...r.pattern].map((ch, i) => (ch === "D" ? i : -1)).filter((i) => i >= 0);
    dums.forEach((at, k) => {
      const next = k + 1 < dums.length ? dums[k + 1] : steps;
      const low = b.tonic - 24 + (at >= steps / 2 && k > 0 ? -5 : 0);
      out.push({ voice: "bass", midi: low, step: at, len: Math.min(next - at, beatLen * 1.5), gain: 0.9 });
    });
    // the lazma, an octave above the tonic, on the eighth-note grid
    const grid = eighthGrid(r);
    const phrase = LAZMA[cycle % 2];
    // The figure is 8 notes; on a longer grid (9/8, 10/8) a note is held
    // over two grid points, on a shorter one (2/4 in sixteenths) every
    // other note is left out.
    const gridStep = grid.length > 1 ? grid[1] - grid[0] : 1;
    let last: BackingNote | null = null;
    let lastIdx = -1;
    grid.forEach((at, i) => {
      const idx = Math.floor((i * phrase.length) / grid.length);
      if (idx === lastIdx && last) {
        last.len += gridStep;
        return;
      }
      lastIdx = idx;
      const deg = phrase[idx];
      if (deg === null) {
        last = null;
        return;
      }
      last = { voice: "psaltery", midi: b.tonic + 12 + scale[deg], step: at, len: gridStep, gain: i === 0 ? 0.8 : 0.62 };
      out.push(last);
    });
    return out;
  }

  if (b.kind === "tanpura") {
    // Pa, Sa', Sa', low Sa — one pluck every two beats, round and round
    const plucks = [b.tonic - 5, b.tonic, b.tonic, b.tonic - 12];
    const every = Math.max(1, Math.round(2 * beatLen));
    for (let s = 0, k = 0; s < steps - 1e-9; s += every, k++) out.push({ voice: "sitar", midi: plucks[k % 4], step: s, len: every * 2, gain: k % 4 === 3 ? 0.9 : 0.7 });
    return out;
  }

  if (b.kind === "ostinato" && r.stop === "westafrica") {
    // two balafon hands interlocking over 12 eighths: low hand on the beats, high hand between
    const P = PENTATONIC;
    const low = cycle % 2 === 0 ? [0, 3, 1, 3] : [0, 3, 2, 1]; // degrees on each counted beat
    const high = cycle % 2 === 0 ? [[2, 4], [5, 4], [3, 2], [4, 2]] : [[2, 4], [5, 6], [4, 3], [2, 1]];
    beats.forEach((at, k) => {
      out.push({ voice: "balafon", midi: b.tonic + P[low[k % 4]], step: at, len: beatLen / 3, gain: 0.85 });
      const [h1, h2] = high[k % 4];
      out.push({ voice: "balafon", midi: b.tonic + P[h1], step: at + beatLen / 3, len: beatLen / 3, gain: 0.55 });
      out.push({ voice: "balafon", midi: b.tonic + P[h2], step: at + (2 * beatLen) / 3, len: beatLen / 3, gain: 0.6 });
    });
    return out;
  }

  if (b.kind === "ostinato") {
    // koto: a figure on the beats, falling back to the tonic every bar
    const figure = cycle % 2 === 0 ? [0, 2, 3, 2, 4, 3, 2, 1, 2, 1, 0, null] : [0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0, null];
    beats.forEach((at, k) => {
      const deg = figure[k % figure.length];
      if (deg === null) return;
      out.push({ voice: "koto", midi: b.tonic + HIRAJOSHI[deg], step: at, len: beatLen, gain: k % 4 === 0 ? 0.8 : 0.6 });
    });
    return out;
  }

  // chords: one chord per cycle; a pattern of guitar strums and bass notes in beats
  const prog = b.progression!;
  const chord = prog[cycle % prog.length];
  const notes = voicing(b.tonic, chord);
  const root = bassOf(b.tonic, chord.root);
  const fifth = root + 7 > 52 ? root - 5 : root + 7;
  const strum = (beat: number, len: number, gain: number) =>
    notes.forEach((midi, k) => out.push({ voice: "guitar", midi, step: beat * beatLen, len: len * beatLen, gain, strum: k }));
  const bass = (beat: number, midi: number, len: number, gain = 0.9) => out.push({ voice: "bass", midi, step: beat * beatLen, len: len * beatLen, gain });
  const nBeats = beats.length;
  switch (r.stop) {
    case "cuba":
      // a tresillo cell every two beats; bass on 1 and on the "and" of 2 (tumbao)
      for (let x = 0; x < nBeats; x += 2) {
        strum(x, 0.6, 0.75);
        strum(x + 0.75, 0.5, 0.55);
        strum(x + 1.5, 0.5, 0.6);
        bass(x, root, 1.4);
        bass(x + 1.5, fifth, 0.5, 0.75);
      }
      break;
    case "usa":
      for (let x = 0; x < nBeats; x++) {
        strum(x, 0.45, x % 2 === 0 ? 0.7 : 0.55);
        strum(x + 0.5, 0.4, 0.45);
        bass(x, root, 0.45);
        bass(x + 0.5, root, 0.4, 0.7);
      }
      break;
    case "brazil":
      // samba: bass root on 1, fifth on 2 (like the surdos); guitar syncopated in sixteenths
      for (let x = 0; x < nBeats; x += 2) {
        bass(x, root, 0.9, 0.8);
        bass(x + 1, fifth, 0.9);
        strum(x, 0.25, 0.6);
        strum(x + 0.75, 0.25, 0.5);
        strum(x + 1.25, 0.25, 0.55);
        strum(x + 1.75, 0.25, 0.45);
      }
      break;
    case "argentina":
      // tango marcato: short chords on every beat, the first of each bar the strongest
      for (let x = 0; x < nBeats; x++) strum(x, 0.35, x === 0 ? 0.85 : 0.6);
      break;
    case "jamaica":
      // reggae: bass on 1 and 3 with a pickup, guitar skank on 2 and 4
      for (let x = 0; x < nBeats; x += 4) {
        bass(x, root, 1.4);
        bass(x + 1.5, fifth, 0.5, 0.7);
        bass(x + 2, root, 1.4, 0.85);
        strum(x + 1, 0.3, 0.65);
        strum(x + 3, 0.3, 0.65);
      }
      break;
    default:
      for (let x = 0; x < nBeats; x++) strum(x, 0.5, 0.6);
  }
  return out;
}

// Every note the backing can play (for preloading and the checks).
export const BACKING_VOICES: Record<StopId, BackingVoice[]> = {
  egypt: ["bass", "psaltery"],
  gulf: ["bass", "psaltery"],
  syria: ["bass", "psaltery"],
  turkey: ["bass", "psaltery"],
  india: ["sitar"],
  westafrica: ["balafon"],
  japan: ["koto"],
  cuba: ["bass", "guitar"],
  usa: ["bass", "guitar"],
  brazil: ["bass", "guitar"],
  argentina: ["guitar"],
  jamaica: ["bass", "guitar"],
};
