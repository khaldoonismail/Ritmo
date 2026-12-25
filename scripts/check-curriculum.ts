// Checks public/data/curriculum.json (the year-group table): every year
// group is in exactly one band, every game key names a real game, and the
// levels are ones the games have.
//
//   npm run check:curriculum

import { readFileSync } from "node:fs";
import { BANDS, CURRICULA, YEARS, YEAR_IDS } from "../lib/curriculum";
import { CLASS_MODE_GAMES } from "../lib/classModeGames";
import { GAMES } from "../lib/gameRegistry";

const lr = readFileSync(new URL("../public/little-ritmo.html", import.meta.url), "utf8");
const lrStart = lr.indexOf("const GAMES={");
if (lrStart < 0) throw new Error("Could not find GAMES in public/little-ritmo.html");
const littleKeys = new Set([...lr.slice(lrStart).matchAll(/^  (\w+):\{title:'/gm)].map((m) => m[1]));

const problems: string[] = [];
const cm = new Set(CLASS_MODE_GAMES.map((g) => g.key));
const st = new Set(GAMES.map((g) => g.id));

for (const c of CURRICULA) {
  const years = YEARS[c.id];
  const bands = BANDS[c.id];
  if (!c.ready) continue;
  if (!years?.length || !bands?.length) {
    problems.push(`${c.id}: marked ready but has no years or bands`);
    continue;
  }
  for (const y of years) {
    if (!(YEAR_IDS as readonly string[]).includes(y.id)) problems.push(`${c.id}: year "${y.id}" is not one the database accepts (${YEAR_IDS.join(", ")})`);
    const n = bands.filter((b) => b.years.includes(y.id)).length;
    if (n !== 1) problems.push(`${c.id}: year ${y.id} is in ${n} bands (needs exactly 1)`);
  }
  for (const b of bands) {
    const at = `${c.id} ${b.years.join("/")}`;
    for (const y of b.years) if (!years.some((x) => x.id === y)) problems.push(`${at}: unknown year "${y}"`);
    if (![1, 2, 3].includes(b.level)) problems.push(`${at}: level must be 1, 2 or 3`);
    if (b.rounds !== undefined && ![4, 5, 6].includes(b.rounds)) problems.push(`${at}: Little Ritmo rounds must be 4, 5 or 6`);
    for (const k of b.classMode) if (!cm.has(k)) problems.push(`${at}: "${k}" is not a Class Mode game`);
    for (const k of b.littleRitmo) if (!littleKeys.has(k)) problems.push(`${at}: "${k}" is not a Little Ritmo game`);
    for (const k of b.student) if (!st.has(k)) problems.push(`${at}: "${k}" is not a student game`);
    for (const list of [b.classMode, b.littleRitmo, b.student])
      if (new Set(list).size !== list.length) problems.push(`${at}: a game is listed twice`);
    if (!b.classMode.length && !b.littleRitmo.length) problems.push(`${at}: no games`);
  }
}

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`OK: curriculum table checked (${CURRICULA.filter((c) => c.ready).length} ready, ${littleKeys.size} Little Ritmo games).`);
