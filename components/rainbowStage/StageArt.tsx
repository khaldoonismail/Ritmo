"use client";

import { forwardRef, memo } from "react";
import { glyphPaths } from "@/lib/noteGlyphs";
import { QUARTER_REST } from "@/components/soundGarden/Staff";
import { colorOf, recorderHoles, staffStep, type Fingering, type Hole, type Token } from "@/lib/rainbowStage/music";

// Rainbow Stage's pictures, plain 2D SVG (light for old tablets): a night
// concert stage under a rainbow band-shell, Boomwhacker pads, handbells,
// the staff, a recorder with its fingering, keyboard keys and xylophone bars.

export const INK = "#2B2745";
export const STAGE_BG = "radial-gradient(120% 90% at 50% 0%, #22346E 0%, #131F45 55%, #0B1330 100%)";
export const GOLD = "#FFD21F";
const RAINBOW = ["#E8383D", "#FF8A1F", "#FFD21F", "#3DB54A", "#14B8B0", "#8E4CD6", "#F0509A"];

// The band-shell: rainbow arches, two spotlights, a few stars.
export const RainbowShell = memo(function RainbowShell({ w, h, opacity = 0.15 }: { w: number; h: number; opacity?: number }) {
  const r = h * 1.25;
  const cy = h * 1.06;
  const band = r * 0.075;
  return (
    <svg width={w} height={h} style={{ position: "absolute", inset: 0, pointerEvents: "none" }} aria-hidden="true">
      <defs>
        <radialGradient id="rs-spot" cx="50%" cy="0%" r="80%">
          <stop offset="0" stopColor="#FFF6C9" stopOpacity="0.18" />
          <stop offset="1" stopColor="#FFF6C9" stopOpacity="0" />
        </radialGradient>
      </defs>
      {RAINBOW.map((c, i) => (
        <circle key={c} cx={w / 2} cy={cy} r={r - i * band} fill="none" stroke={c} strokeWidth={band * 0.92} opacity={opacity} />
      ))}
      <polygon points={`${w * 0.18},0 ${w * 0.24},0 ${w * 0.42},${h} ${w * 0.02},${h}`} fill="url(#rs-spot)" />
      <polygon points={`${w * 0.76},0 ${w * 0.82},0 ${w * 0.98},${h} ${w * 0.58},${h}`} fill="url(#rs-spot)" />
      {Array.from({ length: 24 }, (_, i) => (
        <circle key={i} cx={(i * 197) % w} cy={(i * 53) % (h * 0.5)} r={1.6} fill="#fff" opacity={0.35} />
      ))}
    </svg>
  );
});

// The stage floor with coloured bulbs along its front edge.
export function StageFloor({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  const bulbs = Math.max(4, Math.floor(w / 46));
  return (
    <g aria-hidden="true">
      <path d={`M${x} ${y + 14} Q${x + w / 2} ${y - 10} ${x + w} ${y + 14} L${x + w} ${y + h} L${x} ${y + h} Z`} fill="#3A2A5E" />
      <path d={`M${x} ${y + 14} Q${x + w / 2} ${y - 10} ${x + w} ${y + 14} L${x + w} ${y + 30} Q${x + w / 2} ${y + 6} ${x} ${y + 30} Z`} fill="#5B4590" />
      {Array.from({ length: bulbs }, (_, i) => {
        const t = (i + 0.5) / bulbs;
        return <circle key={i} cx={x + t * w} cy={y + 22 - 24 * (1 - (2 * t - 1) ** 2)} r={4.5} fill={RAINBOW[(i * 3) % 7]} />;
      })}
    </g>
  );
}

export interface LaneLook {
  key: string;
  label: string;
  sub?: string;
  color: string;
  shade: string;
  text: string;
  icon?: string;
}

// A lane's pad: a Boomwhacker tube, a handbell or a body-percussion pad.
export function Pad({ x, y, w, h, look, kind, lit, big }: { x: number; y: number; w: number; h: number; look: LaneLook; kind: "tube" | "bell" | "rhythm"; lit: boolean; big: number }) {
  const r = Math.min(h * 0.24, 18);
  const label = (
    <text x={x + (kind === "tube" ? (w - h * 0.3) / 2 : kind === "bell" ? w * 0.58 : w / 2)} y={y + h / 2 + big * 0.36} textAnchor="middle" fontSize={big} fontWeight={900} fill={kind === "rhythm" ? "#fff" : look.text}>
      {kind === "rhythm" && look.icon ? `${look.icon} ` : ""}
      {look.label}
      {look.sub && (
        <tspan fontSize={big * 0.52} dx={big * 0.16} opacity={0.8}>
          {look.sub}
        </tspan>
      )}
    </text>
  );
  return (
    <g>
      {lit && <rect x={x - 6} y={y - 6} width={w + 12} height={h + 12} rx={r + 6} fill={look.color} opacity={0.5} />}
      <rect x={x} y={y + 3} width={w} height={h} rx={r} fill={look.shade} />
      <rect x={x} y={y} width={w} height={h} rx={r} fill={look.color} stroke={lit ? "#fff" : "none"} strokeWidth={3} />
      {kind === "tube" && (
        <>
          <rect x={x + w * 0.06} y={y + h * 0.14} width={w * 0.6} height={h * 0.14} rx={h * 0.07} fill="#fff" opacity={0.35} />
          <rect x={x + w - h * 0.3} y={y} width={h * 0.3} height={h} rx={r * 0.6} fill={look.shade} opacity={0.55} />
        </>
      )}
      {kind === "bell" && (
        <g transform={`translate(${x + h * 0.55} ${y + h / 2})`}>
          <path d={`M${-h * 0.28} ${h * 0.22} Q${-h * 0.24} ${-h * 0.3} 0 ${-h * 0.32} Q${h * 0.24} ${-h * 0.3} ${h * 0.28} ${h * 0.22} Z`} fill="#FFE9A8" stroke={INK} strokeWidth={2} />
          <circle cx={0} cy={h * 0.27} r={h * 0.07} fill={INK} />
        </g>
      )}
      {label}
    </g>
  );
}

// --- the staff ------------------------------------------------------------------------------

const S_UNITS = 360;

// The notes of `tokens` on a treble staff, x = start × ppb (the parent
// moves the group). Note heads in the Boomwhacker colours. Ties joined by
// a curve; flags for eighths and sixteenths; dots; ledger lines; rests.
export const StaffNotes = memo(function StaffNotes({ tokens, s, bottom, ppb, colored = true, barLines }: { tokens: Token[]; s: number; bottom: number; ppb: number; colored?: boolean; barLines: number[] }) {
  const sc = s / S_UNITS;
  return (
    <g>
      {barLines.map((b) => (
        <rect key={`b${b}`} x={b * ppb - s * 0.35} y={bottom - 4 * s} width={1.8} height={4 * s} fill={INK} />
      ))}
      {tokens.map((t, k) => {
        const x = t.start * ppb + s * 0.2;
        if (t.midi === null) {
          const ry = bottom - 2 * s;
          return t.dur >= 1 ? (
            <path key={k} d={QUARTER_REST} transform={`translate(${x + s * 0.6} ${ry}) scale(${s / 10})`} fill={INK} />
          ) : (
            <g key={k} transform={`translate(${x + s * 0.5} ${ry})`}>
              <circle cx={-s * 0.15} cy={-s * 0.45} r={s * 0.22} fill={INK} />
              <path d={`M${-s * 0.2} ${-s * 0.4} Q${s * 0.2} ${-s * 0.2} ${s * 0.45} ${-s * 0.7} L${-s * 0.05} ${s * 0.9}`} fill="none" stroke={INK} strokeWidth={s * 0.13} />
            </g>
          );
        }
        const step = staffStep(t.midi);
        const y = bottom - (step * s) / 2;
        const up = step < 4;
        const col = colored ? colorOf(t.midi).color : INK;
        const hollow = t.dur >= 2;
        const dotted = [0.75, 1.5, 3].includes(t.dur);
        const flags = t.dur === 0.5 || t.dur === 0.75 ? 1 : t.dur === 0.25 ? 2 : 0;
        const stemX = up ? x + s * 1.13 : x + 0.2;
        const stemTop = up ? y - s * 3.3 : y;
        const ledgers: number[] = [];
        for (let l = -2; l >= step; l -= 2) ledgers.push(l);
        for (let l = 10; l <= step; l += 2) ledgers.push(l);
        return (
          <g key={k}>
            {ledgers.map((l) => (
              <rect key={l} x={x - s * 0.35} y={bottom - (l * s) / 2 - 0.75} width={s * 1.9} height={1.5} fill={INK} />
            ))}
            {hollow ? (
              <ellipse cx={x + s * 0.6} cy={y} rx={s * 0.58} ry={s * 0.4} transform={`rotate(-20 ${x + s * 0.6} ${y})`} fill="#FFFDF6" stroke={col} strokeWidth={s * 0.24} />
            ) : (
              <path d={glyphPaths.noteheadBlack} transform={`translate(${x} ${y}) scale(${sc})`} fill={col} stroke={INK} strokeWidth={S_UNITS * 0.05} />
            )}
            {t.dur < 4 && <rect x={stemX} y={stemTop} width={1.6} height={s * 3.3} fill={INK} />}
            {Array.from({ length: flags }, (_, f) => (
              <path
                key={f}
                d={up ? `M${stemX + 1} ${stemTop + f * s * 0.75} q ${s * 0.9} ${s * 0.7} ${s * 0.7} ${s * 1.9}` : `M${stemX + 1} ${stemTop + s * 3.3 - f * s * 0.75} q ${s * 0.9} ${-s * 0.7} ${s * 0.7} ${-s * 1.9}`}
                fill="none"
                stroke={INK}
                strokeWidth={s * 0.2}
              />
            ))}
            {dotted && <circle cx={x + s * 1.6} cy={y - (step % 2 === 0 ? s * 0.3 : 0)} r={s * 0.17} fill={INK} />}
            {t.tie && <path d={`M${x + s * 1.1} ${y + (up ? s * 0.55 : -s * 0.55)} q ${t.dur * ppb * 0.5} ${up ? s * 0.8 : -s * 0.8} ${t.dur * ppb - s * 0.2} 0`} fill="none" stroke={INK} strokeWidth={s * 0.14} />}
            {/* sharps and flats */}
            {(t.midi % 12 === 1 || t.midi % 12 === 6 || t.midi % 12 === 8) && <path d={glyphPaths.accidentalSharp} transform={`translate(${x - s * 0.9} ${y}) scale(${sc})`} fill={INK} />}
            {(t.midi % 12 === 3 || t.midi % 12 === 10) && <path d={glyphPaths.accidentalFlat} transform={`translate(${x - s * 0.8} ${y}) scale(${sc})`} fill={INK} />}
          </g>
        );
      })}
    </g>
  );
});

// The staff's fixed parts: paper, five lines, the clef and time signature.
export function StaffPaper({ x, y, w, s, time }: { x: number; y: number; w: number; s: number; time: string; clefW?: number }) {
  const bottom = staffBottom(y, s);
  const [top, low] = time.split("/");
  return (
    <g aria-hidden="true">
      <rect x={x} y={y} width={w} height={staffHeight(s)} rx={s * 0.9} fill="#FFFDF6" />
      {[0, 1, 2, 3, 4].map((k) => (
        <rect key={k} x={x + s * 0.6} y={bottom - k * s - 0.75} width={w - s * 1.2} height={1.5} fill={INK} />
      ))}
      <path d={glyphPaths.gClef} transform={`translate(${x + s * 1.1} ${bottom - s}) scale(${s / S_UNITS})`} fill={INK} />
      <text x={x + s * 4.2} y={bottom - 2 * s} fontSize={s * 2.1} fontWeight={900} fill={INK} fontFamily="Georgia, serif">
        {top}
      </text>
      <text x={x + s * 4.2} y={bottom} fontSize={s * 2.1} fontWeight={900} fill={INK} fontFamily="Georgia, serif">
        {low}
      </text>
    </g>
  );
}
export const staffHeight = (s: number) => s * 8;
export const staffBottom = (y: number, s: number) => y + s * 6.1;

// --- the recorder ---------------------------------------------------------------------------

// A soprano recorder seen from the front, holes filled where covered,
// half-filled where half covered (the thumb "pinched" for the high notes);
// the thumb hole (at the back) is drawn beside the head. The fingering is
// the chosen system's (lib/rainbowStage/music.ts, RECORDER_CHART).
// data-hole / data-state let the checks read back what is drawn.
function HoleMark({ cx, cy, r, state, k }: { cx: number; cy: number; r: number; state: Hole; k: number }) {
  return (
    <g data-hole={k} data-state={state}>
      <circle cx={cx} cy={cy} r={r} fill={state === "x" ? INK : "#fff"} stroke={INK} strokeWidth={2.5} />
      {state === "h" && (
        <>
          {/* the lower half covered, with a slash as on printed charts */}
          <path d={`M${cx - r} ${cy} A ${r} ${r} 0 0 0 ${cx + r} ${cy} Z`} fill={INK} />
          <path d={`M${cx - r * 1.25} ${cy + r * 1.25} L ${cx + r * 1.25} ${cy - r * 1.25}`} stroke={INK} strokeWidth={2.5} />
        </>
      )}
    </g>
  );
}

export function Recorder({ x, y, h, midi, system = "baroque", labels = false }: { x: number; y: number; h: number; midi: number; system?: Fingering; labels?: boolean }) {
  const holes = recorderHoles(midi, system);
  const w = h * 0.14;
  const holeR = w * 0.22;
  const hy = (k: number) => y + h * 0.27 + (k - 1) * h * 0.088 + (k >= 4 ? h * 0.035 : 0);
  const fs = Math.max(12, h * 0.035);
  return (
    <g aria-hidden="true" data-recorder={midi} data-system={system}>
      <circle cx={x - w * 0.95} cy={y + h * 0.2} r={holeR * 1.6} fill="#F3E2BF" stroke="#B48A4A" strokeWidth={2} />
      <HoleMark cx={x - w * 0.95} cy={y + h * 0.2} r={holeR * 1.1} state={holes[0]} k={0} />
      {labels && (
        <text x={x - w * 0.95} y={y + h * 0.2 + holeR * 2.9} textAnchor="middle" fontSize={fs} fontWeight={800} fill="#fff" opacity={0.85}>
          {holes[0] === "h" ? "thumb: half" : "thumb"}
        </text>
      )}
      <path
        d={`M${x - w * 0.42} ${y} h ${w * 0.84} l ${w * 0.08} ${h * 0.16} l ${-w * 0.08} ${h * 0.02} V ${y + h * 0.9} q ${w * 0.25} ${h * 0.04} ${w * 0.18} ${h * 0.1} h ${-w * 1.2} q ${-w * 0.07} ${-h * 0.06} ${w * 0.18} ${-h * 0.1} V ${y + h * 0.18} l ${-w * 0.08} ${-h * 0.02} Z`}
        fill="#F3E2BF"
        stroke="#B48A4A"
        strokeWidth={2.5}
      />
      <rect x={x - w * 0.18} y={y + h * 0.1} width={w * 0.36} height={h * 0.035} rx={3} fill="#7A5A2A" />
      {[1, 2, 3, 4, 5, 6, 7].map((k) => (
        <HoleMark key={k} cx={x} cy={hy(k)} r={k >= 6 ? holeR * 0.95 : holeR} state={holes[k]} k={k} />
      ))}
      {labels && (
        <g fontSize={Math.max(12, h * 0.034)} fontWeight={800} fill="#fff" opacity={0.85}>
          <text x={x + w * 0.75} y={hy(2) + 5}>left hand</text>
          <text x={x + w * 0.75} y={hy(5) + 5}>right hand</text>
        </g>
      )}
    </g>
  );
}

// A group that the game moves every frame (its transform is set directly).
export const Mover = forwardRef<SVGGElement, { children: React.ReactNode; clip?: string }>(function Mover({ children, clip }, ref) {
  return (
    <g clipPath={clip}>
      <g ref={ref} style={{ willChange: "transform" }}>
        {children}
      </g>
    </g>
  );
});
