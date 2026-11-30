import type { ToolId } from "@/lib/soundGarden/music";
import { QUARTER_REST } from "./Staff";

// Sound Garden's drawings: the note-flowers, leaves, sparkles, the
// butterfly and the rhythm-tool icons. Plain SVG, light for old tablets.

export const INK = "#2B2745";

export function Flower({ cx, cy, r, color, shade, bloom = false }: { cx: number; cy: number; r: number; color: string; shade: string; bloom?: boolean }) {
  const k = bloom ? 1.35 : 1;
  const R = r * k;
  const sw = Math.max(1.4, R * 0.09);
  return (
    <g>
      <path d={`M${cx - R * 0.15} ${cy + R * 0.72} q ${-R * 0.7} ${R * 0.05} ${-R * 0.98} ${-R * 0.36} q ${R * 0.56} ${-R * 0.15} ${R * 0.98} ${R * 0.36}`} fill="#6CC24A" stroke={INK} strokeWidth={sw * 0.8} />
      {Array.from({ length: 5 }, (_, i) => {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        return <circle key={i} cx={cx + Math.cos(a) * R * 0.62} cy={cy + Math.sin(a) * R * 0.62} r={R * 0.52} fill={color} stroke={INK} strokeWidth={sw} />;
      })}
      <circle cx={cx} cy={cy} r={R * 0.36} fill="#FFF3B0" stroke={shade} strokeWidth={sw * 0.9} />
    </g>
  );
}

export function Leaf({ x, y, s, flip = false }: { x: number; y: number; s: number; flip?: boolean }) {
  return <path transform={`translate(${x} ${y}) scale(${s} ${flip ? s : -s})`} d="M0 0 C6 -14 22 -16 28 -12 C22 -2 10 2 0 0 Z" fill="#7BCB5A" stroke={INK} strokeWidth={1.8} />;
}

export function Sparkles({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  return (
    <g fill="#FFF8C4" stroke="#E8B923" strokeWidth={1.2}>
      {[
        [-0.9, -0.7, 1],
        [0.95, -0.45, 0.8],
        [0.6, 0.9, 0.7],
        [-0.8, 0.75, 0.6],
      ].map(([dx, dy, k], i) => (
        <path key={i} transform={`translate(${cx + dx * r} ${cy + dy * r}) scale(${k * r * 0.02})`} d="M0 -10 L2.5 -2.5 L10 0 L2.5 2.5 L0 10 L-2.5 2.5 L-10 0 L-2.5 -2.5 Z" />
      ))}
    </g>
  );
}

// Drawn at the origin; the game moves it with a transform. `flap` 0..1.
export function Butterfly({ s, flap = 0 }: { s: number; flap?: number }) {
  const w = 1 - flap * 0.45;
  return (
    <g transform={`scale(${s}) rotate(-12)`}>
      <g transform={`scale(${w} 1)`}>
        <ellipse cx={-14} cy={-10} rx={16} ry={20} fill="#FF8FC8" stroke={INK} strokeWidth={2.5} transform="rotate(-25 -14 -10)" />
        <ellipse cx={14} cy={-10} rx={16} ry={20} fill="#FF8FC8" stroke={INK} strokeWidth={2.5} transform="rotate(25 14 -10)" />
        <ellipse cx={-11} cy={12} rx={10} ry={12} fill="#B48CF0" stroke={INK} strokeWidth={2.5} transform="rotate(20 -11 12)" />
        <ellipse cx={11} cy={12} rx={10} ry={12} fill="#B48CF0" stroke={INK} strokeWidth={2.5} transform="rotate(-20 11 12)" />
        <circle cx={-15} cy={-12} r={5} fill="#FFF3B0" />
        <circle cx={15} cy={-12} r={5} fill="#FFF3B0" />
      </g>
      <rect x={-3.5} y={-20} width={7} height={40} rx={3.5} fill={INK} />
      <path d="M-2 -20 Q-8 -32 -12 -34 M2 -20 Q8 -32 12 -34" stroke={INK} strokeWidth={2} fill="none" strokeLinecap="round" />
    </g>
  );
}

// The rhythm picker's icons, in a 44 × 44 box.
export function RhythmIcon({ tool, size }: { tool: ToolId; size: number }) {
  const head = (cx: number, open: boolean) =>
    open ? (
      <ellipse cx={cx} cy={33} rx={6.2} ry={4.3} transform={`rotate(-20 ${cx} 33)`} fill="none" stroke={INK} strokeWidth={2.6} />
    ) : (
      <ellipse cx={cx} cy={33} rx={6.8} ry={4.8} transform={`rotate(-20 ${cx} 33)`} fill={INK} />
    );
  const stem = (x: number) => <rect x={x} y={6} width={2.5} height={27} fill={INK} />;
  const dot = <circle cx={31} cy={33} r={2.6} fill={INK} />;
  let body: JSX.Element;
  switch (tool) {
    case "whole":
      body = <ellipse cx={22} cy={26} rx={9} ry={6} fill="none" stroke={INK} strokeWidth={3.4} transform="rotate(-15 22 26)" />;
      break;
    case "dottedHalf":
      body = <g transform="translate(-4 0)">{head(17, true)}{stem(22.5)}{dot}</g>;
      break;
    case "half":
      body = <>{head(17, true)}{stem(22.5)}</>;
      break;
    case "dottedQuarter":
      body = <g transform="translate(-4 0)">{head(17, false)}{stem(22.5)}{dot}</g>;
      break;
    case "quarter":
      body = <>{head(17, false)}{stem(22.5)}</>;
      break;
    case "eighth":
      body = (
        <>
          {head(15, false)}
          {stem(20.5)}
          <path d="M21.5 7 c1 6 9 8 7 17" fill="none" stroke={INK} strokeWidth={2.6} strokeLinecap="round" />
        </>
      );
      break;
    case "eighths":
      body = (
        <>
          <ellipse cx={10} cy={34} rx={6} ry={4.3} transform="rotate(-20 10 34)" fill={INK} />
          <ellipse cx={29} cy={34} rx={6} ry={4.3} transform="rotate(-20 29 34)" fill={INK} />
          <rect x={14.6} y={8} width={2.3} height={26} fill={INK} />
          <rect x={33.6} y={8} width={2.3} height={26} fill={INK} />
          <rect x={14.6} y={7} width={21.3} height={5} fill={INK} />
        </>
      );
      break;
    case "rest":
      body = <path d={QUARTER_REST} transform="translate(22 22) scale(1.15)" fill={INK} />;
      break;
    case "eighthRest":
      body = (
        <g transform="translate(22 22)">
          <circle cx={-4} cy={-7} r={3.6} fill={INK} />
          <path d="M-4 -4.5 Q3 -4 6 -10 L-2 13" fill="none" stroke={INK} strokeWidth={2.4} strokeLinecap="round" />
        </g>
      );
      break;
  }
  return (
    <svg width={size} height={size} viewBox="0 0 44 44" aria-hidden="true">
      {body}
    </svg>
  );
}
