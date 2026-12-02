"use client";

import { memo, type CSSProperties, type ReactNode } from "react";
import { METERS, countOf, isRestPiece, pieceTicks, type CountLabel, type Meter, type PieceId } from "@/lib/beatBakery/music";
import { INK, PieceGlyph } from "./Notation";

// Beat Bakery's drawings: cake pieces (notes) and empty plates (rests),
// each exactly as wide as its length; the baking tray (one bar) with its
// beat lines and numbers; the counting under it; the shop behind.
// Plain HTML and CSS shapes, light enough for old tablets.

// Cake flavour by length: [sponge, frosting, base].
const FLAVOUR: Record<string, [string, string, string]> = {
  w: ["#F7B7C8", "#FF8FB1", "#D9839C"],
  dh: ["#FFC48A", "#FFE6C9", "#D98B3A"],
  h: ["#FFDB7A", "#FFF3C2", "#D3A637"],
  dqe: ["#C9B3F2", "#EFE6FF", "#9479CC"],
  dq: ["#C9B3F2", "#EFE6FF", "#9479CC"],
  q: ["#9EDDB8", "#ECFFF3", "#5FAF83"],
  ee: ["#A9C8FF", "#EAF1FF", "#6F92D6"],
  eee: ["#A9C8FF", "#EAF1FF", "#6F92D6"],
  ssss: ["#FFB0A0", "#FFE7E0", "#D9705C"],
  e: ["#8FD6E8", "#E5F8FD", "#4FA8BF"],
};
const SPRINKLES = ["#FF5A5F", "#2EA8FF", "#8B5CF6", "#FFFFFF", "#FFD23F"];

export type PieceLook = "normal" | "glow" | "past" | "wrong" | "faded";

function CakePieceImpl({
  id,
  tickW,
  h,
  meter,
  counts,
  look = "normal",
  className,
  style,
}: {
  id: PieceId;
  tickW: number;
  h: number;
  meter: Meter;
  counts: boolean;
  look?: PieceLook;
  className?: string;
  style?: CSSProperties;
}) {
  const ticks = pieceTicks(id);
  const w = ticks * tickW;
  const rest = isRestPiece(id);
  const inset = Math.max(2, Math.min(4, w * 0.04));
  const badge = Math.max(18, Math.min(30, h * 0.24));
  const glyphMaxH = h * (rest ? 0.66 : 0.6);
  const glyphMaxW = w - inset * 2 - 8;
  const ring = look === "glow" ? "0 0 0 4px #FFC23D, 0 0 18px 6px rgba(255,200,60,0.85)" : look === "wrong" ? "0 0 0 4px #E5484D" : undefined;
  const flavour = FLAVOUR[id] ?? FLAVOUR.q;
  return (
    <div
      className={className}
      style={{
        width: w,
        height: h,
        flex: "none",
        position: "relative",
        padding: inset,
        boxSizing: "border-box",
        opacity: look === "faded" ? 0.45 : 1,
        filter: look === "past" ? "saturate(0.55) brightness(0.96)" : undefined,
        ...style,
      }}
    >
      {rest ? (
        <div
          style={{
            width: "100%",
            height: "100%",
            borderRadius: 999,
            background: "radial-gradient(ellipse at 50% 45%, #FFFFFF 52%, #EEE8DC 54%, #FAF6EE 68%, #DCD3C2 100%)",
            boxShadow: ring ?? "0 4px 0 #CBBFA9",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <PieceGlyph id={id} maxH={glyphMaxH} maxW={glyphMaxW * 0.8} color="#5E4F3F" />
        </div>
      ) : (
        <div
          style={{
            width: "100%",
            height: "100%",
            borderRadius: Math.min(14, w * 0.14),
            background: `linear-gradient(${flavour[0]} 0 72%, ${flavour[2]} 72% 100%)`,
            boxShadow: ring ?? `0 4px 0 ${flavour[2]}`,
            position: "relative",
            overflow: "hidden",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <svg
            viewBox="0 0 100 20"
            preserveAspectRatio="none"
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              height: h * 0.2,
            }}
            aria-hidden="true"
          >
            <path d="M0 0 H100 V8 Q95 18 90 8 Q84 15 78 8 Q72 18 64 8 Q58 14 50 8 Q44 18 36 8 Q30 14 22 8 Q16 18 10 8 Q5 14 0 8 Z" fill={flavour[1]} />
          </svg>
          {Array.from({ length: Math.min(8, Math.max(1, Math.round(ticks / 2))) }, (_, i) => (
            <span
              key={i}
              style={{
                position: "absolute",
                left: `${8 + ((i * 37) % 84)}%`,
                top: `${78 + ((i * 23) % 12)}%`,
                width: 7,
                height: 3,
                borderRadius: 2,
                background: SPRINKLES[i % SPRINKLES.length],
                transform: `rotate(${(i * 47) % 180}deg)`,
                opacity: 0.85,
              }}
            />
          ))}
          <div style={{ position: "relative", marginTop: h * 0.04 }}>
            <PieceGlyph id={id} maxH={glyphMaxH} maxW={glyphMaxW} />
          </div>
        </div>
      )}
      {counts && w >= badge + 10 && (
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            right: inset + 3,
            top: inset + 3,
            minWidth: badge,
            height: badge,
            borderRadius: badge / 2,
            background: rest ? "#EDE4D3" : "rgba(255,255,255,0.92)",
            fontSize: badge * 0.62,
            fontWeight: 900,
            color: INK,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "0 4px",
            boxSizing: "border-box",
            lineHeight: 1,
          }}
        >
          {countOf(ticks, meter)}
        </span>
      )}
    </div>
  );
}
export const CakePiece = memo(CakePieceImpl);

export const TRAY_PAD = (compact: boolean) => (compact ? 8 : 12);

// The tray: `children` are the pieces (left to right). Beat lines and big
// beat numbers are on its floor; in 6/8 the two big beats are marked, with
// lighter lines for the eighths.
export function Tray({
  meter,
  tickW,
  h,
  compact,
  oven = false,
  gap,
  children,
  trayRef,
  highlight = false,
}: {
  meter: Meter;
  tickW: number;
  h: number;
  compact: boolean;
  oven?: boolean;
  gap?: { start: number; ticks: number };
  children: ReactNode;
  trayRef?: React.Ref<HTMLDivElement>;
  highlight?: boolean;
}) {
  const m = METERS[meter];
  const pad = TRAY_PAD(compact);
  const sub = m.compound ? 2 : 4;
  const lines: { x: number; strong: boolean }[] = [];
  for (let t = sub; t < m.barTicks; t += sub) lines.push({ x: t * tickW, strong: t % m.beatTicks === 0 });
  const num = Math.max(16, Math.min(30, h * 0.2));
  return (
    <div
      ref={trayRef}
      style={{
        width: m.barTicks * tickW + pad * 2,
        height: h + pad * 2,
        borderRadius: compact ? 12 : 16,
        padding: pad,
        boxSizing: "border-box",
        background: "linear-gradient(#CDD2DA, #9DA4AF)",
        boxShadow: highlight ? "0 6px 0 #6F7681, 0 0 0 5px #FFD23F" : "0 6px 0 #6F7681, inset 0 2px 0 rgba(255,255,255,0.6)",
        position: "relative",
        flex: "none",
        transition: "box-shadow .15s",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: pad,
          borderRadius: 8,
          background: oven ? "#5B4636" : "#7A818C",
          overflow: "hidden",
        }}
      >
        {lines.map((l) => (
          <div
            key={l.x}
            style={{
              position: "absolute",
              left: l.x - 1,
              top: 6,
              bottom: 6,
              borderLeft: `${l.strong ? 3 : 2}px dashed rgba(255,255,255,${l.strong ? 0.5 : 0.25})`,
            }}
          />
        ))}
        {Array.from({ length: m.beats }, (_, i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              left: i * m.beatTicks * tickW,
              width: m.beatTicks * tickW,
              bottom: 4,
              textAlign: "center",
              fontSize: num,
              fontWeight: 900,
              color: "rgba(255,255,255,0.75)",
              lineHeight: 1,
            }}
          >
            {i + 1}
          </div>
        ))}
      </div>
      {gap && (
        <div
          style={{
            position: "absolute",
            left: pad + gap.start * tickW + 3,
            top: pad + 3,
            width: gap.ticks * tickW - 6,
            height: h - 6,
            borderRadius: 12,
            border: "4px dashed #FFD23F",
            background: "rgba(255,210,63,0.2)",
            boxSizing: "border-box",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: h * 0.42,
            fontWeight: 900,
            color: "#FFD23F",
          }}
          className="bb-pulse"
          aria-label="The gap"
        >
          ?
        </div>
      )}
      <div style={{ position: "relative", display: "flex", height: h }}>{children}</div>
    </div>
  );
}

// The counting under the tray, each word under the start of its note.
export function CountRow({
  labels,
  tickW,
  compact,
  current,
  height,
}: {
  labels: CountLabel[];
  tickW: number;
  compact: boolean;
  current: number; // tick being played, or -1
  height: number;
}) {
  const pad = TRAY_PAD(compact);
  const size = Math.min(height * 0.8, compact ? 22 : 30);
  return (
    <div
      style={{ position: "relative", height, marginLeft: pad }}
      aria-label={`Counting: ${labels.map((l) => (l.kind === "sound" ? l.word : `(${l.word})`)).join(" ")}`}
    >
      {labels.map((l) => {
        const on = current >= l.tick && current < l.end;
        const quiet = l.kind !== "sound";
        return (
          <span
            key={l.tick}
            style={{
              position: "absolute",
              left: l.tick * tickW,
              width: Math.max(1, (l.end - l.tick) * tickW),
              top: 0,
              textAlign: l.end - l.tick > 4 ? "left" : "center",
              paddingLeft: l.end - l.tick > 4 ? Math.min(2 * tickW, 4 * tickW * 0.5 - size * 0.3) : 0,
              fontSize: size,
              fontWeight: 900,
              lineHeight: `${height}px`,
              color: on ? "#E8761B" : quiet ? "#A89884" : INK,
              transform: on ? "scale(1.25)" : undefined,
              transition: "transform .08s",
              whiteSpace: "nowrap",
            }}
          >
            {quiet ? `(${l.word})` : l.word}
          </span>
        );
      })}
    </div>
  );
}

// The shop: striped wallpaper, awning, shelves of bread and cakes, and the
// counter from `counterTop` (px from the top) down. `back` = characters
// standing behind the counter.
export function Shop({ back, children, compact, counterTop }: { back: ReactNode; children: ReactNode; compact: boolean; counterTop: number }) {
  const awning = compact ? 14 : 24;
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "#FCE9D2",
        overflow: "hidden",
        color: INK,
        touchAction: "manipulation",
        userSelect: "none",
        WebkitUserSelect: "none",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "repeating-linear-gradient(90deg, #FDEFDC 0 30px, #FAE3C8 30px 60px)",
        }}
      />
      <svg
        viewBox="0 0 400 30"
        preserveAspectRatio="none"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: "100%",
          height: awning,
        }}
        aria-hidden="true"
      >
        {Array.from({ length: 20 }, (_, i) => (
          <path key={i} d={`M${i * 20} 0 H${i * 20 + 20} V20 Q${i * 20 + 10} 32 ${i * 20} 20 Z`} fill={i % 2 ? "#FFFFFF" : "#F47C8A"} />
        ))}
      </svg>
      {!compact &&
        [0, 1].map((r) => (
          <div
            key={r}
            aria-hidden="true"
            style={{
              position: "absolute",
              top: Math.max(90, counterTop * 0.28) + r * 64,
              [r ? "left" : "right"]: 20,
              width: 150,
              height: 40,
              borderBottom: "8px solid #C98A55",
              opacity: 0.7,
            }}
          >
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                style={{
                  position: "absolute",
                  bottom: 0,
                  left: 8 + i * 46,
                  width: 38,
                  height: 20 + ((i + r) % 2) * 6,
                  borderRadius: "20px 20px 6px 6px",
                  background: ["#E0A15E", "#F7B7C8", "#D88B4A"][(i + r) % 3],
                }}
              />
            ))}
          </div>
        ))}
      {back}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: counterTop,
          bottom: 0,
          background: "linear-gradient(#E9B27A 0 14px, #C98A55 14px 100%)",
          boxShadow: "0 -6px 0 #F6D2A6",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: "30px 0 0 0",
            background: "repeating-linear-gradient(90deg, transparent 0 130px, rgba(0,0,0,0.06) 130px 134px)",
          }}
        />
      </div>
      {children}
    </div>
  );
}

export function Bubble({
  children,
  tail = "down",
  style,
  className,
}: {
  children: ReactNode;
  tail?: "left" | "right" | "down" | "none";
  style?: CSSProperties;
  className?: string;
}) {
  const bg = (style?.background as string) ?? "#FFFFFF";
  return (
    <div
      className={className}
      style={{
        position: "relative",
        background: "#FFFFFF",
        borderRadius: 18,
        padding: "8px 14px",
        boxShadow: "0 4px 0 rgba(58,42,30,0.15)",
        fontWeight: 900,
        ...style,
      }}
    >
      {tail !== "none" && (
        <div
          style={{
            position: "absolute",
            width: 18,
            height: 18,
            background: bg,
            transform: "rotate(45deg)",
            ...(tail === "left"
              ? { left: -7, top: "50%", marginTop: -9 }
              : tail === "right"
                ? { right: -7, top: "50%", marginTop: -9 }
                : { left: "50%", bottom: -7, marginLeft: -9 }),
          }}
        />
      )}
      <div style={{ position: "relative" }}>{children}</div>
    </div>
  );
}

export function Stars({ n, of = 3, size = 20 }: { n: number; of?: number; size?: number }) {
  return (
    <span style={{ display: "inline-flex", gap: 2 }} aria-label={`${n} of ${of} stars`}>
      {Array.from({ length: of }, (_, i) => (
        <svg key={i} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
          <path
            d="M12 2l3 6.6 7.2.8-5.4 4.9 1.5 7.1L12 17.8 5.7 21.4l1.5-7.1L1.8 9.4 9 8.6z"
            fill={i < n ? "#FFC23D" : "#E7DCCB"}
            stroke={i < n ? "#E09A12" : "#D3C6B2"}
            strokeWidth={1.4}
          />
        </svg>
      ))}
    </span>
  );
}

// A little cake for titles and the island.
export function CakeIcon({ size = 40 }: { size?: number }) {
  return (
    <svg viewBox="0 0 64 56" width={size} height={(size * 56) / 64} aria-hidden="true">
      <rect x={6} y={22} width={52} height={30} rx={8} fill="#F7B7C8" stroke={INK} strokeWidth={3} />
      <path
        d="M6 30 Q12 38 18 30 Q24 38 32 30 Q40 38 46 30 Q52 38 58 30 V28 Q58 22 52 22 H12 Q6 22 6 28 Z"
        fill="#FFF3F6"
        stroke={INK}
        strokeWidth={3}
        strokeLinejoin="round"
      />
      <ellipse cx={30} cy={40} rx={6} ry={4.4} transform="rotate(-22 30 40)" fill={INK} />
      <rect x={34.5} y={18} width={3} height={22} fill={INK} />
      <circle cx={46} cy={12} r={5} fill="#E5484D" stroke={INK} strokeWidth={3} />
    </svg>
  );
}
