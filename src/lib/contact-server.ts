import { createClient } from "@/lib/supabase/server";
import { contactHref, PLATFORMS } from "@/lib/contact";
import type { ContactLink, ContactPlatform } from "@/types/database";

export type ResolvedContact = { platform: ContactPlatform; href: string };

// ดึงช่องทางติดต่อที่เปิดใช้งาน แล้วแปลงเป็นลิงก์ที่กดได้ (ข้ามรายการที่ค่าไม่ถูกต้อง)
// ถ้าตารางยังไม่ถูกสร้าง/โหลดไม่ได้ จะคืนรายการว่าง เพื่อไม่ให้หน้าเว็บทั้งหน้าพัง
export async function getContacts(): Promise<ResolvedContact[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("contact_links")
      .select("platform,value,is_active,sort_order")
      .eq("is_active", true)
      .order("sort_order");
    if (error) {
      console.error("[contact] load failed:", error.message);
      return [];
    }
    return ((data ?? []) as ContactLink[])
      .filter((c) => PLATFORMS.includes(c.platform))
      .map((c) => ({ platform: c.platform, href: contactHref(c.platform, c.value) }))
      .filter((c): c is ResolvedContact => c.href !== null);
  } catch (e) {
    console.error("[contact] unexpected:", e);
    return [];
  }
}
