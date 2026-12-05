import { chordStrums, countInClicks, metronomeClicks, playStart, scheduleUntil, type Arrangement, type Click, type PartEvent, type Scheduler, type Song } from "@/lib/rainbowStage/music";
import type { StageBus } from "./sound";

// Rainbow Stage's transport: what a play-through puts on the audio clock.
// Kept apart from the React screen so scripts/check-audio-stops.ts can run
// a whole song on a fake audio clock.

export interface Item {
  start: number;
  dur: number;
  ev?: PartEvent;
  click?: Click;
}

export interface Transport {
  sch: Scheduler<Item>;
  bus: StageBus | null;
  aOff: number; // audio time − page time
  items: Item[];
  timer: number;
  from: number;
}

// Everything from `pos` on: the parts' notes, the count-in, the metronome.
export function songItems(arr: Arrangement, song: Song, pos: number, withCount: boolean): Item[] {
  const start = playStart(song, pos, withCount);
  const line = pos <= 1e-6 ? song.pickup : pos;
  return [
    ...arr.events.filter((e) => e.start >= pos - 1e-6).map((ev) => ({ start: ev.start, dur: ev.dur, ev })),
    ...(withCount ? countInClicks(song, line).filter((k) => k.at >= start - 1e-6).map((click) => ({ start: click.at, dur: 0.1, click })) : []),
    ...metronomeClicks(song)
      .filter((k) => k.at >= pos - 1e-6)
      .map((click) => ({ start: click.at, dur: 0.1, click })),
  ].sort((a, b) => a.start - b.start);
}

// Schedules what falls before `until` (page time).
export function pump(t: Transport, until: number, song: Pick<Song, "time" | "pickup">, metronome: boolean): void {
  for (const it of scheduleUntil(t.sch, t.items, until)) {
    const at = it.at + t.aOff;
    if (!t.bus) continue;
    const x = it.item;
    if (x.click) {
      if (x.click.count !== null || metronome) t.bus.click(at, x.click.accent);
    } else if (x.ev) {
      if (x.ev.part === "rhythm" && x.ev.lane) t.bus.hit(x.ev.lane, at);
      else if (x.ev.part === "chords" && x.ev.midi !== null) {
        // the chord as a strummed pattern; its notes go low to high
        const qs = it.seconds / Math.max(1e-6, x.ev.dur);
        const order = Math.max(0, Math.round((x.ev.midi - 60) / 4));
        for (const p of chordStrums(song, x.ev.start, x.ev.dur)) t.bus.strum(x.ev.midi, at + p.at * qs, p.len * qs, p.accent, order);
      } else if (x.ev.midi !== null) t.bus.note(x.ev.part, x.ev.midi, at, it.seconds);
    }
  }
}

// Is it still counting in at `pos`? (The music starts at `from`.) A tempo
// change then counts in again from the start at the new tempo, so the
// clicks and the music that follows always share one tempo.
export function countingIn(t: Pick<Transport, "items" | "from">, pos: number): boolean {
  return t.items.some((x) => x.click?.count) && pos < t.from - 1e-6;
}

// Has the song played to its end? (Never while a phrase loops.)
export function songOver(t: Transport, pos: number, songLength: number): boolean {
  return t.sch.done && pos >= songLength + 0.05;
}
