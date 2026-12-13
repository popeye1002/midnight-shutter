import { Check } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/routing";
import { LINE_OA_ID } from "@/lib/line-oa";
import { depositOf, formatThb, type RateGroup } from "@/lib/rates";
import PhotoSlot from "@/components/ui/PhotoSlot";
import PlanButton from "./PlanButton";

// การ์ดแพ็กเกจราคาหลัก (อ่านราคาจาก lib/rates.ts) + กล่องข้อมูลก่อนจอง
// รูปประจำการ์ด (แนวนอน 3:2): package-costume.jpg, package-graduation.jpg, package-ordination.jpg
export default async function RateCards({ groups }: { groups: RateGroup[] }) {
  const t = await getTranslations("rates");
  const locale = await getLocale();
  const money = (n: number) => formatThb(n, locale);
  const perks = [t("perkLight"), t("perkJpg"), t("perkDeposit")];

  return (
    <section id="packages" className="scroll-mt-24 border-b border-cream/10 bg-night-2/50">
      <div className="mx-auto max-w-[1200px] px-5 py-20 md:px-8 md:py-28">
        <h2 className="font-display text-[clamp(2rem,4.2vw,3.2rem)]">{t("title")}</h2>
        <p className="mt-4 max-w-xl text-cream/70">{t("subtitle")}</p>

        <ul className="mt-12 grid gap-6 lg:grid-cols-3">
          {groups.map((g) => (
            <li key={g.id} className="lift flex flex-col overflow-hidden rounded-3xl border border-cream/10 bg-night-2 hover:border-gold/45">
              <PhotoSlot file={g.photo} alt={t(g.id)} hint={t("photoLabel")} className="aspect-[3/2] w-full" />
              <div className="flex flex-1 flex-col p-6 md:p-7">
                <h3 className="font-display text-[1.45rem] leading-snug">{t(g.id)}</h3>
                {g.id === "costume" && <p className="mt-1 text-sm text-gold-soft">{t("costumeNote")}</p>}

                <ul className="mt-6 divide-y divide-cream/10 border-y border-cream/10">
                  {g.options.map((o) => (
                    <li key={o.id} className="flex items-baseline justify-between gap-4 py-4">
                      <span>
                        <span className="block">{t(o.id)}</span>
                        {o.people && <span className="block text-sm text-mist">{t("people", { range: o.people })}</span>}
                      </span>
                      <span className="text-right">
                        <span className="font-display block text-[1.7rem] tabular-nums text-cream">{money(o.priceThb)}</span>
                        <span className="block text-xs text-mist">{t("deposit", { amount: money(depositOf(o.priceThb, o.depositPercent)) })}</span>
                      </span>
                    </li>
                  ))}
                </ul>
                {g.extraThb > 0 && (
                  <p className="mt-3 text-sm text-gold-soft">{t("extra", { price: money(g.extraThb) })}</p>
                )}

                <ul className="mt-6 space-y-2.5 text-sm text-cream/80">
                  {perks.map((p) => (
                    <li key={p} className="flex gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-gold" aria-hidden />
                      {p}
                    </li>
                  ))}
                </ul>

                <div className="mt-auto pt-8">
                  <PlanButton group={g.id} option={g.options[0].id} label={t("book")} />
                </div>
              </div>
            </li>
          ))}
        </ul>

        {/* กล่องข้อมูลเพิ่มเติม */}
        <div className="mt-10 grid gap-6 rounded-3xl border border-gold/25 bg-gold/[0.06] p-6 md:grid-cols-[0.7fr_1.3fr] md:p-10">
          <h3 className="font-display text-[1.6rem]">{t("infoTitle")}</h3>
          <div>
            <ul className="space-y-3 text-cream/80">
              <li>{t("info1")}</li>
              {groups.some((g) => g.extraThb > 0) && (
                <li>{t("info2", { price: money(groups.find((g) => g.extraThb > 0)!.extraThb) })}</li>
              )}
              <li>{t("info3", { id: LINE_OA_ID })}</li>
              <li>{t("info4")}</li>
            </ul>
            <Link href="/book" className="mt-5 inline-flex min-h-11 items-center text-gold-soft underline decoration-gold/40 underline-offset-4 transition hover:decoration-gold-soft">
              {t("onlineBook")}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
