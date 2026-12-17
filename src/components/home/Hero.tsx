import { getLocale, getTranslations } from "next-intl/server";
import { LINE_OA_ADD_URL } from "@/lib/line-oa";
import { formatThb, type RateGroup } from "@/lib/rates";
import PhotoSlot from "@/components/ui/PhotoSlot";

// หน้าปกแบบ lookbook: หัวข้อใหญ่ซ้าย / รูปหลักในกรอบซุ้มโค้งขวา + รูปรองซ้อนมุมล่าง
// รูป: ใช้รูป Hero ที่ Admin ตั้งไว้ก่อน แล้วเติมด้วยรูปผลงาน
// ถ้ายังไม่มีรูปเลย จะเป็นกรอบรอรูป public/images/hero/hero-1.jpg และ hero-2.jpg (แนวตั้ง)
export default async function Hero({ imageUrls, groups }: { imageUrls: string[]; groups: RateGroup[] }) {
  const t = await getTranslations("hero");
  const locale = await getLocale();
  const prices = groups.flatMap((g) => g.options.map((o) => o.priceThb));
  const from = prices.length ? formatThb(Math.min(...prices), locale) : null;

  return (
    <section className="relative overflow-hidden">
      {/* แผ่นสีชมพูเข้มขึ้นด้านขวา ให้ความรู้สึกหน้าคู่ของ lookbook */}
      <div aria-hidden className="absolute inset-y-0 right-0 hidden w-[38%] bg-blush md:block" />

      <div className="relative mx-auto grid max-w-[1280px] gap-14 px-5 pb-20 pt-12 md:grid-cols-12 md:gap-8 md:px-10 md:pb-32 md:pt-20">
        <div className="md:col-span-6 md:self-center md:pr-6">
          {from && <p className="text-sm text-champagne-ink">{t("fromPrice", { price: from })}</p>}
          <h1 className="font-display hero-title mt-6 text-espresso">
            <span className="block">{t("title")}</span>
            <span className="block md:pl-[12%]">{t("title2")}</span>
          </h1>
          <p className="mt-8 max-w-md text-[1.05rem] text-cocoa">{t("subtitle")}</p>

          <div className="mt-11 flex flex-wrap items-center gap-x-8 gap-y-4">
            <a
              href={LINE_OA_ADD_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-rosewood px-8 text-[0.95rem] text-white transition-colors hover:bg-rosewood-deep"
            >
              {t("cta")}
            </a>
            <a href="#packages" className="ms-link min-h-12 content-center text-[0.95rem] text-espresso">
              {t("prices")}
            </a>
          </div>
        </div>

        <div className="relative md:col-span-6 md:col-start-7">
          <div className="relative ml-auto w-[86%] md:w-[82%]">
            <PhotoSlot
              file="hero/hero-1.jpg"
              src={imageUrls[0]}
              alt={t("photoAlt")}
              hint={imageUrls[0] ? undefined : "Hero"}
              className="arch aspect-[4/5] w-full"
            />
          </div>
          <div className="absolute bottom-[-6%] left-0 w-[40%] bg-paper p-2 md:bottom-[-8%] md:p-2.5">
            <PhotoSlot
              file="hero/hero-2.jpg"
              src={imageUrls[1]}
              alt={t("photoAlt")}
              hint={imageUrls[1] ? undefined : "Hero"}
              className="aspect-[3/4] w-full rounded-[2px]"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
