import { admin, json, sendEmail } from "@/lib/auth/server";
import { trialReminderEmail } from "@/lib/auth/email";
import { daysLeft } from "@/lib/plans";

// Daily (vercel.json): emails each teacher whose trial ends in 2 days, and
// again 1 day before. Each reminder is sent once (public.trial_reminders).
// Vercel calls it with "Authorization: Bearer $CRON_SECRET". While the site
// is in maintenance mode the middleware answers 503 instead, so nothing is
// sent before launch.

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return json({ error: "forbidden" }, 403);

  const db = admin();
  const now = new Date();
  const { data: trials } = await db
    .from("teacher_plan_grants")
    .select("id, teacher_id, ends_at, teachers(name, email)")
    .eq("source", "trial")
    .is("revoked_at", null)
    .gt("ends_at", now.toISOString())
    .lte("ends_at", new Date(now.getTime() + 2 * 86_400_000).toISOString());

  const site = process.env.NEXT_PUBLIC_SITE_URL || "https://ritmoacademy.net";
  let sent = 0;
  for (const g of trials ?? []) {
    const left = daysLeft(g.ends_at, now);
    const kind = left <= 1 ? "1_day" : "2_days";
    const { error } = await db.from("trial_reminders").insert({ grant_id: g.id, kind });
    if (error) continue; // already sent
    const t = (Array.isArray(g.teachers) ? g.teachers[0] : g.teachers) as { name: string; email: string } | null;
    if (!t) continue;
    if (await sendEmail(t.email, trialReminderEmail(left <= 1 ? 1 : 2, t.name, `${site}/academy/teacher`))) sent++;
  }
  return json({ ok: true, sent });
}
