# คู่มือยกระดับ Back-end / Database — Midnight Shutter

## 0. สรุปสิ่งที่ตรวจพบจากฐานข้อมูลจริง (ธ.ค. 2026, อ่านอย่างเดียว)

| # | ความรุนแรง | ปัญหา | แก้ด้วย |
|---|---|---|---|
| 1 | **สูง (กระทบแอปตอนนี้)** | role `authenticated` ไม่มี INSERT/UPDATE/DELETE บน `packages` → Admin เพิ่ม/แก้/เปิดปิด/ลบแพ็กเกจได้ `permission denied` ทั้งที่ RLS ถูกต้อง | 0001 |
| 2 | กลาง | `service_role` ไม่มี SELECT/INSERT/UPDATE/DELETE เลยบนทั้ง 4 ตาราง → Edge Function / cron / webhook ในอนาคตจะใช้ไม่ได้ | 0001 |
| 3 | กลาง | FK `bookings.package_id` ไม่มีดัชนี; `bookings_status_idx` ไม่เคยถูกใช้ | 0002 |
| 4 | กลาง | `get_busy_slots` ใช้เงื่อนไข `<`/`>` ไม่ใช้ดัชนี GiST ที่มี; ไม่จำกัดช่วงค้นหา (คนนอกดึงตารางคิวทั้งหมดได้) | 0002 |
| 5 | ต่ำ | `is_admin()` ไม่ตั้ง `search_path` (advisor WARN) | 0002 |
| 6 | กลาง | ค่า `created_at`, `booking_code`, `slip_url` ที่ anon ส่งมาไม่ถูกตรวจ; ไม่จำกัดจำนวนคิวค้างต่อผู้ติดต่อ (สแปมจองเต็มปฏิทินได้) | 0004 |
| 7 | ต่ำ | anon/authenticated มี TRUNCATE/TRIGGER/REFERENCES (RLS ไม่คุม TRUNCATE) | 0005 |
| 8 | ต่ำ | `enforce_booking_integrity()` ถูกเรียกผ่าน `/rest/v1/rpc` ได้ | 0005 |
| 9 | ต่ำ | policy อัปโหลดสลิปของ anon รับ path อะไรก็ได้ใน bucket | 0005 |
| 10 | ต่ำ | policy อ่านแพ็กเกจซ้ำกัน 2 ตัว | 0005 (ลบตัวซ้ำเฉพาะเมื่อมีตัวหลักอยู่) |
| — | ข้อมูล | `btree_gist` ติดตั้งใน schema `public` (advisor) — **ไม่แนะนำให้ย้าย** เสี่ยงทำ constraint กันจองซ้อนพัง | ไม่แก้ |
| — | Dashboard | เปิด "Leaked password protection" ที่ Authentication > Sign In / Providers (ตั้งค่า ไม่ใช่ SQL) | ทำเอง |

**ที่ตรวจแล้วว่าดีอยู่แล้ว:** RLS เปิดครบทุกตาราง · anon เขียนได้เฉพาะ INSERT `bookings` (pending เท่านั้น) · `payment-slips` เป็น private (anon อัปโหลดอย่างเดียว อ่านไม่ได้) ·
`portfolio-images` เป็น public อ่านอย่างเดียว · constraint กันจองซ้อน `bookings_no_overlap` (GiST EXCLUDE) ทำงานจริง · trigger คำนวณราคา/เวลาจบ/วันถ่ายฝั่ง DB
· ข้อมูลปัจจุบันไม่มีคิวซ้อนกัน

## 1. โครงสร้างข้อมูลที่ขยายได้ (หลังรัน 0003-0004)

```
categories (หมวดงาน)  <──  portfolio_items.category_id , packages.category_id   (nullable)
photographers (ช่างภาพ) <── bookings.photographer_id (NOT NULL, ค่าเริ่มต้น = ช่างหลัก) , blocked_dates.photographer_id (null = ปิดทุกคน)
studios (สตูดิโอ)      <──  bookings.studio_id (nullable)
bookings ──> booking_status_history (trigger เขียนอัตโนมัติ, admin อ่านได้อย่างเดียว)
```
* คอลัมน์ `portfolio_items.category` (text) **ยังอยู่และยังใช้ได้** — trigger `sync_portfolio_category` ทำให้ `category` กับ `category_id` ตรงกันทั้งสองทิศ
  จึงย้ายโค้ดทีละหน้าได้ ไม่ต้องแก้พร้อมกันทั้งหมด (หมวดภาษาไทยที่ slug เป็นภาษาอังกฤษไม่ได้ จะรวมอยู่ใน category `misc` — ปรับชื่อ/แยกหมวดได้ภายหลังในตาราง `categories`)
* ลำดับสถานะที่ DB บังคับ (ตรงกับปุ่มใน BookingManager พอดี): `pending_payment → confirmed | cancelled`, `confirmed → completed | cancelled`, `completed/cancelled` = จบ
  (รันจาก SQL Editor หรือ service_role แก้ได้อิสระ เผื่อแก้ข้อมูลผิดพลาด)
* กันจองซ้อน: เดิมมี constraint ระดับ "ทั้งระบบ" (ช่างคนเดียว) ยังคงไว้ + เพิ่ม constraint รายช่างภาพ `bookings_no_overlap_per_photographer`
  เมื่อรับช่างคนที่ 2 จริง ให้ `alter table public.bookings drop constraint bookings_no_overlap;` (ทำทีหลัง ไม่ต้องรีบ)

## 2. ขั้นตอนทีละขั้น (ทำทีละขั้น ทดสอบ แล้วค่อยไปต่อ)

**ก่อนเริ่ม:** สำรองข้อมูล (Dashboard > Database > Backups หรือ `pg_dump`) → รัน `checks/audit.sql` เก็บผลไว้เทียบ

### ขั้น 1 — รัน 0001 (แก้ permission denied ของแพ็กเกจ)
* โค้ด Next.js: **ไม่ต้องแก้**
* ทดสอบ: Admin > แพ็กเกจ → เพิ่มแพ็กเกจใหม่, แก้ราคา, เปิด/ปิด, ลบ ต้องสำเร็จทั้งหมด · หน้า `/th` ยังเห็นแพ็กเกจเหมือนเดิม · รัน `tests.sql` (ข้อ D1-D3, V1 ต้อง PASS)

### ขั้น 2 — รัน 0002 (ดัชนี + ฟังก์ชัน)
* โค้ด: ไม่ต้องแก้ (ลายเซ็นของ `get_busy_slots` เหมือนเดิม; ฟอร์มจองขอทีละ 1 วัน ซึ่งอยู่ในเพดาน 93 วัน)
* ทดสอบ: หน้า `/th/book` → เลือกแพ็กเกจ → เลือกวันที่มีคิว/วันที่ปิด → ช่วงเวลาที่ชนต้องกดเลือกไม่ได้เหมือนเดิม · Admin ล็อกอิน/ออกได้ปกติ (ทดสอบ `is_admin()`)
* ถ้ามีข้อความ "ข้าม blocked_dates_whole_day_uidx" ใน Notices = มีวันปิดทั้งวันซ้ำ ลบแถวซ้ำใน Admin > วันหยุด แล้วรันไฟล์ซ้ำ

### ขั้น 3 — รัน 0003 (ตารางหมวด/ช่าง/สตูดิโอ)
* โค้ด: ยังไม่ต้องแก้ ระบบเดิมทำงานต่อได้ (พิสูจน์ใน `tests.sql` ข้อ D11-D12)
* ทดสอบ: Admin > ผลงาน → อัปโหลดรูปใหม่ (ลองหมวดภาษาอังกฤษและภาษาไทย) · หน้าแรกเห็นแกลเลอรีเหมือนเดิม · `select slug from categories;` เห็นหมวดครบ

### ขั้น 4 — รัน 0004 (ประวัติสถานะ + กฎคิว)
* โค้ด: ไม่บังคับ แต่แนะนำแก้ข้อความ error ตามหัวข้อ 3.1
* ทดสอบ: จองคิวทดสอบจากหน้าเว็บจริง → Admin ยืนยัน → เสร็จสิ้น · `select * from booking_status_history order by changed_at desc;` ต้องเห็นแถว `null→pending_payment`, `pending_payment→confirmed`, `confirmed→completed` พร้อม `changed_by` ·
  จองซ้ำช่วงเวลาเดิมต้องถูกปฏิเสธเหมือนเดิม · `tests.sql` ต้อง PASS ทุกข้อ

### ขั้น 5 (ทางเลือก) — รัน 0005
* ทดสอบหลังรัน: จองคิวพร้อมแนบสลิปจากหน้าเว็บต้องสำเร็จ (path `<uuid>/slip.webp` ตรงกับที่ BookingForm ใช้อยู่แล้ว) · Admin ดูสลิปได้ · `audit.sql` ไม่มี FAIL
* ย้อนกลับ: ดูคำสั่งท้ายไฟล์ 0005

## 3. จุดที่ควรปรับในโค้ด Next.js (ทำทีหลัง DB ได้ ทีละข้อ ไม่เร่ง)

### 3.1 แปลง error ใหม่จาก trigger เป็นข้อความที่เข้าใจได้ (`components/booking/BookingForm.tsx`)
ตอนนี้ error ที่ไม่รู้จักจะไปตกที่ `errors.generic` (ยังใช้งานได้) แนะนำเพิ่ม:
```ts
if (insErr.code === "23P01" || /slot_blocked|start_in_past/.test(insErr.message)) {
  setError(t("errors.slotTaken")); setReload((n) => n + 1);
} else if (/too_many_pending/.test(insErr.message)) {
  setError(t("errors.tooManyPending"));      // เพิ่ม key ใน th/en/zh-Hant.json
} else { setError(t("errors.generic")); }
```
ข้อความตัวอย่าง (th): "มีคิวที่รอตรวจสอบการชำระเงินกับช่องทางติดต่อนี้เกินจำนวนที่กำหนด กรุณารอทีมงานตรวจสอบ หรือติดต่อเราทาง LINE"
**ห้าม**แก้ `booking_code` / path สลิป ให้ต่างจากรูปแบบเดิม (`MS-` + 8 ตัวอักษร hex พิมพ์ใหญ่ และ `${id}/slip.webp`) เพราะ DB ตรวจแล้ว

### 3.2 หน้า Admin คิวงาน — แบ่งหน้า (`app/admin/dashboard/bookings/page.tsx`)
ตอนนี้ `select("*")` ดึงทุกคิว พอคิวเป็นหลักพันจะช้า → ใช้ `.range(from, to)` (หน้าละ 50) + กรอง `status` ที่ฝั่ง query (ดัชนี `bookings_status_start_idx` / `bookings_created_at_idx` รองรับแล้ว)
และเลือกเฉพาะคอลัมน์ที่ใช้แทน `*`

### 3.3 หน้า Admin: แสดงประวัติสถานะ (ใหม่ ไม่บังคับ)
`supabase.from("booking_status_history").select("*").eq("booking_id", id).order("changed_at")` — admin อ่านได้เท่านั้น (RLS)

### 3.4 หน้าสาธารณะรองรับทราฟฟิก (`app/[locale]/page.tsx`)
หน้าแรกใช้ `createClient()` แบบอ่าน cookies ทำให้เป็น dynamic ทุกคำขอ แนะนำเพิ่ม client แบบไม่มี cookie (anon key) สำหรับดึง `packages` / `portfolio_items` / `categories`
แล้วใช้ `export const revalidate = 300` (หรือ `unstable_cache` + `revalidateTag('portfolio')` เมื่อ Admin อัปเดต) — ข้อมูลเหล่านี้เป็นสาธารณะอยู่แล้ว ไม่มีข้อมูลต่อผู้ใช้
**ทำเมื่อมีทราฟฟิกจริงแล้วเท่านั้น** และทดสอบว่าหลัง Admin แก้แพ็กเกจ หน้าเว็บอัปเดตภายในเวลาที่ตั้งไว้

### 3.5 ฟอร์มหมวดผลงานเป็น dropdown (`components/admin/PortfolioManager.tsx`)
โหลด `categories` (is_active) มาทำ dropdown แล้วส่ง `category_id` แทนพิมพ์ข้อความเอง (trigger เติม `category` text ให้เอง) — ลดปัญหาพิมพ์หมวดผิด/ซ้ำ
และใช้ `title_th/en/zh` ของ category แสดงชื่อหมวด 3 ภาษา

### 3.6 Types (`src/lib/database.ts`)
เพิ่ม type `Category`, `Studio`, `Photographer`, `BookingStatusHistory` และฟิลด์ใหม่ (`category_id`, `photographer_id`, `studio_id`, `updated_at`) — หรือสร้างอัตโนมัติด้วย `supabase gen types typescript`

### 3.7 เมื่อเพิ่มช่างภาพคนที่ 2 (อนาคต)
ฟอร์มจองส่ง `photographer_id` (หรือปล่อยว่าง = ช่างหลัก) → `get_busy_slots` ต้องรับ `photographer_id` เพิ่ม **ให้ทำเป็นฟังก์ชันชื่อใหม่** (เช่น `get_busy_slots_v2`) อย่าเพิ่ม overload ชื่อเดิม เพราะ PostgREST จะสับสนเลือกฟังก์ชันไม่ได้ ·
แล้วค่อยลบ `bookings_no_overlap` ตัวเดิม

## 4. การดูแลเมื่อข้อมูลโต (ยังไม่ต้องทำตอนนี้)
* `audit.sql` ข้อ "สลิปกำพร้า" — ลูกค้าอัปโหลดสลิปสำเร็จแต่บันทึกคิวไม่สำเร็จ จะเหลือไฟล์ค้างใน bucket · ตรวจเดือนละครั้ง แล้วลบจาก Dashboard > Storage
* `booking_status_history` โตตามจำนวนคิว (~2-4 แถวต่อคิว) แทบไม่เป็นภาระจนหลักล้านแถว · ถ้าถึงตอนนั้นค่อยพิจารณา partition ตามเดือน
* backfill ครั้งใหญ่ในอนาคต (อัปเดตหลายหมื่นแถว) ให้แบ่งชุดละ ~10,000 แถว เพื่อไม่ล็อกตารางนาน
* ตารางใหม่ทุกตารางที่สร้างเองต้อง `GRANT` ให้ anon/authenticated/service_role ด้วยตัวเอง (project นี้ default ให้แค่ TRUNCATE/REFERENCES/TRIGGER) — ดูตัวอย่างใน 0003 แล้วรัน `audit.sql` ยืนยัน

## 5. การทดสอบอัตโนมัติ
รัน `checks/tests.sql` ใน SQL Editor ได้ทุกเมื่อ (rollback ท้ายไฟล์ ไม่ทิ้งข้อมูล ใช้วันที่ปี 2036 ไม่ชนคิวจริง) — ครอบคลุม: anon อ่าน/จอง, จองซ้อน, วันปิด, สถานะต้องเป็น pending,
ผู้ใช้ทั่วไปไม่ใช่ admin, admin จัดการแพ็กเกจ/คิว, ลำดับสถานะ, ประวัติสถานะ, สลิป private, service_role
**หมายเหตุ:** ทดสอบกับ Postgres 16 จำลองสภาพ Supabase (role/JWT/storage จำลอง) ทั้งฐานเปล่าและฐานที่มีคิวเดิม — ยังไม่ได้รันบน project จริง
ให้รันผ่าน SQL Editor ของคุณเองหลังแต่ละขั้น
