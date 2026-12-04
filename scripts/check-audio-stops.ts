// Automated check that the games' music always stops (Rhythm Voyage and
// Rainbow Stage, with the recorded instruments):
//
//   npm run check:audio-stops
//
// On a fake audio clock (scripts/fake-audio.ts) that keeps every sound
// started, it runs the games' own scheduling code (components/rhythmVoyage/
// take.ts, components/rainbowStage/transport.ts and both buses):
//
//   * Rhythm Voyage Play Along (child and class, with the backing band, for
//     every rhythm) plays a count-in and exactly PLAY_ALONG_CYCLES (8) times
//     round, then ends by itself; nothing is scheduled after its last cycle,
//     and when it ends the drums and the band stop: zero sounds left;
//   * Loop is off by default; a looped class round keeps going until Loop is
//     turned off, then ends after the cycles already on the clock;
//   * Learn's slow try ends too (SLOW_CYCLES);
//   * stopping in the middle (Stop, Pause, ✕ Exit, another mode, another
//     level, another tab, leaving the page all call the same stop) leaves
//     zero sounds scheduled at once, and the clock confirms every source
//     really ends within 0.1 s; a stopped bus refuses new sounds;
//   * Rainbow Stage: a whole song (several songs and instruments) ends by
//     itself with zero sounds left; a looped phrase loops until Loop is off;
//     stopping mid-song leaves zero;
//   * and in the screens' code, every stop path (Stop, Pause, Exit, mode,
//     level, tab hidden, page hidden, unmount) calls the stop, the loop
//     defaults to off and shows ON / OFF, and the end of a round shows the
//     summary with Play again and Next.
// Exits with code 1 and lists failures if anything is wrong.

import { FakeAudioContext, asContext, settle } from "./fake-audio";
import { readFileSync } from "node:fs";
import path from "node:path";
import { liveSoundCount } from "../lib/liveSounds";
import { preloadSampleSets, setReady, type SampleSetId } from "../lib/instrumentSamples";
import { SAMPLE_SETS } from "../lib/sampleSets";
import { PLAY_ALONG_CYCLES, RHYTHMS, cycleSeconds, type Rhythm } from "../lib/rhythmVoyage/rhythms";
import { VoyageBus } from "../components/rhythmVoyage/audio";
import { END_FADE, END_GRACE, SLOW_CYCLES, extendLoop, layOut, playAlongPlan, scheduleSeg, takeOver, type Kind, type TakeClock } from "../components/rhythmVoyage/take";
import { StageBus } from "../components/rainbowStage/sound";
import { pump, songItems, songOver, type Transport } from "../components/rainbowStage/transport";
import { ALL_SONGS, INSTRUMENTS, arrange, newScheduler, phrasesOf, playStart, posAt, quarterSeconds, type InstrumentId } from "../lib/rainbowStage/music";

const ROOT = path.resolve(__dirname, "..");
let failures = 0;
let checks = 0;
const check = (name: string, ok: boolean, detail = "") => {
  checks++;
  if (!ok) {
    failures++;
    if (failures <= 40) console.error(`✗ ${name}${detail ? ` (${detail})` : ""}`);
  }
};
const FRAME = 1 / 60;

// After a stop: nothing tracked, and on the clock every source ends within 0.1 s.
function silentAfterStop(name: string, c: FakeAudioContext, pending: () => number) {
  check(`${name}: zero sounds scheduled right after the stop`, pending() === 0 && liveSoundCount() === 0, `bus ${pending()}, all ${liveSoundCount()}`);
  c.advance(c.currentTime + 0.1);
  const left = c.unfinished();
  check(`${name}: every source has ended 0.1 s after the stop`, left.length === 0, `${left.length} still on the clock, e.g. ending at ${left[0]?.endAt.toFixed(2)} (now ${c.currentTime.toFixed(2)})`);
}

async function main() {
  // the recorded instruments "load" (so the sample path runs, not the synth fallback)
  const all = Object.keys(SAMPLE_SETS) as SampleSetId[];
  preloadSampleSets(all);
  await settle();
  await settle();
  check("the fake recordings loaded", all.every((id) => setReady(id)));

  // ---- Rhythm Voyage ---------------------------------------------------------------------------
  const voyageTake = (c: FakeAudioContext, r: Rhythm, kind: Kind, plan: ReturnType<typeof playAlongPlan>, loop: boolean, judged: boolean, backing = true): TakeClock => {
    const bus = new VoyageBus(asContext(c));
    const t: TakeClock = { bus, r, bpm: r.bpm, segs: [], judged, loop, scheduledTo: 0, kind };
    const laid = layOut(r, r.bpm, plan, c.currentTime + 0.15);
    t.segs = laid.segs;
    for (const s of t.segs) scheduleSeg(t, s, { backing, practice: true });
    t.scheduledTo = laid.to;
    return t;
  };
  // Runs the game's frame loop until the take ends (or `maxSeconds`). Returns when it ended.
  const runTake = (c: FakeAudioContext, t: TakeClock, maxSeconds: number): number | null => {
    const stopAt = c.currentTime + maxSeconds;
    while (c.currentTime < stopAt) {
      c.advance(c.currentTime + FRAME);
      extendLoop(t, c.currentTime, (s) => scheduleSeg(t, s, { backing: true, practice: true }));
      if (takeOver(t, c.currentTime)) return c.currentTime;
    }
    return null;
  };

  for (const r of RHYTHMS) {
    for (const kind of ["play", "class"] as const) {
      const c = new FakeAudioContext();
      const name = `Rhythm Voyage ${r.id} Play Along (${kind === "class" ? "class" : "child"})`;
      const t = voyageTake(c, r, kind, playAlongPlan(PLAY_ALONG_CYCLES), false, kind === "play");
      const plays = t.segs.filter((s) => s.kind === "play").length;
      check(`${name}: count-in + ${PLAY_ALONG_CYCLES} cycles`, t.segs[0].kind === "count" && plays === PLAY_ALONG_CYCLES, `${plays}`);
      const last = t.segs[t.segs.length - 1].to;
      const late = c.sources.filter((s) => (s.startAt ?? 0) > last + 1e-6);
      check(`${name}: nothing starts after the last cycle`, late.length === 0, `${late.length}`);
      check(`${name}: the band plays`, c.sources.length > PLAY_ALONG_CYCLES * 2);
      const ended = runTake(c, t, 120);
      check(`${name}: ends by itself`, ended !== null);
      if (ended === null) continue;
      check(`${name}: ends right after cycle ${PLAY_ALONG_CYCLES}`, Math.abs(ended - (last + END_GRACE)) <= FRAME + 1e-9, `${(ended - last).toFixed(3)} s after`);
      check(`${name}: still ${PLAY_ALONG_CYCLES} cycles at the end`, t.segs.filter((s) => s.kind === "play").length === PLAY_ALONG_CYCLES);
      t.bus.cancel(END_FADE);
      check(`${name}: zero sounds scheduled when it ends`, t.bus.pending === 0 && liveSoundCount() === 0, `${t.bus.pending}`);
      c.advance(c.currentTime + END_FADE + 0.05);
      check(`${name}: every source has ended after the fade`, c.unfinished().length === 0, `${c.unfinished().length}`);
    }
  }

  // Loop: off unless turned on; on, it keeps going; off again, it ends.
  {
    const r = RHYTHMS[0];
    const c = new FakeAudioContext();
    const t = voyageTake(c, r, "class", playAlongPlan(PLAY_ALONG_CYCLES), true, false);
    const cyc = cycleSeconds(r, r.bpm);
    const ended = runTake(c, t, cyc * 30);
    check("Loop on: still playing after 30 cycles", ended === null);
    check("Loop on: keeps scheduling cycles ahead", t.segs.filter((s) => s.kind === "play").length >= 30);
    check("Loop on: never more than 2 cycles ahead", t.scheduledTo - c.currentTime <= cyc * 2.6, `${((t.scheduledTo - c.currentTime) / cyc).toFixed(2)} cycles`);
    t.loop = false; // the teacher turns Loop off
    const turnedOff = c.currentTime;
    const after = runTake(c, t, cyc * 10);
    check("Loop turned off: the round ends", after !== null);
    check("Loop turned off: within 3 cycles", after !== null && after - turnedOff <= cyc * 3 + END_GRACE, `${after && ((after - turnedOff) / cyc).toFixed(2)} cycles`);
    t.bus.cancel(END_FADE);
    c.advance(c.currentTime + 1);
    check("Loop turned off: zero sounds left", liveSoundCount() === 0 && c.unfinished().length === 0);
  }

  // Learn's slow try ends too
  {
    const r = RHYTHMS[0];
    const c = new FakeAudioContext();
    const t = voyageTake(c, r, "slow", playAlongPlan(SLOW_CYCLES), false, true, false);
    const ended = runTake(c, t, 120);
    check(`Learn's slow try: ends after ${SLOW_CYCLES} cycles`, ended !== null && t.segs.filter((s) => s.kind === "play").length === SLOW_CYCLES);
    t.bus.cancel(END_FADE);
    c.advance(c.currentTime + 1);
    check("Learn's slow try: zero sounds left", liveSoundCount() === 0 && c.unfinished().length === 0);
  }

  // Stopping in the middle (every stop path calls the same stopTake → bus.cancel())
  for (const r of RHYTHMS) {
    for (const loop of [false, true]) {
      const c = new FakeAudioContext();
      const t = voyageTake(c, r, "class", playAlongPlan(PLAY_ALONG_CYCLES), loop, false);
      runTake(c, t, cycleSeconds(r, r.bpm) * 3.4);
      check(`Rhythm Voyage ${r.id}: sounds waiting mid-round`, c.unfinished().length > 0);
      t.bus.cancel();
      silentAfterStop(`Rhythm Voyage ${r.id} stopped mid-round${loop ? " (looping)" : ""}`, c, () => t.bus.pending);
      // a late frame can't put sounds back on a stopped bus
      scheduleSeg(t, { kind: "play", from: c.currentTime + 0.1, to: c.currentTime + 2, cycle: 3 }, { backing: true, practice: true });
      t.bus.stroke(r.sound, "low", c.currentTime + 0.05);
      t.bus.click(c.currentTime + 0.05, true);
      silentAfterStop(`Rhythm Voyage ${r.id}: a stopped bus refuses new sounds`, c, () => t.bus.pending);
    }
  }

  // ---- Rainbow Stage ---------------------------------------------------------------------------
  const insts: InstrumentId[] = ["piano", "recorder", "boomwhackers", "body"];
  const songs = ALL_SONGS.filter((_, i) => i % 3 === 0).slice(0, 6);
  for (const song of songs)
    for (const id of insts) {
      const arr = arrange(song, INSTRUMENTS[id], "medium");
      if (!arr) continue;
      const s = arr.song;
      const qs = quarterSeconds(s.time, 100);
      const name = `Rainbow Stage ${song.id} on ${id}`;
      const run = (loopPhrase: boolean, maxSeconds: number) => {
        const c = new FakeAudioContext();
        const start = playStart(s, 0, true);
        const ph = phrasesOf(s)[0];
        const t: Transport = {
          sch: newScheduler(start, 0.12, qs, s.length, loopPhrase ? { start: ph.start, end: ph.end } : null),
          bus: new StageBus(asContext(c), { melody: false, bass: false, chords: false, rhythm: false }, 1, id),
          aOff: 0,
          items: songItems(arr, s, 0, true),
          timer: 0,
          from: 0,
        };
        let over: number | null = null;
        while (c.currentTime < maxSeconds) {
          c.advance(c.currentTime + 0.03); // the 30 ms pump
          pump(t, c.currentTime + 0.2, s, true);
          if (songOver(t, posAt(t.sch.segments, c.currentTime), s.length)) {
            over = c.currentTime;
            break;
          }
        }
        return { c, t, over };
      };
      const songSeconds = (s.length - playStart(s, 0, true)) * qs;
      {
        const { c, t, over } = run(false, songSeconds + 10);
        check(`${name}: ends by itself`, over !== null && Math.abs(over - (0.12 + songSeconds)) < 0.2, `${over?.toFixed(2)} vs ${(0.12 + songSeconds).toFixed(2)}`);
        check(`${name}: plays`, c.sources.length > 10);
        t.bus!.cancel(0.3);
        check(`${name}: zero sounds scheduled at the end`, t.bus!.pending === 0 && liveSoundCount() === 0);
        c.advance(c.currentTime + 0.4);
        check(`${name}: every source has ended after the fade`, c.unfinished().length === 0, `${c.unfinished().length}`);
      }
      {
        const { c, t, over } = run(true, songSeconds * 1.5 + 5);
        check(`${name}: a looped phrase keeps going`, over === null);
        t.sch.loop = null; // Loop off
        let end: number | null = null;
        const until = c.currentTime + songSeconds + 10;
        while (c.currentTime < until) {
          c.advance(c.currentTime + 0.03);
          pump(t, c.currentTime + 0.2, s, true);
          if (songOver(t, posAt(t.sch.segments, c.currentTime), s.length)) {
            end = c.currentTime;
            break;
          }
        }
        check(`${name}: Loop off, then it ends`, end !== null);
        t.bus!.cancel(0.3);
        c.advance(c.currentTime + 0.4);
        check(`${name}: Loop off: zero sounds left`, liveSoundCount() === 0 && c.unfinished().length === 0);
      }
      {
        const { c, t } = run(false, songSeconds / 2);
        check(`${name}: sounds waiting mid-song`, c.unfinished().length > 0);
        t.bus!.cancel();
        silentAfterStop(`${name} stopped mid-song`, c, () => t.bus!.pending);
        t.bus!.note("melody", 72, c.currentTime + 0.05, 0.5);
        t.bus!.hit("clap", c.currentTime + 0.05);
        silentAfterStop(`${name}: a stopped bus refuses new sounds`, c, () => t.bus!.pending);
      }
    }

  // ---- the screens' stop paths ------------------------------------------------------------------
  const voyage = readFileSync(path.join(ROOT, "components/rhythmVoyage/RhythmVoyageGame.tsx"), "utf8");
  const body = (re: RegExp) => voyage.match(re)?.[0] ?? "";
  check("Voyage: Loop is off by default", /const \[loop, setLoop\] = useState\(false\)/.test(voyage));
  check("Voyage: the Loop button shows ON / OFF", /Loop \{p\.loop \? "ON" : "OFF"\}/.test(voyage) && /aria-pressed=\{p\.loop\}/.test(voyage));
  check("Voyage: Play Along loops only with Loop on, in class", /begin\(klass \? "class" : "play", playAlongPlan\(PLAY_ALONG_CYCLES\), \{ judged: !klass, loop: klass && loop \}\)/.test(voyage));
  check("Voyage: nothing else loops", (voyage.match(/loop: true/g) ?? []).length === 1 && /if \(t && t\.loop\) \{[^}]*loop: true/.test(voyage));
  check("Voyage: the end of a round stops the drums and band", /if \(takeOver\(t, now\)\) \{[\s\S]{0,200}t\.bus\.cancel\(END_FADE\)/.test(voyage));
  check("Voyage: stopTake cancels the bus", /const stopTake = useCallback\(\(\) => \{[\s\S]{0,250}takeRef\.current\?\.bus\.cancel\(\)/.test(voyage));
  check("Voyage: ■ Stop stops", /onStop=\{\(\) => \{\s*stopTake\(\)/.test(voyage));
  check("Voyage: Pause stops", /const pause = \(\) => \{\s*stopTake\(\)/.test(voyage));
  check("Voyage: ✕ Exit stops", /useGameExit\(\{ pause: \(\) => stopTake\(\)/.test(voyage));
  check("Voyage: another mode stops", /const pickMode = \(m: Mode\) => \{\s*stopTake\(\)/.test(voyage));
  check("Voyage: another rhythm / Next stops", /const openRhythm = [^\n]*\n[^\n]*\n\s*stopTake\(\)/.test(voyage));
  check("Voyage: opening the level chip mid-round stops", /<LevelChip [^\n]*inRound=\{p\.inRound\} pause=\{p\.onStop\}/.test(voyage));
  check("Voyage: another level stops", /stopTake\(\);[\s\S]{0,80}\}, \[level, stopTake\]\)/.test(voyage));
  check("Voyage: another tab / page hidden stops", /visibilitychange/.test(voyage) && /pagehide/.test(voyage) && /const onHide = \(\) => \{[\s\S]{0,80}stopTake\(\)/.test(voyage));
  check("Voyage: leaving the screen stops", /useEffect\(\(\) => stopTake, \[stopTake\]\)/.test(voyage));
  check("Voyage: the map and passport stop", (body(/onMap=\{\(\) => \{[\s\S]{0,200}?\}\}/).includes("stopTake()")) && body(/onPassport=\{\(\) => \{[\s\S]{0,200}?\}\}/).includes("stopTake()"));
  check("Voyage: the round's end shows Play again and Next", /↻ Play again/.test(voyage) && /Next ▶/.test(voyage) && /onNext=\{\(\) => openRhythm\(nextOpenRhythm\(r, level\)\.id\)\}/.test(voyage));
  check("Voyage: a class round's end says so", /setResult\(\{ kind: "class"/.test(voyage));

  const stage = readFileSync(path.join(ROOT, "components/rainbowStage/RainbowStageGame.tsx"), "utf8");
  check("Stage: Loop is off by default", /const \[loop, setLoop\] = useState\(false\)/.test(stage));
  check("Stage: the Loop button shows ON / OFF", /Loop \{loop \? "ON" : "OFF"\}/.test(stage) && /aria-pressed=\{loop\}/.test(stage));
  check("Stage: stop cancels the bus", /t\.bus\?\.cancel\(fade\)/.test(stage));
  check("Stage: the song's end stops", /if \(songOver\(t, pos, song\.length\)\) \{\s*stop\(0\.3\)/.test(stage));
  check("Stage: ✕ Exit stops", /useGameExit\(\{\s*pause: \(\) => stop\(\)/.test(stage));
  check("Stage: the level chip stops", /pause=\{\(\) => stop\(\)\}/.test(stage));
  check("Stage: a new arrangement (level, instrument, song) stops", /useEffect\(\(\) => \{\s*stop\(\);\s*posRef\.current = playStart/.test(stage));
  check("Stage: another tab / page hidden stops", /visibilitychange/.test(stage) && /pagehide/.test(stage) && /const onHide = \(\) => stop\(\)/.test(stage));
  check("Stage: leaving the screen stops", /useEffect\(\(\) => \(\) => stop\(\), \[stop\]\)/.test(stage));

  if (failures) {
    console.error(`\n${checks} checks, ${failures} failed`);
    process.exit(1);
  }
  console.log(
    `✓ Audio stops: Play Along plays a count-in + ${PLAY_ALONG_CYCLES} cycles and ends with zero sounds left (${RHYTHMS.length} rhythms, child and class, with the band); Loop is off by default and loops only while on; every stop leaves zero sounds scheduled (Rhythm Voyage and Rainbow Stage, ${songs.length} songs × ${insts.length} instruments); every stop path in both screens calls the stop. ${checks} checks.`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
