# เตรียมขึ้นเว็บจริง (Production) – Midnight Shutter

## A. แก้ปัญหาเปิดผ่าน IP วงแลนแล้วกดไม่ติด
สาเหตุ: Next 16 ตอน `next dev` บล็อกไฟล์ `/_next/*` ที่ถูกเรียกจาก origin อื่น (มือถือที่เข้า 192.168.1.40:3000)
ทำให้ JS ไม่ hydrate หน้าเลยดูปกติแต่ปุ่มเปลี่ยนภาษา/กรองหมวดไม่ทำงาน
แก้: `allowedDevOrigins: ["192.168.1.40"]` ใน next.config.ts (ทดสอบแล้ว: Referer 192.168.1.40 -> 200, IP อื่น -> 403)
- ต้อง **restart `npm run dev`** หลังแก้ config
- เปิดจากมือถือด้วย `http://192.168.1.40:3000` ให้ตรงกับ IP ที่ตั้ง ถ้า IP เครื่องเปลี่ยน ให้แก้ค่านี้ตาม
- ใช้กับ `next dev` เท่านั้น ไม่มีผลกับ production

## B. เช็กลิสต์ก่อนขึ้นจริง
1. `npm run build` ต้องผ่านบนเครื่องคุณ (ต้องต่ออินเทอร์เน็ตเพื่อดึง Google Fonts ตอน build) แล้วลอง `npm run start` ที่ http://localhost:3000
2. Environment Variables ในที่โฮสต์ (ดู `.env.example`): SUPABASE_URL, ANON_KEY, PROMPTPAY_ACCOUNT_NAME, PAYPAL_EMAIL, WISE_DETAILS
   - ตัวแปร `NEXT_PUBLIC_*` ถูกฝังตอน build ถ้าแก้ค่าต้อง build ใหม่
   - ห้ามใส่ service_role key ในตัวแปร NEXT_PUBLIC_*
3. ไฟล์ `public/images/promptpay-qr.png` ต้องมีในโปรเจกต์ที่ deploy
4. Supabase -> Authentication -> URL Configuration: ใส่ Site URL เป็นโดเมนจริง และเพิ่ม Redirect URL (`https://โดเมน/**`) ไม่งั้น login ของ /admin อาจเด้งผิดที่
5. รูป: ใช้ next/image อยู่แล้ว (Hero รูปแรก `priority` + `sizes="100vw"` = รูป LCP โหลดก่อน, แกลเลอรี `sizes` ตามจำนวนคอลัมน์) และ next.config อนุญาตเฉพาะ `*.supabase.co/.../portfolio-images/**` อัปรูป Hero ควรกว้าง ~2000px, <500KB
6. Supabase: ไม่ได้แก้ GRANT/RLS รอบนี้ -- ก่อนขึ้นจริงให้รัน `supabase/migrations/checks/audit.sql` อีกรอบบน DB จริง ต้องไม่มี FAIL และดู Security Advisor
7. ทดสอบจองคิวจริง 1 รายการบนโดเมนจริง (แนบสลิป) แล้วลบ/ยกเลิกรายการทดสอบใน Admin
8. (แนะนำ) เปิดเว็บด้วย Lighthouse มือถือ ดู LCP และเช็กทั้ง 5 ภาษา

## C. แจ้งเตือน LINE แอดมิน
- ตัวแปร (ฝั่ง server เท่านั้น): `LINE_CHANNEL_ACCESS_TOKEN`, `LINE_ADMIN_USER_ID`, และ `SITE_URL` (โดเมนจริง ใช้ทำลิงก์ /admin/dashboard)
- ที่โฮสต์ต้องใส่ตัวแปรเหล่านี้ใน Environment Variables เอง (.env.local ไม่ถูกอัปขึ้นไปด้วย) แล้ว redeploy
- ต้องเพิ่ม LINE Official Account เป็นเพื่อนก่อน บัญชีแอดมินถึงจะรับ push ได้
- โควตาข้อความฟรีของ LINE มีจำกัดต่อเดือน ถ้าเต็ม ระบบจะแค่ log ว่า 429 การจองของลูกค้ายังสำเร็จตามปกติ
- ถ้าไม่มีข้อความเข้า ดู log ของ server หา `[notify-line]`
