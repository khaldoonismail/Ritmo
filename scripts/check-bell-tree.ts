// Automated check for Bell Tree (Melody Memory), lib/bellTree/music.ts and
// the game component:
//
//   npm run check:bell-tree
//
//   * each bell plays its exact pitch: C major from C4 (MIDI 60, 261.63 Hz)
//     to C5, its MIDI note matching the note's own frequency, and the game
//     rings a bell with playPianoMidi(that bell's MIDI note);
//   * the bells wear the standard Boomwhacker colours (Do red, Re orange,
//     Mi yellow, Fa green, Sol teal, La purple, Si pink, high Do red);
//   * each level hangs the right bells (Easy Do Mi Sol; Medium Do–Sol or
//     pentatonic Do Re Mi Sol La; Hard the octave);
//   * thousands of melodies use only the level's bells, never one bell
//     three times in a row, and "one note longer" keeps the melody and adds
//     exactly one note;
//   * lengths: Easy starts at 2, Medium 3, Hard 4 (3 in Ear only); +1 after
//     a right answer, the same after a miss; a whole round simulated;
//   * Ear only never shows the order: no bell glows while the tree plays,
//     the game lights bells during playback only through glowingBell, and
//     the floating notes don't depend on which bell sounds;
//   * nothing Hebrew or Israeli.

import { readFileSync } from "node:fs";
import { noteFrequency } from "../lib/noteReading";
import {
  ALL_BELLS,
  MAX_LENGTH,
  MELODIES_PER_ROUND,
  HEARTS,
  TRIES_PER_MELODY,
  bellName,
  bellsFor,
  extendMelody,
  glowingBell,
  makeMelody,
  nextLength,
  startLength,
  starsFor,
  type BellLevel,
} from "../lib/bellTree/music";

let failures = 0;
const fail = (m: string) => {
  failures++;
  console.error("✗ " + m);
};

// --- pitches ---------------------------------------------------------------------------
const SEMI: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const expectedMidi = [60, 62, 64, 65, 67, 69, 71, 72];
ALL_BELLS.forEach((b, i) => {
  if (b.midi !== expectedMidi[i]) fail(`${b.id}: MIDI ${b.midi}, expected ${expectedMidi[i]}`);
  if (b.midi !== 12 * (b.octave + 1) + SEMI[b.step]) fail(`${b.id}: MIDI doesn't match ${b.step}${b.octave}`);
  const fromMidi = 440 * Math.pow(2, (b.midi - 69) / 12);
  const fromNote = noteFrequency({ step: b.step, octave: b.octave, accidental: null });
  if (Math.abs(fromMidi - fromNote) > 0.01) fail(`${b.id}: ${fromMidi.toFixed(2)} Hz vs the note's ${fromNote.toFixed(2)} Hz`);
});
if (Math.abs(440 * Math.pow(2, (ALL_BELLS[0].midi - 69) / 12) - 261.63) > 0.01) fail("the lowest bell isn't middle C");
if (new Set(ALL_BELLS.map((b) => b.id)).size !== ALL_BELLS.length) fail("bell ids not unique");

const game = readFileSync("components/bellTree/BellTreeGame.tsx", "utf8");
if (!/const midiOf = \(id: string\) => bells\.find\(\(b\) => b\.id === id\)!\.midi;/.test(game)) fail("the game doesn't look a bell's MIDI note up from the bell");
const pianoCalls = game.match(/playPianoMidi\(([^,]+),/g) ?? [];
if (pianoCalls.length === 0 || pianoCalls.some((c) => !c.includes("midiOf(id)"))) fail(`every bell sound must be playPianoMidi(midiOf(id)): ${pianoCalls.join(" | ")}`);

// --- colours (Boomwhacker) -----------------------------------------------------------------
function hue(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  const d = max - min;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}
const HUES: [string, number, number][] = [
  ["red", 345, 15],
  ["orange", 20, 40],
  ["yellow", 41, 60],
  ["green", 80, 140],
  ["teal", 160, 190],
  ["purple", 255, 290],
  ["pink", 310, 344],
  ["red", 345, 15],
];
ALL_BELLS.forEach((b, i) => {
  const [name, lo, hi] = HUES[i];
  const h = hue(b.color);
  const ok = lo <= hi ? h >= lo && h <= hi : h >= lo || h <= hi;
  if (!ok) fail(`${b.id} (${bellName(b, "solfege")}) should be ${name}, hue ${h.toFixed(0)}°`);
});
if (ALL_BELLS[0].color !== ALL_BELLS[7].color) fail("high Do should be the same red as Do");

// --- levels ----------------------------------------------------------------------------------
const ids = (level: BellLevel, penta = false) => bellsFor(level, penta).map((b) => b.id).join(" ");
if (ids("easy") !== "C4 E4 G4") fail(`Easy bells ${ids("easy")}`);
if (ids("medium") !== "C4 D4 E4 F4 G4") fail(`Medium bells ${ids("medium")}`);
if (ids("medium", true) !== "C4 D4 E4 G4 A4") fail(`Medium pentatonic bells ${ids("medium", true)}`);
if (ids("hard") !== "C4 D4 E4 F4 G4 A4 B4 C5") fail(`Hard bells ${ids("hard")}`);
if (bellName(ALL_BELLS[6], "solfege") !== "Si" || bellName(ALL_BELLS[0], "letters") !== "C") fail("bell names");

// --- melodies ----------------------------------------------------------------------------------
let melodies = 0;
for (const [level, penta] of [["easy", false], ["medium", false], ["medium", true], ["hard", false]] as [BellLevel, boolean][]) {
  const bells = bellsFor(level, penta);
  const allowed = new Set(bells.map((b) => b.id));
  for (let n = 0; n < 1500; n++) {
    const len = 1 + (n % MAX_LENGTH);
    let m = makeMelody(bells, len);
    melodies++;
    if (m.length !== len) fail(`${level}: asked ${len} notes, got ${m.length}`);
    for (let k = 0; k < 4; k++) {
      const longer = extendMelody(bells, m);
      if (m.length < MAX_LENGTH) {
        if (longer.length !== m.length + 1 || longer.slice(0, m.length).join() !== m.join()) fail(`${level}: one note longer changed the melody`);
      } else if (longer.length !== MAX_LENGTH) fail(`${level}: grew past ${MAX_LENGTH}`);
      m = longer;
    }
    if (m.some((id) => !allowed.has(id))) fail(`${level}${penta ? " pentatonic" : ""}: melody uses a bell not on this level: ${m.join(" ")}`);
    if (m.some((id, i) => i >= 2 && id === m[i - 1] && id === m[i - 2])) fail(`${level}: same bell three times in a row: ${m.join(" ")}`);
  }
}

// --- lengths and a whole round ------------------------------------------------------------------
if (startLength("easy") !== 2 || startLength("medium") !== 3 || startLength("hard") !== 4 || startLength("hard", true) !== 3) fail("start lengths");
if (nextLength(4, true) !== 5 || nextLength(4, false) !== 4 || nextLength(MAX_LENGTH, true) !== MAX_LENGTH) fail("next lengths");
// A round: right, right, miss, right, miss, miss → ends at the 3rd miss.
{
  const outcomes = ["right", "right", "miss", "right", "miss", "miss", "right", "right"];
  let len = startLength("easy");
  let hearts = HEARTS;
  const lengths: number[] = [];
  let played = 0;
  for (const o of outcomes) {
    if (hearts <= 0 || played >= MELODIES_PER_ROUND) break;
    lengths.push(len);
    played++;
    if (o === "miss") hearts--;
    len = nextLength(len, o === "right");
  }
  if (lengths.join() !== "2,3,4,4,5,5" || played !== 6) fail(`round lengths ${lengths.join()} (${played} melodies)`);
}
if (MELODIES_PER_ROUND !== 8 || HEARTS !== 3 || TRIES_PER_MELODY !== 2) fail("round size");
if (starsFor(8) !== 3 || starsFor(7) !== 3 || starsFor(4) !== 2 || starsFor(3) !== 1 || starsFor(0) !== 1) fail("stars");

// --- Ear only ------------------------------------------------------------------------------------
for (const b of ALL_BELLS) {
  if (glowingBell("listen", true, b.id) !== null) fail(`Ear only: ${b.id} glows while the tree plays`);
  if (glowingBell("listen", false, b.id) !== b.id) fail(`with glow: ${b.id} should light while the tree plays`);
  if (glowingBell("tap", true, b.id) !== b.id) fail("a rung bell should always glow");
}
// In the game, the tree's playback lights bells only through glowingBell…
const playFn = game.slice(game.indexOf("const play = useCallback"), game.indexOf("const listen = useCallback"));
const setLits = playFn.match(/setLit\(([^)]*\)?)\)/g) ?? [];
if (!setLits.length || setLits.some((c) => !c.includes("glowingBell(") && !c.includes("setLit(null)"))) fail(`playback must light bells only via glowingBell: ${setLits.join(" | ")}`);
if (!/setHumming\(showing === "listen" && ear\)/.test(playFn)) fail("Ear only: the tree should hum (floating notes) instead");
// …and the floating notes are fixed shapes, not placed by the sounding bell.
const tree = readFileSync("components/bellTree/Tree.tsx", "utf8");
const floating = tree.slice(tree.indexOf("{notesFloating &&"), tree.indexOf("{/* the bells */}"));
if (!floating || /lit|bells|layout/.test(floating)) fail("the floating notes must not depend on which bell sounds");

// --- content ---------------------------------------------------------------------------------------
for (const f of ["lib/bellTree/music.ts", "components/bellTree/Tree.tsx", "components/bellTree/BellTreeGame.tsx", "app/games/bell-tree/page.tsx"]) {
  if (/[֐-׿]|israel|hebrew/i.test(readFileSync(f, "utf8"))) fail(`${f}: not allowed content`);
}

if (failures) {
  console.error(`\n${failures} problem(s) found.`);
  process.exit(1);
}
console.log(
  `✓ 8 bells at exact pitch (C4–C5) in Boomwhacker colours; level bells right; ${melodies} melodies use only their level's bells and grow one note at a time; lengths and rounds right; Ear only never shows the order.`
);
