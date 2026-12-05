// Automated check for the count-in (1 2 3 4) in every game that has one
// (components/CountInLights.tsx):
//
//   npm run check:count-in
//
//   * the beat lights: one light per count, numbered, the counted one gold
//     and marked, the earlier ones softly lit; a status for screen readers;
//     they never catch taps;
//   * every game with a count-in (Rainbow Stage, Rhythm Jump, Beat Bakery)
//     shows it with these lights, out of the play area, and no longer as a
//     big box over the middle of the screen:
//       - Rainbow Stage: in the top bar (a zero-height slot, so the bar
//         doesn't grow), the lights below the bar's bottom never reach the
//         lanes; the notes hold still at the start during the count-in, and
//         nothing lights as "play now" until the music starts;
//       - Rhythm Jump: under the notation in its card;
//       - Beat Bakery: on the oven's top edge above the tray (phones: in
//         the button corner), on the Listen & Bake card in place of its
//         dots, and the stale "Tray full!" bubble is gone while baking;
//   * each of them plays a soft click on every count;
//   * the games without a count-in (Rhythm Circus, Sound Garden) still have
//     none (one added later must use the lights);
//   * nothing Hebrew or Israeli.

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";

let failures = 0;
let checks = 0;
const check = (m: string, ok: boolean, detail = "") => {
  checks++;
  if (!ok) {
    failures++;
    console.error(`✗ ${m}${detail ? `: ${detail}` : ""}`);
  }
};
const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");
const readDir = (d: string) =>
  readdirSync(join(__dirname, "..", d))
    .filter((f) => /\.tsx?$/.test(f))
    .map((f) => read(`${d}/${f}`))
    .join("\n");

async function main() {
  (globalThis as unknown as { React: typeof React }).React = React;
  const { CountInLights, COUNT_IN_GOLD } = await import("../components/CountInLights");
  const html = (p: Record<string, unknown>) => renderToStaticMarkup(React.createElement(CountInLights as unknown as React.FC<Record<string, unknown>>, p));

  // --- the lights ----------------------------------------------------------------------------
  for (const beats of [2, 3, 4]) {
    for (let current = 0; current <= beats; current++) {
      const out = html({ beats, current, size: 40 });
      const lights = out.match(/data-beat="\d"/g) ?? [];
      check(`${beats} beats, count ${current}: ${beats} numbered lights`, lights.length === beats && Array.from({ length: beats }, (_, i) => `data-beat="${i + 1}"`).every((x) => out.includes(x)));
      const on = out.match(/data-beat="(\d)" data-on=""/g) ?? [];
      check(`${beats} beats, count ${current}: only the counted light is on`, current === 0 ? on.length === 0 : on.length === 1 && on[0].includes(`"${current}"`), on.join());
      if (current > 0) check(`${beats} beats, count ${current}: the counted light is gold and bigger`, new RegExp(`data-beat="${current}" data-on=""[^>]*background:${COUNT_IN_GOLD}[^>]*scale\\(1\\.14\\)`).test(out));
      check(`${beats} beats, count ${current}: says the count to screen readers`, out.includes('role="status"') && out.includes('aria-live="polite"') && (current === 0 ? out.includes('aria-label="Count-in"') : out.includes(`aria-label="Count-in: ${current} of ${beats}"`)));
      check(`${beats} beats, count ${current}: never catches a tap`, out.includes("pointer-events:none"));
    }
  }
  const big = html({ beats: 4, current: 2, size: 58 });
  check("the light's size is the size asked for", big.includes("width:58px") && big.includes("height:58px"));
  check("a light theme for white cards", html({ beats: 4, current: 1, size: 30, tone: "light" }).includes("rgba(255,255,255,0.92)"));

  // --- Rainbow Stage -------------------------------------------------------------------------
  const rs = read("components/rainbowStage/RainbowStageGame.tsx");
  check("Rainbow Stage: uses the beat lights", rs.includes('import { CountInLights } from "@/components/CountInLights"') && rs.includes("<CountInLights"));
  check("Rainbow Stage: no big count-in box over the middle any more", !rs.includes("Get ready… everyone together!") && !/inset: 0[^\n]*\n[^\n]*count/i.test(rs));
  const slot = rs.slice(rs.indexOf("{/* the count-in: beat lights in the top bar"), rs.indexOf("<CountInLights"));
  check("Rainbow Stage: the lights sit in the top bar, in a zero-height slot (the bar never grows)", rs.indexOf("{/* top bar */}") < rs.indexOf("<CountInLights") && rs.indexOf("<CountInLights") < rs.indexOf("<PauseButton onClick={pause}") && /height: 0/.test(slot) && /flex: 1/.test(slot));
  check("Rainbow Stage: the notes hold still at the start during the count-in", /const pos = tp\.current && rawPos < tp\.current\.from \? tp\.current\.from : rawPos;/.test(rs));
  check("Rainbow Stage: the count and the misses follow the real time", /rawPos >= x\.start - 1e-6 && rawPos < x\.start \+ TIME_BEAT\(song\)/.test(rs) && rs.includes("missedBy(rawPos * qs"));
  check("Rainbow Stage: nothing lights as \"play now\" during the count-in", /visible\.filter\(\(e\) => e\.start <= rawPos \+ 1e-6 && rawPos < e\.start \+ e\.dur - 0\.02\)/.test(rs));
  // (the scheduling is in components/rainbowStage/transport.ts)
  const rst = read("components/rainbowStage/transport.ts");
  check("Rainbow Stage: a click on every count", /x\.click\.count !== null \|\| metronome\) t\.bus\.click\(/.test(rst) && /pumpTransport\(t, [^\n]*settingsRef\.current\.metronome\)/.test(rs));
  // The lights (size × 1.14 when on, plus their padding) end above the lanes, at every size.
  const m = /size=\{G\.klass \? (\d+) : G\.compact \? (\d+) : G\.w < 800 \? (\d+) : (\d+)\}/.exec(rs);
  check("Rainbow Stage: light sizes for projector, phone, upright tablet, tablet", !!m);
  if (m) {
    const [klass, compact, narrow, tablet] = m.slice(1).map(Number);
    // [size, top bar's top, tallest chip in the bar, where the lanes start]
    const cases: [string, number, number, number, number][] = [
      ["projector 1920×1080", klass, 22, 60, 136],
      ["phone landscape", compact, 7, 44, 58],
      ["tablet portrait", narrow, 14, 48, 76],
      ["tablet landscape", tablet, 14, 48, 76],
    ];
    for (const [name, size, top, chip, lanes] of cases) {
      const h = size * 1.14 + 2 * Math.round(size * 0.14);
      const bottom = top + chip / 2 + h / 2;
      check(`Rainbow Stage ${name}: the lights (${size} px) end above the lanes`, bottom <= lanes, `${bottom.toFixed(0)} > ${lanes}`);
      check(`Rainbow Stage ${name}: the lights are big enough to read`, size >= 30);
    }
  }
  const geo = /topH = compact \? (\d+) : (\d+);/.exec(rs);
  check("Rainbow Stage: the lanes start below the top bar (as the size check assumes)", !!geo && geo[1] === "58" && geo[2] === "76" && rs.includes("topH: 104") && /area: keys \? \{ x: 24, y: staffOn \? 290 : 130[^}]*\} : \{ x: 24, y: 136/.test(rs));

  // --- Rhythm Jump ---------------------------------------------------------------------------
  const rj = read("components/rhythmJump/RhythmJumpGame.tsx");
  check("Rhythm Jump: uses the beat lights", rj.includes('import { CountInLights } from "@/components/CountInLights"'));
  check("Rhythm Jump: the lights show during the count-in, in the notation card", /counted > 0 \? \(\s*<CountInLights beats=\{layout\.meter\} current=\{counted\}/.test(rj));
  check("Rhythm Jump: the lights are big enough to read (24 px on phones)", /size=\{compact \? (2[4-9]|[3-9]\d) : size\.w >= 1400 \? \d+ : (3\d|[4-9]\d)\}/.test(rj));
  check("Rhythm Jump: a click on every count", /for \(const k of clicks\) bus\.click\(k\.at, k\.accent\);/.test(rj));

  // --- Beat Bakery ---------------------------------------------------------------------------
  const bb = read("components/beatBakery/BeatBakeryGame.tsx");
  check("Beat Bakery: uses the beat lights", bb.includes('import { CountInLights } from "@/components/CountInLights"'));
  check("Beat Bakery: the bake's count-in on the oven's top edge, above the tray (not on phones)", /countingTray && !compact && \(\s*<div style=\{\{ position: "absolute", left: 0, right: 0, top: L\.ovenTop - countSize - 6/.test(bb));
  check("Beat Bakery: phones show it in the button corner instead", /compact && countingTray \? \(\s*<CountInLights/.test(bb));
  check("Beat Bakery: Listen & Bake shows it on the card, in place of the dots", bb.includes("!countingCard && Array.from({ length: METERS[meter].beats }") && /countingCard \? \(\s*<CountInLights/.test(bb));
  check("Beat Bakery: no stale bubble over the oven while baking", bb.includes('{toast && phase !== "baking" && ('));
  check("Beat Bakery: the old dots on the oven are gone", !bb.includes("width: L.ovenTop * 0.45"));
  check("Beat Bakery: a click on every count", /for \(const k of clicks\) bus\.click\(a0 \+ k\.at, k\.accent\)/.test(bb));
  check("Beat Bakery: lights at least 26 px", /const countSize = compact \? (2[6-9]|[3-9]\d) : L\.portrait \? \d+ : \d+;/.test(bb));

  // --- games without a count-in --------------------------------------------------------------
  for (const [name, dir] of [
    ["Rhythm Circus", "components/rhythmCircus"],
    ["Sound Garden", "components/soundGarden"],
  ]) {
    const src = readDir(dir);
    check(`${name}: no count-in (one added must use the beat lights)`, !/count-?in\b/i.test(src) || src.includes("<CountInLights"));
  }
  // any game screen that mentions a count-in uses the lights
  for (const dir of readdirSync(join(__dirname, "..", "components"), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => `components/${d.name}`)) {
    const src = readDir(dir);
    if (/countIn|count-in/.test(src) && /Game\.tsx/.test(readdirSync(join(__dirname, "..", dir)).join(" ")))
      check(`${dir}: its count-in uses the beat lights`, src.includes("<CountInLights"));
  }

  // --- nothing Hebrew or Israeli -------------------------------------------------------------
  check("nothing Hebrew or Israeli in the count-in", !/[֐-׿]|israel|hebrew/i.test(read("components/CountInLights.tsx") + big));
}

main()
  .catch((e) => {
    failures++;
    console.error(`✗ the check didn't run: ${e instanceof Error ? e.stack : e}`);
  })
  .finally(() => {
    if (failures) {
      console.error(`\n${failures} of ${checks} count-in check(s) failed`);
      process.exit(1);
    }
    console.log(`✓ count-in: beat lights (one per count, the counted one gold) in Rainbow Stage's top bar, Rhythm Jump's card and above Beat Bakery's tray, never over the notes; notes still during the count-in; a click on every count. ${checks} checks.`);
  });
