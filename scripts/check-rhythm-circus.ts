// Checks Rhythm Circus's music and rules (lib/rhythmCircus/music.ts):
//   * every piece's bars add up to its time signature (melody and chords);
//   * the accompaniment puts the strong beat on beat 1 in every bar, at
//     every level, slow and fast;
//   * every piece is labelled with the right metre and answers (and, when
//     the Mutopia reference files are in music-sources/, the metre and the
//     melody notes match the source note for note);
//   * Find Beat 1's timing windows are right at several tempos;
//   * every piece has a credited source, listed on the Credits page;
//   * the original-piece maker and the round maker follow the rules.
//
//   npm run check:rhythm-circus

import { existsSync, readFileSync } from "node:fs";
import { readMidi, noteName } from "./read-midi";
import {
  DEMO_BARS,
  LEVEL_KEYS,
  METRES,
  MODE_KEYS,
  ORIGINALS_CREDIT,
  PIECES,
  TEMPO,
  accompanimentWeights,
  answerFelt,
  answersFor,
  arrange,
  beatOneWindow,
  beatOnes,
  judgeBeatOne,
  makeOriginal,
  makeRounds,
  marchOrWaltz,
  metresFor,
  modesFor,
  mulberry32,
  normalizeSettings,
  parseChords,
  parseMelody,
  barLength,
  rightAnswer,
  starsFor,
  timingAccuracy,
  type Level,
  type Metre,
  type Piece,
} from "../lib/rhythmCircus/music";

let failures = 0;
let checks = 0;
function check(name: string, ok: boolean, detail = "") {
  checks++;
  if (!ok) {
    failures++;
    console.log(`✗ ${name}${detail ? `: ${detail}` : ""}`);
  }
}
function section(name: string, fn: () => void) {
  const before = failures;
  fn();
  console.log(`${failures === before ? "✓" : "✗"} ${name}`);
}

const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;

// 1. Bars add up ---------------------------------------------------------------
function barsAddUp(p: Piece) {
  const m = METRES[p.metre];
  const bars = parseMelody(p.melody);
  check(`${p.id}: 8–16 bars`, bars.length >= 8 && bars.length <= 16, String(bars.length));
  bars.forEach((b, i) => check(`${p.id} bar ${i + 1} adds up to ${p.metre}`, near(barLength(b), m.barQ), String(barLength(b))));
  const chords = parseChords(p.chords, m.felt);
  check(`${p.id}: a chord list for every bar`, chords.length === bars.length, `${chords.length} vs ${bars.length}`);
  chords.forEach((c, i) => check(`${p.id} chords bar ${i + 1} fill the bar`, near(c.reduce((a, x) => a + x.beats, 0), m.felt)));
  for (const b of bars) for (const n of b) if (n.midi !== null) check(`${p.id}: notes in a playable range`, n.midi >= 52 && n.midi <= 96, noteName(n.midi));
}
section("Every piece's bars add up to its time signature", () => PIECES.forEach(barsAddUp));

// 2. Strong beat on beat 1 -------------------------------------------------------
function strongOne(p: Piece, level: Level, bpm: number) {
  const a = arrange(p, level, bpm);
  const w = accompanimentWeights(a);
  w.forEach((beats, i) => {
    check(`${p.id} ${level} ${bpm}: bar ${i + 1} has the accompaniment on beat 1`, beats[0] > 0);
    for (let k = 1; k < beats.length; k++) check(`${p.id} ${level} ${bpm}: bar ${i + 1} beat 1 strongest (beat ${k + 1})`, beats[0] > beats[k] + 1e-9, `${beats[0].toFixed(2)} vs ${beats[k].toFixed(2)}`);
    // the bass on beat 1 starts exactly at the bar line
    const one = a.events.filter((e) => e.part === "bass" && e.bar === i && e.beat === 0);
    check(`${p.id} ${level}: bar ${i + 1} beat-1 bass on the bar line`, one.length > 0 && one.every((e) => near(e.at, i * a.barSeconds)));
  });
  check(`${p.id} ${level}: length`, near(a.seconds, a.bars * a.barSeconds));
}
section("The accompaniment puts the strong beat on beat 1 (every level, slow and fast)", () => {
  const rnd = mulberry32(7);
  const all = [...PIECES, ...(["2/4", "3/4", "4/4", "6/8"] as Metre[]).flatMap((m) => Array.from({ length: 30 }, (_, i) => makeOriginal(m, ["easy", "medium", "hard"], rnd, i)))];
  for (const p of all) for (const level of LEVEL_KEYS) for (const bpm of TEMPO[level][p.metre]) strongOne(p, level, bpm);
});

// 3. Labels -------------------------------------------------------------------------
section("Every metre is labelled with the right answers", () => {
  check("2/4 is a march in 2", marchOrWaltz("2/4") === "march" && rightAnswer("count", "2/4") === 2);
  check("3/4 is a waltz in 3", marchOrWaltz("3/4") === "waltz" && rightAnswer("count", "3/4") === 3);
  check("4/4 is in 4", rightAnswer("count", "4/4") === 4 && rightAnswer("conductor", "4/4") === 4);
  check("6/8 is a march in 2 big beats", marchOrWaltz("6/8") === "march" && rightAnswer("conductor", "6/8") === 2);
  for (const m of Object.keys(METRES) as Metre[]) for (const mode of MODE_KEYS) if (mode !== "find-one" && !(mode === "march-waltz" && m === "4/4")) check(`${mode} ${m}: the answer is felt in ${METRES[m].felt}`, answerFelt(rightAnswer(mode, m)) === METRES[m].felt);
  for (const level of LEVEL_KEYS) {
    check(`${level}: March or Waltz never asks 4/4`, !metresFor("march-waltz", level).includes("4/4"));
    for (const mode of modesFor(level)) if (mode !== "find-one") for (const m of metresFor(mode, level)) check(`${level} ${mode} ${m}: the right answer is a button`, answersFor(mode, level).map(String).includes(String(rightAnswer(mode, m))));
  }
});

// The sources: the excerpt's time signature, the track holding the melody,
// the upbeat to skip (quarters), the first bar, and the transposition.
const SOURCES: Record<string, { file: string; time: string; track: number[]; pickup: number; startBar: number }> = {
  "wooden-soldiers": { file: "rc-1806.mid", time: "2/4", track: [1], pickup: 0, startBar: 1 },
  "marche-militaire": { file: "rc-1545.mid", time: "2/4", track: [3], pickup: 0, startBar: 9 },
  "alla-turca": { file: "rc-108.mid", time: "2/4", track: [1], pickup: 1, startBar: 1 },
  musette: { file: "rc-79.mid", time: "2/4", track: [1], pickup: 0, startBar: 1 },
  "ode-to-joy": { file: "rc-528.mid", time: "4/4", track: [1], pickup: 0, startBar: 1 },
  "mountain-king": { file: "rc-1888.mid", time: "4/4", track: [1], pickup: 0, startBar: 2 },
  "brahms-waltz": { file: "rc-794.mid", time: "3/4", track: [1], pickup: 0, startBar: 1 },
  "chopin-b-minor": { file: "rc-511.mid", time: "3/4", track: [1], pickup: 0, startBar: 1 },
  "minute-waltz": { file: "rc-483.mid", time: "3/4", track: [1], pickup: 0, startBar: 9 },
  "liberty-bell": { file: "rc-625.mid", time: "6/8", track: [1], pickup: 0, startBar: 5 },
  "el-capitan": { file: "rc-600.mid", time: "6/8", track: [2], pickup: 0, startBar: 5 },
};

// The source's top line (a lower note starting under a held higher one is
// an inner voice), grace notes (zero length) and the tiny gaps they leave
// folded into the note before.
function sourceMelody(file: string, track: number[], pickup: number, startBar: number, barQ: number, bars: number, transpose: number) {
  const info = readMidi(readFileSync(file));
  const q = (x: number) => Math.round(x * 12) / 12;
  const by = new Map<number, { midi: number; dur: number }>();
  for (const n of info.notes) {
    if (!track.includes(n.track)) continue;
    const t = q(n.start - pickup);
    const c = by.get(t);
    if (!c || n.midi > c.midi) by.set(t, { midi: n.midi, dur: q(n.dur) });
  }
  const onsets: number[] = [];
  for (const t of [...by.keys()].sort((a, b) => a - b)) {
    const n = by.get(t)!;
    if (n.dur === 0) continue; // a grace note
    if (onsets.some((o) => o + by.get(o)!.dur > t + 0.01 && by.get(o)!.midi > n.midi)) continue;
    onsets.push(t);
  }
  const s = (startBar - 1) * barQ;
  const e = s + bars * barQ;
  const out: { midi: number | null; start: number; dur: number }[] = [];
  let t = s;
  onsets.forEach((o, i) => {
    if (o < s - 1e-6 || o >= e - 1e-6) return;
    const n = by.get(o)!;
    const next = i + 1 < onsets.length ? onsets[i + 1] : Infinity;
    let end = Math.min(o + n.dur, next, e);
    if (next - end < 0.1 + 1e-6 && next <= e) end = Math.min(next, e); // a gap left by a grace note
    if (o > t + 1e-6) out.push({ midi: null, start: t - s, dur: o - t });
    out.push({ midi: n.midi + transpose, start: o - s, dur: end - o });
    t = end;
  });
  if (t < e - 1e-6) out.push({ midi: null, start: t - s, dur: e - t });
  return { time: info.timeSigs.find((x) => x.beat <= s + 1e-6) ?? info.timeSigs[0], notes: out };
}

section("Public-domain pieces match their Mutopia source (metre and melody, note for note)", () => {
  for (const p of PIECES.filter((x) => x.origin === "public-domain")) {
    const src = SOURCES[p.id];
    check(`${p.id}: has a source entry`, !!src);
    if (!src) continue;
    check(`${p.id}: labelled ${src.time}`, p.metre === src.time, p.metre);
    check(`${p.id}: reference names Mutopia piece ${p.mutopiaId}`, !!p.reference && p.reference.includes(`Mutopia Project, piece ${p.mutopiaId} `) && src.file === `rc-${p.mutopiaId}.mid`);
    const path = `music-sources/${src.file}`;
    if (!existsSync(path)) {
      console.log(`  (${p.id}: ${path} not here; note-by-note comparison skipped)`);
      continue;
    }
    const m = METRES[p.metre];
    const mine = parseMelody(p.melody).flat();
    const theirs = sourceMelody(path, src.track, src.pickup, src.startBar, m.barQ, parseMelody(p.melody).length, p.transpose ?? 0);
    check(`${p.id}: source time signature ${src.time}`, `${theirs.time.num}/${theirs.time.den}` === src.time, `${theirs.time.num}/${theirs.time.den}`);
    // Rests and notes merged the same way on both sides.
    const norm = (xs: { midi: number | null; start: number; dur: number }[]) => xs.map((x) => `${x.midi === null ? "r" : noteName(x.midi)}@${(Math.round(x.start * 12) / 12).toFixed(3)}/${(Math.round(x.dur * 12) / 12).toFixed(3)}`).join(" ");
    const a = norm(mine);
    const b = norm(theirs.notes);
    check(`${p.id}: melody = source`, a === b, `\n    ours:   ${a.slice(0, 400)}\n    source: ${b.slice(0, 400)}`);
  }
});

// 4. Find Beat 1 windows ---------------------------------------------------------------
section("Find Beat 1 timing windows are right at several tempos", () => {
  for (const level of LEVEL_KEYS)
    for (const metre of Object.keys(METRES) as Metre[])
      for (const bpm of [50, 60, 72, 90, 108, 120, 144, 160, 180, 200]) {
        const beat = 60 / bpm;
        const win = beatOneWindow(level, beat);
        const tag = `${level} ${metre} ${bpm}`;
        check(`${tag}: perfect inside good`, win.perfect > 0 && win.perfect < win.good);
        check(`${tag}: window under half a beat`, win.good <= beat * 0.45 + 1e-9);
        const piece = PIECES.find((p) => p.metre === metre)!;
        const a = arrange(piece, level, bpm);
        const ones = beatOnes(a);
        check(`${tag}: beat 1s after the ${DEMO_BARS} demo bars`, ones.length === a.bars - DEMO_BARS && near(ones[0], DEMO_BARS * a.barSeconds));
        ones.forEach((t, i) => check(`${tag}: beat 1 #${i} on a bar line`, near(t, (i + DEMO_BARS) * a.barSeconds)));
        const fresh = () => ones.map(() => false);
        const j = (rel: number, hit = fresh()) => judgeBeatOne(rel, ones, win, hit, a.seconds);
        const t0 = ones[1];
        const r0 = j(t0);
        check(`${tag}: on the beat = perfect`, r0.kind === "hit" && r0.index === 1 && r0.rating === "perfect");
        const r1 = j(t0 + win.perfect - 0.001);
        check(`${tag}: just inside perfect`, r1.kind === "hit" && r1.rating === "perfect");
        const r2 = j(t0 - win.good + 0.001);
        check(`${tag}: just inside good (early)`, r2.kind === "hit" && r2.rating === "good");
        const r3 = j(t0 + win.good + 0.002);
        check(`${tag}: just outside good = off`, r3.kind === "off");
        const r4 = j(t0 + beat);
        check(`${tag}: a tap on beat 2 never counts`, r4.kind === "off");
        const r5 = j(t0 - beat);
        check(`${tag}: a tap on the beat before 1 never counts`, r5.kind === "off");
        const hit = fresh();
        hit[1] = true;
        check(`${tag}: a beat 1 already tapped can't count again`, j(t0, hit).kind === "off");
        check(`${tag}: taps during the demo bars are ignored`, j(ones[0] - win.good - 0.01).kind === "ignore" && j(0.01).kind === "ignore");
        check(`${tag}: taps after the piece are ignored`, j(a.seconds + 0.3).kind === "ignore");
      }
  check("accuracy: all perfect = 1", timingAccuracy(6, 0, 6, 0) === 1);
  check("accuracy: off taps cost", timingAccuracy(6, 0, 6, 2) < 1);
  check("accuracy never below 0", timingAccuracy(0, 0, 6, 10) === 0);
});

// 5. Credits ------------------------------------------------------------------------------
section("Every piece has a credited source, listed on the Credits page", () => {
  const credits = readFileSync("app/credits/page.tsx", "utf8");
  check("Credits page lists Rhythm Circus's pieces", credits.includes("@/lib/rhythmCircus/music") && credits.includes("Rhythm Circus") && /RC_PIECES|PIECES as CIRCUS/.test(credits));
  check("Credits page lists the original tunes", credits.includes("ORIGINALS_CREDIT"));
  for (const p of PIECES) {
    check(`${p.id}: public domain with a source`, p.origin === "public-domain" && /\d{4}/.test(p.source) && !!p.reference && !!p.mutopiaId);
    const year = Number(/(\d{4})/.exec(p.source)?.[1]);
    check(`${p.id}: written before 1929`, year > 1600 && year < 1929, String(year));
  }
  check("originals credit", ORIGINALS_CREDIT.origin === "original" && ORIGINALS_CREDIT.source.includes("Ritmo"));
  const ids = new Set(PIECES.map((p) => p.id));
  check("piece ids unique", ids.size === PIECES.length);
  const text = JSON.stringify(PIECES) + JSON.stringify(ORIGINALS_CREDIT);
  check("no Hebrew text anywhere", !/[֐-׿]/.test(text));
});

// 6. Originals and rounds ----------------------------------------------------------------------
section("Original pieces add up, stay in range and end at home", () => {
  for (const metre of Object.keys(METRES) as Metre[])
    for (let seed = 1; seed <= 300; seed++) {
      const p = makeOriginal(metre, ["medium"], mulberry32(seed * 31 + metre.length), seed);
      const bars = parseMelody(p.melody);
      check(`${metre} #${seed}: 8 bars`, bars.length === 8);
      bars.forEach((b, i) => check(`${metre} #${seed} bar ${i + 1} adds up`, near(barLength(b), METRES[metre].barQ)));
      const notes = bars.flat().filter((n) => n.midi !== null);
      check(`${metre} #${seed}: range C4–E5`, notes.every((n) => n.midi! >= 60 && n.midi! <= 76));
      const home = parseChords(p.chords, METRES[metre].felt)[7][0].root;
      check(`${metre} #${seed}: ends on the home note`, notes[notes.length - 1].midi! % 12 === home);
      check(`${metre} #${seed}: credited as original`, p.origin === "original" && p.source === "Original (Ritmo)");
    }
});

section("Rounds: right count, right metres, answers spread, no piece twice", () => {
  for (const level of LEVEL_KEYS)
    for (const mode of modesFor(level))
      for (let seed = 1; seed <= 60; seed++)
        for (const n of [5, 10, 15]) {
          const rs = makeRounds(mode, level, n, mulberry32(seed));
          const tag = `${level} ${mode} #${seed}/${n}`;
          check(`${tag}: count`, rs.length === n);
          check(`${tag}: metres allowed`, rs.every((r) => metresFor(mode, level).includes(r.piece.metre)));
          check(`${tag}: answers`, rs.every((r) => String(r.answer) === String(rightAnswer(mode, r.piece.metre))));
          check(`${tag}: pieces fit the level`, rs.every((r) => r.piece.levels.includes(level)));
          check(`${tag}: tempo in range`, rs.every((r) => r.bpm >= TEMPO[level][r.piece.metre][0] && r.bpm <= TEMPO[level][r.piece.metre][1]));
          const pd = rs.filter((r) => r.piece.origin === "public-domain").map((r) => r.piece.id);
          check(`${tag}: no public-domain piece twice`, new Set(pd).size === pd.length);
          for (let i = 2; i < rs.length; i++) {
            const a = String(rs[i].answer);
            if (a === String(rs[i - 1].answer) && a === String(rs[i - 2].answer)) {
              const others = metresFor(mode, level).filter((m) => String(rightAnswer(mode, m)) !== a);
              check(`${tag}: never 3 of the same answer in a row`, others.length === 0, `round ${i + 1}`);
            }
          }
        }
});

section("Settings and scoring", () => {
  const d = normalizeSettings({});
  check("defaults", d.level === "easy" && d.mode === "march-waltz" && d.rounds === 10 && !d.timed && d.counting);
  check("Count It isn't on Easy", normalizeSettings({ level: "easy", mode: "count" }).mode === "march-waltz");
  check("Conductor only on Hard", normalizeSettings({ level: "medium", mode: "conductor" }).mode === "march-waltz" && normalizeSettings({ level: "hard", mode: "conductor" }).mode === "conductor");
  check("stars", starsFor(1) === 3 && starsFor(0.9) === 3 && starsFor(0.7) === 2 && starsFor(0.5) === 1 && starsFor(0.4) === 0);
});

console.log(`\n${checks} checks, ${failures} failed`);
process.exit(failures ? 1 : 0);
