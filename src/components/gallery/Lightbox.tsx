"use client";

import { useCallback, useEffect, useRef } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

export type LightboxItem = { id: string; url: string; alt: string };

// ดูภาพขยายเต็มจอ: ปิดด้วย Esc / คลิกพื้นหลัง / ปุ่มปิด, เลื่อนด้วยลูกศรซ้ายขวา หรือปัดนิ้ว
export default function Lightbox({
  items,
  index,
  onIndex,
  onClose,
}: {
  items: LightboxItem[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  const t = useTranslations("gallery");
  const closeRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const touchX = useRef<number | null>(null);
  const total = items.length;
  const item = items[index];

  const go = useCallback((d: number) => onIndex((index + d + total) % total), [index, total, onIndex]);

  // ล็อกการเลื่อนหน้าด้านหลัง + คืนโฟกัสให้ปุ่มที่เปิดภาพเมื่อปิด
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = prevOverflow;
      opener?.focus?.();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "Tab") {
        // ให้โฟกัสวนอยู่ในกล่องภาพ ไม่หลุดไปหน้าด้านหลัง
        const els = Array.from(boxRef.current?.querySelectorAll<HTMLElement>("button") ?? []).filter(
          (el) => el.offsetParent !== null
        );
        const i = els.indexOf(document.activeElement as HTMLElement);
        const n = e.shiftKey ? (i <= 0 ? els.length - 1 : i - 1) : (i + 1) % els.length;
        e.preventDefault();
        els[n]?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [go, onClose]);

  if (!item) return null;

  const btn =
    "flex h-12 w-12 items-center justify-center rounded-full bg-cream/10 text-cream backdrop-blur transition hover:bg-cream/25";

  return (
    <div
      ref={boxRef}
      role="dialog"
      aria-modal="true"
      aria-label={item.alt}
      className="on-dark ms-fade fixed inset-0 z-50 flex flex-col bg-night text-cream"
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
      }}
    >
      <div className="flex items-center justify-between px-4 py-3 md:px-6">
        <p className="text-sm tabular-nums text-cream/70">{t("lightbox.of", { current: index + 1, total })}</p>
        <button ref={closeRef} type="button" onClick={onClose} aria-label={t("lightbox.close")} className={btn}>
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>

      <div className="relative min-h-0 flex-1" onClick={(e) => e.target === e.currentTarget && onClose()}>
        <Image
          key={item.id}
          src={item.url}
          alt={item.alt}
          fill
          priority
          sizes="100vw"
          className="ms-fade pointer-events-none object-contain p-3 md:px-20 md:py-4"
        />
        {total > 1 && (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label={t("lightbox.prev")}
              className={`${btn} absolute left-3 top-1/2 hidden -translate-y-1/2 sm:flex md:left-6`}
            >
              <ChevronLeft className="h-6 w-6" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label={t("lightbox.next")}
              className={`${btn} absolute right-3 top-1/2 hidden -translate-y-1/2 sm:flex md:right-6`}
            >
              <ChevronRight className="h-6 w-6" aria-hidden />
            </button>
          </>
        )}
      </div>

      {/* มือถือ: ปุ่มเลื่อนอยู่ด้านล่างเพื่อกดด้วยนิ้วโป้งง่าย (ปัดซ้ายขวาก็ได้) */}
      {total > 1 && (
        <div className="flex items-center justify-center gap-4 px-4 py-4 sm:hidden">
          <button type="button" onClick={() => go(-1)} aria-label={t("lightbox.prev")} className={btn}>
            <ChevronLeft className="h-6 w-6" aria-hidden />
          </button>
          <button type="button" onClick={() => go(1)} aria-label={t("lightbox.next")} className={btn}>
            <ChevronRight className="h-6 w-6" aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
