-- The shape of the database itself: every table locked down, no client writes, no chat.

select is(
  (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  0, 'every table in the API schema has row level security switched on');

select is(
  (select count(*)::int from information_schema.role_table_grants g
   where g.table_schema = 'public' and g.grantee in ('anon', 'authenticated', 'PUBLIC')
     and g.privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER')),
  0, 'the app cannot insert, update or delete any table directly (all writes go through checked functions)');

select is(
  (select array_agg(distinct g.table_name::text order by g.table_name::text) from information_schema.role_table_grants g
   where g.table_schema = 'public' and g.grantee = 'anon'),
  array['cities', 'institutions'], 'before sign-in only the school and city lists can be read');

select is(
  (select array_agg(p.proname::text order by p.proname::text) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')),
  array['get_public_config'], 'before sign-in the only function that can be called is the public config');

select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private') and p.prosecdef
     and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')),
  0, 'every privileged function pins its search_path');

select is(
  (select count(*)::int from information_schema.role_table_grants g
   where g.table_schema = 'public' and g.table_name = 'application_recipients'
     and g.grantee in ('anon', 'authenticated')),
  0, 'nobody can list who was asked to vouch for an application');

select is(
  (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname in ('public', 'private') and c.relkind = 'r'
     and (c.relname ~* '(chat|message|conversation|dm_)')),
  0, 'rules 5 and 6: there is no chat in V1, so no message is stored anywhere');

select is(
  (select count(*)::int from storage.buckets where public),
  0, 'every storage bucket is private (files are only reachable through the access rules)');

select is(
  (select count(*)::int from storage.buckets where id in ('avatars', 'posts', 'midnight') and file_size_limit is not null
     and allowed_mime_types is not null),
  3, 'every bucket limits file size and file type');

select is(
  (select count(*)::int from cron.job where jobname in ('niche-minute-tick', 'niche-daily-tick')),
  2, 'the minute and daily server jobs are scheduled');

select is((select count(*)::int from public.institutions where type = 'school'), 44, '44 boarding schools');
select is((select count(*)::int from public.institutions where type = 'university'), 56, '56 universities');
select is((select count(*)::int from public.cities where is_preset), 5, 'five preset cities for setup');
select ok((select count(*) from public.cities) > 7000, 'the city list is loaded');
select is((select count(*)::int from private.app_config), 29, 'all config values from niche.config.ts are loaded');

select tests.act_as_anon();
select is((select count(*)::int from public.institutions), 100, 'before sign-in: the school list can be read');
select throws_ok($$select count(*) from public.profiles$$, '42501', null, 'before sign-in: no member can be read');
select throws_ok($$select public.feed()$$, '42501', null, 'before sign-in: the feed cannot be called');
select tests.as_admin();
