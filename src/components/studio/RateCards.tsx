import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/routing";
import { LINE_OA_ID } from "@/lib/line-oa";
import { depositOf, formatThb, type RateGroup } from "@/lib/rates";
import PhotoSlot from "@/components/ui/PhotoSlot";
import PlanButton from "./PlanButton";

// รายการราคาแบบหน้าคู่ของ lookbook: รูปประจำงาน + ลิสต์ราคาเส้นจุดนำสายตา สลับซ้าย/ขวาทีละแถว
// (ราคาอ่านจาก lib/rates.ts / ตาราง packages) รูปประจำงาน (แนวนอน 3:2): public/images/packages/
export default async function RateCards({ groups }: { groups: RateGroup[] }) {
  const t = await getTranslations("rates");
  const locale = await getLocale();
  const money = (n: number) => formatThb(n, locale);
  const extraGroup = groups.find((g) => g.extraThb > 0);

  return (
    <section id="packages" className="scroll-mt-24 border-t border-espresso/10">
      <div className="mx-auto max-w-[1280px] px-5 py-24 md:px-10 md:py-36">
        <div className="grid gap-6 md:grid-cols-12 md:gap-8">
          <h2 className="font-display text-[clamp(2.6rem,6vw,4.8rem)] md:col-span-6">{t("title")}</h2>
          <p className="max-w-md text-cocoa md:col-span-5 md:col-start-8 md:self-end">{t("subtitle")}</p>
        </div>

        <div className="mt-16 space-y-20 md:mt-24 md:space-y-32">
          {groups.map((g, i) => (
            <article key={g.id} className="grid items-center gap-8 md:grid-cols-12 md:gap-8">
              <div className={`md:col-span-6 ${i % 2 ? "md:order-2 md:col-start-7" : ""}`}>
                <PhotoSlot file={g.photo} alt={t(g.id)} hint={t("photoLabel")} className="aspect-[3/2] w-full rounded-[2px]" />
              </div>

              <div className={`md:col-span-5 ${i % 2 ? "md:order-1 md:col-start-1" : "md:col-start-8"}`}>
                <h3 className="font-display text-[clamp(1.8rem,3vw,2.5rem)]">{t(g.id)}</h3>
                {g.id === "costume" && <p className="mt-2 text-sm text-champagne-ink">{t("costumeNote")}</p>}

                <ul className="mt-8">
                  {g.options.map((o) => (
                    <li key={o.id} className="py-3.5">
                      <div className="flex items-baseline gap-3">
                        <span className="text-[1.05rem]">{t(o.id)}</span>
                        <span aria-hidden className="leader" />
                        <span className="font-display text-[1.75rem] tabular-nums leading-none">{money(o.priceThb)}</span>
                      </div>
                      <div className="mt-1 flex justify-between gap-4 text-sm text-cocoa">
                        <span>{o.people ? t("people", { range: o.people }) : ""}</span>
                        <span>{t("deposit", { amount: money(depositOf(o.priceThb, o.depositPercent)) })}</span>
                      </div>
                    </li>
                  ))}
                </ul>
                {g.extraThb > 0 && <p className="mt-4 text-sm text-champagne-ink">{t("extra", { price: money(g.extraThb) })}</p>}

                <div className="mt-9">
                  <PlanButton group={g.id} option={g.options[0].id} label={t("book")} />
                </div>
              </div>
            </article>
          ))}
        </div>

        {/* สิ่งที่รวมในทุกแพ็กเกจ + ข้อควรรู้ก่อนจอง (แสดงครั้งเดียว ไม่ซ้ำทุกแพ็กเกจ) */}
        <div className="mt-28 grid gap-12 border-t border-espresso/15 pt-14 md:mt-40 md:grid-cols-12 md:gap-8">
          <ul className="space-y-3 text-[0.95rem] md:col-span-4">
            {[t("perkLight"), t("perkJpg"), t("perkDeposit")].map((p) => (
              <li key={p} className="flex gap-3">
                <span aria-hidden className="mt-[0.8em] h-px w-4 shrink-0 bg-champagne" />
                {p}
              </li>
            ))}
          </ul>
          <div className="md:col-span-7 md:col-start-6">
            <h3 className="font-display text-[1.9rem]">{t("infoTitle")}</h3>
            <ul className="mt-6 space-y-3 text-cocoa">
              <li>{t("info1")}</li>
              {extraGroup && <li>{t("info2", { price: money(extraGroup.extraThb) })}</li>}
              <li>{t("info3", { id: LINE_OA_ID })}</li>
              <li>{t("info4")}</li>
            </ul>
            <Link href="/book" className="ms-link mt-7 inline-flex min-h-11 items-center text-rosewood">
              {t("onlineBook")}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
