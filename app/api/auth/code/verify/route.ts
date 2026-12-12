import {
  admin,
  finishSignIn,
  hashCode,
  json,
  logEvent,
  rateCount,
  rateHit,
  readDeviceToken,
  requestMeta,
  signInResponse,
  teacherByEmail,
} from "@/lib/auth/server";
import { VERIFIES_PER_IP_PER_10_MIN, attemptsLeft, checkCode, normalizeEmail } from "@/lib/auth/rules";
import { timingSafeEqual } from "crypto";

// POST { email, code, remember } → signed in (session tokens + device
// cookie), or the device list when it is full, or why not.

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const email = normalizeEmail(String(body.email ?? ""));
  const code = String(body.code ?? "").replace(/\D/g, "");
  const remember = body.remember === true;
  const db = admin();
  const meta = requestMeta(req);

  if ((await rateCount(db, "verify_ip", meta.ip, 600_000)) >= VERIFIES_PER_IP_PER_10_MIN) {
    return json({ error: "too_many" }, 429);
  }
  await rateHit(db, "verify_ip", meta.ip);

  const { data: row } = await db
    .from("auth_codes")
    .select("id, purpose, code_hash, expires_at, attempts, max_attempts, consumed_at, payload")
    .eq("email", email)
    .in("purpose", ["sign_in", "sign_up", "new_device"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const expected = row ? Buffer.from(row.code_hash, "hex") : Buffer.alloc(32);
  const given = Buffer.from(hashCode(email, code), "hex");
  const matches = code.length === 6 && expected.length === given.length && timingSafeEqual(expected, given);
  const decision = checkCode(row, matches);

  if (decision !== "ok") {
    if (decision === "wrong" && row) {
      await db.from("auth_codes").update({ attempts: row.attempts + 1 }).eq("id", row.id);
      await logEvent(db, { email, kind: "code_bad" }, meta);
      const left = attemptsLeft({ ...row, attempts: row.attempts + 1 });
      return json({ error: left > 0 ? "wrong" : "too_many_attempts", attemptsLeft: left }, 400);
    }
    return json({ error: decision }, 400);
  }

  // Right code: it can't be used again.
  const { data: claimed } = await db
    .from("auth_codes")
    .update({ consumed_at: new Date().toISOString() })
    .eq("id", row!.id)
    .is("consumed_at", null)
    .select("id");
  if (!claimed?.length) return json({ error: "used" }, 400);

  let teacher = await teacherByEmail(db, email);
  if (row!.purpose === "sign_up" && !teacher) {
    const p = (row!.payload || {}) as Record<string, unknown>;
    const { data: created, error } = await db.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { name: String(p.name || email.split("@")[0]) },
    });
    if (error || !created.user) return json({ error: "server", message: error?.message }, 500);
    // The database made the teachers row and the 7-day trial (handle_new_teacher).
    teacher = await teacherByEmail(db, email);
    if (!teacher) return json({ error: "server" }, 500);
    await db
      .from("teachers")
      .update({
        phone_e164: p.phone ?? null,
        phone_country: p.phoneCountry ?? null,
        consent_contact: p.consentContact === true,
        consent_marketing: p.consentMarketing === true,
      })
      .eq("id", teacher.id);
  }
  if (!teacher) return json({ error: "no_account" }, 404);
  await logEvent(db, { teacherId: teacher.id, email, kind: "code_ok" }, meta);

  const { data: user } = await db.auth.admin.getUserById(teacher.auth_user_id);
  const result = await finishSignIn(db, {
    teacher,
    authEmail: user?.user?.email ?? email,
    deviceToken: readDeviceToken(req),
    remember,
    meta,
  });
  return signInResponse(result, req);
}
