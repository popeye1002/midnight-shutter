-- จำลองสิทธิ์ตารางตามที่ตรวจพบในฐานข้อมูลจริง (หลังแก้ permission denied รอบก่อน)
grant select, insert, update, delete on public.portfolio_items, public.bookings, public.blocked_dates to authenticated;
grant select on public.packages to authenticated;
grant select on public.packages, public.portfolio_items, public.blocked_dates to anon;
grant insert on public.bookings to anon;
