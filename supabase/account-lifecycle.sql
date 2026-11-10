alter table public.accounts add column archived boolean not null default false;
create table public.account_deletion_backups (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users(id),
 account_name text not null, created_at timestamptz not null default now(), snapshot jsonb not null
);
create index account_deletion_backups_user_date on public.account_deletion_backups(user_id,created_at desc);
alter table public.account_deletion_backups enable row level security;
revoke all on public.account_deletion_backups from anon,authenticated;
grant select,insert on public.account_deletion_backups to authenticated;
create policy deletion_copy_select on public.account_deletion_backups for select to authenticated using(user_id=(select auth.uid()));
create policy deletion_copy_insert on public.account_deletion_backups for insert to authenticated with check(user_id=(select auth.uid()));
create function public.delete_finance_account(target_account uuid, confirmation text) returns uuid
language plpgsql security invoker set search_path='' as $$
declare account_row public.accounts%rowtype; copy_id uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 -- Lock all owned accounts in a stable order: a transfer affects both ends.
 perform id from public.accounts where user_id=auth.uid() order by id for update;
 select * into account_row from public.accounts where id=target_account and user_id=auth.uid();
 if not found then raise exception 'Account not found';end if;
 if confirmation is distinct from account_row.name then raise exception 'Account name does not match';end if;
 perform id from public.operations where user_id=auth.uid() and (account_id=target_account or to_account_id=target_account) order by id for update;
 insert into public.account_deletion_backups(user_id,account_name,snapshot)
 values(auth.uid(),account_row.name,jsonb_build_object('version',1,'exported_at',now(),'account',to_jsonb(account_row),'accounts',coalesce((select jsonb_agg(a) from public.accounts a where a.user_id=auth.uid()),'[]'::jsonb),'operations',coalesce((select jsonb_agg(o) from public.operations o where o.user_id=auth.uid() and (o.account_id=target_account or o.to_account_id=target_account)),'[]'::jsonb))) returning id into copy_id;
 delete from public.operations where user_id=auth.uid() and (account_id=target_account or to_account_id=target_account);
 delete from public.accounts where id=target_account and user_id=auth.uid();
 return copy_id;
end $$;
revoke all on function public.delete_finance_account(uuid,text) from public,anon;
grant execute on function public.delete_finance_account(uuid,text) to authenticated;
create function private.guard_archived_accounts() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='INSERT' then
   if exists(select 1 from public.accounts where archived and (id=new.account_id or id=new.to_account_id)) then raise exception 'Choose an active account';end if;
 else
   if new.account_id is distinct from old.account_id and exists(select 1 from public.accounts where id=new.account_id and archived) then raise exception 'Choose an active account';end if;
   if new.to_account_id is distinct from old.to_account_id and exists(select 1 from public.accounts where id=new.to_account_id and archived) then raise exception 'Choose an active account';end if;
 end if;
 return new;
end $$;
revoke all on function private.guard_archived_accounts() from public,anon,authenticated;
create trigger guard_archived_accounts before insert or update on public.operations for each row execute function private.guard_archived_accounts();
create or replace function public.finance_backup_snapshot() returns jsonb language sql stable security invoker set search_path='' as $$
select jsonb_build_object('version',1,'exported_at',now(),'owner_id',(select user_id from private.owner),'accounts',coalesce((select jsonb_agg(a) from public.accounts a),'[]'::jsonb),'operations',coalesce((select jsonb_agg(o) from public.operations o),'[]'::jsonb),'account_deletion_backups',coalesce((select jsonb_agg(b) from public.account_deletion_backups b),'[]'::jsonb))
$$;
