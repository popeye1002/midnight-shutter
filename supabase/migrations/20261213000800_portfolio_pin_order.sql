-- =====================================================================
-- 0008: ปักหมุด/ลำดับรูปผลงาน
-- pin_order = ลำดับที่ปักหมุดไว้ (1, 2, 3 ... ขึ้นก่อน) / null = ไม่ปักหมุด เรียงต่อท้ายตาม display_order เดิม
-- additive + idempotent: ไม่แก้คอลัมน์/สิทธิ์/policy เดิม เพิ่มสิทธิ์เฉพาะคอลัมน์ใหม่ให้ตรงแบบเดิม
-- =====================================================================
begin;

alter table public.portfolio_items add column if not exists pin_order integer;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'portfolio_items_pin_order_check') then
    alter table public.portfolio_items add constraint portfolio_items_pin_order_check check (pin_order is null or pin_order >= 1);
  end if;
end $$;

create index if not exists portfolio_items_pin_order_idx
  on public.portfolio_items (pin_order nulls last, display_order);

-- ตารางนี้ให้สิทธิ์ระดับคอลัมน์ไว้ (migration 0001) -> ให้สิทธิ์คอลัมน์ใหม่แบบเดียวกัน
grant select (pin_order) on public.portfolio_items to anon, authenticated;
grant insert (pin_order), update (pin_order) on public.portfolio_items to authenticated;

commit;
