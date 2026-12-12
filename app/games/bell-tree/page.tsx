"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { colors, radius, solidShadow } from "@/lib/theme";
import { useLevelGate } from "@/components/plans/useLevelGate";
import { unlockNoteAudio } from "@/lib/playNote";
import { RunnerCard, RunnerPickerScreen, useRunnerChoice } from "@/components/characters/RunnerChoice";
import { usePianoSamples } from "@/lib/usePianoSamples";
import { ALL_BELLS, LEVELS, type BellLevel, type BellNames } from "@/lib/bellTree/music";

// Bell Tree (Melody Memory), stage 1: listen to the tree's melody, then
// ring it back on its bells. An unlisted practice page (no database);
// Music Island and the Game Library link here. 2D SVG, light for old
// tablets.

const loadGame = () => import("@/components/bellTree/BellTreeGame");
const BellTreeGame = dynamic(loadGame, {
  ssr: false,
  loading: () => (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", background: "#AEDCF7" }}>
      <p style={{ fontWeight: 800 }}>Loading the Bell Tree…</p>
    </main>
  ),
});

const LEVEL_KEYS: BellLevel[] = ["easy", "medium", "hard"];
const NAME_OPTIONS: { key: BellNames; label: string }[] = [
  { key: "off", label: "No names" },
  { key: "solfege", label: "Do-Re-Mi" },
  { key: "letters", label: "C-D-E" },
];
const SETTINGS_KEY = "ritmo.bellTree.settings";

interface Settings {
  level: BellLevel;
  pentatonic: boolean;
  earOnly: boolean;
  names: BellNames;
}
const DEFAULTS: Settings = { level: "easy", pentatonic: false, earOnly: false, names: "off" };

export default function BellTreePage() {
  usePianoSamples();
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [loaded, setLoaded] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [runKey, setRunKey] = useState(0);
  const { runner, chosen, picking, setPicking, save } = useRunnerChoice();
  const set = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }));
  const gate = useLevelGate(settings.level, (l) => set({ level: l }));

  useEffect(() => {
    loadGame().catch(() => {});
    try {
      const saved = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) ?? "null") as Partial<Settings> | null;
      if (saved) {
        setSettings({
          level: saved.level && LEVEL_KEYS.includes(saved.level) ? saved.level : DEFAULTS.level,
          pentatonic: saved.pentatonic === true,
          earOnly: saved.earOnly === true,
          names: saved.names === "solfege" || saved.names === "letters" ? saved.names : "off",
        });
      }
    } catch {
      // nothing saved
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

  const go = () => {
    setRunKey(Date.now());
    setPlaying(true);
  };
  const play = () => {
    unlockNoteAudio();
    if (!chosen) {
      setPicking("start");
      return;
    }
    go();
  };

  if (playing) {
    return (
      <BellTreeGame
        key={runKey}
        level={settings.level}
        pentatonic={settings.level === "medium" && settings.pentatonic}
        earOnly={settings.level === "hard" && settings.earOnly}
        names={settings.names}
        character={runner}
        autoStart
        onChangeSettings={() => setPlaying(false)}
        onLevel={(level) => {
          set({ level });
          setRunKey(Date.now());
        }}
      />
    );
  }

  if (picking) {
    return (
      <RunnerPickerScreen
        initial={runner}
        mode={picking}
        onDone={(c) => {
          unlockNoteAudio();
          save(c);
          setPicking(null);
          if (picking === "start") go();
        }}
      />
    );
  }

  return (
    <main style={{ minHeight: "100dvh", background: colors.background, color: colors.textPrimary, padding: "1.25rem 16px 2.5rem", display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div style={{ width: "min(520px, 100%)", display: "flex", flexDirection: "column", gap: "1rem" }}>
        <Link href="/" style={{ color: "inherit", fontWeight: 800, textDecoration: "none", opacity: 0.7 }}>
          ✕ Exit
        </Link>
        <div style={{ textAlign: "center" }}>
          <BellRow />
          <h1 style={{ margin: "0.4rem 0 0.2rem", fontSize: "2rem", fontWeight: 900 }}>Bell Tree</h1>
          <p style={{ margin: 0, fontWeight: 600, opacity: 0.75, lineHeight: 1.45 }}>
            The tree plays a little melody on its bells. Ring the bells in the same order! Every melody you remember makes a flower bloom, and
            the next one is one note longer. 8 melodies a round, 3 hearts.
          </p>
        </div>

        {gate.card}
        <section style={card} role="radiogroup" aria-label="Level">
          <div style={{ fontWeight: 900 }}>Level</div>
          {LEVEL_KEYS.map((key) => (
            <button key={key} type="button" role="radio" aria-checked={key === settings.level} onClick={() => gate.choose(key, () => set({ level: key }))} style={option(key === settings.level)}>
              <div style={{ fontWeight: 900, fontSize: "1.05rem", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>{LEVELS[key].label}{gate.badge(key, true)}</div>
              <div style={{ fontWeight: 600, fontSize: "0.9rem", opacity: 0.75 }}>{LEVELS[key].detail}</div>
            </button>
          ))}
          {settings.level === "medium" && (
            <Check
              label="Pentatonic bells"
              detail="Do Re Mi Sol La: every melody sounds sweet"
              checked={settings.pentatonic}
              onChange={(v) => set({ pentatonic: v })}
            />
          )}
          {settings.level === "hard" && (
            <Check
              label="Ear only"
              detail="The bells don't light up while the tree plays: find the notes by ear"
              checked={settings.earOnly}
              onChange={(v) => set({ earOnly: v })}
            />
          )}
        </section>

        <section style={card} role="radiogroup" aria-label="Note names on the bells">
          <div style={{ fontWeight: 900 }}>Note names on the bells</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
            {NAME_OPTIONS.map((o) => {
              const on = o.key === settings.names;
              return (
                <button
                  key={o.key}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => set({ names: o.key })}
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
        </section>

        <RunnerCard runner={runner} onChange={() => setPicking("change")} />

        <button
          type="button"
          onClick={play}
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
          Ring the bells!
        </button>
        <p style={{ margin: 0, textAlign: "center", fontSize: "0.85rem", fontWeight: 700, opacity: 0.6 }}>
          Sound on 🔊 · Computer: keys 1–8 ring the bells, Space hears again
        </p>
      </div>
    </main>
  );
}

function Check({ label, detail, checked, onChange }: { label: string; detail: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label style={{ display: "flex", alignItems: "center", gap: "0.75rem", cursor: "pointer", padding: "0.25rem 0.1rem" }}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} style={{ width: 24, height: 24, accentColor: colors.blueText, flex: "0 0 auto" }} />
      <span>
        <span style={{ fontWeight: 900 }}>{label}</span>
        <span style={{ display: "block", fontWeight: 600, fontSize: "0.85rem", opacity: 0.7 }}>{detail}</span>
      </span>
    </label>
  );
}

// Little bells in the Boomwhacker colours, for the title.
function BellRow() {
  return (
    <svg viewBox="0 0 400 70" width="240" height="42" aria-hidden="true" style={{ display: "block", margin: "0 auto" }}>
      {ALL_BELLS.map((b, i) => (
        <g key={b.id} transform={`translate(${12 + i * 48} ${6 + (i % 2) * 6}) scale(0.4)`}>
          <path d="M50,0 C26,0 18,22 18,46 C18,66 12,74 2,84 L98,84 C88,74 82,66 82,46 C82,22 74,0 50,0 Z" fill={b.color} stroke="#2B2745" strokeWidth="7" strokeLinejoin="round" />
          <circle cx="50" cy="98" r="10" fill={b.shade} stroke="#2B2745" strokeWidth="6" />
        </g>
      ))}
    </svg>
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
