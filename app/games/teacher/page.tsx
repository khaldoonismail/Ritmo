import Link from "next/link";
import { colors, radius, solidShadow } from "@/lib/theme";

// Create a Game (a teacher's own game from one of Ritmo's games) and Create
// a Quiz (the quiz builder) are the two big buttons; the rest below.
const createButtons = [
  { label: "Create a Game", sub: "Start from a Ritmo game and add your own notes or symbols", href: "/games/teacher/create", icon: "🎮" },
  { label: "Create a Quiz", sub: "Your own questions with text, pictures, video or sound", href: "/games/teacher/create-game", icon: "📝" },
];
const sections = [
  { label: "Game Library", href: "/games/teacher/library" },
  { label: "My Games & Quizzes", href: "/games/teacher/my-games" },
];

export default function GamesTeacherDashboard() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "1rem",
        textAlign: "center",
        padding: "2rem",
        background: colors.background,
        color: colors.textPrimary,
      }}
    >
      <h1 style={{ fontSize: "2rem", fontWeight: 800, margin: 0 }}>
        Games Dashboard
      </h1>
      <p style={{ fontSize: "1.05rem", fontWeight: 600, opacity: 0.7, margin: 0 }}>
        Make your own games and quizzes for your students
      </p>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          gap: "1rem",
          width: "100%",
          maxWidth: "640px",
          marginTop: "1rem",
        }}
      >
        {createButtons.map((b) => (
          <Link
            key={b.href}
            href={b.href}
            style={{
              flex: "1 1 260px",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "0.35rem",
              padding: "1.2rem 1rem",
              borderRadius: radius.card,
              background: colors.orange,
              boxShadow: solidShadow(6, colors.orangeShadow),
              color: colors.white,
              textDecoration: "none",
            }}
          >
            <span style={{ fontSize: "2rem", lineHeight: 1 }} aria-hidden="true">
              {b.icon}
            </span>
            <span style={{ fontSize: "1.3rem", fontWeight: 900 }}>{b.label}</span>
            <span style={{ fontSize: "0.85rem", fontWeight: 700, opacity: 0.92 }}>{b.sub}</span>
          </Link>
        ))}
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "0.85rem",
          width: "100%",
          maxWidth: "320px",
          marginTop: "1rem",
        }}
      >
        {sections.map((s) => (
          <Link
            key={s.href}
            href={s.href}
            style={{
              fontSize: "1rem",
              fontWeight: 800,
              padding: "0.85rem 1rem",
              borderRadius: radius.button,
              background: colors.blueBackground,
              boxShadow: solidShadow(5, colors.gamesCardShadow),
              color: colors.blueText,
              textDecoration: "none",
            }}
          >
            {s.label}
          </Link>
        ))}
      </div>

      <Link
        href="/academy/teacher"
        style={{
          fontSize: "0.9rem",
          fontWeight: 700,
          opacity: 0.7,
          color: "inherit",
          textDecoration: "underline",
          marginTop: "0.5rem",
        }}
      >
        Go to Academy Dashboard →
      </Link>
    </main>
  );
}
