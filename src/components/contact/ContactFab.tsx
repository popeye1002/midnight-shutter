"use client";

import { useEffect, useRef, useState } from "react";
import { MoreHorizontal, X } from "lucide-react";
import { usePathname } from "@/i18n/routing";
import { LINE_OA_ADD_URL } from "@/lib/line-oa";
import { PlatformIcon, PLATFORM_STYLE } from "./icons";
import type { ContactPlatform } from "@/types/database";

export type FabContact = { platform: ContactPlatform; href: string; label: string; openLabel: string };

// ปุ่มลอย "ทักหาเรา" มุมขวาล่าง: กดแล้วไป LINE OA ทันที
// ปุ่มเล็กข้าง ๆ กางรายการช่องทางเดิมที่ Admin ตั้งไว้ (LINE / Facebook / Instagram)
// หน้าจองยกปุ่มขึ้นสูงกว่าปุ่ม "ยืนยันการจอง" ที่ลอยอยู่ด้านล่างบนมือถือ
export default function ContactFab({ contacts, title, chatLabel, moreLabel }: { contacts: FabContact[]; title: string; chatLabel: string; moreLabel: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const onBook = pathname.startsWith("/book");

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div
      ref={box}
      className={`fixed right-4 z-40 flex flex-col items-end gap-2.5 md:right-6 ${
        onBook ? "bottom-[calc(5.5rem+env(safe-area-inset-bottom))] md:bottom-6" : "bottom-[calc(1rem+env(safe-area-inset-bottom))] md:bottom-6"
      }`}
    >
      {open && contacts.length > 0 && (
        <ul className="ms-rise flex flex-col items-end gap-2" aria-label={title}>
          {contacts.map((c) => (
            <li key={c.platform}>
              <a
                href={c.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={c.openLabel}
                className="flex items-center gap-3 rounded-full bg-card py-1.5 pl-5 pr-1.5 text-sm font-medium text-espresso shadow-[0_10px_30px_-6px_rgba(90,50,50,0.18)] ring-1 ring-espresso/15 transition hover:-translate-y-0.5"
              >
                {c.label}
                <span className={`flex h-11 w-11 items-center justify-center rounded-full ${PLATFORM_STYLE[c.platform]}`}>
                  <PlatformIcon platform={c.platform} className="h-5 w-5" />
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center gap-2">
        {contacts.length > 0 && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label={moreLabel}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-card text-espresso shadow-[0_10px_28px_-6px_rgba(90,50,50,0.18)] ring-1 ring-espresso/15 transition hover:ring-rosewood/50"
          >
            {open ? <X className="h-5 w-5" aria-hidden /> : <MoreHorizontal className="h-5 w-5" aria-hidden />}
          </button>
        )}
        <a
          href={LINE_OA_ADD_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-14 items-center gap-2.5 rounded-full bg-rosewood pl-2 pr-6 font-medium text-white shadow-[0_14px_36px_-8px_rgba(142,74,82,0.35)] transition hover:-translate-y-0.5 hover:bg-rosewood-deep"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#06C755] text-white">
            <PlatformIcon platform="line" className="h-5 w-5" />
          </span>
          {chatLabel}
        </a>
      </div>
    </div>
  );
}
