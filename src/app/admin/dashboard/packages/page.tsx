import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/admin";
import PackageManager from "@/components/admin/PackageManager";
import type { Package } from "@/types/database";

export default async function PackagesAdminPage() {
  await requireAdmin();
  const supabase = await createClient();
  // admin เห็นทุกรายการ รวมที่ปิดใช้งาน (ตาม policy packages_admin_read_all)
  const { data, error } = await supabase.from("packages").select("*").order("is_active", { ascending: false }).order("sort_order").order("price_thb");
  if (error) console.error("[packages]", error.message);

  return (
    <div className="space-y-6">
      <h1 className="font-display text-[clamp(1.8rem,4vw,2.4rem)]">แพ็กเกจ</h1>
      <PackageManager packages={(data ?? []) as Package[]} />
    </div>
  );
}
