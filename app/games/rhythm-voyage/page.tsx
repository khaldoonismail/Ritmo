"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { colors, radius, solidShadow } from "@/lib/theme";
import { useLevelGate } from "@/components/plans/useLevelGate";
import { unlockNoteAudio } from "@/lib/playNote";
import { RunnerCard, RunnerPickerScreen, useRunnerChoice } from "@/components/characters/RunnerChoice";
import Calibration from "@/components/rhythmJump/Calibration";
import { loadCalibration } from "@/lib/rhythmJump";
import { LEVEL_LABEL, LEVEL_ORDER, MODES, ROUND_CHOICES, RHYTHMS, normalizeSettings, type Level, type Mode, type VoyageSettings } from "@/lib/rhythmVoyage/rhythms";

// Rhythm Voyage, stage 1: rhythms of the world (the "Connect" strand:
// music in its cultural context). An unlisted practice page (no database):
// it holds the settings and remounts the game with a new key. Music Island
// (Rhythm Valley) and the Game Library link here. 2D, light for old tablets.

const loadGame = () => import("@/components/rhythmVoyage/RhythmVoyageGame");
const RhythmVoyageGame = dynamic(loadGame, {
  ssr: false,
  loading: () => (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", background: "#CFEAFF", color: "#2B2745" }}>
      <p style={{ fontWeight: 800 }}>Filling the balloon…</p>
    </main>
  ),
});

const SETTINGS_KEY = "ritmo.rhythmVoyage.settings";

const LEVEL_DETAIL: Record<Level, string> = {
  easy: "Maqsum, Baladi, Son clave and a rock beat",
  medium: "Adds Saidi, Malfuf, Ayyub, Khaliji, Samba, Habanera, Tango, One drop and Taiko",
  hard: "Adds Karşılama (9/8), Sama'i thaqil (10/8), the 12/8 bell and Teental (16 beats)",
};

export default function RhythmVoyagePage() {
  const [settings, setSettings] = useState<VoyageSettings>(() => normalizeSettings({}));
  const [loaded, setLoaded] = useState(false);
  const [playing, setPlaying] = useState<number | null>(null);
  const [delayMs, setDelayMs] = useState<number | null>(null);
  const [calibrating, setCalibrating] = useState(false);
  const [start, setStart] = useState<{ screen?: "map" | "stage" | "passport"; rhythm?: string; mode?: Mode } | undefined>(undefined);
  const { runner, chosen, picking, setPicking, save } = useRunnerChoice();
  const set = (patch: Partial<VoyageSettings>) => setSettings((s) => normalizeSettings({ ...s, ...patch }));
  const gate = useLevelGate(settings.level, (l) => set({ level: l }));
  // Class mode (the projector view) is in Ritmo Full.
  const classLocked = gate.ready && !gate.info?.plan.class_mode;
  useEffect(() => {
    if (classLocked && settings.where === "class") set({ where: "practice" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classLocked, settings.where]);

  useEffect(() => {
    loadGame().catch(() => {});
    setDelayMs(loadCalibration());
    let s: Partial<VoyageSettings> = {};
    try {
      const saved = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) ?? "null");
      if (saved && typeof saved === "object") s = saved;
    } catch {
      // nothing saved
    }
    // ?where=&level=&screen=&rhythm=&mode=&play=1 open a set-up directly (links, screenshots).
    const q = new URLSearchParams(window.location.search);
    if (q.get("where")) s.where = q.get("where") as VoyageSettings["where"];
    if (q.get("level")) s.level = q.get("level") as Level;
    if (q.get("scoring")) s.scoring = q.get("scoring") as VoyageSettings["scoring"];
    setSettings(normalizeSettings(s));
    const screen = q.get("screen");
    const rhythm = q.get("rhythm") ?? undefined;
    const mode = q.get("mode");
    setStart({
      screen: screen === "stage" || screen === "passport" || screen === "map" ? screen : rhythm ? "stage" : "map",
      rhythm: RHYTHMS.some((r) => r.id === rhythm) ? rhythm : undefined,
      mode: MODES.includes(mode as Mode) ? (mode as Mode) : undefined,
    });
    setLoaded(true);
    if (q.get("play") === "1") setPlaying(Date.now());
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // private mode
    }
  }, [loaded, settings]);

  const go = () => {
    unlockNoteAudio();
    if (!chosen && settings.where === "practice") {
      setPicking("start");
      return;
    }
    setPlaying(Date.now());
  };

  if (playing)
    return (
      <RhythmVoyageGame
        key={playing}
        settings={settings}
        character={runner}
        delayMs={delayMs ?? 0}
        start={start}
        onSettings={() => {
          setStart(undefined);
          setPlaying(null);
        }}
        onLevel={(level) => {
          set({ level });
          setStart(undefined);
          setPlaying(Date.now());
        }}
      />
    );
  if (picking)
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
  if (calibrating)
    return (
      <Calibration
        previousMs={delayMs}
        onDone={(ms) => {
          setDelayMs(ms);
          setCalibrating(false);
        }}
        onCancel={() => setCalibrating(false)}
      />
    );

  return (
    <main style={{ minHeight: "100dvh", background: colors.background, color: colors.textPrimary, padding: "1.25rem 16px 2.5rem", display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div style={{ width: "min(620px, 100%)", display: "flex", flexDirection: "column", gap: "1rem" }}>
        <Link href="/" style={{ color: "inherit", fontWeight: 800, textDecoration: "none", opacity: 0.7 }}>
          ✕ Exit
        </Link>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: "3rem" }} aria-hidden>
            🎈
          </div>
          <h1 style={{ margin: "0.2rem 0 0.2rem", fontSize: "2rem", fontWeight: 900 }}>Rhythm Voyage</h1>
          <p style={{ margin: 0, fontWeight: 600, opacity: 0.75, lineHeight: 1.45 }}>
            Fly a hot-air balloon around the world and learn each place&apos;s rhythm on its own drum: hear it, watch the circle, echo it back, play along and
            collect passport stamps.
          </p>
        </div>
        <section style={card}>
          <Choice
            label="Where"
            value={settings.where}
            options={[
              { key: "practice", label: "📱 Practice (tap and score)" },
              { key: "class", label: classLocked ? "📽️ Class (big screen) · 🔒 Full version" : "📽️ Class (big screen)" },
            ]}
            onChange={(v) => (v === "class" && classLocked ? gate.unlock("class_mode") : set({ where: v as VoyageSettings["where"] }))}
          />
          <div style={{ fontWeight: 600, fontSize: "0.9rem", opacity: 0.7 }}>
            {settings.where === "class"
              ? "For a projector: the whole class plays on tables or drums, nothing is scored. Space plays and stops, + − change the tempo, L loops."
              : "On a tablet: tap the big Dum and Tak pads in time (or F and J on a keyboard). Timing is scored like Rhythm Jump."}
          </div>
        </section>
        {gate.card}
        <section style={card} role="radiogroup" aria-label="Level">
          <div style={{ fontWeight: 900 }}>Level</div>
          {LEVEL_ORDER.map((key) => (
            <button key={key} type="button" role="radio" aria-checked={key === settings.level} onClick={() => gate.choose(key, () => set({ level: key }))} style={option(key === settings.level)}>
              <div style={{ fontWeight: 900, fontSize: "1.05rem", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>{LEVEL_LABEL[key]}{gate.badge(key, true)}</div>
              <div style={{ fontWeight: 600, fontSize: "0.9rem", opacity: 0.75 }}>{LEVEL_DETAIL[key]}</div>
            </button>
          ))}
        </section>
        <section style={card}>
          <Choice label="Rounds (Echo and Name that Rhythm)" value={String(settings.rounds)} options={ROUND_CHOICES.map((n) => ({ key: String(n), label: String(n) }))} onChange={(v) => set({ rounds: Number(v) as VoyageSettings["rounds"] })} />
          <Choice
            label="Scoring"
            value={settings.scoring}
            options={[
              { key: "timed", label: "⭐ Timed (stars and stamps)" },
              { key: "practice", label: "🐢 Practice (slower, not saved)" },
            ]}
            onChange={(v) => set({ scoring: v as VoyageSettings["scoring"] })}
          />
          <Choice label="Syllables (Dum, Tak…)" value={settings.syllables ? "on" : "off"} options={onOff} onChange={(v) => set({ syllables: v === "on" })} />
          <Choice label="Notation" value={settings.notation ? "on" : "off"} options={onOff} onChange={(v) => set({ notation: v === "on" })} />
          <Choice label="Backing band (Play Along)" value={settings.backing ? "on" : "off"} options={onOff} onChange={(v) => set({ backing: v === "on" })} />
        </section>
        {settings.where === "practice" && (
          <section style={card}>
            <div style={{ fontWeight: 900 }}>Timing on this device</div>
            <div style={{ fontWeight: 600, fontSize: "0.9rem", opacity: 0.7 }}>
              {delayMs === null ? "Not checked yet: tap along 8 times so your taps are judged on what you hear (shared with Rhythm Jump)." : `Checked: ${Math.round(delayMs)} ms delay (shared with Rhythm Jump).`}
            </div>
            <button type="button" onClick={() => setCalibrating(true)} style={pill(false)}>
              🥁 {delayMs === null ? "Check timing" : "Check again"}
            </button>
          </section>
        )}
        {settings.where === "practice" && <RunnerCard runner={runner} onChange={() => setPicking("change")} />}
        <button
          type="button"
          onClick={go}
          style={{ minHeight: 56, borderRadius: radius.pill, border: "none", background: colors.greenCard, color: colors.white, fontWeight: 900, fontSize: "1.2rem", boxShadow: solidShadow(4, colors.greenCardShadow), cursor: "pointer" }}
        >
          🎈 Start the voyage
        </button>
      </div>
    </main>
  );
}

const onOff = [
  { key: "on", label: "On" },
  { key: "off", label: "Off" },
];

function Choice({ label, value, options, onChange }: { label: string; value: string; options: { key: string; label: string }[]; onChange: (v: string) => void }) {
  return (
    <div role="radiogroup" aria-label={label} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ fontWeight: 900 }}>{label}</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
        {options.map((o) => (
          <button key={o.key} type="button" role="radio" aria-checked={o.key === value} onClick={() => onChange(o.key)} style={pill(o.key === value)}>
            {o.label}
          </button>
        ))}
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

function pill(on: boolean): React.CSSProperties {
  return {
    fontSize: "1rem",
    fontWeight: 800,
    minHeight: 44,
    padding: "0.5rem 1rem",
    borderRadius: radius.pill,
    border: on ? "none" : `2px solid ${colors.neutralGray}`,
    background: on ? colors.blueText : colors.white,
    color: on ? colors.white : colors.textPrimary,
    cursor: "pointer",
  };
}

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
