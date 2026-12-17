import NextLink from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import LanguageSwitcher from "./LanguageSwitcher";
import { SHOW_TEAM_SECTION } from "@/lib/site-config";

// แถบหัวเว็บแบบนิตยสาร: ชื่อแบรนด์ตัวเอียง + เมนูตัวหนังสือ + ปุ่มจองคิวปุ่มเดียว
// (ช่องทาง LINE อยู่ที่ปุ่มลอยมุมขวาล่างแล้ว จึงไม่ซ้ำที่หัวเว็บ)
export default async function Header() {
  const t = await getTranslations("nav");
  const locale = await getLocale();

  // ลิงก์มี /{locale} นำหน้าตรง ๆ เพื่อให้ hash ทำงานทั้งจากหน้าแรกและหน้าจอง
  const items = [
    { label: t("gallery"), href: `/${locale}#gallery` },
    // ถ้าซ่อนทีมไว้ ลิงก์นี้ยังพาไปส่วนโลเคชัน/ช่วงแสงที่ยังแสดงอยู่ (id="studio") จึงไม่ค้าง
    { label: SHOW_TEAM_SECTION ? t("studio") : t("locations"), href: `/${locale}#studio` },
    { label: t("packages"), href: `/${locale}#packages` },
    { label: t("plan"), href: `/${locale}#plan` },
  ];

  const link = "whitespace-nowrap text-[0.9rem] text-cocoa transition-colors hover:text-rosewood";

  return (
    <header className="sticky top-0 z-30 border-b border-espresso/10 bg-paper/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-6 px-5 py-4 md:px-10">
        <NextLink href={`/${locale}`} className="font-display whitespace-nowrap text-[1.2rem] italic leading-none tracking-[-0.01em] text-espresso sm:text-[1.45rem]">
          Midnight Shutter
        </NextLink>

        <nav className="hidden items-center gap-9 lg:flex" aria-label="Main">
          {items.map((i) => (
            <NextLink key={i.href} href={i.href} className={link}>
              {i.label}
            </NextLink>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <LanguageSwitcher />
          <NextLink
            href={`/${locale}/book`}
            className="inline-flex h-10 items-center whitespace-nowrap rounded-full bg-rosewood px-4 text-sm sm:px-5 text-white transition-colors hover:bg-rosewood-deep"
          >
            {t("book")}
          </NextLink>
        </div>
      </div>

      {/* มือถือ/แท็บเล็ต: เมนูเลื่อนแนวนอน ไม่ตกบรรทัดแม้ภาษาที่คำยาว */}
      <nav className="no-scrollbar flex gap-7 overflow-x-auto border-t border-espresso/[0.06] px-5 py-2.5 lg:hidden" aria-label="Main">
        {items.map((i) => (
          <NextLink key={i.href} href={i.href} className={link}>
            {i.label}
          </NextLink>
        ))}
      </nav>
    </header>
  );
}
