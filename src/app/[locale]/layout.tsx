import type { Metadata } from "next";
import {
  Bodoni_Moda,
  IBM_Plex_Sans_Thai,
  Jost,
  Noto_Sans_JP,
  Noto_Sans_KR,
  Noto_Sans_TC,
  Noto_Serif_JP,
  Noto_Serif_KR,
  Noto_Serif_TC,
  Taviraj,
} from "next/font/google";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import ContactDock from "@/components/contact/ContactDock";
import AnalyticsTracker from "@/components/analytics/AnalyticsTracker";
import CookieConsent from "@/components/consent/CookieConsent";
import "../globals.css";

// ฟอนต์ชุด "Rosewater": หัวข้อ Bodoni Moda (ไดโดนแบบนิตยสารแฟชั่น) + Taviraj (เซอริฟไทยมีหัว)
// เนื้อหา Jost (เรขาคณิตแบบ lookbook) + IBM Plex Sans Thai — ครบทั้งไทย / ละติน / จีน / ญี่ปุ่น / เกาหลี
// ฟอนต์ที่ไม่ใช่ละตินตั้ง preload:false ระบบจะโหลดเฉพาะส่วนที่หน้านั้นใช้จริง (unicode-range)
const jost = Jost({ subsets: ["latin", "latin-ext"], variable: "--font-jost", display: "swap" });
const plexThai = IBM_Plex_Sans_Thai({ subsets: ["thai", "latin"], weight: ["300", "400", "500", "600"], preload: false, variable: "--font-plex-thai", display: "swap" });
const tc = Noto_Sans_TC({ preload: false, variable: "--font-tc", display: "swap" });
const kr = Noto_Sans_KR({ preload: false, variable: "--font-kr", display: "swap" });
const jp = Noto_Sans_JP({ preload: false, variable: "--font-jp", display: "swap" });

const bodoni = Bodoni_Moda({ subsets: ["latin", "latin-ext"], style: ["normal", "italic"], axes: ["opsz"], variable: "--font-bodoni", display: "swap" });
const taviraj = Taviraj({ subsets: ["thai", "latin"], weight: ["300", "400", "500"], style: ["normal", "italic"], preload: false, variable: "--font-taviraj", display: "swap" });
const serifTc = Noto_Serif_TC({ preload: false, variable: "--font-serif-tc", display: "swap" });
const serifKr = Noto_Serif_KR({ preload: false, variable: "--font-serif-kr", display: "swap" });
const serifJp = Noto_Serif_JP({ preload: false, variable: "--font-serif-jp", display: "swap" });

const fontVars = [jost, plexThai, tc, kr, jp, bodoni, taviraj, serifTc, serifKr, serifJp]
  .map((f) => f.variable)
  .join(" ");

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return { title: t("title"), description: t("description") };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  return (
    <html lang={locale}>
      <body className={`site ${fontVars} antialiased`}>
        <NextIntlClientProvider>
          {children}
          <ContactDock />
          <AnalyticsTracker />
          <CookieConsent />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
