-- 0009 explicit role grants. Newer Supabase stacks no longer auto-grant DML on
-- new tables. Grants gate verbs; RLS (enabled on every table) gates rows -
-- anon/authenticated remain fully constrained by the policies in 0001-0008.

grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to service_role;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated, service_role;

alter default privileges in schema public
  grant select, insert, update, delete on tables to anon, authenticated, service_role;
alter default privileges in schema public
  grant usage, select on sequences to anon, authenticated, service_role;
