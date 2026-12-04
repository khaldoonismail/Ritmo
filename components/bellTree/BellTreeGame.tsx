"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import SvgPuppet from "@/components/characters/SvgPuppet";
import { DEFAULT_CHARACTER, type CharacterChoice } from "@/components/characters/choice";
import type { State as PuppetState } from "@/components/characters/pose";
import { ExitButton, LeaveConfirm, PauseButton, useGameExit } from "@/components/GameExit";
import { LevelChip, levelOptions } from "@/components/LevelChip";
import { RotateDeviceOverlay, usePhonePortrait, useShortLandscape } from "@/components/RotateDevice";
import { getAudioContext, playFeedback, playPianoMidi, unlockNoteAudio } from "@/lib/playNote";
import { colors } from "@/lib/theme";
import {
  HEARTS,
  LEVELS,
  MELODIES_PER_ROUND,
  NOTE_GAP,
  NOTE_SECONDS,
  TRIES_PER_MELODY,
  bellName,
  bellsFor,
  extendMelody,
  glowingBell,
  makeMelody,
  nextLength,
  startLength,
  starsFor,
  type BellLevel,
  type BellNames,
  type Showing,
} from "@/lib/bellTree/music";
import { BLOOM_COUNT, GROUND_Y, TREE_CSS, Tree, framingFor, sceneMap } from "./Tree";

// One round of Bell Tree (Melody Memory). The tree plays a melody on its
// bells (each bell its own piano note, glowing as it sounds, except in Ear
// only); the child rings it back. Right: a flower or fruit blooms and the
// same melody comes back one note longer. Wrong: the tree shakes and plays
// it again; a second wrong try is a miss (a heart), the tree shows how it
// went, and a fresh melody of the same length follows. 8 melodies, or 3
// misses. The rules are in lib/bellTree/music.ts.

type Phase = "ready" | "playing" | "paused" | "over";
type Step = "listen" | "turn" | "right" | "wrong" | "miss";

const LEAD_SECONDS = 0.5; // before the first note of a melody
const TAP_GLOW_MS = 320;
const RIGHT_PAUSE_MS = 1700;
const WRONG_PAUSE_MS = 1300;
const MISS_PAUSE_MS = 900;

export default function BellTreeGame({
  level,
  pentatonic = false,
  earOnly = false,
  names = "off",
  character = DEFAULT_CHARACTER,
  autoStart = false,
  onChangeSettings,
  onLevel,
  exitLabel = "Change settings",
}: {
  level: BellLevel;
  pentatonic?: boolean;
  earOnly?: boolean;
  names?: BellNames;
  character?: CharacterChoice;
  autoStart?: boolean;
  onChangeSettings: () => void;
  // Starts again at another level (the top-bar level chip).
  onLevel?: (level: BellLevel) => void;
  exitLabel?: string;
}) {
  const compact = useShortLandscape();
  const phonePortrait = usePhonePortrait();
  const rootRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1024, h: 768 });

  const bells = useRef(bellsFor(level, level === "medium" && pentatonic)).current;
  const ear = level === "hard" && earOnly;
  const labels = names === "off" ? null : bells.map((b) => bellName(b, names));
  const midiOf = (id: string) => bells.find((b) => b.id === id)!.midi;

  const [phase, setPhaseState] = useState<Phase>("ready");
  const phaseRef = useRef<Phase>("ready");
  const setPhase = (p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  };
  const [step, setStepState] = useState<Step>("listen");
  const stepRef = useRef<Step>("listen");
  const setStep = (s: Step) => {
    stepRef.current = s;
    setStepState(s);
  };

  const melodyRef = useRef<string[]>([]);
  const [melody, setMelodyState] = useState<string[]>([]);
  const setMelody = (m: string[]) => {
    melodyRef.current = m;
    setMelodyState(m);
  };
  const [melodyNo, setMelodyNoState] = useState(1);
  const melodyNoRef = useRef(1);
  const setMelodyNo = (n: number) => {
    melodyNoRef.current = n;
    setMelodyNoState(n);
  };
  const triesRef = useRef(1);
  const [tries, setTries] = useState(1);
  const [hearts, setHeartsState] = useState(HEARTS);
  const heartsRef = useRef(HEARTS);
  const [blooms, setBloomsState] = useState(0);
  const bloomsRef = useRef(0);
  const [longest, setLongest] = useState(0);
  const [played, setPlayed] = useState(0); // notes the tree has played so far
  const [input, setInputState] = useState(0); // notes the child has rung right
  const inputRef = useRef(0);
  const setInput = (n: number) => {
    inputRef.current = n;
    setInputState(n);
  };
  const [badAt, setBadAt] = useState<number | null>(null);
  const [lit, setLit] = useState<string | null>(null);
  const [humming, setHumming] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const [popLast, setPopLast] = useState(false);
  const [reaction, setReaction] = useState<{ state: PuppetState; key: number } | undefined>();
  const keyRef = useRef(0);
  const react = (state: PuppetState) => setReaction({ state, key: ++keyRef.current });
  const [noAudio, setNoAudio] = useState(false);

  const timers = useRef<number[]>([]);
  const later = (ms: number, f: () => void) => {
    timers.current.push(window.setTimeout(f, ms));
  };
  const clearTimers = () => {
    for (const t of timers.current) window.clearTimeout(t);
    timers.current = [];
  };
  const tapTimer = useRef<number | null>(null);

  // --- layout ---------------------------------------------------------------------
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const update = () => setSize({ w: el.clientWidth || 1, h: el.clientHeight || 1 });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const { w, h } = size;
  const framing = framingFor(w, h, compact);
  const { s, seatX, toX, toY } = sceneMap(w, h, framing);
  const charW = Math.max(70, Math.min(compact ? 96 : 170, 170 * s));

  // --- the tree plays --------------------------------------------------------------
  // Plays `m` bell by bell (each glows unless Ear only hides it), then `then`.
  const play = useCallback(
    (m: string[], showing: Showing, then: () => void) => {
      clearTimers();
      if (!getAudioContext()) {
        setNoAudio(true);
        return;
      }
      const gap = NOTE_GAP[level] * 1000;
      const lead = LEAD_SECONDS * 1000;
      setPlayed(0);
      setLit(null);
      setHumming(showing === "listen" && ear);
      m.forEach((id, i) => {
        later(lead + i * gap, () => {
          playPianoMidi(midiOf(id), 0, NOTE_SECONDS);
          setLit(glowingBell(showing, ear, id));
          setPlayed(i + 1);
        });
        later(lead + i * gap + gap * 0.7, () => setLit(null));
      });
      later(lead + m.length * gap, () => {
        setHumming(false);
        then();
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [level, ear]
  );

  // The tree plays the current melody, then it's the child's turn.
  const listen = useCallback(() => {
    setStep("listen");
    setInput(0);
    setBadAt(null);
    play(melodyRef.current, "listen", () => {
      if (phaseRef.current === "playing") setStep("turn");
    });
  }, [play]);

  const finish = () => {
    clearTimers();
    setLit(null);
    setHumming(false);
    setPhase("over");
    react("happy");
  };

  // After a melody rung right: the same melody one note longer.
  const afterRight = () => {
    if (melodyNoRef.current >= MELODIES_PER_ROUND) return finish();
    setMelodyNo(melodyNoRef.current + 1);
    triesRef.current = 1;
    setTries(1);
    setMelody(extendMelody(bells, melodyRef.current));
    setPopLast(false);
    listen();
  };

  // After a miss: a fresh melody of the same length.
  const afterMiss = () => {
    if (heartsRef.current <= 0 || melodyNoRef.current >= MELODIES_PER_ROUND) return finish();
    setMelodyNo(melodyNoRef.current + 1);
    triesRef.current = 1;
    setTries(1);
    setMelody(makeMelody(bells, nextLength(melodyRef.current.length, false)));
    listen();
  };

  // --- the child rings ------------------------------------------------------------------
  const ring = (id: string) => {
    if (phaseRef.current !== "playing" || exitRef.current?.askingRef.current) return;
    unlockNoteAudio();
    // Between melodies a bell can still be rung for fun (no answer).
    playPianoMidi(midiOf(id), 0, NOTE_SECONDS);
    setLit(id);
    if (tapTimer.current) window.clearTimeout(tapTimer.current);
    tapTimer.current = window.setTimeout(() => setLit((x) => (x === id ? null : x)), TAP_GLOW_MS);
    if (stepRef.current !== "turn") return;

    const m = melodyRef.current;
    const at = inputRef.current;
    if (m[at] === id) {
      setInput(at + 1);
      if (at + 1 < m.length) return;
      // The whole melody, right.
      setStep("right");
      const b = Math.min(BLOOM_COUNT, bloomsRef.current + 1);
      bloomsRef.current = bloomsRef.current + 1;
      setBloomsState(b);
      setPopLast(true);
      setLongest((x) => Math.max(x, m.length));
      later(250, () => playFeedback("correct"));
      react("happy");
      later(RIGHT_PAUSE_MS, () => phaseRef.current === "playing" && afterRight());
      return;
    }

    // Wrong.
    setBadAt(at);
    later(200, () => playFeedback("wrong"));
    setShakeKey((k) => k + 1);
    react("shrug");
    if (triesRef.current < TRIES_PER_MELODY) {
      triesRef.current++;
      setTries(triesRef.current);
      setStep("wrong");
      later(WRONG_PAUSE_MS, () => phaseRef.current === "playing" && listen());
      return;
    }
    // A miss: a heart, then the tree shows how it went.
    heartsRef.current--;
    setHeartsState(heartsRef.current);
    setStep("miss");
    later(MISS_PAUSE_MS, () => {
      if (phaseRef.current !== "playing") return;
      play(m, "answer", () => {
        if (phaseRef.current === "playing") later(500, afterMiss);
      });
    });
  };

  const hearAgain = () => {
    if (phaseRef.current !== "playing" || stepRef.current !== "turn") return;
    unlockNoteAudio();
    listen();
  };

  // --- start / pause / resume -----------------------------------------------------------
  const startRound = useCallback(() => {
    unlockNoteAudio();
    clearTimers();
    setMelody(makeMelody(bells, startLength(level, ear)));
    setMelodyNo(1);
    triesRef.current = 1;
    setTries(1);
    heartsRef.current = HEARTS;
    setHeartsState(HEARTS);
    bloomsRef.current = 0;
    setBloomsState(0);
    setPopLast(false);
    setLongest(0);
    setPhase("playing");
    listen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, ear, listen]);

  const pause = useCallback(() => {
    if (phaseRef.current !== "playing") return;
    clearTimers();
    setLit(null);
    setHumming(false);
    setPhase("paused");
  }, []);

  // Resuming: after a right answer or a miss, on to the next melody;
  // otherwise the tree plays the melody again.
  const resume = useCallback(() => {
    if (phaseRef.current !== "paused") return;
    unlockNoteAudio();
    setPhase("playing");
    if (stepRef.current === "right") afterRight();
    else if (stepRef.current === "miss") afterMiss();
    else listen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listen]);

  const exit = useGameExit({
    pause: () => pause(),
    resume: () => resume(),
    inRun: () => phaseRef.current === "playing" || phaseRef.current === "paused",
  });
  const exitRef = useRef(exit);
  exitRef.current = exit;

  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("debug")) {
      (window as unknown as { __bellTree?: unknown }).__bellTree = {
        melody: () => melodyRef.current,
        step: () => stepRef.current,
        phase: () => phaseRef.current,
        melodyNo: () => melodyNoRef.current,
        hearts: () => heartsRef.current,
        blooms: () => bloomsRef.current,
        ring: (id: string) => ring(id),
      };
    }
    if (autoStart) startRound();
    return () => {
      clearTimers();
      if (tapTimer.current) window.clearTimeout(tapTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Phones: landscape only (pause while held upright). Hidden tab: pause.
  const rotatePaused = useRef(false);
  useEffect(() => {
    if (phonePortrait) {
      if (phaseRef.current === "playing") {
        pause();
        rotatePaused.current = true;
      }
    } else if (rotatePaused.current) {
      rotatePaused.current = false;
      resume();
    }
  }, [phonePortrait, pause, resume]);
  useEffect(() => {
    const onVis = () => {
      if (document.hidden) pause();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [pause]);

  // Keyboard: 1–8 ring the bells (left to right), Space hears again,
  // P / Esc pause and resume.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (exit.askingRef.current) return;
      if (e.key === "p" || e.key === "P" || e.key === "Escape") {
        if (phaseRef.current === "playing") pause();
        else if (phaseRef.current === "paused") resume();
        return;
      }
      if (e.key === " ") {
        e.preventDefault();
        hearAgain();
        return;
      }
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= bells.length) ring(bells[n - 1].id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pause, resume, exit.askingRef]);

  // --- drawing ---------------------------------------------------------------------------
  const over = phase === "over";
  const stars = starsFor(blooms);
  const dotsDone = step === "listen" ? played : step === "turn" || step === "right" ? input : badAt !== null ? badAt + 1 : input;
  const cardText =
    step === "listen"
      ? ear
        ? "Listen carefully… 🎧"
        : "Listen to the tree…"
      : step === "turn"
        ? "Your turn! Ring the bells"
        : step === "right"
          ? `Yes! ${blooms % 3 === 0 ? "A fruit grows 🍎" : "A flower blooms 🌸"}`
          : step === "wrong"
            ? "Not quite — listen once more"
            : "That one was tricky! Here's how it goes";
  const cardColor = step === "right" ? "#2E9E5B" : step === "wrong" || step === "miss" ? colors.coralText : colors.blueText;

  return (
    <div
      ref={rootRef}
      style={{ position: "fixed", inset: 0, overflow: "hidden", userSelect: "none", WebkitUserSelect: "none", touchAction: "manipulation", fontFamily: "inherit", background: "#AEDCF7" }}
    >
      <style>{TREE_CSS}</style>
      <div style={{ position: "absolute", inset: 0 }}>
        <Tree
          bells={bells}
          lit={lit}
          labels={labels}
          blooms={blooms}
          popLast={popLast}
          shakeKey={shakeKey}
          notesFloating={humming}
          framing={framing}
          onTap={phase === "playing" ? ring : undefined}
        />
      </div>

      {/* the character under the tree */}
      <div
        style={{
          position: "absolute",
          left: toX(seatX),
          top: toY(GROUND_Y),
          width: charW,
          transform: "translate(-50%, -100%)",
          zIndex: 1,
          pointerEvents: "none",
        }}
      >
        <SvgPuppet choice={character} state="idle" reaction={reaction} style={{ width: "100%", height: "auto", display: "block" }} />
        {phase === "playing" && (step === "wrong" || step === "miss") && <Bubble key={`b${shakeKey}`} text="Hmm… let's listen again!" compact={compact} />}
        {phase === "playing" && step === "right" && <Bubble key={`r${blooms}`} text="Yes! 🌸" compact={compact} good />}
      </div>

      {/* top bar */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          padding: "max(10px, env(safe-area-inset-top)) 12px 0",
          zIndex: 3,
          pointerEvents: "none",
        }}
      >
        <div style={{ display: "flex", flexDirection: compact ? "row" : "column", gap: 6, alignItems: "flex-start" }}>
          <div style={{ ...pill, flexDirection: "column", alignItems: "flex-start", gap: 0 }} aria-label={`Melody ${melodyNo} of ${MELODIES_PER_ROUND}`}>
            <span style={{ fontSize: compact ? "0.95rem" : "1.05rem" }}>
              🔔 {melodyNo} / {MELODIES_PER_ROUND}
            </span>
            {!compact && (
              <span style={{ fontSize: "0.72rem", fontWeight: 800, opacity: 0.6 }}>
                Bell Tree · {LEVELS[level].label}
                {ear ? " · Ear only" : ""}
              </span>
            )}
          </div>
          <div style={{ ...pill, fontSize: compact ? "0.95rem" : "1.05rem", letterSpacing: 2 }} aria-label={`${hearts} hearts left`}>
            {Array.from({ length: HEARTS }, (_, i) => (
              <span key={i} style={{ opacity: i < hearts ? 1 : 0.25 }}>
                ❤️
              </span>
            ))}
          </div>
        </div>
        <div style={{ display: "flex", gap: "0.5rem", pointerEvents: "auto" }}>
          <LevelChip
            options={levelOptions(LEVELS)}
            value={level}
            onChange={onLevel}
            inRound={() => phaseRef.current === "playing" || phaseRef.current === "paused"}
            pause={pause}
            resume={resume}
            compact={compact}
          />
          {phase === "playing" && <PauseButton onClick={pause} compact={compact} />}
          <ExitButton onClick={exit.ask} compact={compact} />
        </div>
      </div>

      {/* the card */}
      {phase === "playing" && melody.length > 0 && (
        <div
          style={{
            position: "absolute",
            top: compact ? "max(8px, env(safe-area-inset-top))" : "max(14px, env(safe-area-inset-top))",
            left: "50%",
            transform: "translateX(-50%)",
            width: "max-content",
            maxWidth: compact ? "calc(100vw - 400px)" : w < 820 ? "calc(100vw - 24px)" : "calc(100vw - 450px)", // clear of the level chip and buttons
            marginTop: !compact && w < 820 ? 104 : 0,
            background: colors.white,
            color: colors.textPrimary,
            borderRadius: compact ? 18 : 22,
            padding: compact ? "6px 12px" : "10px 18px",
            boxShadow: "0 4px 0 rgba(0,0,0,0.25)",
            display: "flex",
            alignItems: "center",
            gap: compact ? 10 : 14,
            zIndex: 2,
            boxSizing: "border-box",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 5, alignItems: "flex-start", minWidth: 0 }}>
            <div style={{ fontWeight: 900, fontSize: compact ? "1rem" : "1.3rem", color: cardColor }}>{cardText}</div>
            <Dots length={melody.length} done={dotsDone} listening={step === "listen" || step === "miss"} bad={step === "wrong" || step === "miss" ? badAt : null} compact={compact} />
          </div>
          {step === "turn" && (
            <button type="button" onClick={hearAgain} style={hearButton(compact)}>
              🔊 Hear again
            </button>
          )}
        </div>
      )}
      {phase === "playing" && step === "wrong" && !compact && (
        <div style={{ position: "absolute", top: w < 820 ? 196 : 92, left: "50%", transform: "translateX(-50%)", ...pill, fontSize: "0.9rem", zIndex: 2 }}>
          Try {tries} of {TRIES_PER_MELODY}
        </div>
      )}

      {/* ready / paused */}
      {(phase === "ready" || phase === "paused") && !exit.asking && (
        <div style={overlay}>
          <div style={panel(compact)}>
            {phase === "ready" ? (
              <>
                <h1 style={{ margin: 0, fontSize: "1.7rem", fontWeight: 900 }}>Bell Tree</h1>
                <p style={{ margin: 0, fontWeight: 700, opacity: 0.7 }}>
                  {LEVELS[level].label}
                  {ear ? " · Ear only" : ""}
                </p>
                <button type="button" onClick={startRound} style={primaryButton}>
                  Start
                </button>
                <button type="button" onClick={onChangeSettings} style={secondaryButton}>
                  {exitLabel}
                </button>
              </>
            ) : (
              <>
                <h2 style={{ margin: 0, fontSize: "1.6rem", fontWeight: 900 }}>Paused</h2>
                <button type="button" onClick={resume} style={primaryButton}>
                  Resume
                </button>
                <button type="button" onClick={onChangeSettings} style={secondaryButton}>
                  Quit
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* the end: a strip on the meadow, so the blooming tree stays in view */}
      {over && !exit.asking && (
        <div style={{ position: "absolute", left: 0, right: 0, bottom: compact ? "max(6px, env(safe-area-inset-bottom))" : "max(16px, env(safe-area-inset-bottom))", display: "flex", justifyContent: "center", padding: "0 12px", zIndex: 10 }}>
          <div style={endStrip(compact, w < 560)}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 2, flex: 1, minWidth: 0 }}>
              <h2 style={{ margin: 0, fontSize: compact ? "1.05rem" : "1.45rem", fontWeight: 900, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                {blooms >= 4 ? "The Bell Tree is blooming!" : "The Bell Tree says thank you!"}
                <span style={{ fontSize: compact ? "1.2rem" : "1.6rem", letterSpacing: "0.05em" }} aria-label={`${stars} of 3 stars`}>
                  {[1, 2, 3].map((n) => (
                    <span key={n} style={n > stars ? { filter: "grayscale(1)", opacity: 0.3 } : undefined}>
                      ⭐
                    </span>
                  ))}
                </span>
              </h2>
              <div style={{ fontWeight: 800, fontSize: compact ? "0.85rem" : "1rem", opacity: 0.75 }}>
                {blooms} {blooms === 1 ? "bloom" : "blooms"} · {blooms} of {melodyNo} melodies · longest: {longest || "—"} {longest === 1 ? "note" : "notes"}
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
              <button type="button" onClick={startRound} style={{ ...primaryButton, padding: compact ? "0.5rem 0.9rem" : "0.8rem 1.2rem", fontSize: compact ? "0.95rem" : "1.1rem" }}>
                Play again
              </button>
              <button type="button" onClick={onChangeSettings} style={{ ...secondaryButton, padding: compact ? "0.45rem 0.8rem" : "0.7rem 1rem", fontSize: compact ? "0.9rem" : "1rem" }}>
                {exitLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {noAudio && (
        <div style={overlay}>
          <div style={panel(compact)}>
            <p style={{ margin: 0, fontWeight: 700 }}>This browser can&apos;t play sound, so the Bell Tree can&apos;t ring here.</p>
            <button type="button" onClick={onChangeSettings} style={secondaryButton}>
              Back
            </button>
          </div>
        </div>
      )}

      {exit.asking && <LeaveConfirm onStay={exit.stay} onLeave={exit.leave} />}
      {phonePortrait && <RotateDeviceOverlay />}
    </div>
  );
}

// One dot per note: yellow as the tree plays them, green as the child
// rings them right, red where a wrong bell was rung.
function Dots({ length, done, listening, bad, compact }: { length: number; done: number; listening: boolean; bad: number | null; compact: boolean }) {
  const size = compact ? 14 : 18;
  return (
    <div style={{ display: "flex", gap: compact ? 5 : 7, alignItems: "center", flexWrap: "wrap" }} aria-label={`${Math.min(done, length)} of ${length} notes`}>
      {Array.from({ length }, (_, i) => {
        const isBad = bad === i;
        const filled = i < done && !isBad;
        return (
          <span
            key={i}
            style={{
              width: size,
              height: size,
              borderRadius: 999,
              border: `3px solid ${isBad ? colors.coralText : "#2B2745"}`,
              background: isBad ? colors.coralText : filled ? (listening ? "#FFD447" : "#6CC46B") : "#FFFFFF",
              boxSizing: "border-box",
            }}
          />
        );
      })}
      <span style={{ fontWeight: 800, fontSize: compact ? 12 : 14, opacity: 0.6, marginLeft: 2 }}>{length} notes</span>
    </div>
  );
}

function Bubble({ text, compact, good }: { text: string; compact: boolean; good?: boolean }) {
  return (
    <div
      style={{
        position: "absolute",
        left: "88%",
        bottom: "6%",
        background: colors.white,
        color: good ? "#2E9E5B" : colors.coralText,
        borderRadius: 16,
        padding: compact ? "3px 10px" : "6px 12px",
        fontWeight: 900,
        fontSize: compact ? "0.85rem" : "1rem",
        whiteSpace: "nowrap",
        boxShadow: "0 3px 0 rgba(0,0,0,0.2)",
      }}
    >
      {text}
    </div>
  );
}

const pill: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "0.4rem",
  background: "rgba(255,255,255,0.92)",
  color: colors.textPrimary,
  borderRadius: "16px",
  padding: "0.35rem 0.75rem",
  fontWeight: 800,
  boxShadow: "0 3px 0 rgba(0,0,0,0.2)",
};

const hearButton = (compact: boolean): React.CSSProperties => ({
  fontWeight: 900,
  fontSize: compact ? "0.9rem" : "1rem",
  padding: compact ? "0.35rem 0.75rem" : "0.5rem 0.95rem",
  minHeight: 44,
  borderRadius: 999,
  border: `2px solid ${colors.blueText}`,
  background: colors.blueBackground,
  color: colors.blueText,
  whiteSpace: "nowrap",
  cursor: "pointer",
  fontFamily: "inherit",
});

const overlay: React.CSSProperties = {
  position: "absolute",
  inset: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  background: "rgba(43,39,69,0.35)",
  padding: "16px",
  zIndex: 10,
};

const panel = (compact: boolean): React.CSSProperties => ({
  background: colors.background,
  color: colors.textPrimary,
  borderRadius: "20px",
  padding: compact ? "0.6rem 1.1rem" : "1.4rem 1.5rem",
  width: "min(400px, 100%)",
  maxHeight: "100%",
  overflowY: "auto",
  boxSizing: "border-box",
  display: "flex",
  flexDirection: "column",
  gap: compact ? "0.35rem" : "0.75rem",
  textAlign: "center",
  boxShadow: "0 6px 0 rgba(0,0,0,0.2)",
});

const endStrip = (compact: boolean, narrow: boolean): React.CSSProperties => ({
  background: colors.background,
  color: colors.textPrimary,
  borderRadius: "20px",
  padding: compact ? "0.5rem 0.9rem" : "0.9rem 1.2rem",
  width: "min(720px, 100%)",
  boxSizing: "border-box",
  display: "flex",
  flexDirection: narrow ? "column" : "row",
  alignItems: narrow ? "stretch" : "center",
  gap: compact ? "0.6rem" : "1rem",
  textAlign: "left",
  boxShadow: "0 6px 0 rgba(0,0,0,0.2)",
});

const primaryButton: React.CSSProperties = {
  fontSize: "1.1rem",
  fontWeight: 900,
  padding: "0.8rem",
  minHeight: 48,
  borderRadius: "14px",
  border: "none",
  background: colors.greenButton,
  boxShadow: `0 4px 0 ${colors.greenButtonShadow}`,
  color: colors.white,
  cursor: "pointer",
};

const secondaryButton: React.CSSProperties = {
  fontSize: "1rem",
  fontWeight: 800,
  padding: "0.7rem",
  minHeight: 48,
  borderRadius: "14px",
  border: "2px solid #E3DCCD",
  background: colors.white,
  color: colors.textPrimary,
  cursor: "pointer",
};
