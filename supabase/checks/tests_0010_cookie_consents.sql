-- tests_0010_cookie_consents.sql — ทดสอบ migration 0010 (ความยินยอมคุกกี้) — ROLLBACK ท้ายไฟล์
begin;

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$
begin
  -- ผู้ชม A: ยอมรับทั้งหมด แล้วเปลี่ยนใจปฏิเสธ (นับตามครั้งล่าสุด)
  perform public.record_cookie_consent('00000000-0000-0000-0000-0000000010a1', 'accept_all', true, '2026-12', 'th', 'th', 'mobile');
  perform public.record_cookie_consent('00000000-0000-0000-0000-0000000010a1', 'reject_all', false, '2026-12', 'th', 'TH', 'mobile');
  -- ผู้ชม B: ยอมรับทั้งหมด
  perform public.record_cookie_consent('00000000-0000-0000-0000-0000000010a2', 'accept_all', true, '2026-12', 'ja', 'JP', 'desktop');
  -- ผู้ชม C: ตั้งค่าเอง เปิดสถิติ + ค่าที่ไม่ถูกต้อง
  perform public.record_cookie_consent('00000000-0000-0000-0000-0000000010a3', 'custom', true, '2026-12', 'xx', 'bad', 'toaster');
  -- ข้อมูลขัดกัน / ไม่ครบ -> ต้องไม่ถูกบันทึก
  perform public.record_cookie_consent('00000000-0000-0000-0000-0000000010a4', 'accept_all', false, '2026-12', 'th', null, null);
  perform public.record_cookie_consent('00000000-0000-0000-0000-0000000010a5', 'hack', true, '2026-12', 'th', null, null);
  perform public.record_cookie_consent(null, 'accept_all', true, '2026-12', 'th', null, null);
  perform public.record_cookie_consent('00000000-0000-0000-0000-0000000010a6', 'custom', true, '  ', 'th', null, null);
  raise notice 'PASS C1 anon บันทึกการยินยอมผ่าน record_cookie_consent() ได้';

  begin
    perform count(*) from public.cookie_consents;
    raise exception 'FAIL C2: anon อ่าน cookie_consents ได้';
  exception when insufficient_privilege then raise notice 'PASS C2 anon อ่าน cookie_consents ไม่ได้';
  end;
  begin
    insert into public.cookie_consents (consent_id, action, analytics, policy_version) values (gen_random_uuid(), 'accept_all', true, 'x');
    raise exception 'FAIL C3: anon insert ตรงได้';
  exception when insufficient_privilege then raise notice 'PASS C3 anon insert ตรงไม่ได้ (ต้องผ่าน RPC)';
  end;
  begin
    perform public.cookie_consent_summary(now() - interval '1 day', now() + interval '1 minute');
    raise exception 'FAIL C4: anon เรียก cookie_consent_summary ได้';
  exception when insufficient_privilege then raise notice 'PASS C4 anon เรียกสรุปผลไม่ได้';
  end;
end $$;
reset role;

do $$
declare n int; r record;
begin
  select count(*) into n from public.cookie_consents where consent_id::text like '00000000-0000-0000-0000-0000000010a%';
  if n <> 4 then raise exception 'FAIL D1: ควรบันทึก 4 แถว (ได้ %)', n; end if;
  select * into r from public.cookie_consents where consent_id = '00000000-0000-0000-0000-0000000010a3';
  if r.locale is not null or r.country is not null or r.device is not null or not r.analytics then
    raise exception 'FAIL D2: % % % %', r.locale, r.country, r.device, r.analytics; end if;
  raise notice 'PASS D1-D2 ข้อมูลขัดกัน/ไม่ครบไม่ถูกบันทึก และค่าที่ไม่ถูกต้องเป็น null';
end $$;

set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000010c1","app_metadata":{}}', true);
do $$
declare n int;
begin
  select count(*) into n from public.cookie_consents;
  if n <> 0 then raise exception 'FAIL U1: ผู้ใช้ทั่วไปเห็น % แถว', n; end if;
  begin
    perform public.cookie_consent_summary(now() - interval '1 day', now() + interval '1 minute');
    raise exception 'FAIL U2';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS U1-U2 ผู้ใช้ทั่วไปไม่เห็นข้อมูลและเรียกสรุปผลไม่ได้';
end $$;

select set_config('request.jwt.claims', '{"role":"authenticated","sub":"00000000-0000-0000-0000-0000000010d1","app_metadata":{"role":"admin"}}', true);
do $$
declare j jsonb;
begin
  j := public.cookie_consent_summary(now() - interval '1 day', now() + interval '1 minute');
  -- ล่าสุด: A=reject_all, B=accept_all, C=custom(on) -> total 3, on 2
  if (j->>'total')::int < 3 or (j->>'reject_all')::int < 1 or (j->>'accept_all')::int < 1 or (j->>'custom')::int < 1
     or (j->>'analytics_on')::int < 2 or (j->>'events')::int < 4 then
    raise exception 'FAIL M1: %', j; end if;
  raise notice 'PASS M1 แอดมินเห็นสรุปผล นับตามการเลือกล่าสุดของแต่ละคน %', j;
end $$;
reset role;

rollback;
