"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { colors, radius, solidShadow } from "@/lib/theme";
import { authErrorText, postJson } from "@/lib/auth/client";
import { ENDED_TEXT } from "@/components/auth/SessionGuard";
import { AuthShell, CodeStep, DeviceLimitStep, ErrorText, RememberBox, inputStyle, linkButton, primaryButton, useFinishSignIn, type DeviceRow, type SignInAnswer, REMEMBER_BY_DEFAULT } from "@/components/auth/AuthParts";

// Teacher sign-in. Passwordless by default: email → a 6-digit code by email
// (app/api/auth/code/*). A teacher who has a password can still use it; on a
// device they haven't used before the email code is needed as well. Students
// sign in elsewhere (/student/login, class code + PIN).
//
// Room for "Sign in with Google / Apple" later: SOCIAL_PROVIDERS below
// renders a button each above the email form.
const SOCIAL_PROVIDERS: { id: string; label: string }[] = [];

type Step =
  | { kind: "email" }
  | { kind: "code"; wait: number }
  | { kind: "devices"; pending: string; canRemove: boolean; devices: DeviceRow[] };

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [usePassword, setUsePassword] = useState(false);
  const [remember, setRemember] = useState(REMEMBER_BY_DEFAULT);
  const [step, setStep] = useState<Step>({ kind: "email" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const finish = useFinishSignIn();
  const [ended, setEnded] = useState("");

  useEffect(() => {
    const reason = new URLSearchParams(window.location.search).get("ended");
    if (reason) setEnded(ENDED_TEXT[reason] ?? ENDED_TEXT.expired);
  }, []);

  async function sendCode(): Promise<{ ok: boolean; wait?: number; error?: string }> {
    const { data } = await postJson<{ ok?: boolean; error?: string; retryInSeconds?: number }>("/api/auth/code/send", { email, purpose: "sign_in" });
    if (data.ok) return { ok: true };
    return { ok: false, wait: data.retryInSeconds, error: authErrorText(data.error, data) };
  }

  function handle(answer: SignInAnswer) {
    if (answer.status === "signed_in") finish(answer);
    else if (answer.status === "device_limit") setStep({ kind: "devices", pending: answer.pending, canRemove: answer.canRemove, devices: answer.devices });
    else if (answer.status === "need_code") setStep({ kind: "code", wait: answer.resendInSeconds ?? 60 });
    else setError(authErrorText(answer.error, answer));
  }

  async function submitEmail(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    if (usePassword) {
      const { data } = await postJson<SignInAnswer>("/api/auth/password", { email, password, remember });
      setBusy(false);
      handle(data);
      return;
    }
    const r = await sendCode();
    setBusy(false);
    if (r.ok) setStep({ kind: "code", wait: 60 });
    else if (r.wait && r.error?.startsWith("Please wait")) setStep({ kind: "code", wait: r.wait });
    else setError(r.error || "");
  }

  if (step.kind === "code") {
    return (
      <AuthShell title="Check your email" subtitle={usePassword ? "This is a new device, so we also need the code we just emailed you." : undefined}>
        <CodeStep
          email={email}
          remember={remember}
          onRemember={setRemember}
          initialWait={step.wait}
          onResend={sendCode}
          onBack={() => setStep({ kind: "email" })}
          onAnswer={handle}
        />
      </AuthShell>
    );
  }

  if (step.kind === "devices") {
    return (
      <AuthShell title="Choose a device to remove">
        <DeviceLimitStep answer={step} onDone={handle} onBack={() => setStep({ kind: "email" })} />
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Ritmo" subtitle="Teacher sign in">
      {ended && (
        <p role="status" data-session-ended="" style={{ margin: 0, background: colors.white, borderRadius: 14, padding: "0.75rem 0.9rem", fontWeight: 600, fontSize: "0.9rem", textAlign: "left", lineHeight: 1.45 }}>
          {ended}
        </p>
      )}
      {SOCIAL_PROVIDERS.map((p) => (
        <button key={p.id} type="button" disabled style={{ ...primaryButton(true), background: colors.white, color: colors.textPrimary, border: `1px solid ${colors.inputBorder}` }}>
          {p.label}
        </button>
      ))}
      <form onSubmit={submitEmail} style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
        <input type="email" placeholder="Email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} style={inputStyle} />
        {usePassword && (
          <input type="password" placeholder="Password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} style={inputStyle} />
        )}
        <RememberBox value={remember} onChange={setRemember} />
        <ErrorText>
          {error}
          {error.startsWith("There's no Ritmo account") && (
            <>
              {" "}
              <Link href={`/accounts/signup?email=${encodeURIComponent(email)}`} style={{ color: "inherit" }}>
                Create an account
              </Link>
            </>
          )}
        </ErrorText>
        <button type="submit" disabled={busy} style={primaryButton(busy)}>
          {busy ? (usePassword ? "Signing in…" : "Sending…") : usePassword ? "Sign in" : "Email me a sign-in code"}
        </button>
      </form>
      <button type="button" onClick={() => { setUsePassword((v) => !v); setError(""); }} style={{ ...linkButton, alignSelf: "center" }}>
        {usePassword ? "Sign in with an email code instead" : "I have a password"}
      </button>
      <Link
        href="/accounts/signup"
        style={{
          fontSize: "1rem",
          fontWeight: 800,
          padding: "0.85rem 1.5rem",
          borderRadius: radius.button,
          background: colors.greenButton,
          boxShadow: solidShadow(6, colors.greenButtonShadow),
          color: colors.white,
          textDecoration: "none",
          marginTop: "0.75rem",
        }}
      >
        Create a teacher account
      </Link>
      <p style={{ margin: 0, fontSize: "0.85rem", fontWeight: 600, opacity: 0.6 }}>
        Students: <Link href="/student/login" style={{ color: "inherit" }}>sign in with your class code</Link>
      </p>
    </AuthShell>
  );
}
