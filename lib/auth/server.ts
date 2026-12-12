import "server-only";
import { createHash, createHmac, randomBytes, randomInt } from "crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SignJWT, jwtVerify, decodeJwt } from "jose";
import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { uncachedFetch } from "@/lib/supabase/uncachedFetch";
import {
  CODE_LENGTH,
  canRemoveDevice,
  deviceDecision,
  deviceLabel,
  monthStartUtc,
  sessionExpiry,
} from "@/lib/auth/rules";

// Server side of teacher sign-in (app/api/auth/*): email codes, rate limits,
// trusted devices and the one-active-session rule. The tables are in
// supabase/migrations/0035_sign_in_and_devices.sql; the rules themselves
// (limits, counts) in lib/auth/rules.ts.
//
// A sign-in never hands the browser a password session: once the person is
// proven (right code, or right password on a known device), the server makes
// a fresh Supabase session for them (an admin magic link it redeems itself,
// so no Supabase email is sent), records it as the teacher's one active
// session and signs the others out.

export const DEVICE_COOKIE = "ritmo_device";
const DEVICE_COOKIE_MAX_AGE = 60 * 60 * 24 * 400;

export type Admin = SupabaseClient;
export const admin = () => createAdminSupabaseClient();

function secret(): Uint8Array {
  const s = process.env.AUTH_CODE_SECRET || process.env.STUDENT_SESSION_SECRET;
  if (!s) throw new Error("AUTH_CODE_SECRET is not set");
  return new TextEncoder().encode(s);
}

// --- request details ---------------------------------------------------------------

export interface RequestMeta {
  ip: string;
  city: string | null;
  country: string | null;
  userAgent: string;
}

export function requestMeta(req: Request): RequestMeta {
  const h = req.headers;
  const ip = (h.get("x-forwarded-for") || "").split(",")[0].trim() || h.get("x-real-ip") || "unknown";
  const rawCity = h.get("x-vercel-ip-city");
  let city: string | null = null;
  try {
    city = rawCity ? decodeURIComponent(rawCity) : null;
  } catch {
    city = rawCity;
  }
  return { ip, city, country: h.get("x-vercel-ip-country"), userAgent: (h.get("user-agent") || "").slice(0, 400) };
}

export function json(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

// --- codes -------------------------------------------------------------------------

export function makeCode(): string {
  return String(randomInt(0, 10 ** CODE_LENGTH)).padStart(CODE_LENGTH, "0");
}

export function hashCode(email: string, code: string): string {
  return createHmac("sha256", Buffer.from(secret())).update(`${email}\n${code}`).digest("hex");
}

export function hashDevice(token: string): string {
  return createHash("sha256").update(`ritmo-device:${token}`).digest("hex");
}

// --- rate limits -------------------------------------------------------------------

export async function rateCount(db: Admin, kind: string, key: string, windowMs: number): Promise<number> {
  const { count } = await db
    .from("auth_rate_events")
    .select("id", { count: "exact", head: true })
    .eq("kind", kind)
    .eq("key", key)
    .gte("created_at", new Date(Date.now() - windowMs).toISOString());
  return count ?? 0;
}

export async function rateHit(db: Admin, kind: string, key: string): Promise<void> {
  await db.from("auth_rate_events").insert({ kind, key });
}

export async function logEvent(
  db: Admin,
  e: { teacherId?: string | null; email?: string | null; kind: string },
  m: RequestMeta
): Promise<void> {
  await db.from("sign_in_events").insert({
    teacher_id: e.teacherId ?? null,
    email: e.email ?? null,
    kind: e.kind,
    ip: m.ip,
    city: m.city,
    country: m.country,
    user_agent: m.userAgent,
  });
}

// --- email (Resend) ----------------------------------------------------------------

export async function sendEmail(to: string, msg: { subject: string; text: string; html: string }): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.AUTH_EMAIL_FROM || "Ritmo Academy <noreply@ritmoacademy.net>";
  if (!key) {
    if (process.env.NODE_ENV !== "production") {
      // Development without a Resend key: the code shows in the server log.
      const code = /\b(\d{3}) (\d{3})\b/.exec(msg.text);
      console.log(`[dev email] to ${to}: ${msg.subject}${code ? ` — code ${code[1]}${code[2]}` : ""}`);
      return true;
    }
    console.error("RESEND_API_KEY is not set: can't send email");
    return false;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject: msg.subject, text: msg.text, html: msg.html }),
  });
  if (!res.ok) console.error("Resend failed", res.status, await res.text().catch(() => ""));
  return res.ok;
}

// --- teachers ----------------------------------------------------------------------

export interface TeacherRow {
  id: string;
  auth_user_id: string;
  name: string;
  email: string;
}

const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

export async function teacherByEmail(db: Admin, email: string): Promise<TeacherRow | null> {
  const { data } = await db
    .from("teachers")
    .select("id, auth_user_id, name, email")
    .ilike("email", likeEscape(email))
    .limit(1)
    .maybeSingle();
  return data ?? null;
}

// The signed-in teacher behind a request's "Authorization: Bearer <token>",
// and whether that session is the active one (the same test as the
// database's public.session_ok()).
export interface AuthedTeacher {
  token: string;
  userId: string;
  email: string;
  teacher: TeacherRow;
  sessionId: string | null;
  active: boolean;
  reason?: "replaced" | "expired" | "signed_out" | "device_removed" | "admin" | "unknown";
  kind?: "main" | "paired";
  groupId?: string;
}

export async function authTeacher(req: Request, db: Admin = admin()): Promise<AuthedTeacher | null> {
  const header = req.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return null;
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return null;
  const { data: teacher } = await db
    .from("teachers")
    .select("id, auth_user_id, name, email")
    .eq("auth_user_id", data.user.id)
    .maybeSingle();
  if (!teacher) return null;

  let sessionId: string | null = null;
  try {
    sessionId = (decodeJwt(token).session_id as string) ?? null;
  } catch {
    sessionId = null;
  }

  const base = { token, userId: data.user.id, email: data.user.email ?? teacher.email, teacher, sessionId };
  const [{ data: group }, { data: session }] = await Promise.all([
    db.from("teacher_active_group").select("group_id").eq("teacher_id", teacher.id).maybeSingle(),
    sessionId
      ? db.from("teacher_sessions").select("group_id, kind, expires_at, ended_at, ended_reason").eq("session_id", sessionId).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  if (!group) return { ...base, active: true }; // not signed in since the change
  if (!session) return { ...base, active: false, reason: "replaced" };
  const extra = { kind: session.kind as "main" | "paired", groupId: session.group_id as string };
  if (session.ended_at) return { ...base, ...extra, active: false, reason: (session.ended_reason as AuthedTeacher["reason"]) || "unknown" };
  if (new Date(session.expires_at).getTime() <= Date.now()) return { ...base, ...extra, active: false, reason: "expired" };
  if (session.group_id !== group.group_id) return { ...base, ...extra, active: false, reason: "replaced" };
  return { ...base, ...extra, active: true };
}

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const list = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.trim().toLowerCase());
}

// --- devices -----------------------------------------------------------------------

export function readDeviceToken(req: Request): string | null {
  const cookie = req.headers.get("cookie") || "";
  const m = new RegExp(`(?:^|;\\s*)${DEVICE_COOKIE}=([A-Za-z0-9_-]{20,})`).exec(cookie);
  return m ? m[1] : null;
}

export function newDeviceToken(): string {
  return randomBytes(32).toString("base64url");
}

export function setDeviceCookie(res: NextResponse, token: string, req: Request): void {
  res.cookies.set(DEVICE_COOKIE, token, {
    httpOnly: true,
    secure: new URL(req.url).protocol === "https:",
    sameSite: "lax",
    path: "/",
    maxAge: DEVICE_COOKIE_MAX_AGE,
  });
}

export async function removalsThisMonth(db: Admin, teacherId: string): Promise<number> {
  const { count } = await db
    .from("teacher_devices")
    .select("id", { count: "exact", head: true })
    .eq("teacher_id", teacherId)
    .eq("removed_by", "teacher")
    .gte("removed_at", monthStartUtc().toISOString());
  return count ?? 0;
}

export async function activeDevices(db: Admin, teacherId: string) {
  const { data } = await db
    .from("teacher_devices")
    .select("id, device_hash, label, created_at, last_seen_at, last_city, last_country")
    .eq("teacher_id", teacherId)
    .is("removed_at", null)
    .order("last_seen_at", { ascending: false });
  return data ?? [];
}

// Removes a device (a "device change", 2 a month) and ends its sessions.
export async function removeDevice(
  db: Admin,
  teacherId: string,
  deviceId: string,
  by: "teacher" | "admin",
  m: RequestMeta
): Promise<{ ok: true } | { ok: false; reason: "change_limit" | "not_found" }> {
  if (by === "teacher" && !canRemoveDevice(await removalsThisMonth(db, teacherId))) {
    await logEvent(db, { teacherId, kind: "change_limit" }, m);
    return { ok: false, reason: "change_limit" };
  }
  const now = new Date().toISOString();
  const { data } = await db
    .from("teacher_devices")
    .update({ removed_at: now, removed_by: by })
    .eq("id", deviceId)
    .eq("teacher_id", teacherId)
    .is("removed_at", null)
    .select("id");
  if (!data?.length) return { ok: false, reason: "not_found" };
  await db
    .from("teacher_sessions")
    .update({ ended_at: now, ended_reason: by === "admin" ? "admin" : "device_removed" })
    .eq("device_id", deviceId)
    .is("ended_at", null);
  await logEvent(db, { teacherId, kind: "device_removed" }, m);
  return { ok: true };
}

// --- pending sign-in (device list full: pick one to remove) ------------------------

interface Pending {
  teacherId: string;
  email: string;
  remember: boolean;
}

export async function pendingToken(p: Pending): Promise<string> {
  return new SignJWT({ ...p, typ: "ritmo-pending" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(secret());
}

export async function readPendingToken(token: string): Promise<Pending | null> {
  try {
    const { payload } = await jwtVerify(token, secret());
    if (payload.typ !== "ritmo-pending") return null;
    return { teacherId: String(payload.teacherId), email: String(payload.email), remember: payload.remember === true };
  } catch {
    return null;
  }
}

// --- making the session --------------------------------------------------------------

export interface MintedSession {
  access_token: string;
  refresh_token: string;
  expires_at: number | undefined;
  session_id: string;
}

export async function mintSession(db: Admin, email: string): Promise<MintedSession> {
  const { data: link, error } = await db.auth.admin.generateLink({ type: "magiclink", email });
  if (error || !link?.properties?.hashed_token) throw new Error(error?.message || "Could not start a session");
  const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { fetch: uncachedFetch() },
  });
  const { data, error: verifyError } = await anon.auth.verifyOtp({ type: "magiclink", token_hash: link.properties.hashed_token });
  if (verifyError || !data.session) throw new Error(verifyError?.message || "Could not start a session");
  const s = data.session;
  return {
    access_token: s.access_token,
    refresh_token: s.refresh_token,
    expires_at: s.expires_at,
    session_id: String(decodeJwt(s.access_token).session_id),
  };
}

export type SignInResult =
  | { status: "signed_in"; session: MintedSession; remember: boolean; deviceToken: string }
  | {
      status: "device_limit";
      pending: string;
      canRemove: boolean;
      devices: { id: string; label: string; lastSeenAt: string; city: string | null; country: string | null }[];
    };

// The person is proven. Check the device, make the session, make it the
// only active one.
export async function finishSignIn(
  db: Admin,
  opts: { teacher: TeacherRow; authEmail: string; deviceToken: string | null; remember: boolean; meta: RequestMeta }
): Promise<SignInResult> {
  const { teacher, meta } = opts;
  const deviceToken = opts.deviceToken || newDeviceToken();
  const deviceHash = hashDevice(deviceToken);
  const devices = await activeDevices(db, teacher.id);
  let device = devices.find((d) => d.device_hash === deviceHash) ?? null;

  const decision = deviceDecision({
    known: !!device,
    activeDevices: devices.length,
    removalsThisMonth: device ? 0 : await removalsThisMonth(db, teacher.id),
  });
  if (!decision.ok) {
    await logEvent(db, { teacherId: teacher.id, kind: "device_limit" }, meta);
    return {
      status: "device_limit",
      pending: await pendingToken({ teacherId: teacher.id, email: opts.authEmail, remember: opts.remember }),
      canRemove: decision.canRemove,
      devices: devices.map((d) => ({ id: d.id, label: d.label, lastSeenAt: d.last_seen_at, city: d.last_city, country: d.last_country })),
    };
  }

  const now = new Date().toISOString();
  if (!device) {
    const { data, error } = await db
      .from("teacher_devices")
      .insert({
        teacher_id: teacher.id,
        device_hash: deviceHash,
        label: deviceLabel(meta.userAgent),
        last_ip: meta.ip,
        last_city: meta.city,
        last_country: meta.country,
      })
      .select("id, device_hash, label, created_at, last_seen_at, last_city, last_country")
      .single();
    if (error || !data) throw new Error(error?.message || "Could not add the device");
    device = data;
    await logEvent(db, { teacherId: teacher.id, kind: "device_added" }, meta);
  } else {
    await db
      .from("teacher_devices")
      .update({ last_seen_at: now, last_ip: meta.ip, last_city: meta.city, last_country: meta.country, label: deviceLabel(meta.userAgent) })
      .eq("id", device.id);
  }

  const session = await mintSession(db, opts.authEmail);
  const groupId = crypto.randomUUID();
  const { error: sessionError } = await db.from("teacher_sessions").insert({
    session_id: session.session_id,
    teacher_id: teacher.id,
    device_id: device!.id,
    group_id: groupId,
    kind: "main",
    remember: opts.remember,
    expires_at: sessionExpiry(opts.remember).toISOString(),
    ip: meta.ip,
    city: meta.city,
    country: meta.country,
    user_agent: meta.userAgent,
  });
  if (sessionError) throw new Error(sessionError.message);

  // This one is now the teacher's only active session.
  const { data: replaced } = await db
    .from("teacher_sessions")
    .update({ ended_at: now, ended_reason: "replaced" })
    .eq("teacher_id", teacher.id)
    .is("ended_at", null)
    .neq("session_id", session.session_id)
    .select("session_id");
  await db.from("teacher_active_group").upsert({ teacher_id: teacher.id, group_id: groupId, updated_at: now });
  // And Supabase forgets the others (their refresh tokens stop working).
  await db.auth.admin.signOut(session.access_token, "others").catch(() => undefined);
  if (replaced?.length) await logEvent(db, { teacherId: teacher.id, kind: "session_replaced" }, meta);
  await logEvent(db, { teacherId: teacher.id, kind: "signed_in" }, meta);

  return { status: "signed_in", session, remember: opts.remember, deviceToken };
}

// The JSON a sign-in route answers, with the device cookie.
export function signInResponse(result: SignInResult, req: Request): NextResponse {
  if (result.status === "device_limit") {
    return json({ status: "device_limit", pending: result.pending, canRemove: result.canRemove, devices: result.devices });
  }
  const res = json({
    status: "signed_in",
    remember: result.remember,
    session: { access_token: result.session.access_token, refresh_token: result.session.refresh_token },
  });
  setDeviceCookie(res, result.deviceToken, req);
  return res;
}
