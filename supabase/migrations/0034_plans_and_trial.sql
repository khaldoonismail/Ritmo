-- Plans for teachers: Free, Full and the 7-day Full trial (no payment yet).
--
-- How it fits together
--   plans                 one row per plan with its limits (null = no limit).
--                         A new plan (Parent / Home Games, School with seats)
--                         is a new row; `audience` says who it is for.
--   teacher_plan_grants   "this teacher has plan X from A to B, because of
--                         trial / legacy / admin / purchase". The teacher's
--                         plan right now is the highest-ranked grant that is
--                         running; with none it is Free. Stripe will add
--                         'purchase' grants later; nothing else changes.
--   trial_claims          one trial per person: keyed by the normalised email
--                         (no "+tag"; Gmail without dots), kept even if the
--                         account is deleted and made again.
--
-- Limits are enforced here, in the database, by triggers that run for every
-- write (the browser, the API and the service role alike). A blocked write
-- fails with a message starting "RITMO_LIMIT:" that the site turns into the
-- kind "Unlock with Ritmo Full" card.
--
-- Downgrading deletes nothing: the triggers only stop NEW classes, students,
-- assignments, games and players beyond the Free limits. Assignments made
-- on Full keep running: a Medium/Hard one plays until its due date
-- (assignment_still_playable below). One made during the trial with no due
-- date stops when the trial ends.
--
-- Existing teachers: Full until the end of 31 January 2027 (UAE time), and
-- they are marked as having had their trial (they are not new teachers).

-- ---------------------------------------------------------------------------
-- Plans
-- ---------------------------------------------------------------------------

create table public.plans (
  id text primary key,
  name text not null,
  -- The higher wins when a teacher has more than one running grant.
  rank integer not null unique,
  -- Who the plan is for. Only 'teacher' plans exist now.
  audience text not null default 'teacher' check (audience in ('teacher', 'parent', 'school')),
  all_levels boolean not null,          -- Medium and Hard in every game
  class_mode boolean not null,          -- projector "Class mode" in the games that have it
  detailed_results boolean not null,    -- reports beyond the score
  max_classes integer,                  -- null = no limit
  max_students_per_class integer,
  monthly_assignments integer,          -- new assignments per calendar month (UTC)
  max_team_players integer,             -- players in one Team Battle
  max_my_games integer,                 -- My Games & Quizzes the teacher owns
  created_at timestamptz not null default now()
);

insert into public.plans
  (id, name, rank, audience, all_levels, class_mode, detailed_results,
   max_classes, max_students_per_class, monthly_assignments, max_team_players, max_my_games)
values
  ('free', 'Free', 0,   'teacher', false, false, false, 1,    30,   3,    10,   2),
  ('full', 'Full', 100, 'teacher', true,  true,  true,  null, null, null, null, null);

-- Anyone may read the plan table (it is what the pricing card shows).
alter table public.plans enable row level security;
create policy "plans_select_all" on public.plans for select using (true);
grant select on public.plans to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

create table public.teacher_plan_grants (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers (id) on delete cascade,
  plan_id text not null references public.plans (id),
  source text not null check (source in ('trial', 'legacy', 'admin', 'purchase')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,                  -- null = no end
  note text,
  created_by text not null default 'system',
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint teacher_plan_grants_ends_after_start check (ends_at is null or ends_at > starts_at)
);

create index teacher_plan_grants_teacher_idx on public.teacher_plan_grants (teacher_id);
-- One trial per teacher account (trial_claims covers a remade account).
create unique index teacher_plan_grants_one_trial on public.teacher_plan_grants (teacher_id) where source = 'trial';

-- A teacher can read their own grants (the dashboard's "Full trial: 5 days
-- left"). Only the server (service role) writes them.
alter table public.teacher_plan_grants enable row level security;
create policy "teacher_plan_grants_select_own" on public.teacher_plan_grants
  for select using (
    teacher_id in (select id from public.teachers where auth_user_id = auth.uid())
  );
grant select on public.teacher_plan_grants to authenticated;

-- "Some.One+ritmo@GoogleMail.com" → "someone@gmail.com",
-- "Teacher+2@School.ae" → "teacher@school.ae": email aliases of one person
-- give one key, so they can't claim a trial each.
create or replace function public.trial_email_key(p_email text)
returns text
language sql
immutable
set search_path = public
as $$
  with e as (select lower(trim(p_email)) as v),
  parts as (
    select split_part(split_part(v, '@', 1), '+', 1) as local_part,
           substr(v, strpos(v, '@') + 1) as domain
      from e
  )
  select case
           when domain in ('gmail.com', 'googlemail.com') then replace(local_part, '.', '') || '@gmail.com'
           else local_part || '@' || domain
         end
    from parts;
$$;

create table public.trial_claims (
  email_key text primary key,           -- public.trial_email_key(email)
  teacher_id uuid references public.teachers (id) on delete set null,
  claimed_at timestamptz not null default now()
);
alter table public.trial_claims enable row level security;  -- server only

-- Reminder emails already sent (2 days and 1 day before the trial ends).
create table public.trial_reminders (
  grant_id uuid not null references public.teacher_plan_grants (id) on delete cascade,
  kind text not null check (kind in ('2_days', '1_day')),
  sent_at timestamptz not null default now(),
  primary key (grant_id, kind)
);
alter table public.trial_reminders enable row level security;  -- server only

-- ---------------------------------------------------------------------------
-- Teacher contact details and consents (all optional)
-- ---------------------------------------------------------------------------

alter table public.teachers
  add column phone_e164 text
    constraint teachers_phone_e164_format check (phone_e164 is null or phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  add column phone_country text
    constraint teachers_phone_country_format check (phone_country is null or phone_country ~ '^[A-Z]{2}$'),
  -- Two separate consents, both off unless the teacher ticks them.
  add column consent_contact boolean not null default false,     -- account contact on WhatsApp/SMS
  add column consent_marketing boolean not null default false,   -- news and offers
  add column consent_contact_at timestamptz,
  add column consent_marketing_at timestamptz,
  -- When the "add your phone?" card after the trial was answered or closed.
  add column phone_prompt_done_at timestamptz;

-- Stamp the time a consent is given or taken back (the browser can't fake it).
create or replace function public.stamp_teacher_consents()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' or new.consent_contact is distinct from old.consent_contact then
    new.consent_contact_at := case when new.consent_contact or tg_op = 'UPDATE' then now() end;
  end if;
  if tg_op = 'INSERT' or new.consent_marketing is distinct from old.consent_marketing then
    new.consent_marketing_at := case when new.consent_marketing or tg_op = 'UPDATE' then now() end;
  end if;
  return new;
end;
$$;

create trigger teachers_stamp_consents
  before insert or update of consent_contact, consent_marketing on public.teachers
  for each row execute function public.stamp_teacher_consents();

-- ---------------------------------------------------------------------------
-- The plan a teacher has now
-- ---------------------------------------------------------------------------

create or replace function public.teacher_plan_id(p_teacher uuid, p_at timestamptz default now())
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select g.plan_id
       from public.teacher_plan_grants g
       join public.plans p on p.id = g.plan_id
      where g.teacher_id = p_teacher
        and g.revoked_at is null
        and g.starts_at <= p_at
        and (g.ends_at is null or g.ends_at > p_at)
      order by p.rank desc
      limit 1),
    'free');
$$;

create or replace function public.teacher_plan(p_teacher uuid)
returns public.plans
language sql
stable
security definer
set search_path = public
as $$
  select * from public.plans where id = public.teacher_plan_id(p_teacher);
$$;

-- Why the teacher has their plan now: the source of the grant that gives it
-- ('trial', 'legacy', 'admin', 'purchase'), null on Free.
create or replace function public.teacher_plan_source(p_teacher uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select g.source
    from public.teacher_plan_grants g
    join public.plans p on p.id = g.plan_id
   where g.teacher_id = p_teacher
     and g.revoked_at is null
     and g.starts_at <= now()
     and (g.ends_at is null or g.ends_at > now())
   order by p.rank desc, g.ends_at desc nulls first
   limit 1;
$$;

-- Server only: they take any teacher's id.
revoke all on function public.teacher_plan_id(uuid, timestamptz) from public, anon, authenticated;
revoke all on function public.teacher_plan(uuid) from public, anon, authenticated;
grant execute on function public.teacher_plan_id(uuid, timestamptz) to service_role;
grant execute on function public.teacher_plan(uuid) to service_role;
revoke all on function public.teacher_plan_source(uuid) from public, anon, authenticated;
grant execute on function public.teacher_plan_source(uuid) to service_role;

-- Is an assignment's level Easy? (Every game's settings keep it in `level`,
-- Rhythm Jump in `rhythms`; its "custom" rhythms count as a Full feature.)
-- Quizzes and lessons have no settings: Easy.
create or replace function public.assignment_settings_are_easy(p_settings jsonb)
returns boolean
language sql
immutable
set search_path = public
as $$
  select coalesce(p_settings ->> 'level', p_settings ->> 'rhythms', 'easy') = 'easy';
$$;

-- ---------------------------------------------------------------------------
-- What the signed-in teacher's browser may ask: their plan and usage
-- ---------------------------------------------------------------------------

create or replace function public.my_plan()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_teacher public.teachers;
  v_plan public.plans;
  v_grant public.teacher_plan_grants;
  v_trial public.teacher_plan_grants;
  v_month timestamptz := date_trunc('month', now() at time zone 'UTC') at time zone 'UTC';
begin
  select * into v_teacher from public.teachers where auth_user_id = auth.uid();
  if not found then
    return null;
  end if;
  v_plan := public.teacher_plan(v_teacher.id);

  -- The grant that gives the current plan (null on Free).
  select g.* into v_grant
    from public.teacher_plan_grants g join public.plans p on p.id = g.plan_id
   where g.teacher_id = v_teacher.id and g.revoked_at is null
     and g.starts_at <= now() and (g.ends_at is null or g.ends_at > now())
   order by p.rank desc, g.ends_at desc nulls first
   limit 1;

  select * into v_trial from public.teacher_plan_grants
   where teacher_id = v_teacher.id and source = 'trial';

  return jsonb_build_object(
    'plan', to_jsonb(v_plan),
    'source', v_grant.source,
    'ends_at', v_grant.ends_at,
    'trial_ends_at', v_trial.ends_at,
    'trial_revoked', v_trial.revoked_at is not null,
    'usage', jsonb_build_object(
      'classes', (select count(*) from public.classes where teacher_id = v_teacher.id),
      'my_games', (select count(*) from public.games where teacher_id = v_teacher.id and generator is null),
      'assignments_this_month', (
        select count(distinct a.created_txid) + count(*) filter (where a.created_txid is null)
          from public.assignments a join public.classes c on c.id = a.class_id
         where c.teacher_id = v_teacher.id and a.assigned_at >= v_month)
    )
  );
end;
$$;

revoke all on function public.my_plan() from public, anon;
grant execute on function public.my_plan() to authenticated;

-- ---------------------------------------------------------------------------
-- New teachers: a 7-day Full trial (once per email address)
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_teacher()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_teacher_id uuid;
begin
  -- Note: every new auth user becomes a teacher. Parent accounts (the
  -- Parent / Home Games plan) will need their own path here.
  insert into public.teachers (auth_user_id, name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)),
    new.email
  )
  returning id into v_teacher_id;

  insert into public.trial_claims (email_key, teacher_id)
  values (public.trial_email_key(new.email), v_teacher_id)
  on conflict (email_key) do nothing;

  if found then
    insert into public.teacher_plan_grants (teacher_id, plan_id, source, starts_at, ends_at, note)
    values (v_teacher_id, 'full', 'trial', now(), now() + interval '7 days', '7-day Full trial at sign-up');
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Limits (triggers). Each takes a per-teacher lock so two writes at the same
-- moment can't both slip under a limit.
-- ---------------------------------------------------------------------------

create or replace function public.ritmo_limit(p_what text)
returns void
language plpgsql
as $$
begin
  raise exception 'RITMO_LIMIT:%', p_what using errcode = 'P0001', hint = 'Unlock with Ritmo Full';
end;
$$;

-- Classes: Free has 1.
create or replace function public.enforce_class_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_max integer := (public.teacher_plan(new.teacher_id)).max_classes;
begin
  if v_max is null then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('ritmo-classes:' || new.teacher_id::text, 0));
  if (select count(*) from public.classes where teacher_id = new.teacher_id and id <> new.id) >= v_max then
    perform public.ritmo_limit('classes');
  end if;
  return new;
end;
$$;

create trigger classes_enforce_limit
  before insert or update of teacher_id on public.classes
  for each row execute function public.enforce_class_limit();

-- Students: Free has up to 30 in a class.
create or replace function public.enforce_student_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_teacher uuid;
  v_max integer;
begin
  if tg_op = 'UPDATE' and new.class_id = old.class_id then
    return new;
  end if;
  select teacher_id into v_teacher from public.classes where id = new.class_id;
  v_max := (public.teacher_plan(v_teacher)).max_students_per_class;
  if v_max is null then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('ritmo-students:' || new.class_id::text, 0));
  if (select count(*) from public.students where class_id = new.class_id and id <> new.id) >= v_max then
    perform public.ritmo_limit('students');
  end if;
  return new;
end;
$$;

create trigger students_enforce_limit
  before insert or update of class_id on public.students
  for each row execute function public.enforce_student_limit();

-- Assignments: Free has Easy only and 3 new assignments a month. One
-- "assignment" is one assign action: giving a game to 5 students inserts 5
-- rows in one statement, which share created_txid and count once.
alter table public.assignments
  add column created_txid bigint,
  -- The plan the teacher had when assigning ('full' keeps a Medium/Hard
  -- assignment playable after a downgrade, until its due date).
  add column created_plan text references public.plans (id),
  -- Why the teacher had that plan ('trial', 'legacy', 'admin', 'purchase';
  -- null on Free). A trial-made Medium/Hard assignment with no due date
  -- stops when the trial ends.
  add column created_source text;

create index assignments_class_assigned_idx on public.assignments (class_id, assigned_at);

-- Every assignment that exists now was made on Full (existing teachers
-- have Full until 31 January 2027).
update public.assignments set created_plan = 'full', created_source = 'legacy' where created_plan is null;

create or replace function public.enforce_assignment_limits()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_teacher uuid;
  v_plan public.plans;
  v_month timestamptz := date_trunc('month', now() at time zone 'UTC') at time zone 'UTC';
  v_used integer;
begin
  select teacher_id into v_teacher from public.classes where id = new.class_id;
  v_plan := public.teacher_plan(v_teacher);

  if tg_op = 'INSERT' then
    -- Set by the database, never by the browser.
    new.assigned_at := now();
    new.created_txid := txid_current();
    new.created_plan := v_plan.id;
    new.created_source := public.teacher_plan_source(v_teacher);

    if not v_plan.all_levels and not public.assignment_settings_are_easy(new.game_settings) then
      perform public.ritmo_limit('level');
    end if;

    if v_plan.monthly_assignments is not null then
      perform pg_advisory_xact_lock(hashtextextended('ritmo-assignments:' || v_teacher::text, 0));
      select count(distinct a.created_txid) + count(*) filter (where a.created_txid is null)
        into v_used
        from public.assignments a join public.classes c on c.id = a.class_id
       where c.teacher_id = v_teacher
         and a.assigned_at >= v_month
         and a.created_txid is distinct from txid_current();
      if v_used >= v_plan.monthly_assignments then
        perform public.ritmo_limit('assignments');
      end if;
    end if;
    return new;
  end if;

  -- UPDATE: these stay as they were made.
  new.assigned_at := old.assigned_at;
  new.created_txid := old.created_txid;
  new.created_plan := old.created_plan;
  new.created_source := old.created_source;

  if not v_plan.all_levels then
    -- No raising an Easy assignment to Medium/Hard on Free…
    if new.game_settings is distinct from old.game_settings
       and not public.assignment_settings_are_easy(new.game_settings) then
      perform public.ritmo_limit('level');
    end if;
    -- …and no stretching a Medium/Hard one past its due date (nor giving a
    -- trial-made one with no due date a new one, which would restart it).
    if not public.assignment_settings_are_easy(new.game_settings)
       and new.due_at is distinct from old.due_at
       and (new.due_at is null
            or (old.due_at is not null and new.due_at > old.due_at)
            or (old.due_at is null and old.created_source = 'trial')) then
      perform public.ritmo_limit('level');
    end if;
  end if;
  return new;
end;
$$;

create trigger assignments_enforce_limits
  before insert or update on public.assignments
  for each row execute function public.enforce_assignment_limits();

-- May a student still open this assignment? Easy ones always; Medium/Hard
-- ones when the teacher has all levels now, or when it was made on a plan
-- with all levels and its due date hasn't passed. No due date: it keeps
-- running if made on a legacy, admin or paid Full, but one made during the
-- trial stops when the trial ends.
create or replace function public.assignment_still_playable(p_assignment uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.assignment_settings_are_easy(a.game_settings)
    or (public.teacher_plan(c.teacher_id)).all_levels
    or (coalesce((select p.all_levels from public.plans p where p.id = a.created_plan), false)
        and (case when a.due_at is null then a.created_source is distinct from 'trial'
                  else a.due_at > now() end))
  from public.assignments a
  join public.classes c on c.id = a.class_id
  where a.id = p_assignment;
$$;

revoke all on function public.assignment_still_playable(uuid) from public, anon, authenticated;
grant execute on function public.assignment_still_playable(uuid) to service_role;

-- My Games & Quizzes: Free can own 2 (the library's built-in games, which
-- have a `generator`, don't count).
create or replace function public.enforce_my_games_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_max integer;
begin
  if new.generator is not null then
    return new;
  end if;
  v_max := (public.teacher_plan(new.teacher_id)).max_my_games;
  if v_max is null then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('ritmo-games:' || new.teacher_id::text, 0));
  if (select count(*) from public.games
       where teacher_id = new.teacher_id and generator is null and id <> new.id) >= v_max then
    perform public.ritmo_limit('my_games');
  end if;
  return new;
end;
$$;

create trigger games_enforce_my_games_limit
  before insert or update of teacher_id on public.games
  for each row execute function public.enforce_my_games_limit();

-- Team Battle: Free has up to 10 players in a game.
create or replace function public.enforce_team_players_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_teacher uuid;
  v_max integer;
begin
  select teacher_id into v_teacher from public.game_sessions where id = new.session_id;
  v_max := (public.teacher_plan(v_teacher)).max_team_players;
  if v_max is null then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('ritmo-players:' || new.session_id::text, 0));
  if (select count(*) from public.game_participants
       where session_id = new.session_id and id <> new.id) >= v_max then
    perform public.ritmo_limit('team_players');
  end if;
  return new;
end;
$$;

create trigger game_participants_enforce_limit
  before insert on public.game_participants
  for each row execute function public.enforce_team_players_limit();

-- The trigger functions only run as triggers.
revoke all on function public.enforce_class_limit() from public, anon, authenticated;
revoke all on function public.enforce_student_limit() from public, anon, authenticated;
revoke all on function public.enforce_assignment_limits() from public, anon, authenticated;
revoke all on function public.enforce_my_games_limit() from public, anon, authenticated;
revoke all on function public.enforce_team_players_limit() from public, anon, authenticated;
revoke all on function public.stamp_teacher_consents() from public, anon, authenticated;
revoke all on function public.ritmo_limit(text) from public, anon, authenticated;
revoke all on function public.assignment_settings_are_easy(jsonb) from public, anon;

-- ---------------------------------------------------------------------------
-- Existing teachers: Full until the end of 31 January 2027 (UAE, +04:00)
-- ---------------------------------------------------------------------------

insert into public.teacher_plan_grants (teacher_id, plan_id, source, starts_at, ends_at, note)
select t.id, 'full', 'legacy', now(), timestamptz '2027-02-01 00:00:00+04', 'Existing teacher: Full until 31 January 2027'
  from public.teachers t;

insert into public.trial_claims (email_key, teacher_id)
select public.trial_email_key(t.email), t.id from public.teachers t
on conflict (email_key) do nothing;
