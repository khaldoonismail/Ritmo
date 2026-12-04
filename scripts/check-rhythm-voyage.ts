// Checks Rhythm Voyage's rhythms and rules (lib/rhythmVoyage):
//   * every cycle's length matches its time signature, its counted beats
//     add up to the cycle, and every hit sits on a step of the grid;
//   * every pattern matches its published source (lib/rhythmVoyage/sources.ts,
//     the notation copied from MaqamWorld, the Middle Eastern Rhythms FAQ,
//     Wikipedia and the books it cites), and the taiko and tabla syllables
//     match the source word for word;
//   * the timing windows are right at several tempos: never wider than the
//     level's window, under 45 % of the gap to the next hit, never
//     overlapping, and a tap right on every hit is Perfect;
//   * every rhythm and every sound has a credit, listed on the Credits page;
//   * the levels, modes and settings follow the brief, and the game is on
//     Music Island (Rhythm Valley) as practice-only;
//   * no Hebrew or Israeli content anywhere in the game's files.
//
//   npm run check:rhythm-voyage

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  LEVEL_ORDER,
  MODES,
  PLAY_ALONG_CYCLES,
  RHYTHMS,
  ROUND_CHOICES,
  STOPS,
  WINDOWS,
  beatStarts,
  countInBeats,
  hitWindows,
  hitsOf,
  judgeTap,
  modeOpen,
  nameChoices,
  normalizeSettings,
  rhythmsUpTo,
  stepSeconds,
  tempoRange,
} from "../lib/rhythmVoyage/rhythms";
import { SOURCES, bolWords, kuchiWords, parseSource, sourceById } from "../lib/rhythmVoyage/sources";
import { BACKINGS, SOUNDS } from "../lib/rhythmVoyage/sounds";
import { VOYAGE_CREDITS, VOYAGE_SOUNDS } from "../lib/rhythmVoyage/credits";
import { normalizePassport, recordStars, isStamped } from "../lib/rhythmVoyage/passport";
import { GAMES } from "../lib/gameRegistry";
import { placeLabel } from "../components/rhythmVoyage/Circle";

let failures = 0;
const fail = (msg: string) => {
  failures++;
  console.error(`✗ ${msg}`);
};

// ---- the brief's rhythm list --------------------------------------------------------------
const BRIEF: Record<string, string[]> = {
  easy: ["maqsum", "baladi", "clave", "rock"],
  medium: ["saidi", "malfuf", "khaliji", "ayyub", "samba", "habanera", "tango", "onedrop", "taiko"],
  hard: ["karsilama", "samai", "bell", "teental"],
};
for (const [level, ids] of Object.entries(BRIEF))
  for (const id of ids) {
    const r = RHYTHMS.find((x) => x.id === id);
    if (!r) fail(`${id}: missing`);
    else if (r.level !== level) fail(`${id}: level ${r.level}, expected ${level}`);
  }
if (RHYTHMS.length !== 17) fail(`expected 17 rhythms, found ${RHYTHMS.length}`);
if (new Set(RHYTHMS.map((r) => r.id)).size !== RHYTHMS.length) fail("rhythm ids repeat");
if (RHYTHMS.find((r) => r.id === "habanera")?.stop !== "cuba") fail("Habanera must be in Cuba");
if (RHYTHMS.find((r) => r.id === "tango")?.stop !== "argentina") fail("Tango must be in Argentina");

// ---- metre, grid and counting ----------------------------------------------------------------
for (const r of RHYTHMS) {
  const [num, den] = r.meter;
  // steps per bar = num × (unit / den)
  const perBar = (num * r.unit) / den;
  if (!Number.isInteger(perBar)) fail(`${r.id}: ${num}/${den} doesn't fit a 1/${r.unit} grid`);
  if (r.pattern.length !== perBar * r.bars) fail(`${r.id}: ${r.pattern.length} steps, but ${r.bars} bar(s) of ${num}/${den} in 1/${r.unit} = ${perBar * r.bars}`);
  if (!/^[DTtX-]+$/.test(r.pattern)) fail(`${r.id}: unknown stroke in "${r.pattern}"`);
  if (/X/.test(r.pattern) && /[DTt]/.test(r.pattern)) fail(`${r.id}: mixes one-voice X with Dum/Tak`);
  const sum = r.groups.reduce((a, b) => a + b, 0);
  if (sum !== r.pattern.length) fail(`${r.id}: counted beats add to ${sum}, cycle has ${r.pattern.length} steps`);
  if (r.groups.some((g) => g <= 0 || !Number.isInteger(g))) fail(`${r.id}: bad beat group`);
  const hits = hitsOf(r);
  if (hits.length < 2) fail(`${r.id}: fewer than 2 hits`);
  if (!hits.length || hits[0].step !== 0) fail(`${r.id}: the cycle doesn't start on a hit`);
  for (const h of hits) if (!Number.isInteger(h.step) || h.step < 0 || h.step >= r.pattern.length) fail(`${r.id}: hit off the grid at ${h.step}`);
  if (beatStarts(r).length !== r.groups.length) fail(`${r.id}: beat starts`);
  if (![3, 4].includes(countInBeats(r))) fail(`${r.id}: count-in of ${countInBeats(r)}`);
  if (!(r.stepsPerBeat > 0)) fail(`${r.id}: stepsPerBeat`);
  if (r.bpm < 40 || r.bpm > 200) fail(`${r.id}: tempo ${r.bpm}`);
  for (const h of hits) if (!h.word) fail(`${r.id}: hit ${h.index} has no syllable`);
  if (r.sayEach && r.sayEach.length !== hits.length) fail(`${r.id}: ${r.sayEach.length} syllables for ${hits.length} hits`);
  if (!r.original || !r.instrument || !r.fact) fail(`${r.id}: missing original name, instrument or fact`);
  if (r.fact.length > 220) fail(`${r.id}: fact too long for kids (${r.fact.length} chars)`);
  if (!STOPS.some((s) => s.id === r.stop)) fail(`${r.id}: unknown stop ${r.stop}`);
}

// ---- each pattern against its published source --------------------------------------------
for (const r of RHYTHMS) {
  const s = sourceById(r.source);
  if (!s) {
    fail(`${r.id}: no source "${r.source}"`);
    continue;
  }
  if (!/^https:\/\//.test(s.url)) fail(`${r.id}: source has no https link`);
  let parsed = "";
  try {
    parsed = parseSource(s);
  } catch (e) {
    fail(`${r.id}: can't read the source (${(e as Error).message})`);
    continue;
  }
  // Ghost (soft) strokes count as the same drum as their source stroke.
  const norm = (p: string) => p.replace(/t/g, "T");
  if (norm(parsed) !== norm(r.pattern)) fail(`${r.id}: pattern ${r.pattern} ≠ source ${parsed} (${s.title})`);
  else console.log(`✓ ${r.name.padEnd(22)} ${r.pattern.padEnd(18)} = ${s.title}`);
  if (s.format === "kuchi") {
    const words = kuchiWords(s);
    if (JSON.stringify(words) !== JSON.stringify(r.sayEach)) fail(`${r.id}: syllables ${r.sayEach?.join(" ")} ≠ source ${words.join(" ")}`);
  }
  if (s.format === "bols") {
    const words = bolWords(s);
    if (JSON.stringify(words) !== JSON.stringify(r.sayEach)) fail(`${r.id}: bols ${r.sayEach?.join(" ")} ≠ source ${words.join(" ")}`);
  }
}
for (const s of SOURCES) if (!RHYTHMS.some((r) => r.source === s.id)) fail(`source ${s.id} isn't used by any rhythm`);

// ---- timing windows at several tempos ------------------------------------------------------
for (const r of RHYTHMS) {
  const { min, max } = tempoRange(r);
  for (const bpm of [min, Math.round((min + r.bpm) / 2), r.bpm, max]) {
    const sp = stepSeconds(r, bpm);
    const hits = hitsOf(r);
    const cyc = r.pattern.length * sp;
    for (const level of LEVEL_ORDER) {
      const wins = hitWindows(r, bpm, level);
      wins.forEach((w, i) => {
        if (w.good > WINDOWS[level].good + 1e-9 || w.perfect > WINDOWS[level].perfect + 1e-9) fail(`${r.id} @${bpm} ${level}: window wider than the level's`);
        if (w.perfect > w.good) fail(`${r.id} @${bpm} ${level}: perfect wider than good`);
        const j = (i + 1) % hits.length;
        const gap = ((hits[j].step - hits[i].step + r.pattern.length) % r.pattern.length || r.pattern.length) * sp;
        if (w.good > 0.45 * gap + 1e-9) fail(`${r.id} @${bpm} ${level}: hit ${i} window ${w.good.toFixed(3)} over 45% of ${gap.toFixed(3)} s`);
        if (w.good + wins[j].good >= gap - 1e-9 && hits.length > 1) fail(`${r.id} @${bpm} ${level}: windows of hits ${i} and ${j} overlap`);
      });
      // a tap right on each hit is Perfect on the right drum, a tap mid-gap is extra or ignored
      const done = hits.map(() => false);
      hits.forEach((h, i) => {
        const lane = h.lane === "high" ? "high" : "low";
        const res = judgeTap(r, bpm, level, h.step * sp, lane, done);
        if (res.kind !== "hit" || res.hit !== i || res.rating !== "perfect") fail(`${r.id} @${bpm} ${level}: an exact tap on hit ${i} isn't Perfect`);
        else done[i] = true;
        if (h.lane !== "one") {
          const wrong = judgeTap(r, bpm, level, h.step * sp, lane === "low" ? "high" : "low", hits.map((_, k) => k !== i));
          if (wrong.kind !== "hit" || wrong.rating !== "miss" || !wrong.wrongDrum) fail(`${r.id} @${bpm} ${level}: the wrong drum on hit ${i} isn't a miss`);
        }
      });
      const late = judgeTap(r, bpm, level, hits[0].step * sp + wins[0].good * 0.99, "low", hits.map(() => false));
      if (late.kind !== "hit" || late.rating === "perfect") fail(`${r.id} @${bpm} ${level}: a tap at the window's edge should be Good`);
      if (judgeTap(r, bpm, level, cyc + 1, "low", hits.map(() => false)).kind !== "ignore") fail(`${r.id} @${bpm} ${level}: a tap after the cycle isn't ignored`);
    }
  }
}

// ---- credits ----------------------------------------------------------------------------------
for (const r of RHYTHMS) {
  const c = VOYAGE_CREDITS.find((x) => x.rhythm === r.name);
  if (!c || !c.source || !c.url) fail(`${r.id}: no credit`);
}
const sounds = new Set(RHYTHMS.map((r) => r.sound));
for (const id of sounds) {
  const s = SOUNDS[id];
  if (!s?.credit) fail(`sound ${id}: no credit`);
  else if (!VOYAGE_SOUNDS.some((v) => v.name === s.name && v.credit === s.credit)) fail(`sound ${id}: not on the credits list`);
}
for (const st of STOPS) if (!BACKINGS[st.id]?.credit) fail(`backing for ${st.id}: no credit`);
const creditsPage = readFileSync("app/credits/page.tsx", "utf8");
if (!/VOYAGE_CREDITS/.test(creditsPage) || !/VOYAGE_SOUNDS/.test(creditsPage)) fail("the Credits page doesn't list Rhythm Voyage");

// ---- levels, modes, settings, passport ---------------------------------------------------
if (rhythmsUpTo("easy").length !== 4 || rhythmsUpTo("medium").length !== 13 || rhythmsUpTo("hard").length !== 17) fail("levels don't add rhythms as the brief says");
if (modeOpen("name", "easy") || !modeOpen("name", "medium") || !modeOpen("name", "hard")) fail("Name that Rhythm must be Medium and Hard only");
if (MODES.join() !== "learn,echo,play,name") fail(`modes ${MODES.join()}`);
if (PLAY_ALONG_CYCLES !== 8) fail("Play Along must be 8 cycles");
if (ROUND_CHOICES.join() !== "5,10,15") fail("rounds must be 5, 10 or 15");
const d = normalizeSettings({ rounds: 7 as never, level: "x" as never });
if (!ROUND_CHOICES.includes(d.rounds) || !LEVEL_ORDER.includes(d.level)) fail("normalizeSettings lets bad values through");
for (const level of ["medium", "hard"] as const)
  for (const r of rhythmsUpTo(level)) {
    let seed = 1;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const ch = nameChoices(r, level, rnd);
    if (!ch.some((x) => x.id === r.id)) fail(`name it: ${r.id} missing from its own choices`);
    if (new Set(ch.map((x) => x.id)).size !== ch.length || ch.length < 3) fail(`name it: ${r.id} has ${ch.length} choices`);
    if (ch.some((x) => !rhythmsUpTo(level).includes(x))) fail(`name it: ${r.id} offers a locked rhythm`);
  }
let pp = normalizePassport({ junk: 1 });
pp = recordStars(pp, "maqsum", "echo", 3).passport;
if (isStamped(pp, "maqsum")) fail("passport: stamped after Echo alone");
const st = recordStars(pp, "maqsum", "play", 3);
if (!st.stamped || !isStamped(st.passport, "maqsum")) fail("passport: no stamp after 3 stars in Echo and Play Along");

// ---- hit labels on the rhythm circle: never over a hit circle, a dot or the centre text --
// (the same geometry as RhythmCircle: ring at 0.34 × size, dots at 0.118 × size inside it)
{
  let checked = 0;
  for (const r of RHYTHMS)
    for (const size of [230, 300, 420, 520, 760]) {
      const n = r.pattern.length;
      const R = size * 0.34;
      const hitR = Math.min(size * 0.078, ((Math.PI * R) / n) * 0.95);
      const dotR = Math.max(7, size * 0.03);
      const pt = (p: number, rad: number) => {
        const a = (p / n) * Math.PI * 2 - Math.PI / 2;
        return [size / 2 + Math.cos(a) * rad, size / 2 + Math.sin(a) * rad];
      };
      const hits = hitsOf(r);
      for (const label of ["Perfect", "Early", "Late", "Missed", "Use Dum"]) {
        const marks = hits.map((h, i) => ({ step: h.step + ((i % 3) - 1) * 0.25, rating: "perfect" as const, label }));
        for (let k = 1; k <= marks.length; k++) {
          const shown = marks.slice(0, k);
          const { lx, ly, fsz, m } = placeLabel(shown, size, pt, R, hits.map((h) => h.step), hitR, dotR);
          const w = (fsz * 0.6 * m.label.length) / 2 + 2;
          const hh = fsz * 0.6;
          const box = { x0: lx - w, x1: lx + w, y0: ly - hh, y1: ly + hh };
          const hitsBox = (x: number, y: number, rr: number) => box.x0 < x + rr && box.x1 > x - rr && box.y0 < y + rr && box.y1 > y - rr;
          const c = size / 2;
          const clash =
            hits.some((h) => hitsBox(pt(h.step, R)[0], pt(h.step, R)[1], hitR)) ||
            shown.some((d) => hitsBox(pt(d.step, R - size * 0.118)[0], pt(d.step, R - size * 0.118)[1], dotR)) ||
            (box.x0 < c + size * 0.2 && box.x1 > c - size * 0.2 && box.y0 < c + size * 0.095 && box.y1 > c - size * 0.095) ||
            box.x0 < 0 || box.y0 < 0 || box.x1 > size || box.y1 > size;
          if (clash) fail(`${r.id} @${size}px: the "${label}" label of hit ${k - 1} overlaps a hit circle, a dot or the centre`);
          checked++;
        }
      }
    }
  console.log(`✓ ${checked} hit labels placed clear of hit circles, dots and the centre text`);
}

// ---- Music Island ----------------------------------------------------------------------------
const g = GAMES.find((x) => x.id === "rhythm-voyage");
if (!g) fail("not in lib/gameRegistry.ts");
else {
  if (g.skill !== "rhythm") fail("not in Rhythm Valley");
  if (g.generator !== null) fail("must be practice-only (Assign soon)");
  if (g.route !== "/games/rhythm-voyage") fail(`route ${g.route}`);
}

// ---- no Hebrew or Israeli content ----------------------------------------------------------
const files: string[] = [];
const walk = (p: string) => {
  for (const f of readdirSync(p)) {
    const q = join(p, f);
    if (statSync(q).isDirectory()) walk(q);
    else if (/\.(ts|tsx)$/.test(q)) files.push(q);
  }
};
["lib/rhythmVoyage", "components/rhythmVoyage", "app/games/rhythm-voyage"].forEach(walk);
for (const f of files) {
  const text = readFileSync(f, "utf8");
  if (/[֐-׿יִ-ﭏ]/.test(text)) fail(`${f}: Hebrew characters`);
  const bad = /\b(israel\w*|hebrew|jerusalem|tel aviv|klezmer|hora)\b/i.exec(text);
  if (bad) fail(`${f}: mentions ${bad[0]}`);
}
for (const r of RHYTHMS) if (["he", "iw"].includes(r.originalLang as string)) fail(`${r.id}: Hebrew name`);

if (failures) {
  console.error(`\n${failures} problem(s) in Rhythm Voyage`);
  process.exit(1);
}
console.log(`\n✓ Rhythm Voyage: ${RHYTHMS.length} rhythms match their sources, windows OK at 4 tempos × 3 levels, all credited, ${files.length} files clean`);
