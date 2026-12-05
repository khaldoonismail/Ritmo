// Rainbow Stage (Play-Along): the music behind the game, with no browser
// code, so npm run check:rainbow-stage can test all of it.
//
//   * songs: the public-domain melodies (songs.ts, checked against
//     sources.ts) and the child's own Sound Garden melodies, read into one
//     shape: notes on a timeline counted in quarter notes;
//   * parts: Melody, Bass (the chord's root, one note per chord), Chords
//     (three Boomwhacker colours played together) and Rhythm (stomp, clap,
//     snap, drum), worked out from the melody;
//   * instruments: each one's range, and the move (transposition) that
//     makes a song fit it;
//   * timing: tempo, count-in, metronome, phrases and loops, and the
//     scheduler that turns them into exact audio times;
//   * practice scoring: Rhythm Jump's timing windows and stars.

import { RhythmLevel, WINDOWS, accuracy as rjAccuracy, rate, starsFor as rjStars, type Rating } from "@/lib/rhythmJump";
import { SONGS, type SongDef } from "./songs";
import { evenCountIn } from "@/lib/countIn";

export type Level = "easy" | "medium" | "hard";
export type Mode = "class" | "practice";
export type NameStyle = "solfege" | "letters";
export type PartId = "melody" | "bass" | "chords" | "rhythm";
export type InstrumentId = "boomwhackers" | "handbells" | "piano" | "xylophone" | "glockenspiel" | "recorder" | "body";
export type Time = SongDef["time"];

export const LEVELS: Record<Level, { label: string; detail: string }> = {
  easy: { label: "Easy", detail: "Short songs with 5 or 6 notes, a gentle tempo and wide timing" },
  medium: { label: "Medium", detail: "Songs from Do to high Do, at their own tempo" },
  hard: { label: "Hard", detail: "Every song, a little faster, with tighter timing" },
};
export const LEVEL_KEYS: Level[] = ["easy", "medium", "hard"];

// How fast each level starts a song (× the song's own tempo).
export const LEVEL_TEMPO: Record<Level, number> = { easy: 0.85, medium: 1, hard: 1.1 };

export const PARTS: Record<PartId, { label: string; icon: string; detail: string }> = {
  melody: { label: "Melody", icon: "🎵", detail: "The tune" },
  bass: { label: "Bass", icon: "🎸", detail: "Root notes: one big note for each chord" },
  chords: { label: "Chords", icon: "🌈", detail: "Each chord is a team of three colours" },
  rhythm: { label: "Rhythm", icon: "👏", detail: "Stomp · clap · snap · drum" },
};
export const PART_KEYS: PartId[] = ["melody", "bass", "chords", "rhythm"];

// --- pitch names and colours -------------------------------------------------------------

// Boomwhacker colours, fixed Do (Do = C): Do red, Re orange, Mi yellow,
// Fa green, Sol teal, La purple, Si pink.
export const NOTE_COLORS: { color: string; shade: string; text: string }[] = [
  { color: "#E8383D", shade: "#A61E24", text: "#FFFFFF" }, // Do
  { color: "#FF8A1F", shade: "#B85700", text: "#FFFFFF" }, // Re
  { color: "#FFD21F", shade: "#9A7A00", text: "#3A2E00" }, // Mi
  { color: "#3DB54A", shade: "#22772C", text: "#FFFFFF" }, // Fa
  { color: "#14B8B0", shade: "#0B7A75", text: "#FFFFFF" }, // Sol
  { color: "#8E4CD6", shade: "#5B2A96", text: "#FFFFFF" }, // La
  { color: "#F0509A", shade: "#A8285F", text: "#FFFFFF" }, // Si
];
const SOLFEGE = ["Do", "Re", "Mi", "Fa", "Sol", "La", "Si"];
const LETTERS = ["C", "D", "E", "F", "G", "A", "B"];
const PC_WHITE = [0, 2, 4, 5, 7, 9, 11];
// Black keys: spelled as in a nursery song in C, F or G.
const SPELL: Record<number, { letter: number; alter: 1 | -1 }> = { 1: { letter: 0, alter: 1 }, 3: { letter: 2, alter: -1 }, 6: { letter: 3, alter: 1 }, 8: { letter: 4, alter: 1 }, 10: { letter: 6, alter: -1 } };

export const pcOf = (midi: number) => ((midi % 12) + 12) % 12;
export const isWhite = (midi: number) => PC_WHITE.includes(pcOf(midi));

// The letter (0 = C … 6 = B), sharp/flat and octave of a note, as written.
export function spell(midi: number): { letter: number; alter: -1 | 0 | 1; octave: number } {
  const pc = pcOf(midi);
  const octave = Math.floor(midi / 12) - 1;
  const w = PC_WHITE.indexOf(pc);
  if (w >= 0) return { letter: w, alter: 0, octave };
  const s = SPELL[pc];
  return { letter: s.letter, alter: s.alter, octave: octave + (pc - (PC_WHITE[s.letter] + s.alter) === 12 ? 1 : 0) };
}

export function noteName(midi: number, style: NameStyle): string {
  const s = spell(midi);
  const sign = s.alter === 1 ? "♯" : s.alter === -1 ? "♭" : "";
  return (style === "solfege" ? SOLFEGE : LETTERS)[s.letter] + sign;
}

// A black key takes its letter's colour (Fa♯ is a green note).
export const colorOf = (midi: number) => NOTE_COLORS[spell(midi).letter];

// Where a note sits on the treble staff: half-spaces above the bottom line (E4 = 0).
export function staffStep(midi: number): number {
  const s = spell(midi);
  return s.letter + 7 * s.octave - (2 + 7 * 4);
}

// --- melodies ------------------------------------------------------------------------------

// A written note or rest, as in the score (ties kept): the staff draws these.
export interface Token {
  midi: number | null; // null = a rest
  start: number; // quarter notes from the song's first note
  dur: number; // quarter notes
  tie: boolean; // tied to the next note
  bar: number; // 0 = the first (maybe pick-up) bar
}

// A sounding note (ties joined, rests dropped): the lanes and the sound use these.
export interface Note {
  midi: number;
  start: number;
  dur: number;
}

export const TIME_INFO: Record<Time, { barQ: number; beatQ: number; beats: number; phraseBars: number }> = {
  "2/4": { barQ: 2, beatQ: 1, beats: 2, phraseBars: 4 },
  "3/4": { barQ: 3, beatQ: 1, beats: 3, phraseBars: 2 },
  "4/4": { barQ: 4, beatQ: 1, beats: 4, phraseBars: 2 },
  "3/8": { barQ: 1.5, beatQ: 1.5, beats: 1, phraseBars: 4 },
  "6/8": { barQ: 3, beatQ: 1.5, beats: 2, phraseBars: 2 },
};

const LY_DUR: Record<string, number> = { "1": 4, "2.": 3, "2": 2, "4.": 1.5, "4": 1, "8.": 0.75, "8": 0.5, "16": 0.25 };
const LY_LETTER: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

// One LilyPond-style token ("c'4.", "g''8~", "r8", "fis'4") → midi / duration / tie.
export function parseLyToken(tok: string): { midi: number | null; dur: number; tie: boolean } {
  const m = /^([a-gr])(is|es)?([',]*)(1|2\.?|4\.?|8\.?|16)(~?)$/.exec(tok);
  if (!m) throw new Error(`bad note "${tok}"`);
  const dur = LY_DUR[m[4]];
  if (m[1] === "r") return { midi: null, dur, tie: false };
  const marks = m[3];
  const octave = 3 + (marks.match(/'/g)?.length ?? 0) - (marks.match(/,/g)?.length ?? 0);
  const alter = m[2] === "is" ? 1 : m[2] === "es" ? -1 : 0;
  return { midi: 12 * (octave + 1) + LY_LETTER[m[1]] + alter, dur, tie: m[5] === "~" };
}

// "c'8 d'8 | e'4" → bars of tokens (with their times).
export function parseMelody(melody: string): Token[][] {
  let t = 0;
  return melody.split("|").map((bar, b) =>
    bar
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((tok) => {
        const p = parseLyToken(tok);
        const out: Token = { ...p, start: t, bar: b };
        t += p.dur;
        return out;
      })
  );
}

const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;

// Does every bar add up to the time signature? A short first bar is a
// pick-up, and then the last bar makes up the difference.
export function barProblems(bars: Token[][], time: Time): string[] {
  const { barQ } = TIME_INFO[time];
  const len = bars.map((b) => b.reduce((a, x) => a + x.dur, 0));
  const out: string[] = [];
  const pickup = len[0] < barQ - 1e-6 ? len[0] : 0;
  len.forEach((l, i) => {
    const want = i === 0 && pickup ? pickup : i === len.length - 1 && pickup ? barQ - pickup : barQ;
    if (!near(l, want)) out.push(`bar ${i + 1} lasts ${l} quarter notes, not ${want}`);
  });
  if (pickup && len.length < 2) out.push("a pick-up but no last bar");
  return out;
}

// Ties joined, rests dropped.
export function soundingNotes(tokens: Token[]): Note[] {
  const out: Note[] = [];
  let open: Note | null = null;
  for (const t of tokens) {
    if (t.midi === null) {
      open = null;
      continue;
    }
    if (open && open.midi === t.midi) open.dur += t.dur;
    else {
      open = { midi: t.midi, start: t.start, dur: t.dur };
      out.push(open);
    }
    if (!t.tie) open = null;
  }
  return out;
}

export type SongOrigin = "public-domain" | "ritmo" | "mine";

export interface Song {
  id: string;
  title: string;
  level: "easy" | "medium" | "mine";
  origin: SongOrigin;
  time: Time;
  tonic: number; // pitch class of the home note
  bpm: number; // the song's own tempo (beats a minute)
  pickup: number; // quarter notes before bar 1's first beat (0 = none)
  length: number; // quarter notes, first note to the end of the last bar
  tokens: Token[];
  notes: Note[];
  chordPlan?: Chord[]; // written chords (Ritmo's own songs); otherwise worked out from the melody
  credit?: string;
}

const TONIC_PC: Record<SongDef["tonic"], number> = { C: 0, F: 5, G: 7 };

export function songFromDef(d: SongDef): Song {
  const bars = parseMelody(d.melody);
  const { barQ } = TIME_INFO[d.time];
  const first = bars[0].reduce((a, x) => a + x.dur, 0);
  const tokens = bars.flat();
  const length = tokens.reduce((a, x) => a + x.dur, 0);
  return {
    id: d.id,
    title: d.title,
    level: d.level,
    origin: "public-domain",
    time: d.time,
    tonic: TONIC_PC[d.tonic],
    bpm: d.bpm,
    pickup: first < barQ - 1e-6 ? first : 0,
    length,
    tokens,
    notes: soundingNotes(tokens),
    ...(d.origin === "ritmo" ? { origin: "ritmo" as const } : {}),
    ...(d.chords ? { chordPlan: parseChordPlan(d.chords, d.time, first < barQ - 1e-6 ? first : 0) } : {}),
  };
}

// A written chord part: bar by bar ("|"), chord names in a bar share it
// equally ("G | D C | G").
export function parseChordPlan(text: string, time: Time, pickup = 0): Chord[] {
  const { barQ } = TIME_INFO[time];
  const out: Chord[] = [];
  text.split("|").forEach((bar, i) => {
    const names = bar.trim().split(/\s+/).filter(Boolean);
    const each = barQ / names.length;
    names.forEach((name, j) => {
      const m = /^([A-G])([#b]?)(m?)$/.exec(name);
      if (!m) throw new Error(`bad chord "${name}"`);
      const root = pcOf({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]]! + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0));
      out.push(makeChord(root, m[3] === "m", pickup + i * barQ + j * each, each));
    });
  });
  return out;
}

const CHORD_LETTER = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
function makeChord(root: number, minor: boolean, start: number, dur: number): Chord {
  return { root, name: CHORD_LETTER[root] + (minor ? "m" : ""), tones: chordTones(root, minor), start, dur };
}

export const ALL_SONGS: Song[] = SONGS.map(songFromDef);
export const songById = (id: string) => ALL_SONGS.find((s) => s.id === id) ?? null;

// The level's songs that the instrument can play there.
export function songsForInstrument(level: Level, inst: Instrument): Song[] {
  return songsFor(level).filter((x) => fitMove(x.notes, inst, level, x.chordPlan) !== null);
}

export function songsFor(level: Level): Song[] {
  return level === "hard" ? ALL_SONGS : ALL_SONGS.filter((s) => s.level === level);
}

// A Sound Garden melody (lib/soundGarden: notes in eighths on rows of its
// key's scale, rests are the gaps) → a song. Notes that cross a bar line are
// split and tied, as a score would show them.
export interface GardenInput {
  id: string;
  name: string;
  meter: "4/4" | "3/4";
  keyTonic: number; // pitch class of the garden key's home note
  bpm: number;
  notes: { midi: number; start: number; dur: number }[]; // eighths
  totalEighths: number;
}

export function songFromGarden(g: GardenInput): Song {
  const time: Time = g.meter;
  const barE = time === "3/4" ? 6 : 8;
  const sorted = [...g.notes].sort((a, b) => a.start - b.start);
  const tokens: Token[] = [];
  let t = 0;
  const push = (midi: number | null, from: number, len: number, tieLast: boolean) => {
    // split at bar lines
    let s = from;
    let left = len;
    while (left > 0) {
      const barEnd = (Math.floor(s / barE) + 1) * barE;
      const piece = Math.min(left, barEnd - s);
      left -= piece;
      tokens.push({ midi, start: s / 2, dur: piece / 2, tie: midi !== null && (left > 0 || tieLast), bar: Math.floor(s / barE) });
      s += piece;
    }
  };
  for (const n of sorted) {
    if (n.start < t) continue; // overlapping (shouldn't happen)
    if (n.start > t) push(null, t, n.start - t, false);
    push(n.midi, n.start, n.dur, false);
    t = n.start + n.dur;
  }
  const total = Math.max(g.totalEighths, Math.ceil(t / barE) * barE);
  if (total > t) push(null, t, total - t, false);
  const length = total / 2;
  return {
    id: `garden-${g.id}`,
    title: g.name,
    level: "mine",
    origin: "mine",
    time,
    tonic: g.keyTonic,
    bpm: g.bpm,
    pickup: 0,
    length,
    tokens,
    notes: soundingNotes(tokens),
  };
}

// Moves a song by `semis` semitones (an instrument's transposition).
export function transposeSong(s: Song, semis: number): Song {
  if (!semis) return s;
  return {
    ...s,
    tonic: pcOf(s.tonic + semis),
    tokens: s.tokens.map((t) => ({ ...t, midi: t.midi === null ? null : t.midi + semis })),
    notes: s.notes.map((n) => ({ ...n, midi: n.midi + semis })),
    chordPlan: s.chordPlan?.map((c) => makeChord(pcOf(c.root + semis), pcOf(c.tones[1] - c.root) === 3, c.start, c.dur)),
  };
}

// --- bars, beats, phrases -------------------------------------------------------------------

export const barLineAt = (s: Song, bar: number) => s.pickup + bar * TIME_INFO[s.time].barQ; // bar 0 = the first full bar

// The bar lines between the first note and the end.
export function barLines(s: Song): number[] {
  const out: number[] = [];
  const { barQ } = TIME_INFO[s.time];
  for (let x = s.pickup; x <= s.length + 1e-6; x += barQ) if (x > 1e-6) out.push(x);
  return out;
}

// Each metre beat (dotted quarter in 6/8), from the first full bar's first
// beat back to the start (pick-up beats too) and on to the end.
export function beatTimes(s: Song): { at: number; downbeat: boolean }[] {
  const { barQ, beatQ } = TIME_INFO[s.time];
  const out: { at: number; downbeat: boolean }[] = [];
  const first = s.pickup - Math.floor(s.pickup / beatQ + 1e-9) * beatQ;
  for (let x = first; x < s.length - 1e-6; x += beatQ) {
    const fromBar = x - s.pickup;
    out.push({ at: x, downbeat: near(((fromBar % barQ) + barQ) % barQ, 0) });
  }
  return out;
}

export interface Phrase {
  index: number;
  start: number; // quarter notes (phrase 1 starts with the pick-up)
  end: number;
  bars: [number, number]; // full bars, 1-based, as on a score
}

export function phrasesOf(s: Song): Phrase[] {
  const { barQ, phraseBars } = TIME_INFO[s.time];
  const fullBars = Math.max(1, Math.round((s.length - s.pickup - (s.pickup ? barQ - s.pickup : 0)) / barQ));
  const out: Phrase[] = [];
  for (let b = 0; b < fullBars; b += phraseBars) {
    const start = b === 0 ? 0 : s.pickup + b * barQ;
    const endBar = Math.min(fullBars, b + phraseBars);
    const end = endBar >= fullBars ? s.length : s.pickup + endBar * barQ;
    out.push({ index: out.length, start, end, bars: [b + 1, endBar] });
  }
  return out;
}

export const phraseAt = (phrases: Phrase[], pos: number) => phrases.find((p) => pos < p.end - 1e-6) ?? phrases[phrases.length - 1];

// --- harmony: chords, bass, rhythm part ----------------------------------------------------------

export interface Chord {
  root: number; // pitch class
  name: string; // "C", "Dm" …
  tones: number[]; // pitch classes: root, third, fifth
  start: number;
  dur: number;
}

// Only chords a diatonic Boomwhacker set (Do to high Do) can play: the
// major and minor triads on the white notes.
const TRIADS: { root: number; minor: boolean }[] = [
  { root: 0, minor: false },
  { root: 2, minor: true },
  { root: 4, minor: true },
  { root: 5, minor: false },
  { root: 7, minor: false },
  { root: 9, minor: true },
];
const LETTER_OF_PC: Record<number, string> = { 0: "C", 2: "D", 4: "E", 5: "F", 7: "G", 9: "A", 11: "B" };
// How much each chord is preferred, by its root's distance from the home
// note: I, then V, IV, vi, ii, iii.
const PREFER: Record<number, number> = { 0: 1, 7: 0.85, 5: 0.75, 9: 0.45, 2: 0.4, 4: 0.25 };

export function chordTones(root: number, minor: boolean): number[] {
  return [root, pcOf(root + (minor ? 3 : 4)), pcOf(root + 7)];
}

// The melody that sounds during [from, to): each note's overlap.
function melodyIn(notes: Note[], from: number, to: number): { pc: number; len: number; start: number }[] {
  return notes
    .filter((n) => n.start < to - 1e-6 && n.start + n.dur > from + 1e-6)
    .map((n) => ({ pc: pcOf(n.midi), len: Math.min(to, n.start + n.dur) - Math.max(from, n.start), start: Math.max(from, n.start) }));
}

export const CHORD_START_MUST_FIT = true;
export const MIN_CHORD_TONE_SHARE = 0.5;

// Does a chord fit the melody over [from, to)? The note sounding as it
// starts is one of its tones, and at least half of the melody's time there
// is on its tones. (No melody: always fits.)
export function chordFits(tones: number[], notes: Note[], from: number, to: number): boolean {
  const m = melodyIn(notes, from, to);
  if (!m.length) return true;
  const first = m.find((x) => near(x.start, from));
  if (CHORD_START_MUST_FIT && first && !tones.includes(first.pc)) return false;
  const total = m.reduce((a, x) => a + x.len, 0);
  const on = m.filter((x) => tones.includes(x.pc)).reduce((a, x) => a + x.len, 0);
  return on >= total * MIN_CHORD_TONE_SHARE - 1e-6;
}

function scoreChord(tones: number[], root: number, tonic: number, notes: Note[], from: number, to: number, beatQ: number): number {
  let score = 0;
  for (const x of melodyIn(notes, from, to)) {
    const onBeat = near(((x.start - from) % beatQ + beatQ) % beatQ, 0);
    score += (tones.includes(x.pc) ? 1 : -0.6) * x.len * (onBeat ? 1.5 : 1);
  }
  return score + 0.35 * (PREFER[pcOf(root - tonic)] ?? 0);
}

// One chord per bar (two in 4/4), or per beat where no single chord fits
// the bar; the pick-up has none. The last bar is the home chord if it fits.
export function chordsFor(s: Song): Chord[] {
  if (s.chordPlan) return s.chordPlan.map((c) => ({ ...c }));
  const { barQ, beatQ } = TIME_INFO[s.time];
  const span = s.time === "4/4" ? 2 : barQ;
  const out: Chord[] = [];
  const pick = (from: number, to: number, last: boolean): Chord | null => {
    let best: Chord | null = null;
    let bestScore = -Infinity;
    for (const t of TRIADS) {
      const tones = chordTones(t.root, t.minor);
      if (!chordFits(tones, s.notes, from, to)) continue;
      let sc = scoreChord(tones, t.root, s.tonic, s.notes, from, to, beatQ);
      if (last && t.root === s.tonic) sc += 5;
      if (sc > bestScore) {
        bestScore = sc;
        best = { root: t.root, name: LETTER_OF_PC[t.root] + (t.minor ? "m" : ""), tones, start: from, dur: to - from };
      }
    }
    return best;
  };
  const end = s.length; // (after a pick-up the last bar is short, and so is its chord)
  for (let from = s.pickup; from < end - 1e-6; from += span) {
    const to = Math.min(end, from + span);
    const last = to >= end - 1e-6;
    const whole = pick(from, to, last);
    // the song ends at home: split the last bar if that brings the home chord
    if (whole && last && whole.root !== s.tonic) {
      const a = pick(from, Math.min(to, from + beatQ), false);
      const b = to - from > beatQ + 1e-6 ? pick(from + beatQ, to, true) : null;
      if (a && b && b.root === s.tonic) {
        out.push(a, b);
        continue;
      }
    }
    if (whole) {
      out.push(whole);
      continue;
    }
    // no chord fits the whole span: one per beat (or per half-beat)
    for (const step of [beatQ, beatQ / 2, beatQ / 3]) {
      const pieces: Chord[] = [];
      let ok = true;
      for (let f = from; f < to - 1e-6; f += step) {
        const c = pick(f, Math.min(to, f + step), last && f + step >= to - 1e-6);
        if (!c) {
          ok = false;
          break;
        }
        pieces.push(c);
      }
      if (ok) {
        out.push(...pieces);
        break;
      }
    }
  }
  // the same chord twice in a row → one longer chord
  const merged: Chord[] = [];
  for (const c of out) {
    const prev = merged[merged.length - 1];
    if (prev && prev.name === c.name && near(prev.start + prev.dur, c.start) && prev.dur + c.dur <= barQ + 1e-6) prev.dur += c.dur;
    else merged.push({ ...c });
  }
  return merged;
}

// The chord as sounding notes: bass = the root in the octave below middle
// C (C3–B3); chords = the three tones from Do to high Do (as on the lanes).
export function bassMidi(root: number): number {
  return 48 + root;
}
export function chordMidis(c: Chord): number[] {
  return c.tones.map((pc) => 60 + pc);
}

export type RhythmLane = "drum" | "snap" | "clap" | "stomp";
export const RHYTHM_LANES: RhythmLane[] = ["drum", "snap", "clap", "stomp"];
export const RHYTHM_INFO: Record<RhythmLane, { label: string; icon: string; color: string; shade: string }> = {
  drum: { label: "Drum", icon: "🥁", color: "#E8383D", shade: "#A61E24" },
  snap: { label: "Snap", icon: "🫰", color: "#8E4CD6", shade: "#5B2A96" },
  clap: { label: "Clap", icon: "👏", color: "#FF8A1F", shade: "#B85700" },
  stomp: { label: "Stomp", icon: "🦶", color: "#14B8B0", shade: "#0B7A75" },
};

export interface Hit {
  lane: RhythmLane;
  start: number;
  dur: number;
}

// Body percussion: stomp on beat 1, clap on the other beats (Easy);
// Medium also drums the tune's rhythm; Hard adds snaps between the beats
// (in 2/4, 3/4 and 4/4). Over the full bars and the pick-up's beats.
export function rhythmPart(s: Song, level: Level): Hit[] {
  const { beatQ } = TIME_INFO[s.time];
  const out: Hit[] = [];
  for (const b of beatTimes(s)) {
    if (b.at < s.pickup - 1e-6) continue; // the pick-up is the tune's alone
    out.push({ lane: b.downbeat ? "stomp" : "clap", start: b.at, dur: Math.min(beatQ, s.length - b.at) });
    if (level === "hard" && beatQ === 1 && b.at + 0.5 < s.length - 1e-6) out.push({ lane: "snap", start: b.at + 0.5, dur: 0.5 });
  }
  if (level !== "easy") for (const n of s.notes) out.push({ lane: "drum", start: n.start, dur: n.dur });
  return out.sort((a, b) => a.start - b.start || RHYTHM_LANES.indexOf(a.lane) - RHYTHM_LANES.indexOf(b.lane));
}

// --- instruments ---------------------------------------------------------------------------------

export type View = "lanes" | "keys" | "bars" | "recorder" | "rhythm";

export interface Instrument {
  id: InstrumentId;
  label: string;
  icon: string;
  view: View;
  low: number; // lowest note (midi, as written)
  high: number;
  allowed: (midi: number, level: Level) => boolean; // playable at this level (the recorder grows with the level)
  detail: string;
}

// The recorder's notes at each level, as beginner recorder books teach them:
// Easy is Si, La, Sol (B A G) plus high Do' and Re' (C D), nothing else;
// Medium adds the low notes Re, Mi, Fa and Fa♯ and low Do; Hard adds Si♭
// and high Mi' (thumb half-hole).
export const RECORDER_NOTES: Record<Level, number[]> = {
  easy: [67, 69, 71, 72, 74],
  medium: [60, 62, 64, 65, 66, 67, 69, 71, 72, 74],
  hard: [60, 62, 64, 65, 66, 67, 69, 70, 71, 72, 74, 76],
};
export const RECORDER_LEVEL_TEXT: Record<Level, string> = {
  easy: "Recorder on Easy: only Si, La, Sol (B A G) and high Do', Re' (C D), like a first recorder book. Songs are moved into that range, and only songs that fit it are offered.",
  medium: "Recorder on Medium: adds low Re, Mi, Fa, Fa♯ and low Do.",
  hard: "Recorder on Hard: adds Si♭ and high Mi' (thumb half-hole).",
};
const RECORDER_OK = (m: number, level: Level) => RECORDER_NOTES[level].includes(m);
const BARS_OK = (m: number) => m >= 60 && m <= 76 && (isWhite(m) || m === 66 || m === 70);

export const INSTRUMENTS: Record<InstrumentId, Instrument> = {
  boomwhackers: { id: "boomwhackers", label: "Boomwhackers", icon: "🥁", view: "lanes", low: 60, high: 72, allowed: (m: number) => m >= 60 && m <= 72 && isWhite(m), detail: "Do to high Do, a colour each" },
  handbells: { id: "handbells", label: "Handbells", icon: "🔔", view: "lanes", low: 60, high: 72, allowed: (m: number) => m >= 60 && m <= 72 && isWhite(m), detail: "Do to high Do, a colour each" },
  piano: { id: "piano", label: "Piano", icon: "🎹", view: "keys", low: 60, high: 83, allowed: (m: number) => m >= 60 && m <= 83, detail: "Two octaves from middle C" },
  xylophone: { id: "xylophone", label: "Xylophone", icon: "🪵", view: "bars", low: 60, high: 76, allowed: BARS_OK, detail: "Do to high Mi, plus Fa♯ and Si♭" },
  glockenspiel: { id: "glockenspiel", label: "Glockenspiel", icon: "✨", view: "bars", low: 60, high: 76, allowed: BARS_OK, detail: "Do to high Mi, plus Fa♯ and Si♭" },
  recorder: { id: "recorder", label: "Recorder", icon: "🪈", view: "recorder", low: 60, high: 76, allowed: RECORDER_OK, detail: "Soprano, with the fingering: B A G first, more notes each level" },
  body: { id: "body", label: "Body percussion", icon: "👏", view: "rhythm", low: 0, high: 127, allowed: () => true, detail: "Stomp, clap, snap and drum" },
};
export const INSTRUMENT_KEYS: InstrumentId[] = ["boomwhackers", "handbells", "piano", "xylophone", "glockenspiel", "recorder", "body"];

// Moves to try, in order: none, an octave, then the nearest keys.
const MOVES = [0, 12, -12, -5, 7, 5, -7, 2, -10, -2, 10, 3, -9, -3, 9, 4, -8, -4, 8, 1, -11, -1, 11, 6, -6, 24, -24, 19, -17, 17, -19];

// How hard each recorder note is for a beginner (baroque fingering): B A G first.
const RECORDER_EASE: Record<number, number> = { 71: 1, 69: 1, 67: 1, 72: 2, 74: 2, 64: 3, 62: 3, 66: 3, 60: 4, 65: 4, 70: 4, 76: 5 };

// The transposition (semitones) that makes every note of the song fit the
// instrument, or null if none does. The recorder takes the easiest key.
// With written chords, the Boomwhackers and handbells (a set of white
// notes) also need every chord tone on a white note.
export function fitMove(notes: Note[], inst: Instrument, level: Level = "hard", chords?: Chord[]): number | null {
  if (inst.view === "rhythm") return 0;
  const chordsOk = (t: number) => !chords || inst.view !== "lanes" || chords.every((c) => c.tones.every((pc) => isWhite(pc + t)));
  const fits = MOVES.filter((t) => notes.every((n) => inst.allowed(n.midi + t, level)) && chordsOk(t));
  if (!fits.length) return null;
  if (inst.id !== "recorder") return fits[0];
  const cost = (t: number) => notes.reduce((a, n) => a + (RECORDER_EASE[n.midi + t] ?? 9) * n.dur, 0);
  return fits.reduce((best, t) => (cost(t) < cost(best) - 1e-9 ? t : best), fits[0]);
}

export function moveLabel(semis: number, tonic: number, style: NameStyle): string {
  const name = noteName(60 + pcOf(tonic + semis), style);
  if (semis === 0) return "";
  if (Math.abs(semis) === 12) return semis > 0 ? "Moved up an octave to fit" : "Moved down an octave to fit";
  return `Moved to ${name} so it fits`;
}

// Recorder fingering (soprano, as written: c' = the lowest note), from
// Yamaha's soprano recorder fingering charts, Baroque and German
// (yamaha.com musical instrument guide, fingering_baroque.pdf and
// fingering_german.pdf): the standard fingering for each note, no
// alternates. Each chart: the thumb hole (at the back), then holes 1–7
// from the top (1–3 left hand, 4–7 right hand). x = covered, o = open,
// h = half-covered (the thumb "pinched" for high notes; the double holes
// 6 and 7 half-covered for the low sharps). The two systems differ only on
// Fa and Fa♯, low and high. npm run check:rainbow-stage checks both charts
// against a separately written copy and against the rules of each system.
export type Fingering = "baroque" | "german";
export const FINGERINGS: Record<Fingering, { label: string; detail: string }> = {
  baroque: { label: "Baroque (English)", detail: "Most school recorders: forked Fa (thumb, 1 2 3 4, 6 7)" },
  german: { label: "German", detail: "Recorders marked “G”: simple Fa (thumb, 1 2 3 4)" },
};
export type Hole = "x" | "o" | "h";
const BAROQUE: Record<number, string> = {
  60: "xxxxxxxx", // Do
  61: "xxxxxxxh",
  62: "xxxxxxxo", // Re
  63: "xxxxxxho",
  64: "xxxxxxoo", // Mi
  65: "xxxxxoxx", // Fa (forked)
  66: "xxxxoxxo", // Fa♯
  67: "xxxxoooo", // Sol
  68: "xxxoxxho",
  69: "xxxooooo", // La
  70: "xxoxxooo", // Si♭
  71: "xxoooooo", // Si
  72: "xoxooooo", // Do'
  73: "oxxooooo",
  74: "ooxooooo", // Re'
  75: "ooxxxxxo",
  76: "hxxxxxoo", // Mi' (thumb half-hole)
  77: "hxxxxoxo", // Fa'
  78: "hxxxoxoo", // Fa♯'
  79: "hxxxoooo", // Sol'
};
export const RECORDER_CHART: Record<Fingering, Record<number, string>> = {
  baroque: BAROQUE,
  german: { ...BAROQUE, 65: "xxxxxooo", 66: "xxxxoxxx", 77: "hxxxxooo", 78: "hxxxoxox" },
};
// Each hole's state for `midi` (index 0 = the thumb).
export function recorderHoles(midi: number, system: Fingering): Hole[] {
  return ((RECORDER_CHART[system][midi] ?? "oooooooo").split("") as Hole[]);
}

// --- the accompaniment's chord pattern ---------------------------------------------------------

// The chords part sounds as a pattern, not a held chord: the bass takes the
// first beat and the chord answers ("oom-pah-pah" in 3/4, "boom-chick" in
// 2/4 and 4/4, the off-beat eighths in 6/8 and 3/8). Positions within a bar,
// in quarter notes; `accent` strums are a little louder. A chord too short
// to reach any of them is strummed once, as it starts. The score still shows
// the chord as one block (that is what a child plays).
export const STRUM_PATTERN: Record<Time, { at: number; len: number; accent: boolean }[]> = {
  "2/4": [{ at: 1, len: 0.45, accent: true }, { at: 1.5, len: 0.4, accent: false }],
  "3/4": [{ at: 1, len: 0.7, accent: true }, { at: 2, len: 0.7, accent: false }],
  "4/4": [{ at: 1, len: 0.7, accent: true }, { at: 2.5, len: 0.4, accent: false }, { at: 3, len: 0.7, accent: true }],
  "3/8": [{ at: 0.5, len: 0.4, accent: true }, { at: 1, len: 0.4, accent: false }],
  "6/8": [{ at: 0.5, len: 0.4, accent: true }, { at: 1, len: 0.4, accent: false }, { at: 2, len: 0.4, accent: true }, { at: 2.5, len: 0.4, accent: false }],
};

// The strums for a chord lasting [start, start + dur) (quarter notes from
// the song's start; bar lines from s.pickup), as offsets from `start`.
export function chordStrums(s: Pick<Song, "time" | "pickup">, start: number, dur: number): { at: number; len: number; accent: boolean }[] {
  const { barQ } = TIME_INFO[s.time];
  const out: { at: number; len: number; accent: boolean }[] = [];
  const firstBar = Math.floor((start - s.pickup) / barQ + 1e-9);
  for (let bar = firstBar; s.pickup + bar * barQ < start + dur - 1e-9; bar++) {
    for (const p of STRUM_PATTERN[s.time]) {
      const t = s.pickup + bar * barQ + p.at;
      if (t >= start - 1e-9 && t < start + dur - 1e-9) out.push({ at: t - start, len: Math.min(p.len, start + dur - t), accent: p.accent });
    }
  }
  if (!out.length) out.push({ at: 0, len: Math.min(0.7, dur), accent: true });
  return out;
}

// --- the parts as timed events --------------------------------------------------------------------

export interface PartEvent {
  part: PartId;
  midi: number | null; // null: a body-percussion hit
  lane?: RhythmLane;
  start: number;
  dur: number;
  chord?: string;
}

export interface Arrangement {
  song: Song; // as moved for the instrument
  move: number;
  chords: Chord[];
  events: PartEvent[]; // every part, sorted by start
}

export function arrange(base: Song, inst: Instrument, level: Level): Arrangement | null {
  const move = fitMove(base.notes, inst, level, base.chordPlan);
  if (move === null) return null;
  const song = transposeSong(base, move);
  const chords = chordsFor(song);
  const events: PartEvent[] = [];
  for (const n of song.notes) events.push({ part: "melody", midi: n.midi, start: n.start, dur: n.dur });
  for (const c of chords) {
    events.push({ part: "bass", midi: bassMidi(c.root), start: c.start, dur: c.dur, chord: c.name });
    for (const m of chordMidis(c)) events.push({ part: "chords", midi: m, start: c.start, dur: c.dur, chord: c.name });
  }
  for (const h of rhythmPart(song, level)) events.push({ part: "rhythm", midi: null, lane: h.lane, start: h.start, dur: h.dur });
  events.sort((a, b) => a.start - b.start);
  return { song, move, chords, events };
}

// --- tempo and timing ----------------------------------------------------------------------------

export const TEMPO = { min: 40, max: 160, step: 4 };

// Seconds per quarter note at `bpm` metre beats a minute.
export const quarterSeconds = (time: Time, bpm: number) => 60 / bpm / TIME_INFO[time].beatQ;

export function startTempo(s: Song, level: Level): number {
  const t = Math.round((s.bpm * LEVEL_TEMPO[level]) / TEMPO.step) * TEMPO.step;
  return clampTempo(t);
}
export const clampTempo = (bpm: number) => Math.max(TEMPO.min, Math.min(TEMPO.max, Math.round(bpm)));

// The count-in (lib/countIn.ts): one click on each beat of one bar, in the
// song's tempo and metre: "1 2 3 4" in 4/4, "1 2 3" in 3/4, "1 2" in 2/4
// and in 6/8 (two dotted-quarter beats); 3/8, one beat a bar, counts two
// bars. It ends on the bar line where the music starts, one beat after the
// last click. A pick-up of a whole beat or more takes the place of the
// clicks it covers, so the first note comes one beat after the last click;
// a shorter one comes in during that last beat.
export function countInBeats(time: Time): number {
  return Math.max(2, TIME_INFO[time].beats);
}
export function countInLength(time: Time): number {
  return countInBeats(time) * TIME_INFO[time].beatQ;
}

// Where playing from `from` really starts (quarter notes): with the
// count-in, that many beats before the bar line at or after `from`.
export function playStart(s: Song, from: number, countIn: boolean): number {
  if (!countIn) return from;
  const line = from <= 1e-6 ? s.pickup : from;
  return line - countInLength(s.time);
}

export interface Click {
  at: number; // quarter notes
  accent: boolean;
  count: number | null; // the count-in number shown, or null (metronome)
}

// Count-in clicks before `line` (the bar line the music starts on), none
// where a pick-up already plays.
export function countInClicks(s: Song, line: number): Click[] {
  const first = Math.min(line, ...s.notes.filter((n) => n.start < line - 1e-6 && n.start > line - countInLength(s.time) - 1e-6).map((n) => n.start));
  return evenCountIn(countInBeats(s.time), TIME_INFO[s.time].beatQ)
    .map((k) => ({ at: line + k.at, accent: k.accent, count: k.count }))
    .filter((k) => k.at < first - 1e-6);
}

export function metronomeClicks(s: Song): Click[] {
  return beatTimes(s).map((b) => ({ at: b.at, accent: b.downbeat, count: null }));
}

// The transport: a song position (quarter notes) that moves on at the
// tempo, maybe looping a phrase. `segments` map audio time to position, so
// the picture follows the sound exactly even across tempo changes and loops.
export interface Segment {
  time: number; // audio seconds at `pos`
  pos: number;
  qs: number; // seconds per quarter note from here
}

export function posAt(segments: Segment[], time: number): number {
  let seg = segments[0];
  for (const s of segments) if (s.time <= time + 1e-9) seg = s;
  return seg.pos + (time - seg.time) / seg.qs;
}

export interface SchedItem<E> {
  at: number; // audio seconds
  seconds: number;
  item: E;
}

export interface Scheduler<E> {
  cur: number; // position scheduled up to
  curTime: number; // its audio time
  qs: number;
  loop: { start: number; end: number } | null;
  end: number; // stop here (the song's end)
  segments: Segment[];
  done: boolean;
}

export function newScheduler<E>(pos: number, time: number, qs: number, end: number, loop: Scheduler<E>["loop"] = null): Scheduler<E> {
  return { cur: pos, curTime: time, qs, loop, end, segments: [{ time, pos, qs }], done: false };
}

// Schedules everything that starts before `until` (audio seconds). `items`
// are timed in quarter notes; a loop jumps back from loop.end to
// loop.start (playing that stretch again). Returns what to play.
export function scheduleUntil<E extends { start: number; dur: number }>(sch: Scheduler<E>, items: E[], until: number): SchedItem<E>[] {
  const out: SchedItem<E>[] = [];
  let guard = 0;
  while (!sch.done && sch.curTime < until - 1e-9 && guard++ < 1000) {
    const stop = sch.loop ? Math.min(sch.loop.end, sch.end) : sch.end;
    const step = Math.min(stop, sch.cur + Math.max(0.25, (until - sch.curTime) / sch.qs));
    for (const it of items) {
      if (it.start >= sch.cur - 1e-9 && it.start < step - 1e-9) {
        const until2 = sch.loop ? Math.min(it.start + it.dur, sch.loop.end) : it.start + it.dur;
        out.push({ at: sch.curTime + (it.start - sch.cur) * sch.qs, seconds: Math.max(0.05, (until2 - it.start) * sch.qs), item: it });
      }
    }
    sch.curTime += (step - sch.cur) * sch.qs;
    sch.cur = step;
    if (sch.cur >= stop - 1e-9) {
      if (sch.loop && stop === sch.loop.end && sch.loop.end <= sch.end + 1e-9) {
        sch.cur = sch.loop.start;
        sch.segments.push({ time: sch.curTime, pos: sch.cur, qs: sch.qs });
      } else sch.done = true;
    }
  }
  return out;
}

// A new tempo from the scheduled point on (what is already scheduled keeps
// its timing).
export function setSchedulerTempo<E>(sch: Scheduler<E>, qs: number): void {
  if (Math.abs(qs - sch.qs) < 1e-12) return;
  sch.qs = qs;
  sch.segments.push({ time: sch.curTime, pos: sch.cur, qs });
}

// --- practice: what the child plays, and the scoring ---------------------------------------------

export interface Target {
  index: number;
  key: string; // the lane / key / bar it is played on: "m60" for a note, "r:clap" for a hit
  start: number; // quarter notes
  dur: number;
  time: number; // seconds from the song's first note
}

export const targetKeyOf = (midi: number) => `m${midi}`;

export function targetsFor(arr: Arrangement, inst: Instrument, qs: number): Target[] {
  const src = inst.view === "rhythm" ? arr.events.filter((e) => e.part === "rhythm") : arr.events.filter((e) => e.part === "melody");
  return src.map((e, index) => ({ index, key: e.midi === null ? `r:${e.lane}` : targetKeyOf(e.midi), start: e.start, dur: e.dur, time: e.start * qs }));
}

export interface Win {
  perfect: number;
  good: number;
}

// Rhythm Jump's windows (seconds either side), each kept under 45 % of the
// gap to the notes before and after it, so a tap never counts for two.
// Notes played together (body percussion) don't narrow each other.
export function windowsFor(targets: Target[], level: Level): Win[] {
  const w = WINDOWS[level as RhythmLevel];
  const times = [...new Set(targets.map((t) => Math.round(t.time * 1e6) / 1e6))].sort((a, b) => a - b);
  return targets.map((t) => {
    const i = times.indexOf(Math.round(t.time * 1e6) / 1e6);
    const before = i > 0 ? t.time - times[i - 1] : Infinity;
    const after = i < times.length - 1 ? times[i + 1] - t.time : Infinity;
    const cap = 0.45 * Math.min(before, after);
    const good = Math.min(w.good, cap);
    return { perfect: Math.min(w.perfect, good * 0.6), good };
  });
}

export type TapJudgement = { kind: "hit"; index: number; rating: Rating; offset: number } | { kind: "wrong"; index: number } | { kind: "extra" } | { kind: "ignore" };

// A tap on `key` at `rel` seconds (from the song's first note, device
// delay already taken off). Hit: the nearest unplayed target on that key
// within its window. Wrong: an unplayed target is due now, on another key.
// Extra: nothing due. Before the music or after it: ignored.
export function judgeTap(rel: number, key: string, targets: Target[], wins: Win[], results: (Rating | null)[], songSeconds: number): TapJudgement {
  if (rel < -0.25 || rel > songSeconds + 0.3) return { kind: "ignore" };
  let best = -1;
  let bestD = Infinity;
  targets.forEach((t, i) => {
    if (results[i] !== null || t.key !== key) return;
    const d = rel - t.time;
    if (Math.abs(d) <= wins[i].good && Math.abs(d) < Math.abs(bestD)) {
      best = i;
      bestD = d;
    }
  });
  if (best >= 0) return { kind: "hit", index: best, rating: rate(bestD, wins[best]), offset: bestD };
  const due = targets.findIndex((t, i) => results[i] === null && Math.abs(rel - t.time) <= wins[i].good);
  if (due >= 0) return { kind: "wrong", index: due };
  return { kind: "extra" };
}

// Targets whose window has passed unplayed are misses.
export function missedBy(rel: number, targets: Target[], wins: Win[], results: (Rating | null)[]): number[] {
  return targets.map((t, i) => (results[i] === null && rel > t.time + wins[i].good ? i : -1)).filter((i) => i >= 0);
}

// A wrong note or an extra tap takes a little off, as a splash does in Rhythm Jump.
export function accuracy(results: (Rating | null)[], slips: number): number {
  return rjAccuracy(results.map((r) => r ?? "miss"), slips);
}
export const starsFor = rjStars;

// --- settings ------------------------------------------------------------------------------------

export interface StageSettings {
  mode: Mode;
  level: Level;
  song: string; // a song id ("garden-…" for a Sound Garden melody)
  instrument: InstrumentId;
  show: Record<PartId, boolean>;
  mute: Record<PartId, boolean>;
  bpm: number | null; // null: the song's own tempo for the level
  countIn: boolean;
  metronome: boolean;
  names: NameStyle;
  notation: boolean;
  noteNames: boolean; // names on the notes
  fingering: Fingering; // the recorder's fingering system
}

export function defaultShow(inst: InstrumentId): Record<PartId, boolean> {
  return inst === "body" ? { melody: false, bass: false, chords: false, rhythm: true } : { melody: true, bass: false, chords: false, rhythm: false };
}

export function normalizeSettings(raw: Partial<StageSettings> | null | undefined, gardenIds: string[] = []): StageSettings {
  const r = raw ?? {};
  const mode: Mode = r.mode === "class" ? "class" : "practice";
  const level: Level = r.level === "medium" || r.level === "hard" ? r.level : "easy";
  const instrument: InstrumentId = INSTRUMENT_KEYS.includes(r.instrument as InstrumentId) ? (r.instrument as InstrumentId) : "boomwhackers";
  // the level's songs that fit the instrument (the recorder's Easy notes are few)
  const fitting = songsFor(level).filter((x) => fitMove(x.notes, INSTRUMENTS[instrument], level, x.chordPlan) !== null);
  const list = (fitting.length ? fitting : songsFor(level)).map((x) => x.id);
  const song = typeof r.song === "string" && (list.includes(r.song) || gardenIds.includes(r.song)) ? r.song : list[0];
  const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
  const parts = (v: unknown, d: Record<PartId, boolean>): Record<PartId, boolean> => {
    const o = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
    return { melody: bool(o.melody, d.melody), bass: bool(o.bass, d.bass), chords: bool(o.chords, d.chords), rhythm: bool(o.rhythm, d.rhythm) };
  };
  const show = parts(r.show, defaultShow(instrument));
  if (!PART_KEYS.some((p) => show[p])) show[instrument === "body" ? "rhythm" : "melody"] = true;
  return {
    mode,
    level,
    song,
    instrument,
    show,
    mute: parts(r.mute, { melody: false, bass: false, chords: false, rhythm: false }),
    bpm: typeof r.bpm === "number" && Number.isFinite(r.bpm) ? clampTempo(r.bpm) : null,
    countIn: bool(r.countIn, true),
    metronome: bool(r.metronome, false),
    names: r.names === "letters" ? "letters" : "solfege",
    notation: bool(r.notation, true),
    noteNames: bool(r.noteNames, true),
    fingering: r.fingering === "german" ? "german" : "baroque",
  };
}
