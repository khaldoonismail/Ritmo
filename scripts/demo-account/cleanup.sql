-- Deletes the demo teacher made by scripts/demo-account/create.mjs.
-- Paste into the Supabase SQL Editor only when you no longer need it.
-- Everything hangs off the auth user through ON DELETE CASCADE
-- (teacher → classes → students → assignments, results, Team Battles…).
-- Afterwards also delete ~/ritmo-private/demo-teacher-login.txt.

-- 1) Preview: expect 1 teacher, 1 class ("Demo Class"), its students.
select t.email, c.name as class, c.join_code, s.name as student
from public.teachers t
left join public.classes c on c.teacher_id = t.id
left join public.students s on s.class_id = c.id
where t.email = 'demo-teacher@ritmoacademy.net';

-- 2) Delete (only the exact demo email; aborts unless exactly one matches).
do $$
declare n int;
begin
  select count(*) into n from auth.users where email = 'demo-teacher@ritmoacademy.net';
  if n <> 1 then raise exception 'Expected 1 demo user, found %', n; end if;
  delete from auth.users where email = 'demo-teacher@ritmoacademy.net';
end $$;
