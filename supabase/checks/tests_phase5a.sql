-- =====================================================================
-- tests_phase5a.sql — ทดสอบ migration 0006 (5 ภาษา / หมวด / Hero / Contact)
-- ปลอดภัย: อยู่ใน transaction เดียว และ ROLLBACK ท้ายไฟล์
-- ดูผลที่ NOTICE: "PASS ..." = ผ่าน, error "FAIL ..." = ไม่ผ่าน
-- =====================================================================
begin;
select set_config('ms.pkg', (select id::text from public.packages where is_active order by price_thb limit 1), true);

-- ----- ลูกค้า (anon) -----
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
declare n int; ok boolean; v_id uuid; v_loc text; v_t0 timestamptz := '2036-06-06 03:00:00+00';
begin
  select count(*) into n from public.categories where slug in ('thai-costume','school-uniform','casual','other') and is_active and title_ko is not null and title_ja is not null;
  if n <> 4 then raise exception 'FAIL P1: anon เห็นหมวดใหม่ไม่ครบ 4 (ได้ %)', n; end if;
  raise notice 'PASS P1 หมวดหมู่ 4 หมวดมีชื่อ ko/ja และ anon อ่านได้';

  perform title_ko, title_ja, description_ko, description_ja from public.packages;
  perform is_hero, title_ko, title_ja from public.portfolio_items;
  raise notice 'PASS P2 anon อ่านคอลัมน์ ko/ja และ is_hero ได้';

  foreach v_loc in array array['th','en','zh-Hant','ko','ja'] loop
    v_id := gen_random_uuid();
    insert into public.bookings (id, booking_code, package_id, customer_name, customer_locale, contact_channel, contact_value,
           shoot_date, start_time_utc, end_time_utc, total_price, deposit_amount, currency, payment_method, slip_url, status)
    values (v_id, 'MS-' || upper(substr(md5(random()::text), 1, 8)), current_setting('ms.pkg')::uuid, 't', v_loc, 'LINE', 'p5a-' || v_loc,
            current_date, v_t0 + (array_position(array['th','en','zh-Hant','ko','ja'], v_loc) * interval '1 day'),
            v_t0 + interval '1 hour' + (array_position(array['th','en','zh-Hant','ko','ja'], v_loc) * interval '1 day'),
            0, 0, 'THB', 'promptpay', v_id::text || '/slip.webp', 'pending_payment');
  end loop;
  raise notice 'PASS P3 anon จองคิวได้ครบทั้ง 5 ภาษา (th en zh-Hant ko ja)';

  ok := false;
  begin
    v_id := gen_random_uuid();
    insert into public.bookings (id, booking_code, package_id, customer_name, customer_locale, contact_channel, contact_value,
           shoot_date, start_time_utc, end_time_utc, total_price, deposit_amount, currency, payment_method, slip_url, status)
    values (v_id, 'MS-AAAA0009', current_setting('ms.pkg')::uuid, 't', 'fr', 'LINE', 'p5a-fr', current_date,
            v_t0 + interval '20 days', v_t0 + interval '20 days 1 hour', 0, 0, 'THB', 'promptpay', v_id::text || '/slip.webp', 'pending_payment');
  exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAIL P4: ภาษาที่ไม่รองรับ (fr) ถูกบันทึกได้'; end if;
  raise notice 'PASS P4 ภาษาที่ไม่รองรับถูกปฏิเสธ';

  -- contact_links: anon อ่านเฉพาะที่เปิดใช้งาน, เขียนไม่ได้
  select count(*) into n from public.contact_links;
  ok := false;
  begin insert into public.contact_links (platform, value) values ('line', '@evil'); exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL P5: anon เขียน contact_links ได้'; end if;
  raise notice 'PASS P5 anon อ่าน contact_links ได้ แต่เขียนไม่ได้';
end $$;

-- ----- ผู้ใช้ที่ไม่ใช่ admin -----
reset role; set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a1","app_metadata":{"role":"user"}}', true);
do $$
declare ok boolean; n int;
begin
  ok := false;
  begin insert into public.contact_links (platform, value) values ('line', '@evil'); exception when others then ok := true; end;
  if not ok then raise exception 'FAIL U1: ผู้ใช้ทั่วไปเขียน contact_links ได้'; end if;
  update public.portfolio_items set is_hero = true;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL U2: ผู้ใช้ทั่วไปตั้ง Hero ได้ (% แถว)', n; end if;
  raise notice 'PASS U1-U2 ผู้ใช้ทั่วไปเขียน contact_links / ตั้ง Hero ไม่ได้';
end $$;

-- ----- admin -----
reset role; set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000000a2","app_metadata":{"role":"admin"}}', true);
do $$
declare n int; ok boolean; v_cat uuid; v_pid uuid; v_item uuid;
begin
  -- Contact: upsert / ปิดใช้งาน / ลบ
  insert into public.contact_links (platform, value, sort_order) values ('line', '@midnightshutter', 1), ('facebook', 'midnightshutter', 2), ('instagram', 'midnight.shutter', 3)
    on conflict (platform) do update set value = excluded.value;
  insert into public.contact_links (platform, value) values ('line', '@midnightshutter2')
    on conflict (platform) do update set value = excluded.value;
  select count(*) into n from public.contact_links where platform = 'line' and value = '@midnightshutter2';
  if n <> 1 then raise exception 'FAIL A1: admin upsert contact_links ไม่ได้'; end if;
  ok := false;
  begin insert into public.contact_links (platform, value) values ('tiktok', 'x'); exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAIL A2: platform ที่ไม่รองรับถูกบันทึกได้'; end if;
  ok := false;
  begin update public.contact_links set value = 'javascript:alert(1)' where platform = 'line'; exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAIL A3: ค่าที่ขึ้นต้น javascript: ถูกบันทึกได้'; end if;
  update public.contact_links set is_active = false where platform = 'instagram';
  select count(*) into n from public.contact_links; if n <> 3 then raise exception 'FAIL A4: admin ควรเห็นครบ 3 แถวรวมที่ปิด (ได้ %)', n; end if;
  raise notice 'PASS A1-A4 admin จัดการ contact_links ได้ และค่าที่ไม่ปลอดภัยถูกปฏิเสธ';

  -- Hero: เลือก/ปลด
  select id into v_item from public.portfolio_items order by display_order limit 1;
  update public.portfolio_items set is_hero = true where id = v_item;
  get diagnostics n = row_count; if n <> 1 then raise exception 'FAIL A5: admin ตั้ง Hero ไม่ได้'; end if;
  update public.portfolio_items set is_hero = false where id = v_item;
  select count(*) into n from public.portfolio_items where id = v_item and not is_hero;
  if n <> 1 then raise exception 'FAIL A6: admin ปลด Hero ไม่ได้'; end if;
  raise notice 'PASS A5-A6 admin เลือก/ปลด Hero ได้';

  -- หมวดหมู่: เพิ่มรูปด้วย category_id + แก้หมวดของรูปเดิม
  select id into v_cat from public.categories where slug = 'school-uniform';
  insert into public.portfolio_items (category_id, image_url, title_ko, title_ja, is_hero) values (v_cat, 'https://example.com/p5a.webp', '교복', '制服', true) returning id into v_item;
  select count(*) into n from public.portfolio_items where id = v_item and category = 'school-uniform' and title_ja = '制服' and is_hero;
  if n <> 1 then raise exception 'FAIL A7: เพิ่มรูปด้วย category_id ไม่ถูกต้อง'; end if;
  select id into v_cat from public.categories where slug = 'casual';
  update public.portfolio_items set category_id = v_cat where id = v_item;
  select count(*) into n from public.portfolio_items where id = v_item and category = 'casual';
  if n <> 1 then raise exception 'FAIL A8: เปลี่ยนหมวดของรูปเดิมแล้ว category (text) ไม่ตาม'; end if;
  insert into public.portfolio_items (category_id, image_url) values (v_cat, 'https://example.com/p5a-plain.webp');
  raise notice 'PASS A7-A8 เพิ่มรูปพร้อมหมวด/ชื่อ ko-ja และเปลี่ยนหมวดทีหลังได้';

  -- แพ็กเกจ ko/ja
  insert into public.packages (title_th, title_en, title_zh, title_ko, title_ja, description_ko, description_ja, duration_minutes, price_thb, price_usd, is_active)
  values ('ท', 't', '測', '테스트', 'テスト', '설명', '説明', 30, 1, 1, false) returning id into v_pid;
  select count(*) into n from public.packages where id = v_pid and title_ko = '테스트' and description_ja = '説明';
  if n <> 1 then raise exception 'FAIL A9: บันทึกแพ็กเกจ ko/ja ไม่ได้'; end if;
  raise notice 'PASS A9 admin บันทึกแพ็กเกจที่มีชื่อ/รายละเอียด ko-ja ได้';
end $$;

-- ----- anon เห็นผลของ admin (ใน transaction เดียวกัน) -----
reset role; set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
declare n int;
begin
  select count(*) into n from public.contact_links;
  if n <> 2 then raise exception 'FAIL V1: anon ควรเห็นเฉพาะ contact ที่เปิดใช้ 2 แถว (ได้ %)', n; end if;
  select count(*) into n from public.portfolio_items where is_hero and image_url = 'https://example.com/p5a.webp';
  if n <> 1 then raise exception 'FAIL V2: anon ไม่เห็นรูปที่ admin ตั้งเป็น Hero'; end if;
  select count(*) into n from public.portfolio_items where not is_hero and image_url = 'https://example.com/p5a-plain.webp';
  if n <> 1 then raise exception 'FAIL V3: รูปทั่วไปต้องไม่ถูกนับเป็น Hero'; end if;
  raise notice 'PASS V1-V2 anon เห็น contact เฉพาะที่เปิดใช้ และเห็นรูป Hero ตามที่ตั้ง';
end $$;

reset role;
rollback;
