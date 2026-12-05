import { RHYTHMS, STOPS, type StopId } from "./rhythms";

// The child's Rhythm Passport, saved on this device (stage 1: no database).
// A rhythm is stamped once it has 3 stars in Echo and 3 stars in Play Along
// (scored rounds only, not Practice).

const KEY = "ritmo.rhythmVoyage.passport";

export interface PassportEntry {
  echo: number; // best stars 0..3
  play: number;
  stampedAt?: string;
}
export type Passport = Record<string, PassportEntry>;

export function normalizePassport(v: unknown): Passport {
  const out: Passport = {};
  if (!v || typeof v !== "object") return out;
  for (const r of RHYTHMS) {
    const e = (v as Record<string, unknown>)[r.id] as Partial<PassportEntry> | undefined;
    if (!e || typeof e !== "object") continue;
    const stars = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? Math.max(0, Math.min(3, Math.round(x))) : 0);
    out[r.id] = { echo: stars(e.echo), play: stars(e.play), ...(typeof e.stampedAt === "string" ? { stampedAt: e.stampedAt } : {}) };
  }
  return out;
}

export function loadPassport(): Passport {
  try {
    return normalizePassport(JSON.parse(window.localStorage.getItem(KEY) ?? "null"));
  } catch {
    return {};
  }
}

function save(p: Passport) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // blocked storage: it lasts for this visit
  }
}

export const isStamped = (p: Passport, id: string) => !!p[id]?.stampedAt;

// Adds a scored result; returns the new passport and whether this earned the stamp.
export function recordStars(p: Passport, id: string, kind: "echo" | "play", stars: number, now = new Date()): { passport: Passport; stamped: boolean } {
  const e = { ...(p[id] ?? { echo: 0, play: 0 }) };
  e[kind] = Math.max(e[kind], stars);
  let stamped = false;
  if (!e.stampedAt && e.echo >= 3 && e.play >= 3) {
    e.stampedAt = now.toISOString();
    stamped = true;
  }
  const next = { ...p, [id]: e };
  if (typeof window !== "undefined") save(next);
  return { passport: next, stamped };
}

export const stampCount = (p: Passport) => RHYTHMS.filter((r) => isStamped(p, r.id)).length;

// The last stop the child visited on the map (the balloon starts there).
const LAST_STOP = "ritmo.rhythmVoyage.lastStop";
export function loadLastStop(): StopId | null {
  try {
    const v = window.localStorage.getItem(LAST_STOP);
    return STOPS.some((s) => s.id === v) ? (v as StopId) : null;
  } catch {
    return null;
  }
}
export function saveLastStop(id: StopId): void {
  try {
    window.localStorage.setItem(LAST_STOP, id);
  } catch {
    // blocked storage
  }
}
