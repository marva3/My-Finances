create table private.finance_moderator_invites (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code_hash bytea not null unique,
  expires_at timestamptz not null
);

create or replace function private.can_read_finance_backups() returns boolean
language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from auth.users u
    where u.id = (select auth.uid()) and (
      u.id = (select user_id from private.owner)
      or u.raw_app_meta_data->>'finance_role' = 'moderator'
    )
  );
$$;

create function private.finance_staff_overview() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not private.can_read_finance_backups() then
    raise exception 'Staff access required' using errcode='42501';
  end if;
  return jsonb_build_object(
    'users', (select count(*) from auth.users),
    'accounts', (select count(*) from public.accounts),
    'operations', (select count(*) from public.operations),
    'recentOperations', (select count(*) from public.operations where created_at >= now() - interval '7 days'),
    'moderators', (select count(*) from auth.users where raw_app_meta_data->>'finance_role' = 'moderator')
  );
end
$$;

create function private.finance_moderator_invite(email text, revoke_access boolean)
returns text language plpgsql security definer set search_path='' as $$
declare
  target uuid;
  code text;
begin
  if (select auth.uid()) is distinct from (select user_id from private.owner)
      or (select auth.uid()) is null then
    raise exception 'Owner access required' using errcode='42501';
  end if;
  select id into target from auth.users
    where lower(auth.users.email) = lower(btrim(finance_moderator_invite.email))
      and email_confirmed_at is not null;
  if target is null or target = (select auth.uid()) then
    raise exception 'Verified recipient required' using errcode='22023';
  end if;
  perform 1 from auth.users where id = target for update;
  delete from private.finance_moderator_invites where user_id = target;
  if revoke_access then
    update auth.users set raw_app_meta_data = raw_app_meta_data - 'finance_role'
      where id = target and raw_app_meta_data->>'finance_role' = 'moderator';
    return null;
  end if;
  code := replace(gen_random_uuid()::text, '-', '');
  insert into private.finance_moderator_invites(user_id, code_hash, expires_at)
    values(target, sha256(convert_to(code,'UTF8')), now() + interval '1 hour');
  return code;
end
$$;

create function private.finance_accept_moderator_invite(code text) returns boolean
language plpgsql security definer set search_path='' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or coalesce(code,'') !~ '^[a-f0-9]{32}$' then return false; end if;
  perform 1 from auth.users where id = uid for update;
  delete from private.finance_moderator_invites where user_id = uid
    and expires_at > now() and code_hash = sha256(convert_to(code,'UTF8'));
  if not found then return false; end if;
  update auth.users set raw_app_meta_data =
    coalesce(raw_app_meta_data,'{}'::jsonb) || '{"finance_role":"moderator"}'::jsonb
    where id = uid;
  return true;
end
$$;

create function public.finance_staff_overview() returns jsonb
language sql stable security invoker set search_path='' as $$
  select private.finance_staff_overview()
$$;
create function public.finance_moderator_invite(email text, revoke_access boolean default false) returns text
language sql security invoker set search_path='' as $$
  select private.finance_moderator_invite(email,revoke_access)
$$;
create function public.finance_accept_moderator_invite(code text) returns boolean
language sql security invoker set search_path='' as $$
  select private.finance_accept_moderator_invite(code)
$$;

revoke all on function private.finance_staff_overview(), private.finance_moderator_invite(text,boolean),
  private.finance_accept_moderator_invite(text), public.finance_staff_overview(),
  public.finance_moderator_invite(text,boolean), public.finance_accept_moderator_invite(text)
  from public, anon;
grant execute on function private.finance_staff_overview(), private.finance_moderator_invite(text,boolean),
  private.finance_accept_moderator_invite(text), public.finance_staff_overview(),
  public.finance_moderator_invite(text,boolean), public.finance_accept_moderator_invite(text)
  to authenticated;
