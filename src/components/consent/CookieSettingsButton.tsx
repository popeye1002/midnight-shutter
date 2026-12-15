"use client";

import { OPEN_COOKIE_SETTINGS_EVENT } from "@/lib/consent";

// ปุ่ม "ตั้งค่าคุกกี้" ที่ footer: เปิดแบนเนอร์ CookieConsent อีกครั้ง (PDPA: ถอนความยินยอมได้ง่ายเท่ากับให้)
export default function CookieSettingsButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_COOKIE_SETTINGS_EVENT))}
      className="hover:text-gold-soft"
    >
      {label}
    </button>
  );
}
