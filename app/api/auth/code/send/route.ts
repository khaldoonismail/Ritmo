import { admin, hashCode, json, logEvent, makeCode, rateCount, rateHit, requestMeta, sendEmail, teacherByEmail } from "@/lib/auth/server";
import { codeEmail } from "@/lib/auth/email";
import { CODE_TTL_MS, canSendCode, isEmail, normalizeEmail, toE164 } from "@/lib/auth/rules";
import { countryByCode } from "@/lib/countries";

// POST { email, purpose: "sign_in" | "sign_up", name?, phoneCountry?, phone?,
//        consentContact?, consentMarketing? }
// Sends a 6-digit code (10 minutes, 5 tries). One code a minute per email,
// 5 an hour per email, 20 an hour per IP. Sign-up details wait with the
// code and become the account only when the code is right.

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const email = normalizeEmail(String(body.email ?? ""));
  const purpose = body.purpose === "sign_up" ? "sign_up" : "sign_in";
  if (!isEmail(email)) return json({ error: "bad_email" }, 400);

  const db = admin();
  const meta = requestMeta(req);
  const existing = await teacherByEmail(db, email);
  if (purpose === "sign_in" && !existing) return json({ error: "no_account" }, 404);
  if (purpose === "sign_up" && existing) return json({ error: "has_account" }, 409);

  let payload: Record<string, unknown> = {};
  if (purpose === "sign_up") {
    const name = String(body.name ?? "").trim().slice(0, 120);
    if (!name) return json({ error: "no_name" }, 400);
    let phone: string | null = null;
    const country = countryByCode(String(body.phoneCountry ?? "AE"));
    if (String(body.phone ?? "").trim()) {
      phone = toE164(country.dial, String(body.phone));
      if (!phone) return json({ error: "bad_phone" }, 400);
    }
    payload = {
      name,
      phone,
      phoneCountry: phone ? country.code : null,
      consentContact: body.consentContact === true,
      consentMarketing: body.consentMarketing === true,
    };
  }

  // Rate limits.
  const { data: last } = await db
    .from("auth_codes")
    .select("created_at")
    .eq("email", email)
    .in("purpose", ["sign_in", "sign_up", "new_device"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const [perEmail, perIp] = await Promise.all([
    rateCount(db, "send_email", email, 3_600_000),
    rateCount(db, "send_ip", meta.ip, 3_600_000),
  ]);
  const decision = canSendCode({
    lastSentAt: last ? new Date(last.created_at) : null,
    sentToEmailLastHour: perEmail,
    sentFromIpLastHour: perIp,
  });
  if (!decision.ok) {
    return decision.reason === "wait"
      ? json({ error: "wait", retryInSeconds: Math.ceil(decision.retryInMs / 1000) }, 429)
      : json({ error: "too_many" }, 429);
  }

  // A new code replaces any older one for this email.
  await db
    .from("auth_codes")
    .update({ consumed_at: new Date().toISOString() })
    .eq("email", email)
    .is("consumed_at", null)
    .in("purpose", ["sign_in", "sign_up", "new_device"]);

  const code = makeCode();
  const { error } = await db.from("auth_codes").insert({
    email,
    purpose,
    code_hash: hashCode(email, code),
    expires_at: new Date(Date.now() + CODE_TTL_MS).toISOString(),
    ip: meta.ip,
    payload,
  });
  if (error) return json({ error: "server" }, 500);
  await Promise.all([rateHit(db, "send_email", email), rateHit(db, "send_ip", meta.ip)]);

  const sent = await sendEmail(email, codeEmail(purpose, code));
  await logEvent(db, { teacherId: existing?.id, email, kind: sent ? "code_sent" : "code_send_failed" }, meta);
  if (!sent) return json({ error: "email_failed" }, 502);
  return json({ ok: true, resendInSeconds: 60, expiresInSeconds: CODE_TTL_MS / 1000 });
}
