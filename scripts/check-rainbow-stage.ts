// Checks Rainbow Stage's songs, parts, timing and scoring
// (lib/rainbowStage):
//
//   npm run check:rainbow-stage            (offline)
//   npm run check:rainbow-stage -- --online (also downloads every source
//                                            MusicXML from archive.org again)
//
//   * every song's bars add up to its time signature (pick-up + last bar);
//   * every melody matches its public-domain source (lib/rainbowStage/
//     sources.ts) note for note: pitch (moved by the song's `transpose`),
//     length, ties and rests; with --online, the source excerpts match the
//     MusicXML files on the Internet Archive;
//   * every song fits every instrument after its move, and the parts stay
//     in each instrument's range;
//   * bass and chords fit the melody's harmony (white-key triads; the note
//     as each chord starts is one of its tones; most of the melody on them);
//     the song ends on the home chord;
//   * playback and lane timing: the scheduler plays each note at exactly
//     start × seconds-per-quarter, for its length, at several tempos, with
//     the count-in, a tempo change mid-song and a looped phrase;
//   * practice scoring: Rhythm Jump's windows, never wider than 45 % of the
//     gap to the next note; taps judged hit / wrong / extra / ignored right;
//     misses, accuracy and stars;
//   * settings are cleaned up; the game is in the registry and the Credits;
//   * nothing Hebrew or Israeli.

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { SONGS } from "../lib/rainbowStage/songs";
import { SOURCES } from "../lib/rainbowStage/sources";
import { STAGE_CREDITS } from "../lib/rainbowStage/credits";
import {
  ALL_SONGS,
  INSTRUMENTS,
  INSTRUMENT_KEYS,
  LEVEL_KEYS,
  TIME_INFO,
  arrange,
  barProblems,
  chordFits,
  chordsFor,
  countInClicks,
  countInLength,
  judgeTap,
  missedBy,
  accuracy,
  starsFor,
  newScheduler,
  normalizeSettings,
  parseMelody,
  phrasesOf,
  playStart,
  posAt,
  quarterSeconds,
  scheduleUntil,
  setSchedulerTempo,
  songFromGarden,
  targetsFor,
  windowsFor,
  type Level,
  type Note,
  type PartEvent,
  type Time,
} from "../lib/rainbowStage/music";
import { WINDOWS } from "../lib/rhythmJump";
import { GAMES } from "../lib/gameRegistry";

let checks = 0;
let failures = 0;
function check(name: string, ok: boolean, detail = "") {
  checks++;
  if (!ok) {
    failures++;
    console.error(`✗ ${name}${detail ? `: ${detail}` : ""}`);
  }
}
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) < eps;
const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

// --- songs: bars, sources ------------------------------------------------------------------------

check("15 songs: 10 easy, 5 medium", SONGS.length === 15 && SONGS.filter((s) => s.level === "easy").length === 10 && SONGS.filter((s) => s.level === "medium").length === 5);
check("song ids are unique", new Set(SONGS.map((s) => s.id)).size === SONGS.length);

for (const d of SONGS) {
  const bars = parseMelody(d.melody);
  const probs = barProblems(bars, d.time);
  check(`${d.id}: bars add up to ${d.time}`, probs.length === 0, probs.join("; "));
}

const SRC_STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
interface SrcTok {
  midi: number | null;
  dur: number; // quarter notes
  tie: boolean;
}
function parseSourceBars(notes: string): SrcTok[][] {
  return notes.split("|").map((bar) =>
    bar
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((tok) => {
        const m = /^(r|([A-G])(#|b)?(-?\d)):(\d+)(~?)$/.exec(tok);
        if (!m) throw new Error(`bad source note "${tok}"`);
        const midi = m[1] === "r" ? null : 12 * (Number(m[4]) + 1) + SRC_STEP[m[2]] + (m[3] === "#" ? 1 : m[3] === "b" ? -1 : 0);
        return { midi, dur: Number(m[5]) / 4, tie: m[6] === "~" };
      })
  );
}

for (const d of SONGS) {
  const src = SOURCES.find((s) => s.id === d.id);
  check(`${d.id}: has a source`, !!src);
  if (!src) continue;
  check(`${d.id}: same time signature as the source`, src.time === d.time, `${src.time} vs ${d.time}`);
  const a = parseSourceBars(src.notes);
  const b = parseMelody(d.melody);
  check(`${d.id}: same number of bars as the source`, a.length === b.length, `${a.length} vs ${b.length}`);
  let diff = "";
  for (let i = 0; i < Math.min(a.length, b.length) && !diff; i++) {
    if (a[i].length !== b[i].length) diff = `bar ${i + 1}: ${a[i].length} notes in the source, ${b[i].length} in the song`;
    for (let j = 0; j < a[i].length && !diff; j++) {
      const x = a[i][j];
      const y = b[i][j];
      const want = x.midi === null ? null : x.midi + d.transpose;
      if (want !== y.midi || !near(x.dur, y.dur) || x.tie !== y.tie)
        diff = `bar ${i + 1} note ${j + 1}: source ${JSON.stringify({ ...x, midi: want })}, song ${JSON.stringify({ midi: y.midi, dur: y.dur, tie: y.tie })}`;
    }
  }
  check(`${d.id}: melody matches its source note for note (moved ${d.transpose})`, !diff, diff);
  check(`${d.id}: source is a Crane book on Project Gutenberg`, (src.ebook === 25418 && src.book === "The Baby's Opera" && src.year === 1877) || (src.ebook === 25432 && src.book === "The Baby's Bouquet" && src.year === 1878));
  // the moved song uses only white notes (it plays on Boomwhackers as written)
  const song = ALL_SONGS.find((s) => s.id === d.id)!;
  const ps = song.notes.map((n) => n.midi);
  const range = Math.max(...ps) - Math.min(...ps);
  if (d.level === "easy") check(`${d.id}: easy songs use at most 6 different notes`, new Set(ps).size <= 6, `${new Set(ps).size} notes`);
  check(`${d.id}: range fits an octave and a bit`, range <= 14, `range ${range}`);
  check(`${d.id}: ends on a note of its home chord`, [0, 4, 7].includes(((ps[ps.length - 1] - song.tonic) % 12 + 12) % 12));
}

// --- instruments: fit after the move, parts in range -----------------------------------------------

for (const s of ALL_SONGS) {
  for (const id of INSTRUMENT_KEYS) {
    const inst = INSTRUMENTS[id];
    for (const level of LEVEL_KEYS) {
      const arr = arrange(s, inst, level);
      check(`${s.id} fits ${id}`, !!arr);
      if (!arr) continue;
      if (inst.view !== "rhythm") {
        const out = arr.song.notes.filter((n) => !inst.allowed(n.midi));
        check(`${s.id} on ${id}: every melody note is playable`, out.length === 0, out.map((n) => n.midi).join(","));
        check(`${s.id} on ${id}: moved notes are the song's notes moved`, arr.song.notes.every((n, i) => n.midi === s.notes[i].midi + arr.move && near(n.start, s.notes[i].start) && near(n.dur, s.notes[i].dur)));
      }
      const chords = arr.events.filter((e) => e.part === "chords");
      check(`${s.id} on ${id}: chord notes on the Do–high Do lanes, white keys`, chords.every((e) => e.midi! >= 60 && e.midi! <= 71 && [0, 2, 4, 5, 7, 9, 11].includes(e.midi! % 12)));
      const bass = arr.events.filter((e) => e.part === "bass");
      check(`${s.id} on ${id}: bass in C3–B3`, bass.every((e) => e.midi! >= 48 && e.midi! <= 59));
      check(`${s.id} on ${id}: every part within the song`, arr.events.every((e) => e.start >= -1e-9 && e.start + e.dur <= arr.song.length + 1e-6));
      const rhythm = arr.events.filter((e) => e.part === "rhythm");
      check(`${s.id} on ${id} (${level}): rhythm part has hits`, rhythm.length > 0);
      if (level === "easy") check(`${s.id} on ${id}: Easy rhythm is stomp and clap only`, rhythm.every((e) => e.lane === "stomp" || e.lane === "clap"));
      if (level !== "easy") check(`${s.id} on ${id} (${level}): drum plays the tune's rhythm`, rhythm.filter((e) => e.lane === "drum").length === arr.song.notes.length);
    }
  }
}

// --- harmony ---------------------------------------------------------------------------------------

for (const s of ALL_SONGS) {
  const chords = chordsFor(s);
  check(`${s.id}: has chords`, chords.length > 0);
  let t = s.pickup;
  let gap = "";
  for (const c of chords) {
    if (!near(c.start, t)) gap = `chord ${c.name} at ${c.start}, expected ${t}`;
    t = c.start + c.dur;
    if (!chordFits(c.tones, s.notes, c.start, c.start + c.dur)) gap = `${c.name} at ${c.start} doesn't fit the melody`;
    if (c.dur > TIME_INFO[s.time].barQ + 1e-6) gap = `${c.name} at ${c.start} is longer than a bar`;
  }
  check(`${s.id}: chords cover the song from bar 1 to the end, no gaps, each fits`, !gap && near(t, s.length), gap || `ends at ${t}, song ${s.length}`);
  check(`${s.id}: ends on the home chord`, chords[chords.length - 1].root === s.tonic, chords[chords.length - 1].name);
  // the bass is each chord's root, the chords its three tones
  const arr = arrange(s, INSTRUMENTS.piano, "easy")!;
  for (const c of arr.chords) {
    const b = arr.events.filter((e) => e.part === "bass" && near(e.start, c.start));
    const k = arr.events.filter((e) => e.part === "chords" && near(e.start, c.start));
    check(`${s.id}: bass at ${c.start} is ${c.name}'s root`, b.length === 1 && b[0].midi! % 12 === c.root);
    check(`${s.id}: chord at ${c.start} is ${c.name}'s three tones`, k.length === 3 && k.every((e) => c.tones.includes(e.midi! % 12)));
  }
}

// --- timing: scheduler, count-in, tempo change, loop -----------------------------------------------

function playAll(events: PartEvent[], qs: number, start: number, end: number, step = 0.1, loop: { start: number; end: number } | null = null, until = Infinity) {
  const sch = newScheduler<PartEvent>(start, 10, qs, end, loop);
  const got: { at: number; seconds: number; item: PartEvent }[] = [];
  for (let t = 10; !sch.done && t < until; t += step) got.push(...scheduleUntil(sch, events, t + 0.2));
  return { sch, got };
}

const TEMPOS = [40, 60, 96, 132, 160];
for (const s of ALL_SONGS) {
  const arr = arrange(s, INSTRUMENTS.boomwhackers, "medium")!;
  for (const bpm of TEMPOS) {
    const qs = quarterSeconds(s.time, bpm);
    check(`${s.id} @${bpm}: a beat lasts 60/bpm seconds`, near(qs * TIME_INFO[s.time].beatQ, 60 / bpm));
    const { sch, got } = playAll(arr.events, qs, 0, arr.song.length);
    check(`${s.id} @${bpm}: every event scheduled once`, got.length === arr.events.length, `${got.length} vs ${arr.events.length}`);
    const bad = got.find((g) => !near(g.at, 10 + g.item.start * qs, 1e-6) || !near(g.seconds, Math.max(0.05, g.item.dur * qs), 1e-6));
    check(`${s.id} @${bpm}: each note at start × quarter, for its length`, !bad, bad ? JSON.stringify(bad) : "");
    // the lanes: position at any time matches the audio clock
    const probe = [0, 0.37, 1.9, 5.5].map((t) => 10 + t);
    check(`${s.id} @${bpm}: lane position follows the clock`, probe.every((t) => near(posAt(sch.segments, t), (t - 10) / qs, 1e-6)));
  }
  // count-in: clicks one beat apart ending on the bar line where the music starts
  const line = s.pickup;
  const clicks = countInClicks(s, line);
  const { beatQ } = TIME_INFO[s.time];
  check(`${s.id}: count-in ends a beat before the first bar line`, near(clicks[clicks.length - 1].at + beatQ, line) && clicks[0].accent && clicks.every((c, i) => c.count === i + 1));
  check(`${s.id}: playing from the start counts in from the bar line`, near(playStart(s, 0, true), line - countInLength(s.time)) && near(playStart(s, 0, false), 0));
  // a tempo change mid-song: later notes follow the new tempo exactly
  {
    const q1 = quarterSeconds(s.time, 80);
    const q2 = quarterSeconds(s.time, 120);
    const sch = newScheduler<PartEvent>(0, 10, q1, arr.song.length);
    const got: { at: number; item: PartEvent }[] = [];
    let t = 10;
    for (; sch.cur < 3 - 1e-9 && !sch.done; t += 0.05) got.push(...scheduleUntil(sch, arr.events, t));
    const switchPos = sch.cur;
    const switchTime = sch.curTime;
    setSchedulerTempo(sch, q2);
    for (; !sch.done; t += 0.05) got.push(...scheduleUntil(sch, arr.events, t));
    const ok = got.every((g) => near(g.at, g.item.start < switchPos - 1e-9 ? 10 + g.item.start * q1 : switchTime + (g.item.start - switchPos) * q2, 1e-6));
    check(`${s.id}: a tempo change keeps every later note in time`, ok && got.length === arr.events.length);
    check(`${s.id}: lanes follow across the tempo change`, near(posAt(sch.segments, switchTime + 2 * q2), switchPos + 2, 1e-6));
  }
  // loop a phrase: it plays again from its start, in time, and the lanes jump back
  {
    const ph = phrasesOf(arr.song);
    check(`${s.id}: phrases cover the song`, near(ph[0].start, 0) && near(ph[ph.length - 1].end, arr.song.length) && ph.every((p, i) => i === 0 || near(p.start, ph[i - 1].end)));
    const p = ph[Math.min(1, ph.length - 1)];
    const qs = quarterSeconds(s.time, 100);
    const len = (p.end - p.start) * qs;
    const sch = newScheduler<PartEvent>(p.start, 10, qs, arr.song.length, { start: p.start, end: p.end });
    const got: { at: number; item: PartEvent }[] = [];
    for (let t = 10; t < 10 + 3 * len; t += 0.07) got.push(...scheduleUntil(sch, arr.events, t));
    const inPhrase = arr.events.filter((e) => e.start >= p.start - 1e-9 && e.start < p.end - 1e-9);
    const firstTwo = got.filter((g) => g.at < 10 + 2 * len - 1e-6);
    check(`${s.id}: a looped phrase plays twice in two loop lengths`, firstTwo.length === 2 * inPhrase.length, `${firstTwo.length} vs ${2 * inPhrase.length}`);
    check(`${s.id}: the second time round is one loop later`, firstTwo.every((g) => near(g.at, 10 + (g.item.start - p.start) * qs + (g.at >= 10 + len - 1e-6 ? len : 0), 1e-6)));
    check(`${s.id}: lanes jump back at the loop`, near(posAt(sch.segments, 10 + len + 0.5 * qs), p.start + 0.5, 1e-6));
    }
}

// --- practice scoring ------------------------------------------------------------------------------

for (const level of LEVEL_KEYS) {
  for (const s of ALL_SONGS) {
    for (const id of ["boomwhackers", "body"] as const) {
      const inst = INSTRUMENTS[id];
      const arr = arrange(s, inst, level)!;
      const qs = quarterSeconds(s.time, s.bpm);
      const targets = targetsFor(arr, inst, qs);
      const wins = windowsFor(targets, level);
      const times = [...new Set(targets.map((t) => t.time))].sort((a, b) => a - b);
      const okWin = targets.every((t, i) => {
        const j = times.indexOf(t.time);
        const gap = Math.min(j > 0 ? t.time - times[j - 1] : Infinity, j < times.length - 1 ? times[j + 1] - t.time : Infinity);
        const w = wins[i];
        return w.good <= WINDOWS[level].good + 1e-9 && w.good <= 0.45 * gap + 1e-5 && w.perfect <= w.good + 1e-9 && w.perfect <= WINDOWS[level].perfect + 1e-9;
      });
      check(`${s.id} ${id} ${level}: windows are Rhythm Jump's, under 45% of the gap`, okWin);
      check(`${s.id} ${id} ${level}: targets are the ${id === "body" ? "rhythm" : "melody"} in order`, targets.every((t, i) => i === 0 || t.time >= targets[i - 1].time - 1e-9) && targets.every((t) => near(t.time, t.start * qs)));
      const end = arr.song.length * qs;
      // a perfect run: every target tapped on time, on its key
      const res: (ReturnType<typeof judgeTap> extends infer J ? J : never)[] = [];
      const results: ("perfect" | "good" | "miss" | null)[] = targets.map(() => null);
      for (const t of targets) {
        const j = judgeTap(t.time, t.key, targets, wins, results as never, end);
        res.push(j);
        if (j.kind === "hit") results[j.index] = j.rating as never;
      }
      check(`${s.id} ${id} ${level}: tapping every note on time scores every note perfect`, results.every((r) => r === "perfect"));
      check(`${s.id} ${id} ${level}: a perfect run is 3 stars`, starsFor(accuracy(results as never, 0)) === 3);
      // a late tap just inside the window is good, just outside is not a hit
      const fresh = (): ("perfect" | "good" | "miss" | null)[] => targets.map(() => null);
      const i = Math.floor(targets.length / 2);
      const t = targets[i];
      const w = wins[i];
      const inside = judgeTap(t.time + w.good * 0.98, t.key, targets, wins, fresh() as never, end);
      check(`${s.id} ${id} ${level}: late but inside the window is a hit`, inside.kind === "hit" && inside.index === i && (inside.rating === "good" || w.good * 0.98 <= w.perfect));
      const outside = judgeTap(t.time + w.good + 0.002, t.key, targets, wins, fresh() as never, end);
      check(`${s.id} ${id} ${level}: outside the window is not this note`, !(outside.kind === "hit" && outside.index === i));
      // the wrong lane
      if (id === "boomwhackers") {
        const wrongKey = t.key === "m60" ? "m62" : "m60";
        const same = targets.filter((x) => Math.abs(x.time - t.time) <= w.good && x.key === wrongKey);
        if (!same.length) {
          const j = judgeTap(t.time, wrongKey, targets, wins, fresh() as never, end);
          check(`${s.id} ${level}: the wrong lane is a wrong note`, j.kind === "wrong");
        }
      }
      // before the music / after it: ignored; missed notes
      check(`${s.id} ${id} ${level}: taps long before the music are ignored`, judgeTap(-1, t.key, targets, wins, fresh() as never, end).kind === "ignore");
      check(`${s.id} ${id} ${level}: taps after the end are ignored`, judgeTap(end + 1, t.key, targets, wins, fresh() as never, end).kind === "ignore");
      const missed = missedBy(end + 1, targets, wins, fresh() as never);
      check(`${s.id} ${id} ${level}: no taps at all misses every note (accuracy 0, the lowest star)`, missed.length === targets.length && accuracy(targets.map(() => "miss"), 0) === 0 && starsFor(0) === 1);
    }
  }
}
// slips cost a little
check("wrong notes take a little off the accuracy", accuracy(["perfect", "perfect", "perfect", "perfect"], 2) < accuracy(["perfect", "perfect", "perfect", "perfect"], 0));

// --- Sound Garden melodies ---------------------------------------------------------------------------

{
  // a 2-bar 4/4 garden melody in C with a note across the bar line
  const g = songFromGarden({
    id: "test",
    name: "Test",
    meter: "4/4",
    keyTonic: 0,
    bpm: 96,
    notes: [
      { midi: 60, start: 0, dur: 2 },
      { midi: 64, start: 2, dur: 2 },
      { midi: 67, start: 4, dur: 6 },
      { midi: 72, start: 10, dur: 6 },
    ],
    totalEighths: 16,
  });
  check("a Sound Garden melody turns into a song whose bars add up", barProblems(groupBars(g.tokens), g.time).length === 0);
  check("…its notes come out as written", g.notes.map((n) => `${n.midi}@${n.start}/${n.dur}`).join(" ") === "60@0/1 64@1/1 67@2/3 72@5/3");
}
function groupBars(tokens: { bar: number }[]) {
  const bars: never[][] = [];
  for (const t of tokens) (bars[t.bar] ??= []).push(t as never);
  return bars;
}

// --- settings --------------------------------------------------------------------------------------

{
  const d = normalizeSettings(null);
  check("default settings: practice, easy, the first easy song, boomwhackers, melody shown, count-in on", d.mode === "practice" && d.level === "easy" && d.song === "bo-peep" && d.instrument === "boomwhackers" && d.show.melody && d.countIn);
  const j = normalizeSettings({ mode: "class", level: "medium" as Level, song: "nope", instrument: "kazoo" as never, bpm: 999, show: { melody: false, bass: false, chords: false, rhythm: false } });
  check("bad settings are cleaned up", j.mode === "class" && j.song === "baa-baa" && j.instrument === "boomwhackers" && j.bpm === 160 && j.show.melody);
  check("a saved Sound Garden song is kept", normalizeSettings({ song: "garden-1" }, ["garden-1"]).song === "garden-1");
}

// --- registry, credits, page ----------------------------------------------------------------------

{
  const g = GAMES.find((x) => x.id === "rainbow-stage");
  check("in the registry: Piano Hill spot 1, practice only (no generator), the stage landmark", !!g && g.skill === "piano" && g.spot === 1 && g.generator === null && g.art === "stage" && g.route === "/games/rainbow-stage");
  const credits = read("app/credits/page.tsx");
  check("Credits page lists Rainbow Stage's songs", credits.includes("@/lib/rainbowStage/credits") && credits.includes("Rainbow Stage") && credits.includes("STAGE_CREDITS"));
  check("every song credited with its book and eBook", STAGE_CREDITS.length === SONGS.length && STAGE_CREDITS.every((c) => /Baby's (Opera|Bouquet) \(18\d\d\).*eBook #\d+/.test(c.reference)));
  const page = read("app/games/rainbow-stage/page.tsx");
  const game = read("components/rainbowStage/RainbowStageGame.tsx");
  check("the game uses the shared exit, level chip and rotate message", game.includes("useGameExit") && game.includes("<LevelChip") && game.includes("RotateDevice"));
  check("the settings page links to the Credits", page.includes("/credits"));
  check("the time signatures used are known", SONGS.every((s) => (s.time as Time) in TIME_INFO));
}

// --- no Hebrew or Israeli content ------------------------------------------------------------------

{
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const f of readdirSync(join(__dirname, "..", dir))) {
      const p = `${dir}/${f}`;
      if (statSync(join(__dirname, "..", p)).isDirectory()) walk(p);
      else files.push(p);
    }
  };
  ["lib/rainbowStage", "components/rainbowStage", "app/games/rainbow-stage"].forEach(walk);
  for (const f of files) {
    const src = read(f);
    check(`${f}: no Hebrew letters`, !/[֐-׿]/.test(src));
    check(`${f}: nothing Israeli`, !/israel|hebrew|hava nagila|shalom|jerusalem|tel aviv/i.test(src));
  }
}

// --- online: the sources again ---------------------------------------------------------------------

async function online() {
  const parse = (xml: string): SrcTok[][] => {
    const part = /<part\b[^>]*>([\s\S]*?)<\/part>/.exec(xml)![1];
    let div = 1;
    const bars: SrcTok[][] = [];
    for (const mm of part.matchAll(/<measure\b[^>]*>([\s\S]*?)<\/measure>/g)) {
      const m = mm[1];
      const dv = /<divisions>(\d+)<\/divisions>/.exec(m);
      if (dv) div = Number(dv[1]);
      const out: SrcTok[] = [];
      for (const nn of m.matchAll(/<note\b[^>]*>([\s\S]*?)<\/note>/g)) {
        const n = nn[1];
        if ((/<voice>(\d+)<\/voice>/.exec(n)?.[1] ?? "1") !== "1" || (/<staff>(\d+)<\/staff>/.exec(n)?.[1] ?? "1") !== "1" || /<grace\b/.test(n)) continue;
        const step = /<step>([A-G])<\/step>/.exec(n)?.[1];
        const midi = step ? 12 * (Number(/<octave>(-?\d+)<\/octave>/.exec(n)![1]) + 1) + SRC_STEP[step] + Math.round(Number(/<alter>(-?[\d.]+)<\/alter>/.exec(n)?.[1] ?? 0)) : null;
        if (/<chord\s*\/>/.test(n)) {
          const last = out[out.length - 1];
          if (last && last.midi !== null && midi !== null && midi > last.midi) last.midi = midi;
          continue;
        }
        const dur = Number(/<duration>(\d+)<\/duration>/.exec(n)?.[1] ?? 0) / div;
        out.push({ midi: /<rest\b/.test(n) ? null : midi, dur, tie: /<tie type="start"/.test(n) });
      }
      bars.push(out);
    }
    return bars;
  };
  for (const src of SOURCES) {
    try {
      const meta = (await (await fetch(`https://archive.org/metadata/${src.archive}`)).json()) as { files: { name: string }[] };
      const f = meta.files.find((x) => x.name === src.file || x.name.endsWith("/" + src.file));
      if (!f) throw new Error(`no ${src.file} in ${src.archive}`);
      const xml = await (await fetch(`https://archive.org/download/${src.archive}/${f.name.split("/").map(encodeURIComponent).join("/")}`)).text();
      const all = parse(xml).filter((_, i) => !src.skippedBars.includes(i + 1));
      const mine = parseSourceBars(src.notes);
      const same = all.length === mine.length && all.every((b, i) => b.length === mine[i].length && b.every((x, j) => x.midi === mine[i][j].midi && near(x.dur, mine[i][j].dur) && x.tie === mine[i][j].tie));
      check(`${src.id}: matches ${src.archive}/${src.file} on archive.org`, same);
    } catch (e) {
      check(`${src.id}: download ${src.archive}/${src.file}`, false, String(e));
    }
  }
}

(async () => {
  if (process.argv.includes("--online")) await online();
  if (failures) {
    console.error(`\n${checks} checks, ${failures} failed`);
    process.exit(1);
  }
  console.log(`✓ Rainbow Stage: ${SONGS.length} public-domain songs match their sources note for note and add up; every song fits all ${INSTRUMENT_KEYS.length} instruments; chords and bass fit the melody; timing exact at ${TEMPOS.length} tempos with count-in, tempo change and loops; practice windows and scoring right${process.argv.includes("--online") ? "; sources re-checked online" : ""}. ${checks} checks.`);
})();

export type { Note };
