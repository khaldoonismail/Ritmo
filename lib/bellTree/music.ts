// Bell Tree (Melody Memory): the bells, the levels, the melodies and the
// round rules. No browser code, so scripts/check-bell-tree.ts can check it.
//
// Each bell is one note of C major from middle C (C4) up to C5, played on
// the real piano samples (lib/playNote.ts, playPianoMidi(bell.midi)). The
// bells wear the standard Boomwhacker colours (Do red, Re orange, Mi
// yellow, Fa green, Sol teal, La purple, Si pink, high Do red again), the
// same on every level, so Do is always the red bell.
//
// The tree plays a melody; the child rings it back. Right: the same melody
// comes back one note longer (and a flower blooms). Wrong: the tree shakes
// and plays it again; a second wrong try is a miss (a heart is lost) and a
// fresh melody of the same length follows. A round is MELODIES_PER_ROUND
// melodies, or ends at the third miss.

import { noteName, type NamingSystem, type Step } from "@/lib/noteReading";

export type BellLevel = "easy" | "medium" | "hard";
export type BellNames = "off" | NamingSystem;

export interface Bell {
  id: string; // "C4"…"C5"
  step: Step;
  octave: number;
  midi: number;
  color: string; // the bell (Boomwhacker colour)
  shade: string; // its darker rim and label text
}

// Low to high, left to right on the tree.
export const ALL_BELLS: Bell[] = [
  { id: "C4", step: "C", octave: 4, midi: 60, color: "#E8483C", shade: "#A92F26" },
  { id: "D4", step: "D", octave: 4, midi: 62, color: "#F5922F", shade: "#B9661A" },
  { id: "E4", step: "E", octave: 4, midi: 64, color: "#F7CF35", shade: "#B48F12" },
  { id: "F4", step: "F", octave: 4, midi: 65, color: "#6CC24A", shade: "#3E8A2A" },
  { id: "G4", step: "G", octave: 4, midi: 67, color: "#2FB5A8", shade: "#1D7E75" },
  { id: "A4", step: "A", octave: 4, midi: 69, color: "#8B5CC9", shade: "#5E3A93" },
  { id: "B4", step: "B", octave: 4, midi: 71, color: "#EC6FAE", shade: "#B2477E" },
  { id: "C5", step: "C", octave: 5, midi: 72, color: "#E8483C", shade: "#A92F26" },
];

const byId = (id: string) => ALL_BELLS.find((b) => b.id === id)!;
const pick = (...ids: string[]) => ids.map(byId);

// The bells a level hangs on the tree. Medium's pentatonic option swaps Fa
// for La (Do Re Mi Sol La: no half steps, every tune sounds right).
export function bellsFor(level: BellLevel, pentatonic = false): Bell[] {
  if (level === "easy") return pick("C4", "E4", "G4");
  if (level === "medium") return pentatonic ? pick("C4", "D4", "E4", "G4", "A4") : pick("C4", "D4", "E4", "F4", "G4");
  return [...ALL_BELLS];
}

export function bellName(bell: Bell, naming: NamingSystem): string {
  return noteName(bell.step, null, naming);
}

export const LEVELS: Record<BellLevel, { label: string; detail: string }> = {
  easy: { label: "Easy", detail: "3 bells: Do, Mi, Sol. Melodies start with 2 notes" },
  medium: { label: "Medium", detail: "5 bells: Do to Sol. Melodies start with 3 notes" },
  hard: { label: "Hard", detail: "8 bells, a whole octave. Melodies start with 3 or 4 notes" },
};

// --- round rules -------------------------------------------------------------------

export const MELODIES_PER_ROUND = 8;
export const HEARTS = 3; // misses before the round ends
export const TRIES_PER_MELODY = 2;
export const MAX_LENGTH = 12;

// How long the first melody is. Hard starts at 4 notes when the bells
// glow, 3 when the child has only their ears to go by.
export function startLength(level: BellLevel, earOnly = false): number {
  if (level === "easy") return 2;
  if (level === "medium") return 3;
  return earOnly ? 3 : 4;
}

// The next melody's length: one note longer after a right answer, the same
// after a miss.
export function nextLength(length: number, right: boolean): number {
  return right ? Math.min(MAX_LENGTH, length + 1) : length;
}

// The tree's pace: seconds from one note to the next, and how long each
// note rings. Slower on Easy.
export const NOTE_GAP: Record<BellLevel, number> = { easy: 0.72, medium: 0.62, hard: 0.55 };
export const NOTE_SECONDS = 0.6;

// 1–3 stars from the melodies rung right (no zero: something always blooms).
export function starsFor(blooms: number): 1 | 2 | 3 {
  if (blooms >= 7) return 3;
  if (blooms >= 4) return 2;
  return 1;
}

// --- melodies ---------------------------------------------------------------------------

// The next note of a melody: any of the level's bells, but never the same
// bell three times in a row, and (5+ bells) mostly small steps so it
// sounds like a tune: a jump of more than 4 bells is rare.
function nextNote(bells: Bell[], melody: string[], rand: () => number): string {
  const ids = bells.map((b) => b.id);
  const last = melody[melody.length - 1];
  const twice = melody.length >= 2 && melody[melody.length - 1] === melody[melody.length - 2];
  for (let tries = 0; tries < 30; tries++) {
    const id = ids[Math.floor(rand() * ids.length) % ids.length];
    if (twice && id === last) continue;
    if (last && bells.length >= 5 && Math.abs(ids.indexOf(id) - ids.indexOf(last)) > 4 && rand() < 0.8) continue;
    return id;
  }
  return ids.find((id) => !(twice && id === last)) ?? ids[0];
}

export function makeMelody(bells: Bell[], length: number, rand: () => number = Math.random): string[] {
  const melody: string[] = [];
  while (melody.length < length) melody.push(nextNote(bells, melody, rand));
  return melody;
}

// The same melody, one note longer (or a fresh one if it is somehow empty).
export function extendMelody(bells: Bell[], melody: string[], rand: () => number = Math.random): string[] {
  if (melody.length === 0) return makeMelody(bells, 1, rand);
  if (melody.length >= MAX_LENGTH) return melody;
  return [...melody, nextNote(bells, melody, rand)];
}

// --- what the tree shows --------------------------------------------------------------

// Which bell glows. While the tree plays the melody ("listen") the bell
// that sounds glows, except in Ear only, where nothing glows: the child
// must find the notes by ear. The bell the child rings always glows, and
// after a miss the tree shows the right melody once, lit, to learn from.
export type Showing = "listen" | "tap" | "answer";

export function glowingBell(showing: Showing, earOnly: boolean, bellId: string): string | null {
  if (showing === "listen" && earOnly) return null;
  return bellId;
}
