import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/admin";
import PortfolioManager from "@/components/admin/PortfolioManager";
import type { Category, PortfolioItem } from "@/types/database";

export default async function PortfolioAdminPage() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("portfolio_items").select("*").order("pin_order", { ascending: true, nullsFirst: false }).order("display_order");
  // เรียงเหมือนหน้าแรก: รูปปักหมุด 1, 2, 3... ก่อน แล้วตามด้วยรูปอื่นตามลำดับเดิม
  if (error) console.error("[portfolio]", error.message);
  // ส่งทุกหมวดไป ตัวฟอร์มอัปโหลดจะใช้เฉพาะหมวดที่เปิดใช้งาน ส่วนรูปเดิมที่อยู่หมวดซึ่งซ่อนแล้วยังแสดงชื่อหมวดได้
  const { data: cats, error: catErr } = await supabase.from("categories").select("*").order("sort_order");
  if (catErr) console.error("[portfolio] categories", catErr.message);
  const categories = (cats ?? []) as Category[];

  return (
    <div className="space-y-6">
      <h1 className="font-display text-[clamp(1.8rem,4vw,2.4rem)]">ผลงาน</h1>
      <PortfolioManager items={(data ?? []) as PortfolioItem[]} categories={categories} />
    </div>
  );
}
