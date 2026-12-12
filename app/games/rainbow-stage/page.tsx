"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { colors, radius, solidShadow } from "@/lib/theme";
import { useLevelGate } from "@/components/plans/useLevelGate";
import { unlockNoteAudio } from "@/lib/playNote";
import { RunnerCard, RunnerPickerScreen, useRunnerChoice } from "@/components/characters/RunnerChoice";
import { usePianoSamples } from "@/lib/usePianoSamples";
import { loadMelodies } from "@/lib/soundGarden/storage";
import { rowsFor, totalLength } from "@/lib/soundGarden/music";
import {
  FINGERINGS,
  INSTRUMENTS,
  INSTRUMENT_KEYS,
  LEVELS,
  LEVEL_KEYS,
  PARTS,
  PART_KEYS,
  RECORDER_LEVEL_TEXT,
  TEMPO,
  TIME_INFO,
  defaultShow,
  fitMove,
  normalizeSettings,
  songById,
  songFromGarden,
  songsFor,
  songsForInstrument,
  startTempo,
  type Fingering,
  type InstrumentId,
  type Level,
  type Song,
  type StageSettings,
} from "@/lib/rainbowStage/music";

// Rainbow Stage (Play-Along), stage 1: performing together. An unlisted
// practice page (no database): it holds the settings and remounts the
// game with a new key. Music Island (Piano Hill) and the Game Library link
// here. 2D, light for old tablets.

const loadGame = () => import("@/components/rainbowStage/RainbowStageGame");
const RainbowStageGame = dynamic(loadGame, {
  ssr: false,
  loading: () => (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", background: "#131F45", color: "#fff" }}>
      <p style={{ fontWeight: 800 }}>Lighting the stage…</p>
    </main>
  ),
});

const SETTINGS_KEY = "ritmo.rainbowStage.settings";
const GARDEN_TONIC = { C: 0, G: 7, F: 5, Am: 9 } as const;

// The child's Sound Garden melodies saved on this device, as songs.
function gardenSongs(): Song[] {
  try {
    return loadMelodies()
      .filter((m) => m.notes.length > 0)
      .map((m) => {
        const rows = rowsFor(m.settings);
        return songFromGarden({
          id: m.id,
          name: m.name,
          meter: m.settings.meter,
          keyTonic: GARDEN_TONIC[m.settings.key],
          bpm: m.bpm,
          notes: m.notes.map((n) => ({ midi: rows[n.row].midi, start: n.start, dur: n.dur })),
          totalEighths: totalLength(m.settings),
        });
      });
  } catch {
    return [];
  }
}

export default function RainbowStagePage() {
  usePianoSamples();
  const [garden, setGarden] = useState<Song[]>([]);
  const [settings, setSettings] = useState<StageSettings>(() => normalizeSettings({}));
  const [loaded, setLoaded] = useState(false);
  const [playing, setPlaying] = useState<number | null>(null);
  const { runner, chosen, picking, setPicking, save } = useRunnerChoice();
  const gardenIds = useMemo(() => garden.map((g) => g.id), [garden]);
  const set = (patch: Partial<StageSettings>) => setSettings((s) => normalizeSettings({ ...s, ...patch }, gardenIds));
  const gate = useLevelGate(settings.level, (l) => set({ level: l, bpm: null }));
  // Class mode (the projector view) is in Ritmo Full.
  const classLocked = gate.ready && !gate.info?.plan.class_mode;
  useEffect(() => {
    if (classLocked && settings.mode === "class") set({ mode: "practice" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classLocked, settings.mode]);

  useEffect(() => {
    loadGame().catch(() => {});
    const g = gardenSongs();
    setGarden(g);
    const ids = g.map((x) => x.id);
    let s: Partial<StageSettings> = {};
    try {
      const saved = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) ?? "null");
      if (saved && typeof saved === "object") s = saved;
    } catch {
      // nothing saved
    }
    // ?mode=&level=&song=&instrument= open a set-up directly (links, screenshots).
    const q = new URLSearchParams(window.location.search);
    for (const k of ["mode", "level", "song", "instrument"] as const) {
      const v = q.get(k);
      if (v) (s as Record<string, unknown>)[k] = v;
    }
    if (q.get("instrument")) s.show = defaultShow(q.get("instrument") as InstrumentId);
    if (q.get("parts")) {
      const on = q.get("parts")!.split(",");
      s.show = { melody: on.includes("melody"), bass: on.includes("bass"), chords: on.includes("chords"), rhythm: on.includes("rhythm") };
    }
    setSettings(normalizeSettings(s, ids));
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

  const song = songById(settings.song) ?? garden.find((g) => g.id === settings.song) ?? songsFor(settings.level)[0];
  const tempo = settings.bpm ?? startTempo(song, settings.level);

  const start = () => {
    unlockNoteAudio();
    if (!chosen && settings.mode === "practice") {
      setPicking("start");
      return;
    }
    setPlaying(Date.now());
  };

  if (playing)
    return (
      <RainbowStageGame
        key={playing}
        settings={settings}
        base={song}
        character={runner}
        onSettings={() => setPlaying(null)}
        onLevel={(level) => {
          set({ level, bpm: null });
          setPlaying(Date.now());
        }}
        onChange={(patch) => set(patch)}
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

  // the level's songs that fit the instrument (the recorder's Easy notes are few)
  const songs = songsForInstrument(settings.level, INSTRUMENTS[settings.instrument]);
  const recorder = settings.instrument === "recorder";
  return (
    <main style={{ minHeight: "100dvh", background: colors.background, color: colors.textPrimary, padding: "1.25rem 16px 2.5rem", display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div style={{ width: "min(620px, 100%)", display: "flex", flexDirection: "column", gap: "1rem" }}>
        <Link href="/" style={{ color: "inherit", fontWeight: 800, textDecoration: "none", opacity: 0.7 }}>
          ✕ Exit
        </Link>
        <div style={{ textAlign: "center" }}>
          <StageIcon />
          <h1 style={{ margin: "0.4rem 0 0.2rem", fontSize: "2rem", fontWeight: 900 }}>Rainbow Stage</h1>
          <p style={{ margin: 0, fontWeight: 600, opacity: 0.75, lineHeight: 1.45 }}>
            Play along together! Coloured notes slide to the line: play your note as it gets there, on Boomwhackers, handbells, piano, xylophone, recorder or
            body percussion.
          </p>
        </div>

        <section style={card}>
          <Choice
            label="Where"
            value={settings.mode}
            options={[
              { key: "practice", label: "📱 Practice (tap and score)" },
              { key: "class", label: classLocked ? "📽️ Class (big screen) · 🔒 Full version" : "📽️ Class (big screen)" },
            ]}
            onChange={(v) => (v === "class" && classLocked ? gate.unlock("class_mode") : set({ mode: v as StageSettings["mode"] }))}
          />
          <div style={{ fontWeight: 600, fontSize: "0.9rem", opacity: 0.7 }}>
            {settings.mode === "class"
              ? "For a projector: everyone plays real instruments, nothing is scored. Space plays and pauses, ← → jump a phrase, L loops it, + − change the tempo, M mutes the melody."
              : "On a tablet: tap the lanes or keys in time. Your timing is scored like Rhythm Jump, with stars."}
          </div>
        </section>

        {gate.card}
        <section style={card} role="radiogroup" aria-label="Level">
          <div style={{ fontWeight: 900 }}>Level</div>
          {LEVEL_KEYS.map((key: Level) => (
            <button key={key} type="button" role="radio" aria-checked={key === settings.level} onClick={() => gate.choose(key, () => set({ level: key, bpm: null }))} style={option(key === settings.level)}>
              <div style={{ fontWeight: 900, fontSize: "1.05rem", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>{LEVELS[key].label}{gate.badge(key, true)}</div>
              <div style={{ fontWeight: 600, fontSize: "0.9rem", opacity: 0.75 }}>{LEVELS[key].detail}</div>
            </button>
          ))}
        </section>

        <section style={card} role="radiogroup" aria-label="Song">
          <div style={{ fontWeight: 900 }}>Song</div>
          {recorder && <div style={{ fontWeight: 600, fontSize: "0.9rem", opacity: 0.75 }}>🪈 {RECORDER_LEVEL_TEXT[settings.level]}</div>}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
            {songs.map((s) => (
              <button key={s.id} type="button" role="radio" aria-checked={s.id === settings.song} onClick={() => set({ song: s.id, bpm: null })} style={pill(s.id === settings.song)}>
                {s.title}
              </button>
            ))}
          </div>
          {garden.length > 0 && (
            <>
              <div style={{ fontWeight: 900, marginTop: 4 }}>🌷 My Sound Garden songs</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                {garden.map((s) => (
                  <button key={s.id} type="button" role="radio" aria-checked={s.id === settings.song} onClick={() => set({ song: s.id, bpm: null })} style={pill(s.id === settings.song)}>
                    {s.title}
                  </button>
                ))}
              </div>
            </>
          )}
        </section>

        <section style={card}>
          <div style={{ fontWeight: 900 }}>Instrument</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }} role="radiogroup" aria-label="Instrument">
            {INSTRUMENT_KEYS.map((k) => {
              // the recorder picks a song that fits its notes at this level
              const fits = k === "recorder" ? songsForInstrument(settings.level, INSTRUMENTS[k]).length > 0 : fitMove(song.notes, INSTRUMENTS[k], settings.level, song.chordPlan) !== null;
              return (
                <button key={k} type="button" role="radio" aria-checked={k === settings.instrument} disabled={!fits} onClick={() => set({ instrument: k, show: defaultShow(k) })} style={{ ...pill(k === settings.instrument), opacity: fits ? 1 : 0.4 }}>
                  {INSTRUMENTS[k].icon} {INSTRUMENTS[k].label}
                </button>
              );
            })}
          </div>
          <div style={{ fontWeight: 600, fontSize: "0.9rem", opacity: 0.7 }}>{INSTRUMENTS[settings.instrument].detail}. A song that doesn&apos;t fit is moved to a key that does.</div>
          {recorder && (
            <>
              <Choice
                label="Recorder fingering"
                value={settings.fingering}
                options={(Object.keys(FINGERINGS) as Fingering[]).map((f) => ({ key: f, label: FINGERINGS[f].label }))}
                onChange={(v) => set({ fingering: v as Fingering })}
              />
              <div style={{ fontWeight: 600, fontSize: "0.85rem", opacity: 0.65 }}>
                {FINGERINGS[settings.fingering].detail}. Not sure? Look under the thumb hole: a &ldquo;B&rdquo; means Baroque, a &ldquo;G&rdquo; German.
              </div>
            </>
          )}
          {settings.mode === "class" && (
            <>
              <div style={{ fontWeight: 900, marginTop: 4 }}>Parts to show</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                {PART_KEYS.map((p) => (
                  <button key={p} type="button" role="checkbox" aria-checked={settings.show[p]} onClick={() => set({ show: { ...settings.show, [p]: !settings.show[p] } })} style={pill(settings.show[p])}>
                    {PARTS[p].icon} {PARTS[p].label}
                  </button>
                ))}
              </div>
            </>
          )}
        </section>

        <section style={card}>
          <div style={{ fontWeight: 900 }}>
            Tempo: {TIME_INFO[song.time].beatQ === 1.5 ? "♩." : "♩"} = {tempo}
          </div>
          <input type="range" min={TEMPO.min} max={TEMPO.max} step={TEMPO.step} value={tempo} onChange={(e) => set({ bpm: Number(e.target.value) })} aria-label="Tempo" style={{ width: "100%", height: 36 }} />
          <div style={{ fontWeight: 600, fontSize: "0.85rem", opacity: 0.65 }}>Slower or faster, never higher or lower: the notes stay the same.</div>
          <Choice label="Count-in (1 2 3 4)" value={settings.countIn ? "on" : "off"} options={onOff} onChange={(v) => set({ countIn: v === "on" })} />
          <Choice label="Metronome" value={settings.metronome ? "on" : "off"} options={onOff} onChange={(v) => set({ metronome: v === "on" })} />
          <Choice
            label="Note names"
            value={settings.names}
            options={[
              { key: "solfege", label: "Do Re Mi" },
              { key: "letters", label: "C D E" },
            ]}
            onChange={(v) => set({ names: v as StageSettings["names"] })}
          />
          <Choice label="Notation (the staff)" value={settings.notation ? "on" : "off"} options={onOff} onChange={(v) => set({ notation: v === "on" })} />
        </section>

        {settings.mode === "practice" && <RunnerCard runner={runner} onChange={() => setPicking("change")} />}

        <button
          type="button"
          onClick={start}
          style={{ fontSize: "1.25rem", fontWeight: 900, padding: "0.95rem", borderRadius: radius.button, border: "none", background: colors.greenButton, boxShadow: solidShadow(4, colors.greenButtonShadow), color: colors.white, cursor: "pointer" }}
        >
          On stage!
        </button>
        <p style={{ margin: 0, textAlign: "center", fontSize: "0.85rem", fontWeight: 700, opacity: 0.6 }}>
          Sound on 🔊 · Practice on a computer: keys A S D F G H J K play the lanes · <Link href="/credits" style={{ color: "inherit" }}>Music credits</Link>
        </p>
      </div>
    </main>
  );
}

const onOff = [
  { key: "on", label: "On" },
  { key: "off", label: "Off" },
];

function StageIcon() {
  const cols = ["#E8383D", "#FF8A1F", "#FFD21F", "#3DB54A", "#14B8B0", "#8E4CD6", "#F0509A"];
  return (
    <svg width={90} height={62} viewBox="0 0 90 62" style={{ display: "block", margin: "0 auto" }} aria-hidden="true">
      {cols.map((c, i) => (
        <path key={c} d={`M${6 + i * 4} 50 A ${39 - i * 4} ${39 - i * 4} 0 0 1 ${84 - i * 4} 50`} fill="none" stroke={c} strokeWidth={4} />
      ))}
      <rect x={2} y={50} width={86} height={10} rx={3} fill="#5B4590" />
    </svg>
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
