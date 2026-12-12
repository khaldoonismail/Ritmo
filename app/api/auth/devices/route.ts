import { activeDevices, admin, authTeacher, finishSignIn, hashDevice, json, readDeviceToken, readPendingToken, removalsThisMonth, removeDevice, requestMeta, signInResponse } from "@/lib/auth/server";
import { DEVICE_CHANGES_PER_MONTH, MAX_DEVICES } from "@/lib/auth/rules";

// "My devices".
//   GET                          (signed in) the teacher's devices
//   DELETE { deviceId }          (signed in) remove one (2 changes a month)
//   POST { pending, deviceId }   (signing in, device list full) remove one,
//                                then finish signing in on this device

export async function GET(req: Request) {
  const db = admin();
  const me = await authTeacher(req, db);
  if (!me) return json({ error: "signed_out" }, 401);
  if (!me.active) return json({ error: "session_ended", reason: me.reason }, 401);
  const token = readDeviceToken(req);
  const current = token ? hashDevice(token) : null;
  const [devices, removals] = await Promise.all([activeDevices(db, me.teacher.id), removalsThisMonth(db, me.teacher.id)]);
  return json({
    maxDevices: MAX_DEVICES,
    changesPerMonth: DEVICE_CHANGES_PER_MONTH,
    changesLeft: Math.max(0, DEVICE_CHANGES_PER_MONTH - removals),
    devices: devices.map((d) => ({
      id: d.id,
      label: d.label,
      addedAt: d.created_at,
      lastSeenAt: d.last_seen_at,
      city: d.last_city,
      country: d.last_country,
      current: d.device_hash === current,
    })),
  });
}

export async function DELETE(req: Request) {
  const db = admin();
  const me = await authTeacher(req, db);
  if (!me) return json({ error: "signed_out" }, 401);
  if (!me.active) return json({ error: "session_ended", reason: me.reason }, 401);
  const { deviceId } = (await req.json().catch(() => ({}))) as { deviceId?: string };
  if (!deviceId) return json({ error: "bad_request" }, 400);
  const token = readDeviceToken(req);
  const { data: device } = await db.from("teacher_devices").select("device_hash").eq("id", deviceId).eq("teacher_id", me.teacher.id).maybeSingle();
  if (device && token && device.device_hash === hashDevice(token)) return json({ error: "current_device" }, 400);
  const result = await removeDevice(db, me.teacher.id, deviceId, "teacher", requestMeta(req));
  if (!result.ok) return json({ error: result.reason }, result.reason === "not_found" ? 404 : 403);
  return json({ ok: true });
}

export async function POST(req: Request) {
  const db = admin();
  const meta = requestMeta(req);
  const { pending, deviceId } = (await req.json().catch(() => ({}))) as { pending?: string; deviceId?: string };
  const p = pending ? await readPendingToken(pending) : null;
  if (!p || !deviceId) return json({ error: "expired" }, 400);
  const result = await removeDevice(db, p.teacherId, deviceId, "teacher", meta);
  if (!result.ok) return json({ error: result.reason }, 403);
  const { data: teacher } = await db.from("teachers").select("id, auth_user_id, name, email").eq("id", p.teacherId).single();
  if (!teacher) return json({ error: "no_account" }, 404);
  const signIn = await finishSignIn(db, { teacher, authEmail: p.email, deviceToken: readDeviceToken(req), remember: p.remember, meta });
  return signInResponse(signIn, req);
}
