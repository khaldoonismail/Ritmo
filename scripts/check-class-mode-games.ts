// Checks that the Game Library's Class Mode list (lib/classModeGames.ts)
// matches the games in public/class-mode.html: same keys, in the same
// order, with the same titles, and that every "student" link names a real
// game in lib/gameRegistry.ts.
//
//   npm run check:class-mode-games

import { readFileSync } from "node:fs";
import { CLASS_MODE_GAMES } from "../lib/classModeGames";
import { GAMES } from "../lib/gameRegistry";

const html = readFileSync(new URL("../public/class-mode.html", import.meta.url), "utf8");
const start = html.indexOf("const GAMES={");
if (start < 0) throw new Error("Could not find GAMES in public/class-mode.html");
// Top-level games are the lines "  key:{title:'…'".
const found = [...html.slice(start).matchAll(/^  (\w+):\{title:'([^']+)'/gm)].map((m) => ({ key: m[1], title: m[2] }));

const problems: string[] = [];
const ours = CLASS_MODE_GAMES.map((g) => `${g.key}:${g.title}`).join(", ");
const theirs = found.map((g) => `${g.key}:${g.title}`).join(", ");
if (ours !== theirs) problems.push(`Library list and Class Mode differ.\n  library:    ${ours}\n  class-mode: ${theirs}`);
for (const g of CLASS_MODE_GAMES)
  if (g.student && !GAMES.some((x) => x.id === g.student)) problems.push(`${g.key}: student game "${g.student}" is not in lib/gameRegistry.ts`);

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`OK: ${found.length} Class Mode games match the library list.`);
