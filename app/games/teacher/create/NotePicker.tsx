"use client";

import { glyphPaths, GLYPH_UNITS_PER_SPACE } from "@/lib/noteGlyphs";
import { noteName, type Clef, type NamingSystem, type NoteSpec } from "@/lib/noteReading";
import { NOTE_POSITION_RANGE, noteAt, noteKey } from "@/lib/customGames";
import { playNote, unlockNoteAudio } from "@/lib/playNote";
import { colors, radius } from "@/lib/theme";

// Create a Game, Note Reading: one staff per clef showing every note the
// template allows, low to high. Tap a note to put it in the game (dark) or
// take it out (faint); it plays as you tap.

const SPACE = 10;
const HALF = SPACE / 2;
const TOP = 13.5;
const BOTTOM = -5.5;
const COL = 22;
const LEFT = 40;
const HEAD_W = (425 / GLYPH_UNITS_PER_SPACE) * SPACE;
const SCALE = SPACE / GLYPH_UNITS_PER_SPACE;
const [LO, HI] = NOTE_POSITION_RANGE;
const POSITIONS = Array.from({ length: HI - LO + 1 }, (_, i) => LO + i);
const WIDTH = LEFT + POSITIONS.length * COL + 6;
const HEIGHT = (TOP - BOTTOM) * HALF + 12;
const yOf = (p: number) => (TOP - p) * HALF;

function ClefStaff({
  clef,
  selected,
  naming,
  onToggle,
}: {
  clef: Clef;
  selected: Set<string>;
  naming: NamingSystem;
  onToggle: (n: NoteSpec) => void;
}) {
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="group"
      aria-label={`${clef === "treble" ? "Treble" : "Bass"} clef notes`}
      style={{ display: "block", width: "100%", height: "auto", touchAction: "manipulation" }}
    >
      <g fill="#1f1f1f">
        {[0, 2, 4, 6, 8].map((l) => (
          <rect key={l} x={2} y={yOf(l) - 0.5} width={WIDTH - 4} height={1} />
        ))}
        <path
          d={clef === "treble" ? glyphPaths.gClef : glyphPaths.fClef}
          transform={`translate(6 ${clef === "treble" ? yOf(2) : yOf(6)}) scale(${SCALE})`}
        />
      </g>
      {POSITIONS.map((p, i) => {
        const n = noteAt(clef, p);
        const on = selected.has(noteKey(n));
        const cx = LEFT + i * COL + COL / 2;
        const y = yOf(p);
        const fill = on ? colors.blueText : "#c9c4b2";
        const ledgers: number[] = [];
        for (let l = -2; l >= p; l -= 2) ledgers.push(l);
        for (let l = 10; l <= p; l += 2) ledgers.push(l);
        const label = noteName(n.step, null, naming);
        return (
          <g
            key={p}
            role="checkbox"
            aria-checked={on}
            aria-label={`${label}${n.octave}`}
            tabIndex={0}
            onClick={() => onToggle(n)}
            onKeyDown={(e) => {
              if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                onToggle(n);
              }
            }}
            style={{ cursor: "pointer", outline: "none" }}
          >
            <rect x={cx - COL / 2} y={0} width={COL} height={HEIGHT} fill={on ? "rgba(59,92,196,0.08)" : "transparent"} />
            {ledgers.map((l) => (
              <rect key={l} x={cx - HEAD_W / 2 - 3} y={yOf(l) - 0.7} width={HEAD_W + 6} height={1.4} fill="#1f1f1f" opacity={on ? 1 : 0.35} />
            ))}
            <path d={glyphPaths.noteheadBlack} transform={`translate(${cx - HEAD_W / 2} ${y}) scale(${SCALE})`} fill={fill} />
            <text
              x={cx}
              y={HEIGHT - 2}
              textAnchor="middle"
              fontSize={7}
              fontWeight={800}
              fill={on ? colors.blueText : "#9c9786"}
              style={{ fontFamily: "inherit" }}
            >
              {label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export default function NotePicker({
  notes,
  naming,
  onChange,
}: {
  notes: NoteSpec[];
  naming: NamingSystem;
  onChange: (notes: NoteSpec[]) => void;
}) {
  const selected = new Set(notes.map(noteKey));

  function toggle(n: NoteSpec) {
    unlockNoteAudio();
    const k = noteKey(n);
    if (selected.has(k)) onChange(notes.filter((x) => noteKey(x) !== k));
    else {
      playNote(n);
      onChange([...notes, n]);
    }
  }

  function setClef(clef: Clef, positions: number[] | null) {
    const others = notes.filter((n) => n.clef !== clef);
    onChange(positions ? [...others, ...positions.map((p) => noteAt(clef, p))] : others);
  }

  const quick: { label: string; positions: number[] }[] = [
    { label: "Lines", positions: [0, 2, 4, 6, 8] },
    { label: "Spaces", positions: [1, 3, 5, 7] },
    { label: "All on the staff", positions: [-1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9] },
  ];
  const chip: React.CSSProperties = {
    fontSize: "0.75rem",
    fontWeight: 800,
    padding: "0.3rem 0.65rem",
    borderRadius: radius.pill,
    border: "none",
    background: colors.blueBackground,
    color: colors.blueText,
    cursor: "pointer",
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      {(["treble", "bass"] as Clef[]).map((clef) => {
        const count = notes.filter((n) => n.clef === clef).length;
        return (
          <div key={clef} style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexWrap: "wrap" }}>
              <span style={{ fontWeight: 900 }}>{clef === "treble" ? "Treble clef" : "Bass clef"}</span>
              <span style={{ fontSize: "0.8rem", fontWeight: 700, opacity: 0.6, marginRight: "auto" }}>
                {count} note{count === 1 ? "" : "s"}
              </span>
              {quick.map((q) => (
                <button key={q.label} type="button" style={chip} onClick={() => setClef(clef, q.positions)}>
                  {q.label}
                </button>
              ))}
              <button type="button" style={{ ...chip, background: colors.scoreBoxBg, color: colors.textPrimary }} onClick={() => setClef(clef, null)}>
                Clear
              </button>
            </div>
            <div style={{ background: colors.white, borderRadius: radius.card, padding: "0.4rem 0.5rem", border: `1px solid ${colors.inputBorder}` }}>
              <ClefStaff clef={clef} selected={selected} naming={naming} onToggle={toggle} />
            </div>
          </div>
        );
      })}
      <p style={{ margin: 0, fontSize: "0.8rem", fontWeight: 600, opacity: 0.65 }}>
        Tap a note to add it to your game, tap again to take it out. From one ledger line below the staff to one above.
      </p>
    </div>
  );
}
