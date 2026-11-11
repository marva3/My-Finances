-- Keep the existing trigger harmless: public signups no longer claim a singleton.
create or replace function private.claim_owner() returns trigger language plpgsql security invoker set search_path='' as $$begin return new;end$$;
revoke all on function private.claim_owner() from public,anon,authenticated;
-- Multi-user backups are strictly partitioned before the worker writes any object.
create or replace function public.finance_backup_snapshot() returns jsonb language sql stable security invoker set search_path='' as $$
with user_ids as (
 select user_id from public.accounts union select user_id from public.operations union select user_id from public.monthly_budgets union select user_id from public.account_deletion_backups union select user_id from private.owner
)
select jsonb_build_object('version',2,'users',coalesce(jsonb_agg(jsonb_build_object('version',1,'exported_at',now(),'owner_id',u.user_id,
 'accounts',coalesce((select jsonb_agg(a) from public.accounts a where a.user_id=u.user_id),'[]'::jsonb),
 'operations',coalesce((select jsonb_agg(o) from public.operations o where o.user_id=u.user_id),'[]'::jsonb),
 'monthly_budgets',coalesce((select jsonb_agg(b) from public.monthly_budgets b where b.user_id=u.user_id),'[]'::jsonb),
 'account_deletion_backups',coalesce((select jsonb_agg(d) from public.account_deletion_backups d where d.user_id=u.user_id),'[]'::jsonb)
)),'[]'::jsonb)) from user_ids u
$$;
revoke all on function public.finance_backup_snapshot() from public,anon,authenticated;
grant execute on function public.finance_backup_snapshot() to service_role;
