// Rhythm Circus (March or Waltz): feeling the metre. A short piece plays
// (8 bars); the child decides how its beats group: in 2 (a march), in 3
// (a waltz) or, from Medium up, in 4; on Hard 6/8 (felt in 2 big beats)
// against 3/4. The music, the arrangement rules, the round makers, the
// Find Beat 1 timing judge and the scoring live here; the circus is in
// components/rhythmCircus. Checked by scripts/check-rhythm-circus.ts.
//
// Music is only public domain or original:
//   * public-domain marches and waltzes whose melody notes were copied
//     from public-domain editions on the Mutopia Project (every one marked
//     "Copyright: Public Domain"; the reference MIDI files are kept locally
//     in music-sources/, not in the app). Bars, notes and lengths are the
//     source's; ornaments (grace notes) are left out. The accompaniment is
//     our own simple arrangement over chords read from the source's left
//     hand;
//   * original short pieces made by the game from patterns (`makeOriginal`).
// Every piece is listed with its source on the Credits page.

import { WINDOWS as JUMP_WINDOWS, type Rating } from "@/lib/rhythmJump";

export type Level = "easy" | "medium" | "hard";
export type Mode = "march-waltz" | "find-one" | "count" | "conductor";
export type Metre = "2/4" | "3/4" | "4/4" | "6/8";
export type Felt = 2 | 3 | 4; // beats felt in a bar
export type Answer = "march" | "waltz" | Felt;

export const LEVEL_KEYS: Level[] = ["easy", "medium", "hard"];

export const LEVELS: Record<Level, { label: string; detail: string; metres: Metre[] }> = {
  easy: { label: "Easy", detail: "March (2) or waltz (3), with a clear oom-pah / oom-pah-pah, slow", metres: ["2/4", "3/4"] },
  medium: { label: "Medium", detail: "Beats in 2, 3 and 4, a lighter accompaniment, different speeds", metres: ["2/4", "3/4", "4/4"] },
  hard: { label: "Hard", detail: "Adds 6/8 (2 big beats) against 3/4, melody-led pieces", metres: ["2/4", "3/4", "4/4", "6/8"] },
};

export const MODES: Record<Mode, { label: string; detail: string; levels: Level[]; scoredBy: "answers" | "timing" }> = {
  "march-waltz": { label: "March or Waltz", detail: "Listen: does it march in 2 or waltz in 3?", levels: ["easy", "medium", "hard"], scoredBy: "answers" },
  "find-one": { label: "Find Beat 1", detail: "Tap the big drum on every strong beat 1", levels: ["easy", "medium", "hard"], scoredBy: "timing" },
  count: { label: "Count It", detail: "How many beats in a bar: 2, 3 or 4?", levels: ["medium", "hard"], scoredBy: "answers" },
  conductor: { label: "Conductor", detail: "Pick the conducting pattern that fits: in 2, 3 or 4", levels: ["hard"], scoredBy: "answers" },
};
export const MODE_KEYS: Mode[] = ["march-waltz", "find-one", "count", "conductor"];
export const modesFor = (level: Level): Mode[] => MODE_KEYS.filter((m) => MODES[m].levels.includes(level));

export const ROUND_CHOICES = [5, 10, 15] as const;

export interface CircusSettings {
  level: Level;
  mode: Mode;
  rounds: (typeof ROUND_CHOICES)[number];
  timed: boolean;
  counting: boolean; // show 1 2 / 1 2 3 under the act
}

export function normalizeSettings(s: Partial<Record<keyof CircusSettings, unknown>>): CircusSettings {
  const level = LEVEL_KEYS.includes(s.level as Level) ? (s.level as Level) : "easy";
  const modes = modesFor(level);
  const mode = modes.includes(s.mode as Mode) ? (s.mode as Mode) : modes[0];
  const rounds = ROUND_CHOICES.includes(s.rounds as 5) ? (s.rounds as CircusSettings["rounds"]) : 10;
  return { level, mode, rounds, timed: s.timed === true, counting: s.counting !== false };
}

// --- metres ---------------------------------------------------------------------

// `barQ` = the bar in quarter notes; `beatQ` = one felt beat in quarter
// notes (6/8: a dotted quarter); `felt` = beats felt in a bar.
export const METRES: Record<Metre, { barQ: number; beatQ: number; felt: Felt }> = {
  "2/4": { barQ: 2, beatQ: 1, felt: 2 },
  "3/4": { barQ: 3, beatQ: 1, felt: 3 },
  "4/4": { barQ: 4, beatQ: 1, felt: 4 },
  "6/8": { barQ: 3, beatQ: 1.5, felt: 2 },
};

// The right answer for each question type.
export const marchOrWaltz = (m: Metre): "march" | "waltz" => (METRES[m].felt === 3 ? "waltz" : "march");
export const feltBeats = (m: Metre): Felt => METRES[m].felt;
export function rightAnswer(mode: Mode, m: Metre): Answer {
  return mode === "march-waltz" ? marchOrWaltz(m) : feltBeats(m);
}
export function answerFelt(a: Answer): Felt {
  return a === "march" ? 2 : a === "waltz" ? 3 : a;
}
export function answersFor(mode: Mode, level: Level): Answer[] {
  if (mode === "march-waltz") return ["march", "waltz"];
  if (mode === "find-one") return [];
  return level === "easy" ? [2, 3] : [2, 3, 4];
}

// The counting shown under the act: "1 2" (6/8: "1 2" too, two big beats).
export const countingFor = (felt: Felt) => Array.from({ length: felt }, (_, i) => String(i + 1));

// --- the pieces -----------------------------------------------------------------

export type Origin = "public-domain" | "original";

export interface Piece {
  id: string;
  title: string;
  // Composer and year (public domain), or "Original (Ritmo)".
  source: string;
  origin: Origin;
  // Where the notes come from (public domain): the Mutopia piece, its
  // edition and the bars used.
  reference?: string;
  mutopiaId?: number;
  metre: Metre;
  levels: Level[];
  // Melody: bars split by "|"; "D5:0.5" a note and its length in quarter
  // notes, "r:0.5" a rest. Every bar adds up to the metre.
  melody: string;
  // Chords, bars split by "|": "D", "A7", "Bm", "B5" (root + fifth),
  // "Ebdim"; several in a bar split it evenly, or "Bm:1 F#7:2" gives each
  // one its length in felt beats.
  chords: string;
  // For the check: the source's notes are the melody moved by this many
  // semitones (Mountain King is written low in the left hand).
  transpose?: number;
}

const MUT = (id: number, edition: string, bars: string) => `Mutopia Project, piece ${id} (${edition}), ${bars}`;

export const PIECES: Piece[] = [
  // ---- in 2: marches ----
  {
    id: "wooden-soldiers",
    title: "March of the Wooden Soldiers (Album for the Young, Op. 39 No. 5)",
    source: "P. I. Tchaikovsky, 1878",
    origin: "public-domain",
    reference: MUT(1806, "Schirmer, 1904", "bars 1–8"),
    mutopiaId: 1806,
    metre: "2/4",
    levels: ["easy", "medium", "hard"],
    melody:
      "D5:0.5 r:0.5 D5:0.5 r:0.5 | B4:0.75 A#4:0.25 B4:0.5 r:0.25 C#5:0.25 | D5:0.5 r:0.5 D5:0.5 r:0.5 | B4:0.75 A#4:0.25 B4:0.5 r:0.25 C#5:0.25 | D5:0.5 r:0.5 E5:0.5 r:0.5 | F#5:0.5 r:0.5 F#5:0.5 r:0.5 | G5:0.5 r:0.25 F#5:0.25 E5:0.5 r:0.25 D5:0.25 | E5:0.5 r:1.5",
    chords: "D | G A7 | D | G A7 | D A | D | D A7 | A",
  },
  {
    id: "marche-militaire",
    title: "Marche militaire No. 1 (Op. 51, D. 733)",
    source: "F. Schubert, 1818",
    origin: "public-domain",
    reference: MUT(1545, "Breitkopf & Härtel", "bars 9–16, top part"),
    mutopiaId: 1545,
    metre: "2/4",
    levels: ["easy", "medium", "hard"],
    melody:
      "A5:1 G5:0.5 F#5:0.5 | E5:1 F#5:0.5 E5:0.5 | D5:1 E5:0.5 F#5:0.5 | A4:0.75 B4:0.25 A4:0.5 r:0.5 | A5:1 G5:0.5 F#5:0.5 | B5:1 A5:0.5 F#5:0.5 | G5:0.5 A5:0.25 G5:0.25 F#5:0.5 G5:0.25 F#5:0.25 | E5:0.25 E5:0.25 F#5:0.25 G5:0.25 A5:0.25 B5:0.25 C#6:0.25 D6:0.25",
    chords: "D | A7 | D | A7 | D | B7 | Em | A7",
  },
  {
    id: "alla-turca",
    title: "Rondo alla Turca (Piano Sonata K. 331)",
    source: "W. A. Mozart, 1783",
    origin: "public-domain",
    reference: MUT(108, "from IMSLP", "bars 1–8 (after the upbeat), grace notes left out"),
    mutopiaId: 108,
    metre: "2/4",
    levels: ["medium", "hard"],
    melody:
      "C5:0.5 r:0.5 D5:0.25 C5:0.25 B4:0.25 C5:0.25 | E5:0.5 r:0.5 F5:0.25 E5:0.25 D#5:0.25 E5:0.25 | B5:0.25 A5:0.25 G#5:0.25 A5:0.25 B5:0.25 A5:0.25 G#5:0.25 A5:0.25 | C6:1 A5:0.5 C6:0.5 | B5:0.5 A5:0.5 G5:0.5 A5:0.5 | B5:0.5 A5:0.5 G5:0.5 A5:0.5 | B5:0.5 A5:0.5 G5:0.5 F#5:0.5 | E5:1 E5:0.5 F5:0.5",
    chords: "Am | Am | Am | Am | Em | Em | Em | Em",
  },
  {
    id: "musette",
    title: "Musette in D (Notebook for Anna Magdalena Bach, BWV Anh. 126)",
    source: "Anonymous (Notebook for Anna Magdalena Bach), c. 1725",
    origin: "public-domain",
    reference: MUT(79, "Bach-Gesellschaft", "bars 1–8"),
    mutopiaId: 79,
    metre: "2/4",
    levels: ["medium", "hard"],
    melody:
      "A5:1 G5:0.25 F#5:0.25 E5:0.25 D5:0.25 | A5:1 G5:0.25 F#5:0.25 E5:0.25 D5:0.25 | F#4:0.25 G4:0.25 A4:0.5 G4:0.5 F#4:0.5 | E4:0.5 A4:0.5 F#4:0.5 D4:0.5 | A5:1 G5:0.25 F#5:0.25 E5:0.25 D5:0.25 | A5:1 G5:0.25 F#5:0.25 E5:0.25 D5:0.25 | F#4:0.25 G4:0.25 A4:0.5 G4:0.5 F#4:0.5 | E4:0.5 A4:0.5 D4:1",
    chords: "D | D | D | A D | D | D | D | A D",
  },
  // ---- in 4 ----
  {
    id: "ode-to-joy",
    title: "Ode to Joy (Symphony No. 9)",
    source: "L. van Beethoven, 1824",
    origin: "public-domain",
    reference: MUT(528, "hymn setting", "bars 1–8, top voice"),
    mutopiaId: 528,
    metre: "4/4",
    levels: ["medium", "hard"],
    melody:
      "B4:1 B4:1 C5:1 D5:1 | D5:1 C5:1 B4:1 A4:1 | G4:1 G4:1 A4:1 B4:1 | B4:1.5 A4:0.5 A4:2 | B4:1 B4:1 C5:1 D5:1 | D5:1 C5:1 B4:1 A4:1 | G4:1 G4:1 A4:1 B4:1 | A4:1.5 G4:0.5 G4:2",
    chords: "G:2 C:1 G:1 | Em:1 D:1 G:1 D:1 | G:2 D:1 G:1 | D | G:2 C:1 G:1 | Em:1 D:1 G:1 D:1 | G:2 D:1 G:1 | D:2 G:2",
  },
  {
    id: "mountain-king",
    title: "In the Hall of the Mountain King (Peer Gynt, Op. 46 No. 4)",
    source: "E. Grieg, 1875",
    origin: "public-domain",
    reference: MUT(1888, "The University Society, 1918", "bars 2–9, two octaves up"),
    mutopiaId: 1888,
    metre: "4/4",
    levels: ["medium", "hard"],
    transpose: 24,
    melody:
      "B3:0.25 r:0.25 C#4:0.25 r:0.25 D4:0.25 r:0.25 E4:0.25 r:0.25 F#4:0.25 r:0.25 D4:0.25 r:0.25 F#4:0.5 r:0.5 | F4:0.25 r:0.25 C#4:0.25 r:0.25 F4:0.5 r:0.5 E4:0.25 r:0.25 C4:0.25 r:0.25 E4:0.5 r:0.5 | B3:0.25 r:0.25 C#4:0.25 r:0.25 D4:0.25 r:0.25 E4:0.25 r:0.25 F#4:0.25 r:0.25 D4:0.25 r:0.25 F#4:0.25 r:0.25 B4:0.25 r:0.25 | A4:0.25 r:0.25 F#4:0.25 r:0.25 D4:0.25 r:0.25 F#4:0.25 r:0.25 A4:1.75 r:0.25 | B4:0.25 r:0.25 C#5:0.25 r:0.25 D5:0.25 r:0.25 E5:0.25 r:0.25 F#5:0.25 r:0.25 D5:0.25 r:0.25 F#5:0.5 r:0.5 | F5:0.25 r:0.25 C#5:0.25 r:0.25 F5:0.5 r:0.5 E5:0.25 r:0.25 C5:0.25 r:0.25 E5:0.5 r:0.5 | B4:0.25 r:0.25 C#5:0.25 r:0.25 D5:0.25 r:0.25 E5:0.25 r:0.25 F#5:0.25 r:0.25 D5:0.25 r:0.25 F#5:0.25 r:0.25 B5:0.25 r:0.25 | A5:0.25 r:0.25 F#5:0.25 r:0.25 D5:0.25 r:0.25 F#5:0.25 r:0.25 A5:1.75 r:0.25",
    chords: "B5 | B5 | B5 | D5 | B5 | B5 | B5 | D5",
  },
  // ---- in 3: waltzes ----
  {
    id: "brahms-waltz",
    title: "Waltz in A-flat (Op. 39 No. 15)",
    source: "J. Brahms, 1865",
    origin: "public-domain",
    reference: MUT(794, "ed. R. Joseffy", "bars 1–8, top voice"),
    mutopiaId: 794,
    metre: "3/4",
    levels: ["easy", "medium", "hard"],
    melody:
      "C5:1.5 G#4:0.5 G#4:0.5 C5:0.5 | C5:1.5 G#4:0.5 G#4:0.5 C5:0.5 | C#5:0.5 D#5:0.25 C#5:0.25 C5:1 A#4:1 | C5:1.5 G#4:0.5 G#4:0.5 D#5:0.5 | F5:1.5 C5:0.5 C5:0.5 D#5:0.5 | F5:1.5 C5:0.5 C5:0.5 D#5:0.5 | G5:0.5 F5:0.5 D#5:1 D5:1 | D#5:1.5 G4:0.5 G4:0.5 C5:0.5",
    chords: "Ab | Ab | Db | Ab | Fm:2 Ab:1 | Fm:2 Ab:1 | Cm:2 G7:1 | Cm",
  },
  {
    id: "chopin-b-minor",
    title: "Waltz in B minor (Op. 69 No. 2)",
    source: "F. Chopin, 1829",
    origin: "public-domain",
    reference: MUT(511, "Peters, ed. H. Scholtz", "bars 1–8, top voice"),
    mutopiaId: 511,
    metre: "3/4",
    levels: ["medium", "hard"],
    melody:
      "F#5:1.5 G5:0.5 F#5:0.5 C#5:0.5 | D5:0.5 B4:0.5 A#4:2 | F#5:1.5 G5:0.5 F#5:0.5 C#5:0.5 | E5:0.5 D5:0.5 B4:2 | F#5:1.5 G5:0.5 F5:0.5 F#5:0.5 | B5:0.5 D6:0.5 D6:1 F5:1 | D6:2 E5:1 | C#6:1.5 B5:0.5 A#5:0.5 G5:0.5",
    chords: "Bm | Bm:1 F#7:2 | F#7 | F#7:1 Bm:2 | Bm | Bm:2 E7:1 | E7:2 Em:1 | Em:2 F#7:1",
  },
  {
    id: "minute-waltz",
    title: "“Minute” Waltz (Op. 64 No. 1)",
    source: "F. Chopin, 1847",
    origin: "public-domain",
    reference: MUT(483, "Edition Peters", "bars 9–16"),
    mutopiaId: 483,
    metre: "3/4",
    levels: ["hard"],
    melody:
      "A#5:1.5 G#5:0.5 F#5:0.5 F5:0.5 | F5:0.5 D#5:0.5 D#5:0.5 D5:0.5 D#5:1 | A#5:1.5 G#5:0.5 F#5:0.5 F5:0.5 | F5:0.5 D#5:0.5 D5:0.5 D#5:0.5 F5:0.5 A#4:0.5 | G4:0.5 G#4:0.5 C5:0.5 A#4:0.5 G4:0.5 G#4:0.5 | C5:0.5 A#4:0.5 G4:0.5 G#4:0.5 C5:0.5 A#4:0.5 | G4:0.5 G#4:0.5 C5:0.5 A#4:0.5 G4:0.5 G#4:0.5 | A#4:0.5 C5:0.5 C#5:0.5 D#5:0.5 F5:0.5 F#5:0.5",
    chords: "Ab7 | Ab7 | Ab7 | Ab7 | Db | Db | Db | Db",
  },
  // ---- 6/8, felt in 2: marches ----
  {
    id: "liberty-bell",
    title: "The Liberty Bell (march)",
    source: "J. P. Sousa, 1893",
    origin: "public-domain",
    reference: MUT(625, "The John Church Company", "bars 5–12"),
    mutopiaId: 625,
    metre: "6/8",
    levels: ["hard"],
    melody:
      "A4:0.5 r:0.5 A4:0.5 A4:0.5 G#4:0.5 A4:0.5 | F5:0.5 r:0.5 C5:0.5 C5:0.5 r:0.5 A4:0.5 | A#4:1 A#4:0.5 A#4:1 C5:0.5 | D5:2.5 A#4:0.5 | G4:0.5 r:0.5 G4:0.5 G4:0.5 F#4:0.5 G4:0.5 | E5:0.5 r:0.5 D5:0.5 D5:0.5 r:0.5 A#4:0.5 | A4:0.5 r:0.5 A4:0.5 A4:0.5 r:0.5 A#4:0.5 | C5:2.5 C5:0.5",
    chords: "F | F | C7 | Gm C7 | C7 | C7 | F | C7 F",
  },
  {
    id: "el-capitan",
    title: "El Capitan (march)",
    source: "J. P. Sousa, 1895",
    origin: "public-domain",
    reference: MUT(600, "The John Church Company", "bars 5–12"),
    mutopiaId: 600,
    metre: "6/8",
    levels: ["hard"],
    melody:
      "C5:0.5 r:1 D5:1.5 | E5:0.5 r:0.5 C5:0.5 E5:0.5 r:0.5 E5:0.5 | G5:0.5 r:0.5 C5:0.5 E5:0.5 D5:0.5 C5:0.5 | F5:0.5 r:0.5 F5:0.5 F5:0.5 r:0.5 F5:0.5 | D5:0.5 r:1 E5:1.5 | F5:0.5 r:0.5 D5:0.5 F5:0.5 r:0.5 F5:0.5 | G5:0.5 r:0.5 F5:0.5 D5:0.5 C5:0.5 B4:0.5 | E5:0.5 r:0.5 E5:0.5 E5:1 E5:0.5",
    chords: "C | C | C | G7 | G7 | G7 | G7 | C",
  },
];

// The original pieces' credit (they are made by the game, see makeOriginal).
export const ORIGINALS_CREDIT = {
  title: "Original marches and waltzes",
  source: "Original (Ritmo): short tunes the game makes from patterns",
  origin: "original" as const,
};

// --- reading the notation ------------------------------------------------------

const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function parseDur(s: string): number {
  if (s.includes("/")) {
    const [a, b] = s.split("/").map(Number);
    return a / b;
  }
  return Number(s);
}

export function noteMidi(name: string): number {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`bad note ${name}`);
  return 12 * (Number(m[3]) + 1) + PC[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
}

export interface MelNote {
  midi: number | null; // null = rest
  start: number; // quarter notes from the piece's start
  dur: number;
}

export function parseMelody(melody: string): MelNote[][] {
  let t = 0;
  return melody.split("|").map((bar) =>
    bar
      .trim()
      .split(/\s+/)
      .map((tok) => {
        const [n, d] = tok.split(":");
        const dur = parseDur(d);
        const note: MelNote = { midi: n === "r" ? null : noteMidi(n), start: t, dur };
        t += dur;
        return note;
      })
  );
}

export const barLength = (bar: MelNote[]) => bar.reduce((a, n) => a + n.dur, 0);

export interface Chord {
  root: number; // pitch class
  tones: number[]; // pitch classes, root first
  start: number; // felt beats into the bar
  beats: number;
}

const QUALITY: Record<string, number[]> = { "": [0, 4, 7], m: [0, 3, 7], "7": [0, 4, 7, 10], dim: [0, 3, 6], "5": [0, 7] };

export function parseChord(sym: string): { root: number; tones: number[] } {
  const m = /^([A-G])([#b]?)(m|7|dim|5)?$/.exec(sym);
  if (!m) throw new Error(`bad chord ${sym}`);
  const root = (PC[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + 12) % 12;
  return { root, tones: QUALITY[m[3] ?? ""].map((x) => (root + x) % 12) };
}

// One list of chords per bar, each with its start and length in felt beats.
export function parseChords(chords: string, felt: Felt): Chord[][] {
  return chords.split("|").map((bar) => {
    const toks = bar.trim().split(/\s+/);
    const given = toks.map((t) => (t.includes(":") ? Number(t.split(":")[1]) : null));
    const free = given.filter((g) => g === null).length;
    const left = felt - given.reduce<number>((a, g) => a + (g ?? 0), 0);
    let start = 0;
    return toks.map((t, i) => {
      const beats = given[i] ?? left / free;
      const c = { ...parseChord(t.split(":")[0]), start, beats };
      start += beats;
      return c;
    });
  });
}

// --- tempo --------------------------------------------------------------------

// Felt beats per minute (6/8: dotted quarters), per level and metre. Easy
// is slow; Medium and Hard vary. Waltzes are counted in quarters, so
// their range is higher.
export const TEMPO: Record<Level, Record<Metre, [number, number]>> = {
  easy: { "2/4": [80, 88], "3/4": [108, 120], "4/4": [80, 88], "6/8": [56, 62] },
  medium: { "2/4": [76, 116], "3/4": [100, 150], "4/4": [76, 112], "6/8": [56, 72] },
  hard: { "2/4": [80, 120], "3/4": [104, 160], "4/4": [80, 116], "6/8": [58, 76] },
};

export function pickBpm(level: Level, metre: Metre, rnd: () => number): number {
  const [a, b] = TEMPO[level][metre];
  return Math.round(a + rnd() * (b - a));
}

// Seconds of one felt beat / one quarter note.
export const beatSeconds = (bpm: number) => 60 / bpm;
export const quarterSeconds = (metre: Metre, bpm: number) => 60 / bpm / METRES[metre].beatQ;

// --- the arrangement -----------------------------------------------------------

// Easy: a full, clear oom-pah (bass on 1, chords on the other beats);
// Medium: the same, lighter; Hard: melody-led, only a soft bass note on
// beat 1 (and the half bar in 4/4). Beat 1 is always the accompaniment's
// strongest note.
export type Style = "clear" | "light" | "melody";
export const STYLE: Record<Level, Style> = { easy: "clear", medium: "light", hard: "melody" };

export interface NoteEvent {
  at: number; // seconds from the piece's start
  midi: number;
  dur: number; // seconds
  gain: number;
  part: "melody" | "bass" | "chord";
  bar: number;
  beat: number; // felt beat in the bar (0 = beat 1), for accompaniment
}

const nearest = (pc: number, lo: number) => lo + ((pc - lo) % 12 + 12) % 12; // the first midi ≥ lo with this pitch class

function voiceChord(c: Chord, light: boolean): number[] {
  // Close position from about G3 up, root position-ish.
  const notes = c.tones.map((pc) => nearest(pc, 55)).sort((a, b) => a - b);
  // Light: two notes (the root left out when there are others).
  if (light) return (notes.length > 2 ? notes.filter((m) => m % 12 !== c.root) : notes).slice(0, 2);
  return notes.slice(0, 3);
}

export interface Arranged {
  events: NoteEvent[];
  bars: number;
  barSeconds: number;
  beatSeconds: number;
  felt: Felt;
  seconds: number; // the whole piece
}

export function arrange(piece: Piece, level: Level, bpm: number): Arranged {
  const meter = METRES[piece.metre];
  const qs = quarterSeconds(piece.metre, bpm);
  const bs = beatSeconds(bpm);
  const bars = parseMelody(piece.melody);
  const chords = parseChords(piece.chords, meter.felt);
  const style = STYLE[level];
  const events: NoteEvent[] = [];
  const melGain = style === "melody" ? 0.95 : style === "light" ? 0.85 : 0.75;
  bars.forEach((bar, b) => {
    for (const n of bar) {
      if (n.midi === null) continue;
      // Notes are held a little less than their length (detached, clear).
      events.push({ at: n.start * qs, midi: n.midi, dur: Math.max(0.12, n.dur * qs * 0.9), gain: melGain, part: "melody", bar: b, beat: Math.floor((n.start - b * meter.barQ) / meter.beatQ) });
    }
    const barStart = b * meter.barQ * qs;
    for (let beat = 0; beat < meter.felt; beat++) {
      const c = chords[b].find((x) => beat >= x.start - 1e-6 && beat < x.start + x.beats - 1e-6) ?? chords[b][0];
      const at = barStart + beat * bs;
      const bass = nearest(c.root, 40); // E2..D#3
      const one = beat === 0;
      const mid = meter.felt === 4 && beat === 2; // the half bar in 4/4
      if (style === "melody") {
        if (one || mid) events.push({ at, midi: bass, dur: bs * (meter.felt === 4 ? 1.8 : meter.felt * 0.9), gain: one ? 0.55 : 0.32, part: "bass", bar: b, beat });
        continue;
      }
      const loud = style === "clear" ? 1 : 0.72;
      if (one) {
        events.push({ at, midi: bass, dur: bs * 0.9, gain: 0.95 * loud, part: "bass", bar: b, beat });
        if (style === "clear") events.push({ at, midi: bass - 12 >= 28 ? bass - 12 : bass, dur: bs * 0.9, gain: 0.5 * loud, part: "bass", bar: b, beat });
      } else if (mid) {
        // 4/4: the fifth on beat 3 (a medium beat), then the chord on 4.
        events.push({ at, midi: nearest((c.root + 7) % 12, 40), dur: bs * 0.9, gain: 0.62 * loud, part: "bass", bar: b, beat });
      }
      if ((!one && !mid) || meter.felt === 2) {
        // Chords on the other beats ("pah"). In 2 (2/4 and 6/8) the chord
        // also sits on the off-beat half of each beat: oom-pah, oom-pah.
        const ch = voiceChord(c, style === "light");
        const offs = meter.felt === 2 ? [meter.beatQ * qs * (piece.metre === "6/8" ? 2 / 3 : 0.5)] : [0];
        for (const off of offs) for (const m of ch) events.push({ at: at + off, midi: m, dur: bs * 0.4, gain: (style === "clear" ? 0.42 : 0.3) * (one ? 0.9 : 1), part: "chord", bar: b, beat });
        if (meter.felt === 2 && !one) {
          // beat 2 in a march: a lighter bass (the fifth) on the beat itself
          events.push({ at, midi: nearest((c.root + 7) % 12, 40), dur: bs * 0.45, gain: 0.55 * loud, part: "bass", bar: b, beat });
        }
      }
    }
  });
  const barSeconds = meter.barQ * qs;
  return { events: events.sort((a, z) => a.at - z.at), bars: bars.length, barSeconds, beatSeconds: bs, felt: meter.felt, seconds: bars.length * barSeconds };
}

// The accompaniment's loudness at each beat of a bar (sum of its notes'
// gains), for the check: beat 1 must be the strongest.
export function accompanimentWeights(a: Arranged): number[][] {
  const w = Array.from({ length: a.bars }, () => new Array(a.felt).fill(0));
  for (const e of a.events) if (e.part !== "melody") w[e.bar][e.beat] += e.gain * (e.part === "bass" ? 1.6 : 1);
  return w;
}

// --- original pieces -----------------------------------------------------------

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T>(xs: readonly T[], rnd: () => number): T => xs[Math.floor(rnd() * xs.length)];

const KEYS = [
  { name: "C", pc: 0 },
  { name: "D", pc: 2 },
  { name: "F", pc: 5 },
  { name: "G", pc: 7 },
  { name: "Bb", pc: 10 },
];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const NAMES_SHARP = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];

// 8-bar progressions in scale degrees (1 = I, 4 = IV, 5 = V, 57 = V7, 6 = vi, 2 = ii).
const PROGRESSIONS = [
  [1, 1, 5, 5, 1, 4, 57, 1],
  [1, 4, 1, 57, 1, 4, 57, 1],
  [1, 5, 57, 1, 4, 1, 57, 1],
  [1, 6, 2, 57, 1, 6, 57, 1],
  [1, 1, 4, 4, 57, 57, 1, 1],
];

// Rhythm cells for one bar (quarter notes). The last bar holds a long note.
const CELLS: Record<Metre, number[][]> = {
  "2/4": [[1, 1], [0.5, 0.5, 1], [1, 0.5, 0.5], [0.75, 0.25, 1], [0.5, 0.5, 0.5, 0.5]],
  "3/4": [[2, 1], [1, 1, 1], [1.5, 0.5, 1], [2, 0.5, 0.5], [1, 2]],
  "4/4": [[1, 1, 1, 1], [2, 1, 1], [1, 1, 2], [1.5, 0.5, 1, 1], [0.5, 0.5, 1, 1, 1]],
  "6/8": [[1.5, 1.5], [1, 0.5, 1, 0.5], [1, 0.5, 1.5], [0.5, 0.5, 0.5, 1.5], [1.5, 1, 0.5]],
};
const LAST: Record<Metre, number[]> = { "2/4": [2], "3/4": [3], "4/4": [4], "6/8": [3] };

const TITLES: Record<"march" | "waltz" | "four", string[]> = {
  march: ["Circus Parade", "Big Top March", "Drum Major", "Clown Band March", "Ringmaster's March"],
  waltz: ["Trapeze Waltz", "Spinning Waltz", "Tightrope Waltz", "Carousel Waltz", "Acrobats' Waltz"],
  four: ["Strongman Stomp", "Elephant Walk", "Juggler's Tune", "Stilt Walkers", "Grand Entrance"],
};

// A short original piece in this metre: 8 bars over a simple progression,
// the melody on chord tones at the start of each beat and steps in
// between, ending on the home note.
export function makeOriginal(metre: Metre, levels: Level[], rnd: () => number, n = 0): Piece {
  const key = pick(KEYS, rnd);
  const prog = pick(PROGRESSIONS, rnd);
  const meter = METRES[metre];
  const scale = MAJOR.map((s) => (s + key.pc) % 12);
  const degreeChord = (d: number) => {
    const deg = d === 57 ? 5 : d;
    const root = scale[deg - 1];
    const minor = deg === 2 || deg === 3 || deg === 6;
    return { sym: NAMES_SHARP[root] + (d === 57 ? "7" : minor ? "m" : ""), tones: (d === 57 ? [0, 4, 7, 10] : minor ? [0, 3, 7] : [0, 4, 7]).map((x) => (root + x) % 12) };
  };
  // Melody notes between C4 and E5: the scale's notes in that range.
  const range: number[] = [];
  for (let m = 60; m <= 76; m++) if (scale.includes(m % 12)) range.push(m);
  let idx = range.findIndex((m) => m % 12 === key.pc && m >= 64);
  if (idx < 0) idx = Math.floor(range.length / 2);
  const bars: string[] = [];
  const chordBars: string[] = [];
  prog.forEach((d, b) => {
    const ch = degreeChord(d);
    chordBars.push(ch.sym);
    const last = b === prog.length - 1;
    const cell = last ? LAST[metre] : pick(CELLS[metre], rnd);
    let pos = 0;
    const toks: string[] = [];
    cell.forEach((dur, i) => {
      const onBeat = Math.abs(pos / meter.beatQ - Math.round(pos / meter.beatQ)) < 1e-6;
      if (last) {
        // home: the tonic nearest the current note
        let best = idx;
        range.forEach((m, j) => {
          if (m % 12 === key.pc && Math.abs(j - idx) < Math.abs(best - idx) + (range[best] % 12 === key.pc ? 0 : 99)) best = j;
        });
        idx = best;
      } else if (onBeat || i === 0) {
        // a chord tone near the current note
        const near = range.map((m, j) => ({ m, j })).filter((x) => ch.tones.includes(x.m % 12)).sort((a, z) => Math.abs(a.j - idx) - Math.abs(z.j - idx) + (rnd() - 0.5) * 1.5);
        idx = near[0].j;
      } else {
        const step = pick([-1, 1, 1, -1, 2, -2], rnd);
        idx = Math.max(0, Math.min(range.length - 1, idx + step));
      }
      toks.push(`${NAMES_SHARP[range[idx] % 12]}${Math.floor(range[idx] / 12) - 1}:${dur}`);
      pos += dur;
    });
    bars.push(toks.join(" "));
  });
  const kind = meter.felt === 3 ? "waltz" : meter.felt === 4 ? "four" : "march";
  return {
    id: `original-${metre.replace("/", "-")}-${n}`,
    title: pick(TITLES[kind], rnd),
    source: "Original (Ritmo)",
    origin: "original",
    metre,
    levels,
    melody: bars.join(" | "),
    chords: chordBars.join(" | "),
  };
}

// --- rounds ---------------------------------------------------------------------

export interface Round {
  piece: Piece;
  bpm: number;
  answer: Answer;
}

// The metres asked in a mode at a level. March or Waltz never asks 4/4 (a
// march in 4 is still a march; Count It asks for that); Hard's March or
// Waltz is mostly 6/8 against 3/4.
export function metresFor(mode: Mode, level: Level): Metre[] {
  const all = LEVELS[level].metres;
  if (mode === "march-waltz") return level === "hard" ? ["6/8", "3/4", "2/4", "6/8", "3/4"] : all.filter((m) => m !== "4/4");
  return all;
}

// `count` rounds: answers spread out (never the same answer 3 times in a
// row), about half public-domain pieces (never one twice in a game) and
// half originals.
export function makeRounds(mode: Mode, level: Level, count: number, rnd: () => number = Math.random): Round[] {
  const metres = metresFor(mode, level);
  const used = new Set<string>();
  const rounds: Round[] = [];
  for (let i = 0; i < count; i++) {
    let metre = pick(metres, rnd);
    const ans = (m: Metre) => String(rightAnswer(mode, m));
    if (i >= 2 && ans(rounds[i - 1].piece.metre) === ans(rounds[i - 2].piece.metre) && ans(metre) === ans(rounds[i - 1].piece.metre)) {
      const other = metres.filter((m) => ans(m) !== ans(metre));
      if (other.length) metre = pick(other, rnd);
    }
    const known = PIECES.filter((p) => p.metre === metre && p.levels.includes(level) && !used.has(p.id));
    let piece: Piece;
    if (known.length && rnd() < 0.55) {
      piece = pick(known, rnd);
      used.add(piece.id);
    } else piece = makeOriginal(metre, [level], rnd, i);
    rounds.push({ piece, bpm: pickBpm(level, metre, rnd), answer: rightAnswer(mode, metre) });
  }
  return rounds;
}

// --- Find Beat 1 ------------------------------------------------------------------

// The first bars are a demo (the drum shows every 1); then the child taps.
export const DEMO_BARS = 2;

// Timing windows (seconds either side of beat 1), as Rhythm Jump's (and
// its device calibration), but never more than 45 % of one beat, so a tap
// on beat 2 (or on the beat before 1) can never count for beat 1.
export function beatOneWindow(level: Level, beatSec: number): { perfect: number; good: number } {
  const w = JUMP_WINDOWS[level];
  const good = Math.min(w.good, beatSec * 0.45);
  return { perfect: Math.min(w.perfect, good * 0.6), good };
}

// The beat-1 times the child should tap (seconds from the piece's start).
export const beatOnes = (a: Arranged) => Array.from({ length: a.bars - DEMO_BARS }, (_, i) => (i + DEMO_BARS) * a.barSeconds);

export type BeatTap = { kind: "ignore" } | { kind: "hit"; index: number; offset: number; rating: Exclude<Rating, "miss"> } | { kind: "off" };

// What a tap does. `rel` = the tap's time from the piece's start (device
// delay already taken off). Before the first counted bar (minus its
// window) or after the piece: nothing; within an unjudged beat 1's window:
// that beat; anywhere else: an off-beat tap.
export function judgeBeatOne(rel: number, ones: number[], win: { perfect: number; good: number }, hit: boolean[], endSec: number): BeatTap {
  if (!ones.length || rel < ones[0] - win.good || rel > endSec + 0.1) return { kind: "ignore" };
  let best = -1;
  let bestD = Infinity;
  ones.forEach((t, i) => {
    if (hit[i]) return;
    const d = rel - t;
    if (Math.abs(d) <= win.good && Math.abs(d) < Math.abs(bestD)) {
      best = i;
      bestD = d;
    }
  });
  if (best < 0) return { kind: "off" };
  return { kind: "hit", index: best, offset: bestD, rating: Math.abs(bestD) <= win.perfect ? "perfect" : "good" };
}

export const POINTS = { perfect: 100, good: 60, off: -25 };
export const OFF_PENALTY = 0.25;

// Timing accuracy 0..1 over Find Beat 1 (as Rhythm Jump's).
export function timingAccuracy(perfect: number, good: number, total: number, off: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(1, (perfect + good * 0.6 - off * OFF_PENALTY) / total));
}

// --- scoring --------------------------------------------------------------------

export const accuracy = (right: number, finished: number) => (finished > 0 ? right / finished : 0);
export function starsFor(acc: number): 0 | 1 | 2 | 3 {
  return acc >= 0.9 ? 3 : acc >= 0.7 ? 2 : acc >= 0.5 ? 1 : 0;
}

// Timed: the answer must come before the music ends, plus a moment.
export const ANSWER_GRACE = 4;

// Words for the result.
export function answerName(a: Answer): string {
  return a === "march" ? "a March" : a === "waltz" ? "a Waltz" : `${a} beats in a bar`;
}
export function rightLine(mode: Mode, metre: Metre): string {
  const f = feltBeats(metre);
  if (metre === "6/8") return mode === "march-waltz" ? "It's a March: 2 big beats in a bar" : "2 big beats in a bar (6/8)";
  if (mode === "march-waltz") return f === 3 ? "It's a Waltz: 3 beats in a bar" : "It's a March: 2 beats in a bar";
  return `${f} beats in a bar`;
}
