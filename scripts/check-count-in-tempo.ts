// Automated check: the count-in always follows the music (lib/countIn.ts).
//
//   npm run check:count-in-tempo
//
// For every rhythm / song / pattern / bake of every game with a count-in
// (Rhythm Voyage, Rainbow Stage, Rhythm Jump, Beat Bakery), at slow,
// normal and fast tempos and after the tempo slider (or + / −) changes it,
// it runs the game's real scheduling code with a recording sound bus and
// checks what would sound:
//   * the count-in has the metre's count: 4 in 4/4, 3 in 3/4, 2 in 2/4, 2
//     dotted-quarter beats in 6/8; 9/8, 10/8 and 12/8 their bar's main
//     beats (2+2+2+3, 3+2+2+3, 3+3+3+3), Teental a short "ready" count of 4;
//   * the click spacing equals the music's beat length at that tempo (the
//     game's own beat clicks while the music plays), never a fixed speed;
//   * only the first click is accented;
//   * the music starts exactly one beat after the last click (a pick-up of a
//     whole beat takes a click's place; a shorter one comes in during the
//     last beat, and the bar line is one beat after it);
//   * the beat lights show the click that has sounded last, from the same
//     clock as the clicks.
// Rhythm Circus and Sound Garden have no count-in (Circus's Find Beat 1
// plays two demo bars instead); any count-in added to a game must use
// lib/countIn.ts. Exits with code 1 and lists failures if anything is wrong.

import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { countInClicks, countNumberAt, evenCountIn } from "../lib/countIn";
import { RHYTHMS, barBeats, beatStarts, clampTempo as voyageClamp, countInFor, stepSeconds, tempoRange, type Rhythm } from "../lib/rhythmVoyage/rhythms";
import { layOut, playAlongPlan, scheduleSeg, type Kind, type TakeClock } from "../components/rhythmVoyage/take";
import type { VoyageBus } from "../components/rhythmVoyage/audio";
import { countingIn, pump, songItems, type Transport } from "../components/rainbowStage/transport";
import type { StageBus } from "../components/rainbowStage/sound";
import { ALL_SONGS, INSTRUMENTS, LEVEL_TEMPO, TEMPO, TIME_INFO, arrange, clampTempo as stageClamp, newScheduler, playStart, posAt, quarterSeconds, startTempo, type Song } from "../lib/rainbowStage/music";
import { LEVELS as JUMP_LEVELS, bpmFor as jumpBpm, layoutPattern, makeRound, padsFor, patternClock, type RhythmLevel, type Tempo } from "../lib/rhythmJump";
import { METERS, TEMPO_BPM, countIn as bakeCountIn, countInSeconds as bakeLead, playbackEvents, secondsPerTick, type Meter } from "../lib/beatBakery/music";

const ROOT = path.resolve(__dirname, "..");
const read = (p: string) => readFileSync(path.join(ROOT, p), "utf8");
let failures = 0;
let checks = 0;
const check = (name: string, ok: boolean, detail = "") => {
  checks++;
  if (!ok) {
    failures++;
    if (failures <= 60) console.error(`✗ ${name}${detail ? ` (${detail})` : ""}`);
  }
};
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;
const gaps = (xs: number[]) => xs.slice(1).map((x, i) => x - xs[i]);
const fmt = (xs: number[]) => xs.map((x) => x.toFixed(3)).join(" ");
const tally = new Map<string, number>();
const count = (game: string) => tally.set(game, (tally.get(game) ?? 0) + 1);

// --- the shared helper ---------------------------------------------------------------------------
{
  const k = countInClicks([2, 2, 2, 3]);
  check("helper: uneven beats click on each main beat, the music at 0", k.map((x) => x.at).join() === "-9,-7,-5,-3" && k[3].at + k[3].len === 0);
  check("helper: only beat 1 accented, numbered 1…n", k.map((x) => (x.accent ? 1 : 0)).join("") === "1000" && k.map((x) => x.count).join("") === "1234");
  const t = countInClicks(Array(16).fill(1));
  check("helper: a 16-beat cycle counts a short ready count of 4", t.length === 4 && t[0].at === -4);
  const e = evenCountIn(3, 0.5);
  check("helper: even beats", fmt(e.map((x) => x.at)) === fmt([-1.5, -1, -0.5]));
  check("helper: the light follows the last click", [-1.6, -1.5, -1.2, -0.9, -0.3, 0, 0.2].map((x) => countNumberAt(e, x)).join("") === "0112300");
}

// What the metre should count, in beats of the tempo (60 / BPM seconds each).
const VOYAGE_COUNT: Record<string, number[]> = {
  "4/4": [1, 1, 1, 1],
  "2/4": [1, 1],
  "9/8": [1, 1, 1, 1.5], // 2+2+2+3 eighths, a quarter to the beat
  "10/8": [3, 2, 2, 3], // 3+2+2+3 eighths, an eighth to the beat
  "12/8": [1, 1, 1, 1], // four dotted-quarter beats
  "16/4": [1, 1, 1, 1], // Teental: a ready count of 4 matras
};

// --- Rhythm Voyage ---------------------------------------------------------------------------------
type Sound = { at: number; kind: "click" | "stroke" | "backing"; accent?: boolean; loud?: number };
function voyageRun(r: Rhythm, bpm: number, kind: Kind, plan: TakeClock["segs"][number]["kind"][], judged: boolean) {
  const sounds: Sound[] = [];
  const bus = {
    click: (at: number, accent: boolean, loud = 1) => sounds.push({ at, kind: "click", accent, loud }),
    stroke: (_s: unknown, _l: unknown, at: number) => sounds.push({ at, kind: "stroke" }),
    backing: (notes: { step: number }[], from: number, step: number) => {
      for (const n of notes) sounds.push({ at: from + n.step * step, kind: "backing" });
    },
  } as unknown as VoyageBus;
  const t: TakeClock = { bus, r, bpm, segs: [], judged, loop: false, scheduledTo: 0, kind };
  const laid = layOut(r, bpm, plan, 10);
  t.segs = laid.segs;
  for (const s of t.segs) scheduleSeg(t, s, { backing: true, practice: false });
  return { segs: t.segs, sounds: sounds.sort((a, b) => a.at - b.at) };
}

const game = read("components/rhythmVoyage/RhythmVoyageGame.tsx");
const take = read("components/rhythmVoyage/take.ts");
check("Rhythm Voyage: the clicks come from the bar's main beats at the take's tempo", /for \(const k of countInFor\(t\.r, t\.bpm\)\) t\.bus\.click\(s\.to \+ k\.at, k\.accent, 1\.1\)/.test(take) && /countInSeconds\(r, bpm\)/.test(take));
check("Rhythm Voyage: the beat lights follow the same clicks on the audio clock", /const clicks = countInFor\(t\.r, t\.bpm\);\s*setView\(\{ phase: "count", pos: null, count: Math\.max\(1, countNumberAt\(clicks, now - seg\.to\)\), beats: clicks\.length/.test(game) && /<CountInLights beats=\{view\.beats \?\? countInBeats\(r\)\}/.test(game));
check("Rhythm Voyage: + / − restart a looping take at the new tempo (no stale clicks)", /begin\(t\.kind, \["play"\], \{ bpm: nb, loop: true, judged: t\.judged \}\)/.test(game));

for (const r of RHYTHMS) {
  const key = `${r.meter[0]}/${r.meter[1]}`;
  const want = VOYAGE_COUNT[key];
  check(`Rhythm Voyage ${r.id} (${key}): a count for its metre`, !!want);
  if (!want) continue;
  const { min, max } = tempoRange(r);
  // slow, normal, fast, the slider moved, + and − once
  const tempos: [string, number][] = [
    ["slow", min],
    ["normal", r.bpm],
    ["fast", max],
    ["slider", voyageClamp(r, Math.round((min + r.bpm) / 2) + 3)],
    ["+", voyageClamp(r, r.bpm + 4)],
    ["−", voyageClamp(r, r.bpm - 4)],
  ];
  for (const [label, bpm] of tempos)
    for (const kind of ["play", "name"] as Kind[]) {
      const at = `Rhythm Voyage ${r.id} ${label} ${bpm} BPM (${kind === "play" ? "Play Along" : "Name that Rhythm"})`;
      const { segs, sounds } = voyageRun(r, bpm, kind, kind === "play" ? playAlongPlan(2) : ["count", "play", "play"], kind === "play");
      const sp = stepSeconds(r, bpm);
      const music = segs.find((s) => s.kind !== "count")!.from;
      const clicks = sounds.filter((s) => s.kind === "click" && s.at < music - 1e-9);
      check(`${at}: ${want.length} clicks`, clicks.length === want.length, `${clicks.length}`);
      // the music's own beats: the counted-beat clicks while Play Along plays (or the bar's main beats)
      const beatLens = want.map((g) => (g * 60) / bpm);
      const played = sounds.filter((s) => s.kind === "click" && s.at >= music - 1e-9 && s.at < music + barBeats(r).reduce((a, b) => a + b, 0) * sp - 1e-9).map((s) => s.at);
      const musicBeats = kind === "play" ? gaps([...played, music + barBeats(r).reduce((a, b) => a + b, 0) * sp]) : barBeats(r).map((g) => g * sp);
      const expect = r.id === "teental" ? beatLens : musicBeats;
      const got = [...gaps(clicks.map((c) => c.at)), music - (clicks[clicks.length - 1]?.at ?? 0)];
      check(`${at}: click spacing = the music's beat length`, got.length === expect.length && got.every((g, i) => near(g, expect[i])), `${fmt(got)} vs ${fmt(expect)}`);
      check(`${at}: the count is ${want.join(" + ")} beats of ${(60 / bpm).toFixed(3)} s`, got.length === want.length && got.every((g, i) => near(g, beatLens[i])), fmt(got));
      check(`${at}: only beat 1 accented`, clicks.every((c, i) => c.accent === (i === 0)));
      const first = sounds.find((s) => s.kind !== "click" && s.at >= music - 1e-9);
      check(`${at}: the music's first note one beat after the last click`, !!first && near(first.at, music) && near(first.at - clicks[clicks.length - 1].at, beatLens[beatLens.length - 1]));
      // the lights: what the game shows at each moment of the count-in
      const k = countInFor(r, bpm);
      const lit = clicks.map((c, i) => countNumberAt(k, (c.at + (got[i] / 2)) - music));
      check(`${at}: the beat lights move with the clicks`, lit.join() === clicks.map((_, i) => i + 1).join() && k.every((x, i) => near(music + x.at, clicks[i].at)));
      count("Rhythm Voyage");
    }
}

// --- Rainbow Stage ---------------------------------------------------------------------------------
const STAGE_COUNT: Record<string, number> = { "4/4": 4, "3/4": 3, "2/4": 2, "6/8": 2, "3/8": 2 };
type Heard = { at: number; kind: "click" | "music"; accent?: boolean };
function stageRun(song: Song, arrSong: Song, items: Transport["items"], bpm: number, metronome: boolean, from: number, startAt: number, until: number) {
  const heard: Heard[] = [];
  const bus = {
    click: (at: number, accent: boolean) => heard.push({ at, kind: "click", accent }),
    note: (_p: unknown, _m: unknown, at: number) => heard.push({ at, kind: "music" }),
    strum: (_m: unknown, at: number) => heard.push({ at, kind: "music" }),
    hit: (_l: unknown, at: number) => heard.push({ at, kind: "music" }),
  } as unknown as StageBus;
  const qs = quarterSeconds(arrSong.time, bpm);
  const t: Transport = { sch: newScheduler(playStart(arrSong, from, true), startAt, qs, arrSong.length), bus, aOff: 0, items, timer: 0, from };
  for (let now = startAt; now < until && !t.sch.done; now += 0.03) pump(t, now + 0.2, arrSong, metronome);
  void song;
  return { heard: heard.sort((a, b) => a.at - b.at), t, qs };
}

const stage = read("components/rainbowStage/RainbowStageGame.tsx");
check("Rainbow Stage: a tempo change during the count-in counts in again at the new tempo", /if \(countingIn\(t, posAt\(t\.sch\.segments, performance\.now\(\) \/ 1000\)\)\) startFrom\(t\.from, true\);\s*else setSchedulerTempo\(t\.sch, qs\);/.test(stage));
check("Rainbow Stage: the tempo slider and + / − both change that tempo", /onBpm=\{\(v\) => \{\s*setBpm\(v\)/.test(stage) && /const changeTempo = \(d: number\) => \{\s*const v = clampTempo\(bpm \+ d\);\s*setBpm\(v\)/.test(stage) && /const qs = quarterSeconds\(song\.time, bpm\);/.test(stage));
check("Rainbow Stage: the lights show as many counts as there are clicks", /<CountInLights beats=\{Math\.max\(count, tp\.current\?\.items\.filter\(\(x\) => x\.click\?\.count\)\.length \?\? 0\)\}/.test(stage));

for (const song of ALL_SONGS) {
  const arr = arrange(song, INSTRUMENTS.piano, "medium");
  if (!arr) {
    check(`Rainbow Stage ${song.id}: arranges for the piano`, false);
    continue;
  }
  const s = arr.song;
  const { beatQ } = TIME_INFO[s.time];
  const firstNote = Math.min(...s.notes.map((n) => n.start));
  const pickup = s.pickup - firstNote; // quarters before the first bar line
  const wholeBeatPickup = pickup >= beatQ - 1e-6;
  const want = STAGE_COUNT[s.time] - (wholeBeatPickup ? Math.round(pickup / beatQ) : 0);
  const tempos: [string, number][] = [
    ["slow (Easy)", startTempo(s, "easy")],
    ["normal", startTempo(s, "medium")],
    ["fast (Hard)", startTempo(s, "hard")],
    ["slider slowest", TEMPO.min],
    ["slider fastest", TEMPO.max],
    ["+", stageClamp(startTempo(s, "medium") + TEMPO.step)],
  ];
  void LEVEL_TEMPO;
  const items = songItems(arr, s, 0, true);
  for (const [label, bpm] of tempos) {
    const at = `Rainbow Stage ${song.id} (${s.time}) ${label} ${bpm} BPM`;
    const { heard, qs } = stageRun(song, s, items, bpm, false, 0, 10, 10 + (s.length + 8) * quarterSeconds(s.time, bpm));
    const beat = beatQ * qs;
    const music = heard.find((h) => h.kind === "music")!;
    const clicks = heard.filter((h) => h.kind === "click");
    check(`${at}: ${want} clicks`, clicks.length === want, `${clicks.length}`);
    // the music's beat: its metronome's clicks at this tempo
    const metro = stageRun(song, s, songItems(arr, s, 0, false), bpm, true, s.pickup, 10, 10 + 6 * beat).heard.filter((h) => h.kind === "click").map((h) => h.at);
    const musicBeat = gaps(metro)[0];
    check(`${at}: the music's beat is ${(60 / bpm).toFixed(3)} s`, near(musicBeat, 60 / bpm) && near(musicBeat, beat));
    const sp = gaps(clicks.map((c) => c.at));
    check(`${at}: click spacing = the music's beat length`, sp.every((g) => near(g, musicBeat)), `${fmt(sp)} vs ${musicBeat.toFixed(3)}`);
    check(`${at}: only beat 1 accented`, clicks.every((c, i) => c.accent === (i === 0)));
    const last = clicks[clicks.length - 1].at;
    if (pickup < 1e-6 || wholeBeatPickup) check(`${at}: the first note one beat after the last click`, near(music.at - last, musicBeat), `${(music.at - last).toFixed(3)}`);
    else {
      const line = 10 + (s.pickup - playStart(s, 0, true)) * qs;
      check(`${at}: the bar line one beat after the last click, the pick-up during that beat`, near(line - last, musicBeat) && music.at > last && music.at < line);
    }
    count("Rainbow Stage");
  }
  // the slider moved during the count-in: it counts in again at the new tempo
  {
    const a = startTempo(s, "medium");
    const b = stageClamp(a + 24);
    const t = { items, from: 0 };
    const firstRun = stageRun(song, s, items, a, false, 0, 10, 10 + 1.5 * beatQ * quarterSeconds(s.time, a));
    const mid = posAt(firstRun.t.sch.segments, 10 + 1.5 * beatQ * quarterSeconds(s.time, a));
    check(`Rainbow Stage ${song.id}: still counting in after a beat and a half`, countingIn(t, mid));
    const again = stageRun(song, s, items, b, false, 0, 20, 20 + (s.length + 8) * quarterSeconds(s.time, b));
    const clicks = again.heard.filter((h) => h.kind === "click");
    const music = again.heard.find((h) => h.kind === "music")!;
    const beat = 60 / b;
    check(`Rainbow Stage ${song.id}: after the slider (${a} → ${b} BPM) the count-in clicks at the new tempo`, clicks.length === want && gaps(clicks.map((c) => c.at)).every((g) => near(g, beat)));
    if (pickup < 1e-6 || wholeBeatPickup) check(`Rainbow Stage ${song.id}: after the slider the music comes in one new beat after the last click`, near(music.at - clicks[clicks.length - 1].at, beat));
    const playing = posAt(again.t.sch.segments, 20 + (playStart(s, 0, true) * -1 + 1) * quarterSeconds(s.time, b) + 0.01);
    check(`Rainbow Stage ${song.id}: once the music plays, a tempo change goes on from there`, !countingIn(t, Math.max(0.01, playing)));
    count("Rainbow Stage");
  }
}

// --- Rhythm Jump -----------------------------------------------------------------------------------
const jump = read("components/rhythmJump/RhythmJumpGame.tsx");
check("Rhythm Jump: every beat comes from the pattern clock", /patternClock\(pattern\.meter, lay\.totalBeats, bpm, c\.currentTime \+ START_LEAD_SECONDS, echo\)/.test(jump) && /for \(const k of clicks\) bus\.click\(k\.at, k\.accent\);/.test(jump));
check("Rhythm Jump: the beat lights count on the same clock (the audio clock, from the first click)", /const beatNo = now < r\.first \? -1 : Math\.floor\(\(now - r\.first\) \/ r\.spb \+ 1e-6\) % r\.pattern\.meter;/.test(jump));
{
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const level of Object.keys(JUMP_LEVELS) as RhythmLevel[])
    for (const tempo of ["slow", "normal", "fast"] as Tempo[]) {
      const bpm = jumpBpm(level, tempo);
      for (const pattern of makeRound(level, rnd))
        for (const echo of [false, true]) {
          const at = `Rhythm Jump ${level} ${tempo} ${bpm} BPM ${pattern.meter}/4${echo ? " Listen & Echo" : ""}`;
          const lay = layoutPattern(pattern);
          const c = patternClock(pattern.meter, lay.totalBeats, bpm, 10, echo);
          const pads = padsFor(lay, bpm);
          const clicks = c.clicks.filter((k) => k.at >= c.countStart - 1e-9 && k.at < c.t0 - 1e-9);
          const beat = 60 / bpm;
          check(`${at}: ${pattern.meter} count-in clicks`, clicks.length === pattern.meter && c.count.length === pattern.meter);
          // the music's beat: each pad (note) sounds at its start in beats × 60 / BPM
          const onBeat = pads.every((p) => near(p.time, lay.elements[p.element].start * beat));
          check(`${at}: click spacing = the music's beat (${beat.toFixed(3)} s)`, onBeat && gaps(clicks.map((k) => k.at)).every((g) => near(g, beat)) && c.count.every((k, i) => near(k.at, clicks[i].at)));
          check(`${at}: only beat 1 of the count-in accented`, clicks.every((k, i) => k.accent === (i === 0)));
          check(`${at}: the first note one beat after the last click`, near(c.t0 + pads[0].time - clicks[clicks.length - 1].at, beat) && near(pads[0].time, 0));
          count("Rhythm Jump");
        }
    }
}

// --- Beat Bakery -----------------------------------------------------------------------------------
const bake = read("components/beatBakery/BeatBakeryGame.tsx");
check("Beat Bakery: the clicks and the lights use the bake's tempo", /const clicks = countIn\(meter, bpm\);/.test(bake) && /for \(const k of clicks\) bus\.click\(a0 \+ k\.at, k\.accent\)/.test(bake) && /const count = el >= 0 && el < lead \? Math\.floor\(el \/ beat\)/.test(bake));
{
  const BAKE_COUNT: Record<string, number> = { "4/4": 4, "3/4": 3, "2/4": 2, "6/8": 2 };
  for (const meter of Object.keys(METERS) as Meter[])
    for (const [label, t] of Object.entries(TEMPO_BPM)) {
      const bpm = t[METERS[meter].compound ? "compound" : "simple"];
      const at = `Beat Bakery ${meter} ${label} ${bpm} BPM`;
      const clicks = bakeCountIn(meter, bpm);
      const beat = METERS[meter].beatTicks * secondsPerTick(meter, bpm);
      const ev = playbackEvents(["q", "q", "q", "q", "q", "q"].slice(0, 1) as never, meter, bpm);
      check(`${at}: ${BAKE_COUNT[meter]} clicks`, clicks.length === BAKE_COUNT[meter]);
      check(`${at}: click spacing = the music's beat (${beat.toFixed(3)} s)`, gaps(clicks.map((k) => k.at)).every((g) => near(g, beat)));
      check(`${at}: only beat 1 accented`, clicks.every((k, i) => k.accent === (i === 0)));
      check(`${at}: the first note one beat after the last click`, near(bakeLead(meter, bpm) - clicks[clicks.length - 1].at, beat) && (!ev.length || near(ev[0].at, bakeLead(meter, bpm))));
      count("Beat Bakery");
    }
}

// --- no other count-in -----------------------------------------------------------------------------
const libs = ["lib/rhythmVoyage/rhythms.ts", "lib/rainbowStage/music.ts", "lib/rhythmJump.ts", "lib/beatBakery/music.ts"];
for (const p of libs) check(`${p}: its count-in is built with lib/countIn.ts`, /from "@\/lib\/countIn"/.test(read(p)));
const dirs = readdirSync(path.join(ROOT, "components"), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const withCount = ["rhythmVoyage", "rainbowStage", "rhythmJump", "beatBakery"];
for (const d of dirs) {
  if (withCount.includes(d)) continue;
  const src = readdirSync(path.join(ROOT, "components", d)).filter((f) => /\.tsx?$/.test(f)).map((f) => read(`components/${d}/${f}`)).join("\n");
  check(`components/${d}: no count-in of its own (one added must use lib/countIn.ts)`, !/countIn\b|[Cc]ount-in\b/.test(src) || /@\/lib\/countIn/.test(src));
}

if (failures) {
  console.error(`\n${checks} checks, ${failures} failed`);
  process.exit(1);
}
console.log(
  `✓ count-in follows the music: ${[...tally].map(([g, n]) => `${g} ${n}`).join(", ")} runs (every rhythm, song, pattern and bake at slow, normal and fast tempos and after the slider / + −): the metre's count, click spacing = the music's beat, beat 1 accented, the music one beat after the last click, the lights on the same clock. ${checks} checks.`,
);
