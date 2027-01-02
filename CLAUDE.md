# ระบบงบประมาณรายเดือน (ใช้กัน 2 คน)

เว็บแทน Google Sheets ที่ใช้กรอกรายได้ รายจ่าย บัตรเครดิต และเงินเก็บรายเดือน ใช้จริงตลอดปี 2027 และต้องอยู่ในแผนฟรีทั้งหมด

ภาษาบนหน้าจอเป็นภาษาไทย โค้ด ชื่อตาราง และ commit เป็นภาษาอังกฤษ

## ข้อห้าม

Repo นี้เป็น **public** และหน้าเว็บเปิดได้จากทุกที่

1. ห้ามใส่ข้อมูลการเงินจริง ชื่อจริง ชื่อเล่น อีเมล ชื่อบัญชี หรือยอดเงินจริงลงในโค้ด test, seed, migration, เอกสาร หรือ commit message ให้ใช้ชื่อสมมติ A และ B กับตัวเลขในเอกสารนี้เท่านั้น
2. ห้ามใช้ `service_role` หรือ secret key ในหน้าเว็บ หน้าเว็บใช้ได้แค่ publishable (anon) key
3. ทุกตารางต้องเปิด Row Level Security ก่อนใส่ข้อมูลจริง
4. ห้ามสำรองข้อมูลลง repo หรือ GitHub Actions artifact
5. ถ้าพบว่ากติกาคำนวณไม่ชัด ให้ถามก่อน อย่าเดา

ไฟล์ที่ต้องอยู่ใน `.gitignore`: `.env*` (ยกเว้น `.env.example`), `private/`, `*.xlsx`, `*.csv`

## เทคโนโลยี

- React + TypeScript (strict) + Vite เป็นเว็บ static บน GitHub Pages
- Supabase: PostgreSQL, Auth, Row Level Security
- Vitest สำหรับกติกาคำนวณ
- Supabase CLI สำหรับ migration ใน `supabase/migrations/`
- ไม่มี backend แยก หน้าเว็บคุยกับ Supabase โดยตรง

ตรวจเวอร์ชันและวิธีตั้งค่าจากเอกสารทางการก่อนติดตั้ง

โครงสร้างที่ต้องการ:

```
src/domain/      กติกาคำนวณ เป็น pure function ไม่เรียก Supabase และไม่ใช้ React
src/data/        อ่านเขียน Supabase
src/features/    หน้าจอแต่ละส่วน
supabase/        migration และ test ของ RLS
```

## คำศัพท์

| บนหน้าจอ | ในระบบ | ความหมาย |
|---|---|---|
| ผู้เกี่ยวข้อง | `entries.member_id` | คนที่รับหรือจ่ายเงิน **ไม่ใช่**เจ้าของบัญชีปลายทาง |
| เป้าหมาย | `entries.target` | ตัวเลขอ้างอิง ห้ามนำไปคำนวณยอดใดๆ |
| จำนวนเงิน | `entries.amount` | ยอดจริง ใช้คำนวณ |
| จ่ายจากบัญชีเก็บเงิน | `entries.from_account_id` | เงินออกจากบัญชีเก็บเงิน |
| เก็บเข้าบัญชีเก็บเงิน | `entries.to_account_id` | เงินเข้าบัญชีเก็บเงิน |
| สถานะ | `entries.is_settled` | false = ยังไม่จ่าย / ยังไม่ได้รับ, true = จ่ายแล้ว / ได้รับแล้ว |

ไม่มีรายการ "ร่วม" ทุกรายการเป็นของคนใดคนหนึ่ง

## กติกาคำนวณ

คำนวณที่เดียวใน `src/domain/` ห้ามเขียนสูตรซ้ำใน component หรือ SQL

ทุกยอดด้านล่างคิดต่อเดือนและต่อคน ช่อง "รวม" คือผลบวกของสองคน สถานะไม่มีผลกับยอดใด ยกเว้นข้อ 7

| # | บรรทัดในสรุป | วิธีคิด |
|---|---|---|
| 1 | รายได้ | รายการประเภทรายได้ของคนนั้น ทั้งหมด |
| 2 | รายจ่ายทั่วไป | รายการประเภทรายจ่ายของคนนั้น ที่ไม่ได้เลือกทั้ง `from_account` และ `to_account` |
| 3 | ดึงจากบัญชีเก็บเงิน | ทุกรายการของคนนั้นที่มี `from_account` ทั้งรายได้และรายจ่าย |
| 4 | ใช้จ่ายบัตรเครดิต | รายการใช้บัตร - cash back ของเดือนนั้น ของทุกใบที่คนนั้นเป็นเจ้าของ |
| 5 | เงินเข้าบัญชีเก็บเงิน | ทุกรายการของคนนั้นที่มี `to_account` และไม่มี `from_account` |
| 6 | **คงเหลือ** | ข้อ 1 - ข้อ 2 - ข้อ 4 - ข้อ 5 |
| 7 | รายจ่ายที่ยังไม่จ่าย | รายการประเภทรายจ่ายทั้งหมดของคนนั้นที่ `is_settled = false` รวมรายการเงินเก็บด้วย |
| 8 | ยอดค้างชำระบัตร | ยอดค้างยกมาจากเดือนก่อน + ข้อ 4 - ยอดที่ชำระบัตรในเดือนนั้น ของทุกใบที่คนนั้นเป็นเจ้าของ |
| 9 | เงินเก็บคงเหลือ | ยอดคงเหลือของทุกบัญชีที่คนนั้นเป็น**เจ้าของ** |

ยอดคงเหลือของแต่ละบัญชี ณ สิ้นเดือน = `initial_balance` + เงินเข้าทั้งหมด - เงินออกทั้งหมด ตั้งแต่เดือนแรกจนถึงเดือนนั้น ยอดยกมาคือยอดคงเหลือของเดือนก่อน ห้ามเก็บยอดยกมาเป็นตัวเลขแยก เพราะแก้เดือนเก่าแล้วยอดจะไม่ตามกัน

ยอดค้างชำระของบัตรแต่ละใบ ณ สิ้นเดือน ใช้หลักเดียวกัน = `initial_balance` ของบัตร + ยอดใช้ทั้งหมด - cash back ทั้งหมด - ยอดชำระทั้งหมด ตั้งแต่เดือนแรกจนถึงเดือนนั้น ยอดค้างยกมาไม่มีผลกับคงเหลือ (ข้อ 6) เพราะถูกนับเป็นรายจ่ายไปแล้วตอนใช้บัตร

cash back กรอกเป็นยอดรวมต่อบัตรต่อเดือน (`card_payments.cashback`) ลดทั้งข้อ 4 และข้อ 8 ของเดือนที่ได้รับ คงเหลือจึงเพิ่มขึ้นเท่ากัน เช่น ถ้าบัตร A ในตัวอย่างด้านล่างได้ cash back 400 ข้อ 4 ของ A ต้องเป็น 15,000 ข้อ 6 เป็น 19,000 และข้อ 8 เป็น 14,000

บัตรและบัญชีที่เลิกใช้แล้ว (`is_active = false`) ยังต้องนับในทุกยอดตามปกติ

### จุดที่เคยพลาดมาแล้วในเวอร์ชัน Sheet ต้องมี test ทุกข้อ

1. **หักตามคนจ่าย ไม่ใช่เจ้าของบัญชี** A โอนเงินเก็บเข้าบัญชีของ B ต้องลดคงเหลือของ A แต่เพิ่มยอดในบัญชีของ B
2. **เงินเก็บที่ดึงออกมาใช้ กรอกเป็นรายได้** พร้อมเลือก `from_account` เพราะนำมารวมกับรายได้หลัก ข้อ 3 ต้องนับรายการนี้ และห้ามบวกข้อ 3 เข้าคงเหลืออีก เพราะอยู่ในรายได้แล้ว
3. **รายจ่ายที่จ่ายตรงจากบัญชีเก็บเงิน** ไม่ลดคงเหลือ
4. **การชำระบิลบัตรไม่ใช่รายจ่าย** รายจ่ายถูกนับไปแล้วตอนใช้บัตร การชำระลดแค่ยอดค้างชำระ
5. **บัตรทุกใบต้องถูกนับ** ไม่จำกัดจำนวนบัตร
6. **เศษทศนิยม** แปลงเงินเป็นจำนวนเต็มหน่วยสตางค์ก่อนบวกลบ อย่าบวกเลขทศนิยมของ JavaScript ตรงๆ และอย่าแสดง `-0.00`

### ตัวอย่างสำหรับ test (ตัวเลขสมมติ)

ยอดเริ่มต้น: บัญชีสะสม A 100,000 / บัญชีสะสม B 20,000 / บัญชีซื้อรถ B 10,000 / บัตรทั้งสองใบ 0

| คน | ประเภท | รายการ | จำนวนเงิน | จ่ายแล้ว/รับแล้ว | from | to |
|---|---|---|---:|---|---|---|
| A | รายได้ | เงินเดือน | 50,000 | ใช่ | | |
| A | รายได้ | ดึงเงินเก็บมาจ่ายเบี้ยประกัน | 12,000 | ใช่ | สะสม A | |
| A | รายจ่าย | ค่าบ้าน | 15,000 | ไม่ | | |
| A | รายจ่าย | ค่าอาหาร | 8,000 | ไม่ | | |
| A | รายจ่าย | เงินเก็บ | 5,000 | ไม่ | | สะสม B |
| A | รายจ่าย | ซ่อมบ้าน จ่ายตรงจากเงินเก็บ | 2,000 | ไม่ | สะสม A | |
| B | รายได้ | เงินเดือน | 40,000 | ใช่ | | |
| B | รายจ่าย | ให้พ่อแม่ | 3,000 | ใช่ | | |
| B | รายจ่าย | เงินเก็บ | 4,000 | ไม่ | | สะสม B |
| B | รายจ่าย | เงินเก็บซื้อรถ | 6,000 | ไม่ | | ซื้อรถ B |

| บัตร | รายการ | จำนวนเงิน | รอบ |
|---|---|---:|---|
| บัตร A | สตรีมมิง | 400 | ทุกเดือน |
| บัตร A | โทรศัพท์ | 3,000 | ผ่อน 2/10 |
| บัตร A | เบี้ยประกัน | 12,000 | ครั้งเดียว |
| บัตร B | ประกันอุบัติเหตุ | 500 | ทุกเดือน |
| บัตร B | เสื้อผ้า | 900 | ผ่อน 3/3 |

ชำระบัตร A แล้ว 1,000

ผลที่ต้องได้:

| บรรทัด | A | B | รวม |
|---|---:|---:|---:|
| รายได้ | 62,000 | 40,000 | 102,000 |
| รายจ่ายทั่วไป | 23,000 | 3,000 | 26,000 |
| ดึงจากบัญชีเก็บเงิน | 14,000 | 0 | 14,000 |
| ใช้จ่ายบัตรเครดิต | 15,400 | 1,400 | 16,800 |
| เงินเข้าบัญชีเก็บเงิน | 5,000 | 10,000 | 15,000 |
| **คงเหลือ** | **18,600** | **25,600** | **44,200** |
| รายจ่ายที่ยังไม่จ่าย | 30,000 | 10,000 | 40,000 |
| ยอดค้างชำระบัตร | 14,400 | 1,400 | 15,800 |
| เงินเก็บคงเหลือ | 86,000 | 45,000 | 131,000 |

## รายการประจำ

รายการ "ทุกเดือน" และ "ผ่อน" ทั้งรายการทั่วไปและรายการบัตร ทำงานเหมือนกัน แต่ละเดือนมีสำเนาของตัวเอง (`entries` / `card_transactions`) และมีชุดรายการ (`entry_series` / `card_series`) จำว่าสำเนาของเดือนถัดๆ ไปหน้าตาเป็นอย่างไร กติกาอยู่ที่ `src/domain/recurring.ts`

- เพิ่มรายการประจำ หรือเปลี่ยนรายการครั้งเดียวเป็นรายการประจำ: ขึ้นในทุกเดือนข้างหน้าที่สร้างไว้แล้วทันที และในเดือนที่จะสร้างต่อไป สำเนาใหม่เริ่มที่ยังไม่จ่าย / ยังไม่ได้รับ
- แก้หรือลบรายการประจำ: ถามทุกครั้งว่า "เฉพาะเดือนนี้" หรือ "เดือนนี้และเดือนต่อๆ ไป"
- "เฉพาะเดือนนี้" ไม่มีผลกับเดือนที่จะสร้างต่อไป แม้แก้ที่เดือนล่าสุด
- "เดือนนี้และเดือนต่อๆ ไป" ทับยอดที่เคยแก้ไว้ในเดือนข้างหน้า แต่ไม่เปลี่ยนสถานะจ่ายแล้วของเดือนเหล่านั้น
- เดือนก่อนหน้าไม่เปลี่ยนทุกกรณี
- เปลี่ยนรอบมีผลกับเดือนต่อๆ ไปเสมอ เปลี่ยนเป็นครั้งเดียวคือเอาออกจากเดือนข้างหน้า
- เดือนที่ลบรายการออกไปแล้ว ต้องไม่กลับมาเองเมื่อแก้เดือนอื่น

การแก้ที่มีผลหลายเดือนต้องบันทึกสำเร็จทั้งหมดหรือไม่บันทึกเลย ทุกการบันทึกจากหน้าเว็บจึงผ่านฟังก์ชัน `save_changes` ในฐานข้อมูล (`supabase/migrations/20261227000000_save_changes.sql`) ซึ่งเขียนแถวอย่างเดียว กติกายังอยู่ที่ `src/domain/`

## สร้างเดือนใหม่

สร้างเดือนถัดจากเดือนล่าสุดด้วยฟังก์ชัน `create_next_month` ในฐานข้อมูล ให้ทำเสร็จทั้งหมดหรือไม่ทำเลย รายการมาจากชุดรายการประจำ ไม่ได้คัดลอกจากสำเนาของเดือนล่าสุด

- **ทุกเดือน** (`monthly`): คัดลอกมา
- **ผ่อน** (`installment`): คัดลอกมาและเพิ่มงวด 1 เช่น 2/10 เป็น 3/10 ถ้างวดเดิมเป็นงวดสุดท้าย เช่น 3/3 ไม่ต้องคัดลอก
- **ครั้งเดียว** (`once`): ไม่คัดลอก
- **บัตรที่เลิกใช้แล้ว**: คัดลอกเฉพาะงวดผ่อนที่ยังไม่ครบ ไม่คัดลอกรายการทุกเดือน
- ใช้กติกาเดียวกันทั้งรายการทั่วไปและรายการบัตร (ค่างวดเงินกู้เป็นรายการทั่วไปที่ผ่อนได้)
- สถานะกลับเป็นยังไม่จ่าย / ยังไม่ได้รับ และไม่คัดลอกยอดชำระบัตรกับ cash back
- เป้าหมายและจำนวนเงินมาจากชุดรายการประจำ ให้แก้ทีหลังได้
- รายการที่ใช้บัญชีเก็บเงินที่เลิกใช้แล้ว: คัดลอกมาตามปกติ และเตือนในหน้าตรวจ
- หน้าเว็บต้องระบุเดือนที่จะสร้างเสมอ ถ้ามีเดือนนั้นแล้วไม่สร้างอะไรเพิ่ม เพราะสองคนอาจกดพร้อมกัน

จากตัวอย่างด้านบน รายการบัตรของเดือนถัดไปต้องเหลือ 3 รายการ: สตรีมมิง, โทรศัพท์ 3/10, ประกันอุบัติเหตุ

ถ้าเดือนถัดไปยังไม่ชำระบัตร ยอดค้างชำระบัตรต้องเป็น A 17,800 (14,400 + 3,400) / B 1,900 (1,400 + 500) / รวม 19,700

ถ้าเลิกใช้บัตร A ก่อนสร้างเดือนถัดไป ต้องเหลือ 2 รายการ: โทรศัพท์ 3/10, ประกันอุบัติเหตุ

หน้าจอต้องแสดงให้เห็นก่อนกดยืนยันว่ารายการไหนจะมา และรายการไหนจะหายไป กติกาของหน้าตรวจอยู่ที่ `src/domain/nextMonth.ts` ต้องแก้ให้ตรงกับ `create_next_month` เสมอ เปิดจากปุ่มปฏิทินในแถบหัวเมื่ออยู่เดือนล่าสุด หรือปุ่มท้ายหน้าภาพรวม

## เพิ่มเดือนย้อนหลัง

ปุ่ม "เพิ่มเดือนย้อนหลัง" ท้ายหน้าภาพรวม แยกจากปุ่มสร้างเดือนถัดไป กติกาอยู่ที่ `src/domain/pastMonth.ts`

- เลือกเดือนและปีเอง เป็นเดือนใดก็ได้ที่ยังไม่มีและอยู่ก่อนเดือนล่าสุด ไม่ต้องติดกับเดือนที่มีอยู่
- เดือนใหม่ว่างเสมอ ไม่คัดลอกรายการประจำหรือรายการใดๆ ให้กรอกเอง เดือนอื่นไม่เปลี่ยน
- `initial_balance` ยังหมายถึงยอดก่อนเดือนแรกสุดในระบบ รายการย้อนหลังที่ใช้บัญชีเก็บเงินหรือบัตรจึงเปลี่ยนยอดยกมาของเดือนหลัง ผู้ใช้ปรับยอดเริ่มต้นเองที่หน้าตั้งค่า
- เพิ่มแถวใน `months` โดยตรง ไม่ผ่าน `create_next_month`

## ฐานข้อมูล

ใช้ SQL นี้เป็น migration แรก อยู่ที่ `supabase/migrations/20261226000000_initial_schema.sql` ก่อน deploy ถ้าแก้ต้องแก้ให้ตรงกันทั้งสองที่

Test อยู่ที่ `supabase/tests/database/` ต้องเปิด Docker Desktop ก่อน แล้วรัน `npx supabase db start` กับ `npm run test:db` เพิ่มตารางใหม่ต้องเพิ่มใน `access_test.sql` ด้วย ไม่อย่างนั้น test จะไม่ผ่าน

```sql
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
```

หมายเหตุ:

- `numeric` จาก Supabase อาจมาเป็น number หรือ string ให้แปลงเป็นสตางค์ที่ `src/data/` จุดเดียว
- หนึ่งรายการเลือก from หรือ to ได้อย่างเดียว ถ้าโอนระหว่างบัญชีเก็บเงิน ให้กรอก 2 รายการ คือรายได้ที่มี from และรายจ่ายที่มี to
- ห้ามแก้ migration ที่ deploy แล้ว ให้เพิ่มไฟล์ใหม่

### การบันทึก

- หน้าจอเปลี่ยนทันทีแล้วบันทึกตามหลังทีละรายการตามลำดับ (`src/data/sync.ts`) ส่งเฉพาะช่องที่เปลี่ยน เพื่อไม่ทับช่องที่อีกคนเพิ่งแก้
- เชื่อมต่อไม่ได้: เก็บรายการที่ยังไม่บันทึกไว้ในหน้านั้น แจ้งเตือน และลองใหม่ได้ ถ้าปิดหน้าไปก่อนรายการจะหาย
- ฐานข้อมูลไม่รับ: หน้าจอกลับเป็นข้อมูลที่บันทึกไว้จริง และบอกเหตุผล
- โหลดข้อมูลใหม่ทุกครั้งที่กลับมาเปิดหน้าเว็บ เพื่อให้เห็นสิ่งที่อีกคนแก้

### ลองในเครื่อง

เปิด Docker Desktop แล้วรัน `npx supabase start -x realtime,storage-api,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor` และ `npm run dev` ตั้งค่า `.env.local` ตาม `.env.example` ผู้ใช้และข้อมูลสมมติอยู่ใน `supabase/seed.sql` ล้างกลับเป็นค่าเริ่มต้นด้วย `npx supabase db reset` ห้ามใช้ seed กับโปรเจกต์จริง เพราะรหัสผ่านเปิดเผยอยู่ใน repo

### การล็อกอิน

- ปิดการสมัครสมาชิกใหม่ใน Supabase Auth
- ล็อกอินด้วย Google (OAuth ผ่าน Supabase Auth แบบ PKCE) อย่างเดียว ฟอร์มรหัสผ่านแสดงเฉพาะตอน `npm run dev` กับฐานข้อมูลในเครื่อง เพื่อใช้ผู้ใช้สมมติใน `seed.sql`
- Client ID และ Client secret ของ Google ใส่ใน Supabase dashboard เท่านั้น ห้ามใส่ใน repo หรือ `.env`
- สร้างผู้ใช้ 2 คนจาก dashboard ด้วยอีเมลเดียวกับบัญชี Google Supabase จะผูกบัญชีให้เองเมื่ออีเมลตรงกัน แล้วใส่ `user_id` ในตาราง `members` จาก dashboard
- ทั้งสองคนเห็นและแก้ข้อมูลของกันได้

Test ของ RLS ต้องยืนยันว่า anon และผู้ใช้ที่ล็อกอินแต่ไม่อยู่ใน `members` อ่านและเขียนไม่ได้ทุกตาราง

## หน้าจอ

ออกแบบสำหรับมือถือก่อน

แยกเป็น 4 หน้า สลับด้วยแถบเมนู (ล่างจอบนมือถือ, ในแถบหัวบนจอใหญ่) ใช้ hash routing เลือกเดือนได้จากแถบหัวทุกหน้า ยอดเงินทุกที่บนหน้าจอแสดงทศนิยม 2 ตำแหน่งเสมอ เช่น `1,500.00` ช่องกรอกเงินใส่ comma ให้เองระหว่างพิมพ์ และเติมทศนิยมให้ครบเมื่อออกจากช่อง

1. **ภาพรวม** (`#/overview`) ครบทั้ง 9 บรรทัด แยก A / B / รวม แต่ละบรรทัดขึ้นครั้งเดียวในตาราง
   - คงเหลืออยู่บนสุดและเด่นที่สุด ถ้าติดลบเป็นสีแดง
   - แถบ "รายได้ไปไหนบ้าง" แบ่งรายได้รวมเป็นข้อ 2, 4, 5, 6 กติกาอยู่ที่ `src/domain/breakdown.ts` ส่วนที่ติดลบไม่กินที่ในแถบ ถ้าใช้เกินรายได้ให้เขียนว่า "ใช้เกิน"
   - ยังต้องจ่าย: ข้อ 7, 8 / ที่มาของคงเหลือ: ข้อ 1, 2, 4, 5 / เงินเก็บ: ข้อ 3, 9
2. **รายการ** (`#/entries`) เช็กลิสต์รายได้ รายจ่าย และบัตรของแต่ละคน มือถือสลับ A / B จอใหญ่แสดงคู่กัน
   - ยอดรับใช้สีทอง ต่างจากยอดจ่าย ทั้งการ์ด "ยังไม่ได้รับ" และแถวรายได้ใน "เรียบร้อยแล้ว"
   - แบ่งกลุ่ม: ยังไม่ได้รับ, ยังไม่จ่าย, เรียบร้อยแล้ว (รายได้ใช้ "ได้รับ" รายจ่ายใช้ "จ่าย") กลุ่มที่ว่างไม่แสดง
   - แตะวงกลมครั้งเดียวเพื่อสลับสถานะ รายการย้ายกลุ่มทันที และมีปุ่ม "เลิกทำ" ให้กดชั่วครู่ แตะที่ชื่อเพื่อแก้ไข
   - ใต้ชื่อแสดงบัญชีที่จ่ายจากหรือเก็บเข้า งวดผ่อน และเป้าหมายเมื่อไม่เท่ากับจำนวนเงิน
   - บัตรของคนนั้น ใบละ 1 แถว ขึ้นเอง ถ้ายังไม่จ่าย ยอดของแถวคือยอดค้างชำระ (รวมยอดค้างยกมา) ถ้าจ่ายแล้วคือยอดใช้ของเดือนนั้นหลังหัก cash back เป็น "จ่ายแล้ว" เมื่อไม่เหลือยอดค้างชำระ
   - แตะวงกลมของบัตรเป็น "จ่ายแล้ว" ระบบเติมยอดชำระของเดือนนั้นให้ครบทั้งยอดค้างชำระ รวมยอดค้างยกมา แตะกลับเป็น "ยังไม่จ่าย" ยอดชำระกลับเป็นยอดที่ชำระบางส่วนไว้ก่อนแตะ หรือ 0 ถ้าไม่มี
   - แถวบัตรห้ามนำไปบวกในสรุป เพราะนับอยู่ในข้อ 4 และข้อ 8 แล้ว และไม่นับในข้อ 7
3. **บัตร** (`#/cards`)
   - บัตรเครดิต: ชื่อบัตร(เจ้าของ) ยอดค้างยกมา ยอดใช้ (ก่อนหัก cash back) cash back ชำระแล้ว ค้างชำระ วันครบกำหนด และแถวรวม กรอก cash back และชำระแล้วได้ที่นี่
   - มือถือสลับ "บัตร" / "รายการใช้" บัตรใบละ 1 แถวแสดงชื่อบัตร ยอดค้างยกมา ยอดใช้ แตะเพื่อดูที่เหลือและกรอก cash back กับชำระแล้ว (`CardsScreen.tsx`)
   - จอใหญ่มีปุ่ม "ย่อ" ที่หัวข้อบัตรเครดิต ย่อทุกใบให้เหลือชื่อบัตร ยอดค้างยกมา และยอดใช้ จำไว้ในเครื่องนั้น
   - รายการใช้บัตร: ตารางเดียว ไม่แยกคน คอลัมน์: รายการ บัตร จำนวนเงิน รอบ (ครั้งเดียว / ทุกเดือน / งวดที่ x จาก y) ปุ่ม "เลือกบัตร" ที่หัวข้อ เปิดช่องติ๊กว่าจะแสดงบัตรไหน
4. **เงินเก็บ** (`#/savings`) ยอดยกมา เงินเข้า เงินออก คงเหลือ ของแต่ละบัญชี

รูปแบบ: โทนเขียวมิ้นท์อ่อน สีทั้งหมดอยู่บนสุดของ `src/styles.css` แต่ละเรื่องเป็นการ์ดที่มีแถบสีด้านซ้าย: พีช = ยังต้องจ่าย, ทอง = ยังไม่ได้รับ, ฟ้า = เงินเก็บและรายการใช้บัตร, มิ้นท์ = อื่นๆ

นอกจากนี้:

- popup ทุกอันปิดได้ด้วยการกดด้านนอก โดยไม่บันทึกสิ่งที่กรอกค้างไว้
- ช่องวันที่ใช้ปฏิทินให้เลือก (`pickers.tsx`) และช่องเลือกจากรายชื่อพิมพ์ค้นหาได้ (`ComboField.tsx`) ห้ามใช้ `<select>` ช่องกรอกทุกแบบสูงเท่ากัน ใช้ `--control-height` ใน `src/styles.css`
- มือถือ: ปุ่ม + กลางแถบเมนู ใช้ได้ทุกหน้า ให้เลือกรายจ่าย รายได้ หรือรายการใช้บัตร บันทึกแล้วไปหน้าที่มีรายการนั้น ในฟอร์มจำนวนเงินขึ้นก่อนชื่อรายการ ปุ่มบันทึกอยู่เหนือแป้นพิมพ์เสมอ และรายชื่อให้เลือกเปิดเต็มจอ
- จอใหญ่: ปุ่มเพิ่มแยกตามหน้า: "เพิ่มรายได้หรือรายจ่าย" ที่หน้ารายการ และ "เพิ่มรายการใช้บัตร" ที่หน้าบัตร popup รายได้และรายจ่ายพับช่องเป้าหมายและบัญชีเก็บเงินไว้ใต้ "ตัวเลือกเพิ่มเติม" และเปิดไว้เองเมื่อมีข้อมูลอยู่แล้ว รายการใช้บัตรกรอกแค่รายการ บัตร และจำนวนเงินก็บันทึกได้ ตัวเลือกบัตรและตารางรายการใช้บัตรแสดงเป็น ชื่อบัตร(เจ้าของบัตร) เพราะบัตรของสองคนอาจชื่อเหมือนกัน
- สร้างเดือนใหม่ พร้อมหน้าตรวจก่อนยืนยัน
- ภาพรวมทั้งปี: กราฟรายได้ รายจ่าย คงเหลือ และเงินเก็บ รายเดือน
- ตั้งค่าบัตรและบัญชีเก็บเงิน (`#/settings` จากปุ่มในแถบหัว): เพิ่ม แก้ไข และเลิกใช้ ไม่มีปุ่มลบ และออกจากระบบได้ที่นี่ (เฉพาะเครื่องนั้น)
- ดาวน์โหลดข้อมูลทั้งหมดเป็น Excel

บัตรและบัญชีที่มีข้อมูลแล้วห้ามลบ ให้เลิกใช้แทน

## Deploy

ขั้นตอนสำหรับผู้ใช้อยู่ที่ `docs/deploy.md`

- GitHub Actions build แล้วขึ้น GitHub Pages เมื่อ push เข้า `main` และ test ผ่าน
- ตั้ง `base` ของ Vite ให้ตรงชื่อ repo และใช้ hash routing เพราะ GitHub Pages ไม่รองรับ SPA fallback
- `VITE_SUPABASE_URL` และ `VITE_SUPABASE_ANON_KEY` ตั้งเป็น Actions variables
- ตั้ง Site URL และ Redirect URLs ใน Supabase ให้ตรงกับที่อยู่ GitHub Pages

### ข้อจำกัดของแผนฟรี

- Supabase อาจพักโปรเจกต์ที่แทบไม่มีการใช้งานใน 7 วัน ให้มี scheduled workflow เรียกฐานข้อมูลสัปดาห์ละ 2 ครั้ง ผ่านฟังก์ชัน `ping()` ด้วย anon key วิธีนี้ลดโอกาสถูกพัก แต่ไม่รับประกัน
- GitHub ปิด scheduled workflow ของ public repo เมื่อ repo ไม่มีความเคลื่อนไหว 60 วัน
- Supabase แผนฟรีไม่มี automatic backup ให้หน้าเว็บเตือนดาวน์โหลด Excel ทุกสิ้นเดือน
- ถ้าเชื่อมต่อฐานข้อมูลไม่ได้ ให้แสดงข้อความว่าโปรเจกต์อาจถูกพัก และต้องเปิดคืนจาก Supabase dashboard

## นำเข้าข้อมูลจาก Google Sheets

ทำเป็นขั้นตอนสุดท้าย หลัง RLS ผ่าน test แล้ว

- อ่านไฟล์ .xlsx ที่ผู้ใช้ดาวน์โหลดเองมาไว้ใน `private/` ซึ่งไม่ถูก commit
- เริ่มที่เดือน 1/2027 ยอดยกมาของเดือนนั้นคือ `initial_balance` ของแต่ละบัญชี และยอดค้างบัตรจากก่อนเดือนนั้นคือ `initial_balance` ของแต่ละบัตร
- "ทุกเดือน" เป็น `monthly`, "2/10" เป็นงวดผ่อน, ช่องว่างเป็น `once` และต้องสร้างชุดรายการประจำให้รายการที่วนซ้ำด้วย
- รายการทั่วไปใน Sheet ไม่มีข้อมูลรอบ และค่างวดอยู่ท้ายชื่อรายการ ให้ถามผู้ใช้ก่อนนำเข้า
- หลังนำเข้า สรุปต้องตรงกับใน Sheet ทุกช่อง ยกเว้นข้อ 8 เพราะ Sheet ไม่ยกยอดค้างบัตร ให้เทียบข้อ 8 หลังหักยอดค้างยกมาออกแล้ว

## ลำดับงาน

ทำทีละขั้น แต่ละขั้นต้อง test ผ่านและให้ผู้ใช้ลองก่อนไปต่อ

1. ตั้งโปรเจกต์ และเขียน `src/domain/` พร้อม test จากตัวอย่างด้านบน
2. หน้าจอภาพรวม รายการ บัตร และเงินเก็บ ใช้ข้อมูลสมมติในหน่วยความจำ
3. Migration, RLS และ test ของสิทธิ์
4. ล็อกอิน และต่อหน้าจอกับ Supabase
5. สร้างเดือนใหม่
6. Deploy ขึ้น GitHub Pages
7. ภาพรวมทั้งปี และดาวน์โหลด Excel
8. นำเข้าข้อมูลจริง

## เรื่องที่ผู้ใช้ตัดสินใจแล้ว

- บัตรที่ชำระไม่ครบ ยกยอดค้างไปเดือนถัดไป (ต่างจาก Sheet ที่ไม่ยก)
- ไม่ล็อกเดือนเก่า แก้ได้เสมอ และยอดยกมาของเดือนหลังต้องปรับตาม
- รายการประจำ: แก้หรือลบให้ถามขอบเขตทุกครั้ง ใช้กับทุกรายการที่วนซ้ำ ทั้งรายการทั่วไปและรายการบัตร
- แตะ "จ่ายแล้ว" ที่แถวบัตรในรายการของแต่ละคนได้ และยอดชำระบัตรถูกเติมให้เอง
- หน้าจอแยกตามเรื่องและหน้ารายการเป็นเช็กลิสต์ที่ยังไม่จ่ายขึ้นก่อน (แทนหน้าเดียวยาว 5 ส่วนเดิม)
- cash back ลดยอดใช้จ่ายบัตรด้วย ไม่ใช่แค่ยอดค้างชำระ และกรอกเป็นยอดรวมต่อบัตรต่อเดือน
