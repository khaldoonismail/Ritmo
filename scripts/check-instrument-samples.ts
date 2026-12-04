// Automated check for the recorded instruments (lib/instrumentSamples.ts,
// lib/sampleSets.ts, public/sounds/instruments/).
//
//   npm run check:instrument-samples
//
//   * every file in the manifest is there, small, and listed in CREDITS.md;
//   * every source is CC0 or MIT (no NonCommercial licence, nothing from the
//     YouTube Audio Library), and the FluidR3 MIT notice is shipped in full
//     (CREDITS.md and the Credits page);
//   * every tuned recording's measured tuning is small, and a note played
//     from it lands on exact equal-temperament pitch;
//   * with ffmpeg: each tuned file is decoded and its pitch measured again
//     here (spectrum peak near the note), and must agree with the manifest
//     within 8 cents; each file starts with its sound (no long silence).
// Exits with code 1 and lists failures if anything is wrong.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { SAMPLE_SETS } from "../lib/sampleSets";
import { filesOf, nearestTuned, soundStart, type SampleSetId } from "../lib/instrumentSamples";
import { FLUIDR3_MIT_NOTICE, SAMPLE_SOURCES } from "../lib/instrumentCredits";

const ROOT = path.resolve(__dirname, "..");
const DIR = path.join(ROOT, "public/sounds/instruments/v1");
let failures = 0;
let checks = 0;
const check = (name: string, ok: boolean, detail = "") => {
  checks++;
  if (!ok) {
    failures++;
    if (failures <= 40) console.error(`✗ ${name}${detail ? ` (${detail})` : ""}`);
  }
};

const ids = Object.keys(SAMPLE_SETS) as SampleSetId[];
const credits = readFileSync(path.join(ROOT, "public/sounds/instruments/CREDITS.md"), "utf8");
let total = 0;
for (const id of ids)
  for (const f of filesOf(id)) {
    const p = path.join(DIR, f);
    check(`${f}: exists`, existsSync(p));
    if (!existsSync(p)) continue;
    const size = statSync(p).size;
    total += size;
    check(`${f}: small (under 64 KB)`, size < 64 * 1024, `${size} bytes`);
    check(`${f}: in CREDITS.md`, credits.includes("`" + f + "`"));
  }
check("all recordings under 2 MB", total < 2 * 1024 * 1024, `${total} bytes`);

// --- licences ------------------------------------------------------------------------------
const sources = JSON.parse(readFileSync(path.join(ROOT, "scripts/instrument-samples/sources.json"), "utf8")) as { lib: string; licence: string; url: string }[];
for (const s of sources) {
  check(`${s.url}: CC0 or MIT`, s.licence === "CC0-1.0" || s.licence === "MIT", s.licence);
  check(`${s.url}: not the YouTube Audio Library`, !/youtube/i.test(s.url));
}
check("no NonCommercial licence anywhere in the credits", !/\bNC\b|non-?commercial licence(?! )/i.test(credits.replace(/No file is under a NonCommercial licence/, "")));
const mitBody = "Permission is hereby granted, free of charge";
check("CREDITS.md carries the FluidR3 MIT notice", credits.includes("Frank Wen") && credits.includes(mitBody) && credits.includes("THE SOFTWARE IS PROVIDED"));
check("the Credits page carries the FluidR3 MIT notice", FLUIDR3_MIT_NOTICE.includes(mitBody) && FLUIDR3_MIT_NOTICE.includes("Frank Wen") && /FLUIDR3_MIT_NOTICE/.test(readFileSync(path.join(ROOT, "app/credits/page.tsx"), "utf8")));
check("the Credits page names every source", SAMPLE_SOURCES.length === 4 && /SAMPLE_SOURCES/.test(readFileSync(path.join(ROOT, "app/credits/page.tsx"), "utf8")));

// --- tuning ---------------------------------------------------------------------------------
for (const id of ids) {
  const s = SAMPLE_SETS[id];
  if (s.kind !== "tuned") continue;
  for (const n of s.notes) check(`${n.file}: measured tuning within 35 cents`, Math.abs(n.cents) <= 35, `${n.cents}`);
  const lo = s.notes[0].midi - 2;
  const hi = s.notes[s.notes.length - 1].midi + 2;
  for (let m = lo; m <= hi; m++) {
    const t = nearestTuned(id, m);
    const note = s.notes.find((x) => x.file === t.file)!;
    // the recording's real pitch × the rate = the note, to 0.01 cent
    const realHz = 440 * 2 ** ((note.midi + note.cents / 100 - 69) / 12);
    const want = 440 * 2 ** ((m - 69) / 12);
    check(`${id} ${m}: plays in tune`, Math.abs(1200 * Math.log2((realHz * t.rate) / want)) < 0.01);
  }
}

// --- the start of each sound ------------------------------------------------------------------
{
  const sr = 44100;
  const d = new Float32Array(sr);
  for (let i = 2205; i < sr; i++) d[i] = Math.sin(i / 10) * Math.exp(-(i - 2205) / 5000);
  const st = soundStart(d, sr);
  check("soundStart finds a sound 50 ms in", Math.abs(st - (2205 / sr - 0.002)) < 0.0005, `${st}`);
  check("soundStart of silence is 0", soundStart(new Float32Array(100), sr) === 0);
}

// --- with ffmpeg: measure every file again ---------------------------------------------------------
let ffmpeg = true;
try {
  execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
} catch {
  ffmpeg = false;
  console.warn("! ffmpeg not found: the files' pitch and start were not measured");
}
function decode(file: string): Float32Array {
  const buf = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-ac", "1", "-ar", "44100", "-f", "f32le", "-"], { maxBuffer: 64 << 20 });
  return new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
}
// Strongest spectrum peak within ±60 cents of `midi`, by a direct DFT on a
// fine frequency grid (slow but simple and independent of the build script).
function measure(x: Float32Array, midi: number, start: number): number {
  const sr = 44100;
  const n = Math.min(x.length - start, Math.round(sr * 0.5));
  const seg = x.subarray(start, start + n);
  let best = -1;
  let bestC = 0;
  for (let c = -60; c <= 60; c += 0.5) {
    const f = 440 * 2 ** ((midi + c / 100 - 69) / 12);
    let re = 0;
    let im = 0;
    const w = (2 * Math.PI * f) / sr;
    for (let i = 0; i < n; i++) {
      const h = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
      re += seg[i] * h * Math.cos(w * i);
      im -= seg[i] * h * Math.sin(w * i);
    }
    const mag = re * re + im * im;
    if (mag > best) {
      best = mag;
      bestC = c;
    }
  }
  return bestC;
}
if (ffmpeg) {
  for (const id of ids) {
    const s = SAMPLE_SETS[id];
    for (const f of filesOf(id)) {
      const x = decode(path.join(DIR, f));
      const st = Math.round(soundStart(x, 44100) * 44100);
      check(`${f}: the sound starts within 40 ms`, st < 0.04 * 44100, `${(st / 44.1).toFixed(1)} ms`);
      let peak = 0;
      for (const v of x) peak = Math.max(peak, Math.abs(v));
      check(`${f}: doesn't clip`, peak < 0.999, peak.toFixed(3));
      if (s.kind !== "tuned" || id === "bass") continue; // the double bass's fundamental is too weak to measure this way (measured on its harmonics by build.py)
      const n = s.notes.find((q) => q.file === f)!;
      const c = measure(x, n.midi, st + Math.round(0.05 * 44100));
      check(`${f}: pitch ${n.cents} cents as measured`, Math.abs(c - n.cents) <= 8, `${c} cents here`);
    }
  }
}

if (failures) {
  console.error(`\n${checks} checks, ${failures} failed`);
  process.exit(1);
}
console.log(`✓ Instrument samples: ${ids.length} sets, every file there, small (${Math.round(total / 1024)} KB in all), credited, CC0 or MIT with the MIT notice shipped; every tuned note plays in tune${ffmpeg ? "; pitch and start re-measured with ffmpeg" : ""}. ${checks} checks.`);
