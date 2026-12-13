-- =====================================================================
-- 0005  (ทางเลือก — แนะนำ แต่รันหลังทดสอบ 0001-0004 ผ่านแล้ว) ลดสิทธิ์ส่วนเกิน
-- ทุกข้อเป็นการ "ถอน/เข้มขึ้น" จึงแยกไฟล์ไว้ต่างหาก; ถ้ามีอะไรผิดปกติให้ดูวิธีย้อนกลับท้ายไฟล์
-- รันซ้ำได้ปลอดภัย
-- =====================================================================
begin;

-- 1) ถอนสิทธิ์ TRUNCATE / REFERENCES / TRIGGER ที่ anon และ authenticated ไม่จำเป็นต้องมี
--    (RLS ไม่คุม TRUNCATE; แอปไม่ได้ใช้สิทธิ์เหล่านี้เลย)
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke truncate, references, trigger on tables from anon, authenticated, service_role;

-- 2) ฟังก์ชัน trigger ไม่ควรถูกเรียกผ่าน /rest/v1/rpc ได้ (trigger ยังทำงานตามปกติ)
revoke execute on function public.enforce_booking_integrity()    from public, anon, authenticated;
revoke execute on function public.enforce_booking_status_flow()  from public, anon, authenticated;
revoke execute on function public.log_booking_status()           from public, anon, authenticated;
revoke execute on function public.set_updated_at()               from public, anon, authenticated;
revoke execute on function public.sync_portfolio_category()      from public, anon, authenticated;

-- 3) policy อ่านแพ็กเกจซ้ำกัน 2 ตัว ("Allow public read active packages" = เงื่อนไขเดียวกับ packages_public_read_active)
--    ลบตัวซ้ำเฉพาะเมื่อตัวหลักยังอยู่ (advisor: multiple_permissive_policies)
do $$
begin
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'packages' and policyname = 'packages_public_read_active') then
    drop policy if exists "Allow public read active packages" on public.packages;
  end if;
end $$;

-- 4) bucket payment-slips: อนุญาตให้ลูกค้าอัปโหลดเฉพาะ path รูปแบบ <uuid>/slip.webp ที่แอปใช้จริง
--    (เดิมอัปโหลดชื่อไฟล์อะไรก็ได้ใน bucket)
do $$
begin
  alter policy slips_anon_upload on storage.objects
    with check (
      bucket_id = 'payment-slips'
      and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/slip\.webp$'
    );
exception
  when insufficient_privilege then
    raise notice 'ข้ามข้อ 4: ไม่มีสิทธิ์แก้ policy บน storage.objects จาก session นี้ ให้แก้ผ่าน Dashboard > Storage > Policies';
  when undefined_object then
    raise notice 'ข้ามข้อ 4: ไม่พบ policy slips_anon_upload';
end $$;

commit;

-- ---------------------------------------------------------------------
-- ย้อนกลับ (ถ้าจำเป็น):
--   grant truncate, references, trigger on all tables in schema public to anon, authenticated;
--   grant execute on function public.enforce_booking_integrity() to anon, authenticated;  -- (ไม่จำเป็นต่อการทำงานของ trigger)
--   alter policy slips_anon_upload on storage.objects with check (bucket_id = 'payment-slips');
-- ---------------------------------------------------------------------
