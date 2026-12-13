import { ArrowUpRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { getContacts } from "@/lib/contact-server";
import { LINE_OA_ADD_URL, LINE_OA_ID } from "@/lib/line-oa";
import { PlatformIcon, PLATFORM_STYLE } from "./icons";

// ส่วน "ติดต่อเรา" ท้ายหน้าแรก: LINE OA เป็นแถวแรกเสมอ ตามด้วยช่องทางที่ Admin ตั้งไว้
export default async function ContactSection() {
  const contacts = await getContacts();
  const t = await getTranslations("contact");

  const rows = [
    { key: "oa", platform: "line" as const, href: LINE_OA_ADD_URL, name: `${t("lineOa")} ${LINE_OA_ID}` },
    ...contacts.map((c) => ({ key: c.platform, platform: c.platform, href: c.href, name: t(c.platform) })),
  ];

  return (
    <section id="contact" className="scroll-mt-24">
      <div className="mx-auto grid max-w-[1200px] gap-10 px-5 py-20 md:grid-cols-[1fr_1.1fr] md:gap-20 md:px-8 md:py-28">
        <div>
          <h2 className="font-display text-[clamp(2rem,4.2vw,3.2rem)]">{t("title")}</h2>
          <p className="mt-4 max-w-md text-cream/70">{t("subtitle")}</p>
        </div>

        <ul className="border-t border-cream/10">
          {rows.map((c) => (
            <li key={c.key}>
              <a
                href={c.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t("open", { name: c.name })}
                className="group flex min-h-[4.5rem] items-center gap-4 border-b border-cream/10 py-3 transition-colors hover:bg-cream/[0.04] md:px-3"
              >
                <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${PLATFORM_STYLE[c.platform]}`}>
                  <PlatformIcon platform={c.platform} className="h-6 w-6" />
                </span>
                <span className="font-display flex-1 text-[1.4rem]">{c.name}</span>
                <ArrowUpRight className="h-5 w-5 text-cream/40 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-gold-soft" aria-hidden />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
