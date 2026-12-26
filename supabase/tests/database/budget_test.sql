-- Constraints and create_next_month, with the worked example from CLAUDE.md.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select no_plan();

-- Start empty, whatever the local database holds. Rolled back at the end.
truncate members, months, savings_accounts, cards, entry_series, card_series, entries, card_transactions, card_payments;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@example.com');
insert into members (id, user_id, display_name) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'A'),
  ('10000000-0000-0000-0000-00000000000b', null, 'B');

set local role authenticated;
set local request.jwt.claims = '{"role": "authenticated", "sub": "00000000-0000-0000-0000-00000000000a"}';

select throws_ok($$select create_next_month('2027-01-01')$$, 'P0001', 'no source month', 'the first month cannot be created from nothing');

insert into months (id, month) values ('20000000-0000-0000-0000-000000000001', '2027-01-01');
insert into savings_accounts (id, name, owner_id, initial_balance) values
  ('30000000-0000-0000-0000-00000000000a', 'สะสม A', '10000000-0000-0000-0000-00000000000a', 100000),
  ('30000000-0000-0000-0000-00000000000b', 'สะสม B', '10000000-0000-0000-0000-00000000000b', 20000);
insert into cards (id, name, owner_id) values
  ('40000000-0000-0000-0000-00000000000a', 'บัตร A', '10000000-0000-0000-0000-00000000000a'),
  ('40000000-0000-0000-0000-00000000000b', 'บัตร B', '10000000-0000-0000-0000-00000000000b');

insert into entry_series (id, start_month, end_month, member_id, type, description, target, amount, to_account_id,
  repeat, installment_no, installment_total) values
  ('50000000-0000-0000-0000-000000000001', '2027-01-01', null, '10000000-0000-0000-0000-00000000000a',
   'income', 'เงินเดือน', 50000, 50000, null, 'monthly', null, null),
  ('50000000-0000-0000-0000-000000000002', '2027-01-01', null, '10000000-0000-0000-0000-00000000000a',
   'expense', 'เงินเก็บ', null, 5000, '30000000-0000-0000-0000-00000000000b', 'monthly', null, null),
  ('50000000-0000-0000-0000-000000000003', '2027-01-01', null, '10000000-0000-0000-0000-00000000000b',
   'expense', 'ผ่อนเงินกู้', null, 700, null, 'installment', 11, 12),
  ('50000000-0000-0000-0000-000000000004', '2027-01-01', '2027-01-01', '10000000-0000-0000-0000-00000000000b',
   'expense', 'ยกเลิกแล้ว', null, 1, null, 'monthly', null, null),
  ('50000000-0000-0000-0000-000000000005', '2027-03-01', null, '10000000-0000-0000-0000-00000000000b',
   'expense', 'เริ่มมีนาคม', null, 2, null, 'monthly', null, null);
insert into card_series (id, start_month, card_id, description, amount, repeat, installment_no, installment_total) values
  ('60000000-0000-0000-0000-000000000001', '2027-01-01', '40000000-0000-0000-0000-00000000000a', 'สตรีมมิง', 400, 'monthly', null, null),
  ('60000000-0000-0000-0000-000000000002', '2027-01-01', '40000000-0000-0000-0000-00000000000a', 'โทรศัพท์', 3000, 'installment', 2, 10),
  ('60000000-0000-0000-0000-000000000003', '2027-01-01', '40000000-0000-0000-0000-00000000000b', 'ประกันอุบัติเหตุ', 500, 'monthly', null, null),
  ('60000000-0000-0000-0000-000000000004', '2027-01-01', '40000000-0000-0000-0000-00000000000b', 'เสื้อผ้า', 900, 'installment', 3, 3);

-- January itself: the salary was changed for this month only and is settled.
insert into entries (month_id, series_id, member_id, type, description, amount, is_settled, repeat) values
  ('20000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-00000000000a', 'income', 'เงินเดือน', 55555, true, 'monthly');
insert into entries (id, month_id, member_id, type, description, amount) values
  ('70000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-00000000000a', 'expense', 'ครั้งเดียว', 1);
insert into card_transactions (month_id, card_id, description, amount) values
  ('20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-00000000000a', 'เบี้ยประกัน', 12000);
insert into card_payments (month_id, card_id, amount, cashback) values
  ('20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-00000000000a', 1000, 400);

/* create_next_month */

create function pg_temp.entries_of(date) returns table (description text, amount numeric, no int, total int, settled boolean)
language sql as $$
  select e.description, e.amount, e.installment_no, e.installment_total, e.is_settled
  from public.entries e join public.months m on m.id = e.month_id where m.month = $1 order by e.description collate "C"
$$;
create function pg_temp.card_items_of(date) returns table (description text, amount numeric, no int, total int)
language sql as $$
  select t.description, t.amount, t.installment_no, t.installment_total
  from public.card_transactions t join public.months m on m.id = t.month_id where m.month = $1 order by t.description collate "C"
$$;

select throws_ok($$select create_next_month('2027-03-01')$$, 'P0001', null, 'a month cannot be skipped');
select isnt(create_next_month('2027-02-01'), null, 'a member creates February');
select is(create_next_month('2027-02-01'), (select id from months where month = '2027-02-01'),
  'asking for February again gives the same one');
select is((select count(*)::int from months), 2, 'and creates nothing');
select bag_eq($$select * from pg_temp.entries_of('2027-02-01')$$,
  $$values ('เงินเดือน', 50000.00, null::int, null::int, false),
           ('เงินเก็บ', 5000.00, null, null, false),
           ('ผ่อนเงินกู้', 700.00, 12, 12, false)$$,
  'February entries come from the series, unsettled; one-time, cancelled and future items are left out');
select results_eq(
  $$select e.target, e.to_account_id from entries e join months m on m.id = e.month_id
    where m.month = '2027-02-01' and e.description = 'เงินเก็บ'$$,
  $$values (null::numeric, '30000000-0000-0000-0000-00000000000b'::uuid)$$,
  'the savings account is copied');
select bag_eq($$select * from pg_temp.card_items_of('2027-02-01')$$,
  $$values ('สตรีมมิง', 400.00, null::int, null::int), ('โทรศัพท์', 3000.00, 3, 10), ('ประกันอุบัติเหตุ', 500.00, null, null)$$,
  'February has the three card items of the worked example');
select is((select count(*)::int from card_payments), 1, 'payments and cash back are not copied');

-- Retire card A, then create the rest of the year and one month beyond.
update cards set is_active = false where name = 'บัตร A';
select isnt(create_next_month('2027-03-01'), null, 'a member creates March');
select bag_eq($$select * from pg_temp.card_items_of('2027-03-01')$$,
  $$values ('โทรศัพท์', 3000.00, 4, 10), ('ประกันอุบัติเหตุ', 500.00, null::int, null::int)$$,
  'a retired card keeps its installments only');
select bag_eq($$select description from pg_temp.entries_of('2027-03-01')$$,
  $$values ('เงินเดือน'), ('เงินเก็บ'), ('เริ่มมีนาคม')$$,
  'a finished installment stops and a later series starts');

select create_next_month(('2027-03-01'::date + make_interval(months => n))::date) from generate_series(1, 10) n;
select is((select max(month) from months), '2028-01-01'::date, 'months continue into the next year');
select results_eq($$select no from pg_temp.card_items_of('2027-09-01') where description = 'โทรศัพท์'$$, array[10],
  'the last installment is in September');
select is_empty($$select 1 from pg_temp.card_items_of('2027-10-01') where description = 'โทรศัพท์'$$,
  'and there is none after it');
select isnt_empty($$select 1 from pg_temp.entries_of('2028-01-01') where description = 'เงินเดือน'$$,
  'monthly items continue into the next year');

/* Constraints */

create function pg_temp.entry_with(extra_columns text, extra_values text) returns text language sql as $$
  select format('insert into entries (month_id, member_id, type, description, %s) values (%L, %L, %L, %L, %s)', $1,
    '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', 'expense', 'x', $2)
$$;

select throws_ok($$insert into months (month) values ('2029-01-15')$$, '23514', null, 'a month starts on day 1');
select throws_ok($$insert into months (month) values ('2027-01-01')$$, '23505', null, 'a month exists once');
select throws_ok(pg_temp.entry_with('amount', '-1'), '23514', null, 'an amount is not negative');
select throws_ok(pg_temp.entry_with('from_account_id, to_account_id',
  $$'30000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-00000000000b'$$), '23514', null,
  'an entry uses one savings account at most');
select throws_ok(pg_temp.entry_with('repeat', $$'monthly'$$), '23514', null, 'a repeating entry needs a series');
select throws_ok(pg_temp.entry_with('series_id', $$'50000000-0000-0000-0000-000000000002'$$), '23514', null,
  'a one-time entry has no series');
select throws_ok(pg_temp.entry_with('series_id, repeat', $$'50000000-0000-0000-0000-000000000001', 'monthly'$$), '23505', null,
  'a series has one copy a month');
select throws_ok(pg_temp.entry_with('series_id, repeat, installment_no, installment_total',
  $$'50000000-0000-0000-0000-000000000003', 'installment', 13, 12$$), '23514', null, 'an installment is within its total');
select throws_ok(pg_temp.entry_with('series_id, repeat', $$'50000000-0000-0000-0000-000000000003', 'installment'$$), '23514', null,
  'an installment has its numbers');
select throws_ok($$insert into card_payments (month_id, card_id, cashback) values
  ('20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-00000000000b', -1)$$, '23514', null,
  'cash back is not negative');
select lives_ok($$insert into cards (name, owner_id) values ('บัตร A', '10000000-0000-0000-0000-00000000000b')$$,
  'two members may have cards of the same name');
select throws_ok($$insert into cards (name, owner_id) values ('บัตร A', '10000000-0000-0000-0000-00000000000a')$$, '23505', null,
  'one member may not');
select throws_ok($$delete from cards where name = 'บัตร A'$$, '23503', null, 'a card in use cannot be deleted');
select throws_ok($$delete from savings_accounts where name = 'สะสม B'$$, '23503', null, 'a savings account in use cannot be deleted');

update entries set updated_at = '2000-01-01', amount = 2 where id = '70000000-0000-0000-0000-000000000001';
select is((select updated_at from entries where id = '70000000-0000-0000-0000-000000000001'), now(),
  'updated_at is set by the database');

select * from finish();
rollback;
