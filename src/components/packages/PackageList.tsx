import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/routing";
import { pick } from "@/lib/localized";
import { priceLabel } from "@/lib/pricing";
import type { Package } from "@/types/database";

// แพ็กเกจแบบรายการ editorial: ชื่อ+รายละเอียดซ้าย ราคาและปุ่มจองขวา (มือถือเรียงเป็นแนวตั้ง)
export default async function PackageList({ packages }: { packages: Package[] }) {
  const t = await getTranslations("packages");
  const locale = await getLocale();
  return (
    <section id="packages" className="scroll-mt-20 bg-white">
      <div className="mx-auto max-w-[1200px] px-5 py-20 md:px-8 md:py-28">
        <h2 className="font-display mb-10 text-[clamp(2rem,4.6vw,3.5rem)] md:mb-14">{t("title")}</h2>
        {packages.length === 0 ? (
          <p className="text-espresso/60">{t("empty")}</p>
        ) : (
          <ul className="border-t border-espresso/15">
            {packages.map((p) => {
              const desc = pick(p, "description", locale);
              return (
                <li key={p.id}>
                  <article className="grid gap-6 border-b border-espresso/15 py-8 transition-colors hover:bg-blush/25 md:grid-cols-[1fr_auto] md:items-center md:gap-12 md:px-4 md:py-10">
                    <div>
                      <h3 className="font-display text-[1.65rem] md:text-[2rem]">{pick(p, "title", locale)}</h3>
                      <p className="mt-2 text-sm text-espresso/60">
                        {t("duration", { minutes: p.duration_minutes })} · {t("deposit", { percent: p.deposit_percent })}
                      </p>
                      {desc && <p className="mt-4 max-w-prose whitespace-pre-line text-[0.95rem] text-espresso/75">{desc}</p>}
                    </div>

                    <div className="flex flex-col gap-5 md:items-end md:text-right">
                      <p className="font-display text-[1.9rem] md:text-[2.2rem]">{priceLabel(p, locale)}</p>
                      <Link
                        href={{ pathname: "/book", query: { package: p.id } }}
                        className="inline-flex min-h-12 items-center justify-center rounded-full bg-rosewood px-8 text-[0.95rem] font-medium text-white transition hover:bg-rosewood-deep"
                      >
                        {t("select")}
                      </Link>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
