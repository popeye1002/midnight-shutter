-- =====================================================================
-- 0002  ดัชนีสำหรับข้อมูลเยอะขึ้น + ปรับฟังก์ชันให้เร็ว/ปลอดภัยขึ้น (ไม่เปลี่ยนพฤติกรรม)
-- รันซ้ำได้ปลอดภัย
-- =====================================================================
begin;

-- FK ที่ยังไม่มีดัชนีรองรับ (Supabase advisor: unindexed_foreign_keys)
create index if not exists bookings_package_id_idx
  on public.bookings (package_id);

-- รายการคิวฝั่ง Admin / แดชบอร์ด: กรองตามสถานะ + เรียงตามเวลา
create index if not exists bookings_status_start_idx
  on public.bookings (status, start_time_utc);
create index if not exists bookings_created_at_idx
  on public.bookings (created_at desc);

-- bookings_status_idx (status อย่างเดียว) ไม่เคยถูกใช้ และถูก bookings_status_start_idx ครอบคลุมแล้ว
drop index if exists public.bookings_status_idx;

-- หน้าแรกเรียง portfolio ตาม display_order อย่างเดียว (ดัชนีเดิมเป็น category, display_order)
create index if not exists portfolio_items_order_idx
  on public.portfolio_items (display_order);

create index if not exists packages_active_price_idx
  on public.packages (price_thb) where is_active;

-- กันปิดวันซ้ำ (ทั้งวัน) — ข้ามพร้อมแจ้งเตือนถ้าข้อมูลเดิมมีซ้ำอยู่
do $$
begin
  if exists (
    select 1 from public.blocked_dates
    where start_time_utc is null
    group by blocked_date having count(*) > 1
  ) then
    raise notice 'ข้าม blocked_dates_whole_day_uidx: มีวันที่ปิดทั้งวันซ้ำกันอยู่ ลบรายการซ้ำก่อนแล้วรันไฟล์นี้ใหม่';
  else
    create unique index if not exists blocked_dates_whole_day_uidx
      on public.blocked_dates (blocked_date) where start_time_utc is null;
  end if;
end $$;

-- is_admin(): ตั้ง search_path ให้ว่าง (advisor: function_search_path_mutable)
-- และห่อ auth.jwt() ด้วย select เพื่อให้ Postgres คำนวณครั้งเดียวต่อคำสั่ง ไม่ใช่ทุกแถว
-- CREATE OR REPLACE คงสิทธิ์ EXECUTE และ policy ที่อ้างอิงอยู่ไว้ทั้งหมด
create or replace function public.is_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin', false);
$$;

-- get_busy_slots(): เขียนใหม่ให้ใช้ดัชนี GiST (bookings_no_overlap) ที่มีอยู่
-- เดิมใช้ start < x and end > y ซึ่ง btree ใช้ช่วยได้ไม่เต็มที่เมื่อตารางโตขึ้น
-- ผลลัพธ์เหมือนเดิม; จำกัดช่วงค้นหาไม่เกิน 93 วัน กันคนนอกดึงตารางคิวทั้งหมดในครั้งเดียว
-- signature เดิม -> สิทธิ์ EXECUTE (anon, authenticated) และโค้ด Next.js ไม่ต้องแก้
create or replace function public.get_busy_slots(range_start timestamptz, range_end timestamptz)
returns table (start_time_utc timestamptz, end_time_utc timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select b.start_time_utc, b.end_time_utc
  from public.bookings b
  where range_end > range_start
    and range_end - range_start <= interval '93 days'
    and b.status <> 'cancelled'
    and tstzrange(b.start_time_utc, b.end_time_utc) && tstzrange(range_start, range_end);
$$;

commit;
