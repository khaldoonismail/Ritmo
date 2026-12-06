"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ExitButton, LeaveConfirm, PauseButton, useGameExit } from "@/components/GameExit";
import { LevelChip, levelOptions } from "@/components/LevelChip";
import { RotateDeviceOverlay, usePhonePortrait, useShortLandscape } from "@/components/RotateDevice";
import SvgPuppet from "@/components/characters/SvgPuppet";
import { useRunnerChoice } from "@/components/characters/RunnerChoice";
import { solidShadow } from "@/lib/theme";
import { LEVELS, byId, named, type Level, type NameStyle, type SymbolItem } from "@/lib/magicLibrary/symbols";
import { GRID_GAP, fitGrid, gridShape } from "@/lib/magicLibrary/layout";
import SymbolArt from "./SymbolArt";
import { CardBackArt, LIB, LibraryBackdrop, Owl, Sparkle, type OwlMood } from "./LibraryArt";

// Stage 1 MOCKUP of Magic Library's game screens, frozen at an interesting
// moment so the look, the symbols and the wording can be reviewed before
// the real game is built. Nothing is scored or saved.
//   ?screen=pairs | quick | reverse | hear | wrong | class
//   &level=easy|medium|hard  &names=uk|us

export type MockScreen = "pairs" | "quick" | "reverse" | "hear" | "wrong" | "class";

const FONT = "var(--font-nunito), sans-serif";

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

// ───────────────────────── cards ─────────────────────────

type CardState = "normal" | "picked" | "matched" | "wrong" | "right";

const cardBorder: Record<CardState, string> = {
  normal: LIB.parchmentEdge,
  picked: "#7A5BD0",
  matched: LIB.gold,
  wrong: LIB.oops,
  right: LIB.good,
};

function CardShell({ w, h, state = "normal", children, style, badge }: { w: number; h: number; state?: CardState; children: ReactNode; style?: CSSProperties; badge?: ReactNode }) {
  const bg = state === "wrong" ? LIB.oopsBg : state === "right" ? LIB.goodBg : LIB.parchment;
  return (
    <div
      className={state === "wrong" ? "ml-shake" : undefined}
      style={{
        position: "relative",
        width: w,
        height: h,
        borderRadius: Math.min(16, w * 0.1),
        background: bg,
        border: `${w > 120 ? 4 : 3}px solid ${cardBorder[state]}`,
        boxShadow: state === "matched" ? `0 0 0 3px rgba(232,196,104,0.35), ${solidShadow(4, LIB.goldDark)}` : solidShadow(4, LIB.parchmentShadow),
        boxSizing: "border-box",
        overflow: "visible",
        ...style,
      }}
    >
      {children}
      {state === "matched" && <Sparkle size={Math.max(14, w * 0.14)} style={{ position: "absolute", top: -8, right: -8 }} />}
      {badge}
    </div>
  );
}

function SymbolFace({ item, pad = 0.12 }: { item: SymbolItem; pad?: number }) {
  return (
    <div style={{ position: "absolute", inset: `${pad * 100}%` }}>
      <SymbolArt id={item.id} title={item.name} />
    </div>
  );
}

function MeaningFace({ text, name: nameProp, w, h, big = false }: { text: string; name?: string; w: number; h: number; big?: boolean }) {
  const name = h >= 96 ? nameProp : undefined; // small cards: the meaning only
  const fs = fitText(text, w - 16, (h - 14) * (name ? 0.72 : 1), big ? 44 : 22);
  return (
    <div style={{ position: "absolute", inset: 6, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", gap: 2, fontFamily: FONT, color: LIB.ink }}>
      {name && <div style={{ fontWeight: 900, fontSize: Math.max(12, fs * 0.72), color: LIB.plumText, lineHeight: 1.1 }}>{name}</div>}
      <div style={{ fontWeight: 800, fontSize: fs, lineHeight: 1.15 }}>{text}</div>
    </div>
  );
}

// The biggest font size (12…max px) at which `text` fits a box, by an
// estimate of Nunito 800 widths (about 0.56 em a letter).
export function fitText(text: string, boxW: number, boxH: number, max: number): number {
  const words = text.split(" ");
  for (let fs = max; fs > 12; fs -= 0.5) {
    const perLine = boxW / (fs * 0.56);
    let lines = 1;
    let used = 0;
    for (const wd of words) {
      const len = wd.length + (used > 0 ? 1 : 0);
      if (used + len > perLine && used > 0) {
        lines++;
        used = wd.length;
      } else used += len;
    }
    if (lines * fs * 1.18 <= boxH) return fs;
  }
  return 12;
}

function CardBack({ w, h }: { w: number; h: number }) {
  const s = Math.min(w, h) * 0.42;
  return (
    <div style={{ position: "relative", width: w, height: h, borderRadius: Math.min(14, w * 0.1), overflow: "hidden", boxShadow: solidShadow(4, LIB.leatherDark) }}>
      <CardBackArt />
      <svg viewBox="0 0 40 40" width={s} height={s} style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-40%, -50%)" }} aria-hidden="true">
        <circle cx={20} cy={20} r={17} fill="none" stroke={LIB.gold} strokeWidth={1.6} opacity={0.8} />
        <circle cx={18} cy={20} r={10} fill={LIB.gold} /><circle cx={22.5} cy={17} r={9} fill={LIB.leather} />
        <path d="M27 15 l1.2 3 3 1.2 -3 1.2 -1.2 3 -1.2 -3 -3 -1.2 3 -1.2Z" fill={LIB.gold} />
      </svg>
    </div>
  );
}

// ───────────────────────── chrome ─────────────────────────

function Bubble({ children, compact, tail = "left", style }: { children: ReactNode; compact: boolean; tail?: "left" | "top"; style?: CSSProperties }) {
  return (
    <div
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

function Pill({ children, compact, style }: { children: ReactNode; compact: boolean; style?: CSSProperties }) {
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

function BookIcon({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 32 28" width={size} height={size * 0.875} aria-hidden="true">
      <path d="M16 6 C11 2 5 2 1 4 V25 C5 23 11 23 16 27Z" fill={LIB.parchment} />
      <path d="M16 6 C21 2 27 2 31 4 V25 C27 23 21 23 16 27Z" fill="#F3E3BC" />
      <path d="M16 6 V27" stroke={LIB.goldDark} strokeWidth={1.5} />
      <path d="M23 9 l1 2.4 2.4 1 -2.4 1 -1 2.4 -1 -2.4 -2.4 -1 2.4 -1Z" fill={LIB.goldDark} />
    </svg>
  );
}

const MODE_NAME: Record<MockScreen, string> = {
  pairs: "Memory Pairs",
  quick: "Quick Match",
  reverse: "Quick Match",
  hear: "Hear It",
  wrong: "Quick Match",
  class: "Quick Match",
};

// ───────────────────────── the mockup ─────────────────────────

export default function MagicLibraryMockup({ screen, level: levelProp, names }: { screen: MockScreen; level?: Level; names: NameStyle }) {
  const shortScreen = useShortLandscape();
  const phonePortrait = usePhonePortrait();
  const { runner } = useRunnerChoice();
  const exit = useGameExit({ inRun: () => true });
  const klass = screen === "class";
  const compact = shortScreen && !klass;
  const defaultLevel: Level = screen === "pairs" ? "easy" : screen === "hear" ? "easy" : screen === "class" ? "medium" : "medium";
  const [level, setLevel] = useState<Level>(levelProp ?? defaultLevel);
  useEffect(() => setLevel(levelProp ?? defaultLevel), [levelProp, defaultLevel]);
  const N = (t: string) => named(t, names);

  const progress: Record<MockScreen, ReactNode> = {
    pairs: (
      <>
        <Sparkle size={compact ? 14 : 18} /> Pairs {level === "easy" ? "2 / 6" : level === "medium" ? "3 / 8" : "4 / 10"} · Moves {level === "easy" ? 7 : 11}
      </>
    ),
    quick: <>✓ 4 · Question 5 / 10</>,
    reverse: <>✓ 6 · Question 7 / 10</>,
    hear: <>✓ 2 · Listen 3 / 8</>,
    wrong: <>✓ 4 · Question 6 / 10</>,
    class: <>Question 3 / 10</>,
  };

  const ui = klass ? 1.6 : 1;
  return (
    <main style={{ position: "relative", height: "100dvh", width: "100%", overflow: "hidden", background: LIB.wallTop, fontFamily: FONT, color: LIB.cream }}>
      <LibraryBackdrop dim={klass ? 0.25 : 0.35} />
      <div style={{ position: "relative", height: "100%", display: "flex", flexDirection: "column" }}>
        {/* top bar */}
        <div style={{ display: "flex", alignItems: "center", gap: compact ? 6 : 10 * ui, padding: compact ? "6px 10px" : `${12 * ui}px ${16 * ui}px` }}>
          <Pill compact={compact} style={klass ? { fontSize: 30, minHeight: 64, padding: "0 22px" } : undefined}>
            <BookIcon size={compact ? 20 : 26 * ui} />
            {compact ? MODE_NAME[screen] : `Magic Library · ${MODE_NAME[screen]}`}
          </Pill>
          {klass ? (
            <Pill compact={false} style={{ fontSize: 26, minHeight: 64, padding: "0 20px", background: "rgba(232,196,104,0.25)" }}>
              📽️ Class mode · {LEVELS[level].label}
            </Pill>
          ) : (
            <LevelChip options={levelOptions(LEVELS)} value={level} onChange={(l) => setLevel(l)} inRound={() => false} compact={compact} dark />
          )}
          <div style={{ flex: 1 }} />
          <Pill compact={compact} style={klass ? { fontSize: 30, minHeight: 64, padding: "0 22px" } : undefined}>
            {progress[screen]}
          </Pill>
          <PauseButton onClick={() => {}} compact={compact} style={klass ? { width: 72, height: 72 } : undefined} />
          <ExitButton onClick={exit.ask} compact={compact} style={klass ? { width: 72, height: 72 } : undefined} />
        </div>

        <div style={{ flex: 1, minHeight: 0, display: "flex", padding: compact ? "0 10px 8px" : `0 ${16 * ui}px ${16 * ui}px`, gap: compact ? 8 : 16 * ui }}>
          {screen === "pairs" && <PairsScreen level={level} compact={compact} N={N} runner={runner} />}
          {(screen === "quick" || screen === "wrong" || screen === "class") && <QuickScreen compact={compact} N={N} wrong={screen === "wrong"} klass={klass} runner={runner} />}
          {screen === "reverse" && <ReverseScreen compact={compact} N={N} runner={runner} />}
          {screen === "hear" && <HearScreen compact={compact} runner={runner} />}
        </div>

        {klass && (
          <div style={{ display: "flex", justifyContent: "center", gap: 28, padding: "0 0 22px", fontWeight: 900, fontSize: 24, color: LIB.cream, opacity: 0.9 }}>
            {[
              ["1–4", "choose"],
              ["Space", "show the answer"],
              ["→", "next"],
              ["H", "hear it again"],
              ["L", "level"],
              ["Esc", "pause"],
            ].map(([k, t]) => (
              <span key={k} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <kbd style={{ fontFamily: FONT, fontWeight: 900, background: LIB.cream, color: LIB.ink, borderRadius: 8, padding: "2px 12px", boxShadow: solidShadow(3, LIB.parchmentShadow) }}>{k}</kbd>
                {t}
              </span>
            ))}
          </div>
        )}
      </div>
      {exit.asking && <LeaveConfirm onStay={exit.stay} onLeave={exit.leave} />}
      {phonePortrait && <RotateDeviceOverlay />}
    </main>
  );
}

type Runner = ReturnType<typeof useRunnerChoice>["runner"];

// The owl (and the child's character) at the side, with what the owl says.
function SidePanel({ compact, mood, say, runner, width, runnerState = "idle" }: { compact: boolean; mood: OwlMood; say?: ReactNode; runner: Runner; width: number; runnerState?: "idle" | "happy" | "sad" }) {
  return (
    <div style={{ width, flex: "0 0 auto", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", gap: compact ? 4 : 10, minHeight: 0 }}>
      {say && (
        <Bubble compact={compact} tail="top" style={{ alignSelf: "stretch", marginBottom: 6, order: 2 }}>
          {say}
        </Bubble>
      )}
      <Owl mood={mood} style={{ width: compact ? Math.min(width, 84) : Math.min(width * 0.8, 150), order: 1 }} />
      {!compact && <SvgPuppet choice={runner} state={runnerState} style={{ width: width, height: 210, order: 3 }} />}
    </div>
  );
}

// ── Memory Pairs, mid-game ──
const PAIR_SETS: Record<Level, string[]> = {
  easy: ["treble-clef", "semibreve-rest", "sharp", "mf", "cresc-hairpin", "time-3-4"],
  medium: ["staccato", "tie", "fermata", "allegro", "dc-al-fine", "sfz", "dotted-minim", "slur"],
  hard: ["alto-clef", "time-6-8", "acciaccatura", "trill", "dolce", "8va", "double-sharp", "subito", "ped", "triplet"],
};
// A fixed shuffle: [item index, side] — "s" symbol, "m" meaning.
const LAYOUTS: Record<Level, [number, "s" | "m"][]> = {
  easy: [[0, "s"], [3, "m"], [1, "s"], [2, "m"], [4, "m"], [0, "m"], [5, "s"], [1, "m"], [3, "s"], [2, "s"], [5, "m"], [4, "s"]],
  medium: [[0, "s"], [5, "m"], [1, "s"], [3, "m"], [6, "m"], [0, "m"], [7, "s"], [2, "s"], [4, "s"], [1, "m"], [3, "s"], [7, "m"], [2, "m"], [5, "s"], [6, "s"], [4, "m"]],
  hard: [[0, "s"], [5, "m"], [1, "s"], [3, "m"], [6, "m"], [0, "m"], [7, "s"], [2, "s"], [9, "m"], [4, "s"], [1, "m"], [3, "s"], [8, "s"], [2, "m"], [5, "s"], [6, "s"], [4, "m"], [9, "s"], [7, "m"], [8, "m"]],
};
// Mid-game: pairs 0 and 2 matched; item 1's symbol and item 3's meaning just turned over.
const MATCHED = new Set([0, 2]);

function PairsScreen({ level, compact, N, runner }: { level: Level; compact: boolean; N: (t: string) => string; runner: Runner }) {
  const [ref, size] = useSize<HTMLDivElement>();
  const items = PAIR_SETS[level].map(byId);
  const layout = LAYOUTS[level];
  const [portrait, setPortrait] = useState(false);
  useEffect(() => setPortrait(window.innerHeight > window.innerWidth), [size.w, size.h]);
  const shape = gridShape(LEVELS[level].grid, portrait);
  const gap = compact ? GRID_GAP.compact : GRID_GAP.normal;
  const fit = fitGrid(size.w, size.h, shape.cols, shape.rows, gap);
  const extraMatched = level === "hard" ? new Set([0, 2, 4, 6]) : level === "medium" ? new Set([0, 2, 4]) : MATCHED;
  return (
    <>
      <SidePanel
        compact={compact}
        width={compact ? 92 : 190}
        mood="think"
        runner={runner}
        say={compact ? undefined : <>Find the meaning that matches each symbol!</>}
      />
      <div ref={ref} style={{ flex: 1, minWidth: 0, minHeight: 0, display: "grid", placeItems: "center" }}>
        {size.w > 0 && (
          <div style={{ display: "grid", gridTemplateColumns: `repeat(${shape.cols}, ${fit.w}px)`, gridAutoRows: `${fit.h}px`, gap: fit.gap }}>
            {layout.map(([i, side], k) => {
              const it = items[i];
              const matched = extraMatched.has(i);
              const up = matched || (i === 1 && side === "s") || (i === 3 && side === "m");
              if (!up) return <CardBack key={k} w={fit.w} h={fit.h} />;
              return (
                <CardShell key={k} w={fit.w} h={fit.h} state={matched ? "matched" : "picked"}>
                  {side === "s" ? <SymbolFace item={it} pad={fit.h < 100 ? 0.06 : 0.1} /> : <MeaningFace w={fit.w} h={fit.h} text={N(it.meaning)} name={matched && !it.word ? N(it.name) : undefined} />}
                </CardShell>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}

// ── Quick Match: symbol → meaning (and the wrong-answer explanation, and Class mode) ──
function QuickScreen({ compact, N, wrong, klass, runner }: { compact: boolean; N: (t: string) => string; wrong: boolean; klass: boolean; runner: Runner }) {
  const [ref, size] = useSize<HTMLDivElement>();
  const q = byId("tie");
  const answers = [byId("slur"), q, byId("staccato"), byId("fermata")];
  const picked = wrong ? "slur" : null;
  const qSize = Math.max(120, Math.min(size.h * (wrong ? 0.5 : 0.72), size.w * 0.36));
  const ansW = Math.max(150, (size.w - qSize - (compact ? 24 : 48)) / 2 - 8);
  const ansH = Math.max(64, Math.min(klass ? 250 : 110, (size.h * (wrong ? 0.5 : 0.8) - 16) / 2));
  return (
    <>
      {!klass && (
        <SidePanel
          compact={compact}
          width={compact ? 92 : 190}
          mood={wrong ? "oops" : "idle"}
          runner={runner}
          runnerState={wrong ? "sad" : "idle"}
          say={compact ? undefined : wrong ? <>Not quite! Here is the right pair.</> : <>What does this symbol mean?</>}
        />
      )}
      {klass && <Owl mood="idle" style={{ width: 230, alignSelf: "flex-end" }} />}
      <div ref={ref} style={{ flex: 1, minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column", justifyContent: "center", gap: compact ? 8 : 18 }}>
        {size.w > 0 && (
          <>
            {(compact || klass) && (
              <div style={{ textAlign: "center", fontWeight: 900, fontSize: klass ? 44 : 16 }}>What does this symbol mean?</div>
            )}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: compact ? 16 : 36, flex: wrong ? "0 0 auto" : 1 }}>
              <CardShell w={qSize} h={qSize * (wrong ? 0.7 : 0.8)} style={{ background: "#FFFBEE" }}>
                <SymbolFace item={q} pad={0.1} />
              </CardShell>
              <div style={{ display: "grid", gridTemplateColumns: `repeat(2, ${ansW}px)`, gap: compact ? 8 : 14 }}>
                {answers.map((a, i) => {
                  const state: CardState = wrong ? (a.id === picked ? "wrong" : a.id === q.id ? "right" : "normal") : "normal";
                  return (
                    <CardShell
                      key={a.id}
                      w={ansW}
                      h={ansH}
                      state={state}
                      style={wrong && state === "normal" ? { background: "#D9CDB4", opacity: 0.85 } : undefined}
                      badge={
                        klass ? (
                          <span style={{ position: "absolute", top: -14, left: -14, width: 48, height: 48, borderRadius: "50%", background: LIB.leather, color: LIB.gold, display: "grid", placeItems: "center", fontWeight: 900, fontSize: 28, border: `3px solid ${LIB.gold}` }}>{i + 1}</span>
                        ) : undefined
                      }
                    >
                      <MeaningFace w={ansW} h={ansH} text={N(a.meaning)} big={klass} />
                    </CardShell>
                  );
                })}
              </div>
            </div>
            {wrong && <Explanation item={q} compact={compact} N={N} />}
          </>
        )}
      </div>
    </>
  );
}

// After a wrong answer: the right pair, joined, with a one-line explanation.
function Explanation({ item, compact, N }: { item: SymbolItem; compact: boolean; N: (t: string) => string }) {
  const h = compact ? 92 : 150;
  return (
    <div
      style={{
        flex: "0 0 auto",
        display: "flex",
        alignItems: "center",
        gap: compact ? 10 : 18,
        background: "rgba(255,246,224,0.1)",
        border: "2px dashed rgba(232,196,104,0.6)",
        borderRadius: 20,
        padding: compact ? 8 : 16,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: compact ? 6 : 10 }}>
        <CardShell w={h * 1.15} h={h} state="right">
          <SymbolFace item={item} pad={0.08} />
        </CardShell>
        <svg viewBox="0 0 40 24" width={compact ? 26 : 44} aria-hidden="true">
          <path d="M2 12 C12 2 28 22 38 12" fill="none" stroke={LIB.gold} strokeWidth={4} strokeLinecap="round" />
        </svg>
        <CardShell w={h * 1.5} h={h} state="right">
          <MeaningFace w={h * 1.5} h={h} text={N(item.meaning)} name={N(item.name)} />
        </CardShell>
      </div>
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: compact ? 4 : 10 }}>
        <div style={{ fontWeight: 900, fontSize: compact ? 15 : 21, lineHeight: 1.3, color: LIB.cream }}>{N(item.explain)}</div>
        <div style={{ fontWeight: 700, fontSize: compact ? 12 : 15, opacity: 0.8 }}>📖 This one will come back soon, so you can practise it.</div>
      </div>
      <button
        type="button"
        style={{ alignSelf: "center", fontFamily: FONT, fontWeight: 900, fontSize: compact ? 16 : 20, minHeight: compact ? 48 : 56, padding: compact ? "0 16px" : "0 26px", borderRadius: 14, border: "none", background: LIB.gold, color: LIB.ink, boxShadow: solidShadow(4, LIB.goldDark), cursor: "pointer" }}
      >
        Next ➜
      </button>
    </div>
  );
}

// ── Quick Match the other way: meaning → symbol ──
function ReverseScreen({ compact, N, runner }: { compact: boolean; N: (t: string) => string; runner: Runner }) {
  const [ref, size] = useSize<HTMLDivElement>();
  const q = byId("dim-hairpin");
  const answers = [byId("accent"), byId("cresc-hairpin"), q, byId("p")];
  const promptW = Math.max(150, Math.min(size.w * 0.34, 340));
  const ans = Math.max(80, Math.min((size.h - 14) / 2, (size.w - promptW - 60) / 2 / 1.2));
  return (
    <>
      <SidePanel compact={compact} width={compact ? 92 : 190} mood="idle" runner={runner} say={compact ? undefined : <>Which symbol means this?</>} />
      <div ref={ref} style={{ flex: 1, minWidth: 0, minHeight: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: compact ? 16 : 36 }}>
        {size.w > 0 && (
          <>
            <CardShell w={promptW} h={promptW * 0.62} style={{ background: "#FFFBEE" }}>
              <MeaningFace w={promptW} h={promptW * 0.62} text={N(q.meaning)} big />
            </CardShell>
            <div style={{ display: "grid", gridTemplateColumns: `repeat(2, ${ans * 1.2}px)`, gap: compact ? 8 : 14 }}>
              {answers.map((a) => (
                <CardShell key={a.id} w={ans * 1.2} h={ans}>
                  <SymbolFace item={a} />
                </CardShell>
              ))}
            </div>
          </>
        )}
      </div>
    </>
  );
}

// ── Hear It ──
function HearScreen({ compact, runner }: { compact: boolean; runner: Runner }) {
  const [ref, size] = useSize<HTMLDivElement>();
  const choices = [byId("p"), byId("f")];
  const btn = Math.max(96, Math.min(size.h * 0.55, 220));
  const card = Math.max(96, Math.min(size.h * 0.62, (size.w - btn - 80) / 2 - 10, 260));
  return (
    <>
      <SidePanel compact={compact} width={compact ? 92 : 190} mood="think" runner={runner} say={compact ? undefined : <>Listen to the marimba. Was it soft or loud?</>} />
      <div ref={ref} style={{ flex: 1, minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: compact ? 10 : 22 }}>
        {size.w > 0 && (
          <>
            {compact && <div style={{ fontWeight: 900, fontSize: 16 }}>Listen. Was it soft or loud?</div>}
            <div style={{ display: "flex", alignItems: "center", gap: compact ? 18 : 40 }}>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
                <button
                  type="button"
                  aria-label="Play the music"
                  style={{ width: btn, height: btn, borderRadius: "50%", border: `5px solid ${LIB.gold}`, background: `radial-gradient(circle at 40% 35%, #8C5BD6, #4B2B86)`, boxShadow: `0 0 0 10px rgba(255,217,138,0.18), ${solidShadow(5, "#2C1858")}`, display: "grid", placeItems: "center", cursor: "pointer" }}
                >
                  <svg viewBox="0 0 64 64" width={btn * 0.5} aria-hidden="true">
                    <path d="M14 24 H24 L38 12 V52 L24 40 H14Z" fill={LIB.cream} />
                    <path d="M45 22 C50 28 50 36 45 42" fill="none" stroke={LIB.gold} strokeWidth={4} strokeLinecap="round" />
                    <path d="M51 16 C60 26 60 38 51 48" fill="none" stroke={LIB.gold} strokeWidth={4} strokeLinecap="round" />
                  </svg>
                </button>
                <div style={{ fontWeight: 900, fontSize: compact ? 14 : 18 }}>🔁 Hear it again</div>
              </div>
              {choices.map((c) => (
                <CardShell key={c.id} w={card} h={card}>
                  <SymbolFace item={c} pad={0.16} />
                </CardShell>
              ))}
            </div>
            {!compact && <div style={{ fontWeight: 800, fontSize: 15, opacity: 0.75 }}>A short tune played on a real marimba. Tap the symbol that matches what you heard.</div>}
          </>
        )}
      </div>
    </>
  );
}
