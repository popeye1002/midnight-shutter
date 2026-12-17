import { getTranslations } from "next-intl/server";
import { LINE_OA_ADD_URL, LINE_OA_ID } from "@/lib/line-oa";
import CookieSettingsButton from "@/components/consent/CookieSettingsButton";

// ท้ายเว็บ: ชื่อแบรนด์ตัวใหญ่แบบลายเซ็นปิดเล่ม + ลิงก์เล็ก
export default async function Footer() {
  const t = await getTranslations("cookies");
  return (
    <footer className="bg-blush">
      <div className="mx-auto max-w-[1280px] px-5 pb-28 pt-20 md:px-10 md:pb-12 md:pt-28">
        <p className="font-display text-[clamp(3rem,11vw,9rem)] italic leading-[0.9] tracking-[-0.03em] text-espresso">
          Midnight Shutter
        </p>
        <div className="mt-12 flex flex-wrap items-center gap-x-8 gap-y-3 border-t border-espresso/15 pt-6 text-sm text-cocoa">
          <span>Bangkok</span>
          <a href={LINE_OA_ADD_URL} target="_blank" rel="noopener noreferrer" className="ms-link hover:text-rosewood">
            LINE {LINE_OA_ID}
          </a>
          <CookieSettingsButton label={t("footerLink")} />
          <span className="md:ml-auto">© {new Date().getFullYear()} Midnight Shutter</span>
        </div>
      </div>
    </footer>
  );
}
