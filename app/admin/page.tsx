"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { colors, radius, solidShadow } from "@/lib/theme";
import { authedFetch } from "@/lib/auth/client";
import TeacherShell from "@/components/teacher/TeacherShell";

// Admin (only the emails in ADMIN_EMAILS; the API refuses everyone else):
// every teacher's plan, trial end, phone, consents, devices and recent
// sign-in places, with flags for unusual patterns (flags only — nothing is
// blocked automatically). Give Full until a date, or remove it.

interface Grant {
  id: string;
  plan_id: string;
  source: string;
  starts_at: string;
  ends_at: string | null;
  revoked_at: string | null;
  note: string | null;
  created_by: string;
}
interface Row {
  id: string;
  name: string;
  email: string;
  created_at: string;
  phone_e164: string | null;
  consent_contact: boolean;
  consent_marketing: boolean;
  plan: "free" | "full";
  planSource: string | null;
  planEndsAt: string | null;
  trialEndsAt: string | null;
  grants: Grant[];
  devices: { id: string; label: string; last_seen_at: string; last_city: string | null; last_country: string | null }[];
  removedDevices: number;
  recentSignIns: { created_at: string; city: string | null; country: string | null }[];
  flags: string[];
}

const d = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");
const th: CSSProperties = { textAlign: "left", padding: "0.5rem 0.6rem", fontSize: "0.75rem", fontWeight: 900, textTransform: "uppercase", letterSpacing: "0.04em", opacity: 0.6, whiteSpace: "nowrap" };
const td: CSSProperties = { padding: "0.6rem", fontSize: "0.85rem", fontWeight: 600, verticalAlign: "top", borderTop: `1px solid ${colors.neutralGray}` };

export default function AdminPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"all" | "flagged" | "trial" | "free" | "full">("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await authedFetch("/api/admin/teachers");
    if (!res.ok) {
      setError(res.status === 403 ? "This page is only for Ritmo admins." : "Couldn't load teachers.");
      return;
    }
    setRows((await res.json()).teachers);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (rows ?? []).filter((r) => {
      if (term && !`${r.name} ${r.email} ${r.phone_e164 ?? ""}`.toLowerCase().includes(term)) return false;
      if (filter === "flagged") return r.flags.length > 0;
      if (filter === "trial") return r.planSource === "trial";
      if (filter === "free") return r.plan === "free";
      if (filter === "full") return r.plan === "full";
      return true;
    });
  }, [rows, filter, q]);

  const counts = useMemo(() => {
    const r = rows ?? [];
    return { all: r.length, flagged: r.filter((x) => x.flags.length).length, trial: r.filter((x) => x.planSource === "trial").length, free: r.filter((x) => x.plan === "free").length, full: r.filter((x) => x.plan === "full").length };
  }, [rows]);

  return (
    <TeacherShell>
      <main style={{ minHeight: "100vh", padding: "2rem 1.25rem", background: colors.background, color: colors.textPrimary, display: "flex", flexDirection: "column", gap: "1rem" }}>
        <h1 style={{ margin: 0, fontSize: "2rem", fontWeight: 800 }}>Admin · Teachers</h1>
        {error && <p style={{ color: colors.coralText, fontWeight: 700 }}>{error}</p>}
        {rows && (
          <>
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
              {(["all", "flagged", "trial", "free", "full"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  aria-pressed={filter === f}
                  style={{ fontWeight: 800, fontSize: "0.85rem", padding: "0.4rem 0.85rem", borderRadius: 999, border: "none", cursor: "pointer", background: filter === f ? colors.blueText : colors.white, color: filter === f ? colors.white : colors.textPrimary, boxShadow: solidShadow(2, colors.rosterCardShadow) }}
                >
                  {f === "flagged" ? "⚑ Flagged" : f[0].toUpperCase() + f.slice(1)} ({counts[f]})
                </button>
              ))}
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email, phone" style={{ marginLeft: "auto", padding: "0.5rem 0.8rem", borderRadius: radius.iconSquare, border: `1px solid ${colors.inputBorder}`, fontFamily: "inherit", minWidth: 220 }} />
            </div>
            <div style={{ background: colors.white, borderRadius: radius.card, boxShadow: solidShadow(4, colors.gamesCardShadow), overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }} data-admin-table="">
                <thead>
                  <tr>
                    <th style={th}>Teacher</th>
                    <th style={th}>Plan</th>
                    <th style={th}>Trial ends</th>
                    <th style={th}>Phone</th>
                    <th style={th}>Consents</th>
                    <th style={th}>Devices</th>
                    <th style={th}>Recent sign-ins</th>
                    <th style={th}>Flags</th>
                    <th style={th} />
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => (
                    <TeacherRow key={r.id} r={r} open={open === r.id} onToggle={() => setOpen(open === r.id ? null : r.id)} onChanged={load} />
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </main>
    </TeacherShell>
  );
}

function TeacherRow({ r, open, onToggle, onChanged }: { r: Row; open: boolean; onToggle: () => void; onChanged: () => void }) {
  const [endsAt, setEndsAt] = useState(() => new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10));
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState("");

  async function act(body: Record<string, unknown>) {
    setMsg("");
    const res = await authedFetch("/api/admin/teachers", { method: "POST", body: JSON.stringify({ teacherId: r.id, ...body }) });
    const data = await res.json().catch(() => ({}));
    setMsg(res.ok ? "Done." : data.error || "Failed.");
    if (res.ok) onChanged();
  }

  const planText = r.plan === "full" ? `Full · ${r.planSource}${r.planEndsAt ? ` · until ${d(r.planEndsAt)}` : ""}` : "Free";
  return (
    <>
      <tr data-admin-row={r.email} style={{ background: r.flags.length ? "#FFF6F4" : undefined }}>
        <td style={td}>
          <div style={{ fontWeight: 800 }}>{r.name}</div>
          <div style={{ opacity: 0.7, wordBreak: "break-all" }}>{r.email}</div>
          <div style={{ opacity: 0.5, fontSize: "0.75rem" }}>joined {d(r.created_at)}</div>
        </td>
        <td style={td}>
          <span style={{ fontWeight: 900, color: r.plan === "full" ? colors.greenButtonShadow : colors.blueText }}>{planText}</span>
        </td>
        <td style={td}>{d(r.trialEndsAt)}</td>
        <td style={td}>{r.phone_e164 ?? "—"}</td>
        <td style={td}>
          <div>{r.consent_contact ? "✓" : "✗"} WhatsApp/SMS</div>
          <div>{r.consent_marketing ? "✓" : "✗"} News</div>
        </td>
        <td style={td}>
          {r.devices.length}/3{r.removedDevices ? ` · ${r.removedDevices} removed` : ""}
          {r.devices.map((x) => (
            <div key={x.id} style={{ fontSize: "0.75rem", opacity: 0.7 }}>
              {x.label}
            </div>
          ))}
        </td>
        <td style={td}>
          {r.recentSignIns.length === 0 && "—"}
          {r.recentSignIns.slice(0, 3).map((s, i) => (
            <div key={i} style={{ fontSize: "0.78rem" }}>
              {[s.city, s.country].filter(Boolean).join(", ") || "Unknown place"} · {d(s.created_at)}
            </div>
          ))}
        </td>
        <td style={td}>
          {r.flags.map((f) => (
            <div key={f} data-flag="" style={{ color: colors.coralText, fontWeight: 800, fontSize: "0.78rem" }}>
              ⚑ {f}
            </div>
          ))}
        </td>
        <td style={td}>
          <button type="button" onClick={onToggle} style={{ fontWeight: 800, padding: "0.35rem 0.7rem", borderRadius: radius.button, border: `2px solid ${colors.blueText}`, background: colors.white, color: colors.blueText, cursor: "pointer", whiteSpace: "nowrap" }}>
            {open ? "Close" : "Manage"}
          </button>
        </td>
      </tr>
      {open && (
        <tr>
          <td colSpan={9} style={{ ...td, background: colors.listRowBg }}>
            <div style={{ display: "flex", gap: "1.5rem", flexWrap: "wrap" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem", minWidth: 260 }}>
                <strong>Give Ritmo Full</strong>
                <label style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                  until <input type="date" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} style={{ padding: "0.35rem", borderRadius: 8, border: `1px solid ${colors.inputBorder}` }} />
                </label>
                <input placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} style={{ padding: "0.4rem 0.6rem", borderRadius: 8, border: `1px solid ${colors.inputBorder}` }} />
                <div style={{ display: "flex", gap: "0.5rem" }}>
                  <button type="button" onClick={() => act({ action: "grant", endsAt: `${endsAt}T23:59:59+04:00`, note })} style={{ fontWeight: 800, padding: "0.45rem 0.9rem", borderRadius: radius.button, border: "none", background: colors.greenButton, color: colors.white, cursor: "pointer" }}>
                    Give Full
                  </button>
                  {r.plan === "full" && (
                    <button type="button" onClick={() => act({ action: "remove" })} style={{ fontWeight: 800, padding: "0.45rem 0.9rem", borderRadius: radius.button, border: `2px solid ${colors.coralText}`, background: colors.white, color: colors.coralText, cursor: "pointer" }}>
                      Remove Full now
                    </button>
                  )}
                </div>
                {msg && <span style={{ fontWeight: 700 }}>{msg}</span>}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem", minWidth: 280 }}>
                <strong>Plan history</strong>
                {r.grants.length === 0 && <span>None (Free)</span>}
                {r.grants.map((g) => (
                  <span key={g.id} style={{ fontSize: "0.8rem", opacity: g.revoked_at ? 0.5 : 1, textDecoration: g.revoked_at ? "line-through" : undefined }}>
                    {g.plan_id} · {g.source} · {d(g.starts_at)} → {d(g.ends_at)} {g.note ? `· ${g.note}` : ""}
                  </span>
                ))}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem", minWidth: 240 }}>
                <strong>Devices</strong>
                {r.devices.length === 0 && <span>None yet</span>}
                {r.devices.map((x) => (
                  <span key={x.id} style={{ fontSize: "0.8rem", display: "flex", gap: "0.5rem", alignItems: "center" }}>
                    {[x.label, [x.last_city, x.last_country].filter(Boolean).join(", "), d(x.last_seen_at)].filter(Boolean).join(" · ")}
                    <button type="button" onClick={() => act({ action: "remove_device", deviceId: x.id })} style={{ fontSize: "0.72rem", fontWeight: 800, border: "none", background: "none", color: colors.coralText, cursor: "pointer", textDecoration: "underline" }}>
                      remove
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
