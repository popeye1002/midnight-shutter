"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/admin/dashboard", label: "ภาพรวม" },
  { href: "/admin/dashboard/bookings", label: "คิวงาน" },
  { href: "/admin/dashboard/packages", label: "แพ็กเกจ" },
  { href: "/admin/dashboard/portfolio", label: "ผลงาน" },
  { href: "/admin/dashboard/blocked-dates", label: "วันหยุด" },
  { href: "/admin/dashboard/contacts", label: "ช่องทางติดต่อ" },
  { href: "/admin/dashboard/analytics", label: "สถิติผู้ชม" },
];

// เมนูแอดมิน: เลื่อนแนวนอนบนมือถือ ไฮไลต์หน้าที่เปิดอยู่
export default function AdminNav() {
  const path = usePathname();
  return (
    <nav className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 md:mx-0 md:px-0" aria-label="เมนูแอดมิน">
      {NAV.map((n) => {
        const on = n.href === "/admin/dashboard" ? path === n.href : path.startsWith(n.href);
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={on ? "page" : undefined}
            className={`min-h-10 shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm transition ${on ? "bg-rosewood/15 text-rosewood" : "text-espresso/65 hover:text-espresso"}`}
          >
            {n.label}
          </Link>
        );
      })}
    </nav>
  );
}
