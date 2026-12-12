"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { colors, radius, solidShadow } from "@/lib/theme";
import { authErrorText, keepSession, postJson, type SignInTokens } from "@/lib/auth/client";
import { CONTACT_URL } from "@/lib/plans";

// The pieces the teacher sign-in and sign-up pages share: the page shell,
// the 6-digit code screen and the "you already have 3 devices" screen.

export const inputStyle: CSSProperties = {
  fontSize: "1rem",
  padding: "0.75rem 1rem",
  borderRadius: radius.iconSquare,
  border: `1px solid ${colors.inputBorder}`,
  outline: "none",
  direction: "ltr",
  textAlign: "left",
  fontFamily: "inherit",
  background: colors.white,
  width: "100%",
  boxSizing: "border-box",
};

export function primaryButton(disabled = false): CSSProperties {
  return {
    fontSize: "1rem",
    fontWeight: 800,
    padding: "0.85rem 1rem",
    borderRadius: radius.button,
    border: "none",
    background: colors.orange,
    boxShadow: disabled ? "none" : solidShadow(6, colors.orangeShadow),
    color: colors.white,
    cursor: disabled ? "default" : "pointer",
    opacity: disabled ? 0.7 : 1,
    width: "100%",
  };
}

export const linkButton: CSSProperties = {
  background: "none",
  border: "none",
  padding: 0,
  color: colors.textPrimary,
  textDecoration: "underline",
  fontWeight: 700,
  fontSize: "0.9rem",
  opacity: 0.75,
  cursor: "pointer",
  fontFamily: "inherit",
};

export function AuthShell({ title, subtitle, children, back }: { title: string; subtitle?: string; children: ReactNode; back?: ReactNode }) {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "0.9rem",
        textAlign: "center",
        padding: "2rem 1rem",
        background: colors.background,
        color: colors.textPrimary,
      }}
    >
      {back ?? (
        <Link href="/" style={{ fontSize: "0.9rem", fontWeight: 600, opacity: 0.7, color: "inherit", textDecoration: "underline" }}>
          ← Back to Home
        </Link>
      )}
      <div
        style={{
          width: 64,
          height: 64,
          borderRadius: 20,
          background: colors.orange,
          boxShadow: solidShadow(6, colors.orangeShadow),
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          marginTop: "0.5rem",
        }}
      >
        <span style={{ fontSize: "2rem", color: colors.white, lineHeight: 1 }}>♪</span>
      </div>
      <h1 style={{ fontSize: "2rem", fontWeight: 800, margin: 0 }}>{title}</h1>
      {subtitle && <p style={{ fontSize: "1rem", fontWeight: 600, opacity: 0.7, margin: 0, maxWidth: 380 }}>{subtitle}</p>}
      <div style={{ width: "100%", maxWidth: 360, display: "flex", flexDirection: "column", gap: "0.75rem", marginTop: "0.75rem" }}>{children}</div>
    </main>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" style={{ color: colors.coralText, fontSize: "0.88rem", fontWeight: 600, margin: 0, textAlign: "left" }}>
      {children}
    </p>
  );
}

/** Ticked by default (see REMEMBER_BY_DEFAULT). */
export const REMEMBER_BY_DEFAULT = true;

export function RememberBox({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label style={{ display: "flex", alignItems: "flex-start", gap: "0.55rem", textAlign: "left", cursor: "pointer" }}>
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} style={{ width: 18, height: 18, marginTop: 2, flexShrink: 0, accentColor: colors.orange }} />
      <span>
        <span style={{ display: "block", fontWeight: 700, fontSize: "0.92rem" }}>Remember this device for 30 days</span>
        <span style={{ display: "block", fontSize: "0.82rem", opacity: 0.7 }}>Untick on a shared school computer</span>
      </span>
    </label>
  );
}

export type SignInAnswer =
  | { status: "signed_in"; remember: boolean; session: SignInTokens }
  | { status: "device_limit"; pending: string; canRemove: boolean; devices: DeviceRow[] }
  | { status: "need_code"; resendInSeconds?: number }
  | { error?: string; retryInSeconds?: number; attemptsLeft?: number; status?: undefined };

export interface DeviceRow {
  id: string;
  label: string;
  lastSeenAt: string;
  city: string | null;
  country: string | null;
}

// After a successful sign-in: keep the session, go to the dashboard.
export function useFinishSignIn() {
  const router = useRouter();
  return async (answer: { remember: boolean; session: SignInTokens }, to = "/academy/teacher") => {
    await keepSession(answer.session, answer.remember);
    router.replace(to);
  };
}

// --- the code screen -----------------------------------------------------------------

export function CodeStep({
  email,
  remember,
  onRemember,
  onResend,
  onBack,
  onAnswer,
  initialWait = 60,
}: {
  email: string;
  remember: boolean;
  onRemember: (v: boolean) => void;
  onResend: () => Promise<{ ok: boolean; wait?: number; error?: string }>;
  onBack: () => void;
  onAnswer: (a: SignInAnswer) => void;
  initialWait?: number;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(initialWait);
  const [sentAgain, setSentAgain] = useState(false);
  const [showTips, setShowTips] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = window.setTimeout(() => setWait((w) => w - 1), 1000);
    return () => window.clearTimeout(t);
  }, [wait]);

  async function submit(value = code) {
    if (value.length !== 6 || busy) return;
    setBusy(true);
    setError("");
    const { data } = await postJson<SignInAnswer>("/api/auth/code/verify", { email, code: value, remember });
    setBusy(false);
    if ("status" in data && data.status) {
      onAnswer(data);
      return;
    }
    const e = data as { error?: string; attemptsLeft?: number };
    setError(authErrorText(e.error, { attemptsLeft: e.attemptsLeft }));
    setCode("");
    inputRef.current?.focus();
  }

  async function resend() {
    setError("");
    setSentAgain(false);
    const r = await onResend();
    if (r.ok) {
      setWait(60);
      setSentAgain(true);
      setCode("");
    } else {
      setError(r.error || "");
      if (r.wait) setWait(r.wait);
    }
  }

  return (
    <>
      <p style={{ margin: 0, fontWeight: 600, lineHeight: 1.45 }}>
        We sent a 6-digit code to <b style={{ wordBreak: "break-all" }}>{email}</b>. It works for 10 minutes.
      </p>
      <input
        ref={inputRef}
        data-code-input=""
        aria-label="6-digit code"
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        maxLength={6}
        value={code}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, "").slice(0, 6);
          setCode(v);
          if (v.length === 6) submit(v);
        }}
        placeholder="••••••"
        style={{
          ...inputStyle,
          textAlign: "center",
          fontSize: "2rem",
          fontWeight: 800,
          letterSpacing: "0.5em",
          paddingLeft: "1.5rem",
          fontVariantNumeric: "tabular-nums",
        }}
      />
      <RememberBox value={remember} onChange={onRemember} />
      <ErrorText>{error}</ErrorText>
      {sentAgain && !error && <p style={{ margin: 0, fontWeight: 700, fontSize: "0.9rem", color: colors.greenButtonShadow }}>A new code is on its way.</p>}
      <button type="button" onClick={() => submit()} disabled={busy || code.length !== 6} style={primaryButton(busy || code.length !== 6)}>
        {busy ? "Checking…" : "Sign in"}
      </button>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", flexWrap: "wrap" }}>
        <button type="button" onClick={onBack} style={linkButton}>
          ← Use another email
        </button>
        <button type="button" onClick={resend} disabled={wait > 0} style={{ ...linkButton, opacity: wait > 0 ? 0.45 : 0.75, cursor: wait > 0 ? "default" : "pointer" }}>
          {wait > 0 ? `Send a new code in ${wait}s` : "Send a new code"}
        </button>
      </div>
      <button type="button" onClick={() => setShowTips((s) => !s)} aria-expanded={showTips} style={{ ...linkButton, alignSelf: "center" }}>
        Didn&apos;t get the email?
      </button>
      {showTips && (
        <div data-code-tips="" style={{ background: colors.white, borderRadius: 16, padding: "0.9rem 1rem", textAlign: "left", fontSize: "0.9rem", fontWeight: 600, lineHeight: 1.5, boxShadow: solidShadow(3, colors.rosterCardShadow) }}>
          <ul style={{ margin: 0, paddingLeft: "1.1rem" }}>
            <li>It can take a minute or two to arrive.</li>
            <li>Look in Spam or Junk, and in the Promotions or Updates tab.</li>
            <li>Check the email address above is spelled right.</li>
            <li>The email comes from &ldquo;Ritmo Academy&rdquo;. Search your inbox for &ldquo;Ritmo&rdquo;.</li>
            <li>School email can block outside mail: try a personal email, or ask your IT team.</li>
            <li>Still nothing? Send a new code after 60 seconds, or <Link href={CONTACT_URL} style={{ color: "inherit" }}>contact us</Link>.</li>
          </ul>
          <p dir="rtl" lang="ar" style={{ margin: "0.6rem 0 0", textAlign: "right", opacity: 0.8 }}>
            لم تصلك الرسالة؟ انتظر دقيقة، وتحقّق من مجلد البريد غير المرغوب فيه، ومن صحة عنوان البريد. يمكنك طلب رمز جديد بعد 60 ثانية.
          </p>
        </div>
      )}
    </>
  );
}

// --- the device list is full ---------------------------------------------------------

export function DeviceLimitStep({
  answer,
  onDone,
  onBack,
}: {
  answer: { pending: string; canRemove: boolean; devices: DeviceRow[] };
  onDone: (a: SignInAnswer) => void;
  onBack: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function remove(deviceId: string) {
    setBusy(deviceId);
    setError("");
    const { data } = await postJson<SignInAnswer>("/api/auth/devices", { pending: answer.pending, deviceId });
    setBusy(null);
    if ("status" in data && data.status) onDone(data);
    else setError(authErrorText((data as { error?: string }).error));
  }

  return (
    <>
      <p style={{ margin: 0, fontWeight: 600, lineHeight: 1.45 }}>
        Your account is already on 3 devices, the most it can be on. To use this one, remove a device you don&apos;t use any more.
      </p>
      <p style={{ margin: 0, fontWeight: 600, fontSize: "0.88rem", opacity: 0.7 }}>You can change devices twice a month.</p>
      {answer.devices.map((d) => (
        <div key={d.id} style={{ display: "flex", alignItems: "center", gap: "0.75rem", background: colors.white, borderRadius: 16, padding: "0.75rem 0.9rem", textAlign: "left", boxShadow: solidShadow(3, colors.rosterCardShadow) }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 800 }}>{d.label}</div>
            <div style={{ fontSize: "0.82rem", fontWeight: 600, opacity: 0.7 }}>
              Last used {new Date(d.lastSeenAt).toLocaleDateString()}
              {d.city || d.country ? ` · ${[d.city, d.country].filter(Boolean).join(", ")}` : ""}
            </div>
          </div>
          {answer.canRemove && (
            <button type="button" onClick={() => remove(d.id)} disabled={!!busy} style={{ ...primaryButton(!!busy), width: "auto", padding: "0.5rem 0.9rem", fontSize: "0.9rem", boxShadow: "none", background: colors.coralText }}>
              {busy === d.id ? "Removing…" : "Remove"}
            </button>
          )}
        </div>
      ))}
      {!answer.canRemove && (
        <p style={{ margin: 0, fontWeight: 700 }}>
          You&apos;ve already changed devices twice this month. <Link href={CONTACT_URL} style={{ color: "inherit" }}>Contact us</Link> and we&apos;ll help.
        </p>
      )}
      <ErrorText>{error}</ErrorText>
      <button type="button" onClick={onBack} style={{ ...linkButton, alignSelf: "center" }}>
        ← Back
      </button>
    </>
  );
}
