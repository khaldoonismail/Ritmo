// Sound Garden (Melody Maker): the garden's rows (pitches), the rhythm
// tools, planting and removing notes, the notation (rests, beams, stems)
// the staff and the exports are drawn from, playback timing, the
// accompaniment and the composing challenges. No browser code, so
// scripts/check-sound-garden.ts can check all of it.
//
// A song is a one-voice melody on a grid of eighth notes: each note has a
// row (its pitch: an index into rowsFor(settings), low to high), a start
// and a duration, both in eighths. Notes never overlap and never cross a
// bar line, and every duration is one written value (whole 8, dotted
// half 6, half 4, dotted quarter 3, quarter 2, eighth 1), so the staff
// never needs a tie. Any time without a note is a rest.
//
// Fixed Do: Do is always C, Re D, Mi E, Fa F, Sol G, La A, Si B, in every
// key (G major starts on Sol, F major on Fa with Si-flat, A minor on La).
// Colours follow the letter like real Boomwhackers: C red, D orange,
// E yellow, F green, G teal, A purple, B pink; a sharp or flat keeps its
// letter's colour (F-sharp is green, B-flat pink).

import { STEPS, type Step } from "@/lib/noteReading";

export type GardenLevel = "easy" | "medium" | "hard";
export type GardenKey = "C" | "G" | "F" | "Am";
export type GardenClef = "treble" | "bass";
export type Meter = "4/4" | "3/4";
export type Accompaniment = "none" | "drone" | "chords";
export type NameStyle = "solfege" | "letters";

export interface SongSettings {
  level: GardenLevel;
  key: GardenKey;
  clef: GardenClef;
  meter: Meter;
}

export interface GNote {
  row: number;
  start: number; // eighths from the start of the song
  dur: number; // eighths: 1, 2, 3, 4, 6 or 8
}

export interface Song {
  settings: SongSettings;
  notes: GNote[];
}

export interface Pitch {
  degree: number; // 0..7 above the home note (7 = home an octave up)
  syllable: number; // 0..6: Do Re Mi Fa Sol La Si = the letter C D E F G A B (fixed Do)
  step: Step;
  alter: -1 | 0 | 1;
  octave: number;
  midi: number;
}

export const SYLLABLES = ["Do", "Re", "Mi", "Fa", "Sol", "La", "Si"];

// Boomwhacker colours by letter (C red … B pink), with a darker shade for text and rims.
export const SYLLABLE_COLORS: { color: string; shade: string }[] = [
  { color: "#E8483C", shade: "#A92F26" }, // Do (C) red
  { color: "#F5922F", shade: "#B9661A" }, // Re orange
  { color: "#F7CF35", shade: "#8F710C" }, // Mi yellow
  { color: "#6CC24A", shade: "#3E8A2A" }, // Fa green
  { color: "#2FB5A8", shade: "#1D7E75" }, // Sol teal
  { color: "#8B5CC9", shade: "#5E3A93" }, // La purple
  { color: "#EC6FAE", shade: "#B2477E" }, // Si pink
];

export const DURATIONS = [8, 6, 4, 3, 2, 1] as const;
export const DURATION_TYPE: Record<number, { type: "whole" | "half" | "quarter" | "eighth"; dot: boolean; name: string }> = {
  8: { type: "whole", dot: false, name: "whole note" },
  6: { type: "half", dot: true, name: "dotted half note" },
  4: { type: "half", dot: false, name: "half note" },
  3: { type: "quarter", dot: true, name: "dotted quarter note" },
  2: { type: "quarter", dot: false, name: "quarter note" },
  1: { type: "eighth", dot: false, name: "eighth note" },
};
const largestFitting = (len: number) => DURATIONS.find((d) => d <= len) ?? 0;

// --- levels -------------------------------------------------------------------------

export const LEVELS: Record<GardenLevel, { label: string; detail: string; bars: number }> = {
  easy: { label: "Easy", detail: "Do Re Mi Sol La (every note sounds good), quarter notes and rests, 2 bars of 4/4", bars: 2 },
  medium: { label: "Medium", detail: "Do to high Do, half notes and eighth-note pairs too, 4 bars of 4/4 or 3/4", bars: 4 },
  hard: { label: "Hard", detail: "Choose the key and clef, every common note value (dotted too), 8 bars, with accompaniment", bars: 8 },
};

export const KEYS: Record<GardenKey, { label: string; minor: boolean; fifths: number }> = {
  C: { label: "C major", minor: false, fifths: 0 },
  G: { label: "G major", minor: false, fifths: 1 },
  F: { label: "F major", minor: false, fifths: -1 },
  Am: { label: "A minor", minor: true, fifths: 0 },
};

// Easy and Medium are always C major in the treble clef; Easy is 4/4.
export function normalizeSettings(s: Partial<SongSettings>): SongSettings {
  const level: GardenLevel = s.level === "medium" || s.level === "hard" ? s.level : "easy";
  const meter: Meter = level !== "easy" && s.meter === "3/4" ? "3/4" : "4/4";
  if (level !== "hard") return { level, key: "C", clef: "treble", meter };
  const key: GardenKey = s.key && s.key in KEYS ? s.key : "C";
  const clef: GardenClef = s.clef === "bass" ? "bass" : "treble";
  return { level, key, clef, meter };
}

export const barLength = (meter: Meter) => (meter === "3/4" ? 6 : 8);
export const barsFor = (level: GardenLevel) => LEVELS[level].bars;
export const totalLength = (s: SongSettings) => barsFor(s.level) * barLength(s.meter);

// --- pitches --------------------------------------------------------------------------

const MAJOR = [0, 2, 4, 5, 7, 9, 11, 12];
const MINOR = [0, 2, 3, 5, 7, 8, 10, 12];
const LETTER_SEMI: Record<Step, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

// The home note of each key in each clef, placed so the octave sits on or
// near the staff.
const HOME: Record<GardenKey, Record<GardenClef, { step: Step; octave: number }>> = {
  C: { treble: { step: "C", octave: 4 }, bass: { step: "C", octave: 3 } },
  G: { treble: { step: "G", octave: 4 }, bass: { step: "G", octave: 2 } },
  F: { treble: { step: "F", octave: 4 }, bass: { step: "F", octave: 2 } },
  Am: { treble: { step: "A", octave: 4 }, bass: { step: "A", octave: 2 } },
};

export const midiOf = (step: Step, alter: number, octave: number) => 12 * (octave + 1) + LETTER_SEMI[step] + alter;

export function scaleFor(key: GardenKey, clef: GardenClef): Pitch[] {
  const home = HOME[key][clef];
  const minor = KEYS[key].minor;
  const semis = minor ? MINOR : MAJOR;
  const homeMidi = midiOf(home.step, 0, home.octave);
  const homeIdx = STEPS.indexOf(home.step);
  return semis.map((semi, degree) => {
    const letterIdx = homeIdx + degree;
    const step = STEPS[letterIdx % 7];
    const octave = home.octave + Math.floor(letterIdx / 7);
    const midi = homeMidi + semi;
    const alter = (midi - midiOf(step, 0, octave)) as -1 | 0 | 1;
    const syllable = STEPS.indexOf(step); // fixed Do: the letter decides
    return { degree, syllable, step, alter, octave, midi };
  });
}

// The garden's rows, low to high. Easy: the pentatonic Do Re Mi Sol La.
export function rowsFor(s: SongSettings): Pitch[] {
  const scale = scaleFor(s.key, s.clef);
  return s.level === "easy" ? [0, 1, 2, 4, 5].map((d) => scale[d]) : scale;
}

export function pitchName(p: Pitch, style: NameStyle): string {
  const sign = p.alter === 1 ? "♯" : p.alter === -1 ? "♭" : "";
  return (style === "solfege" ? SYLLABLES[p.syllable] : p.step) + sign;
}

export const colorOf = (p: Pitch) => SYLLABLE_COLORS[p.syllable];

// Where a note sits on the staff: half-spaces above the bottom line
// (treble E4, bass G2). 4 = the middle line.
export function staffPosition(p: Pick<Pitch, "step" | "octave">, clef: GardenClef): number {
  const dia = STEPS.indexOf(p.step) + 7 * p.octave;
  return dia - (clef === "treble" ? 2 + 7 * 4 : 4 + 7 * 2);
}

// The key signature's accidentals and where they sit.
export function keySignature(key: GardenKey, clef: GardenClef): { alter: 1 | -1; position: number }[] {
  if (key === "G") return [{ alter: 1, position: clef === "treble" ? 8 : 6 }];
  if (key === "F") return [{ alter: -1, position: clef === "treble" ? 4 : 2 }];
  return [];
}

// --- the rhythm tools ----------------------------------------------------------------------

export type ToolId = "whole" | "dottedHalf" | "half" | "dottedQuarter" | "quarter" | "eighths" | "eighth" | "rest" | "eighthRest";

export const TOOLS: Record<ToolId, { label: string; dur: number; rest: boolean }> = {
  whole: { label: "Whole note", dur: 8, rest: false },
  dottedHalf: { label: "Dotted half note", dur: 6, rest: false },
  half: { label: "Half note", dur: 4, rest: false },
  dottedQuarter: { label: "Dotted quarter note", dur: 3, rest: false },
  quarter: { label: "Quarter note", dur: 2, rest: false },
  eighths: { label: "Two eighth notes", dur: 1, rest: false },
  eighth: { label: "Eighth note", dur: 1, rest: false },
  rest: { label: "Quarter rest", dur: 2, rest: true },
  eighthRest: { label: "Eighth rest", dur: 1, rest: true },
};

export function toolsFor(s: SongSettings): ToolId[] {
  if (s.level === "easy") return ["quarter", "rest"];
  if (s.level === "medium") return ["quarter", "half", "eighths", "rest"];
  const all: ToolId[] = ["whole", "dottedHalf", "half", "dottedQuarter", "quarter", "eighths", "eighth", "rest", "eighthRest"];
  return all.filter((t) => TOOLS[t].dur <= barLength(s.meter));
}

// --- planting ----------------------------------------------------------------------------

const sortNotes = (notes: GNote[]) => [...notes].sort((a, b) => a.start - b.start);
const end = (n: GNote) => n.start + n.dur;

// Clears [from, to) for a new note or a rest: a note that starts before is
// cut short (to the longest written value that fits), one that starts
// inside is removed.
function carve(notes: GNote[], from: number, to: number): GNote[] {
  const out: GNote[] = [];
  for (const n of notes) {
    if (end(n) <= from || n.start >= to) out.push(n);
    else if (n.start < from) out.push({ ...n, dur: largestFitting(from - n.start) });
  }
  return out;
}

export interface PlantResult {
  notes: GNote[];
  planted: GNote[]; // the new notes (to sound and animate)
  removed: GNote | null; // a flower tapped again
  shortened: boolean; // the value didn't fit before the bar line
}

// The child taps the cell at `row` and eighth `pos` with `tool`.
export function plant(song: Song, row: number, pos: number, tool: ToolId): PlantResult {
  const { settings } = song;
  const bar = barLength(settings.meter);
  const total = totalLength(settings);
  const rows = rowsFor(settings).length;
  const notes = song.notes;
  const none: PlantResult = { notes, planted: [], removed: null, shortened: false };
  if (row < 0 || row >= rows || pos < 0 || pos >= total || !Number.isInteger(pos)) return none;
  const t = TOOLS[tool];
  const barEnd = (Math.floor(pos / bar) + 1) * bar;
  const beat = Math.floor(pos / 2) * 2;

  // A rest: clear that beat (or that eighth).
  if (t.rest) {
    const from = t.dur === 1 ? pos : beat;
    return { notes: sortNotes(carve(notes, from, Math.min(from + t.dur, barEnd))), planted: [], removed: null, shortened: false };
  }

  // Tapping a flower again takes it out.
  const hit = notes.find((n) => n.row === row && n.start <= pos && pos < end(n));
  if (hit) return { notes: notes.filter((n) => n !== hit), planted: [], removed: hit, shortened: false };

  let planted: GNote[];
  let shortened = false;
  if (tool === "eighths") {
    // An empty beat gets a pair; in a beat that already has eighths, the
    // tapped half changes to this pitch.
    const hasEighths = notes.some((n) => n.dur === 1 && n.start >= beat && n.start < beat + 2);
    planted = hasEighths ? [{ row, start: pos, dur: 1 }] : [{ row, start: beat, dur: 1 }, { row, start: beat + 1, dur: 1 }];
  } else {
    const start = tool === "eighth" ? pos : beat;
    let dur = t.dur;
    if (start + dur > barEnd) {
      dur = largestFitting(barEnd - start);
      shortened = true;
    }
    planted = [{ row, start, dur }];
  }
  const from = planted[0].start;
  const to = end(planted[planted.length - 1]);
  return { notes: sortNotes([...carve(notes, from, to), ...planted]), planted, removed: null, shortened };
}

// A valid melody: whole written values, inside the song, no overlaps, no
// note across a bar line, rows in range. Used on anything loaded from the
// device.
export function cleanNotes(settings: SongSettings, raw: unknown): GNote[] {
  if (!Array.isArray(raw)) return [];
  const bar = barLength(settings.meter);
  const total = totalLength(settings);
  const rows = rowsFor(settings).length;
  const out: GNote[] = [];
  for (const r of raw) {
    const n = r as Partial<GNote>;
    if (!Number.isInteger(n.row) || !Number.isInteger(n.start) || !Number.isInteger(n.dur)) continue;
    const g = { row: n.row!, start: n.start!, dur: n.dur! };
    if (g.row < 0 || g.row >= rows || g.start < 0 || !(DURATIONS as readonly number[]).includes(g.dur)) continue;
    if (end(g) > total || Math.floor(g.start / bar) !== Math.floor((end(g) - 1) / bar)) continue;
    if (out.some((o) => o.start < end(g) && g.start < end(o))) continue;
    out.push(g);
  }
  return sortNotes(out);
}

// --- notation ------------------------------------------------------------------------------

export interface NoteEvent {
  kind: "note";
  start: number;
  dur: number;
  row: number;
  beam: "begin" | "end" | null; // two eighths in one beat are beamed
  flag: boolean; // a lone eighth
}
export interface RestEvent {
  kind: "rest";
  start: number;
  dur: number;
  wholeBar: boolean; // a whole-bar rest (drawn in the middle of the bar)
}
export type StaffEvent = NoteEvent | RestEvent;

// Rests for an empty stretch [from, to) of one bar, by the usual rules:
// an empty bar is one whole-bar rest; a half rest only on beat 1 or 3 of
// 4/4; quarter rests on the beat; eighth rests off it.
function restsFor(from: number, to: number, barStart: number, meter: Meter): RestEvent[] {
  const bar = barLength(meter);
  if (from === barStart && to === barStart + bar) return [{ kind: "rest", start: from, dur: bar, wholeBar: true }];
  const out: RestEvent[] = [];
  let pos = from;
  while (pos < to) {
    let dur = 1;
    if (pos % 2 === 0) {
      if (meter === "4/4" && (pos - barStart) % 4 === 0 && pos + 4 <= to) dur = 4;
      else if (pos + 2 <= to) dur = 2;
    }
    out.push({ kind: "rest", start: pos, dur, wholeBar: false });
    pos += dur;
  }
  return out;
}

// Everything the staff shows, bar by bar.
export function notation(song: Song): StaffEvent[][] {
  const { settings } = song;
  const bar = barLength(settings.meter);
  const bars = barsFor(settings.level);
  const notes = sortNotes(song.notes);
  const out: StaffEvent[][] = [];
  for (let b = 0; b < bars; b++) {
    const from = b * bar;
    const to = from + bar;
    const inBar = notes.filter((n) => n.start >= from && n.start < to);
    const events: StaffEvent[] = [];
    let pos = from;
    for (const n of inBar) {
      if (n.start > pos) events.push(...restsFor(pos, n.start, from, settings.meter));
      let beam: NoteEvent["beam"] = null;
      if (n.dur === 1) {
        const beat = Math.floor(n.start / 2) * 2;
        const partner = inBar.find((m) => m !== n && m.dur === 1 && Math.floor(m.start / 2) * 2 === beat);
        if (partner) beam = n.start === beat ? "begin" : "end";
      }
      events.push({ kind: "note", start: n.start, dur: n.dur, row: n.row, beam, flag: n.dur === 1 && !beam });
      pos = end(n);
    }
    if (pos < to) events.push(...restsFor(pos, to, from, settings.meter));
    out.push(events);
  }
  return out;
}

// Stem direction for a note or a beamed pair: the note farthest from the
// middle line decides (on the middle line or above: down).
export function stemUp(positions: number[]): boolean {
  let far = positions[0];
  for (const p of positions) if (Math.abs(p - 4) > Math.abs(far - 4)) far = p;
  return far < 4;
}

// --- playback --------------------------------------------------------------------------------

export const TEMPO = { min: 60, max: 140, step: 4, default: { easy: 84, medium: 96, hard: 100 } as Record<GardenLevel, number> };
export const eighthSeconds = (bpm: number) => 30 / bpm; // the beat is a quarter note

export interface PlayEvent {
  index: number; // into the sorted notes
  time: number; // seconds from the start
  seconds: number;
  midi: number;
}

export function playbackEvents(song: Song, bpm: number): PlayEvent[] {
  const e = eighthSeconds(bpm);
  const rows = rowsFor(song.settings);
  return sortNotes(song.notes).map((n, index) => ({ index, time: n.start * e, seconds: n.dur * e, midi: rows[n.row].midi }));
}

export const songSeconds = (s: SongSettings, bpm: number) => totalLength(s) * eighthSeconds(bpm);

// The optional accompaniment (Hard): a drone (home note and fifth, held
// each bar) or a chord per bar, I, IV or V (i, iv, V in A minor), picked
// to fit the bar's melody notes (the first beat counts double).
export function chordsFor(song: Song): ("I" | "IV" | "V")[] {
  const { settings } = song;
  const bar = barLength(settings.meter);
  const rows = rowsFor(settings);
  const sets: Record<"I" | "IV" | "V", number[]> = { I: [0, 2, 4], IV: [3, 5, 0], V: [4, 6, 1] };
  const out: ("I" | "IV" | "V")[] = [];
  for (let b = 0; b < barsFor(settings.level); b++) {
    const inBar = song.notes.filter((n) => Math.floor(n.start / bar) === b);
    let best: "I" | "IV" | "V" = "I";
    let bestScore = -1;
    for (const c of ["I", "V", "IV"] as const) {
      let score = 0;
      for (const n of inBar) if (sets[c].includes(rows[n.row].degree % 7)) score += n.dur * (n.start % bar === 0 ? 2 : 1);
      if (score > bestScore) {
        best = c;
        bestScore = score;
      }
    }
    out.push(best);
  }
  return out;
}

export function accompanimentEvents(song: Song, bpm: number, mode: Accompaniment): { time: number; seconds: number; midi: number }[] {
  if (mode === "none") return [];
  const { settings } = song;
  const e = eighthSeconds(bpm);
  const bar = barLength(settings.meter);
  const minor = KEYS[settings.key].minor;
  // The home note between G2 and F#3, whatever the key and clef, so every
  // chord tone has a recorded piano note (A1 and up) and sits under the tune.
  let base = scaleFor(settings.key, settings.clef)[0].midi;
  while (base > 54) base -= 12;
  while (base < 43) base += 12;
  const third = minor ? 3 : 4;
  const sixth = minor ? 8 : 9;
  const shapes: Record<"I" | "IV" | "V", number[]> = { I: [0, third, 7], IV: [5, sixth, 12], V: [-5, -1, 2] }; // V is major in A minor too
  const out: { time: number; seconds: number; midi: number }[] = [];
  chordsFor(song).forEach((c, b) => {
    const time = b * bar * e;
    const seconds = bar * e;
    for (const semi of mode === "drone" ? [0, 7] : shapes[c]) out.push({ time, seconds, midi: base + semi });
  });
  return out;
}

// --- composing challenges ------------------------------------------------------------------------

export type ChallengeId = "start-end-home" | "steps-only" | "question-answer" | "use-rest" | "same-rhythm";

export interface ChallengeCheck {
  met: boolean;
  parts: { label: string; ok: boolean }[];
}

export function homeName(s: SongSettings, style: NameStyle): string {
  return pitchName(scaleFor(s.key, s.clef)[0], style);
}

export function challengeText(id: ChallengeId, s: SongSettings, style: NameStyle): string {
  // C major says its home note's name (Do or C); other keys say "the home note".
  const home = s.key === "C" ? homeName(s, style) : "the home note";
  const half = barsFor(s.level) / 2;
  switch (id) {
    case "start-end-home":
      return `Start and end on ${home}`;
    case "steps-only":
      return "Use only steps, no leaps";
    case "question-answer":
      return `A question (bars 1–${half}) and an answer (bars ${half + 1}–${half * 2})`;
    case "use-rest":
      return "Use a rest in your melody";
    case "same-rhythm":
      return "Bar 2 copies bar 1's rhythm";
  }
}

export function challengesFor(s: SongSettings): ChallengeId[] {
  const all: ChallengeId[] = ["start-end-home", "use-rest", "steps-only", "same-rhythm", "question-answer"];
  return barsFor(s.level) >= 4 ? all : all.filter((c) => c !== "question-answer");
}

export function checkChallenge(id: ChallengeId, song: Song): ChallengeCheck {
  const { settings } = song;
  const rows = rowsFor(settings);
  const bar = barLength(settings.meter);
  const bars = barsFor(settings.level);
  const notes = sortNotes(song.notes);
  const isHome = (n: GNote) => rows[n.row].degree % 7 === 0;
  const first = notes[0];
  const last = notes[notes.length - 1];
  const barOf = (n: GNote) => Math.floor(n.start / bar);
  switch (id) {
    case "start-end-home": {
      const start = !!first && isHome(first);
      const fin = !!last && notes.length >= 2 && isHome(last) && barOf(last) === bars - 1;
      return { met: start && fin, parts: [{ label: "start", ok: start }, { label: "end", ok: fin }] };
    }
    case "steps-only": {
      const enough = notes.length >= 4;
      const steps = notes.every((n, i) => i === 0 || Math.abs(rows[n.row].degree - rows[notes[i - 1].row].degree) <= 1);
      return { met: enough && steps, parts: [{ label: "4+ notes", ok: enough }, { label: "only steps", ok: notes.length > 1 && steps }] };
    }
    case "question-answer": {
      const half = bars / 2;
      const q = notes.filter((n) => barOf(n) < half);
      const a = notes.filter((n) => barOf(n) >= half);
      const qLast = q[q.length - 1];
      const aLast = a[a.length - 1];
      const question = !!qLast && !isHome(qLast);
      const answer = !!aLast && isHome(aLast) && barOf(aLast) === bars - 1;
      return { met: question && answer, parts: [{ label: "question", ok: question }, { label: "answer", ok: answer }] };
    }
    case "use-rest": {
      let gap = false;
      for (let i = 1; i < notes.length; i++) if (notes[i].start > end(notes[i - 1])) gap = true;
      return { met: gap, parts: [{ label: "rest", ok: gap }] };
    }
    case "same-rhythm": {
      const rhythm = (b: number) =>
        notes
          .filter((n) => barOf(n) === b)
          .map((n) => `${n.start - b * bar}:${n.dur}`)
          .join(",");
      const one = rhythm(0);
      const ok = one !== "" && one === rhythm(1);
      return { met: ok, parts: [{ label: "same rhythm", ok }] };
    }
  }
}
