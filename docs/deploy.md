# ขึ้นใช้งานจริง

ทำครั้งเดียว ตามลำดับ ชื่อเมนูอาจต่างไปเล็กน้อยถ้าเว็บปรับหน้าตา

ห้ามใส่รหัสผ่าน อีเมลจริง ชื่อจริง หรือ key ที่ขึ้นต้นด้วย `sb_secret_` ลงในไฟล์ใดๆ ของโปรเจกต์นี้ เพราะ repo เป็น public

## 1. สร้างฐานข้อมูลบน Supabase

1. ที่ [supabase.com/dashboard](https://supabase.com/dashboard) สร้างโปรเจกต์ใหม่ เลือกแผน Free และ region ใกล้ไทย เช่น Singapore
2. ตั้งรหัสผ่านฐานข้อมูล เก็บไว้ในที่ปลอดภัย ต้องใช้ในข้อ 2
3. **Authentication > Sign In / Providers** ปิด "Allow new users to sign up" แล้วบันทึก

## 2. สร้างตารางในฐานข้อมูลจริง

รันทีละคำสั่งในโฟลเดอร์โปรเจกต์

```powershell
npx supabase login
```

```powershell
npx supabase link
```

เลือกโปรเจกต์ที่เพิ่งสร้าง แล้วดูก่อนว่าจะมีอะไรถูกส่งขึ้นไป ต้องเห็น 2 ไฟล์ คือ `initial_schema` และ `save_changes`

```powershell
npx supabase db push --remote --dry-run
```

```powershell
npx supabase db push --remote
```

ห้ามเติม `--include-seed` เพราะจะสร้างผู้ใช้สมมติที่รหัสผ่านเปิดเผยอยู่ใน repo

## 3. สร้างผู้ใช้ 2 คน

1. **Authentication > Users > Add user > Create new user** ใส่อีเมลของบัญชี Google ที่แต่ละคนจะใช้ล็อกอิน และรหัสผ่านแบบสุ่ม (ไม่ได้ใช้ล็อกอินบนเว็บ) เลือกให้ยืนยันอีเมลอัตโนมัติ (Auto Confirm User)
2. **SQL Editor** วางคำสั่งนี้ แก้อีเมลและชื่อที่จะแสดงบนหน้าจอ แล้วกด Run ทำบนเว็บ Supabase เท่านั้น ไม่ต้องบันทึกลงไฟล์

```sql
insert into public.members (user_id, display_name, sort_order)
select u.id, p.display_name, p.sort_order
from (values
  (1, 'A', 'อีเมลของคนแรก'),
  (2, 'B', 'อีเมลของคนที่สอง')
) as p (sort_order, display_name, email)
join auth.users u on u.email = lower(trim(p.email))
where not exists (select 1 from public.members m where m.user_id = u.id);

insert into public.months (month) values ('2027-01-01') on conflict (month) do nothing;

select
  (select count(*) from auth.users) as users,
  (select count(*) from auth.users where email_confirmed_at is not null) as confirmed,
  (select count(*) from public.members where user_id is not null) as members,
  (select count(*) from public.months) as months;
```

แก้เฉพาะข้อความในเครื่องหมาย `' '` ของสองบรรทัดที่มีอีเมล กด Run ซ้ำได้ ไม่เพิ่มซ้ำ ต้องได้ 2, 2, 2, 1

### เปิดล็อกอินด้วย Google

1. Supabase: **Authentication > Sign In / Providers > Google** คัดลอก **Callback URL** (ลงท้ายด้วย `/auth/v1/callback`) เปิดหน้านี้ค้างไว้
2. [Google Cloud Console](https://console.cloud.google.com/): สร้างโปรเจกต์ แล้วตั้งค่า **Google Auth Platform** เลือก Audience เป็น External และเพิ่มอีเมลของทั้งสองคนใน **Test users**
3. **Clients > Create client** เลือก "Web application" แล้ววาง Callback URL จากข้อ 1 ใน **Authorized redirect URIs**
4. นำ Client ID และ Client secret ไปใส่ในหน้า Supabase จากข้อ 1 เปิด Google แล้วบันทึก ห้ามใส่ secret ในไฟล์ใดๆ ของโปรเจกต์
5. ถ้าจะลองจากเครื่องกับฐานข้อมูลจริง ที่ **Authentication > URL Configuration > Redirect URLs** เพิ่ม `http://localhost:5173/`

ต้องปิด "Allow new users to sign up" ไว้ตามข้อ 1 คนอื่นที่มีบัญชี Google จะได้เข้าไม่ได้

## 4. สร้าง repo บน GitHub

1. **Settings > Emails** (ของบัญชี) เปิด "Keep my email addresses private" และ "Block command line pushes that expose my email" แล้วจดอีเมลที่ลงท้ายด้วย `@users.noreply.github.com`
2. สร้าง repo แบบ **Public** ว่างๆ ไม่ต้องเพิ่ม README, .gitignore หรือ license
3. ใน repo: **Settings > Pages > Source** เลือก "GitHub Actions"
4. ใน repo: **Settings > Secrets and variables > Actions > แท็บ Variables** เพิ่ม 2 ตัว ค่าทั้งสองอยู่ในปุ่ม **Connect** ของโปรเจกต์ Supabase

| Name | Value |
|---|---|
| `VITE_SUPABASE_URL` | Project URL เช่น `https://xxxx.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Publishable key ขึ้นต้นด้วย `sb_publishable_` |

## 5. ส่งโค้ดขึ้น

ตั้งชื่อผู้ commit เฉพาะโปรเจกต์นี้ ชื่อและอีเมลนี้ทุกคนมองเห็น จึงไม่ควรใช้ชื่อจริง

```powershell
git config user.name "ชื่อที่ไม่ใช่ชื่อจริง"
```

```powershell
git config user.email "เลข+ชื่อผู้ใช้@users.noreply.github.com"
```

จากนั้น commit แล้วผูกกับ repo และส่งขึ้น

```powershell
git remote add origin https://github.com/ชื่อผู้ใช้/ชื่อrepo.git
```

```powershell
git push -u origin main
```

ดูผลที่แท็บ **Actions** ของ repo ถ้าผ่านทั้ง 3 งาน เว็บจะอยู่ที่ `https://ชื่อผู้ใช้.github.io/ชื่อrepo/`

## 6. บอก Supabase ว่าเว็บอยู่ที่ไหน

**Authentication > URL Configuration** ใส่ที่อยู่เว็บจากข้อ 5 ทั้งใน Site URL และ Redirect URLs ต้องมี `/` ปิดท้าย ไม่อย่างนั้นล็อกอินด้วย Google แล้วอาจไม่กลับมาที่เว็บ

## 7. ตรวจก่อนใช้จริง

- [ ] ทั้งสองคนล็อกอินด้วย Google จากมือถือได้
- [ ] หน้าต่างไม่ระบุตัวตนเห็นแค่หน้าล็อกอิน
- [ ] เพิ่มบัตรทดลองจากเครื่องหนึ่ง อีกเครื่องสลับกลับมาที่หน้าเว็บแล้วเห็น
- [ ] แท็บ Actions > "Keep the database awake" > Run workflow แล้วผ่าน

อย่าเพิ่งใส่ข้อมูลจริงจนกว่าปุ่มดาวน์โหลด Excel จะเสร็จ (ขั้นที่ 7 ใน CLAUDE.md) เพราะแผนฟรีไม่มีการสำรองข้อมูลอัตโนมัติ

## ปัญหาที่อาจเจอภายหลัง

- **เว็บขึ้นว่าเชื่อมต่อฐานข้อมูลไม่ได้:** โปรเจกต์อาจถูกพัก เข้า Supabase dashboard เลือกโปรเจกต์ แล้วกด Resume project
- **งาน "Keep the database awake" หยุด:** GitHub ปิดเองเมื่อ repo ไม่มีความเคลื่อนไหว 60 วัน เปิดใหม่ได้ที่แท็บ Actions
- **แก้โครงสร้างฐานข้อมูล:** เพิ่มไฟล์ใหม่ใน `supabase/migrations/` แล้วรัน `npx supabase db push --remote` ห้ามแก้ไฟล์ที่ส่งขึ้นไปแล้ว
