"use client";

import { useMemo, type ReactNode } from "react";
import { beatStarts, hitsOf, voices, type Rating, type Rhythm } from "@/lib/rhythmVoyage/rhythms";
import { INK } from "./art";

// The rhythm circle (one turn = one cycle: Dum = a big dark dot, Tak = a
// lighter dot, a rest = a small dashed ring) and the rhythm in standard
// percussion notation (two lines: Tak above, Dum below; one line for a
// one-voice rhythm), with the words to say underneath.

export const DUM = "#2E2A5A";
export const TAK = "#FFE68A";
export const TAK_RING = "#D9A400";
export const ONE = "#F2A541";
export const ORANGE = "#F28C28";

export type Mark = { step: number; rating: Rating; label: string };
export const RATING_COLOUR: Record<Rating, string> = { perfect: "#21A35A", good: "#2E8BD8", miss: "#E8862A" };

export function RhythmCircle({
  r,
  size,
  pos,
  syllables = true,
  dots = true,
  ghost = false,
  marks = [],
  markScale = 1,
  hub,
}: {
  r: Rhythm;
  size: number;
  pos: number | null; // the playhead, in steps (fractional)
  syllables?: boolean;
  dots?: boolean; // false: the rhythm is hidden (Name that Rhythm)
  ghost?: boolean; // faded (Echo: your turn)
  marks?: Mark[];
  markScale?: number; // bigger result dots (Echo on a tablet)
  hub?: ReactNode;
}) {
  const n = r.pattern.length;
  const c = size / 2;
  const R = size * 0.34;
  const ang = (p: number) => (p / n) * Math.PI * 2 - Math.PI / 2;
  const pt = (p: number, rad: number) => [c + Math.cos(ang(p)) * rad, c + Math.sin(ang(p)) * rad];
  const cur = pos == null ? -1 : Math.floor(pos + 1e-6) % n;
  const hits = hitsOf(r);
  const many = n > 12;
  // dots get smaller when there are many steps
  const big = Math.min(size * 0.078, (Math.PI * R) / n * 0.95);
  const small = big * 0.77;
  const sweep =
    pos == null
      ? null
      : (() => {
          const [x, y] = pt(pos % n, R);
          const large = (pos % n) / n > 0.5 ? 1 : 0;
          return `M${c} ${c} L${c} ${c - R} A${R} ${R} 0 ${large} 1 ${x} ${y} Z`;
        })();
  const starts = beatStarts(r);
  const dotR = Math.max(7, size * 0.03 * Math.sqrt(markScale));
  // placed once per new hit, not every frame
  const latest = useMemo(
    () => (marks.length ? placeLabel(marks, size, pt, R, hits.map((h) => h.step), big, dotR) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [marks, size, r, dotR],
  );
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ display: "block", overflow: "visible" }} role="img" aria-label={`${r.name} rhythm circle`}>
      <circle cx={c} cy={c} r={size * 0.49} fill="#FFFDF6" stroke="#EADFC4" strokeWidth={size * 0.012} />
      {sweep && <path d={sweep} fill="#FFD9A8" opacity={0.45} />}
      <circle cx={c} cy={c} r={R} fill="none" stroke="#D8CCAE" strokeWidth={size * 0.012} />
      {/* bar lines of a several-bar cycle */}
      {r.bars > 1 &&
        Array.from({ length: r.bars }, (_, b) => {
          const [x1, y1] = pt((b * n) / r.bars, R - size * 0.05);
          const [x2, y2] = pt((b * n) / r.bars, R + size * 0.05);
          return <line key={b} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#BFB397" strokeWidth={size * 0.008} />;
        })}
      {starts.map((s, b) => {
        const [tx, ty] = pt(s, size * 0.462);
        return (
          <text key={b} x={tx} y={ty + size * 0.016} textAnchor="middle" fontSize={size * (starts.length > 12 ? 0.032 : 0.042)} fontWeight={900} fill="#A89A78">
            {b + 1}
          </text>
        );
      })}
      {pos != null &&
        (() => {
          const [x, y] = pt(pos % n, R + size * 0.02);
          const [x0, y0] = pt(pos % n, size * 0.17);
          return <line x1={x0} y1={y0} x2={x} y2={y} stroke={ORANGE} strokeWidth={size * 0.012} strokeLinecap="round" />;
        })()}
      {dots &&
        Array.from(r.pattern).map((s, i) => {
          const [x, y] = pt(i, R);
          const on = i === cur;
          if (s === "-")
            return <circle key={i} cx={x} cy={y} r={size * (many ? 0.014 : 0.022)} fill="#FFFDF6" stroke="#BFB397" strokeWidth={size * 0.007} strokeDasharray={`${size * 0.01} ${size * 0.008}`} />;
          const low = s === "D";
          const one = s === "X";
          const rad = low || one ? big : small * (s === "t" ? 0.85 : 1);
          const hit = hits.find((h) => h.step === i)!;
          const word = hit.word;
          return (
            <g key={i} opacity={ghost ? 0.32 : 1}>
              {on && <circle cx={x} cy={y} r={rad * 1.45} fill={ORANGE} opacity={0.35} />}
              <circle cx={x} cy={y} r={rad} fill={low ? DUM : one ? ONE : TAK} stroke={on ? ORANGE : low ? "#17143A" : one ? "#B86A00" : TAK_RING} strokeWidth={size * (on ? 0.014 : 0.008)} />
              {syllables && (
                <text x={x} y={y + rad * 0.28} textAnchor="middle" fontSize={rad * Math.min(0.78, 2.3 / Math.max(2.6, word.length))} fontWeight={900} fill={low ? "#fff" : "#4A3400"}>
                  {word}
                </text>
              )}
            </g>
          );
        })}
      {marks.map((m, i) => {
        // the lasting result: a coloured dot with ✓ or ✗
        const [x, y] = pt(m.step, R - size * 0.118);
        const ok = m.rating !== "miss";
        return (
          <g key={"m" + i}>
            <circle cx={x} cy={y} r={dotR} fill={RATING_COLOUR[m.rating]} stroke="#fff" strokeWidth={Math.max(1.5, size * 0.005)} />
            <text x={x} y={y + dotR * 0.42} textAnchor="middle" fontSize={dotR * 1.25} fontWeight={900} fill="#fff">
              {ok ? "✓" : "✗"}
            </text>
          </g>
        );
      })}
      {latest && (
        // the latest hit's word, small, next to its own dot, fading out
        <text key={`w${marks.length}-${latest.m.step}`} x={latest.lx} y={latest.ly + latest.fsz * 0.35} textAnchor="middle" fontSize={latest.fsz} fontWeight={900} fill={RATING_COLOUR[latest.m.rating]} stroke="#FFFDF6" strokeWidth={latest.fsz * 0.22} paintOrder="stroke" style={{ animation: "rvMarkFade 0.8s ease-in forwards" }}>
          {latest.m.label}
        </text>
      )}
      <style>{"@keyframes rvMarkFade{0%{opacity:1}60%{opacity:1}100%{opacity:0}}"}</style>
      {hub && (
        <foreignObject x={c - size * 0.2} y={c - size * 0.2} width={size * 0.4} height={size * 0.4}>
          <div style={{ width: "100%", height: "100%", display: "grid", placeItems: "center", textAlign: "center" }}>{hub}</div>
        </foreignObject>
      )}
    </svg>
  );
}

// ---- notation ---------------------------------------------------------------------------------

type Ev = { step: number; len: number; stroke: string; hit: number | null };

// The cycle as notes and rests: each note lasts until the next hit or the
// end of its beat; silence at the start of a beat is a rest.
// Where the latest hit's word goes: next to its own dot, at the nearby
// spot that covers no hit circle, no other dot and not the centre text.
type Box = { x0: number; x1: number; y0: number; y1: number };
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
export function placeLabel(marks: Mark[], size: number, pt: (p: number, rad: number) => number[], R: number, hitSteps: number[], hitR: number, dotR: number) {
  const m = marks[marks.length - 1];
  const fsz = Math.max(11, size * 0.03);
  const square = (x: number, y: number, r: number): Box => ({ x0: x - r, x1: x + r, y0: y - r, y1: y + r });
  const c = size / 2;
  const blocks: Box[] = [
    ...hitSteps.map((st) => {
      const [x, y] = pt(st, R);
      return square(x, y, hitR);
    }),
    ...marks.map((k) => {
      const [x, y] = pt(k.step, R - size * 0.118);
      return square(x, y, dotR + 1);
    }),
    { x0: c - size * 0.2, x1: c + size * 0.2, y0: c - size * 0.095, y1: c + size * 0.095 }, // the centre text
  ];
  const [x, y] = pt(m.step, R - size * 0.118);
  const wHalf = (fsz * 0.6 * m.label.length) / 2 + 2;
  const hHalf = fsz * 0.6;
  const box = (cx: number, cy: number): Box => ({ x0: cx - wHalf, x1: cx + wHalf, y0: cy - hHalf, y1: cy + hHalf });
  const cands: number[][] = [];
  // inward along the radius, then to either side, then above / below the dot
  const a = Math.atan2(y - c, x - c);
  const away = (k: number) => [x - Math.cos(a) * k, y - Math.sin(a) * k];
  const reach = wHalf * Math.abs(Math.cos(a)) + hHalf * Math.abs(Math.sin(a)) + dotR + 3;
  cands.push(away(reach), away(reach + fsz));
  const tx = -Math.sin(a), ty = Math.cos(a);
  for (const sgn of [1, -1]) {
    const k = wHalf * Math.abs(tx) + hHalf * Math.abs(ty) + dotR + 3;
    cands.push([x + tx * k * sgn, y + ty * k * sgn]);
  }
  cands.push([x, y - dotR - hHalf - 3], [x, y + dotR + hHalf + 3], [x - dotR - wHalf - 3, y], [x + dotR + wHalf + 3, y]);
  const inDisc = (b: Box) => Math.max(...[[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1]].map(([px, py]) => Math.hypot(px - c, py - c))) <= size * 0.47;
  let best = { lx: cands[0][0], ly: cands[0][1], cost: Infinity };
  const tryAll = (list: number[][], near: boolean) =>
    list.forEach(([lx, ly], i) => {
      const b = box(lx, ly);
      const clash = blocks.reduce((s2, q) => s2 + overlap(b, q), 0) + (inDisc(b) ? 0 : size * size);
      const cost = clash * 1000 + (near ? i * 0.01 : Math.hypot(lx - x, ly - y) + size * 0.02);
      if (cost < best.cost) best = { lx, ly, cost };
    });
  tryAll(cands, true);
  if (best.cost >= 1000) {
    // nothing clear next to the dot: the nearest clear spot on the disc (crowded circles like Teental)
    const grid: number[][] = [];
    const stepG = fsz * 0.5;
    for (let gy = hHalf + 2; gy <= size - hHalf - 2; gy += stepG) for (let gx = wHalf + 2; gx <= size - wHalf - 2; gx += stepG) grid.push([gx, gy]);
    tryAll(grid, false);
  }
  return { m, lx: best.lx, ly: best.ly, fsz };
}

export function events(r: Rhythm): Ev[] {
  const out: Ev[] = [];
  let hitN = 0;
  let s0 = 0;
  for (const g of r.groups) {
    let i = s0;
    while (i < s0 + g) {
      const c = r.pattern[i];
      let j = i + 1;
      while (j < s0 + g && r.pattern[j] === "-") j++;
      if (c === "-") {
        // a run of silence: up to the next hit in the beat
        let k = i + 1;
        while (k < s0 + g && r.pattern[k] === "-") k++;
        out.push({ step: i, len: k - i, stroke: "-", hit: null });
        i = k;
      } else {
        out.push({ step: i, len: j - i, stroke: c, hit: hitN++ });
        i = j;
      }
    }
    s0 += g;
  }
  return out;
}

// A length (in steps of 1/unit) as a note value: base (1 = whole … 16) and dot.
export function valueOf(len: number, unit: number): { base: number; dot: boolean } | null {
  const v = len / unit; // in whole notes
  for (const base of [1, 2, 4, 8, 16]) {
    if (Math.abs(v - 1 / base) < 1e-9) return { base, dot: false };
    if (Math.abs(v - 1.5 / base) < 1e-9) return { base, dot: true };
  }
  return null;
}

function RestGlyph({ x, y, base, s, color }: { x: number; y: number; base: number; s: number; color: string }) {
  if (base <= 2) return <rect x={x - 7 * s} y={y - (base === 1 ? 0 : 5 * s)} width={14 * s} height={5 * s} fill={color} />;
  if (base === 4)
    return <path transform={`translate(${x} ${y}) scale(${s})`} fill={color} d="M-2,-22 L7,-11 C3,-7 2,-3 6,2 L9,6 C3,4 -3,6 1,13 C-7,8 -6,0 2,1 L-5,-7 C-1,-11 0,-15 -2,-22 Z" />;
  const flags = base === 8 ? 1 : 2;
  return (
    <g fill={color} stroke={color}>
      {Array.from({ length: flags }, (_, k) => (
        <circle key={k} cx={x - 3 * s - k * 2 * s} cy={y - 8 * s + k * 8 * s} r={3.4 * s} stroke="none" />
      ))}
      <path d={`M${x - 3 * s},${y - 5 * s} Q${x + 2 * s},${y - 3 * s} ${x + 6 * s},${y - 10 * s} L${x - 1 * s},${y + (flags === 1 ? 13 : 18) * s}`} fill="none" strokeWidth={2.2 * s} strokeLinecap="round" />
    </g>
  );
}

export function Notation({ r, width, current, syllables = true, scale = 1 }: { r: Rhythm; width: number; current: number; syllables?: boolean; scale?: number }) {
  const s = scale;
  const one = voices(r) === 1;
  const top = 26 * s;
  const gap = 26 * s;
  const bot = one ? top : top + gap;
  const indian = r.id === "teental";
  const left = (indian ? 56 : 92) * s;
  const right = width - 12 * s;
  const n = r.pattern.length;
  const stepW = (right - left) / n;
  const X = (i: number) => left + stepW * (i + 0.35);
  const stemTop = top - 30 * s;
  const evs = events(r);
  const hits = hitsOf(r);
  const curEv = evs.findIndex((e) => current >= e.step && current < e.step + e.len);
  const col = (k: number) => (k === curEv ? ORANGE : curEv >= 0 && k < curEv ? "#9C98B0" : INK);
  const h = syllables ? bot + 46 * s : bot + 24 * s; // (a staggered second row still fits: it sits at +42)
  const perBar = n / r.bars;
  // How the syllables fit under the notes: one row if they fit, else two.
  const wordLayout = (() => {
    const fitAt = (room: number) =>
      Math.min(...hits.map((hh, i) => {
        const near = Math.min(...[hits[i - 1], hits[i + 1]].filter(Boolean).map((o) => Math.abs(X(o.step) - X(hh.step))), width);
        return (near * room * 0.9) / (0.58 * Math.max(2, hh.word.length));
      }));
    const one = Math.min(16 * s, fitAt(1));
    if (one >= 13 * s) return { stagger: false, fsz: one };
    return { stagger: true, fsz: Math.max(11 * s, Math.min(16 * s, fitAt(2))) };
  })();
  const yOf = (st: string) => (one ? top : st === "D" ? bot : top);
  // beams: runs of flagged notes inside one beat
  const beams: { from: number; to: number; k: number }[] = [];
  let s0 = 0;
  for (const g of r.groups) {
    const inBeat = evs.map((e, k) => ({ e, k })).filter(({ e }) => e.step >= s0 && e.step < s0 + g);
    let run: number[] = [];
    const flush = () => {
      if (run.length > 1) beams.push({ from: run[0], to: run[run.length - 1], k: run[0] });
      run = [];
    };
    for (const { e, k } of inBeat) {
      const v = valueOf(e.len, r.unit);
      if (e.stroke !== "-" && v && v.base >= 8) run.push(k);
      else flush();
    }
    flush();
    s0 += g;
  }
  const beamed = new Set<number>();
  beams.forEach((b) => {
    for (let k = b.from; k <= b.to; k++) beamed.add(k);
  });
  return (
    <svg width={width} height={h} style={{ display: "block", overflow: "visible" }} role="img" aria-label={`${r.name} in notation`}>
      <line x1={10 * s} x2={right} y1={top} y2={top} stroke={INK} strokeWidth={1.6 * s} />
      {!one && <line x1={10 * s} x2={right} y1={bot} y2={bot} stroke={INK} strokeWidth={1.6 * s} />}
      {!one && (
        <>
          <text x={4 * s} y={top - 8 * s} fontSize={10 * s} fontWeight={800} fill="#8A84A6">
            {r.say.T ?? "Tak"}
          </text>
          <text x={4 * s} y={bot + 15 * s} fontSize={10 * s} fontWeight={800} fill="#8A84A6">
            {r.say.D ?? "Dum"}
          </text>
        </>
      )}
      {/* percussion clef + time signature */}
      <rect x={(indian ? 18 : 36) * s} y={top - (one ? 12 : 2) * s} width={5 * s} height={(one ? 24 : gap + 4) * s} fill={INK} />
      <rect x={(indian ? 27 : 45) * s} y={top - (one ? 12 : 2) * s} width={5 * s} height={(one ? 24 : gap + 4) * s} fill={INK} />
      {!indian && (
        <>
          <text x={70 * s} y={(top + bot) / 2 - 2 * s} textAnchor="middle" fontSize={22 * s} fontWeight={900} fill={INK} fontFamily="Georgia, serif">
            {r.meter[0]}
          </text>
          <text x={70 * s} y={(top + bot) / 2 + 20 * s} textAnchor="middle" fontSize={22 * s} fontWeight={900} fill={INK} fontFamily="Georgia, serif">
            {r.meter[1]}
          </text>
        </>
      )}
      {/* bar lines (and the dashed beat lines of the uneven metres, like MaqamWorld's) */}
      {Array.from({ length: r.bars }, (_, b) => {
        const x = left + stepW * (b + 1) * perBar - stepW * 0.12;
        return <line key={b} x1={x} x2={x} y1={top - (one ? 12 : 0) * s} y2={bot + (one ? 12 : 0) * s} stroke={INK} strokeWidth={(b === r.bars - 1 ? 2.4 : 1.6) * s} />;
      })}
      {indian &&
        [4, 8, 12].map((b) => {
          const x = left + stepW * b - stepW * 0.12;
          return <line key={b} x1={x} x2={x} y1={top - 12 * s} y2={bot + 12 * s} stroke={INK} strokeWidth={1.4 * s} />;
        })}
      {evs.map((e, k) => {
        const x = X(e.step);
        const c = col(k);
        const v = valueOf(e.len, r.unit);
        if (!v) return null;
        if (e.stroke === "-") {
          const y = (top + bot) / 2;
          return (
            <g key={k}>
              <RestGlyph x={x} y={one ? top : y} base={v.base} s={s} color={c} />
              {v.dot && <circle cx={x + 10 * s} cy={(one ? top : y) - 4 * s} r={2.2 * s} fill={c} />}
            </g>
          );
        }
        const y = yOf(e.stroke);
        const hollow = v.base <= 2;
        const flags = v.base === 8 ? 1 : v.base === 16 ? 2 : 0;
        const soft = e.stroke === "t";
        return (
          <g key={k}>
            {soft && <text x={x - 15 * s} y={y + 5 * s} fontSize={14 * s} fill={c} fontWeight={700}>(</text>}
            <ellipse cx={x} cy={y} rx={7.5 * s} ry={5.6 * s} transform={`rotate(-20 ${x} ${y})`} fill={hollow ? "#fff" : c} stroke={c} strokeWidth={hollow ? 2.2 * s : 0} />
            {soft && <text x={x + 9 * s} y={y + 5 * s} fontSize={14 * s} fill={c} fontWeight={700}>)</text>}
            {v.dot && <circle cx={x + 12 * s} cy={y - (one ? 4 : 4) * s} r={2.2 * s} fill={c} />}
            {v.base > 1 && <line x1={x + 6.6 * s} x2={x + 6.6 * s} y1={y - 2 * s} y2={stemTop} stroke={c} strokeWidth={2 * s} />}
            {flags > 0 &&
              !beamed.has(k) &&
              Array.from({ length: flags }, (_, f) => (
                <path key={f} d={`M${x + 7.6 * s} ${stemTop + f * 8 * s} q ${3 * s} ${10 * s} ${12 * s} ${14 * s} q ${4 * s} ${4 * s} 0 ${14 * s}`} fill="none" stroke={c} strokeWidth={2.4 * s} />
              ))}
          </g>
        );
      })}
      {beams.map((b, i) => {
        const x1 = X(evs[b.from].step) + 5.6 * s;
        const x2 = X(evs[b.to].step) + 7.6 * s;
        const parts = [];
        // secondary beams between neighbouring sixteenths
        for (let k = b.from; k < b.to; k++) {
          const a = valueOf(evs[k].len, r.unit);
          const nb = valueOf(evs[k + 1].len, r.unit);
          if (a?.base === 16 && nb?.base === 16) parts.push(<rect key={k} x={X(evs[k].step) + 5.6 * s} y={stemTop + 9 * s} width={X(evs[k + 1].step) - X(evs[k].step) + 2 * s} height={5 * s} fill={INK} />);
          else if (a?.base === 16) parts.push(<rect key={k} x={X(evs[k].step) + 5.6 * s} y={stemTop + 9 * s} width={9 * s} height={5 * s} fill={INK} />);
        }
        const last = valueOf(evs[b.to].len, r.unit);
        const prev = valueOf(evs[b.to - 1].len, r.unit);
        if (last?.base === 16 && prev?.base !== 16) parts.push(<rect key="end" x={x2 - 10 * s} y={stemTop + 9 * s} width={10 * s} height={5 * s} fill={INK} />);
        return (
          <g key={i}>
            <rect x={x1} y={stemTop} width={x2 - x1} height={6 * s} fill={INK} />
            {parts}
          </g>
        );
      })}
      {syllables &&
        hits.map((hh, i) => {
          const k = evs.findIndex((e) => e.hit === i);
          // Crowded lines (teental's bols, taiko's "doko") take turns on two
          // rows, all at one size, so the words never run together.
          const { stagger, fsz } = wordLayout;
          const lower = stagger && i % 2 === 1;
          return (
            <text key={"w" + i} x={X(hh.step)} y={bot + (stagger ? (lower ? 42 : 27) : 38) * s} textAnchor="middle" fontSize={hh.lane === "low" ? fsz : fsz * 0.94} fontWeight={hh.lane === "low" ? 900 : 800} fill={k === curEv ? ORANGE : INK}>
              {hh.word}
            </text>
          );
        })}
      {indian &&
        ["X", "2", "0", "3"].map((m, i) => (
          <text key={m} x={X(i * 4)} y={top - 36 * s} textAnchor="middle" fontSize={12 * s} fontWeight={900} fill="#8A84A6">
            {m}
          </text>
        ))}
    </svg>
  );
}
