"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { colors, radius, solidShadow } from "@/lib/theme";
import { authedFetch, authErrorText } from "@/lib/auth/client";
import { CONTACT_URL } from "@/lib/plans";

// My devices: up to 3 trusted devices, 2 changes (removals) a month. One
// active session at a time; a class screen (projector) or the teacher's
// phone can be paired from here and counts as the same session.

interface Device {
  id: string;
  label: string;
  addedAt: string;
  lastSeenAt: string;
  city: string | null;
  country: string | null;
  current: boolean;
}

interface DevicesAnswer {
  maxDevices: number;
  changesPerMonth: number;
  changesLeft: number;
  devices: Device[];
}

const card: CSSProperties = {
  width: "100%",
  maxWidth: 560,
  boxSizing: "border-box",
  background: colors.white,
  borderRadius: radius.card,
  boxShadow: solidShadow(4, colors.gamesCardShadow),
  padding: "1.1rem 1.2rem",
  display: "flex",
  flexDirection: "column",
  gap: "0.8rem",
  textAlign: "left",
};

const when = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export default function DevicesPage() {
  const [data, setData] = useState<DevicesAnswer | null>(null);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<Device | null>(null);
  const [busy, setBusy] = useState(false);
  const [pair, setPair] = useState<{ code: string; until: number } | null>(null);
  const [now, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    const res = await authedFetch("/api/auth/devices");
    if (!res.ok) {
      setError("Couldn't load your devices. Please sign in again.");
      return;
    }
    setData(await res.json());
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!pair) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [pair]);

  async function remove(d: Device) {
    setBusy(true);
    setError("");
    const res = await authedFetch("/api/auth/devices", { method: "DELETE", body: JSON.stringify({ deviceId: d.id }) });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    setConfirm(null);
    if (!res.ok) setError(body.error === "current_device" ? "That's the device you're using now." : authErrorText(body.error));
    load();
  }

  async function startPair() {
    setError("");
    const res = await authedFetch("/api/auth/pair", { method: "POST", body: "{}" });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error === "main_only" ? "Pair a class screen from your main device." : "Couldn't make a pairing code. Please try again.");
      return;
    }
    setPair({ code: body.code, until: Date.now() + body.expiresInSeconds * 1000 });
    setNow(Date.now());
  }

  const pairLeft = pair ? Math.max(0, Math.ceil((pair.until - now) / 1000)) : 0;
  const pairUrl = pair && typeof window !== "undefined" ? `${window.location.origin}/accounts/pair?code=${pair.code}` : "";

  return (
    <main style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", padding: "2rem 1rem", gap: "1.1rem", background: colors.background, color: colors.textPrimary }}>
      <h1 style={{ fontSize: "2rem", fontWeight: 800, margin: 0 }}>My devices</h1>
      <p style={{ margin: 0, fontWeight: 600, opacity: 0.7, maxWidth: 520, textAlign: "center", lineHeight: 1.45 }}>
        Your Ritmo account can be on up to 3 devices, and open on one at a time. A new device needs a code from your email.
      </p>

      {error && <p role="alert" style={{ margin: 0, color: colors.coralText, fontWeight: 700 }}>{error}</p>}

      {data && (
        <section style={card} data-devices="">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "0.5rem", flexWrap: "wrap" }}>
            <strong style={{ fontSize: "1.05rem" }}>
              {data.devices.length} of {data.maxDevices} devices
            </strong>
            <span data-changes-left={data.changesLeft} style={{ fontSize: "0.85rem", fontWeight: 700, opacity: 0.7 }}>
              {data.changesLeft} of {data.changesPerMonth} device changes left this month
            </span>
          </div>
          {data.devices.map((d) => (
            <div key={d.id} data-device={d.label} style={{ display: "flex", alignItems: "center", gap: "0.8rem", padding: "0.75rem 0.85rem", borderRadius: 14, background: d.current ? colors.blueBackground : colors.listRowBg }}>
              <span aria-hidden="true" style={{ fontSize: "1.6rem" }}>
                {/iPhone|Android/.test(d.label) ? "📱" : /iPad/.test(d.label) ? "📲" : "💻"}
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 800 }}>
                  {d.label} {d.current && <span style={{ fontSize: "0.8rem", fontWeight: 900, color: colors.blueText }}>· This device</span>}
                </div>
                <div style={{ fontSize: "0.82rem", fontWeight: 600, opacity: 0.7 }}>
                  Last used {when(d.lastSeenAt)}
                  {d.city || d.country ? ` · ${[d.city, d.country].filter(Boolean).join(", ")}` : ""} · added {when(d.addedAt)}
                </div>
              </div>
              {!d.current && (
                <button
                  type="button"
                  onClick={() => setConfirm(d)}
                  disabled={data.changesLeft === 0}
                  title={data.changesLeft === 0 ? "No device changes left this month" : undefined}
                  style={{ fontWeight: 800, fontSize: "0.88rem", padding: "0.45rem 0.9rem", borderRadius: radius.button, border: `2px solid ${colors.coralText}`, background: colors.white, color: colors.coralText, cursor: data.changesLeft === 0 ? "default" : "pointer", opacity: data.changesLeft === 0 ? 0.45 : 1 }}
                >
                  Remove
                </button>
              )}
            </div>
          ))}
          {data.changesLeft === 0 && (
            <p style={{ margin: 0, fontSize: "0.88rem", fontWeight: 700 }}>
              You&apos;ve used both device changes this month. Need help? <Link href={CONTACT_URL} style={{ color: "inherit" }}>Contact us</Link>.
            </p>
          )}
        </section>
      )}

      {confirm && (
        <section style={{ ...card, border: `2px solid ${colors.coralText}` }} role="alertdialog" aria-labelledby="confirm-remove">
          <strong id="confirm-remove">Remove {confirm.label}?</strong>
          <p style={{ margin: 0, fontWeight: 600, fontSize: "0.9rem" }}>
            It will be signed out. This uses 1 of your {data?.changesLeft} device changes left this month.
          </p>
          <div style={{ display: "flex", gap: "0.6rem" }}>
            <button type="button" disabled={busy} onClick={() => remove(confirm)} style={{ fontWeight: 800, padding: "0.55rem 1rem", borderRadius: radius.button, border: "none", background: colors.coralText, color: colors.white, cursor: "pointer" }}>
              {busy ? "Removing…" : "Remove"}
            </button>
            <button type="button" onClick={() => setConfirm(null)} style={{ fontWeight: 800, padding: "0.55rem 1rem", borderRadius: radius.button, border: `2px solid ${colors.neutralGray}`, background: colors.white, cursor: "pointer" }}>
              Keep it
            </button>
          </div>
        </section>
      )}

      <section style={card}>
        <strong style={{ fontSize: "1.05rem" }}>📽️ Class screen or phone</strong>
        <p style={{ margin: 0, fontWeight: 600, fontSize: "0.9rem", opacity: 0.8, lineHeight: 1.45 }}>
          Use Ritmo on your projector (for Class mode) or your phone at the same time as this device. They count as one session and sign out together.
        </p>
        {pair && pairLeft > 0 ? (
          <div style={{ display: "flex", gap: "1rem", alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ background: colors.white, padding: 8, borderRadius: 12, border: `1px solid ${colors.neutralGray}` }}>
              <QRCodeSVG value={pairUrl} size={132} />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
              <span style={{ fontWeight: 700, fontSize: "0.88rem" }}>On the other screen, scan this or open</span>
              <code style={{ fontWeight: 800 }}>{typeof window !== "undefined" ? window.location.host : ""}/accounts/pair</code>
              <span style={{ fontWeight: 700, fontSize: "0.88rem" }}>and type</span>
              <span data-pair-code="" style={{ fontSize: "2rem", fontWeight: 900, letterSpacing: "0.2em" }}>{pair.code}</span>
              <span style={{ fontSize: "0.8rem", fontWeight: 700, opacity: 0.6 }}>Works once, for {Math.floor(pairLeft / 60)}:{String(pairLeft % 60).padStart(2, "0")}</span>
            </div>
          </div>
        ) : (
          <button type="button" onClick={startPair} style={{ alignSelf: "flex-start", fontWeight: 800, padding: "0.6rem 1.1rem", borderRadius: radius.button, border: "none", background: colors.blueText, color: colors.white, cursor: "pointer" }}>
            Add a class screen
          </button>
        )}
      </section>
    </main>
  );
}
