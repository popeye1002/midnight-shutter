# Midnight Shutter — Supabase (ฐานข้อมูลและสิทธิ์)

ไฟล์เก่า (`schema.sql`, `phase3-patch.sql`, `seed-packages.sql`) = baseline ที่รันไปแล้ว **อย่ารันซ้ำ**
ไฟล์ในชุดนี้ทั้งหมด **เพิ่มอย่างเดียว / รันซ้ำได้ปลอดภัย** ไม่ลบ ไม่ทับ policy หรือ GRANT เดิมของ
packages, bookings, portfolio_items, blocked_dates และ bucket payment-slips

| ลำดับ | ไฟล์ | หน้าที่ | จำเป็น? |
|---|---|---|---|
| 1 | `migrations/20261210000100_fix_table_grants.sql` | แก้ admin เพิ่ม/แก้/ลบแพ็กเกจไม่ได้ (permission denied) + สิทธิ์ service_role | **ต้องรัน** |
| 2 | `migrations/20261210000200_indexes_and_functions.sql` | ดัชนี, `is_admin()` ตั้ง search_path, `get_busy_slots` ใช้ GiST | แนะนำ |
| 3 | `migrations/20261210000300_catalog_tables.sql` | categories / studios / photographers + คอลัมน์ `*_id` (nullable) | เมื่อพร้อมขยาย |
| 4 | `migrations/20261210000400_booking_integrity_v2.sql` | ประวัติสถานะ, ลำดับสถานะ, กันจองซ้อนรายช่างภาพ, กันสแปม | เมื่อพร้อมขยาย (ต้องรัน 3 ก่อน) |
| 5 | `migrations/20261210000500_hardening_optional.sql` | ถอนสิทธิ์ส่วนเกิน, จำกัด path สลิป | ทางเลือก (รันหลังทดสอบ 1-4) |
| 6 | `migrations/20261210000600_phase5a_i18n_categories_hero_contact.sql` | เฟส 5A: ภาษา ko/ja, หมวดหมู่ 4 หมวด, Hero, ช่องทางติดต่อ (ต้องรัน 3 ก่อน) | เมื่อใช้ฟีเจอร์ 5A |
| 9 | `migrations/20261215000900_analytics_page_views.sql` | สถิติผู้ชม: ตาราง `page_views`, RPC `track_page_view` (anon), `analytics_summary` (admin) | **ต้องรัน** ก่อนเปิดหน้า สถิติผู้ชม |
| 10 | `migrations/20261215001000_cookie_consents.sql` | ความยินยอมคุกกี้ (PDPA): ตาราง `cookie_consents`, RPC `record_cookie_consent` (anon), `cookie_consent_summary` (admin) | **ต้องรัน** ก่อนเปิดแบนเนอร์คุกกี้ |
| — | `checks/audit.sql` | ตรวจ RLS / GRANT / FK-index / คิวซ้อน / สลิปกำพร้า (อ่านอย่างเดียว) | รันก่อน-หลังทุกขั้น |
| — | `checks/tests_phase5a.sql` | ทดสอบเฉพาะฟีเจอร์เฟส 5A (หลังรัน 0006) | รันหลัง 0006 |
| — | `checks/tests_0009_analytics.sql` | ทดสอบสิทธิ์และผลลัพธ์ของสถิติผู้ชม (rollback ท้ายไฟล์) | รันหลัง 0009 |
| — | `checks/tests_0010_cookie_consents.sql` | ทดสอบสิทธิ์และผลลัพธ์ของการยินยอมคุกกี้ (rollback ท้ายไฟล์) | รันหลัง 0010 |
| — | `checks/tests.sql` | ทดสอบพฤติกรรมจริงของ anon / user / admin / service_role (rollback ท้ายไฟล์) | รันหลังทุกขั้น |

รันใน Supabase Dashboard > SQL Editor ทีละไฟล์ตามลำดับ (วางทั้งไฟล์แล้ว Run)
ถ้าใช้ Supabase CLI: คัดลอกไฟล์ใน `migrations/` ไปไว้ที่ `supabase/migrations/` ได้เลย (ชื่อไฟล์เป็น timestamp อยู่แล้ว)

ผลลัพธ์ `tests.sql`: ดูแท็บ Messages/Notices — บรรทัด `PASS ...` คือผ่าน, `SKIP` คือยังไม่ได้รัน migration ที่เกี่ยวข้อง,
ถ้า error ขึ้นต้น `FAIL ...` คือข้อนั้นไม่ผ่าน (ข้อมูลทดสอบ rollback ทั้งหมด ไม่ค้างในฐานข้อมูล)
