"use client";

// ใช้ usePathname ของ next/navigation (ไม่ใช่ของ @/i18n/routing) เพราะต้องการ path เต็มที่มี /th /en ... นำหน้า
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * เก็บสถิติการเปิดหน้าแบบเบา: ไม่มีไลบรารีเพิ่ม ส่งตอนเบราว์เซอร์ว่าง (requestIdleCallback) ด้วย sendBeacon
 * ส่ง 1 ครั้งต่อการเปลี่ยนหน้า (รวมการเปลี่ยนหน้าแบบ client-side) — วางไว้ใน src/app/[locale]/layout.tsx ที่เดียว
 */
export default function AnalyticsTracker() {
  const pathname = usePathname();
  const lastPath = useRef<string | null>(null);
  const firstHit = useRef(true);

  useEffect(() => {
    if (!pathname || pathname === lastPath.current) return;
    lastPath.current = pathname;
    if (navigator.webdriver) return; // ไม่นับเบราว์เซอร์อัตโนมัติ

    const first = firstHit.current;
    firstHit.current = false;
    const params = new URLSearchParams(window.location.search);

    // referrer และ UTM มีความหมายเฉพาะตอนเข้าเว็บครั้งแรกของการโหลดหน้า
    const payload = JSON.stringify({
      path: pathname,
      referrer: first ? document.referrer : "",
      utm_source: first ? params.get("utm_source") : null,
      utm_medium: first ? params.get("utm_medium") : null,
      utm_campaign: first ? params.get("utm_campaign") : null,
    });

    const send = () => {
      const blob = new Blob([payload], { type: "application/json" });
      if (!navigator.sendBeacon?.("/api/track", blob)) {
        fetch("/api/track", {
          method: "POST",
          body: payload,
          headers: { "Content-Type": "application/json" },
          keepalive: true,
          credentials: "same-origin",
        }).catch(() => {});
      }
    };

    if ("requestIdleCallback" in window) window.requestIdleCallback(send, { timeout: 2000 });
    else setTimeout(send, 0);
  }, [pathname]);

  return null;
}
