import NextLink from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { LINE_OA_ADD_URL } from "@/lib/line-oa";
import LanguageSwitcher from "./LanguageSwitcher";
import { SHOW_TEAM_SECTION } from "@/lib/site-config";

export default async function Header() {
  const t = await getTranslations("nav");
  const tc = await getTranslations("contact");
  const locale = await getLocale();

  // ลิงก์มี /{locale} นำหน้าตรง ๆ เพื่อให้ hash ทำงานทั้งจากหน้าแรกและหน้าจอง
  const items = [
    // ถ้าซ่อนทีมไว้ ลิงก์นี้ยังพาไปส่วนโลเคชัน/ช่วงแสงที่ยังแสดงอยู่ (id="studio") จึงไม่ค้าง
    { label: SHOW_TEAM_SECTION ? t("studio") : t("locations"), href: `/${locale}#studio` },
    { label: t("gallery"), href: `/${locale}#gallery` },
    { label: t("packages"), href: `/${locale}#packages` },
    { label: t("plan"), href: `/${locale}#plan` },
    { label: t("book"), href: `/${locale}/book` },
  ];

  const link = "whitespace-nowrap text-sm text-cream/65 transition hover:text-gold-soft";

  return (
    <header className="sticky top-0 z-30 border-b border-cream/10 bg-night/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-5 py-3 md:px-8">
        <NextLink href={`/${locale}`} className="font-display text-[1.35rem] italic leading-none text-cream">
          Midnight <span className="text-gold-soft">Shutter</span>
        </NextLink>

        <nav className="hidden items-center gap-7 lg:flex" aria-label="Main">
          {items.map((i) => (
            <NextLink key={i.href} href={i.href} className={link}>
              {i.label}
            </NextLink>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <a
            href={LINE_OA_ADD_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden h-10 items-center rounded-full bg-gold px-4 text-sm font-medium text-night transition hover:bg-gold-soft sm:inline-flex"
          >
            {tc("chat")}
          </a>
          <LanguageSwitcher />
        </div>
      </div>

      {/* มือถือ/แท็บเล็ต: เมนูเลื่อนแนวนอน ไม่ตกบรรทัดแม้ภาษาที่คำยาว */}
      <nav className="no-scrollbar flex gap-6 overflow-x-auto border-t border-cream/5 px-5 py-2.5 lg:hidden" aria-label="Main">
        {items.map((i) => (
          <NextLink key={i.href} href={i.href} className={link}>
            {i.label}
          </NextLink>
        ))}
      </nav>
    </header>
  );
}
