"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { GAMES, SKILLS, SKILL_ORDER, type GameEntry, type SkillArea } from "@/lib/gameRegistry";
import { GamePreview } from "@/components/island/GamePreview";
import { CLASS_MODE_GAMES, CLASS_MODE_OF, classModeHref, type ClassModeGame } from "@/lib/classModeGames";
import { LITTLE_RITMO_GAMES, littleRitmoHref, type LittleRitmoGame } from "@/lib/littleRitmoGames";
import { CURRICULA, STAGE_KEY, YEARS, bandFor, yearName, type CurriculumId } from "@/lib/curriculum";
import { colors, radius, solidShadow } from "@/lib/theme";

// The Game Library: every Ritmo game, from lib/gameRegistry.ts (the same
// list as the students' Music Island), grouped by skill, with search and
// filters. Play demo opens the game's own page; Assign picks a class and
// opens that class's assign section with the game's settings ready
// (app/teacher/classes/[id], ?assign=<generator>), so assigning stays in
// one place. The teacher's own quizzes are under "My games & quizzes".
// "Whole class" also lists the 23 Class Mode games (lib/classModeGames.ts):
// "Play in class" opens /class-mode with the game selected. Student games
// that have a Class Mode version get the same button.
// The year bar (lib/curriculum.ts, public/data/curriculum.json) shows only
// the games for the chosen curriculum and year group; "Show all games" lists
// the rest. The choice is kept in this browser (shared with Class Mode) and,
// with a class picked, on the class. FS1 and FS2 show Little Ritmo.

interface ClassRow {
  id: string;
  name: string;
  curriculum?: string | null;
  year_group?: string | null;
}

interface Stage {
  curriculum: CurriculumId;
  year: string | null;
  classId: string | null;
}

export default function GameLibraryPage() {
  const router = useRouter();
  const [classes, setClasses] = useState<ClassRow[] | null>(null);
  // The shared game row of each generator (Note Reading's demo plays it).
  const [gameIdOf, setGameIdOf] = useState<Record<string, string>>({});
  const [skill, setSkill] = useState<SkillArea | "all">("all");
  const [query, setQuery] = useState("");
  const [assigning, setAssigning] = useState<GameEntry | null>(null);
  const [stage, setStage] = useState<Stage>({ curriculum: "british", year: null, classId: null });
  const [showAll, setShowAll] = useState(false);
  const [saveNote, setSaveNote] = useState("");

  useEffect(() => {
    const supabase = createBrowserSupabaseClient();
    let cancelled = false;
    (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (cancelled) return;
      if (!session) {
        router.push("/accounts/login");
        return;
      }
      const [{ data: classRows }, { data: shared }] = await Promise.all([
        supabase.from("classes").select("id, name, curriculum, year_group").order("created_at", { ascending: false }),
        supabase.from("games").select("id, generator").not("generator", "is", null),
      ]);
      if (cancelled) return;
      setClasses(classRows || []);
      setStage(initialStage(classRows || []));
      const map: Record<string, string> = {};
      for (const g of shared || []) if (g.generator && !map[g.generator]) map[g.generator] = g.id;
      setGameIdOf(map);
    })().catch(() => setClasses([]));
    return () => {
      cancelled = true;
    };
  }, [router]);

  const changeStage = (next: Stage) => {
    setStage(next);
    setShowAll(false);
    setSaveNote("");
    const cls = classes?.find((c) => c.id === next.classId) ?? null;
    try {
      localStorage.setItem(STAGE_KEY, JSON.stringify({ curriculum: next.curriculum, year: next.year, classId: cls?.id ?? null, className: cls?.name ?? null }));
    } catch {}
    if (cls && next.year && (cls.curriculum !== next.curriculum || cls.year_group !== next.year)) {
      createBrowserSupabaseClient()
        .from("classes")
        .update({ curriculum: next.curriculum, year_group: next.year })
        .eq("id", cls.id)
        .then(({ error }) => {
          if (error) return setSaveNote(`Could not save this for ${cls.name}. It is kept on this computer.`);
          setClasses((cs) => cs?.map((c) => (c.id === cls.id ? { ...c, curriculum: next.curriculum, year_group: next.year } : c)) ?? cs);
          setSaveNote(`Saved for ${cls.name}.`);
        });
    }
  };

  const band = bandFor(stage.curriculum, stage.year);
  const filtering = !!band && !showAll;
  const q = query.trim().toLowerCase();
  const visible = useMemo(
    () =>
      GAMES.filter((g) => skill === "all" || g.skill === skill)
        .filter((g) => !filtering || band!.student.includes(g.id))
        .filter((g) => !q || [g.title, g.description, g.teaches, SKILLS[g.skill].label, ...g.levels].some((t) => t.toLowerCase().includes(q))),
    [skill, q, filtering, band]
  );
  const visibleClassMode = useMemo(
    () =>
      skill === "all" || skill === "class"
        ? CLASS_MODE_GAMES.filter((g) => !filtering || band!.classMode.includes(g.key)).filter(
            (g) => !q || [g.title, g.description, g.teaches, g.concept, "class mode", ...g.levels].some((t) => t.toLowerCase().includes(q))
          )
        : [],
    [skill, q, filtering, band]
  );
  const visibleLittle = useMemo(
    () =>
      skill === "all" || skill === "class"
        ? LITTLE_RITMO_GAMES.filter((g) => !filtering || band!.littleRitmo.includes(g.key)).filter(
            (g) => !q || [g.title, g.description, g.teaches, "little ritmo", "eyfs", "fs1", "fs2"].some((t) => t.toLowerCase().includes(q))
          )
        : [],
    [skill, q, filtering, band]
  );
  const hiddenCount = band ? GAMES.length + CLASS_MODE_GAMES.length + LITTLE_RITMO_GAMES.length - band.student.length - band.classMode.length - band.littleRitmo.length : 0;
  const yName = yearName(stage.curriculum, stage.year);

  const demoHref = (g: GameEntry): string | null => {
    if (g.skill === "class") return "/games/teacher/my-games";
    if (g.route) return g.route;
    return g.generator && gameIdOf[g.generator] ? `/games/play/${gameIdOf[g.generator]}` : null;
  };

  return (
    <main style={{ minHeight: "100dvh", background: colors.background, color: colors.textPrimary, padding: "1.25rem 16px 2.5rem" }}>
      <style>{`
        @keyframes lib-bob { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-5px) } }
        @keyframes lib-note { 0% { transform: translate(0, 0); opacity: 0 } 20% { opacity: 1 } 100% { transform: translate(14px, -46px); opacity: 0 } }
        @media (prefers-reduced-motion: reduce) { .lib-anim, .lib-anim * { animation: none !important } }
      `}</style>
      <div style={{ maxWidth: 1240, margin: "0 auto", display: "flex", flexDirection: "column", gap: "1.1rem" }}>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div>
            <Link href="/games/teacher" style={{ color: "inherit", fontWeight: 800, opacity: 0.6, textDecoration: "none" }}>
              ← Games dashboard
            </Link>
            <h1 style={{ margin: "0.2rem 0 0", fontSize: "2rem", fontWeight: 900 }}>Game Library</h1>
            <p style={{ margin: "0.2rem 0 0", fontWeight: 600, opacity: 0.7 }}>Every Ritmo game, ready to demo in class or assign as homework.</p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {/* Class Mode: whole-class games on one screen (public/class-mode.html). */}
            <a href="/class-mode" style={classMode}>
              🏫 Class Mode
            </a>
            <Link href="/games/teacher/my-games" style={secondary}>
              My games &amp; quizzes
            </Link>
            <Link href="/games/teacher/create" style={primary}>
              + Create a Game
            </Link>
            <Link href="/games/teacher/create-game" style={primary}>
              + Create a Quiz
            </Link>
          </div>
        </div>

        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <label style={{ flex: "1 1 260px", display: "flex", alignItems: "center", gap: 8, background: colors.white, borderRadius: 14, border: `2px solid ${colors.neutralGray}`, padding: "0 0.9rem" }}>
            <span aria-hidden="true">🔍</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search games, skills, topics…"
              aria-label="Search games"
              style={{ flex: 1, border: "none", outline: "none", background: "transparent", fontSize: "1rem", fontWeight: 700, padding: "0.65rem 0", minWidth: 0, color: colors.textPrimary }}
            />
          </label>
          <div role="radiogroup" aria-label="Skill" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {(["all", ...SKILL_ORDER] as const).map((k) => {
              const on = skill === k;
              return (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setSkill(k)}
                  style={{
                    padding: "0.45rem 0.85rem",
                    minHeight: 40,
                    borderRadius: 999,
                    fontWeight: 800,
                    fontSize: 14,
                    border: `2px solid ${on ? colors.blueText : colors.neutralGray}`,
                    background: on ? colors.blueBackground : colors.white,
                    color: on ? colors.blueText : colors.textPrimary,
                    cursor: "pointer",
                  }}
                >
                  {k === "all" ? "All" : SKILLS[k].label}
                </button>
              );
            })}
          </div>
        </div>

        <YearBar stage={stage} classes={classes} onChange={changeStage} note={saveNote} />

        {visible.length === 0 && visibleClassMode.length === 0 && visibleLittle.length === 0 && <p style={{ fontWeight: 700, opacity: 0.6, textAlign: "center" }}>No games match &ldquo;{query}&rdquo;.</p>}

        {SKILL_ORDER.map((k) => {
          const gs = visible.filter((g) => g.skill === k);
          const cm = k === "class" ? visibleClassMode : [];
          const lr = k === "class" ? visibleLittle : [];
          if (gs.length === 0 && cm.length === 0 && lr.length === 0) return null;
          return (
            <section key={k} aria-labelledby={`skill-${k}`} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <h2 id={`skill-${k}`} style={{ margin: 0, fontSize: "1.3rem", fontWeight: 900 }}>
                {SKILLS[k].label} <span style={{ fontWeight: 700, fontSize: "0.95rem", opacity: 0.55 }}>· {SKILLS[k].blurb}</span>
              </h2>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 230px), 1fr))", gap: 14 }}>
                {gs.map((g) => (
                  <Card key={g.id} g={g} demo={demoHref(g)} onAssign={() => setAssigning(g)} />
                ))}
                {lr.map((g) => (
                  <LittleRitmoCard key={`lr-${g.key}`} g={g} />
                ))}
                {cm.map((g) => (
                  <ClassModeCard key={`cm-${g.key}`} g={g} />
                ))}
              </div>
              {k !== "class" && !q && !filtering && (
                <div style={{ alignSelf: "flex-start", border: `2px dashed ${colors.neutralGray}`, borderRadius: 999, padding: "0.25rem 0.8rem", fontWeight: 800, fontSize: 13, opacity: 0.6 }}>
                  More {SKILLS[k].label.toLowerCase()} games coming soon
                </div>
              )}
            </section>
          );
        })}

        {band && hiddenCount > 0 && (
          <button type="button" onClick={() => setShowAll((v) => !v)} style={showAllBtn}>
            {showAll ? `Show only the ${yName} games` : `Show all games (${hiddenCount} more)`}
          </button>
        )}
      </div>

      {assigning && <AssignDialog game={assigning} classes={classes} onClose={() => setAssigning(null)} />}
    </main>
  );
}

function Card({ g, demo, onAssign }: { g: GameEntry; demo: string | null; onAssign: () => void }) {
  const chip: React.CSSProperties = { padding: "0.15rem 0.55rem", borderRadius: 999, background: "#F3EFE6", fontWeight: 800, fontSize: 12.5 };
  const isClass = g.skill === "class";
  return (
    <article style={{ background: colors.white, borderRadius: radius.card, boxShadow: solidShadow(4, colors.rosterCardShadow), overflow: "hidden", display: "flex", flexDirection: "column" }}>
      <GamePreview game={g} height={118} />
      <div style={{ padding: "0.8rem 0.9rem 0.9rem", display: "flex", flexDirection: "column", gap: 7, flex: 1 }}>
        <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 900, display: "flex", alignItems: "center", gap: 6 }}>
          {g.title}
          {g.isNew && <span style={{ background: "#FF6B8A", color: "#FFFFFF", fontWeight: 900, fontSize: 11, padding: "0.1rem 0.45rem", borderRadius: 999 }}>New</span>}
        </h3>
        <p style={{ margin: 0, fontWeight: 600, opacity: 0.75, lineHeight: 1.35, fontSize: "0.92rem" }}>{g.description}</p>
        <p style={{ margin: 0, fontWeight: 600, fontSize: "0.85rem", lineHeight: 1.35 }}>
          <b>Teaches:</b> <span style={{ opacity: 0.8 }}>{g.teaches}</span>
        </p>
        <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
          <span style={{ ...chip, background: colors.blueBackground, color: colors.blueText }}>{g.levels.join(" · ")}</span>
          <span style={chip}>Ages {g.ages[0]}–{g.ages[1]}</span>
          <span style={chip}>
            {g.roundLength} · ~{g.minutes} min
          </span>
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: "auto", paddingTop: 6, flexWrap: "wrap" }}>
          {demo ? (
            <Link href={demo} style={{ ...secondary, flex: 1, textAlign: "center", padding: "0.55rem 0.4rem" }}>
              {isClass ? "Pick a quiz" : "▶ Play demo"}
            </Link>
          ) : (
            <span style={{ ...secondary, flex: 1, textAlign: "center", padding: "0.55rem 0.4rem", opacity: 0.5 }}>▶ Play demo</span>
          )}
          {isClass ? (
            <Link href="/games/teacher/my-games" style={{ ...primary, flex: 1, textAlign: "center", padding: "0.6rem 0.4rem" }}>
              Host a battle
            </Link>
          ) : g.generator ? (
            <button type="button" onClick={onAssign} style={{ ...primary, flex: 1, padding: "0.6rem 0.4rem" }}>
              Assign
            </button>
          ) : (
            <span title="This game can't be assigned to a class yet" style={{ ...primary, flex: 1, textAlign: "center", padding: "0.6rem 0.4rem", background: colors.neutralGray, boxShadow: "none", color: colors.textPrimary, opacity: 0.7, fontSize: 13 }}>
              Assign soon
            </span>
          )}
          {CLASS_MODE_OF[g.id] && (
            <a href={classModeHref(CLASS_MODE_OF[g.id])} style={{ ...inClass, flex: "1 1 100%", textAlign: "center", padding: "0.55rem 0.4rem" }}>
              🏫 Play in class
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

// A Class Mode game: projector game for the whole class (public/class-mode.html).
function ClassModeCard({ g }: { g: ClassModeGame }) {
  const chip: React.CSSProperties = { padding: "0.15rem 0.55rem", borderRadius: 999, background: "#F3EFE6", fontWeight: 800, fontSize: 12.5 };
  return (
    <article style={{ background: colors.white, borderRadius: radius.card, boxShadow: solidShadow(4, colors.rosterCardShadow), overflow: "hidden", display: "flex", flexDirection: "column" }}>
      <div aria-hidden="true" style={{ height: 118, background: g.color, display: "grid", placeItems: "center", position: "relative" }}>
        {/* a projector screen with the game's sign on it */}
        <div style={{ width: 132, height: 82, borderRadius: 10, background: colors.white, boxShadow: "0 4px 0 rgba(43,39,69,0.12)", display: "grid", placeItems: "center", fontSize: 46, lineHeight: 1 }}>{g.emoji}</div>
        <span style={{ position: "absolute", left: 10, top: 9, background: "#3D63E0", color: colors.white, fontWeight: 900, fontSize: 11, padding: "0.12rem 0.5rem", borderRadius: 999 }}>Class Mode</span>
      </div>
      <div style={{ padding: "0.8rem 0.9rem 0.9rem", display: "flex", flexDirection: "column", gap: 7, flex: 1 }}>
        <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 900 }}>{g.title}</h3>
        <p style={{ margin: 0, fontWeight: 600, opacity: 0.75, lineHeight: 1.35, fontSize: "0.92rem" }}>{g.description}</p>
        <p style={{ margin: 0, fontWeight: 600, fontSize: "0.85rem", lineHeight: 1.35 }}>
          <b>Teaches:</b> <span style={{ opacity: 0.8 }}>{g.teaches}</span>
        </p>
        <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
          <span style={{ ...chip, background: colors.blueBackground, color: colors.blueText }}>{g.levels.join(" · ")}</span>
          <span style={chip}>Projector · body movement</span>
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: "auto", paddingTop: 6 }}>
          <a href={classModeHref(g.key)} style={{ ...inClass, flex: 1, textAlign: "center", padding: "0.6rem 0.4rem" }}>
            🏫 Play in class
          </a>
        </div>
      </div>
    </article>
  );
}

// A Little Ritmo game: Class Mode for FS1 and FS2 (public/little-ritmo.html).
function LittleRitmoCard({ g }: { g: LittleRitmoGame }) {
  const chip: React.CSSProperties = { padding: "0.15rem 0.55rem", borderRadius: 999, background: "#F3EFE6", fontWeight: 800, fontSize: 12.5 };
  return (
    <article style={{ background: colors.white, borderRadius: radius.card, boxShadow: solidShadow(4, colors.rosterCardShadow), overflow: "hidden", display: "flex", flexDirection: "column" }}>
      <div aria-hidden="true" style={{ height: 118, background: g.color, display: "grid", placeItems: "center", position: "relative" }}>
        <div style={{ width: 132, height: 82, borderRadius: 10, background: colors.white, boxShadow: "0 4px 0 rgba(43,39,69,0.12)", display: "grid", placeItems: "center", fontSize: 46, lineHeight: 1 }}>{g.emoji}</div>
        <span style={{ position: "absolute", left: 10, top: 9, background: "#E8590C", color: colors.white, fontWeight: 900, fontSize: 11, padding: "0.12rem 0.5rem", borderRadius: 999 }}>Little Ritmo</span>
      </div>
      <div style={{ padding: "0.8rem 0.9rem 0.9rem", display: "flex", flexDirection: "column", gap: 7, flex: 1 }}>
        <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 900 }}>{g.title}</h3>
        <p style={{ margin: 0, fontWeight: 600, opacity: 0.75, lineHeight: 1.35, fontSize: "0.92rem" }}>{g.description}</p>
        <p style={{ margin: 0, fontWeight: 600, fontSize: "0.85rem", lineHeight: 1.35 }}>
          <b>Teaches:</b> <span style={{ opacity: 0.8 }}>{g.teaches}</span>
        </p>
        <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
          <span style={{ ...chip, background: colors.blueBackground, color: colors.blueText }}>FS1 · FS2</span>
          <span style={chip}>Projector · whole body · ~5 min</span>
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: "auto", paddingTop: 6 }}>
          <a href={littleRitmoHref(g.key)} style={{ ...inClass, background: "#E8590C", boxShadow: "0 4px 0 #A63F08", flex: 1, textAlign: "center", padding: "0.6rem 0.4rem" }}>
            🏫 Play in class
          </a>
        </div>
      </div>
    </article>
  );
}

// The choice kept in this browser (shared with Class Mode); a class's own
// saved year wins.
function initialStage(classes: ClassRow[]): Stage {
  let s: Partial<Stage> = {};
  try {
    s = JSON.parse(localStorage.getItem(STAGE_KEY) || "{}") || {};
  } catch {}
  const cls = classes.find((c) => c.id === s.classId) ?? null;
  const curriculum = (cls?.year_group ? cls.curriculum : s.curriculum) as CurriculumId | undefined;
  const year = cls?.year_group ?? s.year ?? null;
  const c = CURRICULA.find((x) => x.id === curriculum && x.ready);
  if (!c) return { curriculum: "british", year: null, classId: cls?.id ?? null };
  return { curriculum: c.id, year: YEARS[c.id]?.some((y) => y.id === year) ? year : null, classId: cls?.id ?? null };
}

// Curriculum · Year group · Class.
function YearBar({ stage, classes, onChange, note }: { stage: Stage; classes: ClassRow[] | null; onChange: (s: Stage) => void; note: string }) {
  const sel: React.CSSProperties = { fontWeight: 800, fontSize: 15, padding: "0.45rem 0.6rem", minHeight: 40, borderRadius: 12, border: `2px solid ${colors.neutralGray}`, background: colors.white, color: colors.textPrimary };
  const lab: React.CSSProperties = { display: "flex", alignItems: "center", gap: 6, fontWeight: 800, fontSize: 14 };
  const years = YEARS[stage.curriculum] ?? [];
  return (
    <section aria-label="Curriculum and year group" style={{ background: colors.white, borderRadius: 18, padding: "0.8rem 1rem", display: "flex", flexDirection: "column", gap: 10, boxShadow: solidShadow(3, colors.rosterCardShadow) }}>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center" }}>
        <label style={lab}>
          Curriculum
          <select value={stage.curriculum} onChange={(e) => onChange({ ...stage, curriculum: e.target.value as CurriculumId, year: null })} style={sel}>
            {CURRICULA.map((c) => (
              <option key={c.id} value={c.id} disabled={!c.ready}>
                {c.name}
                {c.ready ? "" : " (coming soon)"}
              </option>
            ))}
          </select>
        </label>
        {classes && classes.length > 0 && (
          <label style={lab}>
            Class
            <select
              value={stage.classId ?? ""}
              onChange={(e) => {
                const cls = classes.find((c) => c.id === e.target.value) ?? null;
                const saved = cls?.year_group && CURRICULA.some((c) => c.id === cls.curriculum && c.ready);
                onChange(saved ? { curriculum: cls!.curriculum as CurriculumId, year: cls!.year_group!, classId: cls!.id } : { ...stage, classId: cls?.id ?? null });
              }}
              style={sel}
            >
              <option value="">No class</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.year_group ? ` · ${yearName(c.curriculum, c.year_group) ?? c.year_group}` : ""}
                </option>
              ))}
            </select>
          </label>
        )}
        {note && (
          <span role="status" style={{ fontWeight: 800, fontSize: 13, opacity: 0.7 }}>
            {note}
          </span>
        )}
      </div>
      <div role="radiogroup" aria-label="Year group" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {[{ id: null as string | null, name: "All years", ages: "" }, ...years].map((y) => {
          const on = stage.year === y.id;
          return (
            <button
              key={y.id ?? "all"}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange({ ...stage, year: y.id })}
              title={y.ages ? `Ages ${y.ages}` : undefined}
              style={{
                padding: "0.45rem 0.85rem",
                minHeight: 40,
                borderRadius: 999,
                fontWeight: 800,
                fontSize: 14,
                border: `2px solid ${on ? "#3D63E0" : colors.neutralGray}`,
                background: on ? "#3D63E0" : colors.white,
                color: on ? colors.white : colors.textPrimary,
                cursor: "pointer",
              }}
            >
              {y.name}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function AssignDialog({ game, classes, onClose }: { game: GameEntry; classes: ClassRow[] | null; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={`Assign ${game.title}`} onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(43,39,69,0.45)", display: "grid", placeItems: "center", padding: 16, zIndex: 20 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: colors.background, borderRadius: 20, padding: "1.2rem 1.3rem", width: "min(420px, 100%)", maxHeight: "90dvh", overflowY: "auto", display: "flex", flexDirection: "column", gap: 10, boxShadow: "0 6px 0 rgba(0,0,0,0.15)" }}>
        <h2 style={{ margin: 0, fontSize: "1.35rem", fontWeight: 900 }}>Assign {game.title}</h2>
        <p style={{ margin: 0, fontWeight: 600, opacity: 0.7 }}>Choose a class. You&apos;ll pick the level and settings there.</p>
        {classes === null && <p style={{ fontWeight: 700, opacity: 0.6 }}>Loading your classes…</p>}
        {classes?.length === 0 && (
          <p style={{ fontWeight: 700 }}>
            No classes yet.{" "}
            <Link href="/teacher/classes" style={{ color: colors.blueText }}>
              Create a class
            </Link>{" "}
            first.
          </p>
        )}
        {classes?.map((c) => (
          <Link
            key={c.id}
            href={`/teacher/classes/${c.id}?assign=${encodeURIComponent(game.generator ?? "")}`}
            style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.75rem 0.9rem", minHeight: 48, borderRadius: 14, background: colors.white, border: `2px solid ${colors.neutralGray}`, color: colors.textPrimary, fontWeight: 800, textDecoration: "none" }}
          >
            {c.name} <span aria-hidden="true">→</span>
          </Link>
        ))}
        <button type="button" onClick={onClose} style={{ ...secondary, marginTop: 4 }}>
          Cancel
        </button>
      </div>
    </div>
  );
}

const classMode: React.CSSProperties = {
  fontWeight: 900,
  fontSize: 15,
  padding: "0.65rem 1rem",
  borderRadius: 14,
  background: "#3D63E0",
  boxShadow: "0 4px 0 #2A44A8",
  color: colors.white,
  textDecoration: "none",
  whiteSpace: "nowrap",
};

const inClass: React.CSSProperties = { ...classMode, fontSize: 15, boxSizing: "border-box" };

const showAllBtn: React.CSSProperties = {
  alignSelf: "center",
  background: "none",
  border: "none",
  color: colors.blueText,
  fontWeight: 900,
  fontSize: 15,
  textDecoration: "underline",
  textUnderlineOffset: 3,
  minHeight: 44,
  cursor: "pointer",
};

const primary: React.CSSProperties = {
  fontWeight: 900,
  fontSize: 15,
  padding: "0.65rem 1rem",
  borderRadius: 14,
  border: "none",
  background: colors.greenButton,
  boxShadow: `0 4px 0 ${colors.greenButtonShadow}`,
  color: colors.white,
  cursor: "pointer",
  textDecoration: "none",
  whiteSpace: "nowrap",
  boxSizing: "border-box",
};
const secondary: React.CSSProperties = {
  fontWeight: 800,
  fontSize: 15,
  padding: "0.6rem 1rem",
  borderRadius: 14,
  border: `2px solid ${colors.neutralGray}`,
  background: colors.white,
  color: colors.textPrimary,
  cursor: "pointer",
  textDecoration: "none",
  whiteSpace: "nowrap",
  boxSizing: "border-box",
};
