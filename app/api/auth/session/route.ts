import { decodeJwt } from "jose";
import { admin, authTeacher, isAdminEmail, json } from "@/lib/auth/server";

// A replaced session is also forgotten by Supabase, so its token no longer
// passes authTeacher. Its row still says why it ended: tell the old browser
// "signed in on another device", not just "signed out". (Only the reason is
// told; the token proves nothing here.)
async function endedReason(req: Request, db: ReturnType<typeof admin>): Promise<string> {
  const header = req.headers.get("authorization") || "";
  try {
    const sessionId = header.startsWith("Bearer ") ? String(decodeJwt(header.slice(7)).session_id ?? "") : "";
    if (!/^[0-9a-f-]{36}$/i.test(sessionId)) return "signed_out";
    const { data } = await db.from("teacher_sessions").select("ended_reason").eq("session_id", sessionId).maybeSingle();
    return (data?.ended_reason as string) || "signed_out";
  } catch {
    return "signed_out";
  }
}

// GET — is this browser's session still the teacher's active one? The
// teacher pages ask every minute (components/auth/SessionGuard.tsx) and sign
// out with a kind message when it isn't (signed in somewhere else, expired,
// device removed). DELETE — sign out (ends a paired screen too).

export async function GET(req: Request) {
  const db = admin();
  const me = await authTeacher(req, db);
  if (!me) return json({ active: false, reason: await endedReason(req, db) });
  if (me.active && me.sessionId) {
    await db.from("teacher_sessions").update({ last_seen_at: new Date().toISOString() }).eq("session_id", me.sessionId);
  }
  return json({ active: me.active, reason: me.reason ?? null, kind: me.kind ?? "main", admin: me.active && isAdminEmail(me.email) });
}

export async function DELETE(req: Request) {
  const db = admin();
  const me = await authTeacher(req, db);
  if (!me) return json({ ok: true });
  const now = new Date().toISOString();
  if (me.sessionId) {
    await db.from("teacher_sessions").update({ ended_at: now, ended_reason: "signed_out" }).eq("session_id", me.sessionId).is("ended_at", null);
    if (me.kind === "main" && me.groupId) {
      await db
        .from("teacher_sessions")
        .update({ ended_at: now, ended_reason: "signed_out" })
        .eq("group_id", me.groupId)
        .eq("kind", "paired")
        .is("ended_at", null);
    }
  }
  await db.auth.admin.signOut(me.token, "local").catch(() => undefined);
  return json({ ok: true });
}
