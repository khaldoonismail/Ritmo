import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifyStudentSessionToken, STUDENT_SESSION_COOKIE } from "@/lib/studentSession";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { assignmentQuestions } from "@/lib/gameQuestions";
import { NOTE_READING_GENERATOR, normalizeNoteReadingConfig, noteReadingVariant } from "@/lib/noteReading";
import { assignmentPlayable } from "@/lib/plans.server";

interface QuestionShape {
  id: string;
  correctIndex: number;
}

interface AnswerInput {
  questionId: string;
  selectedIndex: number | null;
}

// Auto-grades a game-based assignment: a student answers every question in
// GamePlayer.tsx (self-paced, single player — no game_sessions/hosting
// involved, unlike the teacher's live-demo player at games/play/[id]),
// then this route scores the submission against each question's
// correctIndex and marks the assignment done. Runs via the service-role
// client since students authenticate with a signed JWT cookie rather than
// Supabase Auth and so have no auth.uid() for RLS to key off (same as
// every other app/api/student/* route).
export async function POST(request: NextRequest) {
  const token = cookies().get(STUDENT_SESSION_COOKIE)?.value;
  const session = token ? await verifyStudentSessionToken(token) : null;

  if (!session) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const assignmentId = typeof body?.assignmentId === "string" ? body.assignmentId : "";
  const answers: AnswerInput[] = Array.isArray(body?.answers) ? body.answers : [];

  if (!assignmentId) {
    return NextResponse.json({ error: "Missing assignmentId" }, { status: 400 });
  }

  const supabase = createAdminSupabaseClient();

  const { data: assignment } = await supabase
    .from("assignments")
    .select("id, class_id, game_id, student_id, game_settings")
    .eq("id", assignmentId)
    .maybeSingle();

  if (!assignment || assignment.class_id !== session.classId || !assignment.game_id) {
    return NextResponse.json({ error: "Assignment not found" }, { status: 404 });
  }

  if (assignment.student_id && assignment.student_id !== session.studentId) {
    return NextResponse.json({ error: "Assignment not found" }, { status: 404 });
  }

  if (!(await assignmentPlayable(supabase, assignment.id))) {
    return NextResponse.json({ error: "This level is part of Ritmo Full. Ask your teacher.", locked: true }, { status: 403 });
  }

  const { data: game } = await supabase
    .from("games")
    .select("questions, generator")
    .eq("id", assignment.game_id)
    .maybeSingle();

  // The shared Note Reading game grades against this student's own
  // generated set (never created here — it's made when they open the game).
  const questions = game
    ? await assignmentQuestions<QuestionShape>(supabase, {
        assignmentId,
        studentId: session.studentId,
        game,
        gameSettings: assignment.game_settings,
        create: false,
      })
    : [];
  // Labels the result on the leaderboard so different settings aren't
  // ranked together (game_results.variant, 0028_note_reading_single_game.sql).
  const variant =
    game?.generator === NOTE_READING_GENERATOR
      ? noteReadingVariant(normalizeNoteReadingConfig(assignment.game_settings))
      : null;
  if (questions.length === 0) {
    return NextResponse.json({ error: "This game has no questions" }, { status: 400 });
  }

  const answerByQuestionId = new Map(answers.map((a) => [a.questionId, a.selectedIndex]));
  const correctCount = questions.filter(
    (q) => answerByQuestionId.get(q.id) === q.correctIndex
  ).length;
  const score = Math.round((correctCount / questions.length) * 100);

  const { error: upsertError } = await supabase.from("student_progress").upsert(
    {
      student_id: session.studentId,
      assignment_id: assignmentId,
      status: "completed",
      score,
    },
    { onConflict: "student_id,assignment_id" }
  );

  if (upsertError) {
    return NextResponse.json({ error: upsertError.message }, { status: 500 });
  }

  // Feeds the class leaderboard (supabase/migrations/0025_game_results.sql).
  // Assigned games have no speed bonus, so points are a flat 1000 per
  // correct answer; a resubmission replaces the earlier result. Best-effort:
  // the submission above has already succeeded, so a failure here is only
  // logged and never fails the student's request.
  const { error: resultError } = await supabase.from("game_results").upsert(
    {
      student_id: session.studentId,
      class_id: assignment.class_id,
      game_id: assignment.game_id,
      source: "assignment",
      assignment_id: assignmentId,
      points: correctCount * 1000,
      correct_count: correctCount,
      total_questions: questions.length,
      accuracy: Math.round((correctCount / questions.length) * 10000) / 100,
      completed_at: new Date().toISOString(),
      variant,
    },
    { onConflict: "assignment_id,student_id" }
  );

  if (resultError) {
    console.error("submit-game: could not record game_results", resultError.message);
  }

  return NextResponse.json({ score, correctCount, total: questions.length });
}
