"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { colors, radius, solidShadow } from "@/lib/theme";
import GameCoverPicker from "../create-game/GameCoverPicker";
import NotePicker from "./NotePicker";
import SymbolPicker from "./SymbolPicker";
import NoteStaff from "@/components/NoteStaff";
import SymbolArt from "@/components/SymbolArt";
import {
  MAX_COUNT,
  contentProblem,
  defaultContent,
  generateCustomQuestions,
  isReadyTemplate,
  normalizeNoteContent,
  normalizeSymbolContent,
  templateById,
  type NoteReadingContent,
  type SymbolContent,
} from "@/lib/customGames";

// Create a Game, step 2: the teacher's content for one template, a preview
// of a question, the title and cover. Saves to public.games (template +
// content, no saved questions) and goes to My games. With gameId it edits
// that game instead.
const field: React.CSSProperties = {
  fontSize: "0.95rem",
  padding: "0.45rem 0.65rem",
  borderRadius: radius.button,
  border: `1px solid ${colors.inputBorder}`,
  background: colors.listRowBg,
  fontFamily: "inherit",
  fontWeight: 700,
  direction: "ltr",
};

function Seg<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
      <span style={{ fontWeight: 800, fontSize: "0.9rem", minWidth: 120 }}>{label}</span>
      <div role="radiogroup" aria-label={label} style={{ display: "flex", gap: "0.3rem", background: colors.scoreBoxBg, padding: "0.25rem", borderRadius: radius.pill }}>
        {options.map(([v, l]) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={v === value}
            onClick={() => onPick(v)}
            style={{
              fontSize: "0.82rem",
              fontWeight: 800,
              padding: "0.35rem 0.8rem",
              borderRadius: radius.pill,
              border: "none",
              background: v === value ? colors.orange : "transparent",
              color: v === value ? colors.white : colors.textPrimary,
              cursor: "pointer",
            }}
          >
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}

function NumberRow({ label, value, min, max, unit, onSet }: { label: string; value: number; min: number; max: number; unit: string; onSet: (n: number) => void }) {
  return (
    <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
      <span style={{ fontWeight: 800, fontSize: "0.9rem", minWidth: 120 }}>{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onSet(Math.max(min, Math.min(max, Math.floor(Number(e.target.value)) || min)))}
        style={{ ...field, width: "5rem" }}
      />
      <span style={{ fontSize: "0.8rem", fontWeight: 600, opacity: 0.6 }}>{unit}</span>
    </label>
  );
}

export default function CustomGameEditor({ template, gameId }: { template?: string; gameId?: string }) {
  const router = useRouter();
  const [templateId, setTemplateId] = useState<string | null>(template ?? null);
  const [title, setTitle] = useState("");
  const [cover, setCover] = useState<string | null>(null);
  const [content, setContent] = useState<unknown>(template ? defaultContent(template) : null);
  const [teacherId, setTeacherId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [previewSeed, setPreviewSeed] = useState(0);

  useEffect(() => {
    const supabase = createBrowserSupabaseClient();
    (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        router.push("/accounts/login");
        return;
      }
      const { data: t } = await supabase.from("teachers").select("id").eq("auth_user_id", session.user.id).maybeSingle();
      if (t) setTeacherId(t.id);
      if (gameId) {
        const { data: g } = await supabase
          .from("games")
          .select("id, title, cover_image, template, content, teacher_id")
          .eq("id", gameId)
          .maybeSingle();
        if (!g || !g.template || g.teacher_id !== t?.id) {
          setError("This game can't be edited here.");
        } else {
          setTemplateId(g.template);
          setTitle(g.title);
          setCover(g.cover_image);
          setContent(g.content);
        }
      }
      setLoading(false);
    })();
  }, [gameId, router]);

  const info = templateById(templateId);
  const problem = templateId ? contentProblem(templateId, content) : "Pick a template.";

  const preview = useMemo(() => {
    if (!templateId || problem) return null;
    return generateCustomQuestions(templateId, { ...(content as object), count: 1 })[0] ?? null;
    // previewSeed: "Show another" makes a new one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateId, content, problem, previewSeed]);

  async function save() {
    if (!templateId || !teacherId) return;
    if (!title.trim()) {
      setError("Give your game a title.");
      return;
    }
    if (problem) {
      setError(problem);
      return;
    }
    setError("");
    setBusy(true);
    const supabase = createBrowserSupabaseClient();
    const normalized = templateId === "note_reading" ? normalizeNoteContent(content) : normalizeSymbolContent(content);
    const row = { title: title.trim(), cover_image: cover, template: templateId, content: normalized };
    const { error: e } = gameId
      ? await supabase.from("games").update(row).eq("id", gameId)
      : await supabase.from("games").insert({ ...row, teacher_id: teacherId, questions: [] });
    setBusy(false);
    if (e) {
      setError(e.message);
      return;
    }
    router.push("/games/teacher/my-games");
  }

  const card: React.CSSProperties = {
    width: "100%",
    maxWidth: 820,
    background: colors.white,
    borderRadius: radius.card,
    boxShadow: solidShadow(4, colors.gamesCardShadow),
    padding: "1.1rem 1.25rem",
    boxSizing: "border-box",
  };

  if (loading) return <main style={{ minHeight: "100vh", background: colors.background }} />;

  if (!info || !isReadyTemplate(templateId)) {
    return (
      <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: colors.background, color: colors.textPrimary, padding: "2rem", textAlign: "center" }}>
        <div>
          <h1 style={{ fontSize: "1.6rem", fontWeight: 800 }}>{error || (info ? `${info.title} is coming next` : "Template not found")}</h1>
          <Link href="/games/teacher/create" style={{ color: "inherit", fontWeight: 700 }}>
            ← Choose a template
          </Link>
        </div>
      </main>
    );
  }

  const notes = templateId === "note_reading" ? normalizeNoteContent(content) : null;
  const syms = templateId === "symbol_detective" ? normalizeSymbolContent(content) : null;
  const setNotes = (patch: Partial<NoteReadingContent>) => setContent({ ...normalizeNoteContent(content), ...patch });
  const setSyms = (patch: Partial<SymbolContent>) => setContent({ ...normalizeSymbolContent(content), ...patch });
  const shared = (notes ?? syms)!;
  const setShared = (patch: { count?: number; timeLimit?: number }) => (notes ? setNotes(patch) : setSyms(patch));

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "2rem 1.25rem",
        gap: "1rem",
        background: colors.background,
        color: colors.textPrimary,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
        <span style={{ fontSize: "2rem" }} aria-hidden="true">
          {info.icon}
        </span>
        <h1 style={{ fontSize: "2rem", fontWeight: 800, margin: 0 }}>
          {gameId ? "Edit your game" : `Create a Game: ${info.title}`}
        </h1>
      </div>

      <div style={{ ...card, display: "flex", gap: "0.9rem", alignItems: "flex-start", flexWrap: "wrap" }}>
        <GameCoverPicker value={cover} title={title} teacherId={teacherId} onChange={setCover} />
        <div style={{ flex: 1, minWidth: 220, display: "flex", flexDirection: "column", gap: "0.6rem" }}>
          <input
            type="text"
            placeholder="Game title, e.g. Lines of the treble staff"
            value={title}
            maxLength={80}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="Game title"
            style={{ ...field, fontSize: "1.1rem", padding: "0.6rem 0.8rem" }}
          />
          <div style={{ fontSize: "0.8rem", fontWeight: 600, opacity: 0.65 }}>From {info.from}</div>
        </div>
      </div>

      <div style={{ ...card, display: "flex", flexDirection: "column", gap: "0.9rem" }}>
        <h2 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 900 }}>{notes ? "1. Choose the notes" : "1. Choose the symbols"}</h2>
        {notes && <NotePicker notes={notes.notes} naming={notes.naming} onChange={(n) => setNotes({ notes: n })} />}
        {syms && <SymbolPicker symbols={syms.symbols} names={syms.names} onChange={(s) => setSyms({ symbols: s })} />}
      </div>

      <div style={{ ...card, display: "flex", flexDirection: "column", gap: "0.75rem" }}>
        <h2 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 900 }}>2. Settings</h2>
        {notes && (
          <Seg label="Note names" value={notes.naming} options={[["letters", "C-D-E"], ["solfege", "Do-Re-Mi"]]} onPick={(v) => setNotes({ naming: v })} />
        )}
        {syms && (
          <>
            <Seg label="Students answer" value={syms.ask} options={[["meaning", "What it means"], ["name", "Its name"]]} onPick={(v) => setSyms({ ask: v })} />
            <Seg label="Note names" value={syms.names} options={[["us", "US (quarter note)"], ["uk", "UK (crotchet)"]]} onPick={(v) => setSyms({ names: v })} />
          </>
        )}
        <NumberRow label="Questions" value={shared.count} min={1} max={MAX_COUNT} unit="per round (iPad and Team Battle)" onSet={(n) => setShared({ count: n })} />
        <NumberRow label="Time" value={shared.timeLimit} min={5} max={120} unit="seconds per question" onSet={(n) => setShared({ timeLimit: n })} />
      </div>

      <div style={{ ...card, display: "flex", flexDirection: "column", gap: "0.75rem", alignItems: "center" }}>
        <div style={{ alignSelf: "stretch", display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <h2 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 900, marginRight: "auto" }}>3. Preview</h2>
          {preview && (
            <button
              type="button"
              onClick={() => setPreviewSeed((n) => n + 1)}
              style={{ fontSize: "0.8rem", fontWeight: 800, padding: "0.35rem 0.8rem", borderRadius: radius.pill, border: "none", background: colors.blueBackground, color: colors.blueText, cursor: "pointer" }}
            >
              Show another
            </button>
          )}
        </div>
        {preview ? (
          <div style={{ width: "100%", maxWidth: 460, display: "flex", flexDirection: "column", gap: "0.6rem" }}>
            <div style={{ fontWeight: 800, textAlign: "center" }}>{preview.prompt}</div>
            {preview.mediaType === "note" && <NoteStaff note={preview.note} maxWidth={300} />}
            {preview.mediaType === "symbol" && <SymbolArt id={preview.mediaContent} maxWidth={300} height={130} />}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.45rem" }}>
              {preview.options.map((o, i) => (
                <div
                  key={i}
                  style={{
                    padding: "0.55rem",
                    borderRadius: radius.button,
                    fontWeight: 800,
                    textAlign: "center",
                    background: i === preview.correctIndex ? colors.completedCardBg : colors.scoreBoxBg,
                    border: i === preview.correctIndex ? `2px solid ${colors.greenButton}` : "2px solid transparent",
                  }}
                >
                  {o}
                </div>
              ))}
            </div>
            <div style={{ fontSize: "0.75rem", fontWeight: 600, opacity: 0.6, textAlign: "center" }}>The right answer is green. Students see the answers in a new order each time.</div>
          </div>
        ) : (
          <p style={{ margin: 0, fontWeight: 700, opacity: 0.65 }}>{problem}</p>
        )}
      </div>

      {error && <p style={{ color: colors.coralText, fontWeight: 700, margin: 0 }}>{error}</p>}

      <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap", justifyContent: "center" }}>
        <Link href={gameId ? "/games/teacher/my-games" : "/games/teacher/create"} style={{ fontWeight: 700, color: "inherit", opacity: 0.75 }}>
          {gameId ? "Cancel" : "← Templates"}
        </Link>
        <button
          type="button"
          onClick={save}
          disabled={busy || !teacherId}
          style={{
            fontSize: "1rem",
            fontWeight: 900,
            padding: "0.7rem 1.6rem",
            borderRadius: radius.button,
            border: "none",
            background: colors.orange,
            boxShadow: busy ? "none" : solidShadow(4, colors.orangeShadow),
            color: colors.white,
            cursor: busy ? "default" : "pointer",
            opacity: busy ? 0.7 : 1,
          }}
        >
          {busy ? "Saving…" : gameId ? "Save changes" : "Save to My games"}
        </button>
      </div>
    </main>
  );
}
