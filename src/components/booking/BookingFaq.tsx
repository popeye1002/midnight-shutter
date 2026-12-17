import { ChevronDown } from "lucide-react";
import { getTranslations } from "next-intl/server";

// คำถามที่พบบ่อย 5 ข้อ ในหน้าจอง (ก่อนปุ่มยืนยันจอง) — กดเปิด/ปิดได้ ใช้ <details> จึงทำงานแม้ JS ยังโหลดไม่เสร็จ
const ITEMS = [1, 2, 3, 4, 5] as const;

export default async function BookingFaq() {
  const t = await getTranslations("faq");
  return (
    <section aria-labelledby="booking-faq" className="rounded-2xl border border-espresso/10 bg-blush/50 p-4 md:p-5">
      <h3 id="booking-faq" className="font-display mb-2 text-[1.25rem]">{t("title")}</h3>
      <div className="divide-y divide-espresso/10">
        {ITEMS.map((i) => (
          <details key={i} className="group py-1">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 py-2 text-[0.95rem] text-espresso marker:hidden [&::-webkit-details-marker]:hidden">
              {t(`q${i}`)}
              <ChevronDown className="h-4 w-4 shrink-0 text-rosewood transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <p className="pb-3 pr-6 text-sm leading-relaxed text-espresso/70">{t(`a${i}`)}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
