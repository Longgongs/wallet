-- Local database only, loaded by "supabase db reset". Fictional people and figures
-- from CLAUDE.md. Never run this against the real project: the passwords are public.
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change)
select '00000000-0000-0000-0000-000000000000', u.id::uuid, 'authenticated', 'authenticated', u.email,
  extensions.crypt('local-only', extensions.gen_salt('bf')), now(), now(), now(),
  '{"provider": "email", "providers": ["email"]}', '{}', '', '', '', ''
from (values
  ('a0000000-0000-4000-8000-000000000001', 'user-a@example.com'),
  ('b0000000-0000-4000-8000-000000000001', 'user-b@example.com'),
  ('c0000000-0000-4000-8000-000000000001', 'user-c@example.com')) u (id, email);

insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select id::text, id, jsonb_build_object('sub', id::text, 'email', email), 'email', now(), now(), now()
from auth.users;

insert into public.members (user_id, display_name, sort_order) values
  ('a0000000-0000-4000-8000-000000000001', 'A', 1), ('b0000000-0000-4000-8000-000000000001', 'B', 2);
insert into public.months (month) values ('2027-01-01');

insert into public.savings_accounts (name, owner_id, initial_balance, sort_order)
select v.name, m.id, v.balance, v.position
from (values ('สะสม A', 'A', 100000, 1), ('สะสม B', 'B', 20000, 2), ('ซื้อรถ B', 'B', 10000, 3)) v (name, owner, balance, position)
join public.members m on m.display_name = v.owner;

insert into public.cards (name, owner_id, due_day, sort_order)
select v.name, m.id, v.due_day, v.position
from (values ('บัตร A', 'A', 10, 1), ('บัตร B', 'B', 20, 2)) v (name, owner, due_day, position)
join public.members m on m.display_name = v.owner;

create temporary table seed_entries as
select gen_random_uuid() as series_id, m.id as member_id, v.type::public.entry_type as type, v.description,
  v.amount, v.is_settled, f.id as from_id, t.id as to_id, v.repeat::public.repeat_kind as repeat, v.position
from (values
  ('A', 'income', 'เงินเดือน', 50000, true, null, null, 'monthly', 1),
  ('A', 'income', 'ดึงเงินเก็บมาจ่ายเบี้ยประกัน', 12000, true, 'สะสม A', null, 'once', 2),
  ('A', 'expense', 'ค่าบ้าน', 15000, false, null, null, 'monthly', 3),
  ('A', 'expense', 'ค่าอาหาร', 8000, false, null, null, 'monthly', 4),
  ('A', 'expense', 'เงินเก็บ', 5000, false, null, 'สะสม B', 'monthly', 5),
  ('A', 'expense', 'ซ่อมบ้าน จ่ายตรงจากเงินเก็บ', 2000, false, 'สะสม A', null, 'once', 6),
  ('B', 'income', 'เงินเดือน', 40000, true, null, null, 'monthly', 7),
  ('B', 'expense', 'ให้พ่อแม่', 3000, true, null, null, 'monthly', 8),
  ('B', 'expense', 'เงินเก็บ', 4000, false, null, 'สะสม B', 'monthly', 9),
  ('B', 'expense', 'เงินเก็บซื้อรถ', 6000, false, null, 'ซื้อรถ B', 'monthly', 10)
) v (member, type, description, amount, is_settled, from_name, to_name, repeat, position)
join public.members m on m.display_name = v.member
left join public.savings_accounts f on f.name = v.from_name
left join public.savings_accounts t on t.name = v.to_name;

insert into public.entry_series (id, start_month, member_id, type, description, target, amount,
  from_account_id, to_account_id, repeat, sort_order)
select series_id, '2027-01-01', member_id, type, description, amount, amount, from_id, to_id, repeat, position
from seed_entries where repeat <> 'once';
insert into public.entries (month_id, series_id, member_id, type, description, target, amount, is_settled,
  from_account_id, to_account_id, repeat, sort_order)
select mo.id, case when repeat <> 'once' then series_id end, member_id, type, description,
  case when repeat <> 'once' then amount end, amount, is_settled, from_id, to_id, repeat, position
from seed_entries cross join public.months mo;

create temporary table seed_card_items as
select gen_random_uuid() as series_id, c.id as card_id, v.description, v.amount,
  v.repeat::public.repeat_kind as repeat, v.no::int, v.total::int, v.position
from (values
  ('บัตร A', 'สตรีมมิง', 400, 'monthly', null, null, 1),
  ('บัตร A', 'โทรศัพท์', 3000, 'installment', 2, 10, 2),
  ('บัตร A', 'เบี้ยประกัน', 12000, 'once', null, null, 3),
  ('บัตร B', 'ประกันอุบัติเหตุ', 500, 'monthly', null, null, 4),
  ('บัตร B', 'เสื้อผ้า', 900, 'installment', 3, 3, 5)
) v (card, description, amount, repeat, no, total, position)
join public.cards c on c.name = v.card;

insert into public.card_series (id, start_month, card_id, description, amount, repeat, installment_no, installment_total, sort_order)
select series_id, '2027-01-01', card_id, description, amount, repeat, no, total, position
from seed_card_items where repeat <> 'once';
insert into public.card_transactions (month_id, series_id, card_id, description, amount, repeat,
  installment_no, installment_total, sort_order)
select mo.id, case when repeat <> 'once' then series_id end, card_id, description, amount, repeat, no, total, position
from seed_card_items cross join public.months mo;

insert into public.card_payments (month_id, card_id, amount)
select mo.id, c.id, 1000 from public.months mo cross join public.cards c where c.name = 'บัตร A';

-- February, so there is a second month to look at.
select public.create_next_month('2027-02-01');
drop table seed_entries, seed_card_items;
