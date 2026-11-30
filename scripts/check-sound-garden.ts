// Automated check for Sound Garden (Melody Maker): lib/soundGarden/*.ts,
// the game component and its registry entry.
//
//   npm run check:sound-garden
//
//   * each grid row maps to the right pitch: Easy the pentatonic Do Re Mi
//     Sol La (C4 D4 E4 G4 A4), Medium C4–C5, Hard every key (C, G, F
//     major, A minor) in both clefs, with the right letters, sharps and
//     flats, fixed Do (Do is always C, Sol always G: G major starts on Sol,
//     F major on Fa with Si-flat, A minor on La), Boomwhacker colour by
//     letter (C red … B pink, a sharp or flat keeps its letter's colour)
//     and staff position; tapping a cell plants that row's pitch;
//   * planting: every tool plants its value at the tapped beat (eighths
//     at the tapped half), a pair fills an empty beat, tapping a flower
//     again removes it, a note never crosses a bar line (shortened to fit),
//     rests clear their beat, and thousands of random taps never leave an
//     overlap, a bad value or a note outside the song;
//   * notation: every bar adds up to the time signature, rests follow the
//     rules (whole-bar rest, half rests only on beats 1 and 3 of 4/4),
//     two eighths in one beat are beamed begin/end and nothing else is,
//     a lone eighth gets a flag; stems follow the middle-line rule;
//   * playback timing: each note sounds at start × (30 / bpm) seconds for
//     dur × (30 / bpm) seconds at its row's MIDI pitch, at several tempos;
//     the accompaniment stays in the piano samples' range and on chord tones;
//     the game schedules exactly these events;
//   * exports: the MIDI file and the MusicXML read back to exactly the
//     composed notes (pitch, start, length), with the right tempo, time
//     and key signature, clef, measures that add up, and the same beams;
//   * challenges ("Do" in C major, "the home note" in other keys), saved-melody cleaning, the registry entry (Create /
//     Composing, practice only), nothing Hebrew or Israeli.

import { existsSync, readFileSync } from "node:fs";
import {
  DURATIONS,
  KEYS,
  SYLLABLE_COLORS,
  accompanimentEvents,
  barLength,
  barsFor,
  challengeText,
  challengesFor,
  checkChallenge,
  chordsFor,
  cleanNotes,
  colorOf,
  eighthSeconds,
  normalizeSettings,
  notation,
  pitchName,
  plant,
  playbackEvents,
  rowsFor,
  songSeconds,
  staffPosition,
  stemUp,
  toolsFor,
  totalLength,
  TOOLS,
  type GNote,
  type GardenKey,
  type Song,
  type SongSettings,
  type ToolId,
} from "../lib/soundGarden/music";
import { MIDI_PPQ, songToMidi, songToMusicXml } from "../lib/soundGarden/export";
import { GAMES, SKILLS } from "../lib/gameRegistry";
import { SPOTS } from "../lib/islandLayout";

let failures = 0;
const fail = (m: string) => {
  failures++;
  if (failures <= 40) console.error("✗ " + m);
};

// A small seeded random, so a failure can be reproduced.
let seed = 12345;
const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)];

const ALL_SETTINGS: SongSettings[] = [];
for (const level of ["easy", "medium", "hard"] as const)
  for (const meter of ["4/4", "3/4"] as const)
    for (const key of Object.keys(KEYS) as GardenKey[])
      for (const clef of ["treble", "bass"] as const) {
        const s = normalizeSettings({ level, meter, key, clef });
        if (!ALL_SETTINGS.some((x) => JSON.stringify(x) === JSON.stringify(s))) ALL_SETTINGS.push(s);
      }

// --- pitches -------------------------------------------------------------------------
const SEMI: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const name = (s: SongSettings) => `${s.level} ${s.key} ${s.clef} ${s.meter}`;
const expectRows = (s: SongSettings, ids: string[]) => {
  const got = rowsFor(s).map((p) => `${p.step}${p.alter === 1 ? "#" : p.alter === -1 ? "b" : ""}${p.octave}`);
  if (got.join(" ") !== ids.join(" ")) fail(`${name(s)} rows ${got.join(" ")}, expected ${ids.join(" ")}`);
};
expectRows(normalizeSettings({ level: "easy" }), ["C4", "D4", "E4", "G4", "A4"]);
expectRows(normalizeSettings({ level: "medium" }), ["C4", "D4", "E4", "F4", "G4", "A4", "B4", "C5"]);
expectRows(normalizeSettings({ level: "hard", key: "C", clef: "bass" }), ["C3", "D3", "E3", "F3", "G3", "A3", "B3", "C4"]);
expectRows(normalizeSettings({ level: "hard", key: "G", clef: "treble" }), ["G4", "A4", "B4", "C5", "D5", "E5", "F#5", "G5"]);
expectRows(normalizeSettings({ level: "hard", key: "G", clef: "bass" }), ["G2", "A2", "B2", "C3", "D3", "E3", "F#3", "G3"]);
expectRows(normalizeSettings({ level: "hard", key: "F", clef: "treble" }), ["F4", "G4", "A4", "Bb4", "C5", "D5", "E5", "F5"]);
expectRows(normalizeSettings({ level: "hard", key: "F", clef: "bass" }), ["F2", "G2", "A2", "Bb2", "C3", "D3", "E3", "F3"]);
expectRows(normalizeSettings({ level: "hard", key: "Am", clef: "treble" }), ["A4", "B4", "C5", "D5", "E5", "F5", "G5", "A5"]);
expectRows(normalizeSettings({ level: "hard", key: "Am", clef: "bass" }), ["A2", "B2", "C3", "D3", "E3", "F3", "G3", "A3"]);
if (normalizeSettings({ level: "easy", meter: "3/4", key: "G", clef: "bass" }).meter !== "4/4") fail("Easy must stay in 4/4");
if (normalizeSettings({ level: "medium", key: "G", clef: "bass" }).key !== "C") fail("Medium must stay in C major, treble");

const BOOM = ["#E8483C", "#F5922F", "#F7CF35", "#6CC24A", "#2FB5A8", "#8B5CC9", "#EC6FAE"];
SYLLABLE_COLORS.forEach((c, i) => c.color !== BOOM[i] && fail(`syllable ${i} colour ${c.color}, expected ${BOOM[i]}`));
for (const s of ALL_SETTINGS) {
  const rows = rowsFor(s);
  rows.forEach((p, i) => {
    if (p.midi !== 12 * (p.octave + 1) + SEMI[p.step] + p.alter) fail(`${name(s)} row ${i}: MIDI ${p.midi} isn't ${p.step}${p.alter}${p.octave}`);
    if (i > 0 && p.midi <= rows[i - 1].midi) fail(`${name(s)}: row ${i} not higher than the row below`);
    if (i > 0 && staffPosition(p, s.clef) !== staffPosition(rows[i - 1], s.clef) + (s.level === "easy" && (i === 3) ? 2 : 1)) fail(`${name(s)}: row ${i} staff position`);
    const letter = "CDEFGAB".indexOf(p.step);
    if (p.syllable !== letter) fail(`${name(s)} row ${i}: ${p.step} has syllable ${p.syllable}, fixed Do wants ${letter}`);
    if (colorOf(p).color !== BOOM[letter]) fail(`${name(s)} row ${i}: ${p.step} isn't in its letter's Boomwhacker colour`);
    const sign = p.alter === 1 ? "♯" : p.alter === -1 ? "♭" : "";
    if (pitchName(p, "solfege") !== ["Do", "Re", "Mi", "Fa", "Sol", "La", "Si"][letter] + sign) fail(`${name(s)} row ${i}: solfège name ${pitchName(p, "solfege")}`);
    if (pitchName(p, "letters")[0] !== p.step) fail(`${name(s)} row ${i}: letter name`);
  });
  const home = rows.find((p) => p.degree === 0)!;
  const homeWant = { C: "Do", G: "Sol", F: "Fa", Am: "La" }[s.key];
  if (pitchName(home, "solfege") !== homeWant) fail(`${name(s)}: home note named ${pitchName(home, "solfege")}, expected ${homeWant}`);
  // every row the key signature doesn't cover is natural
  for (const p of rows) {
    const want = s.key === "G" && p.step === "F" ? 1 : s.key === "F" && p.step === "B" ? -1 : 0;
    if (p.alter !== want) fail(`${name(s)}: ${p.step} should have alter ${want}`);
  }
}
const solf = (s: SongSettings) => rowsFor(s).map((p) => pitchName(p, "solfege")).join(" ");
if (solf(normalizeSettings({ level: "hard", key: "G" })) !== "Sol La Si Do Re Mi Fa♯ Sol") fail(`G major names: ${solf(normalizeSettings({ level: "hard", key: "G" }))}`);
if (solf(normalizeSettings({ level: "hard", key: "F" })) !== "Fa Sol La Si♭ Do Re Mi Fa") fail(`F major names: ${solf(normalizeSettings({ level: "hard", key: "F" }))}`);
if (solf(normalizeSettings({ level: "hard", key: "Am" })) !== "La Si Do Re Mi Fa Sol La") fail(`A minor names: ${solf(normalizeSettings({ level: "hard", key: "Am" }))}`);
{
  const fs = rowsFor(normalizeSettings({ level: "hard", key: "G" })).find((p) => p.alter === 1)!;
  const bb = rowsFor(normalizeSettings({ level: "hard", key: "F" })).find((p) => p.alter === -1)!;
  if (colorOf(fs).color !== BOOM[3] || colorOf(bb).color !== BOOM[6]) fail("F-sharp should be green (F) and B-flat pink (B)");
  if (colorOf(rowsFor(normalizeSettings({ level: "hard", key: "G" }))[0]).color !== BOOM[4]) fail("G major's home note G should be teal");
}
if (staffPosition({ step: "C", octave: 4 }, "treble") !== -2 || staffPosition({ step: "G", octave: 2 }, "bass") !== 0 || staffPosition({ step: "B", octave: 4 }, "treble") !== 4) fail("staff positions");
if (stemUp([3]) !== true || stemUp([4]) !== false || stemUp([2, 8]) !== false || stemUp([0, 5]) !== true) fail("stem rule");

// --- planting ------------------------------------------------------------------------------
const empty = (s: SongSettings): Song => ({ settings: s, notes: [] });
const med = normalizeSettings({ level: "medium" });
{
  // each cell plants its own pitch
  for (const s of ALL_SETTINGS) {
    const rows = rowsFor(s);
    for (let row = 0; row < rows.length; row++)
      for (let pos = 0; pos < totalLength(s); pos += 2) {
        const r = plant(empty(s), row, pos, "quarter");
        const n = r.notes[0];
        if (!n || n.row !== row || n.start !== pos || playbackEvents({ settings: s, notes: r.notes }, 100)[0].midi !== rows[row].midi) fail(`${name(s)}: cell (${row}, ${pos}) planted ${JSON.stringify(n)}`);
      }
  }
  let song = empty(med);
  let r = plant(song, 2, 5, "quarter");
  if (r.notes[0].start !== 4 || r.notes[0].dur !== 2) fail("a quarter starts on its beat");
  r = plant({ settings: med, notes: r.notes }, 2, 4, "quarter");
  if (r.notes.length !== 0 || !r.removed) fail("tapping a flower again removes it");
  r = plant(song, 3, 6, "eighths");
  if (r.notes.length !== 2 || r.notes[0].start !== 6 || r.notes[1].start !== 7 || r.notes.some((n) => n.dur !== 1 || n.row !== 3)) fail("eighth pair fills the beat");
  r = plant({ settings: med, notes: r.notes }, 5, 7, "eighths");
  if (r.notes.length !== 2 || r.notes[1].row !== 5 || r.notes[0].row !== 3) fail("tapping the second half of a pair changes that eighth");
  r = plant(song, 1, 6, "half");
  if (r.notes[0].dur !== 2 || !r.shortened) fail("a half note on beat 4 is shortened to fit the bar");
  song = { settings: med, notes: plant(song, 1, 0, "half").notes };
  r = plant(song, 0, 2, "rest");
  if (r.notes[0].dur !== 2) fail("a rest on beat 2 cuts a half note to a quarter");
  r = plant(song, 4, 2, "quarter");
  if (r.notes.length !== 2 || r.notes[0].dur !== 2 || r.notes[1].row !== 4) fail("planting over the second half of a half note shortens it");
  const hard = normalizeSettings({ level: "hard", meter: "3/4" });
  if (toolsFor(hard).includes("whole")) fail("no whole note in 3/4");
  if (!toolsFor(normalizeSettings({ level: "hard" })).includes("dottedQuarter")) fail("Hard has dotted values");
  if (toolsFor(normalizeSettings({ level: "easy" })).join() !== "quarter,rest") fail("Easy tools");
  if (toolsFor(med).join() !== "quarter,half,eighths,rest") fail("Medium tools");
}

// random composing
const randomSong = (s: SongSettings, taps: number): Song => {
  let song = empty(s);
  const tools = toolsFor(s);
  const rows = rowsFor(s).length;
  for (let i = 0; i < taps; i++) song = { settings: s, notes: plant(song, Math.floor(rand() * rows), Math.floor(rand() * totalLength(s)), pick(tools)).notes };
  return song;
};
const songs: Song[] = [];
for (const s of ALL_SETTINGS) for (let k = 0; k < 60; k++) songs.push(randomSong(s, 1 + Math.floor(rand() * 60)));
for (const song of songs) {
  const { settings: s, notes } = song;
  const bar = barLength(s.meter);
  for (const n of notes) {
    if (!(DURATIONS as readonly number[]).includes(n.dur)) fail(`${name(s)}: value ${n.dur}`);
    if (n.start < 0 || n.start + n.dur > totalLength(s)) fail(`${name(s)}: note outside the song`);
    if (Math.floor(n.start / bar) !== Math.floor((n.start + n.dur - 1) / bar)) fail(`${name(s)}: note across a bar line ${JSON.stringify(n)}`);
  }
  for (let i = 1; i < notes.length; i++) if (notes[i].start < notes[i - 1].start + notes[i - 1].dur) fail(`${name(s)}: overlap`);
  if (JSON.stringify(cleanNotes(s, notes)) !== JSON.stringify(notes)) fail(`${name(s)}: cleanNotes changed a valid melody`);
}
if (cleanNotes(med, [{ row: 9, start: 0, dur: 2 }, { row: 1, start: 6, dur: 4 }, { row: 1, start: 0, dur: 5 }, { row: 2, start: 0, dur: 2 }, { row: 3, start: 1, dur: 2 }]).length !== 1) fail("cleanNotes keeps bad notes");

// --- notation ------------------------------------------------------------------------------
let barsChecked = 0;
for (const song of songs) {
  const { settings: s } = song;
  const bar = barLength(s.meter);
  const bars = notation(song);
  if (bars.length !== barsFor(s.level)) fail(`${name(s)}: ${bars.length} bars`);
  bars.forEach((events, b) => {
    barsChecked++;
    let pos = b * bar;
    for (const e of events) {
      if (e.start !== pos) fail(`${name(s)} bar ${b + 1}: gap or overlap at ${pos}`);
      pos += e.dur;
      if (e.kind === "rest") {
        if (e.wholeBar && (events.length !== 1 || e.dur !== bar)) fail("whole-bar rest in a bar with notes");
        if (!e.wholeBar && e.dur === 4 && (s.meter !== "4/4" || (e.start - b * bar) % 4 !== 0)) fail(`${name(s)}: half rest not on beat 1 or 3`);
        if (!e.wholeBar && ![1, 2, 4].includes(e.dur)) fail(`rest of ${e.dur}`);
        if (!e.wholeBar && e.dur >= 2 && e.start % 2 !== 0) fail("a quarter rest off the beat");
      } else {
        const n = song.notes.find((m) => m.start === e.start);
        if (!n || n.dur !== e.dur || n.row !== e.row) fail(`${name(s)}: staff note doesn't match the garden`);
        const beat = Math.floor(e.start / 2);
        const partner = events.find((o) => o !== e && o.kind === "note" && o.dur === 1 && Math.floor(o.start / 2) === beat);
        if (e.dur === 1 && partner) {
          if (e.beam !== (e.start % 2 === 0 ? "begin" : "end") || e.flag) fail(`${name(s)}: eighth pair not beamed`);
        } else if (e.beam) fail(`${name(s)}: beam on a ${e.dur === 1 ? "lone eighth" : "longer note"}`);
        if (e.flag !== (e.dur === 1 && !partner)) fail(`${name(s)}: flag wrong`);
      }
    }
    if (pos !== (b + 1) * bar) fail(`${name(s)} bar ${b + 1}: adds up to ${pos - b * bar} eighths, not ${bar}`);
  });
}

// --- playback --------------------------------------------------------------------------------
for (const song of songs.slice(0, 400)) {
  for (const bpm of [60, 84, 96, 140]) {
    const ev = playbackEvents(song, bpm);
    const rows = rowsFor(song.settings);
    const e8 = 30 / bpm;
    if (Math.abs(eighthSeconds(bpm) - e8) > 1e-12) fail("eighth length");
    if (ev.length !== song.notes.length) fail("one sound per note");
    ev.forEach((e, i) => {
      const n = song.notes[i];
      if (Math.abs(e.time - n.start * e8) > 1e-9 || Math.abs(e.seconds - n.dur * e8) > 1e-9 || e.midi !== rows[n.row].midi) fail(`${name(song.settings)} @${bpm}: event ${i} ${JSON.stringify(e)} for ${JSON.stringify(n)}`);
      if (i > 0 && e.time < ev[i - 1].time + ev[i - 1].seconds - 1e-9) fail("sounds overlap");
    });
    if (Math.abs(songSeconds(song.settings, bpm) - totalLength(song.settings) * e8) > 1e-9) fail("song length");
  }
  if (song.settings.level === "hard") {
    const chords = chordsFor(song);
    for (const mode of ["drone", "chords"] as const) {
      const acc = accompanimentEvents(song, 96, mode);
      if (acc.length !== chords.length * (mode === "drone" ? 2 : 3)) fail("accompaniment count");
      for (const a of acc) if (a.midi < 33 || a.midi > 96) fail(`accompaniment note ${a.midi} outside the piano samples`);
      const home = rowsFor(song.settings)[0].midi % 12;
      for (const a of acc.filter((x) => x.time === 0)) {
        const rel = (((a.midi - home) % 12) + 12) % 12;
        const ok = mode === "drone" ? [0, 7] : { I: [0, 3, 4, 7], IV: [5, 8, 9, 0], V: [7, 11, 2] }[chords[0]];
        if (!ok.includes(rel)) fail(`${mode} bar 1 (${chords[0]}): ${rel} semitones above home isn't a chord tone`);
      }
    }
  }
}
const src = readFileSync("components/soundGarden/SoundGardenGame.tsx", "utf8");
if (!/playbackEvents\(s, b\)/.test(src) || !/schedulePianoTone\(c, out, e\.midi, p\.t0 \+ e\.time/.test(src)) fail("the game doesn't schedule exactly playbackEvents' pitch and time");
if (!/playPianoMidi\(rows\[row\]\.midi/.test(src)) fail("planting doesn't sound the row's pitch");

// --- exports -----------------------------------------------------------------------------------
function readMidi(bytes: Uint8Array) {
  let i = 0;
  const str = (n: number) => String.fromCharCode(...bytes.slice(i, (i += n)));
  const u = (n: number) => {
    let v = 0;
    for (let k = 0; k < n; k++) v = v * 256 + bytes[i++];
    return v;
  };
  const vl = () => {
    let v = 0;
    let b;
    do {
      b = bytes[i++];
      v = (v << 7) | (b & 0x7f);
    } while (b & 0x80);
    return v;
  };
  if (str(4) !== "MThd" || u(4) !== 6) throw new Error("header");
  const format = u(2);
  const tracks = u(2);
  const ppq = u(2);
  if (str(4) !== "MTrk") throw new Error("track");
  const len = u(4);
  const endAt = i + len;
  let tick = 0;
  const on = new Map<number, number>();
  const notes: { midi: number; start: number; end: number }[] = [];
  const meta: Record<number, number[]> = {};
  let ended = false;
  while (i < endAt) {
    tick += vl();
    const st = bytes[i++];
    if (st === 0xff) {
      const type = bytes[i++];
      const l = vl();
      meta[type] = Array.from(bytes.slice(i, i + l));
      i += l;
      if (type === 0x2f) ended = true;
    } else if ((st & 0xf0) === 0x90 && bytes[i + 1] > 0) {
      on.set(bytes[i], tick);
      i += 2;
    } else if ((st & 0xf0) === 0x80 || (st & 0xf0) === 0x90) {
      const m = bytes[i];
      notes.push({ midi: m, start: on.get(m)!, end: tick });
      on.delete(m);
      i += 2;
    } else if ((st & 0xf0) === 0xc0) i += 1;
    else throw new Error(`status ${st}`);
  }
  return { format, tracks, ppq, notes: notes.sort((a, b) => a.start - b.start), meta, ended, open: on.size, endTick: tick };
}

function readXml(xml: string) {
  const measures = [...xml.matchAll(/<measure number="(\d+)">([\s\S]*?)<\/measure>/g)].map((m) => m[2]);
  const STEP: Record<string, number> = SEMI;
  let pos = 0;
  const notes: { midi: number; start: number; dur: number; beam: string | null; type: string | null; dot: boolean }[] = [];
  const sums: number[] = [];
  for (const m of measures) {
    let sum = 0;
    for (const n of m.matchAll(/<note>([\s\S]*?)<\/note>/g)) {
      const body = n[1];
      const dur = Number(/<duration>(\d+)<\/duration>/.exec(body)![1]);
      if (!body.includes("<rest")) {
        const step = /<step>([A-G])<\/step>/.exec(body)![1];
        const alter = Number(/<alter>(-?\d)<\/alter>/.exec(body)?.[1] ?? 0);
        const octave = Number(/<octave>(\d)<\/octave>/.exec(body)![1]);
        notes.push({ midi: 12 * (octave + 1) + STEP[step] + alter, start: pos, dur, beam: /<beam number="1">(\w+)<\/beam>/.exec(body)?.[1] ?? null, type: /<type>(\w+)<\/type>/.exec(body)?.[1] ?? null, dot: body.includes("<dot/>") });
      }
      pos += dur;
      sum += dur;
    }
    sums.push(sum);
  }
  return {
    notes,
    sums,
    divisions: Number(/<divisions>(\d+)<\/divisions>/.exec(xml)?.[1]),
    fifths: Number(/<fifths>(-?\d+)<\/fifths>/.exec(xml)?.[1]),
    mode: /<mode>(\w+)<\/mode>/.exec(xml)?.[1],
    beats: /<beats>(\d)<\/beats><beat-type>(\d)<\/beat-type>/.exec(xml)?.slice(1).join("/"),
    clef: /<clef><sign>([GF])<\/sign><line>(\d)<\/line><\/clef>/.exec(xml)?.slice(1).join(""),
    title: /<work-title>([^<]*)<\/work-title>/.exec(xml)?.[1],
  };
}

const TYPE: Record<number, [string, boolean]> = { 8: ["whole", false], 6: ["half", true], 4: ["half", false], 3: ["quarter", true], 2: ["quarter", false], 1: ["eighth", false] };
let exported = 0;
for (const song of songs.filter((_, i) => i % 3 === 0)) {
  exported++;
  const { settings: s } = song;
  const rows = rowsFor(s);
  const bpm = 60 + Math.floor(rand() * 80);
  const want = song.notes.map((n) => ({ midi: rows[n.row].midi, start: n.start, dur: n.dur }));
  // MIDI
  try {
    const m = readMidi(songToMidi(song, "Test & <Song>", bpm));
    if (m.format !== 0 || m.tracks !== 1 || m.ppq !== MIDI_PPQ) fail("MIDI header");
    const got = m.notes.map((n) => ({ midi: n.midi, start: n.start / (MIDI_PPQ / 2), dur: (n.end - n.start) / (MIDI_PPQ / 2) }));
    if (JSON.stringify(got) !== JSON.stringify(want)) fail(`${name(s)}: MIDI notes ${JSON.stringify(got)} ≠ ${JSON.stringify(want)}`);
    if (m.open || !m.ended) fail("MIDI: notes left on, or no end of track");
    const tempo = (m.meta[0x51][0] << 16) | (m.meta[0x51][1] << 8) | m.meta[0x51][2];
    if (tempo !== Math.round(60_000_000 / bpm)) fail("MIDI tempo");
    if (m.meta[0x58][0] !== Number(s.meter[0]) || m.meta[0x58][1] !== 2) fail("MIDI time signature");
    const sf = m.meta[0x59][0] > 127 ? m.meta[0x59][0] - 256 : m.meta[0x59][0];
    if (sf !== KEYS[s.key].fifths || m.meta[0x59][1] !== (KEYS[s.key].minor ? 1 : 0)) fail("MIDI key signature");
    if (m.endTick !== totalLength(s) * (MIDI_PPQ / 2)) fail("MIDI length isn't the whole song");
  } catch (e) {
    fail(`${name(s)}: MIDI unreadable (${(e as Error).message})`);
  }
  // MusicXML
  const xmlText = songToMusicXml(song, "Test & <Song>");
  const x = readXml(xmlText);
  const gotX = x.notes.map((n) => ({ midi: n.midi, start: n.start, dur: n.dur }));
  if (JSON.stringify(gotX) !== JSON.stringify(want)) fail(`${name(s)}: MusicXML notes ${JSON.stringify(gotX)} ≠ ${JSON.stringify(want)}`);
  if (x.sums.length !== barsFor(s.level) || x.sums.some((v) => v !== barLength(s.meter))) fail(`${name(s)}: MusicXML measures ${x.sums}`);
  if (x.divisions !== 2 || x.fifths !== KEYS[s.key].fifths || x.mode !== (KEYS[s.key].minor ? "minor" : "major") || x.beats !== s.meter || x.clef !== (s.clef === "treble" ? "G2" : "F4")) fail(`${name(s)}: MusicXML attributes`);
  if (x.title !== "Test &amp; &lt;Song&gt;") fail("MusicXML title not escaped");
  x.notes.forEach((n) => {
    if (n.type !== TYPE[n.dur][0] || n.dot !== TYPE[n.dur][1]) fail(`MusicXML type for ${n.dur}: ${n.type}${n.dot ? "." : ""}`);
  });
  const ev = notation(song).flat().filter((e) => e.kind === "note");
  ev.forEach((e, i) => e.kind === "note" && (e.beam ?? null) !== x.notes[i]?.beam && fail(`${name(s)}: MusicXML beam differs from the staff`));
  if ((xmlText.match(/<note>/g) ?? []).length !== notation(song).flat().length) fail("MusicXML: one <note> per staff event");
}

// --- challenges ---------------------------------------------------------------------------------
{
  const S = med;
  const song = (notes: GNote[]): Song => ({ settings: S, notes });
  const tune = [
    { row: 0, start: 0, dur: 2 },
    { row: 1, start: 2, dur: 2 },
    { row: 2, start: 4, dur: 4 },
    { row: 2, start: 8, dur: 2 },
    { row: 1, start: 10, dur: 2 },
    { row: 1, start: 16, dur: 2 },
    { row: 0, start: 28, dur: 4 },
  ];
  const c = (id: Parameters<typeof checkChallenge>[0], n: GNote[]) => checkChallenge(id, song(n)).met;
  if (!c("start-end-home", tune) || c("start-end-home", tune.slice(0, -1))) fail("start and end on Do");
  if (!c("use-rest", tune) || c("use-rest", tune.slice(0, 3))) fail("use a rest");
  if (!c("steps-only", tune.slice(0, 5)) || c("steps-only", [{ row: 0, start: 0, dur: 2 }, { row: 4, start: 2, dur: 2 }, { row: 3, start: 4, dur: 2 }, { row: 2, start: 6, dur: 2 }])) fail("steps only");
  if (!c("question-answer", tune) || c("question-answer", [...tune.slice(0, 2), { row: 0, start: 12, dur: 2 }, tune[6]])) fail("question and answer");
  if (!c("same-rhythm", [{ row: 0, start: 0, dur: 4 }, { row: 1, start: 4, dur: 4 }, { row: 3, start: 8, dur: 4 }, { row: 2, start: 12, dur: 4 }]) || c("same-rhythm", tune)) fail("same rhythm");
  if (challengeText("start-end-home", S, "solfege") !== "Start and end on Do" || challengeText("start-end-home", S, "letters") !== "Start and end on C") fail("C major challenge wording");
  for (const key of ["G", "F", "Am"] as const) {
    const t = challengeText("start-end-home", normalizeSettings({ level: "hard", key }), "solfege");
    if (t !== "Start and end on the home note") fail(`${key}: challenge says "${t}"`);
  }
  if (challengesFor(normalizeSettings({ level: "easy" })).includes("question-answer")) fail("Easy (2 bars) can't have question-and-answer");
  const am = normalizeSettings({ level: "hard", key: "Am" });
  if (!checkChallenge("start-end-home", { settings: am, notes: [{ row: 0, start: 0, dur: 2 }, { row: 7, start: 60, dur: 4 }] }).met) fail("A minor's home note is La (rows 0 and 7)");
}
for (const t of Object.keys(TOOLS) as ToolId[]) if (TOOLS[t].dur < 1) fail(`tool ${t}`);

// --- registry, page, content ---------------------------------------------------------------------------
const g = GAMES.find((x) => x.id === "sound-garden");
if (!g) fail("Sound Garden isn't in the registry");
else {
  if (g.skill !== "create" || SKILLS.create.label !== "Create / Composing") fail("registry: not in Create / Composing");
  if (g.generator !== null) fail("registry: stage 1 is practice only (generator null → Assign soon)");
  if (g.route !== "/games/sound-garden" || !existsSync("app/games/sound-garden/page.tsx")) fail("registry: page");
  if (SPOTS.create.length < 2) fail("Create / Composing needs a Coming soon spot");
}
if (existsSync("app/games/sound-garden-mockup")) fail("the mockup page is still there");
const files = ["lib/soundGarden/music.ts", "lib/soundGarden/export.ts", "lib/soundGarden/storage.ts", "components/soundGarden/SoundGardenGame.tsx", "components/soundGarden/Staff.tsx", "components/soundGarden/GardenArt.tsx", "app/games/sound-garden/page.tsx"];
for (const f of files) if (/[֐-׿]|israel|hebrew/i.test(readFileSync(f, "utf8"))) fail(`${f}: not allowed content`);
if (/supabase/i.test(files.map((f) => readFileSync(f, "utf8")).join("\n"))) fail("stage 1 must not touch the database");

if (failures) {
  console.error(`\n${failures} problem(s) found.`);
  process.exit(1);
}
console.log(
  `✓ Sound Garden: ${ALL_SETTINGS.length} level/key/clef/metre set-ups map every row to the right pitch and colour; ${songs.length} random melodies stay valid; ${barsChecked} bars add up with correct rests, beams and flags; playback timing exact at 4 tempos; ${exported} MIDI + MusicXML exports read back to exactly the composed notes; challenges, registry and content checked.`
);
