"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { bkkToUtc, formatTimeBkk } from "@/lib/time";
import { inputCls, type BlockedDate } from "@/types/admin";

const fmtDate = (d: string) =>
  new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "full" }).format(new Date(`${d}T00:00:00+07:00`));

export default function BlockedDatesManager({ rows, today }: { rows: BlockedDate[]; today: string }) {
  const router = useRouter();
  const supabase = createClient();
  const [date, setDate] = useState("");
  const [wholeDay, setWholeDay] = useState(true);
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("12:00");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!date) return setError("เลือกวันที่ก่อน");

    let row: Record<string, unknown> = { blocked_date: date, reason: reason.trim() || null };
    if (!wholeDay) {
      const s = bkkToUtc(date, start);
      const en = bkkToUtc(date, end);
      if (!(en > s)) return setError("เวลาสิ้นสุดต้องหลังเวลาเริ่ม");
      row = { ...row, start_time_utc: s.toISOString(), end_time_utc: en.toISOString() };
    }

    setBusy(true);
    const { error: err } = await supabase.from("blocked_dates").insert(row);
    setBusy(false);
    if (err) return setError("บันทึกไม่สำเร็จ: " + err.message);
    setReason("");
    router.refresh();
  }

  async function remove(id: string) {
    const { data, error: err } = await supabase.from("blocked_dates").delete().eq("id", id).select("id");
    if (err) setError(err.message);
    else if (!data?.length) setError("ลบไม่สำเร็จ: ไม่มีสิทธิ์หรือไม่พบรายการ (ลองล็อกอินใหม่)");
    else router.refresh();
  }

  return (
    <div className="space-y-8">
      <form onSubmit={onSubmit} className="space-y-3 rounded-2xl border border-espresso/10 bg-card p-5">
        <h2 className="font-medium">ปิดรับงาน</h2>
        <input type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
        <div className="flex gap-4 text-sm">
          <label className="flex items-center gap-2"><input type="radio" checked={wholeDay} onChange={() => setWholeDay(true)} /> ทั้งวัน</label>
          <label className="flex items-center gap-2"><input type="radio" checked={!wholeDay} onChange={() => setWholeDay(false)} /> เป็นช่วงเวลา</label>
        </div>
        {!wholeDay && (
          <div className="flex items-center gap-2 text-sm">
            <input type="time" value={start} onChange={(e) => setStart(e.target.value)} className={inputCls} />
            <span>ถึง</span>
            <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} className={inputCls} />
            <span className="whitespace-nowrap opacity-60">(GMT+7)</span>
          </div>
        )}
        <input className={inputCls} placeholder="เหตุผล (ไม่บังคับ)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} />
        {error && <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-700">{error}</p>}
        <button disabled={busy} className="flex items-center gap-2 rounded-full bg-rosewood px-5 py-2 text-sm text-white disabled:opacity-50">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} ปิดรับงาน
        </button>
        <p className="text-xs opacity-50">การปิดรับงานไม่กระทบคิวที่ลูกค้าจองและยืนยันไปแล้ว ต้องจัดการคิวเหล่านั้นแยกในหน้าคิวงาน</p>
      </form>

      {rows.length === 0 ? (
        <p className="text-sm opacity-60">ยังไม่มีวันที่ปิดรับงาน</p>
      ) : (
        <ul className="divide-y divide-espresso/10 rounded-2xl border border-espresso/10 bg-card">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
              <div>
                <p className="font-medium">{fmtDate(r.blocked_date)}</p>
                <p className="opacity-60">
                  {r.start_time_utc && r.end_time_utc
                    ? `${formatTimeBkk(r.start_time_utc)}–${formatTimeBkk(r.end_time_utc)}`
                    : "ทั้งวัน"}
                  {r.reason ? ` · ${r.reason}` : ""}
                </p>
              </div>
              <button onClick={() => remove(r.id)} aria-label="ลบ" className="rounded p-2 text-red-700 hover:bg-red-500/10">
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
