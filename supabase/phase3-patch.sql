-- Phase 3 patch: ให้ DB เป็นผู้กำหนดราคา/เวลาจบ/วันถ่าย และตรวจ blocked_dates เอง
-- (ไม่เชื่อค่าที่ anon ส่งมาจากเบราว์เซอร์) รันใน SQL Editor หลัง schema.sql
create or replace function public.enforce_booking_integrity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare p public.packages%rowtype;
begin
  select * into p from public.packages where id = new.package_id and is_active = true;
  if not found then raise exception 'invalid_package'; end if;

  if new.start_time_utc <= now() then raise exception 'start_in_past'; end if;

  if (new.payment_method = 'promptpay') <> (new.currency = 'THB') then
    raise exception 'currency_mismatch';  -- PromptPay = THB, PayPal/Wise = USD
  end if;

  new.end_time_utc  := new.start_time_utc + make_interval(mins => p.duration_minutes);
  new.shoot_date    := (new.start_time_utc at time zone 'Asia/Bangkok')::date;
  new.total_price   := case new.currency when 'THB' then p.price_thb else p.price_usd end;
  new.deposit_amount := round(new.total_price * p.deposit_percent / 100.0, 2);

  if exists (
    select 1 from public.blocked_dates b
    where (b.start_time_utc is null and b.blocked_date = new.shoot_date)
       or (b.start_time_utc is not null
           and tstzrange(b.start_time_utc, b.end_time_utc) && tstzrange(new.start_time_utc, new.end_time_utc))
  ) then
    raise exception 'slot_blocked';
  end if;

  return new;
end;
$$;

drop trigger if exists bookings_integrity on public.bookings;
create trigger bookings_integrity
  before insert on public.bookings
  for each row execute function public.enforce_booking_integrity();
