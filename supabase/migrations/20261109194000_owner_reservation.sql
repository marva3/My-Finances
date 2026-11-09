-- GoTrue can apply app_metadata after inserting auth.users. Reserve a random UUID
-- through a service-only RPC instead of using metadata as the signup gate.
create table private.pending_owner(singleton boolean primary key default true check(singleton),user_id uuid not null);
alter table private.pending_owner enable row level security;
grant select,insert,update,delete on private.pending_owner to service_role;
create function public.reserve_finance_owner(owner_id uuid) returns void language sql security invoker set search_path='' as $$
insert into private.pending_owner(singleton,user_id) values(true,owner_id) on conflict(singleton) do update set user_id=excluded.user_id
$$;
revoke all on function public.reserve_finance_owner(uuid) from public,anon,authenticated;
grant execute on function public.reserve_finance_owner(uuid) to service_role;
create or replace function private.claim_owner() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from private.pending_owner where singleton and user_id=new.id) then raise exception 'Registration is closed'; end if;
 insert into private.owner(user_id) values(new.id);
 delete from private.pending_owner where singleton;
 return new;
end $$;
revoke all on function private.claim_owner() from public,anon,authenticated;
