// Checks Magic Library (Symbol Match), stage 1:
//   • every symbol has one correct meaning, and no two answer choices (or
//     two pairs in one Memory grid) ever mean the same thing
//   • UK and US note names come out right
//   • each Hear It example really demonstrates its term (p far quieter
//     than f, staccato far shorter than legato, Allegro far faster than
//     Adagio and each inside its published range, and so on)
//   • every card fits its grid at every screen size, at least 64 px, with
//     no overlap, and the meaning text fits its card
//   • spaced repetition brings missed symbols back
//   • stopping Hear It leaves no sound playing
//   • the game is registered (practice only, "Assign soon")
// Exits with code 1 and lists failures if anything is wrong.

import { FakeAudioContext, asContext, settle } from "./fake-audio";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { liveSoundCount } from "../lib/liveSounds";
import { preloadSampleSets, setReady } from "../lib/instrumentSamples";
import { SAMPLE_SETS } from "../lib/sampleSets";
import { LEVELS, SYMBOLS, byId, canMix, named, poolFor, type Level } from "../lib/magicLibrary/symbols";
import { ART } from "../components/magicLibrary/SymbolArt";
import {
  DEFAULT_SETTINGS,
  QUICK_ROUND,
  choiceCount,
  comeBack,
  makeQuestion,
  memoryDeck,
  memoryStars,
  normalizeSettings,
  pairCount,
  quickRound,
  seeded,
  speedPoints,
  starsFor,
} from "../lib/magicLibrary/game";
import { COME_BACK_AFTER, recordAnswer, toPractise, weightOf, weightedPick, type Memory } from "../lib/magicLibrary/srs";
import { EXAMPLES, HEAR_ROUND, HEAR_SETS, TEMPO_BPM, TEMPO_RANGE, exampleSeconds, hearQuestion, hearSpecsFor } from "../lib/magicLibrary/hearIt";
import { GRID_GAP, MIN_CARD, PAD, SIDE_W, STRIP_H, explainFloats, TOP_BAR, fitGrid, fitTextSize, gridShape, quickFit } from "../lib/magicLibrary/layout";
import { GAMES } from "../lib/gameRegistry";
import { HearBus } from "../components/magicLibrary/sound";

let failures = 0;
let passes = 0;
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) passes++;
  else {
    failures++;
    if (process.env.ALL || failures <= 60) console.error(`✗ ${name}${detail ? ` (${detail})` : ""}`);
  }
};
const LEVEL_KEYS: Level[] = ["easy", "medium", "hard"];

// ── The symbols ──
{
  const ids = SYMBOLS.map((s) => s.id);
  check("every symbol id is unique", new Set(ids).size === ids.length);
  for (const s of SYMBOLS) {
    check(`${s.id}: has a name, a meaning and an explanation`, !!s.name.trim() && !!s.meaning.trim() && s.explain.trim().length > 10);
    check(`${s.id}: has its engraved symbol`, s.id in ART);
    check(`${s.id}: the meaning is short enough for a card`, s.meaning.length <= 34, s.meaning);
  }
  // one correct meaning per symbol: meanings are distinct, except items
  // marked as meaning the same thing (sameAs), which never meet
  for (let i = 0; i < SYMBOLS.length; i++)
    for (let j = i + 1; j < SYMBOLS.length; j++) {
      const a = SYMBOLS[i];
      const b = SYMBOLS[j];
      const same = a.meaning.toLowerCase() === b.meaning.toLowerCase();
      if (same) check(`${a.id} and ${b.id} share a meaning only if marked sameAs`, !!a.sameAs && a.sameAs === b.sameAs);
      check(`${a.id} and ${b.id}: sameAs items can never be offered together`, !(a.sameAs && a.sameAs === b.sameAs) || !canMix(a, b));
    }
  for (const lv of LEVEL_KEYS) check(`${lv}: the pool has enough items for its grid`, poolFor(lv).length >= pairCount(lv) * 2);
}

// ── UK and US names ──
{
  const want: [string, string, string][] = [
    ["semibreve", "Semibreve", "Whole note"],
    ["minim", "Minim", "Half note"],
    ["crotchet", "Crotchet", "Quarter note"],
    ["quaver", "Quaver", "Eighth note"],
    ["semiquaver", "Semiquaver", "Sixteenth note"],
    ["crotchet-rest", "Crotchet rest", "Quarter rest"],
    ["minim-rest", "Minim rest", "Half rest"],
    ["semibreve-rest", "Semibreve rest", "Whole rest"],
    ["quaver-rest", "Quaver rest", "Eighth rest"],
  ];
  for (const [id, uk, us] of want) {
    const s = SYMBOLS.find((x) => x.id === id);
    check(`${id} exists`, !!s);
    if (!s) continue;
    check(`${id}: UK name is "${uk}"`, named(s.name, "uk") === uk, named(s.name, "uk"));
    check(`${id}: US name is "${us}"`, named(s.name, "us") === us, named(s.name, "us"));
  }
  const ukWords = /semibreve|minim|crotchet|quaver/i;
  const usWords = /whole note|half note|quarter note|eighth note|sixteenth note|whole rest|half rest|quarter rest|eighth rest/i;
  for (const s of SYMBOLS)
    for (const t of [s.name, s.meaning, s.explain]) {
      check(`${s.id}: no braces left (UK)`, !/[{}]/.test(named(t, "uk")));
      check(`${s.id}: no UK word in US style`, !ukWords.test(named(t, "us")), named(t, "us"));
      check(`${s.id}: no US word in UK style`, !usWords.test(named(t, "uk")), named(t, "uk"));
    }
}

// ── Questions and Memory decks: exactly one right answer ──
{
  for (const lv of LEVEL_KEYS) {
    for (let seed = 1; seed <= 400; seed++) {
      const rnd = seeded(seed);
      const order = quickRound(lv, {}, rnd);
      check(`${lv} seed ${seed}: a round has ${QUICK_ROUND} questions`, order.length === QUICK_ROUND);
      for (const id of order.slice(0, 3)) {
        for (const dir of ["s2m", "m2s"] as const) {
          const n = choiceCount(lv);
          const q = makeQuestion(id, lv, dir, n, rnd);
          check(`${lv} ${id}: ${n} choices`, q.choices.length === n, `${q.choices.length}`);
          check(`${lv} ${id}: the answer is among them once`, q.choices.filter((c) => c === id).length === 1);
          check(`${lv} ${id}: choices are all different`, new Set(q.choices).size === q.choices.length);
          const items = q.choices.map(byId);
          for (let i = 0; i < items.length; i++)
            for (let j = i + 1; j < items.length; j++) {
              check(`${lv} ${id}: ${items[i].id} and ${items[j].id} don't mean the same`, canMix(items[i], items[j]));
              for (const st of ["uk", "us"] as const) check(`${lv} ${id}: shown meanings differ (${st})`, named(items[i].meaning, st) !== named(items[j].meaning, st));
            }
          check(`${lv} ${id}: every choice is from the level's pool`, q.choices.every((c) => poolFor(lv).some((p) => p.id === c)));
        }
      }
      const deck = memoryDeck(lv, {}, rnd);
      check(`${lv} seed ${seed}: the deck fills the grid`, deck.length === LEVELS[lv].grid.cols * LEVELS[lv].grid.rows, `${deck.length}`);
      const pairIds = [...new Set(deck.map((c) => c.id))];
      check(`${lv} seed ${seed}: each pair is a symbol and its meaning`, pairIds.every((id) => deck.filter((c) => c.id === id && c.side === "symbol").length === 1 && deck.filter((c) => c.id === id && c.side === "meaning").length === 1));
      for (let i = 0; i < pairIds.length; i++)
        for (let j = i + 1; j < pairIds.length; j++) check(`${lv} deck: ${pairIds[i]} and ${pairIds[j]} can't be confused`, canMix(byId(pairIds[i]), byId(pairIds[j])));
    }
  }
}

// ── Hear It: each example really shows its term ──
{
  const ex = EXAMPLES;
  const avg = (id: string) => ex[id].notes.reduce((a, n) => a + n.gain, 0) / ex[id].notes.length;
  const ratio = avg("f") / avg("p");
  check("p is far quieter than f (at least 2.5×)", ratio >= 2.5, ratio.toFixed(2));
  check("p and f play the same notes at the same times", JSON.stringify(ex.p.notes.map((n) => [n.at, n.midi, n.dur])) === JSON.stringify(ex.f.notes.map((n) => [n.at, n.midi, n.dur])));
  const g = (id: string) => ex[id].notes.map((n) => n.gain);
  const cr = g("cresc-hairpin");
  const dm = g("dim-hairpin");
  check("crescendo gets louder note by note", cr.every((v, i) => i === 0 || v > cr[i - 1]));
  check("crescendo ends at least 3× louder", cr[cr.length - 1] / cr[0] >= 3, (cr[cr.length - 1] / cr[0]).toFixed(2));
  check("diminuendo gets softer note by note", dm.every((v, i) => i === 0 || v < dm[i - 1]));
  check("diminuendo ends at least 3× softer", dm[0] / dm[dm.length - 1] >= 3);
  const stac = ex.staccato.notes;
  const leg = ex.legato.notes;
  const step = (ns: typeof stac) => ns[1].at - ns[0].at;
  check("staccato notes are far shorter than legato ones (≤ 0.4×)", stac[0].dur <= 0.4 * leg[0].dur, `${stac[0].dur} vs ${leg[0].dur}`);
  check("staccato leaves clear gaps (sounds ≤ 30% of each beat)", stac.every((n) => n.dur <= 0.3 * step(stac)));
  check("legato notes join up (each lasts until the next)", leg.every((n) => n.dur >= step(leg)));
  check("staccato and legato share the same tune and beat", step(stac) === step(leg) && stac.map((n) => n.midi).join() === leg.map((n) => n.midi).join());
  const bpm = (id: string) => 60 / step(ex[id].notes);
  for (const t of ["allegro", "adagio"] as const) check(`${t} is inside its published range ${TEMPO_RANGE[t].join("–")}`, bpm(t) >= TEMPO_RANGE[t][0] && bpm(t) <= TEMPO_RANGE[t][1], bpm(t).toFixed(1));
  check("Allegro is at least 1.6× as fast as Adagio", bpm("allegro") / bpm("adagio") >= 1.6, (bpm("allegro") / bpm("adagio")).toFixed(2));
  check("the tempo marks match TEMPO_BPM", Math.abs(bpm("allegro") - TEMPO_BPM.allegro) < 0.5 && Math.abs(bpm("adagio") - TEMPO_BPM.adagio) < 0.5);
  const fer = ex.fermata.notes;
  const longest = Math.max(...fer.map((n) => n.dur));
  const others = fer.filter((n) => n.dur !== longest);
  check("fermata: one note is held", fer.filter((n) => n.dur === longest).length === 1);
  check("fermata: held at least 2.5× the others", others.every((n) => longest >= 2.5 * n.dur), `${longest} vs ${Math.max(...others.map((n) => n.dur))}`);
  const held = fer.findIndex((n) => n.dur === longest);
  check("fermata: the next note waits until the held one ends", fer[held + 1].at >= fer[held].at + fer[held].dur);
  const ac = g("accent");
  const top = ac.indexOf(Math.max(...ac));
  check("accent: one note stands out", ac.filter((v) => v === ac[top]).length === 1);
  check("accent: at least 2× as loud as every other note", ac.every((v, i) => i === top || ac[top] >= 2 * v), ac.map((v) => v.toFixed(2)).join(" "));
  check("accent: not the first note (so it's heard against the others)", top > 0);
  for (const [id, e] of Object.entries(ex)) {
    check(`${id}: plays on a real recording set`, e.set in SAMPLE_SETS && HEAR_SETS.includes(e.set));
    check(`${id}: is a real symbol`, SYMBOLS.some((s) => s.id === id));
    check(`${id}: lasts under 10 seconds`, exampleSeconds(e) < 10, exampleSeconds(e).toFixed(2));
    check(`${id}: no note overlaps the next (one clear line)`, e.notes.every((n, i) => i === 0 || n.at >= e.notes[i - 1].at));
  }
  for (const lv of LEVEL_KEYS) {
    const specs = hearSpecsFor(lv);
    check(`${lv}: Hear It has examples`, specs.length >= 4);
    for (let seed = 1; seed <= 50; seed++)
      for (const sp of specs) {
        const q = hearQuestion(sp.id, lv, seeded(seed));
        check(`${lv} hear ${sp.id}: the answer is among the choices`, q.choices.includes(q.answer));
        check(`${lv} hear ${sp.id}: 2–3 different choices`, q.choices.length >= 2 && q.choices.length <= 3 && new Set(q.choices).size === q.choices.length);
        check(`${lv} hear ${sp.id}: each choice has its own example`, q.choices.every((c) => c in EXAMPLES));
      }
  }
  check("a Hear It round is 8", HEAR_ROUND === 8);
}

// ── Every card fits its grid, at every screen size ──
type Kind = "phone landscape" | "tablet landscape" | "tablet portrait" | "projector";
const sizes: [Kind, number, number][] = [];
// phones on their side: 360 to 500 px tall (every current phone; the old 4-inch 320 is not covered, as in the other games)
for (let w = 640; w <= 960; w += 16) for (let h = 360; h <= 500; h += 10) if (w > h * 1.3) sizes.push(["phone landscape", w, h]);
for (let w = 900; w <= 1600; w += 25) for (let h = 600; h <= 1100; h += 25) if (w > h && h > 500 && w < 1600) sizes.push(["tablet landscape", w, h]);
for (let w = 600; w <= 1100; w += 25) for (let h = 900; h <= 1400; h += 25) if (h > w) sizes.push(["tablet portrait", w, h]);
// projectors and big screens: 4:3 to 21:9
for (let w = 1024; w <= 2560; w += 64) for (let h = 576; h <= 1440; h += 48) if (w > h && w / h <= 2.4) sizes.push(["projector", w, h]);

// The play area beside the owl, as MagicLibraryGame lays it out.
function area(kind: Kind, w: number, h: number) {
  const k = kind === "phone landscape" ? "compact" : kind === "projector" ? "class" : "normal";
  const side = k === "class" ? SIDE_W.class : k === "compact" ? SIDE_W.compact : kind === "tablet portrait" ? SIDE_W.portrait : SIDE_W.normal;
  const p = PAD[k];
  return { k, W: w - 2 * p.x - side - p.gap, H: h - TOP_BAR[k] - p.bottom };
}
const overlapFree = (cols: number, rows: number, cw: number, ch: number, gap: number) => {
  // cards laid on a grid with a gap ≥ 0 never overlap; also check the boxes
  const boxes: [number, number, number, number][] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) boxes.push([c * (cw + gap), r * (ch + gap), c * (cw + gap) + cw, r * (ch + gap) + ch]);
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const [a, b] = [boxes[i], boxes[j]];
      if (a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]) return false;
    }
  return true;
};
const longestMeaning = (lv: Level) =>
  poolFor(lv)
    .flatMap((s) => [named(s.meaning, "uk"), named(s.meaning, "us")])
    .sort((a, b) => b.length - a.length);
let smallest = { at: "", card: 999 };
for (const [kind, w, h] of sizes) {
  const { k, W, H } = area(kind, w, h);
  const portrait = kind === "tablet portrait";
  const klass = k === "class";
  const compact = k === "compact";
  for (const lv of LEVEL_KEYS) {
    const shape = gridShape(LEVELS[lv].grid, portrait);
    const gap = compact ? GRID_GAP.compact : GRID_GAP.normal;
    for (const explain of [false, true]) {
      // phones and short projectors: the explanation floats over the cards, so the grid keeps its size
      const strip = explain && !explainFloats(compact, klass, H) ? (klass ? STRIP_H.class : STRIP_H.normal) : 0;
      const f = fitGrid(W, H - strip, shape.cols, shape.rows, gap);
      const at = `${kind} ${w}×${h} ${lv}${explain ? " +explanation" : ""}`;
      check(`${at}: cards at least ${MIN_CARD} px`, f.w >= MIN_CARD && f.h >= MIN_CARD, `${f.w}×${f.h}`);
      check(`${at}: the grid fits its area`, f.width <= W + 0.01 && f.height <= H - strip + 0.01, `${f.width}×${f.height} in ${W.toFixed(0)}×${(H - strip).toFixed(0)}`);
      check(`${at}: no two cards overlap`, overlapFree(shape.cols, shape.rows, f.w, f.h, f.gap));
      if (Math.min(f.w, f.h) < smallest.card) smallest = { at, card: Math.min(f.w, f.h) };
      // the meaning text fits (as MeaningFace sizes it: card less its padding)
      for (const text of longestMeaning(lv).slice(0, 6)) {
        const t = fitTextSize(text, f.w - 18, f.h - 16, klass ? 46 : 24);
        check(`${at}: "${text}" fits its card`, t.fits, `${f.w}×${f.h}`);
        check(`${at}: "${text}" is readable (≥ ${klass ? 18 : 12} px)`, t.fs >= (klass ? 18 : 12), `${t.fs}px`);
      }
    }
    // Quick Match and Speed Shelf
    for (const explain of [false, true])
      for (const symbolAnswers of [false, true]) {
        const n = choiceCount(lv);
        const q = quickFit(W, H, { compact, klass, portrait, explain, symbolAnswers, choices: n });
        const at = `${kind} ${w}×${h} ${lv} quick${symbolAnswers ? " (symbols)" : ""}${explain ? " +explanation" : ""}`;
        check(`${at}: answer cards at least ${MIN_CARD} px`, q.ansW >= MIN_CARD && q.ansH >= MIN_CARD, `${q.ansW}×${q.ansH}`);
        check(`${at}: the question card at least ${MIN_CARD} px`, q.qW >= MIN_CARD && q.qH >= MIN_CARD, `${q.qW}×${q.qH}`);
        check(`${at}: everything fits the area`, q.height <= H + 0.5 && q.width <= W + 0.5, `${q.width.toFixed(0)}×${q.height.toFixed(0)} in ${W.toFixed(0)}×${H.toFixed(0)}`);
        if (!symbolAnswers)
          for (const text of longestMeaning(lv).slice(0, 6)) {
            const t = fitTextSize(text, q.ansW - 18, q.ansH - 16, klass ? 46 : 24);
            check(`${at}: "${text}" fits its answer card`, t.fits, `${q.ansW}×${q.ansH}`);
          }
      }
  }
}

// ── Spaced repetition ──
{
  let mem: Memory = {};
  for (let i = 0; i < 4; i++) mem = recordAnswer(mem, "fermata", true);
  const before = weightOf(mem, "fermata");
  mem = recordAnswer(mem, "fermata", false);
  check("a miss puts the symbol back in the first box", mem.fermata?.box === 0);
  check("a missed symbol weighs more than a known one", weightOf(mem, "fermata") > before);
  check("a missed symbol weighs more than a new one", weightOf(mem, "fermata") > weightOf(mem, "presto"));
  check("a missed symbol is on the practise list", toPractise(mem).includes("fermata"));
  const order = ["a", "b", "c", "d", "e", "f", "g", "h"];
  const back = comeBack(order, 1, "b");
  check(`a miss comes back ${COME_BACK_AFTER} questions later in the round`, back[1 + COME_BACK_AFTER] === "b");
  check("near the end of a round, nothing is overwritten past the end", comeBack(order, 6, "g").join() === order.join());
  // missed items are picked far more often
  const ids = poolFor("medium").map((s) => s.id);
  let missedMem: Memory = {};
  for (const id of ids) missedMem = recordAnswer(recordAnswer(recordAnswer(missedMem, id, true), id, true), id, true);
  missedMem = recordAnswer(missedMem, "staccato", false);
  let hits = 0;
  const N = 2000;
  for (let seed = 1; seed <= N; seed++) if (weightedPick(missedMem, ids, 4, seeded(seed)).includes("staccato")) hits++;
  const fair = 4 / ids.length;
  check("a missed symbol comes back far more often than the others (≥ 2.5×)", hits / N >= 2.5 * fair, `${((100 * hits) / N).toFixed(1)}% vs fair ${(100 * fair).toFixed(1)}%`);
  let inRound = 0;
  for (let seed = 1; seed <= 500; seed++) if (quickRound("medium", missedMem, seeded(seed)).includes("staccato")) inRound++;
  check("a missed symbol is in most Quick Match rounds", inRound / 500 >= 0.6, `${inRound / 5}%`);
  let inDeck = 0;
  for (let seed = 1; seed <= 500; seed++) if (memoryDeck("medium", missedMem, seeded(seed)).some((c) => c.id === "staccato")) inDeck++;
  const deckFair = pairCount("medium") / ids.length;
  check("a missed symbol is in Memory decks far more often than the others (≥ 3×)", inDeck / 500 >= 3 * deckFair, `${inDeck / 5}% vs fair ${(100 * deckFair).toFixed(1)}%`);
}

// ── Settings and scoring ──
{
  check("defaults are kept", JSON.stringify(normalizeSettings({})) === JSON.stringify(DEFAULT_SETTINGS));
  check("a bad mode falls back", normalizeSettings({ mode: "x" as never }).mode === "pairs");
  check("a bad level falls back", normalizeSettings({ level: "x" as never }).level === "easy");
  check("names are uk or us", normalizeSettings({ names: "fr" as never }).names === "uk");
  check("Speed Shelf isn't offered in Class mode", normalizeSettings({ place: "class", mode: "speed" }).mode !== "speed");
  check("stars by accuracy", starsFor(100) === 3 && starsFor(90) === 3 && starsFor(75) === 2 && starsFor(30) === 1 && starsFor(0) === 0);
  check("Memory stars", memoryStars(70) === 3 && memoryStars(45) === 2 && memoryStars(10) === 1);
  check("Speed points grow with a streak, up to 20", speedPoints(1) === 10 && speedPoints(3) === 14 && speedPoints(50) === 20);
}

// ── Registry: practice only, "Assign soon" ──
{
  const g = GAMES.find((x) => x.id === "magic-library");
  check("Magic Library is registered", !!g);
  if (g) {
    check("it's a reading (Note Beach) game", g.skill === "reading");
    check("it can't be assigned yet (no generator)", g.generator === null);
    check("its route exists", existsSync(path.join(process.cwd(), "app", ...(g.route ?? "").split("/").filter(Boolean), "page.tsx")));
    check("never claims exam-board endorsement", !/endorse|approved by|official|ABRSM|Trinity|RSL/i.test(`${g.description} ${g.teaches}`));
  }
}

// ── No Hebrew or Israeli content anywhere in the game ──
{
  const files = [
    ...["lib/magicLibrary", "components/magicLibrary"].flatMap((d) => readdirSync(d).map((f) => path.join(d, f))),
    "app/games/magic-library/page.tsx",
  ];
  for (const f of files) check(`${f}: no Hebrew or Israeli content`, !/[֐-׿]|israel|hebrew/i.test(readFileSync(f, "utf8")));
  // and no crescent-and-star shape left on the card back or the window
  const art = readFileSync("components/magicLibrary/LibraryArt.tsx", "utf8");
  check("no crescent moon in the library art", !/crescent/i.test(art.replace(/\/\/.*$/gm, "").replace(/\{\/\*[\s\S]*?\*\/\}/g, "")));
}

// ── Hear It's sound stops at once ──
async function sound() {
  preloadSampleSets(HEAR_SETS);
  await settle();
  await settle();
  check("the recordings loaded", HEAR_SETS.every((id) => setReady(id)));
  for (const id of Object.keys(EXAMPLES)) {
    const c = new FakeAudioContext();
    const bus = new HearBus(asContext(c));
    bus.play(EXAMPLES[id]);
    c.advance(0.3);
    check(`${id}: sounds are playing`, bus.liveCount > 0);
    bus.cancel();
    check(`${id}: zero sounds right after stopping`, bus.liveCount === 0 && liveSoundCount() === 0, `${bus.liveCount} / ${liveSoundCount()}`);
    c.advance(c.currentTime + 0.1);
    check(`${id}: every source has ended 0.1 s later`, c.unfinished().length === 0, `${c.unfinished().length}`);
    bus.play(EXAMPLES[id]);
    check(`${id}: a stopped bus plays nothing more`, bus.liveCount === 0 && c.unfinished().length === 0);
  }
}

sound().then(() => {
  console.log(`Magic Library: ${passes} checks passed, ${failures} failed (${sizes.length} screen sizes; smallest card ${smallest.card} px at ${smallest.at}).`);
  if (failures) process.exit(1);
});
