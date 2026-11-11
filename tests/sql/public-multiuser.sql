-- Run only after public-signup migration. All synthetic records are rolled back.
begin;
insert into auth.users(id,email) values
 ('81000000-0000-4000-8000-000000000001','isolation-a@example.invalid'),
 ('81000000-0000-4000-8000-000000000002','isolation-b@example.invalid');
insert into public.accounts(id,user_id,name,currency,opening_minor) values
 ('81000000-0000-4000-8000-000000000011','81000000-0000-4000-8000-000000000001','Isolation A','UZS',10000),
 ('81000000-0000-4000-8000-000000000012','81000000-0000-4000-8000-000000000002','Isolation B','USD',2000);
insert into public.operations(id,user_id,account_id,kind,amount_minor,category) values
 ('81000000-0000-4000-8000-000000000021','81000000-0000-4000-8000-000000000001','81000000-0000-4000-8000-000000000011','expense',100,'Еда'),
 ('81000000-0000-4000-8000-000000000022','81000000-0000-4000-8000-000000000002','81000000-0000-4000-8000-000000000012','expense',200,'Еда');
insert into public.monthly_budgets(user_id,month,currency,limit_minor) values
 ('81000000-0000-4000-8000-000000000001','2026-11-01','UZS',100000),
 ('81000000-0000-4000-8000-000000000002','2026-11-01','USD',20000);
insert into public.account_deletion_backups(user_id,account_name,snapshot) values
 ('81000000-0000-4000-8000-000000000001','Isolation A','{"fixture":"A"}'),
 ('81000000-0000-4000-8000-000000000002','Isolation B','{"fixture":"B"}');
insert into storage.objects(bucket_id,name,owner_id) values
 ('finance-backups','81000000-0000-4000-8000-000000000001/qa-snapshot.json','81000000-0000-4000-8000-000000000001'),
 ('finance-backups','81000000-0000-4000-8000-000000000002/qa-snapshot.json','81000000-0000-4000-8000-000000000002');
select set_config('request.jwt.claims','{"sub":"81000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
set local role authenticated;
do $$declare n integer;begin
 if (select count(*) from public.accounts)<>1 or (select count(*) from public.operations)<>1 or (select count(*) from public.monthly_budgets)<>1 or (select count(*) from public.account_deletion_backups)<>1 then raise exception 'Cross-user read isolation failed';end if;
 update public.accounts set name='Forbidden' where id='81000000-0000-4000-8000-000000000012';get diagnostics n=row_count;if n<>0 then raise exception 'Cross-user update accepted';end if;
 if exists(select 1 from storage.objects where bucket_id='finance-backups' and name='81000000-0000-4000-8000-000000000002/qa-snapshot.json') then raise exception 'Cross-user backup storage read accepted';end if;
 if not exists(select 1 from storage.objects where bucket_id='finance-backups' and name='81000000-0000-4000-8000-000000000001/qa-snapshot.json') then raise exception 'Own backup storage read failed';end if;
 begin
  insert into public.operations(user_id,account_id,kind,amount_minor,category) values('81000000-0000-4000-8000-000000000001','81000000-0000-4000-8000-000000000012','expense',100,'Еда');
  raise exception 'Cross-user account reference accepted';
 exception when foreign_key_violation then null;end;
 begin
  insert into public.monthly_budgets(user_id,month,currency,limit_minor) values('81000000-0000-4000-8000-000000000002','2026-12-01','UZS',1000);
  raise exception 'Cross-user budget write accepted';
 exception when insufficient_privilege then null;end;
 if has_function_privilege('authenticated','public.finance_backup_snapshot()','execute') or has_function_privilege('anon','public.finance_backup_snapshot()','execute') then raise exception 'Global backup RPC exposed';end if;
end$$;
reset role;
do $$declare payload jsonb;entry jsonb;key text;row jsonb;begin
 payload:=public.finance_backup_snapshot();
 if (payload->>'version')::integer<>2 or payload ? 'owner_id' then raise exception 'Legacy global snapshot contract remains';end if;
 select x into entry from jsonb_array_elements(payload->'users') x where coalesce(x->>'owner_id',x->>'user_id')='81000000-0000-4000-8000-000000000001';
 if entry is null then raise exception 'Per-user snapshot missing';end if;
 foreach key in array array['accounts','operations','monthly_budgets','account_deletion_backups'] loop
  if coalesce(jsonb_array_length(entry->key),-1)<>1 then raise exception 'Unexpected fixture snapshot count for %',key;end if;
  for row in select x from jsonb_array_elements(entry->key) x loop
   if row->>'user_id'<>'81000000-0000-4000-8000-000000000001' then raise exception 'Backup snapshot mixed users';end if;
  end loop;
 end loop;
end$$;
select 'PASS: public users, RLS CRUD isolation, cross-owner references, private Storage and per-user backup snapshots' as result;
rollback;
