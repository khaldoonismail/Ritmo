"use client";

import { useEffect, useState } from "react";
import { postJson, authErrorText } from "@/lib/auth/client";
import { AuthShell, ErrorText, inputStyle, primaryButton, useFinishSignIn, type SignInAnswer } from "@/components/auth/AuthParts";

// The class screen (projector) or the teacher's phone: type the 6-digit
// code from "My devices" on the signed-in device (or scan its QR code).
// This screen then shares that session: it is not a new device and signs
// out with it.

export default function PairPage() {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const finish = useFinishSignIn();

  async function submit(value = code) {
    if (value.length !== 6 || busy) return;
    setBusy(true);
    setError("");
    const { data } = await postJson<SignInAnswer>("/api/auth/pair", { code: value }, "PUT");
    setBusy(false);
    if ("status" in data && data.status === "signed_in") finish(data, "/games/teacher");
    else setError((data as { error?: string }).error === "expired" ? "That code has expired. Make a new one on your main device." : authErrorText((data as { error?: string }).error));
  }

  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("code");
    if (c && /^\d{6}$/.test(c)) {
      setCode(c);
      submit(c);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AuthShell title="Class screen" subtitle="Type the code shown in My devices on your signed-in device.">
      <input
        aria-label="Pairing code"
        inputMode="numeric"
        autoFocus
        maxLength={6}
        value={code}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, "").slice(0, 6);
          setCode(v);
          if (v.length === 6) submit(v);
        }}
        placeholder="••••••"
        style={{ ...inputStyle, textAlign: "center", fontSize: "2rem", fontWeight: 800, letterSpacing: "0.5em", paddingLeft: "1.5rem" }}
      />
      <ErrorText>{error}</ErrorText>
      <button type="button" onClick={() => submit()} disabled={busy || code.length !== 6} style={primaryButton(busy || code.length !== 6)}>
        {busy ? "Connecting…" : "Connect"}
      </button>
    </AuthShell>
  );
}
