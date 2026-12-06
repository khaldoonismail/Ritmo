import type { ReactNode } from "react";
import { BRAVURA, SPACE, type GlyphName } from "@/lib/magicLibrary/bravura";

// The engraved drawing of each Magic Library symbol, as light 2D SVG.
// Glyphs are Bravura outlines (lib/magicLibrary/bravura.ts); staff lines,
// stems, bar lines, beams, ties and hairpins follow Bravura's own engraving
// defaults (staff line 0.13 sp, stem 0.12 sp and 3.5 sp long, thin bar
// line 0.16 sp, thick 0.5 sp, ledger lines 0.16 sp reaching 0.4 sp past
// the note head, beam 0.5 sp).
//
// Units: one staff space = 10. Staff lines at y = 0 (5th line, top) …
// 40 (1st line, bottom). A note position `p` counts half-spaces up from
// the bottom line: p 0 = bottom line, p 1 = 1st space … p 8 = top line.

const S = 10;
const K = S / SPACE;
const INK = "#1E1A2B";
const SERIF = "'Times New Roman', Times, Georgia, serif";

const HEAD = { black: 425 * K, half: 425 * K, whole: 608 * K };
const STEM_W = 1.2;
const STEM_LEN = 35;
const STAFF_LINE = 1.3;
const THIN = 1.6;
const THICK = 5;

const yOf = (p: number) => 40 - p * 5;

function Gl({ n, x, y, s = 1 }: { n: GlyphName; x: number; y: number; s?: number }) {
  return <path d={BRAVURA[n]} transform={`translate(${r(x)} ${r(y)}) scale(${r(K * s, 5)})`} fill={INK} />;
}

function r(v: number, d = 2) {
  const m = 10 ** d;
  return Math.round(v * m) / m;
}

function Staff({ x0 = 0, x1 }: { x0?: number; x1: number }) {
  return (
    <g>
      {[0, 10, 20, 30, 40].map((y) => (
        <rect key={y} x={x0} y={y - STAFF_LINE / 2} width={x1 - x0} height={STAFF_LINE} fill={INK} />
      ))}
    </g>
  );
}

function Ledgers({ x, p, w }: { x: number; p: number; w: number }) {
  const lines: number[] = [];
  for (let q = -2; q >= p; q -= 2) lines.push(q);
  for (let q = 10; q <= p; q += 2) lines.push(q);
  return (
    <>
      {lines.map((q) => (
        <rect key={q} x={x - 4} y={yOf(q) - 0.8} width={w + 8} height={1.6} fill={INK} />
      ))}
    </>
  );
}

type Value = "whole" | "half" | "quarter" | "eighth" | "16th";

// A note: head at (x, p), stem up or down (auto: up below the middle line).
function Note({ x, p, v, stem, dot, s = 1, flag = true }: { x: number; p: number; v: Value; stem?: "up" | "down"; dot?: boolean; s?: number; flag?: boolean }) {
  const y = yOf(p);
  const dir = stem ?? (p < 4 ? "up" : "down");
  const headName: GlyphName = v === "whole" ? "noteheadWhole" : v === "half" ? "noteheadHalf" : "noteheadBlack";
  const hw = (v === "whole" ? HEAD.whole : HEAD.black) * s;
  const parts: ReactNode[] = [<Ledgers key="l" x={x} p={p} w={hw} />, <Gl key="h" n={headName} x={x} y={y} s={s} />];
  if (v !== "whole") {
    const len = STEM_LEN * s;
    const sw = STEM_W * Math.max(s, 0.8);
    if (dir === "up") {
      const sx = x + hw - sw;
      parts.push(<rect key="s" x={sx} y={y - len} width={sw} height={len - 1.68 * s} fill={INK} />);
      if (flag && (v === "eighth" || v === "16th")) parts.push(<Gl key="f" n={v === "eighth" ? "flag8thUp" : "flag16thUp"} x={sx} y={y - len} s={s} />);
    } else {
      parts.push(<rect key="s" x={x} y={y + 1.68 * s} width={sw} height={len - 1.68 * s} fill={INK} />);
      if (flag && v === "eighth") parts.push(<Gl key="f" n="flag8thDown" x={x} y={y + len} s={s} />);
    }
  }
  if (dot) {
    // a dot on a line moves up into the space above
    const dy = p % 2 === 0 ? -5 : 0;
    parts.push(<Gl key="d" n="augmentationDot" x={x + hw + 3} y={y + dy} />);
  }
  return <g>{parts}</g>;
}

// A tie or slur: a curved, tapered line from (x1,y) to (x2,y), bulging by `d`
// (positive = downwards).
function Curve({ x1, x2, y, d, y2 }: { x1: number; x2: number; y: number; d: number; y2?: number }) {
  const ye = y2 ?? y;
  const mx = (x1 + x2) / 2;
  const my = (y + ye) / 2;
  const t = Math.sign(d) * 3.2; // mid thickness ≈ 0.12 sp … tapered ends
  return <path d={`M${r(x1)} ${r(y)} Q${r(mx)} ${r(my + d * 2)} ${r(x2)} ${r(ye)} Q${r(mx)} ${r(my + d * 2 - t)} ${r(x1)} ${r(y)}Z`} fill={INK} />;
}

function Bar({ x, kind = "thin" }: { x: number; kind?: "thin" | "thick" }) {
  const w = kind === "thin" ? THIN : THICK;
  return <rect x={x} y={-STAFF_LINE / 2} width={w} height={40 + STAFF_LINE} fill={INK} />;
}

function RepeatDots({ x }: { x: number }) {
  return (
    <>
      <Gl n="augmentationDot" x={x} y={15} />
      <Gl n="augmentationDot" x={x} y={25} />
    </>
  );
}

// Time signature digits centred on x.
function TimeSig({ x, top, bottom }: { x: number; top: string; bottom: string }) {
  const W: Record<string, number> = { "1": 452, "2": 613, "3": 577, "4": 648, "6": 596, "8": 599, "9": 596 };
  const row = (digits: string, y: number) => {
    const total = digits.split("").reduce((a, c) => a + W[c] * K, 0) + (digits.length - 1) * 0.5;
    let cx = x - total / 2;
    return digits.split("").map((c, i) => {
      const g = <Gl key={`${y}-${i}`} n={`timeSig${c}` as GlyphName} x={cx} y={y} />;
      cx += W[c] * K + 0.5;
      return g;
    });
  };
  return (
    <g>
      {row(top, 10)}
      {row(bottom, 30)}
    </g>
  );
}

// Dynamic letters set side by side on a baseline (Bravura's dynamics).
function Dyn({ letters, x = 0, y = 0, s = 1 }: { letters: string; x?: number; y?: number; s?: number }) {
  const G: Record<string, { n: GlyphName; adv: number; lead: number }> = {
    p: { n: "dynamicPiano", adv: 527, lead: 60 },
    m: { n: "dynamicMezzo", adv: 642, lead: 0 },
    f: { n: "dynamicForte", adv: 524, lead: 150 },
    s: { n: "dynamicSforzando", adv: 330, lead: 0 },
    z: { n: "dynamicZ", adv: 351, lead: 20 },
  };
  let cx = x;
  return (
    <g>
      {letters.split("").map((c, i) => {
        const g = G[c];
        if (i > 0) cx -= g.lead * K * s;
        const el = <Gl key={i} n={g.n} x={cx} y={y} s={s} />;
        cx += (g.adv + 10) * K * s;
        return el;
      })}
    </g>
  );
}

function Word({ text, italic = true, bold = false, size = 16 }: { text: string; italic?: boolean; bold?: boolean; size?: number }) {
  return (
    <text x={0} y={0} fontFamily={SERIF} fontStyle={italic ? "italic" : "normal"} fontWeight={bold ? 700 : 400} fontSize={size} fill={INK} textAnchor="middle" dominantBaseline="central">
      {text}
    </text>
  );
}

interface Art {
  vb: [number, number, number, number];
  body: ReactNode;
}

const staffBox = (w: number, top = -15, bottom = 55): [number, number, number, number] => [-4, top, w + 8, bottom - top];

// Text-only symbols: width from the text length.
function wordArt(text: string, opts: { italic?: boolean; bold?: boolean } = {}): Art {
  const w = Math.max(40, text.length * 8.4 + 10);
  return { vb: [-w / 2, -14, w, 28], body: <Word text={text} italic={opts.italic ?? true} bold={opts.bold} /> };
}

function noteArt(v: Value, dot = false): Art {
  return {
    vb: staffBox(40),
    body: (
      <>
        <Staff x1={40} />
        <Note x={v === "whole" ? 11 : 13} p={3} v={v} dot={dot} stem="up" />
      </>
    ),
  };
}

function restArt(n: GlyphName, y: number): Art {
  return {
    vb: staffBox(40),
    body: (
      <>
        <Staff x1={40} />
        <Gl n={n} x={n === "restWhole" || n === "restHalf" ? 12.5 : 14} y={y} />
      </>
    ),
  };
}

function accidentalArt(n: GlyphName, gx: number, nx: number): Art {
  return {
    vb: staffBox(44),
    body: (
      <>
        <Staff x1={44} />
        <Gl n={n} x={gx} y={25} />
        <Note x={nx} p={3} v="quarter" stem="up" />
      </>
    ),
  };
}

function timeArt(top: string, bottom: string): Art {
  return {
    vb: staffBox(40),
    body: (
      <>
        <Staff x1={40} />
        <TimeSig x={20} top={top} bottom={bottom} />
      </>
    ),
  };
}

function dynArt(letters: string): Art {
  // advance widths as in <Dyn>, so the box fits the letters exactly
  const ADV: Record<string, number> = { p: 537, m: 652, f: 534, s: 340, z: 361 };
  const LEAD: Record<string, number> = { p: 60, m: 0, f: 150, s: 0, z: 20 };
  const w = letters.split("").reduce((a, c, i) => a + ADV[c] - (i > 0 ? LEAD[c] : 0), 0) * K;
  return { vb: [-7, -20, w + 10, 28], body: <Dyn letters={letters} /> };
}

// An ornament or articulation above a stem-down note in the 3rd space.
function markArt(mark: ReactNode): Art {
  return {
    vb: staffBox(36, -26),
    body: (
      <>
        <Staff x1={36} />
        <Note x={12} p={5} v="quarter" stem="down" />
        {mark}
      </>
    ),
  };
}
const headCentre = 12 + HEAD.black / 2;
const centred = (w: number) => headCentre - (w * K) / 2;

function graceArt(slash: boolean): Art {
  const s = 0.62;
  const gx = 6;
  const gp = 3;
  const gy = yOf(gp);
  const sx = gx + HEAD.black * s - STEM_W * 0.8;
  const top = gy - STEM_LEN * s;
  return {
    vb: staffBox(48),
    body: (
      <>
        <Staff x1={48} />
        <Note x={gx} p={gp} v="eighth" stem="up" s={s} />
        {slash && <rect x={sx - 6} y={top + 8.4} width={14} height={1.5} transform={`rotate(-42 ${sx + 1} ${top + 9})`} fill={INK} />}
        <Curve x1={gx + 4} x2={30} y={gy + 4.5} y2={yOf(2) + 5} d={2} />
        <Note x={28} p={2} v="quarter" stem="up" />
      </>
    ),
  };
}

export const ART: Record<string, () => Art> = {
  "treble-clef": () => ({ vb: staffBox(44, -26, 66), body: (<><Staff x1={44} /><Gl n="gClef" x={8} y={30} /></>) }),
  "bass-clef": () => ({ vb: staffBox(44), body: (<><Staff x1={44} /><Gl n="fClef" x={8} y={10} /></>) }),
  "alto-clef": () => ({ vb: staffBox(44), body: (<><Staff x1={44} /><Gl n="cClef" x={8} y={20} /></>) }),

  semibreve: () => noteArt("whole"),
  minim: () => noteArt("half"),
  crotchet: () => noteArt("quarter"),
  quaver: () => noteArt("eighth"),
  semiquaver: () => noteArt("16th"),
  "dotted-minim": () => noteArt("half", true),
  "dotted-crotchet": () => noteArt("quarter", true),

  "semibreve-rest": () => restArt("restWhole", 10),
  "minim-rest": () => restArt("restHalf", 20),
  "crotchet-rest": () => restArt("restQuarter", 20),
  "quaver-rest": () => restArt("rest8th", 20),
  "semiquaver-rest": () => restArt("rest16th", 20),

  sharp: () => accidentalArt("accidentalSharp", 5, 22),
  flat: () => accidentalArt("accidentalFlat", 8, 22),
  natural: () => accidentalArt("accidentalNatural", 9, 22),
  "double-sharp": () => accidentalArt("accidentalDoubleSharp", 7, 22),
  "double-flat": () => accidentalArt("accidentalDoubleFlat", 3, 24),

  "bar-line": () => ({ vb: staffBox(64), body: (<><Staff x1={64} /><Note x={11} p={3} v="quarter" /><Bar x={31.2} /><Note x={43} p={3} v="quarter" /><Bar x={62.4} /></>) }),
  "double-bar-line": () => ({ vb: staffBox(64), body: (<><Staff x1={64} /><Note x={9} p={3} v="quarter" /><Bar x={28} /><Bar x={33.6} /><Note x={45} p={3} v="quarter" /></>) }),
  "repeat-signs": () => ({
    vb: staffBox(80),
    body: (
      <>
        <Staff x1={80} />
        <Bar x={0} kind="thick" />
        <Bar x={9} />
        <RepeatDots x={14} />
        <Note x={24} p={3} v="quarter" />
        <Note x={42} p={4} v="quarter" />
        <RepeatDots x={61} />
        <Bar x={68} />
        <Bar x={73.6 - 0.6} kind="thick" />
      </>
    ),
  }),

  p: () => dynArt("p"),
  f: () => dynArt("f"),
  mp: () => dynArt("mp"),
  mf: () => dynArt("mf"),
  pp: () => dynArt("pp"),
  ff: () => dynArt("ff"),
  sfz: () => dynArt("sfz"),
  "cresc-hairpin": () => ({ vb: [-4, -14, 72, 28], body: <path d="M64 -8 L0 0 L64 8" fill="none" stroke={INK} strokeWidth={1.4} strokeLinejoin="miter" /> }),
  "dim-hairpin": () => ({ vb: [-4, -14, 72, 28], body: <path d="M0 -8 L64 0 L0 8" fill="none" stroke={INK} strokeWidth={1.4} strokeLinejoin="miter" /> }),

  "time-2-4": () => timeArt("2", "4"),
  "time-3-4": () => timeArt("3", "4"),
  "time-4-4": () => timeArt("4", "4"),
  "time-6-8": () => timeArt("6", "8"),
  "time-3-8": () => timeArt("3", "8"),
  "time-9-8": () => timeArt("9", "8"),
  "time-12-8": () => ({ vb: staffBox(48), body: (<><Staff x1={48} /><TimeSig x={24} top="12" bottom="8" /></>) }),

  accent: () => markArt(<Gl n="articAccentAbove" x={centred(488)} y={-6} />),
  staccato: () => markArt(<Gl n="articStaccatoAbove" x={centred(121)} y={6.7} />),
  tenuto: () => markArt(<Gl n="articTenutoAbove" x={centred(487)} y={5.9} />),
  fermata: () => markArt(<Gl n="fermataAbove" x={centred(871)} y={-5} />),
  trill: () => markArt(<Gl n="ornamentTrill" x={centred(750)} y={-7} />),
  mordent: () => markArt(<Gl n="ornamentShortTrill" x={centred(1044)} y={-7} />),
  turn: () => markArt(<Gl n="ornamentTurn" x={centred(662)} y={-7} />),

  tie: () => ({
    vb: staffBox(60),
    body: (
      <>
        <Staff x1={60} />
        <Note x={10} p={2} v="quarter" stem="up" />
        <Note x={40} p={2} v="quarter" stem="up" />
        <Curve x1={18} x2={44} y={yOf(2) + 4} d={3} />
      </>
    ),
  }),
  slur: () => ({
    vb: staffBox(72),
    body: (
      <>
        <Staff x1={72} />
        <Note x={8} p={0} v="quarter" stem="up" />
        <Note x={30} p={1} v="quarter" stem="up" />
        <Note x={52} p={2} v="quarter" stem="up" />
        <Curve x1={13} x2={57} y={yOf(0) + 5} y2={yOf(2) + 5} d={3.5} />
      </>
    ),
  }),

  "dc-al-fine": () => wordArt("D.C. al Fine", { bold: true }),
  ds: () => wordArt("D.S.", { bold: true }),
  fine: () => wordArt("Fine", { bold: true }),
  segno: () => ({ vb: [-6, -36, 34, 44], body: <Gl n="segno" x={0} y={0} /> }),
  coda: () => ({ vb: [-6, -42, 52, 56], body: <Gl n="coda" x={0} y={0} /> }),
  volta: () => ({
    vb: staffBox(116, -30),
    body: (
      <>
        <Staff x1={116} />
        <Note x={18} p={3} v="whole" />
        <RepeatDots x={44} />
        <Bar x={51} />
        <Bar x={55.6} kind="thick" />
        <Note x={78} p={3} v="whole" />
        <Bar x={107} />
        <Bar x={111.2 - 0.6} kind="thick" />
        {/* the brackets: 1. closed (hook at both ends), 2. open */}
        <path d="M2 -6 V-18 H58 V-6" fill="none" stroke={INK} strokeWidth={1.1} />
        <text x={5} y={-10.5} fontFamily={SERIF} fontWeight={700} fontSize={9} fill={INK}>1.</text>
        <path d="M63 -6 V-18 H114" fill="none" stroke={INK} strokeWidth={1.1} />
        <text x={66} y={-10.5} fontFamily={SERIF} fontWeight={700} fontSize={9} fill={INK}>2.</text>
      </>
    ),
  }),

  largo: () => wordArt("Largo", { italic: false, bold: true }),
  adagio: () => wordArt("Adagio", { italic: false, bold: true }),
  andante: () => wordArt("Andante", { italic: false, bold: true }),
  moderato: () => wordArt("Moderato", { italic: false, bold: true }),
  allegro: () => wordArt("Allegro", { italic: false, bold: true }),
  presto: () => wordArt("Presto", { italic: false, bold: true }),
  rit: () => wordArt("rit."),
  rall: () => wordArt("rall."),
  accel: () => wordArt("accel."),
  "a-tempo": () => wordArt("a tempo"),
  legato: () => wordArt("legato"),
  cresc: () => wordArt("cresc."),
  dim: () => wordArt("dim."),

  "ledger-lines": () => ({
    vb: staffBox(56, -26, 66),
    body: (
      <>
        <Staff x1={56} />
        <Note x={10} p={-2} v="quarter" stem="up" />
        <Note x={34} p={10} v="quarter" stem="down" />
      </>
    ),
  }),
  triplet: () => {
    const xs = [8, 24, 40];
    const y = yOf(3);
    const top = y - STEM_LEN;
    const sx = (x: number) => x + HEAD.black - STEM_W;
    return {
      vb: staffBox(56, -26),
      body: (
        <>
          <Staff x1={56} />
          {xs.map((x) => (
            <Note key={x} x={x} p={3} v="eighth" stem="up" flag={false} />
          ))}
          <rect x={sx(xs[0])} y={top} width={sx(xs[2]) + STEM_W - sx(xs[0])} height={5} fill={INK} />
          <text x={(sx(xs[0]) + sx(xs[2])) / 2 + 0.6} y={top - 3} fontFamily={SERIF} fontStyle="italic" fontWeight={700} fontSize={10} fill={INK} textAnchor="middle">
            3
          </text>
        </>
      ),
    };
  },
  acciaccatura: () => graceArt(true),
  appoggiatura: () => graceArt(false),
  "8va": () => ({
    vb: staffBox(70, -30),
    body: (
      <>
        <Staff x1={70} />
        <Note x={10} p={7} v="quarter" stem="down" />
        <Note x={30} p={8} v="quarter" stem="down" />
        <Note x={50} p={9} v="quarter" stem="down" />
        <text x={6} y={-12} fontFamily={SERIF} fontStyle="italic" fontWeight={700} fontSize={11} fill={INK}>
          8<tspan fontSize={7} dy={-3}>va</tspan>
        </text>
        <path d="M25 -15.5 H64 V-9" fill="none" stroke={INK} strokeWidth={0.9} strokeDasharray="3 2.4" />
      </>
    ),
  }),
  ped: () => ({ vb: [-4, -26, 78, 32], body: (<><Gl n="keyboardPedalPed" x={0} y={0} /><Gl n="keyboardPedalUp" x={52} y={0} /></>) }),

  dolce: () => wordArt("dolce"),
  cantabile: () => wordArt("cantabile"),
  espressivo: () => wordArt("espressivo"),
  "con-moto": () => wordArt("con moto"),
  sostenuto: () => wordArt("sostenuto"),
  giocoso: () => wordArt("giocoso"),
  maestoso: () => wordArt("maestoso"),
  poco: () => wordArt("poco"),
  molto: () => wordArt("molto"),
  piu: () => wordArt("più"),
  meno: () => wordArt("meno"),
  sempre: () => wordArt("sempre"),
  subito: () => wordArt("subito"),
};

export default function SymbolArt({ id, style, title }: { id: string; style?: React.CSSProperties; title?: string }) {
  const make = ART[id];
  if (!make) return null;
  const { vb, body } = make();
  return (
    <svg viewBox={vb.map((v) => r(v)).join(" ")} preserveAspectRatio="xMidYMid meet" role="img" aria-label={title?.replace(/[{}]/g, "")} style={{ display: "block", width: "100%", height: "100%", overflow: "visible", ...style }}>
      {body}
    </svg>
  );
}
