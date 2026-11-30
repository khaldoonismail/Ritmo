// Sound Garden, stage 1: melodies are kept on this device only
// (localStorage), several of them, plus the melody being worked on so a
// reload doesn't lose it. Everything read back is checked again
// (normalizeSettings, cleanNotes). Stage 2 will save to the student's
// account.

import { TEMPO, cleanNotes, normalizeSettings, type GNote, type SongSettings } from "./music";

export interface SavedMelody {
  id: string;
  name: string;
  settings: SongSettings;
  notes: GNote[];
  bpm: number;
  savedAt: number;
}

const LIST_KEY = "ritmo.soundGarden.melodies";
const DRAFT_KEY = "ritmo.soundGarden.draft";
export const MAX_SAVED = 30;
export const MAX_NAME = 40;

export function cleanName(name: unknown): string {
  const s = typeof name === "string" ? name.replace(/\s+/g, " ").trim().slice(0, MAX_NAME) : "";
  return s || "My melody";
}

function cleanEntry(raw: unknown): SavedMelody | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<SavedMelody>;
  if (typeof r.id !== "string" || !r.id) return null;
  const settings = normalizeSettings(r.settings ?? {});
  const bpm = Number.isFinite(r.bpm) ? Math.min(TEMPO.max, Math.max(TEMPO.min, Math.round(r.bpm!))) : TEMPO.default[settings.level];
  return { id: r.id, name: cleanName(r.name), settings, notes: cleanNotes(settings, r.notes), bpm, savedAt: Number(r.savedAt) || 0 };
}

function read(key: string): unknown {
  try {
    return JSON.parse(window.localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}
function write(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadMelodies(): SavedMelody[] {
  const raw = read(LIST_KEY);
  if (!Array.isArray(raw)) return [];
  return raw
    .map(cleanEntry)
    .filter((m): m is SavedMelody => !!m)
    .sort((a, b) => b.savedAt - a.savedAt);
}

// Adds or replaces (same id) a melody; the newest MAX_SAVED are kept.
export function saveMelody(m: SavedMelody): boolean {
  const list = [m, ...loadMelodies().filter((x) => x.id !== m.id)].slice(0, MAX_SAVED);
  return write(LIST_KEY, list);
}

export function deleteMelody(id: string): void {
  write(
    LIST_KEY,
    loadMelodies().filter((x) => x.id !== id)
  );
}

export const newMelodyId = () => `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export interface Draft {
  name: string;
  settings: SongSettings;
  notes: GNote[];
  bpm: number;
  savedId: string | null;
}

export function loadDraft(): Draft | null {
  const r = read(DRAFT_KEY) as Partial<Draft> | null;
  if (!r || typeof r !== "object") return null;
  const settings = normalizeSettings(r.settings ?? {});
  const e = cleanEntry({ id: "draft", name: r.name, settings, notes: r.notes, bpm: r.bpm });
  if (!e) return null;
  return { name: e.name, settings, notes: e.notes, bpm: e.bpm, savedId: typeof r.savedId === "string" ? r.savedId : null };
}

export function saveDraft(d: Draft): void {
  write(DRAFT_KEY, d);
}
