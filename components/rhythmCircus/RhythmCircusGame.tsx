"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import SvgPuppet from "@/components/characters/SvgPuppet";
import type { CharacterChoice, CharacterKind } from "@/components/characters/choice";
import type { State } from "@/components/characters/pose";
import { ExitButton, LeaveConfirm, PauseButton, useGameExit } from "@/components/GameExit";
import { LevelChip, levelOptions } from "@/components/LevelChip";
import { RotateDeviceOverlay, usePhonePortrait, useShortLandscape } from "@/components/RotateDevice";
import { getAudioContext, playFeedback, unlockNoteAudio } from "@/lib/playNote";
import { loadCalibration } from "@/lib/rhythmJump";
import { tapTime } from "@/components/rhythmJump/beat";
import {
  ANSWER_GRACE,
  DEMO_BARS,
  LEVELS,
  MODES,
  POINTS,
  accuracy,
  answerFelt,
  answerName,
  answersFor,
  arrange,
  beatOneWindow,
  beatOnes,
  feltBeats,
  judgeBeatOne,
  makeRounds,
  mulberry32,
  rightLine,
  starsFor,
  timingAccuracy,
  type Answer,
  type Arranged,
  type CircusSettings,
  type Level,
  type Felt,
  type Round,
} from "@/lib/rhythmCircus/music";
import { Banner, BigTop, Bubble, CIRCUS_CSS, CountRow, Dots, Drum, GOLD, INK, Pattern, RED, Stars, type Ring } from "./CircusArt";
import { CircusBus, playDrumTap } from "./sound";

// Rhythm Circus (March or Waltz), stage 1: feeling the metre. A short
// piece plays in the big top; the child decides how its beats group. A
// right answer: the act performs in time with the music (a parade
// stepping on every beat with a big stomp on 1, or couples spinning
// 1-2-3) and the crowd cheers. A wrong one: the act tries the wrong
// metre, stumbles, then shows the right one. Beat 1 always flashes on the
// big drum. Find Beat 1: tap the drum on every strong beat, judged on
// timing like Rhythm Jump (and with its device calibration).

const Calibration = dynamic(() => import("@/components/rhythmJump/Calibration"), { ssr: false });

type Phase = "listen" | "act" | "summary";
type Outcome = "right" | "wrong" | "timeout";

interface Props {
  settings: CircusSettings;
  character: CharacterChoice;
  onSettings: () => void;
  // Starts again at another level (the top-bar level chip).
  onLevel?: (level: Level) => void;
}

const ALL_KINDS: CharacterKind[] = ["girl", "fox", "boy", "note", "cat"];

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

// Where everything goes, in pixels.
interface Layout {
  w: number;
  h: number;
  compact: boolean;
  portrait: boolean;
  narrow: boolean;
  topH: number;
  valY: number;
  ring: Ring;
  ph: number;
  pw: number;
  cell: number; // count row cell
  btnH: number;
  pad: number;
  font: number; // top bar
}

function layout(w: number, h: number, compact: boolean, find: boolean): Layout {
  const portrait = h > w;
  const narrow = compact ? w < 760 : w < 900;
  const font = compact ? 17 : narrow ? 19 : 22;
  const topH = compact ? 60 : 84;
  const valY = topH + (compact ? 6 : 20);
  const pad = compact ? 12 : 22;
  const btnH = compact ? 72 : portrait ? 130 : 108;
  const rx = Math.min(w * (portrait ? 0.46 : 0.44), 600);
  const ry = rx * (compact ? 0.16 : portrait ? 0.3 : 0.19);
  const cy = find ? h * (portrait ? 0.74 : compact ? 0.8 : 0.78) : h - btnH - pad - ry * (compact ? 0.35 : 0.6) - (compact ? 4 : 18);
  const ph = compact ? h * 0.36 : portrait ? Math.min(w * 0.36, h * 0.25) : Math.min(h * 0.3, 280);
  const cell = compact ? 50 : portrait ? 76 : 80;
  return { w, h, compact, portrait, narrow, topH, valY, ring: { cx: w / 2, cy, rx, ry }, ph, pw: (ph * 280) / 330, cell, btnH, pad, font };
}

// The playback now running: the piece, when it started (page clock, for
// the visuals, and audio clock), and what part of it.
interface Play {
  kind: "listen" | "act" | "find";
  bus: CircusBus;
  t0: number; // performance.now() at the piece's (or excerpt's) start
  a0: number; // audio time at the same moment
  arr: Arranged;
  fromBar: number;
  bars: number;
}

export default function RhythmCircusGame({ settings, character, onSettings, onLevel }: Props) {
  const compact = useShortLandscape();
  const phonePortrait = usePhonePortrait();
  const { w, h } = useViewport();
  const { mode, level } = settings;
  const find = mode === "find-one";
  const L = layout(w, h, compact, find);

  const rng = useRef(mulberry32((Date.now() ^ 0xc12c) >>> 0));
  const [rounds, setRounds] = useState<Round[]>(() => makeRounds(mode, level, settings.rounds, rng.current));
  const [idx, setIdx] = useState(0);
  const round = rounds[idx];
  const arr = useMemo(() => arrange(round.piece, level, round.bpm), [round, level]);
  const felt = feltBeats(round.piece.metre);

  const [phase, setPhase] = useState<Phase>("listen");
  const [paused, setPaused] = useState(false);
  const [picked, setPicked] = useState<Answer | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [right, setRight] = useState(0);
  const [finished, setFinished] = useState(0);
  const [actDone, setActDone] = useState(false);
  const [listened, setListened] = useState(false); // the piece has played to the end once
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [tick, setTick] = useState<{ bar: number; beat: number } | null>(null);
  const [stage, setStage] = useState<"try" | "stumble" | "show" | "cheer" | null>(null);
  const [calibrating, setCalibrating] = useState(false);
  const [delayMs, setDelayMs] = useState(0);

  // Find Beat 1
  const [hits, setHits] = useState<("perfect" | "good" | null)[]>([]);
  const [offTaps, setOffTaps] = useState(0);
  const [points, setPoints] = useState(0);
  const [streak, setStreak] = useState(0);
  const [pop, setPop] = useState<{ text: string; color: string; key: number } | null>(null);
  const [tapFlash, setTapFlash] = useState(0);
  const totals = useRef({ perfect: 0, good: 0, total: 0, off: 0 });
  const [findDone, setFindDone] = useState(false);

  const play = useRef<Play | null>(null);
  const actorRefs = useRef<(HTMLDivElement | null)[]>([]);
  const findHits = useRef<boolean[]>([]);

  useEffect(() => {
    setDelayMs(loadCalibration() ?? 0);
  }, []);

  const cast = useMemo(() => {
    const others = ALL_KINDS.filter((k) => k !== character.kind);
    const list: CharacterChoice[] = [character, ...others.map((kind, i) => ({ kind, skin: (i * 2 + 1) % 5, outfit: (i + 2) % 6 }))];
    return list;
  }, [character]);

  // --- playback -----------------------------------------------------------------

  const stopPlay = useCallback(() => {
    play.current?.bus.cancel();
    play.current = null;
  }, []);

  // Plays bars [fromBar, fromBar + bars) of the piece; acts add the drum
  // and cymbal on every beat 1 (and a cheer at the end of a right act).
  const startPlay = useCallback(
    (kind: Play["kind"], fromBar = 0, bars = arr.bars, extras?: (bus: CircusBus, a0: number) => void) => {
      stopPlay();
      unlockNoteAudio();
      const c = getAudioContext();
      const lead = 0.15;
      let bus: CircusBus | null = null;
      let a0 = 0;
      if (c) {
        if (c.state !== "running") c.resume().catch(() => {});
        bus = new CircusBus(c);
        a0 = c.currentTime + lead;
        const from = fromBar * arr.barSeconds;
        const to = (fromBar + bars) * arr.barSeconds;
        bus.notes(arr.events, a0, from, to);
        if (kind === "act") for (let b = 0; b < bars; b++) bus.drum(a0 + b * arr.barSeconds, 0.8);
        extras?.(bus, a0);
      }
      play.current = { kind, bus: bus ?? ({ cancel() {} } as unknown as CircusBus), t0: performance.now() + lead * 1000, a0, arr, fromBar, bars };
      setTick(null);
    },
    [arr, stopPlay]
  );

  // The page clock drives the visuals (bar, beat), so they always move on
  // even if the audio clock stalls; the audio was scheduled to the same
  // moment.
  const onEnd = useRef<() => void>(() => {});
  useEffect(() => {
    let raf = 0;
    let last = "";
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const p = play.current;
      if (!p) return;
      const mt = (performance.now() - p.t0) / 1000;
      if (mt >= p.bars * p.arr.barSeconds) {
        play.current = null;
        setTick(null);
        onEnd.current();
        return;
      }
      if (mt < 0) return;
      const bar = Math.floor(mt / p.arr.barSeconds) + p.fromBar;
      const beat = Math.min(p.arr.felt - 1, Math.floor((mt % p.arr.barSeconds) / p.arr.beatSeconds));
      const key = `${bar}.${beat}`;
      if (key !== last) {
        last = key;
        setTick({ bar, beat });
      }
      moveActors.current(mt, p);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  

  // --- a round --------------------------------------------------------------------

  const startRound = useCallback(() => {
    setPicked(null);
    setOutcome(null);
    setActDone(false);
    setListened(false);
    setStage(null);
    setPhase("listen");
    setHits([]);
    setOffTaps(0);
    setFindDone(false);
    findHits.current = [];
  }, []);

  // Start the music when a round begins.
  const roundKey = `${idx}-${rounds.length}-${rounds[0]?.piece.id}`;
  const started = useRef("");
  useEffect(
    () => () => {
      stopPlay();
      started.current = "";
    },
    [stopPlay]
  );
  useEffect(() => {
    if (phase !== "listen" || paused || started.current === roundKey) return;
    started.current = roundKey;
    const ones = beatOnes(arr);
    findHits.current = ones.map(() => false);
    setHits(ones.map(() => null));
    startPlay(find ? "find" : "listen");
    setTimeLeft(settings.timed && !find ? Math.ceil(arr.seconds + ANSWER_GRACE) : null);
  }, [phase, paused, roundKey, arr, find, startPlay, settings.timed]);

  // The act: right = the act in time for 4 bars, then a cheer. Wrong (or
  // time up): the act tries the chosen metre for 2 bars, stumbles, then
  // shows the right one for 4 bars.
  const actStart = useRef(0);
  const runAct = useCallback(
    (o: Outcome) => {
      const bs = arr.barSeconds;
      if (o === "right") {
        const bars = Math.min(4, arr.bars);
        startPlay("act", 0, bars, (bus, a0) => bus.cheer(a0 + bars * bs - 0.2, 1.8));
        setStage("show");
      } else {
        const tryBars = o === "timeout" ? 0 : 2;
        const bars = Math.min(arr.bars, tryBars + 1 + 4);
        startPlay("act", 0, bars, (bus, a0) => {
          if (tryBars) bus.stumble(a0 + tryBars * bs);
          bus.cheer(a0 + bars * bs - 0.2, 1.2);
        });
        setStage(tryBars ? "try" : "show");
      }
      actStart.current = performance.now();
    },
    [arr, startPlay]
  );

  const answer = (a: Answer) => {
    if (phase !== "listen" || paused || picked !== null) return;
    const ok = String(a) === String(round.answer);
    setPicked(a);
    setOutcome(ok ? "right" : "wrong");
    playFeedback(ok ? "correct" : "wrong");
    if (ok) setRight((r) => r + 1); // counted as soon as it is judged
    setFinished((f) => f + 1);
    setTimeLeft(null);
    setPhase("act");
    runAct(ok ? "right" : "wrong");
  };

  // Time's up (Timed).
  useEffect(() => {
    if (timeLeft === null || phase !== "listen" || paused) return;
    if (timeLeft <= 0) {
      setOutcome("timeout");
      setFinished((f) => f + 1);
      setTimeLeft(null);
      playFeedback("wrong");
      setPhase("act");
      runAct("timeout");
      return;
    }
    const t = window.setTimeout(() => setTimeLeft((s) => (s === null ? null : s - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [timeLeft, phase, paused, runAct]);

  // Wrong act: switch from trying to stumbling to showing as the bars pass.
  useEffect(() => {
    if (phase !== "act" || !tick || outcome === "right" || outcome === "timeout") return;
    if (tick.bar === 2 && stage === "try") setStage("stumble");
    if (tick.bar >= 3 && stage === "stumble") setStage("show");
  }, [tick, phase, outcome, stage]);

  onEnd.current = () => {
    if (phase === "listen" && !find) setListened(true);
    if (phase === "act") {
      setActDone(true);
      setStage("cheer");
    }
    if (phase === "listen" && find) {
      // the piece is over: the beats not tapped are misses
      const total = findHits.current.length;
      const perfect = hits.filter((x) => x === "perfect").length;
      const good = hits.filter((x) => x === "good").length;
      totals.current = { perfect: totals.current.perfect + perfect, good: totals.current.good + good, total: totals.current.total + total, off: totals.current.off + offTaps };
      setFinished((f) => f + 1);
      setFindDone(true);
    }
  };

  const next = () => {
    stopPlay();
    if (idx + 1 >= rounds.length) {
      setPhase("summary");
      return;
    }
    setIdx((i) => i + 1);
    startRound();
  };

  const hearAgain = () => {
    if (phase === "listen" && !paused && !find) {
      setListened(false);
      startPlay("listen");
    }
  };

  // --- Find Beat 1 taps ---------------------------------------------------------------

  const tapDrum = (timeStamp: number) => {
    if (!find || phase !== "listen" || paused || findDone) return;
    const p = play.current;
    const c = getAudioContext();
    if (!p || p.kind !== "find") return;
    // The tap's time on the piece, the device delay taken off: from the
    // audio clock when it runs, else from the page clock.
    const rel = c && c.state === "running" && p.a0 > 0 ? tapTime(c, timeStamp, delayMs) - p.a0 : (performance.now() - p.t0) / 1000 - delayMs / 1000;
    const ones = beatOnes(p.arr);
    const win = beatOneWindow(level, p.arr.beatSeconds);
    const r = judgeBeatOne(rel, ones, win, findHits.current, p.arr.seconds);
    if (r.kind === "ignore") {
      playDrumTap("good");
      return;
    }
    if (r.kind === "off") {
      playDrumTap("off");
      setOffTaps((n) => n + 1);
      setStreak(0);
      setPoints((s) => Math.max(0, s + POINTS.off));
      setPop({ text: "Not a 1!", color: "#E0772E", key: Date.now() });
      return;
    }
    findHits.current[r.index] = true;
    setHits((hs) => hs.map((x, i) => (i === r.index ? r.rating : x)));
    playDrumTap(r.rating);
    setTapFlash((k) => k + 1);
    setStreak((s) => s + 1);
    setPoints((s) => s + POINTS[r.rating]);
    setPop({ text: r.rating === "perfect" ? `Perfect! +${POINTS.perfect}` : `Good! +${POINTS.good}`, color: r.rating === "perfect" ? "#1F8A47" : "#3B6FD8", key: Date.now() });
  };

  // --- pause / exit / keys --------------------------------------------------------------

  const pause = () => {
    if (phase === "summary" || paused) return;
    stopPlay();
    setPaused(true);
  };
  const resume = () => {
    setPaused(false);
    // the music starts the round's part again
    if (phase === "listen") {
      if (find) {
        findHits.current = findHits.current.map(() => false);
        setHits((hs) => hs.map(() => null));
        setOffTaps(0);
        if (!findDone) startPlay("find");
      } else startPlay("listen");
    } else if (phase === "act" && !actDone && outcome) runAct(outcome);
  };

  const exit = useGameExit({
    pause: () => {
      if (!paused && phase !== "summary") stopPlay();
    },
    resume: () => {
      if (!paused) resume();
    },
    inRun: () => phase !== "summary",
  });

  const buttons = answersFor(mode, level);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (exit.askingRef.current || calibrating) return;
      if (e.key === "Escape" || e.key === "p" || e.key === "P") {
        e.preventDefault();
        if (paused) resume();
        else pause();
        return;
      }
      if (paused) return;
      if (find && (e.key === " " || e.key === "Enter")) {
        e.preventDefault();
        if (!e.repeat) {
          if (findDone) next();
          else tapDrum(e.timeStamp);
        }
        return;
      }
      const n = Number(e.key);
      if (phase === "listen" && n >= 1 && n <= buttons.length) answer(buttons[n - 1]);
      if (phase === "act" && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        next();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const playAgain = () => {
    stopPlay();
    rng.current = mulberry32((Date.now() ^ 0x77) >>> 0);
    setRounds(makeRounds(mode, level, settings.rounds, rng.current));
    setIdx(0);
    setRight(0);
    setFinished(0);
    setPoints(0);
    setStreak(0);
    totals.current = { perfect: 0, good: 0, total: 0, off: 0 };
    started.current = "";
    startRound();
  };

  // --- the act's movement (page clock, no React renders) -------------------------------------

  const actFelt: Felt = stage === "try" && picked !== null ? answerFelt(picked) : felt;
  const actKind: "march" | "waltz" = actFelt === 3 ? "waltz" : "march";
  const actors = find ? 0 : phase === "act" ? 4 : 1;
  const moveActors = useRef<(mt: number, p: Play) => void>(() => {});
  moveActors.current = (mt, p) => {
    if (p.kind !== "act") return;
    const bs = p.arr.beatSeconds;
    const gb = mt / bs; // beats since the act began
    const beatIdx = Math.floor(gb);
    const phaseIn = gb - beatIdx;
    const f = actFelt;
    const strong = beatIdx % f === 0;
    const frozen = stage === "stumble" || stage === "cheer";
    const { ring, ph, pw } = L;
    actorRefs.current.forEach((el, i) => {
      if (!el) return;
      let x = 0;
      let y = 0;
      let rot = 0;
      let sc = 1;
      if (actKind === "march") {
        const gap = Math.min(pw * 0.95, (ring.rx * 1.3) / 4);
        const travel = ring.rx * 0.35;
        const progress = frozen ? 0.5 : Math.min(1, mt / (p.bars * p.arr.barSeconds));
        x = ring.cx - ring.rx * 0.78 + i * gap + travel * progress;
        y = ring.cy + (i % 2 ? 8 : -6);
        if (!frozen) {
          const lift = Math.sin(Math.PI * phaseIn);
          y -= lift * ph * (strong ? 0.16 : 0.07);
          // the strong step lands with a stomp (a squash)
          if (strong && phaseIn < 0.15) sc = 1 - (0.15 - phaseIn) * 0.8;
          rot = (beatIdx % 2 ? -1 : 1) * 3;
        }
      } else {
        // couples on the 1-2-3 circle: half a turn every 2 bars
        const couple = Math.floor(i / 2);
        const partner = i % 2;
        const orx = ring.rx * 0.5;
        const ory = ring.ry * 0.55;
        const a = Math.PI * 0.6 + couple * Math.PI + (frozen ? 0 : (gb / (f * 2)) * Math.PI);
        x = ring.cx + Math.cos(a) * orx + (partner ? 1 : -1) * pw * 0.28;
        y = ring.cy + Math.sin(a) * ory;
        if (!frozen) {
          // a dip on 1, rising on 2 and 3
          y += (strong ? Math.sin(Math.PI * phaseIn) : -Math.sin(Math.PI * phaseIn) * 0.4) * ph * 0.06;
          rot = Math.sin(gb * ((Math.PI * 2) / f)) * 7 * (partner ? -1 : 1);
        }
      }
      el.style.transform = `translate(${(x - pw / 2).toFixed(1)}px, ${(y - ph * 0.93).toFixed(1)}px) rotate(${rot.toFixed(1)}deg) scale(${sc.toFixed(3)}, ${(2 - sc).toFixed(3)})`;
    });
  };

  // --- what shows -----------------------------------------------------------------------

  const total = rounds.length;
  const bar1 = tick?.beat === 0;
  const musicBar = tick?.bar ?? -1;
  const demo = find && musicBar >= 0 && musicBar < DEMO_BARS;
  const drumLit = find ? demo && bar1 : !!tick && bar1;
  const scoreLabel = find ? `⭐ ${points.toLocaleString("en-US")}` : `✓ ${right}`;
  const findAcc = timingAccuracy(totals.current.perfect, totals.current.good, totals.current.total, totals.current.off);
  const stars = find ? (findAcc >= 0.85 ? 3 : findAcc >= 0.6 ? 2 : findAcc >= 0.3 ? 1 : 0) : starsFor(accuracy(right, finished));

  // The act's count row: during "try", the chosen (wrong) counting.
  const g = tick ? tick.bar * felt + tick.beat : -1; // beats since the act began
  const countLit: [number, number] | null = tick ? [Math.floor(g / actFelt) % 2, g % actFelt] : null;

  const puppetState: State = actKind === "march" ? (stage === "stumble" ? "bump" : stage === "cheer" ? "happy" : "run") : stage === "stumble" ? "bump" : stage === "cheer" ? "happy" : "idle";

  const actorStyle = (i: number): CSSProperties => ({ position: "absolute", left: 0, top: 0, width: L.pw, height: L.ph, zIndex: 2 + (i % 2), willChange: "transform", transform: initialTransform(i) });
  function initialTransform(i: number) {
    const { ring, pw, ph } = L;
    if (actKind === "march") {
      const gap = Math.min(pw * 0.95, (ring.rx * 1.3) / 4);
      return `translate(${ring.cx - ring.rx * 0.78 + i * gap - pw / 2}px, ${ring.cy + (i % 2 ? 8 : -6) - ph * 0.93}px)`;
    }
    const a = Math.PI * 0.6 + Math.floor(i / 2) * Math.PI;
    return `translate(${ring.cx + Math.cos(a) * ring.rx * 0.5 + (i % 2 ? 1 : -1) * pw * 0.28 - pw / 2}px, ${ring.cy + Math.sin(a) * ring.ry * 0.55 - ph * 0.93}px)`;
  }

  const banner = (() => {
    if (phase !== "act" || !outcome) return null;
    if (outcome === "right") return { color: "#2E9D57", text: `✓ Right! ${rightLine(mode, round.piece.metre)}` };
    const tried = picked === null ? "That" : mode === "conductor" ? `Conducting in ${answerFelt(picked)}` : answerName(picked).replace(/^a /, "A ");
    if (stage === "try") return { color: "#7C6BC9", text: picked === null ? "" : mode === "conductor" ? `Let's conduct in ${answerFelt(picked)}…` : `Let's try ${answerName(picked)}…` };
    if (stage === "stumble") return { color: "#E0772E", text: `Oops! ${tried} doesn't fit this music` };
    return { color: outcome === "timeout" ? "#E0772E" : "#3B6FD8", text: `${outcome === "timeout" ? "Time's up! " : ""}${rightLine(mode, round.piece.metre)}` };
  })();

  const question =
    mode === "march-waltz" ? (
      <>
        Listen to the band! Is it a <b style={{ color: "#3B5CC4" }}>March</b> or a <b style={{ color: "#C2408A" }}>Waltz</b>?
      </>
    ) : mode === "count" ? (
      <>Listen! How many beats in each bar: 2, 3 or 4?</>
    ) : (
      <>Listen! Which way should the conductor beat time?</>
    );

  // --- render ----------------------------------------------------------------------------

  const chip = (extra?: CSSProperties): CSSProperties => ({
    background: "rgba(255,255,255,0.94)",
    borderRadius: 999,
    padding: L.compact ? "6px 12px" : "9px 18px",
    fontWeight: 900,
    fontSize: L.font,
    color: INK,
    whiteSpace: "nowrap",
    boxShadow: "0 3px 0 rgba(0,0,0,0.15)",
    ...extra,
  });

  const playing = !!tick;
  const listenProgress = phase === "listen" && !find;

  return (
    <main data-metre={round.piece.metre} data-phase={phase} style={{ position: "fixed", inset: 0, overflow: "hidden", background: "#2B2150", color: INK, touchAction: "manipulation", userSelect: "none", WebkitUserSelect: "none" }}>
      <BigTop w={w} h={h} valY={L.valY} ring={L.ring} cheer={stage === "cheer" || (phase === "act" && outcome === "right" && tick) ? (tick?.beat ?? 0) + 1 : 0} compact={compact} />

      {/* top bar */}
      <div style={{ position: "absolute", top: compact ? 8 : 12, left: L.pad, right: L.pad, display: "flex", alignItems: "center", gap: compact ? 8 : 12, zIndex: 8 }}>
        <div style={chip({ background: GOLD })}>🎪 {L.narrow && mode === "march-waltz" ? "March/Waltz" : MODES[mode].label}</div>
        <LevelChip
          options={levelOptions(LEVELS)}
          value={level}
          onChange={onLevel}
          inRound={() => phase !== "summary" && (idx > 0 || phase === "act" || finished > 0)}
          pause={() => {
            if (!paused && phase !== "summary") stopPlay();
          }}
          resume={() => {
            if (!paused) resume();
          }}
          compact={compact}
          fontSize={L.font}
        />
        <div style={chip()}>
          {find ? "Piece" : "Round"} {Math.min(idx + 1, total)} of {total}
        </div>
        <div style={chip({ color: "#1F7A40" })}>{scoreLabel}</div>
        {timeLeft !== null && <div style={chip({ color: timeLeft <= 5 ? RED : INK })}>⏱ {Math.max(0, timeLeft)}</div>}
        {find && streak >= 2 && !L.narrow && <div style={chip({ background: "#4E3F98", color: "#fff" })}>🔥 {streak}</div>}
        <div style={{ flex: 1 }} />
        <PauseButton onClick={pause} compact={compact} />
        <ExitButton onClick={exit.ask} compact={compact} />
      </div>

      {/* LISTEN: the ringmaster, the drum, the answers */}
      {phase === "listen" && !find && (
        <>
          <div style={{ position: "absolute", top: L.valY + (compact ? 22 : 40), left: 0, right: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: compact ? 6 : 10, zIndex: 5 }}>
            <div style={chip({ fontSize: L.font + (compact ? 0 : 2), padding: compact ? "7px 16px" : "10px 22px" })}>
              {playing ? `🎵 Playing… bar ${Math.min(arr.bars, (tick?.bar ?? 0) + 1)} of ${arr.bars}` : listened ? "🎵 Ready when you are!" : "🎵 Get ready…"}
            </div>
            <div style={{ width: compact ? 240 : 380, height: compact ? 12 : 18, borderRadius: 99, background: "rgba(255,255,255,0.35)", overflow: "hidden" }}>
              <div style={{ width: `${listened ? 100 : (Math.max(0, tick?.bar ?? 0) / arr.bars) * 100 + (tick ? 100 / arr.bars / 2 : 0)}%`, height: "100%", borderRadius: 99, background: GOLD, transition: "width .3s linear" }} />
            </div>
          </div>
          <Actor c={cast[0]} x={L.ring.cx - L.ring.rx * 0.45} y={L.ring.cy} ph={L.ph * 1.05} pw={L.pw * 1.05} state="idle" reaction={tick && bar1 ? { state: "hop", key: musicBar } : undefined} />
          <div style={{ position: "absolute", left: L.ring.cx - L.ring.rx * 0.45 + L.pw * 0.45, top: L.ring.cy - L.ph * (compact ? 0.8 : 0.98), zIndex: 6 }}>
            <Bubble compact={compact} maxW={compact ? 280 : L.portrait ? 380 : 440}>
              {question}
            </Bubble>
          </div>
          <Drum x={L.ring.cx + L.ring.rx * 0.52} y={L.ring.cy - 6} size={compact ? 84 : L.portrait ? 120 : 140} flash={musicBar} lit={drumLit} />
          <AnswerBar L={L} mode={mode} answers={buttons} onAnswer={answer} onHear={hearAgain} pulse={listened} beatSec={arr.beatSeconds} disabled={paused} />
        </>
      )}

      {/* ACT */}
      {phase === "act" && (
        <>
          <div style={{ position: "absolute", top: L.valY + (compact ? 4 : 16), left: 0, right: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: compact ? 8 : 14, zIndex: 6, pointerEvents: "none" }}>
            {banner && (
              <div key={banner.text} className="rc-in">
                <Banner compact={compact} color={banner.color}>
                  {banner.text}
                </Banner>
              </div>
            )}
            {settings.counting && stage !== "stumble" && <CountRow felt={actFelt} lit={countLit} cell={L.cell} wrong={stage === "try"} />}
          </div>
          {mode === "conductor" && (
            <div style={{ position: "absolute", left: L.pad, top: L.ring.cy - L.ring.ry - L.ph * 1.15, zIndex: 4, background: "rgba(255,255,255,0.9)", borderRadius: 20, padding: 8 }}>
              <Pattern felt={actFelt} size={compact ? 110 : 170} seconds={actFelt * arr.beatSeconds} />
            </div>
          )}
          {Array.from({ length: actors }, (_, i) => (
            <div key={`${actKind}-${i}`} ref={(el) => { actorRefs.current[i] = el; }} style={actorStyle(i)}>
              <div style={{ width: "100%", height: "100%", transform: actKind === "waltz" && i % 2 ? "scaleX(-1)" : undefined }}>
                <SvgPuppet choice={cast[i % cast.length]} state={puppetState} style={{ width: "100%", height: "100%" }} />
              </div>
            </div>
          ))}
          <Drum x={L.ring.cx + L.ring.rx * 0.74} y={L.ring.cy - 4} size={compact ? 62 : 100} flash={musicBar} lit={drumLit} />
          {(actDone || stage === "show" || stage === "cheer") && (
            <button type="button" onClick={next} style={{ ...bigButton("#5BBE7E", "#2F8150", compact), position: "absolute", right: L.pad, bottom: L.pad, zIndex: 9, padding: compact ? "0 26px" : "0 40px", height: compact ? 58 : 84 }}>
              {idx + 1 >= total ? "Finish ▶" : "Next ▶"}
            </button>
          )}
        </>
      )}

      {/* FIND BEAT 1 */}
      {find && phase === "listen" && (
        <FindBeat
          L={L}
          arr={arr}
          tick={tick}
          hits={hits}
          demo={demo}
          drumLit={drumLit}
          tapFlash={tapFlash}
          pop={pop}
          cast={cast}
          onTap={(e) => {
            e.preventDefault();
            tapDrum(e.timeStamp);
          }}
          done={findDone}
          offTaps={offTaps}
          onNext={next}
          last={idx + 1 >= total}
          onTiming={() => {
            stopPlay();
            setPaused(true);
            setCalibrating(true);
          }}
        />
      )}

      {phase === "summary" && (
        <Panel title={stars >= 3 ? "What a show!" : stars >= 2 ? "Great act!" : "Good practice!"} compact={compact}>
          <div style={{ display: "flex", justifyContent: "center" }}>
            <Stars n={stars} size={compact ? 34 : 46} />
          </div>
          {find ? (
            <>
              <div style={{ fontSize: compact ? "1.5rem" : "2rem", fontWeight: 900 }}>{points.toLocaleString("en-US")} points</div>
              <div style={{ fontWeight: 800, opacity: 0.75 }}>
                {totals.current.perfect + totals.current.good} of {totals.current.total} beat 1s found ({totals.current.perfect} perfect)
              </div>
            </>
          ) : (
            <>
              <div style={{ fontSize: compact ? "1.5rem" : "2rem", fontWeight: 900 }}>{Math.round(accuracy(right, finished) * 100)}%</div>
              <div style={{ fontWeight: 800, opacity: 0.75 }}>
                {right} of {finished} right the first time
              </div>
            </>
          )}
          <button type="button" onClick={playAgain} style={{ ...bigButton("#67C687", "#3E9160", compact), width: "100%" }}>
            Play again
          </button>
          <button type="button" onClick={onSettings} style={{ ...bigButton("#FFFFFF", "#E0D6C6", compact, INK), width: "100%" }}>
            Change level or game
          </button>
        </Panel>
      )}
      {paused && !calibrating && (
        <Panel title="Paused" compact={compact}>
          <button type="button" onClick={resume} style={{ ...bigButton("#67C687", "#3E9160", compact), width: "100%" }}>
            Back to the show
          </button>
          <button type="button" onClick={onSettings} style={{ ...bigButton("#FFFFFF", "#E0D6C6", compact, INK), width: "100%" }}>
            Change level or game
          </button>
        </Panel>
      )}
      {calibrating && (
        <div style={{ position: "fixed", inset: 0, zIndex: 60 }}>
          <Calibration
            previousMs={loadCalibration()}
            onDone={(ms) => {
              setDelayMs(ms);
              setCalibrating(false);
              setPaused(true);
            }}
            onCancel={() => {
              setCalibrating(false);
              setPaused(true);
            }}
          />
        </div>
      )}
      {exit.asking && <LeaveConfirm onStay={exit.stay} onLeave={exit.leave} />}
      {phonePortrait && <RotateDeviceOverlay />}
      <style>{CIRCUS_CSS}</style>
    </main>
  );
}

function Actor({ c, x, y, ph, pw, state, flip = false, reaction }: { c: CharacterChoice; x: number; y: number; ph: number; pw: number; state: State; flip?: boolean; reaction?: { state: State; key: number } }) {
  return (
    <div style={{ position: "absolute", left: x - pw / 2, top: y - ph * 0.93, width: pw, height: ph, zIndex: 2, transform: flip ? "scaleX(-1)" : undefined, pointerEvents: "none" }}>
      <SvgPuppet choice={c} state={state} reaction={reaction} style={{ width: "100%", height: "100%" }} />
    </div>
  );
}

function AnswerBar({ L, mode, answers, onAnswer, onHear, pulse, beatSec, disabled }: { L: Layout; mode: CircusSettings["mode"]; answers: Answer[]; onAnswer: (a: Answer) => void; onHear: () => void; pulse: boolean; beatSec: number; disabled: boolean }) {
  const { compact, btnH, pad } = L;
  const colorsFor = (a: Answer): [string, string] => (a === "march" || a === 2 ? ["#3B6FD8", "#22479C"] : a === "waltz" || a === 3 ? ["#D04E98", "#93276A"] : ["#E58A2E", "#A85A12"]);
  const dot = compact ? 20 : 30;
  return (
    <div style={{ position: "absolute", left: pad, right: pad, bottom: pad, display: "flex", gap: compact ? 12 : 20, zIndex: 7 }}>
      <button type="button" aria-label="Hear it again" onClick={onHear} disabled={disabled} className={pulse ? "rc-pulse" : undefined} style={{ ...bigButton("#7C6BC9", "#4E3F98", compact), height: btnH, width: compact ? 74 : 112, fontSize: compact ? 28 : 40, padding: 0, flex: "0 0 auto" }}>
        🔊
      </button>
      {answers.map((a, i) => {
        const [bg, sh] = colorsFor(a);
        const f = answerFelt(a);
        const label = a === "march" ? "March" : a === "waltz" ? "Waltz" : mode === "conductor" ? `In ${a}` : String(a);
        return (
          <button
            key={String(a)}
            type="button"
            disabled={disabled}
            aria-label={`${label}${mode === "march-waltz" ? `, ${f} beats` : " beats"} (key ${i + 1})`}
            onClick={() => onAnswer(a)}
            style={{ ...bigButton(bg, sh, compact), height: btnH, flex: 1, minWidth: 0, gap: compact ? 10 : 16, padding: "0 8px" }}
          >
            {mode === "conductor" ? (
              <>
                <span style={{ background: "rgba(255,255,255,0.92)", borderRadius: 14, padding: 3, display: "grid" }}>
                  <Pattern felt={f} size={L.portrait ? btnH * 0.62 : btnH - (compact ? 14 : 22)} seconds={f * beatSec} numbers={!compact} />
                </span>
                <span style={{ whiteSpace: "nowrap" }}>{label}</span>
              </>
            ) : (
              <>
                <span style={{ fontSize: mode === "count" ? (compact ? 34 : 50) : undefined }}>{label}</span>
                <Dots n={f} size={dot} />
              </>
            )}
          </button>
        );
      })}
      <style>{`.rc-pulse { animation: rc-pulse 1.2s ease-in-out infinite } @keyframes rc-pulse { 50% { transform: scale(1.07) } }`}</style>
    </div>
  );
}

function FindBeat({
  L,
  arr,
  tick,
  hits,
  demo,
  drumLit,
  tapFlash,
  pop,
  cast,
  onTap,
  done,
  offTaps,
  onNext,
  last,
  onTiming,
}: {
  L: Layout;
  arr: Arranged;
  tick: { bar: number; beat: number } | null;
  hits: ("perfect" | "good" | null)[];
  demo: boolean;
  drumLit: boolean;
  tapFlash: number;
  pop: { text: string; color: string; key: number } | null;
  cast: CharacterChoice[];
  onTap: (e: React.PointerEvent) => void;
  done: boolean;
  offTaps: number;
  onNext: () => void;
  last: boolean;
  onTiming: () => void;
}) {
  const { w, h, compact, ring, topH, pad } = L;
  const cx = w / 2;
  const counted = arr.bars - DEMO_BARS;
  const trackW = Math.min(w * (L.portrait ? 0.92 : 0.8), 900);
  const trackH = compact ? 62 : 92;
  const trackY = topH + (compact ? 6 : 18);
  const drumSize = compact ? Math.min(h * 0.27, 112) : L.portrait ? Math.min(w * 0.3, 240) : Math.min(h * 0.25, 220);
  const playBar = tick ? tick.bar - DEMO_BARS + tick.beat / arr.felt : -1;
  const found = hits.filter(Boolean).length;
  const tip = done ? null : !tick ? "Get ready…" : demo ? "Watch: BOOM on every 1!" : "Your turn! Tap the drum on every 1";
  const lastPop = pop && Date.now() - pop.key < 900 ? pop : null;
  return (
    <>
      <div style={{ position: "absolute", left: cx - trackW / 2, top: trackY, width: trackW, height: trackH, background: "rgba(255,255,255,0.95)", borderRadius: 18, zIndex: 4, boxShadow: "0 4px 0 rgba(0,0,0,0.2)" }} aria-label={`${found} of ${counted} beat 1s found`}>
        {Array.from({ length: counted }, (_, b) => (
          <div key={b} style={{ position: "absolute", left: `${(b / counted) * 100}%`, width: `${100 / counted}%`, top: 0, bottom: 0, borderLeft: b ? `3px solid ${INK}` : "none" }}>
            {Array.from({ length: arr.felt }, (_, k) => {
              const big = k === 0;
              const d = big ? trackH * 0.58 : trackH * 0.24;
              const hit = big ? hits[b] : null;
              const missed = big && !hit && (done || playBar > b + 0.5);
              return (
                <div
                  key={k}
                  style={{
                    position: "absolute",
                    left: `${((k + 0.5) / arr.felt) * 100}%`,
                    top: "50%",
                    width: d,
                    height: d,
                    transform: "translate(-50%,-50%)",
                    borderRadius: "50%",
                    background: hit === "perfect" ? "#2E9D57" : hit === "good" ? "#3B6FD8" : missed ? "#D9D2E6" : big ? GOLD : "#CFC6E6",
                    border: big ? `3px solid ${INK}` : "none",
                    display: "grid",
                    placeItems: "center",
                    color: hit ? "#fff" : missed ? "#8A80A0" : RED,
                    fontWeight: 900,
                    fontSize: d * 0.56,
                  }}
                >
                  {big ? (hit ? "✓" : missed ? "–" : "1") : ""}
                </div>
              );
            })}
          </div>
        ))}
        {playBar >= 0 && playBar <= counted && <div style={{ position: "absolute", left: `${(playBar / counted) * 100}%`, top: -6, bottom: -6, width: 5, borderRadius: 3, background: RED }} />}
      </div>
      {tip && (
        <div style={{ position: "absolute", top: trackY + trackH + (compact ? 6 : 14), left: cx, transform: "translateX(-50%)", zIndex: 4 }}>
          <span style={{ display: "inline-block", background: demo ? GOLD : "rgba(255,255,255,0.94)", borderRadius: 999, padding: compact ? "6px 16px" : "9px 22px", fontWeight: 900, fontSize: compact ? 18 : 24, whiteSpace: "nowrap" }}>{tip}</span>
        </div>
      )}
      <Actor c={cast[0]} x={cx - drumSize * 1.35} y={ring.cy} ph={L.ph} pw={L.pw} state="idle" reaction={tapFlash ? { state: "happy", key: tapFlash } : undefined} />
      <Actor c={cast[1]} x={cx + drumSize * 1.35} y={ring.cy} ph={L.ph} pw={L.pw} state="idle" reaction={drumLit && tick ? { state: "hop", key: tick.bar } : undefined} flip />
      <Drum x={cx} y={ring.cy - 2} size={drumSize} flash={drumLit ? (tick?.bar ?? 0) : 1000 + tapFlash} lit={drumLit || (!!lastPop && lastPop.color !== "#E0772E")} onTap={onTap} ariaLabel="The big drum: tap on every beat 1 (or press Space)" />
      {lastPop && (
        <div key={lastPop.key} className="rc-pop" style={{ position: "absolute", left: L.portrait ? cx - 180 : cx + drumSize * (compact ? 1.7 : 0.8), width: L.portrait ? 360 : undefined, textAlign: "center", top: ring.cy - drumSize * (compact ? 0.75 : L.portrait ? 1.75 : 1.45), fontWeight: 900, fontSize: compact ? 24 : 38, color: "#fff", textShadow: `0 3px 0 ${lastPop.color}, 0 0 8px ${lastPop.color}`, zIndex: 6, whiteSpace: "nowrap", pointerEvents: "none" }}>
          {lastPop.text}
        </div>
      )}
      {!tick && !done && (
        <button type="button" onClick={onTiming} style={{ position: "absolute", left: pad, bottom: pad, zIndex: 7, border: "none", borderRadius: 999, padding: compact ? "12px 18px" : "16px 24px", fontWeight: 900, fontSize: compact ? 16 : 20, background: "rgba(255,255,255,0.94)", color: INK, cursor: "pointer" }}>
          ⏱ Timing
        </button>
      )}
      {done && (
        <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", zIndex: 9, background: "rgba(20,12,40,0.35)" }}>
          <div className="rc-in" style={{ background: "#FFF8EC", borderRadius: 26, padding: compact ? "14px 22px" : "24px 34px", textAlign: "center", boxShadow: "0 8px 0 rgba(0,0,0,0.25)", display: "flex", flexDirection: "column", gap: compact ? 8 : 12, alignItems: "center" }}>
            <div style={{ fontWeight: 900, fontSize: compact ? 24 : 34 }}>
              {found} of {counted} beat 1s!
            </div>
            <div style={{ fontWeight: 800, fontSize: compact ? 16 : 20, opacity: 0.75 }}>{offTaps ? `${offTaps} tap${offTaps === 1 ? "" : "s"} not on a 1` : "No extra taps. Brilliant!"}</div>
            <button type="button" onClick={onNext} style={{ ...bigButton("#5BBE7E", "#2F8150", compact), padding: compact ? "0 30px" : "0 44px", height: compact ? 56 : 76 }}>
              {last ? "Finish ▶" : "Next piece ▶"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function Panel({ title, children, compact }: { title: string; children: ReactNode; compact: boolean }) {
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 40, display: "grid", placeItems: "center", background: "rgba(20,12,40,0.55)", padding: 16 }}>
      <div style={{ width: "min(420px, 100%)", background: "#FFF8EC", borderRadius: 26, padding: compact ? "16px 20px" : "26px 28px", display: "flex", flexDirection: "column", gap: compact ? 8 : 12, textAlign: "center", boxShadow: "0 8px 0 rgba(0,0,0,0.25)", maxHeight: "100%", overflow: "auto" }}>
        <div style={{ fontWeight: 900, fontSize: compact ? "1.4rem" : "1.9rem" }}>{title}</div>
        {children}
      </div>
    </div>
  );
}

function bigButton(bg: string, shadow: string, compact: boolean, color = "#fff"): CSSProperties {
  return {
    border: "none",
    borderRadius: compact ? 20 : 28,
    background: bg,
    boxShadow: `0 ${compact ? 5 : 7}px 0 ${shadow}`,
    color,
    fontWeight: 900,
    fontSize: compact ? 22 : 32,
    minHeight: compact ? 54 : 66,
    padding: "0 18px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    cursor: "pointer",
    touchAction: "manipulation",
  };
}
