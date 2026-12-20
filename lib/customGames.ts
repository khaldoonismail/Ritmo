import {
  NOTE_READING_PROMPT,
  STEPS,
  noteName,
  pickDistractors,
  staffPosition,
  type Clef,
  type NamingSystem,
  type NoteSpec,
  type Step,
} from "@/lib/noteReading";
import { SYMBOLS, isSymbolId, symbolById, symbolText, type NoteNames, type SymbolInfo } from "@/lib/symbolDetective";

// Create a Game (supabase/migrations/0034_custom_games.sql): a teacher's own
// game, made from one of Ritmo's game templates. games.template says which;
// games.content holds the teacher's content in the shape below. The same
// content plays three ways:
//   * Class Mode (public/class-mode.html?custom=<id>): classModePayload().
//   * iPad practice / homework: the content is copied onto the assignment
//     (customAssignmentSettings) and each student's questions are
//     generated from it (lib/gameQuestions.ts).
//   * Team Battle (app/games/play/[id]): the host generates the round's
//     questions into session_questions.
// Safe for browser and server code.

export type TemplateId = "note_reading" | "symbol_detective" | "rhythm" | "listening" | "melody";

export interface TemplateInfo {
  id: TemplateId;
  title: string;
  icon: string;
  // The Ritmo games it is made from (student games and Class Mode games).
  from: string;
  blurb: string;
  ways: { classMode: boolean; ipad: boolean; teamBattle: boolean };
  // false: shown as "Coming next" in the picker.
  ready: boolean;
}

export const TEMPLATES: TemplateInfo[] = [
  {
    id: "note_reading",
    title: "Note Reading",
    icon: "🎼",
    from: "Note Reading · Note Runner · Class Mode Note Reading",
    blurb: "Pick the exact notes, treble or bass clef, and letter or solfège names.",
    ways: { classMode: true, ipad: true, teamBattle: true },
    ready: true,
  },
  {
    id: "symbol_detective",
    title: "Symbol Detective",
    icon: "🔍",
    from: "Class Mode Symbol Detective",
    blurb: "Choose which music symbols come up: notes, rests, dynamics, tempo words and signs.",
    ways: { classMode: true, ipad: true, teamBattle: true },
    ready: true,
  },
  {
    id: "rhythm",
    title: "Rhythm",
    icon: "🥁",
    from: "Rhythm Jump · Beat Bakery · World Drum Circle",
    blurb: "Build your own rhythms with ta, ti-ti, ti-ka-ti-ka and shh, or Dum, Tak and rest.",
    ways: { classMode: true, ipad: true, teamBattle: false },
    ready: false,
  },
  {
    id: "listening",
    title: "Listening",
    icon: "👂",
    from: "Up or Down · Happy or Sad · Music Train · Sleepy Town",
    blurb: "Choose tunes from the library or add your own; set the level and tempo.",
    ways: { classMode: true, ipad: false, teamBattle: false },
    ready: false,
  },
  {
    id: "melody",
    title: "Melody",
    icon: "🔔",
    from: "Bell Tree · Echo Me",
    blurb: "Enter a melody on a small piano keyboard for the class to echo.",
    ways: { classMode: true, ipad: false, teamBattle: false },
    ready: false,
  },
];

export const templateById = (id: unknown): TemplateInfo | null => TEMPLATES.find((t) => t.id === id) ?? null;
export const isReadyTemplate = (id: unknown): id is "note_reading" | "symbol_detective" =>
  id === "note_reading" || id === "symbol_detective";

export const MAX_COUNT = 40;
const clampInt = (v: unknown, lo: number, hi: number, d: number) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d;
};
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});

// ---------------------------------------------------------------------------
// Note Reading
// ---------------------------------------------------------------------------
// Notes from one ledger line below the staff to one above (staff positions
// -3 … 11: treble B3–B5, bass D2–D4), naturals only: what Class Mode's
// staff can draw, so a game looks the same all three ways.
export const NOTE_POSITION_RANGE: [number, number] = [-3, 11];
const BOTTOM_LINE: Record<Clef, number> = { treble: 30, bass: 18 };

export interface NoteReadingContent {
  notes: NoteSpec[];
  naming: NamingSystem;
  count: number;
  timeLimit: number;
}

export function noteAt(clef: Clef, position: number): NoteSpec {
  const d = BOTTOM_LINE[clef] + position;
  return { clef, step: STEPS[((d % 7) + 7) % 7] as Step, octave: Math.floor(d / 7), accidental: null };
}

export const noteKey = (n: NoteSpec) => `${n.clef}:${n.step}${n.octave}`;

export const DEFAULT_NOTE_CONTENT: NoteReadingContent = {
  notes: [0, 2, 4, 6, 8].map((p) => noteAt("treble", p)),
  naming: "letters",
  count: 10,
  timeLimit: 20,
};

export function normalizeNoteContent(value: unknown): NoteReadingContent {
  const v = obj(value);
  const seen = new Set<string>();
  const notes: NoteSpec[] = [];
  for (const raw of Array.isArray(v.notes) ? v.notes : []) {
    const r = obj(raw);
    const clef: Clef | null = r.clef === "treble" || r.clef === "bass" ? r.clef : null;
    if (!clef || typeof r.step !== "string" || !STEPS.includes(r.step as Step) || !Number.isInteger(r.octave)) continue;
    const n: NoteSpec = { clef, step: r.step as Step, octave: r.octave as number, accidental: null };
    const p = staffPosition(n);
    if (p < NOTE_POSITION_RANGE[0] || p > NOTE_POSITION_RANGE[1] || seen.has(noteKey(n))) continue;
    seen.add(noteKey(n));
    notes.push(n);
  }
  return {
    notes,
    naming: v.naming === "solfege" ? "solfege" : "letters",
    count: clampInt(v.count, 1, MAX_COUNT, 10),
    timeLimit: clampInt(v.timeLimit, 5, 120, 20),
  };
}

// ---------------------------------------------------------------------------
// Symbol Detective
// ---------------------------------------------------------------------------
export type SymbolAsk = "meaning" | "name";

export interface SymbolContent {
  symbols: string[];
  // What the answers are: the symbol's meaning ("2 beats") or its name ("Minim").
  ask: SymbolAsk;
  names: NoteNames;
  count: number;
  timeLimit: number;
}

export const DEFAULT_SYMBOL_CONTENT: SymbolContent = {
  symbols: ["semibreve", "minim", "crotchet", "quaver", "rcrotchet"],
  ask: "meaning",
  names: "us",
  count: 10,
  timeLimit: 20,
};

export function normalizeSymbolContent(value: unknown): SymbolContent {
  const v = obj(value);
  const symbols = Array.from(new Set((Array.isArray(v.symbols) ? v.symbols : []).filter(isSymbolId)));
  return {
    symbols,
    ask: v.ask === "name" ? "name" : "meaning",
    names: v.names === "uk" ? "uk" : "us",
    count: clampInt(v.count, 1, MAX_COUNT, 10),
    timeLimit: clampInt(v.timeLimit, 5, 120, 20),
  };
}

// ---------------------------------------------------------------------------
// Any template
// ---------------------------------------------------------------------------
export type CustomContent = NoteReadingContent | SymbolContent;

export function normalizeContent(template: "note_reading", value: unknown): NoteReadingContent;
export function normalizeContent(template: "symbol_detective", value: unknown): SymbolContent;
export function normalizeContent(template: string, value: unknown): CustomContent | null;
export function normalizeContent(template: string, value: unknown): CustomContent | null {
  if (template === "note_reading") return normalizeNoteContent(value);
  if (template === "symbol_detective") return normalizeSymbolContent(value);
  return null;
}

export function defaultContent(template: string): CustomContent | null {
  if (template === "note_reading") return DEFAULT_NOTE_CONTENT;
  if (template === "symbol_detective") return DEFAULT_SYMBOL_CONTENT;
  return null;
}

// Why this content can't be saved yet, or null.
export function contentProblem(template: string, value: unknown): string | null {
  if (template === "note_reading") {
    const c = normalizeNoteContent(value);
    if (c.notes.length < 2) return "Pick at least 2 notes.";
    return null;
  }
  if (template === "symbol_detective") {
    const c = normalizeSymbolContent(value);
    if (c.symbols.length < 2) return "Pick at least 2 symbols.";
    return null;
  }
  return "This template isn't ready yet.";
}

// "6 notes · treble and bass", "8 symbols"… for cards.
export function contentSummary(template: string | null | undefined, value: unknown): string {
  if (template === "note_reading") {
    const c = normalizeNoteContent(value);
    const clefs = Array.from(new Set(c.notes.map((n) => n.clef)));
    return `${c.notes.length} note${c.notes.length === 1 ? "" : "s"} · ${clefs.length === 2 ? "treble and bass" : clefs[0] ?? "treble"} · ${c.naming === "solfege" ? "Do-Re-Mi" : "C-D-E"}`;
  }
  if (template === "symbol_detective") {
    const c = normalizeSymbolContent(value);
    return `${c.symbols.length} symbol${c.symbols.length === 1 ? "" : "s"} · ${c.ask === "name" ? "name it" : "what it means"}`;
  }
  return "";
}

// ---------------------------------------------------------------------------
// Questions (iPad and Team Battle): the same multiple-choice shape every
// game uses, so grading, the Team Battle answer route and the leaderboard
// need no changes.
//   Note Reading: mediaType "note" with `note` (drawn by NoteStaff).
//   Symbol Detective: mediaType "symbol", mediaContent = the symbol's id
//   (drawn by components/SymbolArt.tsx).
// ---------------------------------------------------------------------------
export interface CustomQuestion {
  id: string;
  mediaType: "note" | "symbol";
  prompt: string;
  mediaContent: string;
  options: string[];
  correctIndex: number;
  timeLimit: number;
  note?: NoteSpec;
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const randomId = (rand: () => number) =>
  Math.floor(rand() * 36 ** 10)
    .toString(36)
    .padStart(10, "0");

// `count` items from the pool, each used once before any repeats, and
// never the same one twice in a row.
function cycle<T>(pool: T[], count: number, rand: () => number): T[] {
  const out: T[] = [];
  let bag: T[] = [];
  while (out.length < count && pool.length) {
    if (!bag.length) bag = shuffle(pool, rand);
    let next = bag.pop()!;
    if (pool.length > 1 && next === out[out.length - 1] && bag.length) {
      const swap = bag.pop()!;
      bag.unshift(next);
      next = swap;
    }
    out.push(next);
  }
  return out;
}

export function generateNoteQuestions(content: NoteReadingContent, rand: () => number = Math.random, timeLimit = content.timeLimit): CustomQuestion[] {
  return cycle(content.notes, content.count, rand).map((note) => {
    const answer = { step: note.step, accidental: null };
    const all = shuffle([answer, ...pickDistractors(answer, false, rand)], rand);
    return {
      id: randomId(rand),
      mediaType: "note",
      prompt: NOTE_READING_PROMPT,
      mediaContent: "",
      options: all.map((c) => noteName(c.step, c.accidental, content.naming)),
      correctIndex: all.indexOf(answer),
      timeLimit,
      note,
    };
  });
}

export const symbolPrompt = (ask: SymbolAsk) => (ask === "name" ? "What is this symbol called?" : "What does this symbol mean?");

function symbolAnswer(s: SymbolInfo, content: SymbolContent): string {
  return symbolText(content.ask === "name" ? s.name : s.meaning, content.names);
}

// Three wrong answers: the teacher's other symbols first (what the class is
// learning), then others from the same group, then any. Never one that
// means the same, or one marked too alike (`near`).
function symbolDistractors(s: SymbolInfo, content: SymbolContent, rand: () => number): SymbolInfo[] {
  const ok = (x: SymbolInfo) => x.id !== s.id && x.meaning !== s.meaning && !(s.near && x.near === s.near);
  const chosen = new Set(content.symbols);
  const tiers = [
    SYMBOLS.filter((x) => ok(x) && chosen.has(x.id)),
    SYMBOLS.filter((x) => ok(x) && !chosen.has(x.id) && x.group === s.group),
    SYMBOLS.filter((x) => ok(x) && !chosen.has(x.id) && x.group !== s.group),
  ];
  const picked: SymbolInfo[] = [];
  const texts = new Set([symbolAnswer(s, content)]);
  for (const tier of tiers)
    for (const x of shuffle(tier, rand)) {
      if (picked.length === 3) return picked;
      const t = symbolAnswer(x, content);
      if (texts.has(t)) continue;
      texts.add(t);
      picked.push(x);
    }
  return picked;
}

export function generateSymbolQuestions(content: SymbolContent, rand: () => number = Math.random, timeLimit = content.timeLimit): CustomQuestion[] {
  const pool = content.symbols.map(symbolById).filter((s): s is SymbolInfo => !!s);
  return cycle(pool, content.count, rand).map((s) => {
    const all = shuffle([s, ...symbolDistractors(s, content, rand)], rand);
    return {
      id: randomId(rand),
      mediaType: "symbol",
      prompt: symbolPrompt(content.ask),
      mediaContent: s.id,
      options: all.map((x) => symbolAnswer(x, content)),
      correctIndex: all.indexOf(s),
      timeLimit,
    };
  });
}

export function generateCustomQuestions(
  template: string | null | undefined,
  content: unknown,
  opts: { timeLimit?: number; rand?: () => number } = {}
): CustomQuestion[] {
  const rand = opts.rand ?? Math.random;
  if (template === "note_reading") {
    const c = normalizeNoteContent(content);
    return generateNoteQuestions(c, rand, opts.timeLimit ?? c.timeLimit);
  }
  if (template === "symbol_detective") {
    const c = normalizeSymbolContent(content);
    return generateSymbolQuestions(c, rand, opts.timeLimit ?? c.timeLimit);
  }
  return [];
}

// game_results.variant for a custom game's results.
export const customVariant = (template: string) => `custom:${template}`;

// ---------------------------------------------------------------------------
// Assignments: the content is copied when assigned.
// ---------------------------------------------------------------------------
export interface CustomAssignmentSettings {
  game: "custom";
  template: string;
  content: CustomContent;
}

export function customAssignmentSettings(game: { template: string; content: unknown }): CustomAssignmentSettings | null {
  const content = normalizeContent(game.template, game.content);
  return content ? { game: "custom", template: game.template, content } : null;
}

export function customSettingsOf(gameSettings: unknown): CustomAssignmentSettings | null {
  const v = obj(gameSettings);
  if (v.game !== "custom" || typeof v.template !== "string") return null;
  return customAssignmentSettings({ template: v.template, content: v.content });
}

// ---------------------------------------------------------------------------
// Class Mode (public/class-mode.html?custom=<id>)
// ---------------------------------------------------------------------------
// Class Mode's own shapes: notes are { c: 't' | 'b', s: staff position },
// with letter or solfège answers; symbols are Class Mode's symbol ids.
export function classModePayload(game: { id: string; title: string; template: string; content: unknown }) {
  if (game.template === "note_reading") {
    const c = normalizeNoteContent(game.content);
    return {
      id: game.id,
      title: game.title,
      template: game.template,
      naming: c.naming,
      items: c.notes.map((n) => ({ c: n.clef === "bass" ? "b" : "t", s: staffPosition(n) })),
    };
  }
  if (game.template === "symbol_detective") {
    const c = normalizeSymbolContent(game.content);
    return { id: game.id, title: game.title, template: game.template, ask: c.ask, names: c.names, items: c.symbols };
  }
  return null;
}
