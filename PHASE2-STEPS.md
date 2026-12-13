# เฟส 2 - ขั้นตอนนำไปใช้ (รันที่โฟลเดอร์ midnight-shutter)

1. ลบไฟล์เริ่มต้นที่ชนกับโครงสร้างใหม่
   rm src/app/page.tsx src/app/layout.tsx src/middleware.ts
   (ต้องลบ layout.tsx ราก เพราะ /[locale] และ /admin มี layout ของตัวเองแยกกัน)

2. คัดลอกไฟล์จากโฟลเดอร์ phase2 ทับของเดิม (next.config.ts และทุกอย่างใน src/)

3. cp .env.local.example .env.local แล้วใส่ URL / anon key จาก Supabase

4. npm run dev แล้วทดสอบ
   - http://localhost:3000        -> redirect ไป /th
   - /en และ /zh-Hant             -> ข้อความเปลี่ยนภาษา, ปุ่ม TH | EN | 繁體中文 ทำงาน
   - /admin/dashboard (ยังไม่ login) -> redirect ไป /admin/login
