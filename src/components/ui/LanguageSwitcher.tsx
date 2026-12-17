"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useLocale } from "next-intl";
import { Check, ChevronDown, Globe } from "lucide-react";
import { usePathname, useRouter, type Locale } from "@/i18n/routing";

const OPTIONS: { code: Locale; label: string }[] = [
  { code: "th", label: "TH" },
  { code: "en", label: "EN" },
  { code: "zh-Hant", label: "繁體中文" },
  { code: "ko", label: "한국어" },
  { code: "ja", label: "日本語" },
];

// ชื่อเต็มในเมนู (แต่ละภาษาเขียนด้วยภาษาของตัวเอง)
const FULL: Record<Locale, string> = {
  th: "ไทย",
  en: "English",
  "zh-Hant": "繁體中文",
  ko: "한국어",
  ja: "日本語",
};

export default function LanguageSwitcher() {
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  function switchTo(code: Locale) {
    const query = Object.fromEntries(new URLSearchParams(window.location.search));
    setOpen(false);
    startTransition(() => router.replace({ pathname, query }, { locale: code }));
  }

  // ปิดเมนูเมื่อคลิกนอกกล่องหรือกด Esc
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

  const current = OPTIONS.find((o) => o.code === locale) ?? OPTIONS[0];

  return (
    <div ref={box} className="relative" role="group" aria-label="Language">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="true"
        aria-expanded={open}
        disabled={isPending}
        className="flex h-10 items-center gap-1.5 rounded-full border border-espresso/15 px-3.5 text-sm transition hover:border-rosewood/60 disabled:opacity-60"
      >
        <Globe className="h-4 w-4" aria-hidden />
        <span>{current.label}</span>
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>

      {open && (
        <ul className="ms-fade absolute right-0 top-full z-40 mt-2 w-44 overflow-hidden rounded-2xl bg-card py-1.5 shadow-[0_12px_40px_-8px_rgba(90,50,50,0.18)] ring-1 ring-espresso/15">
          {OPTIONS.map((opt) => (
            <li key={opt.code}>
              <button
                type="button"
                lang={opt.code}
                aria-current={locale === opt.code ? "true" : undefined}
                onClick={() => switchTo(opt.code)}
                className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-sm transition hover:bg-espresso/[0.05] ${
                  locale === opt.code ? "font-medium text-rosewood" : ""
                }`}
              >
                {FULL[opt.code]}
                {locale === opt.code && <Check className="h-4 w-4" aria-hidden />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
