create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
create table private.backup_config(singleton boolean primary key default true check(singleton),token text not null);
alter table private.backup_config enable row level security;
insert into private.backup_config(token) values(replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-',''));
grant usage on schema private to service_role;
grant select on private.backup_config,private.owner to service_role;
create function public.finance_backup_key() returns text language sql stable security invoker set search_path='' as $$select token from private.backup_config where singleton$$;
revoke all on function public.finance_backup_key() from public,anon,authenticated;
grant execute on function public.finance_backup_key() to service_role;
create function public.finance_backup_snapshot() returns jsonb language sql stable security invoker set search_path='' as $$
select jsonb_build_object('version',1,'exported_at',now(),'owner_id',(select user_id from private.owner),'accounts',coalesce((select jsonb_agg(a) from public.accounts a),'[]'::jsonb),'operations',coalesce((select jsonb_agg(o) from public.operations o),'[]'::jsonb))
$$;
revoke all on function public.finance_backup_snapshot() from public,anon,authenticated;
grant execute on function public.finance_backup_snapshot() to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('finance-backups','finance-backups',false,10485760,array['application/json']);
create policy owner_backup_read on storage.objects for select to authenticated using(bucket_id='finance-backups' and (storage.foldername(name))[1]=(select auth.uid())::text);
create function private.enqueue_backup() returns bigint language sql security definer set search_path='' as $$
select net.http_post(url:='https://gzddhjuixuklmhcahdcl.supabase.co/functions/v1/finance-backup',headers:=jsonb_build_object('Content-Type','application/json','x-backup-token',(select token from private.backup_config where singleton)),body:='{}'::jsonb,timeout_milliseconds:=30000)
$$;
revoke all on function private.enqueue_backup() from public,anon,authenticated,service_role;
select cron.schedule('finances-daily-backup','0 22 * * *','select private.enqueue_backup();');
