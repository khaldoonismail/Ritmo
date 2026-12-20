import Link from "next/link";
import { colors, radius, solidShadow } from "@/lib/theme";
import { TEMPLATES } from "@/lib/customGames";

// Create a Game, step 1: pick one of Ritmo's games as a template. The
// teacher then fills it with their own content (create/[template]).
export default function CreateGameTemplatesPage() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "2rem",
        gap: "1rem",
        background: colors.background,
        color: colors.textPrimary,
      }}
    >
      <h1 style={{ fontSize: "2rem", fontWeight: 800, margin: 0 }}>Create a Game</h1>
      <p style={{ fontSize: "1.05rem", fontWeight: 600, opacity: 0.7, margin: 0, textAlign: "center", maxWidth: 560 }}>
        Start from one of Ritmo&apos;s games and fill it with your own content. Then play it in Class Mode, set it as iPad
        practice or homework, or run it as a Team Battle.
      </p>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(250px, 1fr))",
          gap: "1rem",
          width: "100%",
          maxWidth: 900,
          marginTop: "0.5rem",
        }}
      >
        {TEMPLATES.map((t) => {
          const card = (
            <div
              style={{
                height: "100%",
                display: "flex",
                flexDirection: "column",
                gap: "0.5rem",
                padding: "1.1rem 1.2rem",
                borderRadius: radius.card,
                background: t.ready ? colors.white : colors.notStartedCardBg,
                boxShadow: solidShadow(5, t.ready ? colors.gamesCardShadow : colors.notStartedCardShadow),
                opacity: t.ready ? 1 : 0.75,
                color: colors.textPrimary,
                boxSizing: "border-box",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
                <span style={{ fontSize: "1.8rem", lineHeight: 1 }} aria-hidden="true">
                  {t.icon}
                </span>
                <span style={{ fontSize: "1.2rem", fontWeight: 900 }}>{t.title}</span>
                {!t.ready && (
                  <span
                    style={{
                      marginLeft: "auto",
                      fontSize: "0.7rem",
                      fontWeight: 800,
                      padding: "0.2rem 0.55rem",
                      borderRadius: radius.pill,
                      background: colors.inProgressCardBg,
                      color: colors.classesText,
                    }}
                  >
                    Coming next
                  </span>
                )}
              </div>
              <div style={{ fontSize: "0.9rem", fontWeight: 600, lineHeight: 1.4 }}>{t.blurb}</div>
              <div style={{ fontSize: "0.75rem", fontWeight: 700, opacity: 0.55 }}>From {t.from}</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem", marginTop: "auto", paddingTop: "0.3rem" }}>
                {(
                  [
                    ["classMode", "Class Mode"],
                    ["ipad", "iPad"],
                    ["teamBattle", "Team Battle"],
                  ] as const
                ).map(([k, label]) => (
                  <span
                    key={k}
                    style={{
                      fontSize: "0.7rem",
                      fontWeight: 800,
                      padding: "0.2rem 0.55rem",
                      borderRadius: radius.pill,
                      background: t.ways[k] ? colors.completedCardBg : colors.scoreBoxBg,
                      color: t.ways[k] ? colors.lessonsText : colors.textPrimary,
                      opacity: t.ways[k] ? 1 : 0.45,
                      textDecoration: t.ways[k] ? "none" : "line-through",
                    }}
                  >
                    {label}
                  </span>
                ))}
              </div>
            </div>
          );
          return t.ready ? (
            <Link key={t.id} href={`/games/teacher/create/${t.id}`} style={{ textDecoration: "none" }} aria-label={`Create a ${t.title} game`}>
              {card}
            </Link>
          ) : (
            <div key={t.id} title="This template is coming next">
              {card}
            </div>
          );
        })}
      </div>

      <div style={{ display: "flex", gap: "1.25rem", marginTop: "0.75rem", flexWrap: "wrap", justifyContent: "center" }}>
        <Link href="/games/teacher/create-game" style={{ fontSize: "0.9rem", fontWeight: 700, color: "inherit", textDecoration: "underline", opacity: 0.75 }}>
          Make a quiz instead (Create a Quiz)
        </Link>
        <Link href="/games/teacher" style={{ fontSize: "0.9rem", fontWeight: 700, color: "inherit", textDecoration: "underline", opacity: 0.75 }}>
          ← Games Dashboard
        </Link>
      </div>
    </main>
  );
}
