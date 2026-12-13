-- =====================================================================
-- 0007: แพ็กเกจตาม Source of Truth + จำนวนคน + สถานะ "ส่งงานแล้ว"
-- - additive / idempotent: รันซ้ำได้, ไม่แตะ GRANT / RLS / policy เดิม
-- - ราคา/มัดจำยังคำนวณที่ฐานข้อมูลเสมอ (ลูกค้าและแอดมินแก้ตัวเลขเองไม่ได้)
-- =====================================================================
begin;

-- ---------- packages: ประเภทงาน + ค่าคนเพิ่ม ----------
alter table public.packages
  add column if not exists service_type     text,
  add column if not exists base_people      integer       not null default 2,
  add column if not exists extra_person_thb numeric(10,2) not null default 0,
  add column if not exists extra_person_usd numeric(10,2) not null default 0,
  add column if not exists sort_order       integer       not null default 0;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'packages_service_type_check') then
    alter table public.packages add constraint packages_service_type_check
      check (service_type is null or service_type in ('costume', 'graduation', 'ordination'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'packages_people_extra_check') then
    alter table public.packages add constraint packages_people_extra_check
      check (base_people >= 1 and extra_person_thb >= 0 and extra_person_usd >= 0);
  end if;
end $$;

-- ---------- bookings: จำนวนคน ----------
alter table public.bookings add column if not exists people_count integer not null default 2;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'bookings_people_count_check') then
    alter table public.bookings add constraint bookings_people_count_check check (people_count between 1 and 30);
  end if;
end $$;

-- ---------- สถานะ: เพิ่ม delivered (ส่งงานแล้ว) ----------
alter table public.bookings drop constraint if exists bookings_status_check;
alter table public.bookings add constraint bookings_status_check
  check (status in ('pending_payment', 'confirmed', 'completed', 'delivered', 'cancelled'));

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
       ('confirmed', 'completed'),       ('confirmed', 'cancelled'),
       ('completed', 'delivered')) then
    return new;
  end if;
  raise exception 'invalid_status_transition: % -> %', old.status, new.status;
end;
$$;

-- ---------- ราคา: ราคาแพ็กเกจ + คนที่เกิน base_people x ค่าคนเพิ่ม ----------
create or replace function public.booking_total(p public.packages, p_currency text, p_people integer)
returns numeric
language sql
immutable
set search_path = public
as $$
  select case p_currency
           when 'THB' then p.price_thb + greatest(coalesce(p_people, p.base_people) - p.base_people, 0) * p.extra_person_thb
           else            p.price_usd + greatest(coalesce(p_people, p.base_people) - p.base_people, 0) * p.extra_person_usd
         end;
$$;

-- ตรวจคิวตอนสร้าง (แทนเวอร์ชัน 0004: เหมือนเดิมทุกข้อ ต่างแค่บรรทัดคำนวณราคาใช้ booking_total)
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
    raise exception 'currency_mismatch';
  end if;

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

  if v_is_anon then
    new.created_at := now();
    if new.booking_code !~ '^MS-[0-9A-F]{8}$' then raise exception 'invalid_booking_code'; end if;
    if new.slip_url is distinct from (new.id::text || '/slip.webp') then raise exception 'invalid_slip_path'; end if;
  end if;

  select count(*) into v_pending
  from public.bookings
  where status = 'pending_payment'
    and start_time_utc > now()
    and lower(contact_value) = lower(new.contact_value);
  if v_pending >= 5 then raise exception 'too_many_pending'; end if;

  new.end_time_utc   := new.start_time_utc + make_interval(mins => p.duration_minutes);
  new.shoot_date     := (new.start_time_utc at time zone 'Asia/Bangkok')::date;
  new.total_price    := public.booking_total(p, new.currency, new.people_count);
  new.deposit_amount := round(new.total_price * p.deposit_percent / 100.0, 2);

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

-- แอดมินแก้คิว (เปลี่ยนแพ็กเกจ/จำนวนคน/เวลา/สกุลเงิน) -> คำนวณเวลาสิ้นสุด ราคา มัดจำใหม่เสมอ
create or replace function public.recalc_booking_on_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.packages%rowtype;
begin
  if (new.package_id, new.people_count, new.currency, new.start_time_utc)
     is not distinct from (old.package_id, old.people_count, old.currency, old.start_time_utc) then
    return new;
  end if;
  select * into p from public.packages where id = new.package_id;
  if not found then raise exception 'invalid_package'; end if;
  if (new.payment_method = 'promptpay') <> (new.currency = 'THB') then
    raise exception 'currency_mismatch';
  end if;
  new.end_time_utc   := new.start_time_utc + make_interval(mins => p.duration_minutes);
  new.shoot_date     := (new.start_time_utc at time zone 'Asia/Bangkok')::date;
  new.total_price    := public.booking_total(p, new.currency, new.people_count);
  new.deposit_amount := round(new.total_price * p.deposit_percent / 100.0, 2);
  return new;
end;
$$;

drop trigger if exists bookings_recalc_on_update on public.bookings;
create trigger bookings_recalc_on_update
  before update of package_id, people_count, currency, start_time_utc, payment_method on public.bookings
  for each row execute function public.recalc_booking_on_update();

-- ---------- ข้อมูลแพ็กเกจ ----------
-- ปิด (ไม่ลบ) แพ็กเกจที่ไม่มีประเภท เช่น Basic / Standard / Premium เดิม เพื่อให้คิวเก่ายังอ้างอิงได้
update public.packages set is_active = false where service_type is null and is_active;

-- 6 แพ็กเกจใหม่ (USD = บาท / 33 ปัดขึ้น) มัดจำ 10%; ใส่เฉพาะที่ยังไม่มี
insert into public.packages
  (service_type, duration_minutes, price_thb, price_usd, deposit_percent, base_people, extra_person_thb, extra_person_usd, sort_order, is_active,
   title_th, title_en, title_zh, title_ko, title_ja, description_th, description_en, description_zh, description_ko, description_ja)
select v.* from (values
  ('costume',    30,  1000, 31,  10, 2, 200, 7, 10, true,
   'ชุดไทย / ชุดนักเรียน / ชุดนอก · ครึ่งชั่วโมง', 'Thai costume / School uniform / Casual · 30 min', '泰服／學生制服／便服 · 30 分鐘', '태국 전통의상 / 교복 / 사복 · 30분', 'タイ衣装／制服／私服 · 30 分',
   '1–2 คน คนที่ 3 ขึ้นไปเพิ่มคนละ 200 บาท', '1–2 people; from the 3rd person +฿200 each', '1–2 人，第 3 人起每人加 ฿200', '1–2명, 3번째 사람부터 1인당 +฿200', '1–2 名、3 人目から 1 名につき +฿200'),
  ('costume',    60,  1500, 46,  10, 2, 200, 7, 20, true,
   'ชุดไทย / ชุดนักเรียน / ชุดนอก · 1 ชั่วโมง', 'Thai costume / School uniform / Casual · 1 hour', '泰服／學生制服／便服 · 1 小時', '태국 전통의상 / 교복 / 사복 · 1시간', 'タイ衣装／制服／私服 · 1 時間',
   '1–2 คน คนที่ 3 ขึ้นไปเพิ่มคนละ 200 บาท', '1–2 people; from the 3rd person +฿200 each', '1–2 人，第 3 人起每人加 ฿200', '1–2명, 3번째 사람부터 1인당 +฿200', '1–2 名、3 人目から 1 名につき +฿200'),
  ('graduation', 240, 3500, 107, 10, 2, 0, 0, 30, true,
   'รับปริญญา · ครึ่งวัน', 'Graduation · Half day', '畢業典禮 · 半天', '졸업식 · 반나절', '卒業式 · 半日', null, null, null, null, null),
  ('graduation', 480, 5000, 152, 10, 2, 0, 0, 40, true,
   'รับปริญญา · เต็มวัน', 'Graduation · Full day', '畢業典禮 · 全天', '졸업식 · 하루', '卒業式 · 1 日', null, null, null, null, null),
  ('ordination', 240, 5000, 152, 10, 2, 0, 0, 50, true,
   'งานบวช · ครึ่งวัน', 'Ordination · Half day', '剃度典禮 · 半天', '출가식 · 반나절', '出家式 · 半日', null, null, null, null, null),
  ('ordination', 480, 9000, 273, 10, 2, 0, 0, 60, true,
   'งานบวช · เต็มวัน', 'Ordination · Full day', '剃度典禮 · 全天', '출가식 · 하루', '出家式 · 1 日', null, null, null, null, null)
) as v(service_type, duration_minutes, price_thb, price_usd, deposit_percent, base_people, extra_person_thb, extra_person_usd, sort_order, is_active,
       title_th, title_en, title_zh, title_ko, title_ja, description_th, description_en, description_zh, description_ko, description_ja)
where not exists (
  select 1 from public.packages x where x.service_type = v.service_type and x.duration_minutes = v.duration_minutes
);

commit;
