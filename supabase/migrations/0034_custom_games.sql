-- Create a Game: teachers build their own game from one of Ritmo's game
-- templates (Note Reading, Symbol Detective first; rhythm, listening and
-- melody templates later) and play it three ways: in Class Mode on the
-- projector, as iPad practice or homework, and as a Team Battle.
--
--   * games.template: which template a teacher's own game uses. Null for
--     quizzes (Create a Quiz) and for the shared library games (which use
--     games.generator). A game never has both.
--   * games.content: the teacher's content for that template (the notes,
--     the symbols…), read by lib/customGames.ts. Set exactly when template
--     is set.
--   * Assignments: no new column. When a custom game is assigned, its
--     content is copied into assignments.game_settings
--     ({ "game": "custom", "template", "content" }), so editing the game
--     later never changes homework already set. Each student's questions
--     are generated from that copy into assignment_question_sets, and
--     Team Battle rounds into session_questions, as for Note Reading
--     (0028_note_reading_single_game.sql). Results go to game_results and
--     student_progress as before (variant 'custom:<template>').
--   * class_mode_plays: one row per finished Class Mode game played from a
--     teacher's saved game. Class Mode doesn't know which students play,
--     so this is for the whole class: rounds and team scores.
--
-- Additive only: two new nullable columns with checks that every existing
-- row passes (both null), one new table with its own policies. No existing
-- row, function or policy is changed.

alter table public.games add column if not exists template text;
alter table public.games add column if not exists content jsonb;

alter table public.games drop constraint if exists games_template_check;
alter table public.games add constraint games_template_check
  check (template is null or template in ('note_reading', 'symbol_detective', 'rhythm', 'listening', 'melody'));

-- Content exactly when there is a template, and never a template on a
-- shared (generator) game.
alter table public.games drop constraint if exists games_template_content_check;
alter table public.games add constraint games_template_content_check
  check ((template is null) = (content is null) and (template is null or generator is null));

create index if not exists games_template_idx on public.games (teacher_id) where template is not null;

-- ---------------------------------------------------------------------------
-- Class Mode plays (whole class, team scores)
-- ---------------------------------------------------------------------------
create table if not exists public.class_mode_plays (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers (id) on delete cascade,
  class_id uuid references public.classes (id) on delete set null,
  game_id uuid references public.games (id) on delete set null,
  -- Kept so the play still reads well if the game is deleted later.
  game_title text not null,
  template text not null,
  rounds integer not null default 0 check (rounds >= 0 and rounds <= 100),
  -- [{ "name": "Team A", "score": 3 }, …]
  team_scores jsonb not null default '[]'::jsonb,
  played_at timestamptz not null default now()
);

create index if not exists class_mode_plays_teacher_idx on public.class_mode_plays (teacher_id, played_at desc);

alter table public.class_mode_plays enable row level security;

-- The teacher reads and deletes their own plays. Rows are written by the
-- Class Mode route (app/api/teacher/class-mode-plays) with the service
-- role, after it checks the teacher's sign-in, so there is no insert policy.
create policy "class_mode_plays_select_own" on public.class_mode_plays
  for select using (
    teacher_id in (select id from public.teachers where auth_user_id = auth.uid())
  );

create policy "class_mode_plays_delete_own" on public.class_mode_plays
  for delete using (
    teacher_id in (select id from public.teachers where auth_user_id = auth.uid())
  );
