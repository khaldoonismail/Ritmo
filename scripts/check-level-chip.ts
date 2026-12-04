// Automated check for the level chip on the game screen
// (components/LevelChip.tsx):
//
//   npm run check:level-chip
//
//   * all 14 games show the shared level chip in their top bar, wired to
//     their own level, with "is a round going?" (so a change mid-round asks
//     "Start again at …?" first) and the pause menu still offering
//     "Change level or game" / the game's change-settings button;
//   * every free-play page passes a level handler that starts the game again
//     at the new level, so its chip is a working "Hard ▾" picker;
//   * homework is locked: the assignment players never pass a level
//     handler, so the chip shows 🔒 and "Your teacher chose this level";
//   * Team Battle (the teacher controls it) has no level chip;
//   * the chip itself: "Hard ▾" (a button that opens the picker) when it can
//     change, "🔒 Hard" with the teacher's note when it can't, a big enough
//     tap target, and the game's own level names;
//   * nothing Hebrew or Israeli.

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";

let failures = 0;
const fail = (m: string) => {
  failures++;
  console.error("✗ " + m);
};
const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

// --- every game ------------------------------------------------------------------------
// [name, game screen, free-play page(s)]
const GAMES: [string, string, string][] = [
  ["Note Reading", "app/student/game/[assignmentId]/GamePlayer.tsx", "app/games/note-reading/page.tsx"],
  ["Note Runner", "components/noteRunner/NoteRunnerGame.tsx", "app/games/note-runner/page.tsx"],
  ["Up or Down", "components/upOrDown/UpOrDownGame.tsx", "app/games/up-or-down/page.tsx"],
  ["Piano Hop", "components/pianoHop/PianoHopGame.tsx", "app/games/piano-hop/page.tsx"],
  ["Happy or Sad", "components/happyOrSad/HappyOrSadGame.tsx", "app/games/happy-or-sad/page.tsx"],
  ["Rhythm Jump", "components/rhythmJump/RhythmJumpGame.tsx", "app/games/rhythm-jump/page.tsx"],
  ["Music Train", "components/musicTrain/MusicTrainGame.tsx", "app/games/fast-or-slow/page.tsx"],
  ["Sleepy Town", "components/loudOrSoft/SleepyTownGame.tsx", "app/games/loud-or-soft/page.tsx"],
  ["Bell Tree", "components/bellTree/BellTreeGame.tsx", "app/games/bell-tree/page.tsx"],
  ["Sound Garden", "components/soundGarden/SoundGardenGame.tsx", "app/games/sound-garden/page.tsx"],
  ["Beat Bakery", "components/beatBakery/BeatBakeryGame.tsx", "app/games/beat-bakery/page.tsx"],
  ["Rhythm Circus", "components/rhythmCircus/RhythmCircusGame.tsx", "app/games/rhythm-circus/page.tsx"],
  ["Rainbow Stage", "components/rainbowStage/RainbowStageGame.tsx", "app/games/rainbow-stage/page.tsx"],
  ["Rhythm Voyage", "components/rhythmVoyage/RhythmVoyageGame.tsx", "app/games/rhythm-voyage/page.tsx"],
];
if (GAMES.length !== 14) fail(`expected 14 games, found ${GAMES.length}`);

// The <LevelChip … /> elements in a file, as text.
function chips(src: string): string[] {
  const out: string[] = [];
  let i = src.indexOf("<LevelChip");
  while (i >= 0) {
    const end = src.indexOf("/>", i);
    out.push(src.slice(i, end + 2));
    i = src.indexOf("<LevelChip", end);
  }
  return out;
}

for (const [name, screen, page] of GAMES) {
  const src = read(screen);
  if (!/import \{[^}]*\bLevelChip\b[^}]*\} from "@\/components\/LevelChip"/.test(src)) fail(`${name}: doesn't import the shared LevelChip`);
  const found = chips(src);
  if (found.length === 0) fail(`${name}: no <LevelChip> on the game screen`);
  for (const c of found) {
    if (!/\boptions=\{/.test(c)) fail(`${name}: the chip has no level options`);
    if (!/\bvalue=\{/.test(c)) fail(`${name}: the chip doesn't show the game's level`);
    if (!/\bonChange=\{(onLevel|level\.onChange)\}/.test(c)) fail(`${name}: the chip isn't wired to the level handler (onChange={onLevel})`);
    if (!/\binRound=\{/.test(c)) fail(`${name}: the chip doesn't know when a round is going (inRound)`);
    if (/\blocked(=|\s|\/)/.test(c)) fail(`${name}: the chip is locked outright (only a missing handler locks it)`);
  }
  // The pause / end menu still leads to the settings.
  if (!/Change level or game|onChangeSettings|practice\.onChangeSettings|onSettings/.test(src)) fail(`${name}: lost its "Change level or game" way out`);

  const p = read(page);
  if (!/\bonLevel=\{|level=\{\{[^}]*onChange:/.test(p)) fail(`${name}: ${page} doesn't pass a level handler, so the chip would be locked in free play`);
}

// --- homework: the teacher's level is locked --------------------------------------------
const ASSIGNMENT_PLAYERS = [
  "app/student/game/[assignmentId]/SharedGamePlayer.tsx",
  "app/student/game/[assignmentId]/RunnerPlayer.tsx",
  "app/student/game/[assignmentId]/page.tsx",
];
for (const f of ASSIGNMENT_PLAYERS) {
  const src = read(f);
  if (/\bonLevel\b/.test(src)) fail(`${f}: passes a level handler, so homework's level isn't locked`);
  if (/level=\{\{[^}]*onChange/.test(src)) fail(`${f}: gives Note Reading homework a level handler`);
}
const assignmentPage = read("app/student/game/[assignmentId]/page.tsx");
if (!/level=\{game\.generator === NOTE_READING_GENERATOR \? \{ value:/.test(assignmentPage)) fail("Note Reading homework doesn't show its (locked) level chip");
// Every game the assignment players show is one of the games above (so it has the chip).
const shared = read("app/student/game/[assignmentId]/SharedGamePlayer.tsx") + read("app/student/game/[assignmentId]/RunnerPlayer.tsx");
for (const m of shared.matchAll(/import\("@\/components\/(\w+)\/(\w+Game)"\)/g)) {
  const path = `components/${m[1]}/${m[2]}.tsx`;
  if (!GAMES.some(([, s]) => s === path)) fail(`homework plays ${path}, which isn't checked for the level chip`);
}

// --- Team Battle: the teacher controls it ------------------------------------------------
function walk(dir: string): string[] {
  return readdirSync(join(__dirname, "..", dir)).flatMap((n) => {
    const p = `${dir}/${n}`;
    return statSync(join(__dirname, "..", p)).isDirectory() ? walk(p) : [p];
  });
}
for (const f of walk("app/games/play")) if (/LevelChip/.test(read(f))) fail(`${f}: Team Battle shows a level chip (the teacher controls it)`);

// --- the chip itself -----------------------------------------------------------------------
async function chipChecks() {
  // The components use the classic JSX transform here.
  (globalThis as unknown as { React: typeof React }).React = React;
  const { LevelChip, EASY_MEDIUM_HARD, TEACHER_LEVEL_MESSAGE, levelOptions } = await import("../components/LevelChip");
  const { LEVELS: CIRCUS } = await import("../lib/rhythmCircus/music");
  const html = (props: Record<string, unknown>) =>
    renderToStaticMarkup(React.createElement(LevelChip as unknown as React.FC<Record<string, unknown>>, { options: EASY_MEDIUM_HARD, value: "hard", ...props }));

  const open = html({ onChange: () => {} });
  if (!/<button[^>]*data-level-chip=""/.test(open)) fail("the chip isn't a button");
  if (!open.includes(">Hard<")) fail("the chip doesn't say the level (Hard)");
  if (!open.includes("<svg")) fail("the open chip has no ▾");
  if (!open.includes('aria-haspopup="dialog"')) fail("the open chip doesn't open a picker");
  if (open.includes("data-level-locked") || open.includes("🔒")) fail("the open chip shows a lock");
  if (!/height:4[48]px/.test(open)) fail("the chip isn't a big tap target (44/48 px)");
  if (!/height:44px/.test(html({ onChange: () => {}, compact: true }))) fail("the compact chip isn't 44 px");

  const locked = html({});
  if (!locked.includes("data-level-locked")) fail("no handler (homework) doesn't lock the chip");
  if (!locked.includes("🔒")) fail("the locked chip has no 🔒");
  if (!locked.includes(TEACHER_LEVEL_MESSAGE) || TEACHER_LEVEL_MESSAGE !== "Your teacher chose this level") fail("the locked chip doesn't say \"Your teacher chose this level\"");
  if (locked.includes("<svg")) fail("the locked chip still shows ▾");
  if (!html({ onChange: () => {}, locked: true }).includes("🔒")) fail("locked={true} doesn't lock the chip");

  const custom = html({ onChange: () => {}, label: "Custom" });
  if (!custom.includes(">Custom<")) fail("the chip can't show a custom label");

  const circus = levelOptions(CIRCUS);
  if (circus.map((o) => o.key).join() !== "easy,medium,hard" || circus[0].label !== CIRCUS.easy.label) fail("levelOptions doesn't keep the game's own level names in order");

  // Nothing Hebrew or Israeli in the chip.
  const chipSrc = read("components/LevelChip.tsx");
  if (/[֐-׿]|israel|hebrew/i.test(chipSrc + open + locked)) fail("Hebrew or Israeli content in the level chip");
}

chipChecks()
  .catch((e) => fail(`the chip didn't render: ${e instanceof Error ? e.message : e}`))
  .finally(() => {
    if (failures) {
      console.error(`\n${failures} level-chip check(s) failed`);
      process.exit(1);
    }
    console.log(`✓ level chip: ${GAMES.length} games show it, free play can change the level, homework is locked, Team Battle has none`);
  });
