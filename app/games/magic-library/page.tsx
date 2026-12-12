"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { colors, radius, solidShadow } from "@/lib/theme";
import { useLevelGate } from "@/components/plans/useLevelGate";
import { unlockNoteAudio } from "@/lib/playNote";
import { preloadSampleSets } from "@/lib/instrumentSamples";
import { RunnerCard, RunnerPickerScreen, useRunnerChoice } from "@/components/characters/RunnerChoice";
import SymbolSheet from "@/components/magicLibrary/SymbolSheet";
import { Owl } from "@/components/magicLibrary/LibraryArt";
import { LEVELS, LEVEL_NOTE, type Level } from "@/lib/magicLibrary/symbols";
import { DIRECTIONS, MODES, MODE_KEYS, SETTINGS_KEY, normalizeSettings, seeded, type Direction, type Mode, type Settings } from "@/lib/magicLibrary/game";
import { HEAR_SETS } from "@/lib/magicLibrary/hearIt";

// Magic Library (Symbol Match), stage 1: music symbols and terms. A practice
// page (no database): it holds the settings and remounts the game with a new
// key. Music Island (Note Beach) and the Game Library link here; it can't be
// assigned yet ("Assign soon"). 2D SVG, light for old tablets.
//   ?mode=pairs|quick|hear|speed &level= &names=uk|us &place=practice|class
//   &direction=symbol|meaning|both &play=1 (start at once) &seed=N (repeatable)
//   ?screen=sheet: every symbol with its meaning (&level=, &big=1)

const loadGame = () => import("@/components/magicLibrary/MagicLibraryGame");
const MagicLibraryGame = dynamic(loadGame, {
  ssr: false,
  loading: () => (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", background: "#2B1F3F", color: "#FFF3D6" }}>
      <p style={{ fontWeight: 800 }}>Opening the library…</p>
    </main>
  ),
});

export default function MagicLibraryPage() {
  const [settings, setSettings] = useState<Settings>(() => normalizeSettings({}));
  const [loaded, setLoaded] = useState(false);
  const [playing, setPlaying] = useState<number | null>(null);
  const [sheet, setSheet] = useState<{ level?: Level; big: boolean } | null>(null);
  const [seed, setSeed] = useState<number | null>(null);
  const { runner, chosen, picking, setPicking, save } = useRunnerChoice();
  const set = (patch: Partial<Settings>) => setSettings((s) => normalizeSettings({ ...s, ...patch }));
  const gate = useLevelGate(settings.level, (l) => set({ level: l }));
  // Class mode (the projector view) is in Ritmo Full.
  const classLocked = gate.ready && !gate.info?.plan.class_mode;
  useEffect(() => {
    if (classLocked && settings.place === "class") set({ place: "practice" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classLocked, settings.place]);

  useEffect(() => {
    loadGame().catch(() => {});
    let s: Partial<Settings> = {};
    try {
      const saved = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) ?? "null");
      if (saved && typeof saved === "object") s = saved;
    } catch {
      // nothing saved
    }
    const q = new URLSearchParams(window.location.search);
    for (const k of ["mode", "level", "names", "place", "direction"] as const) {
      const v = q.get(k);
      if (v) (s as Record<string, unknown>)[k] = v;
    }
    setSettings(normalizeSettings(s));
    if (q.get("seed")) setSeed(Number(q.get("seed")) || 1);
    if (q.get("screen") === "sheet") {
      const lv = q.get("level");
      setSheet({ level: lv && lv in LEVELS ? (lv as Level) : undefined, big: q.get("big") === "1" });
    }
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

  // a repeatable shuffle for links and screenshots (?seed=), else random
  const rnd = useMemo(() => (seed ? seeded(seed) : undefined), [seed, playing]);

  const start = () => {
    unlockNoteAudio();
    preloadSampleSets(HEAR_SETS);
    if (!chosen && settings.place === "practice") {
      setPicking("start");
      return;
    }
    setPlaying(Date.now());
  };

  if (!loaded) return null;
  if (sheet) return <SymbolSheet style={settings.names} level={sheet.level} big={sheet.big} />;

  if (playing)
    return (
      <MagicLibraryGame
        key={playing}
        settings={settings}
        character={runner}
        seed={rnd}
        onSettings={() => setPlaying(null)}
        onLevel={(level) => {
          set({ level });
          setPlaying(Date.now());
        }}
        onAgain={() => setPlaying(Date.now())}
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

  const klass = settings.place === "class";
  return (
    <main style={{ minHeight: "100dvh", background: colors.background, color: colors.textPrimary, padding: "1.25rem 16px 2.5rem", display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div style={{ width: "min(640px, 100%)", display: "flex", flexDirection: "column", gap: "1rem" }}>
        <Link href="/" style={{ color: "inherit", fontWeight: 800, textDecoration: "none", opacity: 0.7 }}>
          ✕ Exit
        </Link>
        <div style={{ textAlign: "center" }}>
          <Owl mood="happy" style={{ width: 96, display: "block", margin: "0 auto" }} />
          <h1 style={{ margin: "0.4rem 0 0.2rem", fontSize: "2rem", fontWeight: 900 }}>Magic Library</h1>
          <p style={{ margin: 0, fontWeight: 600, opacity: 0.75, lineHeight: 1.45 }}>
            Professor Hoot&apos;s library is full of music symbols and words. Match each one to its meaning: clefs, notes and rests, dynamics, tempo words and more.
          </p>
          <p style={{ margin: "0.4rem 0 0", fontWeight: 800, fontSize: "0.9rem", color: "#5B3A8E" }}>{LEVEL_NOTE}</p>
        </div>

        <section style={card}>
          <Choice
            label="Where"
            value={settings.place}
            options={[
              { key: "practice", label: "📱 Practice (tap and score)" },
              { key: "class", label: classLocked ? "📽️ Class (big screen) · 🔒 Full version" : "📽️ Class (big screen)" },
            ]}
            onChange={(v) => (v === "class" && classLocked ? gate.unlock("class_mode") : set({ place: v as Settings["place"] }))}
          />
          <div style={hint}>
            {klass
              ? "For a projector: big cards, nothing scored. The class answers together. Keys: 1–4 choose, Space shows the answer, → next, H hears it again, L changes the level, Esc pauses."
              : "On a tablet or phone: tap the cards. Rounds are scored by accuracy with stars; Speed Shelf by points. Symbols you miss come back more often (saved on this device)."}
          </div>
        </section>

        <section style={card} role="radiogroup" aria-label="Game">
          <div style={{ fontWeight: 900 }}>Game</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "0.5rem" }}>
            {MODE_KEYS.map((m: Mode) => {
              const off = klass && !MODES[m].classOk;
              return (
                <button key={m} type="button" role="radio" aria-checked={m === settings.mode} disabled={off} onClick={() => set({ mode: m })} style={{ ...option(m === settings.mode), opacity: off ? 0.45 : 1 }}>
                  <div style={{ fontWeight: 900, fontSize: "1.05rem" }}>
                    {MODES[m].icon} {MODES[m].label}
                  </div>
                  <div style={{ fontWeight: 600, fontSize: "0.9rem", opacity: 0.75 }}>{off ? "Practice only (it's timed for one player)." : MODES[m].detail}</div>
                </button>
              );
            })}
          </div>
          {(settings.mode === "quick" || settings.mode === "speed") && (
            <Choice label="Which way" value={settings.direction} options={(Object.keys(DIRECTIONS) as Direction[]).map((d) => ({ key: d, label: DIRECTIONS[d] }))} onChange={(v) => set({ direction: v as Direction })} />
          )}
        </section>

        {gate.card}
        <section style={card} role="radiogroup" aria-label="Level">
          <div style={{ fontWeight: 900 }}>Level</div>
          {(Object.keys(LEVELS) as Level[]).map((key) => (
            <button key={key} type="button" role="radio" aria-checked={key === settings.level} onClick={() => gate.choose(key, () => set({ level: key }))} style={option(key === settings.level)}>
              <div style={{ fontWeight: 900, fontSize: "1.05rem", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>{LEVELS[key].label}{gate.badge(key, true)}</div>
              <div style={{ fontWeight: 600, fontSize: "0.9rem", opacity: 0.75 }}>{LEVELS[key].detail}</div>
            </button>
          ))}
          <div style={hint}>Each level also brings back the symbols of the levels before it.</div>
        </section>

        <section style={card}>
          <Choice
            label="Note names"
            value={settings.names}
            options={[
              { key: "uk", label: "UK: crotchet, quaver" },
              { key: "us", label: "US: quarter note, eighth note" },
            ]}
            onChange={(v) => set({ names: v as Settings["names"] })}
          />
          <Link href={`/games/magic-library?screen=sheet&names=${settings.names}&level=${settings.level}`} style={{ fontWeight: 800, color: "#5B3A8E" }}>
            📖 See every symbol at this level
          </Link>
        </section>

        {!klass && <RunnerCard runner={runner} onChange={() => setPicking("change")} />}

        <button
          type="button"
          onClick={start}
          style={{ fontSize: "1.25rem", fontWeight: 900, padding: "0.95rem", borderRadius: radius.button, border: "none", background: colors.greenButton, boxShadow: solidShadow(4, colors.greenButtonShadow), color: colors.white, cursor: "pointer" }}
        >
          Open the library!
        </button>
        <p style={{ margin: 0, textAlign: "center", fontSize: "0.85rem", fontWeight: 700, opacity: 0.6 }}>
          Sound on 🔊 for Hear It · <Link href="/credits" style={{ color: "inherit" }}>Music credits</Link>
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
        {options.map((o) => (
          <button key={o.key} type="button" role="radio" aria-checked={o.key === value} onClick={() => onChange(o.key)} style={pill(o.key === value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const hint: React.CSSProperties = { fontWeight: 600, fontSize: "0.9rem", opacity: 0.7 };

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
    background: on ? "#5B3A8E" : colors.white,
    color: on ? colors.white : colors.textPrimary,
    cursor: "pointer",
  };
}

function option(on: boolean): React.CSSProperties {
  return {
    textAlign: "left",
    padding: "0.75rem 0.9rem",
    borderRadius: "14px",
    border: `2px solid ${on ? "#5B3A8E" : colors.neutralGray}`,
    background: on ? "#F1EAFB" : colors.white,
    color: colors.textPrimary,
    cursor: "pointer",
  };
}
