import type { ServiceType } from "@/types/database";

export type BookingStatus = "pending_payment" | "confirmed" | "completed" | "delivered" | "cancelled";

export type AdminBooking = {
  id: string;
  booking_code: string;
  package_id: string;
  customer_name: string;
  customer_locale: string;
  contact_channel: string;
  contact_value: string;
  location: string | null;
  shoot_date: string;
  start_time_utc: string;
  end_time_utc: string;
  total_price: number;
  deposit_amount: number;
  currency: "THB" | "USD";
  payment_method: string;
  slip_url: string | null;
  status: BookingStatus;
  notes: string | null;
  created_at: string;
  people_count?: number;
  packages: { title_th: string; service_type?: ServiceType | null; duration_minutes?: number } | null;
};

export type BlockedDate = {
  id: string;
  blocked_date: string;
  start_time_utc: string | null;
  end_time_utc: string | null;
  reason: string | null;
};

// ชื่อสถานะตามขั้นตอนงานจริง (ค่าในฐานข้อมูลยังเป็นภาษาอังกฤษเดิม)
export const STATUS_LABEL: Record<BookingStatus, string> = {
  pending_payment: "รอตรวจสลิป",
  confirmed: "ยืนยันคิว",
  completed: "ถ่ายเสร็จแล้ว",
  delivered: "ส่งงานแล้ว",
  cancelled: "ยกเลิก",
};

export const STATUS_STYLE: Record<BookingStatus, string> = {
  pending_payment: "bg-amber-400/15 text-amber-200 ring-1 ring-amber-300/30",
  confirmed: "bg-emerald-400/15 text-emerald-200 ring-1 ring-emerald-300/30",
  completed: "bg-sky-400/15 text-sky-200 ring-1 ring-sky-300/30",
  delivered: "bg-gold/20 text-gold-soft ring-1 ring-gold/40",
  cancelled: "bg-red-400/10 text-red-300 ring-1 ring-red-300/25",
};

export const SERVICE_LABEL: Record<ServiceType, string> = {
  costume: "ชุดไทย / ชุดนักเรียน / ชุดนอก",
  graduation: "รับปริญญา",
  ordination: "งานบวช",
};

export const money = (n: number, c: "THB" | "USD") =>
  new Intl.NumberFormat("th-TH", {
    style: "currency",
    currency: c,
    maximumFractionDigits: c === "THB" ? 0 : 2,
  }).format(n);

export const dateTimeBkk = (iso: string) =>
  new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));

export const timeBkk = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));

export const inputCls =
  "w-full rounded-xl border border-cream/15 bg-night-3 px-3.5 py-2.5 text-base text-cream outline-none transition placeholder:text-cream/30 focus:border-gold md:text-sm";
