// Checks Rainbow Stage's songs, parts, timing and scoring
// (lib/rainbowStage):
//
//   npm run check:rainbow-stage            (offline)
//   npm run check:rainbow-stage -- --online (also downloads every source
//                                            MusicXML from archive.org again)
//
//   * every song's bars add up to its time signature (pick-up + last bar);
//   * the six Ritmo originals match their written-out tunes (solfège, q h
//     h. w e r) note for note, keep to the recorder's Easy notes (Sol La Si
//     Do' Re'), have written G / C / D chords and play on Easy for every
//     instrument;
//   * every other melody matches its public-domain source (lib/rainbowStage/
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
  FINGERINGS,
  RECORDER_CHART,
  RECORDER_NOTES,
  fitMove,
  recorderHoles,
  songById,
  songsFor,
  songsForInstrument,
  type Fingering,
  type Hole,
  type Level,
  type Note,
  type PartEvent,
  type Time,
  chordStrums,
} from "../lib/rainbowStage/music";
import { VOICE, stageSets } from "../components/rainbowStage/sound";
import { SAMPLE_SETS } from "../lib/sampleSets";
import { STAGE_SOUNDS } from "../lib/rainbowStage/credits";
import { existsSync as fileThere } from "node:fs";
import { WINDOWS } from "../lib/rhythmJump";
import { GAMES } from "../lib/gameRegistry";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Recorder } from "../components/rainbowStage/StageArt";

// the components are compiled for Next (JSX left to it): tsx needs React global
(globalThis as unknown as { React: typeof React }).React = React;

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

check("23 songs: 18 easy, 5 medium", SONGS.length === 23 && SONGS.filter((s) => s.level === "easy").length === 18 && SONGS.filter((s) => s.level === "medium").length === 5);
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
  if (d.origin === "ritmo") {
    check(`${d.id}: a Ritmo original has no public-domain source`, !src && d.transpose === 0);
    continue;
  }
  check(`${d.id}: has a source`, !!src);
  if (!src) continue;
  check(`${d.id}: same time signature as the source`, src.time === d.time, `${src.time} vs ${d.time}`);
  // the source's bars, with any bar it splits in two (a line break) joined
  const a = parseSourceBars(src.notes);
  for (const [x, y] of [...(src.joinedBars ?? [])].reverse()) a.splice(x - 1, 2, [...a[x - 1], ...a[y - 1]]);
  check(`${d.id}: joined bars are neighbours`, (src.joinedBars ?? []).every(([x, y]) => y === x + 1));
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
  const BOOKS: Record<number, { book: string; author: string; year?: number }> = {
    25418: { book: "The Baby's Opera", author: "Walter Crane", year: 1877 },
    25432: { book: "The Baby's Bouquet", author: "Walter Crane", year: 1878 },
    48878: { book: "Chansons de France pour les petits Français", author: "J.-B. Weckerlin" },
    24912: { book: "Finger Plays for Nursery and Kindergarten", author: "Emilie Poulsson", year: 1893 },
  };
  const bk = BOOKS[src.ebook];
  check(`${d.id}: source is a known public-domain book on Project Gutenberg`, !!bk && bk.book === src.book && bk.author === src.author && bk.year === src.year);
  check(`${d.id}: a composed tune names its composer`, src.origin === "traditional" || !!src.composer);
  // the moved song uses only white notes (it plays on Boomwhackers as written)
  const song = ALL_SONGS.find((s) => s.id === d.id)!;
  const ps = song.notes.map((n) => n.midi);
  const range = Math.max(...ps) - Math.min(...ps);
  if (d.level === "easy") check(`${d.id}: easy songs use at most 6 different notes`, new Set(ps).size <= 6, `${new Set(ps).size} notes`);
  check(`${d.id}: range fits an octave and a bit`, range <= 14, `range ${range}`);
  check(`${d.id}: ends on a note of its home chord`, [0, 4, 7].includes(((ps[ps.length - 1] - song.tonic) % 12 + 12) % 12));
}

// --- Ritmo originals: as written out, Easy recorder notes, G / C / D chords -----------------------

// The tunes as given (fixed Do: Sol = G4, La = A4, Si = B4, Do' = C5,
// Re' = D5; q quarter, h half, h. dotted half, w whole, e eighth, r rest).
const ORIGINALS: { id: string; title: string; time: string; tune: string }[] = [
  { id: "morning-bell", title: "Morning Bell", time: "4/4", tune: "Sol q La q Si h | Si q La q Sol h | La q Si q Do' q Si q | La w | Sol q La q Si h | Re' q Do' q Si h | Si q La q La q Si q | Sol w" },
  { id: "little-waltz", title: "Little Waltz", time: "3/4", tune: "Si h La q | Sol h. | La h Si q | Do' h. | Re' h Do' q | Si q La q Si q | La h La q | Sol h." },
  { id: "marching-ants", title: "Marching Ants", time: "4/4", tune: "Sol q Sol q Si q Si q | La e La e La q Re' h | Do' q Si q La q Si q | Sol h r h | Si q Si q Do' q Do' q | Re' e Re' e Re' q Si h | La q Do' q Si q La q | Sol w" },
  { id: "echo-hill", title: "Echo Hill", time: "4/4", tune: "Re' q Si q Re' q Si q | Do' q La q Do' h | Si q Sol q Si q Sol q | La w | Re' q Si q Re' q Si q | Do' q La q Do' h | Si q La q Si q La q | Sol w" },
  { id: "sleepy-moon", title: "Sleepy Moon", time: "3/4", tune: "Si h. | La h. | Sol h La q | Si h. | Do' h Si q | La h Si q | La h. | Sol h." },
  { id: "dancing-feet", title: "Dancing Feet", time: "2/4", tune: "Sol e La e Si q | Si e La e Sol q | Si e Do' e Re' q | Re' e Do' e Si q | La e Si e La e Sol e | La q Si q | La e Si e La q | Sol h" },
];
const SOLFA: Record<string, number> = { Sol: 67, La: 69, Si: 71, "Do'": 72, "Re'": 74 };
const LEN: Record<string, number> = { e: 0.5, q: 1, h: 2, "h.": 3, w: 4 };
const BAR_Q: Record<string, number> = { "2/4": 2, "3/4": 3, "4/4": 4 };

check("six Ritmo originals, all Easy", SONGS.filter((d) => d.origin === "ritmo").map((d) => d.id).join() === ORIGINALS.map((o) => o.id).join() && SONGS.filter((d) => d.origin === "ritmo").every((d) => d.level === "easy"));
for (const o of ORIGINALS) {
  const d = SONGS.find((x) => x.id === o.id);
  check(`${o.id}: in the song list as "${o.title}", ${o.time}, home note Sol`, !!d && d.title === o.title && d.time === o.time && d.tonic === "G" && d.origin === "ritmo");
  if (!d) continue;
  // the written-out tune, bar by bar: each bar adds up
  const want = o.tune.split("|").map((bar) => {
    const t = bar.trim().split(/\s+/);
    const notes: { midi: number | null; dur: number }[] = [];
    for (let i = 0; i < t.length; i += 2) {
      if (t[i] !== "r" && !(t[i] in SOLFA)) throw new Error(`${o.id}: unknown note ${t[i]}`);
      if (!(t[i + 1] in LEN)) throw new Error(`${o.id}: unknown length ${t[i + 1]}`);
      notes.push({ midi: t[i] === "r" ? null : SOLFA[t[i]], dur: LEN[t[i + 1]] });
    }
    return notes;
  });
  const sums = want.map((b) => b.reduce((a, x) => a + x.dur, 0));
  check(`${o.id}: every written bar adds up to ${o.time}`, sums.every((x) => near(x, BAR_Q[o.time])), sums.join(","));
  const got = parseMelody(d.melody);
  let diff = got.length === want.length ? "" : `${got.length} bars, written ${want.length}`;
  for (let i = 0; i < want.length && !diff; i++) {
    if (got[i].length !== want[i].length) diff = `bar ${i + 1}: ${got[i].length} notes, written ${want[i].length}`;
    for (let j = 0; j < want[i].length && !diff; j++)
      if (got[i][j].midi !== want[i][j].midi || !near(got[i][j].dur, want[i][j].dur) || got[i][j].tie) diff = `bar ${i + 1} note ${j + 1}`;
  }
  check(`${o.id}: melody is the written tune, note for note`, !diff, diff);
  const song = ALL_SONGS.find((s) => s.id === o.id)!;
  check(`${o.id}: no pick-up, 8 bars`, song.pickup === 0 && got.length === 8);
  const used = [...new Set(song.notes.map((n) => n.midi))];
  check(`${o.id}: only the recorder's Easy notes (Sol La Si Do' Re')`, used.every((m) => RECORDER_NOTES.easy.includes(m)), used.join(","));
  // played as written on the recorder (no move)
  const rec = arrange(song, INSTRUMENTS.recorder, "easy");
  check(`${o.id}: recorder Easy plays it as written (Sol to Re', no move)`, !!rec && rec.move === 0);
  // shows on Easy for every instrument
  for (const id of INSTRUMENT_KEYS) check(`${o.id}: offered on Easy for ${id}`, songsForInstrument("easy", INSTRUMENTS[id]).includes(song));
  // written chords: G, C, D only, a whole bar or half a bar each, fitting the melody, home at the end
  check(`${o.id}: has written chords`, !!d.chords && !!song.chordPlan);
  const plan = song.chordPlan ?? [];
  check(`${o.id}: chords are G, C and D only`, plan.length > 0 && plan.every((c) => ["G", "C", "D"].includes(c.name)), plan.map((c) => c.name).join(" "));
  check(`${o.id}: one chord per bar or two (8 bars)`, (d.chords ?? "").split("|").length === 8 && (d.chords ?? "").split("|").every((b) => [1, 2].includes(b.trim().split(/\s+/).length)));
  check(`${o.id}: the chords are the parts' chords`, chordsFor(song).map((c) => `${c.name}@${c.start}`).join() === plan.map((c) => `${c.name}@${c.start}`).join());
  check(`${o.id}: D chord is D F♯ A, G is G B D, C is C E G`, plan.every((c) => c.tones.join() === { G: "7,11,2", C: "0,4,7", D: "2,6,9" }[c.name]));
  // moved for the Boomwhackers (into C), the chords move with it
  const bw = arrange(song, INSTRUMENTS.boomwhackers, "easy")!;
  check(`${o.id}: on Boomwhackers moved into Do, chords C / F / G`, bw.move === -7 && bw.chords.every((c) => ["C", "F", "G"].includes(c.name)), bw.chords.map((c) => c.name).join(" "));
}

// --- instruments: fit after the move, parts in range -----------------------------------------------

for (const s of ALL_SONGS) {
  for (const id of INSTRUMENT_KEYS) {
    const inst = INSTRUMENTS[id];
    for (const level of LEVEL_KEYS) {
      const arr = arrange(s, inst, level);
      // the recorder only offers the songs that fit its notes at the level (checked below)
      if (id === "recorder" && !songsForInstrument(level, inst).includes(s)) continue;
      check(`${s.id} fits ${id}`, !!arr);
      if (!arr) continue;
      if (inst.view !== "rhythm") {
        const out = arr.song.notes.filter((n) => !inst.allowed(n.midi, level));
        check(`${s.id} on ${id}: every melody note is playable`, out.length === 0, out.map((n) => n.midi).join(","));
        check(`${s.id} on ${id}: moved notes are the song's notes moved`, arr.song.notes.every((n, i) => n.midi === s.notes[i].midi + arr.move && near(n.start, s.notes[i].start) && near(n.dur, s.notes[i].dur)));
      }
      const chords = arr.events.filter((e) => e.part === "chords");
      check(`${s.id} on ${id}: chord notes from Do to Si`, chords.every((e) => e.midi! >= 60 && e.midi! <= 71));
      // Boomwhackers and handbells: a diatonic set, so white keys only
      if (id === "boomwhackers" || id === "handbells") check(`${s.id} on ${id}: chord notes on the white-key lanes`, chords.every((e) => [0, 2, 4, 5, 7, 9, 11].includes(e.midi! % 12)));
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
  // (a pick-up of a whole beat takes that click's place: the first note comes one beat after the last click)
  const firstNote = Math.min(...s.notes.map((n) => n.start));
  const comesIn = line - firstNote >= beatQ - 1e-6 ? firstNote : line;
  check(`${s.id}: count-in ends a beat before the music comes in`, near(clicks[clicks.length - 1].at + beatQ, comesIn) && clicks[0].accent && clicks.every((c, i) => c.count === i + 1));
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

// --- the recorder: notes per level, fingering charts ---------------------------------------------

// A standard soprano recorder fingering chart, written out here separately
// from the game's (lib/rainbowStage/music.ts, RECORDER_CHART), as Yamaha's
// charts print it (yamaha.com musical instrument guide: "Soprano recorder
// (Baroque) fingering chart" and "Soprano recorder (German) fingering
// chart"): the holes covered, 0 = the thumb, 1–7 from the top; "½" =
// half-covered (the thumb pinched for the high notes, the double holes 6
// and 7 for the low sharps). Standard fingerings only, no alternates.
const STANDARD_BAROQUE: Record<number, string> = {
  60: "0 1 2 3 4 5 6 7", // C
  61: "0 1 2 3 4 5 6 ½7", // C♯
  62: "0 1 2 3 4 5 6", // D
  63: "0 1 2 3 4 5 ½6", // D♯
  64: "0 1 2 3 4 5", // E
  65: "0 1 2 3 4 6 7", // F (forked)
  66: "0 1 2 3 5 6", // F♯
  67: "0 1 2 3", // G
  68: "0 1 2 4 5 ½6", // G♯
  69: "0 1 2", // A
  70: "0 1 3 4", // B♭
  71: "0 1", // B
  72: "0 2", // C'
  73: "1 2", // C♯'
  74: "2", // D'
  75: "2 3 4 5 6", // D♯'
  76: "½0 1 2 3 4 5", // E'
  77: "½0 1 2 3 4 6", // F'
  78: "½0 1 2 3 5", // F♯'
  79: "½0 1 2 3", // G'
};
const STANDARD_GERMAN: Record<number, string> = {
  ...STANDARD_BAROQUE,
  65: "0 1 2 3 4", // F (simple)
  66: "0 1 2 3 5 6 7", // F♯
  77: "½0 1 2 3 4", // F'
  78: "½0 1 2 3 5 7", // F♯'
};
const STANDARD: Record<Fingering, Record<number, string>> = { baroque: STANDARD_BAROQUE, german: STANDARD_GERMAN };
// "0 1 ½7" → the game's hole states (thumb first)
function standardHoles(chart: string): Hole[] {
  const out: Hole[] = Array(8).fill("o");
  for (const t of chart.split(" ").filter(Boolean)) out[Number(t.replace("½", ""))] = t.startsWith("½") ? "h" : "x";
  return out;
}
const NAME = (m: number) => ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "B♭", "B"][m % 12] + (m >= 72 ? "'" : "");

for (const sys of Object.keys(FINGERINGS) as Fingering[]) {
  const chart = RECORDER_CHART[sys];
  check(`${sys}: the chart has every note from low C to high G (C4–G5 written)`, Object.keys(chart).map(Number).sort((a, b) => a - b).join() === Array.from({ length: 20 }, (_, i) => 60 + i).join());
  for (let m = 60; m <= 79; m++) {
    const want = standardHoles(STANDARD[sys][m]);
    const got = recorderHoles(m, sys);
    check(`${sys} ${NAME(m)}: matches the standard soprano chart (${STANDARD[sys][m]})`, got.join("") === want.join(""), `game ${got.join("")}, chart ${want.join("")}`);
    // what is drawn: the picture's holes read back
    const svg = renderToStaticMarkup(React.createElement("svg", null, React.createElement(Recorder, { x: 100, y: 0, h: 400, midi: m, system: sys })));
    const drawn = [...svg.matchAll(/data-hole="(\d)" data-state="([xoh])"/g)].sort((a, b) => Number(a[1]) - Number(b[1])).map((x) => x[2]);
    check(`${sys} ${NAME(m)}: the recorder picture shows that fingering`, drawn.join("") === want.join("") && svg.includes(`data-system="${sys}"`), drawn.join(""));
  }
}
{
  const diff = Array.from({ length: 20 }, (_, i) => 60 + i).filter((m) => RECORDER_CHART.baroque[m] !== RECORDER_CHART.german[m]);
  check("Baroque and German differ only on Fa and Fa♯ (low and high)", diff.join() === "65,66,77,78", diff.join());
  check("Baroque Fa is forked (5 open, 6 and 7 covered); German Fa is simple (5, 6, 7 open)", RECORDER_CHART.baroque[65] === "xxxxxoxx" && RECORDER_CHART.german[65] === "xxxxxooo");
  check("the high notes from Mi' up use the thumb half-hole, the lower ones never", [76, 77, 78, 79].every((m) => recorderHoles(m, "baroque")[0] === "h" && recorderHoles(m, "german")[0] === "h") && Array.from({ length: 16 }, (_, i) => 60 + i).every((m) => recorderHoles(m, "baroque")[0] !== "h"));
  check("Re' and Do♯' leave the thumb open", recorderHoles(74, "baroque")[0] === "o" && recorderHoles(73, "baroque")[0] === "o");
}

// Notes per level: Easy = Si La Sol + high Do' Re' (B A G C D), as first recorder books.
check("recorder Easy is only Si, La, Sol, Do', Re'", RECORDER_NOTES.easy.join() === "67,69,71,72,74");
check("recorder Medium adds low Re, Mi, Fa, Fa♯ and Do, nothing else", RECORDER_NOTES.medium.join() === "60,62,64,65,66,67,69,71,72,74");
check("recorder Hard adds Si♭ and high Mi' (thumb half-hole)", RECORDER_NOTES.hard.join() === "60,62,64,65,66,67,69,70,71,72,74,76");
check("every recorder note has a fingering in both systems", RECORDER_NOTES.hard.every((m) => RECORDER_CHART.baroque[m] && RECORDER_CHART.german[m]));
for (const level of LEVEL_KEYS) {
  const inst = INSTRUMENTS.recorder;
  const offered = songsForInstrument(level, inst);
  check(`recorder ${level}: at least 3 songs to play`, offered.length >= 3, offered.map((x) => x.id).join(","));
  for (const s of offered) {
    const arr = arrange(s, inst, level)!;
    const used = [...new Set(arr.song.notes.map((n) => n.midi))];
    check(`recorder ${level} ${s.id}: only the level's notes (${used.map(NAME).join(" ")})`, used.every((m) => RECORDER_NOTES[level].includes(m)));
    if (level === "easy") check(`recorder easy ${s.id}: no Fa♯ or low notes`, used.every((m) => m >= 67 && m !== 66));
  }
  // a song that doesn't fit the level's notes isn't offered
  for (const s of songsFor(level)) {
    const ok = fitMove(s.notes, inst, level) !== null;
    check(`recorder ${level}: ${s.id} offered exactly when it fits`, ok === offered.includes(s));
  }
}
check("recorder Easy offers Bo-Peep, Le bon roi Dagobert, All for Baby and the six Ritmo originals", songsForInstrument("easy", INSTRUMENTS.recorder).map((x) => x.id).sort().join() === "all-for-baby,bo-peep,dagobert,dancing-feet,echo-hill,little-waltz,marching-ants,morning-bell,sleepy-moon");
{
  const n = normalizeSettings({ instrument: "recorder", level: "easy", song: "pussy-cat" });
  check("choosing the recorder on Easy picks a song that fits it", fitMove(songById(n.song)!.notes, INSTRUMENTS.recorder, "easy") !== null);
  check("fingering: Baroque by default, German kept", normalizeSettings({}).fingering === "baroque" && normalizeSettings({ fingering: "german" }).fingering === "german" && normalizeSettings({ fingering: "x" as never }).fingering === "baroque");
}

// --- registry, credits, page ----------------------------------------------------------------------

{
  const g = GAMES.find((x) => x.id === "rainbow-stage");
  check("in the registry: Piano Hill spot 1, practice only (no generator), the stage landmark", !!g && g.skill === "piano" && g.spot === 1 && g.generator === null && g.art === "stage" && g.route === "/games/rainbow-stage");
  const credits = read("app/credits/page.tsx");
  check("Credits page lists Rainbow Stage's songs", credits.includes("@/lib/rainbowStage/credits") && credits.includes("Rainbow Stage") && credits.includes("STAGE_CREDITS"));
  check("every song credited: its book and eBook, or Ritmo original", STAGE_CREDITS.length === SONGS.length && STAGE_CREDITS.every((c) => (c.origin === "original" ? c.source === "Ritmo original (composed for Ritmo)" : /eBook #\d+/.test(c.reference) && SOURCES.some((x) => c.reference.includes(x.book)))));
  check("the six Ritmo originals credited \"Ritmo original (composed for Ritmo)\"", ORIGINALS.every((o) => STAGE_CREDITS.some((c) => c.title === o.title && c.origin === "original" && c.source === "Ritmo original (composed for Ritmo)")) && STAGE_CREDITS.filter((c) => c.origin === "original").length === 6);
  check("the Credits page shows a Ritmo original's credit as written", credits.includes("/^Ritmo original/.test(t.source) ? t.source"));
  check("All for Baby credited to its composer", STAGE_CREDITS.some((c) => c.title === "All for Baby" && c.source === "Music by Cornelia C. Roeske" && c.origin === "public-domain"));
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

// --- the recorded instruments -------------------------------------------------------------------
// How far above the written note each instrument sounds (standard
// orchestration facts, written out here): soprano recorder and xylophone an
// octave, glockenspiel two octaves; handbells as written here; the
// Boomwhackers' stand-in (a marimba) as written.
{
  const SOUNDS_AT: Record<string, number> = { recorder: 12, xylophone: 12, glockenspiel: 24, handbells: 0, boomwhackers: 0 };
  for (const id of INSTRUMENT_KEYS) {
    const v = VOICE[id];
    if (id === "piano" || id === "body") {
      check(`${id}: plays the recorded piano`, v.set === null);
      continue;
    }
    check(`${id}: sounds ${SOUNDS_AT[id]} semitones above written`, v.shift === SOUNDS_AT[id], String(v.shift));
    check(`${id}: Boomwhackers stand-in is the marimba`, id !== "boomwhackers" || v.set === "marimba");
    const set = SAMPLE_SETS[v.set!];
    const files = set.kind === "tuned" ? set.notes : [];
    check(`${id}: its recordings are there`, files.length > 0 && files.every((n) => fileThere(`public/sounds/instruments/v1/${n.file}`)));
    for (const lv of LEVEL_KEYS) {
      for (const d of songsForInstrument(lv, INSTRUMENTS[id])) {
        const a = arrange(d, INSTRUMENTS[id], lv);
        if (!a) continue;
        for (const e of a.events) {
          if (e.midi === null) continue;
          const sounding = e.part === "melody" ? e.midi + v.shift : e.part === "bass" ? e.midi - 12 : e.midi;
          const pool = e.part === "melody" ? files : (() => { const t = SAMPLE_SETS[e.part === "bass" ? "bass" : "guitar"]; return t.kind === "tuned" ? t.notes : []; })();
          const near = Math.min(...pool.map((n) => Math.abs(n.midi - sounding)));
          if (near > 4) check(`${d.id} on ${id} (${lv}): ${e.part} ${sounding} is ${near} semitones from its nearest recording`, false);
        }
      }
    }
    check(`${id}: a play-through loads its sets`, stageSets(id).includes(v.set!) && ["bass", "guitar", "body"].every((x) => stageSets(id).includes(x as never)));
  }
  for (const h of ["drum", "stomp", "clap1", "clap2", "snap1", "snap2"]) {
    const b = SAMPLE_SETS.body;
    check(`body percussion: ${h} recorded`, b.kind === "perc" && !!(b.hits as Record<string, string>)[h] && fileThere(`public/sounds/instruments/v1/${(b.hits as Record<string, string>)[h]}`));
  }
  check("the Credits page names the recorded instruments", STAGE_SOUNDS.length >= 6 && STAGE_SOUNDS.every((x) => x.credit.length > 10));
}

// --- the chord pattern ----------------------------------------------------------------------
// The bass takes beat 1; the guitar answers on the other beats (or the
// off-beat eighths in 6/8 and 3/8); never outside the chord; and a chord
// always sounds at least once.
for (const song of ALL_SONGS) {
  const d = song;
  const { barQ, beatQ } = TIME_INFO[song.time];
  for (const c of chordsFor(song)) {
    const st = chordStrums(song, c.start, c.dur);
    if (!st.length) check(`${d.id}: chord at ${c.start} never sounds`, false);
    for (const x of st) {
      const abs = c.start + x.at;
      if (x.at < -1e-9 || x.at + x.len > c.dur + 1e-9) check(`${d.id}: strum outside its chord (${c.start}+${x.at})`, false);
      const inBar = (((abs - song.pickup) % barQ) + barQ) % barQ;
      if (st.length > 1 && Math.abs(inBar) < 1e-6) check(`${d.id}: a pattern strum on beat 1 (the bass's beat), ${song.time}`, false);
      const onGrid = Math.abs(inBar / (beatQ / (song.time.endsWith("/8") ? 3 : 2)) - Math.round(inBar / (beatQ / (song.time.endsWith("/8") ? 3 : 2)))) < 1e-6;
      if (!onGrid) check(`${d.id}: strum off the eighth grid at ${abs}`, false);
    }
  }
}
check("chord patterns checked for every song", ALL_SONGS.length > 0);


(async () => {
  if (process.argv.includes("--online")) await online();
  if (failures) {
    console.error(`\n${checks} checks, ${failures} failed`);
    process.exit(1);
  }
  console.log(`✓ Rainbow Stage: ${SONGS.filter((d) => d.origin !== "ritmo").length} public-domain songs match their sources note for note, the ${ORIGINALS.length} Ritmo originals match their written tunes (Easy recorder notes, G / C / D chords), every bar adds up; every song fits all ${INSTRUMENT_KEYS.length} instruments (the recorder: the songs offered at each level); chords and bass fit the melody; timing exact at ${TEMPOS.length} tempos with count-in, tempo change and loops; practice windows and scoring right; recorder notes per level and both fingering charts match the standard soprano chart${process.argv.includes("--online") ? "; sources re-checked online" : ""}. ${checks} checks.`);
})();

export type { Note };
