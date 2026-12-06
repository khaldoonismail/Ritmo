"use client";

import { type CSSProperties, type ReactNode } from "react";
import { solidShadow } from "@/lib/theme";
import type { SymbolItem } from "@/lib/magicLibrary/symbols";
import SymbolArt from "./SymbolArt";
import { fitTextSize } from "@/lib/magicLibrary/layout";
import { CardBackArt, CardEmblem, LIB, Sparkle } from "./LibraryArt";

// Magic Library's shared pieces: the parchment cards (symbol face, meaning
// face, book-cover back), the owl's speech bubble and the top-bar pills.

export const FONT = "var(--font-nunito), sans-serif";

export type CardState = "normal" | "picked" | "matched" | "wrong" | "right" | "faded";

const cardBorder: Record<CardState, string> = {
  normal: LIB.parchmentEdge,
  picked: "#7A5BD0",
  matched: LIB.gold,
  wrong: LIB.oops,
  right: LIB.good,
  faded: LIB.parchmentEdge,
};

// A card, tappable when `onClick` is given (then a real <button>).
export function CardShell({
  w,
  h,
  state = "normal",
  children,
  style,
  badge,
  onClick,
  label,
  disabled,
  pop,
}: {
  w: number;
  h: number;
  state?: CardState;
  children: ReactNode;
  style?: CSSProperties;
  badge?: ReactNode;
  onClick?: () => void;
  label?: string;
  disabled?: boolean;
  pop?: boolean;
}) {
  const bg = state === "wrong" ? LIB.oopsBg : state === "right" ? LIB.goodBg : state === "faded" ? "#D9CDB4" : LIB.parchment;
  const css: CSSProperties = {
    position: "relative",
    width: w,
    height: h,
    padding: 0,
    margin: 0,
    font: "inherit",
    color: LIB.ink,
    textAlign: "center",
    borderRadius: Math.min(16, w * 0.1),
    background: bg,
    border: `${w > 120 ? 4 : 3}px solid ${cardBorder[state]}`,
    boxShadow: state === "matched" ? `0 0 0 3px rgba(232,196,104,0.35), ${solidShadow(4, LIB.goldDark)}` : solidShadow(4, LIB.parchmentShadow),
    boxSizing: "border-box",
    overflow: "visible",
    opacity: state === "faded" ? 0.8 : 1,
    cursor: onClick && !disabled ? "pointer" : "default",
    touchAction: "manipulation",
    WebkitTapHighlightColor: "transparent",
    ...style,
  };
  const cls = [state === "wrong" ? "ml-shake" : "", pop ? "ml-pop" : ""].join(" ").trim() || undefined;
  const inner = (
    <>
      {children}
      {state === "matched" && <Sparkle size={Math.max(14, w * 0.14)} style={{ position: "absolute", top: -8, right: -8 }} />}
      {state === "right" && <Sparkle size={Math.max(14, w * 0.12)} color={LIB.gold} style={{ position: "absolute", top: -8, right: -8 }} />}
      {badge}
    </>
  );
  if (onClick)
    return (
      <button type="button" className={cls} style={css} onClick={onClick} aria-label={label} disabled={disabled}>
        {inner}
      </button>
    );
  return (
    <div className={cls} style={css} aria-label={label} role={label ? "img" : undefined}>
      {inner}
    </div>
  );
}

export function SymbolFace({ item, pad = 0.12 }: { item: SymbolItem; pad?: number }) {
  return (
    <span style={{ position: "absolute", inset: `${pad * 100}%`, display: "block" }}>
      <SymbolArt id={item.id} title={item.name} />
    </span>
  );
}

export function fitText(text: string, boxW: number, boxH: number, max: number): number {
  return fitTextSize(text, boxW, boxH, max).fs;
}

export function MeaningFace({ text, name: nameProp, w, h, big = false }: { text: string; name?: string; w: number; h: number; big?: boolean }) {
  const name = h >= 96 ? nameProp : undefined; // small cards: the meaning only
  const fs = fitText(text, w - 18, (h - 16) * (name ? 0.7 : 1), big ? 46 : 24);
  return (
    <span style={{ position: "absolute", inset: 6, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", gap: 2, fontFamily: FONT, color: LIB.ink }}>
      {name && <span style={{ fontWeight: 900, fontSize: Math.max(12, fs * 0.72), color: LIB.plumText, lineHeight: 1.1 }}>{name}</span>}
      <span style={{ fontWeight: 800, fontSize: fs, lineHeight: 1.15 }}>{text}</span>
    </span>
  );
}

export function CardBack({ w, h, onClick, label, disabled }: { w: number; h: number; onClick?: () => void; label?: string; disabled?: boolean }) {
  const s = Math.min(w, h) * 0.46;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      disabled={disabled}
      style={{ position: "relative", width: w, height: h, padding: 0, border: "none", borderRadius: Math.min(14, w * 0.1), overflow: "hidden", boxShadow: solidShadow(4, LIB.leatherDark), cursor: disabled ? "default" : "pointer", touchAction: "manipulation", WebkitTapHighlightColor: "transparent", background: LIB.leather }}
    >
      <CardBackArt />
      <CardEmblem size={s} />
    </button>
  );
}

export function Bubble({ children, compact, tail = "left", style }: { children: ReactNode; compact: boolean; tail?: "left" | "top"; style?: CSSProperties }) {
  return (
    <div
      role="status"
      style={{
        position: "relative",
        background: LIB.cream,
        color: LIB.ink,
        borderRadius: 16,
        padding: compact ? "6px 10px" : "10px 14px",
        fontFamily: FONT,
        fontWeight: 800,
        fontSize: compact ? 13 : 16,
        lineHeight: 1.3,
        boxShadow: solidShadow(3, LIB.parchmentShadow),
        ...style,
      }}
    >
      {children}
      <span
        aria-hidden="true"
        style={
          tail === "left"
            ? { position: "absolute", left: -9, top: 18, borderTop: "8px solid transparent", borderBottom: "8px solid transparent", borderRight: `10px solid ${LIB.cream}` }
            : { position: "absolute", top: -9, left: 28, borderLeft: "8px solid transparent", borderRight: "8px solid transparent", borderBottom: `10px solid ${LIB.cream}` }
        }
      />
    </div>
  );
}

export function Pill({ children, compact, style }: { children: ReactNode; compact: boolean; style?: CSSProperties }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
        minHeight: compact ? 36 : 44,
        padding: compact ? "0 10px" : "0 14px",
        borderRadius: 999,
        background: "rgba(255,246,224,0.14)",
        border: "2px solid rgba(232,196,104,0.55)",
        color: LIB.cream,
        fontFamily: FONT,
        fontWeight: 900,
        fontSize: compact ? 14 : 17,
        whiteSpace: "nowrap",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function BookIcon({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 32 28" width={size} height={size * 0.875} aria-hidden="true">
      <path d="M16 6 C11 2 5 2 1 4 V25 C5 23 11 23 16 27Z" fill={LIB.parchment} />
      <path d="M16 6 C21 2 27 2 31 4 V25 C27 23 21 23 16 27Z" fill="#F3E3BC" />
      <path d="M16 6 V27" stroke={LIB.goldDark} strokeWidth={1.5} />
      <path d="M23 9 l1 2.4 2.4 1 -2.4 1 -1 2.4 -1 -2.4 -2.4 -1 2.4 -1Z" fill={LIB.goldDark} />
    </svg>
  );
}

export function GoldButton({ children, onClick, compact, style, big }: { children: ReactNode; onClick: () => void; compact?: boolean; style?: CSSProperties; big?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        fontFamily: FONT,
        fontWeight: 900,
        fontSize: big ? 30 : compact ? 16 : 20,
        minHeight: big ? 76 : compact ? 48 : 56,
        padding: big ? "0 36px" : compact ? "0 16px" : "0 26px",
        borderRadius: 14,
        border: "none",
        background: LIB.gold,
        color: LIB.ink,
        boxShadow: solidShadow(4, LIB.goldDark),
        cursor: "pointer",
        touchAction: "manipulation",
        ...style,
      }}
    >
      {children}
    </button>
  );
}

// The number badge on an answer in Class mode (the teacher's keys 1–4).
export function KeyBadge({ n }: { n: number }) {
  return (
    <span style={{ position: "absolute", top: -14, left: -14, width: 48, height: 48, borderRadius: "50%", background: LIB.leather, color: LIB.gold, display: "grid", placeItems: "center", fontWeight: 900, fontSize: 28, border: `3px solid ${LIB.gold}`, fontFamily: FONT }}>
      {n}
    </span>
  );
}
