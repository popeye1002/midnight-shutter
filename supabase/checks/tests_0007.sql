-- tests_0007.sql — ทดสอบ migration 0007 (แพ็กเกจ SoT / จำนวนคน / delivered) — ROLLBACK ท้ายไฟล์
begin;
do $$
declare n int;
begin
  select count(*) into n from public.packages where is_active and service_type is not null and deposit_percent = 10;
  if n <> 6 then raise exception 'FAIL S1: แพ็กเกจใหม่ที่เปิดใช้ต้องมี 6 (ได้ %)', n; end if;
  select count(*) into n from public.packages where is_active and service_type is null;
  if n <> 0 then raise exception 'FAIL S2: ยังมีแพ็กเกจเก่าเปิดอยู่ %', n; end if;
  raise notice 'PASS S1-S2 แพ็กเกจใหม่ 6 รายการ มัดจำ 10%% และปิดแพ็กเกจเก่าแล้ว';
end $$;
select set_config('ms.p30', (select id::text from public.packages where service_type='costume' and duration_minutes=30), true);
select set_config('ms.p60', (select id::text from public.packages where service_type='costume' and duration_minutes=60), true);
select set_config('ms.grad', (select id::text from public.packages where service_type='graduation' and duration_minutes=480), true);

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
declare v_id uuid := gen_random_uuid(); v_id2 uuid := gen_random_uuid(); r record;
begin
  insert into public.bookings (id, booking_code, package_id, customer_name, customer_locale, contact_channel, contact_value,
     shoot_date, start_time_utc, end_time_utc, total_price, deposit_amount, currency, payment_method, slip_url, status, people_count)
  values (v_id, 'MS-0007AAAA', current_setting('ms.p30')::uuid, 't', 'th', 'LINE', 't7-a', current_date,
     '2036-07-01 03:00+00', '2036-07-01 03:30+00', 1, 1, 'THB', 'promptpay', v_id::text || '/slip.webp', 'pending_payment', 4);
  -- legacy client (ไม่ส่ง people_count) + USD
  insert into public.bookings (id, booking_code, package_id, customer_name, customer_locale, contact_channel, contact_value,
     shoot_date, start_time_utc, end_time_utc, total_price, deposit_amount, currency, payment_method, slip_url, status)
  values (v_id2, 'MS-0007BBBB', current_setting('ms.grad')::uuid, 't', 'en', 'LINE', 't7-b', current_date,
     '2036-07-02 01:00+00', '2036-07-02 02:00+00', 0, 0, 'USD', 'paypal', v_id2::text || '/slip.webp', 'pending_payment');
  raise notice 'PASS A1 anon จองได้ทั้งแบบส่งและไม่ส่ง people_count (ลูกค้าเห็นผลลัพธ์ไม่ได้: insert-only)';
end $$;
reset role;
do $$
declare r record;
begin
  select total_price, deposit_amount, end_time_utc into r from public.bookings where booking_code='MS-0007AAAA';
  if r.total_price <> 1400 or r.deposit_amount <> 140 or r.end_time_utc <> '2036-07-01 03:30+00' then raise exception 'FAIL A2: % % %', r.total_price, r.deposit_amount, r.end_time_utc; end if;
  select total_price, deposit_amount, end_time_utc into r from public.bookings where booking_code='MS-0007BBBB';
  if r.total_price <> 152 or r.deposit_amount <> 15.2 or r.end_time_utc <> '2036-07-02 09:00+00' then raise exception 'FAIL A3: % % %', r.total_price, r.deposit_amount, r.end_time_utc; end if;
  raise notice 'PASS A2-A3 ฐานข้อมูลคำนวณ 4 คน = 1,400 / มัดจำ 140, รับปริญญาเต็มวัน USD 152 / 15.20 / 8 ชั่วโมง';
end $$;

-- admin
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a2","app_metadata":{"role":"admin"}}', true);
do $$
declare r record; ok boolean; v_code text;
begin
  update public.bookings set people_count = 3, package_id = current_setting('ms.p60')::uuid where booking_code='MS-0007AAAA';
  select total_price, deposit_amount, end_time_utc into r from public.bookings where booking_code='MS-0007AAAA';
  if r.total_price <> 1700 or r.deposit_amount <> 170 or r.end_time_utc <> '2036-07-01 04:00+00' then raise exception 'FAIL M1: % % %', r.total_price, r.deposit_amount, r.end_time_utc; end if;
  raise notice 'PASS M1 แอดมินแก้แพ็กเกจ/จำนวนคน -> ราคา 1,700 มัดจำ 170 เวลาจบใหม่ คำนวณอัตโนมัติ';

  update public.bookings set total_price = 1 where booking_code='MS-0007AAAA';
  raise notice 'INFO M2 (แก้ total_price ตรงๆ ไม่ผ่าน trigger) ค่า = %', (select total_price from public.bookings where booking_code='MS-0007AAAA');

  update public.bookings set status='confirmed' where booking_code='MS-0007AAAA';
  update public.bookings set status='completed' where booking_code='MS-0007AAAA';
  update public.bookings set status='delivered' where booking_code='MS-0007AAAA';
  raise notice 'PASS M3 สถานะ รอตรวจสลิป -> ยืนยัน -> ถ่ายเสร็จ -> ส่งงานแล้ว';
  ok := false;
  begin update public.bookings set status='pending_payment' where booking_code='MS-0007AAAA'; exception when others then ok := true; end;
  if not ok then raise exception 'FAIL M4: delivered ย้อนกลับได้'; end if;
  ok := false;
  begin update public.bookings set status='delivered' where booking_code='MS-0007BBBB'; exception when others then ok := true; end;
  if not ok then raise exception 'FAIL M5: ข้ามจาก pending ไป delivered ได้'; end if;
  raise notice 'PASS M4-M5 ย้อนสถานะ/ข้ามขั้นไม่ได้';

  insert into public.bookings (package_id, customer_name, customer_locale, contact_channel, contact_value,
     shoot_date, start_time_utc, end_time_utc, total_price, deposit_amount, currency, payment_method, people_count, notes)
  values (current_setting('ms.p30')::uuid, 'Walk-in', 'th', 'LINE', 't7-admin', current_date,
     '2036-07-03 03:00+00', '2036-07-03 03:01+00', 0, 0, 'THB', 'promptpay', 5, 'สร้างโดยแอดมิน')
  returning booking_code into v_code;
  select total_price, deposit_amount, status into r from public.bookings where booking_code = v_code;
  if r.total_price <> 1600 or r.deposit_amount <> 160 or r.status <> 'pending_payment' then raise exception 'FAIL M6: %', r; end if;
  raise notice 'PASS M6 แอดมินสร้างคิวเอง (ไม่มีสลิป) ได้ ราคา 5 คน = 1,600 มัดจำ 160';
end $$;
reset role;
rollback;
