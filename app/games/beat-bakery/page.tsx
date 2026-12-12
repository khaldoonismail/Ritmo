"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { colors, radius, solidShadow } from "@/lib/theme";
import { useLevelGate } from "@/components/plans/useLevelGate";
import { unlockNoteAudio } from "@/lib/playNote";
import { RunnerCard, RunnerPickerScreen, useRunnerChoice } from "@/components/characters/RunnerChoice";
import { usePianoSamples } from "@/lib/usePianoSamples";
import { CakeIcon } from "@/components/beatBakery/BakeryArt";
import {
  LEVELS,
  LEVEL_KEYS,
  MODES,
  ROUND_CHOICES,
  TEMPO_LABEL,
  modesFor,
  normalizeSettings,
  type BakerySettings,
  type Level,
  type Mode,
} from "@/lib/beatBakery/music";

// Beat Bakery (Beat Builder), stage 1: note values and counting beats in a
// bakery. Bars are baking trays, notes are cakes and rests are empty
// plates, each as wide as its length. An unlisted practice page (no
// database). Music Island and the Game Library link here. 2D, light for
// old tablets.

const loadGame = () => import("@/components/beatBakery/BeatBakeryGame");
const BeatBakeryGame = dynamic(loadGame, {
  ssr: false,
  loading: () => (
    <main
      style={{
        minHeight: "100dvh",
        display: "grid",
        placeItems: "center",
        background: "#FCE9D2",
      }}
    >
      <p style={{ fontWeight: 800 }}>Warming up the oven…</p>
    </main>
  ),
});

const SETTINGS_KEY = "ritmo.beatBakery.settings";

export default function BeatBakeryPage() {
  usePianoSamples();
  const [settings, setSettings] = useState<BakerySettings>(() => normalizeSettings({}));
  const [loaded, setLoaded] = useState(false);
  const [playing, setPlaying] = useState<number | null>(null);
  const { runner, chosen, picking, setPicking, save } = useRunnerChoice();
  const set = (patch: Partial<BakerySettings>) => setSettings((s) => normalizeSettings({ ...s, ...patch }));
  const gate = useLevelGate(settings.level, (l) => set({ level: l }));

  useEffect(() => {
    loadGame().catch(() => {});
    try {
      const saved = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) ?? "null");
      if (saved && typeof saved === "object") setSettings(normalizeSettings(saved));
    } catch {
      // nothing saved
    }
    // ?level=&mode=&meter= open a set-up directly (links, screenshots).
    const q = new URLSearchParams(window.location.search);
    if (q.get("level") || q.get("mode") || q.get("meter")) {
      setSettings((s) =>
        normalizeSettings({
          ...s,
          level: q.get("level") ?? s.level,
          mode: q.get("mode") ?? s.mode,
          meter: q.get("meter") ?? s.meter,
          names: q.get("names") ?? s.names,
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
      <BeatBakeryGame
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

  const levelInfo = LEVELS[settings.level];
  const scored = MODES[settings.mode].scored;
  return (
    <main
      style={{
        minHeight: "100dvh",
        background: colors.background,
        color: colors.textPrimary,
        padding: "1.25rem 16px 2.5rem",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
      }}
    >
      <div
        style={{
          width: "min(560px, 100%)",
          display: "flex",
          flexDirection: "column",
          gap: "1rem",
        }}
      >
        <Link
          href="/"
          style={{
            color: "inherit",
            fontWeight: 800,
            textDecoration: "none",
            opacity: 0.7,
          }}
        >
          ✕ Exit
        </Link>
        <div style={{ textAlign: "center" }}>
          <div style={{ display: "flex", justifyContent: "center" }}>
            <CakeIcon size={64} />
          </div>
          <h1
            style={{
              margin: "0.4rem 0 0.2rem",
              fontSize: "2rem",
              fontWeight: 900,
            }}
          >
            Beat Bakery
          </h1>
          <p
            style={{
              margin: 0,
              fontWeight: 600,
              opacity: 0.75,
              lineHeight: 1.45,
            }}
          >
            Each bar is a baking tray. Notes are cakes and rests are empty plates, and the longer a note lasts, the wider its piece. Fill the tray exactly, then
            bake it and hear your rhythm!
          </p>
        </div>

        {gate.card}
        <section style={card} role="radiogroup" aria-label="Level">
          <div style={{ fontWeight: 900 }}>Level</div>
          {LEVEL_KEYS.map((key: Level) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={key === settings.level}
              onClick={() => gate.choose(key, () => set({ level: key }))}
              style={option(key === settings.level)}
            >
              <div style={{ fontWeight: 900, fontSize: "1.05rem", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>{LEVELS[key].label}{gate.badge(key, true)}</div>
              <div style={{ fontWeight: 600, fontSize: "0.9rem", opacity: 0.75 }}>{LEVELS[key].detail}</div>
            </button>
          ))}
          {levelInfo.meters.length > 1 && (
            <Choice
              label="Time signature"
              value={settings.meter}
              options={[
                ...levelInfo.meters.map((m) => ({
                  key: m,
                  label: m === "6/8" ? "6/8 (2 big beats)" : m,
                })),
                { key: "mixed", label: "Mixed" },
              ]}
              onChange={(v) => set({ meter: v as BakerySettings["meter"] })}
            />
          )}
        </section>

        <section style={card} role="radiogroup" aria-label="Game">
          <div style={{ fontWeight: 900 }}>Game</div>
          {modesFor(settings.level).map((m: Mode) => (
            <button key={m} type="button" role="radio" aria-checked={m === settings.mode} onClick={() => set({ mode: m })} style={option(m === settings.mode)}>
              <div style={{ fontWeight: 900, fontSize: "1.05rem" }}>{MODES[m].label}</div>
              <div style={{ fontWeight: 600, fontSize: "0.9rem", opacity: 0.75 }}>{MODES[m].detail}</div>
            </button>
          ))}
          {settings.level !== "hard" && <div style={{ fontWeight: 700, fontSize: "0.85rem", opacity: 0.6 }}>Listen & Bake opens on Hard.</div>}
        </section>

        <section style={card}>
          <Choice
            label="Note names"
            value={settings.names}
            options={[
              { key: "us", label: "US (quarter note)" },
              { key: "uk", label: "UK (crotchet)" },
            ]}
            onChange={(v) => set({ names: v as BakerySettings["names"] })}
          />
          <Choice
            label="Beat counts on the pieces"
            value={settings.counts ? "on" : "off"}
            options={[
              { key: "on", label: "On" },
              { key: "off", label: "Off" },
            ]}
            onChange={(v) => set({ counts: v === "on" })}
          />
          <Choice
            label="Tempo"
            value={settings.tempo}
            options={(["slow", "normal", "fast"] as const).map((t) => ({
              key: t,
              label: TEMPO_LABEL[t],
            }))}
            onChange={(v) => set({ tempo: v as BakerySettings["tempo"] })}
          />
          {scored && (
            <>
              <Choice
                label="Rounds"
                value={String(settings.rounds)}
                options={ROUND_CHOICES.map((n) => ({
                  key: String(n),
                  label: String(n),
                }))}
                onChange={(v) => set({ rounds: Number(v) as BakerySettings["rounds"] })}
              />
              <Choice
                label="Clock"
                value={settings.timed ? "timed" : "practice"}
                options={[
                  { key: "practice", label: "Practice (no timer)" },
                  { key: "timed", label: "Timed" },
                ]}
                onChange={(v) => set({ timed: v === "timed" })}
              />
            </>
          )}
        </section>

        <RunnerCard runner={runner} onChange={() => setPicking("change")} />

        <button
          type="button"
          onClick={start}
          style={{
            fontSize: "1.25rem",
            fontWeight: 900,
            padding: "0.95rem",
            borderRadius: radius.button,
            border: "none",
            background: colors.greenButton,
            boxShadow: solidShadow(4, colors.greenButtonShadow),
            color: colors.white,
            cursor: "pointer",
          }}
        >
          Open the bakery!
        </button>
        <p
          style={{
            margin: 0,
            textAlign: "center",
            fontSize: "0.85rem",
            fontWeight: 700,
            opacity: 0.6,
          }}
        >
          Sound on 🔊 · Computer: keys 1–9 add pieces, Space bakes, Backspace undoes
        </p>
      </div>
    </main>
  );
}

function Choice({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { key: string; label: string }[];
  onChange: (v: string) => void;
}) {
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
