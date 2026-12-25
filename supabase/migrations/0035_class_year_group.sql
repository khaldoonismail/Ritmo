-- 0035: each class remembers its curriculum and year group
-- (e.g. "3A = British · Year 3"), so Class Mode, Little Ritmo and the Game
-- Library open with the right games. Both columns are optional: existing
-- classes keep working, and the teacher picks once.
--
-- No new policies: the existing classes_select_own / classes_update_own
-- policies (0001) already limit reading and changing a class to its own
-- teacher, and they cover these columns too.

alter table public.classes
  add column if not exists curriculum text,
  add column if not exists year_group text;

alter table public.classes drop constraint if exists classes_curriculum_check;
alter table public.classes
  add constraint classes_curriculum_check
  check (curriculum is null or curriculum in ('british', 'american', 'ib'));

alter table public.classes drop constraint if exists classes_year_group_check;
alter table public.classes
  add constraint classes_year_group_check
  check (year_group is null or year_group in ('FS1', 'FS2', 'Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6'));
