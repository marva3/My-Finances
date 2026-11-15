create function private.can_read_finance_backups() returns boolean
language sql stable security invoker set search_path='' as $$
 select coalesce((select auth.uid())='d1264d8b-5415-4f93-9c6c-7af335290778'::uuid
   or (select auth.jwt())->'app_metadata'->>'finance_role'='moderator', false);
$$;
revoke all on function private.can_read_finance_backups() from public, anon;
grant execute on function private.can_read_finance_backups() to authenticated;

alter policy owner_backup_read on storage.objects to authenticated
 using(bucket_id='finance-backups' and (select private.can_read_finance_backups()));
alter policy deletion_copy_select on public.account_deletion_backups to authenticated
 using((select private.can_read_finance_backups()));
drop policy deletion_copy_insert on public.account_deletion_backups;
revoke insert on public.account_deletion_backups from authenticated;
create or replace function public.delete_finance_account(target_account uuid, confirmation text) returns uuid
language plpgsql security definer set search_path='' as $$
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

grant usage on schema private to authenticated;
create function finance_sharing.recipient_exists(recipient text) returns boolean
language sql stable security definer set search_path='' as $$
 select (select auth.uid()) is not null
 and lower(btrim(recipient)) ~ '^[a-z0-9_]{3,24}$'
 and exists(select 1 from finance_sharing.profiles where username=lower(btrim(recipient)));
$$;
revoke all on function finance_sharing.recipient_exists(text) from public, anon;
grant execute on function finance_sharing.recipient_exists(text) to authenticated;

create function public.sharing_recipient_exists(recipient text) returns boolean
language sql stable security invoker set search_path='' as $$
 select finance_sharing.recipient_exists(recipient);
$$;
revoke all on function public.sharing_recipient_exists(text) from public, anon;
grant execute on function public.sharing_recipient_exists(text) to authenticated;
