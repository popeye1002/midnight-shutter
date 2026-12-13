# เฟส 5A — 5 ภาษา · หมวดหมู่ · Hero · ช่องทางติดต่อ

## ลำดับการติดตั้ง (สำคัญ: SQL ก่อน โค้ดทีหลัง)
1. รัน `supabase/migrations/20261210000600_phase5a_i18n_categories_hero_contact.sql` ใน Supabase SQL Editor (รันซ้ำได้)
2. รัน `supabase/checks/tests_phase5a.sql` → ต้องเห็น `PASS` ครบ (ข้อมูลทดสอบ rollback ไม่ค้าง)
3. รีสตาร์ท `npm run dev` (ไฟล์ messages ใหม่ ko.json / ja.json และ routing เปลี่ยน)

> ถ้า deploy โค้ดก่อนรัน SQL: Admin อัปโหลดรูปไม่ได้ (ยังไม่มีคอลัมน์ is_hero/category_id) และบันทึกแพ็กเกจไม่ได้ (ยังไม่มี title_ko/title_ja)

## SQL ทำอะไร (ไม่ทับ GRANT/RLS เดิมของตารางหลักและ bucket payment-slips)
- `bookings.customer_locale` ขยาย CHECK ให้รับ `ko`, `ja` (สิ่งเดียวที่ปรับของเดิม — ถ้าไม่ทำ ลูกค้าเกาหลี/ญี่ปุ่นจะจองไม่ได้)
- เพิ่มคอลัมน์ nullable: `packages.title_ko/title_ja/description_ko/description_ja`, `portfolio_items.title_ko/title_ja`, `categories.title_ko/title_ja`
- `portfolio_items.is_hero` (ค่าเริ่มต้น false) — รูปที่เดิมตั้ง "รูปเด่น" (is_featured) จะถูกย้ายเป็น Hero ให้ครั้งเดียว เพื่อไม่ให้หน้าแรกว่างหลังอัปเกรด
- หมวดหมู่: `thai-costume` ชุดไทย · `school-uniform` ชุดนักเรียน · `casual` ชุดไปรเวท/สตรีท · `other` อื่นๆ (ชื่อ 5 ภาษา)
  (slug ใช้ขีดกลางแทน _ ตามกฎของตาราง categories) · หมวดเก่า portrait / graduation / promotion ที่ไม่มีรูปใช้อยู่จะถูกซ่อนจากตัวเลือก (ไม่ลบ)
- ตารางใหม่ `contact_links` (line / facebook / instagram) พร้อม GRANT + RLS: ทุกคนอ่านเฉพาะรายการที่เปิดใช้, admin เท่านั้นที่เขียน, ค่าที่ขึ้นต้น javascript:/data: ถูกปฏิเสธ

## โค้ดที่เปลี่ยน
| ฟีเจอร์ | ไฟล์ |
|---|---|
| 5 ภาษา | `i18n/routing.ts`, `messages/ko.json`, `messages/ja.json` (ใหม่), `messages/{th,en,zh-Hant}.json` (เพิ่ม key), `lib/localized.ts` (เลือกฟิลด์ตามภาษา → ถ้าว่างใช้ EN → TH), `types/database.ts`, `components/ui/LanguageSwitcher.tsx`, `components/ui/Header.tsx`, `app/[locale]/layout.tsx` (ฟอนต์เกาหลี/ญี่ปุ่น) |
| ชื่อ/รายละเอียดแพ็กเกจ | `components/admin/PackageManager.tsx` (ช่อง ko/ja ไม่บังคับ ถ้าว่างเว็บแสดง EN) |
| หมวดหมู่ | `components/admin/PortfolioManager.tsx` (dropdown, เปลี่ยนหมวดของรูปเดิมได้), `app/admin/dashboard/portfolio/page.tsx`, `components/gallery/Gallery.tsx` (ปุ่มกรองเฉพาะหมวดที่มีรูป ชื่อ 5 ภาษา) |
| Hero | `components/home/Hero.tsx`, `components/home/HeroSlides.tsx`, `app/[locale]/page.tsx` — แสดงเฉพาะ `is_hero` (ไม่มี = พื้นหลังสีเข้ม, หลายรูปสลับทุก 6 วิ), Admin มีป้าย HERO + ปุ่ม "ตั้งเป็น Hero / ปลด Hero" + สรุปจำนวน |
| Contact | `app/admin/dashboard/contacts/page.tsx`, `components/admin/ContactManager.tsx` (เมนู "ช่องทางติดต่อ"), `lib/contact.ts` (แปลง ID/ลิงก์ → URL ที่ปลอดภัย), `lib/contact-server.ts`, `components/contact/*` (ปุ่มลอยมุมขวาล่างทุกหน้า + ส่วน "ติดต่อเรา" ท้ายหน้าแรก) |

**ไม่ได้แก้:** `BookingForm.tsx`, ตรรกะจองคิว, อัปโหลดสลิป, GRANT/RLS เดิม

## รายการทดสอบหลังติดตั้ง
**ภาษา**
1. เปิด `/th` `/en` `/zh-Hant` `/ko` `/ja` ต้องขึ้นข้อความภาษานั้น และตัวสลับภาษาบน Header มี 5 ปุ่ม กดสลับแล้วอยู่หน้าเดิม
2. `/ko/book` เลือกแพ็กเกจ → จองคิวทดสอบพร้อมสลิป ต้องสำเร็จ (ทดสอบทั้ง ko และ ja) แล้วเปิด Admin ดูคิวได้
3. Admin > แพ็กเกจ: เพิ่ม/แก้แพ็กเกจโดยกรอกชื่อ ko/ja → หน้า `/ko` `/ja` เห็นชื่อภาษานั้น; แพ็กเกจที่เว้นว่าง ko/ja ต้องแสดงภาษาอังกฤษแทน (ไม่ว่าง)

**หมวดหมู่ + แกลเลอรี**
4. Admin > ผลงาน: อัปโหลดรูปโดยเลือกหมวดจาก dropdown (ลองทั้ง 4 หมวด) → สำเร็จ และรูปเดิมเปลี่ยนหมวดได้จาก dropdown ในการ์ด
5. หน้าแรก: ปุ่มกรองมี "ทั้งหมด" + เฉพาะหมวดที่มีรูป กดแล้วกรองถูก และชื่อปุ่มเปลี่ยนตามภาษาทั้ง 5

**Hero**
6. Admin > ผลงาน: กด "ตั้งเป็น Hero" ที่รูปหนึ่ง → ขึ้นป้าย HERO และสรุป "1 รูป" → หน้าแรกพื้นหลังเป็นรูปนั้น
7. กดปลด Hero ทุกรูป → หน้าแรกเป็นพื้นหลังสีเข้ม ไม่มีรูปทั่วไปมาปน · ตั้ง 2 รูปขึ้นไป → สลับกันอัตโนมัติ

**Contact**
8. Admin > ช่องทางติดต่อ: กรอก LINE (เช่น @midnightshutter), Facebook, Instagram → บันทึก → ลิงก์ตัวอย่างใต้ช่องกดเปิดถูกต้อง
9. หน้าเว็บทุกหน้า มีปุ่มกลมลอยมุมขวาล่าง และท้ายหน้าแรกมีส่วน "ติดต่อเรา" · ปิดสวิตช์ "แสดงบนหน้าเว็บ" หรือล้างช่อง → ปุ่มนั้นหาย · ถ้าไม่มีช่องทางใดเลย ปุ่มทั้งหมดไม่แสดง
10. กรอกค่าแปลก ๆ เช่น `javascript:alert(1)` → ระบบปฏิเสธ ไม่บันทึก

**ของเดิมต้องไม่เสีย**
11. จองคิว (TH + PromptPay), คิวซ้อนถูกปฏิเสธ, วันหยุดกดไม่ได้, Admin ยืนยัน/ดูสลิป, อัปโหลด/ลบรูป, แพ็กเกจ, วันหยุด — ทำงานเหมือนเดิม · รัน `checks/tests.sql` ต้อง PASS ครบ

## ข้อควรทราบ
- ตัวเลือกหมวดใน Admin มาจากตาราง `categories` (เพิ่ม/ซ่อนหมวดได้ที่ Supabase Table Editor; ยังไม่มีหน้า Admin จัดการหมวด)
- ถ้ามีรูปที่หมวดเป็นข้อความเก่าที่ไม่ได้อยู่ใน categories ปุ่มกรองจะยังแสดง (ต่อท้าย) โดยใช้ชื่อจากไฟล์ messages หรือ slug
- รูป Hero ควรเป็นแนวนอนหรือโฟกัสกลางภาพ (พื้นหลังเต็มจอ crop อัตโนมัติ)
