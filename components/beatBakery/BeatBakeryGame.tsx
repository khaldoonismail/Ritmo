"use client";

import { CountInLights } from "@/components/CountInLights";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import SvgPuppet from "@/components/characters/SvgPuppet";
import type { CharacterChoice, CharacterKind } from "@/components/characters/choice";
import type { State } from "@/components/characters/pose";
import { ExitButton, LeaveConfirm, PauseButton, useGameExit } from "@/components/GameExit";
import { LevelChip, levelOptions } from "@/components/LevelChip";
import { RotateDeviceOverlay, usePhonePortrait, useShortLandscape } from "@/components/RotateDevice";
import { getAudioContext, unlockNoteAudio } from "@/lib/playNote";
import {
  LEVELS,
  MODES,
  METERS,
  NAMES,
  TEMPO_LABEL,
  TIME_LIMIT,
  accuracy,
  addPiece,
  amount,
  barTicks,
  bpmFor,
  countIn,
  countInSeconds,
  countLabels,
  fillsGap,
  isFull,
  isRestPiece,
  menuFor,
  meterForRound,
  missingQuestion,
  mulberry32,
  pieceTicks,
  playbackEvents,
  playbackSeconds,
  randomOrder,
  sameRhythm,
  secondsPerTick,
  starsFor,
  ticksLeft,
  tooBigMessage,
  tooSmallMessage,
  usedTicks,
  wrongPieces,
  type BakerySettings,
  type Level,
  type Meter,
  type MissingQuestion,
  type PieceId,
  type PlayEvent,
  type Tempo,
} from "@/lib/beatBakery/music";
import { Bubble, CakePiece, CountRow, Shop, Stars, TRAY_PAD, Tray, type PieceLook } from "./BakeryArt";
import { INK, Notation } from "./Notation";
import { BakeBus, playTap } from "./sound";

// Beat Bakery (Beat Builder), stage 1. Each bar is a baking tray; note
// values are cakes and rests are empty plates, each exactly as wide as its
// length. Tap (or drag) a piece onto the tray; a piece too big for the
// space left bounces back. A full tray goes into the oven: a click
// count-in, then the rhythm plays (woodblock + a held tone), each piece
// glowing as it sounds, with the counting under the tray.
//
// Modes: Free Bake (no score), Customer Order (read the order card),
// Missing Piece (fill the gap), Listen & Bake (Hard: build what you hear).
// Scored by accuracy: rounds right the first time / rounds finished.

const TEMPOS: Tempo[] = ["slow", "normal", "fast"];
const CUSTOMER_NAME: Record<CharacterKind, string> = {
  boy: "Sam",
  girl: "Lily",
  cat: "Cat",
  fox: "Fox",
  note: "Ritmo",
};
const ALL_KINDS: CharacterKind[] = ["fox", "cat", "note", "girl", "boy"];

type Phase = "build" | "baking" | "result" | "summary";
type Outcome = null | "right" | "wrong" | "shown";

interface Round {
  meter: Meter;
  target: PieceId[] | null; // order / listen
  question: MissingQuestion | null; // missing
  customer: CharacterChoice;
}

interface Playing {
  target: "tray" | "card";
  count: number; // count-in click lit, or -1
  ev: number; // event index sounding, or -1
  tick: number; // tick in the bar, or -1
}

interface Props {
  settings: BakerySettings;
  character: CharacterChoice;
  onSettings: () => void;
  // Starts again at another level (the top-bar level chip).
  onLevel?: (level: Level) => void;
}

function useViewport() {
  const [vp, setVp] = useState({ w: 1024, h: 768 });
  useEffect(() => {
    const u = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    u();
    window.addEventListener("resize", u);
    return () => window.removeEventListener("resize", u);
  }, []);
  return vp;
}

export default function BeatBakeryGame({ settings, character, onSettings, onLevel }: Props) {
  const compact = useShortLandscape();
  const phonePortrait = usePhonePortrait();
  const { w, h } = useViewport();
  const mode = settings.mode;
  const scored = MODES[mode].scored;
  const names = NAMES[settings.names];

  const rng = useRef(mulberry32((Date.now() ^ 0x5eed) >>> 0));
  const customers = useMemo(() => ALL_KINDS.filter((k) => k !== character.kind), [character.kind]);
  const makeRound = useCallback(
    (i: number, prev?: Round): Round => {
      const meter = meterForRound(settings.meter, settings.level, rng.current);
      const kind = customers[i % customers.length];
      const customer: CharacterChoice = {
        kind,
        skin: (i * 2 + 1) % 5,
        outfit: (i + 2) % 6,
      };
      if (mode === "missing")
        return {
          meter,
          target: null,
          question: missingQuestion(settings.level, meter, rng.current),
          customer,
        };
      if (mode === "free") return { meter, target: null, question: null, customer };
      return {
        meter,
        target: randomOrder(settings.level, meter, rng.current, prev?.target ?? undefined),
        question: null,
        customer,
      };
    },
    [customers, mode, settings.level, settings.meter]
  );

  const [roundNo, setRoundNo] = useState(0);
  const [round, setRound] = useState<Round>(() => makeRound(0));
  const [tray, setTray] = useState<PieceId[]>([]);
  const [answer, setAnswer] = useState<PieceId | null>(null); // Missing Piece
  const [phase, setPhase] = useState<Phase>("build");
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [failed, setFailed] = useState(false); // this round was missed the first time
  const [results, setResults] = useState<boolean[]>([]);
  const [baked, setBaked] = useState(0); // Free Bake trays
  const [tempo, setTempo] = useState<Tempo>(settings.tempo);
  const [paused, setPaused] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [toast, setToast] = useState<{
    text: string;
    key: number;
    bad: boolean;
  } | null>(null);
  const [bounce, setBounce] = useState<{ id: PieceId; key: number } | null>(null);
  const [landed, setLanded] = useState(0); // key of the newest piece's pop
  const [play, setPlay] = useState<Playing | null>(null);
  const [heard, setHeard] = useState(false); // Listen & Bake: heard at least once
  const [bakerReact, setBakerReact] = useState<{ state: State; key: number } | undefined>();
  const [custReact, setCustReact] = useState<{ state: State; key: number } | undefined>();
  const [drag, setDrag] = useState<{
    id: PieceId;
    x: number;
    y: number;
    over: boolean;
  } | null>(null);

  const meter = round.meter;
  const menu = useMemo(
    () => (mode === "missing" && round.question ? round.question.options : menuFor(settings.level, meter)),
    [mode, round.question, settings.level, meter]
  );
  const shownTray: PieceId[] = useMemo(() => {
    if (mode !== "missing" || !round.question) return tray;
    const q = round.question;
    return answer ? q.bar.map((p, i) => (i === q.gap ? answer : p)) : q.bar;
  }, [mode, round.question, tray, answer]);

  // --- toasts and reactions -----------------------------------------------------------------
  const say = (text: string, bad = false) => setToast({ text, key: Date.now(), bad });
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2200);
    return () => window.clearTimeout(t);
  }, [toast]);
  const react = (who: "baker" | "customer" | "both", state: State) => {
    const r = { state, key: Date.now() };
    if (who !== "customer") setBakerReact(r);
    if (who !== "baker") setCustReact(r);
  };

  // --- playback ---------------------------------------------------------------------------
  const pb = useRef<{ bus: BakeBus | null; raf: number } | null>(null);
  const stopPlayback = useCallback(() => {
    const p = pb.current;
    if (!p) return;
    p.bus?.cancel();
    cancelAnimationFrame(p.raf);
    pb.current = null;
    setPlay(null);
  }, []);
  useEffect(() => stopPlayback, [stopPlayback]);

  const startPlayback = useCallback(
    (pieces: PieceId[], target: "tray" | "card", onDone: () => void) => {
      stopPlayback();
      unlockNoteAudio();
      const c = getAudioContext();
      const bpm = bpmFor(tempo, meter);
      const events: PlayEvent[] = playbackEvents(pieces, meter, bpm);
      const clicks = countIn(meter, bpm);
      const lead = countInSeconds(meter, bpm);
      const total = playbackSeconds(pieces, meter, bpm);
      const spt = secondsPerTick(meter, bpm);
      const beat = 60 / bpm;
      // The sound is scheduled on the audio clock; the pictures follow the
      // page clock from the same moment (the two run at the same speed). So
      // the bake still plays out and ends even when the sound is blocked or
      // its clock is stuck.
      const clock = () => performance.now() / 1000;
      const t0 = clock() + 0.15;
      const bus = c ? new BakeBus(c) : null;
      if (bus) {
        const a0 = c!.currentTime + 0.15;
        for (const k of clicks) bus.click(a0 + k.at, k.accent);
        for (const e of events) if (!e.rest) bus.note(a0 + e.at, e.seconds);
      }
      let last = "";
      const entry = { bus, raf: 0 };
      pb.current = entry;
      const tick = () => {
        if (pb.current !== entry) return;
        const el = clock() - t0;
        if (el > total + 0.35) {
          pb.current = null;
          setPlay(null);
          onDone();
          return;
        }
        const count = el >= 0 && el < lead ? Math.floor(el / beat) : el >= lead ? clicks.length : -1;
        const ev = events.findIndex((e) => el >= e.at && el < e.at + e.seconds);
        const t = el >= lead ? Math.min(usedTicks(pieces) - 1, Math.floor((el - lead) / spt)) : -1;
        const key = `${count}|${ev}|${t}`;
        if (key !== last) {
          last = key;
          setPlay({ target, count, ev, tick: t });
        }
        entry.raf = requestAnimationFrame(tick);
      };
      entry.raf = requestAnimationFrame(tick);
    },
    [meter, stopPlayback, tempo]
  );

  // --- rounds -----------------------------------------------------------------------------
  const limit = settings.timed && mode !== "free" ? TIME_LIMIT[mode][settings.level] : null;
  const startRound = useCallback(
    (r: Round) => {
      stopPlayback();
      setRound(r);
      setTray([]);
      setAnswer(null);
      setPhase("build");
      setOutcome(null);
      setFailed(false);
      setHeard(false);
      setTimeLeft(limit);
      setToast(null);
    },
    [limit, stopPlayback]
  );
  useEffect(() => {
    setTimeLeft(limit);
  }, [limit]);

  const hearOrder = useCallback(() => {
    if (!round.target) return;
    setHeard(true);
    startPlayback(round.target, "card", () => {});
  }, [round.target, startPlayback]);

  // Listen & Bake: the order plays by itself at the start of each round.
  const autoHeard = useRef(-1);
  useEffect(() => {
    if (mode !== "listen" || phase !== "build" || paused || autoHeard.current === roundNo) return;
    autoHeard.current = roundNo;
    const t = window.setTimeout(hearOrder, 700);
    return () => window.clearTimeout(t);
  }, [mode, phase, paused, roundNo, hearOrder]);

  const finishBake = useCallback(
    (pieces: PieceId[], shown: boolean) => {
      if (mode === "free") {
        setPhase("result");
        setBaked((n) => n + 1);
        react("baker", "happy");
        return;
      }
      if (shown) {
        setPhase("result");
        setOutcome("shown");
        return;
      }
      const right = mode === "missing" ? true : sameRhythm(pieces, round.target!, meter);
      setPhase("result");
      if (right) {
        setOutcome("right");
        playTap("ding");
        react("both", "happy");
      } else {
        setOutcome("wrong");
        setFailed(true);
        react("customer", "shrug");
        react("baker", "sad");
      }
    },
    [meter, mode, round.target]
  );

  const bake = useCallback(
    (pieces = shownTray, shown = false) => {
      if (!isFull(pieces, meter)) {
        say(`Fill the tray first: ${amount(ticksLeft(pieces, meter), meter, settings.names)} left`, true);
        playTap("bounce");
        return;
      }
      setPhase("baking");
      setOutcome(null);
      startPlayback(pieces, "tray", () => finishBake(pieces, shown));
    },
    [finishBake, meter, settings.names, shownTray, startPlayback]
  );

  const showMe = useCallback(() => {
    const correct = mode === "missing" ? round.question!.bar : round.target!;
    if (mode === "missing") setAnswer(round.question!.bar[round.question!.gap]);
    else setTray(correct);
    setFailed(true);
    bake(correct, true);
  }, [bake, mode, round.question, round.target]);

  const next = useCallback(() => {
    if (mode === "free") {
      stopPlayback();
      setTray([]);
      setPhase("build");
      return;
    }
    const nextResults = [...results, outcome === "right" && !failed];
    setResults(nextResults);
    if (nextResults.length >= settings.rounds) {
      stopPlayback();
      setPhase("summary");
      if (starsFor(accuracy(nextResults.filter(Boolean).length, nextResults.length)) >= 2) react("both", "happy");
      return;
    }
    const n = roundNo + 1;
    setRoundNo(n);
    startRound(makeRound(n, round));
  }, [failed, makeRound, mode, outcome, results, round, roundNo, settings.rounds, startRound, stopPlayback]);

  const playAgain = useCallback(() => {
    setResults([]);
    setRoundNo(0);
    setBaked(0);
    startRound(makeRound(0));
  }, [makeRound, startRound]);

  // Timed: the clock runs while building.
  useEffect(() => {
    if (timeLeft === null || phase !== "build" || paused) return;
    if (timeLeft <= 0) {
      say("Time's up! Here's the right one", true);
      showMe();
      return;
    }
    const t = window.setTimeout(() => setTimeLeft((s) => (s === null ? s : s - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [timeLeft, phase, paused, showMe]);

  // --- building -----------------------------------------------------------------------------
  const tapPiece = useCallback(
    (id: PieceId) => {
      if (phase !== "build" || paused) return;
      unlockNoteAudio();
      if (mode === "missing") {
        const q = round.question!;
        if (fillsGap(q, id)) {
          setAnswer(id);
          setLanded(Date.now());
          playTap("pop");
          const full = q.bar.map((p, i) => (i === q.gap ? id : p));
          window.setTimeout(() => bake(full), 350);
        } else {
          setFailed(true);
          setBounce({ id, key: Date.now() });
          playTap("bounce");
          react("customer", "shrug");
          say(
            pieceTicks(id) > q.gapTicks ? tooBigMessage(q.gapTicks, meter, settings.names) : tooSmallMessage(q.gapTicks, pieceTicks(id), meter, settings.names),
            true
          );
        }
        return;
      }
      const r = addPiece(tray, id, meter);
      if (!r.ok) {
        setBounce({ id, key: Date.now() });
        playTap("bounce");
        say(tooBigMessage(r.left, meter, settings.names), true);
        return;
      }
      setTray(r.pieces);
      setLanded(Date.now());
      playTap("pop");
      if (isFull(r.pieces, meter)) say(mode === "free" ? "Tray full! Press Bake!" : "Tray full! Ready to bake?");
    },
    [bake, meter, mode, paused, phase, round.question, settings.names, tray]
  );
  const removeAt = (i: number) => {
    if (phase !== "build" || mode === "missing") return;
    setTray((t) => t.filter((_, k) => k !== i));
  };
  const undo = () => phase === "build" && setTray((t) => t.slice(0, -1));
  const clear = () => phase === "build" && setTray([]);
  const fixIt = () => {
    stopPlayback();
    setPhase("build");
    setOutcome(null);
  };
  const keepEditing = fixIt;

  // --- pause and exit -----------------------------------------------------------------------
  const resumeBake = useRef(false);
  const pause = () => {
    resumeBake.current = phase === "baking";
    if (phase === "baking") setPhase("build");
    stopPlayback();
    setPaused(true);
  };
  const resume = () => {
    setPaused(false);
    if (resumeBake.current) {
      resumeBake.current = false;
      window.setTimeout(() => bake(), 50);
    }
  };
  const exit = useGameExit({
    pause: () => {
      if (phase === "baking") setPhase("build");
      stopPlayback();
    },
    inRun: () => phase !== "summary" && (results.length > 0 || tray.length > 0 || baked > 0),
  });

  // Keyboard: Space bakes, Backspace / Ctrl+Z undoes, 1–9 add a piece.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (exit.askingRef.current || paused) return;
      if (e.key === " ") {
        e.preventDefault();
        if (phase === "build" && mode !== "missing") bake();
      } else if (e.key === "Backspace" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z")) {
        e.preventDefault();
        undo();
      } else if (/^[1-9]$/.test(e.key)) {
        const id = menu[Number(e.key) - 1];
        if (id) tapPiece(id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // --- layout -----------------------------------------------------------------------------
  const L = useMemo(() => layout(w, h, compact, meter, menu, mode), [w, h, compact, meter, menu, mode]);

  // --- dragging pieces from the case --------------------------------------------------------
  const trayRef = useRef<HTMLDivElement>(null);
  const press = useRef<{
    id: PieceId;
    x: number;
    y: number;
    moved: boolean;
  } | null>(null);
  const overTray = (x: number, y: number) => {
    const r = trayRef.current?.getBoundingClientRect();
    return !!r && x > r.left - 30 && x < r.right + 30 && y > r.top - 40 && y < r.bottom + 30;
  };
  const casePointer = (id: PieceId) => ({
    onPointerDown: (e: React.PointerEvent) => {
      if (phase !== "build" || paused) return;
      press.current = { id, x: e.clientX, y: e.clientY, moved: false };
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        // no capture: dragging still works while the pointer stays over the piece
      }
    },
    onPointerMove: (e: React.PointerEvent) => {
      const p = press.current;
      if (!p) return;
      if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 12) p.moved = true;
      if (p.moved)
        setDrag({
          id,
          x: e.clientX,
          y: e.clientY,
          over: overTray(e.clientX, e.clientY),
        });
    },
    onPointerUp: (e: React.PointerEvent) => {
      const p = press.current;
      press.current = null;
      setDrag(null);
      if (!p) return;
      if (!p.moved || overTray(e.clientX, e.clientY)) tapPiece(id);
    },
    onPointerCancel: () => {
      press.current = null;
      setDrag(null);
    },
    // Keyboard (Enter / Space on a focused piece).
    onClick: (e: React.MouseEvent) => {
      if (e.detail === 0) tapPiece(id);
    },
  });

  // --- what to draw -------------------------------------------------------------------------
  const baking = phase === "baking" && play?.target === "tray";
  const showCounts = phase === "result" || baking || (mode === "missing" && !!answer);
  const labels = useMemo(() => countLabels(shownTray, meter), [shownTray, meter]);
  const events = useMemo(() => playbackEvents(shownTray, meter, 60), [shownTray, meter]);
  const curPiece = baking && play && play.ev >= 0 ? (events[play.ev]?.piece ?? -1) : -1;
  const wrongMask = outcome === "wrong" && round.target ? wrongPieces(tray, round.target) : null;
  const left = ticksLeft(shownTray, meter);
  const ovenOn = phase === "baking" || phase === "result";
  // the count-in before a rhythm plays (the tray's bake, or a Listen & Bake order)
  const counting = phase !== "result" && !!play && play.count >= 0 && play.count < countIn(meter, 60).length;
  const countSize = compact ? 26 : L.portrait ? 34 : 38;
  const countBeats = countIn(meter, 60).length;
  // where the lights go: on the oven's top edge (phones: in the button
  // corner, the oven edge is too thin); for a Listen & Bake order, on its card
  const countingTray = counting && play!.target === "tray";
  const countingCard = counting && play!.target === "card";
  const right = results.filter(Boolean).length;
  // The ✓ counter goes up the moment an answer is judged right first time
  // (the round itself is recorded on Next).
  const rightShown = right + (phase === "result" && outcome === "right" && !failed ? 1 : 0);
  const customerName = CUSTOMER_NAME[round.customer.kind];

  const lookOf = (i: number): PieceLook => {
    if (curPiece >= 0) return i === curPiece ? "glow" : i < curPiece ? "past" : "normal";
    if (wrongMask?.[i]) return "wrong";
    return "normal";
  };

  const customerLine = (() => {
    if (mode === "free") return null;
    if (outcome === "right") return mode === "missing" ? "Thank you! The tray is whole again!" : "Yum! Just what I ordered!";
    if (outcome === "wrong") return "Hmm, that's not quite my order.";
    if (outcome === "shown") return "This is the one I meant!";
    if (phase === "baking") return null;
    if (mode === "missing") return "Oh no! A piece fell out!";
    if (mode === "listen") return "Listen to my order!";
    return "Can I have this, please?";
  })();

  // --- pieces -------------------------------------------------------------------------------
  const trayPieces: ReactNode[] = [];
  shownTray.forEach((p, i) => {
    if (mode === "missing" && round.question && i === round.question.gap && !answer) {
      trayPieces.push(<div key={`gap${i}`} style={{ width: pieceTicks(p) * L.tickW, flex: "none" }} />);
      return;
    }
    const isNew = (mode === "missing" ? round.question && i === round.question.gap : i === shownTray.length - 1) && landed > 0;
    trayPieces.push(
      <button
        key={`${i}-${p}-${isNew ? landed : 0}`}
        type="button"
        onClick={() => removeAt(i)}
        disabled={phase !== "build" || mode === "missing"}
        aria-label={`${names[p]}${phase === "build" && mode !== "missing" ? ", tap to take it off" : ""}`}
        className={isNew ? "bb-land" : wrongMask?.[i] ? "bb-shake" : undefined}
        style={{
          ...plain,
          cursor: phase === "build" && mode !== "missing" ? "pointer" : "default",
        }}
      >
        <CakePiece id={p} tickW={L.tickW} h={L.trayH} meter={meter} counts={settings.counts} look={lookOf(i)} />
      </button>
    );
  });

  const caseItems = (ids: PieceId[]) =>
    ids.map((id) => {
      const disabled = phase !== "build" || paused;
      return (
        <button
          key={id}
          type="button"
          aria-label={`${names[id]}, ${amount(pieceTicks(id), meter, settings.names)}`}
          disabled={disabled}
          {...casePointer(id)}
          className={bounce?.id === id ? "bb-bounce" : undefined}
          style={{
            ...plain,
            minWidth: L.slotW,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 4,
            touchAction: "none",
            cursor: disabled ? "default" : "grab",
            opacity: disabled && phase !== "build" ? 0.75 : 1,
          }}
        >
          <CakePiece key={bounce?.id === id ? bounce.key : 0} id={id} tickW={L.caseTickW} h={L.pieceH} meter={meter} counts={settings.counts} />
          <span
            style={{
              fontSize: L.labelFont,
              fontWeight: 900,
              color: INK,
              lineHeight: 1.1,
              textAlign: "center",
              maxWidth: Math.max(L.slotW, pieceTicks(id) * L.caseTickW),
            }}
          >
            {names[id]}
          </span>
        </button>
      );
    });
  const notesRow = menu.filter((p) => !isRestPiece(p));
  const restsRow = menu.filter((p) => isRestPiece(p));

  // --- the card (order, missing prompt, listen) -----------------------------------------------
  const card = (() => {
    if (mode === "free") {
      return phase === "result" ? (
        <Card compact={compact}>
          <CardTitle compact={compact} title="Your rhythm" />
          <Notation pieces={tray} meter={meter} height={L.notationH} current={-1} label="Your rhythm in notation" />
        </Card>
      ) : (
        <Bubble tail="none" style={{ fontSize: L.promptFont }}>
          Fill the tray any way you like, then press Bake!
        </Bubble>
      );
    }
    if (mode === "missing") {
      return (
        <Bubble tail="none" style={{ fontSize: L.promptFont }}>
          {answer ? "That's it! Listen…" : "Which piece fills the gap?"}
        </Bubble>
      );
    }
    const target = round.target!;
    const revealed = mode === "order" || phase === "result";
    const cardPlaying = play?.target === "card" ? play.ev : -1;
    return (
      <Card compact={compact}>
        <CardTitle compact={compact} title={mode === "listen" ? "LISTEN" : "ORDER"} sub={`for ${customerName}`} />
        {revealed ? (
          <Notation pieces={target} meter={meter} height={L.notationH} current={cardPlaying} label={`The order: ${target.map((p) => names[p]).join(", ")}`} />
        ) : (
          <div
            style={{
              display: "flex",
              gap: 8,
              alignItems: "center",
              height: L.notationH,
              padding: "0 8px",
            }}
          >
            {/* during the count-in the beat lights take the dots' place */}
            {!countingCard && Array.from({ length: METERS[meter].beats }, (_, i) => (
              <span
                key={i}
                style={{
                  width: L.notationH * 0.32,
                  height: L.notationH * 0.32,
                  borderRadius: 99,
                  background: play?.target === "card" && play.tick >= 0 && Math.floor(play.tick / METERS[meter].beatTicks) === i ? "#E8761B" : "#E9D3B0",
                }}
              />
            ))}
            {countingCard ? (
              <CountInLights beats={countBeats} current={play!.count + 1} size={compact ? 20 : 30} tone="light" />
            ) : (
              <span
                style={{
                  fontWeight: 900,
                  fontSize: L.promptFont * 0.85,
                  color: "#9A7B5A",
                }}
              >
                {heard ? "Bake what you heard" : "Listen…"}
              </span>
            )}
          </div>
        )}
        {(mode === "listen" || failed || phase === "result") && (
          <button
            type="button"
            onClick={hearOrder}
            disabled={phase === "baking"}
            aria-label="Hear the order"
            style={{
              ...bigButton("#2EA8FF", "#1C7FC4", compact),
              minWidth: 0,
              padding: compact ? "0 10px" : "0 14px",
              height: compact ? 40 : 52,
            }}
          >
            <SpeakerIcon size={compact ? 20 : 26} />
            {!compact && !L.portrait && <span style={{ whiteSpace: "nowrap" }}>Hear it</span>}
          </button>
        )}
      </Card>
    );
  })();

  // --- action buttons ------------------------------------------------------------------------
  const actions = (() => {
    if (phase === "summary") return null;
    if (phase === "baking") {
      return [
        compact && countingTray ? (
          <CountInLights key="c" beats={countBeats} current={play!.count + 1} size={countSize} />
        ) : (
          <Chip key="b" compact={compact} bg="#FFE3B0">
            Baking… listen!
          </Chip>
        ),
      ];
    }
    if (phase === "result") {
      if (mode === "free")
        return [
          <BigButton key="again" compact={compact} kind="white" onClick={() => bake()} label="Play again" />,
          <BigButton key="edit" compact={compact} kind="white" onClick={keepEditing} label="Change it" />,
          <BigButton key="new" compact={compact} kind="green" onClick={next} label="New tray" />,
        ];
      if (outcome === "wrong")
        return [
          <BigButton key="fix" compact={compact} kind="green" onClick={fixIt} label="Fix it" />,
          <BigButton key="show" compact={compact} kind="white" onClick={showMe} label="Show me" />,
        ];
      return [
        <BigButton
          key="next"
          compact={compact}
          kind="green"
          onClick={next}
          label={roundNo + 1 >= settings.rounds ? "Finish" : mode === "missing" ? "Next tray ›" : "Next order ›"}
        />,
      ];
    }
    if (mode === "missing") return [];
    const full = left === 0;
    return [
      <BigButton key="undo" compact={compact} kind="white" onClick={undo} disabled={!tray.length} label="Undo" icon="↶" />,
      <BigButton key="clear" compact={compact} kind="white" onClick={clear} disabled={!tray.length} label="Clear" icon="✕" />,
      <BigButton key="bake" compact={compact} kind={full ? "orange" : "grey"} onClick={() => bake()} label="Bake!" big />,
    ];
  })();

  // --- characters ---------------------------------------------------------------------------
  const charBottom = L.counterTop + L.charH * 0.2;
  const back = (
    <>
      <div
        style={{
          position: "absolute",
          left: L.charX,
          top: charBottom - L.charH,
          width: L.charW,
          height: L.charH,
        }}
      >
        <SvgPuppet
          choice={character}
          hat
          state={phase === "summary" ? "happy" : "idle"}
          reaction={bakerReact}
          style={{ width: "100%", height: "100%" }}
          label="The baker (you)"
        />
      </div>
      {mode !== "free" && (
        <div
          style={{
            position: "absolute",
            right: L.charX,
            top: charBottom - L.charH,
            width: L.charW,
            height: L.charH,
          }}
        >
          <div style={{ width: "100%", height: "100%", transform: "scaleX(-1)" }}>
            <SvgPuppet
              key={round.customer.kind + roundNo}
              choice={round.customer}
              reaction={custReact}
              style={{ width: "100%", height: "100%" }}
              label={`The customer, ${customerName}`}
            />
          </div>
        </div>
      )}
    </>
  );

  const topInfo =
    mode === "free" ? `Trays baked: ${baked}` : `${mode === "missing" ? "Tray" : "Order"} ${Math.min(roundNo + 1, settings.rounds)} / ${settings.rounds}`;

  return (
    <Shop compact={compact} counterTop={L.counterTop} back={back}>
      {/* top bar */}
      <div
        style={{
          position: "absolute",
          top: L.top,
          left: L.pad,
          right: L.pad,
          height: L.barH,
          display: "flex",
          alignItems: "center",
          gap: compact ? 6 : 10,
          zIndex: 6,
        }}
      >
        {!compact && !L.narrowBar && (
          <div
            style={{
              fontWeight: 900,
              fontSize: 22,
              background: "#FFFFFF",
              borderRadius: 14,
              padding: "6px 14px",
              boxShadow: "0 4px 0 #E6C9A4",
              whiteSpace: "nowrap",
            }}
          >
            Beat Bakery
          </div>
        )}
        <Chip compact={compact} bg="#FFE3B0">
          {MODES[mode].label}
        </Chip>
        <LevelChip
          options={levelOptions(LEVELS)}
          value={settings.level}
          onChange={onLevel}
          inRound={() => phase !== "summary" && (results.length > 0 || tray.length > 0 || baked > 0)}
          pause={() => {
            if (phase === "baking") setPhase("build");
            stopPlayback();
          }}
          compact={compact}
          fontSize={compact ? 15 : 17}
        />
        {!compact && <Chip compact={compact}>{meter}</Chip>}
        <div
          style={{
            flex: 1,
            display: "flex",
            justifyContent: "center",
            minWidth: 0,
          }}
        >
          {compact && L.cardInBar && card}
        </div>
        {compact && <Chip compact>{meter}</Chip>}
        <Chip compact={compact}>{topInfo}</Chip>
        {scored && !compact && (
          <Chip compact={compact} bg="#E6F6EC" color="#2E7D46">
            ✓ {rightShown}
          </Chip>
        )}
        {timeLeft !== null && (
          <Chip compact={compact} bg={timeLeft <= 5 ? "#FDEAEA" : "#FFFFFF"} color={timeLeft <= 5 ? "#C24444" : INK}>
            ⏱ {Math.max(0, timeLeft)}
          </Chip>
        )}
        <button
          type="button"
          onClick={() => setTempo(TEMPOS[(TEMPOS.indexOf(tempo) + 1) % 3])}
          aria-label={`Tempo: ${TEMPO_LABEL[tempo]}. Tap to change`}
          style={{
            ...chipStyle(compact, "#FFFFFF", INK),
            border: "none",
            cursor: "pointer",
            minHeight: compact ? 40 : 44,
          }}
        >
          {compact || L.narrowBar ? TEMPO_LABEL[tempo] : `Tempo: ${TEMPO_LABEL[tempo]}`}
        </button>
        <PauseButton onClick={pause} compact={compact} />
        <ExitButton onClick={exit.ask} compact={compact} />
      </div>

      {/* the card row (tablets) */}
      {!L.cardInBar && (
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: L.cardY,
            height: L.cardH,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 3,
            pointerEvents: "none",
          }}
        >
          <div style={{ pointerEvents: "auto", maxWidth: L.cardMaxW }}>{card}</div>
        </div>
      )}

      {/* customer's words */}
      {customerLine && (!compact || outcome) && (
        <div
          key={customerLine + roundNo}
          className="bb-pop"
          style={{
            position: "absolute",
            right: L.charX + L.charW * 0.55,
            ...(compact ? { top: L.trayY + L.ovenTop + 4 } : { bottom: h - (L.trayY + L.ovenTop - 4) }),
            zIndex: 4,
            maxWidth: L.charW * 1.6,
          }}
        >
          <Bubble tail="right" style={{ fontSize: L.promptFont * 0.85 }}>
            {customerLine}
          </Bubble>
        </div>
      )}

      {/* the tray (in the oven while baking) */}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: L.trayY,
          display: "flex",
          justifyContent: "center",
          zIndex: 3,
        }}
      >
        <div style={{ position: "relative" }}>
          <div
            style={{
              padding: `${L.ovenTop}px ${L.ovenPad}px ${L.ovenPad}px`,
              borderRadius: compact ? "50px 50px 12px 12px" : "90px 90px 16px 16px",
              background: ovenOn ? "linear-gradient(#D8573F, #B8402C)" : "transparent",
              boxShadow: ovenOn ? "0 8px 0 #8E2E1F, inset 0 0 0 5px #E87A5F" : "none",
              position: "relative",
              transition: "background .25s",
            }}
          >
            <div
              style={{
                borderRadius: 16,
                background: ovenOn ? "radial-gradient(ellipse at 50% 60%, #FFB347, #E8761B 70%, #9C3A12)" : "transparent",
                padding: ovenOn ? 0 : 0,
              }}
            >
              <Tray
                meter={meter}
                tickW={L.tickW}
                h={L.trayH}
                compact={compact}
                oven={ovenOn}
                trayRef={trayRef}
                highlight={!!drag?.over}
                gap={
                  mode === "missing" && round.question && !answer
                    ? {
                        start: round.question.gapStart,
                        ticks: round.question.gapTicks,
                      }
                    : undefined
                }
              >
                {trayPieces}
              </Tray>
            </div>
          </div>
          {/* time signature (phones and upright tablets: in the top bar) */}
          {!compact && !L.portrait && (
            <div
              aria-label={`Time signature ${meter}`}
              style={{
                position: "absolute",
                left: L.ovenPad + 14,
                bottom: `calc(100% - ${L.ovenTop - 6}px)`,
                fontFamily: "Georgia, 'Times New Roman', serif",
                fontWeight: 900,
                fontSize: L.sigFont,
                lineHeight: 0.92,
                textAlign: "center",
                background: "#FFFFFF",
                borderRadius: 12,
                padding: "4px 10px",
                boxShadow: "0 4px 0 #E6C9A4",
                color: INK,
              }}
            >
              {METERS[meter].top}
              <br />
              {METERS[meter].bottom}
            </div>
          )}
          {/* the count-in: beat lights on the oven's top edge, above the tray */}
          {countingTray && !compact && (
            <div style={{ position: "absolute", left: 0, right: 0, top: L.ovenTop - countSize - 6, display: "flex", justifyContent: "center", zIndex: 6 }}>
              <CountInLights beats={countBeats} current={play!.count + 1} size={countSize} />
            </div>
          )}
          {/* message (not while baking: the count-in goes there) */}
          {toast && phase !== "baking" && (
            <div
              key={toast.key}
              className="bb-pop"
              style={{
                position: "absolute",
                left: "50%",
                top: L.ovenTop - (compact ? 30 : 46),
                transform: "translateX(-50%)",
                zIndex: 5,
                whiteSpace: "nowrap",
              }}
            >
              <Bubble
                tail="down"
                style={{
                  fontSize: L.promptFont,
                  background: toast.bad ? "#FFF0F0" : "#F0FFF4",
                  color: toast.bad ? "#C24444" : "#2E7D46",
                }}
              >
                {toast.text}
              </Bubble>
            </div>
          )}
          {/* counting */}
          <div
            style={{
              height: L.countH,
              marginLeft: L.ovenPad,
              marginTop: compact ? 2 : 6,
            }}
          >
            {showCounts ? (
              <CountRow labels={labels} tickW={L.tickW} compact={compact} current={baking && play ? play.tick : -1} height={L.countH} />
            ) : (
              phase === "build" &&
              mode !== "missing" && (
                <div
                  style={{
                    height: L.countH,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontWeight: 900,
                    fontSize: L.leftFont,
                    color: left ? INK : "#2E7D46",
                  }}
                >
                  {left ? `${amount(left, meter, settings.names)} left` : "Full! Ready to bake"}
                </div>
              )
            )}
          </div>
        </div>
      </div>

      {/* buttons (tablets: a row under the tray) */}
      {!L.sideButtons && actions && actions.length > 0 && (
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: L.btnY,
            display: "flex",
            justifyContent: "center",
            gap: 14,
            zIndex: 3,
          }}
        >
          {actions}
        </div>
      )}

      {/* the display case (+ phone buttons) */}
      {phase !== "summary" && (
        <div
          style={{
            position: "absolute",
            left: L.pad,
            right: L.pad,
            bottom: L.pad,
            display: "flex",
            justifyContent: "center",
            alignItems: "stretch",
            gap: 10,
            zIndex: 3,
          }}
        >
          <div
            role="group"
            aria-label={mode === "missing" ? "Pieces to choose from" : "The display case: tap a piece to put it on the tray"}
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 6,
              justifyContent: "center",
              padding: compact ? "6px 10px" : "10px 16px",
              background: "rgba(255,255,255,0.6)",
              borderRadius: 18,
              border: "3px solid rgba(255,255,255,0.9)",
            }}
          >
            {L.caseRows === 1 ? (
              <div style={rowStyle(L)}>{caseItems(menu)}</div>
            ) : (
              <>
                <div style={rowStyle(L)}>{caseItems(notesRow)}</div>
                <div style={rowStyle(L)}>{caseItems(restsRow)}</div>
              </>
            )}
          </div>
          {L.sideButtons && actions && actions.length > 0 && (
            <div
              style={{
                width: L.btnColW,
                flex: "none",
                display: "flex",
                flexDirection: "column",
                gap: 6,
                justifyContent: "center",
              }}
            >
              {actions}
            </div>
          )}
        </div>
      )}

      {drag && (
        <div
          style={{
            position: "fixed",
            left: drag.x,
            top: drag.y,
            transform: "translate(-50%, -60%) rotate(-4deg)",
            pointerEvents: "none",
            zIndex: 30,
            opacity: 0.92,
          }}
        >
          <CakePiece id={drag.id} tickW={L.tickW} h={L.trayH} meter={meter} counts={settings.counts} />
        </div>
      )}

      {phase === "summary" && (
        <Panel title={accuracy(right, results.length) >= 0.9 ? "Amazing baking!" : accuracy(right, results.length) >= 0.5 ? "Well baked!" : "Good practice!"}>
          <div style={{ display: "flex", justifyContent: "center" }}>
            <Stars n={starsFor(accuracy(right, results.length))} size={compact ? 34 : 46} />
          </div>
          <div style={{ fontSize: compact ? "1.5rem" : "2rem", fontWeight: 900 }}>{Math.round(accuracy(right, results.length) * 100)}%</div>
          <div style={{ fontWeight: 800, opacity: 0.75 }}>
            {right} of {results.length} {mode === "missing" ? "trays" : "orders"} right the first time
          </div>
          <button
            type="button"
            onClick={playAgain}
            style={{
              ...bigButton("#67C687", "#3E9160", compact),
              width: "100%",
            }}
          >
            Bake again
          </button>
          <button
            type="button"
            onClick={onSettings}
            style={{
              ...bigButton("#FFFFFF", "#E0D6C6", compact, INK),
              width: "100%",
            }}
          >
            Change level or mode
          </button>
        </Panel>
      )}
      {paused && (
        <Panel title="Paused">
          <button
            type="button"
            onClick={resume}
            style={{
              ...bigButton("#67C687", "#3E9160", compact),
              width: "100%",
            }}
          >
            Keep baking
          </button>
          <button
            type="button"
            onClick={onSettings}
            style={{
              ...bigButton("#FFFFFF", "#E0D6C6", compact, INK),
              width: "100%",
            }}
          >
            Change level or mode
          </button>
        </Panel>
      )}
      {exit.asking && <LeaveConfirm onStay={exit.stay} onLeave={exit.leave} />}
      {phonePortrait && <RotateDeviceOverlay />}
      <style>{`
        .bb-land { animation: bb-land .28s ease-out }
        @keyframes bb-land { from { transform: translateY(-22px) scale(1.06); opacity: .4 } to { transform: none; opacity: 1 } }
        .bb-bounce { animation: bb-bounce .5s ease-out }
        @keyframes bb-bounce { 0% { transform: translateY(0) } 30% { transform: translateY(-26px) rotate(-6deg) } 60% { transform: translateY(0) rotate(4deg) } 80% { transform: translateY(-6px) } 100% { transform: none } }
        .bb-shake { animation: bb-shake .5s ease-in-out 2 }
        @keyframes bb-shake { 0%,100% { transform: none } 25% { transform: translateX(-5px) } 75% { transform: translateX(5px) } }
        .bb-pop { animation: bb-pop .25s ease-out }
        @keyframes bb-pop { from { opacity: 0; margin-top: 8px } to { opacity: 1; margin-top: 0 } }
        .bb-pulse { animation: bb-pulse 1.2s ease-in-out infinite }
        @keyframes bb-pulse { 50% { background: rgba(255,210,63,0.38) } }
        button:disabled { cursor: default }
      `}</style>
    </Shop>
  );
}

// --- layout ---------------------------------------------------------------------------------------

interface Layout {
  pad: number;
  top: number;
  barH: number;
  cardInBar: boolean;
  cardY: number;
  cardH: number;
  cardMaxW: number;
  notationH: number;
  trayY: number;
  trayH: number;
  tickW: number;
  ovenTop: number;
  ovenPad: number;
  countH: number;
  counterTop: number;
  btnY: number;
  btnColW: number;
  sideButtons: boolean;
  caseTickW: number;
  caseRows: 1 | 2;
  pieceH: number;
  slotW: number;
  labelFont: number;
  promptFont: number;
  sigFont: number;
  leftFont: number;
  charW: number;
  charH: number;
  charX: number;
  portrait: boolean;
  narrowBar: boolean;
}

function layout(w: number, h: number, compact: boolean, meter: Meter, menu: PieceId[], mode: string): Layout {
  const portrait = !compact && h > w;
  const pad = compact ? 8 : 16;
  const top = compact ? 6 : 14;
  const barH = compact ? 50 : 52;
  const gap = compact ? 4 : 12;
  const ovenTop = compact ? 18 : 42;
  const ovenPad = compact ? 8 : 14;
  const tp = TRAY_PAD(compact);
  const charW = compact ? Math.min(124, w * 0.15) : portrait ? Math.min(140, w * 0.18) : Math.min(220, w * 0.2);
  const charH = charW * 1.18;
  // Room either side of the tray for the time signature and "beats left".
  const trayMaxW = (portrait ? w - 2 * pad : w - 2 * charW * 0.66) - 2 * (tp + ovenPad);
  const tickW = Math.min(trayMaxW / Math.max(12, barTicks(meter)), compact ? 44 : 62);

  // The display case: one row if it fits, else notes over rests.
  let btnColW = compact ? 132 : 0;
  const caseMaxWith = (col: number) => w - 2 * pad - (col ? col + 10 : 0) - (compact ? 20 : 32);
  let caseMaxW = caseMaxWith(btnColW);
  const slotW = compact ? 78 : portrait ? 104 : 112;
  const missing = mode === "missing";
  const caseGap = compact ? 8 : 14;
  const rowW = (ids: PieceId[], tw: number) => ids.reduce((s, p) => s + Math.max(slotW, pieceTicks(p) * tw), 0) + (ids.length - 1) * caseGap;
  const notes = menu.filter((p) => !isRestPiece(p));
  const rests = menu.filter((p) => isRestPiece(p));
  const prefer = tickW * (missing ? 0.9 : compact ? 0.62 : 0.7);
  const fit = (ids: PieceId[][]) => {
    let tw = prefer;
    while (tw > 6 && ids.some((r) => rowW(r, tw) > caseMaxW)) tw -= 0.5;
    return ids.every((r) => rowW(r, tw) <= caseMaxW) ? tw : 0;
  };
  let caseRows: 1 | 2 = 1;
  let caseTickW = fit([menu]);
  // (phones keep one row whenever it fits: height is short there)
  if (!missing && (compact ? caseTickW < 9 : caseTickW < prefer * 0.8 || !caseTickW) && rests.length && notes.length) {
    const two = fit([notes, rests]);
    if (two > caseTickW) {
      caseRows = 2;
      caseTickW = two;
    }
  }
  // Landscape tablets with a two-row case: the buttons stand in a column
  // beside it (as on phones) instead of a row under the tray, so the tray
  // keeps its height.
  let sideButtons = compact;
  if (!compact && !portrait && caseRows === 2) {
    caseMaxW = caseMaxWith(190);
    const two = fit([notes, rests]);
    if (two) {
      sideButtons = true;
      btnColW = 190;
      caseTickW = two;
    } else caseMaxW = caseMaxWith(0);
  }
  if (!caseTickW) caseTickW = 6;
  const labelFont = compact ? 14 : 17;
  const labelH = labelFont * 2.3;
  const pieceH = compact ? (caseRows === 2 ? 44 : 56) : portrait ? 96 : caseRows === 2 ? 70 : 84;
  const caseH = caseRows * (pieceH + labelH + 4) + (caseRows - 1) * 6 + (compact ? 12 : 20) + 6;
  // On phones the case stands beside the button column (Bake!, Undo, Clear) and is as tall as it.
  const caseBoxH = sideButtons && !missing ? Math.max(caseH, compact ? 54 + 44 + 44 + 12 + 4 : 70 + 66 + 66 + 12 + 4) : caseH;

  const cardInBar = compact;
  const cardH = compact ? 0 : portrait ? 150 : Math.max(86, Math.min(124, h * 0.15));
  const cardY = top + barH + gap;
  const trayY = cardInBar ? top + barH + gap : cardY + cardH + gap;
  const countH = compact ? 26 : 40;
  const btnH = sideButtons ? 0 : 70;
  const avail = h - pad - caseBoxH - gap - btnH - gap - countH - (compact ? 2 : 6) - ovenPad - 2 * tp - ovenTop - trayY;
  const trayH = Math.max(compact ? 56 : 90, Math.min(compact ? 110 : portrait ? 210 : 190, avail));
  const trayBottom = trayY + ovenTop + trayH + 2 * tp + ovenPad;
  const btnY = trayBottom + countH + (compact ? 2 : 6) + gap;
  const counterTop = portrait ? trayY + ovenTop + 4 : trayY + ovenTop + tp + trayH * 0.82;
  const cardMaxW = portrait ? w - 2 * charW * 0.8 : w - 2 * charW * 0.85;
  // The order card's staff shrinks to fit between the characters when upright
  // (title, Hear button and padding take about 220 px).
  const staffAspect = (58 + barTicks(meter) * 22 + 16) / 92;
  return {
    pad,
    top,
    barH,
    cardInBar,
    cardY,
    cardH,
    cardMaxW,
    notationH: compact ? 44 : Math.max(48, Math.min(cardH - 20, 88, (cardMaxW - 220) / staffAspect)),
    trayY,
    trayH,
    tickW,
    ovenTop,
    ovenPad,
    countH,
    counterTop,
    btnY,
    btnColW,
    sideButtons,
    caseTickW,
    caseRows,
    pieceH,
    slotW,
    labelFont,
    promptFont: compact ? 16 : 21,
    sigFont: compact ? 26 : 38,
    leftFont: compact ? 18 : 26,
    charW,
    charH,
    charX: compact ? 0 : portrait ? 4 : 8,
    portrait,
    narrowBar: !compact && w < 900,
  };
}

const rowStyle = (L: Layout): CSSProperties => ({
  display: "flex",
  alignItems: "flex-start",
  justifyContent: "center",
  gap: L.pad < 10 ? 8 : 14,
});

// --- small pieces -----------------------------------------------------------------------------------

const plain: CSSProperties = {
  background: "none",
  border: "none",
  padding: 0,
  margin: 0,
  font: "inherit",
  color: "inherit",
  WebkitTapHighlightColor: "transparent",
};

function chipStyle(compact: boolean, bg: string, color: string): CSSProperties {
  return {
    background: bg,
    color,
    borderRadius: 999,
    padding: compact ? "5px 10px" : "7px 14px",
    fontWeight: 900,
    fontSize: compact ? 14 : 17,
    boxShadow: "0 3px 0 rgba(0,0,0,0.12)",
    whiteSpace: "nowrap",
    fontFamily: "inherit",
  };
}
function Chip({ children, compact, bg = "#FFFFFF", color = INK }: { children: ReactNode; compact: boolean; bg?: string; color?: string }) {
  return <span style={chipStyle(compact, bg, color)}>{children}</span>;
}

const KIND: Record<"green" | "orange" | "white" | "grey", [string, string, string]> = {
  green: ["#67C687", "#3E9160", "#FFFFFF"],
  orange: ["#FF9F1C", "#D9780B", "#FFFFFF"],
  white: ["#FFFFFF", "#D9CDB8", INK],
  grey: ["#C9C4B6", "#A39E8F", "#FFFFFF"],
};
function bigButton(bg: string, shadow: string, compact: boolean, color = "#FFFFFF"): CSSProperties {
  return {
    background: bg,
    color,
    border: "none",
    borderRadius: 16,
    padding: compact ? "0 14px" : "0 26px",
    height: compact ? 46 : 66,
    minWidth: compact ? 0 : 130,
    fontWeight: 900,
    fontSize: compact ? 18 : 24,
    boxShadow: `0 5px 0 ${shadow}`,
    fontFamily: "inherit",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    cursor: "pointer",
  };
}
function BigButton({
  label,
  icon,
  onClick,
  kind,
  disabled,
  compact,
  big,
}: {
  label: string;
  icon?: string;
  onClick: () => void;
  kind: keyof typeof KIND;
  disabled?: boolean;
  compact: boolean;
  big?: boolean;
}) {
  const [bg, sh, col] = KIND[kind];
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{
        ...bigButton(bg, sh, compact, col),
        opacity: disabled ? 0.45 : 1,
        minWidth: compact ? 0 : big ? 190 : 140,
        height: compact ? (big ? 54 : 44) : big ? 70 : 66,
        fontSize: compact ? (big ? 21 : 17) : big ? 28 : 23,
      }}
    >
      {icon && <span aria-hidden="true">{icon}</span>}
      {label}
    </button>
  );
}

function Card({ children, compact }: { children: ReactNode; compact: boolean }) {
  return (
    <div
      style={{
        background: "#FFFDF7",
        border: "3px solid #E9D3B0",
        borderRadius: 14,
        padding: compact ? "2px 8px" : "8px 16px",
        boxShadow: "0 5px 0 #E2C9A2",
        display: "flex",
        alignItems: "center",
        gap: compact ? 8 : 14,
      }}
    >
      {children}
    </div>
  );
}
function CardTitle({ title, sub, compact }: { title: string; sub?: string; compact: boolean }) {
  return (
    <div
      style={{
        fontWeight: 900,
        fontSize: compact ? 13 : 18,
        lineHeight: 1.1,
        textAlign: "center",
        whiteSpace: "nowrap",
      }}
    >
      {title}
      {sub && <div style={{ fontSize: compact ? 12 : 15, color: "#9A7B5A" }}>{sub}</div>}
    </div>
  );
}

function SpeakerIcon({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor" />
      <path d="M15 8q4 4 0 8M18 5q7 7 0 14" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
    </svg>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 40,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
        background: "rgba(43,43,43,0.45)",
      }}
    >
      <div
        style={{
          background: "#FFF8EC",
          borderRadius: 20,
          padding: "min(1.4rem, 4vh) 1.25rem",
          width: "min(380px, 100%)",
          maxHeight: "100%",
          overflowY: "auto",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          gap: "min(0.8rem, 2.5vh)",
          textAlign: "center",
          color: INK,
          boxShadow: "0 6px 0 rgba(0,0,0,0.15)",
        }}
      >
        <h2 style={{ margin: 0, fontSize: "1.5rem", fontWeight: 900 }}>{title}</h2>
        {children}
      </div>
    </div>
  );
}
