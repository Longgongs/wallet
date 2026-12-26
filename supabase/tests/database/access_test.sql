-- Who may read and write: only signed-in users listed in members.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select no_plan();

-- Start empty, whatever the local database holds. Rolled back at the end.
truncate members, months, savings_accounts, cards, entry_series, card_series, entries, card_transactions, card_payments;

-- Fictional people. The stranger can sign in but is not in members.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.com'),
  ('00000000-0000-0000-0000-00000000000c', 'stranger@example.com');

insert into members (id, user_id, display_name) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'A'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'B');
insert into months (id, month) values ('20000000-0000-0000-0000-000000000001', '2027-01-01');
insert into savings_accounts (id, name, owner_id) values
  ('30000000-0000-0000-0000-000000000001', 'savings', '10000000-0000-0000-0000-00000000000a');
insert into cards (id, name, owner_id) values
  ('40000000-0000-0000-0000-000000000001', 'card', '10000000-0000-0000-0000-00000000000a');
insert into entry_series (id, start_month, member_id, type, description, repeat) values
  ('50000000-0000-0000-0000-000000000001', '2027-01-01', '10000000-0000-0000-0000-00000000000a', 'income', 'salary', 'monthly');
insert into card_series (id, start_month, card_id, description, amount, repeat) values
  ('60000000-0000-0000-0000-000000000001', '2027-01-01', '40000000-0000-0000-0000-000000000001', 'streaming', 400, 'monthly');
insert into entries (month_id, member_id, type, description) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', 'expense', 'food');
insert into card_transactions (month_id, card_id, description, amount) values
  ('20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'insurance', 1);
insert into card_payments (month_id, card_id) values
  ('20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001');

-- One valid new row per table, so that a refused insert can only be a matter of access.
create temp table attempts (name text primary key, insert_sql text not null, touch text not null);
insert into attempts values
  ('members', $$insert into members (display_name) values ('new')$$, 'sort_order = 9'),
  ('months', $$insert into months (month) values ('2027-06-01')$$, $$month = '2027-07-01'$$),
  ('savings_accounts', $$insert into savings_accounts (name, owner_id) values ('new', '10000000-0000-0000-0000-00000000000a')$$, 'sort_order = 9'),
  ('cards', $$insert into cards (name, owner_id) values ('new', '10000000-0000-0000-0000-00000000000a')$$, 'sort_order = 9'),
  ('entry_series', $$insert into entry_series (start_month, member_id, type, description, repeat) values ('2027-01-01', '10000000-0000-0000-0000-00000000000a', 'income', 'new', 'monthly')$$, 'sort_order = 9'),
  ('card_series', $$insert into card_series (start_month, card_id, description, amount, repeat) values ('2027-01-01', '40000000-0000-0000-0000-000000000001', 'new', 1, 'monthly')$$, 'sort_order = 9'),
  ('entries', $$insert into entries (month_id, member_id, type, description) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', 'expense', 'new')$$, 'sort_order = 9'),
  ('card_transactions', $$insert into card_transactions (month_id, card_id, description, amount) values ('20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'new', 1)$$, 'sort_order = 9'),
  ('card_payments', $$insert into card_payments (month_id, card_id) values ('20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002')$$, 'amount = 9');
-- card_payments allows one row per card and month, so its insert needs another card.
insert into cards (id, name, owner_id) values
  ('40000000-0000-0000-0000-000000000002', 'second', '10000000-0000-0000-0000-00000000000a');
grant select on attempts to anon, authenticated;

/* The structure */

select is(
  (select array_agg(tablename::text order by tablename) from pg_tables where schemaname = 'public'),
  (select array_agg(name order by name) from attempts),
  'every table is covered by these tests');
select is_empty(
  $$select tablename from pg_tables where schemaname = 'public' and not rowsecurity$$,
  'row level security is on for every table');
select is_empty(
  $$select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('v', 'm', 'f')$$,
  'there are no views, which could bypass row level security');
select is_empty(
  $$select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.proname <> 'is_member'$$,
  'is_member is the only function that runs with its owner''s rights');
select is_empty(
  $$select table_name, privilege_type from information_schema.role_table_grants
    where table_schema = 'public' and grantee in ('anon', 'PUBLIC')$$,
  'anon has no rights on any table');
select is_empty(
  $$select table_name, privilege_type from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'authenticated'
      and privilege_type not in ('SELECT', 'INSERT', 'UPDATE', 'DELETE')$$,
  'signed-in users cannot truncate, which row level security does not cover');

/* anon */

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';

select throws_ok('select 1 from ' || name, '42501', null, 'anon cannot read ' || name) from attempts;
select throws_ok(insert_sql, '42501', null, 'anon cannot insert into ' || name) from attempts;
select throws_ok(format('update %I set %s', name, touch), '42501', null, 'anon cannot update ' || name) from attempts;
select throws_ok('delete from ' || name, '42501', null, 'anon cannot delete from ' || name) from attempts;
select throws_ok($$select create_next_month('2027-02-01')$$, '42501', null, 'anon cannot create a month');
select throws_ok('select is_member()', '42501', null, 'anon cannot call is_member');
select is(ping(), 1, 'anon can ping');

/* Signed in, not a member */

set local role authenticated;
set local request.jwt.claims = '{"role": "authenticated", "sub": "00000000-0000-0000-0000-00000000000c"}';

select ok(not is_member(), 'the stranger is not a member');
select is_empty('select 1 from ' || name, 'the stranger sees nothing in ' || name) from attempts;
select throws_ok(insert_sql, '42501', null, 'the stranger cannot insert into ' || name) from attempts;
select is_empty(format('update %I set %s returning 1', name, touch), 'the stranger updates nothing in ' || name)
  from attempts where name <> 'members';
select is_empty(format('delete from %I returning 1', name), 'the stranger deletes nothing from ' || name)
  from attempts where name <> 'members';
select throws_ok('update members set sort_order = 9', '42501', null, 'the stranger cannot update members');
select throws_ok('delete from members', '42501', null, 'the stranger cannot delete members');
select throws_ok($$select create_next_month('2027-02-01')$$, null, null, 'the stranger cannot create a month');

/* Signed in without a user id, as a malformed token would be */

set local request.jwt.claims = '{"role": "authenticated"}';
select ok(not is_member(), 'no user id means not a member');
select is_empty('select 1 from ' || name, 'no user id: nothing to see in ' || name) from attempts;

/* Nothing above changed anything */

reset role;
select results_eq(
  $$select (select count(*) from months)::int, (select count(*) from entries)::int, (select count(*) from card_payments)::int$$,
  $$values (1, 1, 1)$$,
  'the refused attempts left the data alone');

/* A member */

set local role authenticated;
set local request.jwt.claims = '{"role": "authenticated", "sub": "00000000-0000-0000-0000-00000000000b"}';

select ok(is_member(), 'B is a member');
select isnt_empty('select 1 from ' || name, 'B reads ' || name || ', rows about A included') from attempts;
select lives_ok(insert_sql, 'B inserts into ' || name) from attempts where name <> 'members';
select isnt_empty(format('update %I set %s where ctid = (select min(ctid) from %I) returning 1', name, touch, name),
  'B updates ' || name) from attempts where name <> 'members';
select throws_ok(insert_sql, '42501', null, 'B cannot add members') from attempts where name = 'members';
select throws_ok('update members set user_id = null', '42501', null, 'B cannot change members');
select throws_ok('delete from members', '42501', null, 'B cannot delete members');
select isnt_empty(format('delete from %I returning 1', name), 'B deletes from ' || name)
  from unnest(array['card_payments', 'card_transactions', 'entries', 'card_series', 'entry_series',
    'cards', 'savings_accounts', 'months']) with ordinality as t (name, n) order by n;

select * from finish();
rollback;
