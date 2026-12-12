import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { admin, authTeacher, json } from "@/lib/auth/server";
import { STUDENT_SESSION_COOKIE, verifyStudentSessionToken } from "@/lib/studentSession";
import { GUEST_PLAN_INFO, type Plan, type PlanInfo } from "@/lib/plans";
import { teacherPlanForClass } from "@/lib/plans.server";
import { uncachedFetch } from "@/lib/supabase/uncachedFetch";

// GET — the plan of whoever is looking: the signed-in teacher (Bearer
// token), a student (their teacher's plan, from the student cookie) or a
// guest (Free). The games use it to lock Medium/Hard and Class mode.

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const db = admin();
  const me = await authTeacher(req, db);
  if (me?.active) {
    const asTeacher = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { fetch: uncachedFetch(), headers: { Authorization: `Bearer ${me.token}` } },
    });
    const { data } = await asTeacher.rpc("my_plan");
    if (data) {
      const info: PlanInfo = {
        viewer: "teacher",
        plan: data.plan as Plan,
        source: data.source ?? null,
        endsAt: data.ends_at ?? null,
        trialEndsAt: data.trial_ends_at ?? null,
        usage: {
          classes: Number(data.usage?.classes ?? 0),
          myGames: Number(data.usage?.my_games ?? 0),
          assignmentsThisMonth: Number(data.usage?.assignments_this_month ?? 0),
        },
      };
      return json(info);
    }
  }

  const token = cookies().get(STUDENT_SESSION_COOKIE)?.value;
  const student = token ? await verifyStudentSessionToken(token) : null;
  if (student) {
    const plan = await teacherPlanForClass(db, student.classId);
    return json({ ...GUEST_PLAN_INFO, viewer: "student", plan } satisfies PlanInfo);
  }
  return json(GUEST_PLAN_INFO);
}
