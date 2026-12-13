-- =====================================================================
-- 0003  ตารางสำหรับขยายระบบ: categories (หมวดงาน), studios (สตูดิโอ), photographers (ช่างภาพ)
--       + คอลัมน์อ้างอิงแบบ nullable (โค้ดเดิมยังทำงานได้ทุกอย่างโดยไม่ต้องแก้)
--
-- หมายเหตุสำคัญ: default privileges ของ project นี้ให้ anon/authenticated/service_role
-- ได้แค่ TRUNCATE/REFERENCES/TRIGGER บนตารางใหม่ -> ต้อง GRANT เองทุกตารางใหม่ (ทำไว้ในไฟล์นี้แล้ว)
-- รันซ้ำได้ปลอดภัย
-- =====================================================================
begin;

-- ---------- categories ----------
create table if not exists public.categories (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title_th    text not null,
  title_en    text not null,
  title_zh    text not null,
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

-- ---------- studios ----------
create table if not exists public.studios (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_th     text not null,
  name_en     text not null,
  name_zh     text not null,
  address     text,
  map_url     text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

-- ---------- photographers ----------
create table if not exists public.photographers (
  id            uuid primary key default gen_random_uuid(),
  display_name  text not null check (char_length(display_name) between 1 and 120),
  user_id       uuid unique references auth.users (id) on delete set null,  -- บัญชีล็อกอินของช่าง (อนาคต)
  is_default    boolean not null default false,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now()
);
create unique index if not exists photographers_single_default_uidx
  on public.photographers (is_default) where is_default;

-- ---------- สิทธิ์ระดับตาราง (RLS ยังเป็นตัวกั้นจริง) ----------
revoke truncate, references, trigger on public.categories, public.studios, public.photographers from anon, authenticated;

grant select on public.categories, public.studios to anon, authenticated;
grant insert, update, delete on public.categories, public.studios to authenticated;
-- anon เห็นเฉพาะคอลัมน์ที่ปลอดภัยของ photographers (ไม่รวม user_id)
grant select (id, display_name, is_active) on public.photographers to anon;
grant select, insert, update, delete on public.photographers to authenticated;
grant select, insert, update, delete
  on public.categories, public.studios, public.photographers to service_role;

-- ---------- RLS ----------
alter table public.categories    enable row level security;
alter table public.studios       enable row level security;
alter table public.photographers enable row level security;

-- (ตารางใหม่เราเป็นเจ้าของ policy เอง จึง drop/create ได้อย่างปลอดภัย; อยู่ใน transaction เดียวกัน ไม่มีช่วงที่ไม่มี policy)
-- อ่านได้ทุกคนเฉพาะรายการที่เปิดใช้งาน, admin อ่านได้ทั้งหมด -> ใช้ policy เดียวต่อ role/action (ลด multiple_permissive_policies)
drop policy if exists categories_read on public.categories;
create policy categories_read on public.categories for select to anon, authenticated
  using (is_active or (select public.is_admin()));
drop policy if exists categories_admin_insert on public.categories;
create policy categories_admin_insert on public.categories for insert to authenticated
  with check ((select public.is_admin()));
drop policy if exists categories_admin_update on public.categories;
create policy categories_admin_update on public.categories for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists categories_admin_delete on public.categories;
create policy categories_admin_delete on public.categories for delete to authenticated
  using ((select public.is_admin()));

drop policy if exists studios_read on public.studios;
create policy studios_read on public.studios for select to anon, authenticated
  using (is_active or (select public.is_admin()));
drop policy if exists studios_admin_insert on public.studios;
create policy studios_admin_insert on public.studios for insert to authenticated
  with check ((select public.is_admin()));
drop policy if exists studios_admin_update on public.studios;
create policy studios_admin_update on public.studios for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists studios_admin_delete on public.studios;
create policy studios_admin_delete on public.studios for delete to authenticated
  using ((select public.is_admin()));

drop policy if exists photographers_read on public.photographers;
create policy photographers_read on public.photographers for select to anon, authenticated
  using (is_active or (select public.is_admin()));
drop policy if exists photographers_admin_insert on public.photographers;
create policy photographers_admin_insert on public.photographers for insert to authenticated
  with check ((select public.is_admin()));
drop policy if exists photographers_admin_update on public.photographers;
create policy photographers_admin_update on public.photographers for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists photographers_admin_delete on public.photographers;
create policy photographers_admin_delete on public.photographers for delete to authenticated
  using ((select public.is_admin()));

-- ---------- ข้อมูลตั้งต้น ----------
insert into public.photographers (display_name, is_default)
select 'Midnight Shutter', true
where not exists (select 1 from public.photographers where is_default);

insert into public.categories (slug, title_th, title_en, title_zh, sort_order)
select s.slug, s.t_th, s.t_en, s.t_zh, s.ord
from (values
  ('thai-costume', 'ชุดไทย',     'Thai Costume', '泰服', 10),
  ('portrait',     'พอร์ตเทรต', 'Portrait',     '人像', 20),
  ('graduation',   'รับปริญญา', 'Graduation',   '畢業', 30),
  ('promotion',    'งานโปรโมต', 'Promotion',    '宣傳', 40)
) as s(slug, t_th, t_en, t_zh, ord)
on conflict (slug) do nothing;

-- หมวดที่ Admin เคยพิมพ์เองใน portfolio_items แต่ไม่อยู่ในรายการข้างบน (รวมหมวดภาษาไทย -> slug 'misc')
with norm as (
  select category as raw,
         coalesce(nullif(trim(both '-' from regexp_replace(lower(category), '[^a-z0-9]+', '-', 'g')), ''), 'misc') as slug
  from public.portfolio_items
)
insert into public.categories (slug, title_th, title_en, title_zh, sort_order)
select slug, min(raw), min(raw), min(raw), 100 from norm group by slug
on conflict (slug) do nothing;

-- ---------- คอลัมน์อ้างอิงใหม่ (nullable ทั้งหมด) ----------
alter table public.portfolio_items add column if not exists category_id uuid references public.categories (id) on delete set null;
alter table public.packages        add column if not exists category_id uuid references public.categories (id) on delete set null;
alter table public.bookings        add column if not exists photographer_id uuid references public.photographers (id) on delete restrict;
alter table public.bookings        add column if not exists studio_id       uuid references public.studios (id)       on delete restrict;
alter table public.blocked_dates   add column if not exists photographer_id uuid references public.photographers (id) on delete cascade;  -- null = ปิดทุกคน

create index if not exists portfolio_items_category_id_idx on public.portfolio_items (category_id);
create index if not exists packages_category_id_idx        on public.packages (category_id);
create index if not exists bookings_photographer_start_idx on public.bookings (photographer_id, start_time_utc);
create index if not exists bookings_studio_id_idx          on public.bookings (studio_id) where studio_id is not null;
create index if not exists blocked_dates_photographer_idx  on public.blocked_dates (photographer_id) where photographer_id is not null;

-- backfill (ตารางเล็กตอนนี้; ถ้าในอนาคตมีหลายแสนแถวให้แบ่งเป็นชุดละ ~10,000 แถว)
update public.portfolio_items p
set category_id = c.id
from public.categories c
where p.category_id is null
  and c.slug = coalesce(nullif(trim(both '-' from regexp_replace(lower(p.category), '[^a-z0-9]+', '-', 'g')), ''), 'misc');

update public.bookings
set photographer_id = (select id from public.photographers where is_default limit 1)
where photographer_id is null;

-- ---------- ให้ category (text เดิม) กับ category_id ไปด้วยกัน ----------
-- โค้ด Admin เดิมเขียนแค่ category (text); โค้ดใหม่ในอนาคตเขียน category_id
-- trigger นี้ทำให้ทั้งสองแบบใช้ได้พร้อมกันระหว่างย้ายโค้ดทีละขั้น
create or replace function public.sync_portfolio_category()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slug text;
begin
  if tg_op = 'INSERT' then
    if new.category_id is not null then
      select slug into new.category from public.categories where id = new.category_id;
      if new.category is null then raise exception 'invalid_category'; end if;
      return new;
    end if;
  elsif new.category_id is distinct from old.category_id and new.category_id is not null then
    select slug into new.category from public.categories where id = new.category_id;
    if new.category is null then raise exception 'invalid_category'; end if;
    return new;
  elsif new.category is not distinct from old.category then
    return new;
  end if;

  -- ทางข้อความ (โค้ดเดิม): หา/สร้างหมวดจากข้อความ
  v_slug := coalesce(nullif(trim(both '-' from regexp_replace(lower(new.category), '[^a-z0-9]+', '-', 'g')), ''), 'misc');
  insert into public.categories (slug, title_th, title_en, title_zh, sort_order)
  values (v_slug, new.category, new.category, new.category, 100)
  on conflict (slug) do nothing;
  select id into new.category_id from public.categories where slug = v_slug;
  return new;
end;
$$;

drop trigger if exists portfolio_items_sync_category on public.portfolio_items;
create trigger portfolio_items_sync_category
  before insert or update of category, category_id on public.portfolio_items
  for each row execute function public.sync_portfolio_category();

commit;
