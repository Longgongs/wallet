create type entry_type as enum ('income', 'expense');
create type repeat_kind as enum ('once', 'monthly', 'installment');

create table members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id) on delete set null,
  display_name text not null,
  sort_order int not null default 0
);

create table months (
  id uuid primary key default gen_random_uuid(),
  month date not null unique check (extract(day from month) = 1)
);

create table savings_accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  owner_id uuid not null references members (id),
  initial_balance numeric(12, 2) not null default 0,
  is_active boolean not null default true,
  sort_order int not null default 0
);

create table cards (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_id uuid not null references members (id),
  due_day int check (due_day between 1 and 31),
  initial_balance numeric(12, 2) not null default 0,
  is_active boolean not null default true,
  sort_order int not null default 0,
  unique (name, owner_id)
);

-- What the coming copies of a repeating item look like. Installment numbers are
-- those of start_month. end_month is null until the item is cancelled.
create table entry_series (
  id uuid primary key default gen_random_uuid(),
  start_month date not null check (extract(day from start_month) = 1),
  end_month date check (extract(day from end_month) = 1),
  member_id uuid not null references members (id),
  type entry_type not null,
  description text not null,
  target numeric(12, 2) check (target >= 0),
  amount numeric(12, 2) not null default 0 check (amount >= 0),
  from_account_id uuid references savings_accounts (id),
  to_account_id uuid references savings_accounts (id),
  repeat repeat_kind not null check (repeat <> 'once'),
  installment_no int,
  installment_total int,
  sort_order int not null default 0,
  constraint entry_series_one_account check (from_account_id is null or to_account_id is null),
  constraint entry_series_installment check (
    case when repeat = 'installment'
      then installment_no is not null and installment_total is not null
           and installment_no between 1 and installment_total
      else installment_no is null and installment_total is null
    end
  )
);

create table card_series (
  id uuid primary key default gen_random_uuid(),
  start_month date not null check (extract(day from start_month) = 1),
  end_month date check (extract(day from end_month) = 1),
  card_id uuid not null references cards (id),
  description text not null,
  amount numeric(12, 2) not null check (amount >= 0),
  repeat repeat_kind not null check (repeat <> 'once'),
  installment_no int,
  installment_total int,
  sort_order int not null default 0,
  constraint card_series_installment check (
    case when repeat = 'installment'
      then installment_no is not null and installment_total is not null
           and installment_no between 1 and installment_total
      else installment_no is null and installment_total is null
    end
  )
);

create table entries (
  id uuid primary key default gen_random_uuid(),
  month_id uuid not null references months (id) on delete cascade,
  series_id uuid references entry_series (id),
  member_id uuid not null references members (id),
  type entry_type not null,
  description text not null,
  target numeric(12, 2) check (target >= 0),
  amount numeric(12, 2) not null default 0 check (amount >= 0),
  is_settled boolean not null default false,
  from_account_id uuid references savings_accounts (id),
  to_account_id uuid references savings_accounts (id),
  repeat repeat_kind not null default 'once',
  installment_no int,
  installment_total int,
  sort_order int not null default 0,
  updated_at timestamptz not null default now(),
  constraint entries_series check ((repeat = 'once') = (series_id is null)),
  constraint entries_one_per_month unique (series_id, month_id),
  constraint entries_one_account check (from_account_id is null or to_account_id is null),
  constraint entries_installment check (
    case when repeat = 'installment'
      then installment_no is not null and installment_total is not null
           and installment_no between 1 and installment_total
      else installment_no is null and installment_total is null
    end
  )
);

create table card_transactions (
  id uuid primary key default gen_random_uuid(),
  month_id uuid not null references months (id) on delete cascade,
  series_id uuid references card_series (id),
  card_id uuid not null references cards (id),
  description text not null,
  amount numeric(12, 2) not null check (amount >= 0),
  repeat repeat_kind not null default 'once',
  installment_no int,
  installment_total int,
  sort_order int not null default 0,
  updated_at timestamptz not null default now(),
  constraint card_transactions_series check ((repeat = 'once') = (series_id is null)),
  constraint card_transactions_one_per_month unique (series_id, month_id),
  constraint card_transactions_installment check (
    case when repeat = 'installment'
      then installment_no is not null and installment_total is not null
           and installment_no between 1 and installment_total
      else installment_no is null and installment_total is null
    end
  )
);

create table card_payments (
  month_id uuid not null references months (id) on delete cascade,
  card_id uuid not null references cards (id),
  amount numeric(12, 2) not null default 0 check (amount >= 0),
  cashback numeric(12, 2) not null default 0 check (cashback >= 0),
  primary key (month_id, card_id)
);

create index on entries (month_id);
create index on card_transactions (month_id);

create function set_updated_at() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger entries_set_updated_at before update on entries
  for each row execute function set_updated_at();
create trigger card_transactions_set_updated_at before update on card_transactions
  for each row execute function set_updated_at();

-- Access: only signed-in users listed in members may read or write.
create function is_member() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.members where user_id = (select auth.uid()));
$$;
revoke execute on function is_member() from public, anon;
grant execute on function is_member() to authenticated;

alter table members enable row level security;
alter table months enable row level security;
alter table savings_accounts enable row level security;
alter table cards enable row level security;
alter table entry_series enable row level security;
alter table card_series enable row level security;
alter table entries enable row level security;
alter table card_transactions enable row level security;
alter table card_payments enable row level security;

revoke all on members, months, savings_accounts, cards, entry_series, card_series,
  entries, card_transactions, card_payments from anon, authenticated;
grant select on members to authenticated;
grant select, insert, update, delete on months, savings_accounts, cards,
  entry_series, card_series, entries, card_transactions, card_payments to authenticated;

-- members is read-only from the web app; manage it in the Supabase dashboard.
create policy members_read on members for select to authenticated
  using ((select is_member()));
create policy months_all on months for all to authenticated
  using ((select is_member())) with check ((select is_member()));
create policy savings_accounts_all on savings_accounts for all to authenticated
  using ((select is_member())) with check ((select is_member()));
create policy cards_all on cards for all to authenticated
  using ((select is_member())) with check ((select is_member()));
create policy entry_series_all on entry_series for all to authenticated
  using ((select is_member())) with check ((select is_member()));
create policy card_series_all on card_series for all to authenticated
  using ((select is_member())) with check ((select is_member()));
create policy entries_all on entries for all to authenticated
  using ((select is_member())) with check ((select is_member()));
create policy card_transactions_all on card_transactions for all to authenticated
  using ((select is_member())) with check ((select is_member()));
create policy card_payments_all on card_payments for all to authenticated
  using ((select is_member())) with check ((select is_member()));

-- Creates the month after the latest one. The caller names the month it expects, so that
-- two people asking at once, or asking again after a lost reply, get one month and not two.
-- Runs as the caller, so RLS still applies.
create function create_next_month(expected date) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  next_month date;
  new_id uuid;
begin
  select (max(month) + interval '1 month')::date into next_month from public.months;
  if next_month is null then
    raise exception 'no source month';
  end if;

  if expected = next_month then
    insert into public.months (month) values (next_month) on conflict (month) do nothing returning id into new_id;
  end if;
  if new_id is null then
    select id into new_id from public.months where month = expected;
    if new_id is null then
      raise exception 'not the next month';
    end if;
    return new_id;
  end if;

  -- n.passed is the number of months since the series started.
  insert into public.entries (month_id, series_id, member_id, type, description, target, amount,
    from_account_id, to_account_id, repeat, installment_no, installment_total, sort_order)
  select new_id, s.id, s.member_id, s.type, s.description, s.target, s.amount,
    s.from_account_id, s.to_account_id, s.repeat, s.installment_no + n.passed, s.installment_total, s.sort_order
  from public.entry_series s
  cross join lateral (select (extract(year from age(next_month, s.start_month)) * 12
    + extract(month from age(next_month, s.start_month)))::int as passed) n
  where s.start_month <= next_month
    and (s.end_month is null or s.end_month >= next_month)
    and (s.repeat = 'monthly' or s.installment_no + n.passed <= s.installment_total);

  insert into public.card_transactions (month_id, series_id, card_id, description, amount,
    repeat, installment_no, installment_total, sort_order)
  select new_id, s.id, s.card_id, s.description, s.amount,
    s.repeat, s.installment_no + n.passed, s.installment_total, s.sort_order
  from public.card_series s
  join public.cards c on c.id = s.card_id
  cross join lateral (select (extract(year from age(next_month, s.start_month)) * 12
    + extract(month from age(next_month, s.start_month)))::int as passed) n
  where s.start_month <= next_month
    and (s.end_month is null or s.end_month >= next_month)
    and ((s.repeat = 'monthly' and c.is_active)
      or (s.repeat = 'installment' and s.installment_no + n.passed <= s.installment_total));

  return new_id;
end;
$$;
revoke execute on function create_next_month(date) from public, anon;
grant execute on function create_next_month(date) to authenticated;

-- Called by the scheduled workflow with the anon key; returns no data.
create function ping() returns int language sql stable set search_path = '' as $$ select 1; $$;
revoke execute on function ping() from public;
grant execute on function ping() to anon, authenticated;
