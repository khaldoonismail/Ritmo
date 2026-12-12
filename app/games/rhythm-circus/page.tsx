"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { colors, radius, solidShadow } from "@/lib/theme";
import { useLevelGate } from "@/components/plans/useLevelGate";
import { unlockNoteAudio } from "@/lib/playNote";
import { RunnerCard, RunnerPickerScreen, useRunnerChoice } from "@/components/characters/RunnerChoice";
import { usePianoSamples } from "@/lib/usePianoSamples";
import { TentIcon } from "@/components/rhythmCircus/CircusArt";
import { LEVELS, LEVEL_KEYS, MODES, ROUND_CHOICES, modesFor, normalizeSettings, type CircusSettings, type Level, type Mode } from "@/lib/rhythmCircus/music";

// Rhythm Circus (March or Waltz), stage 1: feeling beats in 2, 3 and 4 in
// a circus big top. An unlisted practice page (no database). Music Island
// and the Game Library link here. 2D, light for old tablets.

const loadGame = () => import("@/components/rhythmCircus/RhythmCircusGame");
const RhythmCircusGame = dynamic(loadGame, {
  ssr: false,
  loading: () => (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", background: "#2B2150", color: "#fff" }}>
      <p style={{ fontWeight: 800 }}>Raising the big top…</p>
    </main>
  ),
});

const SETTINGS_KEY = "ritmo.rhythmCircus.settings";

export default function RhythmCircusPage() {
  usePianoSamples();
  const [settings, setSettings] = useState<CircusSettings>(() => normalizeSettings({}));
  const [loaded, setLoaded] = useState(false);
  const [playing, setPlaying] = useState<number | null>(null);
  const { runner, chosen, picking, setPicking, save } = useRunnerChoice();
  const set = (patch: Partial<CircusSettings>) => setSettings((s) => normalizeSettings({ ...s, ...patch }));
  const gate = useLevelGate(settings.level, (l) => set({ level: l }));

  useEffect(() => {
    loadGame().catch(() => {});
    try {
      const saved = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) ?? "null");
      if (saved && typeof saved === "object") setSettings(normalizeSettings(saved));
    } catch {
      // nothing saved
    }
    // ?level=&mode= open a set-up directly (links, screenshots).
    const q = new URLSearchParams(window.location.search);
    if (q.get("level") || q.get("mode")) {
      setSettings((s) =>
        normalizeSettings({
          ...s,
          level: q.get("level") ?? s.level,
          mode: q.get("mode") ?? s.mode,
          timed: q.get("timed") ? q.get("timed") === "1" : s.timed,
        })
      );
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // private mode
    }
  }, [loaded, settings]);

  const start = () => {
    unlockNoteAudio();
    if (!chosen) {
      setPicking("start");
      return;
    }
    setPlaying(Date.now());
  };

  if (playing)
    return (
      <RhythmCircusGame
        key={playing}
        settings={settings}
        character={runner}
        onSettings={() => setPlaying(null)}
        onLevel={(level) => {
          set({ level });
          setPlaying(Date.now());
        }}
      />
    );

  if (picking) {
    return (
      <RunnerPickerScreen
        initial={runner}
        mode={picking}
        onDone={(c) => {
          unlockNoteAudio();
          save(c);
          setPicking(null);
          if (picking === "start") setPlaying(Date.now());
        }}
      />
    );
  }

  const answersMode = MODES[settings.mode].scoredBy === "answers";
  return (
    <main style={{ minHeight: "100dvh", background: colors.background, color: colors.textPrimary, padding: "1.25rem 16px 2.5rem", display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div style={{ width: "min(560px, 100%)", display: "flex", flexDirection: "column", gap: "1rem" }}>
        <Link href="/" style={{ color: "inherit", fontWeight: 800, textDecoration: "none", opacity: 0.7 }}>
          ✕ Exit
        </Link>
        <div style={{ textAlign: "center" }}>
          <div style={{ display: "flex", justifyContent: "center" }}>
            <TentIcon size={70} />
          </div>
          <h1 style={{ margin: "0.4rem 0 0.2rem", fontSize: "2rem", fontWeight: 900 }}>Rhythm Circus</h1>
          <p style={{ margin: 0, fontWeight: 600, opacity: 0.75, lineHeight: 1.45 }}>
            The band plays and the big drum flashes on every beat 1. Does the music march in 2 or waltz in 3? Get it right and the circus act
            dances in time!
          </p>
        </div>

        {gate.card}
        <section style={card} role="radiogroup" aria-label="Level">
          <div style={{ fontWeight: 900 }}>Level</div>
          {LEVEL_KEYS.map((key: Level) => (
            <button key={key} type="button" role="radio" aria-checked={key === settings.level} onClick={() => gate.choose(key, () => set({ level: key }))} style={option(key === settings.level)}>
              <div style={{ fontWeight: 900, fontSize: "1.05rem", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>{LEVELS[key].label}{gate.badge(key, true)}</div>
              <div style={{ fontWeight: 600, fontSize: "0.9rem", opacity: 0.75 }}>{LEVELS[key].detail}</div>
            </button>
          ))}
        </section>

        <section style={card} role="radiogroup" aria-label="Game">
          <div style={{ fontWeight: 900 }}>Game</div>
          {modesFor(settings.level).map((m: Mode) => (
            <button key={m} type="button" role="radio" aria-checked={m === settings.mode} onClick={() => set({ mode: m })} style={option(m === settings.mode)}>
              <div style={{ fontWeight: 900, fontSize: "1.05rem" }}>{MODES[m].label}</div>
              <div style={{ fontWeight: 600, fontSize: "0.9rem", opacity: 0.75 }}>{MODES[m].detail}</div>
            </button>
          ))}
          {settings.level !== "hard" && (
            <div style={{ fontWeight: 700, fontSize: "0.85rem", opacity: 0.6 }}>{settings.level === "easy" ? "Count It opens on Medium, Conductor on Hard." : "Conductor opens on Hard."}</div>
          )}
        </section>

        <section style={card}>
          <Choice
            label={settings.mode === "find-one" ? "Pieces" : "Rounds"}
            value={String(settings.rounds)}
            options={ROUND_CHOICES.map((n) => ({ key: String(n), label: String(n) }))}
            onChange={(v) => set({ rounds: Number(v) as CircusSettings["rounds"] })}
          />
          {answersMode && (
            <Choice
              label="Clock"
              value={settings.timed ? "timed" : "practice"}
              options={[
                { key: "practice", label: "Practice (no timer)" },
                { key: "timed", label: "Timed" },
              ]}
              onChange={(v) => set({ timed: v === "timed" })}
            />
          )}
          {answersMode && (
            <Choice
              label="Show the counting (1 2 / 1 2 3)"
              value={settings.counting ? "on" : "off"}
              options={[
                { key: "on", label: "On" },
                { key: "off", label: "Off" },
              ]}
              onChange={(v) => set({ counting: v === "on" })}
            />
          )}
        </section>

        <RunnerCard runner={runner} onChange={() => setPicking("change")} />

        <button
          type="button"
          onClick={start}
          style={{ fontSize: "1.25rem", fontWeight: 900, padding: "0.95rem", borderRadius: radius.button, border: "none", background: colors.greenButton, boxShadow: solidShadow(4, colors.greenButtonShadow), color: colors.white, cursor: "pointer" }}
        >
          Open the circus!
        </button>
        <p style={{ margin: 0, textAlign: "center", fontSize: "0.85rem", fontWeight: 700, opacity: 0.6 }}>
          Sound on 🔊 · Computer: keys 1–3 answer, Space taps the drum · <Link href="/credits" style={{ color: "inherit" }}>Music credits</Link>
        </p>
      </div>
    </main>
  );
}

function Choice({ label, value, options, onChange }: { label: string; value: string; options: { key: string; label: string }[]; onChange: (v: string) => void }) {
  return (
    <div role="radiogroup" aria-label={label} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ fontWeight: 900 }}>{label}</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
        {options.map((o) => {
          const on = o.key === value;
          return (
            <button
              key={o.key}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(o.key)}
              style={{
                fontSize: "1rem",
                fontWeight: 800,
                minHeight: 44,
                padding: "0.5rem 1rem",
                borderRadius: radius.pill,
                border: on ? "none" : `2px solid ${colors.neutralGray}`,
                background: on ? colors.blueText : colors.white,
                color: on ? colors.white : colors.textPrimary,
                cursor: "pointer",
              }}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const card: React.CSSProperties = {
  background: colors.white,
  borderRadius: radius.card,
  padding: "1rem",
  boxShadow: solidShadow(4, colors.rosterCardShadow),
  display: "flex",
  flexDirection: "column",
  gap: "0.6rem",
};

function option(on: boolean): React.CSSProperties {
  return {
    textAlign: "left",
    padding: "0.75rem 0.9rem",
    borderRadius: "14px",
    border: `2px solid ${on ? colors.blueText : colors.neutralGray}`,
    background: on ? colors.blueBackground : colors.white,
    color: colors.textPrimary,
    cursor: "pointer",
  };
}
