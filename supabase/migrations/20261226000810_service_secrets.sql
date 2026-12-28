-- The deploy workflow stores the server secrets in Vault through this function, using
-- the secret key (service role). Only these names are accepted; nobody else may call it.
create function public.service_set_secret(p_name text, p_value text) returns void
language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  if p_name not in ('project_url', 'cron_secret', 'expo_access_token', 'resend_api_key') or coalesce(p_value, '') = '' then
    perform private.fail('not_allowed');
  end if;
  select s.id into sid from vault.secrets s where s.name = p_name;
  if sid is null then
    perform vault.create_secret(p_value, p_name);
  else
    perform vault.update_secret(sid, p_value);
  end if;
end $$;
