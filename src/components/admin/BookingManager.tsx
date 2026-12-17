"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, FileImage, Loader2, MessageCircle, Pencil, Plus, Search, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { calcAmounts, currencyFor } from "@/lib/pricing";
import { LINE_OA_ID, lineOaMessageUrl } from "@/lib/line-oa";
import {
  SERVICE_LABEL, STATUS_LABEL, STATUS_STYLE, dateTimeBkk, inputCls, money, timeBkk,
  type AdminBooking, type BookingStatus,
} from "@/types/admin";
import type { ContactChannel, Package, PaymentMethod, ServiceType } from "@/types/database";

const STATUSES: BookingStatus[] = ["pending_payment", "confirmed", "completed", "delivered", "cancelled"];
const SERVICES: ServiceType[] = ["costume", "graduation", "ordination"];
const CHANNELS: ContactChannel[] = ["LINE", "IG", "WhatsApp", "Email"];
const METHODS: { id: PaymentMethod; label: string }[] = [
  { id: "promptpay", label: "PromptPay (THB)" },
  { id: "paypal", label: "PayPal (USD)" },
  { id: "wise", label: "Wise (USD)" },
];

// ขั้นตอนสถานะ (ตรงกับ trigger ในฐานข้อมูล: ย้อนกลับ/ข้ามขั้นไม่ได้)
const ACTIONS: Record<BookingStatus, { to: BookingStatus; label: string; primary?: boolean }[]> = {
  pending_payment: [{ to: "confirmed", label: "สลิปถูกต้อง · ยืนยันคิว", primary: true }, { to: "cancelled", label: "ยกเลิก" }],
  confirmed: [{ to: "completed", label: "ถ่ายเสร็จแล้ว", primary: true }, { to: "cancelled", label: "ยกเลิก" }],
  completed: [{ to: "delivered", label: "ส่งงานแล้ว", primary: true }],
  delivered: [],
  cancelled: [],
};

// แปลง error จากฐานข้อมูลเป็นภาษาคน
function dbError(msg: string, code?: string): string {
  if (code === "23P01") return "ช่วงเวลานี้ชนกับคิวอื่นที่ยังไม่ยกเลิก";
  if (/start_in_past/.test(msg)) return "วันเวลาที่เลือกผ่านไปแล้ว";
  if (/slot_blocked/.test(msg)) return "วัน/เวลานี้ถูกปิดรับงานไว้ (ดูที่เมนูวันหยุด)";
  if (/invalid_status_transition/.test(msg)) return "เปลี่ยนสถานะข้ามขั้นหรือย้อนกลับไม่ได้";
  if (/currency_mismatch/.test(msg)) return "PromptPay ต้องเป็นเงินบาท / PayPal และ Wise ต้องเป็น USD";
  if (/invalid_package/.test(msg)) return "แพ็กเกจนี้ถูกปิดหรือไม่มีอยู่แล้ว";
  if (/too_many_pending/.test(msg)) return "ช่องทางติดต่อนี้มีคิวรอตรวจสลิปค้างอยู่ 5 คิวแล้ว";
  return msg;
}

type Draft = {
  id?: string;
  package_id: string; people: number; date: string; time: string;
  customer_name: string; contact_channel: ContactChannel; contact_value: string;
  location: string; notes: string; payment_method: PaymentMethod;
};

const bkkDate = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date(iso));

function summaryText(b: AdminBooking): string {
  const lines = [
    `📸 Midnight Shutter · ${b.booking_code}`,
    `สถานะ: ${STATUS_LABEL[b.status]}`,
    `👤 ${b.customer_name}`,
    `📦 ${b.packages?.title_th ?? "-"} · ${b.people_count ?? 2} คน`,
    `🗓 ${dateTimeBkk(b.start_time_utc)}–${timeBkk(b.end_time_utc)} น.`,
    `💰 ยอดรวม ${money(Number(b.total_price), b.currency)} · มัดจำ 10% ${money(Number(b.deposit_amount), b.currency)}`,
    `📞 ${b.contact_channel}: ${b.contact_value}`,
  ];
  if (b.location) lines.push(`📍 ${b.location}`);
  if (b.notes) lines.push(`📝 ${b.notes}`);
  lines.push(b.slip_url ? "✅ แนบสลิปแล้ว" : "⚠️ ยังไม่มีสลิปในระบบ");
  return lines.join("\n");
}

export default function BookingManager({
  bookings,
  packages,
  initialFilter,
}: {
  bookings: AdminBooking[];
  packages: Package[];
  initialFilter: BookingStatus | "all";
}) {
  const router = useRouter();
  const supabase = createClient();
  const [filter, setFilter] = useState<BookingStatus | "all">(initialFilter);
  const [service, setService] = useState<ServiceType | "all">("all");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"created" | "shoot">("created");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [slip, setSlip] = useState<{ b: AdminBooking; url: string } | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);

  const pkgById = useMemo(() => new Map(packages.map((p) => [p.id, p])), [packages]);
  const serviceOf = (b: AdminBooking) => b.packages?.service_type ?? pkgById.get(b.package_id)?.service_type ?? null;

  const visible = useMemo(() => {
    const term = q.trim().toLowerCase();
    return bookings
      .filter((b) => filter === "all" || b.status === filter)
      .filter((b) => service === "all" || serviceOf(b) === service)
      .filter((b) => !term || [b.customer_name, b.booking_code, b.contact_value].some((v) => v.toLowerCase().includes(term)))
      .sort((a, b) => (sort === "shoot" ? a.start_time_utc.localeCompare(b.start_time_utc) : b.created_at.localeCompare(a.created_at)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookings, filter, service, q, sort]);

  async function setStatus(b: AdminBooking, to: BookingStatus) {
    if (to === "cancelled" && !window.confirm(`ยกเลิกคิว ${b.booking_code} ของ ${b.customer_name}?`)) return;
    setBusy(b.id);
    setError(null);
    const { data, error: err } = await supabase.from("bookings").update({ status: to }).eq("id", b.id).select("id");
    setBusy(null);
    if (err) return setError("เปลี่ยนสถานะไม่สำเร็จ: " + dbError(err.message, err.code));
    if (!data?.length) return setError("เปลี่ยนสถานะไม่สำเร็จ: ไม่มีสิทธิ์หรือไม่พบรายการ (ลองล็อกอินใหม่)");
    setSlip(null);
    router.refresh();
  }

  async function openSlip(b: AdminBooking) {
    if (!b.slip_url) return;
    setBusy(b.id);
    const { data, error: err } = await supabase.storage.from("payment-slips").createSignedUrl(b.slip_url, 300);
    setBusy(null);
    if (err || !data) return setError("เปิดสลิปไม่สำเร็จ: " + (err?.message ?? "ไม่พบไฟล์"));
    setSlip({ b, url: data.signedUrl });
  }

  async function copySummary(b: AdminBooking) {
    try {
      await navigator.clipboard.writeText(summaryText(b));
      setCopied(b.id);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      setError("คัดลอกไม่สำเร็จ เบราว์เซอร์ไม่อนุญาตคลิปบอร์ด");
    }
  }

  function startCreate() {
    const first = packages.find((p) => p.is_active);
    setDraft({
      package_id: first?.id ?? "", people: 2, date: "", time: "09:00",
      customer_name: "", contact_channel: "LINE", contact_value: "", location: "", notes: "", payment_method: "promptpay",
    });
  }
  function startEdit(b: AdminBooking) {
    setDraft({
      id: b.id, package_id: b.package_id, people: b.people_count ?? 2,
      date: bkkDate(b.start_time_utc), time: timeBkk(b.start_time_utc),
      customer_name: b.customer_name, contact_channel: b.contact_channel as ContactChannel, contact_value: b.contact_value,
      location: b.location ?? "", notes: b.notes ?? "", payment_method: b.payment_method as PaymentMethod,
    });
  }

  async function saveDraft(e: React.FormEvent) {
    e.preventDefault();
    if (!draft) return;
    setError(null);
    if (!draft.package_id || !draft.date || !draft.time || !draft.customer_name.trim() || !draft.contact_value.trim()) {
      return setError("กรอกแพ็กเกจ วันที่ เวลา ชื่อ และช่องทางติดต่อให้ครบ");
    }
    const start = new Date(`${draft.date}T${draft.time}:00+07:00`);
    const currency = currencyFor(draft.payment_method);
    // ราคา/มัดจำ/เวลาจบ ฐานข้อมูลคำนวณทับให้เสมอ (ค่าที่ส่งไปเป็นแค่ค่าเริ่มต้น)
    const pkg = pkgById.get(draft.package_id);
    const amounts = pkg ? calcAmounts(pkg, currency, draft.people) : { total: 0, deposit: 0 };
    const row = {
      package_id: draft.package_id,
      people_count: draft.people,
      start_time_utc: start.toISOString(),
      end_time_utc: new Date(start.getTime() + (pkg?.duration_minutes ?? 60) * 60000).toISOString(),
      shoot_date: draft.date,
      customer_name: draft.customer_name.trim(),
      contact_channel: draft.contact_channel,
      contact_value: draft.contact_value.trim(),
      location: draft.location.trim() || null,
      notes: draft.notes.trim() || null,
      payment_method: draft.payment_method,
      currency,
      total_price: amounts.total,
      deposit_amount: amounts.deposit,
    };
    setBusy("draft");
    const res = draft.id
      ? await supabase.from("bookings").update(row).eq("id", draft.id).select("id")
      : await supabase.from("bookings").insert({ ...row, customer_locale: "th", status: "pending_payment" }).select("id");
    setBusy(null);
    if (res.error) return setError("บันทึกคิวไม่สำเร็จ: " + dbError(res.error.message, res.error.code));
    if (!res.data?.length) return setError("บันทึกไม่สำเร็จ: ไม่มีสิทธิ์หรือไม่พบรายการ (ลองล็อกอินใหม่)");
    setDraft(null);
    router.refresh();
  }

  const count = (s: BookingStatus | "all") => (s === "all" ? bookings.length : bookings.filter((b) => b.status === s).length);
  const chip = (on: boolean) =>
    `min-h-10 shrink-0 whitespace-nowrap rounded-full border px-4 text-sm transition ${on ? "border-rosewood bg-rosewood text-white" : "border-espresso/15 text-espresso/75 hover:border-rosewood/60"}`;

  return (
    <div className="space-y-5">
      {/* แถบเครื่องมือ */}
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-0 flex-[1_1_16rem]">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-espresso/40" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาชื่อ / รหัสจอง / ช่องทางติดต่อ" className={`${inputCls} pl-10`} />
        </label>
        <select value={sort} onChange={(e) => setSort(e.target.value as "created" | "shoot")} className={`${inputCls.replace("w-full", "")} w-full sm:w-auto`} aria-label="เรียงลำดับ">
          <option value="created">จองล่าสุดก่อน</option>
          <option value="shoot">วันถ่ายใกล้สุดก่อน</option>
        </select>
        <button onClick={startCreate} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-rosewood px-5 text-sm font-medium text-white transition hover:bg-rosewood-deep">
          <Plus className="h-4 w-4" aria-hidden /> สร้างคิวใหม่
        </button>
      </div>

      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {(["all", ...STATUSES] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)} aria-pressed={filter === f} className={chip(filter === f)}>
            {f === "all" ? "ทุกสถานะ" : STATUS_LABEL[f]} <span className="ml-1 opacity-60">{count(f)}</span>
          </button>
        ))}
      </div>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {(["all", ...SERVICES] as const).map((s) => (
          <button key={s} onClick={() => setService(s)} aria-pressed={service === s} className={chip(service === s)}>
            {s === "all" ? "ทุกประเภทงาน" : SERVICE_LABEL[s]}
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="flex items-start justify-between gap-3 rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-700">
          {error}
          <button onClick={() => setError(null)} aria-label="ปิด"><X className="h-4 w-4" /></button>
        </p>
      )}

      {visible.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-espresso/15 px-5 py-10 text-center text-sm text-espresso/50">ไม่มีคิวตามตัวกรองนี้</p>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {visible.map((b) => (
            <li key={b.id} className="flex flex-col rounded-2xl border border-espresso/10 bg-card p-5 transition hover:border-rosewood/30">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-display truncate text-[1.25rem]">{b.customer_name}</p>
                  <p className="mt-0.5 text-xs text-espresso/45"><span className="font-mono">{b.booking_code}</span> · ภาษา {b.customer_locale}</p>
                </div>
                <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${STATUS_STYLE[b.status]}`}>{STATUS_LABEL[b.status]}</span>
              </div>

              <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                <dt className="text-espresso/45">แพ็กเกจ</dt><dd>{b.packages?.title_th ?? "-"} · {b.people_count ?? 2} คน</dd>
                <dt className="text-espresso/45">วันเวลา</dt><dd>{dateTimeBkk(b.start_time_utc)}–{timeBkk(b.end_time_utc)} น.</dd>
                <dt className="text-espresso/45">ติดต่อ</dt><dd className="break-all">{b.contact_channel} · {b.contact_value}</dd>
                {b.location && (<><dt className="text-espresso/45">สถานที่</dt><dd>{b.location}</dd></>)}
                {b.notes && (<><dt className="text-espresso/45">หมายเหตุ</dt><dd className="whitespace-pre-line">{b.notes}</dd></>)}
              </dl>

              <div className="mt-4 flex items-end justify-between gap-4 rounded-xl bg-blush/70 px-4 py-3">
                <div>
                  <p className="text-xs text-espresso/45">ยอดรวม</p>
                  <p className="tabular-nums">{money(Number(b.total_price), b.currency)}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-espresso/45">มัดจำ 10% · {b.payment_method}</p>
                  <p className="font-display text-[1.35rem] tabular-nums text-rosewood">{money(Number(b.deposit_amount), b.currency)}</p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                {b.slip_url ? (
                  <button onClick={() => openSlip(b)} disabled={busy === b.id} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-espresso/20 px-4 text-sm hover:border-rosewood">
                    <FileImage className="h-4 w-4" aria-hidden /> ตรวจสลิป
                  </button>
                ) : (
                  <span className="text-xs text-amber-800/80">ยังไม่มีสลิปในระบบ</span>
                )}
                {ACTIONS[b.status].map((a) => (
                  <button
                    key={a.to} disabled={busy === b.id} onClick={() => setStatus(b, a.to)}
                    className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-sm transition disabled:opacity-50 ${
                      a.primary ? "bg-rosewood font-medium text-white hover:bg-rosewood-deep" : "border border-red-600/30 text-red-700 hover:bg-red-500/10"
                    }`}
                  >
                    {busy === b.id && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
                    {a.to === "confirmed" && !b.slip_url ? "ยืนยันคิว" : a.label}
                  </button>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 border-t border-espresso/10 pt-3 text-sm text-espresso/70">
                <button onClick={() => copySummary(b)} className="inline-flex min-h-9 items-center gap-1.5 hover:text-rosewood">
                  {copied === b.id ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
                  {copied === b.id ? "คัดลอกแล้ว" : "คัดลอกสรุปคิว"}
                </button>
                <a href={lineOaMessageUrl(summaryText(b))} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-1.5 hover:text-rosewood">
                  <MessageCircle className="h-4 w-4" aria-hidden /> ส่งเข้า LINE {LINE_OA_ID}
                </a>
                {(b.status === "pending_payment" || b.status === "confirmed") && (
                  <button onClick={() => startEdit(b)} className="inline-flex min-h-9 items-center gap-1.5 hover:text-rosewood">
                    <Pencil className="h-4 w-4" aria-hidden /> แก้ไขคิว
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* ตรวจสลิป */}
      {slip && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm md:items-center md:p-6" role="dialog" aria-modal="true" aria-label="ตรวจสลิปมัดจำ" onClick={() => setSlip(null)}>
          <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-espresso/10 bg-card md:rounded-3xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-espresso/10 px-5 py-4">
              <div>
                <p className="font-display text-[1.2rem]">ตรวจสลิป · {slip.b.customer_name}</p>
                <p className="text-sm text-rosewood">มัดจำที่ต้องได้รับ {money(Number(slip.b.deposit_amount), slip.b.currency)} ({slip.b.payment_method})</p>
              </div>
              <button onClick={() => setSlip(null)} aria-label="ปิด" className="rounded-full p-2 hover:bg-espresso/10"><X className="h-5 w-5" /></button>
            </div>
            <div className="min-h-0 flex-1 overflow-auto bg-blush p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={slip.url} alt={`สลิปของ ${slip.b.booking_code}`} className="mx-auto max-h-[60vh] w-auto rounded-lg" />
            </div>
            <div className="flex flex-wrap justify-end gap-2 border-t border-espresso/10 px-5 py-4">
              <a href={slip.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-full border border-espresso/20 px-4 text-sm">เปิดรูปเต็ม</a>
              {slip.b.status === "pending_payment" && (
                <button onClick={() => setStatus(slip.b, "confirmed")} disabled={busy === slip.b.id} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-rosewood px-5 text-sm font-medium text-white disabled:opacity-50">
                  {busy === slip.b.id && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />} สลิปถูกต้อง · ยืนยันคิว
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* สร้าง / แก้ไขคิว */}
      {draft && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm md:items-center md:p-6" role="dialog" aria-modal="true" aria-label={draft.id ? "แก้ไขคิว" : "สร้างคิวใหม่"}>
          <form onSubmit={saveDraft} className="flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-espresso/10 bg-card md:rounded-3xl">
            <div className="flex items-center justify-between border-b border-espresso/10 px-5 py-4">
              <p className="font-display text-[1.3rem]">{draft.id ? "แก้ไขคิว" : "สร้างคิวใหม่"}</p>
              <button type="button" onClick={() => setDraft(null)} aria-label="ปิด" className="rounded-full p-2 hover:bg-espresso/10"><X className="h-5 w-5" /></button>
            </div>
            <div className="grid min-h-0 flex-1 gap-4 overflow-auto p-5 sm:grid-cols-2">
              <label className="sm:col-span-2">
                <span className="mb-1.5 block text-sm text-espresso/60">แพ็กเกจ (ตรงกับหน้าจองของลูกค้า)</span>
                <select required value={draft.package_id} onChange={(e) => setDraft({ ...draft, package_id: e.target.value })} className={inputCls}>
                  {SERVICES.map((s) => (
                    <optgroup key={s} label={SERVICE_LABEL[s]}>
                      {packages.filter((p) => p.service_type === s && (p.is_active || p.id === draft.package_id)).map((p) => (
                        <option key={p.id} value={p.id}>{p.title_th} — {money(Number(p.price_thb), "THB")}</option>
                      ))}
                    </optgroup>
                  ))}
                  {packages.filter((p) => !p.service_type && p.id === draft.package_id).map((p) => (
                    <option key={p.id} value={p.id}>{p.title_th} (แพ็กเกจเก่า)</option>
                  ))}
                </select>
              </label>
              <label>
                <span className="mb-1.5 block text-sm text-espresso/60">จำนวนคน</span>
                <input type="number" min={1} max={30} value={draft.people} onChange={(e) => setDraft({ ...draft, people: Math.min(30, Math.max(1, Number(e.target.value) || 1)) })} className={inputCls} />
              </label>
              <label>
                <span className="mb-1.5 block text-sm text-espresso/60">ชำระมัดจำผ่าน</span>
                <select value={draft.payment_method} onChange={(e) => setDraft({ ...draft, payment_method: e.target.value as PaymentMethod })} className={inputCls}>
                  {METHODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                </select>
              </label>
              <label>
                <span className="mb-1.5 block text-sm text-espresso/60">วันที่ถ่าย</span>
                <input type="date" required value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} className={inputCls} />
              </label>
              <label>
                <span className="mb-1.5 block text-sm text-espresso/60">เวลาเริ่ม (เวลาไทย)</span>
                <input type="time" required step={900} value={draft.time} onChange={(e) => setDraft({ ...draft, time: e.target.value })} className={inputCls} />
              </label>
              <label>
                <span className="mb-1.5 block text-sm text-espresso/60">ชื่อลูกค้า</span>
                <input required maxLength={120} value={draft.customer_name} onChange={(e) => setDraft({ ...draft, customer_name: e.target.value })} className={inputCls} />
              </label>
              <div className="flex gap-2">
                <label className="w-28 shrink-0">
                  <span className="mb-1.5 block text-sm text-espresso/60">ช่องทาง</span>
                  <select value={draft.contact_channel} onChange={(e) => setDraft({ ...draft, contact_channel: e.target.value as ContactChannel })} className={inputCls}>
                    {CHANNELS.map((c) => <option key={c}>{c}</option>)}
                  </select>
                </label>
                <label className="min-w-0 flex-1">
                  <span className="mb-1.5 block text-sm text-espresso/60">ID / เบอร์</span>
                  <input required maxLength={200} value={draft.contact_value} onChange={(e) => setDraft({ ...draft, contact_value: e.target.value })} className={inputCls} />
                </label>
              </div>
              <label className="sm:col-span-2">
                <span className="mb-1.5 block text-sm text-espresso/60">สถานที่</span>
                <input maxLength={200} value={draft.location} onChange={(e) => setDraft({ ...draft, location: e.target.value })} className={inputCls} />
              </label>
              <label className="sm:col-span-2">
                <span className="mb-1.5 block text-sm text-espresso/60">หมายเหตุ</span>
                <textarea rows={2} maxLength={2000} value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} className={inputCls} />
              </label>
            </div>
            {(() => {
              const pkg = pkgById.get(draft.package_id);
              const cur = currencyFor(draft.payment_method);
              const a = pkg ? calcAmounts(pkg, cur, draft.people) : null;
              return (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-espresso/10 px-5 py-4">
                  <p className="text-sm text-espresso/70">
                    {a ? <>ยอดรวม <span className="tabular-nums text-espresso">{money(a.total, cur)}</span> · มัดจำ {pkg?.deposit_percent}% <span className="font-display text-lg tabular-nums text-rosewood">{money(a.deposit, cur)}</span></> : "เลือกแพ็กเกจ"}
                  </p>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setDraft(null)} className="min-h-11 rounded-full border border-espresso/20 px-5 text-sm">ยกเลิก</button>
                    <button type="submit" disabled={busy === "draft"} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-rosewood px-6 text-sm font-medium text-white disabled:opacity-50">
                      {busy === "draft" && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />} บันทึกคิว
                    </button>
                  </div>
                </div>
              );
            })()}
          </form>
        </div>
      )}
    </div>
  );
}
