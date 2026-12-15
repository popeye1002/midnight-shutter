import { getTranslations } from "next-intl/server";
import { LINE_OA_ADD_URL, LINE_OA_ID } from "@/lib/line-oa";
import CookieSettingsButton from "@/components/consent/CookieSettingsButton";

export default async function Footer() {
  const t = await getTranslations("cookies");
  return (
    <footer className="border-t border-cream/10 bg-night">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-5 py-10 pb-28 text-sm text-mist md:px-8 md:pb-10">
        <span className="font-display text-lg italic text-cream">
          Midnight <span className="text-gold-soft">Shutter</span>
        </span>
        <a href={LINE_OA_ADD_URL} target="_blank" rel="noopener noreferrer" className="hover:text-gold-soft">
          LINE {LINE_OA_ID}
        </a>
        <CookieSettingsButton label={t("footerLink")} />
        <span>© {new Date().getFullYear()} Midnight Shutter</span>
      </div>
    </footer>
  );
}
