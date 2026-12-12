import { admin, authTeacher, isAdminEmail, json, removeDevice, requestMeta } from "@/lib/auth/server";
import { monthStartUtc, unusualFlags } from "@/lib/auth/rules";

// The admin page (only the emails in ADMIN_EMAILS).
//   GET                                          every teacher: plan, trial, phone,
//                                                consents, devices, recent sign-ins, flags
//   POST { teacherId, action: "grant", endsAt, note }   give Full until endsAt
//   POST { teacherId, action: "remove" }                 end every running Full grant now
//   POST { teacherId, action: "remove_device", deviceId }

async function requireAdmin(req: Request) {
  const db = admin();
  const me = await authTeacher(req, db);
  if (!me || !me.active || !isAdminEmail(me.email)) return { db, me: null };
  return { db, me };
}

const DAY = 86_400_000;

export async function GET(req: Request) {
  const { db, me } = await requireAdmin(req);
  if (!me) return json({ error: "forbidden" }, 403);

  const since30 = new Date(Date.now() - 30 * DAY).toISOString();
  const [teachers, grants, devices, sessions, events] = await Promise.all([
    db.from("teachers").select("id, name, email, created_at, phone_e164, phone_country, consent_contact, consent_marketing, consent_contact_at, consent_marketing_at").order("created_at", { ascending: false }),
    db.from("teacher_plan_grants").select("id, teacher_id, plan_id, source, starts_at, ends_at, revoked_at, note, created_by").order("created_at", { ascending: false }),
    db.from("teacher_devices").select("id, teacher_id, label, created_at, last_seen_at, last_city, last_country, removed_at, removed_by"),
    db.from("teacher_sessions").select("teacher_id, kind, created_at, city, country, ended_reason, ended_at").gte("created_at", since30).order("created_at", { ascending: false }),
    db.from("sign_in_events").select("teacher_id, kind, created_at").gte("created_at", since30),
  ]);

  const now = Date.now();
  const rows = (teachers.data ?? []).map((t) => {
    const tg = (grants.data ?? []).filter((g) => g.teacher_id === t.id);
    const running = tg.filter((g) => !g.revoked_at && new Date(g.starts_at).getTime() <= now && (!g.ends_at || new Date(g.ends_at).getTime() > now));
    const best = running.find((g) => g.plan_id === "full") ?? null;
    const trial = tg.find((g) => g.source === "trial") ?? null;
    const td = (devices.data ?? []).filter((d) => d.teacher_id === t.id);
    const ts = (sessions.data ?? []).filter((s) => s.teacher_id === t.id);
    const te = (events.data ?? []).filter((e) => e.teacher_id === t.id);
    const count = (kind: string, ms: number) => te.filter((e) => e.kind === kind && now - new Date(e.created_at).getTime() <= ms).length;
    const flags = unusualFlags({
      signIns: ts.filter((s) => s.kind === "main").map((s) => ({ at: s.created_at, country: s.country, city: s.city })),
      badCodesLast24h: count("code_bad", DAY),
      deviceRemovalsThisMonth: td.filter((d) => d.removed_by === "teacher" && d.removed_at && new Date(d.removed_at) >= monthStartUtc()).length,
      deviceLimitHitsLast30d: count("device_limit", 30 * DAY),
      sessionsReplacedLast7d: count("session_replaced", 7 * DAY),
    });
    return {
      ...t,
      plan: best ? "full" : "free",
      planSource: best?.source ?? null,
      planEndsAt: best?.ends_at ?? null,
      trialEndsAt: trial?.ends_at ?? null,
      grants: tg,
      devices: td.filter((d) => !d.removed_at),
      removedDevices: td.filter((d) => d.removed_at).length,
      recentSignIns: ts.filter((s) => s.kind === "main").slice(0, 5),
      flags,
    };
  });
  return json({ teachers: rows });
}

export async function POST(req: Request) {
  const { db, me } = await requireAdmin(req);
  if (!me) return json({ error: "forbidden" }, 403);
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const teacherId = String(body.teacherId ?? "");
  if (!teacherId) return json({ error: "bad_request" }, 400);

  if (body.action === "grant") {
    const endsAt = new Date(String(body.endsAt ?? ""));
    if (Number.isNaN(endsAt.getTime()) || endsAt.getTime() <= Date.now()) return json({ error: "bad_end_date" }, 400);
    const { error } = await db.from("teacher_plan_grants").insert({
      teacher_id: teacherId,
      plan_id: "full",
      source: "admin",
      ends_at: endsAt.toISOString(),
      note: String(body.note ?? "").slice(0, 300) || null,
      created_by: me.email,
    });
    return error ? json({ error: error.message }, 400) : json({ ok: true });
  }

  if (body.action === "remove") {
    const now = new Date().toISOString();
    const { data, error } = await db
      .from("teacher_plan_grants")
      .update({ revoked_at: now, note: `Removed by ${me.email} on ${now.slice(0, 10)}` })
      .eq("teacher_id", teacherId)
      .eq("plan_id", "full")
      .is("revoked_at", null)
      .or(`ends_at.is.null,ends_at.gt.${now}`)
      .select("id");
    return error ? json({ error: error.message }, 400) : json({ ok: true, removed: data?.length ?? 0 });
  }

  if (body.action === "remove_device") {
    const result = await removeDevice(db, teacherId, String(body.deviceId ?? ""), "admin", requestMeta(req));
    return result.ok ? json({ ok: true }) : json({ error: result.reason }, 400);
  }

  return json({ error: "bad_request" }, 400);
}
