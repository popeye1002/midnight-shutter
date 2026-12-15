-- =====================================================================
-- 0009: สถิติผู้ชม (Analytics & Traffic) สำหรับหน้า /admin/dashboard/analytics
-- - page_views: 1 แถว = 1 การเปิดหน้า (ไม่เก็บ IP / user agent เต็ม)
-- - track_page_view(): ช่องทางเดียวที่เขียนข้อมูลได้ (security definer เรียกด้วย anon key จาก /api/track
--   แบบเดียวกับ get_busy_slots — โปรเจกต์นี้ไม่ใช้ service_role key ฝั่งเว็บ)
-- - analytics_summary(): สรุปผลทั้งหน้าในครั้งเดียว อ่านได้เฉพาะแอดมิน ( select public.is_admin() )
-- additive + idempotent: ไม่แตะตาราง / policy / GRANT เดิม
-- =====================================================================
begin;

-- 1) ตาราง ---------------------------------------------------------------
create table if not exists public.page_views (
  id            bigint generated always as identity primary key,
  created_at    timestamptz not null default now(),
  path          text not null check (char_length(path) between 1 and 512 and left(path, 1) = '/'),
  locale        text check (locale in ('th', 'en', 'zh-Hant', 'ko', 'ja')),
  visitor_id    uuid not null,                  -- คุกกี้ ms_vid (1 ปี)
  session_id    uuid not null,                  -- คุกกี้ ms_sid (เงียบ 30 นาที = session ใหม่)
  is_entry      boolean not null default false, -- pageview แรกของ session (ใช้นับแหล่งที่มา)
  source        text not null default '(direct)' check (char_length(source) between 1 and 100),
  referrer_host text check (char_length(referrer_host) <= 255),
  utm_source    text check (char_length(utm_source) <= 100),
  utm_medium    text check (char_length(utm_medium) <= 100),
  utm_campaign  text check (char_length(utm_campaign) <= 150),
  country       text check (country ~ '^[A-Z]{2}$'),
  device        text check (device in ('mobile', 'tablet', 'desktop'))
);

comment on table public.page_views is
  'First-party pageview log for /admin/dashboard/analytics. Written only through public.track_page_view().';

create index if not exists page_views_created_at_idx on public.page_views (created_at);
create index if not exists page_views_entry_created_at_idx on public.page_views (created_at) where is_entry;

-- 2) สิทธิ์ + RLS --------------------------------------------------------
alter table public.page_views enable row level security;

revoke all on public.page_views from anon, authenticated;
grant select on public.page_views to authenticated;
grant select, insert, delete on public.page_views to service_role;

drop policy if exists page_views_admin_read on public.page_views;
create policy page_views_admin_read
  on public.page_views
  for select
  to authenticated
  using ( (select public.is_admin()) );

-- 3) บันทึกการเข้าชม -------------------------------------------------------
-- ทำความสะอาดข้อมูลทุกช่องในฐานข้อมูลอีกชั้น (เผื่อมีคนเรียก RPC ตรงด้วย anon key)
create or replace function public.track_page_view(
  p_path          text,
  p_locale        text,
  p_visitor_id    uuid,
  p_session_id    uuid,
  p_is_entry      boolean,
  p_source        text,
  p_referrer_host text,
  p_utm_source    text,
  p_utm_medium    text,
  p_utm_campaign  text,
  p_country       text,
  p_device        text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_path text := left(btrim(coalesce(p_path, '')), 512);
begin
  if v_path = '' or left(v_path, 1) <> '/' or p_visitor_id is null or p_session_id is null then
    return;
  end if;

  insert into public.page_views (
    path, locale, visitor_id, session_id, is_entry, source, referrer_host,
    utm_source, utm_medium, utm_campaign, country, device
  ) values (
    v_path,
    case when p_locale in ('th', 'en', 'zh-Hant', 'ko', 'ja') then p_locale end,
    p_visitor_id,
    p_session_id,
    coalesce(p_is_entry, false),
    coalesce(nullif(left(lower(btrim(p_source)), 100), ''), '(direct)'),
    nullif(left(lower(btrim(p_referrer_host)), 255), ''),
    nullif(left(lower(btrim(p_utm_source)), 100), ''),
    nullif(left(lower(btrim(p_utm_medium)), 100), ''),
    nullif(left(btrim(p_utm_campaign), 150), ''),
    case when upper(p_country) ~ '^[A-Z]{2}$' then upper(p_country) end,
    case when p_device in ('mobile', 'tablet', 'desktop') then p_device end
  );
end;
$$;

revoke execute on function public.track_page_view(text, text, uuid, uuid, boolean, text, text, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.track_page_view(text, text, uuid, uuid, boolean, text, text, text, text, text, text, text)
  to anon, authenticated;

-- 4) สรุปผลสำหรับหน้า Admin ------------------------------------------------
-- security invoker: ใช้สิทธิ์ผู้เรียก -> RLS ข้างบนบังคับใช้อีกชั้น
create or replace function public.analytics_summary(p_from timestamptz, p_to timestamptz)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not (select public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to <= p_from or p_to - p_from > interval '400 days' then
    raise exception 'invalid range' using errcode = '22023';
  end if;

  with pv as (
    select * from public.page_views where created_at >= p_from and created_at < p_to
  )
  select jsonb_build_object(
    'pageviews', (select count(*) from pv),
    'sessions',  (select count(distinct session_id) from pv),
    'visitors',  (select count(distinct visitor_id) from pv),
    'sources', coalesce((
      select jsonb_agg(s order by s.sessions desc, s.source)
      from (
        select source, count(*) as sessions, count(distinct visitor_id) as visitors
        from pv where is_entry
        group by source order by count(*) desc limit 20
      ) s), '[]'::jsonb),
    'campaigns', coalesce((
      select jsonb_agg(c order by c.sessions desc)
      from (
        select coalesce(utm_source, '-') as utm_source, coalesce(utm_medium, '-') as utm_medium,
               utm_campaign, count(*) as sessions
        from pv where is_entry and utm_campaign is not null
        group by 1, 2, 3 order by count(*) desc limit 20
      ) c), '[]'::jsonb),
    'countries', coalesce((
      select jsonb_agg(k order by k.visitors desc, k.country)
      from (
        select coalesce(country, 'XX') as country, count(distinct visitor_id) as visitors, count(*) as pageviews
        from pv group by 1 order by count(distinct visitor_id) desc limit 30
      ) k), '[]'::jsonb),
    'top_pages', coalesce((
      select jsonb_agg(t order by t.pageviews desc)
      from (
        select path, count(*) as pageviews from pv group by path order by count(*) desc limit 10
      ) t), '[]'::jsonb),
    'daily', coalesce((
      select jsonb_agg(d order by d.day)
      from (
        select (created_at at time zone 'Asia/Bangkok')::date as day,
               count(*) as pageviews, count(distinct visitor_id) as visitors
        from pv group by 1
      ) d), '[]'::jsonb)
  )
  into result;

  return result;
end;
$$;

revoke execute on function public.analytics_summary(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.analytics_summary(timestamptz, timestamptz) to authenticated;

commit;

-- (ทางเลือก) ลบข้อมูลเก่ากว่า 13 เดือนทุกวันที่ 1 เวลา 03:00 น. ไทย — ต้องเปิด extension pg_cron ก่อน
-- select cron.schedule('page_views_retention', '0 20 1 * *',
--   $$ delete from public.page_views where created_at < now() - interval '13 months' $$);
