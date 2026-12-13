import { getTranslations } from "next-intl/server";
import { getLocale } from "next-intl/server";
import { LINE_OA_ADD_URL } from "@/lib/line-oa";
import { formatThb, type RateGroup } from "@/lib/rates";
import PhotoSlot from "@/components/ui/PhotoSlot";

// การ์ดโพลาลอยด์ 3 ใบด้านขวา: ใช้รูป Hero ที่ Admin ตั้งไว้ก่อน แล้วเติมด้วยรูปผลงาน
// ถ้ายังไม่มีรูปเลย จะเป็นกรอบรอรูป public/images/hero/hero-1.jpg / hero-2.jpg / hero-3.jpg (แนวตั้ง 4:5)
const CARDS = [
  { file: "hero/hero-1.jpg", pos: "left-[4%] top-[8%] w-[54%] -rotate-[7deg] z-[2]" },
  { file: "hero/hero-2.jpg", pos: "right-[2%] top-0 w-[50%] rotate-[5deg] z-[1]" },
  { file: "hero/hero-3.jpg", pos: "right-[14%] bottom-0 w-[48%] -rotate-[2deg] z-[3]" },
];

export default async function Hero({ imageUrls, groups }: { imageUrls: string[]; groups: RateGroup[] }) {
  const t = await getTranslations("hero");
  const locale = await getLocale();
  const from = formatThb(Math.min(...groups.flatMap((g) => g.options.map((o) => o.priceThb))), locale);

  return (
    <section className="grain relative overflow-hidden border-b border-cream/10">
      <div className="mx-auto grid max-w-[1200px] items-center gap-14 px-5 pb-20 pt-14 md:grid-cols-[1.05fr_1fr] md:gap-10 md:px-8 md:pb-28 md:pt-24">
        <div>
          <p className="text-sm text-gold-soft">{t("fromPrice", { price: from })}</p>
          <h1 className="font-display mt-4 text-[clamp(2.2rem,4.8vw,4rem)] text-cream">
            <span className="block">{t("title")}</span>
            <span className="block text-gold-soft">{t("title2")}</span>
          </h1>
          <p className="mt-6 max-w-lg text-base text-cream/75 md:text-lg">{t("subtitle")}</p>

          <div className="mt-10 flex flex-wrap gap-3">
            <a
              href={LINE_OA_ADD_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-gold px-8 text-[0.95rem] font-medium text-night transition hover:bg-gold-soft"
            >
              {t("cta")}
            </a>
            <a
              href="#packages"
              className="inline-flex min-h-12 items-center justify-center rounded-full border border-cream/25 px-8 text-[0.95rem] font-medium text-cream transition hover:border-gold-soft hover:text-gold-soft"
            >
              {t("prices")}
            </a>
          </div>
        </div>

        {/* ชุดการ์ดโพลาลอยด์ */}
        <div className="relative mx-auto aspect-[1/1.02] w-full max-w-[520px]">
          {CARDS.map((c, i) => (
            <figure
              key={c.file}
              className={`polaroid absolute bg-cream p-2.5 pb-10 shadow-[0_30px_60px_-20px_rgba(0,0,0,0.7)] md:p-3 md:pb-12 ${c.pos}`}
            >
              <PhotoSlot
                file={c.file}
                src={imageUrls[i]}
                alt={t("photoAlt")}
                hint={imageUrls[i] ? undefined : "Hero 4:5"}
                className="aspect-[4/5] w-full"
              />
              <figcaption className="font-display absolute inset-x-3 bottom-2.5 text-center text-[0.95rem] italic text-night/70 md:bottom-3.5">
                Midnight Shutter
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
