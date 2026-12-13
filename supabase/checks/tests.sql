-- =====================================================================
-- tests.sql — ทดสอบพฤติกรรมจริงของสิทธิ์/RLS/trigger ด้วย role anon, authenticated (ไม่ใช่ admin), authenticated (admin), service_role
--
-- ปลอดภัยกับข้อมูลจริง: ทุกอย่างอยู่ใน transaction เดียวและ ROLLBACK ท้ายไฟล์ ไม่มีข้อมูลทดสอบค้าง
-- (ใช้เวลาจองปี 2036 และอีเมล/ไอดีทดสอบ จึงไม่ชนกับคิวจริง)
--
-- วิธีอ่านผล:  ไม่มี error = ผ่านทั้งหมด | มี error ขึ้นต้นด้วย "FAIL ..." = ข้อนั้นไม่ผ่านและหยุดทันที
-- ถ้ารันผ่าน psql จะเห็นบรรทัด NOTICE "PASS ..." ของแต่ละข้อ (SQL Editor อาจไม่แสดง NOTICE)
-- ข้อที่เกี่ยวกับ migration ที่ยังไม่ได้รันจะแสดง "SKIP" ไม่ถือว่าผิด
-- =====================================================================
begin;

select set_config('ms.pkg', (select id::text from public.packages where is_active order by price_thb limit 1), true);
select set_config('ms.t0',  '2036-03-03 03:00:00+00', true);         -- 10:00 เวลาไทย
select set_config('ms.b1',  gen_random_uuid()::text, true);
select set_config('ms.blk', '2036-04-04', true);                     -- วันที่จะปิดรับงานทั้งวัน
select set_config('ms.has3', (to_regclass('public.categories') is not null)::text, true);
select set_config('ms.has4', (to_regclass('public.booking_status_history') is not null)::text, true);
select set_config('ms.has5', coalesce((select (with_check like '%name ~%')::text from pg_policies
                                       where schemaname = 'storage' and tablename = 'objects' and policyname = 'slips_anon_upload'), 'false'), true);

do $$ begin
  if current_setting('ms.pkg', true) is null or current_setting('ms.pkg') = '' then
    raise exception 'FAIL setup: ไม่มีแพ็กเกจที่เปิดใช้งานให้ใช้ทดสอบ';
  end if;
end $$;

-- ปิดรับงานทั้งวัน (ทำด้วยสิทธิ์เจ้าของ เพื่อใช้ทดสอบฝั่งลูกค้า)
insert into public.blocked_dates (blocked_date, reason) values (current_setting('ms.blk')::date, 'tests.sql');

-- ============================ ลูกค้า (anon) ============================
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
declare
  n int; ok boolean;
  v_id uuid := current_setting('ms.b1')::uuid;
  v_t0 timestamptz := current_setting('ms.t0')::timestamptz;
  v_pkg uuid := current_setting('ms.pkg')::uuid;
  i int; v_id2 uuid;
begin
  select count(*) into n from public.packages;
  if n = 0 then raise exception 'FAIL A1: anon อ่านแพ็กเกจที่เปิดใช้งานไม่ได้'; end if;
  raise notice 'PASS A1 anon อ่านแพ็กเกจได้ (% แถว)', n;

  select count(*) into n from public.portfolio_items;
  select count(*) into n from public.blocked_dates;
  raise notice 'PASS A2 anon อ่านผลงานและวันหยุดได้';

  ok := false;
  begin perform 1 from public.bookings limit 1; exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL A3: anon อ่าน bookings ได้'; end if;
  raise notice 'PASS A3 anon อ่าน bookings ไม่ได้';

  insert into public.bookings (id, booking_code, package_id, customer_name, customer_locale, contact_channel, contact_value,
         shoot_date, start_time_utc, end_time_utc, total_price, deposit_amount, currency, payment_method, slip_url, status)
  values (v_id, 'MS-AAAA0001', v_pkg, 'ทดสอบ', 'th', 'LINE', 'tests-sql-contact', current_date, v_t0, v_t0 + interval '5 minutes',
          0, 0, 'THB', 'promptpay', v_id::text || '/slip.webp', 'pending_payment');
  raise notice 'PASS A4 anon จองคิวได้ (insert โดยไม่ใช้ RETURNING)';

  ok := false;
  begin
    v_id2 := gen_random_uuid();
    insert into public.bookings (id, booking_code, package_id, customer_name, customer_locale, contact_channel, contact_value,
           shoot_date, start_time_utc, end_time_utc, total_price, deposit_amount, currency, payment_method, slip_url, status)
    values (v_id2, 'MS-AAAA0002', v_pkg, 'ซ้อน', 'th', 'LINE', 'tests-sql-other', current_date, v_t0, v_t0 + interval '5 minutes',
            0, 0, 'THB', 'promptpay', v_id2::text || '/slip.webp', 'pending_payment');
  exception when exclusion_violation then ok := true;
            when others then raise exception 'FAIL A5: คาดว่า exclusion_violation แต่ได้ %', sqlerrm;
  end;
  if not ok then raise exception 'FAIL A5: จองเวลาซ้อนกันได้'; end if;
  raise notice 'PASS A5 จองเวลาซ้อนกันไม่ได้ (exclusion constraint)';

  ok := false;
  begin
    v_id2 := gen_random_uuid();
    insert into public.bookings (id, booking_code, package_id, customer_name, customer_locale, contact_channel, contact_value,
           shoot_date, start_time_utc, end_time_utc, total_price, deposit_amount, currency, payment_method, slip_url, status)
    values (v_id2, 'MS-AAAA0003', v_pkg, 'ปลอมสถานะ', 'th', 'LINE', 'tests-sql-other', current_date, v_t0 + interval '3 days', v_t0 + interval '3 days 1 hour',
            0, 0, 'THB', 'promptpay', v_id2::text || '/slip.webp', 'confirmed');
  exception when insufficient_privilege then ok := true;
            when others then raise exception 'FAIL A6: คาดว่า RLS ปฏิเสธ แต่ได้ %', sqlerrm;
  end;
  if not ok then raise exception 'FAIL A6: anon สร้างคิวสถานะ confirmed ได้'; end if;
  raise notice 'PASS A6 anon สร้างคิวที่ไม่ใช่ pending_payment ไม่ได้ (RLS)';

  ok := false;
  begin
    v_id2 := gen_random_uuid();
    insert into public.bookings (id, booking_code, package_id, customer_name, customer_locale, contact_channel, contact_value,
           shoot_date, start_time_utc, end_time_utc, total_price, deposit_amount, currency, payment_method, slip_url, status)
    values (v_id2, 'MS-AAAA0004', v_pkg, 'วันปิด', 'th', 'LINE', 'tests-sql-other', current_date,
            current_setting('ms.blk')::date::timestamptz + interval '3 hours', current_setting('ms.blk')::date::timestamptz + interval '4 hours',
            0, 0, 'THB', 'promptpay', v_id2::text || '/slip.webp', 'pending_payment');
  exception when others then
    if sqlerrm like '%slot_blocked%' or sqlerrm like '%invalid_slip_path%' then ok := true; else raise exception 'FAIL A7: ได้ error ที่ไม่คาด: %', sqlerrm; end if;
  end;
  if not ok then raise exception 'FAIL A7: จองวันที่ปิดรับงานได้'; end if;
  raise notice 'PASS A7 วันที่ปิดรับงานจองไม่ได้';

  select count(*) into n from public.get_busy_slots(v_t0 - interval '1 day', v_t0 + interval '1 day');
  if n < 1 then raise exception 'FAIL A8: get_busy_slots ไม่คืนคิวที่เพิ่งจอง'; end if;
  if pg_get_functiondef('public.get_busy_slots(timestamptz,timestamptz)'::regprocedure) like '%93 days%' then
    select count(*) into n from public.get_busy_slots(v_t0 - interval '200 days', v_t0 + interval '200 days');
    if n <> 0 then raise exception 'FAIL A8b: get_busy_slots ควรปฏิเสธช่วงเกิน 93 วัน (ได้ % แถว)', n; end if;
    raise notice 'PASS A8 get_busy_slots ใช้งานได้ และจำกัดช่วงค้นหา 93 วัน';
  else
    raise notice 'PASS A8 get_busy_slots ใช้งานได้ (SKIP การจำกัดช่วง: ยังไม่ได้รัน 0002)';
  end if;

  -- ---- ต้องรัน 0004 ----
  if current_setting('ms.has4') = 'true' then
    ok := false;
    begin
      insert into public.bookings (id, booking_code, package_id, customer_name, customer_locale, contact_channel, contact_value,
             shoot_date, start_time_utc, end_time_utc, total_price, deposit_amount, currency, payment_method, slip_url, status)
      values (gen_random_uuid(), 'MS-AAAA0005', v_pkg, 'path ผิด', 'th', 'LINE', 'tests-sql-other', current_date, v_t0 + interval '4 days', v_t0 + interval '4 days 1 hour',
              0, 0, 'THB', 'promptpay', '../../etc/passwd', 'pending_payment');
    exception when others then
      if sqlerrm = 'invalid_slip_path' then ok := true; else raise exception 'FAIL A9: ได้ error ที่ไม่คาด: %', sqlerrm; end if;
    end;
    if not ok then raise exception 'FAIL A9: anon ระบุ slip_url เองได้'; end if;
    raise notice 'PASS A9 anon ระบุ path สลิปเองไม่ได้';

    -- ไอดีติดต่อเดียวกัน ค้างได้ไม่เกิน 5 (มีแล้ว 1)
    for i in 1..4 loop
      v_id2 := gen_random_uuid();
      insert into public.bookings (id, booking_code, package_id, customer_name, customer_locale, contact_channel, contact_value,
             shoot_date, start_time_utc, end_time_utc, total_price, deposit_amount, currency, payment_method, slip_url, status)
      values (v_id2, 'MS-' || upper(substr(md5(random()::text), 1, 8)), v_pkg, 'สแปม', 'th', 'LINE', 'TESTS-SQL-CONTACT',
              current_date, v_t0 + (i * interval '1 day'), v_t0 + (i * interval '1 day') + interval '1 hour', 0, 0, 'THB', 'promptpay',
              v_id2::text || '/slip.webp', 'pending_payment');
    end loop;
    ok := false;
    begin
      v_id2 := gen_random_uuid();
      insert into public.bookings (id, booking_code, package_id, customer_name, customer_locale, contact_channel, contact_value,
             shoot_date, start_time_utc, end_time_utc, total_price, deposit_amount, currency, payment_method, slip_url, status)
      values (v_id2, 'MS-' || upper(substr(md5(random()::text), 1, 8)), v_pkg, 'สแปม', 'th', 'LINE', 'tests-sql-contact',
              current_date, v_t0 + interval '9 days', v_t0 + interval '9 days 1 hour', 0, 0, 'THB', 'promptpay',
              v_id2::text || '/slip.webp', 'pending_payment');
    exception when others then
      if sqlerrm = 'too_many_pending' then ok := true; else raise exception 'FAIL A10: ได้ error ที่ไม่คาด: %', sqlerrm; end if;
    end;
    if not ok then raise exception 'FAIL A10: จองค้างเกิน 5 คิวด้วยช่องทางติดต่อเดียวกันได้'; end if;
    raise notice 'PASS A10 จำกัดคิวค้างต่อช่องทางติดต่อ';
  else
    raise notice 'SKIP A9-A10 (ยังไม่ได้รัน 0004)';
  end if;

  -- ---- ต้องรัน 0003 ----
  if current_setting('ms.has3') = 'true' then
    select count(*) into n from public.categories;
    perform id, display_name from public.photographers;
    ok := false;
    begin perform user_id from public.photographers limit 1; exception when insufficient_privilege then ok := true; end;
    if not ok then raise exception 'FAIL A11: anon อ่าน photographers.user_id ได้'; end if;
    ok := false;
    begin insert into public.categories (slug, title_th, title_en, title_zh) values ('hack', 'x', 'x', 'x');
    exception when insufficient_privilege then ok := true; end;
    if not ok then raise exception 'FAIL A12: anon เพิ่มหมวดได้'; end if;
    raise notice 'PASS A11-A12 หมวด/ช่างภาพ: anon อ่านได้เฉพาะที่ควร เขียนไม่ได้';
  else
    raise notice 'SKIP A11-A12 (ยังไม่ได้รัน 0003)';
  end if;
end $$;

-- สลิป: anon อัปโหลดได้ อ่านไม่ได้
do $$
declare n int; ok boolean;
begin
  insert into storage.objects (bucket_id, name) values ('payment-slips', current_setting('ms.b1') || '/slip.webp');
  select count(*) into n from storage.objects where bucket_id = 'payment-slips';
  if n <> 0 then raise exception 'FAIL S1: anon เห็นไฟล์ใน payment-slips (% ไฟล์)', n; end if;
  raise notice 'PASS S1 anon อัปโหลดสลิปได้ แต่อ่านไม่ได้';

  if current_setting('ms.has5') = 'true' then
    ok := false;
    begin insert into storage.objects (bucket_id, name) values ('payment-slips', 'evil/shell.php');
    exception when insufficient_privilege then ok := true; end;
    if not ok then raise exception 'FAIL S2: anon อัปโหลดชื่อไฟล์นอกรูปแบบได้ทั้งที่ 0005 ถูกรันแล้ว'; end if;
    raise notice 'PASS S2 อัปโหลดได้เฉพาะ path <uuid>/slip.webp';
  else
    raise notice 'SKIP S2 (ยังไม่ได้รัน 0005)';
  end if;
end $$;

-- ===================== authenticated ที่ไม่ใช่ admin =====================
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a1","app_metadata":{"role":"user"}}', true);

do $$
declare n int; ok boolean;
begin
  select count(*) into n from public.bookings;
  if n <> 0 then raise exception 'FAIL U1: ผู้ใช้ที่ไม่ใช่ admin เห็นคิว (% แถว)', n; end if;
  update public.bookings set status = 'cancelled';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL U2: ผู้ใช้ที่ไม่ใช่ admin แก้คิวได้ (% แถว)', n; end if;
  ok := false;
  begin insert into public.packages (title_th, title_en, title_zh, duration_minutes, price_thb, price_usd) values ('x','x','x',30,1,1);
  exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL U3: ผู้ใช้ที่ไม่ใช่ admin เพิ่มแพ็กเกจได้'; end if;
  raise notice 'PASS U1-U3 ผู้ใช้ที่ล็อกอินแต่ไม่ใช่ admin: เห็น/แก้คิวไม่ได้ เพิ่มแพ็กเกจไม่ได้';
end $$;

-- ============================ admin ============================
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a2","app_metadata":{"role":"admin"}}', true);

do $$
declare n int; ok boolean; v_pid uuid; v_id uuid := current_setting('ms.b1')::uuid; v_cat uuid;
begin
  -- แพ็กเกจ: เพิ่ม/แก้/ปิด/ลบ (ต้องมี GRANT จาก 0001)
  begin
    insert into public.packages (title_th, title_en, title_zh, duration_minutes, price_thb, price_usd, is_active)
    values ('ทดสอบ', 'tests.sql', '測試', 30, 1, 1, false) returning id into v_pid;
  exception when insufficient_privilege then
    raise exception 'FAIL D1: admin เพิ่มแพ็กเกจไม่ได้ (permission denied) — ต้องรัน 0001_fix_table_grants.sql';
  end;
  update public.packages set price_thb = 2 where id = v_pid;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL D2: admin แก้แพ็กเกจไม่ได้'; end if;
  delete from public.packages where id = v_pid;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL D3: admin ลบแพ็กเกจไม่ได้'; end if;
  raise notice 'PASS D1-D3 admin เพิ่ม/แก้/ลบแพ็กเกจได้';

  select count(*) into n from public.bookings where id = v_id;
  if n <> 1 then raise exception 'FAIL D4: admin มองไม่เห็นคิวที่ลูกค้าเพิ่งจอง'; end if;
  update public.bookings set status = 'confirmed' where id = v_id;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL D5: admin เปลี่ยนสถานะ pending -> confirmed ไม่ได้'; end if;
  raise notice 'PASS D4-D5 admin เห็นคิวและยืนยันคิวได้';

  if current_setting('ms.has4') = 'true' then
    ok := false;
    begin update public.bookings set status = 'pending_payment' where id = v_id;
    exception when others then
      if sqlerrm like 'invalid_status_transition%' then ok := true; else raise exception 'FAIL D6: ได้ error ที่ไม่คาด: %', sqlerrm; end if;
    end;
    if not ok then raise exception 'FAIL D6: admin ย้อนสถานะ confirmed -> pending_payment ได้'; end if;

    select count(*) into n from public.booking_status_history where booking_id = v_id;
    if n <> 2 then raise exception 'FAIL D7: ประวัติสถานะควรมี 2 แถว (สร้าง + ยืนยัน) แต่พบ %', n; end if;
    select count(*) into n from public.booking_status_history
      where booking_id = v_id and to_status = 'confirmed' and from_status = 'pending_payment'
        and changed_by = '00000000-0000-0000-0000-0000000000a2';
    if n <> 1 then raise exception 'FAIL D8: ประวัติสถานะไม่บันทึกผู้เปลี่ยน (changed_by)'; end if;
    ok := false;
    begin insert into public.booking_status_history (booking_id, to_status) values (v_id, 'completed');
    exception when insufficient_privilege then ok := true; end;
    if not ok then raise exception 'FAIL D9: ผู้ใช้เขียนประวัติสถานะตรง ๆ ได้'; end if;
    select count(*) into n from public.bookings where id = v_id and updated_at is not null and photographer_id is not null;
    if n <> 1 then raise exception 'FAIL D10: คิวไม่มี photographer_id/updated_at'; end if;
    raise notice 'PASS D6-D10 ลำดับสถานะ + ประวัติสถานะ + ช่างภาพเริ่มต้น ทำงานถูกต้อง';
  else
    raise notice 'SKIP D6-D10 (ยังไม่ได้รัน 0004)';
  end if;

  if current_setting('ms.has3') = 'true' then
    insert into public.categories (slug, title_th, title_en, title_zh) values ('tests-sql-cat', 'ท', 't', '測') returning id into v_cat;
    insert into public.portfolio_items (category_id, image_url) values (v_cat, 'https://example.com/a.webp');
    select count(*) into n from public.portfolio_items where image_url = 'https://example.com/a.webp' and category = 'tests-sql-cat';
    if n <> 1 then raise exception 'FAIL D11: เขียน category_id แล้ว category (text) ไม่ถูกตั้งตาม'; end if;
    insert into public.portfolio_items (category, image_url) values ('Tests SQL New Category', 'https://example.com/b.webp');
    select count(*) into n from public.portfolio_items p join public.categories c on c.id = p.category_id
      where p.image_url = 'https://example.com/b.webp' and c.slug = 'tests-sql-new-category';
    if n <> 1 then raise exception 'FAIL D12: เขียน category (text แบบโค้ดเดิม) แล้ว category_id ไม่ถูกตั้งตาม'; end if;
    raise notice 'PASS D11-D12 category (text เดิม) กับ category_id ไปด้วยกันทั้งสองทิศทาง';
  else
    raise notice 'SKIP D11-D12 (ยังไม่ได้รัน 0003)';
  end if;

  select count(*) into n from storage.objects where bucket_id = 'payment-slips';
  if n < 1 then raise exception 'FAIL S3: admin เห็นสลิปใน bucket ไม่ได้'; end if;
  raise notice 'PASS S3 admin เห็นสลิปใน payment-slips ได้';
end $$;

-- ============================ service_role ============================
reset role;
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
do $$
declare n int;
begin
  begin
    select count(*) into n from public.packages;
    select count(*) into n from public.portfolio_items;
    select count(*) into n from public.bookings;
    select count(*) into n from public.blocked_dates;
  exception when insufficient_privilege then
    raise exception 'FAIL V1: service_role อ่านตารางไม่ได้ (permission denied) — ต้องรัน 0001_fix_table_grants.sql';
  end;
  raise notice 'PASS V1 service_role อ่านตารางหลักได้';
end $$;

reset role;
rollback;
