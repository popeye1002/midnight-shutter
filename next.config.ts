import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  // เปิดเว็บ dev ผ่านมือถือ/เครื่องอื่นในวง LAN (เช่น http://192.168.1.40:3000)
  // ถ้าไม่ใส่ Next 16 จะบล็อกไฟล์ /_next/* จาก origin อื่น -> JS ไม่ hydrate -> ปุ่มกดไม่ติด
  // มีผลเฉพาะ `next dev` ไม่กระทบ production
  allowedDevOrigins: ["192.168.1.40"],
  images: {
    remotePatterns: [
      {
        // รูปผลงานจาก Supabase Storage (bucket: portfolio-images)
        protocol: "https",
        hostname: "*.supabase.co",
        pathname: "/storage/v1/object/public/portfolio-images/**",
      },
    ],
  },
};

export default withNextIntl(nextConfig);
