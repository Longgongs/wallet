-- Saves one change made on the screen. It may touch several months, so it runs as
-- one transaction: all of it is saved, or none. The rules for what to change are in
-- src/domain; this only writes rows. Runs as the caller, so RLS still applies.
--
-- For each table: {"insert": [rows], "update": [{"id", changed columns}], "delete": [ids]}
-- card_payments is a list of {"month_id", "card_id", changed columns}.
-- Sending the same insert or delete twice is harmless, so a lost reply can be retried.
create function save_changes(changes jsonb) returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  updated int;
  changed int := 0;
  expected int;
begin
  insert into public.savings_accounts (id, name, owner_id, initial_balance, is_active, sort_order)
  select r.id, r.name, r.owner_id, r.initial_balance, r.is_active,
    (select coalesce(max(sort_order), 0) + 1 from public.savings_accounts)
  from jsonb_populate_recordset(null::public.savings_accounts, changes #> '{savings_accounts,insert}') r
  on conflict (id) do nothing;

  insert into public.cards (id, name, owner_id, due_day, initial_balance, is_active, sort_order)
  select r.id, r.name, r.owner_id, r.due_day, r.initial_balance, r.is_active,
    (select coalesce(max(sort_order), 0) + 1 from public.cards)
  from jsonb_populate_recordset(null::public.cards, changes #> '{cards,insert}') r
  on conflict (id) do nothing;

  insert into public.entry_series (id, start_month, end_month, member_id, type, description, target, amount,
    from_account_id, to_account_id, repeat, installment_no, installment_total, sort_order)
  select r.id, r.start_month, r.end_month, r.member_id, r.type, r.description, r.target, r.amount,
    r.from_account_id, r.to_account_id, r.repeat, r.installment_no, r.installment_total,
    (select coalesce(max(sort_order), 0) + 1 from public.entries)
  from jsonb_populate_recordset(null::public.entry_series, changes #> '{entry_series,insert}') r
  on conflict (id) do nothing;

  insert into public.card_series (id, start_month, end_month, card_id, description, amount,
    repeat, installment_no, installment_total, sort_order)
  select r.id, r.start_month, r.end_month, r.card_id, r.description, r.amount,
    r.repeat, r.installment_no, r.installment_total,
    (select coalesce(max(sort_order), 0) + 1 from public.card_transactions)
  from jsonb_populate_recordset(null::public.card_series, changes #> '{card_series,insert}') r
  on conflict (id) do nothing;

  delete from public.entries
  where id in (select value::uuid from jsonb_array_elements_text(changes #> '{entries,delete}'));
  delete from public.card_transactions
  where id in (select value::uuid from jsonb_array_elements_text(changes #> '{card_transactions,delete}'));

  -- jsonb_populate_record keeps the current value of every column that is not given.
  update public.savings_accounts t
  set (name, owner_id, initial_balance, is_active) = (
    select r.name, r.owner_id, r.initial_balance, r.is_active
    from jsonb_populate_record(t, value) r)
  from jsonb_array_elements(changes #> '{savings_accounts,update}')
  where t.id = (value ->> 'id')::uuid;
  get diagnostics updated = row_count;
  changed := changed + updated;

  update public.cards t
  set (name, owner_id, due_day, initial_balance, is_active) = (
    select r.name, r.owner_id, r.due_day, r.initial_balance, r.is_active
    from jsonb_populate_record(t, value) r)
  from jsonb_array_elements(changes #> '{cards,update}')
  where t.id = (value ->> 'id')::uuid;
  get diagnostics updated = row_count;
  changed := changed + updated;

  update public.entry_series t
  set (start_month, end_month, member_id, type, description, target, amount, from_account_id,
      to_account_id, repeat, installment_no, installment_total) = (
    select r.start_month, r.end_month, r.member_id, r.type, r.description, r.target, r.amount,
      r.from_account_id, r.to_account_id, r.repeat, r.installment_no, r.installment_total
    from jsonb_populate_record(t, value) r)
  from jsonb_array_elements(changes #> '{entry_series,update}')
  where t.id = (value ->> 'id')::uuid;
  get diagnostics updated = row_count;
  changed := changed + updated;

  update public.card_series t
  set (start_month, end_month, card_id, description, amount, repeat, installment_no, installment_total) = (
    select r.start_month, r.end_month, r.card_id, r.description, r.amount, r.repeat, r.installment_no,
      r.installment_total
    from jsonb_populate_record(t, value) r)
  from jsonb_array_elements(changes #> '{card_series,update}')
  where t.id = (value ->> 'id')::uuid;
  get diagnostics updated = row_count;
  changed := changed + updated;

  update public.entries t
  set (month_id, series_id, member_id, type, description, target, amount, is_settled, from_account_id,
      to_account_id, repeat, installment_no, installment_total) = (
    select r.month_id, r.series_id, r.member_id, r.type, r.description, r.target, r.amount, r.is_settled,
      r.from_account_id, r.to_account_id, r.repeat, r.installment_no, r.installment_total
    from jsonb_populate_record(t, value) r)
  from jsonb_array_elements(changes #> '{entries,update}')
  where t.id = (value ->> 'id')::uuid;
  get diagnostics updated = row_count;
  changed := changed + updated;

  update public.card_transactions t
  set (month_id, series_id, card_id, description, amount, repeat, installment_no, installment_total) = (
    select r.month_id, r.series_id, r.card_id, r.description, r.amount, r.repeat, r.installment_no,
      r.installment_total
    from jsonb_populate_record(t, value) r)
  from jsonb_array_elements(changes #> '{card_transactions,update}')
  where t.id = (value ->> 'id')::uuid;
  get diagnostics updated = row_count;
  changed := changed + updated;

  select coalesce(sum(jsonb_array_length(value -> 'update')), 0) into expected
  from jsonb_each(changes) where jsonb_typeof(value) = 'object';
  if changed <> expected then
    raise exception 'a changed row no longer exists' using errcode = 'P0002';
  end if;

  insert into public.entries (id, month_id, series_id, member_id, type, description, target, amount, is_settled,
    from_account_id, to_account_id, repeat, installment_no, installment_total, sort_order)
  select r.id, r.month_id, r.series_id, r.member_id, r.type, r.description, r.target, r.amount, r.is_settled,
    r.from_account_id, r.to_account_id, r.repeat, r.installment_no, r.installment_total,
    (select coalesce(max(sort_order), 0) + 1 from public.entries)
  from jsonb_populate_recordset(null::public.entries, changes #> '{entries,insert}') r
  on conflict (id) do nothing;

  insert into public.card_transactions (id, month_id, series_id, card_id, description, amount,
    repeat, installment_no, installment_total, sort_order)
  select r.id, r.month_id, r.series_id, r.card_id, r.description, r.amount,
    r.repeat, r.installment_no, r.installment_total,
    (select coalesce(max(sort_order), 0) + 1 from public.card_transactions)
  from jsonb_populate_recordset(null::public.card_transactions, changes #> '{card_transactions,insert}') r
  on conflict (id) do nothing;

  insert into public.card_payments as p (month_id, card_id, amount, cashback)
  select (value ->> 'month_id')::uuid, (value ->> 'card_id')::uuid,
    coalesce((value ->> 'amount')::numeric, 0), coalesce((value ->> 'cashback')::numeric, 0)
  from jsonb_array_elements(changes -> 'card_payments')
  on conflict (month_id, card_id) do nothing;
  update public.card_payments p
  set amount = coalesce((value ->> 'amount')::numeric, p.amount),
    cashback = coalesce((value ->> 'cashback')::numeric, p.cashback)
  from jsonb_array_elements(changes -> 'card_payments')
  where p.month_id = (value ->> 'month_id')::uuid and p.card_id = (value ->> 'card_id')::uuid;
end;
$$;
revoke execute on function save_changes(jsonb) from public, anon;
grant execute on function save_changes(jsonb) to authenticated;
