-- Passwordless sign-in (6-digit email codes), trusted devices and one
-- active session per teacher.
--
-- All tables here are written and read by the server only (the API routes
-- under app/api/auth and app/api/admin, with the service role): RLS is on
-- and there are no policies, so the browser can't see or change them.
--
-- One active session: every sign-in makes a new session "group" and makes
-- it the teacher's active one; the server also signs the other Supabase
-- sessions out. A second screen paired from the signed-in one (a projector
-- for Class mode, or the teacher's phone) joins the same group, so the two
-- count as one. Row Level Security then refuses a teacher whose session is
-- not in the active group (or has expired): a restrictive policy on every
-- teacher table, so the old browser stops working at once, not only when
-- its token runs out.
--
-- A teacher who has not signed in since this change has no active group
-- yet and keeps working until their next sign-in.

-- ---------------------------------------------------------------------------
-- Email codes
-- ---------------------------------------------------------------------------

create table public.auth_codes (
  id uuid primary key default gen_random_uuid(),
  email text not null,                  -- lower-cased
  purpose text not null check (purpose in ('sign_in', 'sign_up', 'new_device', 'pair')),
  code_hash text not null,              -- HMAC-SHA256 of the code, never the code
  expires_at timestamptz not null,
  attempts integer not null default 0,
  max_attempts integer not null default 5,
  consumed_at timestamptz,
  ip text,
  payload jsonb not null default '{}'::jsonb,  -- sign-up details until the code is right
  created_at timestamptz not null default now()
);
create index auth_codes_email_idx on public.auth_codes (email, created_at desc);

-- One row per thing that is rate-limited (a code sent, a code tried).
create table public.auth_rate_events (
  id bigserial primary key,
  kind text not null,                   -- 'send_email', 'send_ip', 'verify_ip', 'password_ip'
  key text not null,                    -- the email or IP
  created_at timestamptz not null default now()
);
create index auth_rate_events_key_idx on public.auth_rate_events (kind, key, created_at desc);

-- ---------------------------------------------------------------------------
-- Devices and sessions
-- ---------------------------------------------------------------------------

create table public.teacher_devices (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers (id) on delete cascade,
  device_hash text not null,            -- SHA-256 of the device cookie
  label text not null default 'Device', -- "Chrome on Mac"
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  last_ip text,
  last_city text,
  last_country text,
  removed_at timestamptz,
  removed_by text check (removed_by in ('teacher', 'admin'))
);
create unique index teacher_devices_active_unique
  on public.teacher_devices (teacher_id, device_hash) where removed_at is null;
create index teacher_devices_teacher_idx on public.teacher_devices (teacher_id);

create table public.teacher_sessions (
  session_id uuid primary key,          -- the Supabase session (JWT claim session_id)
  teacher_id uuid not null references public.teachers (id) on delete cascade,
  device_id uuid references public.teacher_devices (id) on delete set null,
  group_id uuid not null,
  kind text not null default 'main' check (kind in ('main', 'paired')),
  remember boolean not null default false,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  last_seen_at timestamptz not null default now(),
  ended_at timestamptz,
  ended_reason text,                    -- 'signed_out', 'replaced', 'device_removed', 'admin'
  ip text,
  city text,
  country text,
  user_agent text
);
create index teacher_sessions_teacher_idx on public.teacher_sessions (teacher_id, created_at desc);

create table public.teacher_active_group (
  teacher_id uuid primary key references public.teachers (id) on delete cascade,
  group_id uuid not null,
  updated_at timestamptz not null default now()
);

-- What happened, for the admin page ("unusual patterns") and support.
create table public.sign_in_events (
  id bigserial primary key,
  teacher_id uuid references public.teachers (id) on delete cascade,
  email text,
  kind text not null,                   -- code_sent, code_ok, code_bad, password_ok, password_bad,
                                        -- signed_in, device_added, device_removed, device_limit,
                                        -- change_limit, session_replaced, paired
  ip text,
  city text,
  country text,
  user_agent text,
  created_at timestamptz not null default now()
);
create index sign_in_events_teacher_idx on public.sign_in_events (teacher_id, created_at desc);

alter table public.auth_codes enable row level security;
alter table public.auth_rate_events enable row level security;
alter table public.teacher_devices enable row level security;
alter table public.teacher_sessions enable row level security;
alter table public.teacher_active_group enable row level security;
alter table public.sign_in_events enable row level security;

-- ---------------------------------------------------------------------------
-- Is this request's session the teacher's active one?
-- ---------------------------------------------------------------------------

create or replace function public.session_ok()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case
    when auth.uid() is null then true
    else
      -- Not signed in since this change: no active group yet.
      not exists (
        select 1 from public.teacher_active_group ag
        join public.teachers t on t.id = ag.teacher_id
        where t.auth_user_id = auth.uid()
      )
      or exists (
        select 1
        from public.teacher_sessions s
        join public.teacher_active_group ag
          on ag.teacher_id = s.teacher_id and ag.group_id = s.group_id
        join public.teachers t on t.id = s.teacher_id
        where t.auth_user_id = auth.uid()
          and s.session_id::text = coalesce(auth.jwt() ->> 'session_id', '')
          and s.ended_at is null
          and s.expires_at > now()
      )
  end;
$$;

revoke all on function public.session_ok() from public, anon;
grant execute on function public.session_ok() to authenticated;

-- The guard on every table a signed-in teacher reads or writes. Restrictive:
-- it is ANDed with the table's own policies, never widens them.
do $$
declare
  t text;
begin
  foreach t in array array[
    'teachers', 'classes', 'students', 'assignments', 'student_progress',
    'lessons', 'games', 'game_sessions', 'game_participants', 'teams',
    'game_answers', 'game_results', 'game_runs', 'game_ratings',
    'session_questions', 'assignment_question_sets', 'attendance',
    'class_schedule', 'teacher_notes', 'teacher_plan_grants'
  ]
  loop
    execute format(
      'create policy %I on public.%I as restrictive for all to authenticated
         using ((select public.session_ok())) with check ((select public.session_ok()))',
      t || '_active_session_only', t);
  end loop;
end;
$$;
