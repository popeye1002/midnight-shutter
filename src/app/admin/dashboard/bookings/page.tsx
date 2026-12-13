import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/admin";
import BookingManager from "@/components/admin/BookingManager";
import type { AdminBooking, BookingStatus } from "@/types/admin";
import type { Package } from "@/types/database";

const VALID = ["pending_payment", "confirmed", "completed", "delivered", "cancelled"];

export default async function BookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireAdmin();
  const { status } = await searchParams;
  const supabase = await createClient();
  const [bRes, pRes] = await Promise.all([
    supabase.from("bookings").select("*, packages(title_th, service_type, duration_minutes)").order("created_at", { ascending: false }),
    // แอดมินเห็นแพ็กเกจทุกตัว (ใช้ตัวเดียวกับหน้าจองลูกค้า)
    supabase.from("packages").select("*").order("sort_order").order("price_thb"),
  ]);
  if (bRes.error) console.error("[bookings]", bRes.error.message);
  if (pRes.error) console.error("[bookings] packages", pRes.error.message);
  const initial = (VALID.includes(status ?? "") ? status : "all") as BookingStatus | "all";

  return (
    <div className="space-y-6">
      <h1 className="font-display text-[clamp(1.8rem,4vw,2.4rem)]">คิวงาน</h1>
      <BookingManager
        key={initial}
        bookings={(bRes.data ?? []) as AdminBooking[]}
        packages={(pRes.data ?? []) as Package[]}
        initialFilter={initial}
      />
    </div>
  );
}
