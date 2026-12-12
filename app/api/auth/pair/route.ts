import { admin, authTeacher, hashCode, json, logEvent, makeCode, mintSession, rateCount, rateHit, requestMeta } from "@/lib/auth/server";
import { PAIR_CODE_TTL_MS, VERIFIES_PER_IP_PER_10_MIN } from "@/lib/auth/rules";

// A second screen for the same teacher: the projector for Class mode, or the
// teacher's phone. It joins the signed-in session's group, so together they
// count as ONE session (a sign-in anywhere else ends both). One paired
// screen at a time; it ends when the main session ends.
//
//   POST {}            (signed-in main screen) → { code, expiresInSeconds }
//   PUT { code }       (the second screen)     → session tokens

const PAIR_KEY = "pair";

export async function POST(req: Request) {
  const db = admin();
  const me = await authTeacher(req, db);
  if (!me || !me.active) return json({ error: "signed_out" }, 401);
  if (me.kind === "paired" || !me.groupId || !me.sessionId) return json({ error: "main_only" }, 400);
  const code = makeCode();
  await db.from("auth_codes").update({ consumed_at: new Date().toISOString() }).eq("purpose", "pair").eq("email", me.teacher.id).is("consumed_at", null);
  await db.from("auth_codes").insert({
    email: me.teacher.id, // pairing codes are keyed by teacher, not email
    purpose: "pair",
    code_hash: hashCode(PAIR_KEY, code),
    expires_at: new Date(Date.now() + PAIR_CODE_TTL_MS).toISOString(),
    max_attempts: 1,
    payload: { teacherId: me.teacher.id, groupId: me.groupId, mainSession: me.sessionId, authEmail: me.email },
  });
  return json({ code, expiresInSeconds: PAIR_CODE_TTL_MS / 1000 });
}

export async function PUT(req: Request) {
  const db = admin();
  const meta = requestMeta(req);
  if ((await rateCount(db, "verify_ip", meta.ip, 600_000)) >= VERIFIES_PER_IP_PER_10_MIN) return json({ error: "too_many" }, 429);
  await rateHit(db, "verify_ip", meta.ip);
  const { code } = (await req.json().catch(() => ({}))) as { code?: string };
  const clean = String(code ?? "").replace(/\D/g, "");
  if (clean.length !== 6) return json({ error: "wrong" }, 400);

  const now = new Date().toISOString();
  const { data: rows } = await db
    .from("auth_codes")
    .update({ consumed_at: now })
    .eq("purpose", "pair")
    .eq("code_hash", hashCode(PAIR_KEY, clean))
    .is("consumed_at", null)
    .gt("expires_at", now)
    .select("payload");
  const p = rows?.[0]?.payload as { teacherId: string; groupId: string; mainSession: string; authEmail: string } | undefined;
  if (!p) return json({ error: "wrong" }, 400);

  // The main session must still be the active one.
  const [{ data: group }, { data: main }] = await Promise.all([
    db.from("teacher_active_group").select("group_id").eq("teacher_id", p.teacherId).maybeSingle(),
    db.from("teacher_sessions").select("expires_at, ended_at").eq("session_id", p.mainSession).maybeSingle(),
  ]);
  if (!group || group.group_id !== p.groupId || !main || main.ended_at) return json({ error: "expired" }, 400);

  // One paired screen at a time.
  await db.from("teacher_sessions").update({ ended_at: now, ended_reason: "replaced" }).eq("group_id", p.groupId).eq("kind", "paired").is("ended_at", null);
  const session = await mintSession(db, p.authEmail);
  await db.from("teacher_sessions").insert({
    session_id: session.session_id,
    teacher_id: p.teacherId,
    group_id: p.groupId,
    kind: "paired",
    remember: false,
    expires_at: main.expires_at,
    ip: meta.ip,
    city: meta.city,
    country: meta.country,
    user_agent: meta.userAgent,
  });
  await logEvent(db, { teacherId: p.teacherId, kind: "paired" }, meta);
  return json({ status: "signed_in", remember: false, session: { access_token: session.access_token, refresh_token: session.refresh_token } });
}
