-- BIS April 2025 top 30 individual currencies plus UZS.
alter table public.accounts
  drop constraint accounts_currency_check,
  add constraint accounts_currency_check check (currency in (
    'UZS','USD','EUR','JPY','GBP','CNY','CHF','AUD','CAD','HKD','SGD','INR','KRW','SEK','NZD','MXN',
    'NOK','TWD','BRL','ZAR','PLN','DKK','IDR','TRY','THB','ILS','HUF','CZK','CLP','PHP','COP'
  ));
alter table public.monthly_budgets
  drop constraint monthly_budgets_currency_check,
  add constraint monthly_budgets_currency_check check (currency in (
    'UZS','USD','EUR','JPY','GBP','CNY','CHF','AUD','CAD','HKD','SGD','INR','KRW','SEK','NZD','MXN',
    'NOK','TWD','BRL','ZAR','PLN','DKK','IDR','TRY','THB','ILS','HUF','CZK','CLP','PHP','COP'
  ));
alter table public.shared_transactions
  drop constraint shared_transactions_currency_check,
  add constraint shared_transactions_currency_check check (currency in (
    'UZS','USD','EUR','JPY','GBP','CNY','CHF','AUD','CAD','HKD','SGD','INR','KRW','SEK','NZD','MXN',
    'NOK','TWD','BRL','ZAR','PLN','DKK','IDR','TRY','THB','ILS','HUF','CZK','CLP','PHP','COP'
  ));

create or replace function private.finance_staff_overview() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  today date := (now() at time zone 'Asia/Tashkent')::date;
  first_day date := today - 29;
  first_instant timestamptz := first_day::timestamp at time zone 'Asia/Tashkent';
begin
  if not private.can_read_finance_backups() then
    raise exception 'Staff access required' using errcode='42501';
  end if;
  return (
    with days as (
      select first_day + offset_day as day from generate_series(0,29) as offsets(offset_day)
    ), registrations as (
      select (created_at at time zone 'Asia/Tashkent')::date as day, count(*) as total
      from auth.users where created_at >= first_instant group by 1
    ), activity as (
      select (created_at at time zone 'Asia/Tashkent')::date as day, kind, count(*) as total
      from public.operations where created_at >= first_instant group by 1,2
    ), operations_daily as (
      select day, sum(total) as total from activity group by day
    ), operations_kind as (
      select kind, sum(total) as total from activity group by kind
    ), account_counts as (
      select currency, count(*) as accounts from public.accounts group by currency
    )
    select jsonb_build_object(
      'users', (select count(*) from auth.users),
      'accounts', (select coalesce(sum(accounts),0) from account_counts),
      'operations', (select count(*) from public.operations),
      'recentOperations', (select count(*) from public.operations where created_at >= now() - interval '7 days'),
      'moderators', (select count(*) from auth.users where raw_app_meta_data->>'finance_role'='moderator'),
      'daily', (
        select jsonb_agg(jsonb_build_object('day',d.day,'registrations',coalesce(r.total,0),
          'operations',coalesce(o.total,0)) order by d.day)
        from days d left join registrations r using(day) left join operations_daily o using(day)
      ),
      'kinds', (select coalesce(jsonb_object_agg(kind,total),'{}'::jsonb) from operations_kind),
      'currencies', (select coalesce(jsonb_agg(to_jsonb(c) order by accounts desc,currency),'[]'::jsonb) from account_counts c)
    )
  );
end
$$;
