-- =====================================================================
-- audit.sql  — ตรวจสุขภาพ/สิทธิ์ของฐานข้อมูล (อ่านอย่างเดียว ไม่แก้ข้อมูล รันกี่ครั้งก็ได้)
-- ผลลัพธ์: ตารางเดียว คอลัมน์ check_name | status (OK / WARN / FAIL / INFO) | detail
-- ควรรันก่อนและหลังทุก migration แล้วเทียบกัน
-- =====================================================================
with t as (
  select c.oid, c.relname, c.relrowsecurity as rls
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r'
),
checks as (

  -- 1) ทุกตารางใน public ต้องเปิด RLS
  select 10 as ord, 'RLS เปิดครบทุกตาราง' as check_name,
         case when count(*) filter (where not rls) = 0 then 'OK' else 'FAIL' end as status,
         coalesce(string_agg(relname, ', ') filter (where not rls), 'ทุกตารางเปิด RLS') as detail
  from t

  union all
  -- 2) เปิด RLS แต่ไม่มี policy เลย = ใช้งานไม่ได้ (ทุกคนถูกปฏิเสธ)
  select 11, 'ตารางที่เปิด RLS ต้องมี policy',
         case when count(*) = 0 then 'OK' else 'WARN' end,
         coalesce(string_agg(relname, ', '), 'ทุกตารางมี policy')
  from t where rls and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = t.relname)

  union all
  -- 3) anon ต้องไม่อ่านตารางคิว (bookings) ได้
  select 20, 'anon อ่าน bookings ไม่ได้ / เขียนได้เฉพาะ INSERT',
         case when not has_table_privilege('anon', 'public.bookings', 'SELECT')
               and not has_table_privilege('anon', 'public.bookings', 'UPDATE')
               and not has_table_privilege('anon', 'public.bookings', 'DELETE')
               and has_table_privilege('anon', 'public.bookings', 'INSERT') then 'OK' else 'FAIL' end,
         'SELECT=' || has_table_privilege('anon', 'public.bookings', 'SELECT')
         || ' INSERT=' || has_table_privilege('anon', 'public.bookings', 'INSERT')
         || ' UPDATE=' || has_table_privilege('anon', 'public.bookings', 'UPDATE')
         || ' DELETE=' || has_table_privilege('anon', 'public.bookings', 'DELETE')

  union all
  -- 4) anon ต้องไม่มีสิทธิ์เขียนตารางอื่น ๆ
  select 21, 'anon เขียนได้เฉพาะ bookings',
         case when count(*) = 0 then 'OK' else 'FAIL' end,
         coalesce(string_agg(relname || ':' || pr, ', '), 'ไม่มี')
  from t cross join unnest(array['INSERT','UPDATE','DELETE']) pr
  where relname <> 'bookings' and has_table_privilege('anon', t.oid, pr)

  union all
  -- 5) authenticated ต้องเขียนตารางแอปได้ครบ (RLS จะกันเฉพาะ admin อีกชั้น) — เช็กว่า GRANT ไม่ขาด
  select 30, 'authenticated มี GRANT เขียนตารางของแอปครบ',
         case when count(*) = 0 then 'OK' else 'FAIL' end,
         coalesce(string_agg(relname || ' ขาด ' || pr, ', '), 'ครบ')
  from t cross join unnest(array['INSERT','UPDATE','DELETE']) pr
  where relname in ('packages','portfolio_items','bookings','blocked_dates','categories','studios','photographers')
    and not has_table_privilege('authenticated', t.oid, pr)

  union all
  -- 6) service_role ต้องอ่าน/เขียนได้ (ใช้กับ Edge Function / งานหลังบ้าน)
  select 31, 'service_role มี GRANT ครบทุกตาราง',
         case when count(*) = 0 then 'OK' else 'FAIL' end,
         coalesce(string_agg(relname || ' ขาด ' || pr, ', '), 'ครบ')
  from t cross join unnest(array['SELECT','INSERT','UPDATE','DELETE']) pr
  where relname <> 'booking_status_history' and not has_table_privilege('service_role', t.oid, pr)

  union all
  -- 7) สิทธิ์ที่ RLS ไม่คุมและแอปไม่ใช้
  select 40, 'anon/authenticated ไม่มี TRUNCATE/REFERENCES/TRIGGER',
         case when count(*) = 0 then 'OK' else 'WARN' end,
         coalesce(string_agg(distinct r || ':' || relname || ':' || pr, ', '), 'ไม่มี')
  from t cross join unnest(array['anon','authenticated']) r cross join unnest(array['TRUNCATE','REFERENCES','TRIGGER']) pr
  where has_table_privilege(r, t.oid, pr)

  union all
  -- 8) SECURITY DEFINER ที่ anon เรียกผ่าน RPC ได้ (ที่ตั้งใจให้เรียกได้มีแค่ get_busy_slots)
  select 50, 'SECURITY DEFINER ที่ anon เรียกได้ต้องมีแค่ get_busy_slots',
         case when count(*) = 0 then 'OK' else 'WARN' end,
         coalesce(string_agg(p.proname, ', '), 'ไม่มี')
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace and p.prosecdef
    and p.proname <> 'get_busy_slots'
    and has_function_privilege('anon', p.oid, 'EXECUTE')

  union all
  -- 9) ทุกฟังก์ชัน SECURITY DEFINER ต้องตั้ง search_path
  select 51, 'SECURITY DEFINER ทุกตัวตั้ง search_path',
         case when count(*) = 0 then 'OK' else 'FAIL' end,
         coalesce(string_agg(p.proname, ', '), 'ครบ')
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace and p.prosecdef
    and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')

  union all
  -- 10) FK ที่ไม่มีดัชนีรองรับ
  select 60, 'FK ทุกตัวมีดัชนีรองรับ',
         case when count(*) = 0 then 'OK' else 'WARN' end,
         coalesce(string_agg(c.conrelid::regclass::text || '.' || c.conname, ', '), 'ครบ')
  from pg_constraint c
  where c.contype = 'f' and c.connamespace = 'public'::regnamespace
    and not exists (
      select 1 from pg_index i
      where i.indrelid = c.conrelid
        and (select array_agg(k order by o) from unnest(i.indkey::int2[]) with ordinality u(k, o) where o <= cardinality(c.conkey)) = c.conkey::int2[]
    )

  union all
  -- 11) policy อนุญาตซ้อนกันหลายตัวบน role+action เดียวกัน (กระทบประสิทธิภาพ)
  select 61, 'ไม่มี permissive policy ซ้ำ role+action',
         case when count(*) = 0 then 'OK' else 'WARN' end,
         coalesce(string_agg(tablename || '/' || cmd || '/' || r, ', '), 'ไม่มี')
  from (
    select tablename, cmd, r, count(*) n
    from pg_policies, unnest(roles) r
    where schemaname = 'public' and permissive = 'PERMISSIVE'
    group by tablename, cmd, r having count(*) > 1
  ) d

  union all
  -- 12) bucket
  select 70, 'bucket payment-slips ต้อง private, portfolio-images ต้อง public',
         case when bool_and((id = 'payment-slips' and not public) or (id = 'portfolio-images' and public)) and count(*) = 2 then 'OK' else 'FAIL' end,
         string_agg(id || '=' || case when public then 'public' else 'private' end, ', ')
  from storage.buckets where id in ('payment-slips', 'portfolio-images')

  union all
  -- 13) policy บน storage.objects ที่ anon เขียนได้ ต้องจำกัด path
  select 71, 'อัปโหลดสลิปโดย anon จำกัด path <uuid>/slip.webp',
         case when bool_or(with_check like '%name ~%') then 'OK' else 'WARN' end,
         'ถ้า WARN = ยังไม่ได้รัน 0005 (ทางเลือก): ลูกค้าอัปโหลดชื่อไฟล์อะไรก็ได้ใน bucket'
  from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'slips_anon_upload'

  union all
  -- 14) คิวที่เวลาซ้อนกัน (ควรเป็น 0)
  select 80, 'ไม่มีคิวที่เวลาซ้อนกัน (ที่ไม่ยกเลิก)',
         case when count(*) = 0 then 'OK' else 'FAIL' end,
         'พบ ' || count(*) || ' คู่'
  from public.bookings a join public.bookings b
    on a.id < b.id and a.status <> 'cancelled' and b.status <> 'cancelled'
   and tstzrange(a.start_time_utc, a.end_time_utc) && tstzrange(b.start_time_utc, b.end_time_utc)

  union all
  -- 15) สลิปกำพร้า: ไฟล์ใน bucket ที่ไม่มีคิวรองรับ และเก่ากว่า 1 วัน (เกิดจากอัปโหลดแล้วบันทึกคิวไม่สำเร็จ)
  select 90, 'สลิปกำพร้าใน payment-slips (เก่ากว่า 1 วัน)',
         case when count(*) = 0 then 'OK' else 'INFO' end,
         'พบ ' || count(*) || ' ไฟล์ — ลบจาก Dashboard > Storage ได้เมื่อตรวจแล้ว'
  from storage.objects o
  where o.bucket_id = 'payment-slips'
    and o.created_at < now() - interval '1 day'
    and not exists (select 1 from public.bookings b where o.name = b.id::text || '/slip.webp')

  union all
  -- 16) migration ที่รันแล้ว (ดูจากวัตถุที่สร้างไว้)
  select 100, 'ระดับ migration ที่พบในฐานข้อมูล', 'INFO',
         '0001-0002 (สิทธิ์/ดัชนี): ' || case when has_table_privilege('authenticated', 'public.packages', 'INSERT') then 'มี' else 'ยังไม่มี' end
         || ' | 0003 (categories/studios/photographers): ' || case when to_regclass('public.categories') is not null then 'มี' else 'ยังไม่มี' end
         || ' | 0004 (ประวัติสถานะ): ' || case when to_regclass('public.booking_status_history') is not null then 'มี' else 'ยังไม่มี' end
)
select check_name, status, detail from checks order by ord;
