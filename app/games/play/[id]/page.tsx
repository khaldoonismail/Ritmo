"use client";

import { useEffect, useRef, useState } from "react";
import { RUNNER_PAGE, isRunnerGenerator } from "@/lib/runnerGames";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { colors, radius, solidShadow } from "@/lib/theme";
import TeamBattleHost from "./TeamBattleHost";
import { ExitButton, LeaveConfirm, PauseButton, TEACHER_HOME, useGameExit } from "@/components/GameExit";
import NoteStaff from "@/components/NoteStaff";
import SymbolArt from "@/components/SymbolArt";
import NoteReadingSettings from "@/components/NoteReadingSettings";
import {
  DEFAULT_NOTE_READING_CONFIG,
  NOTE_READING_GENERATOR,
  configLabel,
  generateFromConfig,
  isNoteSpec,
  type NoteReadingConfig,
} from "@/lib/noteReading";
import { playNote, unlockNoteAudio } from "@/lib/playNote";
import { clampTimeLimit } from "@/lib/teamBattleTiming";
import { usePianoSamples } from "@/lib/usePianoSamples";
import { MAX_COUNT, generateCustomQuestions } from "@/lib/customGames";

type PlayMode = "individual" | "team_battle";

type MediaType = "text" | "image" | "video" | "audio" | "note" | "symbol";

interface Question {
  id: string;
  mediaType: MediaType;
  prompt: string;
  mediaContent: string;
  imageContent?: string;
  options: string[];
  correctIndex: number;
  timeLimit: number;
  // Note Reading questions (lib/noteReading.ts).
  note?: unknown;
}

type MediaMode = "sound" | "photo" | "both";

interface Game {
  id: string;
  title: string;
  questions: Question[];
  // 'note_reading' = the shared Note Reading game: no saved questions,
  // fresh ones are generated from the teacher's settings on every play.
  generator?: string | null;
  // A teacher's own game (Create a Game, lib/customGames.ts): no saved
  // questions; fresh ones are made from its content on every play.
  template?: string | null;
  content?: unknown;
}

interface Player {
  name: string;
  score: number;
}

// Kept intentionally distinct from the Ritmo palette (colors.*) — these
// mimic Kahoot's answer-tile colors for game recognizability. Shadow
// variants are darker shades of each fill for the app-wide "3D" solid
// offset-shadow treatment.
const answerColors = ["#e21b3c", "#1368ce", "#d89e00", "#2ca30f"];
const answerShadowColors = ["#a8112c", "#0d4a8f", "#a67800", "#1f7a0b"];
const answerShapes = ["▲", "◆", "●", "■"];
const stageBg = "#1b6b0a";
const cardShadowOnGreen = "#124e07";
const whiteElementShadow = "#c7cdbf";

// Faint scattered shapes (echoing the answer-tile triangle/diamond/circle/
// square) tiled across the plain green stage background, Kahoot-style.
const stagePatternSvg = `<svg width="320" height="320" viewBox="0 0 320 320" xmlns="http://www.w3.org/2000/svg">
  <polygon points="30,14 46,42 14,42" fill="rgba(255,255,255,0.06)"/>
  <rect x="205" y="24" width="24" height="24" fill="rgba(255,255,255,0.05)" transform="rotate(20 217 36)"/>
  <circle cx="270" cy="110" r="13" fill="rgba(255,255,255,0.06)"/>
  <polygon points="90,150 108,168 90,186 72,168" fill="rgba(255,255,255,0.05)"/>
  <polygon points="220,190 240,220 200,220" fill="rgba(255,255,255,0.045)"/>
  <circle cx="30" cy="230" r="9" fill="rgba(255,255,255,0.05)"/>
  <rect x="260" y="255" width="20" height="20" fill="rgba(255,255,255,0.045)" transform="rotate(-14 270 265)"/>
  <polygon points="130,60 146,82 114,82" fill="rgba(255,255,255,0.045)"/>
  <circle cx="150" cy="270" r="10" fill="rgba(255,255,255,0.05)"/>
</svg>`;
const stagePattern = `url("data:image/svg+xml,${encodeURIComponent(stagePatternSvg)}")`;

type Stage = "loading" | "notfound" | "lobby" | "question" | "final";

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function playSound(kind: "correct" | "wrong") {
  const audio = new Audio(`/sounds/${kind}.mp3`);
  audio.play().catch(() => {});
}

export default function PlayGamePage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;

  const [game, setGame] = useState<Game | null>(null);
  const [stage, setStage] = useState<Stage>("loading");
  const [playMode, setPlayMode] = useState<PlayMode>("individual");
  const [pin] = useState(() => Math.floor(100000 + Math.random() * 900000));
  const [gameUrl, setGameUrl] = useState("");
  const [activeQuestions, setActiveQuestions] = useState<Question[]>([]);
  const [labels, setLabels] = useState<string[]>([]);
  const [selectedLabels, setSelectedLabels] = useState<Set<string>>(new Set());
  const [questionCount, setQuestionCount] = useState(1);
  usePianoSamples(!!game?.questions.some((q) => isNoteSpec(q.note)) || game?.template === "note_reading");
  const [mediaMode, setMediaMode] = useState<MediaMode>("sound");
  const [noteConfig, setNoteConfig] = useState<NoteReadingConfig>(DEFAULT_NOTE_READING_CONFIG);
  const [timerEnabled, setTimerEnabled] = useState(true);
  const [timeLimitSeconds, setTimeLimitSeconds] = useState(20);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [locked, setLocked] = useState(false);
  const [paused, setPaused] = useState(false);
  // Exit (✕ next to Pause while answering): pauses and asks first; "Keep
  // playing" restores the pause state from before.
  const pausedBeforeExitRef = useRef(false);
  const exit = useGameExit({
    to: TEACHER_HOME,
    pause: () => {
      pausedBeforeExitRef.current = paused;
      setPaused(true);
    },
    resume: () => setPaused(pausedBeforeExitRef.current),
  });
  const [players, setPlayers] = useState<Player[]>([
    { name: "You", score: 0 },
    { name: "RhythmRex", score: 0 },
    { name: "MelodyMax", score: 0 },
    { name: "BeatBella", score: 0 },
  ]);

  const timeLeftRef = useRef(0);
  timeLeftRef.current = timeLeft;
  const roundEndedRef = useRef(false);

  useEffect(() => {
    setGameUrl(window.location.href);
  }, []);

  useEffect(() => {
    const supabase = createBrowserSupabaseClient();

    async function load() {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        router.push("/accounts/login");
        return;
      }

      const { data } = await supabase
        .from("games")
        .select("id, title, questions, generator, template, content")
        .eq("id", id)
        .maybeSingle();

      // Runner games (Note Runner, Up or Down, Piano Hop, Happy or Sad,
      // Rhythm Jump, Music Train) are played on their own pages (no Team
      // Battle, no saved questions).
      if (data && isRunnerGenerator(data.generator)) {
        router.replace(RUNNER_PAGE[data.generator]);
        return;
      }

      setGame(data);
      if (data?.template) {
        // A teacher's own game: one round's worth of questions now, so the
        // setup below (count, time) has something to show; Start makes
        // fresh ones.
        const sample = generateCustomQuestions(data.template, data.content) as Question[];
        setQuestionCount(sample.length);
        setTimeLimitSeconds(sample[0]?.timeLimit || 20);
      } else if (data) {
        const questions = (data as Game).questions;
        const uniqueLabels: string[] = Array.from(
          new Set(questions.map((q) => q.options[q.correctIndex]).filter(Boolean))
        ).sort((a, b) => a.localeCompare(b));
        setLabels(uniqueLabels);
        setSelectedLabels(new Set(uniqueLabels));
        setQuestionCount(questions.length);
        setTimeLimitSeconds(questions[0]?.timeLimit || 20);
      }
      setStage(data ? "lobby" : "notfound");
    }

    load();
  }, [id, router]);

  const isGenerated = game?.generator === NOTE_READING_GENERATOR;
  const isCustom = !!game?.template;
  const poolSize = !game
    ? 0
    : isCustom
      ? MAX_COUNT
      : isGenerated
      ? Math.max(noteConfig.count, 1)
      : game.questions.filter((q) => selectedLabels.has(q.options[q.correctIndex])).length;
  const hasImages = game ? game.questions.some((q) => q.imageContent) : false;

  useEffect(() => {
    setQuestionCount((prev) => Math.max(1, Math.min(prev, Math.max(poolSize, 1))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poolSize]);

  function toggleLabel(label: string) {
    setSelectedLabels((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  }

  useEffect(() => {
    if (stage !== "question" || !timerEnabled || paused) return;
    if (timeLeft <= 0) {
      finishQuestion(null);
      return;
    }
    const t = setTimeout(() => setTimeLeft((v) => v - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, timeLeft, timerEnabled, paused]);

  function startGame() {
    if (!game) return;
    const pool = game.questions.filter((q) => selectedLabels.has(q.options[q.correctIndex]));
    const count = Math.max(1, questionCount);
    const timeLimit = clampTimeLimit(timeLimitSeconds);
    // The shared Note Reading game gets fresh questions on every Start.
    const picked = isCustom
      ? (generateCustomQuestions(game.template, { ...(game.content as object), count }, { timeLimit }) as Question[])
      : isGenerated
      ? (generateFromConfig({ ...noteConfig, count: Math.max(1, noteConfig.count) }, timeLimit) as Question[])
      : shuffle(pool).slice(0, Math.min(count, pool.length));
    if (picked.length === 0) return;
    setQuestionCount(count);
    setTimeLimitSeconds(timeLimit);
    setActiveQuestions(picked);
    roundEndedRef.current = false;
    setCurrentIndex(0);
    setTimeLeft(timerEnabled ? timeLimit : 0);
    setSelected(null);
    setLocked(false);
    setPaused(false);
    setStage("question");
  }

  function handleAnswer(i: number) {
    if (locked || paused) return;
    setLocked(true);
    setSelected(i);
    const q = activeQuestions[currentIndex];
    playSound(i === q.correctIndex ? "correct" : "wrong");
    // Note Reading: play the note itself just after the right/wrong sound.
    const note = q.note;
    if (isNoteSpec(note)) {
      unlockNoteAudio();
      setTimeout(() => playNote(note), 350);
    }
    setTimeout(() => finishQuestion(i), isNoteSpec(note) ? 2000 : 1400);
  }

  function finishQuestion(chosen: number | null) {
    if (!game || roundEndedRef.current) return;
    roundEndedRef.current = true;
    const q = activeQuestions[currentIndex];
    const timeUsed = timeLeftRef.current;
    const correct = chosen !== null && chosen === q.correctIndex;
    const playerPoints = correct
      ? timerEnabled
        ? Math.round(500 + 500 * (timeUsed / timeLimitSeconds))
        : 1000
      : 0;

    setPlayers((prev) =>
      prev.map((p, idx) => {
        if (idx === 0) return { ...p, score: p.score + playerPoints };
        const botCorrect = Math.random() < 0.65;
        const gain = botCorrect ? 300 + Math.floor(Math.random() * 650) : 0;
        return { ...p, score: p.score + gain };
      })
    );

    const next = currentIndex + 1;
    if (next >= activeQuestions.length) {
      setLocked(false);
      setStage("final");
      return;
    }
    roundEndedRef.current = false;
    setCurrentIndex(next);
    setTimeLeft(timerEnabled ? timeLimitSeconds : 0);
    setSelected(null);
    setLocked(false);
    setPaused(false);
    setStage("question");
  }

  // Adds extra time to the current question. Just bumps the number, so it
  // works the same whether the countdown is running or paused — pausing
  // only stops timeLeft from ticking, it doesn't stop it from being added
  // to (mirrors TeamBattleHost.handleAddTime's reasoning).
  function handleAddTime(seconds: number) {
    setTimeLeft((v) => v + seconds);
  }

  // Discards the current question without scoring it for anyone (unlike
  // Team Battle, nothing needs reversing here — finishQuestion is the only
  // place points are ever awarded, and this skips straight past it, same
  // shape as its own "advance" branch below).
  function handleSkipQuestion() {
    if (!game || roundEndedRef.current || locked) return;
    if (!window.confirm("Skip this question? No answers or points for it will count.")) return;
    roundEndedRef.current = true;
    const next = currentIndex + 1;
    if (next >= activeQuestions.length) {
      setLocked(false);
      setStage("final");
      return;
    }
    roundEndedRef.current = false;
    setCurrentIndex(next);
    setTimeLeft(timerEnabled ? timeLimitSeconds : 0);
    setSelected(null);
    setLocked(false);
    setPaused(false);
    setStage("question");
  }

  if (stage === "loading") {
    return <main style={{ minHeight: "100vh" }} />;
  }

  if (stage === "notfound") {
    return (
      <main
        style={{
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "1rem",
          textAlign: "center",
          padding: "2rem",
          background: colors.background,
          color: colors.textPrimary,
        }}
      >
        <h1 style={{ fontSize: "2rem", fontWeight: 800, margin: 0 }}>
          Game not found
        </h1>
        <Link
          href="/games/teacher/my-games"
          style={{ color: "inherit", textDecoration: "underline", fontWeight: 700 }}
        >
          ← Back to My Games
        </Link>
      </main>
    );
  }

  const q = activeQuestions[currentIndex];
  const sortedPlayers = [...players].sort((a, b) => b.score - a.score);

  const isLobby = stage === "lobby";

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "1.25rem",
        textAlign: "center",
        padding: "2rem",
        backgroundColor: isLobby ? colors.background : stageBg,
        backgroundImage: isLobby ? "none" : stagePattern,
        backgroundSize: "320px 320px",
        color: isLobby ? colors.textPrimary : colors.white,
      }}
    >
      {/* The setup screen (and the Team Battle host, shown in it). */}
      {stage === "lobby" && (
        <Link
          href="/games/teacher/my-games"
          style={{
            position: "fixed",
            top: "1.25rem",
            left: "1.25rem",
            fontSize: "0.85rem",
            fontWeight: 700,
            padding: "0.4rem 0.8rem",
            borderRadius: radius.pill,
            background: isLobby ? colors.white : "rgba(255,255,255,0.15)",
            boxShadow: isLobby ? solidShadow(3, colors.gamesCardShadow) : "none",
            color: isLobby ? colors.textPrimary : colors.white,
            textDecoration: "none",
          }}
        >
          ✕ Exit
        </Link>
      )}

      {stage === "lobby" && (
        <>
          <div
            style={{
              display: "flex",
              gap: "0.4rem",
              background: colors.white,
              borderRadius: radius.pill,
              boxShadow: solidShadow(3, colors.gamesCardShadow),
              padding: "0.3rem",
            }}
          >
            {(
              [
                { value: "individual", label: "Individual" },
                { value: "team_battle", label: "Team Battle" },
              ] as { value: PlayMode; label: string }[]
            ).map((opt) => {
              const on = playMode === opt.value;
              return (
                <button
                  key={opt.value}
                  onClick={() => setPlayMode(opt.value)}
                  style={{
                    fontSize: "0.85rem",
                    fontWeight: 700,
                    padding: "0.45rem 1rem",
                    borderRadius: radius.pill,
                    border: "none",
                    background: on ? colors.greenButton : "transparent",
                    color: on ? colors.white : colors.textPrimary,
                    cursor: "pointer",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {playMode === "team_battle" ? (
            <TeamBattleHost game={game!} gameUrl={gameUrl} />
          ) : (
            <>
              <div
                style={{
                  width: "64px",
                  height: "64px",
                  borderRadius: "20px",
                  background: colors.orange,
                  boxShadow: solidShadow(6, colors.orangeShadow),
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <span style={{ fontSize: "2rem", color: colors.white, lineHeight: 1 }}>♪</span>
              </div>
          <h1 style={{ fontSize: "2rem", fontWeight: 800, margin: 0 }}>
            {game!.title}
          </h1>
          <p style={{ fontSize: "1rem", fontWeight: 700, opacity: 0.7, margin: 0 }}>
            Game PIN
          </p>
          <div
            style={{
              fontSize: "1.75rem",
              fontWeight: 800,
              letterSpacing: "0.1em",
              direction: "ltr",
              background: colors.blueBackground,
              boxShadow: solidShadow(5, colors.gamesCardShadow),
              color: colors.blueText,
              padding: "0.6rem 1.75rem",
              borderRadius: radius.card,
            }}
          >
            {pin}
          </div>

          {gameUrl && (
            <div
              style={{
                background: colors.white,
                boxShadow: solidShadow(5, colors.gamesCardShadow),
                borderRadius: radius.card,
                padding: "0.75rem",
              }}
            >
              <QRCodeSVG value={gameUrl} size={128} />
            </div>
          )}

          <p style={{ opacity: 0.7, fontWeight: 600, maxWidth: "420px", margin: 0 }}>
            Scan the QR code or open this page on another device — this is a
            single-device demo, so you'll play alongside 3 simulated players.
          </p>

          {isGenerated && (
            <div
              style={{
                width: "100%",
                maxWidth: "500px",
                background: colors.white,
                borderRadius: radius.card,
                boxShadow: solidShadow(4, colors.gamesCardShadow),
                padding: "1rem 1.25rem",
                textAlign: "left",
              }}
            >
              <div style={{ fontWeight: 800, marginBottom: "0.75rem" }}>
                Note Reading settings
                <span style={{ fontWeight: 700, opacity: 0.6, marginLeft: "0.5rem" }}>{configLabel(noteConfig)}</span>
              </div>
              <NoteReadingSettings value={noteConfig} onChange={setNoteConfig} />
            </div>
          )}

          {!isGenerated && labels.length > 1 && (
            <div
              style={{
                width: "100%",
                maxWidth: "500px",
                background: colors.white,
                borderRadius: radius.card,
                boxShadow: solidShadow(4, colors.gamesCardShadow),
                padding: "1rem 1.25rem",
                textAlign: "left",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "0.6rem",
                }}
              >
                <span style={{ fontWeight: 800 }}>Include in this round</span>
                <span style={{ display: "flex", gap: "0.6rem" }}>
                  <button
                    onClick={() => setSelectedLabels(new Set(labels))}
                    style={{
                      fontSize: "0.8rem",
                      fontWeight: 700,
                      background: "none",
                      border: "none",
                      color: colors.blueText,
                      cursor: "pointer",
                      padding: 0,
                    }}
                  >
                    All
                  </button>
                  <button
                    onClick={() => setSelectedLabels(new Set())}
                    style={{
                      fontSize: "0.8rem",
                      fontWeight: 700,
                      background: "none",
                      border: "none",
                      color: colors.coralText,
                      cursor: "pointer",
                      padding: 0,
                    }}
                  >
                    None
                  </button>
                </span>
              </div>
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "0.4rem",
                  marginBottom: "0.9rem",
                }}
              >
                {labels.map((label) => {
                  const on = selectedLabels.has(label);
                  return (
                    <button
                      key={label}
                      onClick={() => toggleLabel(label)}
                      style={{
                        fontSize: "0.8rem",
                        fontWeight: 700,
                        padding: "0.35rem 0.7rem",
                        borderRadius: radius.pill,
                        border: "none",
                        background: on ? colors.greenButton : colors.background,
                        color: on ? colors.white : colors.textPrimary,
                        opacity: on ? 1 : 0.6,
                        cursor: "pointer",
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
                <label htmlFor="questionCount" style={{ fontWeight: 800, fontSize: "0.9rem" }}>
                  Number of questions
                </label>
                <input
                  id="questionCount"
                  type="number"
                  min={1}
                  max={Math.max(poolSize, 1)}
                  value={questionCount}
                  // Clamped to the minimum only on blur (and on Start), so
                  // typing "12" isn't turned into "1" after the first key.
                  onChange={(e) =>
                    setQuestionCount(Math.min(Number(e.target.value) || 0, Math.max(poolSize, 1)))
                  }
                  onBlur={() => setQuestionCount(Math.max(1, questionCount))}
                  style={{
                    width: "4rem",
                    fontSize: "0.9rem",
                    fontWeight: 700,
                    padding: "0.3rem 0.5rem",
                    borderRadius: "6px",
                    border: `1px solid ${colors.gamesCardShadow}`,
                    direction: "ltr",
                  }}
                />
                <span style={{ fontSize: "0.8rem", opacity: 0.6 }}>of {poolSize} available</span>
              </div>
            </div>
          )}

          <div
            style={{
              width: "100%",
              maxWidth: "500px",
              background: colors.white,
              borderRadius: radius.card,
              boxShadow: solidShadow(4, colors.gamesCardShadow),
              padding: "1rem 1.25rem",
              textAlign: "left",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <span style={{ fontWeight: 800 }}>Time per question</span>
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.4rem",
                  fontSize: "0.85rem",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={!timerEnabled}
                  onChange={(e) => setTimerEnabled(!e.target.checked)}
                />
                No time limit
              </label>
            </div>

            {timerEnabled && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.6rem",
                  marginTop: "0.75rem",
                }}
              >
                <input
                  id="timeLimit"
                  type="number"
                  min={5}
                  max={120}
                  value={timeLimitSeconds}
                  onChange={(e) => setTimeLimitSeconds(Math.min(Number(e.target.value) || 0, 120))}
                  onBlur={() => setTimeLimitSeconds(clampTimeLimit(timeLimitSeconds))}
                  style={{
                    width: "4rem",
                    fontSize: "0.9rem",
                    fontWeight: 700,
                    padding: "0.3rem 0.5rem",
                    borderRadius: "6px",
                    border: `1px solid ${colors.gamesCardShadow}`,
                    direction: "ltr",
                  }}
                />
                <span style={{ fontSize: "0.85rem", opacity: 0.7 }}>seconds</span>
              </div>
            )}
          </div>

          {hasImages && (
            <div
              style={{
                width: "100%",
                maxWidth: "500px",
                background: colors.white,
                borderRadius: radius.card,
                boxShadow: solidShadow(4, colors.gamesCardShadow),
                padding: "1rem 1.25rem",
                textAlign: "left",
              }}
            >
              <div style={{ fontWeight: 800, marginBottom: "0.6rem" }}>
                Recognise the answer from
              </div>
              <div style={{ display: "flex", gap: "0.5rem" }}>
                {(
                  [
                    { value: "sound", label: "🔊 Sound" },
                    { value: "photo", label: "🖼️ Photo" },
                    { value: "both", label: "🔊🖼️ Both" },
                  ] as { value: MediaMode; label: string }[]
                ).map((opt) => {
                  const on = mediaMode === opt.value;
                  return (
                    <button
                      key={opt.value}
                      onClick={() => setMediaMode(opt.value)}
                      style={{
                        flex: 1,
                        fontSize: "0.85rem",
                        fontWeight: 700,
                        padding: "0.5rem 0.4rem",
                        borderRadius: radius.button,
                        border: "none",
                        background: on ? colors.greenButton : colors.background,
                        color: on ? colors.white : colors.textPrimary,
                        cursor: "pointer",
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <button
            onClick={startGame}
            disabled={poolSize === 0}
            style={{
              fontSize: "1.1rem",
              fontWeight: 800,
              padding: "0.85rem 2rem",
              borderRadius: radius.button,
              border: "none",
              background: colors.greenButton,
              boxShadow: solidShadow(5, colors.greenButtonShadow),
              color: colors.white,
              cursor: poolSize === 0 ? "default" : "pointer",
              opacity: poolSize === 0 ? 0.5 : 1,
            }}
          >
            Start Game
          </button>
            </>
          )}
        </>
      )}

      {stage === "question" && (
        <div style={{ width: "100%", maxWidth: "800px" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "1rem",
              flexWrap: "wrap",
              gap: "0.6rem",
            }}
          >
            <span style={{ fontWeight: 700, opacity: 0.85 }}>
              Question {currentIndex + 1} / {activeQuestions.length}
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", marginLeft: "auto" }}>
              <span
                style={{
                  fontSize: timerEnabled ? "1.5rem" : "1rem",
                  fontWeight: 800,
                  direction: "ltr",
                  background: colors.white,
                  boxShadow: solidShadow(3, whiteElementShadow),
                  color: stageBg,
                  padding: "0.25rem 1rem",
                  borderRadius: radius.pill,
                }}
              >
                {timerEnabled ? `${timeLeft}s` : "No limit"}
              </span>
              {timerEnabled && (
                <button
                  onClick={() => handleAddTime(15)}
                  style={{
                    fontSize: "0.85rem",
                    fontWeight: 700,
                    padding: "0.4rem 0.7rem",
                    borderRadius: radius.pill,
                    border: "none",
                    background: "rgba(255,255,255,0.15)",
                    color: colors.white,
                    cursor: "pointer",
                  }}
                >
                  +15s
                </button>
              )}
              <PauseButton onClick={() => setPaused((p) => !p)} paused={paused} dark />
              {/* Danger-styled to match TeamBattleHost's Skip button (and
                  the "Delete" convention it's copied from) — the one
                  control here that discards the current question. */}
              <button
                onClick={handleSkipQuestion}
                disabled={locked}
                style={{
                  fontSize: "0.85rem",
                  fontWeight: 700,
                  padding: "0.4rem 0.9rem",
                  borderRadius: radius.pill,
                  border: "none",
                  background: colors.coralText,
                  color: colors.white,
                  cursor: locked ? "default" : "pointer",
                  opacity: locked ? 0.6 : 1,
                }}
              >
                ⏭ Skip
              </button>
              <ExitButton onClick={exit.ask} dark />
            </div>
          </div>

          <div style={{ position: "relative" }}>
          {paused && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                zIndex: 1,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: "0.5rem",
                background: "rgba(0,0,0,0.55)",
                borderRadius: radius.card,
                color: colors.white,
              }}
            >
              <span style={{ fontSize: "2rem" }}>⏸</span>
              <span style={{ fontSize: "1.3rem", fontWeight: 800 }}>Game Paused</span>
            </div>
          )}
          <div
            style={{
              background: colors.white,
              color: colors.textPrimary,
              borderRadius: radius.card,
              boxShadow: solidShadow(5, cardShadowOnGreen),
              padding: "1.5rem",
              marginBottom: "1.25rem",
            }}
          >
            <p style={{ fontSize: "1.3rem", fontWeight: 700, margin: "0 0 0.75rem" }}>
              {q.prompt || "Question"}
            </p>
            {(() => {
              const showImage = (mediaMode === "photo" || mediaMode === "both") && q.imageContent;
              const showAudio =
                (mediaMode === "sound" || mediaMode === "both") &&
                q.mediaType === "audio" &&
                q.mediaContent;

              if (showImage || showAudio) {
                return (
                  <>
                    {showImage && (
                      <img
                        src={q.imageContent}
                        alt="Instrument"
                        style={{
                          maxWidth: "100%",
                          maxHeight: "260px",
                          borderRadius: "8px",
                          marginBottom: showAudio ? "0.75rem" : 0,
                        }}
                      />
                    )}
                    {showAudio && (
                      <audio src={q.mediaContent} controls autoPlay style={{ width: "100%" }} />
                    )}
                  </>
                );
              }

              return (
                <>
                  {q.mediaType === "text" && q.mediaContent && (
                    <p style={{ fontSize: "1.1rem", lineHeight: 1.5 }}>{q.mediaContent}</p>
                  )}
                  {q.mediaType === "image" && q.mediaContent && (
                    <img
                      src={q.mediaContent}
                      alt="Question media"
                      style={{ maxWidth: "100%", maxHeight: "260px", borderRadius: "8px" }}
                    />
                  )}
                  {q.mediaType === "video" && q.mediaContent && (
                    <video
                      src={q.mediaContent}
                      controls
                      autoPlay
                      style={{ maxWidth: "100%", maxHeight: "260px", borderRadius: "8px" }}
                    />
                  )}
                  {q.mediaType === "audio" && q.mediaContent && (
                    <audio src={q.mediaContent} controls autoPlay style={{ width: "100%" }} />
                  )}
                  {q.mediaType === "note" && <NoteStaff note={q.note} maxWidth={440} />}
                  {q.mediaType === "symbol" && <SymbolArt id={q.mediaContent} maxWidth={440} height={170} />}
                </>
              );
            })()}
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "0.75rem",
            }}
          >
            {q.options.map((opt, i) => {
              const showFeedback = selected !== null;
              const isCorrectTile = i === q.correctIndex;
              const isWrongPick = showFeedback && selected === i && !isCorrectTile;
              const highlight = showFeedback && (isCorrectTile || isWrongPick);
              const dim = showFeedback && !isCorrectTile && !isWrongPick;
              return (
                <button
                  key={i}
                  onClick={() => handleAnswer(i)}
                  disabled={locked || paused}
                  style={{
                    fontSize: "1.05rem",
                    fontWeight: 800,
                    padding: "1.1rem",
                    borderRadius: radius.button,
                    border: highlight
                      ? `4px solid ${isCorrectTile ? "#1fbf4d" : "#ff3b3b"}`
                      : "none",
                    background: answerColors[i],
                    boxShadow: dim ? "none" : solidShadow(4, answerShadowColors[i]),
                    color: colors.white,
                    cursor: locked || paused ? "default" : "pointer",
                    opacity: dim ? 0.5 : 1,
                    display: "flex",
                    alignItems: "center",
                    gap: "0.6rem",
                    textAlign: "left",
                    transition: "opacity 150ms ease, border-color 150ms ease",
                  }}
                >
                  <span style={{ fontSize: "1.2rem" }}>{answerShapes[i]}</span>
                  <span style={{ flex: 1 }}>{opt || `Answer ${i + 1}`}</span>
                  {showFeedback && isCorrectTile && <span style={{ fontSize: "1.2rem" }}>✓</span>}
                  {isWrongPick && <span style={{ fontSize: "1.2rem" }}>✕</span>}
                </button>
              );
            })}
          </div>
          </div>
        </div>
      )}

      {exit.asking && <LeaveConfirm onStay={exit.stay} onLeave={exit.leave} />}

      {stage === "final" && (
        <div style={{ width: "100%", maxWidth: "500px" }}>
          <h2 style={{ fontSize: "2.25rem", fontWeight: 800, margin: "0 0 1rem" }}>
            Final Results
          </h2>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            {sortedPlayers.map((p, i) => {
              const isWinner = i === 0;
              return (
                <div
                  key={p.name}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.75rem",
                    background: isWinner ? "#d89e00" : "rgba(255,255,255,0.15)",
                    boxShadow: isWinner ? solidShadow(4, "#a67800") : "none",
                    borderRadius: radius.iconSquare,
                    padding: "0.75rem 1rem",
                    fontWeight: p.name === "You" ? 800 : 600,
                  }}
                >
                  <span style={{ width: "1.5rem", direction: "ltr" }}>{i + 1}</span>
                  <span style={{ flex: 1, textAlign: "left" }}>{p.name}</span>
                  <span style={{ direction: "ltr" }}>{p.score}</span>
                </div>
              );
            })}
          </div>
          <Link
            href="/games/teacher/my-games"
            style={{
              display: "inline-block",
              marginTop: "1.5rem",
              fontSize: "0.9rem",
              fontWeight: 700,
              color: colors.white,
              textDecoration: "underline",
            }}
          >
            ← Back to My Games
          </Link>
        </div>
      )}
    </main>
  );
}
