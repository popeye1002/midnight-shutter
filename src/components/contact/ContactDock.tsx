import { getTranslations } from "next-intl/server";
import { getContacts } from "@/lib/contact-server";
import ContactFab from "./ContactFab";

// ปุ่มลอย "ทักหาเรา" มุมขวาล่าง แสดงทุกหน้าฝั่งลูกค้า
// ปุ่มหลักไป LINE OA เสมอ; ช่องทางที่ Admin ตั้งไว้แสดงในปุ่ม "ช่องทางอื่น"
export default async function ContactDock() {
  const contacts = await getContacts();
  const t = await getTranslations("contact");

  return (
    <ContactFab
      title={t("title")}
      chatLabel={t("chat")}
      moreLabel={t("more")}
      contacts={contacts.map((c) => ({
        platform: c.platform,
        href: c.href,
        label: t(c.platform),
        openLabel: t("open", { name: t(c.platform) }),
      }))}
    />
  );
}
