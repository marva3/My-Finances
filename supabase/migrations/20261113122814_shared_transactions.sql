create schema finance_sharing;
revoke all on schema finance_sharing from public, anon, authenticated;
grant usage on schema finance_sharing to authenticated;

create table finance_sharing.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9_]{3,24}$')
);
alter table finance_sharing.profiles enable row level security;

create table public.shared_transactions (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  sender_username text not null,
  recipient_username text not null,
  kind text not null check (kind in ('income','expense')),
  currency text not null check (currency in ('UZS','USD')),
  amount_minor bigint not null check (amount_minor between 1 and 900000000000000),
  category text not null check (length(btrim(category)) between 1 and 80),
  note text not null check (length(note)<=500),
  occurred_on date not null check (occurred_on between date '0001-01-01' and date '9999-12-31'),
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  check (sender_id<>recipient_id)
);
create index shared_transactions_sender_idx on public.shared_transactions(sender_id,created_at desc);
create index shared_transactions_recipient_idx on public.shared_transactions(recipient_id,created_at desc);
alter table public.shared_transactions enable row level security;
revoke all on public.shared_transactions from public, anon, authenticated;
grant select on public.shared_transactions to authenticated;
create policy shared_transactions_participants on public.shared_transactions for select to authenticated
  using ((select auth.uid()) in (sender_id,recipient_id));

create function finance_sharing.username_for_current_user(new_username text)
returns text language plpgsql security definer set search_path='' as $$
declare uid uuid := auth.uid();
declare normalized text := lower(btrim(new_username));
begin
  if uid is null then raise exception 'sharing_sign_in'; end if;
  if new_username is null then
    return (select username from finance_sharing.profiles where user_id=uid);
  end if;
  if normalized !~ '^[a-z0-9_]{3,24}$' then raise exception 'sharing_invalid_username'; end if;
  insert into finance_sharing.profiles(user_id,username) values (uid,normalized)
    on conflict (user_id) do update set username=excluded.username;
  return normalized;
exception when unique_violation then raise exception 'sharing_username_taken';
end;
$$;

create function finance_sharing.send_entry(recipient text, entry_kind text, entry_currency text,
  entry_amount bigint, entry_category text, entry_note text, entry_date date)
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid := auth.uid();
declare sender_name text;
declare target finance_sharing.profiles%rowtype;
declare entry_id uuid;
begin
  if uid is null then raise exception 'sharing_sign_in'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text, 427));
  select username into sender_name from finance_sharing.profiles where user_id=uid;
  if not found then raise exception 'sharing_choose_username'; end if;
  if (select count(*) from public.shared_transactions where sender_id=uid and created_at>now()-interval '1 day') >= 30 then
    raise exception 'sharing_rate_limit';
  end if;
  select * into target from finance_sharing.profiles where username=lower(btrim(recipient));
  if not found then raise exception 'sharing_recipient_missing'; end if;
  if target.user_id=uid then raise exception 'sharing_self'; end if;
  if (select count(*) from public.shared_transactions where sender_id=uid and recipient_id=target.user_id and status='pending') >= 5 then
    raise exception 'sharing_pending_limit';
  end if;
  insert into public.shared_transactions(sender_id,recipient_id,sender_username,recipient_username,
    kind,currency,amount_minor,category,note,occurred_on)
    values(uid,target.user_id,sender_name,target.username,entry_kind,entry_currency,entry_amount,
      btrim(entry_category),coalesce(entry_note,''),entry_date)
    returning id into entry_id;
  return entry_id;
exception when check_violation or not_null_violation then raise exception 'sharing_invalid_entry';
end;
$$;

create function finance_sharing.respond(entry_id uuid, accept_entry boolean, target_account uuid)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid := auth.uid();
declare entry public.shared_transactions%rowtype;
begin
  if uid is null then raise exception 'sharing_sign_in'; end if;
  if accept_entry is null then raise exception 'sharing_invalid_entry'; end if;
  select * into entry from public.shared_transactions
    where id=entry_id and recipient_id=uid and status='pending' for update;
  if not found then raise exception 'sharing_unavailable'; end if;
  if accept_entry then
    perform 1 from public.accounts where id=target_account and user_id=uid
      and not archived and currency=entry.currency for update;
    if not found then raise exception 'sharing_account'; end if;
    insert into public.operations(user_id,account_id,kind,amount_minor,category,note,occurred_on)
      values(uid,target_account,entry.kind,entry.amount_minor,entry.category,entry.note,entry.occurred_on);
  end if;
  update public.shared_transactions set status=case when accept_entry then 'accepted' else 'declined' end where id=entry.id;
end;
$$;

create function public.sharing_username(new_username text default null)
returns text language sql security invoker set search_path='' as $$
  select finance_sharing.username_for_current_user(new_username)
$$;
create function public.share_transaction(recipient text, entry_kind text, entry_currency text,
  entry_amount bigint, entry_category text, entry_note text, entry_date date)
returns uuid language sql security invoker set search_path='' as $$
  select finance_sharing.send_entry(recipient,entry_kind,entry_currency,entry_amount,entry_category,entry_note,entry_date)
$$;
create function public.respond_to_shared_transaction(entry_id uuid, accept_entry boolean, target_account uuid default null)
returns void language sql security invoker set search_path='' as $$
  select finance_sharing.respond(entry_id,accept_entry,target_account)
$$;

revoke all on all functions in schema finance_sharing from public, anon, authenticated;
grant execute on all functions in schema finance_sharing to authenticated;
revoke all on function public.sharing_username(text),
  public.share_transaction(text,text,text,bigint,text,text,date),
  public.respond_to_shared_transaction(uuid,boolean,uuid) from public, anon, authenticated;
grant execute on function public.sharing_username(text),
  public.share_transaction(text,text,text,bigint,text,text,date),
  public.respond_to_shared_transaction(uuid,boolean,uuid) to authenticated;
