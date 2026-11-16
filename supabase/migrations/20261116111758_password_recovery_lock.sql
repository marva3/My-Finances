alter table private.password_accounts
  add column recovery_claim uuid,
  add column recovery_claim_until timestamptz;

create function public.finances_take_recovery(account_login text, digest text, claim uuid) returns uuid
language sql security definer set search_path='' as $$
  update private.password_accounts a
    set recovery_hash=null, recovery_claim=claim,
        recovery_claim_until=now()+interval '2 minutes'
  from auth.users u
  where a.login=account_login and a.recovery_hash=digest and u.id=a.user_id
    and u.email like '%@login.myfinances.invalid'
    and coalesce(u.raw_app_meta_data->>'finance_role','') <> 'moderator'
    and not exists(select 1 from private.owner where user_id=u.id)
  returning a.user_id
$$;

create function public.finances_finish_recovery(account_uid uuid, claim uuid, retry_digest text default null)
returns boolean language sql security definer set search_path='' as $$
  with changed as (
    update private.password_accounts
      set recovery_hash=retry_digest, recovery_claim=null, recovery_claim_until=null
    where user_id=account_uid and recovery_claim=claim returning user_id
  ) select exists(select 1 from changed)
$$;

create function public.finances_renew_recovery(account_uid uuid, session_uid uuid, digest text) returns boolean
language sql security definer set search_path='' as $$
  with changed as (
    update private.password_accounts a set recovery_hash=digest
    from auth.users u where a.user_id=account_uid and u.id=a.user_id
      and (a.recovery_claim_until is null or a.recovery_claim_until < now())
      and exists(select 1 from auth.sessions s where s.id=session_uid and s.user_id=account_uid)
      and u.email like '%@login.myfinances.invalid'
      and coalesce(u.raw_app_meta_data->>'finance_role','') <> 'moderator'
      and not exists(select 1 from private.owner where user_id=u.id)
    returning a.user_id
  ) select exists(select 1 from changed)
$$;

revoke all on function public.finances_take_recovery(text,text,uuid),
  public.finances_finish_recovery(uuid,uuid,text),public.finances_renew_recovery(uuid,uuid,text)
  from public,anon,authenticated;
grant execute on function public.finances_take_recovery(text,text,uuid),
  public.finances_finish_recovery(uuid,uuid,text),public.finances_renew_recovery(uuid,uuid,text)
  to service_role;

drop function public.finances_take_recovery(text,text);
drop function public.finances_renew_recovery(uuid,text);
