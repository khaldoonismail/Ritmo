"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { colors, radius, solidShadow } from "@/lib/theme";
import { countryByCode, DEFAULT_COUNTRY } from "@/lib/countries";
import { toE164 } from "@/lib/auth/rules";
import { ConsentBoxes, PhoneField } from "@/components/auth/PhoneField";
import { inputStyle } from "@/components/auth/AuthParts";
import PlanBanner from "@/components/plans/PlanBanner";

// Account settings: the plan, contact details and consents (all optional,
// saved straight to the teacher's own row — RLS allows only their own), and
// an optional password (sign-in works without one: email codes).

interface TeacherInfo {
  id: string;
  name: string;
  email: string;
  phone_e164: string | null;
  phone_country: string | null;
  consent_contact: boolean;
  consent_marketing: boolean;
}

const card: CSSProperties = {
  width: "100%",
  maxWidth: 480,
  background: colors.white,
  borderRadius: radius.card,
  boxShadow: solidShadow(4, colors.gamesCardShadow),
  padding: "1.25rem",
  textAlign: "left",
  display: "flex",
  flexDirection: "column",
  gap: "0.9rem",
  boxSizing: "border-box",
};

const saveButton = (busy: boolean): CSSProperties => ({
  alignSelf: "flex-start",
  fontSize: "0.92rem",
  fontWeight: 800,
  padding: "0.6rem 1.1rem",
  borderRadius: radius.button,
  border: "none",
  background: colors.blueText,
  color: colors.white,
  cursor: busy ? "default" : "pointer",
  opacity: busy ? 0.7 : 1,
});

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <div style={{ fontSize: "0.75rem", fontWeight: 700, opacity: 0.6 }}>{label}</div>
      <div style={{ fontSize: "1rem", fontWeight: 700 }}>{children}</div>
    </div>
  );
}

// "+971501234567" with country AE → "501234567" (the part after +971).
function nationalPart(e164: string | null, country: string): string {
  if (!e164) return "";
  const dial = countryByCode(country).dial;
  return e164.startsWith(`+${dial}`) ? e164.slice(dial.length + 1) : e164;
}

export default function SettingsPage() {
  const [teacher, setTeacher] = useState<TeacherInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [country, setCountry] = useState(DEFAULT_COUNTRY);
  const [phone, setPhone] = useState("");
  const [contact, setContact] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [contactMsg, setContactMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordMsg, setPasswordMsg] = useState("");

  useEffect(() => {
    const supabase = createBrowserSupabaseClient();
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) {
        setLoading(false);
        return;
      }
      // Email, phone and consents are private columns: read through
      // my_teacher_contact() (migration 0036), not the table.
      const { data } = await supabase.rpc("my_teacher_contact");
      if (data) {
        setTeacher(data);
        const c = data.phone_country || DEFAULT_COUNTRY;
        setCountry(c);
        setPhone(nationalPart(data.phone_e164, c));
        setContact(data.consent_contact);
        setMarketing(data.consent_marketing);
      }
      setLoading(false);
    });
  }, []);

  async function saveContact() {
    if (!teacher) return;
    setContactMsg("");
    let e164: string | null = null;
    if (phone.trim()) {
      e164 = toE164(countryByCode(country).dial, phone);
      if (!e164) {
        setContactMsg("That phone number doesn't look right. Check it, or leave it empty.");
        return;
      }
    }
    setBusy(true);
    const supabase = createBrowserSupabaseClient();
    const { error } = await supabase
      .from("teachers")
      .update({ phone_e164: e164, phone_country: e164 ? country : null, consent_contact: contact, consent_marketing: marketing })
      .eq("id", teacher.id);
    setBusy(false);
    setContactMsg(error ? "Couldn't save. Please try again." : "Saved.");
  }

  async function savePassword() {
    setPasswordMsg("");
    if (password.length < 8) {
      setPasswordMsg("Use at least 8 characters.");
      return;
    }
    setBusy(true);
    const { error } = await createBrowserSupabaseClient().auth.updateUser({ password });
    setBusy(false);
    setPassword("");
    setPasswordMsg(error ? error.message : "Password saved. You can still sign in with an email code any time.");
  }

  return (
    <main style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", padding: "2rem", gap: "1.25rem", background: colors.background, color: colors.textPrimary }}>
      <h1 style={{ fontSize: "2rem", fontWeight: 800, margin: 0 }}>Settings</h1>

      <div style={{ width: "100%", maxWidth: 480 }}>
        <PlanBanner compact />
      </div>

      <div style={card}>
        <div style={{ fontWeight: 800, fontSize: "1.05rem" }}>Account</div>
        {loading ? (
          <p style={{ margin: 0, opacity: 0.7 }}>Loading…</p>
        ) : teacher ? (
          <>
            <Field label="Name">{teacher.name}</Field>
            <Field label="Email">{teacher.email}</Field>
          </>
        ) : (
          <p style={{ margin: 0, opacity: 0.7 }}>Sign in to view your account.</p>
        )}
      </div>

      {teacher && (
        <div style={card}>
          <div style={{ fontWeight: 800, fontSize: "1.05rem" }}>Phone and messages</div>
          <PhoneField country={country} number={phone} onCountry={setCountry} onNumber={setPhone} />
          <ConsentBoxes contact={contact} marketing={marketing} onContact={setContact} onMarketing={setMarketing} />
          {contactMsg && <p style={{ margin: 0, fontWeight: 700, fontSize: "0.88rem" }}>{contactMsg}</p>}
          <button type="button" onClick={saveContact} disabled={busy} style={saveButton(busy)}>
            Save
          </button>
        </div>
      )}

      {teacher && (
        <div style={card}>
          <div style={{ fontWeight: 800, fontSize: "1.05rem" }}>Password (optional)</div>
          <p style={{ margin: 0, fontWeight: 600, fontSize: "0.88rem", opacity: 0.75 }}>
            You don&apos;t need a password: we email you a code to sign in. If you like, set one too. On a new device we&apos;ll still email a code.
          </p>
          <input type="password" autoComplete="new-password" placeholder="New password" value={password} onChange={(e) => setPassword(e.target.value)} style={inputStyle} />
          {passwordMsg && <p style={{ margin: 0, fontWeight: 700, fontSize: "0.88rem" }}>{passwordMsg}</p>}
          <button type="button" onClick={savePassword} disabled={busy} style={saveButton(busy)}>
            Save password
          </button>
        </div>
      )}

      {teacher && (
        <Link href="/academy/teacher/devices" style={{ fontWeight: 800, color: colors.blueText }}>
          My devices →
        </Link>
      )}
    </main>
  );
}
