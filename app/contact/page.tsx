import Link from "next/link";
import { colors, radius, solidShadow } from "@/lib/theme";

// Where every "Contact us" goes (the Unlock with Ritmo Full card, the plan
// banner) until payments are added. NEXT_PUBLIC_CONTACT_EMAIL sets the
// address; NEXT_PUBLIC_CONTACT_URL can point the buttons somewhere else.

export default function ContactPage() {
  const email = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  return (
    <main style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "1rem", padding: "2rem 1rem", textAlign: "center", background: colors.background, color: colors.textPrimary }}>
      <div style={{ fontSize: "2.5rem" }} aria-hidden="true">
        ✨
      </div>
      <h1 style={{ margin: 0, fontSize: "2rem", fontWeight: 900 }}>Ritmo Full</h1>
      <p style={{ margin: 0, maxWidth: 440, fontWeight: 600, opacity: 0.8, lineHeight: 1.5 }}>
        Every game at every level, Class mode on your projector, as many classes and students as you teach, detailed results and bigger Team Battles.
        Tell us about your class or school and we&apos;ll set you up.
      </p>
      {email ? (
        <a
          href={`mailto:${email}?subject=${encodeURIComponent("Ritmo Full")}`}
          style={{ fontWeight: 900, fontSize: "1.05rem", padding: "0.85rem 1.4rem", borderRadius: radius.button, background: colors.orange, boxShadow: solidShadow(5, colors.orangeShadow), color: colors.white, textDecoration: "none" }}
        >
          Email {email}
        </a>
      ) : (
        <p style={{ margin: 0, fontWeight: 700 }}>Contact details are coming soon.</p>
      )}
      <p dir="rtl" lang="ar" style={{ margin: 0, fontWeight: 600, opacity: 0.75 }}>
        تواصل معنا لتفعيل ريتمو الكامل لصفّك أو مدرستك.
      </p>
      <Link href="/academy/teacher" style={{ color: "inherit", fontWeight: 700 }}>
        ← Back
      </Link>
    </main>
  );
}
