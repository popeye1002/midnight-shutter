-- =====================================================================
-- 0004  คิวงาน: ประวัติสถานะ, ลำดับสถานะที่อนุญาต, กันจองซ้อนรายช่างภาพ, ตรวจข้อมูลที่ anon ส่งมาเข้มขึ้น
-- ต้องรัน 0003 มาก่อน  |  รันซ้ำได้ปลอดภัย
-- โค้ด Next.js เดิมใช้ได้โดยไม่ต้องแก้ (ฟอร์มจองไม่ต้องส่ง photographer_id; trigger ใส่ช่างภาพหลักให้)
-- =====================================================================
begin;

-- ---------- updated_at ----------
alter table public.bookings add column if not exists updated_at timestamptz not null default now();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists bookings_set_updated_at on public.bookings;
create trigger bookings_set_updated_at
  before update on public.bookings
  for each row execute function public.set_updated_at();

-- ---------- ประวัติการเปลี่ยนสถานะ ----------
create table if not exists public.booking_status_history (
  id               bigint generated always as identity primary key,
  booking_id       uuid not null references public.bookings (id) on delete cascade,
  from_status      text,
  to_status        text not null,
  changed_by       uuid,                       -- auth.uid() ของ admin (null = ระบบ/ลูกค้า)
  changed_by_role  text,
  changed_at       timestamptz not null default now(),
  note             text
);
create index if not exists booking_status_history_booking_idx
  on public.booking_status_history (booking_id, changed_at desc);
create index if not exists booking_status_history_changed_at_idx
  on public.booking_status_history (changed_at desc);

revoke all on public.booking_status_history from anon, authenticated;
grant select on public.booking_status_history to authenticated;     -- อ่านอย่างเดียว (RLS: admin เท่านั้น)
grant select, insert on public.booking_status_history to service_role;

alter table public.booking_status_history enable row level security;
drop policy if exists booking_status_history_admin_read on public.booking_status_history;
create policy booking_status_history_admin_read on public.booking_status_history
  for select to authenticated using ((select public.is_admin()));
-- ไม่มี policy INSERT/UPDATE/DELETE สำหรับผู้ใช้: เขียนได้จาก trigger (security definer) เท่านั้น

create or replace function public.log_booking_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.booking_status_history (booking_id, from_status, to_status, changed_by, changed_by_role)
    values (new.id, null, new.status, (select auth.uid()), coalesce((select auth.jwt()) ->> 'role', 'system'));
  elsif new.status is distinct from old.status then
    insert into public.booking_status_history (booking_id, from_status, to_status, changed_by, changed_by_role)
    values (new.id, old.status, new.status, (select auth.uid()), coalesce((select auth.jwt()) ->> 'role', 'system'));
  end if;
  return null;
end;
$$;

drop trigger if exists bookings_log_status on public.bookings;
create trigger bookings_log_status
  after insert or update of status on public.bookings
  for each row execute function public.log_booking_status();

-- เติมประวัติเริ่มต้นให้คิวที่มีอยู่แล้ว (ครั้งเดียว: เฉพาะคิวที่ยังไม่มีประวัติ)
insert into public.booking_status_history (booking_id, from_status, to_status, changed_by_role, changed_at, note)
select b.id, null, b.status, 'backfill', b.created_at, 'สร้างจากข้อมูลเดิมตอนเริ่มเก็บประวัติ'
from public.bookings b
where not exists (select 1 from public.booking_status_history h where h.booking_id = b.id);

-- ---------- ลำดับสถานะที่อนุญาต ----------
-- pending_payment -> confirmed | cancelled ;  confirmed -> completed | cancelled ;  completed/cancelled = จบ
-- ผ่านเสมอเมื่อรันจาก SQL Editor (ไม่มี JWT) หรือ service_role (งานแก้ไขโดยเจ้าของระบบ)
create or replace function public.enforce_booking_status_flow()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_role text := coalesce((select auth.jwt()) ->> 'role', '');
begin
  if new.status is not distinct from old.status then
    return new;
  end if;
  if v_role in ('', 'service_role') then
    return new;
  end if;
  if (old.status, new.status) in (
       ('pending_payment', 'confirmed'), ('pending_payment', 'cancelled'),
       ('confirmed', 'completed'),       ('confirmed', 'cancelled')) then
    return new;
  end if;
  raise exception 'invalid_status_transition: % -> %', old.status, new.status;
end;
$$;

drop trigger if exists bookings_status_flow on public.bookings;
create trigger bookings_status_flow
  before update of status on public.bookings
  for each row execute function public.enforce_booking_status_flow();

-- ---------- ตรวจข้อมูลก่อนบันทึกคิว (แทนฟังก์ชันเดิมของ phase3-patch; trigger bookings_integrity เดิมยังใช้ต่อ) ----------
create or replace function public.enforce_booking_integrity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  p          public.packages%rowtype;
  v_is_anon  boolean := coalesce(current_setting('role', true), '') = 'anon';
  v_pending  integer;
begin
  select * into p from public.packages where id = new.package_id and is_active = true;
  if not found then raise exception 'invalid_package'; end if;

  if new.start_time_utc <= now() then raise exception 'start_in_past'; end if;

  if (new.payment_method = 'promptpay') <> (new.currency = 'THB') then
    raise exception 'currency_mismatch';  -- PromptPay = THB, PayPal/Wise = USD
  end if;

  -- ช่างภาพ: ไม่ระบุ = ช่างภาพหลัก
  if new.photographer_id is null then
    select id into new.photographer_id from public.photographers where is_default and is_active limit 1;
    if new.photographer_id is null then raise exception 'no_default_photographer'; end if;
  elsif not exists (select 1 from public.photographers where id = new.photographer_id and is_active) then
    raise exception 'invalid_photographer';
  end if;

  if new.studio_id is not null
     and not exists (select 1 from public.studios where id = new.studio_id and is_active) then
    raise exception 'invalid_studio';
  end if;

  -- ฟิลด์ที่ลูกค้า (anon) ควบคุมไม่ได้
  if v_is_anon then
    new.created_at := now();
    if new.booking_code !~ '^MS-[0-9A-F]{8}$' then raise exception 'invalid_booking_code'; end if;
    if new.slip_url is distinct from (new.id::text || '/slip.webp') then raise exception 'invalid_slip_path'; end if;
  end if;

  -- กันสแปมจองค้างคิว: ช่องทางติดต่อเดียวกันมีคิวรอตรวจสอบในอนาคตได้ไม่เกิน 5
  select count(*) into v_pending
  from public.bookings
  where status = 'pending_payment'
    and start_time_utc > now()
    and lower(contact_value) = lower(new.contact_value);
  if v_pending >= 5 then raise exception 'too_many_pending'; end if;

  -- ราคา/เวลา/วันที่ ให้ฐานข้อมูลเป็นผู้กำหนดเสมอ
  new.end_time_utc   := new.start_time_utc + make_interval(mins => p.duration_minutes);
  new.shoot_date     := (new.start_time_utc at time zone 'Asia/Bangkok')::date;
  new.total_price    := case new.currency when 'THB' then p.price_thb else p.price_usd end;
  new.deposit_amount := round(new.total_price * p.deposit_percent / 100.0, 2);

  -- วัน/ช่วงเวลาที่ปิดรับงาน (ปิดทุกคน = photographer_id null, หรือปิดเฉพาะช่างภาพคนนี้)
  if exists (
    select 1 from public.blocked_dates b
    where (b.photographer_id is null or b.photographer_id = new.photographer_id)
      and ( (b.start_time_utc is null and b.blocked_date = new.shoot_date)
         or (b.start_time_utc is not null
             and tstzrange(b.start_time_utc, b.end_time_utc) && tstzrange(new.start_time_utc, new.end_time_utc)) )
  ) then
    raise exception 'slot_blocked';
  end if;

  return new;
end;
$$;

-- เผื่อ trigger เดิมหาย (ปกติมีอยู่แล้วจาก phase3-patch.sql)
drop trigger if exists bookings_integrity on public.bookings;
create trigger bookings_integrity
  before insert on public.bookings
  for each row execute function public.enforce_booking_integrity();

create index if not exists bookings_pending_contact_idx
  on public.bookings (lower(contact_value)) where status = 'pending_payment';

-- ---------- กันจองซ้อนรายช่างภาพ ----------
-- ตอนนี้มีช่างภาพคนเดียว จึงทำงานเหมือน bookings_no_overlap เดิม (ยังคงไว้ทั้งสองตัว)
-- เมื่อเปิดรับหลายช่างภาพจริง ให้ลบตัวเดิมด้วย:
--   alter table public.bookings drop constraint bookings_no_overlap;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'bookings_no_overlap_per_photographer' and conrelid = 'public.bookings'::regclass
  ) then
    alter table public.bookings
      add constraint bookings_no_overlap_per_photographer
      exclude using gist (photographer_id with =, tstzrange(start_time_utc, end_time_utc) with &&)
      where (status <> 'cancelled');
  end if;
end $$;

alter table public.bookings alter column photographer_id set not null;

commit;
