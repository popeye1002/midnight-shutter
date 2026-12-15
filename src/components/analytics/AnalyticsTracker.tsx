"use client";

// ใช้ usePathname ของ next/navigation (ไม่ใช่ของ @/i18n/routing) เพราะต้องการ path เต็มที่มี /th /en ... นำหน้า
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { CONSENT_CHANGED_EVENT, readConsentClient } from "@/lib/consent";

type Landing = { referrer: string; utm_source: string | null; utm_medium: string | null; utm_campaign: string | null };

/**
 * เก็บสถิติการเปิดหน้าแบบเบา: ไม่มีไลบรารีเพิ่ม ส่งตอนเบราว์เซอร์ว่าง (requestIdleCallback) ด้วย sendBeacon
 * - PDPA: ส่งเฉพาะเมื่อผู้ชมยินยอมคุกกี้สถิติแล้ว (/api/track เช็กซ้ำฝั่ง server)
 * - ถ้าเพิ่งกดยอมรับในแบนเนอร์ จะนับหน้าที่เปิดอยู่ทันที พร้อม referrer / UTM ตอนเข้าเว็บ
 * วางไว้ใน src/app/[locale]/layout.tsx ที่เดียว
 */
export default function AnalyticsTracker() {
  const pathname = usePathname();
  const lastPath = useRef<string | null>(null);
  // referrer + UTM ตอนเข้าเว็บ: เก็บไว้จนกว่าจะส่งครั้งแรกได้ (อาจรอผู้ชมกดยอมรับก่อน)
  const landing = useRef<Landing | null>(null);
  const landingSent = useRef(false);

  useEffect(() => {
    // effect รอบแรกยังอยู่บน URL ที่เข้าเว็บมา -> เก็บ referrer / UTM ไว้
    if (landing.current === null) {
      const params = new URLSearchParams(window.location.search);
      landing.current = {
        referrer: document.referrer,
        utm_source: params.get("utm_source"),
        utm_medium: params.get("utm_medium"),
        utm_campaign: params.get("utm_campaign"),
      };
    }

    const track = () => {
      if (!pathname || pathname === lastPath.current) return;
      if (navigator.webdriver) return; // ไม่นับเบราว์เซอร์อัตโนมัติ
      if (!readConsentClient()?.analytics) return; // ยังไม่ยินยอม -> ไม่ส่ง
      lastPath.current = pathname;

      const first = !landingSent.current;
      landingSent.current = true;
      const l = landing.current;
      const payload = JSON.stringify({
        path: pathname,
        referrer: first ? l?.referrer ?? "" : "",
        utm_source: first ? l?.utm_source ?? null : null,
        utm_medium: first ? l?.utm_medium ?? null : null,
        utm_campaign: first ? l?.utm_campaign ?? null : null,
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
    };

    track();
    window.addEventListener(CONSENT_CHANGED_EVENT, track);
    return () => window.removeEventListener(CONSENT_CHANGED_EVENT, track);
  }, [pathname]);

  return null;
}
