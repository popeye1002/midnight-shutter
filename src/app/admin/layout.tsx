import type { Metadata } from "next";
import { Inter, Noto_Sans_Thai, Noto_Serif_Thai } from "next/font/google";
import "../globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const thai = Noto_Sans_Thai({ subsets: ["thai"], variable: "--font-thai" });
const serifThai = Noto_Serif_Thai({ subsets: ["thai", "latin"], variable: "--font-admin-serif" });

export const metadata: Metadata = {
  title: "Admin | Midnight Shutter",
  robots: { index: false, follow: false },
};

// Admin ใช้ภาษาไทยอย่างเดียว ไม่มี locale prefix — ธีมเข้ม/ทอง/ครีมเดียวกับหน้าลูกค้า (class "admin" ใน globals.css)
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th">
      <body className={`admin ${inter.variable} ${thai.variable} ${serifThai.variable} antialiased`}>{children}</body>
    </html>
  );
}
