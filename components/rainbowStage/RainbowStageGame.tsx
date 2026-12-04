"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import SvgPuppet from "@/components/characters/SvgPuppet";
import type { CharacterChoice, CharacterKind } from "@/components/characters/choice";
import { ExitButton, LeaveConfirm, PauseButton, useGameExit } from "@/components/GameExit";
import { LevelChip, levelOptions } from "@/components/LevelChip";
import { RotateDeviceOverlay, usePhonePortrait, useShortLandscape } from "@/components/RotateDevice";
import { getAudioContext, playFeedback, schedulePianoTone, unlockNoteAudio } from "@/lib/playNote";
import { loadCalibration } from "@/lib/rhythmJump";
import type { Rating } from "@/lib/rhythmJump";
import {
  INSTRUMENTS,
  INSTRUMENT_KEYS,
  LEVELS,
  PARTS,
  PART_KEYS,
  RHYTHM_INFO,
  RHYTHM_LANES,
  TEMPO,
  TIME_INFO,
  FINGERINGS,
  type Fingering,
  accuracy,
  arrange,
  barLines,
  clampTempo,
  colorOf,
  countInClicks,
  judgeTap,
  metronomeClicks,
  missedBy,
  moveLabel,
  newScheduler,
  noteName,
  phraseAt,
  phrasesOf,
  playStart,
  posAt,
  quarterSeconds,
  scheduleUntil,
  setSchedulerTempo,
  starsFor,
  targetKeyOf,
  targetsFor,
  windowsFor,
  type Arrangement,
  type Click,
  type InstrumentId,
  type Level,
  type PartEvent,
  type PartId,
  type Phrase,
  type Scheduler,
  type Song,
  type StageSettings,
  type Target,
  type Win,
} from "@/lib/rainbowStage/music";
import { GOLD, INK, Mover, Pad, RainbowShell, Recorder, STAGE_BG, StaffNotes, StaffPaper, StageFloor, staffBottom, staffHeight, type LaneLook } from "./StageArt";
import { StageBus, playHit } from "./sound";

// Rainbow Stage (Play-Along), stage 1: performing together. Coloured lanes
// carry the notes to a play line on a concert stage; a note is played as
// it reaches the line. Class mode (a projector, 16:9): the class plays real
// instruments, the teacher drives it from the keyboard or a clicker, and
// nothing is scored. Practice mode (a tablet): the child taps the lanes or
// keys and the timing is scored like Rhythm Jump (its calibration too),
// with stars.

const Calibration = dynamic(() => import("@/components/rhythmJump/Calibration"), { ssr: false });

interface Props {
  settings: StageSettings;
  base: Song; // the chosen song, before any move for the instrument
  character: CharacterChoice;
  onSettings: () => void;
  onLevel?: (level: Level) => void;
  // In-game changes (tempo, parts, instrument …) kept for next time.
  onChange?: (patch: Partial<StageSettings>) => void;
}

const CLASS_W = 1920;
const CLASS_H = 1080;
const ALL_KINDS: CharacterKind[] = ["girl", "fox", "boy", "cat", "note"];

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

type Phase = "ready" | "play" | "done";

interface Item {
  start: number;
  dur: number;
  ev?: PartEvent;
  click?: Click;
}

interface Transport {
  sch: Scheduler<Item>;
  bus: StageBus | null;
  aOff: number; // audio time − page time
  items: Item[];
  timer: number;
  from: number;
}

// Where a lane / key / bar is, for drawing the notes on it.
interface Geometry {
  w: number;
  h: number;
  compact: boolean;
  klass: boolean;
  topH: number;
  font: number;
  pad: number;
  area: { x: number; y: number; w: number; h: number }; // the lanes / keys
  staff: { x: number; y: number; w: number; s: number } | null;
  floor: { y: number; h: number } | null;
  side: number; // the recorder's fingering panel width (0: none)
}

function geometry(w: number, h: number, compact: boolean, klass: boolean, view: string, notation: boolean): Geometry {
  if (klass) {
    const keys = view === "keys" || view === "bars";
    const staffOn = notation && view !== "rhythm";
    return {
      w: CLASS_W,
      h: CLASS_H,
      compact: false,
      klass: true,
      topH: 104,
      font: 24,
      pad: 24,
      area: keys ? { x: 24, y: staffOn ? 290 : 130, w: CLASS_W - 48, h: staffOn ? 600 : 760 } : { x: 24, y: 136, w: CLASS_W - 48, h: staffOn ? 568 : 740 },
      staff: staffOn ? (keys ? { x: 24, y: 116, w: CLASS_W - 48, s: 20 } : { x: 24, y: 722, w: CLASS_W - 48, s: 20 }) : null,
      floor: { y: 902, h: 178 },
      side: view === "recorder" ? 420 : 0,
    };
  }
  const pad = compact ? 8 : 14;
  const topH = compact ? 58 : 76;
  const keys = view === "keys" || view === "bars";
  const s = notation && h >= 480 ? Math.max(10, Math.min(15, h * 0.016)) : 0;
  const staffH = s ? staffHeight(s) + 10 : 0;
  const floorH = compact ? 0 : h > 900 ? 170 : 86;
  const areaY = topH + (keys && s ? staffH : 0);
  const areaH = h - areaY - floorH - (keys ? 0 : staffH) - pad;
  return {
    w,
    h,
    compact,
    klass: false,
    topH,
    font: compact ? 16 : w < 900 ? 17 : 19,
    pad,
    area: { x: pad, y: areaY, w: w - pad * 2, h: areaH },
    staff: s ? { x: pad, y: keys ? topH : topH + areaH + 8, w: w - pad * 2, s } : null,
    floor: floorH ? { y: h - floorH, h: floorH } : null,
    side: view === "recorder" ? Math.round(Math.min(w * (compact ? 0.24 : 0.3), 340)) : 0,
  };
}

export default function RainbowStageGame({ settings, base, character, onSettings, onLevel, onChange }: Props) {
  const compact = useShortLandscape();
  const phonePortrait = usePhonePortrait();
  const vp = useViewport();
  const klass = settings.mode === "class";
  const level = settings.level;

  // --- what can change during the game ---------------------------------------------------
  const [instId, setInstId] = useState<InstrumentId>(settings.instrument);
  const [show, setShow] = useState(settings.show);
  const [mute, setMute] = useState(settings.mute);
  const [countIn, setCountIn] = useState(settings.countIn);
  const [metronome, setMetronome] = useState(settings.metronome);
  const [names, setNames] = useState(settings.names);
  const [notation, setNotation] = useState(settings.notation);
  const [noteNames, setNoteNames] = useState(settings.noteNames);
  const [fingering, setFingering] = useState<Fingering>(settings.fingering);
  const [loop, setLoop] = useState(false);
  const [panel, setPanel] = useState(false);
  const [groups, setGroups] = useState<Record<PartId, number>>({ melody: 1, bass: 2, chords: 3, rhythm: 4 });

  // The instrument, or (a melody that doesn't fit it) the first one it fits.
  const fitted = useMemo(() => {
    const want = arrange(base, INSTRUMENTS[instId], level);
    if (want) return { arr: want, inst: instId, refused: null as InstrumentId | null };
    for (const k of INSTRUMENT_KEYS) {
      const a = arrange(base, INSTRUMENTS[k], level);
      if (a) return { arr: a, inst: k, refused: instId };
    }
    throw new Error("no instrument fits");
  }, [base, instId, level]);
  const arr: Arrangement = fitted.arr;
  const inst = INSTRUMENTS[fitted.inst];
  const song = arr.song;
  const view = inst.view;

  const [bpm, setBpm] = useState(() => settings.bpm ?? clampTempo(Math.round((base.bpm * (level === "easy" ? 0.85 : level === "hard" ? 1.1 : 1)) / TEMPO.step) * TEMPO.step));
  const qs = quarterSeconds(song.time, bpm);
  const phrases = useMemo(() => phrasesOf(song), [song]);
  const lines = useMemo(() => barLines(song), [song]);

  const remember = (patch: Partial<StageSettings>) => onChange?.(patch);

  // practice: show the melody (or the rhythm part for body percussion)
  const shown: Record<PartId, boolean> = klass ? show : view === "rhythm" ? { melody: false, bass: false, chords: false, rhythm: true } : { melody: true, bass: false, chords: false, rhythm: false };
  const visible = useMemo(() => arr.events.filter((e) => shown[e.part] && (view === "rhythm" ? e.part === "rhythm" : e.part !== "rhythm")), [arr, shown.melody, shown.bass, shown.chords, shown.rhythm, view]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- layout --------------------------------------------------------------------------------
  const G = geometry(vp.w, vp.h, compact, klass, view, notation);
  const scale = klass ? Math.min(vp.w / CLASS_W, vp.h / CLASS_H) : 1;

  // --- practice scoring ---------------------------------------------------------------------
  const targets: Target[] = useMemo(() => (klass ? [] : targetsFor(arr, inst, qs)), [klass, arr, inst, qs]);
  const wins: Win[] = useMemo(() => windowsFor(targets, level), [targets, level]);
  const [results, setResults] = useState<(Rating | null)[]>([]);
  const resultsRef = useRef<(Rating | null)[]>([]);
  const [slips, setSlips] = useState(0);
  const [phase, setPhase] = useState<Phase>(klass ? "play" : "ready");
  const [pop, setPop] = useState<{ text: string; color: string; key: number; lane: string } | null>(null);
  const [cheer, setCheer] = useState(0);
  const [calibrating, setCalibrating] = useState(false);
  const [delayMs, setDelayMs] = useState(0);
  useEffect(() => setDelayMs(loadCalibration() ?? 0), []);
  useEffect(() => {
    resultsRef.current = targets.map(() => null);
    setResults(resultsRef.current);
    setSlips(0);
  }, [targets]);

  // --- the transport ------------------------------------------------------------------------
  const tp = useRef<Transport | null>(null);
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [phraseIdx, setPhraseIdx] = useState(0);
  const [count, setCount] = useState<number | null>(null);
  const [live, setLive] = useState<string>("");
  const [bar, setBar] = useState(-1);
  const [melIdx, setMelIdx] = useState(0); // the melody note playing now, or the next one
  const posRef = useRef(0);
  const settingsRef = useRef({ metronome, mute, loop, phrases, qs });
  settingsRef.current = { metronome, mute, loop, phrases, qs };
  const melodyGain = klass ? 1 : 0.45; // practice: the tune is a quiet guide under the child's taps

  const stop = useCallback(() => {
    const t = tp.current;
    if (!t) return;
    window.clearInterval(t.timer);
    t.bus?.cancel();
    tp.current = null;
    setPlaying(false);
    setCount(null);
  }, []);
  useEffect(() => stop, [stop]);

  const pump = useCallback(() => {
    const t = tp.current;
    if (!t) return;
    const now = performance.now() / 1000;
    for (const it of scheduleUntil(t.sch, t.items, now + 0.2)) {
      const at = it.at + t.aOff;
      if (!t.bus) continue;
      const x = it.item;
      if (x.click) {
        if (x.click.count !== null || settingsRef.current.metronome) t.bus.click(at, x.click.accent);
      } else if (x.ev) {
        if (x.ev.part === "rhythm" && x.ev.lane) t.bus.hit(x.ev.lane, at);
        else if (x.ev.midi !== null) t.bus.note(x.ev.part, x.ev.midi, at, it.seconds);
      }
    }
  }, []);

  const startFrom = useCallback(
    (pos: number, withCount: boolean) => {
      stop();
      unlockNoteAudio();
      const c = getAudioContext();
      if (c && c.state !== "running") c.resume().catch(() => {});
      const s = settingsRef.current;
      const start = playStart(song, pos, withCount);
      const line = pos <= 1e-6 ? song.pickup : pos;
      const items: Item[] = [
        ...arr.events.filter((e) => e.start >= pos - 1e-6).map((ev) => ({ start: ev.start, dur: ev.dur, ev })),
        ...(withCount ? countInClicks(song, line).filter((k) => k.at >= start - 1e-6).map((click) => ({ start: click.at, dur: 0.1, click })) : []),
        ...metronomeClicks(song)
          .filter((k) => k.at >= pos - 1e-6)
          .map((click) => ({ start: click.at, dur: 0.1, click })),
      ].sort((a, b) => a.start - b.start);
      const ph = phraseAt(s.phrases, pos);
      const now = performance.now() / 1000 + 0.12;
      const sch = newScheduler<Item>(start, now, s.qs, song.length, s.loop ? { start: ph.start, end: ph.end } : null);
      const bus = c ? new StageBus(c, s.mute, melodyGain) : null;
      tp.current = { sch, bus, aOff: c ? c.currentTime - performance.now() / 1000 : 0, items, timer: window.setInterval(pump, 30), from: pos };
      pump();
      setPlaying(true);
    },
    [arr, song, stop, pump, melodyGain]
  );

  // live changes while playing
  useEffect(() => {
    const t = tp.current;
    if (t) setSchedulerTempo(t.sch, qs);
  }, [qs]);
  useEffect(() => {
    const t = tp.current;
    if (!t) return;
    const ph = phrases[phraseIdx];
    t.sch.loop = loop && ph ? { start: ph.start, end: ph.end } : null;
  }, [loop, phraseIdx, phrases]);
  useEffect(() => {
    const t = tp.current;
    if (t?.bus) for (const p of PART_KEYS) t.bus.setMuted(p, mute[p], melodyGain);
  }, [mute, melodyGain]);

  // A new song arrangement (another instrument): stop and go back to the start.
  useEffect(() => {
    stop();
    posRef.current = playStart(song, 0, false);
    setPhraseIdx(0);
    if (!klass) setPhase("ready");
  }, [arr]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- the frame loop: moves the notes, follows the music -----------------------------------
  const lanesRef = useRef<SVGGElement>(null);
  const staffRef = useRef<SVGGElement>(null);
  const fallRef = useRef<SVGGElement>(null);
  const cursorRef = useRef<SVGGElement>(null);
  const geo = useRef({ lineX: 0, ppb: 0, lineY: 0, ppbV: 0, staffX0: 0, staffPpb: 0 });
  const onEnd = useRef<() => void>(() => {});
  const frame = useRef<(pos: number) => void>(() => {});

  useEffect(() => {
    let raf = 0;
    const loopFn = () => {
      raf = requestAnimationFrame(loopFn);
      const t = tp.current;
      if (t) {
        const pos = posAt(t.sch.segments, performance.now() / 1000);
        posRef.current = pos;
        if (t.sch.done && pos >= song.length + 0.05) {
          stop();
          onEnd.current();
          return;
        }
      }
      frame.current(posRef.current);
    };
    raf = requestAnimationFrame(loopFn);
    return () => cancelAnimationFrame(raf);
  }, [song.length, stop]);

  frame.current = (pos) => {
    const g = geo.current;
    lanesRef.current?.setAttribute("transform", `translate(${(g.lineX - pos * g.ppb).toFixed(1)} 0)`);
    staffRef.current?.setAttribute("transform", `translate(${(g.lineX - pos * g.ppb).toFixed(1)} 0)`);
    fallRef.current?.setAttribute("transform", `translate(0 ${(pos * g.ppbV).toFixed(1)})`);
    const ph = phraseAt(phrases, Math.max(0, pos));
    cursorRef.current?.setAttribute("transform", `translate(${(g.staffX0 + (pos - ph.start) * g.staffPpb).toFixed(1)} 0)`);
    // what is sounding now (lights the pads, the keys, the fingering)
    const nowKeys = visible.filter((e) => e.start <= pos + 1e-6 && pos < e.start + e.dur - 0.02).map(keyOfEvent);
    const sig = [...new Set(nowKeys)].sort().join(",");
    if (sig !== live) setLive(sig);
    // the count-in number
    if (tp.current) {
      const t = tp.current;
      const c = t.items.find((x) => x.click?.count && pos >= x.start - 1e-6 && pos < x.start + TIME_BEAT(song));
      const n = c?.click?.count ?? null;
      if (n !== count) setCount(n);
    }
    if (pos >= 0 && ph.index !== phraseIdx && tp.current) setPhraseIdx(ph.index);
    let mi = song.notes.findIndex((n) => n.start + n.dur > pos + 1e-6);
    if (mi < 0) mi = song.notes.length - 1;
    if (mi !== melIdx) setMelIdx(mi);
    const b = Math.floor((pos - song.pickup) / barQOf(song));
    if (b !== bar) setBar(b);
    // practice: notes that went by unplayed are misses
    if (!klass && phase === "play" && tp.current) {
      const missed = missedBy(pos * qs, targets, wins, resultsRef.current);
      if (missed.length) {
        const next = [...resultsRef.current];
        for (const i of missed) next[i] = "miss";
        resultsRef.current = next;
        setResults(next);
      }
    }
  };

  // --- class controls --------------------------------------------------------------------------
  const playPause = () => {
    if (playing) {
      const ph = phraseAt(phrases, Math.max(0, posRef.current));
      stop();
      posRef.current = ph.start;
      setPhraseIdx(ph.index);
    } else startFrom(phrases[phraseIdx]?.start ?? 0, countIn);
  };
  const jump = (d: number) => {
    const i = Math.max(0, Math.min(phrases.length - 1, phraseIdx + d));
    setPhraseIdx(i);
    const at = phrases[i].start;
    if (playing) startFrom(at, countIn);
    else posRef.current = at;
  };
  const changeTempo = (d: number) => {
    const v = clampTempo(bpm + d);
    setBpm(v);
    remember({ bpm: v });
  };
  const toggleMute = (p: PartId) => {
    const next = { ...mute, [p]: !mute[p] };
    setMute(next);
    remember({ mute: next });
  };
  const toggleShow = (p: PartId) => {
    const next = { ...show, [p]: !show[p] };
    if (!PART_KEYS.some((k) => next[k])) return;
    setShow(next);
    remember({ show: next });
  };
  onEnd.current = () => {
    if (klass) {
      posRef.current = 0;
      setPhraseIdx(0);
      return;
    }
    setPhase("done");
    setCheer((k) => k + 1);
  };

  // --- practice: taps ---------------------------------------------------------------------------
  const tap = (key: string, timeStamp: number) => {
    if (klass || paused) return;
    playTapSound(key);
    flashPad(key);
    if (phase !== "play" || !tp.current) return;
    const t = tp.current;
    const tPage = timeStamp / 1000 - delayMs / 1000;
    const pos = posAt(t.sch.segments, tPage);
    const r = judgeTap(pos * qs, key, targets, wins, resultsRef.current, song.length * qs);
    if (r.kind === "ignore") return;
    if (r.kind === "hit") {
      const next = [...resultsRef.current];
      next[r.index] = r.rating;
      resultsRef.current = next;
      setResults(next);
      setPop({ text: r.rating === "perfect" ? "Perfect! ✨" : "Good!", color: r.rating === "perfect" ? GOLD : "#9FD3FF", key: Date.now(), lane: key });
      if (r.rating === "perfect") setCheer((k) => k + 1);
      return;
    }
    setSlips((n) => n + 1);
    setPop({ text: r.kind === "wrong" ? "Other note!" : "Oops!", color: "#FFB18A", key: Date.now(), lane: key });
  };
  const [flash, setFlash] = useState<{ key: string; n: number }>({ key: "", n: 0 });
  const flashPad = (key: string) => setFlash((f) => ({ key, n: f.n + 1 }));
  const playTapSound = (key: string) => {
    const c = getAudioContext();
    if (!c) return;
    if (c.state !== "running") c.resume().catch(() => {});
    if (key.startsWith("r:")) playHit(c, c.destination, key.slice(2) as (typeof RHYTHM_LANES)[number], c.currentTime + 0.005);
    else schedulePianoTone(c, c.destination, Number(key.slice(1)), c.currentTime + 0.005, 0.5);
  };

  const startPractice = () => {
    resultsRef.current = targets.map(() => null);
    setResults(resultsRef.current);
    setSlips(0);
    setPop(null);
    setPhase("play");
    setPaused(false);
    startFrom(0, true);
  };

  // --- pause / exit / keys ------------------------------------------------------------------------
  const pause = () => {
    if (klass) {
      if (playing) playPause();
      return;
    }
    if (phase !== "play" || paused) return;
    stop();
    setPaused(true);
  };
  const resume = () => {
    setPaused(false);
    if (klass || phase !== "play") return;
    // again from the start of the phrase (its notes not judged yet)
    const ph = phraseAt(phrases, Math.max(0, posRef.current));
    const next = resultsRef.current.map((r, i) => (targets[i].start >= ph.start - 1e-6 ? null : r));
    resultsRef.current = next;
    setResults(next);
    setPhraseIdx(ph.index);
    startFrom(ph.start, true);
  };
  const exit = useGameExit({
    pause: () => {
      if (playing) stop();
    },
    resume: () => {
      if (!klass && phase === "play" && !paused) resume();
    },
    inRun: () => (klass ? false : phase === "play"),
  });

  const laneKeys = useMemo(() => laneOrder(arr, view, klass, fitted.inst), [arr, view, klass, fitted.inst]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (exit.askingRef.current || calibrating) return;
      const k = e.key;
      if (klass) {
        if (k === " " || k === "b" || k === "B" || k === "." || k === "Enter") {
          e.preventDefault();
          if (!e.repeat) playPause();
        } else if (k === "ArrowRight" || k === "PageDown") {
          e.preventDefault();
          jump(1);
        } else if (k === "ArrowLeft" || k === "PageUp") {
          e.preventDefault();
          jump(-1);
        } else if (k === "l" || k === "L") setLoop((v) => !v);
        else if (k === "+" || k === "=") changeTempo(TEMPO.step);
        else if (k === "-" || k === "_") changeTempo(-TEMPO.step);
        else if (k === "m" || k === "M") toggleMute("melody");
        else if (k === "Escape") setPanel(false);
        return;
      }
      if (k === "Escape" || k === "p" || k === "P") {
        e.preventDefault();
        if (paused) resume();
        else pause();
        return;
      }
      // computer keys A S D F G H J K play the lanes, top to bottom / left to right
      const i = "asdfghjk".indexOf(k.toLowerCase());
      if (i >= 0 && i < laneKeys.length && !e.repeat) tap(laneKeys[i], e.timeStamp);
      if ((k === " " || k === "Enter") && phase === "ready") {
        e.preventDefault();
        startPractice();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // --- what shows ---------------------------------------------------------------------------------
  const done = results.filter((r) => r !== null).length;
  const hits = results.filter((r) => r === "perfect" || r === "good").length;
  const misses = results.filter((r) => r === "miss").length;
  const acc = accuracy(results, slips);
  const stars = starsFor(acc);
  const liveSet = useMemo(() => new Set(live ? live.split(",") : []), [live]);
  const moved = fitted.arr.move ? moveLabel(fitted.arr.move, base.tonic, names) : "";
  const cast = useMemo(() => [character, ...ALL_KINDS.filter((k) => k !== character.kind).map((kind, i) => ({ kind, skin: (i * 2 + 1) % 5, outfit: (i + 2) % 6 }))], [character]);
  const chip = (extra?: CSSProperties): CSSProperties => ({
    height: G.klass ? 60 : G.compact ? 44 : 48,
    padding: G.klass ? "0 22px" : G.compact ? "0 12px" : "0 16px",
    borderRadius: 999,
    background: "rgba(255,255,255,0.94)",
    color: INK,
    fontWeight: 900,
    fontSize: G.font,
    display: "flex",
    alignItems: "center",
    gap: 8,
    whiteSpace: "nowrap",
    boxShadow: "0 3px 0 rgba(0,0,0,0.18)",
    border: "none",
    flex: "0 0 auto",
  });
  const roundBig: CSSProperties | undefined = G.klass ? { width: 60, height: 60, fontSize: 28 } : undefined;

  const stage = (
    <div style={{ position: "absolute", left: 0, top: 0, width: G.w, height: G.h, background: STAGE_BG, overflow: "hidden", transform: klass ? `translate(${(vp.w - CLASS_W * scale) / 2}px, ${(vp.h - CLASS_H * scale) / 2}px) scale(${scale})` : undefined, transformOrigin: "0 0" }}>
      <RainbowShell w={G.w} h={G.h} opacity={0.14} />
      <svg width={G.w} height={G.h} style={{ position: "absolute", inset: 0 }} aria-hidden={klass}>
        {G.floor && <StageFloor x={0} y={G.floor.y} w={G.w} h={G.floor.h} />}
        {view === "keys" || view === "bars" ? (
          <KeysView G={G} arr={arr} view={view} visible={visible} liveSet={liveSet} names={names} noteNames={noteNames} fallRef={fallRef} cursorRef={cursorRef} geo={geo} phrases={phrases} phraseIdx={phraseIdx} lines={lines} onTap={tap} flash={flash} interactive={!klass} xylo={fitted.inst === "xylophone"} />
        ) : (
          <LanesView melIdx={melIdx} G={G} arr={arr} view={view} inst={fitted.inst} laneKeys={laneKeys} visible={visible} liveSet={liveSet} names={names} noteNames={noteNames} lanesRef={lanesRef} staffRef={staffRef} geo={geo} lines={lines} onTap={tap} flash={flash} interactive={!klass} klass={klass} groups={klass && PART_KEYS.filter((p) => show[p]).length > 1 ? groups : null} fingering={fingering} />
        )}
        {/* the cast */}
        {G.floor && klass && cast.map((c, i) => <Puppet key={i} c={c} x={40 + i * 135} y={G.floor!.y - 26} h={196} hop={playing ? bar : -1} />)}
        {G.floor && !klass && <Puppet c={character} x={G.pad + 6} y={G.floor.y - G.floor.h * 0.55} h={Math.min(G.floor.h * 1.35, 200)} happy={cheer} />}
        {!G.floor && !klass && <Puppet c={character} x={G.w - 170} y={2} h={54} happy={cheer} />}
      </svg>

      {/* top bar */}
      <div style={{ position: "absolute", top: G.klass ? 22 : G.compact ? 7 : 14, left: G.pad, right: G.pad, display: "flex", alignItems: "center", gap: G.klass ? 12 : G.compact ? 6 : 10, zIndex: 8 }}>
        <div style={chip({ background: "linear-gradient(90deg,#FFD21F,#FF8A1F)", maxWidth: G.klass ? 520 : G.compact ? 200 : 300, overflow: "hidden", textOverflow: "ellipsis" })}>
          <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>🌈 {song.title}</span>
        </div>
        <LevelChip
          options={levelOptions(LEVELS)}
          value={level}
          onChange={onLevel}
          inRound={() => (klass ? playing : phase === "play")}
          pause={() => {
            if (playing) stop();
          }}
          resume={() => {
            if (!klass && phase === "play" && !paused) resume();
          }}
          compact={G.compact}
          fontSize={G.font}
          style={G.klass ? { height: 60 } : undefined}
        />
        {klass ? (
          <>
            <div style={chip()}>
              Phrase {phraseIdx + 1} of {phrases.length}
            </div>
            <div style={chip({ padding: "0 8px" })}>
              <button type="button" aria-label="Slower" onClick={() => changeTempo(-TEMPO.step)} style={miniBtn}>
                −
              </button>
              {TIME_INFO[arr.song.time].beatQ === 1.5 ? "♩." : "♩"} = {bpm}
              <button type="button" aria-label="Faster" onClick={() => changeTempo(TEMPO.step)} style={miniBtn}>
                +
              </button>
            </div>
            <button type="button" onClick={() => setLoop((v) => !v)} style={chip(loop ? { background: GOLD } : { background: "rgba(255,255,255,0.25)", color: "#fff", boxShadow: "none" })} aria-pressed={loop}>
              🔁 {loop ? "Looping" : "Loop off"}
            </button>
          </>
        ) : (
          phase !== "ready" && (
            <div style={chip()}>
              <span style={{ color: "#1F8A47" }}>✓ {hits}</span>
              {!G.compact && <span style={{ color: "#C24444" }}>✗ {misses}</span>}
            </div>
          )
        )}
        <div style={{ flex: 1 }} />
        {klass && (
          <>
            <button type="button" onClick={() => setPanel(true)} style={chip()}>
              {inst.icon} {inst.label} ▾
            </button>
            <button type="button" onClick={() => setPanel((v) => !v)} style={chip(panel ? { background: GOLD } : undefined)} aria-pressed={panel}>
              🎛 Parts
            </button>
          </>
        )}
        <PauseButton onClick={pause} compact={G.compact} paused={klass ? !playing : paused} style={roundBig} />
        <ExitButton onClick={exit.ask} compact={G.compact} style={roundBig} />
      </div>

      {/* notices: moved key, refused instrument */}
      {(moved || fitted.refused) && (
        <div style={{ position: "absolute", top: G.topH - (G.klass ? 4 : 2), left: G.area.x + G.side, maxWidth: G.w * 0.7, zIndex: 6, pointerEvents: "none" }}>
          <span style={{ display: "inline-block", background: "#E9EEFC", color: "#3B5CC4", fontWeight: 900, fontSize: G.klass ? 22 : G.compact ? 13 : 15, borderRadius: 999, padding: G.klass ? "6px 18px" : "4px 12px" }}>
            {fitted.refused ? `This song doesn't fit the ${INSTRUMENTS[fitted.refused].label.toLowerCase()}: playing it on the ${inst.label.toLowerCase()}. ` : ""}
            {moved && `↕ ${moved} the ${inst.label.toLowerCase()}`}
          </span>
        </div>
      )}

      {/* class: transport and the keys to press */}
      {klass && G.floor && (
        <div style={{ position: "absolute", right: 24, bottom: 30, display: "flex", alignItems: "center", gap: 12, color: "#fff", fontWeight: 800, fontSize: 21, background: "rgba(11,19,48,0.78)", padding: "12px 18px", borderRadius: 22, zIndex: 7 }}>
          <button type="button" onClick={() => jump(-1)} aria-label="Previous phrase" style={transportBtn}>
            ⏮
          </button>
          <button type="button" onClick={playPause} aria-label={playing ? "Pause" : "Play"} style={{ ...transportBtn, background: "#5BBE7E", width: 84 }}>
            {playing ? "❚❚" : "▶"}
          </button>
          <button type="button" onClick={() => jump(1)} aria-label="Next phrase" style={transportBtn}>
            ⏭
          </button>
          <span style={{ width: 6 }} />
          <Key k="Space" /> play / pause <Key k="←" />
          <Key k="→" /> phrase <Key k="L" /> loop <Key k="+" />
          <Key k="−" /> tempo <Key k="M" /> melody {mute.melody ? "🔇" : "🔊"}
        </div>
      )}

      {/* the count-in */}
      {count !== null && (
        <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", zIndex: 9, pointerEvents: "none" }}>
          <div className="rs-in" key={count} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: G.klass ? 20 : 10, background: "rgba(11,19,48,0.85)", padding: G.klass ? "28px 54px" : G.compact ? "12px 24px" : "18px 34px", borderRadius: G.klass ? 40 : 26 }}>
            <div style={{ display: "flex", gap: G.klass ? 30 : 14 }}>
              {Array.from({ length: Math.max(count, countBeats(song)) }, (_, i) => {
                const n = i + 1;
                const d = G.klass ? 150 : G.compact ? 64 : 96;
                return (
                  <div key={n} style={{ width: d, height: d, borderRadius: "50%", display: "grid", placeItems: "center", fontSize: d * 0.62, fontWeight: 900, background: n === count ? GOLD : n < count ? "rgba(255,255,255,0.3)" : "rgba(255,255,255,0.1)", color: n === count ? INK : "#fff", transform: n === count ? "scale(1.12)" : undefined }}>
                    {n}
                  </div>
                );
              })}
            </div>
            <div style={{ color: "#fff", fontWeight: 900, fontSize: G.klass ? 44 : G.compact ? 18 : 24 }}>{klass ? "Get ready… everyone together!" : "Get ready…"}</div>
          </div>
        </div>
      )}

      {/* practice feedback */}
      {pop && Date.now() - pop.key < 900 && !klass && (
        <div key={pop.key} className="rs-pop" style={{ position: "absolute", left: geo.current.lineX + 16, top: G.area.y + 6, zIndex: 9, pointerEvents: "none", background: pop.color, color: INK, fontWeight: 900, fontSize: G.compact ? 18 : 22, borderRadius: 999, padding: "6px 16px" }}>
          {pop.text}
        </div>
      )}

      {klass && panel && (
        <ClassPanel
          beat={TIME_INFO[arr.song.time].beatQ === 1.5 ? "♩." : "♩"}
          inst={fitted.inst}
          onInst={(k) => {
            setInstId(k);
            setShow((s) => (k === "body" ? { ...s, rhythm: true } : s));
            remember({ instrument: k });
          }}
          show={show}
          mute={mute}
          groups={groups}
          onGroup={(p) => setGroups((g) => ({ ...g, [p]: (g[p] % 4) + 1 }))}
          onShow={toggleShow}
          onMute={toggleMute}
          onQuick={(q) => {
            const nextShow = { melody: true, bass: q === "melody+bass" || q === "all" || q === "no-melody", chords: q === "all" || q === "no-melody", rhythm: q === "all" };
            const nextMute = { ...mute, melody: q === "no-melody" };
            setShow(nextShow);
            setMute(nextMute);
            remember({ show: nextShow, mute: nextMute });
          }}
          names={names}
          onNames={(n) => {
            setNames(n);
            remember({ names: n });
          }}
          notation={notation}
          onNotation={() => {
            setNotation(!notation);
            remember({ notation: !notation });
          }}
          fingering={fingering}
          onFingering={(f) => {
            setFingering(f);
            remember({ fingering: f });
          }}
          noteNames={noteNames}
          onNoteNames={() => {
            setNoteNames(!noteNames);
            remember({ noteNames: !noteNames });
          }}
          countIn={countIn}
          onCountIn={() => {
            setCountIn(!countIn);
            remember({ countIn: !countIn });
          }}
          metronome={metronome}
          onMetronome={() => {
            setMetronome(!metronome);
            remember({ metronome: !metronome });
          }}
          bpm={bpm}
          onBpm={(v) => {
            setBpm(v);
            remember({ bpm: v });
          }}
          onClose={() => setPanel(false)}
          onSettings={onSettings}
        />
      )}
    </div>
  );

  return (
    <main data-mode={settings.mode} data-instrument={fitted.inst} data-phase={phase} style={{ position: "fixed", inset: 0, overflow: "hidden", background: "#0B1330", color: INK, touchAction: "manipulation", userSelect: "none", WebkitUserSelect: "none" }}>
      {stage}

      {!klass && phase === "ready" && !paused && (
        <Panel title={song.title} compact={G.compact}>
          <div style={{ fontWeight: 800, opacity: 0.75 }}>
            {view === "rhythm" ? "Tap stomp, clap, snap and drum as each one reaches the line." : view === "keys" ? "Tap the key as each note reaches it." : view === "bars" ? "Tap the bar as each note reaches it." : "Tap the coloured pad as each note reaches the line."} First, count in: 1 2 3 4!
          </div>
          <button type="button" onClick={startPractice} style={{ ...bigButton("#67C687", "#3E9160", G.compact), width: "100%" }}>
            Play ▶
          </button>
          <div style={{ display: "flex", gap: 10 }}>
            <button type="button" onClick={() => setCalibrating(true)} style={{ ...bigButton("#FFFFFF", "#E0D6C6", G.compact, INK), flex: 1, fontSize: G.compact ? 16 : 20 }}>
              ⏱ Timing
            </button>
            <button type="button" onClick={onSettings} style={{ ...bigButton("#FFFFFF", "#E0D6C6", G.compact, INK), flex: 1, fontSize: G.compact ? 16 : 20 }}>
              Change song
            </button>
          </div>
        </Panel>
      )}
      {!klass && phase === "done" && (
        <Panel title={stars >= 3 ? "Encore! Encore!" : stars >= 2 ? "Great performance!" : "Good practice!"} compact={G.compact}>
          <div style={{ display: "flex", justifyContent: "center", gap: 6, fontSize: G.compact ? 34 : 46 }} aria-label={`${stars} stars`}>
            {[1, 2, 3].map((n) => (
              <span key={n} style={{ color: n <= stars ? "#F5B800" : "#D9D2C2" }}>
                ★
              </span>
            ))}
          </div>
          <div style={{ fontSize: G.compact ? "1.5rem" : "2rem", fontWeight: 900 }}>{Math.round(acc * 100)}%</div>
          <div style={{ fontWeight: 800, opacity: 0.75 }}>
            {results.filter((r) => r === "perfect").length} perfect · {results.filter((r) => r === "good").length} good · {misses} missed
            {slips ? ` · ${slips} extra` : ""}
          </div>
          <button type="button" onClick={startPractice} style={{ ...bigButton("#67C687", "#3E9160", G.compact), width: "100%" }}>
            Play again
          </button>
          <button type="button" onClick={onSettings} style={{ ...bigButton("#FFFFFF", "#E0D6C6", G.compact, INK), width: "100%" }}>
            Change song or level
          </button>
        </Panel>
      )}
      {!klass && paused && !calibrating && (
        <Panel title="Paused" compact={G.compact}>
          <button type="button" onClick={resume} style={{ ...bigButton("#67C687", "#3E9160", G.compact), width: "100%" }}>
            Back to the stage
          </button>
          <button type="button" onClick={onSettings} style={{ ...bigButton("#FFFFFF", "#E0D6C6", G.compact, INK), width: "100%" }}>
            Change song or level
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
            }}
            onCancel={() => setCalibrating(false)}
          />
        </div>
      )}
      {exit.asking && <LeaveConfirm onStay={exit.stay} onLeave={exit.leave} />}
      {phonePortrait && <RotateDeviceOverlay />}
      <style>{`.rs-in{animation:rs-in .18s ease-out}@keyframes rs-in{from{transform:scale(.85);opacity:0}}.rs-pop{animation:rs-pop .9s ease-out forwards}@keyframes rs-pop{0%{transform:translateY(8px);opacity:0}15%{transform:none;opacity:1}75%{opacity:1}100%{transform:translateY(-14px);opacity:0}}`}</style>
      <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }} aria-live="polite">
        {klass ? `${playing ? "Playing" : "Stopped"}, phrase ${phraseIdx + 1} of ${phrases.length}` : phase === "play" ? `${done} of ${targets.length} notes` : ""}
      </span>
    </main>
  );
}

// --- helpers ---------------------------------------------------------------------------------------

const TIME_BEAT = (s: Song) => ({ "2/4": 1, "3/4": 1, "4/4": 1, "3/8": 1.5, "6/8": 1.5 })[s.time];
const barQOf = (s: Song) => ({ "2/4": 2, "3/4": 3, "4/4": 4, "3/8": 1.5, "6/8": 3 })[s.time];
const countBeats = (s: Song) => ({ "2/4": 4, "3/4": 3, "4/4": 4, "3/8": 4, "6/8": 4 })[s.time];

// The key an event lights: a pitch lane / key, or a rhythm lane.
function keyOfEvent(e: PartEvent): string {
  if (e.part === "rhythm") return `r:${e.lane}`;
  if (e.part === "melody") return targetKeyOf(e.midi!);
  return targetKeyOf(60 + (e.midi! % 12)); // bass and chords light their colour's lane
}

// The lanes, top to bottom. Class (Boomwhackers, handbells): the whole set
// Do to high Do, so every colour in the room has its lane. Practice: only
// the notes the melody uses (bigger pads). Body percussion: its four sounds.
function laneOrder(arr: Arrangement, view: string, klass: boolean, inst: InstrumentId): string[] {
  if (view === "rhythm") {
    const used = new Set(arr.events.filter((e) => e.part === "rhythm").map((e) => e.lane));
    return RHYTHM_LANES.filter((l) => used.has(l)).map((l) => `r:${l}`);
  }
  if (view === "lanes" && klass && (inst === "boomwhackers" || inst === "handbells")) return [72, 71, 69, 67, 65, 64, 62, 60].map(targetKeyOf);
  const used = [...new Set(arr.song.notes.map((n) => n.midi))].sort((a, b) => b - a);
  return used.map(targetKeyOf);
}

function lookOf(key: string, names: "solfege" | "letters", sub: boolean): LaneLook {
  if (key.startsWith("r:")) {
    const r = RHYTHM_INFO[key.slice(2) as (typeof RHYTHM_LANES)[number]];
    return { key, label: r.label, icon: r.icon, color: r.color, shade: r.shade, text: "#fff" };
  }
  const midi = Number(key.slice(1));
  const c = colorOf(midi);
  const hi = midi >= 72 ? "'" : "";
  return { key, label: noteName(midi, names) + hi, sub: sub ? noteName(midi, names === "solfege" ? "letters" : "solfege") : undefined, color: c.color, shade: c.shade, text: c.text };
}

// --- the lanes (Boomwhackers, handbells, recorder, body percussion) ---------------------------------

function LanesView({
  melIdx,
  G,
  arr,
  view,
  inst,
  laneKeys,
  visible,
  liveSet,
  names,
  noteNames,
  lanesRef,
  staffRef,
  geo,
  lines,
  onTap,
  flash,
  interactive,
  klass,
  groups,
  fingering,
}: {
  melIdx: number;
  G: Geometry;
  arr: Arrangement;
  view: string;
  inst: InstrumentId;
  laneKeys: string[];
  visible: PartEvent[];
  liveSet: Set<string>;
  names: "solfege" | "letters";
  noteNames: boolean;
  lanesRef: React.RefObject<SVGGElement>;
  staffRef: React.RefObject<SVGGElement>;
  geo: React.MutableRefObject<{ lineX: number; ppb: number; lineY: number; ppbV: number; staffX0: number; staffPpb: number }>;
  lines: number[];
  onTap: (key: string, t: number) => void;
  flash: { key: string; n: number };
  interactive: boolean;
  klass: boolean;
  groups: Record<PartId, number> | null;
  fingering: Fingering;
}) {
  const side = G.side;
  const ax = G.area.x + side;
  const aw = G.area.w - side;
  const n = Math.max(1, laneKeys.length);
  const laneH = Math.min(G.klass ? 72 : G.compact ? 64 : 96, G.area.h / n);
  const top = G.area.y + (G.area.h - laneH * n) / 2 + (view === "recorder" && !G.compact && !G.klass ? -G.area.h * 0.18 : 0);
  const recorderCards = view === "recorder" && !G.compact;
  const lanesTop = recorderCards ? G.area.y + 34 : top;
  const lh = recorderCards ? Math.min(laneH, (G.area.h * 0.55) / n) : laneH;
  const padW = G.klass ? 190 : G.compact ? 100 : 136;
  const lineX = ax + padW + (G.klass ? 40 : G.compact ? 30 : 46);
  const ppb = G.klass ? 150 : G.compact ? 88 : 108;
  geo.current.lineX = lineX;
  geo.current.ppb = ppb;
  const big = G.klass ? 34 : G.compact ? 20 : 26;
  const kind = view === "rhythm" ? "rhythm" : inst === "handbells" ? "bell" : "tube";
  const H = lh * n;
  const laneOf = (e: PartEvent) => laneKeys.indexOf(keyOfEvent(e));
  const clipId = `rs-lanes-${Math.round(lanesTop)}`;
  return (
    <g>
      <defs>
        <clipPath id={clipId}>
          <rect x={ax + padW} y={lanesTop - 30} width={aw - padW} height={H + 60} />
        </clipPath>
        <pattern id="rs-stripes" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="7" height="14" fill="#fff" opacity="0.5" />
        </pattern>
      </defs>
      {laneKeys.map((k, i) => {
        const look = lookOf(k, names, false);
        return (
          <g key={k}>
            <rect x={ax + padW} y={lanesTop + i * lh + 2} width={aw - padW} height={lh - 4} rx={lh * 0.22} fill={look.color} opacity={0.14} />
            <rect x={ax + padW} y={lanesTop + i * lh + lh / 2 - 1} width={aw - padW} height={2} fill={look.color} opacity={0.25} />
          </g>
        );
      })}
      <Mover ref={lanesRef} clip={`url(#${clipId})`}>
        {lines.map((b) => (
          <rect key={b} x={b * ppb - 1.5} y={lanesTop} width={3} height={H} fill="#fff" opacity={0.2} />
        ))}
        {visible.map((e, k) => {
          const i = laneOf(e);
          if (i < 0) return null;
          const x = e.start * ppb + 2;
          const w = Math.max(10, e.dur * ppb - 6);
          const look = lookOf(laneKeys[i], names, false);
          if (e.part === "chords") return <rect key={k} x={x} y={lanesTop + i * lh + lh * 0.14} width={w} height={lh * 0.72} rx={lh * 0.18} fill={look.color} opacity={0.38} stroke={look.color} strokeWidth={2} />;
          if (e.part === "bass")
            return (
              <g key={k}>
                <rect x={x} y={lanesTop + i * lh + lh * 0.66} width={w} height={lh * 0.22} rx={lh * 0.11} fill={look.color} />
                <rect x={x} y={lanesTop + i * lh + lh * 0.66} width={w} height={lh * 0.22} rx={lh * 0.11} fill="url(#rs-stripes)" />
              </g>
            );
          const nh = lh * 0.62;
          const y = lanesTop + i * lh + (lh - nh) / 2;
          return (
            <g key={k}>
              <rect x={x} y={y + 3} width={w} height={nh} rx={nh / 2} fill={look.shade} />
              <rect x={x} y={y} width={w} height={nh} rx={nh / 2} fill={look.color} />
              <rect x={x + nh * 0.35} y={y + nh * 0.16} width={Math.max(0, w - nh * 0.7)} height={nh * 0.16} rx={nh * 0.08} fill="#fff" opacity={0.35} />
              {noteNames && e.part === "melody" && (() => {
                // the name fits the pill: at the start of a long note, centred (and smaller) on a short one
                const fs = Math.min(big * 0.78, (w - 8) / (0.62 * look.label.length));
                if (fs < 11) return null;
                const long = w > nh * 0.42 + fs * 0.62 * look.label.length + nh * 0.3;
                return (
                  <text x={long ? x + nh * 0.42 : x + w / 2} y={y + nh / 2 + fs * 0.36} textAnchor={long ? "start" : "middle"} fontSize={fs} fontWeight={900} fill={look.text}>
                    {look.label}
                  </text>
                );
              })()}
              {noteNames && e.part === "rhythm" && w > big * 0.9 && (
                <text x={w > big * 1.8 ? x + nh * 0.3 : x + w / 2} y={y + nh / 2 + big * 0.26} textAnchor={w > big * 1.8 ? "start" : "middle"} fontSize={big * 0.72} fontWeight={900} fill="#fff">
                  {RHYTHM_INFO[e.lane!].icon}
                </text>
              )}
            </g>
          );
        })}
        {groups &&
          arr.chords.map((c, k) => (
            <g key={`c${k}`}>
              <rect x={c.start * ppb + 6} y={lanesTop - 30} width={50} height={26} rx={8} fill="#fff" />
              <text x={c.start * ppb + 31} y={lanesTop - 11} textAnchor="middle" fontSize={18} fontWeight={900} fill={INK}>
                {c.name}
              </text>
            </g>
          ))}
      </Mover>
      {/* the play line */}
      <rect x={lineX - 9} y={lanesTop - 8} width={18} height={H + 16} rx={9} fill="#FFF6C9" opacity={0.18} />
      <rect x={lineX - 3} y={lanesTop - 8} width={6} height={H + 16} rx={3} fill="#FFF6C9" />
      <polygon points={`${lineX - 12},${lanesTop - 22} ${lineX + 12},${lanesTop - 22} ${lineX},${lanesTop - 6}`} fill="#FFF6C9" />
      {/* the pads: tap targets in practice */}
      {laneKeys.map((k, i) => {
        const look = lookOf(k, names, G.klass);
        const lit = liveSet.has(k) || (flash.key === k && flash.n > 0 && interactive);
        return (
          <g
            key={`${k}-${flash.key === k ? flash.n : 0}`}
            onPointerDown={
              interactive
                ? (e) => {
                    e.preventDefault();
                    onTap(k, e.timeStamp);
                  }
                : undefined
            }
            style={{ cursor: interactive ? "pointer" : undefined }}
            role={interactive ? "button" : undefined}
            aria-label={interactive ? `Play ${look.label}` : undefined}
          >
            {interactive && <rect x={ax} y={lanesTop + i * lh} width={aw} height={lh} fill="transparent" />}
            <Pad x={ax + 4} y={lanesTop + i * lh + lh * 0.09} w={padW - 14} h={lh * 0.82} look={look} kind={kind} lit={lit} big={big} />
          </g>
        );
      })}
      {/* the recorder's fingering */}
      {view === "recorder" && (
        <RecorderPanel G={G} notes={arr.song.notes} idx={melIdx} names={names} fingering={fingering} cards={recorderCards ? { x: ax, y: lanesTop + H + 14, w: aw, h: G.area.y + G.area.h - (lanesTop + H + 14) } : null} />
      )}
      {G.staff && (
        <g>
          <StaffPaper x={G.staff.x} y={G.staff.y} w={G.staff.w} s={G.staff.s} time={arr.song.time} clefW={lineX - G.staff.x - 60} />
          <Mover ref={staffRef} clip={`url(#${clipId}-st)`}>
            <StaffNotes tokens={arr.song.tokens} s={G.staff.s} bottom={staffBottom(G.staff.y, G.staff.s)} ppb={ppb} barLines={lines} />
          </Mover>
          <defs>
            <clipPath id={`${clipId}-st`}>
              <rect x={G.staff.x + G.staff.s * 7.4} y={G.staff.y} width={G.staff.w - G.staff.s * 8} height={staffHeight(G.staff.s)} />
            </clipPath>
          </defs>
          <rect x={lineX - 2} y={G.staff.y + G.staff.s * 0.5} width={4} height={staffHeight(G.staff.s) - G.staff.s} rx={2} fill="#F0509A" opacity={0.85} />
        </g>
      )}
    </g>
  );
}

// The recorder's "Play now" fingering, and the next three notes.
function RecorderPanel({ G, notes, idx, names, fingering, cards }: { G: Geometry; notes: { midi: number; start: number; dur: number }[]; idx: number; names: "solfege" | "letters"; fingering: Fingering; cards: { x: number; y: number; w: number; h: number } | null }) {
  const midi = notes[Math.max(0, idx)]?.midi ?? 67;
  const x = G.area.x;
  const w = G.side - 14;
  const y = G.area.y;
  const h = G.area.h;
  const c = colorOf(midi);
  const big = G.klass ? 40 : G.compact ? 20 : 30;
  const nexts = notes.slice(idx + 1, idx + 4);
  const rh = Math.min(h - big * (G.compact ? 3.2 : 4.1), w * 3);
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={24} fill="rgba(255,255,255,0.08)" />
      {!G.compact && (
        <text x={x + w / 2} y={y + big * 1.0} textAnchor="middle" fontSize={big * 0.62} fontWeight={900} fill="#fff" opacity={0.85}>
          Play now
        </text>
      )}
      <rect x={x + w / 2 - big * 2.2} y={y + big * (G.compact ? 0.3 : 1.3)} width={big * 4.4} height={big * 1.55} rx={big * 0.78} fill={c.color} />
      <text x={x + w / 2} y={y + big * (G.compact ? 0.3 : 1.3) + big * 1.1} textAnchor="middle" fontSize={big} fontWeight={900} fill={c.text}>
        {noteName(midi, names) + (midi >= 72 ? "'" : "")}
        <tspan fontSize={big * 0.6} dx={big * 0.2} opacity={0.8}>
          {noteName(midi, names === "solfege" ? "letters" : "solfege") + (midi >= 72 ? "'" : "")}
        </tspan>
      </text>
      <Recorder x={x + w / 2 + w * 0.06} y={y + big * (G.compact ? 2.2 : 3.3)} h={rh} midi={midi} system={fingering} labels={!G.compact} />
      {!G.compact && (
        <text x={x + w / 2} y={y + h - big * 0.35} textAnchor="middle" fontSize={big * 0.5} fontWeight={800} fill="#fff" opacity={0.75}>
          {FINGERINGS[fingering].label} fingering
        </text>
      )}
      {cards && cards.h > 120 &&
        nexts.map((n, i) => {
          const cw = Math.min(200, (cards.w - 24) / 3);
          const cx = cards.x + i * (cw + 12);
          const nc = colorOf(n.midi);
          return (
            <g key={`${n.start}`}>
              {i === 0 && (
                <text x={cards.x + 4} y={cards.y + 18} fontSize={18} fontWeight={900} fill="#fff" opacity={0.85}>
                  Coming next
                </text>
              )}
              <rect x={cx} y={cards.y + 28} width={cw} height={cards.h - 30} rx={18} fill="rgba(255,255,255,0.1)" stroke={nc.color} strokeWidth={3} />
              <text x={cx + 14} y={cards.y + 66} fontSize={28} fontWeight={900} fill={nc.color}>
                {noteName(n.midi, names) + (n.midi >= 72 ? "'" : "")}
              </text>
              <Recorder x={cx + cw * 0.66} y={cards.y + 38} h={Math.min(cards.h - 48, 220)} midi={n.midi} system={fingering} />
            </g>
          );
        })}
    </g>
  );
}

// --- keys and bars (piano, xylophone, glockenspiel) ---------------------------------------------------

function KeysView({
  G,
  arr,
  view,
  visible,
  liveSet,
  names,
  noteNames,
  fallRef,
  cursorRef,
  geo,
  phrases,
  phraseIdx,
  lines,
  onTap,
  flash,
  interactive,
  xylo,
}: {
  G: Geometry;
  arr: Arrangement;
  view: string;
  visible: PartEvent[];
  liveSet: Set<string>;
  names: "solfege" | "letters";
  noteNames: boolean;
  fallRef: React.RefObject<SVGGElement>;
  cursorRef: React.RefObject<SVGGElement>;
  geo: React.MutableRefObject<{ lineX: number; ppb: number; lineY: number; ppbV: number; staffX0: number; staffPpb: number }>;
  phrases: Phrase[];
  phraseIdx: number;
  lines: number[];
  onTap: (key: string, t: number) => void;
  flash: { key: string; n: number };
  interactive: boolean;
  xylo: boolean;
}) {
  const bars = view === "bars";
  const melody = arr.song.notes.map((n) => n.midi);
  const hi = Math.max(76, ...melody) > 76 ? 83 : 76; // C4–E5, or two octaves
  const whites: number[] = [];
  for (let m = 60; m <= hi; m++) if ([0, 2, 4, 5, 7, 9, 11].includes(m % 12)) whites.push(m);
  const blacks: number[] = [];
  for (let m = 61; m < hi; m++) if ([1, 3, 6, 8, 10].includes(m % 12) && (!bars || m === 66 || m === 70)) blacks.push(m);
  const { x, y, w, h } = G.area;
  const kw = w / whites.length;
  const keyH = Math.min(h * (bars ? 0.34 : 0.4), G.klass ? 260 : 240);
  const kTop = y + h - keyH;
  const lineY = kTop - 6;
  const ppbV = G.klass ? 120 : G.compact ? 70 : 90;
  geo.current.lineY = lineY;
  geo.current.ppbV = ppbV;
  const colX = (m: number) => {
    const wi = whites.indexOf(m);
    if (wi >= 0) return x + wi * kw;
    const left = whites.indexOf(m - 1);
    return x + (left + 1) * kw - kw * 0.3;
  };
  const colW = (m: number) => (whites.includes(m) ? kw : kw * 0.6);
  const clip = `rs-fall-${Math.round(y)}`;
  const big = G.klass ? 26 : G.compact ? 15 : 20;
  // the phrase staff (static) with a moving cursor
  const ph = phrases[phraseIdx] ?? phrases[0];
  const st = G.staff;
  const staffX0 = st ? st.x + st.s * 8 : 0;
  const staffPpb = st ? (st.w - st.s * 9) / Math.max(1, ph.end - ph.start) : 0;
  geo.current.staffX0 = staffX0;
  geo.current.staffPpb = staffPpb;
  const phraseTokens = arr.song.tokens.filter((t) => t.start >= ph.start - 1e-6 && t.start < ph.end - 1e-6).map((t) => ({ ...t, start: t.start - ph.start }));
  const keyAt = (m: number) => {
    const lit = liveSet.has(targetKeyOf(m)) || (interactive && flash.key === targetKeyOf(m) && flash.n > 0);
    return lit;
  };
  const tapProps = (m: number) =>
    interactive
      ? {
          onPointerDown: (e: React.PointerEvent) => {
            e.preventDefault();
            onTap(targetKeyOf(m), e.timeStamp);
          },
          style: { cursor: "pointer" },
          role: "button",
          "aria-label": `Play ${noteName(m, names)}`,
        }
      : {};
  return (
    <g>
      <defs>
        <clipPath id={clip}>
          <rect x={x} y={y} width={w} height={lineY - y} />
        </clipPath>
        <filter id="rs-kglow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
      </defs>
      {whites.map((m) => (
        <rect key={`col${m}`} x={colX(m) + 4} y={y + 4} width={kw - 8} height={lineY - y - 8} rx={12} fill={colorOf(m).color} opacity={melody.includes(m) ? 0.12 : 0.04} />
      ))}
      <Mover ref={fallRef} clip={`url(#${clip})`}>
        {lines.map((b) => (
          <rect key={b} x={x} y={lineY - b * ppbV - 1} width={w} height={2} fill="#fff" opacity={0.15} />
        ))}
        {visible.map((e, k) => {
          const m = e.part === "melody" ? e.midi! : 60 + (e.midi! % 12);
          if (!whites.includes(m) && !blacks.includes(m)) return null;
          const y1 = lineY - e.start * ppbV;
          const y0 = y1 - e.dur * ppbV + 5;
          const cw = colW(m);
          const c = colorOf(m);
          if (e.part === "chords") return <rect key={k} x={colX(m) + 6} y={y0} width={cw - 12} height={y1 - y0} rx={12} fill={c.color} opacity={0.35} stroke={c.color} strokeWidth={2} />;
          if (e.part === "bass") return <rect key={k} x={colX(m) + cw * 0.3} y={y0} width={cw * 0.4} height={y1 - y0} rx={8} fill={c.color} stroke="#fff" strokeDasharray="6 5" strokeWidth={2} />;
          return (
            <g key={k}>
              <rect x={colX(m) + 8} y={y0} width={cw - 16} height={y1 - y0} rx={12} fill={c.color} stroke={c.shade} strokeWidth={2} />
              {noteNames && y1 - y0 > big * 1.4 && (
                <text x={colX(m) + cw / 2} y={y1 - big * 0.6} textAnchor="middle" fontSize={big} fontWeight={900} fill={c.text}>
                  {noteName(m, names)}
                </text>
              )}
            </g>
          );
        })}
      </Mover>
      <rect x={x - 4} y={lineY - 4} width={w + 8} height={6} rx={3} fill="#FFF6C9" />
      {/* the instrument */}
      {bars ? (
        <g>
          <rect x={x} y={kTop + keyH * 0.18} width={w} height={keyH * 0.12} rx={6} fill="#7A5A2A" />
          <rect x={x} y={kTop + keyH * 0.74} width={w} height={keyH * 0.12} rx={6} fill="#7A5A2A" />
          {whites.map((m, i) => {
            const len = keyH * (1 - i * 0.03);
            const lit = keyAt(m);
            const c = colorOf(m);
            return (
              <g key={m} {...tapProps(m)}>
                {lit && <rect x={colX(m) - 2} y={kTop + (keyH - len) / 2 - 4} width={kw + 4} height={len + 8} rx={12} fill={c.color} filter="url(#rs-kglow)" />}
                <rect x={colX(m) + 3} y={kTop + (keyH - len) / 2} width={kw - 6} height={len} rx={10} fill={xylo ? "#C98B4E" : "#E6E9EF"} stroke={lit ? "#fff" : xylo ? "#8A5A2B" : "#9AA3B2"} strokeWidth={lit ? 5 : 2} />
                <rect x={colX(m) + 10} y={kTop + keyH / 2 - big * 0.9} width={kw - 20} height={big * 1.8} rx={big * 0.5} fill={c.color} opacity={melody.includes(m) ? 1 : 0.4} />
                <text x={colX(m) + kw / 2} y={kTop + keyH / 2 + big * 0.35} textAnchor="middle" fontSize={big} fontWeight={900} fill={c.text}>
                  {noteName(m, names)}
                </text>
                <circle cx={colX(m) + kw / 2} cy={kTop + (keyH - len) / 2 + 12} r={4} fill="#5A4A3A" />
                <circle cx={colX(m) + kw / 2} cy={kTop + (keyH + len) / 2 - 12} r={4} fill="#5A4A3A" />
              </g>
            );
          })}
          {blacks.map((m) => (
            <g key={m} {...tapProps(m)}>
              <rect x={colX(m)} y={kTop - 4} width={kw * 0.6} height={keyH * 0.45} rx={8} fill={keyAt(m) ? colorOf(m).color : "#4A3C66"} stroke="#fff" strokeWidth={keyAt(m) ? 4 : 1} />
              <text x={colX(m) + kw * 0.3} y={kTop + keyH * 0.3} textAnchor="middle" fontSize={big * 0.7} fontWeight={900} fill="#fff">
                {noteName(m, names)}
              </text>
            </g>
          ))}
        </g>
      ) : (
        <g>
          <rect x={x - 8} y={kTop - 4} width={w + 16} height={keyH + 10} rx={18} fill="#2B2745" />
          {whites.map((m) => {
            const lit = keyAt(m);
            const c = colorOf(m);
            const used = melody.includes(m);
            return (
              <g key={m} {...tapProps(m)}>
                {lit && <rect x={colX(m) - 3} y={kTop - 8} width={kw + 6} height={keyH + 4} rx={12} fill={c.color} filter="url(#rs-kglow)" />}
                <rect x={colX(m) + 2} y={kTop + 4} width={kw - 4} height={keyH - 8} rx={10} fill={lit ? "#FFF3C4" : "#FFFDF6"} stroke={lit ? c.color : "#D9D4C4"} strokeWidth={lit ? 6 : 2} />
                <rect x={colX(m) + 8} y={kTop + keyH - big * 2.4} width={kw - 16} height={big * 1.8} rx={big * 0.45} fill={c.color} opacity={used ? 1 : 0.3} />
                <text x={colX(m) + kw / 2} y={kTop + keyH - big * 1.15} textAnchor="middle" fontSize={big} fontWeight={900} fill={c.text}>
                  {noteName(m, names)}
                </text>
              </g>
            );
          })}
          {blacks.map((m) => {
            const lit = keyAt(m);
            return (
              <g key={m} {...tapProps(m)}>
                <rect x={colX(m)} y={kTop + 4} width={kw * 0.6} height={keyH * 0.56} rx={7} fill={lit ? colorOf(m).color : "#1A1730"} stroke={lit ? "#fff" : "none"} strokeWidth={3} />
              </g>
            );
          })}
        </g>
      )}
      {/* the phrase, as a score, with a cursor */}
      {st && (
        <g>
          <StaffPaper x={st.x} y={st.y} w={st.w} s={st.s} time={arr.song.time} clefW={st.s * 7} />
          <g transform={`translate(${staffX0} 0)`}>
            <StaffNotes tokens={phraseTokens} s={st.s} bottom={staffBottom(st.y, st.s)} ppb={staffPpb} barLines={lines.filter((b) => b > ph.start + 1e-6 && b < ph.end - 1e-6).map((b) => b - ph.start)} />
          </g>
          <g ref={cursorRef}>
            <rect x={-2} y={st.y + st.s * 0.5} width={4} height={staffHeight(st.s) - st.s} rx={2} fill="#F0509A" />
          </g>
        </g>
      )}
    </g>
  );
}

// --- the class panel: parts, groups, instrument and settings ------------------------------------------

type Quick = "melody" | "melody+bass" | "all" | "no-melody";

function ClassPanel(p: {
  beat: string;
  inst: InstrumentId;
  onInst: (k: InstrumentId) => void;
  show: Record<PartId, boolean>;
  mute: Record<PartId, boolean>;
  groups: Record<PartId, number>;
  onGroup: (p: PartId) => void;
  onShow: (p: PartId) => void;
  onMute: (p: PartId) => void;
  onQuick: (q: Quick) => void;
  names: "solfege" | "letters";
  onNames: (n: "solfege" | "letters") => void;
  notation: boolean;
  onNotation: () => void;
  fingering: Fingering;
  onFingering: (f: Fingering) => void;
  noteNames: boolean;
  onNoteNames: () => void;
  countIn: boolean;
  onCountIn: () => void;
  metronome: boolean;
  onMetronome: () => void;
  bpm: number;
  onBpm: (v: number) => void;
  onClose: () => void;
  onSettings: () => void;
}) {
  const GROUP_COLORS = ["#E8383D", "#14B8B0", "#8E4CD6", "#FF8A1F"];
  return (
    <div role="dialog" aria-label="Parts and settings" style={{ position: "absolute", right: 24, top: 112, width: 600, bottom: 24, background: "#fff", borderRadius: 28, boxShadow: "0 8px 0 rgba(0,0,0,0.25)", padding: "20px 24px", color: INK, display: "flex", flexDirection: "column", gap: 12, zIndex: 20, overflowY: "auto" }}>
      <div style={{ display: "flex", alignItems: "center" }}>
        <div style={{ fontSize: 34, fontWeight: 900, flex: 1 }}>Parts</div>
        <button type="button" onClick={p.onClose} aria-label="Close" style={{ width: 52, height: 52, borderRadius: 26, border: "none", background: "#F0EEE4", fontWeight: 900, fontSize: 22, cursor: "pointer" }}>
          ✕
        </button>
      </div>
      {PART_KEYS.map((k) => (
        <div key={k} style={{ borderRadius: 18, border: "3px solid #EEE9DA", padding: "10px 14px", opacity: p.show[k] ? 1 : 0.7 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontSize: 30 }}>{PARTS[k].icon}</span>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 24, fontWeight: 900 }}>{PARTS[k].label}</div>
              <div style={{ fontSize: 16, fontWeight: 700, opacity: 0.65 }}>
                {PARTS[k].detail}
                {k === "rhythm" && p.inst !== "body" ? " (shown on Body percussion)" : ""}
              </div>
            </div>
            <button type="button" onClick={() => p.onGroup(k)} style={{ background: GROUP_COLORS[p.groups[k] - 1], color: "#fff", fontWeight: 900, fontSize: 18, borderRadius: 999, padding: "8px 14px", border: "none", cursor: "pointer" }}>
              Group {p.groups[k]} ▾
            </button>
          </div>
          <div style={{ display: "flex", gap: 22, marginTop: 8 }}>
            <Toggle on={p.show[k]} label="Show" onClick={() => p.onShow(k)} />
            <Toggle on={!p.mute[k]} label={p.mute[k] ? "Muted 🔇" : "Sound 🔊"} onClick={() => p.onMute(k)} />
          </div>
        </div>
      ))}
      <div style={{ fontSize: 20, fontWeight: 900 }}>Quick set-ups</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {(
          [
            ["melody", "Melody only"],
            ["melody+bass", "Melody + Bass"],
            ["all", "Everything"],
            ["no-melody", "Without the melody"],
          ] as [Quick, string][]
        ).map(([q, t]) => (
          <button key={q} type="button" onClick={() => p.onQuick(q)} style={pillBtn(false)}>
            {t}
          </button>
        ))}
      </div>
      <div style={{ fontSize: 20, fontWeight: 900, marginTop: 4 }}>Instrument</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {INSTRUMENT_KEYS.map((k) => (
          <button key={k} type="button" onClick={() => p.onInst(k)} style={pillBtn(k === p.inst)} aria-pressed={k === p.inst}>
            {INSTRUMENTS[k].icon} {INSTRUMENTS[k].label}
          </button>
        ))}
      </div>
      {p.inst === "recorder" && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <span style={{ fontWeight: 900 }}>Fingering:</span>
          {(Object.keys(FINGERINGS) as Fingering[]).map((f) => (
            <button key={f} type="button" onClick={() => p.onFingering(f)} style={pillBtn(p.fingering === f)} aria-pressed={p.fingering === f}>
              {FINGERINGS[f].label}
            </button>
          ))}
        </div>
      )}
      <div style={{ fontSize: 20, fontWeight: 900, marginTop: 4 }}>Tempo: {p.beat} = {p.bpm}</div>
      <input type="range" min={TEMPO.min} max={TEMPO.max} step={TEMPO.step} value={p.bpm} onChange={(e) => p.onBpm(Number(e.target.value))} aria-label="Tempo" style={{ width: "100%", height: 36 }} />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 18 }}>
        <Toggle on={p.countIn} label="Count-in" onClick={p.onCountIn} />
        <Toggle on={p.metronome} label="Metronome" onClick={p.onMetronome} />
        <Toggle on={p.notation} label="Notation" onClick={p.onNotation} />
        <Toggle on={p.noteNames} label="Names on notes" onClick={p.onNoteNames} />
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <button type="button" onClick={() => p.onNames("solfege")} style={pillBtn(p.names === "solfege")}>
          Do Re Mi
        </button>
        <button type="button" onClick={() => p.onNames("letters")} style={pillBtn(p.names === "letters")}>
          C D E
        </button>
        <div style={{ flex: 1 }} />
        <button type="button" onClick={p.onSettings} style={pillBtn(false)}>
          Change song
        </button>
      </div>
    </div>
  );
}

function Toggle({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onClick} style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 800, fontSize: 19, background: "none", border: "none", padding: 0, cursor: "pointer", color: INK, minHeight: 44 }}>
      <span style={{ width: 62, height: 36, borderRadius: 18, background: on ? "#3DB54A" : "#C9C5D6", position: "relative", display: "inline-block" }}>
        <span style={{ position: "absolute", top: 4, left: on ? 30 : 4, width: 28, height: 28, borderRadius: 14, background: "#fff" }} />
      </span>
      {label}
    </button>
  );
}

function pillBtn(on: boolean): CSSProperties {
  return { fontWeight: 800, fontSize: 18, padding: "10px 14px", minHeight: 48, borderRadius: 999, border: "none", background: on ? "#3B5CC4" : "#E9EEFC", color: on ? "#fff" : "#3B5CC4", cursor: "pointer" };
}

function Key({ k }: { k: string }) {
  return <span style={{ display: "inline-grid", placeItems: "center", minWidth: 40, height: 36, padding: "0 8px", borderRadius: 8, background: "#fff", color: INK, fontWeight: 900, fontSize: 18, boxShadow: "0 3px 0 rgba(0,0,0,0.35)" }}>{k}</span>;
}

const miniBtn: CSSProperties = { width: 44, height: 44, borderRadius: 22, border: "none", background: "#E9EEFC", color: "#3B5CC4", fontWeight: 900, fontSize: 26, cursor: "pointer", lineHeight: 1 };
const transportBtn: CSSProperties = { width: 64, height: 56, borderRadius: 16, border: "none", background: "rgba(255,255,255,0.92)", color: INK, fontWeight: 900, fontSize: 24, cursor: "pointer" };

// A character on the stage: hops on each new bar (class), cheers on a perfect note (practice).
function Puppet({ c, x, y, h, hop = -1, happy = 0 }: { c: CharacterChoice; x: number; y: number; h: number; hop?: number; happy?: number }) {
  return (
    <foreignObject x={x} y={y} width={h * (280 / 330)} height={h} style={{ pointerEvents: "none" }}>
      <SvgPuppet choice={c} state="idle" reaction={hop >= 0 ? { state: "hop", key: hop } : happy ? { state: "happy", key: happy } : undefined} style={{ width: "100%", height: "100%", display: "block" }} />
    </foreignObject>
  );
}

function Panel({ title, children, compact }: { title: string; children: ReactNode; compact: boolean }) {
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 40, display: "grid", placeItems: "center", background: "rgba(11,19,48,0.55)", padding: 16 }}>
      <div className="rs-in" style={{ width: "min(440px, 100%)", background: "#FFF8EC", borderRadius: 26, padding: compact ? "14px 20px" : "26px 28px", display: "flex", flexDirection: "column", gap: compact ? 8 : 12, textAlign: "center", boxShadow: "0 8px 0 rgba(0,0,0,0.25)", maxHeight: "100%", overflow: "auto", color: INK }}>
        <div style={{ fontWeight: 900, fontSize: compact ? "1.4rem" : "1.9rem" }}>{title}</div>
        {children}
      </div>
    </div>
  );
}

function bigButton(bg: string, shadow: string, compact: boolean, color = "#fff"): CSSProperties {
  return {
    border: "none",
    borderRadius: compact ? 20 : 26,
    background: bg,
    boxShadow: `0 ${compact ? 5 : 7}px 0 ${shadow}`,
    color,
    fontWeight: 900,
    fontSize: compact ? 22 : 30,
    minHeight: compact ? 54 : 66,
    padding: "0 18px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    cursor: "pointer",
    touchAction: "manipulation",
  };
}
