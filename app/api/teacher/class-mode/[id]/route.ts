import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { teacherFromBearer } from "@/lib/teacherBearer";
import { classModePayload } from "@/lib/customGames";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// One of the teacher's own games (Create a Game) in Class Mode's shapes,
// for public/class-mode.html?custom=<id>. Only the game's owner can load it.
// Also returns the teacher's classes, so Class Mode can say which class
// played (class_mode_plays).
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  if (!UUID.test(params.id)) return NextResponse.json({ error: "Game not found" }, { status: 404 });
  const admin = createAdminSupabaseClient();
  const teacher = await teacherFromBearer(admin, req);
  if (!teacher) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { data: game } = await admin
    .from("games")
    .select("id, title, template, content, teacher_id")
    .eq("id", params.id)
    .maybeSingle();
  if (!game || game.teacher_id !== teacher.id || !game.template) {
    return NextResponse.json({ error: "Game not found" }, { status: 404 });
  }
  const payload = classModePayload(game);
  if (!payload || payload.items.length === 0) return NextResponse.json({ error: "This game has no content yet" }, { status: 422 });

  const { data: classes } = await admin
    .from("classes")
    .select("id, name")
    .eq("teacher_id", teacher.id)
    .order("created_at", { ascending: false });

  return NextResponse.json({ game: payload, classes: classes ?? [] }, { headers: { "Cache-Control": "no-store" } });
}
