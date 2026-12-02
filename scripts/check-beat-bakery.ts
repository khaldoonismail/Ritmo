// Automated check for Beat Bakery (Beat Builder): lib/beatBakery/music.ts,
// the game component and its registry entry.
//
//   npm run check:beat-bakery
//
//   * piece widths are exactly proportional to durations in every time
//     signature (in the tray and in the display case, at several sizes), and
//     a full tray is exactly the tray's width;
//   * a tray accepts a piece only if it fits the space left (every piece on
//     every partly filled tray of every level and time signature), and says
//     how much room is left;
//   * every generated order and Missing Piece question adds up exactly to the
//     bar, uses only pieces in the display case, keeps long notes on beats and
//     short ones inside a beat;
//   * Missing Piece: every accepted answer completes the bar, and no piece
//     that completes it is rejected; there is always a right and a wrong option;
//   * Customer Order / Listen & Bake: the order itself is accepted, every
//     different rhythm is rejected, equal rhythms written differently (two
//     quarter rests = a half rest) are accepted;
//   * US and UK names are right;
//   * the counting (1 & 2 &, 1 e & a, 6/8: 1 & a 2 & a);
//   * playback timing matches the durations at several tempos;
//   * settings, scoring, registry, nothing Hebrew or Israeli, no database code.

import { existsSync, readFileSync } from "node:fs";
import {
  LEVELS,
  LEVEL_KEYS,
  METERS,
  NAMES,
  PIECES,
  PIECE_IDS,
  TEMPO_BPM,
  acceptedAnswers,
  accuracy,
  addPiece,
  countIn,
  countInSeconds,
  countLabels,
  countOf,
  eventsOf,
  fillsGap,
  isFull,
  isRestPiece,
  menuFor,
  missingQuestion,
  modesFor,
  mulberry32,
  normalizeSettings,
  pieceTicks,
  pieceWidth,
  playbackEvents,
  playbackSeconds,
  randomOrder,
  sameRhythm,
  starsFor,
  ticksLeft,
  tooBigMessage,
  trayWidth,
  usedTicks,
  wrongPieces,
  type Meter,
  type PieceId,
} from "../lib/beatBakery/music";
import { GAMES, SKILLS, islandOf } from "../lib/gameRegistry";
import { SPOT_COUNT } from "../lib/islandLayout";

let failures = 0;
const fail = (msg: string) => {
  failures++;
  if (failures <= 40) console.error("✗ " + msg);
};
const close = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) <= eps;

const ALL_METERS = Object.keys(METERS) as Meter[];
const setups: { level: (typeof LEVEL_KEYS)[number]; meter: Meter }[] = [];
for (const level of LEVEL_KEYS) for (const meter of LEVELS[level].meters) setups.push({ level, meter });

// --- durations and names ------------------------------------------------------------------------
const EXPECT_TICKS: Record<PieceId, number> = {
  w: 16,
  dh: 12,
  h: 8,
  dqe: 8,
  dq: 6,
  q: 4,
  ee: 4,
  eee: 6,
  ssss: 4,
  e: 2,
  wr: 16,
  hr: 8,
  dqr: 6,
  qr: 4,
  er: 2,
};
for (const p of PIECE_IDS) if (pieceTicks(p) !== EXPECT_TICKS[p]) fail(`${p}: ${pieceTicks(p)} ticks, expected ${EXPECT_TICKS[p]}`);

const US: Record<PieceId, string> = {
  w: "whole note",
  dh: "dotted half note",
  h: "half note",
  dqe: "dotted quarter + eighth",
  dq: "dotted quarter note",
  q: "quarter note",
  ee: "2 eighth notes",
  eee: "3 eighth notes",
  ssss: "4 sixteenth notes",
  e: "eighth note",
  wr: "whole rest",
  hr: "half rest",
  dqr: "dotted quarter rest",
  qr: "quarter rest",
  er: "eighth rest",
};
const UK: Record<PieceId, string> = {
  w: "semibreve",
  dh: "dotted minim",
  h: "minim",
  dqe: "dotted crotchet + quaver",
  dq: "dotted crotchet",
  q: "crotchet",
  ee: "2 quavers",
  eee: "3 quavers",
  ssss: "4 semiquavers",
  e: "quaver",
  wr: "semibreve rest",
  hr: "minim rest",
  dqr: "dotted crotchet rest",
  qr: "crotchet rest",
  er: "quaver rest",
};
for (const p of PIECE_IDS) {
  if (NAMES.us[p] !== US[p]) fail(`US name of ${p}: "${NAMES.us[p]}"`);
  if (NAMES.uk[p] !== UK[p]) fail(`UK name of ${p}: "${NAMES.uk[p]}"`);
  if (/quarter|half|whole|eighth|sixteenth/.test(NAMES.uk[p])) fail(`UK name of ${p} uses a US word`);
  if (/crotchet|minim|breve|quaver/.test(NAMES.us[p])) fail(`US name of ${p} uses a UK word`);
}

// --- widths -------------------------------------------------------------------------------------
let widthChecks = 0;
for (const meter of ALL_METERS) {
  for (const tickW of [7, 12.5, 30, 43.75, 60]) {
    const unit = trayWidth(meter, tickW) / METERS[meter].barTicks;
    for (const p of PIECE_IDS) {
      widthChecks++;
      const wpx = pieceWidth(p, tickW);
      if (!close(wpx / pieceTicks(p), unit)) fail(`${meter} ${p}: width not proportional (${wpx} for ${pieceTicks(p)} ticks)`);
      for (const q of PIECE_IDS) if (!close(wpx / pieceWidth(q, tickW), pieceTicks(p) / pieceTicks(q))) fail(`${meter}: ${p}/${q} width ratio wrong`);
    }
    // A full tray of quarters (or dotted quarters in 6/8) is the tray's width.
    const filler: PieceId = METERS[meter].compound ? "dq" : "q";
    const n = METERS[meter].barTicks / pieceTicks(filler);
    if (!close(n * pieceWidth(filler, tickW), trayWidth(meter, tickW))) fail(`${meter}: a full tray isn't the tray's width`);
  }
  // whole = full 4/4 tray, half = half of it, quarter = a quarter, eighth = an eighth
  if (meter === "4/4") {
    const T = trayWidth(meter, 10);
    if (pieceWidth("w", 10) !== T || pieceWidth("h", 10) !== T / 2 || pieceWidth("q", 10) !== T / 4 || pieceWidth("e", 10) !== T / 8)
      fail("4/4: whole/half/quarter/eighth widths");
  }
}
// The game draws pieces with these widths (no other width formula).
const game = readFileSync("components/beatBakery/BeatBakeryGame.tsx", "utf8");
const art = readFileSync("components/beatBakery/BakeryArt.tsx", "utf8");
if (!/const w = ticks \* tickW;/.test(art)) fail("CakePiece must be ticks × tickW wide");
if (!/width: m\.barTicks \* tickW \+ pad \* 2/.test(art)) fail("the tray must be barTicks × tickW wide (plus its rim)");

// --- the tray: accepts a piece only if it fits --------------------------------------------------
let trayChecks = 0;
const rng = mulberry32(20261202);
for (const { level, meter } of setups) {
  const menu = menuFor(level, meter);
  for (const p of menu) if (pieceTicks(p) > METERS[meter].barTicks) fail(`${level} ${meter}: ${p} can never fit but is in the case`);
  for (let k = 0; k < 400; k++) {
    let tray: PieceId[] = [];
    for (let step = 0; step < 20; step++) {
      for (const p of menu) {
        trayChecks++;
        const left = ticksLeft(tray, meter);
        const r = addPiece(tray, p, meter);
        const fits = pieceTicks(p) <= left;
        if (r.ok !== fits) fail(`${meter}: ${p} with ${left} ticks left: ${r.ok ? "accepted" : "refused"}`);
        if (r.ok && usedTicks(r.pieces) > METERS[meter].barTicks) fail(`${meter}: tray overfilled`);
        if (!r.ok && r.left !== left) fail(`${meter}: wrong room left in the refusal`);
      }
      const choices = menu.filter((p) => pieceTicks(p) <= ticksLeft(tray, meter));
      if (!choices.length) break;
      const r = addPiece(tray, choices[Math.floor(rng() * choices.length)], meter);
      if (r.ok) tray = r.pieces;
    }
  }
}
if (tooBigMessage(4, "4/4", "us") !== "Too big! Only 1 beat left") fail(`message: ${tooBigMessage(4, "4/4", "us")}`);
if (tooBigMessage(2, "4/4", "us") !== "Too big! Only ½ beat left") fail(`message: ${tooBigMessage(2, "4/4", "us")}`);
if (tooBigMessage(6, "3/4", "us") !== "Too big! Only 1½ beats left") fail(`message: ${tooBigMessage(6, "3/4", "us")}`);
if (tooBigMessage(4, "6/8", "uk") !== "Too big! Only 2 quavers left") fail(`message: ${tooBigMessage(4, "6/8", "uk")}`);
if (tooBigMessage(2, "6/8", "us") !== "Too big! Only 1 eighth left") fail(`message: ${tooBigMessage(2, "6/8", "us")}`);
for (const [t, m, s] of [
  [16, "4/4", "4"],
  [12, "4/4", "3"],
  [6, "4/4", "1½"],
  [1, "4/4", "¼"],
  [6, "6/8", "3"],
  [2, "6/8", "1"],
] as const)
  if (countOf(t, m) !== s) fail(`countOf(${t}, ${m}) = ${countOf(t, m)}, expected ${s}`);

// --- generated orders --------------------------------------------------------------------------
function placementOk(bar: PieceId[], meter: Meter): string | null {
  const m = METERS[meter];
  let pos = 0;
  for (const p of bar) {
    const t = pieceTicks(p);
    if (t >= m.beatTicks) {
      if (pos % m.beatTicks) return `${p} off the beat at ${pos}`;
      if (t % m.beatTicks) return `${p} doesn't fill whole beats`;
    } else if (Math.floor(pos / m.beatTicks) !== Math.floor((pos + t - 1) / m.beatTicks)) return `${p} crosses a beat at ${pos}`;
    if (p === "hr" && meter === "4/4" && pos !== 0 && pos !== 8) return `half rest on beat ${pos / 4 + 1}`;
    pos += t;
  }
  return null;
}
let orders = 0;
for (const { level, meter } of setups) {
  const menu = new Set(menuFor(level, meter));
  const used = new Set<PieceId>();
  for (let k = 0; k < 1500; k++) {
    orders++;
    const bar = randomOrder(level, meter, rng);
    if (usedTicks(bar) !== METERS[meter].barTicks) fail(`${level} ${meter}: order ${bar.join(" ")} adds up to ${usedTicks(bar)}`);
    for (const p of bar) {
      if (!menu.has(p)) fail(`${level} ${meter}: order uses ${p}, not in the case`);
      used.add(p);
    }
    const bad = placementOk(bar, meter);
    if (bad) fail(`${level} ${meter}: ${bar.join(" ")}: ${bad}`);
    if (!eventsOf(bar).some((e) => !e.rest)) fail(`${level} ${meter}: an order with no notes`);
    // The order itself is right; anything with different notes is wrong.
    if (!sameRhythm(bar, bar, meter)) fail(`${meter}: an order doesn't match itself`);
    if (wrongPieces(bar, bar).some(Boolean)) fail(`${meter}: right pieces marked wrong`);
  }
  // (A rest as long as the bar can't appear: an order always has a note.)
  for (const p of menu)
    if (!used.has(p) && !(isRestPiece(p) && pieceTicks(p) === METERS[meter].barTicks)) fail(`${level} ${meter}: ${p} never appears in an order`);
}

// --- comparing rhythms: no right answer rejected, no wrong one accepted -------------------------
// Every way to fill a tray from the case (exhaustive for small bars).
function fillings(menu: PieceId[], ticks: number, limit = 6000): PieceId[][] {
  const out: PieceId[][] = [];
  const go = (acc: PieceId[], left: number) => {
    if (out.length >= limit) return;
    if (left === 0) {
      out.push([...acc]);
      return;
    }
    for (const p of menu) if (pieceTicks(p) <= left) go([...acc, p], left - pieceTicks(p));
  };
  go([], ticks);
  return out;
}
const soundKey = (bar: PieceId[]) => {
  // A tick-by-tick picture: 'N' a note starts, '-' held, '.' silence.
  const cells: string[] = [];
  for (const e of eventsOf(bar)) for (let t = 0; t < e.dur; t++) cells.push(e.rest ? "." : t === 0 ? "N" : "-");
  return cells.join("");
};
let compared = 0;
for (const { level, meter } of setups) {
  if (meter === "4/4" && level === "hard") continue; // too many fillings; 4/4 is covered on Medium
  const all = fillings(menuFor(level, meter), METERS[meter].barTicks);
  const targets = Array.from({ length: 25 }, () => randomOrder(level, meter, rng));
  for (const t of targets)
    for (const b of all) {
      compared++;
      const same = soundKey(t) === soundKey(b);
      if (sameRhythm(b, t, meter) !== same) fail(`${meter}: ${b.join(" ")} vs order ${t.join(" ")}: ${same ? "rejected" : "accepted"}`);
      if (same && wrongPieces(b, t).some(Boolean)) fail(`${meter}: ${b.join(" ")} is right but has pieces marked wrong`);
      if (!same && !wrongPieces(b, t).some(Boolean)) fail(`${meter}: ${b.join(" ")} is wrong but no piece is marked`);
    }
}
if (!sameRhythm(["q", "qr", "qr", "q"], ["q", "hr", "q"], "4/4")) fail("two quarter rests should equal a half rest");
if (sameRhythm(["h", "h"], ["q", "qr", "h"], "4/4")) fail("a half note is not a quarter note + quarter rest");
if (sameRhythm(["q", "q", "q"], ["q", "q", "q", "q"], "4/4")) fail("an unfinished tray never matches");

// --- Missing Piece -------------------------------------------------------------------------------
let questions = 0;
for (const { level, meter } of setups) {
  const menu = menuFor(level, meter);
  for (let k = 0; k < 1500; k++) {
    questions++;
    const q = missingQuestion(level, meter, rng);
    if (usedTicks(q.bar) !== METERS[meter].barTicks) fail(`${meter}: missing-piece bar adds up to ${usedTicks(q.bar)}`);
    if (placementOk(q.bar, meter)) fail(`${meter}: missing-piece bar ${q.bar.join(" ")}: ${placementOk(q.bar, meter)}`);
    if (q.gapStart !== usedTicks(q.bar.slice(0, q.gap)) || q.gapTicks !== pieceTicks(q.bar[q.gap])) fail(`${meter}: gap position/size wrong`);
    if (!q.options.includes(q.bar[q.gap])) fail(`${meter}: the missing piece isn't offered`);
    if (new Set(q.options).size !== q.options.length) fail(`${meter}: an option offered twice`);
    for (const o of q.options) if (!menu.includes(o)) fail(`${meter}: option ${o} not in the level's pieces`);
    const accepted = acceptedAnswers(q);
    if (accepted.length === q.options.length) fail(`${meter}: every option is right (${q.options.join(" ")})`);
    for (const o of q.options) {
      const filled = q.bar.map((p, i) => (i === q.gap ? o : p));
      const completes = usedTicks(filled) === METERS[meter].barTicks;
      if (fillsGap(q, o) !== completes) fail(`${meter}: option ${o} for a ${q.gapTicks}-tick gap: ${completes ? "rejected" : "accepted"}`);
      if (accepted.includes(o) !== completes) fail(`${meter}: acceptedAnswers wrong for ${o}`);
    }
  }
}

// --- counting ------------------------------------------------------------------------------------
const words = (bar: PieceId[], m: Meter) =>
  countLabels(bar, m)
    .map((l) => (l.kind === "sound" ? l.word : `(${l.word})`))
    .join(" ");
const COUNTS: [PieceId[], Meter, string][] = [
  [["q", "q", "q", "q"], "4/4", "1 2 3 4"],
  [["q", "ee", "h"], "4/4", "1 2 & 3 (4)"],
  [["ee", "ee"], "2/4", "1 & 2 &"],
  [["ssss", "q", "qr"], "3/4", "1 e & a 2 (3)"],
  [["w"], "4/4", "1 (2) (3) (4)"],
  [["dqe", "h"], "4/4", "1 (2) & 3 (4)"],
  [["eee", "q", "e"], "6/8", "1 & a 2 a"],
  [["dq", "dqr"], "6/8", "1 (2)"],
  [["dh"], "3/4", "1 (2) (3)"],
];
for (const [bar, m, want] of COUNTS) if (words(bar, m) !== want) fail(`counting ${bar.join(" ")} in ${m}: "${words(bar, m)}", expected "${want}"`);
// Every label sits at its tick and the cells tile the bar.
for (const { level, meter } of setups)
  for (let k = 0; k < 200; k++) {
    const bar = randomOrder(level, meter, rng);
    const ls = countLabels(bar, meter);
    if (ls[0].tick !== 0 || ls[ls.length - 1].end !== METERS[meter].barTicks) fail(`${meter}: counting doesn't cover the bar`);
    for (let i = 1; i < ls.length; i++) if (ls[i].tick !== ls[i - 1].end) fail(`${meter}: counting cells overlap`);
    for (let b = 0; b < METERS[meter].barTicks; b += METERS[meter].beatTicks) if (!ls.some((l) => l.tick === b)) fail(`${meter}: beat at ${b} not counted`);
  }

// --- playback timing ----------------------------------------------------------------------------
let timed = 0;
for (const meter of ALL_METERS) {
  const bpms = [...Object.values(TEMPO_BPM).map((t) => t[METERS[meter].compound ? "compound" : "simple"]), 50, 120];
  for (const bpm of bpms) {
    const beat = 60 / bpm; // a quarter, or in 6/8 a dotted quarter
    const tick = beat / METERS[meter].beatTicks;
    const clicks = countIn(meter, bpm);
    if (clicks.length !== (METERS[meter].beats === 2 ? 4 : METERS[meter].beats)) fail(`${meter}: count-in has ${clicks.length} clicks`);
    clicks.forEach((c, i) => {
      if (!close(c.at, i * beat, 1e-9)) fail(`${meter} @${bpm}: click ${i} at ${c.at}`);
      if (c.accent !== (i % METERS[meter].beats === 0)) fail(`${meter}: click ${i} accent`);
    });
    const lead = countInSeconds(meter, bpm);
    for (const level of LEVEL_KEYS) {
      if (!LEVELS[level].meters.includes(meter)) continue;
      for (let k = 0; k < 60; k++) {
        const bar = randomOrder(level, meter, rng);
        const ev = playbackEvents(bar, meter, bpm);
        let t = 0;
        for (const e of ev) {
          timed++;
          if (!close(e.at, lead + t * tick, 1e-9)) fail(`${meter} @${bpm}: note at ${e.at}, expected ${lead + t * tick}`);
          if (!close(e.seconds, e.dur * tick, 1e-9)) fail(`${meter} @${bpm}: note lasts ${e.seconds}, expected ${e.dur * tick}`);
          t += e.dur;
        }
        if (!close(playbackSeconds(bar, meter, bpm), lead + METERS[meter].barTicks * tick, 1e-9)) fail(`${meter} @${bpm}: bake length`);
        // A quarter note at 60 bpm in 4/4 lasts exactly 1 s, a half 2 s, etc.
        if (meter === "4/4" && bpm === 60) for (const e of ev) if (!close(e.seconds, e.dur / 4)) fail("4/4 @60: wrong seconds");
      }
    }
  }
}
// The game schedules exactly these events (and the count-in) on the audio clock.
if (
  !/playbackEvents\(pieces, meter, bpm\)/.test(game) ||
  !/bus\.note\(a0 \+ e\.at, e\.seconds\)/.test(game) ||
  !/bus\.click\(a0 \+ k\.at, k\.accent\)/.test(game)
)
  fail("the game must schedule playbackEvents and the count-in on the audio clock");
if (!/unlockNoteAudio/.test(game)) fail("the game must unlock audio (iPhone silent switch) on taps");

// --- settings, levels, scoring -------------------------------------------------------------------
if (modesFor("easy").includes("listen") || modesFor("medium").includes("listen") || !modesFor("hard").includes("listen")) fail("Listen & Bake is Hard only");
if (normalizeSettings({ level: "easy", mode: "listen" }).mode === "listen") fail("Listen & Bake allowed on Easy");
if (normalizeSettings({ level: "easy", meter: "6/8" }).meter !== "4/4") fail("Easy must be 4/4");
if (normalizeSettings({ level: "medium", meter: "6/8" }).meter !== "4/4") fail("6/8 is Hard only");
if (normalizeSettings({ rounds: 7 }).rounds !== 10 || normalizeSettings({ rounds: 15 }).rounds !== 15) fail("rounds 5/10/15");
if (menuFor("easy", "4/4").join() !== "w,h,q,qr") fail(`Easy pieces: ${menuFor("easy", "4/4")}`);
for (const p of ["ee", "hr", "wr"] as PieceId[]) if (!menuFor("medium", "4/4").includes(p)) fail(`Medium lacks ${p}`);
for (const p of ["dh", "dqe", "ssss", "e", "er"] as PieceId[]) if (!menuFor("hard", "4/4").includes(p)) fail(`Hard lacks ${p}`);
for (const p of ["dh", "dq", "eee", "dqr"] as PieceId[]) if (!menuFor("hard", "6/8").includes(p)) fail(`Hard 6/8 lacks ${p}`);
if (menuFor("medium", "3/4").includes("w") || menuFor("medium", "2/4").includes("wr")) fail("a whole note can't be offered in 3/4 or 2/4");
if (METERS["6/8"].beats !== 2) fail("6/8 is 2 big beats");
if (accuracy(9, 10) !== 0.9 || starsFor(0.9) !== 3 || starsFor(0.7) !== 2 || starsFor(0.5) !== 1 || starsFor(0.49) !== 0 || accuracy(0, 0) !== 0)
  fail("scoring");
if (Object.values(PIECES).some((p) => p.notes.length === 0)) fail("an empty piece");
if (isFull([], "4/4")) fail("an empty tray isn't full");

// --- registry, files, content ---------------------------------------------------------------------
const g = GAMES.find((x) => x.id === "beat-bakery");
if (!g) fail("Beat Bakery is not in the game registry");
else {
  if (g.skill !== "rhythm" || SKILLS[g.skill].region !== "Rhythm Valley") fail("Beat Bakery belongs in Rhythm Valley");
  if (g.generator !== null) fail("Beat Bakery is practice only (generator null: Assign soon)");
  if (g.route !== "/games/beat-bakery" || !existsSync("app/games/beat-bakery/page.tsx")) fail("route /games/beat-bakery");
  if (islandOf(g, SPOT_COUNT).island !== 0) fail("Beat Bakery should be on the first island");
}
if (existsSync("app/games/beat-bakery-mockup")) fail("the mockup page must be deleted");
const files = [
  "lib/beatBakery/music.ts",
  "components/beatBakery/BeatBakeryGame.tsx",
  "components/beatBakery/BakeryArt.tsx",
  "components/beatBakery/Notation.tsx",
  "components/beatBakery/sound.ts",
  "app/games/beat-bakery/page.tsx",
];
for (const f of files) if (/[֐-׿]|israel|hebrew/i.test(readFileSync(f, "utf8"))) fail(`${f}: not allowed content`);
if (/supabase/i.test(files.map((f) => readFileSync(f, "utf8")).join("\n"))) fail("stage 1 must not touch the database");
if (!/RotateDeviceOverlay/.test(game) || !/useShortLandscape/.test(game) || !/ExitButton/.test(game) || !/PauseButton/.test(game))
  fail("shared rules: rotate message, compact layout, Exit and Pause");

if (failures) {
  console.error(`\n${failures} problem(s) found.`);
  process.exit(1);
}
console.log(
  `✓ Beat Bakery: ${widthChecks} width checks exactly proportional in ${ALL_METERS.length} time signatures; ${trayChecks} tray drops accept only what fits; ${orders} orders and ${questions} missing-piece questions add up to the bar; ${compared} built trays judged right exactly when they sound the same; US/UK names, counting and playback timing at ${Object.keys(TEMPO_BPM).length + 2} tempos checked; registry and content checked.`
);
