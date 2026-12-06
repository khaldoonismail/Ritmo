// Magic Library "Hear It": short examples played on the real instrument
// recordings (lib/instrumentSamples.ts), each one clearly showing its term.
// The check script measures every example: p is far quieter than f, a
// crescendo really grows, staccato notes are much shorter than legato
// ones, Allegro is much faster than Adagio (each inside its published
// metronome range), a fermata note is held far longer than the others and
// an accented note is far louder than its neighbours.

import type { SampleSetId } from "@/lib/sampleSets";
import type { Level } from "./symbols";

export interface HearNote {
  at: number; // seconds from the start
  midi: number;
  dur: number; // how long it sounds (seconds)
  gain: number; // 0…1 (the bus scales it)
}

export interface HearExample {
  id: string; // the term it shows (a symbol id)
  set: SampleSetId;
  notes: HearNote[];
}

export interface HearQuestion {
  example: HearExample;
  answer: string; // symbol id
  choices: string[]; // symbol ids, in order
  prompt: string;
}

// A little original tune (C major, up and back down), crotchets.
const TUNE = [72, 74, 76, 77, 79, 77, 76, 74, 72];
const SHORT_TUNE = [72, 76, 79, 76, 77, 74, 72];

// Metronome marks (crotchet beats per minute). Published ranges
// (Wikipedia, "Tempo"): Adagio 44–76, Allegro 120–156.
export const TEMPO_BPM = { adagio: 60, allegro: 138 } as const;
export const TEMPO_RANGE = { adagio: [44, 76], allegro: [120, 156] } as const;

export const LEVELS_GAIN = { soft: 0.16, loud: 0.95, accent: 1, unaccented: 0.32 } as const;

function even(midis: number[], step: number, dur: number, gain: (i: number) => number): HearNote[] {
  return midis.map((midi, i) => ({ at: i * step, midi, dur, gain: gain(i) }));
}

export const EXAMPLES: Record<string, HearExample> = {
  p: { id: "p", set: "marimba", notes: even(TUNE, 0.42, 0.42, () => LEVELS_GAIN.soft) },
  f: { id: "f", set: "marimba", notes: even(TUNE, 0.42, 0.42, () => LEVELS_GAIN.loud) },
  "cresc-hairpin": { id: "cresc-hairpin", set: "marimba", notes: even(TUNE, 0.42, 0.42, (i) => 0.1 + (0.9 * i) / (TUNE.length - 1)) },
  "dim-hairpin": { id: "dim-hairpin", set: "marimba", notes: even(TUNE, 0.42, 0.42, (i) => 1 - (0.9 * i) / (TUNE.length - 1)) },
  staccato: { id: "staccato", set: "recorder", notes: even(TUNE, 0.5, 0.11, () => 0.75) },
  legato: { id: "legato", set: "recorder", notes: even(TUNE, 0.5, 0.52, () => 0.75) },
  allegro: { id: "allegro", set: "marimba", notes: even(TUNE, 60 / TEMPO_BPM.allegro, 60 / TEMPO_BPM.allegro, () => 0.7) },
  adagio: { id: "adagio", set: "marimba", notes: even(TUNE, 60 / TEMPO_BPM.adagio, 60 / TEMPO_BPM.adagio, () => 0.7) },
  fermata: {
    id: "fermata",
    set: "recorder",
    // the 5th note is held: 2.0 s against the others' 0.45 s
    notes: SHORT_TUNE.map((midi, i) => ({ at: i <= 4 ? i * 0.5 : 4 * 0.5 + 2.2 + (i - 5) * 0.5, midi, dur: i === 4 ? 2.0 : 0.45, gain: 0.7 })),
  },
  accent: {
    id: "accent",
    set: "marimba",
    notes: even(SHORT_TUNE, 0.45, 0.45, (i) => (i === 3 ? LEVELS_GAIN.accent : LEVELS_GAIN.unaccented)),
  },
};

// What each example asks, its choices by level (the answer is in them).
interface HearSpec {
  id: string;
  level: Level;
  prompt: string;
  choices: Record<Level, string[]>;
}
const SPECS: HearSpec[] = [
  { id: "p", level: "easy", prompt: "Was it soft or loud?", choices: { easy: ["p", "f"], medium: ["p", "f"], hard: ["p", "f"] } },
  { id: "f", level: "easy", prompt: "Was it soft or loud?", choices: { easy: ["p", "f"], medium: ["p", "f"], hard: ["p", "f"] } },
  { id: "cresc-hairpin", level: "easy", prompt: "Did it get louder or softer?", choices: { easy: ["cresc-hairpin", "dim-hairpin"], medium: ["cresc-hairpin", "dim-hairpin"], hard: ["cresc-hairpin", "dim-hairpin"] } },
  { id: "dim-hairpin", level: "easy", prompt: "Did it get louder or softer?", choices: { easy: ["cresc-hairpin", "dim-hairpin"], medium: ["cresc-hairpin", "dim-hairpin"], hard: ["cresc-hairpin", "dim-hairpin"] } },
  { id: "staccato", level: "medium", prompt: "Short and detached, or smooth?", choices: { easy: [], medium: ["staccato", "legato"], hard: ["staccato", "legato", "fermata"] } },
  { id: "legato", level: "medium", prompt: "Short and detached, or smooth?", choices: { easy: [], medium: ["staccato", "legato"], hard: ["staccato", "legato", "accent"] } },
  { id: "allegro", level: "medium", prompt: "Which speed was it?", choices: { easy: [], medium: ["allegro", "adagio"], hard: ["allegro", "adagio"] } },
  { id: "adagio", level: "medium", prompt: "Which speed was it?", choices: { easy: [], medium: ["allegro", "adagio"], hard: ["allegro", "adagio"] } },
  { id: "fermata", level: "medium", prompt: "Which sign did you hear?", choices: { easy: [], medium: ["fermata", "accent"], hard: ["fermata", "accent", "staccato"] } },
  { id: "accent", level: "medium", prompt: "Which sign did you hear?", choices: { easy: [], medium: ["fermata", "accent"], hard: ["fermata", "accent", "legato"] } },
];

export const HEAR_ROUND = 8;

const ORDER: Level[] = ["easy", "medium", "hard"];
export function hearSpecsFor(level: Level): HearSpec[] {
  return SPECS.filter((s) => ORDER.indexOf(s.level) <= ORDER.indexOf(level));
}

export function hearQuestion(id: string, level: Level, rnd: () => number): HearQuestion {
  const spec = SPECS.find((s) => s.id === id)!;
  const choices = [...spec.choices[level]];
  // shuffle the choices' order
  for (let i = choices.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [choices[i], choices[j]] = [choices[j], choices[i]];
  }
  return { example: EXAMPLES[id], answer: id, choices, prompt: spec.prompt };
}

export function exampleSeconds(ex: HearExample): number {
  return Math.max(...ex.notes.map((n) => n.at + n.dur));
}

export const HEAR_SETS: SampleSetId[] = ["marimba", "recorder"];
