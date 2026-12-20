import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { teacherFromBearer } from "@/lib/teacherBearer";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Records one finished Class Mode game played from a teacher's own game
// (public/class-mode.html?custom=<id>): for the whole class, with each team's
// score (supabase/migrations/0034_custom_games.sql, class_mode_plays).
export async function POST(req: NextRequest) {
  const admin = createAdminSupabaseClient();
  const teacher = await teacherFromBearer(admin, req);
  if (!teacher) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const gameId = typeof body?.gameId === "string" && UUID.test(body.gameId) ? body.gameId : null;
  const classId = typeof body?.classId === "string" && UUID.test(body.classId) ? body.classId : null;
  const rounds = Math.max(0, Math.min(100, Math.floor(Number(body?.rounds)) || 0));
  const teams = (Array.isArray(body?.teams) ? body.teams : [])
    .slice(0, 4)
    .map((t: unknown) => {
      const o = (t && typeof t === "object" ? t : {}) as Record<string, unknown>;
      return {
        name: String(o.name ?? "").slice(0, 18) || "Team",
        score: Math.max(0, Math.min(1000, Math.floor(Number(o.score)) || 0)),
      };
    });
  if (!gameId) return NextResponse.json({ error: "Missing game" }, { status: 400 });

  const { data: game } = await admin.from("games").select("id, title, template, teacher_id").eq("id", gameId).maybeSingle();
  if (!game || game.teacher_id !== teacher.id || !game.template) {
    return NextResponse.json({ error: "Game not found" }, { status: 404 });
  }
  if (classId) {
    const { data: c } = await admin.from("classes").select("id").eq("id", classId).eq("teacher_id", teacher.id).maybeSingle();
    if (!c) return NextResponse.json({ error: "Class not found" }, { status: 404 });
  }

  const { error } = await admin.from("class_mode_plays").insert({
    teacher_id: teacher.id,
    class_id: classId,
    game_id: game.id,
    game_title: game.title,
    template: game.template,
    rounds,
    team_scores: teams,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
