// Beat Bakery (Beat Builder), stage 1: the music rules, shared by the game
// (components/beatBakery) and its automated check (scripts/check-beat-bakery.ts).
//
// Time is counted in ticks: one tick = a sixteenth note, so a quarter note
// is 4 ticks and a whole note 16. Every bar is a baking tray exactly
// `barTicks` long, and every piece (a cake for notes, an empty plate for
// rests) is exactly as wide as its ticks: width = ticks × tickW, in the
// tray and in the display case alike.
//
// Safe for browser and server code (no imports with side effects).

import { countInLength, evenCountIn } from "@/lib/countIn";

export type Level = "easy" | "medium" | "hard";
export type Meter = "4/4" | "3/4" | "2/4" | "6/8";
export type Mode = "free" | "order" | "missing" | "listen";
export type NameStyle = "us" | "uk";
export type Tempo = "slow" | "normal" | "fast";
export type PieceId = "w" | "dh" | "h" | "dqe" | "dq" | "q" | "ee" | "eee" | "ssss" | "e" | "wr" | "hr" | "dqr" | "qr" | "er";

export const TICKS_PER_QUARTER = 4;

export interface NoteDef {
  dur: number; // ticks
  rest: boolean;
}
export interface PieceDef {
  id: PieceId;
  notes: NoteDef[];
  // Beams joining the piece's notes: 1 for eighths, 2 for sixteenths;
  // 0 = no beam (a short note on its own gets a flag).
  beams: 0 | 1 | 2;
  rest: boolean;
}

const n = (dur: number): NoteDef => ({ dur, rest: false });
const r = (dur: number): NoteDef => ({ dur, rest: true });

export const PIECES: Record<PieceId, PieceDef> = {
  w: { id: "w", notes: [n(16)], beams: 0, rest: false },
  dh: { id: "dh", notes: [n(12)], beams: 0, rest: false },
  h: { id: "h", notes: [n(8)], beams: 0, rest: false },
  dqe: { id: "dqe", notes: [n(6), n(2)], beams: 0, rest: false },
  dq: { id: "dq", notes: [n(6)], beams: 0, rest: false },
  q: { id: "q", notes: [n(4)], beams: 0, rest: false },
  ee: { id: "ee", notes: [n(2), n(2)], beams: 1, rest: false },
  eee: { id: "eee", notes: [n(2), n(2), n(2)], beams: 1, rest: false },
  ssss: { id: "ssss", notes: [n(1), n(1), n(1), n(1)], beams: 2, rest: false },
  e: { id: "e", notes: [n(2)], beams: 0, rest: false },
  wr: { id: "wr", notes: [r(16)], beams: 0, rest: true },
  hr: { id: "hr", notes: [r(8)], beams: 0, rest: true },
  dqr: { id: "dqr", notes: [r(6)], beams: 0, rest: true },
  qr: { id: "qr", notes: [r(4)], beams: 0, rest: true },
  er: { id: "er", notes: [r(2)], beams: 0, rest: true },
};
export const PIECE_IDS = Object.keys(PIECES) as PieceId[];

export const pieceTicks = (id: PieceId): number => PIECES[id].notes.reduce((s, x) => s + x.dur, 0);
export const isRestPiece = (id: PieceId): boolean => PIECES[id].rest;

// Names: US (quarter note) or UK (crotchet), as UK schools say them.
export const NAMES: Record<NameStyle, Record<PieceId, string>> = {
  us: {
    w: "whole note",
    dh: "dotted half note",
    h: "half note",
    dqe: "dotted quarter + eighth",
    dq: "dotted quarter note",
    q: "quarter note",
    ee: "2 eighth notes",
    eee: "3 eighth notes",
    ssss: "4 sixteenth notes",
    e: "eighth note",
    wr: "whole rest",
    hr: "half rest",
    dqr: "dotted quarter rest",
    qr: "quarter rest",
    er: "eighth rest",
  },
  uk: {
    w: "semibreve",
    dh: "dotted minim",
    h: "minim",
    dqe: "dotted crotchet + quaver",
    dq: "dotted crotchet",
    q: "crotchet",
    ee: "2 quavers",
    eee: "3 quavers",
    ssss: "4 semiquavers",
    e: "quaver",
    wr: "semibreve rest",
    hr: "minim rest",
    dqr: "dotted crotchet rest",
    qr: "crotchet rest",
    er: "quaver rest",
  },
};

// --- time signatures -------------------------------------------------------------------------

export interface MeterInfo {
  top: number;
  bottom: number;
  barTicks: number;
  beatTicks: number; // a quarter, or in 6/8 a dotted quarter ("big beat")
  beats: number;
  compound: boolean;
}
export const METERS: Record<Meter, MeterInfo> = {
  "4/4": {
    top: 4,
    bottom: 4,
    barTicks: 16,
    beatTicks: 4,
    beats: 4,
    compound: false,
  },
  "3/4": {
    top: 3,
    bottom: 4,
    barTicks: 12,
    beatTicks: 4,
    beats: 3,
    compound: false,
  },
  "2/4": {
    top: 2,
    bottom: 4,
    barTicks: 8,
    beatTicks: 4,
    beats: 2,
    compound: false,
  },
  "6/8": {
    top: 6,
    bottom: 8,
    barTicks: 12,
    beatTicks: 6,
    beats: 2,
    compound: true,
  },
};
export const barTicks = (m: Meter) => METERS[m].barTicks;

// --- levels ------------------------------------------------------------------------------------

export interface LevelInfo {
  label: string;
  detail: string;
  meters: Meter[];
}
export const LEVELS: Record<Level, LevelInfo> = {
  easy: {
    label: "Easy",
    detail: "4/4 · whole, half and quarter notes, quarter rest",
    meters: ["4/4"],
  },
  medium: {
    label: "Medium",
    detail: "Adds eighth-note pairs, half and whole rests · 4/4, 3/4, 2/4",
    meters: ["4/4", "3/4", "2/4"],
  },
  hard: {
    label: "Hard",
    detail: "Adds dotted notes, sixteenths, single eighths and eighth rests · and 6/8",
    meters: ["4/4", "3/4", "2/4", "6/8"],
  },
};
export const LEVEL_KEYS: Level[] = ["easy", "medium", "hard"];

export const MODES: Record<Mode, { label: string; detail: string; scored: boolean; hardOnly: boolean }> = {
  free: {
    label: "Free Bake",
    detail: "Fill the tray any way you like, then hear your rhythm",
    scored: false,
    hardOnly: false,
  },
  order: {
    label: "Customer Order",
    detail: "Read the order card and bake exactly that rhythm",
    scored: true,
    hardOnly: false,
  },
  missing: {
    label: "Missing Piece",
    detail: "One piece fell out: which one fills the gap?",
    scored: true,
    hardOnly: false,
  },
  listen: {
    label: "Listen & Bake",
    detail: "Hear a rhythm, then bake it (Hard only)",
    scored: true,
    hardOnly: true,
  },
};
export const MODE_KEYS: Mode[] = ["free", "order", "missing", "listen"];
export const modesFor = (level: Level): Mode[] => MODE_KEYS.filter((m) => !MODES[m].hardOnly || level === "hard");

// The pieces in the display case, notes then rests, longest first. A piece
// longer than the bar is left out (a whole note can never fit a 3/4 tray).
const MENU_SIMPLE: Record<Level, PieceId[]> = {
  easy: ["w", "h", "q", "qr"],
  medium: ["w", "h", "q", "ee", "wr", "hr", "qr"],
  hard: ["w", "dh", "h", "dqe", "q", "ee", "ssss", "e", "wr", "hr", "qr", "er"],
};
const MENU_COMPOUND: PieceId[] = ["dh", "dq", "q", "eee", "e", "dqr", "qr", "er"];

export function menuFor(level: Level, meter: Meter): PieceId[] {
  const list = METERS[meter].compound ? (level === "hard" ? MENU_COMPOUND : []) : MENU_SIMPLE[level];
  return list.filter((p) => pieceTicks(p) <= barTicks(meter));
}

// --- settings ---------------------------------------------------------------------------------

export type MeterChoice = Meter | "mixed";
export interface BakerySettings {
  level: Level;
  mode: Mode;
  meter: MeterChoice;
  names: NameStyle;
  counts: boolean; // beat counts on the pieces
  rounds: 5 | 10 | 15;
  timed: boolean;
  tempo: Tempo;
}
export const ROUND_CHOICES = [5, 10, 15] as const;

export function normalizeSettings(x: Partial<Record<keyof BakerySettings, unknown>>): BakerySettings {
  const level: Level = LEVEL_KEYS.includes(x.level as Level) ? (x.level as Level) : "easy";
  const modes = modesFor(level);
  const mode: Mode = modes.includes(x.mode as Mode) ? (x.mode as Mode) : "order";
  const meters = LEVELS[level].meters;
  const meter: MeterChoice = x.meter === "mixed" && meters.length > 1 ? "mixed" : meters.includes(x.meter as Meter) ? (x.meter as Meter) : "4/4";
  return {
    level,
    mode,
    meter,
    names: x.names === "uk" ? "uk" : "us",
    counts: x.counts === false ? false : true,
    rounds: ROUND_CHOICES.includes(x.rounds as 5) ? (x.rounds as 5 | 10 | 15) : 10,
    timed: x.timed === true,
    tempo: x.tempo === "slow" || x.tempo === "fast" ? x.tempo : "normal",
  };
}

// --- the tray ---------------------------------------------------------------------------------

export const usedTicks = (pieces: PieceId[]): number => pieces.reduce((s, p) => s + pieceTicks(p), 0);
export const ticksLeft = (pieces: PieceId[], meter: Meter): number => barTicks(meter) - usedTicks(pieces);
export const isFull = (pieces: PieceId[], meter: Meter): boolean => usedTicks(pieces) === barTicks(meter);

// Width of a piece (or tray) in pixels: exactly proportional to its length.
export const pieceWidth = (id: PieceId, tickW: number): number => pieceTicks(id) * tickW;
export const trayWidth = (meter: Meter, tickW: number): number => barTicks(meter) * tickW;

export type AddResult = { ok: true; pieces: PieceId[] } | { ok: false; reason: "too-big"; left: number };

// A tray takes a piece only if it fits in the space left.
export function addPiece(pieces: PieceId[], id: PieceId, meter: Meter): AddResult {
  const left = ticksLeft(pieces, meter);
  if (pieceTicks(id) > left) return { ok: false, reason: "too-big", left };
  return { ok: true, pieces: [...pieces, id] };
}

// --- words ---------------------------------------------------------------------------------------

const FRACTIONS: Record<number, string> = { 0.25: "¼", 0.5: "½", 0.75: "¾" };

// A length as a count: beats in 2/4, 3/4 and 4/4 ("1½"), eighths in 6/8.
export function countOf(ticks: number, meter: Meter): string {
  if (METERS[meter].compound) {
    const e = ticks / 2;
    return Number.isInteger(e) ? String(e) : `${Math.floor(e) || ""}½`;
  }
  const b = ticks / TICKS_PER_QUARTER;
  const whole = Math.floor(b);
  const frac = b - whole;
  if (!frac) return String(whole);
  return `${whole || ""}${FRACTIONS[frac]}`;
}

export function unitWord(ticks: number, meter: Meter, names: NameStyle): string {
  const one = METERS[meter].compound ? ticks === 2 : ticks <= TICKS_PER_QUARTER;
  if (METERS[meter].compound) return names === "uk" ? (one ? "quaver" : "quavers") : one ? "eighth" : "eighths";
  return one ? "beat" : "beats";
}

export const amount = (ticks: number, meter: Meter, names: NameStyle) => `${countOf(ticks, meter)} ${unitWord(ticks, meter, names)}`;

export const tooBigMessage = (left: number, meter: Meter, names: NameStyle) =>
  left === 0 ? "The tray is full!" : `Too big! Only ${amount(left, meter, names)} left`;
export const tooSmallMessage = (gap: number, piece: number, meter: Meter, names: NameStyle) =>
  `Too small! ${amount(gap - piece, meter, names)} would still be empty`;

// --- counting under the tray (1 2 3 4, 1 & 2 &, 1 e & a, 6/8: 1 & a 2 & a) ---------------------

export interface Ev {
  start: number;
  dur: number;
  rest: boolean;
  piece: number; // index in the tray
  note: number; // index of the note in the piece
}

export function eventsOf(pieces: PieceId[]): Ev[] {
  const out: Ev[] = [];
  let t = 0;
  pieces.forEach((p, i) =>
    PIECES[p].notes.forEach((x, k) => {
      out.push({ start: t, dur: x.dur, rest: x.rest, piece: i, note: k });
      t += x.dur;
    })
  );
  return out;
}

export function countWord(tick: number, meter: Meter): string {
  const m = METERS[meter];
  const pos = tick % m.beatTicks;
  const beat = Math.floor(tick / m.beatTicks) + 1;
  if (pos === 0) return String(beat);
  if (m.compound) return pos === 2 ? "&" : pos === 4 ? "a" : "";
  return pos === 2 ? "&" : pos === 1 ? "e" : "a";
}

export interface CountLabel {
  tick: number;
  end: number; // where its cell ends (the next label or the bar line)
  word: string;
  // "sound" = a note starts here; "held" = a beat inside a longer note;
  // "rest" = silence.
  kind: "sound" | "held" | "rest";
}

// One label for every note or rest start and every beat start.
export function countLabels(pieces: PieceId[], meter: Meter): CountLabel[] {
  const ev = eventsOf(pieces);
  const m = METERS[meter];
  const at = new Map<number, CountLabel["kind"]>();
  for (const e of ev) at.set(e.start, e.rest ? "rest" : "sound");
  for (let b = 0; b < m.barTicks; b += m.beatTicks) {
    if (at.has(b)) continue;
    const inside = ev.find((e) => e.start < b && e.start + e.dur > b);
    if (inside) at.set(b, inside.rest ? "rest" : "held");
  }
  const ticks = [...at.keys()].filter((t) => t < usedTicks(pieces)).sort((a, b) => a - b);
  return ticks.map((t, i) => ({
    tick: t,
    end: ticks[i + 1] ?? usedTicks(pieces),
    word: countWord(t, meter),
    kind: at.get(t)!,
  }));
}

// --- comparing rhythms -------------------------------------------------------------------------

// Two full trays are the same rhythm when their notes start and last the
// same: two quarter rests are the same as one half rest, two single eighths
// the same as a beamed pair.
export function sameRhythm(a: PieceId[], b: PieceId[], meter: Meter): boolean {
  if (!isFull(a, meter) || !isFull(b, meter)) return false;
  const key = (p: PieceId[]) =>
    eventsOf(p)
      .filter((e) => !e.rest)
      .map((e) => `${e.start}:${e.dur}`)
      .join(",");
  return key(a) === key(b);
}

// Which built pieces don't match the order: a piece is right when the order
// has exactly the same notes inside its span and no order note crosses its edges.
export function wrongPieces(built: PieceId[], target: PieceId[]): boolean[] {
  const te = eventsOf(target);
  const notesIn = (ev: Ev[], s: number, e: number) =>
    ev
      .filter((x) => !x.rest && x.start >= s && x.start < e)
      .map((x) => `${x.start}:${x.dur}`)
      .join(",");
  const be = eventsOf(built);
  let t = 0;
  return built.map((p, i) => {
    const s = t;
    t += pieceTicks(p);
    const crosses = te.some((x) => !x.rest && ((x.start < s && x.start + x.dur > s) || (x.start < t && x.start + x.dur > t)));
    const mine = be.filter((x) => x.piece === i);
    return crosses || notesIn(mine, s, t) !== notesIn(te, s, t);
  });
}

// --- random bars -----------------------------------------------------------------------------------

export type Rng = () => number;
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T>(rng: Rng, list: T[]): T => list[Math.floor(rng() * list.length)];
function weighted<T>(rng: Rng, list: [T, number][]): T {
  const total = list.reduce((s, [, w]) => s + w, 0);
  let x = rng() * total;
  for (const [v, w] of list) {
    x -= w;
    if (x < 0) return v;
  }
  return list[list.length - 1][0];
}

// The chunks a bar can be made of at `pos`, written the way a printed
// rhythm would be: long notes start on a beat (half rests on beats 1 and 3
// of 4/4), short notes stay inside one beat (two eighths are a beamed pair),
// and in 6/8 each big beat is three eighths' worth.
function chunksAt(pos: number, meter: Meter, menu: Set<PieceId>): [PieceId[], number][] {
  const m = METERS[meter];
  const left = m.barTicks - pos;
  const out: [PieceId[], number][] = [];
  const add = (c: PieceId[], w: number) => {
    if (c.every((p) => menu.has(p)) && usedTicks(c) <= left) out.push([c, w]);
  };
  if (m.compound) {
    if (pos === 0) add(["dh"], 1);
    add(["dq"], 3);
    add(["eee"], 3);
    add(["q", "e"], 3);
    add(["qr", "e"], 1);
    add(["dqr"], 1);
    add(["e", "er", "e"], 1);
    return out;
  }
  if (pos === 0 && meter === "4/4") {
    add(["w"], 1);
    add(["wr"], 0.25);
  }
  if (pos === 0 || (meter === "4/4" && pos === 4)) add(["dh"], 1);
  add(["h"], 2.5);
  if (pos === 0 || (meter === "4/4" && pos === 8) || (meter === "3/4" && pos === 4)) add(["hr"], 0.6);
  if (pos === 0 || (meter === "4/4" && pos === 8) || (meter === "3/4" && pos === 4)) add(["dqe"], 1.5);
  add(["q"], 4);
  add(["qr"], 1);
  add(["ee"], 3);
  add(["ssss"], 1.2);
  add(["e", "er"], 0.8);
  add(["er", "e"], 0.8);
  return out;
}

const NEW_AT: Record<Level, PieceId[]> = {
  easy: [],
  medium: ["ee", "hr", "wr"],
  hard: ["dh", "dqe", "dq", "ssss", "e", "er", "eee", "dqr"],
};

// A random one-bar rhythm for this level and time signature, made only of
// pieces in the display case, adding up exactly to the bar, with at least
// one note.
export function randomBar(level: Level, meter: Meter, rng: Rng): PieceId[] {
  const menu = new Set(menuFor(level, meter));
  for (let attempt = 0; attempt < 60; attempt++) {
    const bar: PieceId[] = [];
    let pos = 0;
    while (pos < barTicks(meter)) {
      const c = weighted(rng, chunksAt(pos, meter, menu));
      bar.push(...c);
      pos += usedTicks(c);
    }
    const notes = eventsOf(bar).filter((e) => !e.rest).length;
    // Never a bar of only rests; from Medium on, a one-note bar (a whole
    // note, say) only now and then.
    if (notes === 0 || (notes === 1 && level !== "easy" && rng() < 0.8)) continue;
    // Mostly show off the level's new pieces.
    if (NEW_AT[level].length && attempt < 30 && !bar.some((p) => NEW_AT[level].includes(p)) && rng() < 0.6) continue;
    return bar;
  }
  return METERS[meter].compound ? ["dq", "dq"] : Array.from({ length: METERS[meter].beats }, () => "q" as PieceId);
}

export function randomOrder(level: Level, meter: Meter, rng: Rng, avoid?: PieceId[]): PieceId[] {
  let bar = randomBar(level, meter, rng);
  for (let i = 0; i < 10 && avoid && bar.join() === avoid.join(); i++) bar = randomBar(level, meter, rng);
  return bar;
}

// --- Missing Piece -------------------------------------------------------------------------------

export interface MissingQuestion {
  meter: Meter;
  bar: PieceId[]; // the full bar
  gap: number; // index of the piece that fell out
  gapStart: number; // ticks
  gapTicks: number;
  options: PieceId[]; // the pieces offered (longest first)
}

// Every offered piece that fills the gap exactly is right (a quarter note
// and a quarter rest both fill one beat).
export const fillsGap = (q: MissingQuestion, id: PieceId): boolean => pieceTicks(id) === q.gapTicks;
export const acceptedAnswers = (q: MissingQuestion): PieceId[] => q.options.filter((p) => fillsGap(q, p));

export function missingQuestion(level: Level, meter: Meter, rng: Rng): MissingQuestion {
  const bar = randomBar(level, meter, rng);
  const menu = menuFor(level, meter);
  // Mostly a note falls out (sometimes a plate).
  const idx = bar.map((_, i) => i);
  const noteIdx = idx.filter((i) => !isRestPiece(bar[i]));
  const gap = rng() < 0.8 && noteIdx.length ? pick(rng, noteIdx) : pick(rng, idx);
  const gapStart = usedTicks(bar.slice(0, gap));
  const gapTicks = pieceTicks(bar[gap]);
  const options: PieceId[] = [bar[gap]];
  // Sometimes a second right answer (the rest of the same length, say).
  const otherRight = menu.filter((p) => p !== bar[gap] && pieceTicks(p) === gapTicks);
  if (otherRight.length && rng() < 0.5) options.push(pick(rng, otherRight));
  // Wrong ones: different lengths, a bigger and a smaller one when there are.
  const wrong = menu.filter((p) => pieceTicks(p) !== gapTicks);
  const bigger = wrong.filter((p) => pieceTicks(p) > gapTicks && !isRestPiece(p));
  const smaller = wrong.filter((p) => pieceTicks(p) < gapTicks && !isRestPiece(p));
  if (bigger.length) options.push(pick(rng, bigger));
  if (smaller.length) options.push(pick(rng, smaller));
  const rest = wrong.filter((p) => !options.includes(p));
  while (options.length < 4 && rest.length) options.push(rest.splice(Math.floor(rng() * rest.length), 1)[0]);
  options.sort((a, b) => pieceTicks(b) - pieceTicks(a) || Number(isRestPiece(a)) - Number(isRestPiece(b)));
  return { meter, bar, gap, gapStart, gapTicks, options };
}

// --- sound and timing ---------------------------------------------------------------------------

// Beats per minute: quarter notes, or in 6/8 dotted quarters (big beats).
export const TEMPO_BPM: Record<Tempo, { simple: number; compound: number }> = {
  slow: { simple: 66, compound: 44 },
  normal: { simple: 84, compound: 56 },
  fast: { simple: 104, compound: 69 },
};
export const TEMPO_LABEL: Record<Tempo, string> = {
  slow: "Slow",
  normal: "Normal",
  fast: "Fast",
};
export const bpmFor = (tempo: Tempo, meter: Meter) => TEMPO_BPM[tempo][METERS[meter].compound ? "compound" : "simple"];
export const secondsPerTick = (meter: Meter, bpm: number) => 60 / bpm / METERS[meter].beatTicks;

// The count-in (lib/countIn.ts): one bar of clicks, one on each beat at the
// bake's tempo ("1 2 3 4", "1 2 3", "1 2", and in 6/8 two dotted-quarter
// beats), the first accented; the rhythm starts one beat after the last.
export function countIn(meter: Meter, bpm: number): { at: number; accent: boolean }[] {
  const clicks = evenCountIn(METERS[meter].beats, 60 / bpm);
  const lead = countInLength(clicks);
  return clicks.map((k) => ({ at: lead + k.at, accent: k.accent }));
}
export const countInSeconds = (meter: Meter, bpm: number) => countIn(meter, bpm).length * (60 / bpm);

export interface PlayEvent extends Ev {
  at: number; // seconds after playback starts (count-in included)
  seconds: number;
}

// When each note of the tray sounds and for how long.
export function playbackEvents(pieces: PieceId[], meter: Meter, bpm: number): PlayEvent[] {
  const spt = secondsPerTick(meter, bpm);
  const lead = countInSeconds(meter, bpm);
  return eventsOf(pieces).map((e) => ({
    ...e,
    at: lead + e.start * spt,
    seconds: e.dur * spt,
  }));
}
export const playbackSeconds = (pieces: PieceId[], meter: Meter, bpm: number) => countInSeconds(meter, bpm) + usedTicks(pieces) * secondsPerTick(meter, bpm);

// --- rounds and scoring --------------------------------------------------------------------------

export const TIME_LIMIT: Record<Exclude<Mode, "free">, Record<Level, number>> = {
  order: { easy: 40, medium: 45, hard: 50 },
  missing: { easy: 20, medium: 20, hard: 25 },
  listen: { easy: 60, medium: 60, hard: 60 },
};

// Accuracy = rounds right the first time / rounds finished.
export const accuracy = (right: number, finished: number) => (finished ? right / finished : 0);
export function starsFor(acc: number): 0 | 1 | 2 | 3 {
  if (acc >= 0.9) return 3;
  if (acc >= 0.7) return 2;
  if (acc >= 0.5) return 1;
  return 0;
}

export const meterForRound = (choice: MeterChoice, level: Level, rng: Rng): Meter => (choice === "mixed" ? pick(rng, LEVELS[level].meters) : choice);
