-- tests_0009_analytics.sql — ทดสอบ migration 0009 (สถิติผู้ชม) — ROLLBACK ท้ายไฟล์
begin;

-- anon: บันทึกผ่าน RPC ได้ แต่อ่าน/เขียนตารางตรงไม่ได้ และเรียกสรุปผลไม่ได้
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
declare ok boolean;
begin
  perform public.track_page_view('/th', 'th', '00000000-0000-0000-0000-0000000009a1', '00000000-0000-0000-0000-0000000009b1',
    true, 'Facebook', 'l.facebook.com', 'facebook', 'paid', 'dec_promo', 'th', 'mobile');
  perform public.track_page_view('/th/book', 'th', '00000000-0000-0000-0000-0000000009a1', '00000000-0000-0000-0000-0000000009b1',
    false, 'facebook', null, null, null, null, 'TH', 'mobile');
  perform public.track_page_view('/ja', 'xx', '00000000-0000-0000-0000-0000000009a2', '00000000-0000-0000-0000-0000000009b2',
    true, '', null, null, null, null, 'not-a-country', 'toaster');
  perform public.track_page_view('no-slash', 'th', '00000000-0000-0000-0000-0000000009a3', '00000000-0000-0000-0000-0000000009b3',
    true, 'x', null, null, null, null, null, null);
  raise notice 'PASS T1 anon บันทึกผ่าน track_page_view() ได้';

  begin
    perform count(*) from public.page_views;
    raise exception 'FAIL T2: anon อ่าน page_views ได้';
  exception when insufficient_privilege then raise notice 'PASS T2 anon อ่าน page_views ไม่ได้';
  end;

  begin
    insert into public.page_views (path, visitor_id, session_id) values ('/x', gen_random_uuid(), gen_random_uuid());
    raise exception 'FAIL T3: anon insert ตรงได้';
  exception when insufficient_privilege then raise notice 'PASS T3 anon insert ตรงไม่ได้ (ต้องผ่าน RPC)';
  end;

  begin
    perform public.analytics_summary(now() - interval '1 day', now() + interval '1 minute');
    raise exception 'FAIL T4: anon เรียก analytics_summary ได้';
  exception when insufficient_privilege then raise notice 'PASS T4 anon เรียก analytics_summary ไม่ได้';
  end;
end $$;
reset role;

-- ข้อมูลถูกทำความสะอาด: locale/ประเทศ/อุปกรณ์ที่ไม่ถูกต้องเป็น null, source ว่าง = (direct), path ไม่ขึ้นต้น / ไม่ถูกบันทึก
do $$
declare r record; n int;
begin
  select count(*) into n from public.page_views where visitor_id::text like '00000000-0000-0000-0000-0000000009a%';
  if n <> 3 then raise exception 'FAIL D1: ควรบันทึก 3 แถว (ได้ %)', n; end if;
  select * into r from public.page_views where path = '/th' and session_id = '00000000-0000-0000-0000-0000000009b1';
  if r.source <> 'facebook' or r.country <> 'TH' or r.utm_campaign <> 'dec_promo' or not r.is_entry then
    raise exception 'FAIL D2: % % % %', r.source, r.country, r.utm_campaign, r.is_entry; end if;
  select * into r from public.page_views where path = '/ja' and session_id = '00000000-0000-0000-0000-0000000009b2';
  if r.locale is not null or r.country is not null or r.device is not null or r.source <> '(direct)' then
    raise exception 'FAIL D3: % % % %', r.locale, r.country, r.device, r.source; end if;
  raise notice 'PASS D1-D3 RPC ทำความสะอาดข้อมูล (ตัวพิมพ์, ค่าไม่ถูกต้อง -> null, path ไม่ถูกต้อง -> ไม่บันทึก)';
end $$;

-- ผู้ใช้ทั่วไป (ไม่ใช่แอดมิน)
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000009c1","app_metadata":{}}', true);
do $$
declare n int;
begin
  select count(*) into n from public.page_views;
  if n <> 0 then raise exception 'FAIL U1: ผู้ใช้ทั่วไปเห็น % แถว', n; end if;
  begin
    perform public.analytics_summary(now() - interval '1 day', now() + interval '1 minute');
    raise exception 'FAIL U2: ผู้ใช้ทั่วไปเรียกสรุปผลได้';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS U1-U2 ผู้ใช้ทั่วไปไม่เห็นข้อมูลและเรียกสรุปผลไม่ได้';
end $$;

-- แอดมิน
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000009d1","app_metadata":{"role":"admin"}}', true);
do $$
declare j jsonb;
begin
  j := public.analytics_summary(now() - interval '1 day', now() + interval '1 minute');
  if (j->>'pageviews')::int < 3 or (j->>'sessions')::int < 2 or (j->>'visitors')::int < 2 then
    raise exception 'FAIL M1: %', j; end if;
  if not exists (select 1 from jsonb_array_elements(j->'sources') e where e->>'source' = 'facebook' and (e->>'sessions')::int >= 1) then
    raise exception 'FAIL M2: ไม่พบ facebook ใน sources %', j->'sources'; end if;
  if not exists (select 1 from jsonb_array_elements(j->'countries') e where e->>'country' = 'XX') then
    raise exception 'FAIL M3: ไม่พบประเทศ XX (ไม่ทราบ)'; end if;
  begin
    perform public.analytics_summary(now(), now() - interval '1 day');
    raise exception 'FAIL M4: ช่วงเวลากลับด้านควรถูกปฏิเสธ';
  exception when invalid_parameter_value then null;
  end;
  raise notice 'PASS M1-M4 แอดมินเห็นสรุปผล (ยอดรวม แหล่งที่มา ประเทศ) และช่วงเวลาผิดถูกปฏิเสธ';
end $$;
reset role;

rollback;
