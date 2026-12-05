import { backingFor } from "@/lib/rhythmVoyage/backing";
import { RHYTHMS, beatStarts, countInFor, countInSeconds, cycleSeconds, hitsOf, isOpen, stepSeconds, type Level, type Rhythm } from "@/lib/rhythmVoyage/rhythms";
import type { VoyageBus } from "./audio";

// A take: one go at a rhythm (Learn's demo, Echo's round, Play Along…),
// as segments on the audio clock. Kept apart from the React screen so
// scripts/check-audio-stops.ts can run whole takes on a fake audio clock.

export type SegKind = "count" | "listen" | "yours" | "play";
export type Seg = { kind: SegKind; from: number; to: number; cycle: number };
export type Kind = "demo" | "slow" | "echo" | "play" | "name" | "class";

export interface TakeClock {
  bus: VoyageBus;
  r: Rhythm;
  bpm: number;
  segs: Seg[];
  judged: boolean; // taps count
  // Keeps going round until stopped. Only when the teacher turns Loop on
  // (class); everything else plays its set number of cycles and ends.
  loop: boolean;
  scheduledTo: number; // audio time scheduled so far
  kind: Kind;
}

// After the last segment, how long before the take is over (the last
// taps can still be judged, and the last stroke rings).
export const END_GRACE = 0.25;
// How long the band takes to fade when a round ends by itself (Stop is quicker).
export const END_FADE = 0.3;
// Learn's "Try it slowly": this many times round, then it stops.
export const SLOW_CYCLES = 4;

// Play Along's plan: a count-in, then `cycles` times round.
export function playAlongPlan(cycles: number): SegKind[] {
  return ["count", ...Array<SegKind>(cycles).fill("play")];
}

// Lays the plan out on the clock from `at`.
export function layOut(r: Rhythm, bpm: number, plan: SegKind[], at: number): { segs: Seg[]; to: number } {
  const segs: Seg[] = [];
  const cyc = cycleSeconds(r, bpm);
  let cycle = 0;
  for (const k of plan) {
    const len = k === "count" ? countInSeconds(r, bpm) : cyc;
    segs.push({ kind: k, from: at, to: at + len, cycle: k === "count" ? -1 : cycle++ });
    at += len;
  }
  return { segs, to: at };
}

// What the game's settings change in the sounds of a take.
export interface SoundOpts {
  backing: boolean; // the backing band (Play Along and class)
  practice: boolean; // Practice Play Along plays the rhythm softly as a guide
}

// Puts one segment's sounds on the clock: the count-in clicks; the rhythm
// itself (listening, demos, class, and as a soft guide in Practice Play
// Along); the backing band; soft clicks on the counted beats while the
// child plays.
export function scheduleSeg(t: TakeClock, s: Seg, o: SoundOpts): void {
  const sp = stepSeconds(t.r, t.bpm);
  if (s.kind === "count") {
    // a click on each main beat of one bar, the rhythm one beat after the last (lib/countIn.ts)
    for (const k of countInFor(t.r, t.bpm)) t.bus.click(s.to + k.at, k.accent, 1.1);
    return;
  }
  const guide = s.kind === "play" && t.kind === "play" && o.practice;
  const strokes = s.kind === "listen" || (s.kind === "play" && t.kind !== "play") || guide;
  if (strokes) for (const hh of hitsOf(t.r)) t.bus.stroke(t.r.sound, hh.lane, s.from + hh.step * sp, hh.stroke === "t" || guide);
  if (o.backing && (t.kind === "play" || t.kind === "class")) t.bus.backing(backingFor(t.r, s.cycle), s.from, sp);
  if (s.kind === "yours" || (s.kind === "play" && t.judged)) for (const b of beatStarts(t.r)) t.bus.click(s.from + b * sp, b === 0, s.kind === "yours" ? 0.7 : 0.45);
}

// A loop keeps about two cycles scheduled ahead of `now`.
export function extendLoop(t: TakeClock, now: number, schedule: (s: Seg) => void): void {
  if (!t.loop) return;
  const cyc = cycleSeconds(t.r, t.bpm);
  let k = 0;
  while (t.scheduledTo < now + cyc * 1.5 && k++ < 400) {
    const last = t.segs[t.segs.length - 1];
    const seg: Seg = { kind: last.kind === "count" ? "play" : last.kind, from: t.scheduledTo, to: t.scheduledTo + cyc, cycle: last.cycle + 1 };
    t.segs.push(seg);
    schedule(seg);
    t.scheduledTo = seg.to;
  }
}

// Is the take over at `now`? (Never while it loops.)
export function takeOver(t: TakeClock, now: number): boolean {
  return !t.loop && now >= t.segs[t.segs.length - 1].to + END_GRACE;
}

// The rhythm after `r` on the voyage that this level has open (round to the first).
export function nextOpenRhythm(r: Rhythm, level: Level): Rhythm {
  const open = RHYTHMS.filter((x) => isOpen(x, level));
  const i = open.findIndex((x) => x.id === r.id);
  return open[(i + 1) % open.length] ?? r;
}
