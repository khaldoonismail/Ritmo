"use client";

import { useEffect, useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { templateById } from "@/lib/customGames";
import { colors, radius, solidShadow } from "@/lib/theme";

interface Play {
  id: string;
  game_title: string;
  template: string;
  rounds: number;
  team_scores: { name: string; score: number }[];
  played_at: string;
  classes: { name: string } | { name: string }[] | null;
}

// The teacher's own games played in Class Mode (class_mode_plays,
// 0034_custom_games.sql): whole-class results with each team's score.
export default function ClassModePlays() {
  const [plays, setPlays] = useState<Play[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const supabase = createBrowserSupabaseClient();
    supabase
      .from("class_mode_plays")
      .select("id, game_title, template, rounds, team_scores, played_at, classes(name)")
      .order("played_at", { ascending: false })
      .limit(50)
      .then(({ data, error: e }) => {
        if (e) setError(e.message);
        else setPlays((data as unknown as Play[]) || []);
      });
  }, []);

  const card: React.CSSProperties = {
    width: "100%",
    maxWidth: 820,
    background: colors.white,
    borderRadius: radius.card,
    boxShadow: solidShadow(4, colors.gamesCardShadow),
    padding: "1rem 1.25rem",
    boxSizing: "border-box",
  };

  return (
    <section style={card}>
      <h2 style={{ margin: "0 0 0.3rem", fontSize: "1.2rem", fontWeight: 900 }}>Class Mode games</h2>
      <p style={{ margin: "0 0 0.8rem", fontSize: "0.85rem", fontWeight: 600, opacity: 0.65 }}>
        Your own games played on the projector, for the whole class. Class Mode doesn&apos;t know who is playing, so these are team
        scores, not student scores.
      </p>
      {error && <p style={{ color: colors.coralText, fontWeight: 700 }}>{error}</p>}
      {plays === null && !error && <p style={{ opacity: 0.6, fontWeight: 600 }}>Loading…</p>}
      {plays?.length === 0 && (
        <p style={{ opacity: 0.6, fontWeight: 600, margin: 0 }}>
          None yet. Open one of your games from My games with &quot;Class Mode&quot;, choose the class, and play to the end.
        </p>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
        {plays?.map((p) => {
          const cls = Array.isArray(p.classes) ? p.classes[0]?.name : p.classes?.name;
          const top = Math.max(0, ...p.team_scores.map((t) => t.score));
          return (
            <div key={p.id} style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem 1rem", alignItems: "center", padding: "0.6rem 0.75rem", borderRadius: radius.iconSquare, background: colors.listRowBg }}>
              <div style={{ minWidth: 200, flex: 1 }}>
                <div style={{ fontWeight: 800 }}>
                  {templateById(p.template)?.icon} {p.game_title}
                </div>
                <div style={{ fontSize: "0.75rem", fontWeight: 600, opacity: 0.6 }}>
                  {new Date(p.played_at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })} · {cls ?? "No class chosen"} · {p.rounds} round{p.rounds === 1 ? "" : "s"}
                </div>
              </div>
              <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
                {p.team_scores.map((t, i) => (
                  <span
                    key={i}
                    style={{
                      fontSize: "0.8rem",
                      fontWeight: 800,
                      padding: "0.25rem 0.6rem",
                      borderRadius: radius.pill,
                      background: t.score === top && top > 0 ? colors.completedCardBg : colors.scoreBoxBg,
                      color: t.score === top && top > 0 ? colors.lessonsText : colors.textPrimary,
                    }}
                  >
                    {t.score === top && top > 0 ? "🏆 " : ""}
                    {t.name}: {t.score}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
