-- Accounts made by scripts: test accounts for development and the account Apple's reviewers use.
-- Only the server key can call this, and it refuses to make real members: those always join
-- by one of the three routes. Test and review accounts never get membership numbers and never
-- see, or are seen by, real members (see private.same_cohort).

create function public.service_create_sample_member(
  p_user_id uuid, p_kind public.account_kind, p_first_name text, p_last_name text, p_date_of_birth date,
  p_school_id integer, p_year_from integer, p_year_to integer,
  p_university_id integer default null, p_city_id integer default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare em text;
begin
  if p_kind is distinct from 'test' and p_kind is distinct from 'review' then perform private.fail('not_allowed'); end if;
  select u.email into em from auth.users u where u.id = p_user_id;
  if em is null then perform private.fail('not_found'); end if;
  if exists (select 1 from public.profiles where id = p_user_id and account_kind = 'real') then
    perform private.fail('not_allowed');
  end if;
  perform private.check_names(p_first_name, p_last_name);

  insert into private.account_kind_overrides (email, kind) values (lower(em), p_kind)
  on conflict (email) do update set kind = excluded.kind;
  insert into public.profiles (id, first_name, last_name, status, account_kind)
  values (p_user_id, btrim(p_first_name), btrim(p_last_name), 'pending', p_kind)
  on conflict (id) do nothing;
  insert into public.profile_private (user_id, date_of_birth, setup_completed)
  values (p_user_id, p_date_of_birth, true)
  on conflict (user_id) do nothing;
  insert into public.affiliations (user_id, institution_id, year_from, year_to)
  values (p_user_id, p_school_id, p_year_from, p_year_to) on conflict do nothing;
  if p_university_id is not null then
    insert into public.affiliations (user_id, institution_id) values (p_user_id, p_university_id) on conflict do nothing;
  end if;
  if p_city_id is not null then
    insert into public.member_locations (user_id, city_id) values (p_user_id, p_city_id)
    on conflict (user_id) do update set city_id = excluded.city_id, updated_at = now();
  end if;
  perform private.activate_member(p_user_id);
end $$;
-- Grants: see 20261226000900_grants.sql (service_role only).
