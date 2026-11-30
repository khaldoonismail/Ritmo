// Sound Garden exports: a Standard MIDI File and a MusicXML score of the
// melody, exactly the composed notes (the accompaniment is not included).
// No browser code; scripts/check-sound-garden.ts reads both back.

import {
  DURATION_TYPE,
  KEYS,
  totalLength,
  notation,
  rowsFor,
  stemUp,
  staffPosition,
  type Song,
} from "./music";

// --- MIDI ---------------------------------------------------------------------------

export const MIDI_PPQ = 480; // ticks per quarter note
export const TICKS_PER_EIGHTH = MIDI_PPQ / 2;

function varLen(n: number): number[] {
  const bytes = [n & 0x7f];
  while ((n >>= 7)) bytes.unshift((n & 0x7f) | 0x80);
  return bytes;
}
const u32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
const ascii = (s: string) => Array.from(s).map((c) => (c.charCodeAt(0) < 128 ? c.charCodeAt(0) : 63));

// One track (format 0): name, tempo, time and key signature, piano, then
// each note on and off at its exact tick.
export function songToMidi(song: Song, name: string, bpm: number): Uint8Array {
  const { settings } = song;
  const rows = rowsFor(settings);
  const key = KEYS[settings.key];
  const [beats] = settings.meter.split("/").map(Number);
  const title = ascii(name.slice(0, 60));
  const events: { tick: number; order: number; bytes: number[] }[] = [
    { tick: 0, order: 0, bytes: [0xff, 0x03, ...varLen(title.length), ...title] },
    { tick: 0, order: 0, bytes: [0xff, 0x51, 0x03, ...u32(Math.round(60_000_000 / bpm)).slice(1)] },
    { tick: 0, order: 0, bytes: [0xff, 0x58, 0x04, beats, 2, 24, 8] },
    { tick: 0, order: 0, bytes: [0xff, 0x59, 0x02, key.fifths & 0xff, key.minor ? 1 : 0] },
    { tick: 0, order: 0, bytes: [0xc0, 0x00] },
  ];
  for (const n of song.notes) {
    const midi = rows[n.row].midi;
    events.push({ tick: n.start * TICKS_PER_EIGHTH, order: 2, bytes: [0x90, midi, 80] });
    events.push({ tick: (n.start + n.dur) * TICKS_PER_EIGHTH, order: 1, bytes: [0x80, midi, 0] });
  }
  // Note-offs before note-ons at the same tick.
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);
  const track: number[] = [];
  let last = 0;
  for (const e of events) {
    track.push(...varLen(e.tick - last), ...e.bytes);
    last = e.tick;
  }
  // The track lasts the whole song, trailing rests included.
  const endTick = Math.max(last, totalLength(settings) * TICKS_PER_EIGHTH);
  track.push(...varLen(endTick - last), 0xff, 0x2f, 0x00);
  const header = [...ascii("MThd"), ...u32(6), 0, 0, 0, 1, (MIDI_PPQ >> 8) & 0xff, MIDI_PPQ & 0xff];
  return new Uint8Array([...header, ...ascii("MTrk"), ...u32(track.length), ...track]);
}

// --- MusicXML ---------------------------------------------------------------------------

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// A partwise MusicXML 3.1 score, one part, divisions = 2 (an eighth is 1),
// with the same rests and beams the staff shows.
export function songToMusicXml(song: Song, name: string): string {
  const { settings } = song;
  const rows = rowsFor(settings);
  const key = KEYS[settings.key];
  const [beats, beatType] = settings.meter.split("/");
  const bars = notation(song);
  const lines: string[] = [];
  lines.push('<?xml version="1.0" encoding="UTF-8" standalone="no"?>');
  lines.push('<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">');
  lines.push('<score-partwise version="3.1">');
  lines.push(`  <work><work-title>${esc(name)}</work-title></work>`);
  lines.push("  <identification><encoding><software>Ritmo Sound Garden</software></encoding></identification>");
  lines.push('  <part-list><score-part id="P1"><part-name>Melody</part-name><score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument></score-part></part-list>');
  lines.push('  <part id="P1">');
  bars.forEach((events, b) => {
    lines.push(`    <measure number="${b + 1}">`);
    if (b === 0) {
      lines.push("      <attributes>");
      lines.push("        <divisions>2</divisions>");
      lines.push(`        <key><fifths>${key.fifths}</fifths><mode>${key.minor ? "minor" : "major"}</mode></key>`);
      lines.push(`        <time><beats>${beats}</beats><beat-type>${beatType}</beat-type></time>`);
      lines.push(settings.clef === "treble" ? "        <clef><sign>G</sign><line>2</line></clef>" : "        <clef><sign>F</sign><line>4</line></clef>");
      lines.push("      </attributes>");
    }
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.kind === "rest") {
        if (ev.wholeBar) lines.push(`      <note><rest measure="yes"/><duration>${ev.dur}</duration><voice>1</voice></note>`);
        else {
          const t = DURATION_TYPE[ev.dur];
          lines.push(`      <note><rest/><duration>${ev.dur}</duration><voice>1</voice><type>${t.type}</type>${t.dot ? "<dot/>" : ""}</note>`);
        }
        continue;
      }
      const p = rows[ev.row];
      const t = DURATION_TYPE[ev.dur];
      let positions = [staffPosition(p, settings.clef)];
      if (ev.beam) {
        const partner = events.find((o) => o !== ev && o.kind === "note" && o.beam && Math.floor(o.start / 2) === Math.floor(ev.start / 2));
        if (partner && partner.kind === "note") positions = [...positions, staffPosition(rows[partner.row], settings.clef)];
      }
      const stem = t.type === "whole" ? "" : `<stem>${stemUp(positions) ? "up" : "down"}</stem>`;
      const alter = p.alter ? `<alter>${p.alter}</alter>` : "";
      const beam = ev.beam ? `<beam number="1">${ev.beam}</beam>` : "";
      lines.push(
        `      <note><pitch><step>${p.step}</step>${alter}<octave>${p.octave}</octave></pitch><duration>${ev.dur}</duration><voice>1</voice><type>${t.type}</type>${t.dot ? "<dot/>" : ""}${stem}${beam}</note>`
      );
    }
    if (b === bars.length - 1) lines.push('      <barline location="right"><bar-style>light-heavy</bar-style></barline>');
    lines.push("    </measure>");
  });
  lines.push("  </part>");
  lines.push("</score-partwise>");
  return lines.join("\n") + "\n";
}

// A file name from the melody's name.
export function fileBase(name: string): string {
  const base = name
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 40);
  return base || "my-melody";
}
