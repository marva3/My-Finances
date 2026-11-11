create table public.monthly_budgets (
 user_id uuid not null default auth.uid() references auth.users(id),
 month date not null check(extract(day from month)=1),
 currency text not null check(currency in ('UZS','USD')),
 limit_minor bigint not null check(limit_minor>0 and limit_minor<=900000000000000),
 primary key(user_id,month,currency)
);
alter table public.monthly_budgets enable row level security;
revoke all on public.monthly_budgets from anon;
grant select,insert,update,delete on public.monthly_budgets to authenticated;
create policy budgets_select on public.monthly_budgets for select to authenticated using(user_id=(select auth.uid()));
create policy budgets_insert on public.monthly_budgets for insert to authenticated with check(user_id=(select auth.uid()));
create policy budgets_update on public.monthly_budgets for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy budgets_delete on public.monthly_budgets for delete to authenticated using(user_id=(select auth.uid()));
create or replace function public.finance_backup_snapshot() returns jsonb language sql stable security invoker set search_path='' as $$
select jsonb_build_object('version',1,'exported_at',now(),'owner_id',(select user_id from private.owner),'accounts',coalesce((select jsonb_agg(a) from public.accounts a),'[]'::jsonb),'operations',coalesce((select jsonb_agg(o) from public.operations o),'[]'::jsonb),'account_deletion_backups',coalesce((select jsonb_agg(b) from public.account_deletion_backups b),'[]'::jsonb),'monthly_budgets',coalesce((select jsonb_agg(b) from public.monthly_budgets b),'[]'::jsonb))
$$;
