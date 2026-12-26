-- save_changes: everything in one call is saved, or nothing is.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select no_plan();

-- Start empty, whatever the local database holds. Rolled back at the end.
truncate members, months, savings_accounts, cards, entry_series, card_series, entries, card_transactions, card_payments;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'member@example.com'),
  ('00000000-0000-0000-0000-00000000000c', 'stranger@example.com');
insert into members (id, user_id, display_name) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'A');
insert into months (id, month) values
  ('20000000-0000-0000-0000-000000000001', '2027-01-01'), ('20000000-0000-0000-0000-000000000002', '2027-02-01');

set local role authenticated;
set local request.jwt.claims = '{"role": "authenticated", "sub": "00000000-0000-0000-0000-00000000000a"}';

/* Inserting */

prepare add_all as select save_changes('{
  "savings_accounts": {"insert": [{"id": "30000000-0000-0000-0000-000000000001", "name": "savings",
    "owner_id": "10000000-0000-0000-0000-00000000000a", "initial_balance": "10.50", "is_active": true}]},
  "cards": {"insert": [{"id": "40000000-0000-0000-0000-000000000001", "name": "card", "due_day": 5,
    "owner_id": "10000000-0000-0000-0000-00000000000a", "initial_balance": "0.00", "is_active": true}]},
  "entry_series": {"insert": [{"id": "50000000-0000-0000-0000-000000000001", "start_month": "2027-01-01", "type": "expense",
    "member_id": "10000000-0000-0000-0000-00000000000a", "description": "rent", "amount": "15000.25", "repeat": "monthly"}]},
  "card_series": {"insert": [{"id": "60000000-0000-0000-0000-000000000001", "start_month": "2027-01-01",
    "card_id": "40000000-0000-0000-0000-000000000001", "description": "phone", "amount": "3000.00",
    "repeat": "installment", "installment_no": 2, "installment_total": 10}]},
  "entries": {"insert": [
    {"id": "70000000-0000-0000-0000-000000000001", "month_id": "20000000-0000-0000-0000-000000000001", "type": "expense",
     "series_id": "50000000-0000-0000-0000-000000000001", "member_id": "10000000-0000-0000-0000-00000000000a",
     "description": "rent", "target": "15000.00", "amount": "15000.25", "is_settled": true, "repeat": "monthly"},
    {"id": "70000000-0000-0000-0000-000000000002", "month_id": "20000000-0000-0000-0000-000000000002", "type": "expense",
     "series_id": "50000000-0000-0000-0000-000000000001", "member_id": "10000000-0000-0000-0000-00000000000a",
     "description": "rent", "target": null, "amount": "15000.25", "is_settled": false, "repeat": "monthly"}]},
  "card_transactions": {"insert": [{"id": "80000000-0000-0000-0000-000000000001",
    "month_id": "20000000-0000-0000-0000-000000000001", "series_id": "60000000-0000-0000-0000-000000000001",
    "card_id": "40000000-0000-0000-0000-000000000001", "description": "phone", "amount": "3000.00",
    "repeat": "installment", "installment_no": 2, "installment_total": 10}]},
  "card_payments": [{"month_id": "20000000-0000-0000-0000-000000000001",
    "card_id": "40000000-0000-0000-0000-000000000001", "amount": "100.00"}]
}');
select lives_ok('add_all', 'saves new rows in every table at once');
select results_eq(
  $$select amount, target, is_settled, sort_order from entries order by month_id$$,
  $$values (15000.25, 15000.00, true, 1), (15000.25, null, false, 1)$$,
  'keeps satang, and gives the copies one place in the list');
select results_eq('select amount, cashback from card_payments', 'values (100.00, 0.00)', 'a payment without cash back');
select results_eq('select initial_balance, is_active from savings_accounts', 'values (10.50, true)', 'the account');
select results_eq('select due_day from cards', array[5], 'the card');

select lives_ok('add_all', 'sending it again after a lost reply is harmless');
select is((select count(*)::int from entries), 2, 'and adds nothing');

/* Updating: only the columns that are given */

select save_changes('{
  "entries": {"update": [{"id": "70000000-0000-0000-0000-000000000001", "is_settled": false}]},
  "entry_series": {"update": [{"id": "50000000-0000-0000-0000-000000000001", "end_month": "2027-01-01"}]},
  "card_series": {"update": [{"id": "60000000-0000-0000-0000-000000000001", "amount": "1.00"}]},
  "card_transactions": {"update": [{"id": "80000000-0000-0000-0000-000000000001",
    "repeat": "once", "series_id": null, "installment_no": null, "installment_total": null}]},
  "cards": {"update": [{"id": "40000000-0000-0000-0000-000000000001", "is_active": false, "due_day": null}]},
  "savings_accounts": {"update": [{"id": "30000000-0000-0000-0000-000000000001", "name": "renamed"}]},
  "card_payments": [{"month_id": "20000000-0000-0000-0000-000000000001",
    "card_id": "40000000-0000-0000-0000-000000000001", "cashback": "7.00"}]
}');
select results_eq(
  $$select description, amount, target, is_settled from entries where id = '70000000-0000-0000-0000-000000000001'$$,
  $$values ('rent', 15000.25, 15000.00, false)$$, 'the other columns of an entry stay');
select results_eq('select end_month, amount from entry_series', $$values ('2027-01-01'::date, 15000.25)$$, 'ends a series');
select results_eq('select amount, installment_no from card_series', 'values (1.00, 2)', 'changes a card series');
select results_eq('select repeat::text, series_id, installment_no, amount from card_transactions',
  $$values ('once', null::uuid, null::int, 3000.00)$$, 'clears columns set to null');
select results_eq('select name, is_active, due_day from cards', $$values ('card', false, null::int)$$, 'retires a card');
select results_eq('select name, initial_balance from savings_accounts', $$values ('renamed', 10.50)$$, 'renames an account');
select results_eq('select amount, cashback from card_payments', 'values (100.00, 7.00)', 'cash back leaves the payment alone');

/* All or nothing */

select throws_ok($$select save_changes('{
    "entries": {"delete": ["70000000-0000-0000-0000-000000000001"],
      "update": [{"id": "70000000-0000-0000-0000-000000000002", "amount": "-1"}]}}')$$,
  '23514', null, 'refuses a negative amount');
select is((select count(*)::int from entries), 2, 'and does not delete the other entry either');
select throws_ok($$select save_changes('{
    "entries": {"delete": ["70000000-0000-0000-0000-000000000001"],
      "update": [{"id": "70000000-0000-0000-0000-0000000000ff", "amount": "1"}]}}')$$,
  'P0002', null, 'refuses to change a row that is gone');
select is((select count(*)::int from entries), 2, 'and keeps everything');

/* Deleting */

select save_changes('{"entries": {"delete": ["70000000-0000-0000-0000-000000000002"]},
  "card_transactions": {"delete": ["80000000-0000-0000-0000-000000000001"]}}');
select results_eq('select id from entries', array['70000000-0000-0000-0000-000000000001'::uuid], 'deletes the given entry only');
select is_empty('select 1 from card_transactions', 'deletes a card item');

/* Access */

set local request.jwt.claims = '{"role": "authenticated", "sub": "00000000-0000-0000-0000-00000000000c"}';
select throws_ok($$select save_changes('{"cards": {"insert": [{"id": "40000000-0000-0000-0000-0000000000cc", "name": "x",
    "owner_id": "10000000-0000-0000-0000-00000000000a", "initial_balance": "0", "is_active": true}]}}')$$,
  '42501', null, 'a stranger cannot add');
select throws_ok($$select save_changes('{"entries": {"update": [{"id": "70000000-0000-0000-0000-000000000001", "amount": "1"}]}}')$$,
  'P0002', null, 'a stranger cannot change');
select save_changes('{"entries": {"delete": ["70000000-0000-0000-0000-000000000001"]}}');
reset role;
select is((select count(*)::int from entries), 1, 'a stranger cannot delete');
select is(
  (select string_agg(p.proname, ', ') from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.prorettype <> 'trigger'::regtype and has_function_privilege('anon', p.oid, 'execute')),
  'ping', 'ping is the only function anon may call');

select * from finish();
rollback;
