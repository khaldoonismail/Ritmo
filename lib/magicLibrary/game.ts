// Magic Library (Symbol Match): the rules. Pure (no DOM), so the check
// script can test them: settings, Memory Pairs decks, Quick Match and
// Speed Shelf questions, scoring.

import { LEVELS, SYMBOLS, byId, canMix, poolFor, type Level, type NameStyle, type SymbolItem } from "./symbols";
import { COME_BACK_AFTER, weightedPick, type Memory } from "./srs";

export type Mode = "pairs" | "quick" | "hear" | "speed";
export type Place = "practice" | "class";
export type Direction = "symbol" | "meaning" | "both";

export interface Settings {
  mode: Mode;
  level: Level;
  names: NameStyle;
  place: Place;
  direction: Direction;
}

export const MODES: Record<Mode, { label: string; icon: string; detail: string; classOk: boolean }> = {
  pairs: { label: "Memory Pairs", icon: "🃏", detail: "Turn the cards over two at a time and match each symbol to its meaning.", classOk: true },
  quick: { label: "Quick Match", icon: "⚡", detail: "One symbol, three or four meanings: pick the right one (or the other way round).", classOk: true },
  hear: { label: "Hear It", icon: "👂", detail: "Listen to a short tune on a real instrument and pick the sign you heard.", classOk: true },
  speed: { label: "Speed Shelf", icon: "⏱️", detail: "Match as many as you can in 60 seconds. Points for each one, more for a streak.", classOk: false },
};
export const MODE_KEYS: Mode[] = ["pairs", "quick", "hear", "speed"];

export const DIRECTIONS: Record<Direction, string> = {
  symbol: "Symbol → meaning",
  meaning: "Meaning → symbol",
  both: "Both ways",
};

export const QUICK_ROUND = 10;
export const SPEED_SECONDS = 60;
export const SPEED_CHOICES = 3;

export const DEFAULT_SETTINGS: Settings = { mode: "pairs", level: "easy", names: "uk", place: "practice", direction: "both" };

export function normalizeSettings(v: Partial<Settings> | null | undefined): Settings {
  const s = { ...DEFAULT_SETTINGS, ...(v ?? {}) };
  if (!MODE_KEYS.includes(s.mode)) s.mode = DEFAULT_SETTINGS.mode;
  if (!(s.level in LEVELS)) s.level = DEFAULT_SETTINGS.level;
  if (s.names !== "uk" && s.names !== "us") s.names = "uk";
  if (s.place !== "practice" && s.place !== "class") s.place = "practice";
  if (!(s.direction in DIRECTIONS)) s.direction = "both";
  if (s.place === "class" && !MODES[s.mode].classOk) s.mode = "quick";
  return s;
}

// How many answers a Quick Match question offers.
export const choiceCount = (level: Level) => (level === "easy" ? 3 : 4);

export function shuffle<T>(a: T[], rnd: () => number): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

// Items that can all appear together (no two mean the same or are easily
// confused).
const mixesWithAll = (picked: string[], id: string) => picked.every((p) => canMix(byId(p), byId(id)));

// ── Memory Pairs ──

export interface MemoryCard {
  key: number;
  id: string;
  side: "symbol" | "meaning";
}

export function pairCount(level: Level): number {
  const g = LEVELS[level].grid;
  return (g.cols * g.rows) / 2;
}

export function memoryDeck(level: Level, mem: Memory, rnd: () => number): MemoryCard[] {
  const ids = weightedPick(mem, poolFor(level).map((s) => s.id), pairCount(level), rnd, mixesWithAll);
  const cards: MemoryCard[] = [];
  for (const id of ids) {
    cards.push({ key: cards.length, id, side: "symbol" });
    cards.push({ key: cards.length, id, side: "meaning" });
  }
  return shuffle(cards, rnd).map((c, i) => ({ ...c, key: i }));
}

// ── Quick Match and Speed Shelf ──

export interface Question {
  id: string; // the answer
  dir: "s2m" | "m2s"; // show the symbol, pick the meaning (or the reverse)
  choices: string[]; // item ids, the answer among them
}

export function makeQuestion(id: string, level: Level, dir: Question["dir"], n: number, rnd: () => number): Question {
  const answer = byId(id);
  const others = shuffle(
    poolFor(level).filter((s) => s.id !== id),
    rnd,
  );
  const picked: SymbolItem[] = [answer];
  for (const s of others) {
    if (picked.length >= n) break;
    if (picked.every((p) => canMix(p, s))) picked.push(s);
  }
  return { id, dir, choices: shuffle(picked.map((p) => p.id), rnd) };
}

export function pickDir(direction: Direction, i: number, rnd: () => number): Question["dir"] {
  if (direction === "symbol") return "s2m";
  if (direction === "meaning") return "m2s";
  return rnd() < 0.5 ? "s2m" : "m2s";
}

// The ids a Quick Match round asks, weighted by what the child misses.
export function quickRound(level: Level, mem: Memory, rnd: () => number, length = QUICK_ROUND): string[] {
  const ids = poolFor(level).map((s) => s.id);
  // the level's own symbols first; earlier levels' ones are revision
  const own = new Set(SYMBOLS.filter((s) => s.level === level).map((s) => s.id));
  const weighted: Memory = { ...mem };
  const picked = weightedPick(
    weighted,
    ids,
    length,
    () => rnd(),
    (p, id) => (own.has(id) || p.filter((x) => !own.has(x)).length < Math.ceil(length / 3)) && mixesWithAll(p, id),
  );
  while (picked.length < length) picked.push(ids[Math.floor(rnd() * ids.length)]);
  return picked;
}

// After a miss at question `i`, the missed symbol comes back a few
// questions later in the same round (when the round is long enough).
export function comeBack(order: string[], i: number, id: string): string[] {
  const at = i + COME_BACK_AFTER;
  if (at >= order.length) return order;
  if (order.slice(i + 1, at + 1).includes(id)) return order;
  const next = [...order];
  next[at] = id;
  return next;
}

// ── Scoring ──

// Quick Match and Hear It: accuracy → stars (the same bands as the island).
export function starsFor(pct: number): 0 | 1 | 2 | 3 {
  if (pct >= 90) return 3;
  if (pct >= 60) return 2;
  if (pct > 0) return 1;
  return 0;
}

// Memory Pairs: accuracy is pairs ÷ turns (each turn turns two cards).
// Even perfect memory needs some turns to discover the cards, so the bands
// are lower.
export function memoryAccuracy(pairs: number, turns: number): number {
  return turns > 0 ? Math.round((100 * pairs) / turns) : 0;
}
export function memoryStars(pct: number): 1 | 2 | 3 {
  if (pct >= 60) return 3;
  if (pct >= 40) return 2;
  return 1;
}

// Speed Shelf: 10 points a right answer, plus a streak bonus (2 more for
// each answer in a row after the first, up to 10).
export function speedPoints(streak: number): number {
  return 10 + Math.min(10, 2 * Math.max(0, streak - 1));
}

export const BEST_KEY = "ritmo.magicLibrary.best";
export const SETTINGS_KEY = "ritmo.magicLibrary.settings";

// A seeded random (for the checks and repeatable screenshots).
export function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
