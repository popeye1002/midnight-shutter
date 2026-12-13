-- 1) ตรวจก่อนว่ามีแพ็กเกจในตารางหรือยัง (ถ้าได้ 0 แถว = นี่คือสาเหตุที่หน้า /book ว่าง)
select id, title_th, price_thb, is_active from public.packages;

-- 2) ข้อมูลตัวอย่าง 3 ระดับ (Basic / Standard / Premium)
--    ราคาและรายละเอียดเป็นค่าตัวอย่าง แก้เป็นราคาจริงของคุณก่อนเปิดใช้
insert into public.packages
  (title_th, title_en, title_zh, description_th, description_en, description_zh,
   duration_minutes, price_thb, price_usd, deposit_percent, is_active)
values
  ('Basic', 'Basic', '基本方案',
   'ถ่ายภาพชุดไทย 30 นาที ภาพแต่งสี 10 ภาพ', 'Thai costume shoot, 30 min, 10 retouched photos', '泰服拍攝 30 分鐘，精修 10 張',
   30, 1500, 45, 30, true),
  ('Standard', 'Standard', '標準方案',
   'ถ่ายภาพ 60 นาที ภาพแต่งสี 20 ภาพ', 'Shoot, 60 min, 20 retouched photos', '拍攝 60 分鐘，精修 20 張',
   60, 2900, 85, 30, true),
  ('Premium', 'Premium', '尊榮方案',
   'ถ่ายภาพ 90 นาที ภาพแต่งสี 35 ภาพ พร้อมไฟล์สำหรับแชร์โซเชียล', 'Shoot, 90 min, 35 retouched photos, social-ready files', '拍攝 90 分鐘，精修 35 張，附社群分享檔',
   90, 4900, 145, 30, true);
