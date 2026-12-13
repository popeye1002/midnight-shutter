"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { pick } from "@/lib/localized";
import type { Category, PortfolioItem } from "@/types/database";
import Lightbox from "./Lightbox";

// ---------- กรอบรูปแบบแถวสม่ำเสมอ ----------
// แนวตั้ง = กรอบ 2:3 (1 ช่อง), แนวนอน = กรอบ 4:3 กว้าง 2 ช่อง -> ทุกการ์ดในแถวเดียวกันสูงเท่ากันพอดี
// ช่องไฟทำด้วย padding ของแต่ละช่อง (ไม่ใช้ gap) เพื่อให้ความสูงของ 1 ช่อง และ 2 ช่องตรงกันเป๊ะ
const PORTRAIT_FRAME = 2 / 3;
const LANDSCAPE_FRAME = 4 / 3;
const LANDSCAPE_FROM = 1.1; // อัตราส่วนกว้าง/สูงตั้งแต่นี้ขึ้นไปนับเป็นแนวนอน
const MAX_CROP = 0.2;
// จำนวนรูปที่แสดงก่อนกด "See more" (2 แถวบนจอคอม 4 คอลัมน์)
const INITIAL_COUNT = 8;       // ถ้าต้องตัดภาพเกิน 20% จะแสดงภาพเต็ม (ไม่ตัด) บนพื้นหลังเบลอแทน กันหัว/หน้าหลุดกรอบ

function frameFor(ratio: number | undefined) {
  const r = ratio ?? PORTRAIT_FRAME; // ยังไม่รู้ขนาดจริง -> ถือเป็นแนวตั้งไปก่อน
  const landscape = r >= LANDSCAPE_FROM;
  const frame = landscape ? LANDSCAPE_FRAME : PORTRAIT_FRAME;
  const crop = 1 - Math.min(r / frame, frame / r); // สัดส่วนภาพที่จะถูกตัดถ้าใช้ object-cover
  return {
    landscape,
    frame,
    // ภาพที่สูงกว่ากรอบ -> ถูกตัดบน/ล่าง: ยึดด้านบน (ช่วงศีรษะ) ไว้เสมอ / ภาพที่กว้างกว่ากรอบ -> ตัดซ้ายขวาเท่ากัน
    position: r < frame ? (landscape ? "50% 30%" : "50% 18%") : "50% 50%",
    contain: ratio !== undefined && crop > MAX_CROP,
  };
}

export default function Gallery({ items, categories }: { items: PortfolioItem[]; categories: Category[] }) {
  const t = useTranslations("gallery");
  const locale = useLocale();
  const [active, setActive] = useState("all");
  const [open, setOpen] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  // อัตราส่วนจริงของแต่ละรูป (อ่านตอนโหลด) เพื่อให้ Masonry สูงต่างกันตามภาพจริง ไม่ crop ภาพของช่างภาพ
  const [ratios, setRatios] = useState<Record<string, number>>({});

  // ปุ่มกรอง = เฉพาะหมวดที่มีรูปอยู่จริง เรียงตาม sort_order ของหมวด
  // หมวดที่ไม่อยู่ในตาราง categories (เช่นข้อมูลเก่า) จะต่อท้ายและใช้ชื่อจากข้อความภาษาในไฟล์ messages
  const filters = useMemo(() => {
    const used = new Set(items.map((i) => i.category));
    const known = categories.filter((c) => used.has(c.slug));
    const knownSlugs = new Set(known.map((c) => c.slug));
    const extra = Array.from(used).filter((s) => !knownSlugs.has(s));
    return [
      ...known.map((c) => ({ slug: c.slug, label: pick(c, "title", locale) || c.slug })),
      ...extra.map((s) => ({ slug: s, label: t.has(`categories.${s}`) ? t(`categories.${s}`) : s })),
    ];
  }, [items, categories, locale, t]);

  const current = filters.some((f) => f.slug === active) ? active : "all";
  // items มาเรียงแล้วจากฐานข้อมูล: ปักหมุด (pin_order 1, 2, 3...) ก่อน แล้วตาม display_order
  const visible = current === "all" ? items : items.filter((i) => i.category === current);
  const shown = expanded ? visible : visible.slice(0, INITIAL_COUNT);
  const hasMore = visible.length > INITIAL_COUNT;

  function pickFilter(slug: string) {
    setActive(slug);
    setExpanded(false); // เปลี่ยนหมวด -> กลับมาแสดงชุดแรกเสมอ
  }
  function toggleMore() {
    if (expanded) sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    setExpanded((v) => !v);
  }

  useEffect(() => {
    let cancelled = false;
    for (const item of visible) {
      if (ratios[item.id]) continue;
      const probe = new window.Image();
      probe.onload = () => !cancelled && setRatio(item.id, probe.naturalWidth, probe.naturalHeight);
      probe.src = item.image_url;
    }
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const altOf = (item: PortfolioItem) => pick(item, "title", locale) || "Midnight Shutter";
  const setRatio = (id: string, w: number, h: number) => {
    if (!w || !h) return;
    const r = w / h;
    setRatios((prev) => (prev[id] === r ? prev : { ...prev, [id]: r }));
  };

  return (
    <section ref={sectionRef} id="gallery" className="mx-auto max-w-[1240px] scroll-mt-20 px-5 py-20 md:px-8 md:py-28">
      <div className="mb-10 flex flex-col gap-6 md:mb-14 md:flex-row md:items-end md:justify-between">
        <h2 className="font-display text-[clamp(2rem,4.6vw,3.5rem)]">{t("title")}</h2>

        <div
          className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 md:mx-0 md:flex-wrap md:justify-end md:overflow-visible md:px-0"
          role="group"
          aria-label={t("title")}
        >
          {[{ slug: "all", label: t("categories.all") }, ...filters].map((f) => (
            <button
              key={f.slug}
              type="button"
              onClick={() => pickFilter(f.slug)}
              aria-pressed={current === f.slug}
              className={`min-h-11 shrink-0 whitespace-nowrap rounded-full border px-5 text-sm transition ${
                current === f.slug
                  ? "border-gold bg-gold text-night"
                  : "border-cream/20 text-cream/80 hover:border-cream/60 hover:text-cream"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="py-16 text-center text-cream/60">{t("empty")}</p>
      ) : (
        <div
          key={current}
          className="ms-fade -m-1.5 grid grid-flow-row-dense grid-cols-2 md:-m-2.5 md:grid-cols-3 lg:grid-cols-4"
        >
          {shown.map((item, i) => {
            const f = frameFor(ratios[item.id]);
            return (
              <div
                key={item.id}
                className={`p-1.5 md:p-2.5 ${f.landscape ? "col-span-2" : ""}`}
                style={{ aspectRatio: f.landscape ? LANDSCAPE_FRAME : PORTRAIT_FRAME }}
              >
                <button
                  type="button"
                  onClick={() => setOpen(i)}
                  aria-label={`${t("lightbox.view")}: ${altOf(item)}`}
                  className="group relative block h-full w-full overflow-hidden rounded-[4px] bg-night-3 shadow-[0_24px_48px_-28px_rgba(0,0,0,0.9)]"
                >
                  {f.contain && (
                    // ภาพสัดส่วนสุดขั้ว: พื้นหลังเบลอจากภาพเดียวกัน + ภาพเต็มไม่ตัดด้านบน
                    <Image src={item.image_url} alt="" aria-hidden fill sizes="10vw" className="scale-110 object-cover opacity-45 blur-2xl" />
                  )}
                  <Image
                    src={item.image_url}
                    alt={altOf(item)}
                    fill
                    sizes={f.landscape ? "(min-width: 1024px) 50vw, (min-width: 768px) 66vw, 100vw" : "(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"}
                    onLoad={(e) => setRatio(item.id, e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)}
                    style={{ objectPosition: f.position }}
                    className={`${f.contain ? "object-contain" : "object-cover"} transition duration-[900ms] ease-out group-hover:scale-[1.025]`}
                  />
                  {/* ขอบทองบาง ๆ + เงาไล่ด้านล่างเมื่อชี้ */}
                  <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[4px] ring-1 ring-inset ring-cream/[0.06] transition duration-500 group-hover:ring-gold/50" />
                  <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-night/70 to-transparent opacity-0 transition duration-500 group-hover:opacity-100" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {hasMore && (
        <div className="mt-12 flex flex-col items-center gap-3 md:mt-16">
          <p className="text-xs tabular-nums text-mist">{t("showing", { shown: shown.length, total: visible.length })}</p>
          <button
            type="button"
            onClick={toggleMore}
            aria-expanded={expanded}
            className="group inline-flex min-h-12 items-center gap-2.5 rounded-full border border-gold/50 px-8 text-[0.95rem] text-gold-soft transition hover:border-gold hover:bg-gold hover:text-night"
          >
            {expanded ? t("seeLess") : t("seeMore")}
            <ChevronDown className={`h-4 w-4 transition-transform duration-300 ${expanded ? "rotate-180" : "group-hover:translate-y-0.5"}`} aria-hidden />
          </button>
        </div>
      )}

      {open !== null && visible[open] && (
        <Lightbox
          items={visible.map((v) => ({ id: v.id, url: v.image_url, alt: altOf(v) }))}
          index={open}
          onIndex={setOpen}
          onClose={() => setOpen(null)}
        />
      )}
    </section>
  );
}
