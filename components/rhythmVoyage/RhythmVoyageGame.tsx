"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import SvgPuppet from "@/components/characters/SvgPuppet";
import type { CharacterChoice } from "@/components/characters/choice";
import { CountInLights } from "@/components/CountInLights";
import { countNumberAt } from "@/lib/countIn";
import { ExitButton, LeaveConfirm, PauseButton, useGameExit } from "@/components/GameExit";
import { LevelChip, EASY_MEDIUM_HARD } from "@/components/LevelChip";
import { RotateDeviceOverlay, usePhonePortrait, useShortLandscape } from "@/components/RotateDevice";
import { tapTime } from "@/components/rhythmJump/beat";
import { getAudioContext, unlockNoteAudio } from "@/lib/playNote";
import {
  LEVEL_LABEL,
  MODES,
  MODE_LABEL,
  PLAY_ALONG_CYCLES,
  RHYTHMS,
  STOPS,
  accuracy,
  beatStarts,
  clampTempo,
  countInBeats,
  countInFor,
  cycleSeconds,
  hitWindows,
  hitsOf,
  isOpen,
  judgeTap,
  modeOpen,
  nameChoices,
  rhythmById,
  rhythmsAt,
  rhythmsUpTo,
  slowTempo,
  starsFor,
  stepSeconds,
  stopById,
  tempoRange,
  voices,
  type Level,
  type Mode,
  type Rating,
  type Rhythm,
  type StopId,
  type TapLane,
  type VoyageSettings,
} from "@/lib/rhythmVoyage/rhythms";
import { BACKING_VOICES } from "@/lib/rhythmVoyage/backing";
import { SOUNDS } from "@/lib/rhythmVoyage/sounds";
import { preloadSampleSets } from "@/lib/instrumentSamples";
import { isStamped, loadLastStop, loadPassport, saveLastStop, recordStars, stampCount, type Passport } from "@/lib/rhythmVoyage/passport";
import { Balloon, INK, InstrumentBadge, LAND, LEVEL_COLOUR, PassportIcon, StopStage } from "./art";
import { DUM, Notation, ORANGE, RhythmCircle, TAK, TAK_RING, type Mark } from "./Circle";
import { VoyageBus, playTap } from "./audio";
import { labelSize, mapLayout } from "@/lib/rhythmVoyage/mapLayout";
import { END_FADE, SLOW_CYCLES, extendLoop, layOut, nextOpenRhythm, playAlongPlan, scheduleSeg, takeOver, type Kind, type Seg, type TakeClock } from "./take";

// Rhythm Voyage, stage 1: a hot-air balloon visits the rhythms of the
// world. The map (choose a stop), the stage (Learn, Echo, Play Along, Name
// that Rhythm) and the passport (a stamp per rhythm mastered, saved on this
// device). Class mode is the projector view: big circle and words, no
// scoring, teacher keys (Space play/stop, + − tempo, L loop). Taps are
// judged on the audio clock with Rhythm Jump's windows and calibration.

const FONT = "var(--font-nunito), Nunito, system-ui, sans-serif";
const AR = "'Geeza Pro', 'Noto Naskh Arabic', 'Arial', sans-serif";
const BG = "linear-gradient(180deg, #CFEAFF 0%, #EAF6FF 45%, #FFF6E2 100%)";
const STAGE_BG = "linear-gradient(180deg, #FFE7C2 0%, #FFF8EC 100%)";
const GREEN = "#21A35A";

const CLASS_KIDS: CharacterChoice[] = [
  { kind: "girl", skin: 3, outfit: 3 },
  { kind: "fox", skin: 0, outfit: 0 },
  { kind: "boy", skin: 1, outfit: 2 },
  { kind: "cat", skin: 0, outfit: 0 },
  { kind: "note", skin: 0, outfit: 0 },
];

const fontFor = (r: Rhythm) => (r.originalLang === "ar" ? AR : FONT);

// ---- window size ---------------------------------------------------------------------------

function useSize() {
  const [size, setSize] = useState({ w: 1024, h: 768 });
  useEffect(() => {
    const f = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  return size;
}

// ---- a take: what is scheduled on the audio clock ------------------------------------------

// (the clock itself: ./take.ts)
interface Take extends TakeClock {
  // judging
  done: Map<number, boolean[]>; // cycle → hits judged
  ratings: Rating[];
  early: number; // Good hits before the beat
  late: number; // Good hits after it
  extras: number;
  lastMarks: Mark[];
  lastCycle: number;
  closed: Set<number>; // cycles whose misses are counted
}

interface View {
  phase: "idle" | "count" | "listen" | "yours" | "play" | "done";
  pos: number | null;
  count: number;
  beats?: number; // how many the count-in counts (its beat lights)
  cycle: number;
}
const IDLE: View = { phase: "idle", pos: null, count: 0, cycle: 0 };

// A finished round: Echo / Play Along / Name that Rhythm with stars, or a
// class round (no scores: how many times round it went).
type Result = { kind: "echo" | "play" | "name" | "class"; acc: number; stars: number; stamped: boolean; scored: boolean; cycles?: number };

// ---- small UI bits -------------------------------------------------------------------------

function Chip({ children, fs, style, onClick, label }: { children: ReactNode; fs: number; style?: CSSProperties; onClick?: () => void; label?: string }) {
  const s: CSSProperties = {
    height: Math.max(40, fs * 2.5),
    padding: `0 ${fs * 0.85}px`,
    borderRadius: 999,
    border: "none",
    background: "rgba(255,255,255,0.95)",
    color: INK,
    fontWeight: 900,
    fontSize: fs,
    display: "flex",
    alignItems: "center",
    gap: fs * 0.4,
    whiteSpace: "nowrap",
    boxShadow: "0 3px 0 rgba(43,39,69,0.15)",
    fontFamily: FONT,
    cursor: onClick ? "pointer" : undefined,
    ...style,
  };
  return onClick ? (
    <button type="button" onClick={onClick} aria-label={label} style={s}>
      {children}
    </button>
  ) : (
    <div style={s}>{children}</div>
  );
}

function Card({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <div style={{ background: "rgba(255,255,255,0.95)", borderRadius: 18, boxShadow: "0 4px 0 rgba(43,39,69,0.12)", padding: 14, boxSizing: "border-box", ...style }}>{children}</div>;
}

function BigButton({ children, onClick, fs, colour = GREEN, shade = "#147A40", style, disabled }: { children: ReactNode; onClick: () => void; fs: number; colour?: string; shade?: string; style?: CSSProperties; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{
        minHeight: Math.max(48, fs * 2.8),
        padding: `0 ${fs * 1.1}px`,
        borderRadius: 999,
        border: "none",
        background: disabled ? "#C9C4D8" : colour,
        color: "#fff",
        fontWeight: 900,
        fontSize: fs * 1.1,
        boxShadow: `0 ${fs * 0.3}px 0 ${disabled ? "#A9A4B8" : shade}`,
        cursor: disabled ? "default" : "pointer",
        fontFamily: FONT,
        whiteSpace: "nowrap",
        ...style,
      }}
    >
      {children}
    </button>
  );
}

function Puppet({ c, w, state = "idle", freezeAt }: { c: CharacterChoice; w: number; state?: "idle" | "happy" | "hop" | "sad"; freezeAt?: number }) {
  return <SvgPuppet choice={c} state={state} freezeAt={freezeAt} style={{ width: w, height: w * 1.25, display: "block" }} />;
}

// The Dum / Tak pads (one "Play" pad for a one-voice rhythm). Pointer-down
// for the quickest response.
function Pad({ lane, w, h, lit, onTap, one, say }: { lane: TapLane; w: number; h: number; lit: boolean; onTap: (lane: TapLane, ts: number) => void; one?: boolean; say: string }) {
  const d = lane === "low" && !one;
  const m = Math.min(w, h);
  const keyHint = one ? "F / J" : d ? "F" : "J";
  return (
    <button
      type="button"
      aria-label={one ? `Play (${say})` : d ? `Low drum (${say})` : `High drum (${say})`}
      onPointerDown={(e) => {
        e.preventDefault();
        onTap(lane, e.timeStamp);
      }}
      style={{
        width: w,
        height: h,
        borderRadius: m * 0.16,
        background: one ? "linear-gradient(180deg,#FFD08A,#F2A541)" : d ? "linear-gradient(180deg,#4A4488,#2E2A5A)" : "linear-gradient(180deg,#FFF3BF,#FFE07A)",
        border: `${Math.max(3, m * 0.03)}px solid ${one ? "#B86A00" : d ? "#17143A" : TAK_RING}`,
        boxShadow: lit ? `0 0 0 ${m * 0.05}px rgba(242,140,40,0.55)` : `0 ${m * 0.05}px 0 ${one ? "#9A5A00" : d ? "#141130" : "#B88A00"}`,
        transform: lit ? `translateY(${m * 0.03}px)` : undefined,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: m * 0.03,
        position: "relative",
        boxSizing: "border-box",
        cursor: "pointer",
        touchAction: "none",
        userSelect: "none",
        WebkitUserSelect: "none",
        fontFamily: FONT,
        padding: 0,
        transition: "transform 60ms, box-shadow 60ms",
      }}
    >
      <span style={{ width: m * (d ? 0.34 : 0.27), height: m * (d ? 0.34 : 0.27), borderRadius: "50%", background: d ? "#17143A" : "#FFFBEA", border: `${Math.max(2, m * 0.02)}px solid ${d ? "#8F88D8" : one ? "#B86A00" : TAK_RING}` }} />
      <span style={{ fontSize: m * 0.17, fontWeight: 900, color: d ? "#fff" : "#5A4300", letterSpacing: 1 }}>{say.toUpperCase()}</span>
      <span style={{ fontSize: Math.max(11, m * 0.075), fontWeight: 800, color: d ? "#B9B4E8" : "#8A6B00" }}>{one ? "tap the beat" : d ? "low · middle of the drum" : "high · edge of the drum"}</span>
      <span style={{ position: "absolute", top: m * 0.06, right: m * 0.07, fontSize: Math.max(10, m * 0.065), fontWeight: 900, padding: `1px ${m * 0.035}px`, borderRadius: 6, background: d ? "rgba(255,255,255,0.15)" : "rgba(0,0,0,0.08)", color: d ? "#fff" : "#5A4300" }}>{keyHint}</span>
    </button>
  );
}

function Segmented({ value, fs, level, onPick, compact }: { value: Mode; fs: number; level: Level; onPick: (m: Mode) => void; compact: boolean }) {
  return (
    <div role="tablist" aria-label="Mode" style={{ display: "flex", background: "rgba(255,255,255,0.95)", borderRadius: 999, padding: fs * 0.22, boxShadow: "0 3px 0 rgba(43,39,69,0.15)" }}>
      {MODES.map((m) => {
        const open = modeOpen(m, level);
        const on = m === value;
        return (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={on}
            disabled={!open}
            title={open ? undefined : "Name it opens on Medium and Hard"}
            onClick={() => onPick(m)}
            style={{
              minHeight: Math.max(36, fs * 2.1),
              padding: `0 ${fs * (compact ? 0.55 : 0.8)}px`,
              borderRadius: 999,
              border: "none",
              fontWeight: 900,
              fontSize: fs,
              fontFamily: FONT,
              whiteSpace: "nowrap",
              background: on ? INK : "transparent",
              color: on ? "#fff" : open ? INK : "#BDB8CC",
              cursor: open ? "pointer" : "default",
            }}
          >
            {!open && "🔒 "}
            {compact && m === "play" ? "Play" : compact && m === "name" ? "Name" : MODE_LABEL[m]}
          </button>
        );
      })}
    </div>
  );
}

// ---- the game ------------------------------------------------------------------------------

export default function RhythmVoyageGame({
  settings,
  character,
  delayMs,
  onLevel,
  onSettings,
  start,
}: {
  settings: VoyageSettings;
  character: CharacterChoice;
  delayMs: number;
  onLevel?: (level: Level) => void;
  onSettings: () => void;
  // Open straight on a screen (links and screenshots).
  start?: { screen?: "map" | "stage" | "passport"; rhythm?: string; mode?: Mode };
}) {
  const level = settings.level;
  const klass = settings.where === "class";
  const compact = useShortLandscape();
  const phonePortrait = usePhonePortrait();
  const { w, h } = useSize();
  const proj = klass || w >= 1600;

  const firstRhythm = rhythmById(start?.rhythm ?? "") ?? rhythmsUpTo(level)[0];
  const [screen, setScreen] = useState<"map" | "stage" | "passport">(start?.screen ?? "map");
  // The map opens on the rhythm's stop (a link), else the last stop
  // visited, else Egypt.
  const [stop, setStop] = useState<StopId>(() => (start?.rhythm && rhythmById(start.rhythm) ? firstRhythm.stop : (typeof window !== "undefined" && loadLastStop()) || "egypt"));
  useEffect(() => saveLastStop(stop), [stop]);
  const [rhythmId, setRhythmId] = useState(firstRhythm.id);
  const r = rhythmById(rhythmId) ?? firstRhythm;
  const [mode, setMode] = useState<Mode>(start?.mode && modeOpen(start.mode, level) ? start.mode : "learn");
  const [bpm, setBpm] = useState(() => (settings.scoring === "practice" && !klass ? Math.round((slowTempo(firstRhythm) + firstRhythm.bpm) / 2) : firstRhythm.bpm));
  // Loop is off unless the teacher turns it on (L, or the Loop button).
  const [loop, setLoop] = useState(false);
  const [passport, setPassport] = useState<Passport>({});
  const [view, setView] = useState<View>(IDLE);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [summary, setSummary] = useState<string | null>(null); // "4 Perfect · 1 Missed" after a round
  const [lit, setLit] = useState<TapLane | null>(null);
  const [learnStep, setLearnStep] = useState(0); // 0 listen, 1 watch, 2 try slowly
  const [round, setRound] = useState(0);
  const [roundScores, setRoundScores] = useState<number[]>([]);
  const [result, setResult] = useState<null | Result>(null);
  const [paused, setPaused] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  // Name that Rhythm
  const [question, setQuestion] = useState<null | { answer: Rhythm; choices: Rhythm[]; picked: string | null }>(null);
  const takeRef = useRef<Take | null>(null);
  const rafRef = useRef(0);
  const nextRef = useRef<number | null>(null);
  const echoRunRef = useRef<{ round: number; scores: number[] } | null>(null);

  useEffect(() => setPassport(loadPassport()), []);
  // The recordings this rhythm needs: its drum and, with the backing on, its band.
  useEffect(() => {
    preloadSampleSets([...SOUNDS[r.sound].sets, ...(settings.backing ? BACKING_VOICES[r.stop] : [])]);
  }, [r.sound, r.stop, settings.backing]);

  // ---- the audio clock loop ----
  const stopTake = useCallback(() => {
    if (nextRef.current) window.clearTimeout(nextRef.current);
    nextRef.current = null;
    cancelAnimationFrame(rafRef.current);
    takeRef.current?.bus.cancel();
    takeRef.current = null;
    setView(IDLE);
    setLit(null);
  }, []);
  useEffect(() => stopTake, [stopTake]);
  // Another tab, the home screen, a locked tablet, leaving the page: every
  // sound stops at once (and an Echo run doesn't go on to its next round).
  useEffect(() => {
    const onHide = () => {
      echoRunRef.current = null;
      stopTake();
    };
    const onVis = () => {
      if (document.visibilityState === "hidden") onHide();
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", onHide);
    };
  }, [stopTake]);
  // A new level: whatever was playing stops.
  const firstLevel = useRef(true);
  useEffect(() => {
    if (firstLevel.current) {
      firstLevel.current = false;
      return;
    }
    echoRunRef.current = null;
    stopTake();
    setResult(null);
    setQuestion(null);
  }, [level, stopTake]);

  // A cycle is over: the hits never tapped are misses.
  const finishCycle = (t: Take, cycle: number) => {
    t.closed.add(cycle);
    const hits = hitsOf(t.r);
    const done = t.done.get(cycle) ?? hits.map(() => false);
    const ms: Mark[] = t.lastCycle === cycle ? [...t.lastMarks] : [];
    done.forEach((d, i) => {
      if (!d) {
        t.ratings.push("miss");
        ms.push({ step: hits[i].step, rating: "miss", label: "Missed" });
      }
    });
    t.done.set(cycle, hits.map(() => true));
    t.lastMarks = ms;
    t.lastCycle = cycle;
    setMarks(ms);
  };

  const onFrame = useCallback(() => {
    const t = takeRef.current;
    const c = getAudioContext();
    if (!t || !c) return;
    const now = c.currentTime;
    // a loop (the teacher's Loop on): keep two cycles scheduled ahead
    extendLoop(t, now, (seg) => scheduleRef.current(t, seg));
    const seg = t.segs.find((s) => now >= s.from && now < s.to);
    // judging: close cycles whose last window has passed
    if (t.judged) for (const s of t.segs) if ((s.kind === "yours" || s.kind === "play") && now > s.to + 0.2 && !t.closed.has(s.cycle)) finishCycle(t, s.cycle);
    if (takeOver(t, now)) {
      // the round is over: the drums and the band stop (the last notes fade)
      cancelAnimationFrame(rafRef.current);
      t.bus.cancel(END_FADE);
      if (takeRef.current === t) takeRef.current = null;
      setView({ phase: "done", pos: null, count: 0, cycle: 0 });
      onTakeEndRef.current(t);
      return;
    }
    if (seg) {
      const sp = stepSeconds(t.r, t.bpm);
      if (seg.kind === "count") {
        // the light on the click that has sounded last (the clicks: scheduleSeg in ./take.ts)
        const clicks = countInFor(t.r, t.bpm);
        setView({ phase: "count", pos: null, count: Math.max(1, countNumberAt(clicks, now - seg.to)), beats: clicks.length, cycle: seg.cycle });
      } else setView({ phase: seg.kind, pos: (now - seg.from) / sp, count: 0, cycle: seg.cycle });
    }
    rafRef.current = requestAnimationFrame(onFrame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Puts one segment's sounds on the clock: the count-in clicks; the
  // rhythm itself (listening, demos, class, and as a soft guide in Practice
  // Play Along); soft clicks on the counted beats while the child plays.
  // (what each segment plays: scheduleSeg in ./take.ts)
  const schedule = (t: Take, s: Seg) => scheduleSeg(t, s, { backing: settings.backing, practice: settings.scoring === "practice" });
  const scheduleRef = useRef(schedule);
  scheduleRef.current = schedule;

  const begin = (kind: Kind, plan: Seg["kind"][], opts: { bpm?: number; rhythm?: Rhythm; judged?: boolean; loop?: boolean } = {}) => {
    stopTake();
    unlockNoteAudio();
    const c = getAudioContext();
    if (!c) return;
    if (c.state !== "running") c.resume().catch(() => {});
    const rr = opts.rhythm ?? r;
    const tempo = opts.bpm ?? bpm;
    const bus = new VoyageBus(c);
    const t: Take = { bus, r: rr, bpm: tempo, segs: [], judged: !!opts.judged, loop: !!opts.loop, scheduledTo: 0, kind, done: new Map(), ratings: [], early: 0, late: 0, extras: 0, lastMarks: [], lastCycle: -1, closed: new Set() };
    const laid = layOut(rr, tempo, plan, c.currentTime + 0.15);
    t.segs = laid.segs;
    for (const seg of t.segs) schedule(t, seg);
    t.scheduledTo = laid.to;
    takeRef.current = t;
    setMarks([]);
    setSummary(null);
    setFeedback(null);
    rafRef.current = requestAnimationFrame(onFrame);
  };

  // ---- taps ----
  const tap = useCallback(
    (lane: TapLane, ts: number) => {
      unlockNoteAudio();
      playTap(r.sound, voices(r) === 1 ? "one" : lane);
      setLit(lane);
      window.setTimeout(() => setLit((l) => (l === lane ? null : l)), 120);
      const t = takeRef.current;
      const c = getAudioContext();
      if (!t || !c || !t.judged) return;
      const at = tapTime(c, ts, delayMs);
      const cyc = cycleSeconds(t.r, t.bpm);
      const wins = hitWindows(t.r, t.bpm, level);
      const lead = hitsOf(t.r)[0].step === 0 ? wins[0].good : 0;
      // the cycle it belongs to: a tap just before a cycle's first beat is an early hit of that cycle
      const last = t.segs[t.segs.length - 1];
      const seg = t.segs.find((s) => (s.kind === "yours" || s.kind === "play") && !t.closed.has(s.cycle) && at >= s.from - lead - 0.02 && at < (s === last ? s.to + 0.05 : s.to - lead));
      if (!seg || cyc <= 0) return;
      const done = t.done.get(seg.cycle) ?? hitsOf(t.r).map(() => false);
      t.done.set(seg.cycle, done);
      const res = judgeTap(t.r, t.bpm, level, at - seg.from, lane, done);
      if (res.kind === "hit") {
        done[res.hit] = true;
        t.ratings.push(res.rating);
        const hh = hitsOf(t.r)[res.hit];
        const label = res.wrongDrum ? (hh.lane === "low" ? `Use ${t.r.say.D}` : `Use ${t.r.say.T}`) : res.rating === "perfect" ? "Perfect" : res.rating === "good" ? (res.offset < 0 ? "Early" : "Late") : "Missed";
        if (!res.wrongDrum && res.rating === "good") {
          if (res.offset < 0) t.early += 1;
          else t.late += 1;
        }
        const m: Mark = { step: hh.step + res.offset / stepSeconds(t.r, t.bpm), rating: res.rating, label };
        if (t.lastCycle !== seg.cycle) {
          t.lastCycle = seg.cycle;
          t.lastMarks = [];
        }
        t.lastMarks = [...t.lastMarks, m];
        setMarks(t.lastMarks);
        setFeedback(res.wrongDrum ? `Other drum! That one is ${hh.lane === "low" ? t.r.say.D : t.r.say.T}.` : res.rating === "perfect" ? `Nice ${hh.word}!` : null);
      } else if (res.kind === "extra") {
        t.extras += 1;
        setFeedback("Extra hit: listen for the rests.");
      }
    },
    [r, delayMs, level],
  );

  // keyboard: F / D = low, J / K = high; class keys: Space, + −, L
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyRef.current = (e: KeyboardEvent) => {
    if (exit.askingRef.current || screen !== "stage") return;
    const k = e.key.toLowerCase();
    if (!klass && (k === "f" || k === "d")) return tap("low", e.timeStamp);
    if (!klass && (k === "j" || k === "k")) return tap("high", e.timeStamp);
    if (k === " ") {
      e.preventDefault();
      if (takeRef.current) stopTake();
      else mainAction();
    } else if (k === "+" || k === "=") changeTempo(+4);
    else if (k === "-" || k === "_") changeTempo(-4);
    else if (k === "l" && klass) toggleLoop();
  };
  useEffect(() => {
    const f = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, []);

  const changeTempo = (d: number) => {
    const nb = clampTempo(r, bpm + d);
    setBpm(nb);
    const t = takeRef.current;
    if (t && t.loop) {
      // restart the loop at the new tempo, from the next cycle
      begin(t.kind, ["play"], { bpm: nb, loop: true, judged: t.judged });
    }
  };

  // Loop on or off, also while playing: on, the round keeps going round;
  // off, it ends after the cycles already on the clock.
  const toggleLoop = () => {
    const on = !loop;
    setLoop(on);
    const t = takeRef.current;
    if (t && t.kind === "class") t.loop = on;
  };

  // ---- when a take ends ----
  const onTakeEnd = (t: Take) => {
    if (takeRef.current === t) takeRef.current = null;
    if (t.judged && (t.kind === "echo" || t.kind === "play" || t.kind === "slow")) setSummary(summarize(t.ratings, t.extras, t.early, t.late));
    if (t.kind === "demo") {
      setLearnStep((s) => Math.max(s, 2));
      return;
    }
    if (t.kind === "echo") {
      const acc = accuracy(t.ratings, t.extras);
      const run = echoRunRef.current;
      if (!run) return;
      run.scores = [...run.scores, acc];
      setRoundScores(run.scores);
      if (run.round + 1 >= settings.rounds) {
        echoRunRef.current = null;
        endRun("echo", run.scores, t.r);
      } else {
        run.round += 1;
        nextRef.current = window.setTimeout(() => {
          setRound(run.round);
          begin("echo", ["count", "listen", "yours"], { judged: true });
        }, 1500);
      }
      return;
    }
    if (t.kind === "play") endRun("play", [accuracy(t.ratings, t.extras)], t.r);
    // class: no scores, but the round is over and says so
    if (t.kind === "class") {
      setView(IDLE);
      setResult({ kind: "class", acc: 0, stars: 0, stamped: false, scored: false, cycles: t.segs.filter((x) => x.kind === "play").length });
    }
    if (t.kind === "slow") setView(IDLE);
  };
  const onTakeEndRef = useRef(onTakeEnd);
  onTakeEndRef.current = onTakeEnd;

  const endRun = (kind: "echo" | "play", scores: number[], rr: Rhythm) => {
    const acc = scores.reduce((a, b) => a + b, 0) / Math.max(1, scores.length);
    const stars = starsFor(acc);
    const scored = settings.scoring === "timed";
    let stamped = false;
    if (scored) {
      const res = recordStars(loadPassport(), rr.id, kind, stars);
      setPassport(res.passport);
      stamped = res.stamped;
    }
    setResult({ kind, acc, stars, stamped, scored });
  };

  // ---- actions ----
  const startEcho = () => {
    setResult(null);
    echoRunRef.current = { round: 0, scores: [] };
    setRound(0);
    setRoundScores([]);
    begin("echo", ["count", "listen", "yours"], { judged: !klass });
  };
  const startPlay = () => {
    setResult(null);
    begin(klass ? "class" : "play", playAlongPlan(PLAY_ALONG_CYCLES), { judged: !klass, loop: klass && loop });
  };
  const askName = (n: number) => {
    const pool = rhythmsUpTo(level);
    const answer = pool[Math.floor(Math.random() * pool.length)];
    setQuestion({ answer, choices: nameChoices(answer, level), picked: null });
    setRound(n);
    begin("name", ["count", "play", "play"], { rhythm: answer, bpm: answer.bpm });
  };
  const startName = () => {
    setResult(null);
    setRoundScores([]);
    askName(0);
  };
  const pickName = (id: string) => {
    if (!question || question.picked) return;
    const right = id === question.answer.id;
    setQuestion({ ...question, picked: id });
    const scores = [...roundScores, right ? 1 : 0];
    setRoundScores(scores);
    nextRef.current = window.setTimeout(() => {
      stopTake();
      if (scores.length >= settings.rounds) {
        const acc = scores.reduce((a, b) => a + b, 0) / scores.length;
        setResult({ kind: "name", acc, stars: starsFor(acc), stamped: false, scored: settings.scoring === "timed" });
        setQuestion(null);
      } else askName(scores.length);
    }, 1800);
  };

  const mainAction = () => {
    if (mode === "learn") {
      if (klass) {
        setResult(null);
        begin("class", playAlongPlan(PLAY_ALONG_CYCLES), { loop });
      }
      else if (learnStep < 2) {
        setLearnStep(1);
        begin("demo", ["count", "listen", "listen"], {});
      } else begin("slow", playAlongPlan(SLOW_CYCLES), { bpm: slowTempo(r), judged: true });
    } else if (mode === "echo") startEcho();
    else if (mode === "play") startPlay();
    else startName();
  };

  const pause = () => {
    stopTake();
    echoRunRef.current = null;
    setPaused(true);
  };
  const exit = useGameExit({ pause: () => stopTake(), resume: () => {}, inRun: () => !!takeRef.current });

  const openRhythm = (id: string, m: Mode = mode) => {
    const rr = rhythmById(id)!;
    stopTake();
    setRhythmId(id);
    setStop(rr.stop);
    setBpm(settings.scoring === "practice" && !klass ? Math.round((slowTempo(rr) + rr.bpm) / 2) : rr.bpm);
    setMode(modeOpen(m, level) ? m : "learn");
    setLearnStep(0);
    setResult(null);
    setMarks([]);
    setQuestion(null);
    setScreen("stage");
  };

  const pickMode = (m: Mode) => {
    stopTake();
    echoRunRef.current = null;
    setMode(m);
    setResult(null);
    setMarks([]);
    setQuestion(null);
    setFeedback(null);
  };

  const running = view.phase !== "idle" && view.phase !== "done";

  // ---- screens ----
  const common = { w, h, compact, proj, level };
  let body: ReactNode;
  if (screen === "map")
    body = (
      <MapScreen
        {...common}
        stop={stop}
        passport={passport}
        kid={character}
        onStop={setStop}
        onOpen={(id) => openRhythm(id)}
        onPassport={() => setScreen("passport")}
        onExit={exit.ask}
        onLevel={onLevel}
        onSettings={onSettings}
      />
    );
  else if (screen === "passport") body = <PassportScreen {...common} passport={passport} kid={character} onBack={() => setScreen("map")} onExit={exit.ask} onOpen={(id) => openRhythm(id)} />;
  else
    body = (
      <StageScreen
        {...common}
        r={question && mode === "name" ? question.answer : r}
        shown={r}
        klass={klass}
        settings={settings}
        mode={mode}
        view={view}
        marks={marks}
        summary={summary}
        lit={lit}
        bpm={bpm}
        loop={loop}
        learnStep={learnStep}
        round={round}
        roundScores={roundScores}
        result={result}
        feedback={feedback}
        question={question}
        kid={character}
        running={running}
        onTap={tap}
        onMode={pickMode}
        onMain={mainAction}
        onStop={() => {
          stopTake();
          echoRunRef.current = null;
        }}
        onTempo={(b) => setBpm(clampTempo(r, b))}
        onLoop={toggleLoop}
        onPick={pickName}
        onPause={pause}
        onExit={exit.ask}
        onMap={() => {
          stopTake();
          echoRunRef.current = null;
          setScreen("map");
        }}
        onAgain={() => {
          setResult(null);
          mainAction();
        }}
        onNext={() => openRhythm(nextOpenRhythm(r, level).id)}
        onPassport={() => {
          stopTake();
          setScreen("passport");
        }}
        onLevel={onLevel}
        inRound={() => running || !!echoRunRef.current}
      />
    );

  return (
    <main style={{ position: "fixed", inset: 0, overflow: "hidden", fontFamily: FONT, color: INK, background: screen === "stage" ? STAGE_BG : BG, userSelect: "none" }}>
      {body}
      {paused && (
        <div style={{ position: "absolute", inset: 0, background: "rgba(43,39,69,0.55)", display: "grid", placeItems: "center", zIndex: 20 }}>
          <Card style={{ padding: 24, display: "flex", flexDirection: "column", gap: 12, alignItems: "stretch", minWidth: 260 }}>
            <div style={{ fontWeight: 900, fontSize: 24, textAlign: "center" }}>Paused</div>
            <BigButton fs={16} onClick={() => setPaused(false)}>
              Keep playing
            </BigButton>
            <BigButton fs={16} colour="#6B4FA8" shade="#4A3580" onClick={() => { setPaused(false); setScreen("map"); }}>
              Back to the map
            </BigButton>
            <BigButton fs={16} colour="#8A84A6" shade="#5B5679" onClick={onSettings}>
              Change level or game
            </BigButton>
          </Card>
        </div>
      )}
      {result?.stamped && <StampCelebration r={r} onClose={() => setResult({ ...result, stamped: false })} />}
      {exit.asking && <LeaveConfirm onStay={exit.stay} onLeave={exit.leave} />}
      {phonePortrait && <RotateDeviceOverlay />}
    </main>
  );
}

// ---- map -----------------------------------------------------------------------------------

function MapScreen({
  w,
  h,
  compact,
  proj,
  level,
  stop,
  passport,
  kid,
  onStop,
  onOpen,
  onPassport,
  onExit,
  onLevel,
  onSettings,
}: {
  w: number;
  h: number;
  compact: boolean;
  proj: boolean;
  level: Level;
  stop: StopId;
  passport: Passport;
  kid: CharacterChoice;
  onStop: (s: StopId) => void;
  onOpen: (id: string) => void;
  onPassport: () => void;
  onExit: () => void;
  onLevel?: (l: Level) => void;
  onSettings: () => void;
}) {
  const phone = compact;
  const fs = phone ? 13 : proj ? 24 : 16;
  // where every stop's stage, label and the balloon go at this size (no overlaps)
  const L = mapLayout(w, h, phone, proj);
  const { tb, strip, ms, lon0, lon1, lat0, lat1 } = L;
  const mapH = h - tb - strip;
  const X = (lon: number) => ((lon - lon0) / (lon1 - lon0)) * w;
  const Y = (lat: number) => tb + ((lat0 - lat) / (lat0 - lat1)) * mapH;
  const pos = (id: StopId) => L.stops[id].at;
  const [bx, by] = L.stops[stop].balloon;
  const sel = stopById(stop);
  const here = rhythmsAt(stop);
  const path = (poly: [number, number][]) => "M" + poly.map(([lo, la]) => `${X(lo).toFixed(1)} ${Y(la).toFixed(1)}`).join(" L") + " Z";
  const stampsAt = (id: StopId) => rhythmsAt(id).filter((x) => isStamped(passport, x.id)).length;
  const openHere = here.filter((x) => isOpen(x, level));
  const stopOpen = (id: StopId) => rhythmsAt(id).some((x) => isOpen(x, level));
  const levelOf = (id: StopId) => rhythmsAt(id).map((x) => x.level).sort((a, b) => ["easy", "medium", "hard"].indexOf(a) - ["easy", "medium", "hard"].indexOf(b))[0];
  return (
    <div style={{ position: "absolute", inset: 0, background: "#9ED8F2" }}>
      <svg width={w} height={h} style={{ position: "absolute", inset: 0 }} aria-label="World map">
        <defs>
          <pattern id="rv-waves" width={phone ? 40 : 60} height={phone ? 24 : 34} patternUnits="userSpaceOnUse">
            <path d={`M4 ${phone ? 12 : 17} q6 -6 12 0 t12 0`} fill="none" stroke="#fff" strokeOpacity={0.35} strokeWidth={2} />
          </pattern>
        </defs>
        <rect width={w} height={h} fill="url(#rv-waves)" />
        {LAND.map((p, i) => (
          <path key={i} d={path(p)} fill="#F7EBC3" stroke="#F7EBC3" strokeWidth={phone ? 5 : proj ? 12 : 8} strokeLinejoin="round" />
        ))}
        {LAND.map((p, i) => (
          <path key={"o" + i} d={path(p)} fill="#CFE8A8" opacity={0.55} transform={`translate(0 ${phone ? 2 : 3})`} />
        ))}
        {LAND.map((p, i) => (
          <path key={"t" + i} d={path(p)} fill="#F7EBC3" stroke="#E2CF95" strokeWidth={phone ? 1.5 : 2.5} strokeLinejoin="round" opacity={0.95} />
        ))}
        {STOPS.map((s) => {
          const [mx, my] = pos(s.id);
          return <line key={"l" + s.id} x1={X(s.lon)} y1={Y(s.lat)} x2={mx} y2={my} stroke="#6B4FA8" strokeOpacity={0.45} strokeWidth={phone ? 1.5 : 2.5} />;
        })}
        {STOPS.map((s) => (
          <circle key={"d" + s.id} cx={X(s.lon)} cy={Y(s.lat)} r={phone ? 3 : proj ? 6 : 4.5} fill="#E8383D" stroke="#fff" strokeWidth={phone ? 1.5 : 2} />
        ))}
        {[...STOPS].reverse().map((s) => {
          const [mx, my] = pos(s.id);
          const open = stopOpen(s.id);
          return (
            <g
              key={s.id}
              transform={`translate(${mx} ${my})`}
              onClick={() => onStop(s.id)}
              style={{ cursor: "pointer" }}
              role="button"
              data-stop={s.id}
              aria-label={`${s.place}${open ? "" : " (locked)"}`}
            >
              <rect x={-ms * 0.8} y={-ms * 0.75} width={ms * 1.6} height={ms * 1.6} fill="transparent" />
              <StopStage s={ms} sound={s.sound} place={s.place} open={open} stamps={stampsAt(s.id)} selected={s.id === stop} colour={LEVEL_COLOUR[levelOf(s.id)]} label={labelSize(s.place, ms, phone, proj)} />
            </g>
          );
        })}
        <g transform={`translate(${L.compassAt[0]} ${L.compassAt[1]})`} opacity={phone ? 0 : 0.8}>
          <circle r={proj ? 46 : 30} fill="#fff" opacity={0.7} />
          <path d={`M0 ${-(proj ? 40 : 26)} L${9} 0 L0 ${proj ? 40 : 26} L${-9} 0 Z`} fill="#E8383D" />
          <text y={-(proj ? 50 : 34)} textAnchor="middle" fontSize={proj ? 20 : 13} fontWeight={900} fill={INK}>
            N
          </text>
        </g>
      </svg>
      <Balloon x={bx} y={by} s={L.bs} kid={kid} at={stop} />

      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: tb, display: "flex", alignItems: "center", gap: fs * 0.6, padding: `0 ${fs}px`, boxSizing: "border-box" }}>
        <ExitButton onClick={onExit} compact={phone} style={proj ? { width: 70, height: 70, fontSize: 32 } : undefined} />
        <div style={{ fontWeight: 900, fontSize: fs * 1.55, display: "flex", alignItems: "center", gap: fs * 0.4, whiteSpace: "nowrap" }}>
          Rhythm Voyage
          {!phone && <span style={{ fontSize: fs * 0.85, fontWeight: 800, color: "#5B5679" }}>· rhythms of the world</span>}
        </div>
        <div style={{ flex: 1 }} />
        <LevelChip options={EASY_MEDIUM_HARD} value={level} onChange={onLevel} inRound={() => false} compact={phone} fontSize={proj ? fs : undefined} />
        <Chip fs={fs} onClick={onSettings} label="Settings">
          ⚙
        </Chip>
        <Chip fs={fs} onClick={onPassport} style={{ background: "#7A2E2E", color: "#FFE9B8" }} label="My passport">
          <PassportIcon size={fs * 1.3} /> {!phone && "Passport "}
          <span style={{ background: "#FFE9B8", color: "#7A2E2E", borderRadius: 999, padding: `0 ${fs * 0.45}px` }}>
            {stampCount(passport)} / {RHYTHMS.length}
          </span>
        </Chip>
      </div>

      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: strip, background: "rgba(255,255,255,0.96)", borderTop: "3px solid #E7DDC2", display: "flex", alignItems: "center", gap: fs, padding: `0 ${fs * 1.2}px`, boxSizing: "border-box" }}>
        {!phone && <InstrumentBadge kind={sel.sound} size={strip * 0.74} />}
        <div style={{ display: "flex", flexDirection: "column", gap: fs * 0.25, minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: fs * 0.85, fontWeight: 800, color: "#8A84A6", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{sel.region}</div>
          <div style={{ display: "flex", gap: fs * 0.5, flexWrap: phone ? "nowrap" : "wrap", overflowX: phone ? "auto" : undefined }}>
            {here.filter((x) => isOpen(x, level) || here.every((y) => !isOpen(y, level))).map((x) => {
              const open = isOpen(x, level);
              const stamped = isStamped(passport, x.id);
              return (
                <button
                  key={x.id}
                  type="button"
                  disabled={!open}
                  onClick={() => onOpen(x.id)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: fs * 0.4,
                    minHeight: Math.max(40, fs * 2.4),
                    padding: `0 ${fs * 0.75}px`,
                    borderRadius: 999,
                    background: open ? "#F4EFFF" : "#F3F1F7",
                    border: `2px solid ${open ? "#6B4FA8" : "#E2DAF3"}`,
                    color: open ? INK : "#9A95B0",
                    cursor: open ? "pointer" : "default",
                    fontFamily: FONT,
                    whiteSpace: "nowrap",
                  }}
                >
                  {!open && <span aria-hidden>🔒</span>}
                  <span style={{ fontWeight: 900, fontSize: fs * 1.05 }}>{x.name}</span>
                  {x.original !== x.name.toLowerCase() && (
                    <span dir="auto" style={{ fontFamily: fontFor(x), fontSize: fs * 1.05, color: "#5B5679" }}>
                      {x.original}
                    </span>
                  )}
                  {stamped && <span style={{ color: GREEN, fontWeight: 900 }}>✓</span>}
                  {!open && <span style={{ fontSize: fs * 0.8, fontWeight: 800 }}>{LEVEL_LABEL[x.level]}</span>}
                </button>
              );
            })}
            {openHere.length > 0 && openHere.length < here.length && (
              <span style={{ display: "flex", alignItems: "center", padding: `0 ${fs * 0.7}px`, borderRadius: 999, background: "#F3F1F7", color: "#9A95B0", fontWeight: 800, fontSize: fs * 0.85, whiteSpace: "nowrap" }}>
                🔒 +{here.length - openHere.length} on {LEVEL_LABEL[here.find((x) => !isOpen(x, level))!.level]}
                {!phone && `: ${here.filter((x) => !isOpen(x, level)).map((x) => x.name).join(", ")}`}
              </span>
            )}
          </div>
        </div>
        <BigButton fs={phone ? 13 : proj ? 26 : 17} disabled={openHere.length === 0} onClick={() => openHere[0] && onOpen(openHere[0].id)}>
          Land here ▸
        </BigButton>
      </div>
    </div>
  );
}

// ---- stage ---------------------------------------------------------------------------------

function StageScreen(p: {
  w: number;
  h: number;
  compact: boolean;
  proj: boolean;
  level: Level;
  r: Rhythm; // what is playing (Name it: the hidden answer)
  shown: Rhythm; // the stage's own rhythm
  klass: boolean;
  settings: VoyageSettings;
  mode: Mode;
  view: View;
  marks: Mark[];
  summary: string | null;
  lit: TapLane | null;
  bpm: number;
  loop: boolean;
  learnStep: number;
  round: number;
  roundScores: number[];
  result: null | Result;
  feedback: string | null;
  question: null | { answer: Rhythm; choices: Rhythm[]; picked: string | null };
  kid: CharacterChoice;
  running: boolean;
  onTap: (lane: TapLane, ts: number) => void;
  onMode: (m: Mode) => void;
  onMain: () => void;
  onStop: () => void;
  onTempo: (b: number) => void;
  onLoop: () => void;
  onPick: (id: string) => void;
  onPause: () => void;
  onExit: () => void;
  onMap: () => void;
  onAgain: () => void;
  onNext: () => void;
  onPassport: () => void;
  onLevel?: (l: Level) => void;
  inRound: () => boolean;
}) {
  const { w, h, compact: phone, klass, settings, mode, view, level, onLevel } = p;
  const big = klass;
  const naming = mode === "name";
  const r = naming && p.question ? p.question.answer : p.shown;
  const revealed = !naming || !!p.question?.picked || !p.question;
  const fs = phone ? 13 : big ? Math.max(20, Math.round(w / 80)) : 16;
  const tb = phone ? 54 : big ? fs * 4.3 : 72;
  const pad = phone ? 10 : big ? fs * 1.2 : 16;
  // Echo on a tablet: narrower pads and smaller notation give the circle
  // (and its result dots) more room.
  const tabletEcho = !phone && !big && mode === "echo";
  const side = phone ? 168 : big ? Math.round(w * 0.23) : tabletEcho ? Math.round(Math.min(205, w * 0.19)) : Math.round(Math.min(250, w * 0.225));
  const centerW = w - 2 * side - 4 * pad;
  const notScale = phone ? 0.78 : big ? Math.min(2, w / 1000) : tabletEcho ? 0.9 : 1.05;
  const notH = settings.notation ? (phone ? 74 : 104) * notScale : 0;
  // keep a line free under the circle for the round summary (tablet, Echo / Play Along)
  const summaryRoom = !phone && !big && (mode === "echo" || mode === "play") ? fs * 2 : 0;
  const circle = Math.max(160, Math.min(centerW, h - tb - notH - pad * (settings.notation ? 3 : 2) - summaryRoom));
  // The round summary sits in the gap under the circle when there is room,
  // else on the disc's bottom edge (below the hit circles).
  const gapBelow = h - tb - pad - circle - (settings.notation ? notH + fs * 0.7 : 0);
  const summaryBelow = gapBelow >= fs * 1.75;
  const summaryTop = circle + gapBelow / 2;
  const one = voices(r) === 1;
  const yours = view.phase === "yours";
  const echoMode = mode === "echo";
  const sayLow = one ? r.say.X ?? "boom" : r.say.D ?? "Dum";
  const sayHigh = r.say.T ?? "Tak";
  const curStep = view.pos == null ? -1 : Math.floor(view.pos + 1e-6);
  const range = tempoRange(r);
  const roundBig = big ? { width: fs * 3, height: fs * 3, fontSize: fs * 1.3 } : undefined;

  // centre of the circle
  const hub = (() => {
    if (p.summary && !p.running && !summaryBelow)
      return <div role="status" style={{ fontWeight: 900, fontSize: Math.max(11, circle * 0.048), color: INK, lineHeight: 1.25, padding: "0 4px" }}>{p.summary.split(" · ").map((x) => <div key={x}>{x}</div>)}</div>;
    if (view.phase === "count") return <HubText big={String(view.count)} small="Get ready" colour={ORANGE} size={circle} />;
    if (naming && p.question && !p.question.picked) return <HubText big="?" small="Which rhythm is it?" size={circle} />;
    if (view.phase === "listen") return <HubText big="👂" small="Listen" size={circle} />;
    if (yours) return <HubText big={klass ? "Your turn!" : "Your turn!"} small="play it back" colour={GREEN} size={circle} word />;
    if (view.phase === "play" && view.pos != null) {
      const starts = beatStarts(r);
      let b = 0;
      starts.forEach((s, i) => {
        if (view.pos! >= s) b = i;
      });
      return <HubText big={String(b + 1)} small={`beat ${b + 1} of ${starts.length}`} size={circle} />;
    }
    return null;
  })();

  const kbd = (k: string) => (
    <span style={{ display: "inline-block", minWidth: fs * 1.8, textAlign: "center", padding: `${fs * 0.1}px ${fs * 0.5}px`, borderRadius: 8, background: INK, color: "#fff", fontWeight: 900, boxShadow: "0 3px 0 #000" }}>{k}</span>
  );

  const mainLabel = (() => {
    if (p.running) return "■ Stop";
    if (mode === "learn") return klass ? "▶ Play" : p.learnStep < 2 ? "▶ Listen" : "🐢 Try it slowly";
    if (mode === "echo") return "▶ Start Echo";
    if (mode === "play") return "▶ Play along";
    return "▶ Start";
  })();

  const padH = phone ? h - tb - pad * 2 - 86 : 250;

  // ---- the right-hand panel (by mode) ----
  const panel = (() => {
    if (p.result) {
      const { kind, acc, stars, scored } = p.result;
      return (
        <Card style={{ padding: fs * 0.9, display: "flex", flexDirection: "column", gap: fs * 0.5, alignItems: "center", textAlign: "center" }} data-testid="round-result">
          {kind === "class" ? (
            <>
              <div style={{ fontWeight: 900, fontSize: fs * 1.1 }}>Well played! 🎉</div>
              <div style={{ fontWeight: 800, fontSize: fs * 0.95, color: "#6E6890" }}>{p.result.cycles ?? PLAY_ALONG_CYCLES} times round with the band</div>
            </>
          ) : (
            <>
              <div style={{ fontWeight: 900, fontSize: fs * 1.1 }}>{kind === "name" ? `${Math.round(acc * settings.rounds)} of ${settings.rounds} right` : `${Math.round(acc * 100)}% on time`}</div>
              <div style={{ fontSize: fs * 2, color: "#F2B705", letterSpacing: 2 }} aria-label={`${stars} stars`}>
                {"★".repeat(stars)}
                <span style={{ color: "#DDD8E8" }}>{"★".repeat(3 - stars)}</span>
              </div>
              {!phone && <div style={{ fontSize: fs * 0.85, fontWeight: 800, color: "#6E6890" }}>{scored ? (kind === "name" ? "Great listening!" : "3 stars in Echo and Play Along = a passport stamp") : "Practice: not saved"}</div>}
            </>
          )}
          <div style={{ display: "flex", gap: fs * 0.5, flexWrap: "wrap", justifyContent: "center" }}>
            <BigButton fs={fs * 0.9} onClick={p.onAgain}>
              ↻ Play again
            </BigButton>
            {kind !== "name" && (
              <BigButton fs={fs * 0.9} colour="#6B4FA8" shade="#4A3580" onClick={p.onNext}>
                Next ▶
              </BigButton>
            )}
          </div>
        </Card>
      );
    }
    if (naming && p.question)
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: fs * 0.5 }}>
          <div style={{ fontWeight: 900, fontSize: fs, textAlign: "center" }}>
            {p.question.picked ? (p.question.picked === p.question.answer.id ? "Yes! 🎉" : `It was ${p.question.answer.name}`) : `Question ${p.round + 1} of ${settings.rounds}`}
          </div>
          {p.question.choices.map((c) => {
            const picked = p.question!.picked;
            const right = c.id === p.question!.answer.id;
            const bg = picked ? (right ? "#D7F5E3" : c.id === picked ? "#FFE1D6" : "#fff") : "#fff";
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => p.onPick(c.id)}
                style={{ minHeight: phone ? 44 : big ? fs * 3 : 54, borderRadius: 16, border: `3px solid ${picked && right ? GREEN : "#E2DAF3"}`, background: bg, fontFamily: FONT, fontWeight: 900, fontSize: fs * 1.05, color: INK, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, cursor: "pointer" }}
              >
                {c.name}
                {!phone && (
                  <span dir="auto" style={{ fontFamily: fontFor(c), fontWeight: 700, color: "#6E6890" }}>
                    {c.original !== c.name.toLowerCase() ? c.original : ""}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      );
    if (klass)
      return (
        <Card style={{ padding: fs * 0.9 }}>
          <div style={{ fontWeight: 900, fontSize: fs, marginBottom: fs * 0.4 }}>Teacher keys</div>
          {[
            [kbd("Space"), p.running ? "stop" : "play"],
            [
              <>
                {kbd("+")} {kbd("−")}
              </>,
              `tempo · ${p.bpm}`,
            ],
          ].map(([k, t], i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: fs * 0.6, fontSize: fs * 0.95, fontWeight: 800, padding: `${fs * 0.25}px 0` }}>
              <span style={{ minWidth: fs * 5.4 }}>{k}</span>
              {t}
            </div>
          ))}
          <div style={{ display: "flex", alignItems: "center", gap: fs * 0.6, fontSize: fs * 0.95, fontWeight: 800, padding: `${fs * 0.25}px 0` }}>
            <span style={{ minWidth: fs * 5.4 }}>{kbd("L")}</span>
            <button
              type="button"
              onClick={p.onLoop}
              aria-pressed={p.loop}
              data-testid="loop-toggle"
              style={{ whiteSpace: "nowrap", border: "none", borderRadius: 999, padding: `${fs * 0.3}px ${fs * 0.8}px`, fontFamily: FONT, fontWeight: 900, fontSize: fs * 0.95, cursor: "pointer", background: p.loop ? GREEN : "#ECE9F3", color: p.loop ? "#fff" : "#6E6890", boxShadow: p.loop ? "0 3px 0 #147A40" : "0 3px 0 #CFC9DE" }}
            >
              🔁 Loop {p.loop ? "ON" : "OFF"}
            </button>
          </div>
        </Card>
      );
    if (mode === "learn")
      return (
        <Card style={{ padding: fs * 0.8 }}>
          {!phone && <div style={{ fontWeight: 900, fontSize: fs * 0.85, color: "#8A84A6", marginBottom: fs * 0.3 }}>LEARN</div>}
          {["Listen", "Watch the circle and say it", "Try it slowly"].map((t, i) => {
            const s = i < p.learnStep ? "done" : i === p.learnStep ? "now" : "next";
            return (
              <div key={t} style={{ display: "flex", alignItems: "center", gap: fs * 0.5, padding: `${fs * (phone ? 0.1 : 0.22)}px 0`, fontWeight: 900, fontSize: fs * (phone ? 0.85 : 0.95), color: s === "next" ? "#ABA6C2" : INK }}>
                <span style={{ flex: "none", width: fs * 1.6, height: fs * 1.6, borderRadius: "50%", display: "grid", placeItems: "center", fontSize: fs * 0.85, background: s === "done" ? GREEN : s === "now" ? ORANGE : "#ECE9F3", color: s === "next" ? "#ABA6C2" : "#fff" }}>{s === "done" ? "✓" : i + 1}</span>
                {phone && i === 1 ? "Watch & say" : t}
              </div>
            );
          })}
        </Card>
      );
    if (mode === "echo")
      return (
        <Card style={{ padding: fs * 0.8, display: "flex", alignItems: "center", gap: fs * 0.6 }}>
          <div style={{ width: phone ? 48 : 78, flex: "none" }}>
            <Puppet c={p.kid} w={phone ? 48 : 78} state={p.feedback?.startsWith("Nice") ? "happy" : "idle"} freezeAt={0.35} />
          </div>
          <div style={{ fontWeight: 900, fontSize: fs * (phone ? 0.85 : 1), lineHeight: 1.25 }}>
            {p.running || p.roundScores.length ? `Round ${p.round + 1} of ${settings.rounds}` : "Listen, then play it back"}
            {!phone && <div style={{ fontWeight: 800, fontSize: fs * 0.82, color: "#6E6890" }}>{p.feedback ?? (yours ? "Your turn: play what you heard." : "First listen to one turn of the circle.")}</div>}
          </div>
        </Card>
      );
    return (
      <Card style={{ padding: fs * 0.8 }}>
        <div style={{ fontWeight: 900, fontSize: fs * 0.95 }}>{p.running ? `Cycle ${Math.max(1, Math.min(PLAY_ALONG_CYCLES, p.view.cycle + 1))} of ${PLAY_ALONG_CYCLES}` : `${PLAY_ALONG_CYCLES} times round, with the band`}</div>
        <label style={{ display: "flex", alignItems: "center", gap: fs * 0.5, fontWeight: 800, fontSize: fs * 0.85, color: "#5B5679", marginTop: fs * 0.4 }}>
          <span aria-hidden>🐢</span>
          <input type="range" min={range.min} max={range.max} value={p.bpm} disabled={p.running} onChange={(e) => p.onTempo(Number(e.target.value))} aria-label="Tempo" style={{ flex: 1, accentColor: ORANGE, minWidth: 0 }} />
          <span aria-hidden>🐇</span>
          <span>{p.bpm}</span>
        </label>
      </Card>
    );
  })();

  return (
    <div style={{ position: "absolute", inset: 0 }}>
      {/* top bar */}
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: tb, display: "flex", alignItems: "center", gap: fs * 0.55, padding: `0 ${fs}px`, boxSizing: "border-box", zIndex: 2 }}>
        <ExitButton onClick={p.onExit} compact={phone} style={roundBig} />
        <PauseButton onClick={p.onPause} compact={phone} style={roundBig} />
        <Chip fs={fs} onClick={p.onMap} label="Back to the map" style={{ padding: `0 ${fs * 0.6}px` }}>
          🗺{!phone && !big ? "" : ""}
        </Chip>
        <div style={{ display: "flex", alignItems: "baseline", gap: fs * 0.45, minWidth: 0, overflow: "hidden" }}>
          <span style={{ fontWeight: 900, fontSize: fs * 1.45, whiteSpace: "nowrap" }}>{revealed ? r.name : "Name that Rhythm"}</span>
          {revealed && r.original.toLowerCase() !== r.name.toLowerCase() && (
            <span dir="auto" style={{ fontFamily: fontFor(r), fontWeight: 700, fontSize: fs * 1.45, whiteSpace: "nowrap" }}>
              {r.original}
            </span>
          )}
          {revealed && !phone && w > 1100 && <span style={{ fontWeight: 800, fontSize: fs * 0.85, color: "#6E6890", whiteSpace: "nowrap" }}>· {stopById(r.stop).region} · {r.id === "teental" ? "16 beats" : `${r.meter[0]}/${r.meter[1]}`}</span>}
        </div>
        {/* the count-in: beat lights in the top bar, in a zero-height slot (the bar never grows) */}
        <div style={{ flex: 1, height: 0, display: "flex", alignItems: "center", justifyContent: "center", overflow: "visible" }}>
          {view.phase === "count" && <CountInLights beats={view.beats ?? countInBeats(r)} current={view.count} size={big ? fs * 2.1 : phone ? 26 : 34} label={phone ? undefined : "Get ready"} />}
        </div>
        {!phone && klass && (
          <Chip fs={fs} style={{ background: INK, color: "#fff" }}>
            Class
          </Chip>
        )}
        <Segmented value={mode} fs={fs * 0.9} level={level} onPick={p.onMode} compact={phone || w < 1000} />
        <LevelChip options={EASY_MEDIUM_HARD} value={level} onChange={onLevel} inRound={p.inRound} pause={p.onStop} compact={phone} fontSize={big ? fs : undefined} />
      </div>

      {/* left column: the instrument and its fact, the low pad */}
      <div style={{ position: "absolute", left: pad, top: tb + 2, bottom: pad, width: side, display: "flex", flexDirection: "column", gap: pad, justifyContent: "space-between" }}>
        <Card style={{ padding: fs * 0.8, display: "flex", flexDirection: phone ? "row" : "column", gap: fs * 0.55, alignItems: phone ? "center" : "stretch" }}>
          <div style={{ display: "flex", alignItems: "center", gap: fs * 0.6 }}>
            {revealed ? <InstrumentBadge kind={r.sound} size={fs * (phone ? 3.2 : 4.8)} /> : <div style={{ width: fs * (phone ? 3.2 : 4.8), height: fs * (phone ? 3.2 : 4.8), borderRadius: "50%", background: "#F1EEF6", display: "grid", placeItems: "center", fontSize: fs * 2, fontWeight: 900, color: "#B9B2CC" }}>?</div>}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 900, fontSize: fs * (phone ? 0.92 : 1.05), lineHeight: 1.15 }}>{revealed ? r.instrument.split(",")[0].split(":")[0] : "Listen…"}</div>
              {revealed && r.instrumentOriginal && r.instrumentOriginal.toLowerCase() !== r.instrument.split(",")[0].toLowerCase() && (
                <div dir="auto" style={{ fontFamily: fontFor(r), fontSize: fs * (phone ? 0.95 : 1.1), color: "#5B5679" }}>
                  {r.instrumentOriginal}
                </div>
              )}
            </div>
          </div>
          {!phone && revealed && (
            <div style={{ background: "#FFF6DD", borderRadius: 12, padding: `${fs * 0.55}px ${fs * 0.7}px`, fontSize: fs * 0.92, lineHeight: 1.35, fontWeight: 700 }}>
              <span style={{ fontWeight: 900, color: "#B5662E" }}>Did you know? </span>
              {r.fact}
            </div>
          )}
        </Card>
        {klass ? (
          <Card style={{ padding: fs * 0.9 }}>
            <div style={{ fontWeight: 900, fontSize: fs, marginBottom: fs * 0.4 }}>Say it, then play it</div>
            {one ? (
              <div style={{ fontSize: fs, fontWeight: 800 }}>Clap or tap every {r.say.X ?? "beat"} on the table.</div>
            ) : (
              <>
                <div style={{ display: "flex", gap: fs * 0.7, alignItems: "center" }}>
                  <span style={{ width: fs * 2.2, height: fs * 2.2, borderRadius: "50%", background: DUM, flex: "none" }} />
                  <span style={{ fontSize: fs * 1.05, fontWeight: 900 }}>
                    {sayLow} <span style={{ fontWeight: 700, fontSize: fs * 0.8, color: "#6E6890" }}>low · flat hand, middle</span>
                  </span>
                </div>
                <div style={{ display: "flex", gap: fs * 0.7, alignItems: "center", marginTop: fs * 0.5 }}>
                  <span style={{ width: fs * 1.8, height: fs * 1.8, borderRadius: "50%", background: TAK, border: `3px solid ${TAK_RING}`, flex: "none" }} />
                  <span style={{ fontSize: fs * 1.05, fontWeight: 900 }}>
                    {sayHigh} <span style={{ fontWeight: 700, fontSize: fs * 0.8, color: "#6E6890" }}>high · fingers, edge</span>
                  </span>
                </div>
              </>
            )}
          </Card>
        ) : naming ? (
          <div />
        ) : (
          <Pad lane="low" w={side} h={Math.max(120, padH)} lit={p.lit === "low"} onTap={p.onTap} one={one} say={one ? r.say.X ?? "play" : sayLow} />
        )}
      </div>

      {/* centre: circle, notation */}
      <div style={{ position: "absolute", left: side + pad * 2, width: centerW, top: tb, bottom: pad, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ position: "relative" }}>
          <RhythmCircle r={r} size={circle} pos={view.phase === "count" ? null : view.pos} syllables={settings.syllables} dots={revealed} ghost={echoMode && yours && !klass} marks={p.marks} markScale={tabletEcho ? 1.3 : big ? 1.2 : 1} hub={hub} />
          {p.summary && !p.running && summaryBelow && (
            // the round's result, just under the circle (on the disc's bottom edge, clear of the hit circles)
            <div
              role="status"
              style={{ position: "absolute", left: "50%", top: summaryTop, transform: "translate(-50%, -50%)", whiteSpace: "nowrap", background: INK, color: "#fff", fontWeight: 900, fontSize: Math.max(12, Math.round(fs * (phone ? 0.95 : 1))), padding: `${fs * 0.25}px ${fs * 0.8}px`, borderRadius: 999, boxShadow: "0 3px 0 rgba(0,0,0,0.15)", zIndex: 2 }}
            >
              {p.summary}
            </div>
          )}
        </div>
        {settings.notation && (
          <Card style={{ padding: `${fs * 0.35}px ${fs * 0.6}px`, width: centerW }}>
            {revealed ? (
              <Notation r={r} width={centerW - fs * 1.2} current={view.phase === "listen" || view.phase === "play" ? curStep : -1} scale={notScale} syllables={settings.syllables} />
            ) : (
              <div style={{ height: notH - fs, display: "grid", placeItems: "center", fontWeight: 800, color: "#ABA6C2", fontSize: fs }}>The notes appear when you answer.</div>
            )}
          </Card>
        )}
      </div>

      {/* right column: the mode's panel, the main button, the high pad */}
      <div style={{ position: "absolute", right: pad, top: tb + 2, bottom: pad, width: side, display: "flex", flexDirection: "column", gap: pad * 0.8 }}>
        {panel}
        {!(naming && p.question && !p.result) && (
          <BigButton fs={phone ? 13 : big ? fs : 15} onClick={p.running ? p.onStop : p.onMain} colour={p.running ? "#E8383D" : GREEN} shade={p.running ? "#A61E24" : "#147A40"}>
            {mainLabel}
          </BigButton>
        )}
        <div style={{ flex: 1 }} />
        {klass ? (
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 4 }}>
            {CLASS_KIDS.map((c, i) => (
              <Puppet key={i} c={c} w={side / 4.6} state={p.running ? "hop" : "idle"} freezeAt={p.running ? undefined : 0.15 + i * 0.12} />
            ))}
          </div>
        ) : naming ? null : one ? null : (
          <Pad lane="high" w={side} h={Math.max(120, padH - (phone ? 56 : 66))} lit={p.lit === "high"} onTap={p.onTap} say={sayHigh} />
        )}
      </div>
    </div>
  );
}

// One short line after a round: "3 Perfect · 1 Early · 1 Missed".
function summarize(ratings: Rating[], extras: number, early: number, late: number): string {
  const n = (k: Rating) => ratings.filter((x) => x === k).length;
  const parts = [
    n("perfect") && `${n("perfect")} Perfect`,
    early && `${early} Early`,
    late && `${late} Late`,
    n("miss") && `${n("miss")} Missed`,
    extras && `${extras} extra`,
  ].filter(Boolean);
  return parts.join(" · ");
}

function HubText({ big, small, colour = INK, size, word }: { big: string; small: string; colour?: string; size: number; word?: boolean }) {
  return (
    <div style={{ lineHeight: 1.05, color: INK }}>
      <div style={{ fontSize: size * (word ? 0.065 : 0.12), fontWeight: 900, color: colour }}>{big}</div>
      <div style={{ fontSize: size * 0.036, fontWeight: 800, color: "#6E6890" }}>{small}</div>
    </div>
  );
}

// ---- passport ------------------------------------------------------------------------------

function Stamp({ r, size, rot, stamped, open, onOpen }: { r: Rhythm; size: number; rot: number; stamped: boolean; open: boolean; onOpen: () => void }) {
  const place = stopById(r.stop).place;
  const col = LEVEL_COLOUR[r.level] === "#3DB54A" ? "#1E8A5A" : LEVEL_COLOUR[r.level] === "#F28C28" ? "#B5332E" : "#5B3AA8";
  const inner = stamped ? (
    <div style={{ width: size, height: size, transform: `rotate(${rot}deg)`, position: "relative" }}>
      <svg width={size} height={size} viewBox="0 0 100 100" style={{ position: "absolute", inset: 0 }} aria-hidden>
        <circle cx={50} cy={50} r={47} fill="none" stroke={col} strokeWidth={3} />
        <circle cx={50} cy={50} r={41} fill={col} fillOpacity={0.06} stroke={col} strokeWidth={1.5} strokeDasharray="3 2" />
        <path id={`rv-arc-${r.id}`} d="M14 50 A36 36 0 0 1 86 50" fill="none" />
        <text fontSize={10} fontWeight={900} fill={col} letterSpacing={1}>
          <textPath href={`#rv-arc-${r.id}`} startOffset="50%" textAnchor="middle">
            {place.toUpperCase()}
          </textPath>
        </text>
      </svg>
      <div style={{ position: "absolute", left: "50%", top: size * 0.24, transform: "translateX(-50%)" }}>
        <InstrumentBadge kind={r.sound} size={size * 0.32} />
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: size * 0.58, textAlign: "center", color: col, lineHeight: 1.05 }}>
        <div style={{ fontWeight: 900, fontSize: size * 0.125 }}>{r.short ?? r.name}</div>
        {r.original.toLowerCase() !== r.name.toLowerCase() && (
          <div dir="auto" style={{ fontFamily: fontFor(r), fontWeight: 700, fontSize: size * (r.originalLang === "ar" ? 0.12 : 0.095) }}>
            {r.original}
          </div>
        )}
      </div>
    </div>
  ) : (
    <div style={{ width: size, height: size, borderRadius: "50%", border: `${Math.max(2, size * 0.025)}px dashed #CBBF9E`, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", boxSizing: "border-box", color: "#B3A887", textAlign: "center", gap: 1 }}>
      <InstrumentBadge kind={r.sound} size={size * 0.34} grey />
      <div style={{ fontWeight: 900, fontSize: size * 0.115, lineHeight: 1.1 }}>{r.short ?? r.name}</div>
      <div style={{ fontWeight: 800, fontSize: size * 0.09 }}>{open ? place : `🔒 ${LEVEL_LABEL[r.level]}`}</div>
    </div>
  );
  return (
    <button type="button" onClick={onOpen} disabled={!open} aria-label={`${r.name}${stamped ? ", stamped" : ""}`} style={{ padding: 0, border: "none", background: "transparent", cursor: open ? "pointer" : "default", fontFamily: FONT }}>
      {inner}
    </button>
  );
}

function PassportScreen({ w, h, compact: phone, proj, level, passport, kid, onBack, onExit, onOpen }: { w: number; h: number; compact: boolean; proj: boolean; level: Level; passport: Passport; kid: CharacterChoice; onBack: () => void; onExit: () => void; onOpen: (id: string) => void }) {
  const fs = phone ? 12 : proj ? 24 : 16;
  const tb = phone ? 52 : proj ? 100 : 70;
  const pad = phone ? 10 : proj ? 40 : 22;
  const bookW = w - pad * 2;
  const bookH = h - tb - pad;
  const leftW = phone ? 230 : bookW * 0.3;
  const rightW = bookW - leftW;
  const levels: Level[] = ["easy", "medium", "hard"];
  const rows: Rhythm[][] = phone ? chunk(RHYTHMS, 6) : levels.flatMap((l) => chunk(RHYTHMS.filter((x) => x.level === l), 5));
  const cols = Math.max(...rows.map((x) => x.length));
  const rowLabelW = phone ? 0 : fs * 5.5;
  const stampSize = Math.floor(Math.min((rightW - pad * 2 - rowLabelW) / cols - (phone ? 6 : 12), (bookH - pad * 2) / rows.length - (phone ? 8 : 10)));
  const rot = [-8, 5, -3, 7, -5];
  const count = (l: Level) => [RHYTHMS.filter((x) => x.level === l && isStamped(passport, x.id)).length, RHYTHMS.filter((x) => x.level === l).length];
  return (
    <div style={{ position: "absolute", inset: 0 }}>
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: tb, display: "flex", alignItems: "center", gap: fs * 0.7, padding: `0 ${fs}px`, boxSizing: "border-box" }}>
        <ExitButton onClick={onExit} compact={phone} style={proj ? { width: 70, height: 70, fontSize: 32 } : undefined} />
        <div style={{ fontWeight: 900, fontSize: fs * 1.55 }}>My Rhythm Passport</div>
        <div style={{ flex: 1 }} />
        <Chip fs={fs}>
          {stampCount(passport)} of {RHYTHMS.length} stamps
        </Chip>
        <BigButton fs={fs} onClick={onBack}>
          Back to the map ▸
        </BigButton>
      </div>
      <div style={{ position: "absolute", left: pad, top: tb, width: bookW, height: bookH, display: "flex", borderRadius: phone ? 14 : 22, background: "#7A2E2E", padding: phone ? 6 : 12, boxSizing: "border-box", boxShadow: "0 8px 0 rgba(43,39,69,0.18)" }}>
        <div style={{ width: leftW - (phone ? 6 : 12), background: "#FFF8E6", borderRadius: `${phone ? 10 : 16}px 4px 4px ${phone ? 10 : 16}px`, padding: pad * 0.8, boxSizing: "border-box", display: "flex", flexDirection: phone ? "row" : "column", alignItems: "center", gap: pad * 0.6, borderRight: "2px solid #E4D7B5", backgroundImage: "repeating-linear-gradient(135deg, rgba(181,102,46,0.05) 0 8px, transparent 8px 16px)" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: fs * 0.4 }}>
            <div style={{ display: "flex", alignItems: "center", gap: fs * 0.4, color: "#7A2E2E", fontWeight: 900, fontSize: fs * 0.95, letterSpacing: 2 }}>
              <PassportIcon size={fs * 1.4} /> {phone ? "PASSPORT" : "RHYTHM PASSPORT"}
            </div>
            <div style={{ width: phone ? 84 : proj ? 230 : 140, height: phone ? 96 : proj ? 260 : 160, borderRadius: 12, background: "#DDEFFF", border: "3px solid #E4D7B5", overflow: "hidden", display: "flex", justifyContent: "center", alignItems: "flex-end" }}>
              <Puppet c={kid} w={phone ? 84 : proj ? 220 : 136} state="happy" freezeAt={0.3} />
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: fs * 0.5, width: "100%", flex: phone ? 1 : undefined }}>
            <div style={{ fontWeight: 900, fontSize: fs * 1.2, textAlign: phone ? "left" : "center" }}>Ritmo Explorer</div>
            {levels.map((l) => {
              const [a, b] = count(l);
              return (
                <div key={l} style={{ display: "flex", alignItems: "center", gap: fs * 0.5, fontWeight: 900, fontSize: fs * 0.9 }}>
                  <span style={{ width: fs * 4.2 }}>{LEVEL_LABEL[l]}</span>
                  <div style={{ flex: 1, minWidth: 30, height: fs * 0.7, borderRadius: 99, background: "#EFE6CC", overflow: "hidden" }}>
                    <div style={{ width: `${(a / b) * 100}%`, height: "100%", background: LEVEL_COLOUR[l] }} />
                  </div>
                  <span style={{ width: fs * 2.4, textAlign: "right" }}>
                    {a}/{b}
                  </span>
                </div>
              );
            })}
            {!phone && (
              <div style={{ marginTop: fs * 0.4, fontSize: fs * 0.82, fontWeight: 800, color: "#8A7A55", textAlign: "center", lineHeight: 1.35 }}>
                Get 3 stars in Echo and in Play Along to earn a stamp.
                <br />
                Saved on this device.
              </div>
            )}
          </div>
        </div>
        <div style={{ width: rightW, background: "#FFF8E6", borderRadius: `4px ${phone ? 10 : 16}px ${phone ? 10 : 16}px 4px`, padding: `${pad * 0.5}px ${pad * 0.8}px`, boxSizing: "border-box", display: "flex", flexDirection: "column", justifyContent: "space-around" }}>
          {rows.map((row, i) => {
            const l = row[0].level;
            const first = rows.findIndex((x) => x[0].level === l) === i;
            return (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: phone ? 6 : 12 }}>
                {!phone && <div style={{ width: rowLabelW, flex: "none", fontWeight: 900, fontSize: fs * 0.85, color: LEVEL_COLOUR[l] }}>{first ? LEVEL_LABEL[l].toUpperCase() : ""}</div>}
                {row.map((x, k) => (
                  <Stamp key={x.id} r={x} size={stampSize} rot={rot[(k + i) % rot.length]} stamped={isStamped(passport, x.id)} open={isOpen(x, level)} onOpen={() => onOpen(x.id)} />
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function chunk<T>(a: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n));
  return out;
}

function StampCelebration({ r, onClose }: { r: Rhythm; onClose: () => void }) {
  return (
    <div role="dialog" aria-label="New stamp" style={{ position: "absolute", inset: 0, background: "rgba(43,39,69,0.55)", display: "grid", placeItems: "center", zIndex: 21 }} onClick={onClose}>
      <Card style={{ padding: 28, display: "flex", flexDirection: "column", alignItems: "center", gap: 12, textAlign: "center" }}>
        <div style={{ fontWeight: 900, fontSize: 26 }}>New passport stamp! 🎉</div>
        <Stamp r={r} size={150} rot={-6} stamped open onOpen={onClose} />
        <div style={{ fontWeight: 800, color: "#6E6890" }}>You mastered {r.name}.</div>
        <BigButton fs={16} onClick={onClose}>
          Hooray!
        </BigButton>
      </Card>
    </div>
  );
}

