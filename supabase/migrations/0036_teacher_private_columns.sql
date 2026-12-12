-- Keep teachers' private details private.
--
-- Two older policies (teachers_select_public_game_owners and
-- teachers_select_public_lesson_owners) let anyone read the teachers row of
-- a teacher who has a public game or lesson, so the library can show
-- "by <name>". RLS works on whole rows, so those rows' email (and, since
-- 0034, phone and consents) were readable too.
--
-- Column privileges fix it without touching the policies: the browser may
-- read only id, auth_user_id, name and created_at of any row it can see.
-- A signed-in teacher reads their own email, phone and consents through
-- my_teacher_contact() below. The server (service role) is unchanged.
--
-- The browser may also update only its own name, phone, phone country,
-- consents and "phone card answered" time (still only its own row, by the
-- existing teachers_update_own policy): not email, auth_user_id or id.

revoke select, update on public.teachers from anon, authenticated;
grant select (id, auth_user_id, name, created_at) on public.teachers to anon, authenticated;
grant update (name, phone_e164, phone_country, consent_contact, consent_marketing, phone_prompt_done_at)
  on public.teachers to authenticated;

-- The signed-in teacher's own details (settings, the phone card after the
-- trial). Null when not signed in, or when the session isn't the active one.
create or replace function public.my_teacher_contact()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', t.id,
    'name', t.name,
    'email', t.email,
    'phone_e164', t.phone_e164,
    'phone_country', t.phone_country,
    'consent_contact', t.consent_contact,
    'consent_marketing', t.consent_marketing,
    'phone_prompt_done_at', t.phone_prompt_done_at
  )
  from public.teachers t
  where t.auth_user_id = auth.uid()
    and public.session_ok();
$$;

revoke all on function public.my_teacher_contact() from public, anon;
grant execute on function public.my_teacher_contact() to authenticated;
