"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import SvgPuppet from "@/components/characters/SvgPuppet";
import type { CharacterChoice } from "@/components/characters/choice";
import type { State } from "@/components/characters/pose";
import { ExitButton, LeaveConfirm, PauseButton, useGameExit } from "@/components/GameExit";
import { LevelChip, levelOptions } from "@/components/LevelChip";
import { RotateDeviceOverlay, usePhonePortrait, useShortLandscape } from "@/components/RotateDevice";
import { getAudioContext, playPianoMidi, schedulePianoTone, unlockNoteAudio } from "@/lib/playNote";
import {
  DURATION_TYPE,
  LEVELS,
  KEYS,
  TEMPO,
  TOOLS,
  accompanimentEvents,
  barLength,
  barsFor,
  challengeText,
  challengesFor,
  checkChallenge,
  colorOf,
  eighthSeconds,
  pitchName,
  plant,
  playbackEvents,
  rowsFor,
  songSeconds,
  toolsFor,
  totalLength,
  type Accompaniment,
  type ChallengeId,
  type GNote,
  type GardenLevel,
  type NameStyle,
  type Song,
  type SongSettings,
  type ToolId,
} from "@/lib/soundGarden/music";
import { fileBase, songToMidi, songToMusicXml } from "@/lib/soundGarden/export";
import { cleanName, deleteMelody, loadMelodies, newMelodyId, saveDraft, saveMelody, type SavedMelody } from "@/lib/soundGarden/storage";
import { Butterfly, Flower, INK, Leaf, RhythmIcon, Sparkles } from "./GardenArt";
import { StaffLine, StaffSheet, staffHeight } from "./Staff";

// Sound Garden (Melody Maker), stage 1: compose a melody by planting
// note-flowers in a garden (rows = pitches, columns = beats) while a real
// staff below shows it in notation; ▶ Play sends a butterfly along the
// garden and each flower blooms and sounds as it is reached. Melodies are
// saved on the device and export as MIDI, MusicXML and a PNG of the staff.

export interface GardenStart {
  name: string;
  notes: GNote[];
  bpm: number;
  savedId: string | null;
}

interface Props {
  settings: SongSettings;
  accompaniment: Accompaniment;
  names: NameStyle;
  character: CharacterChoice;
  start: GardenStart;
  onChangeSettings: () => void;
  onOpenSaved: (m: SavedMelody) => void;
  onAccompaniment: (a: Accompaniment) => void;
  // A fresh garden at another level (the top-bar level chip).
  onLevel?: (level: GardenLevel) => void;
}

interface Playback {
  c: AudioContext;
  out: GainNode;
  t0: number;
  total: number;
  eighth: number;
  ev: ReturnType<typeof playbackEvents>;
  acc: ReturnType<typeof accompanimentEvents>;
  next: number;
  nextAcc: number;
  timer: number;
  raf: number;
}

const BACKING_LABEL: Record<Accompaniment, string> = { none: "Off", drone: "Drone", chords: "Chords" };
const NEXT_BACKING: Record<Accompaniment, Accompaniment> = { none: "drone", drone: "chords", chords: "none" };

export default function SoundGardenGame({ settings, accompaniment, names, character, start, onChangeSettings, onOpenSaved, onAccompaniment, onLevel }: Props) {
  const compact = useShortLandscape();
  const phonePortrait = usePhonePortrait();
  const [size, setSize] = useState({ w: 1024, h: 768 });
  useEffect(() => {
    const up = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    up();
    window.addEventListener("resize", up);
    return () => window.removeEventListener("resize", up);
  }, []);

  // --- the melody and its history ----------------------------------------------------
  const [notes, setNotes] = useState<GNote[]>(start.notes);
  const [past, setPast] = useState<GNote[][]>([]);
  const [future, setFuture] = useState<GNote[][]>([]);
  const [name, setName] = useState(start.name);
  const [savedId, setSavedId] = useState<string | null>(start.savedId);
  const [dirty, setDirty] = useState(false);
  const tools = toolsFor(settings);
  const [tool, setTool] = useState<ToolId>(tools[0]);
  const [bpm, setBpm] = useState(start.bpm);
  const [loop, setLoop] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [playAt, setPlayAt] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [panel, setPanel] = useState<null | "save" | "challenge" | "tempo">(null);
  const [challenge, setChallenge] = useState<ChallengeId | null>(null);
  const [staffOpen, setStaffOpen] = useState(false);
  const [page, setPage] = useState(0); // first bar shown
  const [toast, setToast] = useState<string | null>(null);
  const [fresh, setFresh] = useState<{ start: number; key: number } | null>(null);
  const [reaction, setReaction] = useState<{ state: State; key: number } | undefined>(undefined);
  const [bubble, setBubble] = useState<{ text: string; key: number } | null>(null);
  const [celebrate, setCelebrate] = useState<{ text: string; key: number } | null>(null);
  const [melodies, setMelodies] = useState<SavedMelody[]>([]);

  const song: Song = useMemo(() => ({ settings, notes }), [settings, notes]);
  const rows = useMemo(() => rowsFor(settings), [settings]);
  const bar = barLength(settings.meter);
  const bars = barsFor(settings.level);
  const total = totalLength(settings);

  const songRef = useRef(song);
  songRef.current = song;
  const bpmRef = useRef(bpm);
  bpmRef.current = bpm;
  const loopRef = useRef(loop);
  loopRef.current = loop;
  const accRef = useRef(accompaniment);
  accRef.current = accompaniment;
  const pb = useRef<Playback | null>(null);
  const butterflyRef = useRef<SVGGElement>(null);
  const beamRef = useRef<SVGRectElement>(null);
  const sheetRef = useRef<SVGSVGElement>(null);
  const geoRef = useRef<{ x: (e: number) => number; y: (row: number) => number; colW: number; first: number; last: number } | null>(null);

  // The melody being worked on survives a reload.
  useEffect(() => {
    saveDraft({ name, settings, notes, bpm, savedId });
  }, [name, settings, notes, bpm, savedId]);

  const flash = useCallback((text: string) => {
    setToast(text);
    window.setTimeout(() => setToast((t) => (t === text ? null : t)), 1800);
  }, []);
  const party = useCallback((text: string) => {
    setCelebrate({ text, key: Date.now() });
    setReaction({ state: "happy", key: Date.now() });
    window.setTimeout(() => setCelebrate((c) => (c && Date.now() - c.key > 1500 ? null : c)), 1700);
  }, []);

  const commit = useCallback((next: GNote[]) => {
    setPast((p) => [...p.slice(-99), songRef.current.notes]);
    setFuture([]);
    setNotes(next);
    setDirty(true);
  }, []);

  // --- planting ------------------------------------------------------------------------
  const tapCell = (row: number, pos: number) => {
    unlockNoteAudio();
    const r = plant(songRef.current, row, pos, tool);
    if (r.notes === songRef.current.notes) return;
    commit(r.notes);
    if (r.planted.length) {
      playPianoMidi(rows[row].midi, 0, 0.7);
      setFresh({ start: r.planted[0].start, key: Date.now() });
      setReaction({ state: "hop", key: Date.now() });
      setBubble({ text: `${pitchName(rows[row], names)}!`, key: Date.now() });
      if (r.shortened) flash(`Only room for a ${DURATION_TYPE[r.planted[0].dur].name} before the bar line`);
    }
  };

  const undo = () => {
    if (!past.length) return;
    setFuture((f) => [notes, ...f]);
    setNotes(past[past.length - 1]);
    setPast((p) => p.slice(0, -1));
    setDirty(true);
  };
  const redo = () => {
    if (!future.length) return;
    setPast((p) => [...p, notes]);
    setNotes(future[0]);
    setFuture((f) => f.slice(1));
    setDirty(true);
  };
  const clear = () => {
    if (!notes.length) return;
    commit([]);
    flash("Garden cleared. Undo brings it back");
  };

  // --- playback --------------------------------------------------------------------------
  const stop = useCallback(() => {
    const p = pb.current;
    pb.current = null;
    if (p) {
      window.clearInterval(p.timer);
      cancelAnimationFrame(p.raf);
      try {
        p.out.gain.setTargetAtTime(0, p.c.currentTime, 0.03);
        window.setTimeout(() => p.out.disconnect(), 400);
      } catch {
        // already gone
      }
    }
    setPlaying(false);
    setPlayAt(null);
  }, []);

  const play = useCallback(() => {
    unlockNoteAudio();
    const c = getAudioContext();
    if (!c) return;
    stop();
    const out = c.createGain();
    out.gain.value = 1;
    out.connect(c.destination);
    const s = songRef.current;
    const b = bpmRef.current;
    const p: Playback = {
      c,
      out,
      t0: c.currentTime + 0.12,
      total: songSeconds(s.settings, b),
      eighth: eighthSeconds(b),
      ev: playbackEvents(s, b),
      acc: accompanimentEvents(s, b, accRef.current),
      next: 0,
      nextAcc: 0,
      timer: 0,
      raf: 0,
    };
    pb.current = p;
    const tick = () => {
      if (pb.current !== p) return;
      const now = c.currentTime;
      if (now >= p.t0 + p.total) {
        if (!loopRef.current) {
          stop();
          return;
        }
        // Next time round: the melody as it is now (edits while looping).
        const s2 = songRef.current;
        const b2 = bpmRef.current;
        p.t0 += p.total;
        p.total = songSeconds(s2.settings, b2);
        p.eighth = eighthSeconds(b2);
        p.ev = playbackEvents(s2, b2);
        p.acc = accompanimentEvents(s2, b2, accRef.current);
        p.next = 0;
        p.nextAcc = 0;
      }
      const horizon = now + 0.3;
      while (p.next < p.ev.length && p.t0 + p.ev[p.next].time < horizon) {
        const e = p.ev[p.next++];
        schedulePianoTone(c, out, e.midi, p.t0 + e.time, Math.max(0.18, e.seconds * 0.94), 1);
      }
      while (p.nextAcc < p.acc.length && p.t0 + p.acc[p.nextAcc].time < horizon) {
        const e = p.acc[p.nextAcc++];
        schedulePianoTone(c, out, e.midi, p.t0 + e.time, e.seconds * 0.96, 0.3, 2);
      }
    };
    let lastEighth = -1;
    let by = 0;
    const frame = () => {
      if (pb.current !== p) return;
      p.raf = requestAnimationFrame(frame);
      const at = (c.currentTime - p.t0) / p.eighth;
      if (at < 0) return;
      const e = Math.floor(at);
      if (e !== lastEighth) {
        lastEighth = e;
        setPlayAt(e);
      }
      const g = geoRef.current;
      if (!g) return;
      const vis = at >= g.first && at < g.last;
      const x = g.x(at);
      const sounding = songRef.current.notes.find((n) => n.start <= at && at < n.start + n.dur);
      const target = sounding ? g.y(sounding.row) - g.colW * 0.8 : by || g.y(Math.floor(rows.length / 2));
      by = by ? by + (target - by) * 0.18 : target;
      const flap = (Math.sin(performance.now() / 70) + 1) / 2;
      const bf = butterflyRef.current;
      if (bf) {
        bf.setAttribute("transform", `translate(${x + g.colW * 0.25} ${by - Math.abs(Math.sin(at * Math.PI)) * g.colW * 0.25})`);
        bf.style.opacity = vis ? "1" : "0";
        const wings = bf.firstElementChild?.firstElementChild?.firstElementChild as SVGGElement | null;
        wings?.setAttribute("transform", `scale(${1 - flap * 0.45} 1)`);
      }
      const beam = beamRef.current;
      if (beam) {
        beam.setAttribute("x", String(g.x(Math.floor(at / 2) * 2) - 2));
        beam.style.opacity = vis ? "1" : "0";
      }
    };
    tick();
    p.timer = window.setInterval(tick, 40);
    p.raf = requestAnimationFrame(frame);
    setPlaying(true);
    setPlayAt(0);
  }, [stop, rows.length]);

  useEffect(() => stop, [stop]);
  // A phone turned upright: stop (the rotate message covers the game).
  useEffect(() => {
    if (phonePortrait) stop();
  }, [phonePortrait, stop]);

  // --- page (which bars are in view) and the dancing character -------------------------------
  const L = useMemo(() => layoutFor(size.w, size.h, compact, rows.length, settings, tools.length, playing || staffOpen), [size, compact, rows.length, settings, tools.length, playing, staffOpen]);
  const view = L.viewBars;
  useEffect(() => {
    if (page % view !== 0 || page >= bars) setPage(Math.floor(page / view) * view >= bars ? 0 : Math.floor(page / view) * view);
  }, [view, page, bars]);
  useEffect(() => {
    if (playAt === null) return;
    const b = Math.floor(playAt / bar);
    if (b >= bars) return;
    const want = Math.floor(b / view) * view;
    if (want !== page) setPage(want);
    if (playAt % 2 === 0) setReaction({ state: (playAt / 2) % 2 ? "hop" : "happy", key: Date.now() });
  }, [playAt]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- challenges ------------------------------------------------------------------------------
  const check = challenge ? checkChallenge(challenge, song) : null;
  const wasMet = useRef(false);
  useEffect(() => {
    const met = !!check?.met;
    if (met && !wasMet.current && dirty) party("Challenge done! 🎉");
    wasMet.current = met;
  }, [check?.met]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- saving and exporting -------------------------------------------------------------------
  const openSave = () => {
    stop();
    setMelodies(loadMelodies());
    setPanel("save");
  };
  const doSave = () => {
    const id = savedId ?? newMelodyId();
    const ok = saveMelody({ id, name: cleanName(name), settings, notes, bpm, savedAt: Date.now() });
    if (!ok) {
      flash("This device won't let us save right now");
      return;
    }
    setName(cleanName(name));
    setSavedId(id);
    setDirty(false);
    setMelodies(loadMelodies());
    setPanel(null);
    party("Saved! 🌸");
  };
  const download = (blob: Blob, file: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = file;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  const exportMidi = () => {
    const bytes = songToMidi(song, cleanName(name), bpm);
    download(new Blob([bytes as BlobPart], { type: "audio/midi" }), `${fileBase(name)}.mid`);
  };
  const exportXml = () => download(new Blob([songToMusicXml(song, cleanName(name))], { type: "application/vnd.recordare.musicxml+xml" }), `${fileBase(name)}.musicxml`);
  const exportPng = () => {
    const svg = sheetRef.current;
    if (!svg) return;
    const text = new XMLSerializer().serializeToString(svg);
    const img = new Image();
    const w = Number(svg.getAttribute("width"));
    const h = Number(svg.getAttribute("height"));
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const g = canvas.getContext("2d");
      if (!g) return;
      g.drawImage(img, 0, 0);
      canvas.toBlob((b) => b && download(b, `${fileBase(name)}.png`), "image/png");
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
  };

  // --- pause, exit, keys ---------------------------------------------------------------------
  const pause = () => {
    stop();
    setPanel(null);
    setPaused(true);
  };
  const exit = useGameExit({ pause: stop, inRun: () => dirty && songRef.current.notes.length > 0 });
  // The level chip: top right on tablets, under ⏸ ✕ in the phone column.
  const levelChip = (inColumn: boolean) => (
    <LevelChip
      options={levelOptions(LEVELS)}
      value={settings.level}
      onChange={onLevel}
      inRound={() => dirty && songRef.current.notes.length > 0}
      restartNote="A new melody starts. Save this one first to keep it."
      pause={stop}
      compact={compact}
      style={inColumn ? { width: "100%", height: 40, flex: "0 0 auto" } : undefined}
    />
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (exit.askingRef.current || paused || panel === "save") return;
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === " ") {
        e.preventDefault();
        if (pb.current) stop();
        else play();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // --- drawing ---------------------------------------------------------------------------------
  const { w, h } = size;
  const first = page * bar;
  const last = Math.min(total, (page + view) * bar);
  const colW = L.gardenW / (view * (bar / 2));
  const eighthW = colW / 2;
  const rowH = L.rowH;
  const xOf = (e: number) => L.gx0 + (e - first) * eighthW;
  const yOf = (row: number) => L.gy0 + (rows.length - 1 - row) * rowH + rowH / 2;
  geoRef.current = { x: xOf, y: yOf, colW: Math.min(colW, rowH), first, last };
  const shownNotes = notes.filter((n) => n.start >= first && n.start < last);
  const flowerR = (n: GNote) => (n.dur === 1 ? Math.min(eighthW * 0.56, rowH * 0.42) : Math.min(colW * 0.45, rowH * 0.42, 34));
  const onBed = (e: React.PointerEvent<SVGRectElement>) => {
    if (playing) stop();
    const box = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
    const x = e.clientX - box.left;
    const y = e.clientY - box.top;
    const pos = first + Math.floor((x - L.gx0) / eighthW);
    const row = rows.length - 1 - Math.floor((y - L.gy0) / rowH);
    tapCell(row, Math.min(last - 1, Math.max(first, pos)));
  };
  const beatHasRest = (beat: number) => notes.length > 0 && !notes.some((n) => n.start < beat * 2 + 2 && n.start + n.dur > beat * 2);
  const nowNote = playAt !== null ? notes.find((n) => n.start <= playAt && playAt < n.start + n.dur) : null;
  const staffShown = !compact || playing || staffOpen;
  const pages = bars / view;

  const challengeCard = (
    <ChallengeChip
      compact={compact}
      text={challenge ? challengeText(challenge, settings, names) : null}
      parts={check?.parts ?? []}
      met={!!check?.met}
      onClick={() => {
        stop();
        setPanel("challenge");
      }}
    />
  );
  const pager = pages > 1 && (
    <div style={{ display: "flex", alignItems: "center", gap: 4, background: "#FFFFFF", borderRadius: 14, padding: 3, boxShadow: "0 3px 0 rgba(43,39,69,0.18)" }}>
      <button type="button" aria-label="Earlier bars" disabled={page === 0} onClick={() => setPage(Math.max(0, page - view))} style={pagerBtn(compact, page === 0)}>
        ‹
      </button>
      <span style={{ fontWeight: 900, fontSize: compact ? "0.78rem" : "0.95rem", minWidth: compact ? 54 : 74, textAlign: "center" }}>
        Bars {page + 1}–{page + view}
      </span>
      <button type="button" aria-label="Later bars" disabled={page + view >= bars} onClick={() => setPage(Math.min(bars - view, page + view))} style={pagerBtn(compact, page + view >= bars)}>
        ›
      </button>
    </div>
  );

  return (
    <main
      style={{ position: "fixed", inset: 0, overflow: "hidden", background: "#CDEFFF", color: INK, fontFamily: "var(--font-nunito), sans-serif", touchAction: "manipulation", userSelect: "none", WebkitUserSelect: "none" }}
      aria-label="Sound Garden"
    >
      <svg width={w} height={h} style={{ position: "absolute", inset: 0 }} role="application" aria-label={`Garden: ${rows.length} notes high, bars ${page + 1} to ${page + view}. Tap the soil to plant a note.`}>
        <defs>
          <linearGradient id="sg-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#BFE8FF" />
            <stop offset="1" stopColor="#F2FBFF" />
          </linearGradient>
          <radialGradient id="sg-glow">
            <stop offset="0" stopColor="#FFFBD6" stopOpacity="0.95" />
            <stop offset="1" stopColor="#FFFBD6" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="sg-beam" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#FFF6B8" stopOpacity="0.7" />
            <stop offset="1" stopColor="#FFF6B8" stopOpacity="0.22" />
          </linearGradient>
        </defs>
        <rect width={w} height={h} fill="url(#sg-sky)" />
        <circle cx={w - 60} cy={compact ? -10 : 30} r={compact ? 60 : 90} fill="#FFE27A" opacity={0.7} />
        <path d={`M0 ${L.gy0 + L.bedH * 0.35} C ${w * 0.25} ${L.gy0 + L.bedH * 0.1} ${w * 0.5} ${L.gy0 + L.bedH * 0.45} ${w * 0.75} ${L.gy0 + L.bedH * 0.2} S ${w} ${L.gy0 + L.bedH * 0.3} ${w} ${L.gy0 + L.bedH * 0.3} L ${w} ${h} L0 ${h} Z`} fill="#BFE6A8" />
        <path d={`M0 ${L.gy0 + L.bedH * 0.6} C ${w * 0.3} ${L.gy0 + L.bedH * 0.45} ${w * 0.6} ${L.gy0 + L.bedH * 0.7} ${w} ${L.gy0 + L.bedH * 0.5} L ${w} ${h} L0 ${h} Z`} fill="#9FD68A" />
        <rect x={0} y={L.gy0 + L.bedH} width={w} height={h} fill="#8CCB78" />

        {/* the wooden bed */}
        <rect x={L.gx0 - 10} y={L.gy0 - L.frameTop} width={L.gardenW + 20} height={L.bedH + L.frameTop + L.frameBottom} rx={14} fill="#C98B4F" stroke={INK} strokeWidth={3} />
        {rows.map((_, i) => (
          <rect key={i} x={L.gx0} y={L.gy0 + i * rowH} width={L.gardenW} height={rowH} fill={i % 2 ? "#79533A" : "#6F4A30"} />
        ))}
        {Array.from({ length: view * (bar / 2) - 1 }, (_, c) => {
          const x = L.gx0 + (c + 1) * colW;
          const barLine = ((c + 1) * 2) % bar === 0;
          return barLine ? (
            <rect key={c} x={x - 4} y={L.gy0 - L.frameTop + 2} width={8} height={L.bedH + L.frameTop + L.frameBottom - 4} rx={3} fill="#E0A869" stroke={INK} strokeWidth={2} />
          ) : (
            <line key={c} x1={x} y1={L.gy0 + 3} x2={x} y2={L.gy0 + L.bedH - 3} stroke="#FFFFFF" strokeOpacity={0.14} strokeWidth={2} strokeDasharray="3 6" />
          );
        })}
        {/* half-beat guides for the eighth tools */}
        {(tool === "eighths" || tool === "eighth" || tool === "eighthRest") &&
          Array.from({ length: view * (bar / 2) }, (_, c) => (
            <line key={`h${c}`} x1={L.gx0 + (c + 0.5) * colW} y1={L.gy0 + 3} x2={L.gx0 + (c + 0.5) * colW} y2={L.gy0 + L.bedH - 3} stroke="#FFFFFF" strokeOpacity={0.08} strokeWidth={1.5} strokeDasharray="2 5" />
          ))}
        {/* seed dots in the empty soil */}
        {rows.map((_, row) =>
          Array.from({ length: view * (bar / 2) }, (_, c) => {
            const beat = first / 2 + c;
            if (notes.some((n) => n.row === row && n.start < beat * 2 + 2 && n.start + n.dur > beat * 2)) return null;
            return <circle key={`${row}-${c}`} cx={L.gx0 + (c + 0.5) * colW} cy={yOf(row)} r={compact ? 2.5 : 3.5} fill="#F3D9B5" opacity={0.33} />;
          })
        )}
        {/* bar numbers above each bar */}
        {Array.from({ length: view }, (_, b) => {
          const cx = L.gx0 + (b + 0.5) * (L.gardenW / view);
          const cy = L.gy0 - L.frameTop - (compact ? -L.frameTop / 2 : 14);
          return (
            <g key={`b${b}`}>
              {!compact && <rect x={cx - 34} y={cy - 12} width={68} height={24} rx={12} fill="#FFFFFF" stroke={INK} strokeWidth={2} />}
              <text x={cx} y={cy + 1} textAnchor="middle" dominantBaseline="middle" fontSize={compact ? 11 : 14} fontWeight={900} fill={compact ? "#FFF2DE" : INK}>
                Bar {page + b + 1}
              </text>
            </g>
          );
        })}

        {/* the playhead: a band of sunlight */}
        {playing && <rect ref={beamRef} x={-999} y={L.gy0 - 3} width={colW + 4} height={L.bedH + 6} rx={10} fill="url(#sg-beam)" />}

        {/* the note-flowers */}
        {shownNotes.map((n) => {
          const p = rows[n.row];
          const c = colorOf(p);
          const r = flowerR(n);
          const cx = n.dur === 1 ? xOf(n.start) + eighthW / 2 : xOf(n.start) + Math.min(colW, eighthW * n.dur) / 2;
          const cy = yOf(n.row);
          const bloom = nowNote === n;
          const tailEnd = xOf(n.start + n.dur) - 6;
          const isFresh = fresh && fresh.start === n.start && Date.now() - fresh.key < 900;
          return (
            <g key={`${n.start}-${n.row}`} style={{ pointerEvents: "none" }}>
              {n.dur > 2 && (
                <g>
                  <rect x={cx} y={cy - rowH * 0.2} width={Math.max(0, tailEnd - cx)} height={rowH * 0.4} rx={rowH * 0.2} fill={c.color} opacity={0.55} stroke={c.shade} strokeOpacity={0.6} strokeWidth={1.5} />
                  <path d={`M${cx} ${cy} L${tailEnd - 4} ${cy}`} stroke="#5DB04A" strokeWidth={3} strokeLinecap="round" />
                  {Array.from({ length: Math.max(1, Math.floor((tailEnd - cx) / (colW * 0.9))) }, (_, i) => (
                    <Leaf key={i} x={cx + (i + 0.6) * colW * 0.9} y={cy} s={Math.min(1.1, rowH / 60)} flip={i % 2 === 1} />
                  ))}
                </g>
              )}
              {n.dur === 3 && <circle cx={tailEnd - 2} cy={cy} r={Math.max(3, rowH * 0.08)} fill="#FFF3B0" stroke={INK} strokeWidth={1.5} />}
              {bloom && <circle cx={cx} cy={cy} r={r * 3} fill="url(#sg-glow)" />}
              {isFresh && <circle key={fresh!.key} cx={cx} cy={cy} r={r * 1.9} fill="none" stroke="#FFF6C8" strokeWidth={3} className="sg-ripple" />}
              <Flower cx={cx} cy={cy} r={r} color={c.color} shade={c.shade} bloom={bloom} />
              {bloom && <Sparkles cx={cx} cy={cy} r={r * 1.9} />}
            </g>
          );
        })}

        {/* taps land here */}
        <rect x={L.gx0} y={L.gy0} width={L.gardenW} height={L.bedH} fill="transparent" onPointerDown={onBed} style={{ cursor: "pointer" }} />

        {/* the butterfly (moved every frame while playing) */}
        {playing && (
          <g ref={butterflyRef} transform="translate(-200 -200)" style={{ pointerEvents: "none" }}>
            <g>
              <Butterfly s={compact ? 0.62 : Math.min(0.95, rowH / 55)} />
            </g>
          </g>
        )}

        {/* pitch tags on stakes */}
        {rows.map((p, row) => {
          const c = colorOf(p);
          const cy = yOf(row);
          const tw = L.tagW - 8;
          const th = Math.min(rowH - 6, compact ? 28 : 36);
          return (
            <g key={`t${row}`} style={{ cursor: "pointer" }} onPointerDown={() => playPianoMidi(p.midi, 0, 0.6)}>
              <rect x={L.gx0 - 10 - tw - 6} y={cy - th / 2} width={tw} height={th} rx={th / 2} fill={c.color} stroke={INK} strokeWidth={2.5} />
              <text x={L.gx0 - 10 - tw / 2 - 6} y={cy + 1} textAnchor="middle" dominantBaseline="middle" fontSize={compact ? 12 : 15} fontWeight={900} fill={p.syllable === 2 ? "#5B4300" : "#FFFFFF"}>
                {pitchName(p, names)}
              </text>
            </g>
          );
        })}

        {/* the beat path: stepping stones (rests show on theirs) */}
        {L.stripH > 0 &&
          Array.from({ length: view * (bar / 2) }, (_, c) => {
            const beat = first / 2 + c;
            const cx = L.gx0 + (c + 0.5) * colW;
            const cy = L.stripY + L.stripH / 2;
            const now = playAt !== null && Math.floor(playAt / 2) === beat;
            return (
              <g key={`s${c}`}>
                <ellipse cx={cx} cy={cy} rx={Math.min(colW * 0.42, 26)} ry={L.stripH / 2 - 3} fill={now ? "#FFF1A8" : "#E9E2D2"} stroke={INK} strokeWidth={2} />
                {beatHasRest(beat) ? (
                  <path d="M-3 -15 L5 -6 L-1 0 L5 7 C0 4 -5 6 -1 13 C-8 8 -6 1 1 2 L-6 -4 L0 -9 Z" transform={`translate(${cx} ${cy}) scale(0.7)`} fill={INK} />
                ) : (
                  <text x={cx} y={cy + 1} textAnchor="middle" dominantBaseline="middle" fontSize={14} fontWeight={900} fill="#7A7261">
                    {(c % (bar / 2)) + 1}
                  </text>
                )}
              </g>
            );
          })}
      </svg>

      {/* --- the staff ------------------------------------------------------------------- */}
      <div
        style={{
          position: "absolute",
          left: L.staffX,
          width: L.staffW,
          top: L.staffY,
          height: L.staffH,
          background: "#FFFFFF",
          borderRadius: compact ? 12 : 18,
          boxShadow: "0 4px 0 #D9D2BE",
          border: `2.5px solid ${INK}`,
          overflow: "hidden",
        }}
      >
        {staffShown ? (
          <>
            <svg width={L.staffW - 5} height={L.staffH - 5} style={{ display: "block" }} role="img" aria-label={`The melody on the ${settings.clef} staff, bars ${page + 1} to ${page + view}`}>
              <StaffLine song={song} fromBar={page} toBar={page + view} width={L.staffW - 10} space={L.space} names={compact ? null : names} playAt={playAt} showTime={page === 0} y={(L.staffH - 5 - staffHeight(L.space, !compact)) / 2} />
            </svg>
            {compact && !playing && (
              <button type="button" onClick={() => setStaffOpen(false)} aria-label="Fold the staff" style={{ position: "absolute", right: 4, top: 4, ...miniBtn }}>
                ▾
              </button>
            )}
          </>
        ) : (
          <div style={{ display: "flex", alignItems: "center", height: "100%", gap: 8, padding: "0 6px" }}>
            <button type="button" onClick={() => setStaffOpen(true)} style={{ ...miniBtn, padding: "0 10px", width: "auto", gap: 4 }}>
              🎼 <span style={{ fontSize: "0.75rem" }}>Staff ▴</span>
            </button>
            <MiniStaff song={song} first={first} last={last} />
            {challengeCard}
            {pager}
          </div>
        )}
      </div>

      {/* --- rhythm picker ------------------------------------------------------------------ */}
      <div style={{ position: "absolute", left: L.pad, top: L.railTop, width: L.railW, display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ ...card(compact), display: "grid", gridTemplateColumns: `repeat(${L.railCols}, 1fr)`, gap: compact ? 4 : 7 }}>
          <div style={{ gridColumn: "1 / -1", fontSize: compact ? "0.6rem" : "0.75rem", fontWeight: 900, textAlign: "center", opacity: 0.7, lineHeight: 1.1 }}>Next note</div>
          {tools.map((t) => {
            const on = t === tool;
            return (
              <button
                key={t}
                type="button"
                aria-label={TOOLS[t].label}
                aria-pressed={on}
                title={TOOLS[t].label}
                onClick={() => setTool(t)}
                style={{
                  height: L.toolH,
                  borderRadius: compact ? 11 : 14,
                  border: on ? "3px solid #3B5CC4" : "2px solid #E5DFC8",
                  background: on ? "#E9EEFC" : "#FFFFFF",
                  boxShadow: on ? "0 3px 0 #B8C6F0" : "none",
                  display: "grid",
                  placeItems: "center",
                  padding: 0,
                  cursor: "pointer",
                }}
              >
                <RhythmIcon tool={t} size={compact ? 32 : 42} />
              </button>
            );
          })}
        </div>
        {!compact && settings.level === "hard" && (
          <button type="button" onClick={() => onAccompaniment(NEXT_BACKING[accompaniment])} aria-label={`Backing: ${BACKING_LABEL[accompaniment]}`} style={{ ...card(false), border: accompaniment !== "none" ? "3px solid #3B5CC4" : "3px solid transparent", alignItems: "center", gap: 2, cursor: "pointer", color: INK, fontWeight: 900, fontFamily: "inherit", minHeight: 60 }}>
            <span style={{ fontSize: "1.3rem" }} aria-hidden="true">🎹</span>
            <span style={{ fontSize: "0.85rem" }}>Backing: {BACKING_LABEL[accompaniment]}</span>
          </button>
        )}
      </div>

      {/* --- tablet: top bar, character, bottom tools --------------------------------------- */}
      {!compact && (
        <>
          <div style={{ position: "absolute", left: L.pad, top: L.pad, display: "flex", gap: 8, alignItems: "stretch" }}>
            <div style={pill}>
              <span style={{ fontSize: "1.05rem" }}>🌱 Sound Garden</span>
              <span style={{ fontSize: "0.75rem", opacity: 0.65 }}>
                {LEVELS[settings.level].label} · {settings.level === "hard" ? `${KEYS[settings.key].label} · ` : ""}
                {settings.meter} · {bars} bars
              </span>
            </div>
            <button type="button" onClick={openSave} style={{ ...pill, flexDirection: "row", alignItems: "center", gap: 6, border: "none", cursor: "pointer", color: INK, maxWidth: 230 }} aria-label={`Melody name: ${name}. Rename or save`}>
              <span style={{ fontSize: "1rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
              <span style={{ fontSize: "0.9rem" }}>✏️</span>
            </button>
            {pager}
          </div>
          <div style={L.narrow ? { position: "absolute", left: L.pad, right: L.pad, top: L.pad + 58, display: "flex", justifyContent: "center" } : { position: "absolute", left: L.hudMid, top: L.pad, transform: "translateX(-50%)", maxWidth: L.hudMidMax }}>{challengeCard}</div>
          <div style={{ position: "absolute", right: L.pad, top: L.pad, display: "flex", gap: 10 }}>
            {levelChip(false)}
            <PauseButton onClick={pause} />
            <ExitButton onClick={exit.ask} />
          </div>
          <div style={{ position: "absolute", left: L.charX, top: L.charY, width: L.charW, height: L.charH, pointerEvents: "none" }}>
            {(celebrate || bubble) && (
              <div key={celebrate?.key ?? bubble!.key} className="sg-pop" style={{ ...speech(celebrate ? 1.05 : 0.95), left: undefined, right: 0, transform: undefined }}>
                {celebrate?.text ?? bubble!.text}
              </div>
            )}
            <SvgPuppet choice={character} state="idle" reaction={reaction} style={{ width: "100%", height: "100%" }} label="Your character" />
          </div>
          <div style={{ position: "absolute", left: L.pad, right: L.pad, bottom: L.pad, height: L.ctrlH, display: "flex", flexWrap: L.narrow ? "wrap" : "nowrap", alignItems: "center", alignContent: "space-between", gap: 10 }}>
            <ToolButton label="Undo" icon="↶" onClick={undo} disabled={!past.length} />
            <ToolButton label="Redo" icon="↷" onClick={redo} disabled={!future.length} />
            <ToolButton label="Clear" icon="🗑" onClick={clear} disabled={!notes.length} />
            <ToolButton label="Save" icon="💾" onClick={openSave} />
            {L.narrow ? <div style={{ flexBasis: "100%", height: 0 }} /> : <div style={{ flex: 1 }} />}
            <Tempo bpm={bpm} onChange={setBpm} />
            <ToolButton label="Loop" icon="🔁" onClick={() => setLoop(!loop)} on={loop} />
            <ToolButton label="Stop" icon="■" onClick={stop} disabled={!playing} />
            {L.narrow && <div style={{ flex: 1 }} />}
            <PlayButton playing={playing} onClick={() => (playing ? stop() : play())} />
          </div>
        </>
      )}

      {/* --- phone: the right-hand column -------------------------------------------------- */}
      {compact && (
        <div style={{ position: "absolute", right: L.pad, top: L.pad, bottom: L.pad, width: L.rightW, display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <PauseButton onClick={pause} compact />
            <ExitButton onClick={exit.ask} compact />
          </div>
          {levelChip(true)}
          <PlayButton playing={playing} onClick={() => (playing ? stop() : play())} compact />
          <div style={{ display: "flex", gap: 6 }}>
            <ToolButton label="Stop" icon="■" onClick={stop} disabled={!playing} compact />
            <ToolButton label="Loop" icon="🔁" onClick={() => setLoop(!loop)} on={loop} compact />
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <ToolButton label="Undo" icon="↶" onClick={undo} disabled={!past.length} compact />
            <ToolButton label="Redo" icon="↷" onClick={redo} disabled={!future.length} compact />
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <ToolButton label="Save" icon="💾" onClick={openSave} compact />
            <ToolButton label="Clear" icon="🗑" onClick={clear} disabled={!notes.length} compact />
          </div>
          <button type="button" onClick={() => setPanel(panel === "tempo" ? null : "tempo")} style={{ ...card(true), border: "none", flexDirection: "row", fontWeight: 900, fontSize: "0.8rem", minHeight: 36, alignItems: "center", justifyContent: "center", gap: 4, color: INK, cursor: "pointer" }} aria-label={`Tempo ${bpm} beats a minute`}>
            🐢 ♩={bpm} 🐇
          </button>
          <div style={{ flex: 1, position: "relative", minHeight: 0 }}>
            <SvgPuppet choice={character} state="idle" reaction={reaction} style={{ position: "absolute", bottom: 0, left: "50%", transform: "translateX(-50%)", height: "100%", maxHeight: 110, width: "auto" }} label="Your character" />
          </div>
        </div>
      )}
      {compact && panel === "tempo" && (
        <div style={{ position: "absolute", right: L.pad + L.rightW + 8, bottom: 60, zIndex: 20 }}>
          <Tempo bpm={bpm} onChange={setBpm} />
        </div>
      )}
      {/* the big celebration on phones */}
      {compact && celebrate && (
        <div key={celebrate.key} className="sg-celebrate" style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", pointerEvents: "none", zIndex: 30 }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
            <div style={speech(1.2, true)}>{celebrate.text}</div>
            <SvgPuppet choice={character} state="idle" reaction={{ state: "happy", key: celebrate.key }} style={{ width: 150, height: 180 }} />
          </div>
          <Confetti />
        </div>
      )}
      {!compact && celebrate && <div key={celebrate.key} style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 30 }}><Confetti /></div>}

      {notes.length === 0 && !playing && (
        <div aria-hidden="true" style={{ position: "absolute", left: L.gx0 + colW / 2, top: yOf(0), pointerEvents: "none", zIndex: 5 }}>
          <div className="sg-hint" style={{ position: "absolute", left: -24, top: -24, width: 48, height: 48, borderRadius: "50%", border: "3px solid #FFF6C8" }} />
          <div style={{ position: "absolute", left: -4, top: 2, fontSize: compact ? 28 : 38, filter: "drop-shadow(0 2px 0 rgba(0,0,0,0.25))" }}>👆</div>
          <div style={{ position: "absolute", left: compact ? 34 : 46, top: compact ? -46 : -58, whiteSpace: "nowrap", background: "#FFFFFF", borderRadius: 14, padding: compact ? "4px 10px" : "6px 14px", fontWeight: 900, fontSize: compact ? "0.85rem" : "1.05rem", boxShadow: `0 0 0 2.5px ${INK}` }}>
            🌱 Tap the soil to plant a note!
          </div>
        </div>
      )}
      {toast && (
        <div role="status" style={{ position: "absolute", left: "50%", top: compact ? L.gy0 + 8 : L.gy0 + 6, transform: "translateX(-50%)", background: "#FFFFFF", borderRadius: 14, padding: "6px 14px", fontWeight: 900, fontSize: compact ? "0.85rem" : "1rem", boxShadow: `0 0 0 2.5px ${INK}`, zIndex: 25, whiteSpace: "nowrap" }}>
          {toast}
        </div>
      )}

      {/* --- panels ----------------------------------------------------------------------- */}
      {panel === "challenge" && (
        <Panel compact={compact} onClose={() => setPanel(null)} title="🎯 Composing challenges">
          <p style={{ margin: 0, fontWeight: 700, opacity: 0.7, fontSize: "0.9rem" }}>Pick one to try. A ✓ shows when your melody does it.</p>
          {challengesFor(settings).map((id) => {
            const met = checkChallenge(id, song).met;
            return (
              <button key={id} type="button" onClick={() => { setChallenge(id); wasMet.current = met; setPanel(null); }} style={option(challenge === id)}>
                {met ? "✓ " : ""}
                {challengeText(id, settings, names)}
              </button>
            );
          })}
          <button type="button" onClick={() => { setChallenge(null); setPanel(null); }} style={option(challenge === null)}>
            No challenge, just compose
          </button>
        </Panel>
      )}
      {panel === "save" && (
        <Panel compact={compact} onClose={() => setPanel(null)} title="💾 Save & share">
          <label style={{ fontWeight: 900, display: "flex", flexDirection: "column", gap: 4 }}>
            Name your melody
            <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} style={{ fontSize: "1.05rem", fontWeight: 800, padding: "0.55rem 0.7rem", borderRadius: 12, border: "2px solid #E5DFC8", fontFamily: "inherit" }} />
          </label>
          <button type="button" onClick={doSave} style={primaryButton}>
            Save on this device
          </button>
          <div style={{ fontWeight: 900, marginTop: 4 }}>Download</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" onClick={exportMidi} disabled={!notes.length} style={secondaryButton(!notes.length)}>⬇ MIDI</button>
            <button type="button" onClick={exportXml} style={secondaryButton(false)}>⬇ MusicXML</button>
            <button type="button" onClick={exportPng} style={secondaryButton(false)}>⬇ Picture (PNG)</button>
          </div>
          {melodies.length > 0 && (
            <>
              <div style={{ fontWeight: 900, marginTop: 4 }}>My melodies</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: compact ? 120 : 200, overflowY: "auto" }}>
                {melodies.map((m) => (
                  <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 6, background: m.id === savedId ? "#E9EEFC" : "#FCFAF3", borderRadius: 12, padding: "4px 6px 4px 10px" }}>
                    <span style={{ flex: 1, fontWeight: 800, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {m.name} <span style={{ opacity: 0.55, fontSize: "0.8rem" }}>· {LEVELS[m.settings.level].label}</span>
                    </span>
                    <button type="button" onClick={() => { setPanel(null); onOpenSaved(m); }} style={{ ...secondaryButton(false), padding: "0.35rem 0.7rem" }}>Open</button>
                    <button
                      type="button"
                      aria-label={`Delete ${m.name}`}
                      onClick={() => {
                        if (window.confirm(`Delete "${m.name}" from this device?`)) {
                          deleteMelody(m.id);
                          if (m.id === savedId) setSavedId(null);
                          setMelodies(loadMelodies());
                        }
                      }}
                      style={{ ...secondaryButton(false), padding: "0.35rem 0.6rem" }}
                    >
                      🗑
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
        </Panel>
      )}
      {paused && (
        <Panel compact={compact} onClose={() => setPaused(false)} title="Paused">
          <button type="button" onClick={() => setPaused(false)} style={primaryButton}>Keep composing</button>
          {compact && settings.level === "hard" && (
            <button type="button" onClick={() => onAccompaniment(NEXT_BACKING[accompaniment])} style={secondaryButton(false)}>
              🎹 Backing: {BACKING_LABEL[accompaniment]}
            </button>
          )}
          <button type="button" onClick={onChangeSettings} style={secondaryButton(false)}>Change level or settings</button>
        </Panel>
      )}
      {exit.asking && <LeaveConfirm onStay={exit.stay} onLeave={exit.leave} />}
      {phonePortrait && <RotateDeviceOverlay />}

      {/* the sheet the PNG is drawn from (never shown) */}
      <div aria-hidden="true" style={{ position: "absolute", left: -20000, top: 0, width: 1, height: 1, overflow: "hidden" }}>
        <StaffSheet ref={sheetRef} song={song} title={cleanName(name)} names={null} />
      </div>
      <style>{`
        .sg-ripple { animation: sg-ripple .8s ease-out forwards; transform-box: fill-box; transform-origin: center }
        @keyframes sg-ripple { from { opacity: .9; transform: scale(.5) } to { opacity: 0; transform: scale(1.3) } }
        .sg-hint { animation: sg-hint 1.4s ease-out infinite }
        @keyframes sg-hint { from { opacity: .95; transform: scale(.6) } to { opacity: 0; transform: scale(1.4) } }
        .sg-pop { animation: sg-pop 1.4s ease-out forwards }
        @keyframes sg-pop { 0% { opacity: 0; margin-top: 6px } 12% { opacity: 1; margin-top: 0 } 80% { opacity: 1 } 100% { opacity: 0 } }
        .sg-celebrate { animation: sg-cel 1.7s ease-out forwards }
        @keyframes sg-cel { 0% { opacity: 0; transform: scale(.6) } 15% { opacity: 1; transform: scale(1.05) } 25% { transform: scale(1) } 85% { opacity: 1 } 100% { opacity: 0 } }
        .sg-confetti span { position: absolute; top: -20px; width: 10px; height: 14px; border-radius: 3px; animation: sg-fall 1.6s ease-in forwards }
        @keyframes sg-fall { to { transform: translateY(110vh) rotate(540deg) } }
        @media (prefers-reduced-motion: reduce) { .sg-ripple, .sg-confetti span { animation: none; display: none } }
      `}</style>
    </main>
  );
}

// --- layout -----------------------------------------------------------------------------------

function layoutFor(w: number, h: number, compact: boolean, nRows: number, s: SongSettings, nTools: number, phoneStaffOpen: boolean) {
  const bar = barLength(s.meter);
  const beatsPerBar = bar / 2;
  const bars = barsFor(s.level);
  const pad = compact ? 6 : 14;
  const railCols = nTools > 5 ? 2 : 1;
  const toolH = compact ? (railCols === 2 ? 40 : 44) : railCols === 2 ? 56 : 62;
  const railW = compact ? (railCols === 2 ? 96 : 54) : railCols === 2 ? 148 : 86;
  const tagW = compact ? 40 : 58;
  const rightW = compact ? 112 : 0;
  const portrait = !compact && h > w;
  const charW = compact || portrait ? 0 : 140;
  const gx0 = pad + railW + pad + tagW + 10;
  const gx1 = w - pad - rightW - (compact ? pad + 10 : 10) - charW;
  const gardenW = Math.max(100, gx1 - gx0);

  // As many bars as fit with big enough cells.
  const minCol = compact ? 52 : 40;
  let viewBars = bars;
  while (viewBars > 1 && gardenW / (viewBars * beatsPerBar) < minCol) viewBars /= 2;

  const narrow = !compact && w < 900;
  const hudH = compact ? 0 : narrow ? 52 + 58 : 52;
  const frameTop = compact ? 13 : 10;
  const frameBottom = compact ? 3 : 10;
  const padY = compact ? 4 : pad;
  const gy0 = compact ? padY + frameTop : pad + hudH + 30 + frameTop;
  const stripH = compact ? 0 : 34;
  const space = compact ? 6 : 9.5;
  const staffFull = staffHeight(space, !compact) + 12;
  const staffH = compact ? (phoneStaffOpen ? staffFull : 28) : staffFull;
  const ctrlH = compact ? 0 : narrow ? 66 * 2 + 10 : 66;
  const charBand = portrait ? 130 : 0;
  const below = frameBottom + (stripH ? stripH + 8 : 0) + charBand + (compact ? 3 : 12) + staffH + (compact ? 0 : 12) + ctrlH + padY;
  const avail = h - gy0 - below;
  const rowH = Math.max(compact ? 30 : 34, Math.min(compact ? 60 : 74, avail / nRows));
  const bedH = rowH * nRows;
  const stripY = gy0 + bedH + frameBottom + 6;
  const staffY = (stripH ? stripY + stripH + 8 : gy0 + bedH + frameBottom + 3) + charBand + (compact ? 0 : 4);
  const staffX = pad + railW + pad;
  const staffW = w - staffX - pad - rightW - (compact ? pad : 0);
  // Tablets: the character stands right of the garden (landscape) or on
  // the grass above the staff (upright).
  const charH = portrait ? 120 : 150;
  const cw = portrait ? 100 : 128;
  const charX = portrait ? w - pad - cw - 10 : gx1 + 22;
  const charY = portrait ? staffY - charBand - 2 : stripY + stripH - charH - 4;
  const railTop = compact ? pad : gy0 - frameTop;
  const hudLeftEnd = pad + 420;
  const hudRightStart = w - pad - 220; // level chip, ⏸ and ✕
  return {
    narrow, pad, railW, railCols, toolH, tagW, rightW, gx0, gardenW, viewBars, gy0, frameTop, frameBottom, rowH, bedH,
    stripH, stripY, space, staffH, staffY, staffX, staffW, ctrlH, charX, charY, charW: cw, charH, railTop,
    hudMid: (hudLeftEnd + hudRightStart) / 2, hudMidMax: Math.max(200, hudRightStart - hudLeftEnd - 12),
  };
}

// --- small UI pieces --------------------------------------------------------------------------

const pill: React.CSSProperties = {
  background: "#FFFFFF",
  borderRadius: 16,
  padding: "6px 14px",
  boxShadow: "0 3px 0 rgba(43,39,69,0.18)",
  fontWeight: 900,
  display: "flex",
  flexDirection: "column",
  justifyContent: "center",
  minHeight: 48,
};

function card(compact: boolean): React.CSSProperties {
  return { background: "#FFFFFF", borderRadius: compact ? 14 : 18, padding: compact ? 5 : 8, boxShadow: "0 3px 0 rgba(43,39,69,0.18)", display: "flex", flexDirection: "column" };
}

const miniBtn: React.CSSProperties = {
  height: 22,
  width: 30,
  borderRadius: 9,
  border: `2px solid #E5DFC8`,
  background: "#FFFFFF",
  fontWeight: 900,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  padding: 0,
  color: INK,
  cursor: "pointer",
  flex: "0 0 auto",
};

function pagerBtn(compact: boolean, disabled: boolean): React.CSSProperties {
  return { width: compact ? 30 : 40, height: compact ? 22 : 40, borderRadius: 10, border: "none", background: "#E9EEFC", color: "#3B5CC4", fontWeight: 900, fontSize: compact ? "1rem" : "1.4rem", opacity: disabled ? 0.35 : 1, cursor: disabled ? "default" : "pointer", padding: 0 };
}

function ToolButton({ label, icon, onClick, disabled, on, compact, wide }: { label: string; icon: string; onClick: () => void; disabled?: boolean; on?: boolean; compact?: boolean; wide?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={on}
      style={{
        flex: compact ? 1 : undefined,
        minWidth: compact ? 44 : wide ? 128 : 80,
        height: compact ? 42 : 66,
        borderRadius: 14,
        border: on ? "3px solid #3B5CC4" : "none",
        background: on ? "#E9EEFC" : "#FFFFFF",
        boxShadow: "0 3px 0 rgba(43,39,69,0.18)",
        fontWeight: 900,
        color: INK,
        opacity: disabled ? 0.42 : 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        lineHeight: 1,
        gap: 4,
        padding: "0 10px",
        cursor: disabled ? "default" : "pointer",
      }}
    >
      <span style={{ fontSize: compact ? "1.1rem" : "1.45rem" }} aria-hidden="true">
        {icon}
      </span>
      {!compact && <span style={{ fontSize: "0.88rem" }}>{label}</span>}
    </button>
  );
}

function PlayButton({ playing, onClick, compact }: { playing: boolean; onClick: () => void; compact?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={playing ? "Stop playing" : "Play the melody"}
      style={{
        height: compact ? 50 : 66,
        minWidth: compact ? undefined : 148,
        borderRadius: 16,
        border: "none",
        background: playing ? "#FFB94D" : "#67C687",
        boxShadow: `0 4px 0 ${playing ? "#D9860F" : "#3E9160"}`,
        color: "#FFFFFF",
        fontWeight: 900,
        fontSize: compact ? "1.1rem" : "1.35rem",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        cursor: "pointer",
        fontFamily: "inherit",
      }}
    >
      <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        {playing ? <rect x="3" y="3" width="10" height="10" rx="1.5" /> : <path d="M4 2v12l10-6z" />}
      </svg>
      {playing ? "Playing" : "Play"}
    </button>
  );
}

function Tempo({ bpm, onChange }: { bpm: number; onChange: (n: number) => void }) {
  return (
    <label style={{ ...pill, flexDirection: "row", alignItems: "center", gap: 10, minHeight: 66, padding: "0 14px" }}>
      <span style={{ fontSize: "1.3rem" }} aria-hidden="true">🐢</span>
      <input type="range" min={TEMPO.min} max={TEMPO.max} step={TEMPO.step} value={bpm} onChange={(e) => onChange(Number(e.target.value))} aria-label="Tempo" style={{ width: 110, accentColor: "#4CAF6D", height: 28 }} />
      <span style={{ fontSize: "1.3rem" }} aria-hidden="true">🐇</span>
      <span style={{ fontSize: "0.9rem", minWidth: 50 }}>♩ = {bpm}</span>
    </label>
  );
}

function ChallengeChip({ compact, text, parts, met, onClick }: { compact: boolean; text: string | null; parts: { label: string; ok: boolean }[]; met: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        ...pill,
        minHeight: compact ? 22 : 48,
        padding: compact ? "0 8px" : "6px 14px",
        flexDirection: "row",
        alignItems: "center",
        gap: compact ? 5 : 10,
        border: met ? "3px solid #4CAF6D" : "3px solid transparent",
        boxShadow: compact ? "none" : pill.boxShadow,
        background: compact ? "#FFF7E0" : "#FFFFFF",
        color: INK,
        cursor: "pointer",
        fontFamily: "inherit",
        minWidth: 0,
        flex: compact ? "1 1 auto" : undefined,
        overflow: "hidden",
      }}
    >
      {!compact && <span style={{ fontSize: "0.72rem", background: "#FFF3DF", color: "#B4650B", borderRadius: 8, padding: "2px 6px" }}>CHALLENGE</span>}
      <span style={{ fontSize: compact ? "0.75rem" : "1rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{text ? `${compact ? "🎯 " : ""}${text}` : "🎯 Try a challenge"}</span>
      {parts.map((p) => (
        <span key={p.label} style={{ display: "inline-flex", alignItems: "center", gap: 3, background: p.ok ? "#EAF8EF" : "#F0EEE4", color: p.ok ? "#2E7D46" : "#93907F", borderRadius: 999, padding: "1px 7px", fontSize: compact ? "0.62rem" : "0.8rem", whiteSpace: "nowrap" }}>
          {p.ok ? "✓" : "○"} {p.label}
        </span>
      ))}
    </button>
  );
}

// The phone's folded staff: a tiny strip of coloured dots, one per note.
function MiniStaff({ song, first, last }: { song: Song; first: number; last: number }) {
  const rows = rowsFor(song.settings);
  const width = 70;
  return (
    <svg width={width} height={24} aria-hidden="true" style={{ flex: "0 0 auto" }}>
      {[4, 9, 14, 19].map((y) => (
        <line key={y} x1={0} x2={width} y1={y} y2={y} stroke="#C9C3B2" strokeWidth={1} />
      ))}
      {song.notes
        .filter((n) => n.start >= first && n.start < last)
        .map((n) => (
          <circle key={n.start} cx={4 + ((n.start - first) / (last - first)) * (width - 8)} cy={21 - (n.row / Math.max(1, rows.length - 1)) * 18} r={2.6} fill={colorOf(rows[n.row]).color} stroke={INK} strokeWidth={0.8} />
        ))}
    </svg>
  );
}

function speech(scale: number, center = false): React.CSSProperties {
  return {
    position: center ? "relative" : "absolute",
    top: center ? undefined : -40,
    left: center ? undefined : "50%",
    transform: center ? undefined : "translateX(-50%)",
    whiteSpace: "nowrap",
    background: "#FFFFFF",
    borderRadius: 14,
    padding: "5px 12px",
    fontWeight: 900,
    fontSize: `${scale}rem`,
    boxShadow: `0 0 0 2.5px ${INK}`,
    color: INK,
  };
}

function Confetti() {
  const colors = ["#E8483C", "#F5922F", "#F7CF35", "#6CC24A", "#2FB5A8", "#8B5CC9", "#EC6FAE"];
  return (
    <div className="sg-confetti" style={{ position: "absolute", inset: 0, overflow: "hidden" }}>
      {Array.from({ length: 24 }, (_, i) => (
        <span key={i} style={{ left: `${(i * 37) % 100}%`, background: colors[i % 7], animationDelay: `${(i % 6) * 0.08}s` }} />
      ))}
    </div>
  );
}

function Panel({ title, children, onClose, compact }: { title: string; children: React.ReactNode; onClose: () => void; compact: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div role="dialog" aria-label={title} style={{ position: "absolute", inset: 0, background: "rgba(43,39,69,0.35)", display: "grid", placeItems: "center", zIndex: 40, padding: 12 }} onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ background: "#FFF8EC", borderRadius: 20, padding: compact ? "12px 14px" : "18px 20px", width: "min(440px, 100%)", maxHeight: "calc(100dvh - 24px)", overflowY: "auto", display: "flex", flexDirection: "column", gap: compact ? 8 : 10, boxShadow: `0 0 0 3px ${INK}, 0 6px 0 rgba(0,0,0,0.15)` }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <h2 style={{ margin: 0, flex: 1, fontSize: compact ? "1.2rem" : "1.45rem", fontWeight: 900 }}>{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" style={{ width: 40, height: 40, borderRadius: "50%", border: "none", background: "#FFFFFF", fontWeight: 900, fontSize: "1.1rem", cursor: "pointer", boxShadow: "0 2px 0 rgba(0,0,0,0.12)" }}>
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function option(on: boolean): React.CSSProperties {
  return { textAlign: "left", padding: "0.7rem 0.9rem", borderRadius: 14, border: `2px solid ${on ? "#3B5CC4" : "#B9B6A8"}`, background: on ? "#E9EEFC" : "#FFFFFF", color: INK, fontWeight: 800, fontSize: "1rem", cursor: "pointer", fontFamily: "inherit", minHeight: 48 };
}

const primaryButton: React.CSSProperties = {
  fontSize: "1.1rem",
  fontWeight: 900,
  padding: "0.8rem",
  borderRadius: 14,
  border: "none",
  background: "#67C687",
  boxShadow: "0 4px 0 #3E9160",
  color: "#FFFFFF",
  cursor: "pointer",
  fontFamily: "inherit",
  minHeight: 50,
};

function secondaryButton(disabled: boolean): React.CSSProperties {
  return { fontSize: "0.95rem", fontWeight: 900, padding: "0.6rem 0.9rem", borderRadius: 12, border: "2px solid #B9B6A8", background: "#FFFFFF", color: INK, cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.45 : 1, fontFamily: "inherit", minHeight: 44 };
}
