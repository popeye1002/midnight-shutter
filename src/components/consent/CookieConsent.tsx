"use client";

import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  CONSENT_CHANGED_EVENT,
  OPEN_COOKIE_SETTINGS_EVENT,
  readConsentClient,
  type ConsentAction,
} from "@/lib/consent";

// สถานะความยินยอมจากคุกกี้ ms_consent: "none" = ยังไม่เคยเลือก (หรือนโยบายเปลี่ยนเวอร์ชัน), "ssr" = ยังไม่ hydrate
const subscribe = (cb: () => void) => {
  window.addEventListener(CONSENT_CHANGED_EVENT, cb);
  return () => window.removeEventListener(CONSENT_CHANGED_EVENT, cb);
};
const snapshot = () => {
  const c = readConsentClient();
  return c ? (c.analytics ? "on" : "off") : "none";
};

/**
 * แบนเนอร์ขอความยินยอมคุกกี้ (PDPA) — ปุ่ม "ยอมรับทั้งหมด" กับ "ปฏิเสธ" เด่นเท่ากัน
 * เลือกแล้วส่งไป /api/consent (บันทึกลง Supabase + ตั้งคุกกี้) แล้วแจ้ง AnalyticsTracker ผ่าน event
 * เปิดใหม่ได้จากปุ่ม "ตั้งค่าคุกกี้" ที่ footer
 */
export default function CookieConsent() {
  const t = useTranslations("cookies");
  const locale = useLocale();
  const titleId = useId();
  const state = useSyncExternalStore(subscribe, snapshot, () => "ssr");

  const [reopened, setReopened] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    const open = () => {
      setAnalytics(readConsentClient()?.analytics ?? false);
      setShowSettings(true);
      setReopened(true);
      setError(false);
    };
    window.addEventListener(OPEN_COOKIE_SETTINGS_EVENT, open);
    return () => window.removeEventListener(OPEN_COOKIE_SETTINGS_EVENT, open);
  }, []);

  if (state === "ssr" || (state !== "none" && !reopened)) return null;

  const choose = async (action: ConsentAction, value: boolean) => {
    setBusy(true);
    setError(false);
    try {
      const res = await fetch("/api/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action, analytics: value, locale }),
      });
      // เซิร์ฟเวอร์ตั้งคุกกี้ให้แล้วแม้บันทึกฐานข้อมูลไม่สำเร็จ -> ปิดแบนเนอร์ได้เมื่อมีคุกกี้
      if (!res.ok && !readConsentClient()) throw new Error(String(res.status));
      setReopened(false);
      setShowSettings(false);
      window.dispatchEvent(new Event(CONSENT_CHANGED_EVENT));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  const btn = "min-h-11 flex-1 rounded-full px-4 py-2.5 text-sm transition disabled:opacity-50";

  return (
    <div
      role="dialog"
      aria-labelledby={titleId}
      className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-50 md:inset-x-auto md:bottom-6 md:left-6 md:max-w-md"
    >
      <div className="rounded-2xl border border-espresso/15 bg-card/95 p-5 text-espresso shadow-2xl shadow-black/40 backdrop-blur-md">
        <div className="flex items-start justify-between gap-3">
          <h2 id={titleId} className="font-display text-lg">{t("title")}</h2>
          {reopened && (
            <button
              type="button"
              onClick={() => setReopened(false)}
              className="-mr-1 -mt-1 rounded-full px-2 py-1 text-sm text-espresso/55 hover:text-espresso"
              aria-label={t("close")}
            >
              ✕
            </button>
          )}
        </div>
        <p className="mt-2 text-sm leading-relaxed text-espresso/70">{t("body")}</p>

        {showSettings && (
          <ul className="mt-4 space-y-3 rounded-xl border border-espresso/10 bg-paper/60 p-3.5">
            <li className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm">{t("necessaryTitle")}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-espresso/50">{t("necessaryDesc")}</p>
              </div>
              <span className="shrink-0 pt-0.5 text-xs text-rosewood">{t("alwaysOn")}</span>
            </li>
            <li className="flex items-start justify-between gap-4 border-t border-espresso/10 pt-3">
              <div>
                <p className="text-sm">{t("analyticsTitle")}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-espresso/50">{t("analyticsDesc")}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={analytics}
                aria-label={t("analyticsTitle")}
                onClick={() => setAnalytics((v) => !v)}
                className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition ${analytics ? "bg-rosewood" : "bg-espresso/20"}`}
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-paper transition-all ${analytics ? "left-[1.375rem]" : "left-0.5"}`}
                />
              </button>
            </li>
          </ul>
        )}

        {error && <p className="mt-3 text-xs text-red-300">{t("saveError")}</p>}

        <div className="mt-4 flex flex-wrap gap-2">
          {showSettings ? (
            <>
              <button type="button" disabled={busy} onClick={() => choose("reject_all", false)} className={`${btn} border border-espresso/20 hover:border-espresso/40`}>
                {t("rejectAll")}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => choose(analytics ? "accept_all" : "reject_all", analytics)}
                className={`${btn} bg-rosewood text-white hover:bg-rosewood-deep`}
              >
                {t("save")}
              </button>
            </>
          ) : (
            <>
              <button type="button" disabled={busy} onClick={() => choose("reject_all", false)} className={`${btn} border border-espresso/20 hover:border-espresso/40`}>
                {t("rejectAll")}
              </button>
              <button type="button" disabled={busy} onClick={() => choose("accept_all", true)} className={`${btn} bg-rosewood text-white hover:bg-rosewood-deep`}>
                {t("acceptAll")}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setAnalytics(false);
                  setShowSettings(true);
                }}
                className="min-h-11 w-full rounded-full px-4 py-2 text-sm text-espresso/65 underline-offset-4 hover:text-espresso hover:underline"
              >
                {t("settings")}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
