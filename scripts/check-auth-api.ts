// End-to-end checks of sign-in, devices, sessions, plans and inheritance
// through the real API routes and database. Needs the dev server running
// (BASE_URL, default http://localhost:3000) and migrations 0034–0035 applied.
// Makes throwaway teachers (plans-check-*@example.com) and deletes them,
// with everything they own, at the end. Run: npm run check:auth-api
import { createHmac, randomUUID } from "crypto";
import { createClient } from "@supabase/supabase-js";
import { SignJWT } from "jose";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const db = createClient(URL_, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const SECRET = process.env.AUTH_CODE_SECRET || process.env.STUDENT_SESSION_SECRET!;
const PREVIEW = process.env.MAINTENANCE_BYPASS_SECRET;

let passes = 0;
let failures = 0;
function ok(cond: unknown, label: string, extra?: unknown) {
  if (cond) {
    passes++;
    console.log(`ok - ${label}`);
  } else {
    failures++;
    console.log(`FAIL - ${label}`, extra ?? "");
  }
}

const run = randomUUID().slice(0, 8);
const emails: string[] = [];
const newEmail = (tag: string) => {
  const e = `plans-check-${run}-${tag}@example.com`;
  emails.push(e);
  return e;
};
const hash = (email: string, code: string) => createHmac("sha256", SECRET).update(`${email}\n${code}`).digest("hex");

interface Res {
  status: number;
  body: any;
  cookie: string | null;
}
async function call(path: string, opts: { method?: string; body?: unknown; ip?: string; device?: string | null; token?: string; cookie?: string } = {}): Promise<Res> {
  const headers: Record<string, string> = { "Content-Type": "application/json", "x-forwarded-for": opts.ip ?? `10.9.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` };
  const cookies: string[] = [];
  if (PREVIEW) cookies.push(`ritmo_preview=${PREVIEW}`);
  if (opts.device) cookies.push(`ritmo_device=${opts.device}`);
  if (opts.cookie) cookies.push(opts.cookie);
  if (cookies.length) headers.cookie = cookies.join("; ");
  if (opts.token) headers.authorization = `Bearer ${opts.token}`;
  const res = await fetch(BASE + path, { method: opts.method ?? (opts.body ? "POST" : "GET"), headers, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const set = res.headers.get("set-cookie");
  const m = set ? /ritmo_device=([^;]+)/.exec(set) : null;
  return { status: res.status, body: await res.json().catch(() => ({})), cookie: m ? m[1] : null };
}

// Replace the newest code for this email with a known one.
async function plantCode(email: string, code: string, patch: Record<string, unknown> = {}) {
  const { data } = await db.from("auth_codes").select("id").eq("email", email).is("consumed_at", null).order("created_at", { ascending: false }).limit(1).single();
  await db.from("auth_codes").update({ code_hash: hash(email, code), ...patch }).eq("id", data!.id);
}

async function signUp(email: string, device: string | null, extra: Record<string, unknown> = {}) {
  const sent = await call("/api/auth/code/send", { body: { email, purpose: "sign_up", name: "Plans Check", ...extra } });
  await plantCode(email, "111111");
  const v = await call("/api/auth/code/verify", { body: { email, code: "111111", remember: true }, device });
  return { sent, v };
}

async function signIn(email: string, device: string | null) {
  // Skip the 60 s wait and the 5-an-hour limit (both checked on their own above).
  await db.from("auth_codes").update({ created_at: new Date(Date.now() - 120_000).toISOString() }).eq("email", email);
  await db.from("auth_rate_events").delete().eq("key", email);
  const sent = await call("/api/auth/code/send", { body: { email, purpose: "sign_in" } });
  if (sent.status !== 200) return { sent, v: sent };
  await plantCode(email, "222222");
  const v = await call("/api/auth/code/verify", { body: { email, code: "222222", remember: false }, device });
  return { sent, v };
}

const asTeacher = (token: string) => createClient(URL_, ANON, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });

async function main() {
  console.log(`--- sign-up (${BASE})`);
  const a = newEmail("a");
  const deviceA = `device-a-${run}-xxxxxxxxxxxxxxxxxxxxxxxx`;
  const { sent, v } = await signUp(a, deviceA, { phoneCountry: "AE", phone: "050 123 4567", consentContact: true, consentMarketing: false });
  ok(sent.status === 200 && sent.body.resendInSeconds === 60, "a sign-up code is sent (resend after 60 s)");
  ok(v.body.status === "signed_in" && v.body.session?.access_token, "the right code signs the new teacher in", v.body);
  const tokenA1 = v.body.session?.access_token as string;
  const { data: teacherA } = await db.from("teachers").select("id, phone_e164, phone_country, consent_contact, consent_marketing").ilike("email", a).single();
  ok(teacherA?.phone_e164 === "+971501234567" && teacherA.phone_country === "AE", "phone saved as E.164 with its country");
  ok(teacherA?.consent_contact === true && teacherA.consent_marketing === false, "the two consents are saved separately");
  const { data: grants } = await db.from("teacher_plan_grants").select("source, plan_id, starts_at, ends_at").eq("teacher_id", teacherA!.id);
  const trial = grants?.find((g) => g.source === "trial");
  ok(trial && Math.abs(new Date(trial.ends_at).getTime() - new Date(trial.starts_at).getTime() - 7 * 86_400_000) < 5000, "a 7-day Full trial starts at sign-up");
  const plan = await call("/api/plan/me", { token: tokenA1 });
  ok(plan.body.plan?.id === "full" && plan.body.source === "trial" && plan.body.viewer === "teacher", "the teacher's plan: Full trial");
  ok(new Set((await db.from("teacher_devices").select("id").eq("teacher_id", teacherA!.id)).data!.map((x) => x.id)).size === 1, "the sign-up device is the first trusted device");

  console.log("--- private teacher columns (0036)");
  const own = await asTeacher(tokenA1).rpc("my_teacher_contact");
  ok(own.data?.email === a && own.data?.phone_e164 === "+971501234567" && own.data?.consent_contact === true, "the teacher reads their own email, phone and consents", own.error);
  const ownTable = await asTeacher(tokenA1).from("teachers").select("id, name").eq("id", teacherA!.id);
  ok(ownTable.data?.length === 1, "the teacher still reads their own id and name from the table", ownTable.error);
  const ownEmail = await asTeacher(tokenA1).from("teachers").select("email").eq("id", teacherA!.id);
  ok(!!ownEmail.error && !ownEmail.data, "email can't be read from the table, even one's own");
  const visitor = createClient(URL_, ANON, { auth: { persistSession: false } });
  const visitorRead = await visitor.from("teachers").select("email, phone_e164").limit(1);
  ok(!!visitorRead.error, "a visitor can't read teachers' email or phone");
  const visitorNames = await visitor.from("games").select("id, teachers(name)").eq("is_public", true).limit(3);
  ok(!visitorNames.error, "the library's \"by <name>\" still loads for anyone", visitorNames.error);
  const visitorRpc = await visitor.rpc("my_teacher_contact");
  ok(!!visitorRpc.error || visitorRpc.data === null, "a visitor can't call my_teacher_contact()");
  const setPhone = await asTeacher(tokenA1).from("teachers").update({ phone_e164: "+971509876543", consent_marketing: true }).eq("id", teacherA!.id);
  const afterSet = await db.from("teachers").select("phone_e164, consent_marketing").eq("id", teacherA!.id).single();
  ok(!setPhone.error && afterSet.data?.phone_e164 === "+971509876543" && afterSet.data.consent_marketing === true, "the teacher can still save their phone and consents (settings)", setPhone.error);
  const setEmail = await asTeacher(tokenA1).from("teachers").update({ email: "someone-else@example.com" }).eq("id", teacherA!.id);
  const emailAfter = await db.from("teachers").select("email").eq("id", teacherA!.id).single();
  ok(!!setEmail.error && emailAfter.data?.email === a, "the teacher can't change their email in the table");

  console.log("--- codes: resend wait, attempts, expiry, rate limit");
  const again = await call("/api/auth/code/send", { body: { email: a, purpose: "sign_in" } });
  ok(again.status === 429 && again.body.error === "wait" && again.body.retryInSeconds > 0, "a new code only after 60 s");
  await db.from("auth_codes").update({ created_at: new Date(Date.now() - 120_000).toISOString() }).eq("email", a);
  await call("/api/auth/code/send", { body: { email: a, purpose: "sign_in" } });
  await plantCode(a, "333333");
  let last: Res | null = null;
  for (let i = 1; i <= 5; i++) last = await call("/api/auth/code/verify", { body: { email: a, code: "000000" }, device: deviceA });
  ok(last?.body.error === "too_many_attempts" && last.body.attemptsLeft === 0, "5 wrong codes: the code is dead");
  const afterDead = await call("/api/auth/code/verify", { body: { email: a, code: "333333" }, device: deviceA });
  ok(afterDead.body.error === "too_many_attempts", "after 5 wrong tries the right code no longer works");
  await db.from("auth_codes").update({ created_at: new Date(Date.now() - 120_000).toISOString() }).eq("email", a);
  await call("/api/auth/code/send", { body: { email: a, purpose: "sign_in" } });
  await plantCode(a, "444444", { expires_at: new Date(Date.now() - 1000).toISOString() });
  const expired = await call("/api/auth/code/verify", { body: { email: a, code: "444444" }, device: deviceA });
  ok(expired.body.error === "expired", "a code older than 10 minutes is refused");
  const rateEmail = newEmail("rate");
  await db.from("auth_rate_events").insert(Array.from({ length: 5 }, () => ({ kind: "send_email", key: rateEmail })));
  const limited = await call("/api/auth/code/send", { body: { email: rateEmail, purpose: "sign_up", name: "Rate" } });
  ok(limited.status === 429 && limited.body.error === "too_many", "rate limit: 5 codes an hour per email");
  const ip = `10.250.${run.charCodeAt(0) % 250}.7`;
  await db.from("auth_rate_events").insert(Array.from({ length: 20 }, () => ({ kind: "send_ip", key: ip })));
  const ipLimited = await call("/api/auth/code/send", { body: { email: newEmail("ip"), purpose: "sign_up", name: "Ip" }, ip });
  ok(ipLimited.status === 429 && ipLimited.body.error === "too_many", "rate limit: 20 codes an hour per IP");
  const noAccount = await call("/api/auth/code/send", { body: { email: newEmail("nobody"), purpose: "sign_in" } });
  ok(noAccount.status === 404 && noAccount.body.error === "no_account", "signing in without an account says so");

  console.log("--- one active session");
  const second = await signIn(a, deviceA);
  ok(second.v.body.status === "signed_in", "signing in again on the same device works");
  const tokenA2 = second.v.body.session.access_token as string;
  const old = await call("/api/auth/session", { token: tokenA1 });
  ok(old.body.active === false && old.body.reason === "replaced", "the earlier session is ended (signed in elsewhere)", { status: old.status, body: old.body });
  const meA = (await db.from("teachers").select("id").eq("email", a).single()).data!.id;
  const oldRead = await asTeacher(tokenA1).from("teachers").select("id").eq("id", meA);
  ok((oldRead.data ?? []).length === 0, "the database refuses the earlier session");
  const nowRead = await asTeacher(tokenA2).from("teachers").select("id").eq("id", meA);
  ok((nowRead.data ?? []).length === 1, "the new session works", { error: nowRead.error, data: nowRead.data });

  console.log("--- class screen (paired) counts as the same session");
  const pairStart = await call("/api/auth/pair", { body: {}, token: tokenA2 });
  ok(/^\d{6}$/.test(pairStart.body.code ?? ""), "the main screen gets a pairing code");
  const paired = await call("/api/auth/pair", { method: "PUT", body: { code: pairStart.body.code } });
  ok(paired.body.status === "signed_in", "the class screen joins with the code");
  const pairedToken = paired.body.session?.access_token as string;
  ok((await call("/api/auth/session", { token: pairedToken })).body.active === true && (await call("/api/auth/session", { token: tokenA2 })).body.active === true, "both screens are active together");
  const reuse = await call("/api/auth/pair", { method: "PUT", body: { code: pairStart.body.code } });
  ok(reuse.body.error === "wrong", "a pairing code works once");

  console.log("--- devices: 3 at most, 2 changes a month");
  const third = await signIn(a, `device-b-${run}-xxxxxxxxxxxxxxxxxxxxxxxx`);
  ok(third.v.body.status === "signed_in", "a 2nd device is added");
  ok((await call("/api/auth/session", { token: pairedToken })).body.active === false, "signing in on another device ends the paired class screen too");
  const fourth = await signIn(a, `device-c-${run}-xxxxxxxxxxxxxxxxxxxxxxxx`);
  ok(fourth.v.body.status === "signed_in", "a 3rd device is added");
  const tokenC = fourth.v.body.session.access_token as string;
  const fifth = await signIn(a, `device-d-${run}-xxxxxxxxxxxxxxxxxxxxxxxx`);
  ok(fifth.v.body.status === "device_limit" && fifth.v.body.devices.length === 3 && fifth.v.body.canRemove === true, "a 4th device: choose one to remove", fifth.v.body);
  const swap1 = await call("/api/auth/devices", { body: { pending: fifth.v.body.pending, deviceId: fifth.v.body.devices[2].id }, device: `device-d-${run}-xxxxxxxxxxxxxxxxxxxxxxxx` });
  ok(swap1.body.status === "signed_in", "removing one lets the new device in (change 1 of 2)");
  const listed = await call("/api/auth/devices", { token: swap1.body.session.access_token, device: `device-d-${run}-xxxxxxxxxxxxxxxxxxxxxxxx` });
  ok(listed.body.devices?.length === 3 && listed.body.changesLeft === 1 && listed.body.devices.some((d: any) => d.current), "My devices: 3 devices, 1 change left, this one marked");
  const notCurrent = listed.body.devices.find((d: any) => !d.current);
  const removeOwn = await call("/api/auth/devices", { method: "DELETE", body: { deviceId: listed.body.devices.find((d: any) => d.current).id }, token: swap1.body.session.access_token, device: `device-d-${run}-xxxxxxxxxxxxxxxxxxxxxxxx` });
  ok(removeOwn.body.error === "current_device", "you can't remove the device you're using");
  const removed = await call("/api/auth/devices", { method: "DELETE", body: { deviceId: notCurrent.id }, token: swap1.body.session.access_token, device: `device-d-${run}-xxxxxxxxxxxxxxxxxxxxxxxx` });
  ok(removed.body.ok === true, "My devices: remove (change 2 of 2)");
  await signIn(a, `device-e-${run}-xxxxxxxxxxxxxxxxxxxxxxxx`);
  const blocked = await signIn(a, `device-f-${run}-xxxxxxxxxxxxxxxxxxxxxxxx`);
  ok(blocked.v.body.status === "device_limit" && blocked.v.body.canRemove === false, "after 2 changes this month a 4th device can't swap in");
  const third2 = await call("/api/auth/devices", { body: { pending: blocked.v.body.pending, deviceId: blocked.v.body.devices[0].id }, device: `device-f-${run}-xxxxxxxxxxxxxxxxxxxxxxxx` });
  ok(third2.status === 403 && third2.body.error === "change_limit", "the server refuses a 3rd change this month");
  ok((await call("/api/auth/session", { token: tokenC })).body.active === false, "a removed device's session is ended");

  console.log("--- password: new devices still need the email code");
  const pw = `Pw-${run}-check!`;
  const { data: userA } = await db.from("teachers").select("auth_user_id").ilike("email", a).single();
  await db.auth.admin.updateUserById(userA!.auth_user_id, { password: pw });
  const wrongPw = await call("/api/auth/password", { body: { email: a, password: "nope" } });
  ok(wrongPw.body.error === "wrong_password", "a wrong password is refused");
  await db.from("auth_codes").update({ created_at: new Date(Date.now() - 120_000).toISOString() }).eq("email", a);
  const newDev = await call("/api/auth/password", { body: { email: a, password: pw }, device: `device-g-${run}-xxxxxxxxxxxxxxxxxxxxxxxx` });
  ok(newDev.body.status === "need_code", "right password on a new device: the email code is needed too");
  const knownDev = await call("/api/auth/password", { body: { email: a, password: pw }, device: `device-e-${run}-xxxxxxxxxxxxxxxxxxxxxxxx` });
  ok(knownDev.body.status === "signed_in", "right password on a known device: signed in");
  const tokenPw = knownDev.body.session?.access_token as string;

  console.log("--- limits on the server, and students inherit the plan");
  const t = asTeacher(tokenPw);
  const c1 = await t.from("classes").insert({ teacher_id: teacherA!.id, name: "Check 1", join_code: `ck${run}1` }).select("id").single();
  const c2 = await t.from("classes").insert({ teacher_id: teacherA!.id, name: "Check 2", join_code: `ck${run}2` }).select("id").single();
  ok(!c1.error && !c2.error, "on the trial (Full): 2 classes");
  const { data: student } = await t.from("students").insert({ class_id: c1.data!.id, name: "Student", pin: "1234" }).select("id").single();
  const studentToken = await new SignJWT({ studentId: student!.id, classId: c1.data!.id, name: "Student" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(process.env.STUDENT_SESSION_SECRET!));
  const sPlan = await call("/api/plan/me", { cookie: `ritmo_student_session=${studentToken}` });
  ok(sPlan.body.viewer === "student" && sPlan.body.plan.id === "full", "a student gets their teacher's plan (Full trial)");
  await db.from("teacher_plan_grants").update({ starts_at: new Date(Date.now() - 10 * 86_400_000).toISOString(), ends_at: new Date(Date.now() - 1000).toISOString() }).eq("teacher_id", teacherA!.id);
  const sPlan2 = await call("/api/plan/me", { cookie: `ritmo_student_session=${studentToken}` });
  ok(sPlan2.body.plan.id === "free", "trial over: the student gets Free too");
  const tPlan = await call("/api/plan/me", { token: tokenPw });
  ok(tPlan.body.plan.id === "free" && tPlan.body.usage.classes === 2, "trial over: the teacher is on Free and keeps both classes");
  const c3 = await t.from("classes").insert({ teacher_id: teacherA!.id, name: "Check 3", join_code: `ck${run}3` });
  ok(c3.error?.message === "RITMO_LIMIT:classes", "on Free a new class is refused by the database");
  const guest = await call("/api/plan/me");
  ok(guest.body.viewer === "guest" && guest.body.plan.id === "free", "a guest gets Free");

  console.log("--- one trial per email");
  const { data: userRow } = await db.from("teachers").select("auth_user_id").ilike("email", a).single();
  await db.auth.admin.deleteUser(userRow!.auth_user_id);
  await db.from("auth_codes").delete().eq("email", a);
  const remade = await signUp(a, `device-h-${run}-xxxxxxxxxxxxxxxxxxxxxxxx`);
  ok(remade.v.body.status === "signed_in", "the same email can make a new account");
  const remadePlan = await call("/api/plan/me", { token: remade.v.body.session.access_token });
  ok(remadePlan.body.plan.id === "free" && !remadePlan.body.source, "…but gets no second trial");

  console.log("--- admin");
  const notAdmin = await call("/api/admin/teachers", { token: remade.v.body.session.access_token });
  ok(notAdmin.status === 403, "the admin API refuses a teacher who isn't the admin");
}

async function cleanup() {
  for (const email of emails) {
    const { data } = await db.from("teachers").select("id, auth_user_id").ilike("email", email);
    for (const r of data ?? []) {
      await db.from("auth_codes").delete().eq("email", r.id); // pairing codes are keyed by teacher id
      await db.auth.admin.deleteUser(r.auth_user_id);
    }
    await db.from("auth_codes").delete().eq("email", email);
    await db.from("auth_rate_events").delete().eq("key", email);
    await db.from("trial_claims").delete().eq("email_key", email); // test emails have no +tag or dots-in-Gmail
    await db.from("sign_in_events").delete().eq("email", email);
  }
  await db.from("auth_rate_events").delete().or("key.like.10.9.%,key.like.10.250.%");
  // Pairing codes are keyed by teacher id: drop any whose teacher is now gone.
  const { data: pairCodes } = await db.from("auth_codes").select("id, email").eq("purpose", "pair");
  const { data: owners } = await db.from("teachers").select("id").in("id", (pairCodes ?? []).map((c) => c.email));
  const alive = new Set((owners ?? []).map((t) => t.id));
  const orphans = (pairCodes ?? []).filter((c) => !alive.has(c.email)).map((c) => c.id);
  if (orphans.length) await db.from("auth_codes").delete().in("id", orphans);
}

main()
  .catch((e) => {
    failures++;
    console.error(e);
  })
  .finally(async () => {
    await cleanup();
    console.log(`\n${passes} passed, ${failures} failed (test teachers deleted)`);
    process.exit(failures ? 1 : 0);
  });
