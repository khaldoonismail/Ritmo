-- Database checks for plans, the trial, limits, downgrades and the one-
-- session rule (supabase/migrations/0034_plans_and_trial.sql and
-- 0035_sign_in_and_devices.sql). Run by scripts/check-plans-db.sh against a
-- throwaway local Postgres built from the schema backup — never the live
-- database. Every check raises on failure; the last line prints ALL OK.

\set ON_ERROR_STOP 1
set client_min_messages = notice;
\pset tuples_only on

create schema if not exists checks;

-- Runs `sql` and expects it to fail with RITMO_LIMIT:<what>.
create or replace function checks.expect_limit(sql text, what text) returns void language plpgsql as $$
begin
  begin
    execute sql;
  exception when others then
    if sqlerrm = 'RITMO_LIMIT:' || what then
      return;
    end if;
    raise exception 'expected RITMO_LIMIT:% but got: %', what, sqlerrm;
  end;
  raise exception 'expected RITMO_LIMIT:% but the write went through: %', what, sql;
end;
$$;

create or replace function checks.ok(cond boolean, label text) returns void language plpgsql as $$
begin
  if cond is distinct from true then
    raise exception 'FAILED: %', label;
  end if;
  raise notice 'ok - %', label;
end;
$$;

-- A new teacher through Supabase Auth (the trigger makes the teachers row).
create or replace function checks.new_teacher(p_email text) returns uuid language plpgsql as $$
declare
  v_user uuid := gen_random_uuid();
  v_teacher uuid;
begin
  insert into auth.users (id, email, raw_user_meta_data) values (v_user, p_email, jsonb_build_object('name', split_part(p_email, '@', 1)));
  select id into v_teacher from public.teachers where auth_user_id = v_user;
  return v_teacher;
end;
$$;

create or replace function checks.end_all_grants(p_teacher uuid) returns void language sql as $$
  update public.teacher_plan_grants
     set starts_at = now() - interval '30 days', ends_at = now() - interval '1 second'
   where teacher_id = p_teacher;
$$;

create or replace function checks.make_class(p_teacher uuid, p_name text) returns uuid language sql as $$
  insert into public.classes (teacher_id, name, join_code) values (p_teacher, p_name, substr(md5(random()::text), 1, 8)) returning id;
$$;

create or replace function checks.add_students(p_class uuid, n integer) returns void language sql as $$
  insert into public.students (class_id, name, pin) select p_class, 'Student ' || g, '1234' from generate_series(1, n) g;
$$;

create or replace function checks.library_game(p_teacher uuid) returns uuid language sql as $$
  insert into public.games (teacher_id, title, generator) values (p_teacher, 'Piano Hop', 'piano_hop') returning id;
$$;

grant usage on schema checks to authenticated, anon;
grant execute on all functions in schema checks to authenticated, anon;

\echo '--- plans table'
select checks.ok((select count(*) from public.plans) = 2, 'two plans: free and full');
select checks.ok((select max_classes = 1 and max_students_per_class = 30 and monthly_assignments = 3
                    and max_team_players = 10 and max_my_games = 2 and not all_levels and not class_mode
                    and not detailed_results from public.plans where id = 'free'), 'free plan limits');
select checks.ok((select all_levels and class_mode and detailed_results and max_classes is null
                    and max_students_per_class is null and monthly_assignments is null
                    and max_team_players is null and max_my_games is null from public.plans where id = 'full'), 'full plan has no limits');

\echo '--- existing teachers'
select checks.ok((select count(*) from public.teacher_plan_grants g join public.teachers t on t.id = g.teacher_id
                   where t.email = 'legacy@example.test' and g.source = 'legacy' and g.plan_id = 'full'
                     and g.ends_at = timestamptz '2027-01-31 20:00:00+00') = 1,
                 'existing teacher: Full until the end of 31 January 2027 (UAE)');
select checks.ok((select public.teacher_plan_id(id) = 'full' from public.teachers where email = 'legacy@example.test'), 'existing teacher is on Full now');
select checks.ok((select public.teacher_plan_id(id, timestamptz '2027-02-01 00:00:01+04') = 'free' from public.teachers where email = 'legacy@example.test'), 'existing teacher drops to Free on 1 February 2027');
select checks.ok(exists(select 1 from public.trial_claims where email_key = 'legacy@example.test'), 'existing teacher counts as having had the trial');
select checks.ok((select created_plan = 'full' and created_source = 'legacy' from public.assignments where class_id in (select id from public.classes where name = 'Legacy class')), 'existing assignments are marked as made on Full (legacy)');

\echo '--- trial'
do $$
declare
  t uuid := checks.new_teacher('Trial@Example.test');
  g public.teacher_plan_grants;
begin
  select * into g from public.teacher_plan_grants where teacher_id = t;
  perform checks.ok(g.source = 'trial' and g.plan_id = 'full', 'a new teacher gets a Full trial');
  perform checks.ok(abs(extract(epoch from (g.ends_at - g.starts_at)) - 7 * 86400) < 1, 'the trial lasts 7 days');
  perform checks.ok(public.teacher_plan_id(t) = 'full', 'on Full during the trial');
  perform checks.ok(public.teacher_plan_id(t, now() + interval '6 days 23 hours') = 'full', 'still Full on day 7');
  perform checks.ok(public.teacher_plan_id(t, now() + interval '7 days 1 minute') = 'free', 'Free after 7 days');
  perform checks.ok(exists(select 1 from public.trial_claims where email_key = 'trial@example.test'), 'the trial is claimed for the normalised email');
end;
$$;

do $$
declare
  t2 uuid;
begin
  -- Delete the account and make it again with the same email: no second trial.
  delete from auth.users where email = 'Trial@Example.test';
  t2 := checks.new_teacher('trial@example.test');
  perform checks.ok(not exists(select 1 from public.teacher_plan_grants where teacher_id = t2), 'one trial per email: a remade account gets none');
  perform checks.ok(public.teacher_plan_id(t2) = 'free', 'the remade account is on Free');
  begin
    insert into public.teacher_plan_grants (teacher_id, plan_id, source, ends_at) values (t2, 'full', 'trial', now() + interval '1 day');
    insert into public.teacher_plan_grants (teacher_id, plan_id, source, ends_at) values (t2, 'full', 'trial', now() + interval '1 day');
    raise exception 'FAILED: two trial grants for one teacher were allowed';
  exception when unique_violation then
    perform checks.ok(true, 'at most one trial grant per teacher');
  end;
end;
$$;

\echo '--- one trial per person (email aliases)'
select checks.ok(public.trial_email_key('Some.One+ritmo@GoogleMail.com') = 'someone@gmail.com', 'Gmail: dots and +tag removed, googlemail.com = gmail.com');
select checks.ok(public.trial_email_key(' Teacher+2@School.AE ') = 'teacher@school.ae', 'every domain: +tag removed, lower-cased, trimmed');
select checks.ok(public.trial_email_key('te.acher@school.ae') = 'te.acher@school.ae', 'other domains keep their dots');
do $$
declare
  t1 uuid := checks.new_teacher('someone@gmail.com');
  t2 uuid := checks.new_teacher('Some.One+second@googlemail.com');
  t3 uuid := checks.new_teacher('s.o.m.e.o.n.e@gmail.com');
  t4 uuid := checks.new_teacher('head@school.ae');
  t5 uuid := checks.new_teacher('head+trial2@school.ae');
  t6 uuid := checks.new_teacher('he.ad@school.ae');
begin
  perform checks.ok(public.teacher_plan_id(t1) = 'full', 'first Gmail account: trial');
  perform checks.ok(public.teacher_plan_id(t2) = 'free' and public.teacher_plan_id(t3) = 'free', 'Gmail aliases (dots, +tag, googlemail.com): no new trial');
  perform checks.ok(public.teacher_plan_id(t4) = 'full' and public.teacher_plan_id(t5) = 'free', 'school address +tag alias: no new trial');
  perform checks.ok(public.teacher_plan_id(t6) = 'full', 'a different address on another domain (dots count there): its own trial');
end;
$$;

\echo '--- Free limits'
-- Top-level statements: each is its own transaction, as each browser
-- request is (one assign action = one transaction).
select checks.new_teacher('free@example.test') as free_t \gset
select checks.end_all_grants(:'free_t');
select checks.ok(public.teacher_plan_id(:'free_t') = 'free', 'teacher is on Free');

-- 1 class
select checks.make_class(:'free_t', 'Class A') as free_c \gset
select checks.expect_limit(format('select checks.make_class(%L, %L)', :'free_t', 'Class B'), 'classes');
select checks.ok((select count(*) from public.classes where teacher_id = :'free_t') = 1, 'Free: 1 class');

-- 30 students (one bulk insert past the limit fails as a whole)
select checks.add_students(:'free_c', 29);
select checks.expect_limit(format('select checks.add_students(%L, 2)', :'free_c'), 'students');
select checks.ok((select count(*) from public.students where class_id = :'free_c') = 29, 'a bulk insert past 30 adds nobody');
select checks.add_students(:'free_c', 1);
select checks.expect_limit(format('select checks.add_students(%L, 1)', :'free_c'), 'students');
select checks.ok((select count(*) from public.students where class_id = :'free_c') = 30, 'Free: up to 30 students in a class');

-- My Games & Quizzes: 2 (library games don't count)
select checks.library_game(:'free_t') as free_lib \gset
insert into public.games (teacher_id, title) values (:'free_t', 'Quiz 1') returning id as free_game \gset
insert into public.games (teacher_id, title) values (:'free_t', 'Quiz 2');
select checks.expect_limit(format('insert into public.games (teacher_id, title) values (%L, %L)', :'free_t', 'Quiz 3'), 'my_games');
select checks.ok((select count(*) from public.games where teacher_id = :'free_t' and generator is null) = 2, 'Free: 2 of My Games & Quizzes');

-- Assignments: Easy only, 3 a month; one assign action to many students counts once
select id as free_s1 from public.students where class_id = :'free_c' order by name limit 1 \gset
select id as free_s2 from public.students where class_id = :'free_c' order by name offset 1 limit 1 \gset
select checks.expect_limit(format($q$insert into public.assignments (class_id, game_id, game_settings) values (%L, %L, '{"game":"piano_hop","level":"medium"}')$q$, :'free_c', :'free_lib'), 'level');
select checks.expect_limit(format($q$insert into public.assignments (class_id, game_id, game_settings) values (%L, %L, '{"game":"rhythm_jump","rhythms":"custom"}')$q$, :'free_c', :'free_lib'), 'level');
insert into public.assignments (class_id, game_id, game_settings, student_id)
  values (:'free_c', :'free_lib', '{"game":"piano_hop","level":"easy"}', :'free_s1'), (:'free_c', :'free_lib', '{"game":"piano_hop","level":"easy"}', :'free_s2');
insert into public.assignments (class_id, game_id) values (:'free_c', :'free_game');
insert into public.assignments (class_id, lesson_id) values (:'free_c', '1');
select checks.expect_limit(format('insert into public.assignments (class_id, lesson_id) values (%L, %L)', :'free_c', '2'), 'assignments');
select checks.ok((select count(*) from public.assignments where class_id = :'free_c') = 4, 'Free: 3 new assignments a month (one sent to 2 students counts once)');

-- The browser can't backdate an assignment to dodge the monthly count
select checks.ok((select bool_and(assigned_at > now() - interval '1 minute') from public.assignments where class_id = :'free_c'), 'assigned_at is set by the database');
select checks.expect_limit(format($q$update public.assignments set game_settings = '{"game":"piano_hop","level":"hard"}' where class_id = %L and game_settings is not null$q$, :'free_c'), 'level');
update public.assignments set assigned_at = now() - interval '60 days' where class_id = :'free_c';
select checks.ok((select bool_and(assigned_at > now() - interval '1 minute') from public.assignments where class_id = :'free_c'), 'assigned_at can''t be changed later');

-- Last month's assignments don't count this month
alter table public.assignments disable trigger assignments_enforce_limits;
update public.assignments set assigned_at = date_trunc('month', now()) - interval '1 day' where class_id = :'free_c';
alter table public.assignments enable trigger assignments_enforce_limits;
insert into public.assignments (class_id, lesson_id) values (:'free_c', '3');
select checks.ok(true, 'a new month starts a new count');

-- Team Battle: up to 10 players
insert into public.game_sessions (game_id, teacher_id, pin, play_mode, class_id) values (:'free_game', :'free_t', '123456', 'team_battle', :'free_c') returning id as free_sess \gset
insert into public.game_participants (session_id, student_id) select :'free_sess', id from public.students where class_id = :'free_c' order by name limit 10;
select checks.expect_limit(format('insert into public.game_participants (session_id, student_id) select %L, id from public.students where class_id = %L order by name offset 10 limit 1', :'free_sess', :'free_c'), 'team_players');
select checks.ok((select count(*) from public.game_participants where session_id = :'free_sess') = 10, 'Free: Team Battle up to 10 players');

\echo '--- Full has no limits'
do $$
declare
  t uuid := checks.new_teacher('full@example.test');
  c uuid;
  lib uuid;
  sess uuid;
  i integer;
begin
  for i in 1..3 loop c := checks.make_class(t, 'Class ' || i); end loop;
  perform checks.add_students(c, 45);
  for i in 1..4 loop insert into public.games (teacher_id, title) values (t, 'Quiz ' || i); end loop;
  lib := checks.library_game(t);
  for i in 1..5 loop
    insert into public.assignments (class_id, game_id, game_settings) values (c, lib, jsonb_build_object('game', 'piano_hop', 'level', 'hard', 'n', i));
  end loop;
  insert into public.game_sessions (game_id, teacher_id, pin, play_mode, class_id) values (lib, t, '654321', 'team_battle', c) returning id into sess;
  insert into public.game_participants (session_id, student_id) select sess, id from public.students where class_id = c limit 25;
  perform checks.ok(true, 'Full: 3 classes, 45 students, 4 quizzes, 5 Hard assignments, 25 players');
end;
$$;

\echo '--- downgrade deletes nothing'
do $$
declare
  t uuid := checks.new_teacher('downgrade@example.test');
  c uuid;
  lib uuid;
  a_future uuid;
  a_past uuid;
  a_open uuid;
  a_easy uuid;
  before jsonb;
  after jsonb;
  i integer;
begin
  -- Full from an admin grant (the trial's own rule is checked below).
  update public.teacher_plan_grants set revoked_at = now() where teacher_id = t;
  insert into public.teacher_plan_grants (teacher_id, plan_id, source, ends_at, created_by) values (t, 'full', 'admin', now() + interval '30 days', 'admin');
  for i in 1..2 loop c := checks.make_class(t, 'Class ' || i); end loop;
  perform checks.add_students(c, 35);
  for i in 1..3 loop insert into public.games (teacher_id, title) values (t, 'Quiz ' || i); end loop;
  lib := checks.library_game(t);
  insert into public.assignments (class_id, game_id, game_settings, due_at) values (c, lib, '{"game":"piano_hop","level":"hard"}', now() + interval '5 days') returning id into a_future;
  insert into public.assignments (class_id, game_id, game_settings, due_at) values (c, lib, '{"game":"piano_hop","level":"medium","x":1}', now() + interval '1 hour') returning id into a_past;
  insert into public.assignments (class_id, game_id, game_settings) values (c, lib, '{"game":"piano_hop","level":"hard","x":2}') returning id into a_open;
  insert into public.assignments (class_id, game_id, game_settings, due_at) values (c, lib, '{"game":"piano_hop","level":"easy"}', now() - interval '1 day') returning id into a_easy;
  insert into public.student_progress (student_id, assignment_id, status, score)
    select s.id, a_future, 'completed', 90 from public.students s where s.class_id = c limit 5
    on conflict (student_id, assignment_id) do update set status = 'completed', score = 90;

  before := jsonb_build_object(
    'classes', (select count(*) from public.classes where teacher_id = t),
    'students', (select count(*) from public.students s join public.classes k on k.id = s.class_id where k.teacher_id = t),
    'games', (select count(*) from public.games where teacher_id = t),
    'assignments', (select count(*) from public.assignments a join public.classes k on k.id = a.class_id where k.teacher_id = t),
    'progress', (select count(*) from public.student_progress where assignment_id = a_future),
    'scores', (select count(*) from public.student_progress where assignment_id = a_future and score = 90));

  perform checks.end_all_grants(t);
  perform checks.ok(public.teacher_plan_id(t) = 'free', 'trial over: Free');

  after := jsonb_build_object(
    'classes', (select count(*) from public.classes where teacher_id = t),
    'students', (select count(*) from public.students s join public.classes k on k.id = s.class_id where k.teacher_id = t),
    'games', (select count(*) from public.games where teacher_id = t),
    'assignments', (select count(*) from public.assignments a join public.classes k on k.id = a.class_id where k.teacher_id = t),
    'progress', (select count(*) from public.student_progress where assignment_id = a_future),
    'scores', (select count(*) from public.student_progress where assignment_id = a_future and score = 90));
  perform checks.ok(before = after, 'downgrade keeps every class, student, game, assignment and result: ' || after::text);

  perform checks.ok(public.assignment_still_playable(a_future), 'a Hard assignment made on Full plays until its due date');
  perform checks.ok(public.assignment_still_playable(a_open), 'a Hard assignment with no due date (admin-granted Full) keeps running');
  perform checks.ok(public.assignment_still_playable(a_easy), 'an Easy assignment always plays');
  update public.assignments set due_at = now() - interval '1 minute' where id = a_past;  -- moving it earlier is fine
  perform checks.ok(not public.assignment_still_playable(a_past), 'a Medium/Hard assignment past its due date stops on Free');
  perform checks.expect_limit(format('update public.assignments set due_at = now() + interval ''30 days'' where id = %L', a_future), 'level');
  perform checks.expect_limit(format('update public.assignments set due_at = null where id = %L', a_future), 'level');
  update public.assignments set is_active = false where id = a_future;
  perform checks.ok(true, 'other changes to a running assignment still work');

  -- Over the Free limits after the downgrade: nothing new, nothing removed.
  perform checks.expect_limit(format('select checks.make_class(%L, %L)', t, 'Class 3'), 'classes');
  perform checks.expect_limit(format('select checks.add_students(%L, 1)', c), 'students');
  perform checks.expect_limit(format('insert into public.games (teacher_id, title) values (%L, %L)', t, 'Quiz 4'), 'my_games');
  delete from public.students where id = (select id from public.students where class_id = c limit 1);
  perform checks.ok(true, 'a teacher over a limit can still remove things');

  -- An admin grant brings Full back, revoking it removes it.
  update public.teacher_plan_grants set revoked_at = now() where teacher_id = t;
  insert into public.teacher_plan_grants (teacher_id, plan_id, source, ends_at, created_by) values (t, 'full', 'admin', now() + interval '30 days', 'admin');
  perform checks.ok(public.teacher_plan_id(t) = 'full', 'admin grant: Full');
  perform checks.ok(public.assignment_still_playable(a_past), 'with Full again, the past-due Medium assignment plays');
  update public.teacher_plan_grants set revoked_at = now() where teacher_id = t and source = 'admin';
  perform checks.ok(public.teacher_plan_id(t) = 'free', 'admin grant removed: Free');
end;
$$;

\echo '--- trial-made assignments with no due date stop when the trial ends'
do $$
declare
  t uuid := checks.new_teacher('loophole@example.test');
  t_admin uuid := checks.new_teacher('admin-made@example.test');
  c uuid;
  ca uuid;
  lib uuid;
  a_open uuid;
  a_due uuid;
  a_admin uuid;
begin
  -- During the trial: a Hard assignment with no due date, one with a due date.
  c := checks.make_class(t, 'Trial class');
  lib := checks.library_game(t);
  insert into public.assignments (class_id, game_id, game_settings) values (c, lib, '{"game":"piano_hop","level":"hard"}') returning id into a_open;
  insert into public.assignments (class_id, game_id, game_settings, due_at) values (c, lib, '{"game":"piano_hop","level":"hard","x":1}', now() + interval '20 days') returning id into a_due;
  perform checks.ok((select created_source = 'trial' from public.assignments where id = a_open), 'an assignment made during the trial is marked trial');
  perform checks.ok(public.assignment_still_playable(a_open), 'during the trial it plays');

  -- An admin grant (not a trial) and the same kind of assignment.
  update public.teacher_plan_grants set revoked_at = now() where teacher_id = t_admin;
  insert into public.teacher_plan_grants (teacher_id, plan_id, source, ends_at, created_by) values (t_admin, 'full', 'admin', now() + interval '10 days', 'admin');
  ca := checks.make_class(t_admin, 'Admin class');
  insert into public.assignments (class_id, game_id, game_settings) values (ca, checks.library_game(t_admin), '{"game":"piano_hop","level":"hard"}') returning id into a_admin;
  perform checks.ok((select created_source = 'admin' from public.assignments where id = a_admin), 'an assignment made on an admin grant is marked admin');

  -- Both plans end.
  perform checks.end_all_grants(t);
  perform checks.end_all_grants(t_admin);
  perform checks.ok(not public.assignment_still_playable(a_open), 'trial over: the trial-made Hard assignment with no due date stops');
  perform checks.ok(public.assignment_still_playable(a_due), 'trial over: the trial-made one with a due date plays until that date');
  perform checks.ok(public.assignment_still_playable(a_admin), 'admin grant over: an admin-made one with no due date keeps running');
  perform checks.expect_limit(format('update public.assignments set due_at = now() + interval ''30 days'' where id = %L', a_open), 'level');
  perform checks.ok(not public.assignment_still_playable(a_open), 'giving it a due date afterwards is refused, so it stays stopped');
  perform checks.ok((select count(*) from public.assignments where class_id = c) = 2, 'nothing is deleted');
end;
$$;

\echo '--- the browser: my_plan, grants and teacher row'
do $$
declare
  t uuid := checks.new_teacher('browser@example.test');
  other uuid := checks.new_teacher('other@example.test');
  u uuid := (select auth_user_id from public.teachers where id = t);
  p jsonb;
begin
  perform checks.make_class(t, 'Mine');
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated', 'session_id', gen_random_uuid())::text, true);
  set local role authenticated;
  p := public.my_plan();
  perform checks.ok(p -> 'plan' ->> 'id' = 'full' and p ->> 'source' = 'trial', 'my_plan: Full trial');
  perform checks.ok((p ->> 'trial_ends_at')::timestamptz > now() + interval '6 days', 'my_plan: the trial end for the countdown');
  perform checks.ok((p -> 'usage' ->> 'classes')::int = 1, 'my_plan: usage');
  perform checks.ok((select count(*) from public.teacher_plan_grants) = 1, 'a teacher sees only their own grants');
  begin
    insert into public.teacher_plan_grants (teacher_id, plan_id, source) values (t, 'full', 'admin');
    raise exception 'FAILED: a teacher gave themself Full';
  exception when insufficient_privilege then
    perform checks.ok(true, 'a teacher can''t give themself a grant');
  end;
  begin
    perform public.teacher_plan_id(other);
    raise exception 'FAILED: the browser could read another teacher''s plan';
  exception when insufficient_privilege then
    perform checks.ok(true, 'teacher_plan_id is server-only');
  end;
  update public.teachers set phone_e164 = '+971501234567', phone_country = 'AE', consent_contact = true where id = t;
  begin
    update public.teachers set phone_e164 = '0501234567' where id = t;
    raise exception 'FAILED: a phone number not in E.164 was saved';
  exception when check_violation then
    perform checks.ok(true, 'phone must be E.164');
  end;
  reset role;
  perform checks.ok((select consent_contact and consent_contact_at is not null and not consent_marketing and consent_marketing_at is null
                       from public.teachers where id = t), 'consents are separate, stamped when given');
end;
$$;

\echo '--- one active session'
do $$
declare
  t uuid := checks.new_teacher('session@example.test');
  u uuid := (select auth_user_id from public.teachers where id = t);
  s_old uuid := gen_random_uuid();
  s_new uuid := gen_random_uuid();
  s_pair uuid := gen_random_uuid();
  g_old uuid := gen_random_uuid();
  g_new uuid := gen_random_uuid();
  n integer;
begin
  perform checks.make_class(t, 'Session class');

  -- Not signed in since the change: works.
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated', 'session_id', s_old)::text, true);
  set local role authenticated;
  perform checks.ok(public.session_ok(), 'no active group yet: the old session works');
  reset role;

  insert into public.teacher_sessions (session_id, teacher_id, group_id, expires_at) values (s_old, t, g_old, now() + interval '30 days');
  insert into public.teacher_active_group (teacher_id, group_id) values (t, g_old);
  set local role authenticated;
  perform checks.ok(public.session_ok(), 'the active session works');
  select count(*) into n from public.classes;
  perform checks.ok(n = 1, 'the active session sees its class');
  reset role;

  -- Sign in somewhere else: a new group; the old session is shut out.
  insert into public.teacher_sessions (session_id, teacher_id, group_id, expires_at) values (s_new, t, g_new, now() + interval '30 days');
  insert into public.teacher_sessions (session_id, teacher_id, group_id, kind, expires_at) values (s_pair, t, g_new, 'paired', now() + interval '30 days');
  update public.teacher_active_group set group_id = g_new where teacher_id = t;
  set local role authenticated;
  perform checks.ok(not public.session_ok(), 'after a sign-in elsewhere the old session is refused');
  select count(*) into n from public.classes;
  perform checks.ok(n = 0, 'the old session reads nothing');
  begin
    insert into public.classes (teacher_id, name, join_code) values (t, 'Sneaky', 'sneaky01');
    raise exception 'FAILED: the old session could write';
  exception when insufficient_privilege then
    perform checks.ok(true, 'the old session can''t write');
  end;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated', 'session_id', s_new)::text, true);
  perform checks.ok(public.session_ok(), 'the new session works');
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated', 'session_id', s_pair)::text, true);
  perform checks.ok(public.session_ok(), 'a paired class screen in the same group counts as the same session');
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform checks.ok(not public.session_ok(), 'a token without a session id is refused');
  reset role;

  update public.teacher_sessions set expires_at = now() - interval '1 second' where session_id = s_new;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated', 'session_id', s_new)::text, true);
  set local role authenticated;
  perform checks.ok(not public.session_ok(), 'an expired session (30 days remembered, else 12 hours) is refused');
  reset role;
  update public.teacher_sessions set expires_at = now() + interval '1 day', ended_at = now(), ended_reason = 'signed_out' where session_id = s_new;
  set local role authenticated;
  perform checks.ok(not public.session_ok(), 'a signed-out session is refused');
  reset role;
end;
$$;

\echo '--- server-only tables'
do $$
declare
  tbl text;
  n integer;
begin
  set local role authenticated;
  foreach tbl in array array['auth_codes', 'auth_rate_events', 'teacher_devices', 'teacher_sessions', 'teacher_active_group', 'sign_in_events', 'trial_claims', 'trial_reminders'] loop
    begin
      execute format('select count(*) from public.%I', tbl) into n;
      perform checks.ok(n = 0, tbl || ': the browser sees nothing');
    exception when insufficient_privilege then
      perform checks.ok(true, tbl || ': the browser has no access');
    end;
  end loop;
  reset role;
end;
$$;

\echo '--- private teacher columns (0036)'
do $$
declare
  owner uuid := checks.new_teacher('public-owner@example.test');
  other uuid := checks.new_teacher('other-teacher@example.test');
  owner_user uuid;
  other_user uuid;
  n integer;
  me jsonb;
  leaked boolean;
begin
  select auth_user_id into owner_user from public.teachers where id = owner;
  select auth_user_id into other_user from public.teachers where id = other;
  update public.teachers set phone_e164 = '+971501234567', phone_country = 'AE' where id = owner;
  insert into public.games (teacher_id, title, is_public) values (owner, 'Public quiz', true);

  -- A signed-out visitor: may see the owner's name (the library's "by …"), not the email or phone.
  perform set_config('request.jwt.claims', '', true);
  set local role anon;
  select count(*) into n from public.teachers where id = owner;
  perform checks.ok(n = 1, 'a public game owner''s name is still visible (by …)');
  begin
    execute format('select email from public.teachers where id = %L', owner);
    leaked := true;
  exception when insufficient_privilege then leaked := false;
  end;
  perform checks.ok(not leaked, 'a visitor can''t read a teacher''s email');
  begin
    execute format('select phone_e164 from public.teachers where id = %L', owner);
    leaked := true;
  exception when insufficient_privilege then leaked := false;
  end;
  perform checks.ok(not leaked, 'a visitor can''t read a teacher''s phone');
  reset role;

  -- Another teacher: same.
  perform set_config('request.jwt.claims', jsonb_build_object('sub', other_user, 'role', 'authenticated', 'session_id', gen_random_uuid())::text, true);
  set local role authenticated;
  begin
    execute format('select phone_e164, email, consent_marketing from public.teachers where id = %L', owner);
    leaked := true;
  exception when insufficient_privilege then leaked := false;
  end;
  perform checks.ok(not leaked, 'another teacher can''t read the email, phone or consents');
  me := public.my_teacher_contact();
  perform checks.ok((me->>'id')::uuid = other and me->>'email' = 'other-teacher@example.test', 'my_teacher_contact(): a teacher reads their own email and phone');
  update public.teachers set phone_e164 = '+971509999999', consent_contact = true where id = other;
  perform checks.ok((public.my_teacher_contact()->>'phone_e164') = '+971509999999', 'a teacher can still save their own phone and consents');
  update public.teachers set phone_e164 = '+971500000000' where id = owner;
  begin
    execute format('update public.teachers set email = %L where id = %L', 'taken@example.test', other);
    leaked := true;
  exception when insufficient_privilege then leaked := false;
  end;
  perform checks.ok(not leaked, 'a teacher can''t change their email in the table');
  reset role;
  perform checks.ok((select phone_e164 from public.teachers where id = owner) = '+971501234567', 'a teacher can''t change another teacher''s phone');

  set local role anon;
  begin
    perform public.my_teacher_contact();
    leaked := true;
  exception when insufficient_privilege then leaked := false;
  end;
  perform checks.ok(not leaked, 'a visitor can''t call my_teacher_contact()');
  reset role;
end;
$$;

\echo 'ALL OK'
