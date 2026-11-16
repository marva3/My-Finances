create table private.password_accounts (
  login text primary key check (login ~ '^[a-z0-9_]{3,24}$'),
  user_id uuid unique not null references auth.users(id) on delete cascade deferrable initially deferred,
  recovery_hash text unique check (recovery_hash ~ '^[a-f0-9]{64}$')
);
create table private.password_account_limits (
  scope text not null,
  bucket timestamptz not null,
  requests integer not null,
  primary key(scope,bucket)
);
create index password_account_limits_bucket on private.password_account_limits(bucket);
create table private.password_enrollments (
  user_id uuid primary key,
  email text not null,
  login text not null,
  recovery_hash text not null,
  expires_at timestamptz not null
);

create function public.finances_password_enroll(uid uuid, account_email text, account_login text, digest text)
returns void language plpgsql security definer set search_path='' as $$
begin
  delete from private.password_enrollments where expires_at <= now();
  insert into private.password_enrollments(user_id,email,login,recovery_hash,expires_at)
    values(uid,account_email,account_login,digest,now()+interval '5 minutes');
end
$$;

create function private.register_password_account() returns trigger
language plpgsql security definer set search_path='' as $$
declare enrollment private.password_enrollments%rowtype;
begin
  if lower(coalesce(new.email,'')) not like '%@login.myfinances.invalid' then return new; end if;
  delete from private.password_enrollments
    where user_id=new.id and email=new.email and expires_at>now() returning * into enrollment;
  if not found then
    raise exception 'Reserved login domain' using errcode='22023';
  end if;
  insert into private.password_accounts(login,user_id,recovery_hash)
    values(enrollment.login,new.id,enrollment.recovery_hash);
  return new;
end
$$;
revoke all on function private.register_password_account() from public,anon,authenticated;
create trigger finances_password_account before insert on auth.users
for each row execute function private.register_password_account();

create function public.finances_password_rate(bucket_key text, maximum integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare hits integer;
begin
  delete from private.password_account_limits where bucket < now() - interval '20 minutes';
  insert into private.password_account_limits(scope,bucket,requests)
    values(bucket_key,date_trunc('minute',now()),1)
    on conflict(scope,bucket) do update set requests=private.password_account_limits.requests+1
    where private.password_account_limits.requests < maximum
    returning requests into hits;
  return hits is not null;
end
$$;

create function public.finances_password_lookup(account_login text) returns text
language sql stable security definer set search_path='' as $$
  select u.email from private.password_accounts a join auth.users u on u.id=a.user_id
    where a.login=account_login
$$;

create function public.finances_take_recovery(account_login text, digest text) returns uuid
language sql security definer set search_path='' as $$
  update private.password_accounts a set recovery_hash=null
  from auth.users u
  where a.login=account_login and a.recovery_hash=digest and u.id=a.user_id
    and u.email like '%@login.myfinances.invalid'
    and coalesce(u.raw_app_meta_data->>'finance_role','') <> 'moderator'
    and not exists(select 1 from private.owner where user_id=u.id)
  returning a.user_id
$$;

create function public.finances_renew_recovery(account_uid uuid, digest text) returns boolean
language sql security definer set search_path='' as $$
  with changed as (
    update private.password_accounts a set recovery_hash=digest
    from auth.users u where a.user_id=account_uid and u.id=a.user_id
      and u.email like '%@login.myfinances.invalid'
      and coalesce(u.raw_app_meta_data->>'finance_role','') <> 'moderator'
      and not exists(select 1 from private.owner where user_id=u.id)
    returning a.user_id
  ) select exists(select 1 from changed)
$$;

revoke all on function public.finances_password_enroll(uuid,text,text,text),
  public.finances_password_rate(text,integer),public.finances_password_lookup(text),
  public.finances_take_recovery(text,text),public.finances_renew_recovery(uuid,text) from public,anon,authenticated;
grant execute on function public.finances_password_enroll(uuid,text,text,text),
  public.finances_password_rate(text,integer),public.finances_password_lookup(text),
  public.finances_take_recovery(text,text),public.finances_renew_recovery(uuid,text) to service_role;
