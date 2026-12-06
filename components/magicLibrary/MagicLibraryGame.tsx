"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ExitButton, LeaveConfirm, PauseButton, useGameExit } from "@/components/GameExit";
import { LevelChip, levelOptions } from "@/components/LevelChip";
import { RotateDeviceOverlay, usePhonePortrait, useShortLandscape } from "@/components/RotateDevice";
import SvgPuppet from "@/components/characters/SvgPuppet";
import type { CharacterChoice } from "@/components/characters/choice";
import { getAudioContext, playFeedback, unlockNoteAudio } from "@/lib/playNote";
import { preloadSampleSets } from "@/lib/instrumentSamples";
import { solidShadow } from "@/lib/theme";
import { LEVELS, byId, named, type Level } from "@/lib/magicLibrary/symbols";
import { EXPLAIN_H, GRID_GAP, SIDE_W, STRIP_H, explainFloats, fitGrid, gridShape, quickFit, shortClass } from "@/lib/magicLibrary/layout";
import { loadMemory, recordAnswer, saveMemory, weightOf, type Memory } from "@/lib/magicLibrary/srs";
import {
  BEST_KEY,
  MODES,
  QUICK_ROUND,
  SPEED_CHOICES,
  SPEED_SECONDS,
  choiceCount,
  comeBack,
  makeQuestion,
  memoryAccuracy,
  memoryDeck,
  memoryStars,
  pickDir,
  quickRound,
  speedPoints,
  starsFor,
  type MemoryCard,
  type Question,
  type Settings,
} from "@/lib/magicLibrary/game";
import { HEAR_ROUND, HEAR_SETS, exampleSeconds, hearQuestion, hearSpecsFor, type HearQuestion } from "@/lib/magicLibrary/hearIt";
import { HearBus } from "./sound";
import { LIB, LibraryBackdrop, Owl, Sparkle, type OwlMood } from "./LibraryArt";
import { BookIcon, Bubble, CardBack, CardShell, FONT, GoldButton, KeyBadge, MeaningFace, Pill, SymbolFace, type CardState } from "./ui";

// Magic Library (Symbol Match): the game screen. Four modes:
//   Memory Pairs  turn cards two at a time, match symbol ↔ meaning
//   Quick Match   one symbol, pick its meaning (or the reverse)
//   Hear It       hear a short example on a real instrument, pick the sign
//   Speed Shelf   as many as you can in 60 s, for points
// A wrong answer shakes the card, then shows the right pair with a one-line
// explanation; missed symbols come back (lib/magicLibrary/srs.ts). Class
// mode (projector): big cards, nothing scored, teacher keys.

export interface Result {
  mode: Settings["mode"];
  right: number;
  total: number;
  pct: number;
  stars: 0 | 1 | 2 | 3;
  points?: number;
  missed: string[];
}

type Say = { text: ReactNode; mood: OwlMood };

interface ModeProps {
  s: Settings;
  compact: boolean;
  klass: boolean;
  portrait: boolean;
  paused: boolean;
  rnd: () => number;
  mem: Memory;
  record: (id: string, right: boolean) => void;
  N: (t: string) => string;
  onDone: (r: Result) => void;
  setProgress: (n: ReactNode) => void;
  say: (s: Say) => void;
  setRunner: (st: "idle" | "happy" | "sad") => void;
}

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

function usePortrait(): boolean {
  const [p, setP] = useState(false);
  useEffect(() => {
    const u = () => setP(window.innerHeight > window.innerWidth);
    u();
    window.addEventListener("resize", u);
    return () => window.removeEventListener("resize", u);
  }, []);
  return p;
}

// Keys for Class mode (and a keyboard on a computer).
function useKeys(handler: (e: KeyboardEvent) => void, on = true) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!on) return;
    const k = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      ref.current(e);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [on]);
}

export default function MagicLibraryGame({
  settings,
  character,
  onSettings,
  onLevel,
  onAgain,
  seed,
}: {
  settings: Settings;
  character: CharacterChoice;
  onSettings: () => void;
  onLevel: (l: Level) => void;
  onAgain: () => void;
  seed?: () => number;
}) {
  const shortScreen = useShortLandscape();
  const phonePortrait = usePhonePortrait();
  const portrait = usePortrait();
  const klass = settings.place === "class";
  const compact = shortScreen && !klass;
  const [paused, setPaused] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [progress, setProgress] = useState<ReactNode>(null);
  const [say, setSay] = useState<Say>({ text: null, mood: "idle" });
  const [runnerState, setRunner] = useState<"idle" | "happy" | "sad">("idle");
  const [mem, setMem] = useState<Memory | null>(null);
  const memRef = useRef<Memory>({});
  const rnd = useMemo(() => seed ?? Math.random, [seed]);
  const N = useCallback((t: string) => named(t, settings.names), [settings.names]);

  useEffect(() => {
    const m = loadMemory();
    memRef.current = m;
    setMem(m);
    preloadSampleSets(HEAR_SETS);
  }, []);

  // Class mode is for everyone: nothing is scored or remembered.
  const record = useCallback(
    (id: string, right: boolean) => {
      if (klass) return;
      memRef.current = recordAnswer(memRef.current, id, right);
      saveMemory(memRef.current);
    },
    [klass],
  );

  const pause = useCallback(() => setPaused(true), []);
  const resume = useCallback(() => setPaused(false), []);
  const exit = useGameExit({ pause, resume, inRun: () => !result });

  // Another tab or the screen locks: pause (Hear It stops its sound).
  useEffect(() => {
    const v = () => {
      if (document.hidden && !result) setPaused(true);
    };
    document.addEventListener("visibilitychange", v);
    return () => document.removeEventListener("visibilitychange", v);
  }, [result]);

  useKeys((e) => {
    if (exit.askingRef.current) return;
    if (e.key === "Escape" || e.key === "p" || e.key === "P") {
      if (!result) setPaused((p) => !p);
    } else if ((e.key === "l" || e.key === "L") && klass) {
      const order: Level[] = ["easy", "medium", "hard"];
      onLevel(order[(order.indexOf(settings.level) + 1) % 3]);
    }
  });

  const done = useCallback(
    (r: Result) => {
      setResult(r);
      if (!klass) {
        try {
          const all = JSON.parse(window.localStorage.getItem(BEST_KEY) ?? "{}") as Record<string, number>;
          const key = `${r.mode}-${settings.level}`;
          const score = r.mode === "speed" ? r.points ?? 0 : r.stars;
          if (!(all[key] >= score)) all[key] = score;
          window.localStorage.setItem(BEST_KEY, JSON.stringify(all));
        } catch {
          // private mode
        }
      }
    },
    [klass, settings.level],
  );

  const ui = klass ? 1.6 : 1;
  const props: ModeProps = {
    s: settings,
    compact,
    klass,
    portrait,
    paused: paused || exit.asking,
    rnd,
    mem: mem ?? {},
    record,
    N,
    onDone: done,
    setProgress,
    say: setSay,
    setRunner,
  };

  const sideW = klass ? SIDE_W.class : compact ? SIDE_W.compact : portrait ? SIDE_W.portrait : SIDE_W.normal;
  return (
    <main style={{ position: "relative", height: "100dvh", width: "100%", overflow: "hidden", background: LIB.wallTop, fontFamily: FONT, color: LIB.cream, userSelect: "none" }}>
      <LibraryBackdrop dim={klass ? 0.25 : 0.35} />
      <div style={{ position: "relative", height: "100%", display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", alignItems: "center", gap: compact ? 6 : 10 * ui, padding: compact ? "6px 10px" : `${12 * ui}px ${16 * ui}px`, flexWrap: "nowrap" }}>
          <Pill compact={compact} style={klass ? { fontSize: 30, minHeight: 64, padding: "0 22px" } : undefined}>
            <BookIcon size={compact ? 20 : 26 * ui} />
            {compact || portrait ? MODES[settings.mode].label : `Magic Library · ${MODES[settings.mode].label}`}
          </Pill>
          {klass ? (
            <Pill compact={false} style={{ fontSize: 26, minHeight: 64, padding: "0 20px", background: "rgba(232,196,104,0.25)" }}>
              📽️ Class · {LEVELS[settings.level].label}
            </Pill>
          ) : (
            <LevelChip options={levelOptions(LEVELS)} value={settings.level} onChange={onLevel} inRound={() => !result} pause={pause} resume={resume} compact={compact} dark />
          )}
          <div style={{ flex: 1 }} />
          {progress && !result && (
            <Pill compact={compact} style={klass ? { fontSize: 30, minHeight: 64, padding: "0 22px" } : undefined}>
              {progress}
            </Pill>
          )}
          <PauseButton onClick={() => setPaused((p) => !p)} compact={compact} paused={paused} style={klass ? { width: 72, height: 72 } : undefined} />
          <ExitButton onClick={exit.ask} compact={compact} style={klass ? { width: 72, height: 72 } : undefined} />
        </div>

        <div style={{ flex: 1, minHeight: 0, display: "flex", padding: compact ? "0 10px 8px" : `0 ${16 * ui}px ${16 * ui}px`, gap: compact ? 8 : 16 * ui }}>
          <SidePanel compact={compact} klass={klass} width={sideW} mood={result ? "happy" : say.mood} say={result ? null : say.text} runner={character} runnerState={result ? "happy" : runnerState} />
          <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: "flex" }}>
            {!mem ? null : result ? (
              <Results r={result} s={settings} compact={compact} klass={klass} N={N} onAgain={onAgain} onSettings={onSettings} onLevel={onLevel} />
            ) : settings.mode === "pairs" ? (
              <PairsMode {...props} />
            ) : settings.mode === "hear" ? (
              <HearMode {...props} />
            ) : (
              <QuickMode {...props} speed={settings.mode === "speed"} />
            )}
          </div>
        </div>
        {klass && !result && <TeacherKeys mode={settings.mode} />}
      </div>
      {paused && !exit.asking && <PauseCard compact={compact} onResume={resume} onSettings={onSettings} />}
      {exit.asking && <LeaveConfirm onStay={exit.stay} onLeave={exit.leave} />}
      {phonePortrait && <RotateDeviceOverlay />}
    </main>
  );
}

function SidePanel({ compact, klass, width, mood, say, runner, runnerState }: { compact: boolean; klass: boolean; width: number; mood: OwlMood; say: ReactNode; runner: CharacterChoice; runnerState: "idle" | "happy" | "sad" }) {
  return (
    <div style={{ width, flex: "0 0 auto", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", gap: compact ? 4 : 10, minHeight: 0 }}>
      {say && !compact && (
        <Bubble compact={compact} tail="top" style={{ alignSelf: "stretch", marginBottom: 6, order: 2, fontSize: klass ? 24 : 16 }}>
          {say}
        </Bubble>
      )}
      <Owl mood={mood} style={{ width: compact ? Math.min(width, 84) : Math.min(width * 0.8, klass ? 200 : 150), order: 1 }} />
      {!compact && !klass && <SvgPuppet choice={runner} state={runnerState} reaction={undefined} style={{ width, height: 200, order: 3 }} />}
    </div>
  );
}

function PauseCard({ compact, onResume, onSettings }: { compact: boolean; onResume: () => void; onSettings: () => void }) {
  return (
    <div role="dialog" aria-label="Paused" style={{ position: "absolute", inset: 0, zIndex: 40, background: "rgba(20,12,34,0.72)", display: "grid", placeItems: "center" }}>
      <div style={{ background: LIB.parchment, color: LIB.ink, borderRadius: 20, padding: compact ? 16 : 28, display: "flex", flexDirection: "column", gap: 12, alignItems: "stretch", minWidth: 260, boxShadow: solidShadow(6, LIB.parchmentShadow) }}>
        <div style={{ fontWeight: 900, fontSize: compact ? 22 : 28, textAlign: "center" }}>Paused</div>
        <GoldButton onClick={onResume} compact={compact}>
          ▶ Keep playing
        </GoldButton>
        <button type="button" onClick={onSettings} style={{ fontFamily: FONT, fontWeight: 800, fontSize: 17, minHeight: 48, borderRadius: 14, border: `2px solid ${LIB.parchmentEdge}`, background: "#fff", color: LIB.ink, cursor: "pointer" }}>
          Change mode or level
        </button>
      </div>
    </div>
  );
}

function TeacherKeys({ mode }: { mode: Settings["mode"] }) {
  const keys: [string, string][] =
    mode === "pairs"
      ? [["Tap", "turn a card"], ["N", "new cards"], ["L", "level"], ["Esc", "pause"]]
      : [["1–4", "choose"], ["Space", "show the answer"], ["→", "next"], ...(mode === "hear" ? ([["H", "hear it again"]] as [string, string][]) : []), ["L", "level"], ["Esc", "pause"]];
  return (
    <div style={{ display: "flex", justifyContent: "center", gap: 28, padding: "0 0 20px", fontWeight: 900, fontSize: 24, color: LIB.cream, opacity: 0.9 }}>
      {keys.map(([k, t]) => (
        <span key={k} style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <kbd style={{ fontFamily: FONT, fontWeight: 900, background: LIB.cream, color: LIB.ink, borderRadius: 8, padding: "2px 12px", boxShadow: solidShadow(3, LIB.parchmentShadow) }}>{k}</kbd>
          {t}
        </span>
      ))}
    </div>
  );
}

// ── the right pair, after a wrong answer ──
function Explanation({ id, compact, klass, N, onNext, nextLabel = "Next ➜", strip = false, short = false }: { id: string; compact: boolean; klass?: boolean; N: (t: string) => string; onNext?: () => void; nextLabel?: string; strip?: boolean; short?: boolean }) {
  const item = byId(id);
  const h = klass ? (short ? 120 : 200) : compact || strip ? 84 : 140;
  return (
    <div
      role="status"
      style={{
        flex: "0 0 auto",
        display: "flex",
        alignItems: "center",
        gap: compact ? 10 : 18,
        background: "rgba(255,246,224,0.1)",
        border: "2px dashed rgba(232,196,104,0.6)",
        borderRadius: 20,
        padding: compact ? 8 : 14,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: compact ? 6 : 10, flex: "0 0 auto" }}>
        <CardShell w={h * 1.15} h={h} state="right" label={N(item.name)}>
          <SymbolFace item={item} pad={0.08} />
        </CardShell>
        <svg viewBox="0 0 40 24" width={compact ? 26 : 44} aria-hidden="true">
          <path d="M2 12 C12 2 28 22 38 12" fill="none" stroke={LIB.gold} strokeWidth={4} strokeLinecap="round" />
        </svg>
        <CardShell w={h * 1.5} h={h} state="right">
          <MeaningFace w={h * 1.5} h={h} text={N(item.meaning)} name={item.word ? undefined : N(item.name)} big={klass} />
        </CardShell>
      </div>
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: compact ? 4 : 8 }}>
        <div style={{ fontWeight: 900, fontSize: klass ? (short ? 26 : 32) : compact ? 15 : 20, lineHeight: 1.3, color: LIB.cream }}>{N(item.explain)}</div>
        {!klass && !strip && <div style={{ fontWeight: 700, fontSize: compact ? 12 : 15, opacity: 0.85 }}>📖 This one will come back soon, so you can practise it.</div>}
      </div>
      {onNext && (
        <GoldButton onClick={onNext} compact={compact} big={klass}>
          {nextLabel}
        </GoldButton>
      )}
    </div>
  );
}

// ───────────────────────── Memory Pairs ─────────────────────────

function PairsMode({ s, compact, klass, portrait, paused, rnd, mem, N, onDone, setProgress, say, setRunner }: ModeProps) {
  const [ref, size] = useSize<HTMLDivElement>();
  const [deckKey, setDeckKey] = useState(0);
  const deck = useMemo(() => memoryDeck(s.level, mem, rnd), [s.level, mem, rnd, deckKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const [up, setUp] = useState<number[]>([]);
  const [matched, setMatched] = useState<Set<string>>(new Set());
  const [turns, setTurns] = useState(0);
  const [shaking, setShaking] = useState<number[]>([]);
  const [explain, setExplain] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef<number | null>(null);
  const pairs = deck.length / 2;

  useEffect(() => {
    setUp([]);
    setMatched(new Set());
    setTurns(0);
    setExplain(null);
    setBusy(false);
  }, [deck]);
  useEffect(() => () => void (timer.current && window.clearTimeout(timer.current)), []);

  useEffect(() => {
    setProgress(
      <>
        <Sparkle size={compact ? 14 : 18} /> Pairs {matched.size} / {pairs}
        {!klass && <> · Turns {turns}</>}
      </>,
    );
  }, [matched.size, pairs, turns, compact, klass, setProgress]);
  useEffect(() => {
    if (!explain) say({ text: "Find the meaning that matches each symbol!", mood: "think" });
  }, [explain, say]);

  useKeys((e) => {
    if (klass && (e.key === "n" || e.key === "N")) setDeckKey((k) => k + 1);
  }, klass);

  const tap = (c: MemoryCard) => {
    if (paused || busy || matched.has(c.id) || up.includes(c.key)) return;
    unlockNoteAudio();
    if (up.length === 0) {
      if (explainFloats(compact, klass, size.h)) setExplain(null);
      setUp([c.key]);
      return;
    }
    const a = deck.find((d) => d.key === up[0])!;
    const now = [a.key, c.key];
    setUp(now);
    setTurns((t) => t + 1);
    if (a.id === c.id) {
      playFeedback("correct");
      setRunner("happy");
      setExplain(null);
      say({ text: <>Yes! {N(byId(c.id).name)}.</>, mood: "happy" });
      const m = new Set(matched).add(c.id);
      setMatched(m);
      setUp([]);
      if (m.size === pairs) {
        timer.current = window.setTimeout(() => {
          const pct = memoryAccuracy(pairs, turns + 1);
          onDone({ mode: "pairs", right: pairs, total: turns + 1, pct, stars: memoryStars(pct), missed: [] });
        }, 900);
      }
      return;
    }
    // Not a pair: shake, then turn back, and explain the symbol's real meaning.
    playFeedback("wrong");
    setRunner("sad");
    setBusy(true);
    setShaking(now);
    const sym = a.side === "symbol" ? a : c.side === "symbol" ? c : a;
    setExplain(sym.id);
    say({ text: <>Not a pair. Here is what that one means.</>, mood: "oops" });
    timer.current = window.setTimeout(() => {
      setShaking([]);
      setUp([]);
      setBusy(false);
      setRunner("idle");
    }, 1300);
  };

  const shape = gridShape(LEVELS[s.level].grid, portrait);
  const gap = compact ? GRID_GAP.compact : GRID_GAP.normal;
  // On a phone the explanation floats over the cards (tap it, or the next
  // card, to close it), so the cards keep their full size.
  const floats = explainFloats(compact, klass, size.h);
  const stripH = explain && !floats ? (klass ? STRIP_H.class : STRIP_H.normal) : 0;
  const fit = fitGrid(size.w, Math.max(0, size.h - stripH), shape.cols, shape.rows, gap);
  return (
    <div style={{ position: "relative", flex: 1, minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column", gap: compact ? 6 : 12 }}>
      <div ref={ref} style={{ flex: 1, minHeight: 0, display: "grid", placeItems: "center" }}>
        {size.w > 0 && (
          <div style={{ display: "grid", gridTemplateColumns: `repeat(${shape.cols}, ${fit.w}px)`, gridAutoRows: `${fit.h}px`, gap: fit.gap }}>
            {deck.map((c) => {
              const it = byId(c.id);
              const isMatched = matched.has(c.id);
              const isUp = isMatched || up.includes(c.key);
              if (!isUp) return <CardBack key={`${deckKey}-${c.key}`} w={fit.w} h={fit.h} onClick={() => tap(c)} label="A face-down card" disabled={paused} />;
              const state: CardState = shaking.includes(c.key) ? "wrong" : isMatched ? "matched" : "picked";
              return (
                <CardShell key={`${deckKey}-${c.key}`} w={fit.w} h={fit.h} state={state} pop label={c.side === "symbol" ? N(it.name) : N(it.meaning)}>
                  {c.side === "symbol" ? (
                    <SymbolFace item={it} pad={fit.h < 100 ? 0.06 : 0.1} />
                  ) : (
                    <MeaningFace w={fit.w} h={fit.h} text={N(it.meaning)} name={isMatched && !it.word ? N(it.name) : undefined} big={klass} />
                  )}
                </CardShell>
              );
            })}
          </div>
        )}
      </div>
      {explain && !floats && <Explanation id={explain} compact={compact} klass={klass} N={N} strip />}
      {explain && floats && !busy && (
        <div onClick={() => setExplain(null)} style={{ position: "absolute", left: 0, right: 0, bottom: 0, background: "rgba(43,31,63,0.94)", borderRadius: 20 }}>
          <Explanation id={explain} compact={compact} klass={klass} N={N} strip onNext={() => setExplain(null)} nextLabel="OK" />
        </div>
      )}
    </div>
  );
}

// ───────────────────────── Quick Match and Speed Shelf ─────────────────────────

function QuickMode({ s, compact, klass, portrait, paused, rnd, mem, record, N, onDone, setProgress, say, setRunner, speed = false }: ModeProps & { speed?: boolean }) {
  const [ref, size] = useSize<HTMLDivElement>();
  const [order, setOrder] = useState<string[]>(() => (speed ? [] : quickRound(s.level, mem, rnd)));
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [reveal, setReveal] = useState(false);
  const [right, setRight] = useState(0);
  const [answered, setAnswered] = useState(0);
  const [missed, setMissed] = useState<string[]>([]);
  const [points, setPoints] = useState(0);
  const [streak, setStreak] = useState(0);
  const [left, setLeft] = useState(SPEED_SECONDS);
  const timer = useRef<number | null>(null);
  const lastId = useRef<string | null>(null);

  // Speed Shelf makes its questions as it goes (weighted, never the same twice in a row).
  const nextSpeedId = useCallback(() => {
    const ids = quickRound(s.level, mem, rnd, 6).filter((x) => x !== lastId.current);
    return ids[0];
  }, [s.level, mem, rnd]);
  const id = speed ? order[i] ?? null : order[i];
  useEffect(() => {
    if (speed && order.length <= i) setOrder((o) => [...o, nextSpeedId()]);
  }, [speed, order.length, i, nextSpeedId]);

  const q: Question | null = useMemo(
    () => (id ? makeQuestion(id, s.level, pickDir(s.direction, i, rnd), speed ? SPEED_CHOICES : choiceCount(s.level), rnd) : null),
    [id, i], // eslint-disable-line react-hooks/exhaustive-deps
  );
  useEffect(() => {
    if (id) lastId.current = id;
  }, [id]);

  const wrongShown = picked !== null && q !== null && picked !== q.id;
  const finished = useRef(false);

  // the 60 s clock (stops while paused and while a wrong answer is explained)
  useEffect(() => {
    if (!speed || paused || wrongShown || finished.current) return;
    const t0 = performance.now();
    const start = left;
    const iv = window.setInterval(() => {
      const l = Math.max(0, start - (performance.now() - t0) / 1000);
      setLeft(l);
      if (l <= 0) {
        window.clearInterval(iv);
        finished.current = true;
        onDone({ mode: "speed", right, total: answered, pct: answered ? Math.round((100 * right) / answered) : 0, stars: 0, points, missed });
      }
    }, 100);
    return () => window.clearInterval(iv);
  }, [speed, paused, wrongShown, right, answered, points, missed]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => void (timer.current && window.clearTimeout(timer.current)), []);

  useEffect(() => {
    if (speed) setProgress(<>⏱️ {Math.ceil(left)} s · ⭐ {points}</>);
    else setProgress(klass ? <>Question {Math.min(i + 1, QUICK_ROUND)} / {QUICK_ROUND}</> : <>✓ {right} · Question {Math.min(i + 1, QUICK_ROUND)} / {QUICK_ROUND}</>);
  }, [speed, left, points, i, right, klass, setProgress]);

  useEffect(() => {
    if (!q || picked) return;
    say({ text: q.dir === "s2m" ? "What does this symbol mean?" : "Which symbol means this?", mood: "idle" });
  }, [q, picked, say]);

  const next = useCallback(() => {
    if (timer.current) window.clearTimeout(timer.current);
    setPicked(null);
    setReveal(false);
    setRunner("idle");
    if (!speed && i + 1 >= QUICK_ROUND) {
      finished.current = true;
      const total = answered;
      const pct = total ? Math.round((100 * right) / total) : 0;
      onDone({ mode: "quick", right, total, pct, stars: klass ? 0 : starsFor(pct), missed });
      return;
    }
    setI((x) => x + 1);
  }, [speed, i, answered, right, missed, klass, onDone, setRunner]);

  const answer = (choice: string) => {
    if (!q || picked || paused || finished.current) return;
    unlockNoteAudio();
    setPicked(choice);
    const ok = choice === q.id;
    setAnswered((a) => a + 1);
    record(q.id, ok);
    if (ok) {
      playFeedback("correct");
      setRunner("happy");
      setRight((r) => r + 1);
      say({ text: <>Yes! {N(byId(q.id).name)}.</>, mood: "happy" });
      if (speed) {
        const st = streak + 1;
        setStreak(st);
        setPoints((p) => p + speedPoints(st));
      }
      if (!klass) timer.current = window.setTimeout(next, speed ? 450 : 900);
    } else {
      playFeedback("wrong");
      setRunner("sad");
      setStreak(0);
      setMissed((m) => (m.includes(q.id) ? m : [...m, q.id]));
      if (!speed) setOrder((o) => comeBack(o, i, q.id));
      say({ text: <>Not quite! Here is the right pair.</>, mood: "oops" });
      if (speed) timer.current = window.setTimeout(next, 2200);
    }
  };

  useKeys((e) => {
    if (!q || paused) return;
    const n = Number(e.key);
    if (n >= 1 && n <= q.choices.length) answer(q.choices[n - 1]);
    else if (e.key === " " && klass) {
      e.preventDefault();
      setReveal(true);
    } else if ((e.key === "ArrowRight" || e.key === "Enter") && (picked || reveal)) next();
  });

  if (!q) return <div ref={ref} style={{ flex: 1 }} />;
  const item = byId(q.id);
  const showRight = picked !== null || reveal;
  const stateOf = (c: string): CardState => {
    if (!showRight) return "normal";
    if (c === q.id) return "right";
    if (c === picked) return "wrong";
    return wrongShown || reveal ? "faded" : "normal";
  };

  const symbolAnswers = q.dir === "m2s";
  const nCols = 2;
  const L = quickFit(size.w, size.h, { compact, klass, portrait, explain: wrongShown, symbolAnswers, choices: q.choices.length });
  const { col, gap, ansW, ansH } = L;
  const qSize = L.qW;
  const qH = L.qH;
  return (
    <div ref={ref} style={{ flex: 1, minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column", justifyContent: "center", gap: compact ? 6 : 16 }}>
      {size.w > 0 && (
        <>
          {L.header > 0 && <div style={{ height: L.header, flex: "0 0 auto", display: "grid", placeItems: "center", textAlign: "center", fontWeight: 900, fontSize: klass ? 40 : 16, lineHeight: 1.1, whiteSpace: "nowrap" }}>{q.dir === "s2m" ? "What does this symbol mean?" : "Which symbol means this?"}</div>}
          <div style={{ display: "flex", flexDirection: col ? "column" : "row", alignItems: "center", justifyContent: "center", gap: L.rowGap }}>
            <CardShell key={`q${i}`} w={qSize} h={qH} pop style={{ background: "#FFFBEE" }} label={q.dir === "s2m" ? "The symbol" : N(item.meaning)}>
              {q.dir === "s2m" ? <SymbolFace item={item} pad={0.1} /> : <MeaningFace w={qSize} h={qH} text={N(item.meaning)} big />}
            </CardShell>
            <div style={{ display: "grid", gridTemplateColumns: `repeat(${nCols}, ${ansW}px)`, gap }}>
              {q.choices.map((c, k) => {
                const it = byId(c);
                const st = stateOf(c);
                return (
                  <CardShell
                    key={`${i}-${c}`}
                    w={ansW}
                    h={ansH}
                    state={st}
                    onClick={() => answer(c)}
                    disabled={!!picked}
                    label={symbolAnswers ? N(it.name) : N(it.meaning)}
                    badge={klass ? <KeyBadge n={k + 1} /> : undefined}
                  >
                    {symbolAnswers ? <SymbolFace item={it} pad={0.1} /> : <MeaningFace w={ansW} h={ansH} text={N(it.meaning)} big={klass} />}
                  </CardShell>
                );
              })}
            </div>
          </div>
          {wrongShown && <Explanation id={q.id} compact={compact} klass={klass} short={shortClass(klass, size.h)} N={N} onNext={speed ? undefined : next} />}
          {klass && reveal && !picked && (
            <div style={{ display: "flex", justifyContent: "center" }}>
              <GoldButton onClick={next} big>
                Next ➜
              </GoldButton>
            </div>
          )}
          {klass && picked === q.id && (
            <div style={{ display: "flex", justifyContent: "center" }}>
              <GoldButton onClick={next} big>
                Next ➜
              </GoldButton>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ───────────────────────── Hear It ─────────────────────────

function hearOrder(level: Level, mem: Memory, rnd: () => number): string[] {
  const ids = hearSpecsFor(level).map((x) => x.id);
  const out: string[] = [];
  while (out.length < HEAR_ROUND) {
    const pool = ids.filter((x) => x !== out[out.length - 1]);
    const total = pool.reduce((a, x) => a + weightOf(mem, x), 0);
    let r = rnd() * total;
    let pick = pool[pool.length - 1];
    for (const x of pool) {
      r -= weightOf(mem, x);
      if (r <= 0) {
        pick = x;
        break;
      }
    }
    out.push(pick);
  }
  return out;
}

function HearMode({ s, compact, klass, portrait, paused, rnd, mem, record, N, onDone, setProgress, say, setRunner }: ModeProps) {
  const [ref, size] = useSize<HTMLDivElement>();
  const [order] = useState(() => hearOrder(s.level, mem, rnd));
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [reveal, setReveal] = useState(false);
  const [right, setRight] = useState(0);
  const [answered, setAnswered] = useState(0);
  const [missed, setMissed] = useState<string[]>([]);
  const [playing, setPlaying] = useState(false);
  const bus = useRef<HearBus | null>(null);
  const endTimer = useRef<number | null>(null);
  const q: HearQuestion = useMemo(() => hearQuestion(order[i], s.level, rnd), [i]); // eslint-disable-line react-hooks/exhaustive-deps

  const stop = useCallback(() => {
    bus.current?.cancel();
    bus.current = null;
    if (endTimer.current) window.clearTimeout(endTimer.current);
    setPlaying(false);
  }, []);

  const play = useCallback(() => {
    stop();
    unlockNoteAudio();
    const c = getAudioContext();
    if (!c) return;
    if (c.state !== "running") c.resume().catch(() => {});
    const b = new HearBus(c);
    bus.current = b;
    b.play(q.example);
    setPlaying(true);
    endTimer.current = window.setTimeout(() => setPlaying(false), (exampleSeconds(q.example) + 0.2) * 1000);
  }, [q, stop]);

  // each new question plays by itself (the Start tap unlocked the sound)
  useEffect(() => {
    if (paused) return;
    const t = window.setTimeout(play, 600);
    return () => window.clearTimeout(t);
  }, [i]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (paused) stop();
  }, [paused, stop]);
  useEffect(() => stop, [stop]);

  useEffect(() => {
    setProgress(klass ? <>Listen {Math.min(i + 1, HEAR_ROUND)} / {HEAR_ROUND}</> : <>✓ {right} · Listen {Math.min(i + 1, HEAR_ROUND)} / {HEAR_ROUND}</>);
  }, [i, right, klass, setProgress]);
  useEffect(() => {
    if (!picked) say({ text: <>Listen to the {q.example.set === "marimba" ? "marimba" : "recorder"}. {q.prompt}</>, mood: "think" });
  }, [q, picked, say]);

  const next = () => {
    stop();
    setPicked(null);
    setReveal(false);
    setRunner("idle");
    if (i + 1 >= HEAR_ROUND) {
      const pct = answered ? Math.round((100 * right) / answered) : 0;
      onDone({ mode: "hear", right, total: answered, pct, stars: klass ? 0 : starsFor(pct), missed });
      return;
    }
    setI((x) => x + 1);
  };

  const answer = (c: string) => {
    if (picked || paused) return;
    setPicked(c);
    const ok = c === q.answer;
    setAnswered((a) => a + 1);
    record(q.answer, ok);
    if (ok) {
      playFeedback("correct");
      setRunner("happy");
      setRight((r) => r + 1);
      say({ text: <>Yes! That was {N(byId(q.answer).name)}.</>, mood: "happy" });
    } else {
      playFeedback("wrong");
      setRunner("sad");
      setMissed((m) => (m.includes(q.answer) ? m : [...m, q.answer]));
      say({ text: <>Not quite! Listen again and look at the right one.</>, mood: "oops" });
    }
  };

  useKeys((e) => {
    if (paused) return;
    const n = Number(e.key);
    if (n >= 1 && n <= q.choices.length) answer(q.choices[n - 1]);
    else if (e.key === "h" || e.key === "H") play();
    else if (e.key === " " && klass) {
      e.preventDefault();
      setReveal(true);
    } else if ((e.key === "ArrowRight" || e.key === "Enter") && (picked || reveal)) next();
  });

  const wrong = picked !== null && picked !== q.answer;
  const showRight = picked !== null || reveal;
  const explainH = wrong ? (klass ? (shortClass(klass, size.h) ? EXPLAIN_H.classShort : EXPLAIN_H.class) : compact ? 104 : 170) : 0;
  const availH = size.h - explainH - (compact ? 30 : 0) - (picked && !wrong ? 70 : 0);
  const btn = Math.max(88, Math.min(availH * (portrait ? 0.3 : 0.55), klass ? 300 : 220));
  const nC = q.choices.length;
  const card = portrait
    ? Math.max(96, Math.min((size.w - 20 * (nC - 1)) / nC, availH - btn - 40, 260))
    : Math.max(88, Math.min(availH * 0.7, (size.w - btn - 40 - 20 * nC) / nC, klass ? 340 : 260));
  return (
    <div ref={ref} style={{ flex: 1, minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: compact ? 8 : 18 }}>
      {size.w > 0 && (
        <>
          {(compact || klass) && <div style={{ fontWeight: 900, fontSize: klass ? 40 : 16 }}>{q.prompt}</div>}
          <div style={{ display: "flex", flexDirection: portrait ? "column" : "row", alignItems: "center", gap: compact ? 16 : 36 }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
              <button
                type="button"
                onClick={play}
                aria-label="Play the music again"
                className={playing ? "ml-glow" : undefined}
                style={{ width: btn, height: btn, borderRadius: "50%", border: `5px solid ${LIB.gold}`, background: "radial-gradient(circle at 40% 35%, #8C5BD6, #4B2B86)", boxShadow: `0 0 0 ${playing ? 16 : 10}px rgba(255,217,138,${playing ? 0.32 : 0.18}), ${solidShadow(5, "#2C1858")}`, display: "grid", placeItems: "center", cursor: "pointer", transition: "box-shadow .2s", touchAction: "manipulation" }}
              >
                <svg viewBox="0 0 64 64" width={btn * 0.5} aria-hidden="true">
                  <path d="M14 24 H24 L38 12 V52 L24 40 H14Z" fill={LIB.cream} />
                  <path d="M45 22 C50 28 50 36 45 42" fill="none" stroke={LIB.gold} strokeWidth={4} strokeLinecap="round" />
                  <path d="M51 16 C60 26 60 38 51 48" fill="none" stroke={LIB.gold} strokeWidth={4} strokeLinecap="round" />
                </svg>
              </button>
              <div style={{ fontWeight: 900, fontSize: klass ? 26 : compact ? 14 : 18 }}>{playing ? "🎵 Listen…" : "🔁 Hear it again"}</div>
            </div>
            <div style={{ display: "flex", gap: compact ? 12 : 20 }}>
              {q.choices.map((c, k) => {
                const it = byId(c);
                const st: CardState = !showRight ? "normal" : c === q.answer ? "right" : c === picked ? "wrong" : "faded";
                return (
                  <CardShell key={`${i}-${c}`} w={card} h={card} state={st} onClick={() => answer(c)} disabled={!!picked} label={N(it.name)} badge={klass ? <KeyBadge n={k + 1} /> : undefined}>
                    <SymbolFace item={it} pad={0.14} />
                  </CardShell>
                );
              })}
            </div>
          </div>
          {wrong && <Explanation id={q.answer} compact={compact} klass={klass} short={shortClass(klass, size.h)} N={N} onNext={next} />}
          {((picked && !wrong) || (klass && reveal && !picked)) && (
            <GoldButton onClick={next} compact={compact} big={klass}>
              Next ➜
            </GoldButton>
          )}
        </>
      )}
    </div>
  );
}

// ───────────────────────── Results ─────────────────────────

function Results({ r, s, compact, klass, N, onAgain, onSettings, onLevel }: { r: Result; s: Settings; compact: boolean; klass: boolean; N: (t: string) => string; onAgain: () => void; onSettings: () => void; onLevel: (l: Level) => void }) {
  const nextLevel: Level | null = s.level === "easy" ? "medium" : s.level === "medium" ? "hard" : null;
  const big = klass ? 1.5 : 1;
  const line =
    r.mode === "speed"
      ? `${r.right} right in ${SPEED_SECONDS} seconds`
      : r.mode === "pairs"
        ? `${r.right} pairs in ${r.total} turns · ${r.pct}%`
        : `${r.right} of ${r.total} right · ${r.pct}%`;
  return (
    <div style={{ flex: 1, minHeight: 0, display: "grid", placeItems: "center", overflowY: "auto" }}>
      <div style={{ background: LIB.parchment, color: LIB.ink, borderRadius: 22, padding: compact ? 14 : 26 * big, display: "flex", flexDirection: "column", alignItems: "center", gap: compact ? 6 : 12, boxShadow: solidShadow(6, LIB.parchmentShadow), maxWidth: 720 * big, width: "100%" }}>
        <div style={{ fontWeight: 900, fontSize: (compact ? 22 : 30) * big }}>{klass ? "Well done, everyone!" : r.mode === "speed" ? "Time's up!" : "Round complete!"}</div>
        {!klass && r.mode === "speed" && (
          <div style={{ fontWeight: 900, fontSize: compact ? 34 : 52, color: LIB.plumText }}>
            ⭐ {r.points} points
          </div>
        )}
        {!klass && r.mode !== "speed" && (
          <div style={{ display: "flex", gap: 8 }} aria-label={`${r.stars} of 3 stars`}>
            {[1, 2, 3].map((n) => (
              <Sparkle key={n} size={compact ? 36 : 56} color={n <= r.stars ? LIB.gold : "#D8CBAE"} />
            ))}
          </div>
        )}
        <div style={{ fontWeight: 800, fontSize: (compact ? 15 : 19) * big }}>{line}</div>
        {r.missed.length > 0 && (
          <div style={{ width: "100%" }}>
            <div style={{ fontWeight: 900, fontSize: compact ? 14 : 17, marginBottom: 6, textAlign: "center" }}>📖 Practise these (they will come back soon):</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
              {r.missed.slice(0, 6).map((id) => {
                const it = byId(id);
                return (
                  <div key={id} style={{ display: "flex", alignItems: "center", gap: 6, background: "#fff", border: `2px solid ${LIB.parchmentEdge}`, borderRadius: 12, padding: "4px 10px 4px 4px" }}>
                    <div style={{ width: compact ? 48 : 64, height: compact ? 40 : 52 }}>
                      <SymbolFaceInline id={id} />
                    </div>
                    <div style={{ fontWeight: 800, fontSize: compact ? 13 : 15, maxWidth: 190, lineHeight: 1.2 }}>
                      {it.word ? N(it.meaning) : `${N(it.name)}: ${N(it.meaning)}`}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center", marginTop: 4 }}>
          <GoldButton onClick={onAgain} compact={compact} big={klass}>
            ↻ Play again
          </GoldButton>
          {nextLevel && (r.stars >= 2 || r.mode === "speed" || klass) && (
            <GoldButton onClick={() => onLevel(nextLevel)} compact={compact} big={klass} style={{ background: "#B9A5EC", boxShadow: solidShadow(4, "#7A5BD0") }}>
              {LEVELS[nextLevel].label} ➜
            </GoldButton>
          )}
          <button type="button" onClick={onSettings} style={{ fontFamily: FONT, fontWeight: 800, fontSize: (compact ? 15 : 18) * big, minHeight: compact ? 48 : 56, padding: "0 18px", borderRadius: 14, border: `2px solid ${LIB.parchmentEdge}`, background: "#fff", color: LIB.ink, cursor: "pointer" }}>
            Change mode
          </button>
        </div>
      </div>
    </div>
  );
}

function SymbolFaceInline({ id }: { id: string }) {
  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      <SymbolFace item={byId(id)} pad={0.02} />
    </div>
  );
}
