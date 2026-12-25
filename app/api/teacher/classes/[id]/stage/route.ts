import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { teacherFromBearer } from "@/lib/teacherBearer";
import { CURRICULA, YEARS, type CurriculumId } from "@/lib/curriculum";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Saves a class's curriculum and year group ("3A = British · Year 3") from
// Class Mode or Little Ritmo. Only the class's own teacher can change it,
// and only to a curriculum that is ready and one of its year groups.
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  if (!UUID.test(params.id)) return NextResponse.json({ error: "Class not found" }, { status: 404 });
  const admin = createAdminSupabaseClient();
  const teacher = await teacherFromBearer(admin, req);
  if (!teacher) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { curriculum?: unknown; year_group?: unknown } | null;
  const curriculum = typeof body?.curriculum === "string" ? body.curriculum : "";
  const year = typeof body?.year_group === "string" ? body.year_group : "";
  const c = CURRICULA.find((x) => x.id === curriculum);
  if (!c || !c.ready || !YEARS[c.id as CurriculumId]?.some((y) => y.id === year)) {
    return NextResponse.json({ error: "Pick a curriculum and a year group" }, { status: 400 });
  }

  const { data, error } = await admin
    .from("classes")
    .update({ curriculum, year_group: year })
    .eq("id", params.id)
    .eq("teacher_id", teacher.id)
    .select("id, name, curriculum, year_group")
    .maybeSingle();
  if (error) return NextResponse.json({ error: "Could not save" }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Class not found" }, { status: 404 });
  return NextResponse.json({ class: data });
}
