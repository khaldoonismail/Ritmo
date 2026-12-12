import { createClient } from "@supabase/supabase-js";
import {
  admin,
  finishSignIn,
  hashCode,
  hashDevice,
  json,
  logEvent,
  makeCode,
  rateCount,
  rateHit,
  readDeviceToken,
  requestMeta,
  sendEmail,
  signInResponse,
  teacherByEmail,
} from "@/lib/auth/server";
import { codeEmail } from "@/lib/auth/email";
import { CODE_TTL_MS, PASSWORD_TRIES_PER_IP_PER_10_MIN, canSendCode, normalizeEmail } from "@/lib/auth/rules";
import { uncachedFetch } from "@/lib/supabase/uncachedFetch";

// POST { email, password, remember } — for teachers who keep a password.
// On a device the teacher already uses: signed in. On a new device: the
// password is right, but the email code is needed too ("needCode").

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const email = normalizeEmail(String(body.email ?? ""));
  const password = String(body.password ?? "");
  const remember = body.remember === true;
  const db = admin();
  const meta = requestMeta(req);

  if ((await rateCount(db, "password_ip", meta.ip, 600_000)) >= PASSWORD_TRIES_PER_IP_PER_10_MIN) {
    return json({ error: "too_many" }, 429);
  }
  await rateHit(db, "password_ip", meta.ip);

  const teacher = await teacherByEmail(db, email);
  const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { fetch: uncachedFetch() },
  });
  const { data, error } = await anon.auth.signInWithPassword({ email, password });
  if (error || !data.session || !teacher) {
    await logEvent(db, { teacherId: teacher?.id, email, kind: "password_bad" }, meta);
    return json({ error: "wrong_password" }, 400);
  }
  // Only a check: the session the server makes below is the one used.
  await db.auth.admin.signOut(data.session.access_token, "local").catch(() => undefined);
  await logEvent(db, { teacherId: teacher.id, email, kind: "password_ok" }, meta);

  const token = readDeviceToken(req);
  let known = false;
  if (token) {
    const { data: device } = await db
      .from("teacher_devices")
      .select("id")
      .eq("teacher_id", teacher.id)
      .eq("device_hash", hashDevice(token))
      .is("removed_at", null)
      .maybeSingle();
    known = !!device;
  }

  if (!known) {
    // New device: send the email code as well.
    const { data: last } = await db
      .from("auth_codes")
      .select("created_at")
      .eq("email", email)
      .in("purpose", ["sign_in", "sign_up", "new_device"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const decision = canSendCode({
      lastSentAt: last ? new Date(last.created_at) : null,
      sentToEmailLastHour: await rateCount(db, "send_email", email, 3_600_000),
      sentFromIpLastHour: await rateCount(db, "send_ip", meta.ip, 3_600_000),
    });
    if (decision.ok) {
      await db.from("auth_codes").update({ consumed_at: new Date().toISOString() }).eq("email", email).is("consumed_at", null);
      const code = makeCode();
      await db.from("auth_codes").insert({
        email,
        purpose: "new_device",
        code_hash: hashCode(email, code),
        expires_at: new Date(Date.now() + CODE_TTL_MS).toISOString(),
        ip: meta.ip,
      });
      await Promise.all([rateHit(db, "send_email", email), rateHit(db, "send_ip", meta.ip)]);
      await sendEmail(email, codeEmail("new_device", code));
      await logEvent(db, { teacherId: teacher.id, email, kind: "code_sent" }, meta);
    }
    const resendInSeconds = decision.ok ? 60 : decision.reason === "wait" ? Math.ceil(decision.retryInMs / 1000) : 60;
    return json({ status: "need_code", resendInSeconds });
  }

  const { data: user } = await db.auth.admin.getUserById(teacher.auth_user_id);
  const result = await finishSignIn(db, { teacher, authEmail: user?.user?.email ?? email, deviceToken: token, remember, meta });
  return signInResponse(result, req);
}
