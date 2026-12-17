import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/admin";
import { STATUS_LABEL, STATUS_STYLE, dateTimeBkk, money } from "@/types/admin";
import type { BookingStatus } from "@/types/admin";

type Row = {
  booking_code: string; customer_name: string; status: BookingStatus;
  deposit_amount: number; currency: "THB" | "USD"; start_time_utc: string;
};

const FLOW: BookingStatus[] = ["pending_payment", "confirmed", "completed", "delivered"];

export default async function DashboardPage() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .select("booking_code,customer_name,status,deposit_amount,currency,start_time_utc");
  if (error) console.error("[dashboard]", error.message);
  const rows = (data ?? []) as Row[];

  // มัดจำที่ได้รับแล้ว = คิวที่ผ่านการตรวจสลิป (ยืนยัน / ถ่ายเสร็จ / ส่งงานแล้ว)
  const paid = rows.filter((r) => r.status === "confirmed" || r.status === "completed" || r.status === "delivered");
  const sum = (c: "THB" | "USD") => paid.filter((r) => r.currency === c).reduce((s, r) => s + Number(r.deposit_amount), 0);

  const now = Date.now();
  const upcoming = rows
    .filter((r) => r.status === "confirmed" && new Date(r.start_time_utc).getTime() > now)
    .sort((a, b) => a.start_time_utc.localeCompare(b.start_time_utc))
    .slice(0, 6);

  return (
    <div className="space-y-10">
      <h1 className="font-display text-[clamp(1.8rem,4vw,2.4rem)]">ภาพรวม</h1>

      <section>
        <h2 className="mb-3 text-sm text-espresso/55">คิวตามขั้นตอนงาน</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {FLOW.map((s, i) => (
            <Link
              key={s}
              href={`/admin/dashboard/bookings?status=${s}`}
              className="group rounded-2xl border border-espresso/10 bg-card p-5 transition hover:-translate-y-0.5 hover:border-rosewood/40"
            >
              <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs ${STATUS_STYLE[s]}`}>{i + 1}. {STATUS_LABEL[s]}</span>
              <p className="font-display mt-3 text-[2.2rem] leading-none tabular-nums">{rows.filter((r) => r.status === s).length}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-rosewood/25 bg-rosewood/[0.06] p-5">
          <p className="text-sm text-espresso/60">มัดจำที่ได้รับแล้ว (THB)</p>
          <p className="font-display mt-2 text-[2rem] tabular-nums text-rosewood">{money(sum("THB"), "THB")}</p>
        </div>
        <div className="rounded-2xl border border-rosewood/25 bg-rosewood/[0.06] p-5">
          <p className="text-sm text-espresso/60">มัดจำที่ได้รับแล้ว (USD)</p>
          <p className="font-display mt-2 text-[2rem] tabular-nums text-rosewood">{money(sum("USD"), "USD")}</p>
        </div>
        <p className="text-xs text-espresso/45 sm:col-span-2">นับเฉพาะคิวที่ตรวจสลิปแล้ว (ยืนยันคิว / ถ่ายเสร็จแล้ว / ส่งงานแล้ว) แยกตามสกุลเงินที่ลูกค้าจ่ายจริง</p>
      </section>

      <section>
        <h2 className="font-display mb-3 text-[1.3rem]">คิวที่ใกล้ถึง</h2>
        {upcoming.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-espresso/15 px-5 py-8 text-center text-sm text-espresso/50">ยังไม่มีคิวที่ยืนยันแล้วและยังไม่ถึงวัน</p>
        ) : (
          <ul className="divide-y divide-espresso/10 rounded-2xl border border-espresso/10 bg-card">
            {upcoming.map((r) => (
              <li key={r.booking_code} className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-5 py-3.5 text-sm">
                <span>{r.customer_name} <span className="font-mono text-xs text-espresso/40">{r.booking_code}</span></span>
                <span className="tabular-nums text-espresso/70">{dateTimeBkk(r.start_time_utc)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
