"use client";

import { memo } from "react";
import type { Bell } from "@/lib/bellTree/music";

// The Bell Tree, drawn as one SVG (light for old tablets): a big tree on a
// meadow at sunrise, its bells hanging in a row from one arched branch, low
// notes on the left and high on the right. `lit` is the bell sounding now
// (it glows and swings); `blooms` (0–12) are the flowers and fruit that
// right answers add to the leaves.
//
// 1600 × 900, framed three ways (sceneMap):
//   * "wide" (landscape tablets, computers): "slice" from the bottom, the
//     meadow always shows;
//   * "phone" (short landscape screens): a closer camera on the tree and
//     its bells (PHONE_VIEW), so the bells are big enough to tap;
//   * "upright" (portrait tablets): the tree's full width (all 8 bells)
//     across the screen, standing at the bottom, with sky above.

export const VW = 1600;
export const VH = 900;
export const GROUND_Y = 760; // where the character stands
export const SEAT_X = 300; // under the left of the leaves (wide, phone)
const UPRIGHT_SEAT_X = 660; // in front of the trunk (the bell labels reach the sides)
export const BLOOM_COUNT = 12;
export type Framing = "wide" | "phone" | "upright";
const VIEWS = {
  phone: { x: 250, y: 150, w: 1100, h: 640, align: "xMidYMid meet" },
  upright: { x: 270, y: 0, w: 1060, h: 900, align: "xMidYMax meet" },
};

export function framingFor(w: number, h: number, compact: boolean): Framing {
  if (compact) return "phone";
  return h > w ? "upright" : "wide";
}

// Where the scene sits in a w × h box: the scale, the mapping from scene
// units to pixels (for the character and anything placed over it), and
// where the character stands.
export function sceneMap(w: number, h: number, framing: Framing) {
  if (framing === "wide") {
    const s = Math.max(w / VW, h / VH);
    return { s, seatX: SEAT_X, toX: (x: number) => w / 2 + (x - VW / 2) * s, toY: (y: number) => h - (VH - y) * s };
  }
  const v = VIEWS[framing];
  const s = Math.min(w / v.w, h / v.h);
  const ox = (w - v.w * s) / 2 - v.x * s;
  const oy = (framing === "upright" ? h - v.h * s : (h - v.h * s) / 2) - v.y * s;
  return { s, seatX: framing === "upright" ? UPRIGHT_SEAT_X : SEAT_X, toX: (x: number) => ox + x * s, toY: (y: number) => oy + y * s };
}
const INK = "#2B2745";

export const TREE_CSS = `
  @keyframes bt-swing { 0% { transform: rotate(0) } 25% { transform: rotate(-9deg) } 60% { transform: rotate(6deg) } 100% { transform: rotate(0) } }
  @keyframes bt-shake { 0%,100% { transform: rotate(0) } 20% { transform: rotate(-1.6deg) } 40% { transform: rotate(1.4deg) } 60% { transform: rotate(-1deg) } 80% { transform: rotate(.6deg) } }
  @keyframes bt-pop { 0% { transform: scale(.1); opacity: 0 } 60% { transform: scale(1.25); opacity: 1 } 100% { transform: scale(1) } }
  @keyframes bt-float { 0% { transform: translateY(0); opacity: 0 } 20% { opacity: 1 } 100% { transform: translateY(-120px); opacity: 0 } }
  @keyframes bt-cloud { from { transform: translateX(-40px) } to { transform: translateX(40px) } }
  .bt-fx { transform-box: fill-box; transform-origin: center; }
  .bt-bell { transform-box: fill-box; transform-origin: 50% 0; cursor: pointer; }
  @media (prefers-reduced-motion: reduce) { .bt-fx, .bt-bell, .bt-tree { animation: none !important } }
`;

// Where each bell hangs: evenly along the arched branch.
const BRANCH = { x0: 330, x1: 1270, y0: 470, peak: 372 };
function branchY(x: number): number {
  const t = (x - BRANCH.x0) / (BRANCH.x1 - BRANCH.x0);
  return (1 - t) * (1 - t) * BRANCH.y0 + 2 * (1 - t) * t * (2 * BRANCH.peak - BRANCH.y0) + t * t * BRANCH.y0;
}
export function bellLayout(count: number): { x: number; top: number; w: number }[] {
  const w = count <= 3 ? 150 : count <= 5 ? 128 : 100;
  const span = count <= 3 ? 560 : count <= 5 ? 760 : 820;
  return Array.from({ length: count }, (_, i) => {
    const x = 800 - span / 2 + (count === 1 ? span / 2 : (span * i) / (count - 1));
    return { x, top: branchY(x) + 34, w };
  });
}

const BLOOMS: [number, number][] = [
  [600, 250], [960, 190], [780, 205], [470, 340], [1120, 300], [860, 290],
  [660, 160], [1040, 120], [540, 410], [1210, 400], [1000, 250], [720, 310],
];

function Bloom({ i, x, y, pop }: { i: number; x: number; y: number; pop: boolean }) {
  const fruit = i % 3 === 2;
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="bt-fx" style={pop ? { animation: "bt-pop .6s ease-out both" } : undefined}>
        {fruit ? (
          <>
            <path d="M0,-30 C6,-40 16,-42 22,-40 C16,-34 8,-30 0,-30 Z" fill="#3E8E47" />
            <circle r="24" fill={i % 2 ? "#FF8A65" : "#F25F5C"} stroke={INK} strokeWidth="4" />
            <circle cx="-8" cy="-8" r="6" fill="#FFFFFF" opacity=".55" />
          </>
        ) : (
          <>
            {[0, 72, 144, 216, 288].map((a) => (
              <ellipse key={a} rx="13" ry="20" cy="-18" transform={`rotate(${a})`} fill={i % 2 ? "#FFFFFF" : "#FFB3CF"} stroke={INK} strokeWidth="3.5" />
            ))}
            <circle r="11" fill="#FFD447" stroke={INK} strokeWidth="3.5" />
          </>
        )}
      </g>
    </g>
  );
}

function BellShape({ bell, w, lit, label }: { bell: Bell; w: number; lit: boolean; label: string | null }) {
  const k = w / 100;
  return (
    <g>
      {lit && <circle cx={w / 2} cy={w * 0.5} r={w * 0.95} fill={`url(#bt-glow-${bell.id})`} />}
      <g transform={`scale(${k})`}>
        <circle cx="50" cy="-6" r="9" fill="none" stroke={INK} strokeWidth="5" />
        <path
          d="M50,0 C26,0 18,22 18,46 C18,66 12,74 2,84 L98,84 C88,74 82,66 82,46 C82,22 74,0 50,0 Z"
          fill={bell.color}
          stroke={INK}
          strokeWidth="5"
          strokeLinejoin="round"
        />
        {lit && <path d="M50,0 C26,0 18,22 18,46 C18,66 12,74 2,84 L98,84 C88,74 82,66 82,46 C82,22 74,0 50,0 Z" fill="#FFFFFF" opacity=".38" />}
        <path d="M34,14 C27,24 26,40 27,56" fill="none" stroke="#FFFFFF" strokeWidth="7" strokeLinecap="round" opacity=".5" />
        <rect x="-2" y="78" width="104" height="14" rx="7" fill={bell.shade} stroke={INK} strokeWidth="5" />
        <circle cx="50" cy="100" r="10" fill={bell.shade} stroke={INK} strokeWidth="5" />
      </g>
      {label && (
        <g transform={`translate(${w / 2} ${w * 1.32})`}>
          <rect x={-Math.max(38, label.length * 12 + 16)} y="-22" width={2 * Math.max(38, label.length * 12 + 16)} height="44" rx="22" fill="#FFFFFF" stroke={INK} strokeWidth="4" />
          <text textAnchor="middle" y="11" fontSize="30" fontWeight="900" fill={bell.shade} fontFamily="inherit">
            {label}
          </text>
        </g>
      )}
    </g>
  );
}

function TreeImpl({
  bells,
  lit = null,
  labels = null,
  blooms = 0,
  popLast = false,
  shakeKey = 0,
  notesFloating = false,
  framing = "wide",
  onTap,
}: {
  bells: Bell[];
  lit?: string | null;
  labels?: string[] | null;
  blooms?: number;
  // The newest bloom pops in (it was just earned); the others are drawn.
  popLast?: boolean;
  shakeKey?: number;
  // Ear only: the tree hums (notes float up from the top), no bell glows.
  notesFloating?: boolean;
  framing?: Framing;
  onTap?: (bellId: string) => void;
}) {
  const layout = bellLayout(bells.length);
  return (
    <svg
      viewBox={framing === "wide" ? `0 0 ${VW} ${VH}` : `${VIEWS[framing].x} ${VIEWS[framing].y} ${VIEWS[framing].w} ${VIEWS[framing].h}`}
      preserveAspectRatio={framing === "wide" ? "xMidYMax slice" : VIEWS[framing].align}
      style={{ width: "100%", height: "100%", display: "block" }}>
      <defs>
        <linearGradient id="bt-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#AEDCF7" />
          <stop offset=".62" stopColor="#FCE6C8" />
          <stop offset="1" stopColor="#FFD9A8" />
        </linearGradient>
        <radialGradient id="bt-sun">
          <stop offset="0" stopColor="#FFF3B0" />
          <stop offset=".45" stopColor="#FFE07A" stopOpacity=".9" />
          <stop offset="1" stopColor="#FFE07A" stopOpacity="0" />
        </radialGradient>
        {bells.map((b) => (
          <radialGradient key={b.id} id={`bt-glow-${b.id}`}>
            <stop offset="0" stopColor="#FFF6C8" stopOpacity=".95" />
            <stop offset=".45" stopColor={b.color} stopOpacity=".55" />
            <stop offset="1" stopColor={b.color} stopOpacity="0" />
          </radialGradient>
        ))}
      </defs>

      <rect x={-VW} y={-VH} width={3 * VW} height={2 * VH} fill="#AEDCF7" />
      <rect width={VW} height={VH} fill="url(#bt-sky)" />
      <rect x={-VW} y={VH - 100} width={3 * VW} height={VH} fill="#7BBB5E" />
      <circle cx="1360" cy="190" r="150" fill="url(#bt-sun)" />
      <circle cx="1360" cy="190" r="58" fill="#FFE27A" />
      <g style={{ animation: "bt-cloud 14s ease-in-out infinite alternate" }}>
        <ellipse cx="230" cy="150" rx="110" ry="34" fill="#FFFFFF" opacity=".85" />
        <ellipse cx="290" cy="128" rx="70" ry="34" fill="#FFFFFF" opacity=".85" />
        <ellipse cx="1500" cy="330" rx="90" ry="26" fill="#FFFFFF" opacity=".8" />
      </g>

      {/* distant hills */}
      <path d="M0,640 C200,560 380,600 560,630 C760,580 980,560 1180,620 C1340,590 1480,600 1600,630 L1600,900 L0,900 Z" fill="#B9DFA0" />
      {/* the meadow */}
      <path d="M0,720 C260,690 520,700 800,690 C1080,682 1340,700 1600,716 L1600,900 L0,900 Z" fill="#8FCB6E" />
      <path d="M0,800 C400,780 1200,782 1600,800 L1600,900 L0,900 Z" fill="#7BBB5E" />
      {[90, 260, 1330, 1490, 1100, 420].map((x, i) => (
        <g key={x} transform={`translate(${x} ${745 + (i % 3) * 18})`}>
          <path d="M0,0 l-8,-22 M0,0 l0,-28 M0,0 l9,-22" stroke="#5C9E45" strokeWidth="6" strokeLinecap="round" />
          {i % 2 === 0 && <circle cx="0" cy="-32" r="8" fill={i % 4 ? "#FFFFFF" : "#FFB3CF"} stroke={INK} strokeWidth="3" />}
        </g>
      ))}

      {/* the tree (shakes on a wrong answer) */}
      <g key={shakeKey} className="bt-tree" style={{ transformBox: "view-box", transformOrigin: "800px 760px", animation: shakeKey ? "bt-shake .6s ease-in-out" : undefined }}>
        <path d="M735,770 C770,700 772,600 760,470 L842,470 C830,600 832,700 868,770 C840,762 820,766 800,772 C780,766 760,762 735,770 Z" fill="#8A5A3B" stroke={INK} strokeWidth="6" strokeLinejoin="round" />
        <path d="M790,520 C792,600 790,680 784,740" fill="none" stroke="#6E4429" strokeWidth="6" strokeLinecap="round" />
        <path d="M770,520 C700,470 640,440 560,430 M832,520 C900,470 960,440 1040,430" fill="none" stroke="#8A5A3B" strokeWidth="26" strokeLinecap="round" />
        {/* leaves */}
        {[
          [800, 250, 235],
          [555, 330, 190],
          [1045, 330, 190],
          [410, 430, 135],
          [1190, 430, 135],
          [670, 170, 150],
          [930, 170, 150],
        ].map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} fill="#4FA35A" stroke={INK} strokeWidth="6" />
        ))}
        {[
          [800, 250, 222],
          [555, 330, 177],
          [1045, 330, 177],
          [410, 430, 122],
          [1190, 430, 122],
          [670, 170, 137],
          [930, 170, 137],
        ].map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} fill="#4FA35A" />
        ))}
        {[
          [740, 140, 70],
          [500, 290, 60],
          [990, 230, 64],
          [1150, 380, 46],
        ].map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} fill="#67BD6B" />
        ))}
        {Array.from({ length: Math.min(BLOOM_COUNT, blooms) }, (_, i) => (
          <Bloom key={i} i={i} x={BLOOMS[i][0]} y={BLOOMS[i][1]} pop={popLast && i === blooms - 1} />
        ))}
        {/* the bell branch */}
        <path d={`M${BRANCH.x0},${BRANCH.y0} Q800,${2 * BRANCH.peak - BRANCH.y0} ${BRANCH.x1},${BRANCH.y0}`} fill="none" stroke={INK} strokeWidth="30" strokeLinecap="round" />
        <path d={`M${BRANCH.x0},${BRANCH.y0} Q800,${2 * BRANCH.peak - BRANCH.y0} ${BRANCH.x1},${BRANCH.y0}`} fill="none" stroke="#8A5A3B" strokeWidth="20" strokeLinecap="round" />
        {notesFloating &&
          [0, 1, 2].map((i) => (
            <text key={i} x={560 + i * 210} y={300 - (i % 2) * 50} fontSize="60" fontWeight="900" fill={INK} style={{ animation: `bt-float 1.6s ease-out ${i * 0.5}s infinite` }} className="bt-fx">
              {i % 2 ? "♫" : "♪"}
            </text>
          ))}
      </g>

      {/* the bells */}
      {bells.map((b, i) => {
        const { x, top, w } = layout[i];
        const on = lit === b.id;
        return (
          <g key={b.id} transform={`translate(${x - w / 2} ${top})`}>
            <line x1={w / 2} y1={-36} x2={w / 2} y2={-14} stroke={INK} strokeWidth="5" />
            <g
              className="bt-bell"
              style={{ animation: on ? "bt-swing .55s ease-out" : undefined }}
              onPointerDown={onTap ? () => onTap(b.id) : undefined}
              role={onTap ? "button" : undefined}
              aria-label={onTap ? `Bell ${i + 1}` : undefined}
            >
              {/* a bigger tap target than the bell itself */}
              <rect x={-w * 0.18} y={-30} width={w * 1.36} height={w * 1.75} fill="transparent" />
              <BellShape bell={b} w={w} lit={on} label={labels ? labels[i] : null} />
            </g>
          </g>
        );
      })}
    </svg>
  );
}

export const Tree = memo(TreeImpl);
