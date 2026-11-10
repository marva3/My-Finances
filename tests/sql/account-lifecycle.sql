begin;
select set_config('request.jwt.claims',jsonb_build_object('sub',(select user_id from private.owner),'role','authenticated')::text,true);
set local role authenticated;
insert into public.accounts(id,name,currency,opening_minor) values('70000000-0000-4000-8000-000000000001','Lifecycle validation A','UZS',100000),('70000000-0000-4000-8000-000000000002','Lifecycle validation B','USD',1000);
insert into public.operations(account_id,to_account_id,kind,amount_minor,received_minor,category) values('70000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000002','transfer',10000,100,'Перевод');
update public.accounts set archived=true where id='70000000-0000-4000-8000-000000000001';
do $$begin
 begin
 insert into public.operations(account_id,kind,amount_minor,category) values('70000000-0000-4000-8000-000000000001','expense',100,'Еда');
 raise exception 'Archived insert should fail';
 exception when raise_exception then if sqlerrm='Archived insert should fail' then raise;end if;end;
 begin
 perform public.delete_finance_account('70000000-0000-4000-8000-000000000001','wrong');
 raise exception 'Wrong confirmation should fail';
 exception when raise_exception then if sqlerrm='Wrong confirmation should fail' then raise;end if;end;
 if not exists(select 1 from public.accounts where id='70000000-0000-4000-8000-000000000001') then raise exception 'Wrong confirmation deleted data';end if;
end$$;
select public.delete_finance_account('70000000-0000-4000-8000-000000000001','Lifecycle validation A');
do $$begin
 if exists(select 1 from public.accounts where id='70000000-0000-4000-8000-000000000001') then raise exception 'Delete failed';end if;
 if exists(select 1 from public.operations where account_id='70000000-0000-4000-8000-000000000001' or to_account_id='70000000-0000-4000-8000-000000000001') then raise exception 'Transfer not deleted';end if;
 if not exists(select 1 from public.account_deletion_backups where account_name='Lifecycle validation A' and jsonb_array_length(snapshot->'operations')=1) then raise exception 'Snapshot absent';end if;
end$$;
select set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000099","role":"authenticated"}',true);
do $$begin
 if exists(select 1 from public.account_deletion_backups) then raise exception 'Backup isolation failed';end if;
 begin
 perform public.delete_finance_account('70000000-0000-4000-8000-000000000002','Lifecycle validation B');
 raise exception 'Cross-user delete should fail';
 exception when raise_exception then if sqlerrm='Cross-user delete should fail' then raise;end if;end;
end$$;
reset role;
select 'PASS: archive, typed confirmation, atomic backup/delete, transfer deletion and RLS' as result;
rollback;
