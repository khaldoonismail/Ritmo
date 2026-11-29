-- Safety net: turn on Row Level Security automatically for every new table
-- created in the public schema (the same thing Supabase's "Enable automatic
-- RLS" option does when a project is created; there is no switch for it
-- afterwards).
--
-- Why: tables in public are reachable through the Data API with the anon
-- key. Every Ritmo migration enables RLS on its tables itself, but if one
-- ever forgot, the new table would be readable and writable from any
-- browser until noticed. With this trigger a forgotten table is closed
-- instead (RLS on with no policies = no access except the service role),
-- which fails safe: the server keeps working, browsers get nothing.
--
-- What it does: after CREATE TABLE / CREATE TABLE AS / SELECT INTO, for each
-- new table or partitioned table in public, ALTER TABLE ... ENABLE ROW LEVEL
-- SECURITY. Existing tables are not touched (all 19 already have RLS on),
-- other schemas are not touched, and RLS is only enabled, never forced.
--
-- The function lives in its own schema (ritmo_private), which the Data API
-- does not expose, and nobody but its owner can run it.

create schema if not exists ritmo_private;
revoke all on schema ritmo_private from public, anon, authenticated;

create or replace function ritmo_private.enable_rls_on_new_tables()
returns event_trigger
language plpgsql
set search_path = pg_catalog
as $$
declare
  cmd record;
begin
  for cmd in
    select * from pg_event_trigger_ddl_commands()
    where command_tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      and object_type in ('table', 'partitioned table')
      and schema_name = 'public'
  loop
    execute format('alter table %s enable row level security', cmd.object_identity);
  end loop;
end;
$$;

revoke all on function ritmo_private.enable_rls_on_new_tables() from public, anon, authenticated;

drop event trigger if exists ritmo_enable_rls_on_new_tables;
create event trigger ritmo_enable_rls_on_new_tables
  on ddl_command_end
  when tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
  execute function ritmo_private.enable_rls_on_new_tables();
