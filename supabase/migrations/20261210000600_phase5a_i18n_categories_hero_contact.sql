-- =====================================================================
-- 0006  เฟส 5A: 5 ภาษา (เพิ่ม ko, ja) + หมวดหมู่ผลงาน + Hero + ช่องทางติดต่อ
-- ต้องรัน 0003 มาก่อน (ใช้ตาราง categories)  |  รันซ้ำได้ปลอดภัย  |  เพิ่มอย่างเดียว
-- ไม่แตะ GRANT/RLS/policy เดิมของ packages, bookings, portfolio_items, blocked_dates, payment-slips
-- สิ่งเดียวที่ "ปรับ" ของเดิมคือ CHECK ของ bookings.customer_locale (ขยายให้รับ ko, ja)
--   ถ้าไม่ขยาย ลูกค้าที่เปิดเว็บภาษาเกาหลี/ญี่ปุ่นจะจองคิวไม่ได้
-- =====================================================================
begin;

-- ---------- 1) ภาษา: ให้ bookings.customer_locale รับ ko, ja ----------
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.bookings'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%customer_locale%'
      and pg_get_constraintdef(oid) not like '%''ko''%'
  loop
    execute format('alter table public.bookings drop constraint %I', c.conname);
  end loop;

  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.bookings'::regclass and conname = 'bookings_customer_locale_check') then
    alter table public.bookings
      add constraint bookings_customer_locale_check
      check (customer_locale in ('th', 'en', 'zh-Hant', 'ko', 'ja'));
  end if;
end $$;

-- ชื่อ/รายละเอียดแพ็กเกจ + ชื่อผลงาน + ชื่อหมวด ภาษาเกาหลี/ญี่ปุ่น (nullable: ถ้าว่างเว็บจะแสดงภาษาอังกฤษแทน)
alter table public.packages
  add column if not exists title_ko text,
  add column if not exists title_ja text,
  add column if not exists description_ko text,
  add column if not exists description_ja text;

alter table public.portfolio_items
  add column if not exists title_ko text,
  add column if not exists title_ja text;

alter table public.categories
  add column if not exists title_ko text,
  add column if not exists title_ja text;
alter table public.studios
  add column if not exists name_ko text,
  add column if not exists name_ja text;

-- ---------- 2) Hero: แยกจาก is_featured ชัดเจน ----------
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'portfolio_items' and column_name = 'is_hero') then
    alter table public.portfolio_items add column is_hero boolean not null default false;
    -- เดิมหน้าแรกใช้ is_featured เป็นรูป Hero: ย้ายค่าไปให้ครั้งเดียว เว็บจะได้ไม่ว่างหลังอัปเกรด
    update public.portfolio_items set is_hero = true where is_featured;
  end if;
end $$;

create index if not exists portfolio_items_hero_idx
  on public.portfolio_items (display_order) where is_hero;

-- ---------- 3) หมวดหมู่ (5 ภาษา) ----------
-- slug ใช้ขีดกลาง (-) ตามกฎของตาราง categories: thai-costume, school-uniform, casual, other
insert into public.categories (slug, title_th, title_en, title_zh, title_ko, title_ja, sort_order, is_active)
values
  ('thai-costume',   'ชุดไทย',             'Thai Costume',     '泰服',     '태국 전통의상',     'タイの伝統衣装',       10, true),
  ('school-uniform', 'ชุดนักเรียน',        'School Uniform',   '制服',     '교복',              '制服',                 20, true),
  ('casual',         'ชุดไปรเวท/สตรีท',    'Casual / Street',  '私服／街頭', '캐주얼 / 스트리트', 'カジュアル／ストリート', 30, true),
  ('other',          'อื่นๆ',              'Other',            '其他',     '기타',              'その他',               90, true)
on conflict (slug) do update set
  title_ko = coalesce(public.categories.title_ko, excluded.title_ko),
  title_ja = coalesce(public.categories.title_ja, excluded.title_ja);

-- หมวดเดิมจาก 0003: เติมชื่อ ko/ja ให้ครบ
update public.categories set
  title_ko = coalesce(title_ko, v.ko), title_ja = coalesce(title_ja, v.ja)
from (values
  ('portrait',   '인물',   'ポートレート'),
  ('graduation', '졸업',   '卒業'),
  ('promotion',  '홍보',   'プロモーション'),
  ('misc',       '기타',   'その他')
) as v(slug, ko, ja)
where public.categories.slug = v.slug;

-- หมวดเดิมที่ไม่อยู่ในรายการใหม่ และไม่มีรูปใช้อยู่เลย -> ซ่อนจากตัวเลือกของ Admin (ไม่ลบ ย้อนกลับได้)
update public.categories c set is_active = false
where c.slug in ('portrait', 'graduation', 'promotion')
  and c.is_active
  and not exists (select 1 from public.portfolio_items p where p.category_id = c.id);

-- ---------- 4) ช่องทางติดต่อ (LINE / Facebook / Instagram) ----------
create table if not exists public.contact_links (
  platform    text primary key check (platform in ('line', 'facebook', 'instagram')),
  value       text not null check (char_length(btrim(value)) between 1 and 300
                                   and value !~* '^\s*(javascript|data|vbscript):'),
  is_active   boolean not null default true,
  sort_order  integer not null default 0,
  updated_at  timestamptz not null default now()
);

drop trigger if exists contact_links_set_updated_at on public.contact_links;
create trigger contact_links_set_updated_at
  before update on public.contact_links
  for each row execute function public.set_updated_at();

-- ตารางใหม่ต้อง GRANT เอง (default privileges ของ project นี้ไม่ให้สิทธิ์อ่าน/เขียน)
revoke all on public.contact_links from anon, authenticated;
grant select on public.contact_links to anon, authenticated;
grant insert, update, delete on public.contact_links to authenticated;
grant select, insert, update, delete on public.contact_links to service_role;

alter table public.contact_links enable row level security;

drop policy if exists contact_links_read on public.contact_links;
create policy contact_links_read on public.contact_links for select to anon, authenticated
  using (is_active or (select public.is_admin()));
drop policy if exists contact_links_admin_insert on public.contact_links;
create policy contact_links_admin_insert on public.contact_links for insert to authenticated
  with check ((select public.is_admin()));
drop policy if exists contact_links_admin_update on public.contact_links;
create policy contact_links_admin_update on public.contact_links for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists contact_links_admin_delete on public.contact_links;
create policy contact_links_admin_delete on public.contact_links for delete to authenticated
  using ((select public.is_admin()));

commit;
