import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { teacherFromBearer } from "@/lib/teacherBearer";

export const dynamic = "force-dynamic";

// The signed-in teacher's classes with their curriculum and year group, for
// the standalone pages (Class Mode, Little Ritmo) that can't use the React
// app's Supabase client. They send the teacher's access token as a Bearer.
export async function GET(req: NextRequest) {
  const admin = createAdminSupabaseClient();
  const teacher = await teacherFromBearer(admin, req);
  if (!teacher) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { data, error } = await admin
    .from("classes")
    .select("id, name, curriculum, year_group")
    .eq("teacher_id", teacher.id)
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Could not load your classes" }, { status: 500 });

  return NextResponse.json({ classes: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
}
