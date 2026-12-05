"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import SvgPuppet from "@/components/characters/SvgPuppet";
import type { CharacterChoice } from "@/components/characters/choice";
import type { SoundId } from "@/lib/rhythmVoyage/rhythms";

// Rhythm Voyage's drawings: the instruments (each drawn as the real
// instrument, no people), the friendly world map, the hot-air balloon and
// the little stages. Plain SVG, light for old tablets.

export const INK = "#2B2745";

// An instrument centred on (x, y), `size` wide.
export function Instrument({ kind, size, x = 0, y = 0 }: { kind: SoundId; size: number; x?: number; y?: number }) {
  const k = size / 100;
  const g = (c: ReactNode) => <g transform={`translate(${x - size / 2} ${y - size / 2}) scale(${k})`}>{c}</g>;
  switch (kind) {
    case "darbuka":
      return g(
        <>
          <path d="M22 18 Q50 10 78 18 Q80 46 58 60 L56 80 Q72 86 70 94 L30 94 Q28 86 44 80 L42 60 Q20 46 22 18 Z" fill="#C9703A" stroke="#7A3B16" strokeWidth={3} />
          <path d="M26 32 Q50 40 74 32" fill="none" stroke="#F3C76B" strokeWidth={4} />
          <path d="M30 42 Q50 50 70 42" fill="none" stroke="#2C8C8A" strokeWidth={3} />
          <path d="M44 72 L56 72" stroke="#F3C76B" strokeWidth={4} />
          <ellipse cx={50} cy={17} rx={28} ry={7} fill="#FBF3DF" stroke="#7A3B16" strokeWidth={3} />
        </>,
      );
    case "riq":
    case "daff":
      return g(
        <>
          <circle cx={50} cy={52} r={38} fill="#E9C68A" stroke="#7A4A20" strokeWidth={5} />
          <circle cx={50} cy={52} r={31} fill="#FBF0D6" />
          {kind === "riq" &&
            [0, 1, 2, 3, 4].map((i) => {
              const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
              return <circle key={i} cx={50 + Math.cos(a) * 38} cy={52 + Math.sin(a) * 38} r={6} fill="#C0C4CC" stroke="#6F7580" strokeWidth={2} />;
            })}
        </>,
      );
    case "claves":
      return g(
        <>
          <rect x={12} y={30} width={72} height={14} rx={7} fill="#B5662E" stroke="#6B3612" strokeWidth={3} transform="rotate(-18 48 37)" />
          <rect x={16} y={56} width={72} height={14} rx={7} fill="#C9783C" stroke="#6B3612" strokeWidth={3} transform="rotate(14 52 63)" />
        </>,
      );
    case "paila":
      return g(
        <>
          {[28, 70].map((cx, i) => (
            <g key={cx}>
              <rect x={cx - 20} y={36 + i * 4} width={40} height={26} rx={3} fill="#C7CCD4" stroke="#4A4F5A" strokeWidth={3} />
              <ellipse cx={cx} cy={36 + i * 4} rx={20} ry={6} fill="#FBF3DF" stroke="#4A4F5A" strokeWidth={3} />
              <path d={`M${cx - 10} ${62 + i * 4} L${cx - 14} 92 M${cx + 10} ${62 + i * 4} L${cx + 14} 92`} stroke="#4A4F5A" strokeWidth={3} />
            </g>
          ))}
        </>,
      );
    case "bass":
      // a bandoneón: two wooden ends and the folded bellows
      return g(
        <>
          <rect x={10} y={30} width={18} height={44} rx={4} fill="#3A2A20" stroke="#1E140E" strokeWidth={3} />
          <rect x={72} y={30} width={18} height={44} rx={4} fill="#3A2A20" stroke="#1E140E" strokeWidth={3} />
          <path d="M28 32 L36 74 L44 32 L52 74 L60 32 L68 74 L72 32" fill="none" stroke="#8A1E24" strokeWidth={5} strokeLinejoin="round" />
          <rect x={28} y={30} width={44} height={44} fill="#B8323A" opacity={0.25} />
          {[38, 48, 58, 68].map((cy) => (
            <circle key={cy} cx={19} cy={cy - 2} r={2.6} fill="#F3E3C0" />
          ))}
        </>,
      );
    case "kit":
      return g(
        <>
          <ellipse cx={74} cy={20} rx={20} ry={5} fill="#F0C54A" stroke="#9A7310" strokeWidth={2} />
          <rect x={73} y={22} width={3} height={60} fill="#7D8590" />
          <rect x={14} y={48} width={50} height={30} rx={4} fill="#E8383D" stroke="#8C1A1E" strokeWidth={3} />
          <ellipse cx={39} cy={48} rx={25} ry={7} fill="#FBF3DF" stroke="#8C1A1E" strokeWidth={3} />
          <path d="M20 78 L14 94 M58 78 L64 94" stroke="#7D8590" strokeWidth={3} />
        </>,
      );
    case "surdo":
      return g(
        <>
          <rect x={20} y={26} width={60} height={56} rx={6} fill="#D8DCE3" stroke="#4A4F5A" strokeWidth={3} />
          <path d="M22 40 L78 40 M22 68 L78 68" stroke="#3DB54A" strokeWidth={4} />
          <ellipse cx={50} cy={26} rx={30} ry={8} fill="#FBF3DF" stroke="#4A4F5A" strokeWidth={3} />
        </>,
      );
    case "taiko":
      return g(
        <>
          <path d="M22 30 Q14 52 22 74 L78 74 Q86 52 78 30 Z" fill="#9B3B22" stroke="#4E1A0C" strokeWidth={3} />
          <ellipse cx={50} cy={30} rx={28} ry={8} fill="#FBF3DF" stroke="#4E1A0C" strokeWidth={3} />
          {[30, 42, 58, 70].map((cx) => (
            <circle key={cx} cx={cx} cy={42} r={2.6} fill="#F0C54A" />
          ))}
          <path d="M24 74 L18 94 M76 74 L82 94 M36 74 L36 94 M64 74 L64 94" stroke="#5B3A20" strokeWidth={4} />
        </>,
      );
    case "bell":
      return g(
        <>
          <path d="M30 20 L44 74 L16 74 Z" fill="#B7BCC5" stroke="#555B66" strokeWidth={3} />
          <path d="M66 34 L78 74 L54 74 Z" fill="#CDD2DA" stroke="#555B66" strokeWidth={3} />
          <path d="M30 20 Q48 8 66 34" fill="none" stroke="#555B66" strokeWidth={4} />
          <rect x={44} y={10} width={6} height={30} rx={3} fill="#8A5A2B" transform="rotate(40 47 25)" />
        </>,
      );
    case "tabla":
      return g(
        <>
          <path d="M10 40 Q8 70 18 86 L42 86 Q50 70 46 40 Z" fill="#7A8794" stroke="#3E4650" strokeWidth={3} />
          <ellipse cx={28} cy={40} rx={18} ry={6} fill="#FBF3DF" stroke="#3E4650" strokeWidth={3} />
          <circle cx={28} cy={40} r={5} fill={INK} />
          <path d="M56 34 L58 86 L86 86 L88 34 Z" fill="#B5662E" stroke="#5B2E10" strokeWidth={3} />
          <ellipse cx={72} cy={34} rx={16} ry={5} fill="#FBF3DF" stroke="#5B2E10" strokeWidth={3} />
          <circle cx={72} cy={34} r={4} fill={INK} />
        </>,
      );
  }
}

// The instrument in a round cream badge, as its own <svg>.
export function InstrumentBadge({ kind, size, grey = false }: { kind: SoundId; size: number; grey?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" style={{ flex: "none", display: "block", filter: grey ? "grayscale(1)" : undefined, opacity: grey ? 0.45 : 1 }} aria-hidden>
      {!grey && <circle cx={50} cy={50} r={48} fill="#FFF3DC" />}
      <Instrument kind={kind} size={86} x={50} y={52} />
    </svg>
  );
}

// Friendly, simplified continents (lon, lat).
export const LAND: [number, number][][] = [
  // North America
  [[-165, 64], [-150, 70], [-125, 70], [-95, 72], [-80, 66], [-62, 58], [-55, 50], [-66, 44], [-71, 41], [-76, 35], [-81, 31], [-80, 26], [-82, 29], [-90, 30], [-97, 27], [-97, 21], [-92, 18], [-88, 16], [-83, 10], [-78, 8], [-84, 13], [-92, 15], [-105, 20], [-112, 28], [-117, 33], [-124, 41], [-125, 49], [-135, 57], [-150, 60], [-162, 58]],
  // Greenland
  [[-55, 79], [-30, 83], [-20, 78], [-24, 70], [-42, 60], [-52, 66]],
  // South America
  [[-78, 8], [-62, 11], [-52, 5], [-36, -5], [-39, -15], [-42, -23], [-48, -28], [-57, -36], [-63, -40], [-66, -48], [-69, -54], [-74, -50], [-73, -38], [-71, -25], [-70, -18], [-76, -14], [-81, -5], [-80, 1]],
  // Europe
  [[-9, 37], [-9, 43], [-2, 44], [-4, 48], [2, 51], [8, 54], [8, 57], [5, 61], [10, 64], [16, 69], [26, 71], [40, 68], [44, 60], [40, 46], [36, 47], [30, 46], [28, 42], [26, 40], [22, 37], [20, 40], [16, 38], [12, 41], [9, 44], [3, 43], [-1, 37]],
  // UK
  [[-5, 50], [1, 51], [0, 53], [-2, 56], [-4, 58], [-6, 56], [-4, 53]],
  // Africa
  [[-17, 21], [-13, 28], [-6, 35], [10, 37], [20, 32], [32, 31], [34, 27], [39, 17], [43, 12], [51, 11], [46, 3], [40, -5], [40, -15], [35, -24], [27, -34], [19, -35], [15, -27], [12, -17], [13, -6], [9, 1], [9, 4], [2, 6], [-8, 4], [-13, 8], [-17, 14]],
  // Asia (with Arabia and India)
  [[28, 42], [36, 36], [35, 32], [34, 28], [38, 22], [43, 13], [50, 15], [56, 18], [59, 22], [56, 26], [51, 24], [50, 29], [55, 26], [58, 25], [66, 25], [70, 21], [73, 17], [77, 8], [80, 14], [80, 16], [87, 22], [92, 21], [98, 16], [99, 8], [103, 2], [104, 10], [109, 12], [107, 20], [112, 22], [121, 30], [122, 37], [119, 39], [122, 40], [126, 37], [129, 35], [130, 42], [141, 48], [141, 54], [137, 54], [143, 59], [156, 61], [163, 69], [180, 69], [180, 72], [140, 73], [113, 77], [100, 78], [80, 73], [69, 72], [60, 69], [44, 68], [40, 66], [44, 60], [40, 46], [44, 42], [48, 42], [47, 38], [50, 37], [54, 37], [53, 41], [45, 45], [42, 42]],
  // Japan
  [[130, 31], [134, 33], [140, 35], [141, 38], [142, 41], [145, 44], [141, 45], [139, 40], [136, 36], [131, 34]],
  // Indonesia-ish
  [[95, 5], [104, -2], [106, -6], [100, -2]],
  [[108, -7], [114, -8], [115, -9], [106, -7]],
  [[109, 1], [117, 6], [119, 0], [116, -4], [110, -3]],
  [[131, -1], [141, -3], [150, -10], [141, -9], [135, -4]],
  // Australia
  [[114, -22], [122, -17], [130, -12], [137, -12], [142, -11], [146, -19], [153, -26], [151, -34], [146, -39], [140, -38], [135, -34], [129, -32], [115, -34]],
  // NZ
  [[173, -35], [178, -38], [175, -42], [168, -46], [172, -42]],
  // Madagascar, Sri Lanka, Cuba, Jamaica, Iceland
  [[44, -16], [49, -12], [50, -16], [47, -25], [44, -24]],
  [[80, 9], [82, 7], [81, 6], [80, 7]],
  [[-85, 22], [-80, 23], [-74, 20], [-78, 20], [-82, 22]],
  [[-78.3, 18.5], [-76.3, 18.2], [-76.8, 17.8], [-78, 18]],
  [[-24, 65], [-14, 66], [-14, 64], [-22, 63]],
];
// The hot-air balloon with the child's character in the basket.
// The balloon, centred on (x, y). When it is sent to another stop (`at`)
// it flies there: about a second, easing in and out, rising a little on
// the way (at once with reduced motion). Any other move (the screen
// turned or resized, the page laid out) puts it straight there.
export function Balloon({ x, y, s, kid, at }: { x: number; y: number; s: number; kid: CharacterChoice; at?: string }) {
  const stripes = ["#E8383D", "#FFD21F", "#14B8B0", "#8E4CD6", "#FF8A1F"];
  const shape = "M50 4 C10 4 2 40 14 64 C22 80 38 88 40 98 L60 98 C62 88 78 80 86 64 C98 40 90 4 50 4 Z";
  const [p, setP] = useState({ x, y });
  const [flying, setFlying] = useState(false);
  const cur = useRef({ x, y });
  const was = useRef(at);
  useEffect(() => {
    const from = { ...cur.current };
    const d = Math.hypot(x - from.x, y - from.y);
    const still = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const newStop = at !== was.current;
    was.current = at;
    if (d < 1 || still || !newStop) {
      cur.current = { x, y };
      setP({ x, y });
      setFlying(false);
      return;
    }
    const dur = BALLOON_FLIGHT_MS;
    const lift = Math.min(s * 0.6, d * 0.2);
    const t0 = performance.now();
    let raf = 0;
    setFlying(true);
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / dur);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const nx = from.x + (x - from.x) * e;
      const ny = from.y + (y - from.y) * e - Math.sin(Math.PI * e) * lift;
      cur.current = { x: nx, y: ny };
      setP({ x: nx, y: ny });
      if (k < 1) raf = requestAnimationFrame(step);
      else setFlying(false);
    };
    raf = requestAnimationFrame(step);
    // a later stop while flying: the next flight starts from here
    return () => cancelAnimationFrame(raf);
  }, [x, y, s, at]);
  return (
    <div data-balloon-at={at} data-flying={flying ? "1" : "0"} style={{ position: "absolute", left: p.x - s / 2, top: p.y - s * 0.75, width: s, height: s * 1.5, pointerEvents: "none" }}>
      <svg width={s} height={s * 1.5} viewBox="0 0 100 150" style={{ position: "absolute", inset: 0, overflow: "visible" }} aria-hidden>
        <ellipse cx={50} cy={146} rx={26} ry={4} fill={INK} opacity={0.12} />
        <defs>
          <clipPath id="rv-balloon">
            <path d={shape} />
          </clipPath>
        </defs>
        <path d={shape} fill="#fff" />
        <g clipPath="url(#rv-balloon)">
          {stripes.map((c, i) => (
            <path key={c} d={`M50 0 Q${-10 + i * 30} 50 50 100 Q${5 + i * 30} 50 50 0`} fill={c} />
          ))}
        </g>
        <path d={shape} fill="none" stroke={INK} strokeWidth={2.5} />
        <ellipse cx={34} cy={30} rx={8} ry={14} fill="#fff" opacity={0.35} />
        <path d="M40 98 L36 118 M60 98 L64 118" stroke="#6B4A2A" strokeWidth={2} />
      </svg>
      <div style={{ position: "absolute", left: s * 0.2, top: s * 0.62, width: s * 0.6, height: s * 0.58, overflow: "hidden" }}>
        <div style={{ position: "absolute", left: -s * 0.05, top: 0 }}>
          <SvgPuppet choice={kid} state="happy" freezeAt={0.3} style={{ width: s * 0.7, height: s * 0.875, display: "block" }} />
        </div>
      </div>
      <svg width={s} height={s * 1.5} viewBox="0 0 100 150" style={{ position: "absolute", inset: 0 }} aria-hidden>
        <path d="M32 116 L68 116 L64 138 L36 138 Z" fill="#C8894B" stroke="#6B4A2A" strokeWidth={2.5} />
        <path d="M34 124 L66 124 M35 131 L65 131" stroke="#8C5A2B" strokeWidth={2} />
      </svg>
    </div>
  );
}

export const BALLOON_FLIGHT_MS = 1000;

export const LEVEL_COLOUR = { easy: "#3DB54A", medium: "#F28C28", hard: "#8E4CD6" } as const;

// A stop on the map: a little stage with its drum, the place's name, a
// lock (a harder level) or the number of stamps earned there.
// `label`: the name's font size and half width / height (lib/rhythmVoyage/mapLayout.ts labelSize).
export function StopStage({ s, sound, place, open, stamps, selected, colour, label }: { s: number; sound: SoundId; place: string; open: boolean; stamps: number; selected: boolean; colour: string; label?: { fs: number; halfW: number; halfH: number } }) {
  const lb = label ?? { fs: s * 0.2, halfW: s * 0.95, halfH: s * 0.18 };
  return (
    <g opacity={open ? 1 : 0.78}>
      {selected && <circle r={s * 0.95} fill="#FFD21F" opacity={0.35} />}
      <path d={`M${-s * 0.62} ${s * 0.2} Q0 ${s * 0.05} ${s * 0.62} ${s * 0.2} L${s * 0.62} ${s * 0.42} L${-s * 0.62} ${s * 0.42} Z`} fill={open ? "#6B4FA8" : "#B9B2CC"} />
      <path d={`M${-s * 0.62} ${s * 0.2} Q0 ${s * 0.05} ${s * 0.62} ${s * 0.2}`} fill="none" stroke={open ? "#9B7FDA" : "#D9D4E6"} strokeWidth={s * 0.06} />
      <path d={`M${-s * 0.56} ${s * 0.16} L${-s * 0.56} ${-s * 0.3} Q0 ${-s * 0.78} ${s * 0.56} ${-s * 0.3} L${s * 0.56} ${s * 0.16}`} fill={open ? "#FFF6DD" : "#F1EEF6"} stroke={open ? colour : "#B9B2CC"} strokeWidth={s * 0.08} />
      <g opacity={open ? 1 : 0.55}>
        <Instrument kind={sound} size={s * 0.72} x={0} y={-s * 0.1} />
      </g>
      {!open && (
        <g transform={`translate(${s * 0.5} ${-s * 0.5})`}>
          <circle r={s * 0.2} fill="#fff" stroke="#B9B2CC" strokeWidth={s * 0.04} />
          <rect x={-s * 0.08} y={-s * 0.03} width={s * 0.16} height={s * 0.12} rx={s * 0.02} fill="#8A84A6" />
          <path d={`M${-s * 0.05} ${-s * 0.03} v${-s * 0.04} a${s * 0.05} ${s * 0.05} 0 0 1 ${s * 0.1} 0 v${s * 0.04}`} fill="none" stroke="#8A84A6" strokeWidth={s * 0.03} />
        </g>
      )}
      {open && stamps > 0 && (
        <g transform={`translate(${s * 0.55} ${-s * 0.5})`}>
          <circle r={s * 0.21} fill="#21A35A" stroke="#fff" strokeWidth={s * 0.05} />
          <text y={s * 0.08} textAnchor="middle" fontSize={s * 0.24} fontWeight={900} fill="#fff">
            {stamps}
          </text>
        </g>
      )}
      <g transform={`translate(0 ${s * 0.68})`}>
        <rect x={-lb.halfW} y={-lb.halfH} width={lb.halfW * 2} height={lb.halfH * 2} rx={lb.halfH} fill="#fff" stroke={open ? colour : "#DDD8E8"} strokeWidth={s * 0.035} />
        <text y={lb.fs * 0.35} textAnchor="middle" fontSize={lb.fs} fontWeight={900} fill={open ? INK : "#8A84A6"} data-stop-label="">
          {place}
        </text>
      </g>
    </g>
  );
}

export function PassportIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden>
      <rect x={3} y={1.5} width={14} height={17} rx={2} fill="#FFE9B8" />
      <circle cx={10} cy={9} r={3.6} fill="none" stroke="#7A2E2E" strokeWidth={1.4} />
      <path d="M6.4 9 H13.6 M10 5.4 Q12 9 10 12.6 Q8 9 10 5.4" fill="none" stroke="#7A2E2E" strokeWidth={1} />
      <rect x={6} y={14.5} width={8} height={1.4} rx={0.7} fill="#7A2E2E" />
    </svg>
  );
}
