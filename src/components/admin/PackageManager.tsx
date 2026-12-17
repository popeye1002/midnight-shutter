"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { SERVICE_LABEL, inputCls, money } from "@/types/admin";
import type { Package, ServiceType } from "@/types/database";

type Form = {
  title_th: string; title_en: string; title_zh: string; title_ko: string; title_ja: string;
  description_th: string; description_en: string; description_zh: string; description_ko: string; description_ja: string;
  duration_minutes: string; price_thb: string; price_usd: string; deposit_percent: string;
  is_active: boolean;
  service_type: ServiceType | ""; base_people: string; extra_person_thb: string; extra_person_usd: string; sort_order: string;
};

const EMPTY: Form = {
  title_th: "", title_en: "", title_zh: "", title_ko: "", title_ja: "",
  description_th: "", description_en: "", description_zh: "", description_ko: "", description_ja: "",
  duration_minutes: "60", price_thb: "", price_usd: "", deposit_percent: "10",
  is_active: true,
  service_type: "costume", base_people: "2", extra_person_thb: "0", extra_person_usd: "0", sort_order: "0",
};

const toForm = (p: Package): Form => ({
  title_th: p.title_th, title_en: p.title_en, title_zh: p.title_zh,
  title_ko: p.title_ko ?? "", title_ja: p.title_ja ?? "",
  description_th: p.description_th ?? "", description_en: p.description_en ?? "", description_zh: p.description_zh ?? "",
  description_ko: p.description_ko ?? "", description_ja: p.description_ja ?? "",
  duration_minutes: String(p.duration_minutes), price_thb: String(p.price_thb),
  price_usd: String(p.price_usd), deposit_percent: String(p.deposit_percent),
  is_active: p.is_active,
  service_type: p.service_type ?? "", base_people: String(p.base_people ?? 2),
  extra_person_thb: String(p.extra_person_thb ?? 0), extra_person_usd: String(p.extra_person_usd ?? 0), sort_order: String(p.sort_order ?? 0),
});

export default function PackageManager({ packages }: { packages: Package[] }) {
  const router = useRouter();
  const supabase = createClient();
  const [form, setForm] = useState<Form>(EMPTY);
  const [editId, setEditId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const duration = parseInt(form.duration_minutes, 10);
    const thb = parseFloat(form.price_thb);
    const usd = parseFloat(form.price_usd);
    const dep = parseInt(form.deposit_percent, 10);
    if (!form.title_th.trim() || !form.title_en.trim() || !form.title_zh.trim()) return setError("กรอกชื่อแพ็กเกจให้ครบ ไทย / EN / 繁體 (เกาหลีและญี่ปุ่นเว้นว่างได้ จะแสดงเป็นภาษาอังกฤษแทน)");
    if (!(duration > 0) || !(thb >= 0) || !(usd >= 0) || !(dep >= 0 && dep <= 100)) return setError("ตรวจสอบตัวเลข: เวลา > 0, ราคา ≥ 0, มัดจำ 0–100%");

    const payload = {
      title_th: form.title_th.trim(), title_en: form.title_en.trim(), title_zh: form.title_zh.trim(),
      title_ko: form.title_ko.trim() || null, title_ja: form.title_ja.trim() || null,
      description_th: form.description_th || null, description_en: form.description_en || null, description_zh: form.description_zh || null,
      description_ko: form.description_ko || null, description_ja: form.description_ja || null,
      duration_minutes: duration, price_thb: thb, price_usd: usd, deposit_percent: dep,
      is_active: form.is_active,
      service_type: form.service_type || null,
      base_people: Math.max(1, parseInt(form.base_people, 10) || 2),
      extra_person_thb: Math.max(0, parseFloat(form.extra_person_thb) || 0),
      extra_person_usd: Math.max(0, parseFloat(form.extra_person_usd) || 0),
      sort_order: parseInt(form.sort_order, 10) || 0,
    };

    setBusy(true);
    let err: { message: string } | null = null;
    if (editId) {
      const res = await supabase.from("packages").update(payload).eq("id", editId).select("id");
      err = res.error ?? (res.data?.length ? null : { message: "ไม่มีสิทธิ์หรือไม่พบรายการ (ลองล็อกอินใหม่)" });
    } else {
      err = (await supabase.from("packages").insert(payload)).error;
    }
    setBusy(false);
    if (err) return setError("บันทึกไม่สำเร็จ: " + err.message);

    setForm(EMPTY);
    setEditId(null);
    router.refresh();
  }

  async function toggleActive(p: Package) {
    const { data, error: err } = await supabase.from("packages").update({ is_active: !p.is_active }).eq("id", p.id).select("id");
    if (err) setError(err.message);
    else if (!data?.length) setError("บันทึกไม่สำเร็จ: ไม่มีสิทธิ์หรือไม่พบรายการ (ลองล็อกอินใหม่)");
    else router.refresh();
  }

  async function remove(p: Package) {
    if (!window.confirm(`ลบแพ็กเกจ "${p.title_th}"?`)) return;
    const { data, error: err } = await supabase.from("packages").delete().eq("id", p.id).select("id");
    if (!err && !data?.length) {
      setError("ลบไม่สำเร็จ: ไม่มีสิทธิ์หรือไม่พบรายการ (ลองล็อกอินใหม่)");
      return;
    }
    if (err) {
      // bookings.package_id อ้างอิงอยู่ จึงลบแพ็กเกจที่เคยมีคนจองไม่ได้
      setError(err.code === "23503"
        ? "ลบไม่ได้เพราะมีคิวที่อ้างอิงแพ็กเกจนี้ ให้ปิดใช้งานแทน"
        : err.message);
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-8">
      <form onSubmit={onSubmit} className="space-y-3 rounded-2xl border border-espresso/10 bg-card p-5">
        <h2 className="font-medium">{editId ? "แก้ไขแพ็กเกจ" : "เพิ่มแพ็กเกจใหม่"}</h2>
        <div className="grid gap-2 sm:grid-cols-5">
          <input className={inputCls} placeholder="ชื่อ (ไทย) *" value={form.title_th} onChange={(e) => set("title_th", e.target.value)} />
          <input className={inputCls} placeholder="Title (EN) *" value={form.title_en} onChange={(e) => set("title_en", e.target.value)} />
          <input className={inputCls} placeholder="標題 (繁體) *" value={form.title_zh} onChange={(e) => set("title_zh", e.target.value)} />
          <input className={inputCls} placeholder="제목 (한국어)" value={form.title_ko} onChange={(e) => set("title_ko", e.target.value)} />
          <input className={inputCls} placeholder="タイトル (日本語)" value={form.title_ja} onChange={(e) => set("title_ja", e.target.value)} />
        </div>
        <div className="grid gap-2 sm:grid-cols-5">
          <textarea rows={3} className={inputCls} placeholder="รายละเอียด (ไทย)" value={form.description_th} onChange={(e) => set("description_th", e.target.value)} />
          <textarea rows={3} className={inputCls} placeholder="Description (EN)" value={form.description_en} onChange={(e) => set("description_en", e.target.value)} />
          <textarea rows={3} className={inputCls} placeholder="說明 (繁體)" value={form.description_zh} onChange={(e) => set("description_zh", e.target.value)} />
          <textarea rows={3} className={inputCls} placeholder="설명 (한국어)" value={form.description_ko} onChange={(e) => set("description_ko", e.target.value)} />
          <textarea rows={3} className={inputCls} placeholder="説明 (日本語)" value={form.description_ja} onChange={(e) => set("description_ja", e.target.value)} />
        </div>
        <p className="text-xs opacity-50">* จำเป็น · ถ้าเว้นว่างภาษาเกาหลี/ญี่ปุ่น เว็บจะแสดงเป็นภาษาอังกฤษแทน</p>
        <div className="grid gap-2 sm:grid-cols-4">
          <label className="text-xs opacity-70">ระยะเวลา (นาที)
            <input type="number" min={1} className={inputCls} value={form.duration_minutes} onChange={(e) => set("duration_minutes", e.target.value)} />
          </label>
          <label className="text-xs opacity-70">ราคา THB
            <input type="number" min={0} step="0.01" className={inputCls} value={form.price_thb} onChange={(e) => set("price_thb", e.target.value)} />
          </label>
          <label className="text-xs opacity-70">ราคา USD
            <input type="number" min={0} step="0.01" className={inputCls} value={form.price_usd} onChange={(e) => set("price_usd", e.target.value)} />
          </label>
          <label className="text-xs opacity-70">มัดจำ (%)
            <input type="number" min={0} max={100} className={inputCls} value={form.deposit_percent} onChange={(e) => set("deposit_percent", e.target.value)} />
          </label>
        </div>
        <div className="grid gap-2 sm:grid-cols-5">
          <label className="text-xs opacity-70">ประเภทงาน (ใช้จัดกลุ่มหน้าเว็บ/กรองคิว)
            <select className={inputCls} value={form.service_type} onChange={(e) => set("service_type", e.target.value as ServiceType | "")}>
              {(Object.keys(SERVICE_LABEL) as ServiceType[]).map((s) => <option key={s} value={s}>{SERVICE_LABEL[s]}</option>)}
              <option value="">ไม่ระบุ (ไม่แสดงในการ์ดราคาหน้าแรก)</option>
            </select>
          </label>
          <label className="text-xs opacity-70">ราคาครอบคลุมกี่คน
            <input type="number" min={1} className={inputCls} value={form.base_people} onChange={(e) => set("base_people", e.target.value)} />
          </label>
          <label className="text-xs opacity-70">ค่าคนเพิ่ม/คน (THB)
            <input type="number" min={0} step="0.01" className={inputCls} value={form.extra_person_thb} onChange={(e) => set("extra_person_thb", e.target.value)} />
          </label>
          <label className="text-xs opacity-70">ค่าคนเพิ่ม/คน (USD)
            <input type="number" min={0} step="0.01" className={inputCls} value={form.extra_person_usd} onChange={(e) => set("extra_person_usd", e.target.value)} />
          </label>
          <label className="text-xs opacity-70">ลำดับการแสดง
            <input type="number" className={inputCls} value={form.sort_order} onChange={(e) => set("sort_order", e.target.value)} />
          </label>
        </div>
        <p className="text-xs opacity-50">ราคาและมัดจำที่ลูกค้าจ่ายจริง ฐานข้อมูลคำนวณจากค่าเหล่านี้เสมอ (ราคา + คนที่เกิน × ค่าคนเพิ่ม) แล้วแสดงตรงกันทั้งหน้าแรก หน้าจอง และหน้าคิวงาน</p>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.is_active} onChange={(e) => set("is_active", e.target.checked)} />
          เปิดใช้งาน (แสดงบนหน้าเว็บและให้ลูกค้าจองได้)
        </label>
        {error && <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="flex gap-2">
          <button disabled={busy} className="flex items-center gap-2 rounded-full bg-rosewood px-5 py-2 text-sm text-white disabled:opacity-50">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {editId ? "บันทึกการแก้ไข" : "เพิ่มแพ็กเกจ"}
          </button>
          {editId && (
            <button type="button" onClick={() => { setEditId(null); setForm(EMPTY); setError(null); }} className="rounded-full border border-espresso/20 px-5 py-2 text-sm">
              ยกเลิกการแก้ไข
            </button>
          )}
        </div>
      </form>

      <ul className="space-y-3">
        {packages.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-espresso/10 bg-card p-4">
            <div>
              <p className="font-medium">
                {p.title_th} <span className="opacity-50">/ {p.title_en} / {p.title_zh}{p.title_ko ? ` / ${p.title_ko}` : ""}{p.title_ja ? ` / ${p.title_ja}` : ""}</span>
                {!p.is_active && <span className="ml-2 rounded-full bg-espresso/10 px-2 py-0.5 text-xs">ปิดใช้งาน</span>}
              </p>
              <p className="text-sm opacity-60">
                {p.service_type ? SERVICE_LABEL[p.service_type] : "ไม่ระบุประเภท"} · {p.duration_minutes} นาที · {money(Number(p.price_thb), "THB")} / {money(Number(p.price_usd), "USD")} · มัดจำ {p.deposit_percent}%
                {Number(p.extra_person_thb ?? 0) > 0 && ` · คนที่ ${(p.base_people ?? 2) + 1}+ เพิ่ม ${money(Number(p.extra_person_thb), "THB")}/คน`}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button onClick={() => toggleActive(p)} className="rounded-full border border-espresso/20 px-3 py-1 text-xs">
                {p.is_active ? "ปิดใช้งาน" : "เปิดใช้งาน"}
              </button>
              <button onClick={() => { setEditId(p.id); setForm(toForm(p)); setError(null); window.scrollTo({ top: 0, behavior: "smooth" }); }} aria-label="แก้ไข" className="rounded p-2 hover:bg-espresso/10">
                <Pencil className="h-4 w-4" />
              </button>
              <button onClick={() => remove(p)} aria-label="ลบ" className="rounded p-2 text-red-700 hover:bg-red-500/10">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </li>
        ))}
        {packages.length === 0 && <p className="text-sm opacity-60">ยังไม่มีแพ็กเกจ</p>}
      </ul>
    </div>
  );
}
