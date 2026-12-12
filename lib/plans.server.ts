import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { FREE_PLAN, type Plan } from "@/lib/plans";

// Plans on the server (service-role client): what a student inherits from
// their teacher, and whether an assignment may still be played.

export async function teacherPlan(db: SupabaseClient, teacherId: string | null | undefined): Promise<Plan> {
  if (!teacherId) return FREE_PLAN;
  const { data, error } = await db.rpc("teacher_plan", { p_teacher: teacherId });
  if (error || !data) return FREE_PLAN;
  const row = Array.isArray(data) ? data[0] : data;
  return (row as Plan) ?? FREE_PLAN;
}

export async function teacherPlanForClass(db: SupabaseClient, classId: string): Promise<Plan> {
  const { data } = await db.from("classes").select("teacher_id").eq("id", classId).maybeSingle();
  return teacherPlan(db, data?.teacher_id);
}

// Easy always; Medium/Hard if the teacher has all levels now, or it was made
// on Full and isn't past its due date (public.assignment_still_playable).
export async function assignmentPlayable(db: SupabaseClient, assignmentId: string): Promise<boolean> {
  const { data, error } = await db.rpc("assignment_still_playable", { p_assignment: assignmentId });
  if (error) return true; // never block homework on a lookup error
  return data !== false;
}
