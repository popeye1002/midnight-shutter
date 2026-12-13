-- =====================================================================
-- 0001  แก้สิทธิ์ระดับตาราง (GRANT) ที่ขาดอยู่  — เพิ่มสิทธิ์อย่างเดียว ไม่ถอนอะไร
--
-- พบจากการตรวจฐานข้อมูลจริง (ธ.ค. 2026):
--   * authenticated ไม่มี INSERT/UPDATE/DELETE บน public.packages
--     -> Admin เพิ่ม/แก้/ลบแพ็กเกจแล้วได้ "permission denied" แม้ RLS policy จะถูกต้อง
--   * service_role ไม่มี SELECT/INSERT/UPDATE/DELETE บนทั้ง 4 ตาราง
--     -> งานฝั่ง server (Edge Function, cron, webhook) ที่ใช้ service key จะใช้ไม่ได้
-- RLS ยังเป็นตัวกั้นสิทธิ์จริง: authenticated ที่ไม่ใช่ admin ยังเขียนไม่ได้เพราะ is_admin()
-- รันซ้ำได้ปลอดภัย (GRANT เป็น idempotent)
-- =====================================================================
begin;

grant insert, update, delete on public.packages to authenticated;

grant select, insert, update, delete
  on public.packages, public.portfolio_items, public.bookings, public.blocked_dates
  to service_role;

commit;
