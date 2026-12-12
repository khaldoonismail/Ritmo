"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { authErrorText, postJson } from "@/lib/auth/client";
import { DEFAULT_COUNTRY } from "@/lib/countries";
import { AuthShell, CodeStep, DeviceLimitStep, ErrorText, inputStyle, primaryButton, useFinishSignIn, type DeviceRow, type SignInAnswer, REMEMBER_BY_DEFAULT } from "@/components/auth/AuthParts";
import { ConsentBoxes, PhoneField } from "@/components/auth/PhoneField";

// Create a teacher account: name, email, optional phone, two separate
// consents (both unticked), then the 6-digit email code. No password: one
// can be added later in Settings. Every new teacher gets Ritmo Full free for
// 7 days (the database gives it, once per email).

type Step = { kind: "form" } | { kind: "code"; wait: number } | { kind: "devices"; pending: string; canRemove: boolean; devices: DeviceRow[] };

export default function SignupPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [country, setCountry] = useState(DEFAULT_COUNTRY);
  const [phone, setPhone] = useState("");
  const [consentContact, setConsentContact] = useState(false);
  const [consentMarketing, setConsentMarketing] = useState(false);
  const [remember, setRemember] = useState(REMEMBER_BY_DEFAULT);
  const [step, setStep] = useState<Step>({ kind: "form" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const finish = useFinishSignIn();

  useEffect(() => {
    const e = new URLSearchParams(window.location.search).get("email");
    if (e) setEmail(e);
  }, []);

  async function sendCode(): Promise<{ ok: boolean; wait?: number; error?: string }> {
    const { data } = await postJson<{ ok?: boolean; error?: string; retryInSeconds?: number }>("/api/auth/code/send", {
      email,
      purpose: "sign_up",
      name,
      phoneCountry: country,
      phone,
      consentContact,
      consentMarketing,
    });
    if (data.ok) return { ok: true };
    return { ok: false, wait: data.retryInSeconds, error: authErrorText(data.error, data) };
  }

  function handle(answer: SignInAnswer) {
    if (answer.status === "signed_in") finish(answer, "/academy/teacher?welcome=1");
    else if (answer.status === "device_limit") setStep({ kind: "devices", pending: answer.pending, canRemove: answer.canRemove, devices: answer.devices });
    else setError(authErrorText(answer.status ? undefined : answer.error, answer.status ? undefined : answer));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const r = await sendCode();
    setBusy(false);
    if (r.ok) setStep({ kind: "code", wait: 60 });
    else setError(r.error || "");
  }

  if (step.kind === "code") {
    return (
      <AuthShell title="Check your email">
        <CodeStep email={email} remember={remember} onRemember={setRemember} initialWait={step.wait} onResend={sendCode} onBack={() => setStep({ kind: "form" })} onAnswer={handle} />
      </AuthShell>
    );
  }
  if (step.kind === "devices") {
    return (
      <AuthShell title="Choose a device to remove">
        <DeviceLimitStep answer={step} onDone={handle} onBack={() => setStep({ kind: "form" })} />
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Ritmo" subtitle="Create a teacher account — Ritmo Full is free for your first 7 days.">
      <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
        <input type="text" placeholder="Full name" required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} style={inputStyle} />
        <input type="email" placeholder="Email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} style={inputStyle} />
        <PhoneField country={country} number={phone} onCountry={setCountry} onNumber={setPhone} />
        <ConsentBoxes contact={consentContact} marketing={consentMarketing} onContact={setConsentContact} onMarketing={setConsentMarketing} />
        <ErrorText>
          {error}
          {error.startsWith("You already have an account") && (
            <>
              {" "}
              <Link href="/accounts/login" style={{ color: "inherit" }}>
                Sign in
              </Link>
            </>
          )}
        </ErrorText>
        <button type="submit" disabled={busy} style={primaryButton(busy)}>
          {busy ? "Sending your code…" : "Create my account"}
        </button>
        <p style={{ margin: 0, fontSize: "0.8rem", fontWeight: 600, opacity: 0.6 }}>No password needed: we&apos;ll email you a 6-digit code.</p>
      </form>
      <Link href="/accounts/login" style={{ fontSize: "0.9rem", fontWeight: 700, opacity: 0.7, color: "inherit", textDecoration: "underline", marginTop: "0.5rem" }}>
        Already have an account? Sign in
      </Link>
    </AuthShell>
  );
}
