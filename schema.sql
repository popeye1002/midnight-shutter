-- =====================================================================
-- Midnight Shutter - Supabase schema (Phase 1)
-- รันทั้งไฟล์ใน Supabase Dashboard > SQL Editor
-- เวลาทั้งหมดเก็บเป็น UTC (timestamptz) แสดงผลฝั่งเว็บเป็น Asia/Bangkok
-- =====================================================================

create extension if not exists "pgcrypto";
create extension if not exists "btree_gist";   -- สำหรับ exclusion constraint กันจองชนกัน

-- ---------------------------------------------------------------------
-- 0) Admin check
-- ใช้ app_metadata.role = 'admin' (ผู้ใช้แก้เองไม่ได้ ต่างจาก user_metadata)
-- วิธีตั้ง admin: ดูคำสั่งท้ายไฟล์
-- ---------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false);
$$;

-- ---------------------------------------------------------------------
-- 1) packages
-- ---------------------------------------------------------------------
create table public.packages (
  id               uuid primary key default gen_random_uuid(),
  title_th         text not null,
  title_en         text not null,
  title_zh         text not null,
  description_th   text,
  description_en   text,
  description_zh   text,
  duration_minutes integer not null check (duration_minutes > 0),
  price_thb        numeric(10,2) not null check (price_thb >= 0),
  price_usd        numeric(10,2) not null check (price_usd >= 0),
  deposit_percent  integer not null default 30 check (deposit_percent between 0 and 100),
  is_active        boolean not null default true,
  created_at       timestamptz not null default now()
);

alter table public.packages enable row level security;

create policy "packages_public_read_active"
  on public.packages for select
  to anon, authenticated
  using (is_active = true);

-- Admin เห็นทุกรายการ (รวมที่ปิดใช้งาน)
create policy "packages_admin_read_all"
  on public.packages for select
  to authenticated
  using (public.is_admin());

create policy "packages_admin_insert"
  on public.packages for insert
  to authenticated
  with check (public.is_admin());

create policy "packages_admin_update"
  on public.packages for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "packages_admin_delete"
  on public.packages for delete
  to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------
-- 2) portfolio_items
-- ---------------------------------------------------------------------
create table public.portfolio_items (
  id            uuid primary key default gen_random_uuid(),
  category      text not null,   -- เช่น thai-costume, portrait, graduation, promotion
  title_th      text,
  title_en      text,
  title_zh      text,
  image_url     text not null,
  display_order integer not null default 0,
  is_featured   boolean not null default false,
  created_at    timestamptz not null default now()
);

create index portfolio_items_category_order_idx
  on public.portfolio_items (category, display_order);

alter table public.portfolio_items enable row level security;

create policy "portfolio_public_read"
  on public.portfolio_items for select
  to anon, authenticated
  using (true);

create policy "portfolio_admin_insert"
  on public.portfolio_items for insert
  to authenticated
  with check (public.is_admin());

create policy "portfolio_admin_update"
  on public.portfolio_items for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "portfolio_admin_delete"
  on public.portfolio_items for delete
  to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------
-- 3) bookings
-- ---------------------------------------------------------------------
create table public.bookings (
  id               uuid primary key default gen_random_uuid(),
  booking_code     text not null unique
                   default ('MS-' || upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8))),
  package_id       uuid not null references public.packages(id),
  customer_name    text not null check (char_length(customer_name) between 1 and 120),
  customer_locale  text not null check (customer_locale in ('th','en','zh-Hant')),
  contact_channel  text not null check (contact_channel in ('LINE','IG','WhatsApp','Email')),
  contact_value    text not null check (char_length(contact_value) between 1 and 200),
  location         text,
  shoot_date       date not null,
  start_time_utc   timestamptz not null,
  end_time_utc     timestamptz not null,
  total_price      numeric(10,2) not null check (total_price >= 0),
  deposit_amount   numeric(10,2) not null check (deposit_amount >= 0),
  currency         text not null check (currency in ('THB','USD')),
  payment_method   text not null check (payment_method in ('promptpay','paypal','wise')),
  slip_url         text,         -- path ใน bucket payment-slips (ไม่ใช่ public URL)
  status           text not null default 'pending_payment'
                   check (status in ('pending_payment','confirmed','completed','cancelled')),
  notes            text check (notes is null or char_length(notes) <= 2000),
  created_at       timestamptz not null default now(),
  constraint bookings_time_order check (end_time_utc > start_time_utc),

  -- กันจองเวลาซ้อนกัน (ไม่นับรายการที่ยกเลิก)
  constraint bookings_no_overlap exclude using gist (
    tstzrange(start_time_utc, end_time_utc) with &&
  ) where (status <> 'cancelled')
);

create index bookings_start_idx  on public.bookings (start_time_utc);
create index bookings_status_idx on public.bookings (status);

alter table public.bookings enable row level security;

-- anon: INSERT เท่านั้น และต้องเริ่มที่สถานะ pending_payment เสมอ
-- (ไม่มี policy SELECT/UPDATE/DELETE สำหรับ anon = ถูกปฏิเสธทั้งหมด)
-- หมายเหตุ: ฝั่ง client ห้ามใช้ .select() ต่อท้าย insert เพราะ anon อ่านไม่ได้
create policy "bookings_anon_insert"
  on public.bookings for insert
  to anon
  with check (status = 'pending_payment');

-- Admin จัดการได้ทั้งหมด
create policy "bookings_admin_select"
  on public.bookings for select
  to authenticated
  using (public.is_admin());

create policy "bookings_admin_insert"
  on public.bookings for insert
  to authenticated
  with check (public.is_admin());

create policy "bookings_admin_update"
  on public.bookings for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "bookings_admin_delete"
  on public.bookings for delete
  to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------
-- 3.1) ฟังก์ชันเช็กคิวว่างสำหรับหน้าเว็บ
-- คืนเฉพาะช่วงเวลาที่ถูกจองแล้ว (ไม่มีชื่อ/ช่องทางติดต่อ) เพื่อไม่ต้องเปิด SELECT ให้ anon
-- ---------------------------------------------------------------------
create or replace function public.get_busy_slots(range_start timestamptz, range_end timestamptz)
returns table (start_time_utc timestamptz, end_time_utc timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select b.start_time_utc, b.end_time_utc
  from public.bookings b
  where b.status <> 'cancelled'
    and b.start_time_utc < range_end
    and b.end_time_utc   > range_start;
$$;

revoke all on function public.get_busy_slots(timestamptz, timestamptz) from public;
grant execute on function public.get_busy_slots(timestamptz, timestamptz) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 4) blocked_dates
-- ---------------------------------------------------------------------
create table public.blocked_dates (
  id             uuid primary key default gen_random_uuid(),
  blocked_date   date not null,
  start_time_utc timestamptz,   -- null ทั้งคู่ = ปิดทั้งวัน
  end_time_utc   timestamptz,
  reason         text,
  constraint blocked_time_pair check (
    (start_time_utc is null and end_time_utc is null)
    or (start_time_utc is not null and end_time_utc is not null and end_time_utc > start_time_utc)
  )
);

create index blocked_dates_date_idx on public.blocked_dates (blocked_date);

alter table public.blocked_dates enable row level security;

create policy "blocked_public_read"
  on public.blocked_dates for select
  to anon, authenticated
  using (true);

create policy "blocked_admin_insert"
  on public.blocked_dates for insert
  to authenticated
  with check (public.is_admin());

create policy "blocked_admin_update"
  on public.blocked_dates for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "blocked_admin_delete"
  on public.blocked_dates for delete
  to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------
-- 5) Storage buckets
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('portfolio-images', 'portfolio-images', true,  5242880,
   array['image/webp','image/jpeg','image/png']),
  ('payment-slips',    'payment-slips',    false, 5242880,
   array['image/webp','image/jpeg','image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- portfolio-images: ทุกคนอ่านได้ / เฉพาะ Admin เขียน-แก้-ลบ
create policy "portfolio_img_public_read"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'portfolio-images');

create policy "portfolio_img_admin_insert"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'portfolio-images' and public.is_admin());

create policy "portfolio_img_admin_update"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'portfolio-images' and public.is_admin())
  with check (bucket_id = 'portfolio-images' and public.is_admin());

create policy "portfolio_img_admin_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'portfolio-images' and public.is_admin());

-- payment-slips: Private
-- anon อัปโหลดได้อย่างเดียว (ห้ามอ่าน/แก้/ลบ) / Admin อ่านและลบได้
create policy "slips_anon_upload"
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'payment-slips');

create policy "slips_admin_read"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'payment-slips' and public.is_admin());

create policy "slips_admin_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'payment-slips' and public.is_admin());

-- =====================================================================
-- วิธีตั้งผู้ใช้เป็น Admin (รันหลังสร้างบัญชีใน Authentication > Users แล้ว)
-- และควรปิด "Allow new users to sign up" ใน Authentication > Providers > Email
--
--   update auth.users
--   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
--   where email = 'YOUR_ADMIN_EMAIL';
--
-- แล้ว logout/login ใหม่เพื่อให้ JWT มี role = admin
-- =====================================================================
