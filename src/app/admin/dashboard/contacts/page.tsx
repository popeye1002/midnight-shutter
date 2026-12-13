import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/admin";
import ContactManager from "@/components/admin/ContactManager";
import type { ContactLink } from "@/types/database";

export default async function ContactsAdminPage() {
  await requireAdmin();
  const supabase = await createClient();
  // admin เห็นทุกรายการ รวมที่ปิดใช้งาน (policy contact_links_read)
  const { data, error } = await supabase.from("contact_links").select("*").order("sort_order");
  if (error) console.error("[contacts]", error.message);

  return (
    <div className="space-y-6">
      <h1 className="font-display text-[clamp(1.8rem,4vw,2.4rem)]">ช่องทางติดต่อ</h1>
      <ContactManager links={(data ?? []) as ContactLink[]} loadError={error?.message ?? null} />
    </div>
  );
}
