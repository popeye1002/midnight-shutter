"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Loader2, Pin, PinOff, Trash2, Upload } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { compressToWebp } from "@/lib/image-compress";
import { inputCls } from "@/types/admin";
import type { Category, PortfolioItem } from "@/types/database";

const BUCKET = "portfolio-images";
// ต้องตรงกับ INITIAL_COUNT ใน components/gallery/Gallery.tsx (จำนวนรูปที่เห็นก่อนกด See more)
const FRONT_COUNT = 8;

// ชื่อโฟลเดอร์ใน Storage ต้องเป็น ASCII (หมวดหมู่ภาษาไทยจะทำให้ key ไม่ถูกต้อง)
const folderOf = (c: string) =>
  c.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "misc";

export default function PortfolioManager({ items, categories: allCategories }: { items: PortfolioItem[]; categories: Category[] }) {
  const categories = allCategories.filter((c) => c.is_active); // ตัวเลือกสำหรับรูปใหม่
  const router = useRouter();
  const supabase = createClient();
  const [files, setFiles] = useState<File[]>([]);
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [titles, setTitles] = useState({ th: "", en: "", zh: "", ko: "", ja: "" });
  const [hero, setHero] = useState(false);
  const [pinStart, setPinStart] = useState(""); // ปักหมุดรูปที่อัปโหลดใหม่ที่ลำดับนี้ (เว้นว่าง = ไม่ปักหมุด)
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<string | null>(null);

  const catById = new Map(allCategories.map((c) => [c.id, c]));
  const heroCount = items.filter((i) => i.is_hero).length;
  // items มาเรียงแล้วจากหน้าเพจ: ปักหมุดก่อน (pin_order) แล้วตาม display_order -> ลำดับเดียวกับหน้าแรก
  const pinnedIds = items.filter((i) => i.pin_order != null).map((i) => i.id);

  /** เขียน pin_order = 1..n ตามลำดับ ids (อัปเดตเฉพาะตัวที่ค่าเปลี่ยน) ไม่มีเลขซ้ำ/ช่องว่าง */
  async function repin(ids: string[], unpin: string[] = []) {
    const cur = new Map(items.map((i) => [i.id, i.pin_order ?? null]));
    const jobs: { id: string; pin: number | null }[] = [
      ...unpin.map((id) => ({ id, pin: null })),
      ...ids.map((id, idx) => ({ id, pin: idx + 1 })).filter((j) => cur.get(j.id) !== j.pin),
    ];
    for (const j of jobs) {
      const { data, error: err } = await supabase.from("portfolio_items").update({ pin_order: j.pin }).eq("id", j.id).select("id");
      if (err) return setError("บันทึกลำดับไม่สำเร็จ: " + err.message);
      if (!data?.length) return setError("บันทึกลำดับไม่สำเร็จ: ไม่มีสิทธิ์หรือไม่พบรายการ (ลองล็อกอินใหม่)");
    }
  }

  /** ปักหมุดไว้ที่ลำดับ n (null = ถอดหมุด) รูปอื่นที่ปักหมุดอยู่เลื่อนให้อัตโนมัติ */
  async function pinAt(id: string, n: number | null) {
    setError(null);
    setBusy(true);
    const rest = pinnedIds.filter((x) => x !== id);
    if (n === null) await repin(rest, [id]);
    else {
      rest.splice(Math.min(Math.max(n, 1), rest.length + 1) - 1, 0, id);
      await repin(rest);
    }
    setBusy(false);
    router.refresh();
  }

  async function move(id: string, dir: -1 | 1) {
    const list = [...pinnedIds];
    const i = list.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    setBusy(true);
    await repin(list);
    setBusy(false);
    router.refresh();
  }

  async function onUpload(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const cat = catById.get(categoryId);
    if (files.length === 0 || !cat) {
      setError("เลือกรูปและเลือกหมวดหมู่ก่อน");
      return;
    }
    setBusy(true);
    let order = items.reduce((m, i) => Math.max(m, i.display_order), 0);
    let failed = 0;
    let firstError = "";
    const newIds: string[] = [];

    for (let i = 0; i < files.length; i++) {
      setProgress(`กำลังอัปโหลด ${i + 1}/${files.length}`);
      try {
        const webp = await compressToWebp(files[i], 1600); // .webp ด้านยาวสุด 1600px ฝั่ง client
        const path = `${folderOf(cat.slug)}/${crypto.randomUUID()}.webp`;
        const up = await supabase.storage.from(BUCKET).upload(path, webp, { contentType: "image/webp" });
        if (up.error) throw up.error;

        const url = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
        const { data: row, error: insErr } = await supabase.from("portfolio_items").insert({
          category_id: cat.id, // trigger ในฐานข้อมูลเติมคอลัมน์ category (slug) ให้เอง
          title_th: titles.th || null,
          title_en: titles.en || null,
          title_zh: titles.zh || null,
          title_ko: titles.ko || null,
          title_ja: titles.ja || null,
          image_url: url,
          display_order: ++order,
          is_hero: hero,
        }).select("id").single();
        if (insErr) {
          await supabase.storage.from(BUCKET).remove([path]); // ไม่ทิ้งไฟล์ค้าง
          throw insErr;
        }
        if (row) newIds.push(row.id);
      } catch (err) {
        console.error(err);
        failed++;
        if (!firstError) firstError = (err as { message?: string }).message ?? "";
      }
    }
    // ปักหมุดรูปใหม่ต่อกันเริ่มที่ลำดับที่กรอก (รูปที่ปักหมุดอยู่เดิมเลื่อนลงให้)
    const start = parseInt(pinStart, 10);
    if (newIds.length && start >= 1) {
      const list = [...pinnedIds];
      list.splice(Math.min(start, list.length + 1) - 1, 0, ...newIds);
      setProgress("กำลังบันทึกลำดับ");
      await repin(list);
    }
    setPinStart("");
    setBusy(false);
    setProgress("");
    if (failed) setError(`อัปโหลดไม่สำเร็จ ${failed} ไฟล์${firstError ? ": " + firstError : ""}`);
    setFiles([]);
    const fileInput = document.getElementById("portfolio-files") as HTMLInputElement | null;
    if (fileInput) fileInput.value = "";
    router.refresh();
  }

  async function toggleHero(item: PortfolioItem) {
    setError(null);
    const { data, error: err } = await supabase
      .from("portfolio_items").update({ is_hero: !item.is_hero }).eq("id", item.id).select("id");
    if (err) setError(err.message);
    else if (!data?.length) setError("บันทึกไม่สำเร็จ: ไม่มีสิทธิ์หรือไม่พบรายการ (ลองล็อกอินใหม่)");
    else router.refresh();
  }

  async function changeCategory(item: PortfolioItem, newId: string) {
    if (!newId || newId === item.category_id) return;
    setError(null);
    const { data, error: err } = await supabase
      .from("portfolio_items").update({ category_id: newId }).eq("id", item.id).select("id");
    if (err) setError(err.message);
    else if (!data?.length) setError("บันทึกไม่สำเร็จ: ไม่มีสิทธิ์หรือไม่พบรายการ (ลองล็อกอินใหม่)");
    else router.refresh();
  }

  async function changeOrder(item: PortfolioItem, value: number) {
    if (Number.isNaN(value) || value === item.display_order) return;
    const { data, error: err } = await supabase
      .from("portfolio_items").update({ display_order: value }).eq("id", item.id).select("id");
    if (err) setError(err.message);
    else if (!data?.length) setError("บันทึกไม่สำเร็จ: ไม่มีสิทธิ์หรือไม่พบรายการ (ลองล็อกอินใหม่)");
    else router.refresh();
  }

  async function remove(item: PortfolioItem) {
    if (!window.confirm("ลบรูปนี้ถาวร?")) return;
    setError(null);
    const { data, error: err } = await supabase.from("portfolio_items").delete().eq("id", item.id).select("id");
    if (err) { setError(err.message); return; }
    if (!data?.length) { setError("ลบไม่สำเร็จ: ไม่มีสิทธิ์หรือไม่พบรายการ (ลองล็อกอินใหม่)"); return; }

    // ลบไฟล์จริงใน bucket ด้วย (remove คืนรายการที่ลบได้จริง ถ้าว่าง = ไฟล์ไม่ถูกลบ)
    const path = new URL(item.image_url).pathname.split(`/${BUCKET}/`)[1];
    if (path) {
      const rm = await supabase.storage.from(BUCKET).remove([decodeURIComponent(path)]);
      if (rm.error || !rm.data?.length) {
        setError("ลบรายการแล้ว แต่ลบไฟล์ใน bucket ไม่สำเร็จ: " + (rm.error?.message ?? "ไม่พบไฟล์หรือไม่มีสิทธิ์"));
      }
    }
    router.refresh();
  }

  return (
    <div className="space-y-8">
      <form onSubmit={onUpload} className="space-y-3 rounded-2xl border border-espresso/10 bg-card p-5">
        <h2 className="font-medium">อัปโหลดรูปใหม่</h2>
        <input
          id="portfolio-files" type="file" accept="image/*" multiple
          onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
          className="block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-rosewood file:px-4 file:py-2 file:text-white"
        />
        <p className="text-xs opacity-50">ระบบจะบีบอัดและแปลงเป็น .webp (ด้านยาวสุด 1600px) ก่อนอัปโหลดอัตโนมัติ</p>
        {categories.length === 0 ? (
          <p role="alert" className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-800">
            ยังไม่มีหมวดหมู่ในฐานข้อมูล — ให้รัน migration 0003 และ 0006 ใน Supabase ก่อน
          </p>
        ) : (
          <label className="block text-xs opacity-70">หมวดหมู่
            <select className={inputCls} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.title_th} / {c.title_en}</option>)}
            </select>
          </label>
        )}
        <p className="text-xs opacity-50">ชื่อรูป (ไม่บังคับ ถ้าเว้นว่างจะไม่แสดงชื่อ; alt ของรูปจะเป็นชื่อเว็บ)</p>
        <div className="grid gap-2 sm:grid-cols-5">
          <input className={inputCls} placeholder="ชื่อ (ไทย)" value={titles.th} onChange={(e) => setTitles({ ...titles, th: e.target.value })} />
          <input className={inputCls} placeholder="Title (EN)" value={titles.en} onChange={(e) => setTitles({ ...titles, en: e.target.value })} />
          <input className={inputCls} placeholder="標題 (繁體)" value={titles.zh} onChange={(e) => setTitles({ ...titles, zh: e.target.value })} />
          <input className={inputCls} placeholder="제목 (한국어)" value={titles.ko} onChange={(e) => setTitles({ ...titles, ko: e.target.value })} />
          <input className={inputCls} placeholder="タイトル (日本語)" value={titles.ja} onChange={(e) => setTitles({ ...titles, ja: e.target.value })} />
        </div>
        <label className="flex flex-wrap items-center gap-2 text-sm">
          ปักหมุดไว้ที่ลำดับ
          <input
            type="number" min={1} inputMode="numeric" placeholder="ไม่ปัก" value={pinStart}
            onChange={(e) => setPinStart(e.target.value)}
            className="w-24 rounded-lg border border-espresso/15 bg-blush px-2 py-1.5"
          />
          <span className="text-xs opacity-50">เว้นว่าง = เรียงต่อท้ายตามปกติ / ใส่ 1 = ขึ้นเป็นรูปแรก (อัปโหลดหลายรูปจะเรียงต่อกัน)</span>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={hero} onChange={(e) => setHero(e.target.checked)} />
          ตั้งเป็นรูป Hero (แสดงเป็นพื้นหลังหน้าแรก)
        </label>
        {error && <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-700">{error}</p>}
        <button disabled={busy} className="flex items-center gap-2 rounded-full bg-rosewood px-5 py-2 text-sm text-white disabled:opacity-50">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
          {busy ? progress : "อัปโหลด"}
        </button>
      </form>

      <p className="rounded-lg bg-card px-4 py-3 text-sm ring-1 ring-espresso/10">
        รูป Hero ที่แสดงบนหน้าแรกตอนนี้: <strong>{heroCount}</strong> รูป
        {heroCount === 0 && <span className="text-amber-800"> — ยังไม่มี หน้าแรกจะเป็นพื้นหลังสีเข้ม กด “ตั้งเป็น Hero” ที่รูปด้านล่างเพื่อเลือก</span>}
        {heroCount > 1 && <span className="opacity-60"> (หลายรูปจะสลับกันอัตโนมัติตามลำดับ)</span>}
      </p>

      {items.length === 0 ? (
        <p className="text-sm opacity-60">ยังไม่มีผลงาน</p>
      ) : (
        <>
        <p className="text-sm text-espresso/60">
          ลำดับด้านล่าง = ลำดับบนหน้าเว็บ · ปักหมุด <strong className="text-rosewood">{pinnedIds.length}</strong> รูปขึ้นก่อน
          ที่เหลือเรียงต่อท้าย · หน้าเว็บแสดง {FRONT_COUNT} รูปแรกก่อนกด “See more”
        </p>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {items.map((item, idx) => (
            <div
              key={`${item.id}-${item.pin_order ?? "x"}-${item.display_order}`}
              className={`overflow-hidden rounded-xl border bg-card ${item.pin_order != null ? "border-rosewood/40" : "border-espresso/10"}`}
            >
              <div className="relative aspect-[3/4] bg-espresso/10">
                <Image src={item.image_url} alt={item.title_th ?? item.category} fill sizes="25vw" className="object-cover" />
                <span className="absolute bottom-2 left-2 flex gap-1">
                  {item.pin_order != null && (
                    <span className="flex items-center gap-1 rounded-full bg-rosewood px-2 py-0.5 text-[10px] font-semibold text-white shadow">
                      <Pin className="h-3 w-3" aria-hidden /> {item.pin_order}
                    </span>
                  )}
                  {idx < FRONT_COUNT && (
                    <span className="rounded-full bg-paper/80 px-2 py-0.5 text-[10px] text-espresso ring-1 ring-espresso/20">แสดงก่อน See more</span>
                  )}
                </span>
                {item.is_hero && (
                  <span className="absolute left-2 top-2 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-semibold text-white shadow">HERO</span>
                )}
              </div>
              <div className="space-y-2 p-3 text-xs">
                <select
                  aria-label="หมวดหมู่"
                  className="w-full rounded border border-espresso/15 bg-blush px-1 py-1"
                  value={item.category_id ?? ""}
                  onChange={(e) => changeCategory(item, e.target.value)}
                >
                  {!item.category_id && <option value="">{item.category} (ยังไม่ผูกหมวด)</option>}
                  {allCategories.filter((c) => c.is_active || c.id === item.category_id).map((c) => <option key={c.id} value={c.id}>{c.title_th}</option>)}
                </select>
                {/* ปักหมุด / ลำดับ */}
                <div className="flex items-center gap-1">
                  <label className="flex items-center gap-1">
                    <span className="opacity-70">ปักหมุดที่</span>
                    <input
                      type="number" min={1} inputMode="numeric" placeholder="—" aria-label="ลำดับปักหมุด"
                      defaultValue={item.pin_order ?? ""}
                      onBlur={(e) => {
                        const v = e.target.value.trim();
                        const n = v === "" ? null : parseInt(v, 10);
                        if (n !== null && (Number.isNaN(n) || n < 1)) return;
                        if (n === (item.pin_order ?? null)) return;
                        pinAt(item.id, n);
                      }}
                      onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
                      className="w-12 rounded border border-espresso/15 bg-blush px-1 py-1"
                    />
                  </label>
                  {item.pin_order != null ? (
                    <>
                      <button type="button" disabled={busy} onClick={() => move(item.id, -1)} aria-label="เลื่อนขึ้น" className="rounded p-1.5 hover:bg-espresso/10 disabled:opacity-40"><ArrowUp className="h-3.5 w-3.5" /></button>
                      <button type="button" disabled={busy} onClick={() => move(item.id, 1)} aria-label="เลื่อนลง" className="rounded p-1.5 hover:bg-espresso/10 disabled:opacity-40"><ArrowDown className="h-3.5 w-3.5" /></button>
                      <button type="button" disabled={busy} onClick={() => pinAt(item.id, null)} aria-label="ถอดหมุด" title="ถอดหมุด" className="ml-auto rounded p-1.5 text-espresso/70 hover:bg-espresso/10 disabled:opacity-40"><PinOff className="h-3.5 w-3.5" /></button>
                    </>
                  ) : (
                    <button type="button" disabled={busy} onClick={() => pinAt(item.id, pinnedIds.length + 1)} className="ml-auto flex items-center gap-1 rounded-full border border-rosewood/40 px-2 py-1 text-rosewood hover:bg-rosewood/10 disabled:opacity-40">
                      <Pin className="h-3 w-3" aria-hidden /> ปักหมุด
                    </button>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2">
                  {item.pin_order == null ? (
                    <label className="flex items-center gap-1 opacity-70" title="ใช้เรียงรูปที่ไม่ได้ปักหมุด (น้อยขึ้นก่อน)">
                      ลำดับรอง
                      <input
                        type="number" defaultValue={item.display_order}
                        onBlur={(e) => changeOrder(item, parseInt(e.target.value, 10))}
                        className="w-12 rounded border border-espresso/15 bg-blush px-1 py-0.5"
                      />
                    </label>
                  ) : <span />}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => toggleHero(item)}
                      aria-pressed={item.is_hero}
                      className={`rounded-full border px-2.5 py-1 ${item.is_hero ? "border-amber-400 bg-amber-500/10 text-amber-800" : "border-espresso/20 hover:bg-espresso/10"}`}
                    >
                      {item.is_hero ? "ปลด Hero" : "ตั้งเป็น Hero"}
                    </button>
                    <button onClick={() => remove(item)} aria-label="ลบ" className="rounded p-1.5 text-red-700 hover:bg-red-500/10">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
        </>
      )}
    </div>
  );
}
