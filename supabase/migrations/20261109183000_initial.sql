create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table private.owner (singleton boolean primary key default true check (singleton), user_id uuid unique not null references auth.users(id));
create function private.claim_owner() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if coalesce(new.raw_app_meta_data->>'finances_owner','') <> 'true' then raise exception 'Registration is closed'; end if;
 insert into private.owner(user_id) values(new.id);
 return new;
end $$;
revoke all on function private.claim_owner() from public, anon, authenticated;
create trigger finances_owner after insert on auth.users for each row execute function private.claim_owner();
create table public.accounts (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users(id),
 name text not null check(length(name) between 1 and 80), currency text not null check(currency in ('UZS','USD')),
 opening_minor bigint not null default 0 check(abs(opening_minor)<=900000000000000), last_four text not null default '' check(last_four ~ '^([0-9]{4})?$'),
 created_at timestamptz not null default now(), unique(id,user_id)
);
create index accounts_user_idx on public.accounts(user_id);
create table public.operations (
 id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users(id),
 account_id uuid not null, to_account_id uuid,
 kind text not null check(kind in ('income','expense','transfer')),
 amount_minor bigint not null check(amount_minor>0 and amount_minor<=900000000000000),
 received_minor bigint check(received_minor>0 and received_minor<=900000000000000),
 category text not null check(length(category) between 1 and 80), note text not null default '' check(length(note)<=500),
 occurred_on date not null default current_date, created_at timestamptz not null default now(),
 foreign key(account_id,user_id) references public.accounts(id,user_id) on delete restrict,
 foreign key(to_account_id,user_id) references public.accounts(id,user_id) on delete restrict,
 check((kind='transfer' and to_account_id is not null and to_account_id<>account_id and received_minor is not null) or (kind<>'transfer' and to_account_id is null and received_minor is null))
);
create index operations_user_date_idx on public.operations(user_id,occurred_on desc);
create index operations_account_idx on public.operations(account_id,user_id);
create index operations_to_account_idx on public.operations(to_account_id,user_id);
create function private.check_transfer() returns trigger language plpgsql set search_path='' as $$
begin
 if new.kind='transfer' and (select currency from public.accounts where id=new.account_id)=(select currency from public.accounts where id=new.to_account_id) and new.amount_minor<>new.received_minor then
 raise exception 'Same-currency transfers must have matching amounts'; end if;
 return new;
end $$;
revoke all on function private.check_transfer() from public, anon, authenticated;
create trigger check_transfer before insert or update on public.operations for each row execute function private.check_transfer();
create function private.protect_currency() returns trigger language plpgsql set search_path='' as $$
begin
 if old.currency<>new.currency and exists(select 1 from public.operations where account_id=old.id or to_account_id=old.id) then raise exception 'Cannot change currency of an account with operations'; end if; return new;
end $$;
revoke all on function private.protect_currency() from public, anon, authenticated;
create trigger protect_currency before update on public.accounts for each row execute function private.protect_currency();
alter table public.accounts enable row level security;
alter table public.operations enable row level security;
grant select,insert,update,delete on public.accounts,public.operations to authenticated;
revoke all on public.accounts,public.operations from anon;
create policy owner_accounts_select on public.accounts for select to authenticated using(user_id=(select auth.uid()));
create policy owner_accounts_insert on public.accounts for insert to authenticated with check(user_id=(select auth.uid()));
create policy owner_accounts_update on public.accounts for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy owner_accounts_delete on public.accounts for delete to authenticated using(user_id=(select auth.uid()));
create policy owner_operations_select on public.operations for select to authenticated using(user_id=(select auth.uid()));
create policy owner_operations_insert on public.operations for insert to authenticated with check(user_id=(select auth.uid()));
create policy owner_operations_update on public.operations for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy owner_operations_delete on public.operations for delete to authenticated using(user_id=(select auth.uid()));
