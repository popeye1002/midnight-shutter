import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/admin";
import { todayBkk } from "@/lib/time";
import BlockedDatesManager from "@/components/admin/BlockedDatesManager";
import type { BlockedDate } from "@/types/admin";

export default async function BlockedDatesPage() {
  await requireAdmin();
  const supabase = await createClient();
  // แสดงเฉพาะวันนี้เป็นต้นไป (ตามเวลาไทย)
  const { data, error } = await supabase
    .from("blocked_dates").select("*")
    .gte("blocked_date", todayBkk())
    .order("blocked_date").order("start_time_utc");
  if (error) console.error("[blocked-dates]", error.message);

  return (
    <div className="space-y-6">
      <h1 className="font-display text-[clamp(1.8rem,4vw,2.4rem)]">วันหยุด / ปิดรับงาน</h1>
      <BlockedDatesManager rows={(data ?? []) as BlockedDate[]} today={todayBkk()} />
    </div>
  );
}
