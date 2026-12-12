"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { colors, radius, solidShadow } from "@/lib/theme";
import { CONTACT_URL, daysLeft, trialStage, type PlanInfo } from "@/lib/plans";
import { refreshPlan, usePlan } from "@/lib/usePlan";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { DEFAULT_COUNTRY, countryByCode } from "@/lib/countries";
import { toE164 } from "@/lib/auth/rules";
import { ConsentBoxes, PhoneField } from "@/components/auth/PhoneField";

// The teacher's plan at the top of the dashboard (and, compact, in
// Settings):
//   trial  → "Full trial: 5 days left", with a reminder 2 days and 1 day before
//   Full   → "Ritmo Full" (until when, for existing teachers and admin grants)
//   Free   → what's included and what's used this month, and "Contact us"
// When the trial has ended and no phone is saved, the dashboard asks once
// more (still optional) for a phone number.

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

export default function PlanBanner({ compact = false, info: given }: { compact?: boolean; info?: PlanInfo | null }) {
  const loaded = usePlan();
  const info = given !== undefined ? given : loaded;
  if (!info || info.viewer !== "teacher") return null;

  const stage = trialStage(info);
  const left = daysLeft(info.trialEndsAt);

  if (info.plan.id !== "free") {
    if (info.source === "trial") {
      const ending = stage === "ending_1_day" || stage === "ending_2_days";
      return (
        <section data-plan-banner="trial" style={box(ending ? "#FFE7D1" : "#FFF4E6", ending ? colors.orange : "#FFD6AE")}>
          <div style={row}>
            <span style={pill(colors.orange)}>✨ Full trial</span>
            <strong style={{ fontSize: compact ? "1rem" : "1.15rem" }} data-trial-days={left}>
              Full trial: {left} {left === 1 ? "day" : "days"} left
            </strong>
          </div>
          {ending ? (
            <p style={para} data-trial-reminder={stage}>
              {stage === "ending_1_day" ? "Your Ritmo Full trial ends tomorrow." : "Your Ritmo Full trial ends in 2 days."} You keep everything you made — classes,
              students, results and running assignments — and move to the free plan. Want to keep Ritmo Full?
            </p>
          ) : (
            !compact && (
              <p style={para}>Everything is open while you try Ritmo: every level, Class mode, all your classes and detailed results. Ends {fmtDate(info.trialEndsAt!)}.</p>
            )
          )}
          {(ending || compact) && <ContactButton />}
        </section>
      );
    }
    return (
      <section data-plan-banner="full" style={box("#E8F6EC", "#BFE6CB")}>
        <div style={row}>
          <span style={pill(colors.greenButton)}>★ Ritmo Full</span>
          <strong style={{ fontSize: compact ? "1rem" : "1.1rem" }}>
            {info.endsAt ? `Ritmo Full until ${fmtDate(new Date(new Date(info.endsAt).getTime() - 1000).toISOString())}` : "Ritmo Full"}
          </strong>
        </div>
        {!compact && <p style={para}>Every game, every level, Class mode, unlimited classes and detailed results.</p>}
      </section>
    );
  }

  const u = info.usage;
  const p = info.plan;
  return (
    <>
      <section data-plan-banner="free" style={box(colors.white, colors.neutralGray)}>
        <div style={row}>
          <span style={pill(colors.blueText)}>Free plan</span>
          {stage === "ended" && <strong style={{ fontSize: "1rem" }}>Your Full trial has ended — everything you made is still here.</strong>}
        </div>
        {!compact && (
          <p style={para}>Every game at Easy, {p.max_classes} class, up to {p.max_students_per_class} students, {p.monthly_assignments} new assignments a month.</p>
        )}
        {u && (
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <Meter label="Classes" used={u.classes} max={p.max_classes} />
            <Meter label="Assignments this month" used={u.assignmentsThisMonth} max={p.monthly_assignments} />
            <Meter label="My games" used={u.myGames} max={p.max_my_games} />
          </div>
        )}
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
          <span style={{ fontWeight: 800 }}>Unlock with Ritmo Full: Medium &amp; Hard, Class mode, more classes, detailed results.</span>
          <ContactButton />
        </div>
      </section>
      {!compact && stage === "ended" && <PhoneAfterTrial />}
    </>
  );
}

function Meter({ label, used, max }: { label: string; used: number; max: number | null }) {
  const full = max !== null && used >= max;
  return (
    <span data-meter={label} style={{ fontSize: "0.85rem", fontWeight: 800, padding: "0.35rem 0.7rem", borderRadius: 999, background: full ? "#FFE3E0" : colors.listRowBg, color: full ? colors.coralText : colors.textPrimary }}>
      {label}: {used}
      {max !== null ? ` / ${max}` : ""}
    </span>
  );
}

function ContactButton() {
  return (
    <Link
      href={CONTACT_URL}
      style={{ fontSize: "0.92rem", fontWeight: 900, padding: "0.55rem 1rem", borderRadius: radius.button, background: colors.orange, boxShadow: solidShadow(3, colors.orangeShadow), color: colors.white, textDecoration: "none", alignSelf: "flex-start" }}
    >
      Contact us
    </Link>
  );
}

// After the trial: "Add your phone?" once more (optional), until answered.
function PhoneAfterTrial() {
  const [teacher, setTeacher] = useState<{ id: string } | null>(null);
  const [country, setCountry] = useState(DEFAULT_COUNTRY);
  const [phone, setPhone] = useState("");
  const [contact, setContact] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    const supabase = createBrowserSupabaseClient();
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) return;
      const { data } = await supabase.rpc("my_teacher_contact"); // private columns (0036)
      if (data && !data.phone_e164 && !data.phone_prompt_done_at) {
        setTeacher({ id: data.id });
        setContact(data.consent_contact);
        setMarketing(data.consent_marketing);
      }
    });
  }, []);

  if (!teacher) return null;

  async function save(skip: boolean) {
    let e164: string | null = null;
    if (!skip && phone.trim()) {
      e164 = toE164(countryByCode(country).dial, phone);
      if (!e164) {
        setMsg("That phone number doesn't look right.");
        return;
      }
    }
    const patch: Record<string, unknown> = { phone_prompt_done_at: new Date().toISOString() };
    if (!skip) Object.assign(patch, { phone_e164: e164, phone_country: e164 ? country : null, consent_contact: contact, consent_marketing: marketing });
    await createBrowserSupabaseClient().from("teachers").update(patch).eq("id", teacher!.id);
    setTeacher(null);
    refreshPlan();
  }

  return (
    <section data-phone-prompt="" style={{ ...box(colors.white, colors.neutralGray), gap: "0.7rem" }}>
      <strong>Can we reach you by phone? (optional)</strong>
      <p style={para}>If you&apos;d like help choosing a plan for your school, leave a number. You can change this any time in Settings.</p>
      <PhoneField country={country} number={phone} onCountry={setCountry} onNumber={setPhone} />
      <ConsentBoxes contact={contact} marketing={marketing} onContact={setContact} onMarketing={setMarketing} />
      {msg && <p style={{ ...para, color: colors.coralText }}>{msg}</p>}
      <div style={{ display: "flex", gap: "0.6rem" }}>
        <button type="button" onClick={() => save(false)} style={{ fontWeight: 800, padding: "0.55rem 1rem", borderRadius: radius.button, border: "none", background: colors.blueText, color: colors.white, cursor: "pointer" }}>
          Save
        </button>
        <button type="button" onClick={() => save(true)} style={{ fontWeight: 800, padding: "0.55rem 1rem", borderRadius: radius.button, border: `2px solid ${colors.neutralGray}`, background: colors.white, cursor: "pointer" }}>
          No thanks
        </button>
      </div>
    </section>
  );
}

const row: CSSProperties = { display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" };
const para: CSSProperties = { margin: 0, fontWeight: 600, fontSize: "0.92rem", opacity: 0.8, lineHeight: 1.45 };

function box(bg: string, border: string): CSSProperties {
  return {
    width: "100%",
    maxWidth: 900,
    boxSizing: "border-box",
    background: bg,
    border: `2px solid ${border}`,
    borderRadius: radius.card,
    padding: "1rem 1.15rem",
    display: "flex",
    flexDirection: "column",
    gap: "0.55rem",
    textAlign: "left",
  };
}

function pill(bg: string): CSSProperties {
  return { background: bg, color: colors.white, fontWeight: 900, fontSize: "0.8rem", padding: "0.25rem 0.65rem", borderRadius: 999, whiteSpace: "nowrap" };
}
