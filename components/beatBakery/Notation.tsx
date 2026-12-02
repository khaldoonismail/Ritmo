"use client";

import { memo } from "react";
import { METERS, PIECES, type Meter, type PieceId } from "@/lib/beatBakery/music";

// A rhythm on a one-line staff, drawn from Beat Bakery's pieces: time
// signature (6/8 too), note heads (hollow for half, dotted half and whole
// notes), dots, stems, beams inside a piece (one for eighths, two for
// sixteenths), flags for a short note on its own, whole / half / quarter /
// eighth / dotted quarter rests, and the bar lines. Notes are spaced in
// proportion to their length, like the pieces in the tray.
//
// `bare` draws one piece's symbol on its own (on the cakes and plates).
// `current` = the note being played (orange); earlier ones turn grey.

export const INK = "#3A2A1E";
const ORANGE = "#E8761B";
const PAST = "#A79A8B";

const LINE = 58;
const STEM = 44;
const LEFT = 58;
const U = 22; // units per tick (a sixteenth)

interface Drawn {
  x: number;
  dur: number;
  rest: boolean;
  piece: number;
  index: number; // overall note index
}

function QuarterRest({ x, color }: { x: number; color: string }) {
  return (
    <path
      transform={`translate(${x} ${LINE})`}
      fill={color}
      d="M-2,-22 L7,-11 C3,-7 2,-3 6,2 L9,6 C3,4 -3,6 1,13 C-7,8 -6,0 2,1 L-5,-7 C-1,-11 0,-15 -2,-22 Z"
    />
  );
}
function EighthRest({ x, color }: { x: number; color: string }) {
  return (
    <g fill={color} stroke={color}>
      <circle cx={x - 3} cy={LINE - 10} r={3.8} stroke="none" />
      <path
        d={`M${x - 3},${LINE - 7} Q${x + 2},${LINE - 5} ${x + 6},${LINE - 12} L${x - 1},${LINE + 12}`}
        fill="none"
        strokeWidth={2.4}
        strokeLinecap="round"
      />
    </g>
  );
}
function Rest({ x, dur, color }: { x: number; dur: number; color: string }) {
  if (dur === 16) return <rect x={x - 10} y={LINE} width={20} height={9} fill={color} />;
  if (dur === 8) return <rect x={x - 10} y={LINE - 9} width={20} height={9} fill={color} />;
  if (dur === 2) return <EighthRest x={x} color={color} />;
  return (
    <>
      <QuarterRest x={x} color={color} />
      {dur === 6 && <circle cx={x + 15} cy={LINE - 4} r={3.3} fill={color} />}
    </>
  );
}
function Flag({ x, color, n }: { x: number; color: string; n: number }) {
  return (
    <g fill={color}>
      {Array.from({ length: n }, (_, i) => (
        <path key={i} transform={`translate(${x} ${LINE - STEM + i * 9})`} d="M0,0 C2,8 13,11 11,24 C10,16 5,12 0,11 Z" />
      ))}
    </g>
  );
}

function NotationImpl({
  pieces,
  meter,
  height,
  current = -1,
  bare = false,
  color = INK,
  label,
}: {
  pieces: PieceId[];
  meter: Meter;
  height: number;
  current?: number;
  bare?: boolean;
  color?: string;
  label?: string;
}) {
  const m = METERS[meter];
  const drawn: Drawn[] = [];
  let t = 0;
  let k = 0;
  pieces.forEach((p, pi) => {
    PIECES[p].notes.forEach((nd, ni) => {
      const x = bare ? 16 + ni * (nd.dur === 1 ? 20 : 26) : LEFT + t * U + 16;
      drawn.push({ x, dur: nd.dur, rest: nd.rest, piece: pi, index: k++ });
      t += nd.dur;
    });
  });
  const total = bare
    ? drawn.length
      ? drawn[drawn.length - 1].x + (PIECES[pieces[0]].notes.length === 1 && drawn[0].dur % 3 === 0 ? 26 : 18)
      : 40
    : LEFT + m.barTicks * U + 16;
  const W = bare ? Math.max(total, 36) : total;
  // A bare rest is cropped close around it, so it draws as big as a note.
  const restOnly = bare && drawn.every((d) => d.rest);
  const top = restOnly ? LINE - 26 : bare ? 8 : 0;
  const H = restOnly ? 46 : bare ? 66 : 92;
  const col = (i: number) => (i === current ? ORANGE : current >= 0 && i < current ? PAST : color);
  const stemX = (d: Drawn) => d.x + 7.4;
  const beamed = new Set<number>();
  const beams: { a: Drawn; b: Drawn; n: number }[] = [];
  pieces.forEach((p, pi) => {
    const def = PIECES[p];
    if (!def.beams) return;
    const ds = drawn.filter((d) => d.piece === pi);
    ds.forEach((d) => beamed.add(d.index));
    beams.push({ a: ds[0], b: ds[ds.length - 1], n: def.beams });
  });

  return (
    <svg
      viewBox={`0 ${top} ${W} ${H}`}
      style={{
        height,
        width: (W / H) * height,
        display: "block",
        flex: "none",
      }}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {!bare && (
        <>
          <line x1={6} x2={W - 4} y1={LINE} y2={LINE} stroke={color} strokeWidth={2} />
          <g fontSize={30} fontWeight={900} fontFamily="Georgia, 'Times New Roman', serif" fill={color} textAnchor="middle">
            <text x={28} y={LINE - 4}>
              {m.top}
            </text>
            <text x={28} y={LINE + 26}>
              {m.bottom}
            </text>
          </g>
          <rect x={W - 12} y={LINE - 20} width={2} height={40} fill={color} />
          <rect x={W - 7} y={LINE - 20} width={6} height={40} fill={color} />
        </>
      )}
      {restOnly && drawn.some((d) => d.dur >= 8) && <line x1={2} x2={W - 2} y1={LINE} y2={LINE} stroke={color} strokeWidth={2} opacity={0.45} />}
      {drawn.map((d) => {
        const c = col(d.index);
        if (d.rest) return <Rest key={d.index} x={d.x} dur={d.dur} color={c} />;
        const hollow = d.dur >= 8;
        const whole = d.dur === 16;
        return (
          <g key={d.index}>
            <ellipse
              cx={d.x}
              cy={LINE}
              rx={whole ? 11 : 9.5}
              ry={whole ? 7.4 : 6.8}
              transform={`rotate(${whole ? -12 : -22} ${d.x} ${LINE})`}
              fill={hollow ? "none" : c}
              stroke={c}
              strokeWidth={hollow ? (whole ? 3.4 : 2.8) : 0}
            />
            {(d.dur === 6 || d.dur === 12 || d.dur === 3) && <circle cx={d.x + 17} cy={LINE - 4} r={3.3} fill={c} />}
            {!whole && <rect x={stemX(d)} y={LINE - STEM} width={2.6} height={STEM - 1} fill={c} />}
            {!beamed.has(d.index) && d.dur < 4 && <Flag x={stemX(d) + 2.6} color={c} n={d.dur === 1 ? 2 : 1} />}
          </g>
        );
      })}
      {beams.map(({ a, b, n }, i) => {
        const on = current >= a.index && current <= b.index;
        const c = on ? ORANGE : current >= 0 && b.index < current ? PAST : color;
        return (
          <g key={i} fill={c}>
            <rect x={stemX(a)} y={LINE - STEM - 2} width={stemX(b) + 2.6 - stemX(a)} height={7} />
            {n === 2 && <rect x={stemX(a)} y={LINE - STEM + 8} width={stemX(b) + 2.6 - stemX(a)} height={6} />}
          </g>
        );
      })}
    </svg>
  );
}

export const Notation = memo(NotationImpl);

// One piece's symbol and its width ÷ height, for fitting it on a cake.
export function glyphAspect(id: PieceId): number {
  const notes = PIECES[id].notes;
  const last = 16 + (notes.length - 1) * (notes[0].dur === 1 ? 20 : 26);
  const W = Math.max(last + (notes.length === 1 && notes[0].dur % 3 === 0 ? 26 : 18), 36);
  return W / (PIECES[id].rest ? 46 : 66);
}

export function PieceGlyph({ id, maxH, maxW, color = INK }: { id: PieceId; maxH: number; maxW: number; color?: string }) {
  const h = Math.max(10, Math.min(maxH, maxW / glyphAspect(id)));
  return <Notation pieces={[id]} meter="4/4" height={h} bare color={color} />;
}
