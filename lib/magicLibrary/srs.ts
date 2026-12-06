// Magic Library: spaced repetition, saved on this device.
//
// Each symbol has a box (0 = keeps being missed … 4 = well known), Leitner
// style: a right answer moves it up a box, a miss drops it to box 0. When a
// round picks its symbols, a symbol's chance is weighted by its box, so the
// ones a child keeps missing come back more often (box 0 is 8 times as
// likely as box 4). Within a round, a missed symbol is asked again a few
// questions later ("This one will come back soon").
//
// Pure functions on a plain object; the page loads and saves it with
// loadMemory() / saveMemory() (localStorage, best effort).

export const MEMORY_KEY = "ritmo.magicLibrary.memory";
export const BOXES = 5;
export const BOX_WEIGHT = [8, 5, 3, 2, 1]; // by box: missed often → likely
export const NEW_WEIGHT = 4; // never seen yet
export const COME_BACK_AFTER = 3; // a missed symbol returns this many questions later

export interface ItemMemory {
  box: number; // 0…4
  seen: number;
  missed: number;
}
export type Memory = Record<string, ItemMemory>;

export function weightOf(mem: Memory, id: string): number {
  const m = mem[id];
  if (!m) return NEW_WEIGHT;
  return BOX_WEIGHT[Math.max(0, Math.min(BOXES - 1, m.box))];
}

export function recordAnswer(mem: Memory, id: string, right: boolean): Memory {
  const m = mem[id] ?? { box: 1, seen: 0, missed: 0 };
  const next: ItemMemory = right ? { box: Math.min(BOXES - 1, m.box + 1), seen: m.seen + 1, missed: m.missed } : { box: 0, seen: m.seen + 1, missed: m.missed + 1 };
  return { ...mem, [id]: next };
}

// Picks `n` different ids from `ids`, weighted by the memory (random from
// `rnd`, 0…1). `ok(picked, id)` can refuse an id (e.g. one that means the
// same as one already picked).
export function weightedPick(mem: Memory, ids: string[], n: number, rnd: () => number, ok: (picked: string[], id: string) => boolean = () => true): string[] {
  const picked: string[] = [];
  const pool = [...ids];
  while (picked.length < n && pool.length > 0) {
    const allowed = pool.filter((id) => ok(picked, id));
    if (allowed.length === 0) break;
    const total = allowed.reduce((a, id) => a + weightOf(mem, id), 0);
    let r = rnd() * total;
    let chosen = allowed[allowed.length - 1];
    for (const id of allowed) {
      r -= weightOf(mem, id);
      if (r <= 0) {
        chosen = id;
        break;
      }
    }
    picked.push(chosen);
    pool.splice(pool.indexOf(chosen), 1);
  }
  return picked;
}

// The symbols to practise most (box 0 and 1, most missed first).
export function toPractise(mem: Memory, limit = 6): string[] {
  return Object.entries(mem)
    .filter(([, m]) => m.box <= 1 && m.missed > 0)
    .sort((a, b) => b[1].missed - a[1].missed || a[1].box - b[1].box)
    .slice(0, limit)
    .map(([id]) => id);
}

export function normalizeMemory(v: unknown): Memory {
  const out: Memory = {};
  if (!v || typeof v !== "object") return out;
  for (const [id, m] of Object.entries(v as Record<string, unknown>)) {
    const x = m as Partial<ItemMemory>;
    if (typeof x?.box !== "number") continue;
    out[id] = { box: Math.max(0, Math.min(BOXES - 1, Math.round(x.box))), seen: Math.max(0, Number(x.seen) || 0), missed: Math.max(0, Number(x.missed) || 0) };
  }
  return out;
}

export function loadMemory(): Memory {
  try {
    return normalizeMemory(JSON.parse(window.localStorage.getItem(MEMORY_KEY) ?? "null"));
  } catch {
    return {};
  }
}

export function saveMemory(mem: Memory): void {
  try {
    window.localStorage.setItem(MEMORY_KEY, JSON.stringify(mem));
  } catch {
    // private mode: this visit only
  }
}
