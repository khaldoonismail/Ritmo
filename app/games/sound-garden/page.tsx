"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { colors, radius, solidShadow } from "@/lib/theme";
import { useLevelGate } from "@/components/plans/useLevelGate";
import { unlockNoteAudio } from "@/lib/playNote";
import { RunnerCard, RunnerPickerScreen, useRunnerChoice } from "@/components/characters/RunnerChoice";
import { usePianoSamples } from "@/lib/usePianoSamples";
import { KEYS, LEVELS, SYLLABLE_COLORS, TEMPO, normalizeSettings, type Accompaniment, type GardenKey, type GardenLevel, type NameStyle, type SongSettings } from "@/lib/soundGarden/music";
import { loadDraft, loadMelodies, type SavedMelody } from "@/lib/soundGarden/storage";
import type { GardenStart } from "@/components/soundGarden/SoundGardenGame";

// Sound Garden (Melody Maker), stage 1: compose melodies by planting
// note-flowers, with the real notation underneath. An unlisted practice
// page (no database; melodies stay on the device). Music Island and the
// Game Library link here. 2D SVG, light for old tablets.

const loadGame = () => import("@/components/soundGarden/SoundGardenGame");
const SoundGardenGame = dynamic(loadGame, {
  ssr: false,
  loading: () => (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", background: "#CDEFFF" }}>
      <p style={{ fontWeight: 800 }}>Loading the Sound Garden…</p>
    </main>
  ),
});

const LEVEL_KEYS: GardenLevel[] = ["easy", "medium", "hard"];
const SETTINGS_KEY = "ritmo.soundGarden.settings";

interface PageSettings {
  song: SongSettings;
  accompaniment: Accompaniment;
  names: NameStyle;
}
const DEFAULTS: PageSettings = { song: normalizeSettings({}), accompaniment: "none", names: "solfege" };

const same = (a: SongSettings, b: SongSettings) => a.level === b.level && a.key === b.key && a.clef === b.clef && a.meter === b.meter;

export default function SoundGardenPage() {
  usePianoSamples();
  const [settings, setSettings] = useState<PageSettings>(DEFAULTS);
  const [loaded, setLoaded] = useState(false);
  const [playing, setPlaying] = useState<{ key: number; start: GardenStart } | null>(null);
  const [melodies, setMelodies] = useState<SavedMelody[]>([]);
  const [draftName, setDraftName] = useState<string | null>(null);
  const { runner, chosen, picking, setPicking, save } = useRunnerChoice();
  const setSong = (patch: Partial<SongSettings>) => setSettings((s) => ({ ...s, song: normalizeSettings({ ...s.song, ...patch }) }));
  const gate = useLevelGate(settings.song.level, (l) => setSong({ level: l }));

  useEffect(() => {
    loadGame().catch(() => {});
    try {
      const saved = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) ?? "null") as Partial<PageSettings> | null;
      if (saved) {
        setSettings({
          song: normalizeSettings(saved.song ?? {}),
          accompaniment: saved.accompaniment === "drone" || saved.accompaniment === "chords" ? saved.accompaniment : "none",
          names: saved.names === "letters" ? "letters" : "solfege",
        });
      }
    } catch {
      // nothing saved
    }
    setMelodies(loadMelodies());
    const d = loadDraft();
    setDraftName(d && d.notes.length ? d.name : null);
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

  // A fresh garden, or the melody left unfinished with these settings.
  const go = (song = settings.song, from?: GardenStart) => {
    let start = from;
    if (!start) {
      const d = loadDraft();
      start = d && same(d.settings, song) ? { name: d.name, notes: d.notes, bpm: d.bpm, savedId: d.savedId } : { name: "My melody", notes: [], bpm: TEMPO.default[song.level], savedId: null };
    }
    setSettings((s) => ({ ...s, song }));
    setPlaying({ key: Date.now(), start });
  };
  const play = (song?: SongSettings, from?: GardenStart) => {
    unlockNoteAudio();
    if (!chosen) {
      setPicking("start");
      return;
    }
    go(song, from);
  };
  const openSaved = (m: SavedMelody) => go(m.settings, { name: m.name, notes: m.notes, bpm: m.bpm, savedId: m.id });
  const continueDraft = () => {
    const d = loadDraft();
    if (d) play(d.settings, { name: d.name, notes: d.notes, bpm: d.bpm, savedId: d.savedId });
  };

  if (playing) {
    return (
      <SoundGardenGame
        key={playing.key}
        settings={settings.song}
        accompaniment={settings.accompaniment}
        names={settings.names}
        character={runner}
        start={playing.start}
        onChangeSettings={() => {
          setMelodies(loadMelodies());
          const d = loadDraft();
          setDraftName(d && d.notes.length ? d.name : null);
          setPlaying(null);
        }}
        onOpenSaved={openSaved}
        onAccompaniment={(a) => setSettings((s) => ({ ...s, accompaniment: a }))}
        onLevel={(level) => go(normalizeSettings({ ...settings.song, level }))}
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

  const s = settings.song;
  return (
    <main style={{ minHeight: "100dvh", background: colors.background, color: colors.textPrimary, padding: "1.25rem 16px 2.5rem", display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div style={{ width: "min(520px, 100%)", display: "flex", flexDirection: "column", gap: "1rem" }}>
        <Link href="/" style={{ color: "inherit", fontWeight: 800, textDecoration: "none", opacity: 0.7 }}>
          ✕ Exit
        </Link>
        <div style={{ textAlign: "center" }}>
          <FlowerRow />
          <h1 style={{ margin: "0.4rem 0 0.2rem", fontSize: "2rem", fontWeight: 900 }}>Sound Garden</h1>
          <p style={{ margin: 0, fontWeight: 600, opacity: 0.75, lineHeight: 1.45 }}>
            Make up your own melody! Tap the soil to plant note-flowers (higher rows are higher notes) and watch them appear on the staff. Press Play
            and a butterfly flies through your garden, making each flower sing.
          </p>
        </div>

        {draftName && (
          <button type="button" onClick={continueDraft} style={{ ...card, border: "none", flexDirection: "row", alignItems: "center", cursor: "pointer", textAlign: "left", color: colors.textPrimary }}>
            <span style={{ fontSize: "1.6rem" }}>🌷</span>
            <span style={{ flex: 1 }}>
              <span style={{ fontWeight: 900, display: "block" }}>Keep going: {draftName}</span>
              <span style={{ fontWeight: 600, fontSize: "0.85rem", opacity: 0.7 }}>The melody you were working on</span>
            </span>
            <span style={{ fontWeight: 900, color: colors.blueText }}>Open ›</span>
          </button>
        )}

        {gate.card}
        <section style={card} role="radiogroup" aria-label="Level">
          <div style={{ fontWeight: 900 }}>Level</div>
          {LEVEL_KEYS.map((key) => (
            <button key={key} type="button" role="radio" aria-checked={key === s.level} onClick={() => gate.choose(key, () => setSong({ level: key }))} style={option(key === s.level)}>
              <div style={{ fontWeight: 900, fontSize: "1.05rem", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>{LEVELS[key].label}{gate.badge(key, true)}</div>
              <div style={{ fontWeight: 600, fontSize: "0.9rem", opacity: 0.75 }}>{LEVELS[key].detail}</div>
            </button>
          ))}
          {s.level !== "easy" && (
            <Choice label="Time signature" value={s.meter} options={[{ key: "4/4", label: "4/4" }, { key: "3/4", label: "3/4" }]} onChange={(v) => setSong({ meter: v as SongSettings["meter"] })} />
          )}
          {s.level === "hard" && (
            <>
              <Choice label="Key" value={s.key} options={(Object.keys(KEYS) as GardenKey[]).map((k) => ({ key: k, label: KEYS[k].label }))} onChange={(v) => setSong({ key: v as GardenKey })} />
              <Choice label="Clef" value={s.clef} options={[{ key: "treble", label: "Treble 𝄞" }, { key: "bass", label: "Bass 𝄢" }]} onChange={(v) => setSong({ clef: v as SongSettings["clef"] })} />
              <Choice
                label="Accompaniment"
                value={settings.accompaniment}
                options={[{ key: "none", label: "None" }, { key: "drone", label: "Drone" }, { key: "chords", label: "Chords I–IV–V" }]}
                onChange={(v) => setSettings((x) => ({ ...x, accompaniment: v as Accompaniment }))}
              />
            </>
          )}
        </section>

        <section style={card}>
          <Choice label="Note names" value={settings.names} options={[{ key: "solfege", label: "Do-Re-Mi" }, { key: "letters", label: "C-D-E" }]} onChange={(v) => setSettings((x) => ({ ...x, names: v as NameStyle }))} />
        </section>

        <RunnerCard runner={runner} onChange={() => setPicking("change")} />

        <button
          type="button"
          onClick={() => play()}
          style={{ fontSize: "1.25rem", fontWeight: 900, padding: "0.95rem", borderRadius: radius.button, border: "none", background: colors.greenButton, boxShadow: solidShadow(4, colors.greenButtonShadow), color: colors.white, cursor: "pointer" }}
        >
          Start composing!
        </button>

        {melodies.length > 0 && (
          <section style={card}>
            <div style={{ fontWeight: 900 }}>My melodies (on this device)</div>
            {melodies.map((m) => (
              <button key={m.id} type="button" onClick={() => play(m.settings, { name: m.name, notes: m.notes, bpm: m.bpm, savedId: m.id })} style={{ ...option(false), display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ flex: 1, fontWeight: 900 }}>{m.name}</span>
                <span style={{ fontSize: "0.85rem", opacity: 0.65, fontWeight: 700 }}>
                  {LEVELS[m.settings.level].label} · {m.notes.length} notes
                </span>
              </button>
            ))}
          </section>
        )}
        <p style={{ margin: 0, textAlign: "center", fontSize: "0.85rem", fontWeight: 700, opacity: 0.6 }}>
          Sound on 🔊 · Computer: Space plays and stops, Ctrl+Z undoes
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

// Little flowers in the Boomwhacker colours, for the title.
function FlowerRow() {
  return (
    <svg viewBox="0 0 400 60" width="240" height="36" aria-hidden="true" style={{ display: "block", margin: "0 auto" }}>
      {SYLLABLE_COLORS.map((c, i) => (
        <g key={i} transform={`translate(${30 + i * 57} ${30 + (i % 2 ? -6 : 6)})`}>
          {Array.from({ length: 5 }, (_, k) => {
            const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
            return <circle key={k} cx={Math.cos(a) * 11} cy={Math.sin(a) * 11} r={9} fill={c.color} stroke="#2B2745" strokeWidth={2.5} />;
          })}
          <circle r={6.5} fill="#FFF3B0" stroke={c.shade} strokeWidth={2} />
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
