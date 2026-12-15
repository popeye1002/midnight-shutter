-- =====================================================================
-- 0010: บันทึกความยินยอมคุกกี้ (PDPA)
-- - cookie_consents: 1 แถว = 1 ครั้งที่ผู้ชมกดเลือก (ยอมรับทั้งหมด / ปฏิเสธ / ตั้งค่าเอง)
--   เก็บไว้เป็นหลักฐานการยินยอม: consent_id (ตรงกับคุกกี้ ms_consent), เวอร์ชันนโยบาย, ตัวเลือก, เวลา
--   ไม่เก็บ IP / user agent เต็ม
-- - record_cookie_consent(): ช่องทางเดียวที่เขียนข้อมูลได้ (security definer เรียกด้วย anon key จาก /api/consent)
-- - cookie_consent_summary(): สรุปผลให้หน้า /admin/dashboard/analytics อ่านได้เฉพาะแอดมิน
-- additive + idempotent: ไม่แตะตาราง / policy / GRANT เดิม (ต้องรัน 0009 ก่อน ไม่บังคับ แต่หน้าสถิติใช้ทั้งคู่)
-- =====================================================================
begin;

create table if not exists public.cookie_consents (
  id             bigint generated always as identity primary key,
  created_at     timestamptz not null default now(),
  consent_id     uuid not null,
  action         text not null check (action in ('accept_all', 'reject_all', 'custom')),
  analytics      boolean not null,
  policy_version text not null check (char_length(policy_version) between 1 and 20),
  locale         text check (locale in ('th', 'en', 'zh-Hant', 'ko', 'ja')),
  country        text check (country ~ '^[A-Z]{2}$'),
  device         text check (device in ('mobile', 'tablet', 'desktop'))
);

comment on table public.cookie_consents is
  'PDPA cookie consent log (proof of consent). Written only through public.record_cookie_consent().';

create index if not exists cookie_consents_created_at_idx on public.cookie_consents (created_at);
create index if not exists cookie_consents_consent_id_idx on public.cookie_consents (consent_id, created_at desc);

alter table public.cookie_consents enable row level security;

revoke all on public.cookie_consents from anon, authenticated;
grant select on public.cookie_consents to authenticated;
grant select, insert, delete on public.cookie_consents to service_role;

drop policy if exists cookie_consents_admin_read on public.cookie_consents;
create policy cookie_consents_admin_read
  on public.cookie_consents
  for select
  to authenticated
  using ( (select public.is_admin()) );

-- บันทึกการเลือก ---------------------------------------------------------
create or replace function public.record_cookie_consent(
  p_consent_id     uuid,
  p_action         text,
  p_analytics      boolean,
  p_policy_version text,
  p_locale         text,
  p_country        text,
  p_device         text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_consent_id is null or p_action not in ('accept_all', 'reject_all', 'custom') or p_analytics is null
     or coalesce(btrim(p_policy_version), '') = '' then
    return;
  end if;
  -- ให้ action ตรงกับตัวเลือกเสมอ
  if (p_action = 'accept_all' and not p_analytics) or (p_action = 'reject_all' and p_analytics) then
    return;
  end if;

  insert into public.cookie_consents (consent_id, action, analytics, policy_version, locale, country, device)
  values (
    p_consent_id,
    p_action,
    p_analytics,
    left(btrim(p_policy_version), 20),
    case when p_locale in ('th', 'en', 'zh-Hant', 'ko', 'ja') then p_locale end,
    case when upper(p_country) ~ '^[A-Z]{2}$' then upper(p_country) end,
    case when p_device in ('mobile', 'tablet', 'desktop') then p_device end
  );
end;
$$;

revoke execute on function public.record_cookie_consent(uuid, text, boolean, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.record_cookie_consent(uuid, text, boolean, text, text, text, text)
  to anon, authenticated;

-- สรุปผลสำหรับหน้า Admin ---------------------------------------------------
-- นับตามการเลือก "ล่าสุด" ของแต่ละผู้ชม (consent_id) ในช่วงเวลา
create or replace function public.cookie_consent_summary(p_from timestamptz, p_to timestamptz)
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

  with latest as (
    select distinct on (consent_id) consent_id, action, analytics
    from public.cookie_consents
    where created_at >= p_from and created_at < p_to
    order by consent_id, created_at desc, id desc
  )
  select jsonb_build_object(
    'total',       (select count(*) from latest),
    'accept_all',  (select count(*) from latest where action = 'accept_all'),
    'reject_all',  (select count(*) from latest where action = 'reject_all'),
    'custom',      (select count(*) from latest where action = 'custom'),
    'analytics_on',(select count(*) from latest where analytics),
    'events',      (select count(*) from public.cookie_consents where created_at >= p_from and created_at < p_to)
  )
  into result;

  return result;
end;
$$;

revoke execute on function public.cookie_consent_summary(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.cookie_consent_summary(timestamptz, timestamptz) to authenticated;

commit;

-- (ทางเลือก) หลักฐานการยินยอมควรเก็บไว้นานกว่าข้อมูลสถิติ — ถ้าต้องการลบอัตโนมัติ ตั้งไว้ที่ 3 ปี
-- select cron.schedule('cookie_consents_retention', '10 20 1 * *',
--   $$ delete from public.cookie_consents where created_at < now() - interval '3 years' $$);
