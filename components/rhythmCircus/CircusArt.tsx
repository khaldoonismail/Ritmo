import { memo, type CSSProperties, type ReactNode } from "react";
import type { Felt } from "@/lib/rhythmCircus/music";

// Rhythm Circus's look: inside a big top (a striped roof, a gold trim,
// red curtains, spotlights, the crowd in the stands, the sandy ring), the
// big drum and cymbal that flash on beat 1, the counting row, and the
// conducting patterns. All flat SVG/HTML, light for old tablets.

export const INK = "#2A1E3B";
export const RED = "#D63F3A";
export const CREAM = "#FFF1DC";
export const GOLD = "#FFC93D";
export const NIGHT = "#2B2150";

export interface Ring {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

// The tent, the stands and the ring, sized to the screen (in pixels).
export const BigTop = memo(function BigTop({ w, h, valY, ring, cheer, compact }: { w: number; h: number; valY: number; ring: Ring; cheer: number; compact: boolean }) {
  const stripes = 18;
  const apexY = -h * 0.35;
  const { cx } = ring;
  const rowGap = compact ? 22 : 38;
  const seatsTop = Math.max(valY + 20, ring.cy - ring.ry - (compact ? 74 : 150));
  return (
    <svg width={w} height={h} style={{ position: "absolute", inset: 0 }} aria-hidden="true">
      <defs>
        <radialGradient id="rc-glow" cx="50%" cy="70%" r="65%">
          <stop offset="0" stopColor="#5B3F8E" />
          <stop offset="1" stopColor="#231A44" />
        </radialGradient>
        <linearGradient id="rc-beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFF6C8" stopOpacity="0.05" />
          <stop offset="1" stopColor="#FFF6C8" stopOpacity="0.3" />
        </linearGradient>
        <radialGradient id="rc-pool" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#FFF8D6" stopOpacity="0.75" />
          <stop offset="1" stopColor="#FFF8D6" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width={w} height={h} fill="url(#rc-glow)" />
      {Array.from({ length: stripes }, (_, i) => {
        const a = -w * 0.25 + (i / stripes) * w * 1.5;
        const b = -w * 0.25 + ((i + 1) / stripes) * w * 1.5;
        return <path key={i} d={`M${cx} ${apexY} L${a} ${valY} L${b} ${valY} Z`} fill={i % 2 ? CREAM : RED} />;
      })}
      <path
        d={
          `M0 ${valY - 4} ` +
          Array.from({ length: 14 }, (_, i) => {
            const x0 = (i / 14) * w;
            const x1 = ((i + 1) / 14) * w;
            return `L${x0} ${valY} Q${(x0 + x1) / 2} ${valY + (compact ? 20 : 32)} ${x1} ${valY}`;
          }).join(" ") +
          ` L${w} ${valY - 4} Z`
        }
        fill={GOLD}
        stroke="#C98A12"
        strokeWidth={3}
      />
      {[0, 1, 2].map((row) => {
        const y = seatsTop + row * rowGap;
        const n = Math.round(w / (compact ? 34 : 44)) + row * 2;
        return (
          <g key={row}>
            <rect x={0} y={y + (compact ? 10 : 18)} width={w} height={compact ? 14 : 24} fill="#3A2C66" />
            {Array.from({ length: n }, (_, i) => {
              const x = (i + 0.5 + (row % 2) * 0.5) * (w / n);
              const r = (compact ? 8 : 12) + row * 1.5;
              const col = ["#7E6BB8", "#9A6FA8", "#6C8AC0", "#B87E8E", "#8C79C4"][(i + row) % 5];
              const up = cheer > 0 && (i + row + cheer) % 3 === 0;
              return (
                <g key={i} opacity={0.85}>
                  <circle cx={x} cy={y + 6 - (up ? 3 : 0)} r={r} fill={col} />
                  <rect x={x - r * 1.1} y={y + 6 + r * 0.6} width={r * 2.2} height={r * 1.4} rx={r * 0.6} fill={col} />
                  {up && <path d={`M${x - r} ${y + 10} l${-r * 0.5} ${-r * 1.6} M${x + r} ${y + 10} l${r * 0.5} ${-r * 1.6}`} stroke={col} strokeWidth={r * 0.45} strokeLinecap="round" />}
                </g>
              );
            })}
          </g>
        );
      })}
      <path d={`M0 ${valY} Q${w * 0.07} ${h * 0.5} ${w * 0.02} ${h} L0 ${h} Z`} fill={RED} />
      <path d={`M${w} ${valY} Q${w * 0.93} ${h * 0.5} ${w * 0.98} ${h} L${w} ${h} Z`} fill={RED} />
      <path d={`M${w * 0.12} ${valY} L${cx - ring.rx * 0.55} ${ring.cy} L${cx + ring.rx * 0.05} ${ring.cy} Z`} fill="url(#rc-beam)" />
      <path d={`M${w * 0.88} ${valY} L${cx - ring.rx * 0.05} ${ring.cy} L${cx + ring.rx * 0.55} ${ring.cy} Z`} fill="url(#rc-beam)" />
      <ellipse cx={cx} cy={ring.cy + 10} rx={ring.rx + 14} ry={ring.ry + 12} fill="#8E2420" />
      <ellipse cx={cx} cy={ring.cy} rx={ring.rx + 14} ry={ring.ry + 12} fill={RED} />
      <ellipse cx={cx} cy={ring.cy} rx={ring.rx} ry={ring.ry} fill="#E8C27E" />
      <ellipse cx={cx} cy={ring.cy} rx={ring.rx * 0.85} ry={ring.ry * 0.85} fill="url(#rc-pool)" />
      {Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * Math.PI * 2;
        return <circle key={i} cx={cx + Math.cos(a) * (ring.rx + 7)} cy={ring.cy + Math.sin(a) * (ring.ry + 6)} r={compact ? 2.5 : 4} fill={CREAM} />;
      })}
    </svg>
  );
});

// The bass drum with its cymbal; `flash` (a key that changes on every
// beat 1) lights it up with a starburst and a big "1".
export function Drum({ x, y, size, flash, lit, label = "1", onTap, ariaLabel }: { x: number; y: number; size: number; flash: number; lit: boolean; label?: string; onTap?: (e: React.PointerEvent) => void; ariaLabel?: string }) {
  const s = size;
  const body = (
    <svg width={s * 1.5} height={s * 1.4} viewBox="-75 -80 150 140" style={{ display: "block", overflow: "visible" }} aria-hidden="true">
      {lit && (
        <g key={flash} className="rc-flash">
          <path
            d={
              Array.from({ length: 16 }, (_, i) => {
                const a = (i / 16) * Math.PI * 2;
                const r = i % 2 ? 46 : 80;
                return `${i ? "L" : "M"}${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r - 10).toFixed(1)}`;
              }).join(" ") + "Z"
            }
            fill="#FFE45C"
          />
          <circle cx={0} cy={-10} r={44} fill="#FFF7C2" />
        </g>
      )}
      <line x1={52} y1={-50} x2={52} y2={46} stroke="#6B6B7A" strokeWidth={3} />
      <g key={`c${flash}`} className={lit ? "rc-cymbal" : undefined} style={{ transformOrigin: "52px -52px" }}>
        <ellipse cx={52} cy={-52} rx={22} ry={6} fill={lit ? "#FFF0A0" : "#E9B53A"} stroke="#A9781A" strokeWidth={2} />
      </g>
      <rect x={-46} y={-36} width={92} height={78} rx={10} fill={RED} stroke={INK} strokeWidth={3} />
      <path d="M-46 -24 L-20 30 L6 -24 L32 30" fill="none" stroke={CREAM} strokeWidth={4} strokeLinejoin="round" />
      <ellipse cx={0} cy={-36} rx={46} ry={13} fill={CREAM} stroke={INK} strokeWidth={3} />
      <rect x={-50} y={-30} width={100} height={8} rx={3} fill={GOLD} stroke={INK} strokeWidth={2} />
      <rect x={-50} y={30} width={100} height={8} rx={3} fill={GOLD} stroke={INK} strokeWidth={2} />
      {label && (
        <text x={0} y={lit ? -44 : -42} textAnchor="middle" fontSize={lit ? 40 : 22} fontWeight={900} fill={INK} stroke={lit ? "#FFF7C2" : "none"} strokeWidth={4} paintOrder="stroke">
          {label}
        </text>
      )}
    </svg>
  );
  const box: CSSProperties = { position: "absolute", left: x - s * 0.75, top: y - s * 1.0, zIndex: 3 };
  if (!onTap) return <div style={{ ...box, pointerEvents: "none" }}>{body}</div>;
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onPointerDown={onTap}
      style={{ ...box, padding: 0, border: "none", background: "transparent", cursor: "pointer", touchAction: "manipulation", WebkitTapHighlightColor: "transparent", borderRadius: "40%" }}
    >
      {body}
    </button>
  );
}

// "1 2 | 1 2" with the sounding beat lit; beat 1 is always bigger and red.
export function CountRow({ felt, groups = 2, lit, cell, wrong = false }: { felt: Felt; groups?: number; lit: [number, number] | null; cell: number; wrong?: boolean }) {
  return (
    <div style={{ display: "flex", gap: cell * 0.22, justifyContent: "center" }} aria-hidden="true">
      {Array.from({ length: groups }, (_, g) => (
        <div key={g} style={{ display: "flex", gap: cell * 0.1, background: wrong ? "rgba(255,226,214,0.95)" : "rgba(255,255,255,0.94)", borderRadius: cell * 0.3, padding: cell * 0.1, boxShadow: "0 4px 0 rgba(0,0,0,0.2)" }}>
          {Array.from({ length: felt }, (_, b) => {
            const on = !!lit && lit[0] === g && lit[1] === b;
            return (
              <div
                key={b}
                style={{
                  width: cell,
                  height: cell,
                  borderRadius: cell * 0.22,
                  display: "grid",
                  placeItems: "center",
                  fontWeight: 900,
                  fontSize: b === 0 ? cell * 0.66 : cell * 0.48,
                  lineHeight: 1,
                  background: on ? (b === 0 ? GOLD : "#BFD8FF") : "transparent",
                  color: b === 0 ? RED : INK,
                  boxShadow: on ? "0 0 0 3px #fff, 0 0 18px #FFE45C" : undefined,
                  transform: on && b === 0 ? "scale(1.08)" : undefined,
                }}
              >
                {b + 1}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function Banner({ children, color, compact }: { children: ReactNode; color: string; compact: boolean }) {
  return (
    <div
      role="status"
      style={{
        background: color,
        color: "#fff",
        fontWeight: 900,
        fontSize: compact ? 20 : 28,
        lineHeight: 1.2,
        padding: compact ? "8px 18px" : "12px 28px",
        borderRadius: 999,
        boxShadow: "0 5px 0 rgba(0,0,0,0.25)",
        textAlign: "center",
        maxWidth: "92vw",
      }}
    >
      {children}
    </div>
  );
}

export function Bubble({ children, compact, maxW, style }: { children: ReactNode; compact: boolean; maxW: number; style?: CSSProperties }) {
  return (
    <div
      style={{
        maxWidth: maxW,
        background: "#fff",
        borderRadius: 22,
        padding: compact ? "10px 14px" : "16px 22px",
        fontWeight: 800,
        fontSize: compact ? 19 : 27,
        lineHeight: 1.25,
        boxShadow: "0 4px 0 rgba(0,0,0,0.2)",
        color: INK,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

// Beat dots: beat 1 big and gold, the others small.
export function Dots({ n, size }: { n: number; size: number }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: size * 0.3, background: "rgba(255,255,255,0.25)", borderRadius: 999, padding: `${size * 0.15}px ${size * 0.45}px` }} aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} style={{ width: i ? size * 0.55 : size, height: i ? size * 0.55 : size, borderRadius: "50%", background: i ? "#fff" : GOLD, border: "2px solid #fff" }} />
      ))}
    </span>
  );
}

// The conducting patterns: where the baton lands on each beat (the
// "ictus"), in a box from (-1, 0) at the top to (1, 1) at the bottom.
const ICTUS: Record<Felt, [number, number][]> = {
  2: [
    [0, 0.95],
    [0.35, 0.6],
  ],
  3: [
    [0, 0.95],
    [0.7, 0.75],
    [0.25, 0.3],
  ],
  4: [
    [0, 0.95],
    [-0.7, 0.72],
    [0.7, 0.72],
    [0.2, 0.3],
  ],
};

// The baton's path through the beats: down to 1, a little bounce, then on
// to each next beat, back up to the top.
export function batonPath(felt: Felt, size: number): string {
  const pts = ICTUS[felt];
  const P = (p: [number, number]) => [size / 2 + p[0] * size * 0.42, size * 0.08 + p[1] * size * 0.8] as const;
  const top = P([0, 0]);
  let d = `M${top[0].toFixed(1)} ${top[1].toFixed(1)}`;
  let prev = top;
  [...pts, [0, 0] as [number, number]].forEach((p, i) => {
    const q = P(p);
    // curve with a bounce: control point above the landing spot
    const cxp = (prev[0] + q[0]) / 2;
    const cyp = Math.min(prev[1], q[1]) - size * (i === 0 ? 0 : 0.18);
    d += ` Q${cxp.toFixed(1)} ${cyp.toFixed(1)} ${q[0].toFixed(1)} ${q[1].toFixed(1)}`;
    prev = q;
  });
  return d;
}

export function Pattern({ felt, size, seconds, color = INK, numbers = true }: { felt: Felt; size: number; seconds: number; color?: string; numbers?: boolean }) {
  const d = batonPath(felt, size);
  const pts = ICTUS[felt].map((p) => [size / 2 + p[0] * size * 0.42, size * 0.08 + p[1] * size * 0.8]);
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" style={{ display: "block", overflow: "visible" }}>
      <path d={d} fill="none" stroke={color} strokeWidth={size * 0.035} strokeLinecap="round" strokeLinejoin="round" opacity={0.85} />
      {numbers &&
        pts.map(([x, y], i) => (
          <g key={i}>
            <circle cx={x} cy={y} r={size * (i === 0 ? 0.085 : 0.065)} fill={i === 0 ? GOLD : "#fff"} stroke={color} strokeWidth={2} />
            <text x={x} y={y + size * (i === 0 ? 0.032 : 0.025)} textAnchor="middle" fontSize={size * (i === 0 ? 0.1 : 0.08)} fontWeight={900} fill={i === 0 ? RED : INK}>
              {i + 1}
            </text>
          </g>
        ))}
      <circle r={size * 0.05} fill="#fff" stroke={RED} strokeWidth={3}>
        <animateMotion dur={`${Math.max(0.6, seconds)}s`} repeatCount="indefinite" path={d} />
      </circle>
    </svg>
  );
}

export function Stars({ n, of = 3, size = 20 }: { n: number; of?: number; size?: number }) {
  return (
    <span style={{ display: "inline-flex", gap: 2 }} aria-label={`${n} of ${of} stars`}>
      {Array.from({ length: of }, (_, i) => (
        <svg key={i} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
          <path d="M12 2l3 6.6 7.2.8-5.4 4.9 1.5 7.1L12 17.8 5.7 21.4l1.5-7.1L1.8 9.4 9 8.6z" fill={i < n ? "#FFC23D" : "#E7DCCB"} stroke={i < n ? "#E09A12" : "#D3C6B2"} strokeWidth={1.4} />
        </svg>
      ))}
    </span>
  );
}

// A little big top for titles.
export function TentIcon({ size = 40 }: { size?: number }) {
  return (
    <svg viewBox="0 0 64 60" width={size} height={(size * 60) / 64} aria-hidden="true">
      <path d="M32 4 L32 12" stroke={INK} strokeWidth={3} />
      <path d="M32 2 L44 6 L32 10 Z" fill={GOLD} stroke={INK} strokeWidth={2} />
      <path d="M6 30 Q32 6 58 30 Z" fill={RED} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
      <path d="M20 30 Q28 16 32 12 Q36 16 44 30 Z" fill={CREAM} />
      <rect x={8} y={30} width={48} height={24} fill={CREAM} stroke={INK} strokeWidth={3} />
      <path d="M8 30 h48" stroke={GOLD} strokeWidth={4} />
      <path d="M24 54 L32 36 L40 54 Z" fill={NIGHT} stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
      <path d="M8 38 v16 M56 38 v16" stroke={RED} strokeWidth={6} />
    </svg>
  );
}

export const CIRCUS_CSS = `
.rc-flash { animation: rc-flash .6s ease-out both; transform-origin: 0 -10px }
@keyframes rc-flash { 0% { transform: scale(.6); opacity: 1 } 25% { transform: scale(1.05); opacity: 1 } 70% { opacity: 1 } 100% { transform: scale(1.12); opacity: 0 } }
.rc-cymbal { animation: rc-cym .35s ease-out }
@keyframes rc-cym { 0% { transform: rotate(-18deg) } 50% { transform: rotate(10deg) } 100% { transform: none } }
.rc-pop { animation: rc-pop .7s ease-out both }
@keyframes rc-pop { 0% { transform: translateY(8px) scale(.8); opacity: 0 } 20% { transform: none; opacity: 1 } 80% { opacity: 1 } 100% { transform: translateY(-14px); opacity: 0 } }
.rc-in { animation: rc-in .3s ease-out both }
@keyframes rc-in { from { transform: translateY(-10px) scale(.96); opacity: 0 } to { transform: none; opacity: 1 } }
`;
