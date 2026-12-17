import { ArrowUpRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { getContacts } from "@/lib/contact-server";
import { LINE_OA_ADD_URL, LINE_OA_ID } from "@/lib/line-oa";
import { PlatformIcon } from "./icons";

// ส่วน "ติดต่อ" ท้ายหน้าแรก: LINE OA เป็นแถวแรกเสมอ ตามด้วยช่องทางที่ Admin ตั้งไว้
// แสดงเป็นรายการตัวหนังสือใหญ่ ไอคอนสีเดียวกับธีม (ไม่ใช้วงกลมสีแบรนด์)
export default async function ContactSection() {
  const contacts = await getContacts();
  const t = await getTranslations("contact");

  const rows = [
    { key: "oa", platform: "line" as const, href: LINE_OA_ADD_URL, name: `${t("lineOa")} ${LINE_OA_ID}` },
    ...contacts.map((c) => ({ key: c.platform, platform: c.platform, href: c.href, name: t(c.platform) })),
  ];

  return (
    <section id="contact" className="scroll-mt-24 border-t border-espresso/10">
      <div className="mx-auto grid max-w-[1280px] gap-12 px-5 py-24 md:grid-cols-12 md:gap-8 md:px-10 md:py-36">
        <div className="md:col-span-5">
          <h2 className="font-display text-[clamp(2.4rem,5vw,4rem)]">{t("title")}</h2>
          <p className="mt-6 max-w-sm text-cocoa">{t("subtitle")}</p>
        </div>

        <ul className="border-t border-espresso/15 md:col-span-6 md:col-start-7">
          {rows.map((c) => (
            <li key={c.key}>
              <a
                href={c.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t("open", { name: c.name })}
                className="group flex min-h-[5rem] items-center gap-5 border-b border-espresso/15 py-4"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-espresso/20 text-espresso transition-colors group-hover:border-rosewood group-hover:text-rosewood">
                  <PlatformIcon platform={c.platform} className="h-5 w-5" />
                </span>
                <span className="font-display flex-1 text-[clamp(1.4rem,2.4vw,1.9rem)] transition-colors group-hover:text-rosewood">{c.name}</span>
                <ArrowUpRight className="h-5 w-5 text-cocoa transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-rosewood" aria-hidden />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
